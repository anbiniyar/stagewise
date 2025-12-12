#!/usr/bin/env node

/**
 * Stagewise Claude Code Integration
 *
 * This CLI starts an agent server that bridges the stagewise toolbar to Claude Code.
 * When messages are received from the toolbar, they are forwarded to Claude Code CLI
 * and responses are streamed back to the toolbar.
 *
 * Usage:
 *   stagewise-claude              # Start the bridge server
 *   stagewise-claude --port 5746  # Use a specific port
 *
 * Prerequisites:
 *   - Claude Code CLI installed (https://claude.ai/code)
 *   - Active Claude Code subscription
 */

import { ClaudeCodeAgentService } from './agent-service.js';
import { isClaudeCodeAvailable } from './claude-bridge.js';

// Default port for stagewise agent discovery (matches @stagewise/agent-interface)
const DEFAULT_PORT = 5746;

const args = process.argv.slice(2);
let port: number | undefined;

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--port' && args[i + 1]) {
    port = parseInt(args[i + 1], 10);
    i++;
  }
  if (args[i] === '--help' || args[i] === '-h') {
    console.log(`
Stagewise Claude Code Integration

Starts an agent server that bridges the stagewise toolbar to Claude Code.
When you select elements in your browser and send messages via the stagewise
toolbar, they are forwarded to Claude Code CLI for processing.

Usage:
  stagewise-claude [options]

Options:
  --port <number>  Port to listen on (default: ${DEFAULT_PORT})
  --help, -h       Show this help message

Prerequisites:
  - Claude Code CLI installed (https://claude.ai/code)
  - Active Claude Code subscription

The server will be discoverable by the stagewise toolbar at:
  http://localhost:<port>/stagewise/info

Example:
  stagewise-claude --port ${DEFAULT_PORT}
`);
    process.exit(0);
  }
}

async function main() {
  console.log('Stagewise Claude Code Integration');
  console.log('==================================\n');

  // Check for Claude Code CLI
  const claudeAvailable = await isClaudeCodeAvailable();
  if (claudeAvailable) {
    console.log('Claude Code CLI: Found');
  } else {
    console.log('Claude Code CLI: Not found');
    console.log('');
    console.log('Please install Claude Code to use this integration.');
    console.log('Visit: https://claude.ai/code');
    console.log('');
    console.log('Starting in fallback mode (messages will be logged to console)...\n');
  }

  const service = ClaudeCodeAgentService.getInstance({ port });

  try {
    const { port: actualPort } = await service.initialize();

    console.log(`Agent server started on port ${actualPort}`);
    console.log(`\nEndpoints:`);
    console.log(`  Info:      http://localhost:${actualPort}/stagewise/info`);
    console.log(`  WebSocket: ws://localhost:${actualPort}/stagewise/ws`);
    console.log(`\nThe stagewise toolbar will automatically discover this agent.`);
    console.log(`\nPress Ctrl+C to stop.\n`);

    // Handle graceful shutdown
    const shutdown = () => {
      console.log('\nShutting down...');
      service.shutdown();
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error('Failed to start:', error);
    process.exit(1);
  }
}

main();
