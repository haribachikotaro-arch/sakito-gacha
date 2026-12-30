import * as THREE from "three";
import { capsulePaint } from "./capsule-paint";
import { COLORS } from "./capsule-pile";
import { capsulePalette } from "./catalog";
import { cacheRenderedCapsule, cacheOpenShell } from "./capsule-skin";

// A single offscreen pass on the coin renderer. Physics reuses the projected meshes.
export function renderMachine(gl: THREE.WebGLRenderer) {
  const machine = document.querySelector<HTMLElement>("#gacha-root .machine");
  if (!machine || machine.dataset.rendered) return;
  const colors = [...new Set([...COLORS.map(c => c.value), ...Object.values(capsulePalette)])];
  const tile = 192;
  const width = tile * 6;
  const shellSize = 256;
  const shellPosition = (i: number) => ({
    x: i % 4 * shellSize, y: Math.floor(i / 4) * shellSize,
  });
  const height = Math.ceil(colors.length / 6) * tile + shellPosition(colors.length + 1).y + shellSize;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, width, height, 0, 1, 2000);
  camera.position.z = 1000;
  const sun = new THREE.DirectionalLight(0xfff9ec, 2);
  sun.position.set(-4, 7, 6);
  scene.add(sun, new THREE.AmbientLight(0xffffff, 1.65));
  const lid = new THREE.SphereGeometry(94, 72, 28, 0, Math.PI * 2, 0, Math.PI / 2);
  const base = new THREE.SphereGeometry(94, 72, 28, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const rim = new THREE.TorusGeometry(93, 1.15, 8, 96);
  const edge = new THREE.MeshBasicMaterial({ color: "#948374" });
  const lip = new THREE.RingGeometry(91.6, 94, 144);
  lip.rotateX(Math.PI / 2);
  const bead = new THREE.TorusGeometry(92.8,1.25,10,144);
  bead.rotateX(Math.PI/2);
  function openShell(index: number, color: string, upper: boolean) {
    const geometry = upper ? lid : base;
    const lining = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color).multiplyScalar(.78), side: THREE.BackSide, roughness: .46,
    });
    const inside = new THREE.Mesh(geometry, lining);
    inside.scale.setScalar(91.6 / 94);
    const cut = new THREE.MeshStandardMaterial({
      color:new THREE.Color(color).lerp(new THREE.Color(0xffffff),.29),
      roughness:.26,side:THREE.DoubleSide
    });
    const half = new THREE.Group();
    half.add(new THREE.Mesh(geometry, capsulePaint(color)), inside, new THREE.Mesh(lip, cut),new THREE.Mesh(bead,cut));
    half.rotation.x = upper ? -.62 : .62;
    half.scale.setScalar(shellSize / tile);
    const { x, y } = shellPosition(index);
    half.position.set(x + shellSize / 2, y + shellSize / 2, 0);
    scene.add(half);
  }
  openShell(0, "#fff2d9", true);
  colors.forEach((color, index) => {
    const cream = capsulePaint("#"+new THREE.Color("#fff4e3").lerp(new THREE.Color(color),.12).getHexString());
    openShell(index + 1, color, false);
    const capsule = new THREE.Group();
    const ring = new THREE.Mesh(rim, edge);
    ring.rotation.x = Math.PI / 2;
    capsule.add(new THREE.Mesh(lid, cream), new THREE.Mesh(base, capsulePaint(color)), ring);
    capsule.position.set(index % 6 * tile + 96, height - Math.floor(index / 6) * tile - 96, 0);
    scene.add(capsule);
  });

  const target = new THREE.WebGLRenderTarget(width, height);
  target.samples = 2;
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const previous = gl.getRenderTarget();
  const pixels = new Uint8Array(width * height * 4);
  try {
    gl.setRenderTarget(target);
    gl.render(scene, camera);
    gl.readRenderTargetPixels(target, 0, 0, width, height, pixels);
  } finally {
    gl.setRenderTarget(previous);
    target.dispose();
    scene.traverse(obj => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        obj.material.dispose();
      }
    });
  }
  const crop = (x: number, y: number, w: number, h: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    const image = ctx.createImageData(w, h);
    for (let row = 0; row < h; row++) {
      const start = ((y + h - row - 1) * width + x) * 4;
      image.data.set(pixels.subarray(start, start + w * 4), row * w * 4);
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  };
  const shellImage = (index: number) => {
    const { x, y } = shellPosition(index);
    return crop(x, y, shellSize, shellSize).toDataURL();
  };
  const upperImage = shellImage(0);
  colors.forEach((color, i) => {
    cacheOpenShell(color, upperImage, shellImage(i + 1));
    const canvas = crop(i % 6 * tile, height - (Math.floor(i / 6) + 1) * tile, tile, tile);
    const ctx = canvas.getContext("2d")!;
    ctx.strokeStyle = "rgba(79, 64, 59, .49)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(96, 96, 93, 0, Math.PI * 2);
    ctx.stroke();
    cacheRenderedCapsule(color, canvas);
  });
  machine.dataset.rendered = "true";
  machine.querySelector("#capsuleCanvas")?.dispatchEvent(new Event("capsules-rendered"));
}
