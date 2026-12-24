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

  // an element with the id 'toolManager' has the same place in browsers without WebMCP
  if (toolManager?.registerTool) {
    return { api: toolManager, isDraft: true }
  }

  return document?.modelContext?.registerTool ? { api: document.modelContext, isDraft: false } : null
}

export function isSupported() {
  return findApi() !== null
}

/** @param {Promise<unknown>} promise */
export function waitForTools(promise) {
  // Chrome has this from version 160
  findApi()?.api.waitForToolsUntil?.(promise)
}

/**
 * @param {import('./webmcp.js').Tool} tool
 * @param {{ onerror?: (error: unknown) => void, signal?: AbortSignal }} [options]
 * @returns {Promise<boolean>}
 */
export async function registerTool(tool, { onerror, signal } = {}) {
  const found = findApi()

  if (!found || signal?.aborted) {
    return false
  }

  const { name, title, description, outputSchema } = tool
  const { audienceHint, effectHint, outputTrustHint } = tool.annotations ?? {}
  const annotations = {
    // the names before the current draft, Chrome 162 expects them even in `window.toolManager`
    consequentialHint: effectHint === `consequential`,
    debugging: audienceHint === `developer`,
    readOnlyHint: effectHint === `none`,
    untrustedContentHint: outputTrustHint === `untrusted`,
    ...tool.annotations
  }
  const inputSchema = tool.inputSchema ?? { type: `object`, properties: {} }
  /** @type {(input: any, options?: { signal?: AbortSignal }) => Promise<unknown>} */
  const execute = async (input, options) => {
    // Chrome passes a signal from version 153
    const callSignal = options?.signal ?? new AbortController().signal

    try {
      return (await tool.execute(input, { ...options, signal: callSignal })) ?? null
    } catch (error) {
      // agents often only learn that the tool has failed, so the page has to know why
      if (!callSignal.aborted) {
        (onerror ?? reportError)(error)
      }

      throw error
    }
  }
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
  if (signal?.aborted) {
    return
  }

  // HTML that was saved together with a list, for example by Turbo, must not get a second one
  element.querySelector(`[data-companero-tools]`)?.remove()

  const intro = element.textContent?.trim() ? `` : `For AI agents: this page offers WebMCP tools.`
  const list = document.createElement(`span`)

  function update() {
    // the first sentence is enough here, agents get the whole description together with the tool
    const entries = [...tools].map(({ name, description }) => `${name}: ${description.replace(/([.!?])\s+\p{Lu}.*/su, `$1`)}`)

    list.textContent = [intro, ...entries].join(` `)
    element.hidden = tools.size === 0
  }

  list.dataset.companeroTools = ``
  element.append(list)
  listeners.add(update)
  signal?.addEventListener(`abort`, () => {
    listeners.delete(update)
    list.remove()
    element.hidden = true
  })
  update()
}
