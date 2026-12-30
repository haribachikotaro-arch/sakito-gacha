const size = 192;
const skins = new Map<string, HTMLCanvasElement>();
const urls = new Map<string, string>();
const openShells = new Map<string, [string, string]>();

export function cacheOpenShell(color: string, top: string, bottom: string) {
  openShells.set(color, [top, bottom]);
}

export function cacheRenderedCapsule(color: string, image: HTMLCanvasElement) {
  skins.set(color, image);
  urls.delete(color);
}

export function capsuleSkin(color: string) {
  const cached = skins.get(color);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const tint = ctx.getImageData(0, 0, 1, 1).data;
  const lid = [255, 241, 217];
  const image = ctx.createImageData(size, size);
  const radius = size / 2 - 1;

  // Project the front surface of a unit sphere and light it using its surface normal.
  for (let row = 0; row < size; row++) {
    const y = (row + .5 - size / 2) / radius;
    const material = y < 0 ? lid : tint;
    for (let col = 0; col < size; col++) {
      const x = (col + .5 - size / 2) / radius;
      const distance = Math.hypot(x, y);
      const edge = Math.min(1, (1 - distance) * radius + .5);
      if (edge <= 0) continue;

      const z = Math.sqrt(Math.max(0, 1 - distance * distance));
      const diffuse = Math.max(0, -.43 * x - .51 * y + .74 * z);
      const highlight = -.33 * x - .44 * y + .835 * z;
      const reflection = 28 * diffuse ** 5 + 95 * Math.max(0, (highlight - .976) / .024);
      const seam = Math.abs(y) < .014 ? .68 : 1;
      const light = (distance > .983 ? .62 : .733 + .25 * diffuse) * seam;
      const offset = (row * size + col) * 4;
      for (let channel = 0; channel < 3; channel++) {
        image.data[offset + channel] = material[channel] * light + reflection * seam;
      }
      image.data[offset + 3] = 255 * edge;
    }
  }

  ctx.putImageData(image, 0, 0);
  skins.set(color, canvas);
  return canvas;
}

export function setCapsulePaint(element: HTMLElement, color: string) {
  const halves = openShells.get(color);
  if (halves && element.classList.contains("hero-capsule")) {
    element.style.setProperty("--open-top", `url("${halves[0]}")`);
    element.style.setProperty("--open-bottom", `url("${halves[1]}")`);
    element.classList.add("hollow");
  }
  let url = urls.get(color);
  if (!url) {
    url = capsuleSkin(color).toDataURL();
    urls.set(color, url);
  }
  element.style.setProperty("--capsule-skin", `url("${url}")`);
}

// Orthographic projection of a rotating sphere. The visible equator is a
// half ellipse whose depth and facing follow the forward roll angle.
export function rollingShell(element: HTMLElement, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 112;
  canvas.className = "rolling-sphere";
  const ctx = canvas.getContext("2d")!;
  ctx.translate(56, 56);
  const shade = ctx.createRadialGradient(-21,-27,4,-9,-12,68);
  shade.addColorStop(0,"#fff5dc73");
  shade.addColorStop(.47,"#fff1d813");
  shade.addColorStop(.87,"#38254f35");
  shade.addColorStop(1,"#3224484a");
  element.append(canvas);
  return {
    draw(angle: number, tilt: number) {
      ctx.clearRect(-56, -56, 112, 112);
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 54, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = color;
      ctx.fillRect(-56, -56, 112, 112);
      ctx.save();
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.arc(0, 0, 55, Math.PI, 0, Math.cos(angle) < 0);
      ctx.ellipse(0, 0, 55, 55 * Math.abs(Math.sin(angle)), 0, 0, Math.PI, Math.sin(angle) < 0);
      ctx.fillStyle = "#fff2d9";
      ctx.fill();
      ctx.strokeStyle = "#948374";
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = shade;
      ctx.fillRect(-56,-56,112,112);
      ctx.beginPath();
      ctx.ellipse(-22, -28, 10, 5, -.65, 0, Math.PI * 2);
      ctx.moveTo(-31,-19);
      ctx.arc(-34,-19,3,0,Math.PI*2);
      ctx.fillStyle = "#fffef1df";
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(0, 0, 54, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(79,64,59,.49)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
    },
    remove: () => canvas.remove(),
  };
}
