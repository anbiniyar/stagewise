import {
  createAgentServer,
  AgentStateType,
  type AgentServer,
  type UserMessage,
} from '@stagewise/agent-interface/agent';
import { buildSimplePrompt } from './prompt-builder.js';
import { ClaudeBridge, isClaudeCodeAvailable } from './claude-bridge.js';
import type { ClaudeCodeConfig } from './types.js';

export type MessageHandler = (prompt: string, rawMessage: UserMessage) => Promise<void>;

export class ClaudeCodeAgentService {
  private static instance: ClaudeCodeAgentService;
  private server: AgentServer | null = null;
  private claudeBridge: ClaudeBridge;
  private customMessageHandler: MessageHandler | null = null;
  private config: ClaudeCodeConfig;
  private useClaudeCli: boolean = true;

  private constructor(config: ClaudeCodeConfig = {}) {
    this.config = config;
    this.claudeBridge = new ClaudeBridge({
      workingDirectory: process.cwd(),
      timeout: 300000, // 5 minutes
    });
  }

  public static getInstance(config?: ClaudeCodeConfig): ClaudeCodeAgentService {
    if (!ClaudeCodeAgentService.instance) {
      ClaudeCodeAgentService.instance = new ClaudeCodeAgentService(config);
    }
    return ClaudeCodeAgentService.instance;
  }

  public async initialize(): Promise<{ port: number }> {
    // Check if Claude Code CLI is available
    this.useClaudeCli = await isClaudeCodeAvailable();

    if (!this.useClaudeCli) {
      console.warn('Claude Code CLI not found. Messages will be logged to console.');
      console.warn('Install Claude Code from: https://claude.ai/code');
    }

    // createAgentServer uses DEFAULT_STARTING_PORT (5746) as default
    this.server = await createAgentServer({
      port: this.config.port,
      name: this.config.name ?? 'Claude Code',
      description: this.config.description ?? 'AI Assistant powered by Claude Code',
    });

    this.server.interface.availability.set(true);
    this.server.interface.state.set(AgentStateType.IDLE, 'Ready to receive prompts');

    this.server.interface.messaging.addUserMessageListener((message) => {
      this.handleUserMessage(message as UserMessage);
    });

    return { port: this.server.port };
  }

  private async handleUserMessage(userMessage: UserMessage): Promise<void> {
    const prompt = buildSimplePrompt(userMessage);

    // Set working state
    this.server?.interface.state.set(AgentStateType.WORKING, 'Processing with Claude Code...');

    // Initial acknowledgment
    this.server?.interface.messaging.set([
      {
        type: 'text',
        text: 'Processing your request with Claude Code...',
      },
    ]);

    // If custom handler is set, use it
    if (this.customMessageHandler) {
      try {
        await this.customMessageHandler(prompt, userMessage);
        this.server?.interface.state.set(AgentStateType.COMPLETED, 'Request processed');
        setTimeout(() => {
          this.server?.interface.state.set(AgentStateType.IDLE, 'Ready');
        }, 2000);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        this.server?.interface.messaging.set([
          { type: 'text', text: `Error: ${errorMessage}` },
        ]);
        this.server?.interface.state.set(AgentStateType.IDLE, 'Ready');
      }
      return;
    }

    // Use Claude Code CLI if available
    if (this.useClaudeCli) {
      try {
        let fullResponse = '';

        // Stream the response
        for await (const chunk of this.claudeBridge.streamPrompt(prompt)) {
          fullResponse += chunk;
          this.server?.interface.messaging.set([
            { type: 'text', text: fullResponse },
          ]);
        }

        this.server?.interface.state.set(AgentStateType.COMPLETED, 'Response received');
        setTimeout(() => {
          this.server?.interface.state.set(AgentStateType.IDLE, 'Ready');
        }, 2000);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        this.server?.interface.messaging.set([
          { type: 'text', text: `Error from Claude Code: ${errorMessage}` },
        ]);
        this.server?.interface.state.set(AgentStateType.IDLE, 'Ready');
      }
    } else {
      // Fallback: log to console
      console.log('\n' + '='.repeat(60));
      console.log('STAGEWISE REQUEST (Claude Code CLI not available)');
      console.log('='.repeat(60));
      console.log(prompt);
      console.log('='.repeat(60) + '\n');

      this.server?.interface.messaging.set([
        {
          type: 'text',
          text: 'Claude Code CLI not found. Please install Claude Code to process requests.\n\nYour prompt has been logged to the console.',
        },
      ]);
      this.server?.interface.state.set(AgentStateType.IDLE, 'Ready');
    }
  }

  /**
   * Set a custom message handler to process messages instead of using Claude CLI
   */
  public onMessage(handler: MessageHandler): void {
    this.customMessageHandler = handler;
  }

  /**
   * Send a response to the toolbar
   */
  public sendResponse(text: string): void {
    this.server?.interface.messaging.set([{ type: 'text', text }]);
  }

  /**
   * Append text to the current response
   */
  public appendResponse(text: string): void {
    this.server?.interface.messaging.updatePart({ type: 'text', text }, 0, 'append');
  }

  public setWorking(description?: string): void {
    this.server?.interface.state.set(AgentStateType.WORKING, description ?? 'Processing');
  }

  public setCompleted(description?: string): void {
    this.server?.interface.state.set(AgentStateType.COMPLETED, description ?? 'Completed');
  }

  public setIdle(description?: string): void {
    this.server?.interface.state.set(AgentStateType.IDLE, description ?? 'Ready');
  }

  public shutdown(): void {
    this.claudeBridge.abort();
    this.server?.server.close();
    this.server?.wss.close();
    this.server = null;
  }

  public getPort(): number | undefined {
    return this.server?.port;
  }

  public isRunning(): boolean {
    return this.server !== null;
  }

  public isClaudeCodeAvailable(): boolean {
    return this.useClaudeCli;
  }
}
