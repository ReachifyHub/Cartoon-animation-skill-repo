// Pirate ship example · THE SHOT: 10 s on the deck of a sloop at sea. Two characters, one continuous camera, word-by-word captions.
//   npx remotion studio examples/pirate_ship/index.ts                       (preview)
//   npx remotion still examples/pirate_ship/index.ts PirateShip out/test.png --frame=120 --scale=0.5 --gl=angle
// Order inside every frame: the ship floats → the camera rides on it → light, sea and sails with that camera → the characters.
// World in metres; the characters (in D) hang from the deck in a group scaled to D_SCALE (world.ts `chars`).
import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { buildCharacter, disposeCharacter, type Env } from "../../kit/character/build";
import { addSkeletonOverlay, skeletonDebugDefault } from "../../kit/character/debug";
import { mountWorld } from "./world";
import { POSES } from "./acting";
import { shipCam, FPS, HEIGHT, CAPTAIN_WORDS, DECKHAND_WORDS } from "./layout";
import type { Hour } from "./lights";

export type PirateShipProps = { hour?: Hour; skeleton?: boolean; /** false = no captions (for checkers/flaw_scan.py: every word change would count as a pop) */ captions?: boolean };

const Inner: React.FC<{ hour: Hour; skeleton: boolean }> = ({ hour, skeleton }) => {
  const rawFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const F = fps === FPS ? rawFrame : (rawFrame * FPS) / fps;
  const { camera, scene, gl, advance, invalidate } = useThree(), cam = camera as THREE.PerspectiveCamera;
  const W = useMemo(() => mountWorld(scene, gl), [scene, gl]);
  // hold the render until the skies (HDRI) and the textures are loaded
  const [handle] = useState(() => delayRender("skies and textures"));
  useEffect(() => { (async () => { try { await W.load(); } catch (e) { console.error(e); }
    advance(performance.now()); requestAnimationFrame(() => { advance(performance.now()); continueRender(handle); }); })(); }, [W, handle, advance]);

  useLayoutEffect(() => {
    // 1) the ship rides the waves; 2) the camera is placed in deck space, so it bobs with the ship (the horizon stays level: world up + a small roll)
    W.float(F);
    const s = shipCam(F), M = W.ship.deck.matrixWorld;
    const cp = new THREE.Vector3(...s.pos).applyMatrix4(M), tp = new THREE.Vector3(...s.target).applyMatrix4(M);
    const fwd = tp.clone().sub(cp).normalize(), up = new THREE.Vector3(0, 1, 0).applyAxisAngle(fwd, THREE.MathUtils.degToRad(s.roll));
    cam.position.copy(cp); cam.up.copy(up); cam.lookAt(tp); cam.fov = s.fov; cam.near = 0.05; cam.far = 2500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    // 3) light, sea, sails and lanterns with this camera
    const e = W.update(F, cam, { a: hour });

    // 4) the characters: camera and key light expressed in the group's space (D), then one build per frame (pure function of the frame)
    const camD = W.chars.worldToLocal(cam.position.clone()), qInv = W.chars.getWorldQuaternion(new THREE.Quaternion()).invert();
    const keyD = new THREE.Vector3(...e.character.key.dir).applyQuaternion(qInv);
    const env: Env = { cam: [camD.x, camD.y, camD.z], light: [keyD.x, keyD.y, keyD.z], shadow: e.character.shadow, shadowStrength: e.character.shadowStrength, shadowLength: e.character.shadowLength };
    const gs = POSES.map((c) => { const g = buildCharacter(c.pose(F), c.style, env); if (skeleton) addSkeletonOverlay(g); return g; });
    gs.forEach((g) => W.chars.add(g));
    W.siteLight(W.chars, e);   // the site light tints the characters: lit side the colour of the sun, shaded side blue, lanterns at night
    invalidate();
    return () => gs.forEach((g) => { W.chars.remove(g); disposeCharacter(g); });
  });
  return null;
};

const Fill: React.FC<{ style?: React.CSSProperties; children?: React.ReactNode }> = ({ style, children }) => (
  <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, width: "100%", height: "100%", display: "flex", flexDirection: "column", ...style }}>
    {children}
  </div>
);

/** word-by-word captions: the line being said, with the current word highlighted (always on, like every short) */
const LINES = [CAPTAIN_WORDS, DECKHAND_WORDS];
const Captions: React.FC = () => {
  const rawFrame = useCurrentFrame();
  const { height, fps } = useVideoConfig();
  const F = fps === FPS ? rawFrame : (rawFrame * FPS) / fps;
  const scale = height / HEIGHT;
  const line = LINES.find((l) => F >= l[0].f0 - 2 && F < l[l.length - 1].f1 + 8);
  if (!line) return null;
  return (
    <Fill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 520 * scale, pointerEvents: "none" }}>
      <div style={{ maxWidth: 900 * scale, textAlign: "center", fontFamily: "Arial Black, Arial, sans-serif", fontSize: 76 * scale, lineHeight: 1.15, fontWeight: 900, textTransform: "uppercase" }}>
        {line.map((w, i) => { const on = F >= w.f0 && F < w.f1 + 2, shown = F >= w.f0;
          return <span key={i} style={{ color: on ? "#ffd23a" : "#ffffff", opacity: shown ? 1 : 0, WebkitTextStroke: `${10 * scale}px #1a1010`, paintOrder: "stroke", marginRight: 22 * scale,
            display: "inline-block", transform: `scale(${on ? 1.08 : 1})` }}>{w.t}</span>; })}
      </div>
    </Fill>
  );
};

export const PirateShip: React.FC<PirateShipProps> = ({ hour = "afternoon", skeleton, captions = true }) => {
  const { width, height } = useVideoConfig();
  return (
    <Fill style={{ backgroundColor: "#cfe3f2" }}>
      <ThreeCanvas width={width} height={height} dpr={1} shadows gl={{ antialias: true, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: true }} camera={{ fov: 50, near: 0.05, far: 2500 }}>
        <Inner hour={hour} skeleton={skeleton ?? skeletonDebugDefault()} />
      </ThreeCanvas>
      {/* a soft dark vignette pulls the eye to the centre */}
      <Fill style={{ background: "radial-gradient(ellipse 80% 70% at 50% 48%, rgba(0,0,0,0) 62%, rgba(40,20,10,0.28) 100%)", pointerEvents: "none" }} />
      {captions && <Captions />}
    </Fill>
  );
};
