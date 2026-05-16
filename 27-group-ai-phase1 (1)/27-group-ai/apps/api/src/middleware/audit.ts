// ============================================================
// 27 GROUP AI — AUDIT LOGGING MIDDLEWARE
// Auto-logs mutating operations to audit_logs table
// ============================================================
import type { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { logger } from '../utils/logger.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Map route patterns to entity types for the audit log
const ROUTE_ENTITY_MAP: Array<{ pattern: RegExp; entity_type: string; action_prefix: string }> = [
  { pattern: /\/projects/, entity_type: 'project', action_prefix: 'project' },
  { pattern: /\/agents/, entity_type: 'agent', action_prefix: 'agent' },
  { pattern: /\/tasks/, entity_type: 'task', action_prefix: 'task' },
  { pattern: /\/approvals/, entity_type: 'approval', action_prefix: 'approval' },
  { pattern: /\/workflows/, entity_type: 'workflow', action_prefix: 'workflow' },
  { pattern: /\/users/, entity_type: 'user', action_prefix: 'user' },
];

const HTTP_ACTION_MAP: Record<string, string> = {
  POST: 'created',
  PUT: 'updated',
  PATCH: 'updated',
  DELETE: 'deleted',
};

export function auditLog(req: Request, res: Response, next: NextFunction): void {
  if (!MUTATING_METHODS.has(req.method)) return next();

  // Capture response data by patching res.json
  const originalJson = res.json.bind(res);

  res.json = (body: unknown) => {
    // Fire-and-forget audit write after response
    if (res.statusCode < 400 && req.auth) {
      const entityMatch = ROUTE_ENTITY_MAP.find((m) => m.pattern.test(req.path));
      const entityId = (body as any)?.data?.id ?? req.params['id'] ?? 'unknown';
      const action = `${entityMatch?.action_prefix ?? 'unknown'}.${HTTP_ACTION_MAP[req.method] ?? req.method.toLowerCase()}`;

      supabaseAdmin
        .from('audit_logs')
        .insert({
          org_id: req.auth.org_id,
          project_id: req.project_id ?? null,
          actor_id: req.auth.user_id,
          actor_type: 'user',
          action,
          entity_type: entityMatch?.entity_type ?? 'unknown',
          entity_id: entityId,
          after: (body as any)?.data ?? null,
          ip_address: req.ip ?? null,
          user_agent: req.headers['user-agent'] ?? null,
        })
        .then(({ error }) => {
          if (error) logger.warn('Audit log write failed', { error: error.message, action });
        });
    }

    return originalJson(body);
  };

  next();
}
