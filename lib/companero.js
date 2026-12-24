// Components for server-rendered HTML: they start when their element appears and stop when it is removed.
import { registerTool, waitForTools } from './webmcp.js'

/**
 * @typedef {import('./companero.js').Component} Component
 * @typedef {import('./companero.js').Phases} Phases
 * @typedef {{ remove(): void, run(phase: string, detail: unknown): Promise<void> }} Instance
 */

/**
 * @param {Element} el
 * @param {string} name
 */
function readParams(el, name) {
  try {
    // the browser reads attribute names in lower case, and SVG elements are strict about it
    return JSON.parse(el.getAttribute(`data-params-${name.toLowerCase()}`) ?? `{}`)
  } catch (error) {
    throw new Error(`The parameters of component '${name}' are not valid JSON.`, { cause: error })
  }
}

/**
 * @param {{ onerror?: (error: unknown) => void }} [options]
 * @returns {import('./companero.js').Companero}
 */
export function createCompanero({ onerror = reportError } = {}) {
  /** @type {Map<string, Component>} */
  const components = new Map()
  /** @type {Map<Element, Map<string, Instance>>} */
  const instances = new Map()
  /**
   * Phases that components get as well if they appear later, with their detail.
   *
   * @type {Map<string, unknown>}
   */
  const keptPhases = new Map()
  /** @type {Element | null} */
  let root = null
  const observer = new MutationObserver(update)

  /**
   * @param {Element} el
   * @param {string} name
   * @param {Component} component
   * @returns {Instance}
   */
  function mount(el, name, component) {
    const controller = new AbortController()
    const { signal } = controller
    /** @type {Phases} */
    let phases = {}
    let queue = Promise.resolve()

    /** @param {any} error */
    function report(error) {
      // a request that was cancelled because its component is gone is not an error
      if (signal.aborted && (error === signal.reason || error?.name === `AbortError`)) {
        return
      }

      try {
        onerror(error)
      } catch (thrown) {
        // the component has to go on, also to clean up later
        reportError(thrown)
      }
    }

    /**
     * Everything in a component runs one after the other, so no phase starts before the component is ready.
     *
     * @param {() => any} task
     */
    function enqueue(task) {
      queue = queue.then(task).catch(report)

      return queue
    }

    /** @type {Instance['run']} */
    const run = (phase, detail) => enqueue(() => {
      if (!signal.aborted && Object.hasOwn(phases, phase)) {
        return phases[phase]?.(detail)
      }
    })

    waitForTools(enqueue(async () => {
      if (signal.aborted) {
        return
      }

      try {
        phases = await component({
          el: /** @type {HTMLElement} */ (el),
          params: readParams(el, name),
          signal,
          // a tool that can't be registered is reported, but doesn't stop the component
          registerTool: (tool) => registerTool(tool, { onerror: report, signal }).catch((error) => {
            report(error)

            return false
          })
        }) ?? {}
      } catch (error) {
        report(error)
        // cleans up what the component has started before it failed
        controller.abort()
      }
    }))
    keptPhases.forEach((detail, phase) => { run(phase, detail) })

    return {
      run,
      remove() {
        controller.abort()
        enqueue(() => phases.unmount?.())
      }
    }
  }

  /**
   * Starts and stops components to match the current state of the element.
   *
   * @param {Element} el
   */
  function sync(el) {
    const isOnPage = root !== null && el.isConnected && root.contains(el)
    const names = isOnPage ? (el.getAttribute(`data-components`) ?? ``).split(/\s+/) : []
    const running = instances.get(el) ?? new Map()

    running.forEach((instance, name) => {
      if (!names.includes(name)) {
        running.delete(name)
        instance.remove()
      }
    })
    names.forEach((name) => {
      const component = components.get(name)

      if (component && !running.has(name)) {
        running.set(name, mount(el, name, component))
      }
    })

    if (running.size) {
      instances.set(el, running)
    } else {
      instances.delete(el)
    }
  }

  // an element that was only moved within the page is back in place at this point and keeps running
  function update() {
    [...instances.keys()].forEach(sync)

    if (root) {
      sync(root)
      root.querySelectorAll(`[data-components]`).forEach(sync)
    }
  }

  return {
    component(name, component) {
      if (components.has(name)) {
        throw new Error(`Component '${name}' already exists.`)
      }

      components.set(name, component)
      update()
    },

    async run(phase, detail, { keep = false } = {}) {
      if (phase === `unmount`) {
        throw new Error(`'unmount' runs automatically.`)
      }

      // include elements that were added right before this call
      update()

      const running = [...instances.values()].flatMap((byName) => [...byName.values()])

      if (keep) {
        // the phase that was kept last also runs last
        keptPhases.delete(phase)
        keptPhases.set(phase, detail)
      }

      await Promise.all(running.map((instance) => instance.run(phase, detail)))
    },

    forget(phase) {
      keptPhases.delete(phase)
    },

    start(element = document.documentElement) {
      const options = { attributeFilter: [`data-components`], childList: true, subtree: true }

      observer.disconnect()
      root = element
      observer.observe(element, options)
      // the element itself can also be removed from the page or added later
      observer.observe(element.ownerDocument, options)
      update()
    },

    stop() {
      observer.disconnect()
      root = null
      update()
    }
  }
}
