# Change Log

## 1.2.0 - 2026-12-24

- Fixed: the library didn't load at all in Safari before 16.4, for example on older iPhones.
- Fixed: `start(element)` didn't notice when the element itself was removed from the page or added later. Its components and tools stayed.
- Fixed: TypeScript rejected `execute(input, { signal })` as described in the README. Tools now also get a signal in Chrome before 153.
- Fixed: errors in tools didn't reach `onerror`.
- Fixed: an error thrown by `onerror` stopped the component, so that it didn't clean up anymore.
- Fixed: hints with older names, like `readOnlyHint: true` in the documentation of Chrome, were turned off.
- Fixed: an element with the id `toolManager` was mistaken for WebMCP.
- Fixed: `announceTools()` listed the tools twice when saved HTML was restored, for example with Turbo or htmx, and cut descriptions at abbreviations like "e.g.".
- Fixed: SVG elements didn't get their parameters if the component has capital letters in its name.
- New: `annotations.audienceHint` from the current draft.
- The package has 11 KB instead of 256 KB, because the logo isn't part of it anymore.
- README: the example ignores upper and lower case, both CDN addresses, supported browsers, what to watch out for with `await`, and how to make a page work for every agent.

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
