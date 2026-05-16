import { Router } from 'express';
import { z } from 'zod';
import { validate, idParamSchema } from '../middleware/validate.js';
import { requirePermission } from '../middleware/rbac.js';
import { auditLog } from '../middleware/audit.js';
import { supabaseAdmin } from '../config/supabase.js';
import { agentFactory } from '../agents/base/AgentFactory.js';
import { TaskRunner } from '../agents/base/TaskRunner.js';
import { sendSuccess, sendCreated } from '../utils/response.js';
import { NotFoundError } from '../utils/errors.js';
import { v4 as uuidv4 } from 'uuid';

export const agentRoutes = Router();
agentRoutes.use(auditLog);

const createAgentSchema = z.object({
  name: z.string().min(1).max(100),
  role: z.string().min(1),
  goal: z.string().min(1),
  backstory: z.string().optional(),
  tools: z.array(z.string()).default([]),
  model: z.string().default('gpt-4o'),
  temperature: z.number().min(0).max(2).default(0.3),
  max_iter: z.number().int().min(1).max(25).default(10),
  allow_delegation: z.boolean().default(false),
  project_id: z.string().uuid().optional(),
  config: z.record(z.unknown()).default({}),
});

const executeSchema = z.object({
  task_description: z.string().min(1),
  input_data: z.record(z.unknown()).optional().default({}),
  context: z.record(z.unknown()).optional().default({}),
  project_id: z.string().uuid(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
});

// GET /agents
agentRoutes.get('/', requirePermission('agents:read'), async (req, res, next) => {
  try {
    const { project_id } = req.query as { project_id?: string };
    let query = supabaseAdmin
      .from('agents')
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

// GET /agents/:id
agentRoutes.get('/:id', requirePermission('agents:read'), validate(idParamSchema, 'params'), async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('agents')
      .select('*')
      .eq('id', req.params['id'])
      .single();

    if (error || !data) throw new NotFoundError('Agent');
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// POST /agents — create agent definition
agentRoutes.post('/', requirePermission('agents:create'), validate(createAgentSchema), async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('agents')
      .insert({ ...req.body, org_id: req.auth.org_id })
      .select()
      .single();

    if (error) throw error;
    sendCreated(res, data);
  } catch (err) {
    next(err);
  }
});

// PUT /agents/:id
agentRoutes.put('/:id', requirePermission('agents:update'), validate(idParamSchema, 'params'), async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('agents')
      .update({ ...req.body, updated_at: new Date().toISOString() })
      .eq('id', req.params['id'])
      .select()
      .single();

    if (error || !data) throw new NotFoundError('Agent');
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// POST /agents/:id/execute — dispatch an agent task
agentRoutes.post(
  '/:id/execute',
  requirePermission('agents:execute'),
  validate(idParamSchema, 'params'),
  validate(executeSchema),
  async (req, res, next) => {
    try {
      const agent_id = req.params['id']!;
      const { task_description, input_data, project_id, priority } = req.body;

      // 1. Create a task record
      const { data: task, error: taskError } = await supabaseAdmin
        .from('tasks')
        .insert({
          org_id: req.auth.org_id,
          project_id,
          agent_id,
          title: task_description.slice(0, 100),
          description: task_description,
          task_type: 'agent_task',
          priority,
          status: 'pending',
          input_data: input_data ?? {},
          requires_approval: true,
          created_by: req.auth.user_id,
        })
        .select()
        .single();

      if (taskError) throw taskError;

      // 2. Load agent instance
      const agentInstance = await agentFactory.create(agent_id, {
        org_id: req.auth.org_id,
        project_id,
        approval_required: true,
        user_id: req.auth.user_id,
      });

      // 3. Run async (don't block the HTTP response)
      const context = {
        org_id: req.auth.org_id,
        project_id,
        task_id: task.id,
        user_id: req.auth.user_id,
        approval_required: true,
      };

      // Fire-and-forget (real implementation would use a job queue)
      TaskRunner.run(agentInstance, task.id, task_description, context).catch((err) => {
        console.error('TaskRunner error:', err);
      });

      // Return immediately with task ID
      sendCreated(res, {
        task_id: task.id,
        status: 'dispatched',
        message: 'Agent task dispatched. Monitor status via GET /tasks/:id',
      });
    } catch (err) {
      next(err);
    }
  }
);
