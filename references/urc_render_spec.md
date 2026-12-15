# Remotion project contract for AI coding agents

Use this document when asking AI Studio, Claude Code, Codex, or another coding agent to create an animation project that will be rendered by this **Universal Render Cloud (URC) Modal CPU** system (`modal/app.py` + `modal/render_worker.mjs`).

## Non-negotiable requirement

Build the animation as a **Remotion project**. Do not make the deliverable a standalone HTML/Three.js animation, an FFmpeg shell script, or a custom Playwright project. This system has one renderer: the official `@remotion/bundler` + `@remotion/renderer` Node API running on **Modal 8-vCPU containers (`--gl=swangle`, `chromeMode: 'headless-shell'`)**.

## Required project structure

```text
my-animation/
├── package.json
├── package-lock.json
├── render.config.json
├── public/
│   ├── images/
│   ├── audio/
│   └── video/
└── src/
    ├── index.ts
    ├── Root.tsx
    └── MainComposition.tsx
```

- A different `src/` layout (such as `src/remotion/index.ts`) is supported as long as `render.config.json` points to it or one of the standard fallback entrypoints exists (`src/index.ts`, `src/remotion/index.ts`, `src/index.tsx`, `src/remotion/index.tsx`).
- Never use symbolic links inside `.zip` uploads (they are rejected during pre-flight security checks).
- Keep `.zip` archives under **250 MB** and **15,000 files** (exclude `node_modules/`, `dist/`, `.git/`, and rendered `.mp4` outputs from ZIPs). A single top-level wrapper folder inside a ZIP is handled automatically.

## Required dependencies

Declare these packages in `package.json` (`dependencies` or `devDependencies` — URC's pre-flight validator checks for them before booting a worker):

- `remotion`
- `@remotion/bundler`
- `@remotion/renderer`
- `react`
- `react-dom`

Version rules:
- Use **Remotion 4.0.497 or newer** (recommended `4.0.549`). URC runs `npm ci` (when `package-lock.json` is present) using a shared Modal Volume `npm` cache and caches the matching `chrome-headless-shell` binary automatically on first use.
- All `remotion` and `@remotion/*` packages (`@remotion/cli`, `@remotion/three`, `@remotion/media`, etc.) **must share the exact same version**.
- Pin `"esbuild": "0.28.0"` in `devDependencies` and `overrides` when using Vite/Remotion together to avoid bundler mismatches.
- Add `@remotion/three`, `three`, and `@react-three/fiber` when using 3D.
- Note that `@remotion/media` is ESM-only; always use `import { Audio } from '@remotion/media'` (never `require()`).

## Animation & scaling implementation rules

- Register one or more `<Composition>` components through `registerRoot()`.
- Use `useCurrentFrame()`, `useVideoConfig()`, `interpolate()`, `spring()`, `<Sequence>`, and other Remotion APIs for deterministic frame-based animation.
- Derive timing from **`frame / fps`** using `fps` from `useVideoConfig()` rather than hardcoding `30`, because the dashboard supports FPS overrides (`24`, `30`, `60`, or native).
- Make layouts and `<ThreeCanvas>` sizing responsive to **`width` and `height` from `useVideoConfig()`** so URC's **Draft Preview (`0.5x` scale)** and **Half-Res (`0.5x`)** render modes work without clipping or layout breakage.
- Support partial **`frameRange`** rendering (URC's `Draft Preview` renders only the first 5 seconds `[0, 5 * fps - 1]`), so every frame must compute deterministically from `frame` with zero dependency on sequentially mutating state from previous frames.
- Do not base animations on wall-clock time, `setInterval()`, `requestAnimationFrame()`, or `Math.random()`. Use Remotion's deterministic `random(seed)` helper instead.
- Put local media assets in `public/` and reference them with `staticFile()`. Wait for web fonts via `delayRender()` / `continueRender()` with a safe timeout fallback so text never flashes during headless renders.
- Include every source asset required for rendering inside the `.zip` or public GitHub repository (URC clones public `https://github.com/<owner>/<repo>` repos with `--depth 1`).

## 3D & WebGL anti-flicker rules (critical for CPU SwANGLE renders)

URC renders 3D scenes on headless Linux CPU workers using **`--gl=swangle`** and **`chromeMode: 'headless-shell'`**. Follow every rule below to prevent single-frame flickers, Z-fighting, and HUD desync:

- **Use `<ThreeCanvas>` and drive objects from `useCurrentFrame()`:** Wrap R3F scenes in `@remotion/three`'s `<ThreeCanvas width={width} height={height} dpr={1} gl={{ antialias: true, preserveDrawingBuffer: true }}>`. Never rely on R3F's `useFrame()` loop.
- **Single-pass deterministic updates (never call `setState` inside `useLayoutEffect` or `useEffect` per frame):** Do not project 3D coordinates into React state (`setState`) or trigger a second React commit on every frame. `<ThreeCanvas>` releases Remotion's frame hold right after the first `useEffect` pass, so per-frame `setState` causes 1-frame HUD/canvas desync and flickering. Compute 2D overlays/leader-line projections synchronously during render using pure camera/timeline math.
- **Update Three.js transforms in `useLayoutEffect`, not `useEffect`:** `<ThreeCanvas>`'s internal frame renderer advances WebGL inside `useEffect`. Updating camera `position`, `lookAt`, `fov`, `updateProjectionMatrix()`, scene rigs, and `updateMatrixWorld(true)` inside `useLayoutEffect` guarantees the 3D scene matches `frame` before WebGL draws.
- **Initialize environment lighting & assets synchronously for Frame 0:** Create `RoomEnvironment` / PMREM textures, `scene.background`, `scene.fog`, and procedural geometries inside `useMemo()` (and dispose them in `useEffect` unmount cleanup) rather than creating them inside `useEffect()`, so Frame 0 has complete lighting before `<ThreeCanvas>` fires `onCreated`.
- **Eliminate Z-fighting and transparent draw-order pops:**
  - Never leave `transparent: true` enabled on opaque solid shells (`opacity >= 0.995`). Toggle `material.transparent = opacity < 0.995`, `material.depthWrite = !material.transparent`, and set `material.needsUpdate = true` only when that boolean flips.
  - When layering X-ray glass shells or `EdgesGeometry` wireframes over solid meshes, apply a slight scale offset (`1.003`–`1.005`), `polygonOffset: true`, `depthWrite: false`, and explicit ascending `renderOrder` values across transparent layers (`duct` -> `particles` -> `glass` -> `edges`).
- **Anchor callouts to non-rotating parents:** Attach 3D label anchors to stationary parent groups rather than high-RPM rotating meshes so callout lines never jitter frame-to-frame.
- **Keep SwANGLE concurrency sensible:** Heavy 3D/WebGL compositions render cleanest at **2–4 CPU threads** (`Concurrency` selector in the URC dashboard).

## `render.config.json`

For a project with a single composition (URC auto-selects it via `getCompositions()`):

```json
{
  "remotion": {
    "entrypoint": "src/index.ts"
  }
}
```

For a project with multiple compositions (or default `input_props`):

```json
{
  "remotion": {
    "entrypoint": "src/index.ts",
    "composition_id": "Main",
    "input_props": {}
  }
}
```

URC's worker also maps the `@` Webpack import alias to the project root automatically and exposes `width`, `height`, `fps`, `CRF` (`10`–`35`, default `18`), and `input_props` overrides from the dashboard.

## Final validation

Before submitting a `.zip` or GitHub repo to URC:

1. Confirm `npm ci` (or `npm install`) succeeds and `package-lock.json` is up to date.
2. Confirm `remotion`, `@remotion/bundler`, and `@remotion/renderer` are listed in `package.json` with identical versions.
3. Confirm `render.config.json` points to an existing entrypoint and valid `composition_id` (if multiple compositions exist).
4. Confirm all assets referenced by `staticFile()` are present under `public/`.
5. Run a quick **Draft Preview (`5s @ 0.5x`)** on URC first to verify framing, audio sync, and zero flickering before running a full **1.0x** render.
