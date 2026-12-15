const skins = new Map<string, HTMLCanvasElement>();

export function capsuleSkin(color: string) {
  const cached = skins.get(color);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(canvas.width, canvas.height);
  ctx.beginPath();
  ctx.arc(.5, .5, .492, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);

  const lid = ctx.createRadialGradient(.35, .22, 0, .44, .32, .67);
  lid.addColorStop(0, "#f7f1dfde");
  lid.addColorStop(.56, "#eee9d5ab");
  lid.addColorStop(1, "#cfc6ae56");
  ctx.fillStyle = lid;
  ctx.fillRect(0, 0, 1, .5);

  const light = ctx.createRadialGradient(.28, .18, 0, .28, .18, .53);
  light.addColorStop(0, "#fffbedca");
  light.addColorStop(.55, "#fff7e431");
  light.addColorStop(1, "transparent");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 1, 1);

  const shade = ctx.createRadialGradient(.44, .36, .24, .44, .36, .65);
  shade.addColorStop(0, "transparent");
  shade.addColorStop(.55, "#25202419");
  shade.addColorStop(1, "#252024a3");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 1, 1);

  ctx.strokeStyle = "#292528b0";
  ctx.lineWidth = .017;
  ctx.stroke();
  skins.set(color, canvas);
  return canvas;
}

export function setCapsulePaint(element: HTMLElement, color: string) {
  element.style.setProperty("--capsule-skin", `url("${capsuleSkin(color).toDataURL()}")`);
}
