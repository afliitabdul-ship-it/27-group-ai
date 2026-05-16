// ============================================================
// 27 GROUP AI — SUPABASE CLIENT INSTANCES
// ============================================================
import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

// ── Admin client (service role) ───────────────────────────────
// Use ONLY in server-side code. Has full DB access, bypasses RLS.
// NEVER expose this key to the browser.
export const supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// ── Anon client (respects RLS) ────────────────────────────────
// Use for operations scoped to a user's JWT.
export const supabaseAnon = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);

// ── User-scoped client factory ────────────────────────────────
// Creates a client authenticated as a specific user (for RLS enforcement).
export function createUserClient(accessToken: string) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
