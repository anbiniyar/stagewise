import { spawn, type ChildProcess } from 'child_process';
import { EventEmitter } from 'events';

export interface ClaudeBridgeOptions {
  workingDirectory?: string;
  timeout?: number;
}

export interface ClaudeBridgeEvents {
  data: (chunk: string) => void;
  error: (error: Error) => void;
  complete: (fullResponse: string) => void;
}

export class ClaudeBridge extends EventEmitter {
  private process: ChildProcess | null = null;
  private workingDirectory: string;
  private timeout: number;
  private responseBuffer: string = '';

  constructor(options: ClaudeBridgeOptions = {}) {
    super();
    this.workingDirectory = options.workingDirectory ?? process.cwd();
    this.timeout = options.timeout ?? 300000; // 5 minutes default
  }

  async sendPrompt(prompt: string): Promise<string> {
    return new Promise((resolve, reject) => {
      this.responseBuffer = '';

      // Spawn claude CLI with the prompt
      // Using --print flag to get response in non-interactive mode
      this.process = spawn('claude', ['--print', prompt], {
        cwd: this.workingDirectory,
        shell: true,
        env: {
          ...process.env,
          FORCE_COLOR: '0', // Disable color codes in output
        },
      });

      const timeoutId = setTimeout(() => {
        if (this.process) {
          this.process.kill('SIGTERM');
          reject(new Error('Claude Code request timed out'));
        }
      }, this.timeout);

      this.process.stdout?.on('data', (data: Buffer) => {
        const chunk = data.toString();
        this.responseBuffer += chunk;
        this.emit('data', chunk);
      });

      this.process.stderr?.on('data', (data: Buffer) => {
        const chunk = data.toString();
        // Some stderr output is informational, not errors
        if (chunk.includes('Error') || chunk.includes('error')) {
          this.emit('error', new Error(chunk));
        }
      });

      this.process.on('close', (code) => {
        clearTimeout(timeoutId);
        if (code === 0) {
          this.emit('complete', this.responseBuffer);
          resolve(this.responseBuffer);
        } else {
          const error = new Error(`Claude Code exited with code ${code}`);
          this.emit('error', error);
          reject(error);
        }
        this.process = null;
      });

      this.process.on('error', (error) => {
        clearTimeout(timeoutId);
        this.emit('error', error);
        reject(error);
        this.process = null;
      });
    });
  }

  /**
   * Send a prompt and stream the response
   */
  async *streamPrompt(prompt: string): AsyncGenerator<string, void, unknown> {
    const chunks: string[] = [];
    let resolveNext: ((value: string | null) => void) | null = null;
    let done = false;
    let error: Error | null = null;

    this.responseBuffer = '';

    this.process = spawn('claude', ['--print', prompt], {
      cwd: this.workingDirectory,
      shell: true,
      env: {
        ...process.env,
        FORCE_COLOR: '0',
      },
    });

    const timeoutId = setTimeout(() => {
      if (this.process) {
        this.process.kill('SIGTERM');
        error = new Error('Claude Code request timed out');
        if (resolveNext) resolveNext(null);
      }
    }, this.timeout);

    this.process.stdout?.on('data', (data: Buffer) => {
      const chunk = data.toString();
      this.responseBuffer += chunk;
      chunks.push(chunk);
      if (resolveNext) {
        const next = chunks.shift();
        resolveNext(next ?? null);
        resolveNext = null;
      }
    });

    this.process.stderr?.on('data', (data: Buffer) => {
      const chunk = data.toString();
      if (chunk.includes('Error') || chunk.includes('error')) {
        error = new Error(chunk);
      }
    });

    this.process.on('close', () => {
      clearTimeout(timeoutId);
      done = true;
      if (resolveNext) {
        resolveNext(null);
      }
      this.process = null;
    });

    this.process.on('error', (err) => {
      clearTimeout(timeoutId);
      error = err;
      done = true;
      if (resolveNext) {
        resolveNext(null);
      }
      this.process = null;
    });

    while (!done || chunks.length > 0) {
      if (error) throw error;

      if (chunks.length > 0) {
        yield chunks.shift()!;
      } else if (!done) {
        const chunk = await new Promise<string | null>((resolve) => {
          resolveNext = resolve;
        });
        if (chunk !== null) {
          yield chunk;
        }
      }
    }

    if (error) throw error;
  }

  abort(): void {
    if (this.process) {
      this.process.kill('SIGTERM');
      this.process = null;
    }
  }

  isRunning(): boolean {
    return this.process !== null;
  }
}

/**
 * Check if Claude Code CLI is available
 */
export async function isClaudeCodeAvailable(): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn('claude', ['--version'], {
      shell: true,
      stdio: 'pipe',
    });

    proc.on('close', (code) => {
      resolve(code === 0);
    });

    proc.on('error', () => {
      resolve(false);
    });

    // Timeout after 5 seconds
    setTimeout(() => {
      proc.kill();
      resolve(false);
    }, 5000);
  });
}
