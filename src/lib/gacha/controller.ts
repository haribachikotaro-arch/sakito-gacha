import { CapsulePile } from "./capsule-pile";
import { createGachaAudio } from "./audio";
import { capsulePalette, normalizeDrawResult } from "./catalog";
import { createDrawGateway } from "./gateway";
import { getGachaElements } from "./elements";
import { preferences, readTickets } from "./preferences";
import { createCapsuleAnimation } from "./capsule-animation";
import { createCoinFlow } from "./coin-flow";
import type { CapsuleColor, DrawResult, GachaState, Phase } from "./types";

const FLOW_STEP: Record<Phase, number> = {
  idle: 0,
  error: 0,
  charging: 0,
  coin: 0,
  throwing: 1,
  ready: 2,
  turning: 2,
  drawing: 2,
  ejecting: 3,
  reveal: 3,
  result: 3,
};

type FrameSource = Keyframe[] | (() => Keyframe[]);

// A controller owns one mounted React scene. Its cleanup also handles Strict Mode/HMR.
export function initializeGacha(): () => void {
  const TURN_DEGREES = 360;
  const motionPreference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const ui = getGachaElements();
  function requireParent(element: HTMLElement): HTMLElement {
    const parent = element.parentElement;
    if (!parent) throw new Error("Missing gacha mount");
    return parent;
  }
  const balance = requireParent(ui.pointsValue);
  const lifetime = new AbortController();
  let reduceMotion = motionPreference?.matches ?? false;
  motionPreference?.addEventListener(
    "change",
    event => { reduceMotion = event.matches; },
    { signal: lifetime.signal },
  );
  let disposed = false;
  let autoTurnFrame = 0;
  const pendingWaits = new Set<() => void>();

  function on<K extends keyof GlobalEventHandlersEventMap>(
    target: EventTarget, type: K, handler: (event: GlobalEventHandlersEventMap[K]) => void
  ): void {
    target.addEventListener(type, handler as EventListener, { signal: lifetime.signal });
  }

  const savedSound = preferences.read("sound", true);
  const savedVolume = preferences.read("volume", 40);
  const unlimitedPoints = window.SAKITO_UNLIMITED_POINTS === true;
  const initialPoints = unlimitedPoints ? Number.POSITIVE_INFINITY : window.SAKITO_INITIAL_POINTS ?? 120;
  const state: GachaState = {
    phase: "idle", points: initialPoints, tickets: readTickets(),
    sound: typeof savedSound === "boolean" ? savedSound : true,
    volume: typeof savedVolume === "number" ? savedVolume : 40,
    progress: 0, coinPointer: null, run: 0, result: null, skip: false,
    refundDue: false, animations: new Set(), request: null,
    autoTurning: false
  };
  function saveTickets() {
    preferences.write("tickets", state.tickets);
  }
  saveTickets();
  // Points are session-only; every reload starts at 120 pt.
  preferences.remove("account");
  preferences.remove("points");
  preferences.remove("motion");
  const pile = new CapsulePile(ui.capsuleCanvas);
  let refillColor: CapsuleColor = "black";
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function toast(text: string) {
    clearTimeout(toastTimer);
    ui.toast.textContent = text;
    ui.toast.hidden = false;
    toastTimer = setTimeout(() => { ui.toast.hidden = true; }, 2600);
  }
  const phaseCopy: Record<Phase, string> = {
    idle: "コインを用意してガチャを回す",
    charging: "コインをチャージ中",
    coin: "コインを上にはじく",
    throwing: "コインを投入口へ投入中",
    ready: "抽選を始めます",
    turning: "",
    drawing: "",
    ejecting: "",
    reveal: "",
    result: "",
    error: "通信に失敗しました。もう一度お試しください"
  };
  function say(text: string) {
    ui.statusText.textContent = text || phaseCopy[state.phase];
  }
  const flowItems = Array.from(ui.flowSteps.querySelectorAll<HTMLLIElement>("[data-step]"));
  function updateFlow(value: Phase) {
    const index = FLOW_STEP[value];
    flowItems.forEach((item, itemIndex) => {
      item.dataset.state = itemIndex < index ? "complete" : itemIndex === index ? "current" : "upcoming";
      if (itemIndex === index) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
  }
  function phase(value: Phase) {
    state.phase = value;
    document.body.dataset.phase = value;
    updateFlow(value);
    ui.handle.disabled = true;
    const canStartRound = value === "idle" || value === "error";
    ui.coinButton.disabled = !canStartRound;
    ui.coinButton.hidden = !canStartRound;
    ui.cancelCoinButton.hidden = !["charging", "coin"].includes(value);
    const canSkip = !state.skip && ["charging", "coin", "throwing", "ready", "turning", "drawing", "ejecting", "reveal"].includes(value);
    ui.skipButton.hidden = !canSkip;
    ui.skipButton.disabled = !canSkip;
    ui.coinSlot.disabled = value !== "coin";
    ui.settingsButton.disabled = [
      "charging", "throwing", "turning", "drawing", "ejecting", "reveal",
    ].includes(value);
    if (["idle", "error", "coin", "result"].includes(value)) ui.scene.removeAttribute("aria-busy");
    else ui.scene.setAttribute("aria-busy", "true");
    say("");
  }
  function points(change: number) {
    if (unlimitedPoints) {
      state.points = initialPoints;
      ui.pointsValue.textContent = "∞";
      return;
    }
    state.points = Math.max(0, state.points + change);
    ui.pointsValue.textContent = String(state.points);
    balance.classList.remove("spent");
    if (change) {
      void ui.pointsValue.offsetWidth;
      balance.classList.add("spent");
    }
  }
  function vibrate(value: number | number[]) {
    if (navigator.vibrate) navigator.vibrate(value);
  }
  const audio = createGachaAudio({ enabled: () => state.sound, volume: () => state.volume });
  const drawGateway = createDrawGateway();
  const sound = audio.play;
  const cancelled = () => new DOMException("Sequence cancelled", "AbortError");
  function check(run: number) {
    if (run !== state.run || disposed) throw cancelled();
  }
  function motionTime(ms: number) {
    if (state.skip) return 1;
    return reduceMotion ? Math.min(220, Math.max(80, Math.round(ms * .3))) : ms;
  }
  async function wait(ms: number, run: number) {
    check(run);
    if (state.skip) return;
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        pendingWaits.delete(finish);
        lifetime.signal.removeEventListener("abort", abort);
        resolve();
      };
      const abort = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        pendingWaits.delete(finish);
        reject(cancelled());
      };
      const timer = setTimeout(finish, reduceMotion ? Math.min(ms, 180) : ms);
      pendingWaits.add(finish);
      lifetime.signal.addEventListener("abort", abort, { once: true });
    });
    check(run);
  }
  async function animate(
    el: HTMLElement | SVGElement,
    frames: FrameSource,
    ms: number,
    run: number,
    easing = "cubic-bezier(.2,.8,.3,1)",
  ) {
    check(run);
    const getFrames = typeof frames === "function" ? frames : () => frames;
    const animation = el.animate(getFrames(), {
      duration: motionTime(ms),
      easing,
      fill: "forwards",
    });
    const reframe = () => {
      if (animation.playState !== "finished") {
        (animation.effect as KeyframeEffect | null)?.setKeyframes(getFrames());
      }
    };
    if (typeof frames === "function") on(window, "resize", reframe);
    state.animations.add(animation);
    try {
      await animation.finished;
      check(run);
      const final = getFrames().at(-1) ?? {};
      for (const [key, value] of Object.entries(final)) {
        if (["offset", "easing", "composite"].includes(key)) continue;
        Object.assign(el.style, { [key]: String(value) });
      }
    } catch (error) {
      if (run !== state.run) throw cancelled();
      throw error;
    } finally {
      removeEventListener("resize", reframe);
      animation.cancel();
      state.animations.delete(animation);
    }
  }
  function setTurn(progress: number) {
    const before = state.progress;
    state.progress = Math.max(0, Math.min(TURN_DEGREES, Math.round(progress * 1000) / 1000));
    ui.handle.style.setProperty("--rotation", state.progress + 90 + "deg");
    if (["ready", "turning"].includes(state.phase) && Math.abs(state.progress - before) > .001) {
      pile.turnBy(state.progress - before);
    }
    ui.handle.setAttribute("aria-label", "コイン投入後にレバーが自動で1回転します");
  }
  function coinCenter() {
    const machine = ui.machine.getBoundingClientRect();
    const slot = ui.coinSlot.getBoundingClientRect();
    const radius = ui.coinToken.offsetWidth / 2;
    return {
      x: machine.left + machine.width / 2,
      y: slot.top - radius * 3.0
    };
  }
  function revealCenter() {
    const center = coinCenter();
    return { x: center.x, y: center.y + 22 };
  }
  function tickCrank() {
    vibrate(5);
    ui.machine.classList.remove("cranking");
    void ui.machine.offsetWidth;
    ui.machine.classList.add("cranking");
  }
  async function autoTurn() {
    if (!["ready", "turning"].includes(state.phase) || state.autoTurning) return;
    state.autoTurning = true;
    phase("turning");
    const run = state.run;
    const turnSegment = async (from: number, to: number, duration: number) => {
      const start = performance.now();
      let tooth = 0;
      await new Promise<void>(resolve => {
        const frame = (now: number) => {
          if (run !== state.run || disposed) {
            resolve();
            return;
          }
          if (state.skip) {
            setTurn(TURN_DEGREES);
            resolve();
            return;
          }
          const progress = Math.min(1, (now - start) / motionTime(duration));
          const eased = progress < .5
            ? 4 * progress * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 3) / 2;
          setTurn(from + (to - from) * eased);
          const nextTooth = Math.floor(eased * 4);
          if (nextTooth > tooth) {
            tooth = nextTooth;
            sound(tooth === 4 ? "detent" : "crank");
            tickCrank();
          }
          if (progress < 1) autoTurnFrame = requestAnimationFrame(frame);
          else resolve();
        };
        autoTurnFrame = requestAnimationFrame(frame);
      });
    };
    const targets = [120, 240, 360];
    const durations = [820, 900, 1040];
    let from = state.progress;
    for (let index = 0; index < targets.length; index += 1) {
      if (state.skip || run !== state.run) break;
      await turnSegment(from, targets[index], durations[index]);
      from = targets[index];
      if (index < targets.length - 1 && !state.skip) await wait(170, run);
    }
    if (state.skip && run === state.run) setTurn(TURN_DEGREES);
    state.autoTurning = false;
    if (run === state.run) finishTurn();
  }
  const coin = createCoinFlow({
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
    reduceMotion: () => reduceMotion,
    coinCenter,
    vibrate,
    isDisposed: () => disposed,
    onInserted: async run => {
      state.refundDue = true;
      points(-10);
      phase("ready");
      setTurn(0);
      ui.liveRegion.textContent = "コインが入りました。レバーが3段階で1回転します。10ポイントを使いました。";
      await wait(460, run);
      await autoTurn();
    },
  });
  async function requestResult(run: number, capsuleColor: CapsuleColor): Promise<DrawResult> {
    if (drawGateway.remote) {
      const controller = new AbortController();
      state.request = controller;
      const timeout = setTimeout(() => controller.abort(), 9000);
      try {
        const result = await drawGateway.draw(capsuleColor, controller.signal);
        check(run);
        return result;
      } finally {
        clearTimeout(timeout);
        state.request = null;
      }
    }
    await wait(220, run);
    const type = ui.demoMode.value;
    if (type === "error") throw new Error("Simulated connection error");
    if (type !== "random") return normalizeDrawResult({ type });
    return drawGateway.draw(capsuleColor);
  }
  function finishTurn() {
    if (!["ready", "turning"].includes(state.phase)) return;
    document.body.classList.remove("dragging");
    setTurn(TURN_DEGREES);
    draw().catch(error => {
      if (!(error instanceof DOMException && error.name === "AbortError")) console.error(error);
    });
  }
  async function shakeMachine(run: number) {
    ui.machine.classList.remove("cranking");
    const pulses = [
      { amplitude: .55, duration: 135, pause: 58 },
      { amplitude: .78, duration: 165, pause: 72 },
      { amplitude: .42, duration: 125, pause: 0 }
    ];
    try {
      for (const [index, pulse] of pulses.entries()) {
        if (state.skip) break;
        const sway = [
          [0, 0, 0], [.25, -.8 * pulse.amplitude, -.18 * pulse.amplitude],
          [.5, .95 * pulse.amplitude, .22 * pulse.amplitude],
          [.75, -.55 * pulse.amplitude, -.12 * pulse.amplitude], [1, 0, 0]
        ];
        vibrate(index === 1 ? [4, 38, 4] : 4);
        await animate(ui.machine, sway.map(([offset, x, tilt]) => ({
          offset, transform: "translate3d(" + x + "px,0,0) rotate(" + tilt + "deg)"
        })), pulse.duration, run, "ease-in-out");
        if (pulse.pause) await wait(pulse.pause, run);
      }
    } finally {
      ui.machine.style.removeProperty("transform");
    }
  }
  const { ejectAndReveal, hideReveal } = createCapsuleAnimation({
    ui,
    state,
    animate,
    check,
    isDisposed: () => disposed,
    motionTime,
    phase,
    revealCenter,
    reduceMotion: () => reduceMotion,
    sound,
    vibrate,
    wait,
  });
  async function draw() {
    const run = ++state.run;
    phase("drawing");
    pile.stopMix();
    try {
      const isRandomDemo = !window.SAKITO_DRAW_ENDPOINT && ui.demoMode.value === "random";
      const capsuleColor = isRandomDemo ? pile.randomColor() : "gray";
      const resultPromise = requestResult(run, capsuleColor);
      await Promise.all([resultPromise, shakeMachine(run)]);
      await wait(280, run);
      const result = await resultPromise;
      state.result = result;
      pile.stopMix();
      ui.machine.classList.remove("cranking");
      // The selected ball passes behind the cabinet. It is never drawn above the body.
      const ejectedColor = isRandomDemo ? capsuleColor : result.color;
      pile.selectNext(ejectedColor);
      if (!isRandomDemo) await wait(180, run);
      const capsulePaint = pile.selectedPaint() || capsulePalette[ejectedColor];
      refillColor = pile.take(ejectedColor);
      await wait(130, run);
      if (!state.skip) await ejectAndReveal(result, capsulePaint, run);
      check(run);
      showResult(result);
    } catch (error) {
      if (run !== state.run) return;
      pile.stopMix();
      pile.clearSelection();
      ui.machine.classList.remove("cranking");
      hideReveal();
      if (state.refundDue) {
        state.refundDue = false;
        points(10);
      }
      phase("error");
      say("つながりませんでした。もう一度");
      toast("10 ptを戻しました");
    }
  }
  function saveResult(result: DrawResult) {
    state.refundDue = false;
    if (result.type === "none") {
      points(1);
      return;
    }
    const type = result.type;
    if (type !== "gold" && type !== "normal") return;

    state.tickets.unshift({ ...result, type, obtained: new Date().toISOString() });
    state.tickets = state.tickets.slice(0, 100);
    saveTickets();
    ui.collectionCount.textContent = String(state.tickets.length);
  }
  function showResult(result: DrawResult) {
    if (state.phase === "result") return;
    saveResult(result);
    hideReveal();
    phase("result");
    const isPointReward = result.type === "none";
    const isNoReward = result.type === "miss";
    const isPrize = !isPointReward && !isNoReward;
    ui.resultTitle.textContent = isPointReward
      ? "+1 ptを加算しました"
      : isNoReward ? "景品はありませんでした" : "チケットを保存しました";
    ui.resultKind.textContent = result.type === "gold"
      ? "大当たり"
      : isPointReward ? "はずれ・+1 pt" : isNoReward ? "はずれ" : "引換券を獲得";
    ui.resultPrize.hidden = !isPrize;
    ui.resultPrize.textContent = isPrize ? result.title : "";
    ui.resultStore.textContent = result.store;
    ui.resultExpiry.textContent = isPrize ? "チケット一覧に保存 · 有効期限 " + result.expiry : "";
    ui.resultTicket.classList.toggle("gold", result.type === "gold");
    ui.resultCollectionButton.hidden = !isPrize;
    ui.resultDialog.showModal();
    if (!state.skip) sound("result");
    requestAnimationFrame(() => ui.closeResultButton.focus({ preventScroll: true }));
  }
  function finishResult() {
    if (state.phase !== "result") return;
    ui.resultDialog.close();
    state.result = null;
    state.skip = false;
    phase("idle");
    setTurn(0);
    pile.refill(refillColor);
    say("");
    ui.coinButton.focus({ preventScroll: true });
  }
  on(ui.closeResultButton, "click", finishResult);
  on(ui.resultDialog, "cancel", e => {
    e.preventDefault();
    finishResult();
  });
  on(ui.againButton, "click", () => {
    finishResult();
    coin.spawn().catch(() => {});
  });
  function openCollection() {
    ui.collectionList.replaceChildren();
    if (!state.tickets.length) {
      const emptyMessage = document.createElement("p");
      emptyMessage.textContent = "まだ引換券はありません。";
      emptyMessage.className = "collection-empty";
      ui.collectionList.appendChild(emptyMessage);
    }
    for (const ticket of state.tickets) {
      const row = document.createElement("article");
      row.className = "saved-ticket";
      const title = document.createElement("strong");
      const store = document.createElement("p");
      const expiry = document.createElement("p");
      title.textContent = ticket.title;
      store.textContent = ticket.store;
      expiry.textContent = "有効期限 " + ticket.expiry;
      row.append(title, store, expiry);
      ui.collectionList.appendChild(row);
    }
    ui.collectionDialog.showModal();
    requestAnimationFrame(() => ui.closeCollectionButton.focus({ preventScroll: true }));
  }
  on(ui.resultCollectionButton, "click", () => {
    if (state.phase !== "result") return;
    finishResult(); openCollection();
  });
  on(ui.skipButton, "click", () => {
    if (ui.skipButton.disabled) return;
    state.skip = true;
    ui.skipButton.disabled = true;
    ui.skipButton.hidden = true;
    pendingWaits.forEach(finish => finish());
    state.animations.forEach(animation => {
      try {
        animation.finish();
      } catch {
        // The browser may reject finishing an animation that just completed.
      }
    });
    coin.skip().catch(() => {});
  });
  on(ui.settingsButton, "click", () => {
    const open = ui.settingsPanel.hidden;
    ui.settingsPanel.hidden = !open;
    ui.settingsButton.setAttribute("aria-expanded", String(open));
  });
  on(document, "pointerdown", e => {
    if (e.target instanceof Node && !ui.settingsPanel.hidden && !ui.settingsPanel.contains(e.target) && !ui.settingsButton.contains(e.target)) {
      ui.settingsPanel.hidden = true;
      ui.settingsButton.setAttribute("aria-expanded", "false");
    }
  });
  on(document, "keydown", e => {
    if (e.key !== "Escape") return;
    if (["charging", "coin"].includes(state.phase)) {
      coin.cancel();
      return;
    }
    if (!ui.settingsPanel.hidden) {
      ui.settingsPanel.hidden = true;
      ui.settingsButton.setAttribute("aria-expanded", "false");
      ui.settingsButton.focus();
    }
  });
  ui.soundToggle.checked = state.sound;
  on(ui.soundToggle, "change", () => {
    state.sound = ui.soundToggle.checked;
    preferences.write("sound", state.sound);
    audio.update();
    if (state.sound) {
      audio.unlock();
      sound("click");
    }
  });
  ui.volume.value = String(state.volume);
  on(ui.volume, "input", () => {
    state.volume = Number(ui.volume.value);
    preferences.write("volume", state.volume);
    audio.update();
  });
  ui.collectionCount.textContent = String(state.tickets.length);
  on(ui.collectionButton, "click", () => {
    ui.settingsPanel.hidden = true;
    ui.settingsButton.setAttribute("aria-expanded", "false");
    openCollection();
  });
  on(ui.closeCollectionButton, "click", () => ui.collectionDialog.close());
  on(ui.collectionDialog, "close", () => ui.settingsButton.focus({ preventScroll: true }));
  if (new URLSearchParams(location.search).get("debug") === "1") ui.debugPanel.hidden = false;
  on(ui.resetButton, "click", () => {
    ++state.run;
    state.request?.abort();
    pile.stopMix();
    hideReveal();
    coin.hide();
    ui.resultDialog.close();
    ui.machine.classList.remove("cranking");
    state.points = initialPoints;
    state.refundDue = false;
    state.tickets = [];
    saveTickets();
    ui.collectionCount.textContent = "0";
    points(0);
    setTurn(0);
    phase("idle");
    say("");
    pile.refill(refillColor);
  });
  on(window, "resize", () => {
    coin.resize();
    if (state.phase === "reveal") {
      const center = revealCenter();
      const size = Math.min(190, innerWidth * .4) + "px";
      // Resizing must preserve the shell rotation used to orient the ticket.
      Object.assign(ui.heroCapsule.style, {
        left: center.x + "px",
        top: center.y + "px",
        width: size,
        height: size,
      });
    }
  });

  points(0); phase("idle"); setTurn(0);

  return () => {
    if (disposed) return;
    disposed = true;
    ++state.run;
    lifetime.abort();
    state.request?.abort();
    cancelAnimationFrame(autoTurnFrame);
    clearTimeout(toastTimer);
    hideReveal();
    coin.hide();
    pile.destroy();
    ui.coinEnergy.replaceChildren();
    ui.coinEdge.replaceChildren();
    ui.resultDialog.close();
    ui.collectionDialog.close();
    ui.settingsPanel.hidden = true;
    ui.settingsButton.setAttribute("aria-expanded", "false");
    ui.toast.hidden = true;
    ui.machine.classList.remove("cranking");
    balance.classList.remove("spent");
    ui.coinGesture.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    document.body.dataset.phase = "idle";
    document.body.classList.remove("dragging");
    document.body.style.overflow = "";
    say("");
    audio.dispose();
  };
}
