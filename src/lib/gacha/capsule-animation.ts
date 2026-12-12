import { rollCapsule } from "./capsule-roll";
import { getGachaElements } from "./elements";
import type { SoundName } from "./audio";
import type { DrawResult, GachaState, Phase } from "./types";

type GachaElements = ReturnType<typeof getGachaElements>;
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
      { strength: 2.5, duration: 210, pause: 110, cue: "shakeLight" },
      { strength: 5, duration: 960, pause: 500, cue: "shake" },
    ] as const;

    for (const { strength, duration, pause, cue } of tremors) {
      if (state.skip) break;
      sound(cue, motionTime(duration));
      vibrate(8);
      await tremble(strength, duration, run, rotation);
      if (cue === "shake" && !state.skip) ui.heroCapsule.classList.add("primed");
      await wait(pause, run);
    }
    check(run);
  }

  function hideReveal() {
    state.animations.forEach(animation => animation.cancel());
    state.animations.clear();
    ui.revealLayer.hidden = true;
    ui.revealLayer.classList.remove("focused", "opening-flash");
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
    const rollDirection = 0;
    const rollDepth = .92;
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
      const size = Math.max(16, Math.min(42, hole.height * .84, hole.width * .35));
      const radius = size / 2;
      const safeLeft = radius + 12;
      const safeRight = innerWidth - radius - 12;
      const floor = Math.min(
        innerHeight - radius - 18,
        Math.max(plinth.bottom + radius * .35, tray.bottom + size * .8),
      );
      const edgeX = clamp(tray.left + tray.width * .5, safeLeft, safeRight);

      return {
        hole,
        tray,
        machine,
        size,
        r: radius,
        floor,
        edgeX,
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
      dark?: boolean;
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
    let rotation = Math.random() * 360;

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
          const filter = options.dark ? `brightness(${.5 + .5 * progress})` : "brightness(1)";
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
    ui.heroCapsule.style.setProperty("--capsule", capsulePaint);
    ui.heroCapsule.classList.remove("split", "primed");
    Object.assign(ui.heroCapsule.style, { opacity: "1", filter: "brightness(.5)", clipPath: "none" });
    ui.revealLayer.classList.remove("focused");
    ui.revealLayer.hidden = false;
    ui.revealLayer.setAttribute("aria-hidden", "false");
    ui.revealWord.classList.remove("visible");
    maskOpening(g);
    setHero(p.x, p.y, g.size * .72, rotation);
    if (state.skip) return;

    ui.outlet.classList.add("is-open");
    sound("eject");
    await moveTo(g => ({ x: g.hole.left + g.hole.width * .38, y: g.hole.bottom - g.r - 2 }), {
      duration: 110,
      fromScale: .72,
      dark: true,
      mask: true,
      easing: "ease-out",
    });
    if (state.skip) return;
    ui.revealLayer.style.clipPath = "none";

    vibrate([15, 35, 12]);
    await moveTo(g => ({
      x: clamp(
        g.hole.left + g.hole.width * .5 + rollDirection * Math.min(g.tray.width * .16, g.size * .55),
        g.tray.left + g.r,
        g.tray.right - g.r,
      ),
      y: g.trayFloor - g.r,
    }), { duration: 190, ballistic: true, rise: g => Math.min(8, g.size * .2) });
    if (state.skip) return;
    sound("tray");
    vibrate(7);
    await moveTo(g => ({ x: g.edgeX, y: g.trayFloor - g.r }), {
      duration: 250,
      easing: "cubic-bezier(.3,.2,.65,1)",
    });

    g = geometry();
    const rolled = await rollCapsule({
      start: point(g),
      surface: g,
      direction: rollDirection,
      depth: rollDepth,
      isActive: () => !state.skip && run === state.run && !isDisposed(),
      onImpact: () => sound("impact"),
      onContact: () => vibrate(4),
      onFrame: ({ x, y, angle, scale, elapsed }) => {
        setHero(x, y, g.size, rotation + angle * 180 / Math.PI, {
          scale,
          pitch: 8 + Math.sin(Math.PI * Math.min(1, elapsed / 1650)) * 18,
          yaw: rollDirection * (6 + (scale - 1) * 31),
          perspective: 560,
        });
      },
    });
    point = () => ({ x: rolled.x, y: rolled.y });
    rotation += rolled.angle * 180 / Math.PI;
    await wait(80, run);
    if (state.skip) return;

    phase("reveal");
    ui.revealLayer.style.clipPath = "none";
    ui.heroCapsule.style.clipPath = "none";
    ui.revealLayer.classList.add("focused");
    ui.scene.setAttribute("aria-busy", "true");
    const restingPoint = point;
    const restingRotation = ((rotation % 360) + 360) % 360;
    // A vertical seam lets the two halves separate sideways in screen space.
    const openingRotation = 90 + Math.round((restingRotation - 90) / 360) * 360;
    g = geometry();
    p = restingPoint(g);
    setHero(p.x, p.y, g.size, restingRotation);

    if (reduceMotion()) {
      const center = revealCenter();
      setHero(center.x, center.y, Math.min(190, innerWidth * .4), 0);
    } else await animate(ui.heroCapsule, () => {
      const g = geometry();
      const p = restingPoint(g);
      const target = revealCenter();
      const size = Math.min(190, innerWidth * .4);
      return [
        pose(p.x, p.y, g.size, restingRotation),

        pose(target.x + 8, target.y - 18, size * 1.08, restingRotation + 22, { offset: .78 }),
        pose(target.x, target.y, size, openingRotation),
      ];
    }, 500, run);
    if (state.skip) return;

    const gold = result.type === "gold";
    const prize = gold || result.type === "normal";
    ui.heroCapsule.dataset.outcome = result.type;
    const reduced = reduceMotion();
    if (!reduced) {
      vibrate(gold ? [22, 35, 22] : 22);
      await anticipateOpening(run, openingRotation);
      if (state.skip) return;
    }
    if (reduced) await wait(60, run);
    if (state.skip) return;

    if (!reduced) {
      ui.heroCapsule.classList.add("cracked");
      await wait(140, run);
      if (state.skip) return;
      ui.revealLayer.classList.add("opening-flash");
    }
    sound(gold ? "rare" : prize ? "win" : result.type === "none" ? "point" : "miss");
    vibrate(gold ? 32 : 16);
    if (!reduced) await wait(760, run);
    if (state.skip) return;
    if (prize) {
      ui.revealedTicket.dataset.outcome = result.type;
      ui.revealedTicket.style.setProperty("--ticket-angle", `${reduced ? 0 : -openingRotation}deg`);
      ui.revealName.replaceChildren(...Array.from(ui.resultTitle.childNodes, node => node.cloneNode(true)));
      ui.revealStore.textContent = ui.resultStore.textContent;
    }
    ui.heroCapsule.classList.add("split");
    if (!reduced) await wait(prize ? 2200 : 360, run);
  }

  return { ejectAndReveal, hideReveal };
}
