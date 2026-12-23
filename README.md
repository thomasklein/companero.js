<img src="logo.png" alt="Compañero Logo" width="700"/>

`compañero` is a highly flexible component registry and lifecycle launcher.
Through hooks and shared references it is thought to lay the groundwork for component managers.

## Install

```
npm install companero --save
```

## Basic example

Note: The example is written in Typescript for a better understanding of the library.
The library itself is exposed as zero-dependency vanilla Javascript.
Typescript type definitions are also part of the package.

```ts
// older TypeScript versions need `esModuleInterop` for the default import
import companero from 'companero'
import type { Instance, LifecycleConfig, LifecycleMethod } from 'companero'

function init(config: LifecycleConfig): LifecycleMethod {
    const { componentsRegister } = config

    console.log(`'init' Lifecycle initialized with ${JSON.stringify(config)}`)

    return (options: any) => {
        console.log(`'init' LifecycleMethod called with ${JSON.stringify(options)}`)
        console.log(`var 'componentsRegister': ${JSON.stringify(componentsRegister)}`)
    }
}

const instance: Instance = companero({ init })

// =>
// 'init' Lifecycle initialized with {"activeLifecycles":[],"componentsRegister":{},"lifecycleName":"init","shared":{}}

instance.run('init', 'a param')

// =>
// 'init' LifecycleMethod called with "a param"
// var 'componentsRegister': {}

instance.register('componentA', () => {}, { an: 'option' })

instance.run('init', 'another param')

// =>
// 'init' LifecycleMethod called with "another param"
// var 'componentsRegister': {"componentA":{"componentName":"componentA","componentOptions":{"an":"option"}}}
```

## Compatibility

Browser and node environment. Target code is ES5 which should support close to any browser on the market. 
Exposed as an [UMD](https://github.com/umdjs/umd#umd-universal-module-definition) module.

## Run Sandbox with a basic component loader based on DOM nodes 

Full code: [`sandbox/sandbox.js`](sandbox/sandbox.js).

```
npm run sandbox
```

Then open http://localhost:9000. There is no build step: the browser loads the files as they are
and Node.js (22.18 or newer) runs the TypeScript server directly.

## Contributors

* Thanks to [Adria Marti Blasco](https://www.linkedin.com/in/amartib/) for the fancy project logo!

## Formerly `companerojs`

After some significant changes under the hood rename to `companero`.