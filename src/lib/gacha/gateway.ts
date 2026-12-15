import { drawForCapsule, normalizeDrawResult } from "./catalog";
import { COIN_COST, type CapsuleColor, type DrawCount, type DrawResult } from "./types";

export interface DrawResponse {
  results: DrawResult[];
  points?: number;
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

      if (!response.ok) throw new Error("Draw unavailable");
      const payload = await response.json();
      const results = count === 1 ? [payload] : payload.results;
      if (!Array.isArray(results) || results.length !== count) throw new Error("Invalid draw count");
      return {
        results: results.map(normalizeDrawResult),
        points: typeof payload.points === "number" ? payload.points : undefined,
      };
    },
  };
}
