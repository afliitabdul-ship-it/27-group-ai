// ============================================================
// 27 GROUP AI — API CLIENT
// Typed HTTP client for the backend API
// ============================================================
import type { ApiResponse } from '@27group/shared-types';
import { createClient } from './supabase/client';

const API_BASE = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:4000/v1';

async function getToken(): Promise<string | null> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = await getToken();

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  return res.json() as Promise<ApiResponse<T>>;
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),

  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body) }),

  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),

  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),

  // Projects
  projects: {
    list: () => api.get('/projects'),
    get: (id: string) => api.get(`/projects/${id}`),
    stats: (id: string) => api.get(`/projects/${id}/stats`),
    create: (data: unknown) => api.post('/projects', data),
    update: (id: string, data: unknown) => api.put(`/projects/${id}`, data),
  },

  // Approvals
  approvals: {
    list: (projectId?: string) =>
      api.get(`/approvals${projectId ? `?project_id=${projectId}` : ''}`),
    get: (id: string) => api.get(`/approvals/${id}`),
    approve: (id: string, notes?: string) => api.post(`/approvals/${id}/approve`, { notes }),
    reject: (id: string, notes: string) => api.post(`/approvals/${id}/reject`, { notes }),
    history: () => api.get('/approvals/history'),
  },

  // Agents
  agents: {
    list: (projectId?: string) =>
      api.get(`/agents${projectId ? `?project_id=${projectId}` : ''}`),
    get: (id: string) => api.get(`/agents/${id}`),
    execute: (id: string, data: unknown) => api.post(`/agents/${id}/execute`, data),
  },

  // Tasks
  tasks: {
    list: (filters?: Record<string, string>) => {
      const params = filters ? '?' + new URLSearchParams(filters).toString() : '';
      return api.get(`/tasks${params}`);
    },
    get: (id: string) => api.get(`/tasks/${id}`),
    create: (data: unknown) => api.post('/tasks', data),
    update: (id: string, data: unknown) => api.put(`/tasks/${id}`, data),
    retry: (id: string) => api.post(`/tasks/${id}/retry`, {}),
  },

  // Reports
  reports: {
    summary: () => api.get('/reports/summary'),
  },
};
