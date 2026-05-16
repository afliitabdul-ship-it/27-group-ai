import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { supabaseAdmin } from '../config/supabase.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { UnauthorizedError } from '../utils/errors.js';

export const authRoutes = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

// POST /auth/login
authRoutes.post('/login', validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body as z.infer<typeof loginSchema>;

    const { data, error } = await supabaseAdmin.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      throw new UnauthorizedError('Invalid email or password');
    }

    // Load user profile
    const { data: profile } = await supabaseAdmin
      .from('users')
      .select('id, full_name, email, org_id')
      .eq('id', data.user.id)
      .single();

    sendSuccess(res, {
      user: {
        id: data.user.id,
        email: data.user.email,
        full_name: profile?.full_name ?? '',
        org_id: profile?.org_id ?? '',
      },
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at: data.session.expires_at ?? 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /auth/logout
authRoutes.post('/logout', authenticate, async (req, res, next) => {
  try {
    const token = req.headers.authorization?.slice(7) ?? '';
    await supabaseAdmin.auth.admin.signOut(token);
    sendSuccess(res, { message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
});

// GET /auth/me
authRoutes.get('/me', authenticate, async (req, res, next) => {
  try {
    const { data: user } = await supabaseAdmin
      .from('users')
      .select('id, full_name, email, avatar_url, org_id')
      .eq('id', req.auth.user_id)
      .single();

    sendSuccess(res, {
      user,
      permissions: req.auth.permissions,
      roles: req.auth.roles,
      project_roles: req.auth.project_roles,
    });
  } catch (err) {
    next(err);
  }
});
