<img src="logo.png" alt="Compañero Logo" width="700"/>

[![CI](https://github.com/thomasklein/companero.js/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thomasklein/companero.js/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/companero)](https://www.npmjs.com/package/companero)

`compañero` brings pages to life that are rendered on the server, and opens them to AI agents.

- **[Components for the page](#components-for-the-page):** they start when their HTML appears and stop when it is removed.
  In between they react to phases that you name yourself, like `consent` or `pause`.
- **[WebMCP tools for AI agents](#webmcp-tools-for-ai-agents):** components offer functions that agents can call,
  for as long as they are on the page. Works with the current draft of the standard and with the older version in Chrome.
- **[Registry](#registry):** the small core for building your own component manager, in browsers and in Node.js.

No dependencies, no build step, type definitions included.

## Install

```
npm install companero
```

There are three entry points, use only what you need:

| Import | Contains | Compressed |
| --- | --- | --- |
| `companero/dom` | Components for the page, with WebMCP tools | about 2.5 KB |
| `companero/webmcp` | Only the WebMCP tools | about 1 KB |
| `companero` | The registry | less than 2 KB |

## Components for the page

```html
<ul data-components="courses">
  <li>Pottery for beginners</li>
  <li>Italian cooking</li>
</ul>

<script type="module">
  import { createCompanero } from 'https://cdn.jsdelivr.net/npm/companero@0.2/lib/dom.mjs'

  const page = createCompanero()

  page.component('courses', {
    mount({ el, registerTool }) {
      // AI agents can use this tool until the list is removed from the page
      registerTool({
        name: 'find_courses',
        description: 'Finds courses on this page by a text in their title.',
        inputSchema: {
          type: 'object',
          properties: { text: { type: 'string' } },
          required: ['text']
        },
        annotations: { effectHint: 'none' }, // only reads
        execute({ text }) {
          const titles = [...el.querySelectorAll('li')].map((item) => item.textContent)

          return titles.filter((title) => title.includes(String(text)))
        }
      })
    }
  })

  page.start()
</script>
```

`@0.2` stands for the newest 0.2 version. With a bundler, import from `companero/dom`.

An element can have several components, separated by spaces: `data-components="courses map"`.
Parameters are JSON in an attribute with the name of the component: `data-component-param-map='{"city": "Bern"}'`.

### `createCompanero(options?)`

The option `onerror` gets all errors from components. Without it, they are reported like uncaught errors.
An error in one component doesn't stop the others.

| Method | Description |
| --- | --- |
| `component(name, phases)` | Defines a component. `phases` is an object of functions. |
| `start(element?)` | Mounts all components in the page or in the element, and follows every change from then on. |
| `run(phase, detail?, { keep }?)` | Runs a phase on all components that have it. With `keep: true`, components that appear later get it as well. |
| `stop()` | Unmounts all components. |

`mount` and `unmount` run automatically, all other phases are up to you. For example, maps that wait for consent have a phase
`consent`, and `page.run('consent', undefined, { keep: true })` loads all of them, including those added later.
Phases of a component run one after the other and wait for asynchronous ones.

Every phase gets the same context, which can also hold the state of the component:

| Property | Description |
| --- | --- |
| `el` | The element |
| `params` | The parameters, or `null` |
| `signal` | An [`AbortSignal`](https://developer.mozilla.org/docs/Web/API/AbortSignal) that is aborted when the component leaves the page. Pass it to `addEventListener` or `fetch` and they are cleaned up for you. |
| `registerTool(tool)` | Offers a [WebMCP tool](#webmcp-tools-for-ai-agents) while the component is on the page |
| `name` | The name of the component |

## WebMCP tools for AI agents

With [WebMCP](https://github.com/webmachinelearning/webmcp), a page offers its own functions to AI agents.
An agent calls `find_courses` directly and doesn't have to guess where to click.

The standard is new and still changing: its current draft replaced the version that Chrome is trying out.
You describe a tool once, and `compañero` registers it with whichever version the browser has:

| Version | Where | State |
| --- | --- | --- |
| `window.toolManager` | Current draft, in test builds of Chrome 162 | Supported, tested with Chrome 162 |
| `document.modelContext` | [Trial in Chrome](https://developer.chrome.com/docs/ai/webmcp), planned to end with version 166 | Supported, tested with Chrome 159 |
| None | All other browsers | Nothing happens, your page works as before |

During the trial, your site needs a token from Chrome.
To try it on your own computer, turn on `chrome://flags/#enable-webmcp-testing`.

### What you can use

| Function | Description |
| --- | --- |
| `registerTool(tool)` in the context of a component | Offers a tool until the component leaves the page. Problems go to `onerror`. |
| `registerTool(tool, { signal }?)` from `companero/webmcp` | The same without components: offers a tool until the signal is aborted. Rejects if there is a problem. |
| `isSupported()` from `companero/webmcp` | Whether the browser has WebMCP |

Both `registerTool` functions return a promise. It resolves to `true` if the tool is registered and to `false` if the browser has no WebMCP.

A tool has these properties. The names follow the current draft:

| Property | Description |
| --- | --- |
| `name` | Unique on the page, with letters, digits, `_`, `-` and `.` |
| `description` | Tells the agent what the tool does and when to use it |
| `execute(input, { signal })` | Does the work and returns a value that can be turned into JSON |
| `inputSchema` | Optional [JSON Schema](https://json-schema.org) of the input |
| `outputSchema` | Optional JSON Schema of the result |
| `title` | Optional name for people |
| `annotations.effectHint` | `none` (only reads), `modifies`, `consequential` (serious or hard to undo) or `unknown` |
| `annotations.outputTrustHint` | `trusted`, `untrusted` (contains text from others, like comments) or `unknown` |

Not covered: turning HTML forms into tools, sharing tools with other origins, and finding or calling tools.

### Before you offer a tool

- **Check the input in `execute`.** The browser doesn't compare it with `inputSchema`.
- **Start with tools that only read.** An agent acts with the login of the visitor, and hints like `consequential` don't stop it.
  Let people do the last step when it comes to paying, sending or deleting.
- **Offer one tool for a list, not one for each item.** A second tool with the same name is rejected.
- **Keep the page usable without tools.** Most visitors and agents don't have WebMCP yet.

## Registry

The core keeps track of components, runs the lifecycles you define and calls hooks around them.
It doesn't create or render anything on its own: that is up to your lifecycles.

```js
import companero from 'companero'

const app = companero({
  // a lifecycle is set up once and returns the function that `run` calls
  start: ({ componentsRegister, shared }) => {
    shared.running = []

    return (user) => {
      Object.values(componentsRegister).forEach(({ ComponentConstructor, componentOptions }) => {
        shared.running.push(new ComponentConstructor(user, componentOptions))
      })
    }
  },
  stop: ({ shared }) => () => {
    shared.running.forEach((component) => component.stop())
    shared.running = []
  }
})

class Greeting {
  constructor(user, { text }) {
    this.user = user
    console.log(`${text}, ${user}!`)
  }

  stop() {
    console.log(`Goodbye, ${this.user}!`)
  }
}

app.register('greeting', Greeting, { text: 'Hello' })

app.run('start', 'Ada') // Hello, Ada!
app.run('stop') // Goodbye, Ada!
```

With `require`, use `const companero = require('companero')`.
With a script tag, `https://cdn.jsdelivr.net/npm/companero@0.2` makes it available as `window.companero`.
TypeScript versions before 6 may need `esModuleInterop` for the default import.

### `companero(lifecycles, options?)`

Creates an instance. `lifecycles` is an object with at least one lifecycle.
Each lifecycle is called once, right away, and returns the function that `run` calls later. It receives:

| Property | Description |
| --- | --- |
| `componentsRegister` | All registered components by name, each with `ComponentConstructor`, `componentName` and `componentOptions` |
| `shared` | An object shared by all lifecycles and hooks, for your own data |
| `lifecycleName` | The name of this lifecycle |
| `activeLifecycles` | The lifecycles that are running right now, useful if one runs another |

### Instance

| Method | Description |
| --- | --- |
| `register(name, ComponentConstructor, options?)` | Adds a component. An existing one with the same name is replaced. |
| `unregister(name)` | Removes a component. |
| `run(lifecycleName, ...args)` | Runs a lifecycle with the given arguments and returns its result. |

### Options

All options are functions and optional.

| Option | Called |
| --- | --- |
| `onbeforeregister`, `onafterregister` | Around `register` |
| `onbeforeunregister`, `onafterunregister` | Around `unregister` |
| `onbeforelifecycle`, `onafterlifecycle` | Around every `run` |
| `onerror` | With a message, for example for an unknown name. Without it, an error is thrown. |

Lifecycles can be asynchronous: `run` then returns their promise.
`onafterlifecycle` and `activeLifecycles` don't wait for that promise.

## Compatibility

`companero/dom` and `companero/webmcp` are ES modules for all current browsers.

The registry is plain ES5 and runs in practically every browser.
It is a [UMD](https://github.com/umdjs/umd#umd-universal-module-definition) module
and works with `import`, `require`, AMD and script tags.

## Sandbox

```
pnpm sandbox
```

- http://localhost:9000/sandbox/dom/index.html shows components with phases and a WebMCP tool.
- http://localhost:9000 shows a component loader built with the registry.

## Development

You need [pnpm](https://pnpm.io) and Node.js 22.18 or newer, which runs TypeScript files directly.

```
pnpm install
pnpm test
pnpm test:browser
pnpm lint
```

`pnpm test` checks the types and runs the tests. `pnpm lint` also fixes what it can. GitHub runs all checks on every pull request.

`pnpm test:browser` needs Chrome and also tests WebMCP. Set `CHROME_PATH` to use another version of Chrome.

## Contributors

* Thanks to [Adria Marti Blasco](https://www.linkedin.com/in/amartib/) for the fancy project logo!

## Formerly `companerojs`

After some significant changes under the hood rename to `companero`.
