'use client';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { LayoutDashboard, Bot, CheckSquare, AlertCircle } from 'lucide-react';

export default function SummaryCards() {
  const { data: response } = useSWR('/reports/summary', () => api.reports.summary());
  const stats = (response as any)?.data;

  const cards = [
    { label: 'Active Projects', value: stats?.active_projects ?? '—', icon: LayoutDashboard, color: 'bg-blue-50 text-blue-600' },
    { label: 'Active Agents', value: stats?.active_agents ?? '—', icon: Bot, color: 'bg-purple-50 text-purple-600' },
    { label: 'Total Tasks', value: stats?.total_tasks ?? '—', icon: CheckSquare, color: 'bg-green-50 text-green-600' },
    { label: 'Pending Approvals', value: stats?.pending_approvals ?? '—', icon: AlertCircle, color: 'bg-amber-50 text-amber-600' },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map(({ label, value, icon: Icon, color }) => (
        <div key={label} className="rounded-xl bg-white border border-gray-200 p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500">{label}</p>
            <div className={`rounded-lg p-2 ${color}`}>
              <Icon size={16} />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-900">{value}</p>
        </div>
      ))}
    </div>
  );
}
