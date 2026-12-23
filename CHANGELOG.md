# Change Log

## 0.1.2 - 2026-12-23

- Fixed: `run()` and `unregister()` did not report unknown names that exist on every object, like `toString`.
- README: new example and API reference.

## 0.1.1 - 2026-12-23

- Fixed: `register()` and `unregister()` crashed without constructor options.
- Fixed: lifecycles that throw stayed in `activeLifecycles`.
- Fixed: the library contained ES6 syntax, it is ES5 again.
- Types: the default import works with modern TypeScript module settings.
- Types: `componentOptions` is optional and component classes may take constructor arguments.

## 0.1.0 - 2019-10-06

Release
