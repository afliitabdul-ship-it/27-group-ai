-- ============================================================
-- 27 GROUP AI — ROW LEVEL SECURITY POLICIES (Migration 002)
-- Every table is locked by org_id. Users only see their data.
-- ============================================================

-- ─── Helper function: get current user's org_id ───────────────
CREATE OR REPLACE FUNCTION auth_org_id() RETURNS UUID AS $$
  SELECT org_id FROM users WHERE id = auth.uid()
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ─── Helper function: check if user has global role ──────────
CREATE OR REPLACE FUNCTION is_super_admin() RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_roles ur
    JOIN roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid()
      AND r.name = 'super_admin'
      AND r.scope = 'global'
      AND (ur.expires_at IS NULL OR ur.expires_at > now())
  )
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ─── Helper function: check project access ───────────────────
CREATE OR REPLACE FUNCTION has_project_access(p_id UUID) RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = auth.uid()
      AND project_id = p_id
      AND (expires_at IS NULL OR expires_at > now())
  ) OR is_super_admin()
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ══════════════════════════════════════════════════════════════
-- ORGANIZATIONS
-- ══════════════════════════════════════════════════════════════
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org_member_read" ON organizations
  FOR SELECT USING (id = auth_org_id());

CREATE POLICY "super_admin_all" ON organizations
  FOR ALL USING (is_super_admin());

-- ══════════════════════════════════════════════════════════════
-- PROJECTS
-- ══════════════════════════════════════════════════════════════
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "project_org_isolation" ON projects
  FOR SELECT USING (
    org_id = auth_org_id()
    AND (is_super_admin() OR has_project_access(id))
  );

CREATE POLICY "project_super_admin_write" ON projects
  FOR INSERT WITH CHECK (org_id = auth_org_id() AND is_super_admin());

CREATE POLICY "project_manager_update" ON projects
  FOR UPDATE USING (org_id = auth_org_id() AND has_project_access(id));

-- ══════════════════════════════════════════════════════════════
-- USERS
-- ══════════════════════════════════════════════════════════════
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_org_read" ON users
  FOR SELECT USING (org_id = auth_org_id());

CREATE POLICY "user_self_update" ON users
  FOR UPDATE USING (id = auth.uid());

CREATE POLICY "super_admin_user_all" ON users
  FOR ALL USING (is_super_admin());

-- ══════════════════════════════════════════════════════════════
-- ROLES
-- ══════════════════════════════════════════════════════════════
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "role_org_read" ON roles
  FOR SELECT USING (org_id = auth_org_id());

CREATE POLICY "role_super_admin_write" ON roles
  FOR ALL USING (org_id = auth_org_id() AND is_super_admin());

-- ══════════════════════════════════════════════════════════════
-- USER_ROLES
-- ══════════════════════════════════════════════════════════════
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_role_read_own" ON user_roles
  FOR SELECT USING (user_id = auth.uid() OR is_super_admin());

CREATE POLICY "user_role_super_admin_write" ON user_roles
  FOR ALL USING (is_super_admin());

-- ══════════════════════════════════════════════════════════════
-- AGENTS
-- ══════════════════════════════════════════════════════════════
ALTER TABLE agents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "agent_org_read" ON agents
  FOR SELECT USING (
    org_id = auth_org_id()
    AND (project_id IS NULL OR has_project_access(project_id))
  );

CREATE POLICY "agent_super_admin_write" ON agents
  FOR INSERT WITH CHECK (org_id = auth_org_id() AND is_super_admin());

CREATE POLICY "agent_project_manager_update" ON agents
  FOR UPDATE USING (
    org_id = auth_org_id()
    AND (project_id IS NULL OR has_project_access(project_id))
  );

-- ══════════════════════════════════════════════════════════════
-- TASKS
-- ══════════════════════════════════════════════════════════════
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "task_project_read" ON tasks
  FOR SELECT USING (
    org_id = auth_org_id()
    AND has_project_access(project_id)
  );

CREATE POLICY "task_project_write" ON tasks
  FOR INSERT WITH CHECK (
    org_id = auth_org_id()
    AND has_project_access(project_id)
  );

CREATE POLICY "task_project_update" ON tasks
  FOR UPDATE USING (
    org_id = auth_org_id()
    AND has_project_access(project_id)
  );

-- ══════════════════════════════════════════════════════════════
-- APPROVALS
-- ══════════════════════════════════════════════════════════════
ALTER TABLE approvals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "approval_project_read" ON approvals
  FOR SELECT USING (
    org_id = auth_org_id()
    AND has_project_access(project_id)
  );

CREATE POLICY "approval_project_write" ON approvals
  FOR INSERT WITH CHECK (
    org_id = auth_org_id()
    AND has_project_access(project_id)
  );

CREATE POLICY "approval_reviewer_update" ON approvals
  FOR UPDATE USING (
    org_id = auth_org_id()
    AND (
      assigned_to = auth.uid()
      OR is_super_admin()
      OR EXISTS (
        SELECT 1 FROM user_roles ur
        JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = auth.uid()
          AND ur.project_id = approvals.project_id
          AND r.permissions ? 'approvals:approve'
      )
    )
  );

-- ══════════════════════════════════════════════════════════════
-- WORKFLOWS
-- ══════════════════════════════════════════════════════════════
ALTER TABLE workflows ENABLE ROW LEVEL SECURITY;

CREATE POLICY "workflow_org_read" ON workflows
  FOR SELECT USING (
    org_id = auth_org_id()
    AND (project_id IS NULL OR has_project_access(project_id))
  );

CREATE POLICY "workflow_org_write" ON workflows
  FOR ALL USING (org_id = auth_org_id() AND is_super_admin());

-- ══════════════════════════════════════════════════════════════
-- WORKFLOW RUNS
-- ══════════════════════════════════════════════════════════════
ALTER TABLE workflow_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "workflow_run_project_read" ON workflow_runs
  FOR SELECT USING (has_project_access(project_id));

-- ══════════════════════════════════════════════════════════════
-- NOTIFICATIONS
-- ══════════════════════════════════════════════════════════════
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "notification_own_read" ON notifications
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "notification_own_update" ON notifications
  FOR UPDATE USING (user_id = auth.uid());

-- System/API can insert notifications (service role bypasses RLS)

-- ══════════════════════════════════════════════════════════════
-- AUDIT LOGS
-- ══════════════════════════════════════════════════════════════
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit_org_read" ON audit_logs
  FOR SELECT USING (org_id = auth_org_id() AND is_super_admin());

-- Audit logs are INSERT-only from service role — no user INSERT policy needed

-- ══════════════════════════════════════════════════════════════
-- INTEGRATIONS
-- ══════════════════════════════════════════════════════════════
ALTER TABLE integrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "integration_org_read" ON integrations
  FOR SELECT USING (org_id = auth_org_id());

CREATE POLICY "integration_super_admin_write" ON integrations
  FOR ALL USING (org_id = auth_org_id() AND is_super_admin());

-- ══════════════════════════════════════════════════════════════
-- REALTIME SUBSCRIPTIONS
-- Allow users to subscribe to their own notifications and
-- project-scoped approval updates
-- ══════════════════════════════════════════════════════════════
BEGIN;
  -- Enable realtime on key tables
  ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
  ALTER PUBLICATION supabase_realtime ADD TABLE approvals;
  ALTER PUBLICATION supabase_realtime ADD TABLE tasks;
COMMIT;
