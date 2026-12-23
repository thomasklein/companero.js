import * as lib from '../lib/companero'

describe(`When initializing`, () => {
  test(`with empty Lifecycle EXPECT error`, () => {
    expect(() => { lib.default({})}).toThrowError(/No lifecycles/)
  })

  test(`with empty Lifecycle THEN error callback called`, () => {
    const mockErrorCallback = jest.fn()

    lib.default({}, {onerror: mockErrorCallback})

    expect(mockErrorCallback.mock.calls.length).toBe(1)
  })

  test(`Lifecycle method has yet not been called`, () => {
    const mockLifecycleMethod = jest.fn()
    const lifecycle: lib.Lifecycle = () => mockLifecycleMethod
    
    lib.default({lifecycle: lifecycle})

    expect(mockLifecycleMethod).not.toHaveBeenCalled()
  })

  test(`Lifecycle has been called with LifecycleConfig`, () => {
    const mockLifecycleConfigCallback = jest.fn()
    const lifecycleName = `lifecycleName`
    const lifecycle: lib.Lifecycle =
      (config: lib.LifecycleConfig) => {
        mockLifecycleConfigCallback(config)

        return () => {}
      }
    const lifecycleConfig: lib.LifecycleConfig = {
      activeLifecycles: [],
      componentsRegister: {},
      lifecycleName: lifecycleName,
      shared: {}
    }

    lib.default({ [lifecycleName]: lifecycle })

    expect(mockLifecycleConfigCallback.mock.calls.length).toBe(1)
    expect(mockLifecycleConfigCallback).toHaveBeenCalledWith(lifecycleConfig)
  })

  test(`LifecycleConfig carry the same references but different lifecycleNames`, () => {
    const lifecycleName1 = `lifecycleName1`
    const lifecycleName2 = `lifecycleName2`
    let receivedConfig1: lib.LifecycleConfig
    let receivedConfig2: lib.LifecycleConfig
    const lifecycle1: lib.Lifecycle =
      (config: lib.LifecycleConfig) => {
        receivedConfig1 = config

        return () => {}
      }
    const lifecycle2: lib.Lifecycle =
      (config: lib.LifecycleConfig) => {
        receivedConfig2 = config

        return () => {}
      }
    lib.default({ [lifecycleName1]: lifecycle1, [lifecycleName2]: lifecycle2})

    expect(receivedConfig1.activeLifecycles).toStrictEqual(receivedConfig2.activeLifecycles)
    expect(receivedConfig1.componentsRegister).toStrictEqual(receivedConfig2.componentsRegister)
    expect(receivedConfig1.lifecycleName).not.toStrictEqual(receivedConfig2.lifecycleName)
    expect(receivedConfig1.shared).toStrictEqual(receivedConfig2.shared)
  })
})

describe(`When initialized without LifecycleCallbacks`, () => {
  test(`'run' called with non-existent lifecycle THEN error callback called`, () => {
    const mockErrorCallback = jest.fn()
    const lifecycle = jest.fn()
    const instance: lib.Instance = lib.default({ lifecycle }, {onerror: mockErrorCallback})

    instance.run(`other`)
    expect(mockErrorCallback.mock.calls.length).toBe(1)
  })

  test(`'run' called with lifecycle THEN arguments passed to lifecycle`, () => {
    const mockLifecycle = jest.fn()
    const lifecycleName = `lifecycleName`
    const lifecycle: lib.Lifecycle = () => mockLifecycle
    const instance: lib.Instance = lib.default({ [lifecycleName]: lifecycle })
    const args = [1, 2, 3]

    instance.run(lifecycleName, ...args)

    expect(mockLifecycle.mock.calls.length).toBe(1)
    expect(mockLifecycle).toHaveBeenCalledWith(...args)
  })

  test(`'run' called with different lifecycles THEN arguments passed to lifecycle`, () => {
    const mockLifecycle1 = jest.fn()
    const mockLifecycle2 = jest.fn()
    const lifecycleName1 = `lifecycleName1`
    const lifecycleName2 = `lifecycleName2`
    const lifecycle1: lib.Lifecycle = () => mockLifecycle1
    const lifecycle2: lib.Lifecycle = () => mockLifecycle2

    const instance: lib.Instance = lib.default(
      {
        [lifecycleName1]: lifecycle1,
        [lifecycleName2]: lifecycle2
      }
    )
    const args1 = [1, 2, 3]
    const args2 = [4, 5, 6]

    instance.run(lifecycleName1, ...args1)
    instance.run(lifecycleName2, ...args2)

    expect(mockLifecycle1.mock.calls.length).toBe(1)
    expect(mockLifecycle1).toHaveBeenCalledWith(...args1)
    expect(mockLifecycle2.mock.calls.length).toBe(1)
    expect(mockLifecycle2).toHaveBeenCalledWith(...args2)
  })
})

describe(`When initialized with LifecycleCallbacks`, () => {
  test(`'run' called with lifecycle THEN arguments passed to lifecycle`, () => {
    const mockLifecycle = jest.fn()
    const mockLifecycleCallback = jest.fn()
    const lifecycleName = `lifecycleName`
    const lifecycle: lib.Lifecycle = () => mockLifecycle
    const instance: lib.Instance = lib.default(
      { [lifecycleName]: lifecycle },
      { onbeforelifecycle: mockLifecycleCallback }
    )
    const args = [1, 2, 3]

    instance.run(lifecycleName, ...args)

    expect(mockLifecycleCallback.mock.calls.length).toBe(1)
    expect(mockLifecycle).toHaveBeenCalledWith(...args)
  })
})

describe(`When registering components`, () => {
  // exposes the shared componentsRegister, which is only handed to lifecycles and callbacks
  const createInstance = (options?: lib.ConstructorOptions) => {
    let componentsRegister: lib.ComponentsRegister
    const lifecycle: lib.Lifecycle = (config) => {
      componentsRegister = config.componentsRegister

      return () => {}
    }
    const instance: lib.Instance = lib.default({ lifecycle }, options)

    return { componentsRegister, instance }
  }
  const ComponentConstructor = () => {}

  test(`'register' called without ConstructorOptions THEN component registered`, () => {
    const { componentsRegister, instance } = createInstance()

    instance.register(`componentA`, ComponentConstructor, { a: 1 })

    expect(componentsRegister).toEqual({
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

    expect(componentsRegister.componentA.ComponentConstructor).toBe(ComponentConstructor)
    expect(componentsRegister.componentA.componentOptions).toBeUndefined()
  })

  test(`'register' called THEN callbacks called before and after registration`, () => {
    const calls = []
    const { instance } = createInstance({
      onafterregister: (params) => { calls.push([`after`, params.componentName, Object.keys(params.componentsRegister)]) },
      onbeforeregister: (params) => { calls.push([`before`, params.componentName, Object.keys(params.componentsRegister)]) }
    })

    instance.register(`componentA`, ComponentConstructor)

    expect(calls).toEqual([
      [`before`, `componentA`, []],
      [`after`, `componentA`, [`componentA`]]
    ])
  })

  test(`'unregister' called without ConstructorOptions THEN only that component removed`, () => {
    const { componentsRegister, instance } = createInstance()

    instance.register(`componentA`, ComponentConstructor)
    instance.register(`componentB`, ComponentConstructor)
    instance.unregister(`componentA`)

    expect(Object.keys(componentsRegister)).toEqual([`componentB`])
  })

  test(`'unregister' called THEN callbacks called before and after removal`, () => {
    const calls = []
    const { instance } = createInstance({
      onafterunregister: (params) => { calls.push([`after`, params.componentName, Object.keys(params.componentsRegister)]) },
      onbeforeunregister: (params) => { calls.push([`before`, params.componentName, Object.keys(params.componentsRegister)]) }
    })

    instance.register(`componentA`, ComponentConstructor)
    instance.unregister(`componentA`)

    expect(calls).toEqual([
      [`before`, `componentA`, [`componentA`]],
      [`after`, `componentA`, []]
    ])
  })

  test(`'unregister' called with unknown component EXPECT error`, () => {
    const { instance } = createInstance()

    expect(() => { instance.unregister(`other`) }).toThrowError(/other is not registered/)
  })

  test(`'unregister' called with unknown component THEN only error callback called`, () => {
    const onerror = jest.fn()
    const onbeforeunregister = jest.fn()
    const onafterunregister = jest.fn()
    const { instance } = createInstance({ onafterunregister, onbeforeunregister, onerror })

    instance.unregister(`other`)

    expect(onerror).toHaveBeenCalledTimes(1)
    expect(onbeforeunregister).not.toHaveBeenCalled()
    expect(onafterunregister).not.toHaveBeenCalled()
  })
})

describe(`When tracking activeLifecycles`, () => {
  const createInstance = (lifecycleMethod: lib.LifecycleMethod, options?: lib.ConstructorOptions) => {
    let activeLifecycles: object
    const lifecycle: lib.Lifecycle = (config) => {
      activeLifecycles = config.activeLifecycles

      return (...args) => lifecycleMethod(activeLifecycles, ...args)
    }
    const instance: lib.Instance = lib.default({ lifecycle }, options)

    return { activeLifecycles, instance }
  }

  test(`lifecycle is active only while it runs`, () => {
    let whileRunning: object
    const { activeLifecycles, instance } = createInstance((active) => { whileRunning = [...active] })

    instance.run(`lifecycle`, 1)

    expect(whileRunning).toEqual([{ lifecycleMethodArguments: [1], lifecycleName: `lifecycle` }])
    expect(activeLifecycles).toEqual([])
  })

  test(`lifecycle throws THEN error passed on and lifecycle no longer active`, () => {
    const { activeLifecycles, instance } = createInstance(() => { throw new Error(`failed`) })

    expect(() => { instance.run(`lifecycle`) }).toThrowError(/failed/)
    expect(activeLifecycles).toEqual([])
  })

  test(`lifecycle callback throws THEN error passed on and lifecycle no longer active`, () => {
    const { activeLifecycles, instance } = createInstance(
      () => {},
      { onbeforelifecycle: () => { throw new Error(`callback failed`) } }
    )

    expect(() => { instance.run(`lifecycle`) }).toThrowError(/callback failed/)
    expect(activeLifecycles).toEqual([])
  })
})
