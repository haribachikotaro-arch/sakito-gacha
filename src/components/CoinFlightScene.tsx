"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import type { DrawCount } from "@/lib/gacha/types";

type Flight = {
  start: DOMRect;
  target: DOMRect;
  crest: DOMRect;
  strength: number;
  count: DrawCount;
};

type InteractiveCoin = {
  element: HTMLElement;
  charged: boolean;
  count: DrawCount;
  launch?: { started: number; duration: number };
};

type SceneState =
  | ({ mode: "interactive" } & InteractiveCoin)
  | {
      mode: "flight";
      flight: Flight;
    };

const settings = {
  radius: 0.22,
  thickness: 0.055,
  duration: 2140,
};

function CoinDecoration({ color, batch }: { color: string; batch: boolean }) {
  const stamp = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const pen = canvas.getContext("2d")!;
    pen.textAlign = "center";
    pen.fillStyle = batch ? "#fff0bf" : "#71542e";
    pen.strokeStyle = "#ffe2a0";
    pen.lineWidth = 4;
    pen.font = `bold ${batch ? 220 : 275}px Georgia, serif`;
    const mark = batch ? "10" : "S";
    const bounds = pen.measureText(mark);
    const x = batch ? 256 + (bounds.actualBoundingBoxLeft - bounds.actualBoundingBoxRight) / 2 : 256;
    const y = batch ? 256 + (bounds.actualBoundingBoxAscent - bounds.actualBoundingBoxDescent) / 2 : 337;
    pen.strokeText(mark, x, y);
    pen.fillText(mark, x, y);
    pen.font = "bold 36px Georgia, serif";
    pen.fillText("SAKITO", 256, 425);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, [batch]);
  useEffect(() => () => stamp.dispose(), [stamp]);
  const teeth = Array.from({ length: 64 }, (_, index) => {
    const angle = (index / 64) * Math.PI * 2;
    return <mesh key={index} position={[Math.cos(angle) * 0.205, 0.031, Math.sin(angle) * 0.205]} rotation={[0, -angle, 0]}>
      <boxGeometry args={[0.009, 0.006, 0.024]} />
      <meshStandardMaterial color={batch && index % 4 < 2 ? "#bd543e" : color} metalness={0.92} roughness={0.28} />
    </mesh>;
  });
  return <group>
    {teeth}
    {batch && <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.033, 0]}>
      <torusGeometry args={[0.138, 0.004, 8, 80]} />
      <meshStandardMaterial color="#ffe18d" emissive="#9b501d" emissiveIntensity={0.36} metalness={0.84} roughness={0.24} />
    </mesh>}
    <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.031, 0]}>
      <torusGeometry args={[0.157, 0.006, 8, 96]} />
      <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} />
    </mesh>
    <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.032, 0]}>
      <torusGeometry args={[0.188, 0.009, 8, 96]} />
      <meshStandardMaterial color={color} metalness={0.92} roughness={0.24} />
    </mesh>
    <mesh position={[0, .039, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[.34, .34]} />
      <meshStandardMaterial
        map={stamp}
        alphaTest={.2}
        roughness={.45}
      />
    </mesh>
  </group>;
}

function chargeShader(material: THREE.MeshStandardMaterial, charge: { value: number }, height: THREE.Vector2) {
  material.onBeforeCompile = shader => {
    shader.uniforms.uCharge = charge;
    shader.uniforms.uCoinHeight = { value: height };
    shader.vertexShader = `varying float vCoinHeight;
${shader.vertexShader}`.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvCoinHeight = (modelMatrix * vec4(transformed, 1.0)).y;",
    );
    shader.fragmentShader = `uniform float uCharge; uniform vec2 uCoinHeight; varying float vCoinHeight;
${shader.fragmentShader}`.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      float height = (vCoinHeight - uCoinHeight.x) / uCoinHeight.y;
      float edge = mix(-1.12, 1.12, uCharge);
      float fill = uCharge >= 1.0 ? 1.0 : smoothstep(-0.10, 0.10, edge - height);
      float tone = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      diffuseColor.rgb = mix(tone * vec3(0.89, 0.97, 1.08), diffuseColor.rgb, fill);`,
    );
  };
  material.needsUpdate = true;
}

function Coin({ scene, onDone }: { scene: SceneState; onDone: () => void }) {
  const batch = (scene.mode === "flight" ? scene.flight.count : scene.count) === 10;
  const trim = batch ? "#ffe28b" : "#dcae4e";
  const ref = useRef<THREE.Mesh>(null);
  const occluder = useRef<THREE.Mesh>(null);
  const activeFlight = useRef<Flight | null>(null);
  const started = useRef(0);
  const charge = useMemo(() => ({ value: 0 }), []);
  const chargeHeight = useMemo(() => new THREE.Vector2(0, 1), []);
  const chargedMaterials = useRef(new WeakSet<THREE.Material>());
  const completed = useRef(false);
  const camera = useRef<THREE.PerspectiveCamera>(null);
  const canvasBounds = useRef<DOMRect>(null);
  const world = (rect: DOMRect, z: number) => {
    const bounds = canvasBounds.current!;
    const x = (rect.left + rect.width / 2 - bounds.left) / bounds.width * 2 - 1;
    const y = 1 - (rect.top + rect.height / 2 - bounds.top) / bounds.height * 2;
    const point = new THREE.Vector3(x, y, 0).unproject(camera.current!);
    const direction = point.sub(camera.current!.position).normalize();
    const distance = (z - camera.current!.position.z) / direction.z;
    return camera.current!.position.clone().add(direction.multiplyScalar(distance));
  };
  useFrame(({ camera: activeCamera, gl }) => {
    if (!ref.current) return;
    canvasBounds.current = gl.domElement.getBoundingClientRect();
    if (!canvasBounds.current.width || !canvasBounds.current.height) return;
    camera.current = activeCamera as THREE.PerspectiveCamera;
    if (scene.mode === "interactive") {
      const bounds = scene.element.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const center = world(bounds, 0.12);
      const edge = world(new DOMRect(bounds.right, bounds.top, 0, bounds.height), 0.12);
      ref.current.position.copy(center);
      const launch = scene.launch;
      const progress = launch ? (performance.now() - launch.started) / launch.duration : 0;
      const spin = THREE.MathUtils.smoothstep(progress, 0, 1);
      ref.current.rotation.set(Math.PI / 2 + spin * 4 * Math.PI, spin * 2 * Math.PI, 0);
      ref.current.scale.setScalar(center.distanceTo(edge) / settings.radius);
      chargeHeight.set(center.y, settings.radius * ref.current.scale.x);
      charge.value = batch || scene.charged ? 1 : THREE.MathUtils.smoothstep(progress, .36, .98);
      ref.current.traverse(object => {
        const material = (object as THREE.Mesh).material;
        if (!(material instanceof THREE.MeshStandardMaterial) || chargedMaterials.current.has(material)) return;
        chargeShader(material, charge, chargeHeight);
        chargedMaterials.current.add(material);
      });
      if (occluder.current) occluder.current.visible = false;
      return;
    }
    const flight = scene.flight;
    if (activeFlight.current !== flight) {
      activeFlight.current = flight;
      started.current = performance.now();
      completed.current = false;
      const start = flight.start;
      const center = world(start, .12);
      const edge = world(new DOMRect(start.right, start.top, 0, start.height), .12);
      ref.current.scale.setScalar(center.distanceTo(edge) / settings.radius);
    }
    charge.value = 1;
    const t = Math.min(1, (performance.now() - started.current) / settings.duration);
    const { start, target, crest, strength } = flight;
    const cx = target.left + target.width / 2;
    const lipY = target.top + target.height / 2;
    const peakY = crest.top + crest.height / 2;
    const startY = start.top + start.height / 2;
    const diameter = target.width * .95;
    const contactY = lipY - diameter / 2;
    const riseEnd = THREE.MathUtils.lerp(.48, .35, strength), contact = .80;
    const travel = Math.min(t / contact, 1);
    const insertion = Math.max(0, (t - contact) / (1 - contact));
    const x = THREE.MathUtils.lerp(start.left + start.width / 2, cx, THREE.MathUtils.smoothstep(travel, 0, 1));
    const descent = THREE.MathUtils.clamp((t - riseEnd) / (contact - riseEnd), 0, 1);
    const y = t < riseEnd
      ? peakY + (startY - peakY) * (1 - t / riseEnd) ** 2
      : t < contact
        ? peakY + (contactY - peakY) * descent ** 2 * (2.85 - 1.85 * descent)
        : contactY + diameter * 1.15 * insertion;
    // Constant physical diameter. Solve the terminal camera distance from the slit width.
    const eye = camera.current.position.z;
    const endDistance = (eye - .12) * start.width / diameter;
    const depth = eye - THREE.MathUtils.lerp(eye - .12, endDistance, THREE.MathUtils.smoothstep(travel, 0, 1) ** 1.5);
    ref.current.position.copy(world(new DOMRect(x, y, 0, 0), depth));
    const rise = Math.min(t / riseEnd, 1);
    const turns = t < riseEnd
      ? 3 * (rise + strength * .35 * rise * (1 - rise))
      : 3 + 2.75 * descent + .25 * (1 - (1 - insertion) ** 2);
    ref.current.rotation.set(Math.PI / 2 + turns * 2 * Math.PI, 0, 0);
    if (occluder.current) {
      // A stationary depth-only front lip covers everything below the aperture.
      const maskZ = depth + settings.radius * ref.current.scale.x * 1.1;
      const mask = new DOMRect(cx - target.width, lipY, target.width * 2, diameter * 2);
      occluder.current.position.copy(world(mask, maskZ));
      const units = world(new DOMRect(mask.left, lipY, 0, 0), maskZ)
        .distanceTo(world(new DOMRect(mask.right, lipY, 0, 0), maskZ)) / mask.width;
      occluder.current.scale.set(mask.width * units, mask.height * units, 1);
      occluder.current.visible = t > riseEnd && y > contactY - diameter * .2;
    }
    if (t >= 1 && !completed.current) {
      completed.current = true;
      onDone();
    }
  });
  return <><mesh ref={ref}>
    <cylinderGeometry args={[settings.radius, settings.radius, settings.thickness, 96, 4, false]} />
    <meshPhysicalMaterial
      color={batch ? "#a13728" : "#dcae4e"}
      metalness={batch ? 0.55 : 0.86}
      roughness={0.28}
      clearcoat={0.72}
      clearcoatRoughness={0.16}
      emissive="#606060"
      emissiveIntensity={0.1}
    />
    <CoinDecoration color={trim} batch={batch} />
    <group rotation={[Math.PI, 0, 0]}>
      <CoinDecoration color={trim} batch={batch} />
    </group>
  </mesh>
  <mesh ref={occluder} visible={false} renderOrder={-10}>
    <planeGeometry args={[1, 1]} />
    <meshBasicMaterial colorWrite={false} depthWrite depthTest />
  </mesh></>;
}

class CoinCanvasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function CoinFlightScene() {
  const [scene, setScene] = useState<SceneState | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const start = (event: Event) => {
      const detail = (event as CustomEvent<Flight>).detail;
      setScene({ mode: "flight", flight: detail });
    };
    const appear = (event: Event) => {
      const detail = (event as CustomEvent<InteractiveCoin>).detail;
      setScene({ mode: "interactive", ...detail });
    };
    const clear = () => setScene(null);
    window.addEventListener("sakito:coin-flight", start);
    window.addEventListener("sakito:coin-appearance", appear);
    window.addEventListener("sakito:coin-clear", clear);
    return () => {
      window.removeEventListener("sakito:coin-flight", start);
      window.removeEventListener("sakito:coin-appearance", appear);
      window.removeEventListener("sakito:coin-clear", clear);
    };
  }, []);
  const done = () => {
    setScene(null);
    window.dispatchEvent(new Event("sakito:coin-flight-complete"));
  };
  return <div className="coin-flight-webgl" aria-hidden="true" data-webgl-ready={ready}
    style={{ visibility: scene ? "visible" : "hidden" }}>
    <CoinCanvasBoundary>
    <Canvas style={{ pointerEvents: "none" }} camera={{ position: [0, 0, 7], fov: 35 }} dpr={[1, 2]}
      gl={{ alpha: true, antialias: true, powerPreference: "default" }}
      onCreated={() => setReady(true)}>
      <ambientLight intensity={1.4} />
      <directionalLight position={[-3, 4, 5]} intensity={4} color="#fafcff" />
      <pointLight position={[0, 1, 3]} intensity={3} color="#edf4ff" />
      {scene && <Coin scene={scene} onDone={done} />}
    </Canvas>
    </CoinCanvasBoundary>
  </div>;
}
