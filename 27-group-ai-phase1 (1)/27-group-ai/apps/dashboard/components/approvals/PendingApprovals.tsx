'use client';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { AlertCircle, CheckCircle, XCircle, Clock } from 'lucide-react';

const RISK_COLORS: Record<string, string> = {
  low: 'bg-green-100 text-green-700',
  medium: 'bg-yellow-100 text-yellow-700',
  high: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
};

export default function PendingApprovals() {
  const { data: response, mutate } = useSWR('/approvals', () => api.approvals.list());
  const approvals = (response as any)?.data ?? [];

  async function handleApprove(id: string) {
    await api.approvals.approve(id, 'Approved from dashboard');
    mutate();
  }

  async function handleReject(id: string) {
    const reason = prompt('Rejection reason (required):');
    if (!reason) return;
    await api.approvals.reject(id, reason);
    mutate();
  }

  return (
    <div className="rounded-xl bg-white border border-gray-200">
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
        <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
          <AlertCircle size={16} className="text-amber-500" />
          Pending Approvals
          {approvals.length > 0 && (
            <span className="rounded-full bg-red-100 text-red-700 text-xs px-2 py-0.5 font-medium">
              {approvals.length}
            </span>
          )}
        </h2>
      </div>

      <div className="divide-y divide-gray-100">
        {approvals.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-gray-400">
            <CheckCircle size={24} className="mx-auto mb-2 text-green-400" />
            All caught up! No pending approvals.
          </div>
        ) : (
          approvals.slice(0, 5).map((a: any) => (
            <div key={a.id} className="px-5 py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{a.title}</p>
                  <p className="mt-0.5 text-xs text-gray-500 line-clamp-2">{a.description}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${RISK_COLORS[a.risk_level] ?? ''}`}>
                      {a.risk_level}
                    </span>
                    <span className="text-xs text-gray-400 flex items-center gap-1">
                      <Clock size={10} />
                      {new Date(a.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => handleApprove(a.id)}
                    className="rounded-lg bg-green-50 text-green-700 hover:bg-green-100 p-1.5 transition-colors"
                    title="Approve">
                    <CheckCircle size={16} />
                  </button>
                  <button onClick={() => handleReject(a.id)}
                    className="rounded-lg bg-red-50 text-red-700 hover:bg-red-100 p-1.5 transition-colors"
                    title="Reject">
                    <XCircle size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
