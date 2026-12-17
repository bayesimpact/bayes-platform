import type { Tool, ToolRole } from "./tool"

/** The tools of a turn, by name. */
export class ToolBox {
  private readonly toolsByName: ReadonlyMap<string, Tool>

  constructor(tools: readonly Tool[] = []) {
    const toolsByName = new Map<string, Tool>()
    for (const tool of tools) {
      if (toolsByName.has(tool.name)) throw new Error(`Two tools are named "${tool.name}"`)
      toolsByName.set(tool.name, tool)
    }
    this.toolsByName = toolsByName
  }

  get isEmpty(): boolean {
    return this.toolsByName.size === 0
  }

  get tools(): Tool[] {
    return [...this.toolsByName.values()]
  }

  get names(): string[] {
    return [...this.toolsByName.keys()]
  }

  find(name: string): Tool | undefined {
    return this.toolsByName.get(name)
  }

  /** The names of the tools of a role. */
  namesWithRole(role: ToolRole): string[] {
    return this.tools.filter((tool) => tool.role === role).map((tool) => tool.name)
  }
}
