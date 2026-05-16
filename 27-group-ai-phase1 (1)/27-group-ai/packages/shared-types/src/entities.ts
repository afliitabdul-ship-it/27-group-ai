// ============================================================
// 27 GROUP AI — CORE ENTITY TYPES
// ============================================================

export type UUID = string;
export type Timestamp = string; // ISO 8601

// ─── Enums ───────────────────────────────────────────────────

export type ProjectVertical =
  | 'real_estate'
  | 'cars'
  | 'home_services'
  | 'logistics'
  | 'ecommerce'
  | 'digital_brokerage'
  | 'grocery_delivery'
  | 'used_furniture';

export type ProjectStatus = 'active' | 'paused' | 'archived';

export type TaskStatus =
  | 'pending'
  | 'in_progress'
  | 'awaiting_approval'
  | 'approved'
  | 'rejected'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type TaskType = 'agent_task' | 'human_task' | 'hybrid';
export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'expired' | 'cancelled';

export type ApprovalActionType =
  | 'agent_action'
  | 'financial'
  | 'data_change'
  | 'customer_comms'
  | 'system_config';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type WorkflowTriggerType = 'manual' | 'scheduled' | 'webhook' | 'event';
export type WorkflowStatus = 'active' | 'inactive' | 'draft';
export type WorkflowRunStatus = 'running' | 'completed' | 'failed' | 'cancelled';

export type NotificationType = 'approval_request' | 'task_update' | 'alert' | 'info' | 'error';

export type ActorType = 'user' | 'agent' | 'system';
export type RoleScope = 'global' | 'project';

export type AgentStatus = 'active' | 'inactive' | 'draft';
export type IntegrationStatus = 'active' | 'inactive' | 'error';

// ─── Core Entities ───────────────────────────────────────────

export interface Organization {
  id: UUID;
  name: string;
  slug: string;
  settings: Record<string, unknown>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface Project {
  id: UUID;
  org_id: UUID;
  name: string;
  slug: string;
  vertical: ProjectVertical;
  status: ProjectStatus;
  config: Record<string, unknown>;
  meta: Record<string, unknown>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface User {
  id: UUID;
  org_id: UUID;
  full_name: string;
  email: string;
  avatar_url: string | null;
  is_active: boolean;
  last_seen_at: Timestamp | null;
  settings: Record<string, unknown>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface Role {
  id: UUID;
  org_id: UUID;
  name: string;
  scope: RoleScope;
  permissions: Permission[];
  created_at: Timestamp;
}

export interface UserRole {
  id: UUID;
  user_id: UUID;
  role_id: UUID;
  project_id: UUID | null;
  granted_by: UUID;
  granted_at: Timestamp;
  expires_at: Timestamp | null;
  // Joined
  role?: Role;
  project?: Pick<Project, 'id' | 'name' | 'slug'>;
}

export interface Agent {
  id: UUID;
  org_id: UUID;
  project_id: UUID | null;
  name: string;
  role: string;
  goal: string;
  backstory: string | null;
  tools: string[];
  model: string;
  temperature: number;
  max_iter: number;
  allow_delegation: boolean;
  status: AgentStatus;
  config: Record<string, unknown>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface Task {
  id: UUID;
  org_id: UUID;
  project_id: UUID;
  agent_id: UUID | null;
  parent_task_id: UUID | null;
  title: string;
  description: string;
  task_type: TaskType;
  priority: TaskPriority;
  status: TaskStatus;
  input_data: Record<string, unknown>;
  output_data: Record<string, unknown>;
  context: Record<string, unknown>;
  requires_approval: boolean;
  assigned_to: UUID | null;
  due_at: Timestamp | null;
  started_at: Timestamp | null;
  completed_at: Timestamp | null;
  created_by: UUID;
  created_at: Timestamp;
  updated_at: Timestamp;
  // Joined
  agent?: Pick<Agent, 'id' | 'name' | 'role'>;
  assignee?: Pick<User, 'id' | 'full_name' | 'email'>;
}

export interface Approval {
  id: UUID;
  org_id: UUID;
  project_id: UUID;
  task_id: UUID | null;
  workflow_run_id: UUID | null;
  title: string;
  description: string;
  action_type: ApprovalActionType;
  action_data: Record<string, unknown>;
  risk_level: RiskLevel;
  status: ApprovalStatus;
  requested_by: UUID;
  assigned_to: UUID | null;
  notes: string | null;
  reviewed_by: UUID | null;
  reviewed_at: Timestamp | null;
  expires_at: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
  // Joined
  requester?: Pick<User, 'id' | 'full_name' | 'email'>;
  reviewer?: Pick<User, 'id' | 'full_name' | 'email'>;
  project?: Pick<Project, 'id' | 'name' | 'slug'>;
}

export interface Workflow {
  id: UUID;
  org_id: UUID;
  project_id: UUID | null;
  name: string;
  description: string | null;
  trigger_type: WorkflowTriggerType;
  trigger_config: Record<string, unknown>;
  n8n_workflow_id: string | null;
  steps: WorkflowStep[];
  status: WorkflowStatus;
  last_run_at: Timestamp | null;
  last_run_status: WorkflowRunStatus | null;
  created_by: UUID;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface WorkflowStep {
  id: string;
  name: string;
  type: 'agent' | 'approval' | 'notification' | 'condition' | 'delay';
  config: Record<string, unknown>;
  next?: string;
  on_failure?: string;
}

export interface WorkflowRun {
  id: UUID;
  workflow_id: UUID;
  project_id: UUID;
  triggered_by: UUID | null;
  trigger_type: WorkflowTriggerType;
  status: WorkflowRunStatus;
  input_data: Record<string, unknown>;
  output_data: Record<string, unknown>;
  error: string | null;
  started_at: Timestamp;
  completed_at: Timestamp | null;
  duration_ms: number | null;
}

export interface Notification {
  id: UUID;
  user_id: UUID;
  org_id: UUID;
  project_id: UUID | null;
  type: NotificationType;
  title: string;
  body: string;
  data: Record<string, unknown>;
  is_read: boolean;
  read_at: Timestamp | null;
  created_at: Timestamp;
}

export interface AuditLog {
  id: UUID;
  org_id: UUID;
  project_id: UUID | null;
  actor_id: UUID | null;
  actor_type: ActorType;
  action: string;
  entity_type: string;
  entity_id: UUID;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: Timestamp;
}

export interface Integration {
  id: UUID;
  org_id: UUID;
  project_id: UUID | null;
  name: string;
  provider: string;
  status: IntegrationStatus;
  config: Record<string, unknown>;
  last_synced_at: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}
