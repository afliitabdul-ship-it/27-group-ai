// ============================================================
// 27 GROUP AI — TOOL REGISTRY
// All agent-usable tools are registered here.
// Agents can only use tools listed in their DB config.
// ============================================================
import type { AgentTool, AgentRunContext } from '../base/AgentFactory.js';
import { supabaseAdmin } from '../../config/supabase.js';
import { logger } from '../../utils/logger.js';

type ToolFactory = () => AgentTool;

// ─── Tool: Request Approval ───────────────────────────────────
// This is a special tool — TaskRunner intercepts it before execution
const requestApprovalTool: ToolFactory = () => ({
  name: 'request_approval',
  description: 'Request human approval before performing an important action. ALWAYS use this for customer communications, financial actions, bulk data changes, or anything irreversible.',
  schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short title of the action needing approval' },
      description: { type: 'string', description: 'Full explanation of what will happen' },
      action_type: {
        type: 'string',
        enum: ['agent_action', 'financial', 'data_change', 'customer_comms', 'system_config'],
      },
      risk_level: { type: 'string', enum: ['low', 'medium', 'high', 'critical'] },
      action_data: { type: 'object', description: 'The exact parameters that will be used when approved' },
    },
    required: ['title', 'description', 'action_data'],
  },
  execute: async () => ({ status: 'intercepted_by_runner' }),
});

// ─── Tool: Database Read ──────────────────────────────────────
const databaseReadTool: ToolFactory = () => ({
  name: 'database_read',
  description: 'Query the platform database for project data, customer records, or analytics. Read-only — never modifies data.',
  schema: {
    type: 'object',
    properties: {
      table: { type: 'string', description: 'Table name to query (e.g., tasks, projects)' },
      filters: { type: 'object', description: 'Key-value filters to apply' },
      limit: { type: 'number', default: 10, maximum: 50 },
      select: { type: 'string', description: 'Comma-separated columns to select', default: '*' },
    },
    required: ['table'],
  },
  execute: async (params: Record<string, unknown>, context: AgentRunContext) => {
    // Agents can only read from their own project's data
    const ALLOWED_TABLES = ['tasks', 'projects', 'agents', 'workflow_runs', 'approvals'];
    const table = String(params['table']);

    if (!ALLOWED_TABLES.includes(table)) {
      return { error: `Table "${table}" is not accessible to agents` };
    }

    let query = supabaseAdmin
      .from(table)
      .select(String(params['select'] ?? '*'))
      .eq('project_id', context.project_id)
      .limit(Number(params['limit'] ?? 10));

    if (params['filters'] && typeof params['filters'] === 'object') {
      for (const [key, value] of Object.entries(params['filters'] as Record<string, unknown>)) {
        query = query.eq(key, value as any);
      }
    }

    const { data, error } = await query;
    if (error) return { error: error.message };
    return { data, count: data?.length ?? 0 };
  },
});

// ─── Tool: Create Task ────────────────────────────────────────
const createTaskTool: ToolFactory = () => ({
  name: 'create_task',
  description: 'Create a new task in the platform (for a human operator or another agent to work on).',
  schema: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      description: { type: 'string' },
      priority: { type: 'string', enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
      task_type: { type: 'string', enum: ['agent_task', 'human_task', 'hybrid'], default: 'human_task' },
      input_data: { type: 'object' },
    },
    required: ['title', 'description'],
  },
  execute: async (params: Record<string, unknown>, context: AgentRunContext) => {
    const { data, error } = await supabaseAdmin
      .from('tasks')
      .insert({
        org_id: context.org_id,
        project_id: context.project_id,
        title: params['title'],
        description: params['description'],
        priority: params['priority'] ?? 'medium',
        task_type: params['task_type'] ?? 'human_task',
        input_data: params['input_data'] ?? {},
        status: 'pending',
        requires_approval: false,
        created_by: context.user_id ?? null,
      })
      .select()
      .single();

    if (error) return { error: error.message };
    logger.info('Agent created task', { parent_task: context.task_id, new_task: data.id });
    return { task_id: data.id, status: 'created' };
  },
});

// ─── Tool: Web Search (stub — wire to Serper API) ────────────
const webSearchTool: ToolFactory = () => ({
  name: 'web_search',
  description: 'Search the web for current information, market data, competitor analysis, or factual research.',
  schema: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'The search query' },
      num_results: { type: 'number', default: 5, maximum: 10 },
    },
    required: ['query'],
  },
  execute: async (params: Record<string, unknown>) => {
    const SERPER_API_KEY = process.env['SERPER_API_KEY'];
    if (!SERPER_API_KEY) {
      return { error: 'Web search not configured (SERPER_API_KEY missing)' };
    }

    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: { 'X-API-KEY': SERPER_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: params['query'], num: params['num_results'] ?? 5 }),
    });

    const data = await res.json() as any;
    return {
      results: data.organic?.slice(0, params['num_results'] ?? 5).map((r: any) => ({
        title: r.title,
        snippet: r.snippet,
        link: r.link,
      })) ?? [],
    };
  },
});

// ─── Tool: Generate Report ────────────────────────────────────
const generateReportTool: ToolFactory = () => ({
  name: 'generate_report',
  description: 'Generate a structured report or summary from data. Returns formatted markdown.',
  schema: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      sections: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            heading: { type: 'string' },
            content: { type: 'string' },
          },
        },
      },
      format: { type: 'string', enum: ['markdown', 'json'], default: 'markdown' },
    },
    required: ['title', 'sections'],
  },
  execute: async (params: Record<string, unknown>) => {
    const sections = params['sections'] as Array<{ heading: string; content: string }>;
    const md = [
      `# ${params['title']}`,
      `*Generated by 27 Group AI — ${new Date().toLocaleString()}*\n`,
      ...sections.map((s) => `## ${s.heading}\n${s.content}`),
    ].join('\n\n');

    return { report: md, format: params['format'] ?? 'markdown' };
  },
});

// ─── REGISTRY ─────────────────────────────────────────────────
export const TOOL_REGISTRY: Record<string, ToolFactory> = {
  request_approval: requestApprovalTool,
  database_read: databaseReadTool,
  create_task: createTaskTool,
  web_search: webSearchTool,
  generate_report: generateReportTool,
  // Phase 2 additions:
  // send_email: emailTool,
  // send_whatsapp: whatsappTool,
  // read_sheets: googleSheetsTool,
  // write_sheets: googleSheetsTool,
};

export type ToolName = keyof typeof TOOL_REGISTRY;
