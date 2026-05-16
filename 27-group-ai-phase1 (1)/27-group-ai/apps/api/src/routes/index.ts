// ============================================================
// 27 GROUP AI — ROUTE REGISTRY
// ============================================================
import { Router } from 'express';
import { authRoutes } from './auth.routes.js';
import { projectRoutes } from './projects.routes.js';
import { agentRoutes } from './agents.routes.js';
import { taskRoutes } from './tasks.routes.js';
import { approvalRoutes } from './approvals.routes.js';
import { userRoutes } from './users.routes.js';
import { reportRoutes } from './reports.routes.js';
import { workflowRoutes } from './workflows.routes.js';
import { authenticate } from '../middleware/auth.js';
import { approvalService } from '../services/approval.service.js';
import { sendSuccess } from '../utils/response.js';
import { env } from '../config/env.js';

const router = Router();

// ─── Public routes ────────────────────────────────────────────
router.use('/auth', authRoutes);

// ─── Health check ─────────────────────────────────────────────
router.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: '27-group-ai-api', version: '1.0.0', timestamp: new Date().toISOString() });
});

// ─── Internal cron endpoints (protected by header secret) ────
router.post('/internal/expire-approvals', async (req, res, next) => {
  try {
    const secret = req.headers['x-internal-secret'];
    if (secret !== env.WEBHOOK_SIGNATURE_SECRET) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const count = await approvalService.expireOverdue();
    sendSuccess(res, { expired_count: count });
  } catch (err) {
    next(err);
  }
});

// ─── Protected routes ─────────────────────────────────────────
router.use(authenticate);
router.use('/projects', projectRoutes);
router.use('/agents', agentRoutes);
router.use('/tasks', taskRoutes);
router.use('/approvals', approvalRoutes);
router.use('/workflows', workflowRoutes);
router.use('/users', userRoutes);
router.use('/reports', reportRoutes);

export { router };
