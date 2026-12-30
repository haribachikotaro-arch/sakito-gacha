import { drawForCapsule, normalizeDrawResult } from "./catalog";
import { COIN_COST, type CapsuleColor, type DrawCount, type DrawResult } from "./types";

export interface DrawResponse {
  results: DrawResult[];
  points?: number;
  weeklyRemaining?: number;
  notice?: string;
}

export function createDrawGateway() {
  const endpoint = window.SAKITO_DRAW_ENDPOINT;

  return {
    remote: Boolean(endpoint),
    async draw(colors: CapsuleColor[], count: DrawCount, signal?: AbortSignal): Promise<DrawResponse> {
      if (!endpoint) return { results: colors.map(drawForCapsule) };

      const csrfToken = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content;
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
        },
        body: JSON.stringify(count === 1 ? { cost: COIN_COST } : { count }),
        signal,
      });

      if (!response.ok) {
        const error = response.status === 422 ? await response.json().catch(() => null) : null;
        if (typeof error?.error === "string") throw new DrawRejected(error.error);
        throw new Error("Draw unavailable");
      }
      const payload = await response.json();
      const results = count === 1 ? [payload] : payload.results;
      if (!Array.isArray(results) || results.length < 1 || results.length > count) throw new Error("Invalid draw count");
      return {
        results: results.map(normalizeDrawResult),
        points: typeof payload.points === "number" ? payload.points : undefined,
        weeklyRemaining: typeof payload.weekly_remaining === "number" ? payload.weekly_remaining : undefined,
        notice: typeof payload.notice === "string" ? payload.notice : undefined,
      };
    },
  };
}

export class DrawRejected extends Error {}
