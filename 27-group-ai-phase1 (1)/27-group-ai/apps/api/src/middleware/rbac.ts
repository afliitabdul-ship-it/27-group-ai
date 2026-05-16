// ============================================================
// 27 GROUP AI — RBAC MIDDLEWARE
// Permission checks for every protected route
// ============================================================
import type { Request, Response, NextFunction } from 'express';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import type { Permission } from '@27group/shared-types';

/**
 * requirePermission(perm)
 * Middleware factory — checks if the authenticated user holds the given permission.
 * Supports wildcards: if user has "tasks:*" they pass "tasks:create" check.
 * Super admins with "*" permission pass all checks.
 */
export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      return next(new UnauthorizedError());
    }

    const { permissions } = req.auth;
    const hasPermission = checkPermission(permissions, permission);

    if (!hasPermission) {
      return next(new ForbiddenError(`Missing permission: ${permission}`));
    }

    next();
  };
}

/**
 * requireProjectAccess
 * Ensures user has access to the project specified in :projectId param or body.
 */
export function requireProjectAccess(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    return next(new UnauthorizedError());
  }

  const projectId =
    req.params['projectId'] ??
    req.params['id'] ??
    String(req.body?.project_id ?? '');

  if (!projectId) return next();

  const { project_roles, permissions } = req.auth;

  // Super admins bypass project access check
  if (permissions.includes('*' as Permission)) return next();

  // Check if user has any role on this project
  const hasAccess = Object.prototype.hasOwnProperty.call(project_roles, projectId);

  if (!hasAccess) {
    return next(new ForbiddenError('You do not have access to this project'));
  }

  // Attach project_id to request for downstream use
  req.project_id = projectId;
  next();
}

/**
 * checkPermission
 * Core permission resolution logic.
 * Supports: exact match, wildcard match, global wildcard.
 */
export function checkPermission(held: Permission[], required: Permission): boolean {
  if (held.includes('*' as Permission)) return true;

  for (const perm of held) {
    if (perm === required) return true;

    // Check wildcard: "tasks:*" covers "tasks:create"
    if (perm.endsWith(':*')) {
      const resource = perm.slice(0, -2);
      if (required.startsWith(`${resource}:`)) return true;
    }
  }

  return false;
}
