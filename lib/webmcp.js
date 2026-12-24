// Offers tools to AI agents through WebMCP: https://github.com/webmachinelearning/webmcp
//
// The standard is still changing. Its current draft uses `window.toolManager`, while the trial in
// Chrome has the older `document.modelContext`. Tools registered here work with both.

/** @type {Set<import('./webmcp.js').Tool>} */
const tools = new Set()
/** @type {Set<() => void>} */
const listeners = new Set()

/** @returns {{ api: any, isDraft: boolean } | null} */
function findApi() {
  const { document, toolManager } = /** @type {any} */ (globalThis)

  if (toolManager) {
    return { api: toolManager, isDraft: true }
  }

  return document?.modelContext ? { api: document.modelContext, isDraft: false } : null
}

export function isSupported() {
  return findApi() !== null
}

/** @param {Promise<unknown>} promise */
export function waitForTools(promise) {
  // only the current draft has this
  findApi()?.api.waitForToolsUntil?.(promise)
}

/**
 * @param {import('./webmcp.js').Tool} tool
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<boolean>}
 */
export async function registerTool(tool, { signal } = {}) {
  const found = findApi()

  if (!found || signal?.aborted) {
    return false
  }

  const { name, title, description, outputSchema } = tool
  const { effectHint, outputTrustHint } = tool.annotations ?? {}
  const annotations = {
    ...tool.annotations,
    // the names before the current draft, Chrome 162 expects them even in `window.toolManager`
    consequentialHint: effectHint === `consequential`,
    readOnlyHint: effectHint === `none`,
    untrustedContentHint: outputTrustHint === `untrusted`
  }
  const inputSchema = tool.inputSchema ?? { type: `object`, properties: {} }
  /** @type {(input: any, options?: any) => Promise<unknown>} */
  const execute = async (input, options) => (await tool.execute(input, options)) ?? null
  const definition = found.isDraft
    ? {
      name,
      execute,
      naturalLanguageProperties: { title, description, inputSchema, outputSchema: outputSchema ?? {}, annotations },
      // some versions of Chrome expect the signal here, others and the draft in the second argument
      signal
    }
    : {
      name,
      title,
      description,
      inputSchema,
      outputSchema,
      annotations,
      execute
    }

  try {
    await found.api.registerTool(definition, { signal })
  } catch (error) {
    if (signal?.aborted) {
      return false
    }

    const reason = error instanceof Error ? error.message : error

    throw new Error(`Tool '${name}' could not be registered: ${reason}`, { cause: error })
  }

  if (!signal?.aborted) {
    tools.add(tool)
    signal?.addEventListener(`abort`, () => {
      tools.delete(tool)
      listeners.forEach((listener) => { listener() })
    })
    listeners.forEach((listener) => { listener() })
  }

  return true
}

/**
 * @param {HTMLElement} element
 * @param {{ signal?: AbortSignal }} [options]
 */
export function announceTools(element, { signal } = {}) {
  const intro = element.textContent?.trim() ? `` : `For AI agents: this page offers WebMCP tools.`
  const list = new Text()

  function update() {
    // the first sentence is enough here, agents get the whole description together with the tool
    const entries = [...tools].map(({ name, description }) => `${name}: ${description.split(/(?<=[.!?])\s/)[0]}`)

    list.data = [intro, ...entries].join(` `)
    element.hidden = tools.size === 0
  }

  if (signal?.aborted) {
    return
  }

  element.append(list)
  listeners.add(update)
  signal?.addEventListener(`abort`, () => {
    listeners.delete(update)
    list.remove()
    element.hidden = true
  })
  update()
}
