/** The names follow the current WebMCP draft. */
export interface Tool {
  /** Has to be unique on the page. Letters, digits, `_`, `-` and `.` are allowed. */
  name: string
  /** Shown to people, for example when the agent asks for permission. */
  title?: string
  /** Tells the agent what the tool does and when to use it. */
  description: string
  /** JSON Schema of the input. The browser doesn't check the input, so `execute` has to. */
  inputSchema?: object
  /** JSON Schema of the result. */
  outputSchema?: object
  annotations?: {
    /** `none`: only reads. `consequential`: serious or hard to undo. */
    effectHint?: 'unknown' | 'none' | 'modifies' | 'consequential'
    /** `untrusted`: the result can contain text from others, for example comments. */
    outputTrustHint?: 'unknown' | 'trusted' | 'untrusted'
  }
  /** Gets the input from the agent and returns a value that can be turned into JSON. */
  execute(input: any, options?: { signal?: AbortSignal }): unknown
}

/** Whether this browser offers WebMCP, in the current or the older version. */
export function isSupported(): boolean

/** Asks AI agents to wait for the promise before they look at the tools. Does nothing in the older version. */
export function waitForTools(promise: Promise<unknown>): void

/**
 * Offers a tool to AI agents until the signal is aborted.
 * Resolves to `false` if the browser doesn't support WebMCP or the signal is already aborted.
 */
export function registerTool(tool: Tool, options?: { signal?: AbortSignal }): Promise<boolean>

/**
 * Lists the tools in the text of an element, because agents often don't look for tools on their own.
 * Keeps the list up to date until the signal is aborted, and hides the element while there are no tools.
 * Text that is already in the element stays in front of the list.
 */
export function announceTools(element: HTMLElement, options?: { signal?: AbortSignal }): void
