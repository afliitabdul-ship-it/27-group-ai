import { Router } from 'express';
import { z } from 'zod';
import { validate, idParamSchema, paginationSchema } from '../middleware/validate.js';
import { requirePermission } from '../middleware/rbac.js';
import { auditLog } from '../middleware/audit.js';
import { supabaseAdmin } from '../config/supabase.js';
import { sendSuccess, sendCreated, buildPaginationMeta, parsePagination } from '../utils/response.js';
import { NotFoundError } from '../utils/errors.js';

export const taskRoutes = Router();
taskRoutes.use(auditLog);

const createTaskSchema = z.object({
  project_id: z.string().uuid(),
  title: z.string().min(1).max(200),
  description: z.string().min(1),
  task_type: z.enum(['agent_task', 'human_task', 'hybrid']),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  agent_id: z.string().uuid().optional(),
  assigned_to: z.string().uuid().optional(),
  input_data: z.record(z.unknown()).optional().default({}),
  context: z.record(z.unknown()).optional().default({}),
  requires_approval: z.boolean().default(true),
  due_at: z.string().datetime().optional(),
  parent_task_id: z.string().uuid().optional(),
});

// GET /tasks
taskRoutes.get('/', requirePermission('tasks:read'), validate(paginationSchema, 'query'), async (req, res, next) => {
  try {
    const { page, limit } = parsePagination(req.query as any);
    const { status, project_id, agent_id, priority } = req.query as Record<string, string>;

    let query = supabaseAdmin
      .from('tasks')
      .select('*, agent:agent_id(id, name, role), assignee:assigned_to(id, full_name, email)', { count: 'exact' })
      .eq('org_id', req.auth.org_id)
      .order('created_at', { ascending: false })
      .range((page - 1) * limit, page * limit - 1);

    if (status) query = query.eq('status', status);
    if (project_id) query = query.eq('project_id', project_id);
    if (agent_id) query = query.eq('agent_id', agent_id);
    if (priority) query = query.eq('priority', priority);

    const { data, error, count } = await query;
    if (error) throw error;
    sendSuccess(res, data, buildPaginationMeta(count ?? 0, page, limit));
  } catch (err) {
    next(err);
  }
});

// GET /tasks/:id
taskRoutes.get('/:id', requirePermission('tasks:read'), validate(idParamSchema, 'params'), async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('tasks')
      .select('*, agent:agent_id(id, name, role), assignee:assigned_to(id, full_name, email)')
      .eq('id', req.params['id'])
      .single();

    if (error || !data) throw new NotFoundError('Task');
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// POST /tasks
taskRoutes.post('/', requirePermission('tasks:create'), validate(createTaskSchema), async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('tasks')
      .insert({ ...req.body, org_id: req.auth.org_id, status: 'pending', created_by: req.auth.user_id })
      .select()
      .single();

    if (error) throw error;
    sendCreated(res, data);
  } catch (err) {
    next(err);
  }
});

// PUT /tasks/:id
taskRoutes.put('/:id', requirePermission('tasks:update'), validate(idParamSchema, 'params'), async (req, res, next) => {
  try {
    const allowedUpdates = ['title', 'description', 'priority', 'assigned_to', 'status', 'due_at'];
    const updates = Object.fromEntries(
      Object.entries(req.body as Record<string, unknown>).filter(([k]) => allowedUpdates.includes(k))
    );

    const { data, error } = await supabaseAdmin
      .from('tasks')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', req.params['id'])
      .select()
      .single();

    if (error || !data) throw new NotFoundError('Task');
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// POST /tasks/:id/retry
taskRoutes.post('/:id/retry', requirePermission('tasks:update'), validate(idParamSchema, 'params'), async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('tasks')
      .update({ status: 'pending', started_at: null, completed_at: null, output_data: {} })
      .eq('id', req.params['id'])
      .in('status', ['failed', 'rejected'])
      .select()
      .single();

    if (error || !data) throw new NotFoundError('Task');
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});
