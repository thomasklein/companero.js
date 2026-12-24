import assert from 'node:assert/strict'
import { afterEach, describe, mock, test } from 'node:test'
import { isSupported, registerTool, waitForTools } from '../lib/webmcp.js'
import type { Tool } from '../lib/webmcp.js'

const browser = globalThis as any
const tool: Tool = {
  name: `search`,
  title: `Search`,
  description: `Searches the page.`,
  inputSchema: { type: `object`, properties: { text: { type: `string` } } },
  annotations: { audienceHint: `developer`, effectHint: `none`, outputTrustHint: `untrusted` },
  execute: ({ text }) => `found ${text}`
}

// the names from the current draft and the ones before
const allHints = {
  audienceHint: `developer`,
  consequentialHint: false,
  debugging: true,
  effectHint: `none`,
  outputTrustHint: `untrusted`,
  readOnlyHint: true,
  untrustedContentHint: true
}

// stands in for the browser and keeps what was registered
const fakeApi = () => ({ registerTool: mock.fn<(...args: any[]) => Promise<void>>(async () => {}) })

afterEach(() => {
  delete browser.document
  delete browser.toolManager
})

describe(`Without WebMCP`, () => {
  test(`nothing is registered and nothing fails`, async () => {
    assert.equal(isSupported(), false)
    assert.equal(await registerTool(tool), false)
    waitForTools(Promise.resolve())
  })

  test(`an element with the id 'toolManager' is not mistaken for it`, async () => {
    browser.toolManager = { tagName: `DIV` }

    assert.equal(isSupported(), false)
    assert.equal(await registerTool(tool), false)
  })
})

describe(`With window.toolManager (current draft)`, () => {
  test(`tool is described in naturalLanguageProperties`, async () => {
    browser.toolManager = fakeApi()

    assert.equal(isSupported(), true)
    assert.equal(await registerTool(tool), true)

    const [{ name, naturalLanguageProperties }] = browser.toolManager.registerTool.mock.calls[0].arguments

    assert.equal(name, `search`)
    assert.deepEqual(naturalLanguageProperties, {
      annotations: allHints,
      description: `Searches the page.`,
      inputSchema: tool.inputSchema,
      outputSchema: {},
      title: `Search`
    })
  })

  test(`signal is passed in both places where browsers may expect it`, async () => {
    const { signal } = new AbortController()

    browser.toolManager = fakeApi()
    await registerTool(tool, { signal })

    const [definition, options] = browser.toolManager.registerTool.mock.calls[0].arguments

    assert.equal(definition.signal, signal)
    assert.equal(options.signal, signal)
  })

  test(`agents are asked to wait for tools`, () => {
    const promise = Promise.resolve()

    browser.toolManager = { ...fakeApi(), waitForToolsUntil: mock.fn() }
    waitForTools(promise)

    assert.equal(browser.toolManager.waitForToolsUntil.mock.calls[0].arguments[0], promise)
  })

  test(`it is preferred to the older version`, async () => {
    browser.toolManager = fakeApi()
    browser.document = { modelContext: fakeApi() }
    await registerTool(tool)

    assert.equal(browser.toolManager.registerTool.mock.callCount(), 1)
    assert.equal(browser.document.modelContext.registerTool.mock.callCount(), 0)
  })
})

describe(`With document.modelContext (Chrome's trial)`, () => {
  test(`tool is translated to the older version`, async () => {
    const { signal } = new AbortController()

    browser.document = { modelContext: fakeApi() }

    assert.equal(isSupported(), true)
    waitForTools(Promise.resolve())
    assert.equal(await registerTool(tool, { signal }), true)

    const [{ execute, ...definition }, options] = browser.document.modelContext.registerTool.mock.calls[0].arguments

    assert.deepEqual(definition, {
      annotations: allHints,
      description: `Searches the page.`,
      inputSchema: tool.inputSchema,
      name: `search`,
      outputSchema: undefined,
      title: `Search`
    })
    assert.equal(options.signal, signal)
    assert.equal(await execute({ text: `x` }), `found x`)
  })
})

describe(`In both versions`, () => {
  const install = {
    'document.modelContext': (api: unknown) => { browser.document = { modelContext: api } },
    'window.toolManager': (api: unknown) => { browser.toolManager = api }
  }

  Object.entries(install).forEach(([version, installApi]) => {
    test(`${version}: a tool without a result returns null`, async () => {
      const api = fakeApi()

      installApi(api)
      await registerTool({ name: `quiet`, description: `Returns nothing.`, execute() {} })

      assert.equal(await api.registerTool.mock.calls[0].arguments[0].execute({}), null)
    })

    test(`${version}: a tool always gets a signal, also in browsers that don't pass one yet`, async () => {
      const api = fakeApi()
      const { signal } = new AbortController()

      installApi(api)
      await registerTool({ ...tool, execute: (input, options) => options.signal })

      const { execute } = api.registerTool.mock.calls[0].arguments[0]

      assert.equal(await execute({}, { signal }), signal)
      assert.ok(await execute({}) instanceof AbortSignal)
      assert.ok(await execute({}, {}) instanceof AbortSignal)
    })

    test(`${version}: errors of a tool go to the agent and to onerror, unless the agent has cancelled`, async () => {
      const api = fakeApi()
      const controller = new AbortController()
      const error = new Error(`broken`)
      const onerror = mock.fn()

      installApi(api)
      await registerTool({ ...tool, execute() { throw error } }, { onerror })

      const { execute } = api.registerTool.mock.calls[0].arguments[0]

      await assert.rejects(execute({}, controller), error)
      controller.abort()
      await assert.rejects(execute({}, controller), error)

      assert.deepEqual(onerror.mock.calls.map((call) => call.arguments), [[error]])
    })

    test(`${version}: hints with the older names are kept`, async () => {
      const api = fakeApi()

      installApi(api)
      // tools from the documentation of Chrome or ChatGPT have these names
      await registerTool({ ...tool, annotations: { readOnlyHint: true } as Tool[`annotations`] })

      const [{ annotations, naturalLanguageProperties }] = api.registerTool.mock.calls[0].arguments

      assert.equal((annotations ?? naturalLanguageProperties.annotations).readOnlyHint, true)
    })

    test(`${version}: a rejected tool is named in the error`, async () => {
      const cause = new Error(`Duplicate tool name`)

      installApi({ registerTool: () => Promise.reject(cause) })

      await assert.rejects(registerTool(tool), { cause, message: `Tool 'search' could not be registered: Duplicate tool name` })
    })

    test(`${version}: an aborted signal is not an error`, async () => {
      const api = fakeApi()
      const controller = new AbortController()

      installApi(api)
      controller.abort()

      assert.equal(await registerTool(tool, controller), false)
      assert.equal(api.registerTool.mock.callCount(), 0)
    })

    test(`${version}: aborting while the tool is being registered is not an error`, async () => {
      const controller = new AbortController()

      installApi({
        registerTool: () => {
          controller.abort()

          return Promise.reject(controller.signal.reason)
        }
      })

      assert.equal(await registerTool(tool, controller), false)
    })
  })
})
