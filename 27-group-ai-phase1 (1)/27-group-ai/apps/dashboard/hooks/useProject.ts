'use client';
import useSWR from 'swr';
import { api } from '@/lib/api';
import type { Project } from '@27group/shared-types';

export function useProjects() {
  const { data: response, error, isLoading } = useSWR('/projects', () => api.projects.list());
  const projects = (response as any)?.data as Project[] ?? [];
  return { projects, isLoading, error };
}

export function useProject(id: string) {
  const { data: response, error, isLoading } = useSWR(
    id ? `/projects/${id}` : null,
    () => api.projects.get(id)
  );
  const project = (response as any)?.data as Project | null;
  return { project, isLoading, error };
}

export function useProjectStats(id: string) {
  const { data: response, isLoading } = useSWR(
    id ? `/projects/${id}/stats` : null,
    () => api.projects.stats(id)
  );
  return { stats: (response as any)?.data, isLoading };
}
