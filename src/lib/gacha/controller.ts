import { drawPreview, previewStock, readPreview, weeklyLimitMessage, WEEKLY_DRAW_LIMIT } from "./preview";
import { CapsulePile } from "./capsule-pile";
import { setupMachineView } from "./machine-view";
import { movePaper, stopPaper } from "./confetti";
import { createGachaAudio } from "./audio";
import { capsulePalette, normalizeDrawResult, writePrizeTitle } from "./catalog";
import { createDrawGateway, DrawRejected } from "./gateway";
import { getGachaElements } from "./elements";
import { isPrizeKind, preferences, readTickets } from "./preferences";
import { createCapsuleAnimation } from "./capsule-animation";
import { createCoinFlow } from "./coin-flow";
import { canCancelCoin, canStartRound, canTurn, COIN_COST, type CapsuleColor, type DrawResult, type GachaState, type Phase } from "./types";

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
  const releaseView = setupMachineView(ui.machine, lifetime.signal);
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
  const singleDrawOnly = window.SAKITO_SINGLE_DRAW_ONLY === true;
  const root = document.getElementById("gacha-root");
  const previewCount = root?.dataset.previewCount;
  const preview = previewCount ? readPreview() : undefined;
  const selectedCount = previewCount === "10" ? 10 : previewCount === "1" ? 1 : window.SAKITO_SELECTED_DRAW_COUNT;
  let weeklyRemaining = preview ? Math.max(0, WEEKLY_DRAW_LIMIT - preview.draws) : window.SAKITO_WEEKLY_REMAINING ?? Infinity;

  function addLimitLink(after: HTMLElement) {
    const link = document.createElement("a");
    link.href = "/user/prizes/new";
    link.hidden = true;
    after.after(link);
    return link;
  }
  const playLimitLink = addLimitLink(ui.batchButton);
  const repeatLimitLink = addLimitLink(ui.againButton);
  const initialPoints = unlimitedPoints ? Number.POSITIVE_INFINITY : preview?.points ?? window.SAKITO_INITIAL_POINTS ?? 120;
  const state: GachaState = {
    phase: "idle", drawCount: 1, points: initialPoints, tickets: readTickets(),
    sound: typeof savedSound === "boolean" ? savedSound : true,
    volume: typeof savedVolume === "number" ? savedVolume : 40,
    progress: 0, coinPointer: null, run: 0, skip: false,
    refundDue: false, animations: new Set(), request: null,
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
  let refillColor: CapsuleColor | undefined = "black";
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
    if (!text && preview && selectedCount && canStartRound(state.phase) && weeklyRemaining >= selectedCount) {
      const stock = previewStock(readPreview());
      if (state.points < COIN_COST * selectedCount) text = "ポイントが不足しています";
      else if (!stock) text = "今週の引換券はすべて排出されました";
      else if (stock < selectedCount) text = "引換券の残りが少ないため、10連は引けません";
    }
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
    if (value !== "idle") releaseView();
    state.phase = value;
    document.body.dataset.phase = value;
    updateFlow(value);
    ui.handle.disabled = true;
    const canStart = canStartRound(value);
    playLimitLink.hidden = !canStart || weeklyRemaining >= (selectedCount ?? 1);
    if (!playLimitLink.hidden) playLimitLink.textContent = weeklyLimitMessage(weeklyRemaining);
    const stock = preview ? previewStock(readPreview()) : Infinity;
    ui.coinButton.disabled = !canStart || weeklyRemaining < 1 || stock === 0 || Boolean(preview && state.points < COIN_COST);
    ui.coinButton.hidden = ui.coinButton.disabled || selectedCount === 10;
    ui.batchButton.hidden = singleDrawOnly || selectedCount === 1 || !canStart || weeklyRemaining < 10 || (selectedCount !== 10 && state.points < COIN_COST * 10);
    ui.batchButton.disabled = !canStart || state.points < COIN_COST * 10 || weeklyRemaining < 10 || stock < 10;
    ui.cancelCoinButton.hidden = !canCancelCoin(value);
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
    if (progress === 0) ui.handle.classList.remove("snapping");
    const before = state.progress;
    state.progress = Math.max(0, Math.min(TURN_DEGREES, Math.round(progress * 1000) / 1000));
    ui.handle.style.setProperty("--rotation", state.progress + 90 + "deg");
    if (canTurn(state.phase) && Math.abs(state.progress - before) > .001) {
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
    return { x: innerWidth / 2, y: innerHeight / 2 };
  }
  async function autoTurn(run: number) {
    phase("turning");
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
          if (!reduceMotion) {
            const torque = Math.sin(Math.PI * progress) ** 2;
            ui.machine.style.rotate = `${torque * (.16 + .05 * Math.sin(eased * 8 * Math.PI))}deg`;
          }
          const nextTooth = Math.floor(eased * 4);
          if (nextTooth > tooth && nextTooth < 4) {
            tooth = nextTooth;
            sound("crank");
            vibrate(5);
          }
          if (progress < 1) autoTurnFrame = requestAnimationFrame(frame);
          else resolve();
        };
        autoTurnFrame = requestAnimationFrame(frame);
      });
    };
    const targets = [145, TURN_DEGREES - 7];
    const durations = [720, 830];
    let from = state.progress;
    for (let index = 0; index < targets.length; index += 1) {
      if (state.skip || run !== state.run) break;
      await turnSegment(from, targets[index], durations[index]);
      from = targets[index];
      if (index < targets.length - 1 && !state.skip) await wait(170, run);
    }
    if (!state.skip && run === state.run && !reduceMotion) {
      const dial = ui.handle.querySelector<HTMLElement>(".handle-dial")!;
      await animate(dial, [{ transform: "rotate(443deg)" }, { transform: "rotate(450deg)" }],
        75, run, "cubic-bezier(.55,0,.9,.65)");
      dial.style.transform = "";
    }
    check(run);
    setTurn(TURN_DEGREES);
    ui.machine.style.removeProperty("rotate");
    if (!state.skip && !reduceMotion) ui.handle.classList.add("snapping");
    await wait(240, run);
    if (!state.skip) {
      ui.machine.classList.add("latched");
      sound("detent");
      vibrate(10);
      await wait(760, run);
    }
    phase("drawing");
    pile.stopMix();
  }
  const coin = createCoinFlow({
    canDraw: count => weeklyRemaining >= count && (!preview || previewStock(readPreview()) >= count),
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
    onInserted: async run => {
      state.refundDue = true;
      const cost = COIN_COST * state.drawCount;
      points(-cost);
      ui.machine.classList.remove("latched");
      phase("ready");
      setTurn(0);
      ui.liveRegion.textContent = `コインが入りました。${cost}ポイントを使いました。`;
      await wait(460, run);
      await draw(run);
    },
  });
  async function requestResult(run: number, colors: CapsuleColor[]) {
    if (drawGateway.remote) {
      const controller = new AbortController();
      state.request = controller;
      const timeout = setTimeout(() => controller.abort(), 9000);
      try {
        const result = await drawGateway.draw(colors, state.drawCount, controller.signal);
        check(run);
        return result;
      } finally {
        clearTimeout(timeout);
        if (state.request === controller) state.request = null;
      }
    }
    await wait(220, run);
    if (preview) return drawPreview(state.drawCount);
    const type = ui.demoMode.value;
    if (type === "error") throw new Error("Simulated connection error");
    if (type !== "random") return { results: colors.map(() => normalizeDrawResult({ type })), points: undefined };
    return drawGateway.draw(colors, state.drawCount);
  }
  const { ejectAndReveal, ejectBatch, hideReveal } = createCapsuleAnimation({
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
  async function draw(run: number) {
    const count = state.drawCount;
    let committed: DrawResult[] | undefined;
    try {
      let demoColors: CapsuleColor[] | undefined;
      const turn = autoTurn(run);
      // The coin has been inserted, so Rails can settle the draw while the lever turns.
      const result = drawGateway.remote ? requestResult(run, []) : turn.then(() => {
        if (!preview && ui.demoMode.value === "random") {
          demoColors = Array.from({ length: count }, () => pile.randomColor());
        }
        return requestResult(run, demoColors ?? Array<CapsuleColor>(count).fill("gray"));
      });
      const [motion, response] = await Promise.allSettled([
        turn,
        result,
      ]);
      check(run);
      if (motion.status === "rejected") throw motion.reason;
      if (response.status === "rejected") throw response.reason;
      const { results, points: remaining, notice } = response.value;
      weeklyRemaining = response.value.weeklyRemaining ?? weeklyRemaining;
      committed = results;
      saveResults(results, remaining);
      ui.machine.style.removeProperty("rotate");
      const paints = results.map((result, index) => {
        const color = demoColors?.[index] ?? result.color;
        const selected = pile.selectNext(color);
        const paint = selected === color ? pile.selectedPaint() : null;
        const removed = pile.take(selected);
        refillColor = count === 1 ? removed : undefined;
        return paint ?? capsulePalette[color];
      });
      if (count === 1) {
        prepareResult(results[0]);
        if (!state.skip) await ejectAndReveal(results[0], paints[0], run);
      } else if (!state.skip && !reduceMotion) {
        await ejectBatch(results, paints, run);
      }
      check(run);
      showResult(results, count === 1 && !state.skip && !reduceMotion && isPrizeKind(results[0].type), notice);
    } catch (error) {
      if (run !== state.run) return;
      pile.stopMix();
      pile.clearSelection();
      ui.machine.style.removeProperty("rotate");
      hideReveal();
      if (committed) {
        showResult(committed);
        return;
      }
      const cost = COIN_COST * count;
      if (state.refundDue) {
        state.refundDue = false;
        points(cost);
      }
      phase("error");
      say(error instanceof DrawRejected ? error.message : "つながりませんでした。もう一度");
      toast(error instanceof DrawRejected ? error.message : `${cost} ptを戻しました`);
    }
  }
  function saveResults(results: DrawResult[], remaining?: number) {
    state.refundDue = false;
    points(typeof remaining === "number" && !unlimitedPoints
      ? remaining - state.points
      : results.filter(result => result.type === "none").length);
    if (window.SAKITO_COLLECTION_URL) return;
    const obtained = new Date().toISOString();
    for (const result of results) {
      if (isPrizeKind(result.type)) {
        state.tickets.unshift({ ...result, type: result.type, obtained });
      }
    }
    state.tickets = state.tickets.slice(0, 100);
    saveTickets();
    ui.collectionCount.textContent = String(state.tickets.length);
  }
  function prepareResult(result: DrawResult) {
    const isPointReward = result.type === "none";
    const isPrize = isPrizeKind(result.type);
    if (isPrize) {
      writePrizeTitle(ui.resultTitle, result.title);
    } else {
      ui.resultTitle.textContent = isPointReward ? "+1 pt獲得" : "景品・ポイントなし";
    }
    ui.resultKind.textContent = result.type === "gold"
      ? "大当たり"
      : isPrize ? "引換券を獲得" : "はずれ";
    ui.resultStore.textContent = isPrize && result.store ? "利用場所： " + result.store : result.store;
    ui.resultExpiry.textContent = isPrize ? "チケット一覧に保存 · 有効期限 " + result.expiry : "";
    ui.resultTicket.dataset.outcome = result.type;
    ui.resultTicket.toggleAttribute("data-hide-crest", result.title === "KITランチ");
    ui.resultCollectionButton.hidden = !isPrize;
  }
  function showResult(results: DrawResult[], zoomTicket = false, notice?: string | null) {
    if (state.phase === "result") return;
    const batch = results.length > 1;
    ui.resultTicket.hidden = batch;
    ui.batchResult.hidden = !batch;
    ui.resultDialog.classList.toggle("batch-dialog", batch);
    ui.resultDialog.classList.toggle("ticket-only-dialog", !batch);
    const actions = ui.againButton.closest<HTMLElement>(".result-actions");
    if (actions) actions.hidden = !batch;
    if (notice) {
      const status = document.createElement("p");
      status.className = "gacha-bonus-notice";
      status.textContent = notice;
      ui.resultDialog.append(status);
      ui.resultDialog.addEventListener("close", () => status.remove(), { once: true });
    }
    ui.resultDialog.setAttribute("aria-labelledby", batch ? "batchResultTitle" : "resultTitle");
    if (batch) {
      ui.batchTickets.replaceChildren(...results.map(result => {
        const ticket = document.createElement("li");
        ticket.className = "result-ticket";
        ticket.dataset.outcome = result.type;
        const title = document.createElement("strong");
        const detail = document.createElement("small");
        const prize = isPrizeKind(result.type);
        writePrizeTitle(title, result.title);
        detail.textContent = prize ? `${result.store} · ${result.expiry}まで` : result.store;
        ticket.append(title, detail);
        return ticket;
      }));
      ui.resultCollectionButton.hidden = !results.some(result => isPrizeKind(result.type));
    }
    const count = repeatCount();
    const cost = document.createElement("span");
    cost.textContent = `${COIN_COST * count} pt`;
    ui.againButton.replaceChildren(count === 10 ? "もう一度10連" : batch ? "通常ガチャを回す" : "もう一回", cost);
    ui.againButton.hidden = weeklyRemaining < count;
    repeatLimitLink.hidden = !ui.againButton.hidden;
    if (!repeatLimitLink.hidden) repeatLimitLink.textContent = weeklyLimitMessage(weeklyRemaining);
    ui.againButton.disabled = state.points < COIN_COST * count || weeklyRemaining < count
      || Boolean(preview && previewStock(readPreview()) < count);
    const source = ui.revealedTicket.querySelector<HTMLElement>(".result-ticket");
    const from = zoomTicket && !ui.revealLayer.hidden && source
      ? source.getBoundingClientRect() : null;
    const ticket = source && from?.width && from.height ? source.cloneNode(true) as HTMLElement : null;
    const sourceStyle = ticket && source ? getComputedStyle(source) : null;
    const padding = sourceStyle
      ? [sourceStyle.paddingTop, sourceStyle.paddingRight, sourceStyle.paddingBottom, sourceStyle.paddingLeft].map(parseFloat)
      : null;
    ui.resultTicket.style.aspectRatio = from?.width && from.height
      ? `${from.width} / ${from.height}` : "";
    movePaper(ui.revealLayer, ui.resultDialog);
    ui.resultDialog.addEventListener("close", () => stopPaper(ui.resultDialog), { once: true });
    hideReveal();
    phase("result");
    if (ticket) ui.resultDialog.classList.add("ticket-arrival", "ticket-in-flight");
    ui.resultDialog.showModal();
    if (ticket && from && padding) {
      const content = document.createElement("div");
      const labels = [ui.resultKind, ui.resultTitle, ui.resultStore, ui.resultExpiry];
      ui.resultKind.before(content);
      content.append(...labels);
      const labelScale = ui.resultTicket.getBoundingClientRect().width / from.width;
      content.style.zoom = String(labelScale);
      ui.resultTicket.style.padding = padding.map(value => `${value * labelScale}px`).join(" ");
      ui.resultDialog.addEventListener("close", () => {
        content.replaceWith(...labels);
        ui.resultTicket.style.removeProperty("padding");
      }, { once: true });
      const to = ui.resultTicket.getBoundingClientRect();
      ticket.removeAttribute("id");
      ticket.querySelectorAll("[id]").forEach(element => element.removeAttribute("id"));
      ticket.setAttribute("aria-hidden", "true");
      Object.assign(ticket.style, {
        position: "fixed", inset: "auto", left: `${from.left}px`, top: `${from.top}px`,
        width: `${from.width}px`, height: `${from.height}px`, margin: "0",
        transform: "none", transformOrigin: "top left", opacity: "1",
        animation: "none", transition: "none", pointerEvents: "none", zIndex: "2",
        visibility: "visible", boxSizing: "border-box",
      });
      ui.resultDialog.append(ticket);
      const timing = { duration: 580, easing: "cubic-bezier(.2,.75,.3,1)" };
      const scale = Math.min(to.width / from.width, to.height / from.height);
      const x = to.left + (to.width - from.width * scale) / 2 - from.left;
      const y = to.top + (to.height - from.height * scale) / 2 - from.top;
      const movement = `translate(${x}px, ${y}px) scale(${scale})`;
      const zoom = ticket.animate([
        { transform: "none" },
        { transform: movement },
      ], timing);
      const cleanup = () => {
        ticket.remove();
        ui.resultDialog.classList.remove("ticket-in-flight");
        if (ui.resultDialog.open) ui.closeResultButton.focus({ preventScroll: true });
      };
      ui.resultDialog.addEventListener("close", () => {
        ui.resultDialog.classList.remove("ticket-arrival");
        zoom.cancel();
      }, { once: true });
      void zoom.finished.then(cleanup, cleanup);
      return;
    }
    requestAnimationFrame(() => ui.closeResultButton.focus({ preventScroll: true }));
  }
  function repeatCount() {
    if (selectedCount) return selectedCount;
    return !singleDrawOnly && state.drawCount === 10 && state.points >= COIN_COST * 10 ? 10 : 1;
  }
  function finishResult() {
    if (state.phase !== "result") return;
    ui.resultDialog.close();
    state.skip = false;
    phase("idle");
    setTurn(0);
    pile.refill(refillColor);
    say("");
    const startButton = selectedCount === 10 ? ui.batchButton : ui.coinButton;
    if (!startButton.hidden && !startButton.disabled) startButton.focus({ preventScroll: true });
    else if (!playLimitLink.hidden) playLimitLink.focus({ preventScroll: true });
  }
  on(ui.closeResultButton, "click", finishResult);
  on(ui.resultDialog, "cancel", e => {
    e.preventDefault();
    finishResult();
  });
  on(ui.againButton, "click", () => {
    if (ui.againButton.disabled) return;
    const count = repeatCount();
    finishResult();
    coin.spawn(count).catch(() => {});
  });
  function openCollection() {
    if (preview) {
      window.location.assign("/user/prizes");
      return;
    }
    if (window.SAKITO_COLLECTION_URL) {
      (window.top ?? window).location.assign(window.SAKITO_COLLECTION_URL);
      return;
    }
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
      writePrizeTitle(title, ticket.title);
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
  function skipAnimation() {
    if (ui.skipButton.disabled) return;
    ui.handle.classList.remove("snapping");
    state.skip = true;
    ui.machine.classList.remove("latched");
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(0);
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
  }
  on(ui.skipButton, "click", skipAnimation);
  on(document, "click", () => {
    if (state.drawCount === 1 && state.phase === "reveal" && ui.heroCapsule.matches('.split:is([data-outcome="gold"], [data-outcome="normal"])')) {
      skipAnimation();
    }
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
    if (canCancelCoin(state.phase)) {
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
  ui.collectionCount.hidden = Boolean(window.SAKITO_COLLECTION_URL);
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
    ui.machine.style.removeProperty("rotate");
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
    if (state.phase === "reveal" && state.drawCount === 1) {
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
    ui.coinEdge.replaceChildren();
    ui.resultDialog.close();
    ui.collectionDialog.close();
    ui.settingsPanel.hidden = true;
    ui.settingsButton.setAttribute("aria-expanded", "false");
    ui.toast.hidden = true;
    ui.machine.style.removeProperty("rotate");
    balance.classList.remove("spent");
    ui.coinGesture.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    document.body.dataset.phase = "idle";
    document.body.classList.remove("dragging");
    document.body.style.overflow = "";
    say("");
    audio.dispose();
  };
}
