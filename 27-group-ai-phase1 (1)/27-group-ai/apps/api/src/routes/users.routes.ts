import { Router } from 'express';
import { z } from 'zod';
import { validate, idParamSchema } from '../middleware/validate.js';
import { requirePermission } from '../middleware/rbac.js';
import { supabaseAdmin } from '../config/supabase.js';
import { sendSuccess, sendCreated } from '../utils/response.js';
import { NotFoundError, ConflictError } from '../utils/errors.js';

export const userRoutes = Router();

// GET /users
userRoutes.get('/', requirePermission('users:read'), async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('users')
      .select('id, full_name, email, avatar_url, is_active, last_seen_at, created_at')
      .eq('org_id', req.auth.org_id)
      .order('full_name');

    if (error) throw error;
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// POST /users/invite
userRoutes.post('/invite', requirePermission('users:invite'), validate(z.object({
  email: z.string().email(),
  full_name: z.string().min(1),
  role_name: z.string().min(1).default('viewer'),
  project_id: z.string().uuid().optional(),
})), async (req, res, next) => {
  try {
    const { email, full_name, role_name, project_id } = req.body;

    // Check not already a member
    const { data: existing } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('email', email)
      .eq('org_id', req.auth.org_id)
      .maybeSingle();

    if (existing) throw new ConflictError(`User with email ${email} is already a member`);

    // Create Supabase auth user
    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.inviteUserByEmail(email);
    if (authError) throw authError;

    // Create profile
    const { data: profile } = await supabaseAdmin
      .from('users')
      .insert({ id: authUser.user.id, org_id: req.auth.org_id, full_name, email })
      .select()
      .single();

    // Find role and assign
    const { data: role } = await supabaseAdmin
      .from('roles')
      .select('id')
      .eq('org_id', req.auth.org_id)
      .eq('name', role_name)
      .single();

    if (role) {
      await supabaseAdmin.from('user_roles').insert({
        user_id: authUser.user.id,
        role_id: role.id,
        project_id: project_id ?? null,
        granted_by: req.auth.user_id,
      });
    }

    sendCreated(res, { message: `Invitation sent to ${email}`, user_id: authUser.user.id });
  } catch (err) {
    next(err);
  }
});
