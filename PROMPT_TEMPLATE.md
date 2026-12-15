# Reusable AI Studio Prompt Template

After importing this repo into AI Studio and confirming the **PirateShip** test animation renders in the preview, attach your **voiceover audio file**, **transcript**, and **word timestamps** (seconds or frames), and paste the prompt below (filling in the bracketed details):

---

```text
Use the cartoon shorts kit in this repo (`SKILL.md`, `references/`, `kit/`, and `examples/pirate_ship/`) together with `references/urc_render_spec.md` to create a new vertical animated short in `shorts/<SHORT_NAME>/`.

Voiceover, transcript, and timestamps:
- Audio file: `<PATH_OR_FILENAME_IN_PUBLIC_AUDIO>` (place in `public/audio/` and play it in the composition using `staticFile()`)
- Transcript + word timestamps: [ATTACHED / PASTED BELOW]

Strict rules to preserve the animation style and kit behavior:
1. Do NOT modify `kit/`, `examples/pirate_ship/`, `checkers/`, or `references/`. Copy `examples/pirate_ship/` as the starting pattern into `shorts/<SHORT_NAME>/` so all `../../kit/` imports, 2D-card characters, 3D painted world, lighting presets, ink outlines, proportions (in D), and word-by-word caption styling stay 100% faithful to the kit's visual style.
2. Read the relevant files in `references/` (`production_sheet.md`, `look_and_light.md`, `character_sheet.md`, `character_techniques.md`, `acting_and_poses.md`, `camera_and_cuts.md`, `sound_and_subtitles.md`, `known_errors.md`) and drive mouth shapes (`talk()`), action beats, and word-by-word captions directly from my word timestamps.
3. Do NOT change the `PirateShip` visual style or tone—design the new set, props, cast, and camera moves to match the exact painted 3D + flat-card character aesthetic of `examples/pirate_ship/`.

Strict rules for AI Studio preview + URC Modal CPU rendering (`references/urc_render_spec.md`):
4. Keep React `18.3.1`, `@react-three/fiber` `8.17.10`, and all `remotion` / `@remotion/*` packages pinned to `4.0.539` (do NOT upgrade React to 19). Use a standard `<div>` fill wrapper (`Fill`) instead of Remotion's `<AbsoluteFill>` so React 18 produces zero ref warnings.
5. In `<ThreeCanvas>`, use `width` and `height` from `useVideoConfig()`, `dpr={1}`, and `gl={{ antialias: true, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: true }}`. Derive timing from `frame / fps` using `useVideoConfig().fps` and perform Three.js camera/world/character updates inside `useLayoutEffect` so headless `--gl=swangle` renders have zero flicker or frame desync.
6. Keep `PirateShip` working, and update `render.config.json` (pointing to `shorts/<SHORT_NAME>/index.ts` and your main `composition_id`) and `package.json`'s `"dev"` script (`node scripts/studio_proxy.mjs shorts/<SHORT_NAME>/index.ts`) so I can preview and export directly to URC.
7. Before finishing, run `npm run typecheck`, `npm run lint`, `npm run build`, and `npx esbuild shorts/<SHORT_NAME>/checks.ts --bundle --platform=node --outfile=out/checks.cjs --log-level=error && node out/checks.cjs` (must end in `RESULT: PASS`), and refresh `package-lock.json` (`npm install --package-lock-only`).
```
