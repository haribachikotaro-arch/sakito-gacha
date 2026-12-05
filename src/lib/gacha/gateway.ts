import { drawForCapsule, normalizeDrawResult } from "./catalog";
import type { CapsuleColor, DrawResult } from "./types";

export function createDrawGateway() {
  const endpoint = window.SAKITO_DRAW_ENDPOINT;

  return {
    remote: Boolean(endpoint),
    async draw(color: CapsuleColor, signal?: AbortSignal): Promise<DrawResult> {
      if (!endpoint) return drawForCapsule(color);

      const csrfToken = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content;
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
        },
        body: JSON.stringify({ cost: 10 }),
        signal,
      });

      if (!response.ok) throw new Error("Draw unavailable");
      return normalizeDrawResult(await response.json());
    },
  };
}
