"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { renderMachine } from "@/lib/gacha/machine-render";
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
  thickness: 0.063,
  duration: 2140,
};

function mintStamp(batch: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(256, 256);
  ctx.textAlign = "center";
  ctx.font = "bold 35px Georgia, serif";
  // Offset the light edge slightly below the inscription like a die impression.
  for (const highlight of [true, false]) {
    ctx.save();
    ctx.translate(0, highlight ? 2 : 0);
    ctx.fillStyle = highlight ? "#ffffffbf" : batch ? "#794315" : "#354d64";
    Array.from("SAKITO").forEach((letter, index) => {
      ctx.save();
      ctx.rotate((index - 2.5) * .216);
      ctx.fillText(letter, 0, -166);
      ctx.restore();
    });
    ctx.beginPath();
    ctx.moveTo(0, 151);
    ctx.lineTo(11, 162);
    ctx.lineTo(0, 173);
    ctx.lineTo(-11, 162);
    ctx.closePath();
    for (const side of [-1, 1]) {
      ctx.moveTo(20 * side, 159);
      ctx.lineTo(82 * side, 162);
      ctx.lineTo(20 * side, 165);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function CoinDecoration({ color, batch, stamp }: { color: string; batch: boolean; stamp: THREE.Texture }) {
  const face = useMemo(() => {
    const disk = new THREE.Shape();
    disk.absarc(0, 0, .182, 0, Math.PI * 2, false);
    const one = new THREE.Path();
    const x = batch ? -.071 : 0;
    const h = batch ? .079 : .091;
    // Flared foot and curved shoulder echo the lettering on the cabinet.
    one.moveTo(x-.05,-h);
    one.lineTo(x-.05,-h+.013);
    one.quadraticCurveTo(x-.018,-h+.013,x-.018,-h+.029);
    one.lineTo(x-.018,h-.041);
    one.lineTo(x-.051,h-.049);
    one.lineTo(x-.051,h-.034);
    one.lineTo(x+.006,h);
    one.lineTo(x+.018,h);
    one.lineTo(x+.018,-h+.029);
    one.quadraticCurveTo(x+.018,-h+.013,x+.05,-h+.013);
    one.lineTo(x+.05,-h);
    one.closePath();
    disk.holes.push(one);
    const shapes = [disk];
    if (batch) {
      const zero = new THREE.Path();
      zero.absellipse(.056, 0, .062, .081, 0, 2 * Math.PI, true, 0);
      disk.holes.push(zero);
      const center = new THREE.Shape();
      center.absellipse(.056, 0, .029, .064, 0, 2 * Math.PI, false, 0);
      shapes.push(center);
    }
    return shapes;
  }, [batch]);
  return <group position={[0,(settings.thickness-.055)/2,0]}>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,.037,0]}>
      <planeGeometry args={[.36,.36]} />
      <meshBasicMaterial map={stamp} transparent depthWrite={false} />
    </mesh>
    <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.032, 0]}>
      <torusGeometry args={[.19,.003,10,128]} />
      <meshStandardMaterial color={color} metalness={.72} roughness={.27} />
    </mesh>
    <mesh position={[0,.028,0]} rotation={[-Math.PI/2,0,0]}>
      <circleGeometry args={[.181,96]} />
      <meshStandardMaterial color={batch ? "#95511c" : "#405973"} metalness={.36} roughness={.36} />
    </mesh>
    <mesh position={[0,.029,0]} rotation={[-Math.PI/2,0,0]}>
      <extrudeGeometry args={[face, {depth:.005,bevelSize:.004,bevelThickness:.002,bevelSegments:4,curveSegments:48}]} />
      <meshPhysicalMaterial color={color} metalness={.48} roughness={.2} clearcoat={.85} clearcoatRoughness={.13}
        onBeforeCompile={shader=>{
          shader.vertexShader="varying vec2 facePos;\n"+shader.vertexShader.replace("#include <begin_vertex>", `
            #include <begin_vertex>
            facePos=position.xy/.182;
          `);
          shader.fragmentShader="varying vec2 facePos;\n"+shader.fragmentShader.replace("#include <opaque_fragment>", `
            vec3 ray=reflect(-normalize(vViewPosition),normal);
            float sweep=dot(facePos,vec2(.42,.91))-.4+ray.x*.7;
            float gloss=exp(-sweep*sweep*5.)+.36*exp(-sweep*sweep*95.);
            float satin=.018*sin(length(facePos)*420.);
            outgoingLight+=diffuseColor.rgb*(.12+satin)+vec3(.39,.38,.34)*gloss*max(normal.z,0.);
            outgoingLight*=1.+.78*normal.y;
            #include <opaque_fragment>
          `);
        }}/>
    </mesh>
  </group>;
}

function Coin({ scene, onDone }: { scene: SceneState; onDone: () => void }) {
  const batch = (scene.mode === "flight" ? scene.flight.count : scene.count) === 10;
  const trim = batch ? "#edb65b" : "#c1d2dd";
  const stamp = useMemo(() => mintStamp(batch), [batch]);
  useEffect(() => () => stamp.dispose(), [stamp]);
  const ref = useRef<THREE.Mesh>(null);
  const occluder = useRef<THREE.Mesh>(null);
  const activeFlight = useRef<Flight | null>(null);
  const started = useRef(0);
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
      const tilt = Math.atan2(activeCamera.position.y-center.y,activeCamera.position.z-center.z);
      ref.current.rotation.set(Math.PI / 2 - tilt + .105 + spin * 4 * Math.PI, spin * 2 * Math.PI, -.115);
      ref.current.scale.setScalar(center.distanceTo(edge) / settings.radius);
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
    const rise = Math.min(t / riseEnd, 1);
    const y = t < riseEnd
      ? peakY + (startY - peakY) * (1 - rise) ** 3.6
      : t < contact
        ? peakY + (contactY - peakY) * descent ** 2.6
        : contactY + diameter * 1.15 * insertion;
    // Constant physical diameter. Solve the terminal camera distance from the slit width.
    const eye = camera.current.position.z;
    const endDistance = (eye - .12) * start.width / diameter;
    const depth = eye - THREE.MathUtils.lerp(eye - .12, endDistance, THREE.MathUtils.smoothstep(travel, 0, 1) ** 1.5);
    ref.current.position.copy(world(new DOMRect(x, y, 0, 0), depth));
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
      onBeforeCompile={shader => {
        // A soft strip reflection across the polished face, following the viewing angle.
        shader.vertexShader = "varying vec2 polishUV;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
          #include <begin_vertex>
          polishUV = uv - .5;
        `);
        shader.fragmentShader = "varying vec2 polishUV;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", `
          vec3 reflected = reflect(-normalize(vViewPosition), normal);
          float stripe = dot(polishUV, vec2(.8, -.6)) + .17 + reflected.x * .32;
          outgoingLight += vec3(.48,.46,.42) * exp(-stripe * stripe * 95.);
          if(abs(normal.y)<.99 && abs(normal.z)<.58)
            outgoingLight *= .79+.21*cos(polishUV.x*628.31853);
          #include <opaque_fragment>
        `);
      }}
      color={trim}
      metalness={.46}
      roughness={.19}
      clearcoat={.9}
      clearcoatRoughness={.12}
      emissive={trim}
      emissiveIntensity={.12}
    />
    <mesh rotation={[Math.PI/2,0,0]} position={[0,settings.thickness/2-.0015,0]}>
      <torusGeometry args={[.213,.007,12,128]} />
      <meshStandardMaterial color={trim} metalness={.52} roughness={.23} />
    </mesh>
    <CoinDecoration color={trim} batch={batch} stamp={stamp} />
    <group rotation={[Math.PI, 0, 0]}>
      <CoinDecoration color={trim} batch={batch} stamp={stamp} />
    </group>
  </mesh>
  <mesh ref={occluder} visible={false} renderOrder={-10}>
    <planeGeometry args={[1, 1]} />
    <meshBasicMaterial colorWrite={false} depthWrite depthTest />
  </mesh></>;
}

class CoinCanvasBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFailure();
  }

  retry = () => {
    if (this.state.failed) this.setState({ failed: false });
  };

  componentDidMount() {
    window.addEventListener("focus", this.retry);
  }

  componentWillUnmount() {
    window.removeEventListener("focus", this.retry);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function CoinFlightScene({ softFinish = false }: { softFinish?: boolean } = {}) {
  const [scene, setScene] = useState<SceneState | null>(null);
  const [ready, setReady] = useState(false);
  const contextEvents = useRef<AbortController | null>(null);
  useEffect(() => () => contextEvents.current?.abort(), []);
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
    <CoinCanvasBoundary onFailure={() => setReady(false)}>
    <Canvas style={{ pointerEvents: "none" }} camera={{ position: [0, 0, 7], fov: 35 }} dpr={[1, 2]}
      gl={{ alpha: true, antialias: true, powerPreference: "default" }}
      onCreated={({ gl }) => {
        renderMachine(gl);
        contextEvents.current?.abort();
        const events = new AbortController();
        contextEvents.current = events;
        gl.domElement.addEventListener("webglcontextlost", () => setReady(false), { signal: events.signal });
        gl.domElement.addEventListener("webglcontextrestored", () => setReady(true), { signal: events.signal });
        setReady(!gl.getContext().isContextLost());
      }}>
      <ambientLight intensity={1.4} />
      <directionalLight position={[-3, 4, 5]} intensity={softFinish ? 3.4 : 4} color="#fafcff" />
      <pointLight position={[0, 1, 3]} intensity={softFinish ? 2.2 : 3} color="#edf4ff" />
      {scene && <Coin scene={scene} onDone={done} />}
    </Canvas>
    </CoinCanvasBoundary>
  </div>;
}
