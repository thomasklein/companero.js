// `export =` matches the UMD module, which exports the function itself
export = companero;

declare function companero(
  lifecycles: { [lifecycleName: string]: companero.Lifecycle },
  options?: companero.ConstructorOptions
): companero.Instance;

declare namespace companero {
  type LifecycleCallback = (...args: any[]) => void;

  // "on<before|after>[lifecycleCallbackName]"
  // e.g. "onbeforeregister", "onafterregister"
  interface LifecycleCallbacks { [lifecycleCallbackName: string] : LifecycleCallback }

  type Component = object;

  type ComponentConstructorFunction = (...args: any[]) => void;

  type ComponentConstructorClass = { new (...args: any[]): any };

  type ComponentConstructor = ComponentConstructorClass | ComponentConstructorFunction

  interface ComponentRegisterEntry {
    ComponentConstructor: ComponentConstructor;
    componentName: string;
    componentOptions?: any;
  }

  interface ComponentsRegister { [componentName: string] : ComponentRegisterEntry }

  type LifecycleName = string;

  type ComponentCallback = (...args: any[]) => void;

  interface Instance {
    register(componentName: string, componentConstructor: ComponentConstructor, componentOptions?: any): void;
    run(lifecycleName: string, ...lifecycleParams: any[]): any;
    unregister(componentName: string): void;
  }

  interface ConstructorOptions {
    // if not passed occuring errors will be thrown
    onerror?(message: string): void;
    onbeforelifecycle?: LifecycleCallback;
    onafterlifecycle?: LifecycleCallback;
    onbeforeregister?(...args: any[]): void;
    onafterregister?(...args: any[]): void;
    onbeforeunregister?(...args: any[]): void;
    onafterunregister?(...args: any[]): void;
  }

  interface LifecycleConfig {
    activeLifecycles: object;
    componentsRegister: ComponentsRegister;
    lifecycleName: LifecycleName;
    onafter?: LifecycleCallback;
    onbefore?: LifecycleCallback;
    shared: object;
  }

  type LifecycleMethod = (...args: any[]) => void;

  type Lifecycle = (config: LifecycleConfig) => LifecycleMethod
}
