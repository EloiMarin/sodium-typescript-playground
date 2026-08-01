# AGENTS.md

## Commands

- `npm test` — run tests (fuse-box test runner). Discovers `*.test.ts` under `src/`.
- `npm run live` — watch + dev server (fuse-box), auto-opens a browser.
- `npm run build` — clean → production bundle → copies `static/` into `dist/`. CI (Travis) pushes `dist/` to gh-pages on master.
- `npm run _build:dev` / `npm run _build:prod` — raw builds without clean/static copy.
- `npm run dist:check` — serves `dist/` at `:5000` for manual inspection.
- There is **no lint or standalone typecheck**. `tsconfig.json` only includes `src/app/AppInit.ts` and is editor-only (`compileOnSave`); the real compile is done by FuseBox via `fuse.js`. Don't rely on `tsc`.

## Toolchain quirks

- 2017-era stack: TypeScript 2.5.3, PIXI v4, FuseBox 2.x, `noImplicitAny: false`.
- `sodiumjs` is installed from a git URL (`git+https://github.com/SodiumFRP/sodium-typescript.git`), so `npm install` needs git + network.
- **PIXI and ramda are NOT bundled.** They load as globals via CDN script tags in `src/html-templates/index.html` (pixi 4.5.1 from cdnjs, ramda 0.24.1); only `static/runtime-libs/pixi-sound` is local. `fuse.js` shims `ramda` → global `R` in the bundle. The page needs internet for the CDN scripts.
- Build mode is driven by the `BUNDLE_TYPE` env var (test / dev / live / production), configured in `fuse.js`. Output lands in `dist/`.
- TS code uses the `PIXI` and `R` globals directly (no imports); `@types/pixi.js` and the `ramda` package are types/shim only.

## Architecture

- FRP (Sodium) everywhere. Per-module pattern: constructor sets up I/O and streams, pipes data through FRP primitives (`map`, `snapshot`, `hold`, `switch`, `orElse`), then `listen()` once at the END for side effects; `dispose()` unlistens and disposes children. Nearly all variables are `const`; mutability only at IO edges. See `Notes.md` for rationale and primitives.
- `src/app/AppInit.ts` is the entrypoint (`>app/AppInit.ts`) and wires scene switching + the top menu. Register new scenes as menu items there.
- `src/app/modules/` — demo scenes (simple, bunnies, switch, draw, move, drum_machine, transport). `src/lib/` — reusable FRP/UI components (Menu, Slider, Draggable, Ticker, SelfDisposingContainer).
- Active development is on branch `feature/timeline` (transport/timeline work). `master`/gh-pages are the upstream dakom playground.
- No preloader: modules lazy-load remote media, so a scene can look blank for a couple seconds after switching.

## Tests

- Files are `src/tests/**/*.test.ts` (older `Notes.md` references like `GateTest.ts` are stale).
- No `describe`/`it`: each file exports a class whose methods (string names with spaces) are the tests, using chai `expect` and a `done` callback. See `src/tests/sodium/gate/Gate.test.ts`.
