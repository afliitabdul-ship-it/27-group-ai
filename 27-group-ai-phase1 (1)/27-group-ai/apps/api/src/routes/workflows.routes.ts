import { Router } from 'express';
import { z } from 'zod';
import { validate, idParamSchema } from '../middleware/validate.js';
import { requirePermission } from '../middleware/rbac.js';
import { auditLog } from '../middleware/audit.js';
import { supabaseAdmin } from '../config/supabase.js';
import { env } from '../config/env.js';
import { sendSuccess, sendCreated } from '../utils/response.js';
import { NotFoundError, AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export const workflowRoutes = Router();
workflowRoutes.use(auditLog);

const createWorkflowSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().optional(),
  project_id: z.string().uuid().optional(),
  trigger_type: z.enum(['manual', 'scheduled', 'webhook', 'event']),
  trigger_config: z.record(z.unknown()).default({}),
  steps: z.array(z.record(z.unknown())).default([]),
});

const triggerSchema = z.object({
  input_data: z.record(z.unknown()).optional().default({}),
});

// GET /workflows
workflowRoutes.get('/', requirePermission('workflows:read'), async (req, res, next) => {
  try {
    const { project_id } = req.query as { project_id?: string };
    let query = supabaseAdmin
      .from('workflows')
      .select('*')
      .eq('org_id', req.auth.org_id)
      .order('name');

    if (project_id) query = query.or(`project_id.eq.${project_id},project_id.is.null`);

    const { data, error } = await query;
    if (error) throw error;
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// GET /workflows/:id
workflowRoutes.get('/:id', requirePermission('workflows:read'), validate(idParamSchema, 'params'), async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('workflows')
      .select('*')
      .eq('id', req.params['id'])
      .single();

    if (error || !data) throw new NotFoundError('Workflow');
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// POST /workflows
workflowRoutes.post('/', requirePermission('workflows:create'), validate(createWorkflowSchema), async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('workflows')
      .insert({ ...req.body, org_id: req.auth.org_id, status: 'draft', created_by: req.auth.user_id })
      .select()
      .single();

    if (error) throw error;
    sendCreated(res, data);
  } catch (err) {
    next(err);
  }
});

// POST /workflows/:id/trigger — manually trigger a workflow run
workflowRoutes.post(
  '/:id/trigger',
  requirePermission('workflows:trigger'),
  validate(idParamSchema, 'params'),
  validate(triggerSchema),
  async (req, res, next) => {
    try {
      const { data: workflow, error } = await supabaseAdmin
        .from('workflows')
        .select('*')
        .eq('id', req.params['id'])
        .eq('status', 'active')
        .single();

      if (error || !workflow) throw new NotFoundError('Workflow');

      // Create a workflow run record
      const { data: run, error: runError } = await supabaseAdmin
        .from('workflow_runs')
        .insert({
          workflow_id: workflow.id,
          project_id: workflow.project_id,
          triggered_by: req.auth.user_id,
          trigger_type: 'manual',
          status: 'running',
          input_data: req.body.input_data,
        })
        .select()
        .single();

      if (runError) throw runError;

      // If workflow has an n8n_workflow_id, trigger it via n8n webhook
      if (workflow.n8n_workflow_id && env.N8N_BASE_URL) {
        fetch(`${env.N8N_BASE_URL}/webhook/${workflow.n8n_workflow_id}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-27Group-Run-Id': run.id },
          body: JSON.stringify({ run_id: run.id, input_data: req.body.input_data }),
        }).catch((err) => logger.warn('n8n trigger failed', { error: (err as Error).message }));
      }

      sendCreated(res, { run_id: run.id, status: 'triggered' });
    } catch (err) {
      next(err);
    }
  }
);

// GET /workflows/:id/runs
workflowRoutes.get('/:id/runs', requirePermission('workflows:read'), validate(idParamSchema, 'params'), async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('workflow_runs')
      .select('*')
      .eq('workflow_id', req.params['id'])
      .order('started_at', { ascending: false })
      .limit(50);

    if (error) throw error;
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});
