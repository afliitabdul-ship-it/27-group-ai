// ============================================================
// 27 GROUP AI — AUTH MIDDLEWARE
// Validates Supabase JWT and attaches AuthContext to request
// ============================================================
import type { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { UnauthorizedError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import type { AuthContext, Permission } from '@27group/shared-types';

// Extend Express Request with auth context
declare global {
  namespace Express {
    interface Request {
      auth: AuthContext;
      project_id?: string;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedError('No Bearer token provided');
    }

    const token = authHeader.slice(7);

    // Verify JWT with Supabase
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !user) {
      throw new UnauthorizedError('Invalid or expired token');
    }

    // Load user's roles and build auth context
    const { data: userRoles, error: rolesError } = await supabaseAdmin
      .from('user_roles')
      .select(`
        role_id,
        project_id,
        roles (
          name,
          scope,
          permissions
        )
      `)
      .eq('user_id', user.id)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`);

    if (rolesError) {
      logger.error('Failed to load user roles', { user_id: user.id, error: rolesError });
      throw new UnauthorizedError('Could not resolve user permissions');
    }

    // Build flat permission set + project role map
    const permissions = new Set<Permission>();
    const projectRoles: Record<string, string[]> = {};

    for (const ur of userRoles ?? []) {
      const role = (ur as any).roles;
      if (!role) continue;

      // Add permissions from this role
      for (const perm of role.permissions as Permission[]) {
        permissions.add(perm);
      }

      // Track per-project roles
      if (ur.project_id) {
        if (!projectRoles[ur.project_id]) {
          projectRoles[ur.project_id] = [];
        }
        projectRoles[ur.project_id].push(role.name as string);
      }
    }

    // Get user's org_id
    const { data: userRecord } = await supabaseAdmin
      .from('users')
      .select('org_id')
      .eq('id', user.id)
      .single();

    req.auth = {
      user_id: user.id,
      org_id: userRecord?.org_id ?? '',
      email: user.email ?? '',
      roles: (userRoles ?? []).map((ur: any) => ur.roles?.name).filter(Boolean),
      project_roles: projectRoles,
      permissions: Array.from(permissions),
    };

    next();
  } catch (err) {
    next(err);
  }
}

// Optional auth — doesn't fail if no token, but attaches context if present
export async function optionalAuthenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return next();
  }
  return authenticate(req, res, next);
}
