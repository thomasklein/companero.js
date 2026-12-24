# Change Log

## 1.1.0 - 2026-12-24

- New: `announceTools()` in `companero/webmcp` lists the tools in the text of an element, because many agents don't look for tools on their own.
- Fixed: Chrome 162 ignored the hints in `annotations`, for example that a tool only reads. It has the new `window.toolManager`, but still expects the older names for hints.
- README: how to help agents find the tools, and how to try them with an agent.

## 1.0.0 - 2026-12-23

Written from scratch and not compatible with earlier versions. The registry with its lifecycles and hooks is gone, it is still available as `companero@0.1`.

- Components are functions that start and stop with their HTML.
- Phases are moments with names of your choice, for all components at once. Components that appear later can get them as well.
- Components can offer tools to AI agents through WebMCP. This works with `window.toolManager` from the current draft and with `document.modelContext` in Chrome's trial.
- `companero/webmcp` contains only the WebMCP tools.
- The package consists of ES modules only.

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
