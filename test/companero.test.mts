import assert from 'node:assert/strict'
import { describe, mock, test } from 'node:test'
import companero from '../lib/companero.js'
import type {
  ComponentsRegister,
  ConstructorOptions,
  Lifecycle,
  LifecycleConfig,
  LifecycleMethod
} from '../lib/companero.js'

describe(`When initializing`, () => {
  test(`with empty Lifecycle EXPECT error`, () => {
    assert.throws(() => { companero({}) }, /No lifecycles/)
  })

  test(`with empty Lifecycle THEN error callback called`, () => {
    const onerror = mock.fn()

    companero({}, { onerror })

    assert.equal(onerror.mock.callCount(), 1)
  })

  test(`Lifecycle method has yet not been called`, () => {
    const lifecycleMethod = mock.fn()

    companero({ lifecycle: () => lifecycleMethod })

    assert.equal(lifecycleMethod.mock.callCount(), 0)
  })

  test(`Lifecycle has been called with LifecycleConfig`, () => {
    const lifecycle = mock.fn<Lifecycle>(() => () => {})

    companero({ lifecycleName: lifecycle })

    assert.equal(lifecycle.mock.callCount(), 1)
    assert.deepEqual(lifecycle.mock.calls[0].arguments, [{
      activeLifecycles: [],
      componentsRegister: {},
      lifecycleName: `lifecycleName`,
      shared: {}
    }])
  })

  test(`LifecycleConfig carry the same references but different lifecycleNames`, () => {
    const configs: LifecycleConfig[] = []
    const lifecycle: Lifecycle = (config) => {
      configs.push(config)

      return () => {}
    }

    companero({ lifecycleName1: lifecycle, lifecycleName2: lifecycle })

    assert.deepEqual(configs.map((config) => config.lifecycleName), [`lifecycleName1`, `lifecycleName2`])
    assert.equal(configs[0].activeLifecycles, configs[1].activeLifecycles)
    assert.equal(configs[0].componentsRegister, configs[1].componentsRegister)
    assert.equal(configs[0].shared, configs[1].shared)
  })
})

describe(`When initialized without LifecycleCallbacks`, () => {
  test(`'run' called with non-existent lifecycle THEN error callback called`, () => {
    const onerror = mock.fn()
    const instance = companero({ lifecycle: () => () => {} }, { onerror })

    instance.run(`other`)

    assert.equal(onerror.mock.callCount(), 1)
  })

  test(`'run' called with name of a built-in object method THEN error callback called`, () => {
    const onerror = mock.fn()
    const instance = companero({ lifecycle: () => () => {} }, { onerror })

    assert.equal(instance.run(`toString`), undefined)
    assert.equal(onerror.mock.callCount(), 1)
  })

  test(`'run' called with lifecycle THEN arguments passed to lifecycle`, () => {
    const lifecycleMethod = mock.fn()
    const instance = companero({ lifecycle: () => lifecycleMethod })

    instance.run(`lifecycle`, 1, 2, 3)

    assert.equal(lifecycleMethod.mock.callCount(), 1)
    assert.deepEqual(lifecycleMethod.mock.calls[0].arguments, [1, 2, 3])
  })

  test(`'run' called with different lifecycles THEN arguments passed to lifecycle`, () => {
    const lifecycleMethod1 = mock.fn()
    const lifecycleMethod2 = mock.fn()
    const instance = companero({
      lifecycleName1: () => lifecycleMethod1,
      lifecycleName2: () => lifecycleMethod2
    })

    instance.run(`lifecycleName1`, 1, 2, 3)
    instance.run(`lifecycleName2`, 4, 5, 6)

    assert.equal(lifecycleMethod1.mock.callCount(), 1)
    assert.deepEqual(lifecycleMethod1.mock.calls[0].arguments, [1, 2, 3])
    assert.equal(lifecycleMethod2.mock.callCount(), 1)
    assert.deepEqual(lifecycleMethod2.mock.calls[0].arguments, [4, 5, 6])
  })
})

describe(`When initialized with LifecycleCallbacks`, () => {
  test(`'run' called with lifecycle THEN arguments passed to lifecycle`, () => {
    const lifecycleMethod = mock.fn()
    const onbeforelifecycle = mock.fn()
    const instance = companero({ lifecycle: () => lifecycleMethod }, { onbeforelifecycle })

    instance.run(`lifecycle`, 1, 2, 3)

    assert.equal(onbeforelifecycle.mock.callCount(), 1)
    assert.deepEqual(lifecycleMethod.mock.calls[0].arguments, [1, 2, 3])
  })
})

describe(`When registering components`, () => {
  // exposes the shared componentsRegister, which is only handed to lifecycles and callbacks
  const createInstance = (options?: ConstructorOptions) => {
    let componentsRegister: ComponentsRegister = {}
    const instance = companero({
      lifecycle: (config) => {
        componentsRegister = config.componentsRegister

        return () => {}
      }
    }, options)

    return { componentsRegister, instance }
  }
  const ComponentConstructor = () => {}

  test(`'register' called without ConstructorOptions THEN component registered`, () => {
    const { componentsRegister, instance } = createInstance()

    instance.register(`componentA`, ComponentConstructor, { a: 1 })

    assert.deepEqual(componentsRegister, {
      componentA: {
        ComponentConstructor,
        componentName: `componentA`,
        componentOptions: { a: 1 }
      }
    })
  })

  test(`'register' called without componentOptions THEN component registered`, () => {
    const { componentsRegister, instance } = createInstance()

    instance.register(`componentA`, ComponentConstructor)

    assert.equal(componentsRegister.componentA.ComponentConstructor, ComponentConstructor)
    assert.equal(componentsRegister.componentA.componentOptions, undefined)
  })

  test(`'register' called THEN callbacks called before and after registration`, () => {
    const calls: unknown[] = []
    const { instance } = createInstance({
      onafterregister: (params) => { calls.push([`after`, params.componentName, Object.keys(params.componentsRegister)]) },
      onbeforeregister: (params) => { calls.push([`before`, params.componentName, Object.keys(params.componentsRegister)]) }
    })

    instance.register(`componentA`, ComponentConstructor)

    assert.deepEqual(calls, [
      [`before`, `componentA`, []],
      [`after`, `componentA`, [`componentA`]]
    ])
  })

  test(`'unregister' called without ConstructorOptions THEN only that component removed`, () => {
    const { componentsRegister, instance } = createInstance()

    instance.register(`componentA`, ComponentConstructor)
    instance.register(`componentB`, ComponentConstructor)
    instance.unregister(`componentA`)

    assert.deepEqual(Object.keys(componentsRegister), [`componentB`])
  })

  test(`'unregister' called THEN callbacks called before and after removal`, () => {
    const calls: unknown[] = []
    const { instance } = createInstance({
      onafterunregister: (params) => { calls.push([`after`, params.componentName, Object.keys(params.componentsRegister)]) },
      onbeforeunregister: (params) => { calls.push([`before`, params.componentName, Object.keys(params.componentsRegister)]) }
    })

    instance.register(`componentA`, ComponentConstructor)
    instance.unregister(`componentA`)

    assert.deepEqual(calls, [
      [`before`, `componentA`, [`componentA`]],
      [`after`, `componentA`, []]
    ])
  })

  test(`'unregister' called with unknown component EXPECT error`, () => {
    const { instance } = createInstance()

    assert.throws(() => { instance.unregister(`other`) }, /other is not registered/)
  })

  test(`'unregister' called with name of a built-in object method EXPECT error`, () => {
    const { instance } = createInstance()

    assert.throws(() => { instance.unregister(`toString`) }, /toString is not registered/)
  })

  test(`'unregister' called with unknown component THEN only error callback called`, () => {
    const onerror = mock.fn()
    const onbeforeunregister = mock.fn()
    const onafterunregister = mock.fn()
    const { instance } = createInstance({ onafterunregister, onbeforeunregister, onerror })

    instance.unregister(`other`)

    assert.equal(onerror.mock.callCount(), 1)
    assert.equal(onbeforeunregister.mock.callCount(), 0)
    assert.equal(onafterunregister.mock.callCount(), 0)
  })
})

describe(`When tracking activeLifecycles`, () => {
  const createInstance = (lifecycleMethod: LifecycleMethod, options?: ConstructorOptions) => {
    let activeLifecycles: object = {}
    const instance = companero({
      lifecycle: (config) => {
        activeLifecycles = config.activeLifecycles

        return (...args) => lifecycleMethod(activeLifecycles, ...args)
      }
    }, options)

    return { activeLifecycles, instance }
  }

  test(`lifecycle is active only while it runs`, () => {
    let whileRunning: unknown
    const { activeLifecycles, instance } = createInstance((active) => { whileRunning = [...active] })

    instance.run(`lifecycle`, 1)

    assert.deepEqual(whileRunning, [{ lifecycleMethodArguments: [1], lifecycleName: `lifecycle` }])
    assert.deepEqual(activeLifecycles, [])
  })

  test(`lifecycle throws THEN error passed on and lifecycle no longer active`, () => {
    const { activeLifecycles, instance } = createInstance(() => { throw new Error(`failed`) })

    assert.throws(() => { instance.run(`lifecycle`) }, /failed/)
    assert.deepEqual(activeLifecycles, [])
  })

  test(`lifecycle callback throws THEN error passed on and lifecycle no longer active`, () => {
    const { activeLifecycles, instance } = createInstance(
      () => {},
      { onbeforelifecycle: () => { throw new Error(`callback failed`) } }
    )

    assert.throws(() => { instance.run(`lifecycle`) }, /callback failed/)
    assert.deepEqual(activeLifecycles, [])
  })
})
