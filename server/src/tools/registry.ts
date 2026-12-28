/**
 * Scoped tool registry.
 * Pipeline stages are tools: they register once and execute through the same
 * contract (input → output), so the pipeline never hardcodes stage internals
 * and every execution can be traced uniformly by the caller.
 */

export interface Tool<I, O> {
  readonly name: string;
  readonly description: string;
  execute(input: I): O | Promise<O>;
}

export class ToolRegistry {
  private readonly tools = new Map<string, Tool<unknown, unknown>>();

  register<I, O>(tool: Tool<I, O>): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool "${tool.name}" is already registered.`);
    }
    this.tools.set(tool.name, tool as Tool<unknown, unknown>);
  }

  get<I, O>(name: string): Tool<I, O> {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`Unknown tool "${name}". Registered: ${[...this.tools.keys()].join(', ')}`);
    }
    return tool as Tool<I, O>;
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  names(): string[] {
    return [...this.tools.keys()];
  }
}
