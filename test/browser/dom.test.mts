import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { openPage } from './chrome.mts'

let page: Awaited<ReturnType<typeof openPage>>

before(async () => { page = await openPage(`/sandbox/dom/index.html`) })
after(() => page?.close())

/**
 * Runs a script with a fresh instance `c` for the element `root` and returns what it recorded.
 * `recorder` is a component which records its phases, `tools` and `call` stand in for an AI agent.
 */
const run = (script: string) => page.run(`
  const { createCompanero } = await import('/lib/dom.mjs')
  const calls = []
  const errors = []
  const c = createCompanero({ onerror: (error) => { errors.push(error.message) } })
  const root = document.createElement('div')
  const tick = (ms = 20) => new Promise((resolve) => { setTimeout(resolve, ms) })
  const recorder = {
    mount() { calls.push('mount') },
    ping(context, detail) { calls.push(detail ?? 'ping') },
    unmount() { calls.push('unmount') }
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

  test(`keep running when their element is moved`, () => expectCalls(`
    c.component('a', recorder); c.start(root); await tick()
    root.append(document.createElement('div')); root.lastElementChild.append(root.firstElementChild)
  `, [`mount`]))

  test(`follow changes of data-components`, () => expectCalls(`
    c.component('a', recorder); c.component('b', { mount() { calls.push('b') } }); c.start(root); await tick()
    root.firstElementChild.dataset.components = 'b'
  `, [`mount`, `unmount`, `b`]))

  test(`get their parameters`, () => expectCalls(`
    root.innerHTML = '<p data-components="a" data-component-param-a=\\'{"city": "Bern"}\\'></p>'
    c.component('a', { mount({ params }) { calls.push(params.city) } }); c.start(root)
  `, [`Bern`]))

  test(`are only looked up by their own names`, () => expectCalls(`
    root.innerHTML = '<p data-components="toString constructor a"></p>'; c.component('a', recorder); c.start(root)
  `, [`mount`]))

  test(`are all unmounted by stop`, () => expectCalls(`
    c.component('a', recorder); c.start(root); await tick(); c.stop()
  `, [`mount`, `unmount`]))
})

describe(`Phases`, () => {
  test(`wait for a slow mount`, () => expectCalls(`
    c.component('a', { ...recorder, async mount() { await tick(30); calls.push('mounted') } })
    c.start(root); await c.run('ping')
  `, [`mounted`, `ping`]))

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

  test(`don't run on a component that was removed while it mounted`, () => expectCalls(`
    c.component('a', { ...recorder, async mount({ signal }) { await tick(30); calls.push(signal.aborted) } })
    c.start(root); await tick(5); root.innerHTML = ''; await c.run('ping'); await tick(50)
  `, [true, `unmount`]))
})

describe(`Errors`, () => {
  test(`in one component don't stop the others`, () => expectCalls(`
    root.innerHTML = '<p data-components="bad a"></p>'
    c.component('bad', { ...recorder, mount() { throw new Error('broken') } }); c.component('a', recorder)
    c.start(root); await c.run('ping')
  `, [`mount`, `ping`], [`broken`]))

  test(`are not reported for a request that was cancelled with the signal`, () => expectCalls(`
    c.component('a', { mount: ({ signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => { reject(signal.reason) })
    }) })
    c.start(root); await tick(); root.innerHTML = ''
  `, []))

  test(`in the parameters are reported once`, async () => {
    const { calls, errors } = await run(`
      root.innerHTML = '<p data-components="a" data-component-param-a="{x"></p>'
      c.component('a', recorder); c.start(root); await tick(); root.append('text')
    `)

    assert.deepEqual(calls, [])
    assert.equal(errors.length, 1)
  })
})

describe(`WebMCP tools`, () => {
  const tool = `{
    name: 'test_double', description: 'Doubles a number.',
    inputSchema: { type: 'object', properties: { n: { type: 'number' } }, required: ['n'] },
    annotations: { effectHint: 'none' },
    execute: ({ n }) => ({ result: n * 2 })
  }`

  test(`exist as long as their component`, () => expectCalls(`
    c.component('a', { mount: ({ registerTool }) => registerTool(${tool}) }); c.start(root); await tick()
    calls.push(await tools(), await call('test_double', { n: 4 }))
    const element = root.firstElementChild
    element.remove(); await tick(); calls.push(await tools())
    root.append(element); await tick(); calls.push(await tools())
  `, [[`test_double`], { result: 8 }, [], [`test_double`]]))

  test(`move on when their component is replaced`, () => expectCalls(`
    c.component('a', { mount: ({ registerTool }) => registerTool(${tool}) }); c.start(root); await tick()
    root.innerHTML = '<p data-components="a"></p>'; await tick(); calls.push(await tools())
  `, [[`test_double`]]))

  test(`with a name that is taken are reported, but their component runs`, async () => {
    const { calls, errors } = await run(`
      root.innerHTML = '<p data-components="a"></p><p data-components="a"></p>'
      c.component('a', { ...recorder, async mount({ registerTool }) { calls.push(await registerTool(${tool})) } })
      c.start(root); await c.run('ping'); calls.sort(); calls.push(await tools())
    `)

    assert.deepEqual(calls, [false, `ping`, `ping`, true, [`test_double`]])
    assert.equal(errors.length, 1)
    assert.match(errors[0], /^Tool 'test_double' could not be registered: /)
  })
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
      `map Bern: mounted, waits for consent`,
      `map Bern: loaded after consent`
    ])
  })

  test(`offers the tool only while the courses are there`, async () => {
    const shownTools = () => page.run(`return document.querySelector('.tools').textContent`)

    assert.equal(await shownTools(), `filter_courses`)
    await click(`toggleCourses`)
    assert.equal(await shownTools(), `none`)
    await click(`toggleCourses`)
    assert.equal(await shownTools(), `filter_courses`)
  })

  test(`has no uncaught errors`, () => { assert.deepEqual(page.errors, []) })
})

describe(`README`, () => {
  test(`has a working example`, async () => {
    const readme = readFileSync(join(import.meta.dirname, `../../README.md`), `utf8`)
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
      const input = { text: 'cooking' }
      const result = tool.execute ? await tool.execute(input) : JSON.parse(await context.executeTool(tool, input))

      frame.remove()

      return result
    `), [`Italian cooking`])
    assert.deepEqual(page.errors, [])
  })
})
