import { Router } from 'express';
import { z } from 'zod';
import { validate, idParamSchema, paginationSchema } from '../middleware/validate.js';
import { requirePermission, requireProjectAccess } from '../middleware/rbac.js';
import { auditLog } from '../middleware/audit.js';
import { supabaseAdmin } from '../config/supabase.js';
import { sendSuccess, sendCreated, buildPaginationMeta, parsePagination } from '../utils/response.js';
import { NotFoundError } from '../utils/errors.js';

export const projectRoutes = Router();
projectRoutes.use(auditLog);

const createProjectSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(50).regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, numbers, hyphens only'),
  vertical: z.enum(['real_estate','cars','home_services','logistics','ecommerce','digital_brokerage','grocery_delivery','used_furniture']),
  config: z.record(z.unknown()).optional().default({}),
  meta: z.record(z.unknown()).optional().default({}),
});

const updateProjectSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  status: z.enum(['active', 'paused', 'archived']).optional(),
  config: z.record(z.unknown()).optional(),
  meta: z.record(z.unknown()).optional(),
});

// GET /projects
projectRoutes.get('/', requirePermission('projects:read'), async (req, res, next) => {
  try {
    const { page, limit } = parsePagination(req.query as any);
    const { permissions, org_id, project_roles } = req.auth;

    let query = supabaseAdmin
      .from('projects')
      .select('*', { count: 'exact' })
      .eq('org_id', org_id)
      .order('created_at', { ascending: false })
      .range((page - 1) * limit, page * limit - 1);

    // Non-admins only see their assigned projects
    if (!permissions.includes('*' as any)) {
      const allowedIds = Object.keys(project_roles);
      if (allowedIds.length === 0) {
        return sendSuccess(res, [], buildPaginationMeta(0, page, limit));
      }
      query = query.in('id', allowedIds);
    }

    const { data, error, count } = await query;
    if (error) throw error;
    sendSuccess(res, data, buildPaginationMeta(count ?? 0, page, limit));
  } catch (err) {
    next(err);
  }
});

// GET /projects/:id
projectRoutes.get('/:id', requirePermission('projects:read'), requireProjectAccess, async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('projects')
      .select('*')
      .eq('id', req.params['id'])
      .single();

    if (error || !data) throw new NotFoundError('Project');
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// GET /projects/:id/stats
projectRoutes.get('/:id/stats', requirePermission('projects:read'), requireProjectAccess, async (req, res, next) => {
  try {
    const id = req.params['id']!;

    const [tasks, approvals, agents] = await Promise.all([
      supabaseAdmin.from('tasks').select('status', { count: 'exact' }).eq('project_id', id),
      supabaseAdmin.from('approvals').select('status', { count: 'exact' }).eq('project_id', id).eq('status', 'pending'),
      supabaseAdmin.from('agents').select('id', { count: 'exact' }).or(`project_id.eq.${id},project_id.is.null`).eq('status', 'active'),
    ]);

    sendSuccess(res, {
      total_tasks: tasks.count ?? 0,
      pending_approvals: approvals.count ?? 0,
      active_agents: agents.count ?? 0,
      tasks_by_status: tasks.data?.reduce((acc: any, t: any) => {
        acc[t.status] = (acc[t.status] ?? 0) + 1;
        return acc;
      }, {}),
    });
  } catch (err) {
    next(err);
  }
});

// POST /projects
projectRoutes.post('/', requirePermission('projects:create'), validate(createProjectSchema), async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('projects')
      .insert({ ...req.body, org_id: req.auth.org_id })
      .select()
      .single();

    if (error) throw error;
    sendCreated(res, data);
  } catch (err) {
    next(err);
  }
});

// PUT /projects/:id
projectRoutes.put('/:id', requirePermission('projects:update'), requireProjectAccess, validate(updateProjectSchema), async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('projects')
      .update({ ...req.body, updated_at: new Date().toISOString() })
      .eq('id', req.params['id'])
      .select()
      .single();

    if (error || !data) throw new NotFoundError('Project');
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});
