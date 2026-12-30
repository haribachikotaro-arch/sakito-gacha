import { rollCapsule, spillCapsules } from "./capsule-roll";
import { rollingShell, setCapsulePaint } from "./capsule-skin";
import { isPrizeKind } from "./preferences";
import { getGachaElements } from "./elements";
import { scatterPaper, stopPaper } from "./confetti";
import { writePrizeTitle } from "./catalog";
import type { SoundName } from "./audio";
import type { DrawResult, GachaState, Phase } from "./types";

type GachaElements = ReturnType<typeof getGachaElements>;
const outletLight = (progress: number) => `brightness(${.61 + .39 * progress})`;
const prizeLights: Readonly<Record<string, string>> = {
  KITランチ: "#ffd96f",
  カツ丼: "#ffc576",
  たまご丼: "#fff08c",
  カレーライス: "#edb16e",
  カツカレー: "#f29777",
  フライドチキン: "#ffb28a",
  唐揚げ: "#f2a68e",
  ハーゲンダッツ: "#e6b3e9",
};
type Keyframes = Keyframe[] | (() => Keyframe[]);
type Animate = (
  element: HTMLElement | SVGElement,
  frames: Keyframes,
  duration: number,
  run: number,
  easing?: string,
) => Promise<void>;

interface CapsuleAnimationOptions {
  ui: GachaElements;
  state: Pick<GachaState, "animations" | "run" | "skip">;
  animate: Animate;
  check: (run: number) => void;
  isDisposed: () => boolean;
  motionTime: (duration: number) => number;
  phase: (phase: Phase) => void;
  revealCenter: () => { x: number; y: number };
  reduceMotion: () => boolean;
  sound: (name: SoundName, duration?: number) => void;
  vibrate: (value: number | number[]) => void;
  wait: (duration: number, run: number) => Promise<void>;
}

export function createCapsuleAnimation({
  ui,
  state,
  animate,
  check,
  isDisposed,
  motionTime,
  phase,
  revealCenter,
  reduceMotion,
  sound,
  vibrate,
  wait,
}: CapsuleAnimationOptions) {
  const storybook = Boolean(ui.revealLayer.closest("[data-gacha-count]"));
  const seam = storybook ? ui.heroCapsule.querySelector<HTMLElement>(".capsule-seam") : null;

  async function sweepSeam(run: number, quick: boolean) {
    if (!seam) return;
    ui.heroCapsule.classList.remove("primed");
    seam.classList.add("seam-sweeping");
    try {
      await animate(seam, [
        { backgroundPosition: "-30% 50%", backgroundSize: "12% 100%", opacity: 0, transform: "scaleY(.7)" },
        { backgroundPosition: "-8% 50%", backgroundSize: "24% 100%", opacity: .75, offset: .27 },
        { backgroundPosition: "68% 50%", backgroundSize: "52% 100%", opacity: 1, transform: "scaleY(1.65)", offset: .58 },
        { backgroundPosition: "106% 50%", backgroundSize: "35% 100%", opacity: .85, offset: .82 },
        { backgroundPosition: "125% 50%", backgroundSize: "14% 100%", opacity: 0, transform: "scaleY(.65)" },
      ], quick ? 320 : 400, run, "linear");
    } finally {
      seam.classList.remove("seam-sweeping");
      for (const property of ["background-position", "background-size", "opacity", "transform"]) seam.style.removeProperty(property);
    }
  }
  function setHero(
    x: number,
    y: number,
    size: number,
    rotation = 0,
    options: { scale?: number; pitch?: number; yaw?: number; perspective?: number } = {},
  ) {
    const { scale = 1, pitch = 0, yaw = 0, perspective = 760 } = options;
    Object.assign(ui.heroCapsule.style, {
      left: x + "px",
      top: y + "px",
      width: size + "px",
      height: size + "px",
      transform: `translate(-50%,-50%) perspective(${perspective}px) rotateX(${pitch}deg) rotateY(${yaw}deg) rotateZ(${rotation}deg) scale(${scale})`,
    });
  }

  async function tremble(strength: number, duration: number, run: number, rotation: number) {
    if (state.skip) {
      await wait(0, run);
      return;
    }

    const poses = [
      [0, 0, 0], [-.6, .1, -.5], [.8, -.2, .7], [-1, .1, -1],
      [1, -.15, 1], [-.85, 0, -.8], [.6, -.1, .6], [-.3, 0, -.3], [0, 0, 0],
    ];
    const repeats = Math.max(1, Math.round(duration / 180));
    const repeatedPoses = [poses[0], ...Array.from({ length: repeats }, () => poses.slice(1)).flat()];
    await animate(ui.heroCapsule, repeatedPoses.map(([x, y, tilt], index) => ({
      offset: 1 - (1 - index / (repeatedPoses.length - 1)) ** 1.32,
      transform: `translate(-50%,-50%) translate(${x * strength}px,${y * strength}px) rotate(${rotation + tilt * strength * .65}deg)`,
    })), duration, run, "linear");
  }

  async function anticipateOpening(run: number, rotation: number) {
    const tremors = [
      { strength: 2, duration: 320, pause: 90, cue: "shakeLight" },
      { strength: 4, duration: 520, pause: 45, cue: "shake" },
      { strength: 7, duration: 420, pause: 80, cue: "shake" },
    ] as const;

    for (const { strength, duration, pause, cue } of tremors) {
      if (state.skip) break;
      sound(cue, motionTime(duration));
      vibrate(8);
      await tremble(strength, duration, run, rotation);
      if (cue === "shake" && !state.skip && !seam) ui.heroCapsule.classList.add("primed");
      await wait(pause, run);
    }
    check(run);
  }

  function hideReveal() {
    stopPaper(ui.revealLayer);
    state.animations.forEach(animation => animation.cancel());
    state.animations.clear();
    ui.revealLayer.hidden = true;
    ui.batchReveal.hidden = true;
    ui.batchReveal.classList.remove("lined-up");
    ui.batchReveal.replaceChildren();
    ui.batchArchive.hidden = true;
    ui.batchArchive.classList.remove("complete");
    ui.batchArchive.replaceChildren();
    ui.heroCapsule.hidden = false;
    ui.heroCapsule.classList.remove("quick-reveal");
    ui.revealedTicket.style.visibility = "";
    ui.revealedTicket.classList.remove("revealed-result-ticket");
    ui.revealedTicket.querySelector(".result-ticket")?.remove();
    ui.revealLayer.classList.remove("focused", "opening-flash", "batch-ejecting", "batch-opening", "batch-flash", "batch-centered");
    ui.revealLayer.style.clipPath = "";
    ui.heroCapsule.style.clipPath = "";
    ui.heroCapsule.style.filter = "";
    ui.scene.removeAttribute("aria-busy");
    ui.revealLayer.setAttribute("aria-hidden", "true");
    ui.heroCapsule.classList.remove("split", "primed", "cracked");
    ui.revealWord.classList.remove("visible");
    ui.outlet.classList.remove("is-open");
    document.body.style.overflow = "";
    ui.scene.inert = false;
  }

  async function ejectAndReveal(result: DrawResult, capsulePaint: string, run: number) {
    phase("ejecting");
    document.body.style.overflow = "hidden";
    ui.scene.inert = true;

    const frame = ui.outlet.closest(".outlet-frame");
    const trayElement = frame?.querySelector(".outlet-tray");
    const plinthElement = ui.machine.querySelector(".machine-plinth");
    const rollDirection = Math.random() < .5 ? -1 : 1;
    const rollDepth = 1.25;
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

    const geometry = () => {
      const hole = ui.outlet.getBoundingClientRect();
      const machine = ui.machine.getBoundingClientRect();
      const tray = trayElement?.getBoundingClientRect() ?? {
        left: hole.left - 3,
        right: hole.right + 3,
        top: hole.bottom + 2,
        bottom: hole.bottom + 10,
        width: hole.width + 6,
        height: 8,
      };
      const plinth = plinthElement?.getBoundingClientRect() ?? machine;
      const size = Math.max(16, Math.min(50, hole.height * .98, hole.width * .4));
      const radius = size / 2;
      const safeLeft = radius + 12;
      const safeRight = innerWidth - radius - 12;
      const floor = Math.min(
        innerHeight - radius - 18,
        Math.max(plinth.bottom + radius * .35, tray.bottom + size * .8),
      );

      return {
        hole,
        tray,
        machine,
        size,
        r: radius,
        floor,
        trayFloor: tray.top + Math.min(2, tray.height * .16),
        safeLeft,
        safeRight,
      };
    };

    type OutletGeometry = ReturnType<typeof geometry>;
    type PathPoint = (geometry: OutletGeometry) => { x: number; y: number };
    interface MoveOptions {
      duration?: number;
      rise?: (geometry: OutletGeometry) => number;
      ballistic?: boolean;
      fromScale?: number;
      mask?: boolean;
      emerge?: boolean;
      easing?: string;
    }

    const pose = (x: number, y: number, size: number, rotation: number, extra: Keyframe = {}): Keyframe => ({
      left: x + "px",
      top: y + "px",
      width: size + "px",
      height: size + "px",
      opacity: 1,
      transform: `translate(-50%,-50%) rotate(${rotation}deg)`,
      ...extra,
    });

    const maskOpening = (g: OutletGeometry) => {
      const cut = (value: number) => Math.round(value * 10) / 10;
      const front = g.tray.top + g.tray.height * .42;
      ui.revealLayer.style.clipPath = `path("M ${cut(g.hole.left + 1)} ${cut(g.hole.top + g.hole.height * .18)} H ${cut(g.hole.right - 1)} V ${cut(g.hole.bottom - 1)} H ${cut(g.hole.left + 1)} Z M 0 ${cut(front)} H ${innerWidth} V ${innerHeight} H 0 Z")`;
    };

    // Recompute screen-space waypoints during resize so the capsule remains aligned with the machine.
    let point: PathPoint = g => ({
      x: g.hole.left + g.hole.width * .5,
      y: g.hole.bottom - g.r - g.hole.height * .15,
    });
    let rotation = Math.random() * 40 - 20;

    const parabola = (dy: number, rise: number) =>
      dy + 2 * rise + 2 * Math.sqrt(Math.max(0, rise * (rise + dy)));

    async function moveTo(nextPoint: PathPoint, options: MoveOptions = {}) {
      const fromPoint = point;
      const startRotation = rotation;
      const first = geometry();
      const from = fromPoint(first);
      const to = nextPoint(first);
      const rise = options.rise?.(first) ?? 0;
      const curve = options.ballistic ? parabola(to.y - from.y, rise) : 0;
      const duration = options.duration ?? Math.max(120, Math.round(Math.sqrt(Math.max(1, 2 * curve) / 2100) * 1000));
      let endRotation = startRotation;

      await animate(ui.heroCapsule, () => {
        const g = geometry();
        const from = fromPoint(g);
        const to = nextPoint(g);
        if (options.mask) maskOpening(g);
        const rise = options.rise?.(g) ?? 0;
        const curve = options.ballistic ? parabola(to.y - from.y, rise) : 0;
        endRotation = startRotation + (to.x - from.x) / g.r * 180 / Math.PI;
        const count = options.ballistic ? 24 : 12;

        return Array.from({ length: count + 1 }, (_, index) => {
          const progress = index / count;
          const x = from.x + (to.x - from.x) * progress;
          const y = from.y + (to.y - from.y) * progress - curve * progress * (1 - progress);
          const scale = (options.fromScale ?? 1) + (1 - (options.fromScale ?? 1)) * progress;
          const filter = options.emerge ? outletLight(progress) : ui.heroCapsule.style.filter;
          return pose(
            x,
            Math.min(y, innerHeight - g.size / 2 - 18),
            g.size * scale,
            startRotation + (endRotation - startRotation) * progress,
            { offset: progress, filter },
          );
        });
      }, duration, run, options.easing ?? "linear");

      point = nextPoint;
      rotation = endRotation;
    }

    let g = geometry();
    let p = point(g);
    setCapsulePaint(ui.heroCapsule, capsulePaint);
    ui.heroCapsule.classList.remove("split", "primed");
    Object.assign(ui.heroCapsule.style, { opacity: "1", filter: outletLight(0), clipPath: "none" });
    ui.revealLayer.classList.remove("focused");
    ui.revealLayer.hidden = false;
    ui.revealLayer.setAttribute("aria-hidden", "false");
    ui.revealWord.classList.remove("visible");
    maskOpening(g);
    setHero(p.x, p.y, g.size * .72, rotation);
    if (state.skip) return;

    ui.outlet.classList.add("is-open");
    sound("eject");
    await moveTo(g => ({ x: g.hole.left + g.hole.width * .5, y: g.hole.bottom - g.r - 2 }), {
      duration: 110,
      fromScale: .72,
      mask: true,
      easing: "ease-out",
    });
    if (state.skip) return;
    ui.revealLayer.style.clipPath = "none";

    vibrate([15, 35, 12]);
    await moveTo(g => ({
      x: clamp(
        g.hole.left + g.hole.width * .5 + rollDirection * g.size * .12,
        g.tray.left + g.r,
        g.tray.right - g.r,
      ),
      y: g.trayFloor - g.r,
    }), { duration: 190, ballistic: true, emerge: true, rise: g => Math.min(8, g.size * .2) });
    if (state.skip) return;
    sound("tray");
    vibrate(7);

    g = geometry();
    const sphere = rollingShell(ui.heroCapsule, capsulePaint);
    const startTilt = rotation * Math.PI / 180;
    const startX = point(g).x;
    const rolled = await rollCapsule({
      start: point(g),
      surface: g,
      direction: rollDirection,
      depth: rollDepth,
      isActive: () => !state.skip && run === state.run && !isDisposed(),
      onImpact: () => sound("impact"),
      onContact: () => vibrate(4),
      onFrame: ({ x, y, angle, scale, elapsed }) => {
        const progress = Math.min(1, elapsed / 1650);
        const travel = progress * progress * (3 - 2 * progress);
        const lateral = x - startX - (innerWidth / 2 - startX) * travel;
        sphere.draw(travel * Math.PI * 2, startTilt + angle + lateral / g.r);
        setHero(x, y, g.size * scale);
      },
    });
    sphere.remove();
    const restingSize = g.size * (1 + rollDepth * .42);
    point = () => ({ x: rolled.x, y: rolled.y });
    rotation += rolled.angle * 180 / Math.PI;
    await wait(80, run);
    if (state.skip) return;

    phase("reveal");
    ui.revealLayer.style.clipPath = "none";
    ui.heroCapsule.style.clipPath = "none";
    if (!storybook) ui.revealLayer.classList.add("focused");
    ui.scene.setAttribute("aria-busy", "true");
    const restingPoint = point;
    const restingRotation = ((rotation % 360) + 360) % 360;
    // A vertical seam lets the two halves separate sideways in screen space.
    const openingRotation = 90 + Math.round((restingRotation - 90) / 360) * 360;
    g = geometry();
    p = restingPoint(g);
    setHero(p.x, p.y, restingSize, restingRotation);

    if (reduceMotion()) {
      const center = revealCenter();
      setHero(center.x, center.y, Math.min(190, innerWidth * .4), 0);
    } else await animate(ui.heroCapsule, () => {
      const g = geometry();
      const p = restingPoint(g);
      const target = revealCenter();
      const size = Math.min(190, innerWidth * .4);
      return [
        pose(p.x, p.y, restingSize, restingRotation),

        pose(target.x + 8, target.y - 18, size * 1.08, restingRotation + 22, { offset: .78 }),
        pose(target.x, target.y, size, openingRotation),
      ];
    }, 500, run);
    if (state.skip) return;

    await openCapsule(result, openingRotation, run);
  }

  async function openCapsule(result: DrawResult, openingRotation: number, run: number, quick = false) {
    const gold = result.type === "gold";
    const prize = isPrizeKind(result.type);
    ui.heroCapsule.dataset.outcome = result.type;
    if (storybook) {
      const light = prize ? prizeLights[result.title] ?? (result.title.startsWith("ドリンク") ? "#93dfda" : "#abc6ff") : "#dce7e3";
      ui.revealLayer.style.setProperty("--opening-light", light);
    }
    const reduced = reduceMotion();
    if (storybook && !reduced) ui.revealLayer.classList.add(quick ? "batch-centered" : "focused");
    if (quick && !reduced) {
      sound("shakeLight", 180);
      await tremble(5, 180, run, openingRotation);
    } else if (!reduced) {
      vibrate(gold ? [22, 35, 22] : 22);
      await anticipateOpening(run, openingRotation);
      if (state.skip) return;
    }
    if (reduced) await wait(60, run);
    if (state.skip) return;

    if (!reduced) {
      if (seam) {
        await sweepSeam(run, quick);
      }
      if (state.skip) return;
      ui.heroCapsule.classList.add("cracked");
      await wait(quick ? 190 : 350, run);
      if (state.skip) return;
      if (!quick) ui.revealLayer.classList.add("opening-flash");
    }
    const prizeCue = quick ? "open" : "win";
    sound(gold ? "rare" : prize ? prizeCue : result.type === "none" ? "point" : "miss");
    vibrate(gold ? 32 : 16);
    if (!reduced && !quick) await wait(1000, run);
    if (state.skip) return;
    if (prize || quick) {
      ui.revealedTicket.dataset.outcome = result.type;
      ui.revealedTicket.style.setProperty("--ticket-angle", `${reduced ? 0 : -openingRotation}deg`);
      if (quick) {
        writePrizeTitle(ui.revealName, result.title);
        ui.revealStore.textContent = prize ? `利用場所： ${result.store}` : result.store;
      } else {
        const ticket = ui.resultTicket.cloneNode(true) as HTMLElement;
        ticket.removeAttribute("id");
        ticket.querySelectorAll("[id]").forEach(element => element.removeAttribute("id"));
        ticket.hidden = false;
        ui.revealedTicket.classList.add("revealed-result-ticket");
        ui.revealedTicket.append(ticket);
      }
    }
    if (quick && !reduced) ui.revealLayer.classList.add("batch-flash");
    ui.heroCapsule.classList.add("split");
    if (storybook && prize && !reduced) scatterPaper(ui.revealLayer, quick ? 24 : 92, quick);
    if (!reduced) await wait(quick ? (storybook ? 560 : 285) : prize ? (storybook ? 2650 : 2200) : 420, run);
    ui.revealLayer.classList.remove("batch-flash", "batch-centered");
  }

  async function ejectBatch(results: DrawResult[], paints: string[], run: number) {
    phase("ejecting");
    ui.scene.inert = true;
    document.body.style.overflow = "hidden";
    ui.heroCapsule.hidden = true;
    ui.revealLayer.hidden = false;
    const outlet = ui.outlet.getBoundingClientRect();
    ui.revealLayer.style.setProperty("--outlet-x", `${outlet.left + outlet.width / 2}px`);
    ui.revealLayer.style.setProperty("--outlet-y", `${outlet.bottom}px`);
    ui.revealLayer.classList.add("batch-ejecting");
    ui.batchReveal.hidden = false;
    const capsules = paints.map(paint => {
      const capsule = document.createElement("div");
      capsule.className = "batch-capsule";
      setCapsulePaint(capsule, paint);
      const top = document.createElement("span");
      top.className = "shell shell-top";
      const bottom = document.createElement("span");
      bottom.className = "shell shell-bottom";
      capsule.append(top, bottom);
      ui.batchReveal.append(capsule);
      return capsule;
    });
    ui.outlet.classList.add("is-open");
    sound("eject");
    const plinth = ui.machine.querySelector(".machine-plinth")?.getBoundingClientRect();
    const radius = Math.max(10, Math.min(28, outlet.width * .22, innerWidth / 17));
    const floor = Math.min(innerHeight - 24, Math.max(outlet.bottom + radius * 3, (plinth?.bottom ?? outlet.bottom) + 94));
    const mouth = { x: outlet.left + outlet.width / 2, y: Math.min(outlet.bottom + radius * .25, floor - radius * 2.4) };
    ui.batchReveal.style.setProperty("--spill-size", `${radius * 2}px`);
    const spheres = capsules.map((capsule, i) => rollingShell(capsule, paints[i]));
    await spillCapsules({
      count: capsules.length,
      mouth,
      floor,
      radius,
      width: innerWidth,
      isActive: () => !state.skip && run === state.run && !isDisposed(),
      onFrame: (index, body) => {
        const capsule = capsules[index];
        const exposed = Math.max(0, Math.min(1, (body.position.y - mouth.y + radius * .4) / radius));
        spheres[index].draw((body.position.y - mouth.y) / radius, body.angle);
        capsule.style.transform = `translate3d(${body.position.x - radius}px,${body.position.y - radius}px,0)`;
        capsule.style.opacity = String(.48 + .52 * exposed);
        capsule.style.clipPath = `inset(${(1 - exposed) * 60}% 0 0)`;
      },
      onImpact: () => sound("impact"),
    });
    check(run);
    if (state.skip) return;
    ui.outlet.classList.remove("is-open");
    await wait(120, run);
    if (state.skip) return;
    phase("reveal");
    ui.revealLayer.classList.remove("batch-ejecting");
    ui.revealLayer.classList.add("batch-opening");
    const resting = capsules.map(capsule => {
      const rect = capsule.getBoundingClientRect();
      const rotation = new DOMMatrixReadOnly(getComputedStyle(capsule).transform);
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        size: capsule.offsetWidth,
        angle: Math.atan2(rotation.b, rotation.a),
      };
    });
    spheres.forEach(sphere => sphere.remove());
    ui.batchReveal.classList.add("lined-up");
    for (const capsule of capsules) {
      capsule.style.transform = "";
      capsule.style.clipPath = "";
      capsule.style.opacity = "";
    }
    const slots = capsules.map(capsule => capsule.getBoundingClientRect());
    await Promise.all(capsules.map((capsule, index) => {
      const start = resting[index];
      const slot = slots[index];
      return animate(capsule, [
        {
          transform: `translate(${start.x - slot.left - slot.width / 2}px, ${start.y - slot.top - slot.height / 2}px) rotate(${start.angle}rad) scale(${start.size / slot.width})`,
        },
        { transform: "translate(0, 0) rotate(0rad) scale(1)" },
      ], 420, run);
    }));
    await wait(360, run);
    if (state.skip) return;

    ui.batchArchive.hidden = false;
    ui.heroCapsule.classList.add("quick-reveal");
    for (const [index, capsule] of capsules.entries()) {
      if (state.skip) return;
      const start = capsule.getBoundingClientRect();
      const center = revealCenter();
      const size = Math.min(190, innerWidth * .4);
      capsule.style.visibility = "hidden";
      ui.heroCapsule.hidden = false;
      ui.heroCapsule.classList.remove("cracked", "split");
      setCapsulePaint(ui.heroCapsule, paints[index]);
      ui.revealedTicket.style.visibility = "";
      await animate(ui.heroCapsule, [
        { left: `${start.left + start.width / 2}px`, top: `${start.top + start.height / 2}px`, width: `${start.width}px`, height: `${start.height}px`, transform: "translate(-50%, -50%) rotate(90deg)" },
        { left: `${center.x}px`, top: `${center.y}px`, width: `${size}px`, height: `${size}px`, transform: "translate(-50%, -50%) rotate(90deg)" },
      ], 230, run);
      if (state.skip) return;
      await openCapsule(results[index], 90, run, true);
      if (state.skip) return;

      const from = ui.revealedTicket.getBoundingClientRect();
      const ticket = ui.revealedTicket.cloneNode(true) as HTMLElement;
      ticket.removeAttribute("id");
      ticket.querySelectorAll("[id]").forEach(element => element.removeAttribute("id"));
      ui.batchArchive.append(ticket);
      ui.revealedTicket.style.visibility = "hidden";
      const to = ticket.getBoundingClientRect();
      await animate(ticket, [
        { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` },
        { transform: "none" },
      ], 255, run);
      ui.heroCapsule.hidden = true;
    }
    ui.batchArchive.classList.add("complete");
    await wait(storybook && results.some(result => isPrizeKind(result.type)) ? 1450 : 650, run);
  }

  return { ejectAndReveal, ejectBatch, hideReveal };
}
