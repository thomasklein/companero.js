<img src="logo.png" alt="Compañero Logo" width="700"/>

[![CI](https://github.com/thomasklein/companero.js/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thomasklein/companero.js/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/companero)](https://www.npmjs.com/package/companero)

`compañero` is a small registry for components, with lifecycles that you name yourself.

You register your components and define what should happen to them, for example `start`, `pause` or `stop`.
`compañero` keeps track of the components, runs your lifecycles and calls hooks around them.
It doesn't create or render anything on its own: that is up to your lifecycles.
This makes it a base for building your own component manager.

- No dependencies, less than 2 KB compressed
- Works in browsers and in Node.js
- Type definitions included

## Install

```
npm install companero
```

Or load it in the browser, where it is available as `window.companero`:

```html
<script src="https://cdn.jsdelivr.net/npm/companero@0.1"></script>
```

`@0.1` stands for the newest 0.1 version, for example 0.1.2.

## Example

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
TypeScript versions before 6 may need `esModuleInterop` for the default import.

## API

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

The library is plain ES5 without a build step, so it runs in practically every browser.
It is a [UMD](https://github.com/umdjs/umd#umd-universal-module-definition) module
and works with `import`, `require`, AMD and script tags.

## Sandbox

The [sandbox](sandbox/sandbox.js) is a basic component loader that finds its components in the HTML of a page.

```
pnpm sandbox
```

Then open http://localhost:9000.

## Development

You need [pnpm](https://pnpm.io) and Node.js 22.18 or newer, which runs TypeScript files directly.

```
pnpm install
pnpm test
pnpm lint
```

`pnpm test` checks the types and runs the tests. `pnpm lint` also fixes what it can.
Both also run before every commit.

## Contributors

* Thanks to [Adria Marti Blasco](https://www.linkedin.com/in/amartib/) for the fancy project logo!

## Formerly `companerojs`

After some significant changes under the hood rename to `companero`.
