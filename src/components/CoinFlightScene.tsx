"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

type Flight = { start: DOMRect; target: DOMRect };
type SceneState = { mode: "interactive"; rect: DOMRect; charged: boolean } | { mode: "flight"; flight: Flight };

const settings = {
  radius: 0.22,
  thickness: 0.055,
  duration: 1850,
  spin: Math.PI * 5.4,
};

function CoinDecoration({ color }: { color: string }) {
  const teeth = Array.from({ length: 64 }, (_, index) => {
    const angle = (index / 64) * Math.PI * 2;
    return <mesh key={index} position={[Math.cos(angle) * 0.205, 0.031, Math.sin(angle) * 0.205]} rotation={[0, -angle, 0]}>
      <boxGeometry args={[0.009, 0.006, 0.024]} />
      <meshStandardMaterial color={color} metalness={0.92} roughness={0.28} />
    </mesh>;
  });
  return <group>
    {teeth}
    <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.031, 0]}>
      <torusGeometry args={[0.157, 0.006, 8, 96]} />
      <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} />
    </mesh>
    <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.032, 0]}>
      <torusGeometry args={[0.188, 0.009, 8, 96]} />
      <meshStandardMaterial color={color} metalness={0.92} roughness={0.24} />
    </mesh>
    <Text position={[0, 0.037, 0]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.16} color="#725c32" anchorX="center" anchorY="middle" outlineWidth={0.004} outlineColor="#f7e3a2" depthOffset={-2}>S</Text>
    <Text position={[0, 0.039, -0.105]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.027} letterSpacing={0.16} color="#806b3d" anchorX="center" anchorY="middle" depthOffset={-2}>SAKITO</Text>
  </group>;
}

function chargeShader(material: THREE.MeshPhysicalMaterial) {
  material.onBeforeCompile = shader => {
    shader.uniforms.uCharge = { value: 0 };
    shader.vertexShader = `varying float vCoinHeight;\n${shader.vertexShader}`.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvCoinHeight = transformed.y;",
    );
    shader.fragmentShader = `uniform float uCharge; varying float vCoinHeight;\n${shader.fragmentShader}`.replace(
      "#include <color_fragment>",
      "#include <color_fragment>\nfloat fill = smoothstep(-0.18, 0.18, (uCharge - 0.5) * 0.44 - vCoinHeight);\nvec3 chargeGold = vec3(0.86, 0.68, 0.30);\ndiffuseColor.rgb = mix(diffuseColor.rgb, chargeGold, fill);",
    );
    material.userData.chargeUniform = shader.uniforms.uCharge;
  };
  material.needsUpdate = true;
}

function Coin({ scene, onDone }: { scene: SceneState; onDone: () => void }) {
  const ref = useRef<THREE.Mesh>(null);
  const occluder = useRef<THREE.Mesh>(null);
  const started = useRef(performance.now());
  const appearanceStarted = useRef(performance.now());
  const completed = useRef(false);
  const camera = useRef<THREE.PerspectiveCamera>(null);
  useEffect(() => {
    started.current = performance.now();
    appearanceStarted.current = performance.now();
    completed.current = false;
  }, [scene.mode, scene.mode === "flight" ? scene.flight.start.left : scene.rect.left]);
  const world = (rect: DOMRect, z: number) => {
    const x = (rect.left + rect.width / 2) / innerWidth * 2 - 1;
    const y = 1 - (rect.top + rect.height / 2) / innerHeight * 2;
    const point = new THREE.Vector3(x, y, 0).unproject(camera.current!);
    const direction = point.sub(camera.current!.position).normalize();
    const distance = (z - camera.current!.position.z) / direction.z;
    return camera.current!.position.clone().add(direction.multiplyScalar(distance));
  };
  useFrame(({ camera: activeCamera }) => {
    if (!ref.current) return;
    camera.current = activeCamera as THREE.PerspectiveCamera;
    if (scene.mode === "interactive") {
      const p = world(scene.rect, 0.12);
      ref.current.position.copy(p);
      ref.current.rotation.set(Math.PI / 2, 0, 0);
      ref.current.scale.setScalar(1);
      // Neutral silver like the reference coin, with only a subtle cool tint.
      const gray = new THREE.Color("#c7c9c7");
      const gold = new THREE.Color("#dcae4e");
      const colorProgress = scene.charged ? 1 : THREE.MathUtils.smoothstep(
          performance.now() - appearanceStarted.current,
          180,
          1180,
      );
      ref.current.traverse(object => {
        if (object === occluder.current) return;
        const material = (object as THREE.Mesh).material as THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial | undefined;
        if (material?.color) material.color.copy(gray).lerp(gold, colorProgress);
        const uniform = material?.userData?.chargeUniform as { value: number } | undefined;
        if (uniform) uniform.value = colorProgress;
      });
      if (occluder.current) occluder.current.visible = false;
      return;
    }
    const flight = scene.flight;
    ref.current.traverse(object => {
      if (object === occluder.current) return;
      const material = (object as THREE.Mesh).material as THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial | undefined;
      if (material?.color) material.color.set("#dcae4e");
    });
    const t = Math.min(1, (performance.now() - started.current) / settings.duration);
    const ease = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const a = world(flight.start, 0.2);
    const insertionProgress = THREE.MathUtils.smoothstep(ease, 0.78, 1);
    const insertionStartY = flight.target.top - flight.start.width * 0.42;
    const insertionEndY = flight.target.bottom + flight.start.width * 0.32;
    // Keep the coin on the machine's center axis while it approaches the slot.
    // The reference motion is a straight vertical throw with a high apex.
    const machine = document.querySelector<HTMLElement>("#machine")?.getBoundingClientRect();
    const axisX = machine ? machine.left + machine.width / 2 : flight.target.left + flight.target.width / 2;
    const insertionRect = new DOMRect(
      axisX - flight.target.width / 2,
      THREE.MathUtils.lerp(insertionStartY, insertionEndY, insertionProgress),
      flight.target.width,
      flight.target.height,
    );
    const b = world(insertionRect, THREE.MathUtils.lerp(0.1, -0.55, insertionProgress));
    const roof = document.querySelector<HTMLElement>(".case-roof")?.getBoundingClientRect();
    const apexScreen = roof
      ? new DOMRect(axisX - 1, Math.max(18, roof.top + roof.height * .12), 2, 2)
      : new DOMRect(axisX, Math.max(18, flight.target.top - innerHeight * .42), 2, 2);
    const apex = world(apexScreen, 0.32);
    const u = ease;
    const p = new THREE.Vector3()
      .copy(a).multiplyScalar((1 - u) * (1 - u))
      .addScaledVector(apex, 2 * (1 - u) * u)
      .addScaledVector(b, u * u);
    ref.current.position.copy(p);
    ref.current.rotation.set(Math.PI / 2 + settings.spin * ease, settings.spin * .22 * ease, .05 * Math.sin(ease * Math.PI));
    const approach = Math.max(0, (ease - .84) / .16);
    ref.current.rotation.x = THREE.MathUtils.lerp(ref.current.rotation.x, Math.PI / 2, approach);
    if (approach > .65) ref.current.position.z -= (approach - .65) * 1.1;
    if (occluder.current) {
      const target = world(flight.target, 0.04);
      const left = world(new DOMRect(flight.target.left, flight.target.top, 0, flight.target.height), 0.04);
      const right = world(new DOMRect(flight.target.right, flight.target.top, 0, flight.target.height), 0.04);
      const parent = occluder.current.parent;
      if (parent) {
        occluder.current.position.copy(parent.worldToLocal(target));
        occluder.current.quaternion.copy(parent.quaternion).invert();
      }
      occluder.current.scale.set(Math.max(0.08, left.distanceTo(right)), Math.max(0.035, flight.target.height / flight.target.width * left.distanceTo(right)), 1);
      // The slot plane writes depth while the coin crosses it. This produces
      // a gradual physical hide from the lower edge instead of an abrupt fade.
      occluder.current.visible = insertionProgress > 0.02;
    }
    // The slot itself masks the coin while it enters. Keep the coin opaque
    // until the last few frames so it does not look like it shrinks away.
    const insertionFade = THREE.MathUtils.smoothstep(t, .985, 1);
    ref.current.traverse(object => {
      if (object === occluder.current) return;
      const material = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) material.forEach(item => { item.transparent = true; item.opacity = 1 - insertionFade; });
      else if (material) { material.transparent = true; material.opacity = 1 - insertionFade; }
    });
    if (t >= 1 && !completed.current) {
      completed.current = true;
      onDone();
    }
  });
  return <mesh ref={ref}>
    <cylinderGeometry args={[settings.radius, settings.radius, settings.thickness, 96, 4, false]} />
    <meshPhysicalMaterial ref={material => { if (material) chargeShader(material); }} color="#c7c9c7" metalness={0.86} roughness={0.28} clearcoat={0.72} clearcoatRoughness={0.16} emissive="#5f625d" emissiveIntensity={0.1} />
    <CoinDecoration color="#c7c9c7" />
    <group rotation={[Math.PI, 0, 0]}>
      <CoinDecoration color="#c7c9c7" />
    </group>
    <mesh ref={occluder} visible={false} renderOrder={2}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial color="#183526" transparent opacity={0} depthWrite depthTest />
    </mesh>
  </mesh>;
}

export function CoinFlightScene() {
  const [scene, setScene] = useState<SceneState | null>(null);
  useEffect(() => {
    const start = (event: Event) => {
      const detail = (event as CustomEvent<Flight>).detail;
      setScene({ mode: "flight", flight: detail });
    };
    const appear = (event: Event) => setScene({ mode: "interactive", ...(event as CustomEvent<{ rect: DOMRect; charged: boolean }>).detail });
    const clear = () => setScene(null);
    window.addEventListener("sakito:coin-flight", start);
    window.addEventListener("sakito:coin-appearance", appear);
    window.addEventListener("sakito:coin-clear", clear);
    return () => { window.removeEventListener("sakito:coin-flight", start); window.removeEventListener("sakito:coin-appearance", appear); window.removeEventListener("sakito:coin-clear", clear); };
  }, []);
  const done = () => { setScene(null); window.dispatchEvent(new Event("sakito:coin-flight-complete")); };
  return <div className="coin-flight-webgl" aria-hidden="true" hidden={!scene}>
    <Canvas camera={{ position: [0, 0, 7], fov: 35 }} dpr={[1, 2]} gl={{ alpha: true, antialias: true }}>
      <ambientLight intensity={1.4} />
      <directionalLight position={[-3, 4, 5]} intensity={4} color="#fff3c4" />
      <pointLight position={[0, 1, 3]} intensity={3} color="#ffd274" />
      {scene && <Coin scene={scene} onDone={done} />}
    </Canvas>
  </div>;
}
