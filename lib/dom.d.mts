import type { Tool } from './webmcp.mjs'

/** Every phase of a component gets the same context, so components can keep their state on it. */
export interface Context {
  el: HTMLElement
  name: string
  /** The JSON in the attribute `data-component-param-<name>`, or `null`. */
  params: any
  /** Aborted as soon as the component leaves the page. */
  signal: AbortSignal
  /** Offers a tool to AI agents for as long as the component is on the page. */
  registerTool(tool: Tool): Promise<boolean>
  [state: string]: any
}

export type Phase = (context: Context, detail?: any) => unknown

export interface Component {
  mount?: Phase
  unmount?: Phase
  [phase: string]: Phase | undefined
}

export interface Instance {
  /** Defines a component for all elements with its name in `data-components`. */
  component(name: string, component: Component): void
  /**
   * Runs a phase on all components that have it.
   * With `keep`, components that appear later get it as well.
   */
  run(phase: string, detail?: any, options?: { keep?: boolean }): Promise<void>
  /** Starts to mount and unmount components, in the whole page or in one element. */
  start(element?: Element): void
  /** Unmounts all components. */
  stop(): void
}

export function createCompanero(options?: { onerror?: (error: unknown) => void }): Instance
