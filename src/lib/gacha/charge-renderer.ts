import type { ConvergenceFrame } from "./charge-motion";

export function drawCoinEnergy(
  canvas: HTMLCanvasElement,
  coinToken: HTMLElement,
  { progress: travel, strength, opacity }: ConvergenceFrame,
  reduceMotion: boolean,
) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const maxRatio = window.innerWidth <= 600 ? 1.25 : 2;
  const ratio = Math.min(window.devicePixelRatio || 1, maxRatio);
  const bounds = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.round(bounds.width * ratio));
  const height = Math.max(1, Math.round(bounds.height * ratio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  // Follow the rendered coin itself so the convergence core cannot drift
  // when CSS transforms, responsive layout, or the WebGL projection change.
  const coinRect = coinToken.getBoundingClientRect();
  const centerX = coinRect.left + coinRect.width / 2 - bounds.left;
  const centerY = coinRect.top + coinRect.height / 2 - bounds.top;
  const radiusX = Math.max(1, coinRect.width / 2);
  const radiusY = Math.max(1, coinRect.height / 2);
  // Use one expanding ellipse for the beam tips. The viewport only clips the tails.
  const outerScale = Math.hypot(
    (Math.max(centerX, bounds.width - centerX) + 4) / radiusX,
    (Math.max(centerY, bounds.height - centerY) + 4) / radiusY,
  );
  const rimScale = 1 - 1 / Math.max(radiusX, radiusY);
  const tipScale = rimScale + (outerScale - rimScale) * (1 - travel);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, bounds.width, bounds.height);
  canvas.style.opacity = String(opacity * (.65 + .35 * strength));
  const intensity = travel ** 2 * (.62 + strength * .38);
  const haloRadius = 1.12 + travel * .12;
  context.save();
  context.translate(centerX, centerY);
  context.scale(radiusX, radiusY);
  const halo = context.createRadialGradient(0, 0, .92, 0, 0, haloRadius);
  halo.addColorStop(0, "rgba(255,240,188," + intensity * .62 + ")");
  halo.addColorStop(.55, "rgba(231,171,71," + intensity * .32 + ")");
  halo.addColorStop(1, "rgba(231,171,71,0)");
  context.fillStyle = halo;
  context.fillRect(-haloRadius, -haloRadius, haloRadius * 2, haloRadius * 2);
  context.restore();
  const maxRayCount = 114;
  const rayCount = 42 + Math.round(strength * (maxRayCount - 42));
  const gold = `255,${Math.round(192 - 34 * strength)},${Math.round(112 - 60 * strength)}`;
  for (let index = 0; index < rayCount; index += 1) {
    const angle = index * 2.399963 + Math.sin(index * 4.1) * .07;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const edgeX = dx > 0 ? bounds.width - centerX : -centerX;
    const edgeY = dy > 0 ? bounds.height - centerY : -centerY;
    const edgeDistance = Math.min(Math.abs(edgeX / dx), Math.abs(edgeY / dy));
    const contourDistance = 1 / Math.hypot(dx / radiusX, dy / radiusY);
    const distance = contourDistance * tipScale;
    const stream = index % 7 === 0;
    const medium = !stream && index % 3 === 0;
    const tailDistance = edgeDistance + 4;
    const length = tailDistance - distance;
    if (length < 1) continue;
    const headX = centerX + dx * distance, headY = centerY + dy * distance;
    const tailX = centerX + dx * tailDistance, tailY = centerY + dy * tailDistance;
    const beam = context.createLinearGradient(tailX, tailY, headX, headY);
    beam.addColorStop(0, "rgba(185,121,37,0)");
    beam.addColorStop(.30, `rgba(${gold},${.22 + strength * .35})`);
    beam.addColorStop(.78, `rgba(${gold},${.65 + strength * .31})`);
    beam.addColorStop(1, "rgba(255,252,221,1)");
    context.strokeStyle = beam;
    const width = stream ? 6.5 + strength * 2.5 : medium ? 2.4 + strength * .9 : .9 + strength * .35;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(tailX, tailY);
    context.lineTo(headX, headY);
    context.stroke();
    if (stream && !reduceMotion) {
      context.strokeStyle = "rgba(255,247,208,.62)";
      context.lineWidth = 1.15;
      context.beginPath();
      context.moveTo(tailX - dx * length * .42, tailY - dy * length * .42);
      context.lineTo(headX, headY);
      context.stroke();
      context.strokeStyle = beam;
      const lane = index % 2 ? 4 : -4;
      context.lineWidth = .8;
      context.beginPath();
      context.moveTo(tailX - dy * lane, tailY + dx * lane);
      context.lineTo(headX, headY);
      context.stroke();
      for (let spark = 0; spark < 6; spark++) {
        const fraction = ((spark + index * .31) / 6 + travel * 1.3) % 1;
        const sparkDistance = distance + (1 - fraction) * length;
        const sparkX = centerX + dx * sparkDistance;
        const sparkY = centerY + dy * sparkDistance;
        context.globalAlpha = fraction * .8;
        context.fillStyle = spark % 3 === 0 ? "#fff3ca" : "#bd8426";
        const size = spark % 3 === 0 ? 2 : 1.2;
        context.fillRect(sparkX, sparkY, size, size);
      }
      context.globalAlpha = 1;
    }
  }
}
