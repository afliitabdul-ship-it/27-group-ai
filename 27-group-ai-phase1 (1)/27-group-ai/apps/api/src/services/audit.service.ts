// ============================================================
// 27 GROUP AI — AUDIT SERVICE
// Programmatic audit log creation (for services and agents)
// ============================================================
import { supabaseAdmin } from '../config/supabase.js';
import { logger } from '../utils/logger.js';
import type { ActorType } from '@27group/shared-types';

interface AuditEntry {
  org_id: string;
  project_id?: string | null;
  actor_id?: string | null;
  actor_type: ActorType;
  action: string;           // "task.created", "approval.approved"
  entity_type: string;      // "task", "approval", "agent"
  entity_id: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ip_address?: string | null;
}

class AuditService {
  async log(entry: AuditEntry): Promise<void> {
    const { error } = await supabaseAdmin.from('audit_logs').insert({
      ...entry,
      project_id: entry.project_id ?? null,
      actor_id: entry.actor_id ?? null,
      before: entry.before ?? null,
      after: entry.after ?? null,
      ip_address: entry.ip_address ?? null,
    });

    if (error) {
      logger.error('Failed to write audit log', { error: error.message, action: entry.action });
    }
  }

  async getOrgLogs(org_id: string, limit = 50) {
    const { data, error } = await supabaseAdmin
      .from('audit_logs')
      .select('*')
      .eq('org_id', org_id)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data;
  }

  async getEntityHistory(entity_type: string, entity_id: string) {
    const { data, error } = await supabaseAdmin
      .from('audit_logs')
      .select('*')
      .eq('entity_type', entity_type)
      .eq('entity_id', entity_id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data;
  }
}

export const auditService = new AuditService();
