import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { openPage } from './chrome.mts'

let page: Awaited<ReturnType<typeof openPage>>

before(async () => { page = await openPage(`/sandbox/index.html`) })
after(() => page?.close())

/**
 * Runs a script with a fresh instance `c` for the element `root` and returns what it recorded.
 * `recorder` is a component which records its phases, `tools` and `call` stand in for an AI agent.
 */
const run = (script: string) => page.run(`
  const { createCompanero } = await import('/lib/companero.js')
  const calls = []
  const errors = []
  const c = createCompanero({ onerror: (error) => { errors.push(error.message) } })
  const root = document.createElement('div')
  const tick = (ms = 20) => new Promise((resolve) => { setTimeout(resolve, ms) })
  const recorder = () => {
    calls.push('mount')

    return {
      ping(detail) { calls.push(detail ?? 'ping') },
      unmount() { calls.push('unmount') }
    }
  }
  const source = window.ToolSource ? new ToolSource(window) : document.modelContext
  const list = async () => source.tools ?? await source.getTools()
  const tools = async () => (await list()).map(({ name }) => name).filter((name) => name.startsWith('test_'))
  const call = async (name, input) => {
    const tool = (await list()).find((tool) => tool.name === name)

    // the older version returns every result as a string
    return tool.execute ? tool.execute(input) : JSON.parse(await source.executeTool(tool, input))
  }

  document.body.append(root)
  root.innerHTML = '<p data-components="a"></p>'
  ${script}
  await tick()

  const result = { calls: [...calls], errors: [...errors] }

  c.stop()
  await tick()
  root.remove()

  return result
`)

const expectCalls = async (script: string, calls: unknown[], errors: string[] = []) => {
  assert.deepEqual(await run(script), { calls, errors })
}

describe(`Components`, () => {
  test(`start and stop with their element`, () => expectCalls(`
    c.component('a', recorder); c.start(root); await tick(); root.innerHTML = ''
  `, [`mount`, `unmount`]))

  test(`can be defined after the start`, () => expectCalls(`
    c.start(root); c.component('a', recorder)
  `, [`mount`]))

  test(`can only be defined once`, () => expectCalls(`
    c.component('a', recorder)
    try { c.component('a', recorder) } catch ({ message }) { calls.push(message) }
  `, [`Component 'a' already exists.`]))

  test(`don't have to return phases`, () => expectCalls(`
    c.component('a', () => { calls.push('mount') }); c.start(root); await c.run('ping'); c.stop()
  `, [`mount`]))

  test(`keep running when their element is moved`, () => expectCalls(`
    c.component('a', recorder); c.start(root); await tick()
    root.append(document.createElement('div')); root.lastElementChild.append(root.firstElementChild)
  `, [`mount`]))

  test(`follow changes of data-components`, () => expectCalls(`
    c.component('a', recorder); c.component('b', () => { calls.push('b') }); c.start(root); await tick()
    root.firstElementChild.dataset.components = 'b'
  `, [`mount`, `unmount`, `b`]))

  test(`get their own parameters, or an empty object`, () => expectCalls(`
    root.innerHTML = '<p data-components="a b" data-params-a=\\'{"city": "Bern"}\\'></p>'
    c.component('a', ({ params }) => { calls.push(params) }); c.component('b', ({ params }) => { calls.push(params) })
    c.start(root)
  `, [{ city: `Bern` }, {}]))

  test(`get their parameters in SVG as well`, () => expectCalls(`
    root.innerHTML = '<svg data-components="lineChart" data-params-lineChart=\\'{"city": "Bern"}\\'></svg>'
    c.component('lineChart', ({ params }) => { calls.push(params) }); c.start(root)
  `, [{ city: `Bern` }]))

  test(`are only looked up by their own names`, () => expectCalls(`
    root.innerHTML = '<p data-components="toString constructor a"></p>'; c.component('a', recorder); c.start(root)
  `, [`mount`]))

  test(`stop and start again with the instance`, () => expectCalls(`
    c.component('a', recorder); c.start(root); await tick(); c.stop(); await tick(); c.start(root)
  `, [`mount`, `unmount`, `mount`]))

  test(`stop outside of the element that is started last`, () => expectCalls(`
    root.innerHTML = '<div><p data-components="a"></p></div><div></div>'
    c.component('a', recorder); c.start(root.firstElementChild); await tick(); c.start(root.lastElementChild); await tick()
    root.firstElementChild.append(root.querySelector('p').cloneNode())
  `, [`mount`, `unmount`]))

  test(`stop and start with the element that was started`, () => expectCalls(`
    c.component('a', recorder); root.remove(); c.start(root); await tick(); calls.push('added')
    document.body.append(root); await tick(); calls.push('removed'); root.remove()
  `, [`added`, `mount`, `removed`, `unmount`]))
})

describe(`Phases`, () => {
  test(`wait until the component is ready`, () => expectCalls(`
    c.component('a', async () => { await tick(30); return recorder() })
    c.start(root); await c.run('ping')
  `, [`mount`, `ping`]))

  test(`get the detail`, () => expectCalls(`
    c.component('a', recorder); c.start(root); await c.run('ping', 'detail')
  `, [`mount`, `detail`]))

  test(`include an element that was just added`, () => expectCalls(`
    c.component('a', recorder); root.innerHTML = ''; c.start(root)
    root.innerHTML = '<p data-components="a"></p>'; await c.run('ping')
  `, [`mount`, `ping`]))

  test(`reach later components only with keep`, () => expectCalls(`
    c.component('a', recorder); c.start(root); await c.run('ping', 'once'); await c.run('ping', 'kept', { keep: true })
    root.append(root.firstElementChild.cloneNode())
  `, [`mount`, `once`, `kept`, `mount`, `kept`]))

  test(`don't reach later components after forget`, () => expectCalls(`
    c.component('a', recorder); c.start(root); await c.run('ping', 'kept', { keep: true }); c.forget('ping')
    root.append(root.firstElementChild.cloneNode())
  `, [`mount`, `kept`, `mount`]))

  test(`run in the order in which they were kept last`, () => expectCalls(`
    root.innerHTML = ''; c.start(root)
    c.component('a', () => ({ pause() { calls.push('pause') }, resume() { calls.push('resume') } }))
    for (const phase of ['pause', 'resume', 'pause']) await c.run(phase, undefined, { keep: true })
    root.innerHTML = '<p data-components="a"></p>'
  `, [`resume`, `pause`]))

  test(`don't run in a component that was removed before it was ready`, () => expectCalls(`
    c.component('a', async ({ signal }) => { await tick(30); calls.push(signal.aborted); return recorder() })
    c.start(root); await tick(5); root.innerHTML = ''; await c.run('ping'); await tick(50)
  `, [true, `mount`, `unmount`]))

  test(`only run if the component has defined them`, () => expectCalls(`
    const inherited = { inherited() { calls.push('wrong') } }
    c.component('a', () => Object.assign(Object.create(inherited), recorder())); c.start(root)
    await c.run('inherited'); await c.run('toString')
  `, [`mount`]))

  test(`can't be used to unmount`, () => expectCalls(`
    c.component('a', recorder); c.start(root); await c.run('unmount').catch(({ message }) => { calls.push(message) })
  `, [`mount`, `'unmount' runs automatically.`]))
})

describe(`Errors`, () => {
  test(`in one component don't stop the others`, () => expectCalls(`
    root.innerHTML = '<p data-components="bad a"></p>'
    c.component('bad', () => { throw new Error('broken') }); c.component('a', recorder)
    c.start(root); await c.run('ping')
  `, [`mount`, `ping`], [`broken`]))

  test(`in a phase don't stop the component`, () => expectCalls(`
    c.component('a', () => ({ ...recorder(), fail() { throw new Error('broken') } }))
    c.start(root); await c.run('fail'); await c.run('ping')
  `, [`mount`, `ping`], [`broken`]))

  test(`clean up what a component has started before it failed`, () => expectCalls(`
    c.component('a', ({ signal }) => {
      signal.addEventListener('abort', () => { calls.push('cleaned up') })
      throw new Error('broken')
    })
    c.start(root)
  `, [`cleaned up`], [`broken`]))

  test(`are not reported for a request that was cancelled with the signal`, () => expectCalls(`
    c.component('a', ({ signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => { reject(signal.reason) })
    }))
    c.start(root); await tick(); root.innerHTML = ''
  `, []))

  test(`are reported for a request that was cancelled for another reason`, () => expectCalls(`
    c.component('a', () => { throw new DOMException('other reason', 'AbortError') }); c.start(root)
  `, [], [`other reason`]))

  test(`in onerror don't stop the component`, () => expectCalls(`
    const reported = []
    const listener = (event) => { event.preventDefault(); reported.push(event.error.message) }
    const strict = createCompanero({ onerror(error) { throw error } })

    window.addEventListener('error', listener)
    strict.component('a', () => ({ ...recorder(), fail() { throw new Error('broken') } }))
    strict.start(root); await strict.run('fail'); await strict.run('ping'); strict.stop(); await tick()
    window.removeEventListener('error', listener)
    calls.push(reported)
  `, [`mount`, `ping`, `unmount`, [`broken`]]))

  test(`in the parameters are reported once`, () => expectCalls(`
    root.innerHTML = '<p data-components="a" data-params-a="{x"></p>'
    c.component('a', recorder); c.start(root); await tick(); root.append('text')
  `, [], [`The parameters of component 'a' are not valid JSON.`]))
})

describe(`WebMCP tools`, () => {
  const tool = `{
    name: 'test_double', description: 'Doubles a number.',
    inputSchema: { type: 'object', properties: { n: { type: 'number' } }, required: ['n'] },
    annotations: { effectHint: 'none' },
    execute: ({ n }) => ({ result: n * 2 })
  }`

  test(`exist as long as their component`, () => expectCalls(`
    c.component('a', ({ registerTool }) => { registerTool(${tool}) }); c.start(root); await tick()
    calls.push(await tools(), await call('test_double', { n: 4 }))
    const element = root.firstElementChild
    element.remove(); await tick(); calls.push(await tools())
    root.append(element); await tick(); calls.push(await tools())
  `, [[`test_double`], { result: 8 }, [], [`test_double`]]))

  test(`tell agents that they only read`, () => expectCalls(`
    c.component('a', ({ registerTool }) => { registerTool(${tool}) }); c.start(root); await tick()
    const { annotations } = (await list()).find(({ name }) => name === 'test_double')
    calls.push(annotations.readOnlyHint || annotations.effectHint === 'none')
  `, [true]))

  test(`move on when their component is replaced`, () => expectCalls(`
    c.component('a', ({ registerTool }) => { registerTool(${tool}) }); c.start(root); await tick()
    root.innerHTML = '<p data-components="a"></p>'; await tick(); calls.push(await tools())
  `, [[`test_double`]]))

  test(`report their errors to onerror as well as to the agent`, () => expectCalls(`
    c.component('a', ({ registerTool }) => {
      registerTool({ name: 'test_broken', description: 'Fails.', execute() { throw new Error('broken') } })
    })
    c.start(root); await tick(); await call('test_broken', {}).catch(() => { calls.push('agent knows') })
  `, [`agent knows`], [`broken`]))

  test(`disappear when their component fails`, () => expectCalls(`
    c.component('a', async ({ registerTool }) => {
      await registerTool(${tool}); calls.push(await tools()); throw new Error('broken')
    })
    c.start(root); await tick(50); calls.push(await tools())
  `, [[`test_double`], []], [`broken`]))

  test(`with a name that is taken are reported, but their component runs`, async () => {
    const { calls, errors } = await run(`
      root.innerHTML = '<p data-components="a"></p><p data-components="a"></p>'
      c.component('a', async ({ registerTool }) => {
        calls.push(await registerTool(${tool}))

        return { ping() { calls.push('ping') } }
      })
      c.start(root); await c.run('ping'); calls.sort(); calls.push(await tools())
    `)

    assert.deepEqual(calls, [false, `ping`, `ping`, true, [`test_double`]])
    assert.equal(errors.length, 1)
    assert.match(errors[0], /^Tool 'test_double' could not be registered: /)
  })

  test(`are listed in the text of an element while they exist`, () => expectCalls(`
    const { announceTools } = await import('/lib/webmcp.js')
    const note = () => {
      const { hidden, textContent } = root.querySelector('.note')

      return [hidden, textContent.match(/^Hello agents.|test_double: .+?[.]/g)]
    }

    root.innerHTML = '<p class="note" data-components="note" hidden>Hello <b>agents</b>.</p><p data-components="a"></p>'
    c.component('a', ({ registerTool }) => { registerTool(${tool}) })
    c.component('note', ({ el, signal }) => { announceTools(el, { signal }) }); c.start(root); await tick()
    calls.push(note()); root.lastElementChild.remove(); await tick(); calls.push(note()[1])
    c.stop(); await tick(); calls.push(note(), root.querySelector('.note').innerHTML)
  `, [[false, [`Hello agents.`, `test_double: Doubles a number.`]], [`Hello agents.`], [true, [`Hello agents.`]], `Hello <b>agents</b>.`]))

  test(`are listed once when saved HTML is restored`, () => expectCalls(`
    const { announceTools } = await import('/lib/webmcp.js')

    root.innerHTML = '<p data-components="note" hidden></p><p data-components="a"></p>'
    c.component('a', ({ registerTool }) => {
      registerTool({ name: 'test_shop', description: 'Finds shoes, e.g. boots. Returns prices.', execute() {} })
    })
    c.component('note', ({ el, signal }) => { announceTools(el, { signal }) }); c.start(root); await tick()
    // Turbo and htmx do this when people go back
    const saved = root.innerHTML

    root.innerHTML = ''; await tick(); root.innerHTML = saved; await tick()
    calls.push(root.textContent.replace(/filter_courses: .+?[.] /, ''))
  `, [`For AI agents: this page offers WebMCP tools. test_shop: Finds shoes, e.g. boots.`]))

  test(`make agents wait until a slow component is ready`, () => expectCalls(`
    const original = Object.getOwnPropertyDescriptor(window, 'toolManager')

    Object.defineProperty(window, 'toolManager', { configurable: true, value: {
      async registerTool() {},
      waitForToolsUntil(promise) { calls.push('wait'); promise.then(() => { calls.push('go on') }) }
    } })
    c.component('a', async () => { await tick(30); return recorder() }); c.start(root); await tick(60)
    delete window.toolManager
    if (original) Object.defineProperty(window, 'toolManager', original)
  `, [`wait`, `mount`, `go on`]))
})

describe(`Demo page`, () => {
  const entries = () => page.run(`return [...document.querySelectorAll('.log li')].map((n) => n.textContent).reverse()`)
  const click = (action: string) => page.run(`
    document.querySelector('[data-action=${action}]').click()
    await new Promise((resolve) => { setTimeout(resolve, 50) })
  `)

  test(`loads maps after consent, also those added later`, async () => {
    await click(`consent`)
    await click(`addMap`)

    assert.deepEqual((await entries()).slice(-3), [
      `map Zurich: loaded after consent`,
      `map Bern: started, waits for consent`,
      `map Bern: loaded after consent`
    ])
  })

  test(`offers and announces the tool only while the courses are there`, async () => {
    const note = () => page.run(`
      const { hidden, innerText } = document.querySelector('.tools')

      return hidden ? 'hidden' : innerText
    `)
    const announced = `For AI agents: this page offers WebMCP tools. filter_courses: Filters the courses shown on this page by title and returns the matching titles.`

    assert.equal(await note(), announced)
    await click(`toggleCourses`)
    assert.equal(await note(), `hidden`)
    await click(`toggleCourses`)
    assert.equal(await note(), announced)
  })

  test(`has no uncaught errors`, () => { assert.deepEqual(page.errors, []) })
})

describe(`README`, () => {
  test(`has a working example`, async () => {
    const readme = readFileSync(join(import.meta.dirname, `../README.md`), `utf8`)
    const example = readme.match(/```html\n(.+?)```/s)?.[1].replace(/https:\/\/cdn[^']+\/lib\//, `/lib/`)

    assert.deepEqual(await page.run(`
      const frame = document.createElement('iframe')
      const loaded = new Promise((resolve) => { frame.onload = resolve })

      frame.srcdoc = ${JSON.stringify(example)}
      document.body.append(frame)
      await loaded

      const { contentWindow: view } = frame
      const context = view.document.modelContext
      const source = view.ToolSource && new view.ToolSource(view)

      // the list of a new source is filled a moment later
      await new Promise((resolve) => { setTimeout(resolve, 50) })

      const tools = source?.tools ?? await context.getTools()
      const tool = tools.find(({ name }) => name === 'find_courses')
      const input = { text: 'POTTERY' }
      const result = tool.execute ? await tool.execute(input) : JSON.parse(await context.executeTool(tool, input))

      frame.remove()

      return result
    `), [`Pottery for beginners`])
    assert.deepEqual(page.errors, [])
  })
})
