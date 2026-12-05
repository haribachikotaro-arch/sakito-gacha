import { drawCoinEnergy } from "./charge-renderer";
import type { createGachaAudio } from "./audio";
import { createCoinDropAnimation, getConvergenceFrame } from "./charge-motion";
import { getGachaElements } from "./elements";
import type { GachaState, Phase } from "./types";

type GachaElements = ReturnType<typeof getGachaElements>;
type FrameSource = Keyframe[] | (() => Keyframe[]);
type Audio = ReturnType<typeof createGachaAudio>;
type Animate = (
  element: HTMLElement | SVGElement,
  frames: FrameSource,
  duration: number,
  run: number,
  easing?: string,
) => Promise<void>;
type Listen = <K extends keyof GlobalEventHandlersEventMap>(
  target: EventTarget,
  type: K,
  handler: (event: GlobalEventHandlersEventMap[K]) => void,
) => void;

interface CoinFlowOptions {
  ui: GachaElements;
  state: GachaState;
  audio: Audio;
  lifetime: AbortController;
  on: Listen;
  animate: Animate;
  wait: (duration: number, run: number) => Promise<void>;
  phase: (value: Phase) => void;
  say: (text: string) => void;
  toast: (message: string) => void;
  motionTime: (duration: number) => number;
  check: (run: number) => void;
  reduceMotion: () => boolean;
  coinCenter: () => { x: number; y: number };
  vibrate: (value: number | number[]) => void;
  isDisposed: () => boolean;
  onInserted: (run: number) => Promise<void>;
}

export function createCoinFlow({
  ui,
  state,
  audio,
  lifetime,
  on,
  animate,
  wait,
  phase,
  say,
  toast,
  motionTime,
  check,
  reduceMotion,
  coinCenter,
  vibrate,
  isDisposed,
  onInserted,
}: CoinFlowOptions) {
  let energyFrame = 0;
  let energyCanvas: HTMLCanvasElement | null = null;
  let stopChargeSound: (() => void) | undefined;
  let finishEnergy: (() => void) | undefined;
  let finishFlight: (() => void) | undefined;

  function transform(scale = 1, turn = 0, tilt = 0, pitch = 0, perspective = 900) {
    return `translate(-50%, -50%) perspective(${perspective}px) rotateX(${pitch}deg) rotateY(${turn}deg) rotateZ(${tilt}deg) scale(${scale})`;
  }

  function position(x: number, y: number) {
    Object.assign(ui.coinToken.style, {
      left: x + "px",
      top: y + "px",
      transform: transform(),
    });
  }

  function chargePoint() {
    return { x: coinCenter().x, y: document.documentElement.clientHeight / 2 };
  }

  function dock() {
    return {
      x: coinCenter().x,
      y: document.documentElement.clientHeight - ui.coinToken.offsetHeight / 2 - 16,
    };
  }

  function goldMask(level: number) {
    return `inset(${100 - level}% 0 0 0)`;
  }

  function buildEdge() {
    const radius = ui.coinToken.offsetWidth / 2;
    const facets = 64;
    const edges = document.createDocumentFragment();
    for (let index = 0; index < facets; index += 1) {
      const angle = index / facets * Math.PI * 2;
      const edge = document.createElement("i");
      Object.assign(edge.style, {
        left: radius + Math.cos(angle) * (radius - 1) + "px",
        top: radius + Math.sin(angle) * (radius - 1) + "px",
        width: 2 * Math.PI * radius / facets + .6 + "px",
        transform: "translate(-50%,-50%) rotateZ(" + (index / facets * 360 + 90) + "deg) rotateX(90deg)",
      });
      edges.append(edge);
    }
    ui.coinEdge.replaceChildren(edges);
  }

  function buildEnergy() {
    if (energyFrame) cancelAnimationFrame(energyFrame);
    energyFrame = 0;
    const canvas = document.createElement("canvas");
    canvas.className = "energy-ray-field";
    canvas.setAttribute("aria-hidden", "true");
    if (!canvas.getContext("2d")) return;
    energyCanvas = canvas;
    canvas.style.opacity = "0";
    ui.coinEnergy.replaceChildren(canvas);
  }

  function startEnergy(duration: number, updateCoin: (progress: number) => void) {
    let lastWave = -1;
    const started = performance.now();
    stopChargeSound = audio.startCharge(duration / 1000);
    return new Promise<void>(resolve => {
      finishEnergy = () => resolve();
      const frame = (now: number) => {
        const progress = Math.min((now - started) / duration, 1);
        const reduced = reduceMotion();
        const convergence = getConvergenceFrame(progress, reduced);
        if (convergence.wave !== lastWave) {
          lastWave = convergence.wave;
          audio.chargePulse(convergence.strength);
        }
        updateCoin(progress);
        if (energyCanvas) drawCoinEnergy(energyCanvas, ui.coinToken, convergence, reduced);
        if (progress < 1 && !isDisposed()) energyFrame = requestAnimationFrame(frame);
        else {
          energyFrame = 0;
          finishEnergy = undefined;
          resolve();
        }
      };
      energyFrame = requestAnimationFrame(frame);
    });
  }

  function stopEnergy() {
    if (energyFrame) cancelAnimationFrame(energyFrame);
    energyFrame = 0;
    stopChargeSound?.();
    stopChargeSound = undefined;
    finishEnergy?.();
    finishEnergy = undefined;
    if (energyCanvas) energyCanvas.style.opacity = "0";
  }

  function slideBanner() {
    const banner = ui.gestureLabel.animate(
      [{ transform: "translateX(-105%)" }, { transform: "translateX(0)" }],
      { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" },
    );
    state.animations.add(banner);
    banner.finished.catch(() => {}).finally(() => state.animations.delete(banner));
  }

  function layoutGuide() {
    const center = dock();
    const coinTop = center.y - ui.coinToken.offsetHeight / 2;
    const length = Math.max(32, Math.min(108, coinTop * .24));
    const top = coinTop - length - 5;
    ui.gestureLabel.style.top = Math.max(12, top - 76) + "px";
    ui.pullArrow.setAttribute("viewBox", "0 0 64 " + length);
    Object.assign(ui.pullArrow.style, {
      height: length + "px",
      left: center.x - 32 + "px",
      top: top + "px",
    });
    const shoulder = length - Math.min(29, length * .55);
    ui.pullArrowShape.setAttribute("d",
      "M28 3 H36 V" + (shoulder + 4) + " L48 " + (shoulder - 6) +
      " L52 " + (shoulder - 1) + " L32 " + (length - 3) +
      " L12 " + (shoulder - 1) + " L16 " + (shoulder - 6) + " L28 " + (shoulder + 4) + " Z");
  }

  function hide() {
    stopEnergy();
    ui.coinEnergy.replaceChildren();
    document.body.classList.remove("coin-swiping");
    ui.coinToken.hidden = true;
    ui.coinEnergy.hidden = true;
    ui.coinGesture.hidden = true;
    ui.coinToken.classList.remove("dragging", "is-charged", "charge-flash", "flying", "webgl-active");
    ui.coinEnergy.classList.remove("bursting", "converging");
    ui.coinStage.style.clipPath = "";
    const pointer = state.coinPointer;
    state.coinPointer = null;
    if (pointer && ui.coinToken.hasPointerCapture(pointer.id)) {
      ui.coinToken.releasePointerCapture(pointer.id);
    }
    ui.coinSlot.classList.remove("is-near", "is-absorbing");
    document.body.classList.remove("dragging");
    document.body.style.overflow = "";
    window.dispatchEvent(new Event("sakito:coin-clear"));
  }

  async function spawn() {
    if (!["idle", "error"].includes(state.phase)) return;
    if (state.points < 10) {
      say("あと " + (10 - state.points) + " pt");
      toast("ポイントが足りません");
      return;
    }

    audio.unlock();
    const run = ++state.run;
    ui.settingsPanel.hidden = true;
    ui.settingsButton.setAttribute("aria-expanded", "false");
    phase("charging");
    state.skip = false;
    ui.coinToken.disabled = true;
    ui.coinToken.classList.remove("is-charged", "charge-flash");
    ui.coinToken.style.opacity = "1";
    ui.coinStage.style.clipPath = "";
    ui.coinGold.style.clipPath = goldMask(0);
    ui.coinToken.classList.add("webgl-active");
    ui.coinToken.hidden = false;
    const start = chargePoint();
    position(start.x, start.y);
    buildEdge();
    buildEnergy();
    window.dispatchEvent(new CustomEvent("sakito:coin-appearance", {
      detail: { element: ui.coinToken, charged: false },
    }));
    ui.coinEnergy.hidden = false;
    ui.coinGesture.hidden = true;
    ui.coinEnergy.classList.remove("bursting", "converging");
    say("");
    audio.play("charge");
    await animate(ui.coinToken, [
      { opacity: 0, transform: transform(.8, -300) },
      { opacity: 1, transform: transform(1, 0) },
    ], 300, run);
    await wait(550, run);

    ui.coinEnergy.classList.add("converging");
    const chargeDuration = 2700;
    const energyDuration = reduceMotion() ? Math.max(1800, motionTime(chargeDuration)) : motionTime(chargeDuration);
    const chargeProgress = { value: 0 };
    window.dispatchEvent(new CustomEvent("sakito:coin-appearance", { detail: {
      element: ui.coinToken,
      charged: false,
      chargeProgress,
    } }));
    await startEnergy(energyDuration, progress => {
      chargeProgress.value = progress;
      ui.coinGold.style.clipPath = goldMask(progress * 100);
    });
    check(run);
    ui.coinGold.style.clipPath = goldMask(100);
    await wait(120, run);
    stopEnergy();
    ui.coinEnergy.replaceChildren();
    ui.coinEnergy.classList.remove("converging");

    const chargedRect = ui.coinToken.getBoundingClientRect();
    ui.coinEnergy.style.setProperty("--energy-x", chargedRect.left + chargedRect.width / 2 + "px");
    ui.coinEnergy.style.setProperty("--energy-y", chargedRect.top + chargedRect.height / 2 + "px");
    ui.coinEnergy.classList.add("bursting");
    ui.coinEnergy.hidden = false;
    if (!reduceMotion()) {
      const particles = Array.from({ length: 54 }, (_, index) => {
        const particle = document.createElement("span");
        const angle = index * 2.39996;
        const radius = chargedRect.width * (.58 + (index % 11) * .105);
        particle.className = "coin-burst-particle";
        particle.style.setProperty("--spark-x", Math.cos(angle) * radius + "px");
        particle.style.setProperty("--spark-y", Math.sin(angle) * radius + "px");
        particle.style.setProperty("--spark-size", 2 + index % 3 + "px");
        return particle;
      });
      ui.coinEnergy.append(...particles);
    }
    ui.coinToken.classList.add("is-charged", "charge-flash");
    audio.play("burst");
    window.dispatchEvent(new CustomEvent("sakito:coin-appearance", {
      detail: { element: ui.coinToken, charged: true },
    }));
    if (!reduceMotion()) {
      const drop = createCoinDropAnimation(chargePoint().y, dock().y);
      await animate(ui.coinToken, () =>
        createCoinDropAnimation(chargePoint().y, dock().y).frames,
      drop.duration, run, "linear");
    }

    const landing = dock();
    position(landing.x, landing.y);
    ui.coinEnergy.hidden = true;
    ui.coinEnergy.classList.remove("bursting");
    ui.coinEnergy.replaceChildren();
    phase("coin");
    ui.coinToken.disabled = false;
    ui.coinGesture.hidden = false;
    ui.gestureLabel.hidden = false;
    layoutGuide();
    slideBanner();
    ui.liveRegion.textContent = "コインを上にはじいてください。";
    ui.coinToken.focus({ preventScroll: true });
  }

  function cancel() {
    if (!["charging", "coin"].includes(state.phase)) return;
    ++state.run;
    state.animations.forEach(animation => animation.cancel());
    state.animations.clear();
    hide();
    phase("idle");
    say("");
    ui.coinButton.focus({ preventScroll: true });
  }

  async function skip() {
    if (state.phase === "throwing") {
      finishFlight?.();
    } else if (state.phase === "charging" || state.phase === "coin") {
      const run = ++state.run;
      hide();
      await onInserted(run);
    }
  }

  async function throwCoin(strength = .5) {
    if (state.phase !== "coin") return;
    audio.unlock();
    const run = state.run;
    ui.coinToken.disabled = true;
    ui.coinToken.classList.remove("dragging", "charge-flash");
    ui.coinToken.classList.add("flying");
    ui.coinGesture.hidden = true;
    document.body.classList.remove("dragging");
    ui.coinSlot.classList.add("is-absorbing");
    document.body.style.overflow = "hidden";
    phase("throwing");
    say("");
    audio.play("toss");
    vibrate([8, 18, 28]);

    try {
      const start = ui.coinToken.getBoundingClientRect();
      const slot = ui.coinSlot.querySelector<HTMLElement>(".slot-slit");
      const target = slot?.getBoundingClientRect() ?? ui.coinSlot.getBoundingClientRect();
      const roof = ui.machine.querySelector<HTMLElement>(".roof-name");
      if (!roof) throw new Error("Missing gacha roof marker");
      ui.coinToken.hidden = true;

      await new Promise<void>((resolve, reject) => {
        const cleanup = () => {
          window.removeEventListener("sakito:coin-flight-complete", complete);
          lifetime.signal.removeEventListener("abort", cancelFlight);
          finishFlight = undefined;
        };
        const complete = () => {
          cleanup();
          resolve();
        };
        const cancelFlight = () => {
          cleanup();
          reject(new DOMException("Sequence cancelled", "AbortError"));
        };
        finishFlight = complete;
        window.addEventListener("sakito:coin-flight-complete", complete, { once: true });
        lifetime.signal.addEventListener("abort", cancelFlight, { once: true });
        window.dispatchEvent(new CustomEvent("sakito:coin-flight", {
          detail: { start, target, strength, crest: roof.getBoundingClientRect() },
        }));
      });
      check(run);
      if (!state.skip) {
        audio.play("metal");
        vibrate([12, 25, 18]);
      }
      hide();
      await onInserted(run);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) console.error(error);
    }
  }

  function dragUp(rise: number) {
    const landing = dock();
    const maxLift = Math.min(145, landing.y - ui.coinToken.offsetHeight / 2 - 12);
    position(landing.x, landing.y - Math.max(0, Math.min(maxLift, rise)));
  }

  function release(e: PointerEvent, interrupted = false) {
    const pointer = state.coinPointer;
    if (!pointer || pointer.id !== e.pointerId) return;
    e.preventDefault();
    state.coinPointer = null;
    ui.coinToken.classList.remove("dragging");
    document.body.classList.remove("coin-swiping");
    if (ui.coinToken.hasPointerCapture(e.pointerId)) ui.coinToken.releasePointerCapture(e.pointerId);
    const rise = pointer.startY - e.clientY;
    const sideways = Math.abs(e.clientX - pointer.startX);
    if (interrupted || rise < 24 || rise < sideways) {
      const landing = dock();
      position(landing.x, landing.y);
      return;
    }
    dragUp(rise);
    const speed = rise / Math.max(16, e.timeStamp - pointer.startedAt);
    const strength = Math.max(0, Math.min(1, (speed - .16) / 1.3));
    void throwCoin(strength);
  }

  on(ui.coinToken, "pointerdown", e => {
    if (state.phase !== "coin" || ui.coinToken.disabled || state.coinPointer || !e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    window.getSelection()?.removeAllRanges();
    state.coinPointer = { id: e.pointerId, startX: e.clientX, startY: e.clientY, startedAt: e.timeStamp };
    ui.coinToken.setPointerCapture(e.pointerId);
    ui.coinToken.classList.add("dragging");
    document.body.classList.add("coin-swiping");
  });
  on(ui.coinToken, "pointermove", e => {
    const pointer = state.coinPointer;
    if (!pointer || pointer.id !== e.pointerId) return;
    e.preventDefault();
    if (Math.abs(e.clientX - pointer.startX) + Math.abs(e.clientY - pointer.startY) > 4) {
      ui.gestureLabel.hidden = true;
    }
    dragUp(pointer.startY - e.clientY);
  });
  on(ui.coinToken, "pointerup", e => release(e));
  on(ui.coinToken, "pointercancel", e => release(e, true));
  on(ui.coinToken, "lostpointercapture", e => release(e, true));
  on(ui.coinToken, "keydown", e => {
    if (!["Enter", " ", "ArrowUp"].includes(e.key) || state.coinPointer) return;
    e.preventDefault();
    void throwCoin();
  });
  on(ui.coinSlot, "click", e => {
    if (e.detail === 0 && !state.coinPointer) void throwCoin();
  });
  on(ui.cancelCoinButton, "click", cancel);
  on(ui.coinButton, "click", () => spawn().catch(() => {}));

  function resize() {
    if (state.phase === "charging") {
      const point = chargePoint();
      position(point.x, point.y);
      buildEdge();
    }
    if (state.phase === "coin") {
      const center = dock();
      position(center.x, center.y);
      layoutGuide();
      buildEdge();
    }
  }

  return { spawn, cancel, hide, resize, skip };
}
