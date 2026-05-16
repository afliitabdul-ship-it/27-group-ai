'use client';
import useSWR, { mutate } from 'swr';
import { api } from '@/lib/api';
import type { Approval } from '@27group/shared-types';

export function useApprovals(projectId?: string) {
  const key = projectId ? `/approvals?project_id=${projectId}` : '/approvals';
  const { data: response, error, isLoading } = useSWR(key, () => api.approvals.list(projectId));

  const approvals = (response as any)?.data as Approval[] ?? [];
  const total = (response as any)?.meta?.total ?? approvals.length;

  async function approve(id: string, notes?: string) {
    await api.approvals.approve(id, notes);
    mutate(key);
  }

  async function reject(id: string, notes: string) {
    await api.approvals.reject(id, notes);
    mutate(key);
  }

  return { approvals, total, isLoading, error, approve, reject };
}
