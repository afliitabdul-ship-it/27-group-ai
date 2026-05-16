// ============================================================
// 27 GROUP AI — PERMISSIONS & RBAC TYPES
// ============================================================

// Permission format: "resource:action"
// Examples: "tasks:create", "approvals:approve", "projects:*"

export type ResourceAction =
  // Organizations
  | 'org:read'
  | 'org:update'
  | 'org:delete'
  // Projects
  | 'projects:read'
  | 'projects:create'
  | 'projects:update'
  | 'projects:delete'
  | 'projects:*'
  // Users
  | 'users:read'
  | 'users:invite'
  | 'users:update'
  | 'users:delete'
  | 'users:*'
  // Roles
  | 'roles:read'
  | 'roles:create'
  | 'roles:update'
  | 'roles:delete'
  | 'roles:*'
  // Agents
  | 'agents:read'
  | 'agents:create'
  | 'agents:update'
  | 'agents:delete'
  | 'agents:execute'
  | 'agents:*'
  // Tasks
  | 'tasks:read'
  | 'tasks:create'
  | 'tasks:update'
  | 'tasks:delete'
  | 'tasks:*'
  // Workflows
  | 'workflows:read'
  | 'workflows:create'
  | 'workflows:update'
  | 'workflows:delete'
  | 'workflows:trigger'
  | 'workflows:*'
  // Approvals
  | 'approvals:read'
  | 'approvals:create'
  | 'approvals:approve'
  | 'approvals:reject'
  | 'approvals:*'
  // Reports
  | 'reports:read'
  | 'reports:export'
  | 'reports:*'
  // Integrations
  | 'integrations:read'
  | 'integrations:create'
  | 'integrations:update'
  | 'integrations:delete'
  | 'integrations:*'
  // Wildcard (super admin)
  | '*';

export type Permission = ResourceAction;

// Built-in role definitions
export const BUILT_IN_ROLES = {
  SUPER_ADMIN: 'super_admin',
  PROJECT_MANAGER: 'project_manager',
  OPERATOR: 'operator',
  VIEWER: 'viewer',
} as const;

export type BuiltInRole = (typeof BUILT_IN_ROLES)[keyof typeof BUILT_IN_ROLES];

// Default permission sets per role
export const ROLE_PERMISSIONS: Record<BuiltInRole, Permission[]> = {
  super_admin: ['*'],
  project_manager: [
    'projects:read',
    'projects:update',
    'agents:read',
    'agents:execute',
    'tasks:read',
    'tasks:create',
    'tasks:update',
    'workflows:read',
    'workflows:trigger',
    'approvals:read',
    'approvals:approve',
    'approvals:reject',
    'reports:read',
    'reports:export',
    'users:read',
  ],
  operator: [
    'projects:read',
    'agents:read',
    'tasks:read',
    'tasks:create',
    'approvals:read',
    'reports:read',
  ],
  viewer: ['projects:read', 'tasks:read', 'reports:read'],
};

// Auth context attached to every request
export interface AuthContext {
  user_id: string;
  org_id: string;
  email: string;
  roles: string[];
  // Map of project_id → role names for that project
  project_roles: Record<string, string[]>;
  // Flattened effective permissions (resolved from all roles)
  permissions: Permission[];
}
