const paperColors = ["#23b89e", "#f2bd3e", "#ed635e", "#5888d5", "#fff7e3"];
const showers = new WeakMap<HTMLElement, Shower>();

interface Paper {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  angle: number;
  spin: number;
  phase: number;
  flutter: number;
  weight: number;
  release: number;
  color: string;
}

interface Shower {
  canvas: HTMLCanvasElement;
  behind: HTMLCanvasElement;
  papers: Paper[];
  stop: () => void;
}

export function stopPaper(layer: HTMLElement) {
  showers.get(layer)?.stop();
}

export function movePaper(from: HTMLElement, to: HTMLElement) {
  const shower = showers.get(from);
  if (!shower) return;
  showers.delete(from);
  showers.set(to, shower);
  to.append(shower.behind, shower.canvas);
}

export function scatterPaper(layer: HTMLElement, count: number, cascading = false) {
  let shower = showers.get(layer);
  if (!shower) {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return;
    canvas.className = "gacha-confetti";
    canvas.setAttribute("aria-hidden", "true");
    const behind = canvas.cloneNode() as HTMLCanvasElement;
    behind.style.zIndex = "0";
    const back = behind.getContext("2d");
    if (!back) return;
    layer.prepend(behind);
    layer.append(canvas);

    const papers: Paper[] = [];
    let frame = 0;
    let previous = performance.now();
    let width = 0;
    let height = 0;
    const stop = () => {
      cancelAnimationFrame(frame);
      const owner = canvas.parentElement;
      if (owner) showers.delete(owner);
      canvas.remove();
      behind.remove();
    };

    function update(now: number) {
      if (!canvas.isConnected || !papers.length) return stop();
      const dt = Math.min((now - previous) / 1000, .033);
      previous = now;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      if (width !== innerWidth || height !== innerHeight) {
        width = innerWidth;
        height = innerHeight;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        behind.width = width;
        behind.height = height;
      }
      context!.setTransform(dpr, 0, 0, dpr, 0, 0);
      context!.clearRect(0, 0, width, height);
      back!.clearRect(0, 0, width, height);
      back!.save();
      // A modal is in the browser's top layer. Exclude its opaque panel on ascent.
      const dialog = canvas.closest("dialog");
      if (dialog && papers.some(p => p.vy < 0)) {
        const rect = dialog.getBoundingClientRect();
        back!.beginPath();
        back!.rect(0, 0, width, height);
        back!.rect(rect.left, rect.top, rect.width, rect.height);
        back!.clip("evenodd");
      }

      for (let index = papers.length - 1; index >= 0; index--) {
        const paper = papers[index];
        if (now < paper.release) continue;
        const age = (now - paper.release) / 1000;
        const gust = Math.sin(age * paper.flutter + paper.phase);
        const swing = age * (4.8 + paper.spin*.5) + paper.phase + .68 * gust;
        const rising = paper.vy < 0;
        const wind = Math.sin(swing)*580 + Math.sin(now/370)*118 + gust*275;
        const drag = rising ? 2.7 : (2.2 + Math.abs(Math.sin(swing))*3.6) / paper.weight;
        paper.vx += (wind - paper.vx * 2.65) * dt;
        paper.vy += (height * (rising ? 1.85 : .92) - paper.vy * drag) * dt;
        paper.x += paper.vx * dt;
        paper.y += paper.vy * dt;
        paper.angle += (paper.spin + Math.cos(swing) * (rising ? 10 : 4) + gust*3) * dt;

        if (paper.y > height + paper.width) {
          papers.splice(index, 1);
          continue;
        }

        const pen = rising ? back! : context!;
        pen.save();
        pen.translate(paper.x, paper.y);
        pen.rotate(paper.angle);
        const fold = Math.cos(swing * 1.4 + age * paper.flutter * .35);
        pen.scale(.23 + Math.abs(fold) * .77, 1);
        pen.globalAlpha = fold < 0 ? .78 : 1;
        pen.fillStyle = paper.color;
        pen.fillRect(-paper.width / 2, -paper.height / 2, paper.width, paper.height);
        pen.restore();
      }
      back!.restore();
      frame = requestAnimationFrame(update);
    }

    shower = { canvas, behind, papers, stop };
    showers.set(layer, shower);
    frame = requestAnimationFrame(update);
  }

  const now = performance.now();
  const size = innerWidth < 600 ? 10 : 13;
  for (let index = 0; index < count; index++) {
    const width = size + Math.random() * 10;
    shower.papers.push({
      x: innerWidth/2 + (Math.random()-.5)*24,
      y: innerHeight,
      vx: ((index + Math.random()) / count - .5) * innerWidth * 2.85,
      vy: -innerHeight * (3.25 + Math.random()*1.5),
      width,
      height: width * (.55 + Math.random() * .55),
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - .5) * 5,
      phase: Math.random() * Math.PI * 2,
      flutter: 2.3 + Math.random() * 6,
      weight: .66 + Math.random() * .78,
      release: now + Math.random() * (cascading ? 65 : 115),
      color: paperColors[index % paperColors.length],
    });
  }
}
