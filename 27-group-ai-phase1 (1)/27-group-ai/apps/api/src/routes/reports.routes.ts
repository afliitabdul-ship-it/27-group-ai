import { Router } from 'express';
import { requirePermission } from '../middleware/rbac.js';
import { supabaseAdmin } from '../config/supabase.js';
import { sendSuccess } from '../utils/response.js';

export const reportRoutes = Router();

// GET /reports/summary — platform-wide metrics
reportRoutes.get('/summary', requirePermission('reports:read'), async (req, res, next) => {
  try {
    const org_id = req.auth.org_id;

    const [projects, agents, tasks, pendingApprovals] = await Promise.all([
      supabaseAdmin.from('projects').select('id', { count: 'exact' }).eq('org_id', org_id).eq('status', 'active'),
      supabaseAdmin.from('agents').select('id', { count: 'exact' }).eq('org_id', org_id).eq('status', 'active'),
      supabaseAdmin.from('tasks').select('status', { count: 'exact' }).eq('org_id', org_id),
      supabaseAdmin.from('approvals').select('id', { count: 'exact' }).eq('org_id', org_id).eq('status', 'pending'),
    ]);

    const tasksByStatus = tasks.data?.reduce((acc: any, t: any) => {
      acc[t.status] = (acc[t.status] ?? 0) + 1;
      return acc;
    }, {});

    sendSuccess(res, {
      active_projects: projects.count ?? 0,
      active_agents: agents.count ?? 0,
      total_tasks: tasks.count ?? 0,
      tasks_by_status: tasksByStatus ?? {},
      pending_approvals: pendingApprovals.count ?? 0,
      generated_at: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});
