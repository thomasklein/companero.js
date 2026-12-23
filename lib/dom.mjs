// Components for server-rendered HTML: they start when their element appears and stop when it is removed.
import { registerTool } from './webmcp.mjs'

/**
 * @typedef {import('./dom.mjs').Component} Component
 * @typedef {import('./dom.mjs').Context} Context
 * @typedef {{
 *   context: Context, controller: AbortController, definition: Component, isMounted: boolean, queue: Promise<void>
 * }} Instance
 */

/**
 * @param {{ onerror?: (error: unknown) => void }} [options]
 * @returns {import('./dom.mjs').Instance}
 */
export function createCompanero({ onerror = reportError } = {}) {
  /** @type {Map<string, Component>} */
  const definitions = new Map()
  /** @type {Map<Element, Map<string, Instance>>} */
  const instances = new Map()
  /**
   * Phases which also apply to components that appear later, with their detail.
   *
   * @type {Map<string, any>}
   */
  const keptPhases = new Map()
  /** @type {Element | null} */
  let root = null
  const observer = new MutationObserver(update)

  /**
   * Phases of one component run one after the other, so none of them runs before 'mount' is done.
   *
   * @param {Instance} instance
   * @param {() => unknown} task
   */
  function enqueue(instance, task) {
    instance.queue = instance.queue.then(task).then(() => {}, (error) => {
      const { signal } = instance.context
      // a request that was cancelled because its component is gone is not an error
      const isCancelled = signal.aborted && (error === signal.reason || error?.name === `AbortError`)

      if (!isCancelled) {
        onerror(error)
      }
    })

    return instance.queue
  }

  /**
   * @param {Instance} instance
   * @param {string} phase
   * @param {any} detail
   */
  function runPhase(instance, phase, detail) {
    return enqueue(instance, () => {
      if (instance.isMounted && !instance.context.signal.aborted) {
        return instance.definition[phase]?.(instance.context, detail)
      }
    })
  }

  /**
   * @param {HTMLElement} el
   * @param {string} name
   * @param {Component} definition
   */
  function mount(el, name, definition) {
    const controller = new AbortController()
    const { signal } = controller
    /** @type {Context} */
    const context = {
      el,
      name,
      params: null,
      signal,
      // a tool that can't be registered is reported, but doesn't stop the component
      registerTool: (tool) => registerTool(tool, { signal }).catch((error) => {
        onerror(error)

        return false
      })
    }
    /** @type {Instance} */
    const instance = { context, controller, definition, isMounted: false, queue: Promise.resolve() }

    enqueue(instance, async () => {
      if (context.signal.aborted) {
        return
      }

      try {
        context.params = JSON.parse(el.getAttribute(`data-component-param-${name}`) ?? `null`)
        await definition.mount?.(context)
        instance.isMounted = true
      } catch (error) {
        controller.abort()
        throw error
      }
    })
    keptPhases.forEach((detail, phase) => { runPhase(instance, phase, detail) })

    return instance
  }

  /** @param {Instance} instance */
  function unmount(instance) {
    instance.controller.abort()
    enqueue(instance, () => {
      if (instance.isMounted) {
        return instance.definition.unmount?.(instance.context)
      }
    })
  }

  /**
   * Mounts and unmounts whatever is needed to match the current state of the element.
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
        unmount(instance)
      }
    })
    names.forEach((name) => {
      const definition = definitions.get(name)

      if (definition && !running.has(name)) {
        running.set(name, mount(/** @type {HTMLElement} */ (el), name, definition))
      }
    })

    if (running.size) {
      instances.set(el, running)
    } else {
      instances.delete(el)
    }
  }

  // an element that is only moved within the page is still there at this point and keeps running
  function update() {
    [...instances.keys()].forEach(sync)

    if (root) {
      sync(root)
      root.querySelectorAll(`[data-components]`).forEach(sync)
    }
  }

  return {
    component(name, definition) {
      if (definitions.has(name)) {
        throw new Error(`Component '${name}' is already registered.`)
      }

      definitions.set(name, definition)
      update()
    },

    async run(phase, detail, { keep = false } = {}) {
      if (phase === `mount` || phase === `unmount`) {
        throw new Error(`'${phase}' runs automatically.`)
      }

      // include elements which were added right before this call
      update()

      const running = [...instances.values()].flatMap((byName) => [...byName.values()])

      if (keep) {
        keptPhases.set(phase, detail)
      }

      await Promise.all(running.map((instance) => runPhase(instance, phase, detail)))
    },

    start(element = document.documentElement) {
      root = element
      observer.observe(root, { attributeFilter: [`data-components`], childList: true, subtree: true })
      update()
    },

    stop() {
      observer.disconnect()
      root = null
      update()
    }
  }
}
