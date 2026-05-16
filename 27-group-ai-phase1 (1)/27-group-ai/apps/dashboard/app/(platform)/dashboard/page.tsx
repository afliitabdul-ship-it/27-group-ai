import { createClient } from '@/lib/supabase/server';
import SummaryCards from '@/components/platform/SummaryCards';
import PendingApprovals from '@/components/approvals/PendingApprovals';

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Command Center</h1>
        <p className="mt-1 text-sm text-gray-500">27 Group AI — Operational Overview</p>
      </div>
      <SummaryCards />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PendingApprovals />
      </div>
    </div>
  );
}
