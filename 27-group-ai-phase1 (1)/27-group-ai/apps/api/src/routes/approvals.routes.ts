import { Router } from 'express';
import { z } from 'zod';
import { validate, idParamSchema, paginationSchema } from '../middleware/validate.js';
import { requirePermission } from '../middleware/rbac.js';
import { approvalService } from '../services/approval.service.js';
import { sendSuccess, sendCreated, buildPaginationMeta } from '../utils/response.js';
import { auditLog } from '../middleware/audit.js';

export const approvalRoutes = Router();
approvalRoutes.use(auditLog);

const createApprovalSchema = z.object({
  project_id: z.string().uuid(),
  title: z.string().min(1).max(200),
  description: z.string().min(1),
  action_type: z.enum(['agent_action', 'financial', 'data_change', 'customer_comms', 'system_config']),
  action_data: z.record(z.unknown()),
  risk_level: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  task_id: z.string().uuid().optional(),
  workflow_run_id: z.string().uuid().optional(),
  assigned_to: z.string().uuid().optional(),
  expires_in_hours: z.number().positive().optional(),
});

const reviewSchema = z.object({
  notes: z.string().optional(),
});

// GET /approvals — list pending approvals for current user
approvalRoutes.get(
  '/',
  requirePermission('approvals:read'),
  validate(paginationSchema, 'query'),
  async (req, res, next) => {
    try {
      const { project_id } = req.query as { project_id?: string };
      const { data, total } = await approvalService.listPending(
        req.auth.org_id,
        req.auth.user_id,
        project_id
      );
      const { page, limit } = req.query as any;
      sendSuccess(res, data, buildPaginationMeta(total, page ?? 1, limit ?? 20));
    } catch (err) {
      next(err);
    }
  }
);

// GET /approvals/history
approvalRoutes.get('/history', requirePermission('approvals:read'), async (req, res, next) => {
  try {
    const { data, error } = await (await import('../config/supabase.js')).supabaseAdmin
      .from('approvals')
      .select('*, project:project_id(id, name, slug)')
      .eq('org_id', req.auth.org_id)
      .neq('status', 'pending')
      .order('reviewed_at', { ascending: false })
      .limit(50);

    if (error) throw error;
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// GET /approvals/:id
approvalRoutes.get(
  '/:id',
  requirePermission('approvals:read'),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const approval = await approvalService.getById(req.params['id']!);
      sendSuccess(res, approval);
    } catch (err) {
      next(err);
    }
  }
);

// POST /approvals — create approval request
approvalRoutes.post(
  '/',
  requirePermission('approvals:create'),
  validate(createApprovalSchema),
  async (req, res, next) => {
    try {
      const approval = await approvalService.create(req.body, req.auth.user_id);
      sendCreated(res, approval);
    } catch (err) {
      next(err);
    }
  }
);

// POST /approvals/:id/approve
approvalRoutes.post(
  '/:id/approve',
  requirePermission('approvals:approve'),
  validate(idParamSchema, 'params'),
  validate(reviewSchema),
  async (req, res, next) => {
    try {
      const approval = await approvalService.approve(
        req.params['id']!,
        req.auth.user_id,
        req.body.notes
      );
      sendSuccess(res, approval);
    } catch (err) {
      next(err);
    }
  }
);

// POST /approvals/:id/reject
approvalRoutes.post(
  '/:id/reject',
  requirePermission('approvals:approve'),
  validate(idParamSchema, 'params'),
  validate(z.object({ notes: z.string().min(5, 'Rejection reason is required') })),
  async (req, res, next) => {
    try {
      const approval = await approvalService.reject(
        req.params['id']!,
        req.auth.user_id,
        req.body.notes
      );
      sendSuccess(res, approval);
    } catch (err) {
      next(err);
    }
  }
);
