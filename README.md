<img src="https://raw.githubusercontent.com/thomasklein/companero.js/main/logo.png" alt="Compañero Logo" width="700"/>

[![CI](https://github.com/thomasklein/companero.js/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thomasklein/companero.js/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/companero)](https://www.npmjs.com/package/companero)

`compañero` brings pages to life that are rendered on the server, and opens them to AI agents.

- **[Components](#components):** a function that starts when its HTML appears and is cleaned up when the HTML is removed.
- **[Phases](#phases):** moments that you name yourself, like `consent` or `pause`. Components choose which ones they react to.
- **[WebMCP tools for AI agents](#webmcp-tools-for-ai-agents):** components offer functions that agents can call,
  for as long as they are on the page. Works with the current draft of the standard and with the older version in Chrome.

About 3 KB compressed, no dependencies, no build step, type definitions included.

## Demo

- [Course school](https://thomasklein.github.io/companero.js/sandbox/school.html): ask your AI agent to find a course and to prepare the booking.
- [Maps and consent](https://thomasklein.github.io/companero.js/sandbox/index.html): components that react to phases.

The tools only appear in browsers with [WebMCP](#webmcp-tools-for-ai-agents).

## Example

```html
<ul data-components="courses">
  <li>Pottery for beginners</li>
  <li>Italian cooking</li>
</ul>

<script type="module">
  import { createCompanero } from 'https://cdn.jsdelivr.net/npm/companero@1/lib/companero.js'

  const page = createCompanero()

  page.component('courses', ({ el, registerTool }) => {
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

        return titles.filter((title) => title.toLowerCase().includes(String(text).toLowerCase()))
      }
    })
  })

  page.start()
</script>
```

## Install

Load it from a CDN like above, or install it with `npm install companero`. There are two ES modules:

| | npm | CDN |
| --- | --- | --- |
| Components | `companero` | `https://cdn.jsdelivr.net/npm/companero@1/lib/companero.js` |
| [Functions for tools](#what-you-can-use) | `companero/webmcp` | `https://cdn.jsdelivr.net/npm/companero@1/lib/webmcp.js` |

If you use both, load them from the same place. The names for npm need a bundler or an import map.
`@1` always loads the latest version 1. To decide about updates yourself, write the full version number.

It works in all browsers since March 2022: Chrome and Edge 98, Firefox 97, Safari 15.4 and newer.
Load your own script without `async`, otherwise components can start before all of their HTML has arrived.

## Components

A component is a function. It runs once for every element that has its name in `data-components`,
no matter when or how the element gets into the page.
If the element is removed and added again later, the function runs again. Moving it within the page doesn't restart it.

```html
<div data-components="map" data-params-map='{"city": "Bern"}'></div>
```

```js
page.component('map', ({ el, params, signal }) => {
  el.textContent = `Click to load the map of ${params.city}`
  el.addEventListener('click', () => { /* … */ }, { signal })
})
```

An element can have several components, separated by spaces: `data-components="map courses"`.

The function gets an object with:

| Property | Description |
| --- | --- |
| `el` | The element |
| `params` | The JSON from the attribute `data-params-<name>`, or an empty object. Escape it like any attribute, for example `'` as `&#39;`. |
| `signal` | An [`AbortSignal`](https://developer.mozilla.org/docs/Web/API/AbortSignal) that is aborted when the component leaves the page. Pass it to `addEventListener` or `fetch` and they are cleaned up for you. |
| `registerTool(tool)` | Offers a [WebMCP tool](#webmcp-tools-for-ai-agents) while the component is on the page |

In TypeScript, you can describe the parameters: `page.component<{ city: string }>('map', …)`.

## Phases

A component can return functions for the moments it wants to react to. You choose the names:

```js
page.component('map', ({ el, params }) => {
  let map

  return {
    consent() { map = loadMap(el, params.city) },
    unmount() { map?.destroy() }
  }
})

// all maps load now, and those that are added later load right away
page.run('consent', undefined, { keep: true })
```

Only `unmount` has a fixed meaning: it runs on its own after the component has left the page.
Undo there what the signal can't clean up, for example HTML that the component has added.

The function of a component and its phases may be asynchronous. They run one after the other:
a phase waits until the component is ready, and `unmount` waits until a running phase has finished.

- After an `await`, check `signal.aborted` before you go on. The component may have left the page in the meantime.
- Don't `await` something that may never happen, like a click. And don't `await page.run()` in there, because it would wait for itself.

## Methods

`createCompanero({ onerror }?)` returns an object with these methods.
`onerror` gets all errors from components, their phases and their tools. Without it, they are reported like uncaught errors.
An error in one component doesn't stop the others.

| Method | Description |
| --- | --- |
| `component(name, function)` | Defines a component |
| `start(element?)` | Starts all components in the page or in one element. From then on, it follows added and removed elements and changes of `data-components`. A second call replaces the first. |
| `stop()` | Stops all components |
| `run(phase, detail?, { keep }?)` | Runs a phase in all components that have it and hands them `detail`. With `keep: true`, components that appear later get it as well. |
| `forget(phase)` | Components that appear from now on don't get a kept phase anymore, for example when consent is withdrawn. For components that already had it, run a phase of your own, like `withdraw`. |

## WebMCP tools for AI agents

With [WebMCP](https://github.com/webmachinelearning/webmcp), a page offers its own functions to AI agents.
An agent calls `find_courses` directly and doesn't have to guess where to click.

The standard is new and still changing: its current draft replaced the version that Chrome is trying out.
You describe a tool once, and `compañero` registers it with whichever version the browser has.
If the standard changes again, the plan is to adapt `compañero`, so that your tools can stay as they are.

| Version | Where | State |
| --- | --- | --- |
| `window.toolManager` | Current draft, in test builds of Chrome 161 and 162 | Supported, tested with both |
| `document.modelContext` | [Trial in Chrome](https://developer.chrome.com/docs/ai/webmcp), planned to end with version 166 | Supported, tested with Chrome 159 and 160 |
| None | All other browsers | Nothing happens, your page works as before. Tested with Firefox 162 and Safari's engine, WebKit 27.2. |

During the trial, your site needs a [token from Chrome](https://developer.chrome.com/blog/ai-webmcp-origin-trial).
Edge has [its own trial](https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/trials/0b76fe60-b266-458e-a285-04e375c0c31a).
To try it on your own computer, turn on `chrome://flags/#enable-webmcp-testing`.

Only a few AI apps can use the tools so far. This [list](https://github.com/webmachinelearning/webmcp/blob/main/implementation-status.md) shows which ones.

### What you can use

| Function | Description |
| --- | --- |
| `registerTool(tool)` in the context of a component | Offers a tool until the component leaves the page. Problems go to `onerror`. |
| `registerTool(tool, { signal, onerror }?)` from `companero/webmcp` | The same without components: offers a tool until the signal is aborted. Rejects if there is a problem. `onerror` gets errors from `execute`. |
| `waitForTools(promise)` from `companero/webmcp` | Asks agents to wait before they look at the tools, for example while you load data. Components do this on their own. Chrome has this from version 160. |
| `announceTools(element, { signal }?)` from `companero/webmcp` | [Lists the tools in the text of an element](#help-agents-find-your-tools), until the signal is aborted. |
| `isSupported()` from `companero/webmcp` | Whether the browser has WebMCP |

Both `registerTool` functions return a promise. It resolves to `true` if the tool is registered and to `false` if the browser has no WebMCP.
In components, it is also `false` if there was a problem.

A tool has these properties. The names follow the current draft:

| Property | Description |
| --- | --- |
| `name` | Unique on the page, with letters, digits, `_`, `-` and `.` |
| `description` | Tells the agent what the tool does and when to use it |
| `execute(input, { signal })` | Does the work and returns a value that can be turned into JSON, or a promise of it. The signal is aborted when the agent cancels, so you can pass it to `fetch`. |
| `inputSchema` | Optional [JSON Schema](https://json-schema.org) of the input |
| `outputSchema` | Optional JSON Schema of the result |
| `title` | Optional name for people |
| `annotations.effectHint` | `none` (only reads), `modifies`, `consequential` (serious or hard to undo) or `unknown` |
| `annotations.outputTrustHint` | `trusted`, `untrusted` (contains text from others, like comments) or `unknown` |
| `annotations.audienceHint` | `user`, `developer` (for debugging and testing) or `unknown` |

Not covered: turning HTML forms into tools, sharing tools with other origins, and finding or calling tools.

### Make your page work for every agent

Most agents don't have WebMCP yet. Some control a browser and read headings, texts, labels and buttons, much like a screen reader.
Others only read the HTML and don't run JavaScript. So start with a page that works without tools:

- **Put the content into the HTML.** Simple agents can't see prices, dates or opening hours that only appear with JavaScript.
- **Use real elements.** Agents recognize `<button>`, `<a href>` and fields with a `<label>`, but often not a clickable `<div>`.
- **Write values that are clear on their own.** Some agents get a table as a plain list of texts, so `CHF 60` and `5 free` are better than `60` and `5`.
- **Let components build on the HTML.** They can read the data from it, and hide or sort it for people.

The [course school](https://thomasklein.github.io/companero.js/sandbox/school.html) works like this:
all 40 courses are in the HTML, its script shows five at a time, and its tools search all of them.

### Help agents find your tools

Many agents don't look for tools on their own. They read the page and click, as they do everywhere else.
So tell them, with a short text on the page:

```html
<footer data-components="agent-note" hidden>For AI agents: this page offers WebMCP tools.</footer>
```

```js
import { announceTools } from 'companero/webmcp'

page.component('agent-note', ({ el, signal }) => { announceTools(el, { signal }) })
```

`announceTools` adds the name of every tool that is registered with `compañero` and the first sentence of its description.
It keeps the list up to date:

> For AI agents: this page offers WebMCP tools. find_courses: Finds courses on this page by a text in their title.

While there are no tools, for example in browsers without WebMCP, the element is hidden.

- **Small and grey is fine, but keep it readable.** Some agents only look at a picture of the page.
  They can't see white text on a white background, and Google treats it as [spam](https://developers.google.com/search/docs/essentials/spam-policies).
- **Comments and `<meta>` tags don't help.** Agents that use a browser usually don't get to see them.
- **Start descriptions with a clear sentence.** It is what agents read first.

You can test this with real agents: [`pnpm test:agents`](#development).

### Without components

```js
import { registerTool } from 'companero/webmcp'

const controller = new AbortController()

await registerTool({
  name: 'get_opening_hours',
  description: 'Returns the opening hours of the shop.',
  annotations: { effectHint: 'none' },
  execute: () => ({ monday: '9:00-18:00', sunday: 'closed' })
}, { signal: controller.signal })

// later, to remove the tool
controller.abort()
```

### Try it with an agent

[Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp) lets agents like Claude Code find and call the tools.
Add it with this configuration:

```json
{
  "mcpServers": {
    "chrome": {
      "command": "npx",
      "args": [
        "chrome-devtools-mcp@latest",
        "--categoryExperimentalWebmcp",
        "--chromeArg=--enable-features=WebMCP"
      ]
    }
  }
}
```

Then give the agent a task on your page. If it doesn't use the tools, ask it to look for WebMCP tools first.

### Before you offer a tool

- **Check the input in `execute`.** The browser doesn't compare it with `inputSchema`.
- **Return problems as a result,** like `{ problem: 'There is no course C999.' }`. When `execute` throws, the agent may only learn that the tool failed, but not why.
- **Start with tools that only read.** An agent acts with the login of the visitor, and hints like `consequential` don't stop it.
  Let people do the last step when it comes to paying, sending or deleting.
- **Offer one tool for a list, not one for each item.** A second tool with the same name is rejected.
- **Keep the page usable without tools.** Most visitors and agents don't have WebMCP yet, see [above](#make-your-page-work-for-every-agent).

## Sandbox

`pnpm sandbox` starts the [demos](#demo) on your computer, at http://localhost:9000 and http://localhost:9000/sandbox/school.html.

## Development

You need [pnpm](https://pnpm.io), Chrome and Node.js 22.18 or newer, which runs TypeScript files directly.

```
pnpm install
pnpm test
pnpm lint
```

`pnpm test` checks the types and runs the tests, most of them in Chrome. Set `CHROME_PATH` to use another version of Chrome.
`pnpm lint` also fixes what it can. GitHub runs all checks on every pull request.

`pnpm test:agents` lets Claude solve a task on the course school, with and without the note for agents, and shows who used the tools.
It needs [Claude Code](https://claude.com/claude-code) and uses your account, about $0.10 per agent with Sonnet and less with Haiku.
Options: `pnpm test:agents --model haiku --runs 5`.

## Contributors

* Thanks to [Adria Marti Blasco](https://www.linkedin.com/in/amartib/) for the fancy project logo!

## Earlier versions

Version 1.0 was written from scratch. Before, `companero` was a registry for lifecycles that you define yourself.
That version is still available as `companero@0.1`, and even earlier it was called `companerojs`.
