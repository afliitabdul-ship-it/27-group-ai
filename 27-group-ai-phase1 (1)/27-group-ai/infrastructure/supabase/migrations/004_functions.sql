-- ============================================================
-- 27 GROUP AI — DATABASE FUNCTIONS (Migration 004)
-- ============================================================

-- ─── Auto-expire stale approvals ─────────────────────────────
-- Called by n8n cron every hour
CREATE OR REPLACE FUNCTION expire_stale_approvals()
RETURNS INT AS $$
DECLARE
  v_count INT;
BEGIN
  UPDATE approvals
  SET status = 'expired', updated_at = now()
  WHERE status = 'pending'
    AND expires_at IS NOT NULL
    AND expires_at < now();

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─── Get project summary stats ────────────────────────────────
CREATE OR REPLACE FUNCTION get_project_stats(p_project_id UUID)
RETURNS JSON AS $$
DECLARE
  v_tasks       JSON;
  v_approvals   INT;
  v_agents      INT;
BEGIN
  SELECT json_agg(json_build_object('status', status, 'count', cnt))
  INTO v_tasks
  FROM (
    SELECT status, COUNT(*) as cnt
    FROM tasks
    WHERE project_id = p_project_id
    GROUP BY status
  ) t;

  SELECT COUNT(*) INTO v_approvals
  FROM approvals
  WHERE project_id = p_project_id AND status = 'pending';

  SELECT COUNT(*) INTO v_agents
  FROM agents
  WHERE (project_id = p_project_id OR project_id IS NULL)
    AND status = 'active';

  RETURN json_build_object(
    'tasks_by_status', COALESCE(v_tasks, '[]'::json),
    'pending_approvals', v_approvals,
    'active_agents', v_agents
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- ─── Platform-wide summary for dashboard ─────────────────────
CREATE OR REPLACE FUNCTION get_platform_summary(p_org_id UUID)
RETURNS JSON AS $$
BEGIN
  RETURN (
    SELECT json_build_object(
      'active_projects',    (SELECT COUNT(*) FROM projects WHERE org_id = p_org_id AND status = 'active'),
      'active_agents',      (SELECT COUNT(*) FROM agents WHERE org_id = p_org_id AND status = 'active'),
      'total_tasks',        (SELECT COUNT(*) FROM tasks WHERE org_id = p_org_id),
      'pending_approvals',  (SELECT COUNT(*) FROM approvals WHERE org_id = p_org_id AND status = 'pending'),
      'tasks_completed_7d', (SELECT COUNT(*) FROM tasks WHERE org_id = p_org_id
                              AND status = 'completed'
                              AND completed_at > now() - INTERVAL '7 days'),
      'generated_at',       now()
    )
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- ─── Search notifications for a user ─────────────────────────
CREATE OR REPLACE FUNCTION get_unread_count(p_user_id UUID)
RETURNS INT AS $$
  SELECT COUNT(*)::INT FROM notifications
  WHERE user_id = p_user_id AND is_read = false;
$$ LANGUAGE sql STABLE SECURITY DEFINER;
