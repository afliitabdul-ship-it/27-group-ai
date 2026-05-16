// ============================================================
// 27 GROUP AI — NOTIFICATION SERVICE
// Handles in-platform notifications, email, and WhatsApp
// ============================================================
import { supabaseAdmin } from '../config/supabase.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import type { NotificationType } from '@27group/shared-types';

interface NotificationPayload {
  user_id: string;
  org_id: string;
  project_id?: string | null;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

class NotificationService {
  // ── In-platform notification ──────────────────────────────
  async create(payload: NotificationPayload): Promise<void> {
    const { error } = await supabaseAdmin.from('notifications').insert({
      ...payload,
      project_id: payload.project_id ?? null,
      data: payload.data ?? {},
    });

    if (error) {
      logger.error('Failed to create notification', { error: error.message });
    }
  }

  // ── Notify all approvers for a project ────────────────────
  async notifyApprovers(
    org_id: string,
    project_id: string,
    approvalId: string,
    title: string,
    description: string
  ): Promise<void> {
    // Find users with approval permissions on this project
    const { data: approvers } = await supabaseAdmin
      .from('user_roles')
      .select('user_id, users!inner(email, full_name)')
      .eq('project_id', project_id)
      .in('role_id',
        supabaseAdmin
          .from('roles')
          .select('id')
          .contains('permissions', ['approvals:approve'])
          .then(r => r.data?.map(r => r.id) ?? []) as any
      );

    const notifications: NotificationPayload[] = (approvers ?? []).map((a: any) => ({
      user_id: a.user_id as string,
      org_id,
      project_id,
      type: 'approval_request' as NotificationType,
      title,
      body: description,
      data: { approval_id: approvalId },
    }));

    if (notifications.length > 0) {
      await supabaseAdmin.from('notifications').insert(notifications);
    }

    // Also send email (non-blocking)
    this.sendApprovalEmails(approvers ?? [], approvalId, title, description).catch((err) => {
      logger.warn('Approval email send failed', { error: (err as Error).message });
    });
  }

  // ── Email ─────────────────────────────────────────────────
  async sendEmail(payload: EmailPayload): Promise<void> {
    if (!env.SENDGRID_API_KEY) {
      logger.warn('SendGrid not configured, skipping email', { to: payload.to });
      return;
    }

    try {
      const sgMail = await import('@sendgrid/mail');
      sgMail.default.setApiKey(env.SENDGRID_API_KEY);
      await sgMail.default.send({
        to: payload.to,
        from: { email: env.SENDGRID_FROM_EMAIL, name: env.SENDGRID_FROM_NAME },
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      });
    } catch (err) {
      logger.error('Email send failed', { error: (err as Error).message, to: payload.to });
    }
  }

  private async sendApprovalEmails(
    approvers: any[],
    approvalId: string,
    title: string,
    description: string
  ): Promise<void> {
    const dashboardUrl = env.DASHBOARD_URL;
    for (const approver of approvers) {
      await this.sendEmail({
        to: approver.users?.email ?? '',
        subject: `[Action Required] ${title} — 27 Group AI`,
        html: `
          <div style="font-family: sans-serif; max-width: 600px;">
            <h2 style="color: #1a1a2e;">Approval Required</h2>
            <p><strong>${title}</strong></p>
            <p>${description}</p>
            <a href="${dashboardUrl}/approvals/${approvalId}"
               style="background:#7c3aed;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block;margin-top:16px;">
              Review & Approve
            </a>
            <p style="color:#666;font-size:12px;margin-top:24px;">27 Group AI Platform</p>
          </div>
        `,
      });
    }
  }

  // ── Mark as read ─────────────────────────────────────────
  async markRead(notification_id: string, user_id: string): Promise<void> {
    await supabaseAdmin
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', notification_id)
      .eq('user_id', user_id);
  }
}

export const notificationService = new NotificationService();
