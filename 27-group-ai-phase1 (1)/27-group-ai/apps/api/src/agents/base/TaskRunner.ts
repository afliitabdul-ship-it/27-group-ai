// ============================================================
// 27 GROUP AI — TASK RUNNER
// Executes an agent task via OpenAI function-calling loop.
// Handles tool execution, approval gates, and result storage.
// ============================================================
import { supabaseAdmin } from '../../config/supabase.js';
import { approvalService } from '../../services/approval.service.js';
import { auditService } from '../../services/audit.service.js';
import { ApprovalRequiredError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import type { AgentInstance, AgentRunContext } from './AgentFactory.js';
import type { TaskStatus } from '@27group/shared-types';

interface RunResult {
  status: 'completed' | 'awaiting_approval' | 'failed';
  output: string;
  approval_id?: string;
}

export class TaskRunner {
  private static readonly MAX_ITERATIONS = 15;

  // ── Main execution loop ───────────────────────────────────
  static async run(
    agent: AgentInstance,
    task_id: string,
    task_description: string,
    context: AgentRunContext
  ): Promise<RunResult> {
    const startedAt = new Date().toISOString();

    // Mark task as in_progress
    await this.updateTaskStatus(task_id, 'in_progress', { started_at: startedAt });

    // Build OpenAI tool definitions from agent tools
    const openaiTools = agent.tools.map((tool) => ({
      type: 'function' as const,
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.schema,
      },
    }));

    const messages: any[] = [
      { role: 'system', content: agent.systemPrompt },
      { role: 'user', content: task_description },
    ];

    logger.info('Agent task starting', {
      agent: agent.definition.name,
      task_id,
      description: task_description.slice(0, 100),
    });

    let iterations = 0;

    try {
      while (iterations < this.MAX_ITERATIONS) {
        iterations++;

        const response = await agent.client.chat.completions.create({
          model: agent.definition.model ?? 'gpt-4o',
          temperature: agent.definition.temperature ?? 0.3,
          messages,
          tools: openaiTools.length > 0 ? openaiTools : undefined,
          tool_choice: openaiTools.length > 0 ? 'auto' : undefined,
        });

        const choice = response.choices[0];
        if (!choice) break;

        messages.push(choice.message);

        // Agent finished — no more tool calls
        if (choice.finish_reason === 'stop') {
          const output = choice.message.content ?? 'Task completed';
          await this.completeTask(task_id, output, context);
          return { status: 'completed', output };
        }

        // Agent wants to call tools
        if (choice.finish_reason === 'tool_calls' && choice.message.tool_calls) {
          for (const toolCall of choice.message.tool_calls) {
            const toolName = toolCall.function.name;
            const toolParams = JSON.parse(toolCall.function.arguments || '{}');

            logger.debug('Agent tool call', { agent: agent.definition.name, tool: toolName });

            // APPROVAL GATE: request_approval tool pauses execution
            if (toolName === 'request_approval') {
              const approval = await approvalService.create(
                {
                  project_id: context.project_id,
                  title: toolParams.title,
                  description: toolParams.description,
                  action_type: toolParams.action_type ?? 'agent_action',
                  action_data: toolParams.action_data ?? {},
                  risk_level: toolParams.risk_level ?? 'medium',
                  task_id,
                },
                agent.definition.id // Agent is the requester
              );

              await this.updateTaskStatus(task_id, 'awaiting_approval');

              return {
                status: 'awaiting_approval',
                output: `Approval requested: ${toolParams.title}`,
                approval_id: approval.id,
              };
            }

            // Execute real tool
            const agentTool = agent.tools.find((t) => t.name === toolName);
            let toolResult: unknown;

            if (agentTool) {
              try {
                toolResult = await agentTool.execute(toolParams, { ...context, task_id });
              } catch (err) {
                toolResult = { error: (err as Error).message };
                logger.warn('Tool execution failed', { tool: toolName, error: (err as Error).message });
              }
            } else {
              toolResult = { error: `Unknown tool: ${toolName}` };
            }

            // Feed tool result back into the conversation
            messages.push({
              role: 'tool',
              tool_call_id: toolCall.id,
              content: JSON.stringify(toolResult),
            });
          }
        }
      }

      // Max iterations reached
      throw new Error(`Max iterations (${this.MAX_ITERATIONS}) reached without completion`);
    } catch (err) {
      const errMsg = (err as Error).message;
      logger.error('Agent task failed', { task_id, error: errMsg });
      await this.updateTaskStatus(task_id, 'failed', { error: errMsg });

      await auditService.log({
        org_id: context.org_id,
        project_id: context.project_id,
        actor_id: agent.definition.id,
        actor_type: 'agent',
        action: 'task.failed',
        entity_type: 'task',
        entity_id: task_id,
        after: { error: errMsg },
      });

      return { status: 'failed', output: errMsg };
    }
  }

  private static async completeTask(
    task_id: string,
    output: string,
    context: AgentRunContext
  ): Promise<void> {
    await supabaseAdmin
      .from('tasks')
      .update({
        status: 'completed',
        output_data: { result: output },
        completed_at: new Date().toISOString(),
      })
      .eq('id', task_id);

    await auditService.log({
      org_id: context.org_id,
      project_id: context.project_id,
      actor_id: context.user_id ?? null,
      actor_type: 'agent',
      action: 'task.completed',
      entity_type: 'task',
      entity_id: task_id,
      after: { status: 'completed' },
    });
  }

  private static async updateTaskStatus(
    task_id: string,
    status: TaskStatus,
    extra?: Record<string, unknown>
  ): Promise<void> {
    await supabaseAdmin
      .from('tasks')
      .update({ status, updated_at: new Date().toISOString(), ...extra })
      .eq('id', task_id);
  }
}
