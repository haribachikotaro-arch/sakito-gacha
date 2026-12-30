import { createCabinet } from "./cabinet";

﻿export function setupMachineView(machine: HTMLElement, signal: AbortSignal) {
  let orient: ReturnType<typeof createCabinet> | undefined;
  requestAnimationFrame(() => {
    if (signal.aborted) return;
    try {
      orient = createCabinet(machine, signal);
    } catch (error) {
      machine.classList.add("fallback-machine");
      console.warn("3D cabinet unavailable", error);
    }
  });
  let drag: { id: number; x: number; width: number } | undefined;
  const release = () => {
    if (!drag) return;
    const { id } = drag;
    drag = undefined;
    if (machine.hasPointerCapture(id)) machine.releasePointerCapture(id);
    machine.classList.remove("inspecting");
    orient?.(0);
  };
  machine.addEventListener("pointerdown", event => {
    if (document.body.dataset.phase !== "idle" || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    drag = { id: event.pointerId, x: event.clientX, width: machine.offsetWidth };
    machine.setPointerCapture(event.pointerId);
    machine.classList.add("inspecting");
  }, { signal });
  machine.addEventListener("pointermove", event => {
    if (!drag || event.pointerId !== drag.id) return;
    const yaw = 40 * Math.tanh((event.clientX - drag.x) * 1.8 / drag.width);
    orient?.(yaw);
  }, { signal });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    machine.addEventListener(type, event => {
      if (event.pointerId === drag?.id) release();
    }, { signal });
  }
  window.addEventListener("blur", release, { signal });
  signal.addEventListener("abort", release, { once: true });
  return release;
}
