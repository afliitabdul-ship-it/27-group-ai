// ============================================================
// 27 GROUP AI — AGENT FACTORY
// Builds AI agent instances from database configuration.
// Agents are data-driven — behavior defined in DB, not code.
// ============================================================
import OpenAI from 'openai';
import { supabaseAdmin } from '../../config/supabase.js';
import { env } from '../../config/env.js';
import { NotFoundError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { TOOL_REGISTRY } from '../tools/index.js';
import type { Agent } from '@27group/shared-types';

export interface AgentInstance {
  definition: Agent;
  client: OpenAI;
  tools: AgentTool[];
  systemPrompt: string;
}

export interface AgentTool {
  name: string;
  description: string;
  execute: (params: Record<string, unknown>, context: AgentRunContext) => Promise<unknown>;
  schema: Record<string, unknown>; // JSON Schema for params
}

export interface AgentRunContext {
  org_id: string;
  project_id: string;
  task_id: string;
  user_id?: string;
  approval_required: boolean;
}

class AgentFactory {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  }

  // ── Load agent from database and instantiate ─────────────
  async create(agent_id: string, context: Omit<AgentRunContext, 'task_id'>): Promise<AgentInstance> {
    const { data: agent, error } = await supabaseAdmin
      .from('agents')
      .select('*')
      .eq('id', agent_id)
      .eq('status', 'active')
      .single();

    if (error || !agent) {
      throw new NotFoundError(`Agent ${agent_id}`);
    }

    // Only inject tools the agent is configured to use
    const tools = this.resolveTools(agent.tools as string[]);

    const systemPrompt = this.buildSystemPrompt(agent as Agent);

    logger.info('Agent instantiated', {
      agent_id: agent.id,
      name: agent.name,
      tools: agent.tools,
    });

    return {
      definition: agent as Agent,
      client: this.openai,
      tools,
      systemPrompt,
    };
  }

  // ── Load agent by name within a project ──────────────────
  async createByName(
    name: string,
    project_id: string,
    context: Omit<AgentRunContext, 'task_id'>
  ): Promise<AgentInstance> {
    const { data: agent, error } = await supabaseAdmin
      .from('agents')
      .select('*')
      .eq('name', name)
      .eq('project_id', project_id)
      .eq('status', 'active')
      .maybeSingle();

    if (error || !agent) throw new NotFoundError(`Agent "${name}" in project ${project_id}`);
    return this.create(agent.id, context);
  }

  // ── Resolve tool names → AgentTool instances ─────────────
  private resolveTools(toolNames: string[]): AgentTool[] {
    const tools: AgentTool[] = [];
    for (const name of toolNames) {
      const toolFactory = TOOL_REGISTRY[name];
      if (toolFactory) {
        tools.push(toolFactory());
      } else {
        logger.warn(`Unknown tool requested: ${name}`);
      }
    }
    return tools;
  }

  // ── Build system prompt from agent definition ─────────────
  private buildSystemPrompt(agent: Agent): string {
    return `
You are ${agent.name}, an AI agent operating within the 27 Group AI platform.

ROLE: ${agent.role}
GOAL: ${agent.goal}
${agent.backstory ? `\nBACKSTORY:\n${agent.backstory}` : ''}

CRITICAL RULES:
1. You MUST request human approval before any action that affects customers, sends messages, modifies financial data, or performs bulk operations.
2. Use the "request_approval" tool for any uncertain or high-impact actions.
3. Be precise, factual, and concise in your responses.
4. Always include your reasoning before taking any action.
5. If you cannot complete a task safely, explain why and what approval you need.

Available tools: ${agent.tools.join(', ')}
    `.trim();
  }

  // ── List all agents for a project ────────────────────────
  async listForProject(project_id: string) {
    const { data, error } = await supabaseAdmin
      .from('agents')
      .select('*')
      .or(`project_id.eq.${project_id},project_id.is.null`)
      .eq('status', 'active')
      .order('name');

    if (error) throw error;
    return data ?? [];
  }
}

export const agentFactory = new AgentFactory();
