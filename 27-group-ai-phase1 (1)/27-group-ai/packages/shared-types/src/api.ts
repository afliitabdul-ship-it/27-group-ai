// ============================================================
// 27 GROUP AI — API TYPES
// ============================================================

// ─── Standard API Response Envelope ─────────────────────────

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiError {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  has_more: boolean;
  cursor?: string;
}

// ─── Error Codes ─────────────────────────────────────────────

export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'
  | 'BAD_REQUEST'
  | 'SERVICE_UNAVAILABLE'
  | 'AGENT_ERROR'
  | 'APPROVAL_REQUIRED'
  | 'APPROVAL_EXPIRED';

// ─── Pagination Query Params ─────────────────────────────────

export interface PaginationQuery {
  page?: number;
  limit?: number;
  cursor?: string;
}

// ─── Auth API ────────────────────────────────────────────────

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  user: {
    id: string;
    email: string;
    full_name: string;
    org_id: string;
  };
  session: {
    access_token: string;
    refresh_token: string;
    expires_at: number;
  };
}

export interface MeResponse {
  user: {
    id: string;
    email: string;
    full_name: string;
    avatar_url: string | null;
    org_id: string;
  };
  permissions: string[];
  roles: Array<{
    name: string;
    scope: string;
    project_id: string | null;
  }>;
}

// ─── Projects API ────────────────────────────────────────────

export interface CreateProjectRequest {
  name: string;
  slug: string;
  vertical: string;
  config?: Record<string, unknown>;
  meta?: Record<string, unknown>;
}

export interface UpdateProjectRequest {
  name?: string;
  status?: string;
  config?: Record<string, unknown>;
  meta?: Record<string, unknown>;
}

export interface ProjectStats {
  active_tasks: number;
  pending_approvals: number;
  active_agents: number;
  completed_tasks_7d: number;
  failed_tasks_7d: number;
}

// ─── Agents API ──────────────────────────────────────────────

export interface CreateAgentRequest {
  name: string;
  role: string;
  goal: string;
  backstory?: string;
  tools: string[];
  model?: string;
  temperature?: number;
  max_iter?: number;
  allow_delegation?: boolean;
  project_id?: string;
  config?: Record<string, unknown>;
}

export interface ExecuteAgentRequest {
  task_description: string;
  input_data?: Record<string, unknown>;
  context?: Record<string, unknown>;
  requires_approval?: boolean;
  priority?: string;
}

// ─── Tasks API ───────────────────────────────────────────────

export interface CreateTaskRequest {
  project_id: string;
  title: string;
  description: string;
  task_type: string;
  priority?: string;
  agent_id?: string;
  assigned_to?: string;
  input_data?: Record<string, unknown>;
  context?: Record<string, unknown>;
  requires_approval?: boolean;
  due_at?: string;
  parent_task_id?: string;
}

// ─── Approvals API ───────────────────────────────────────────

export interface CreateApprovalRequest {
  project_id: string;
  title: string;
  description: string;
  action_type: string;
  action_data: Record<string, unknown>;
  risk_level?: string;
  task_id?: string;
  workflow_run_id?: string;
  assigned_to?: string;
  expires_in_hours?: number;
}

export interface ReviewApprovalRequest {
  notes?: string;
}

// ─── Workflows API ───────────────────────────────────────────

export interface TriggerWorkflowRequest {
  input_data?: Record<string, unknown>;
}

// ─── Reports API ─────────────────────────────────────────────

export interface ReportSummary {
  total_projects: number;
  active_agents: number;
  tasks_today: number;
  pending_approvals: number;
  approval_rate_7d: number;
  avg_task_completion_ms: number;
}
