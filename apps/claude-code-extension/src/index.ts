export { ClaudeCodeAgentService, type MessageHandler } from './agent-service.js';
export { ClaudeBridge, isClaudeCodeAvailable } from './claude-bridge.js';
export { buildPrompt, buildSimplePrompt } from './prompt-builder.js';
export type {
  ClaudeCodeConfig,
  SelectedElement,
  UserMessage,
  UserMessageContentItem,
  UserMessageMetadata,
} from './types.js';

// Re-export useful types from agent-interface
export { AgentStateType } from '@stagewise/agent-interface/agent';
