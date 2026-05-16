-- ============================================================
-- 27 GROUP AI — SEED: BUILT-IN ROLES (Migration 003)
-- Run after creating your first organization.
-- Replace 'YOUR_ORG_ID' with the actual org UUID.
-- ============================================================

-- This is a template — the actual seeding is done via the
-- setup script which substitutes ORG_ID automatically.

-- ─── FUNCTION: Seed roles for a new org ──────────────────────
CREATE OR REPLACE FUNCTION seed_org_roles(p_org_id UUID)
RETURNS VOID AS $$
BEGIN
  -- Super Admin (global, full access)
  INSERT INTO roles (org_id, name, scope, permissions) VALUES
  (p_org_id, 'super_admin', 'global', '["*"]'::jsonb)
  ON CONFLICT (org_id, name) DO NOTHING;

  -- Project Manager (project scope)
  INSERT INTO roles (org_id, name, scope, permissions) VALUES
  (p_org_id, 'project_manager', 'project', '[
    "projects:read", "projects:update",
    "agents:read", "agents:execute",
    "tasks:read", "tasks:create", "tasks:update",
    "workflows:read", "workflows:trigger",
    "approvals:read", "approvals:approve", "approvals:reject",
    "reports:read", "reports:export",
    "users:read"
  ]'::jsonb)
  ON CONFLICT (org_id, name) DO NOTHING;

  -- Operator (project scope)
  INSERT INTO roles (org_id, name, scope, permissions) VALUES
  (p_org_id, 'operator', 'project', '[
    "projects:read",
    "agents:read",
    "tasks:read", "tasks:create",
    "approvals:read",
    "reports:read"
  ]'::jsonb)
  ON CONFLICT (org_id, name) DO NOTHING;

  -- Viewer (project scope, read-only)
  INSERT INTO roles (org_id, name, scope, permissions) VALUES
  (p_org_id, 'viewer', 'project', '[
    "projects:read",
    "tasks:read",
    "reports:read"
  ]'::jsonb)
  ON CONFLICT (org_id, name) DO NOTHING;
END;
$$ LANGUAGE plpgsql;

-- ─── FUNCTION: Bootstrap first org + admin user ──────────────
CREATE OR REPLACE FUNCTION bootstrap_platform(
  p_org_name    TEXT,
  p_org_slug    TEXT,
  p_admin_email TEXT,
  p_admin_name  TEXT
) RETURNS JSON AS $$
DECLARE
  v_org_id  UUID;
  v_user_id UUID;
  v_role_id UUID;
BEGIN
  -- Create org
  INSERT INTO organizations (name, slug)
  VALUES (p_org_name, p_org_slug)
  RETURNING id INTO v_org_id;

  -- Seed built-in roles
  PERFORM seed_org_roles(v_org_id);

  -- Get admin's auth.users id (must already exist via Supabase Auth)
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE email = p_admin_email;

  IF v_user_id IS NOT NULL THEN
    -- Create user profile
    INSERT INTO users (id, org_id, full_name, email)
    VALUES (v_user_id, v_org_id, p_admin_name, p_admin_email)
    ON CONFLICT (id) DO NOTHING;

    -- Assign super_admin role
    SELECT id INTO v_role_id FROM roles
    WHERE org_id = v_org_id AND name = 'super_admin';

    INSERT INTO user_roles (user_id, role_id, project_id, granted_by)
    VALUES (v_user_id, v_role_id, NULL, v_user_id)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN json_build_object(
    'org_id', v_org_id,
    'user_id', v_user_id,
    'status', 'bootstrapped'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
