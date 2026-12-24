import type { Tool } from './webmcp.js'

export interface Context<Params = any> {
  el: HTMLElement
  /** The JSON in the attribute `data-params-<name>`, or an empty object. */
  params: Params
  /** Aborted as soon as the component leaves the page. */
  signal: AbortSignal
  /** Offers a tool to AI agents for as long as the component is on the page. Resolves to `false` if that wasn't possible. */
  registerTool(tool: Tool): Promise<boolean>
}

export interface Phases {
  /** Runs after the component has left the page. */
  unmount?(): unknown
  [phase: string]: ((detail?: any) => unknown) | undefined
}

/** Runs when an element with the component appears, and returns the phases it wants to react to. */
export type Component<Params = any> = (context: Context<Params>) => Phases | void | Promise<Phases | void>

export interface Companero {
  /** Defines a component for all elements with its name in `data-components`. */
  component<Params = any>(name: string, component: Component<Params>): void
  /**
   * Runs a phase in all components that have it.
   * With `keep`, components that appear later get it as well.
   */
  run(phase: string, detail?: any, options?: { keep?: boolean }): Promise<void>
  /** Components that appear from now on don't get this phase anymore. */
  forget(phase: string): void
  /** Starts all components in the page or in one element and follows changes from then on. A second call replaces the first. */
  start(element?: Element): void
  /** Stops all components. */
  stop(): void
}

export function createCompanero(options?: {
  /** Gets all errors from components, their phases and their tools. By default, they are reported like uncaught errors. */
  onerror?: (error: unknown) => void
}): Companero
