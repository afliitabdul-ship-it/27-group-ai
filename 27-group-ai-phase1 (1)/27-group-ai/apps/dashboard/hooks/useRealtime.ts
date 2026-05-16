'use client';
import { useEffect } from 'react';
import { mutate } from 'swr';
import { createClient } from '@/lib/supabase/client';

// Subscribe to real-time updates and invalidate SWR cache
export function useRealtimeApprovals(orgId: string) {
  useEffect(() => {
    if (!orgId) return;
    const supabase = createClient();

    const channel = supabase
      .channel('approvals-realtime')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'approvals',
          filter: `org_id=eq.${orgId}`,
        },
        () => {
          // Invalidate SWR cache — React re-renders with fresh data
          mutate('/approvals');
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [orgId]);
}

export function useRealtimeNotifications(userId: string, onNew?: () => void) {
  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();

    const channel = supabase
      .channel('notifications-realtime')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          onNew?.();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, onNew]);
}
