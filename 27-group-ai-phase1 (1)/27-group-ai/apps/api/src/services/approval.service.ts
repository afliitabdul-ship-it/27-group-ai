// ============================================================
// 27 GROUP AI — APPROVAL ENGINE SERVICE
// Core logic for the human-in-the-loop approval system
// ============================================================
import { supabaseAdmin } from '../config/supabase.js';
import { notificationService } from './notification.service.js';
import { auditService } from './audit.service.js';
import { NotFoundError, ForbiddenError, AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import type {
  Approval,
  CreateApprovalRequest,
  RiskLevel,
} from '@27group/shared-types';

// SLA by risk level (hours)
const APPROVAL_SLA_HOURS: Record<RiskLevel, number> = {
  low: 24,
  medium: 8,
  high: 4,
  critical: 2,
};

class ApprovalService {
  // ── Create a new approval request ────────────────────────
  async create(
    data: CreateApprovalRequest,
    requested_by: string
  ): Promise<Approval> {
    const risk = (data.risk_level ?? 'medium') as RiskLevel;
    const slaHours = APPROVAL_SLA_HOURS[risk];
    const expiresAt = new Date(Date.now() + slaHours * 60 * 60 * 1000).toISOString();

    const { data: approval, error } = await supabaseAdmin
      .from('approvals')
      .insert({
        org_id: (await this.getProjectOrgId(data.project_id)),
        project_id: data.project_id,
        task_id: data.task_id ?? null,
        workflow_run_id: data.workflow_run_id ?? null,
        title: data.title,
        description: data.description,
        action_type: data.action_type,
        action_data: data.action_data,
        risk_level: risk,
        status: 'pending',
        requested_by,
        assigned_to: data.assigned_to ?? null,
        expires_at: expiresAt,
      })
      .select()
      .single();

    if (error) throw error;

    logger.info('Approval created', { approval_id: approval.id, title: data.title, risk });

    // Notify approvers
    await notificationService.notifyApprovers(
      approval.org_id,
      data.project_id,
      approval.id,
      data.title,
      data.description
    );

    await auditService.log({
      org_id: approval.org_id,
      project_id: data.project_id,
      actor_id: requested_by,
      actor_type: 'user',
      action: 'approval.created',
      entity_type: 'approval',
      entity_id: approval.id,
      after: approval,
    });

    return approval as Approval;
  }

  // ── Approve an action ─────────────────────────────────────
  async approve(
    approval_id: string,
    reviewer_id: string,
    notes?: string
  ): Promise<Approval> {
    const approval = await this.getById(approval_id);

    if (approval.status !== 'pending') {
      throw new AppError('BAD_REQUEST', `Cannot approve a ${approval.status} approval`, 400);
    }

    if (new Date(approval.expires_at!) < new Date()) {
      // Auto-expire it
      await this.expire(approval_id);
      throw new AppError('APPROVAL_EXPIRED', 'This approval request has expired', 410);
    }

    const { data: updated, error } = await supabaseAdmin
      .from('approvals')
      .update({
        status: 'approved',
        reviewed_by: reviewer_id,
        reviewed_at: new Date().toISOString(),
        notes: notes ?? null,
      })
      .eq('id', approval_id)
      .select()
      .single();

    if (error) throw error;

    logger.info('Approval approved', { approval_id, reviewer_id });

    await auditService.log({
      org_id: approval.org_id,
      project_id: approval.project_id,
      actor_id: reviewer_id,
      actor_type: 'user',
      action: 'approval.approved',
      entity_type: 'approval',
      entity_id: approval_id,
      before: { status: 'pending' },
      after: { status: 'approved', notes },
    });

    // Notify the requester
    await notificationService.create({
      user_id: approval.requested_by,
      org_id: approval.org_id,
      project_id: approval.project_id,
      type: 'approval_request',
      title: 'Approval Granted ✅',
      body: `"${approval.title}" was approved. The action will now execute.`,
      data: { approval_id },
    });

    // If this approval is linked to a task, update the task status
    if (approval.task_id) {
      await supabaseAdmin
        .from('tasks')
        .update({ status: 'approved' })
        .eq('id', approval.task_id);
    }

    return updated as Approval;
  }

  // ── Reject an action ──────────────────────────────────────
  async reject(
    approval_id: string,
    reviewer_id: string,
    notes: string
  ): Promise<Approval> {
    const approval = await this.getById(approval_id);

    if (approval.status !== 'pending') {
      throw new AppError('BAD_REQUEST', `Cannot reject a ${approval.status} approval`, 400);
    }

    const { data: updated, error } = await supabaseAdmin
      .from('approvals')
      .update({
        status: 'rejected',
        reviewed_by: reviewer_id,
        reviewed_at: new Date().toISOString(),
        notes,
      })
      .eq('id', approval_id)
      .select()
      .single();

    if (error) throw error;

    logger.info('Approval rejected', { approval_id, reviewer_id });

    await auditService.log({
      org_id: approval.org_id,
      project_id: approval.project_id,
      actor_id: reviewer_id,
      actor_type: 'user',
      action: 'approval.rejected',
      entity_type: 'approval',
      entity_id: approval_id,
      before: { status: 'pending' },
      after: { status: 'rejected', notes },
    });

    await notificationService.create({
      user_id: approval.requested_by,
      org_id: approval.org_id,
      project_id: approval.project_id,
      type: 'alert',
      title: 'Approval Rejected ❌',
      body: `"${approval.title}" was rejected. Reason: ${notes}`,
      data: { approval_id },
    });

    // Update linked task
    if (approval.task_id) {
      await supabaseAdmin
        .from('tasks')
        .update({ status: 'rejected' })
        .eq('id', approval.task_id);
    }

    return updated as Approval;
  }

  // ── Expire overdue approvals (run via cron/n8n) ───────────
  async expireOverdue(): Promise<number> {
    const { data, error } = await supabaseAdmin
      .from('approvals')
      .update({ status: 'expired' })
      .eq('status', 'pending')
      .lt('expires_at', new Date().toISOString())
      .select('id');

    if (error) throw error;
    const count = data?.length ?? 0;
    if (count > 0) logger.info(`Expired ${count} overdue approvals`);
    return count;
  }

  // ── Get by ID ─────────────────────────────────────────────
  async getById(approval_id: string): Promise<Approval> {
    const { data, error } = await supabaseAdmin
      .from('approvals')
      .select('*, requester:requested_by(id, full_name, email), reviewer:reviewed_by(id, full_name, email)')
      .eq('id', approval_id)
      .single();

    if (error || !data) throw new NotFoundError('Approval');
    return data as unknown as Approval;
  }

  // ── List pending for a user ───────────────────────────────
  async listPending(org_id: string, user_id: string, project_id?: string) {
    let query = supabaseAdmin
      .from('approvals')
      .select('*, project:project_id(id, name, slug)', { count: 'exact' })
      .eq('org_id', org_id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (project_id) query = query.eq('project_id', project_id);

    const { data, error, count } = await query;
    if (error) throw error;
    return { data, total: count ?? 0 };
  }

  private async expire(approval_id: string): Promise<void> {
    await supabaseAdmin
      .from('approvals')
      .update({ status: 'expired' })
      .eq('id', approval_id);
  }

  private async getProjectOrgId(project_id: string): Promise<string> {
    const { data } = await supabaseAdmin
      .from('projects')
      .select('org_id')
      .eq('id', project_id)
      .single();
    return data?.org_id ?? '';
  }
}

export const approvalService = new ApprovalService();
