import type { CapsuleColor, DrawKind, PrizeKind, SavedTicket } from "./types";

const STORAGE_PREFIX = "sakito-v3-";
export const preferences = {
  read(key: string, fallback: unknown = null): unknown {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_PREFIX + key) ?? "null") ?? fallback;
    } catch {
      return fallback;
    }
  },
  write(key: string, value: unknown): void {
    try { localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value)); } catch {}
  },
  remove(key: string): void {
    try { localStorage.removeItem(STORAGE_PREFIX + key); } catch {}
  }
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isPrizeKind(value: unknown): value is PrizeKind {
  return value === "gold" || value === "normal";
}

export function isDrawKind(value: unknown): value is DrawKind {
  return isPrizeKind(value) || value === "none" || value === "miss";
}

export function isCapsuleColor(value: unknown): value is CapsuleColor {
  return typeof value === "string" && ["gold", "black", "gray", "blue", "orange", "green", "red", "purple"].includes(value);
}

export function readTickets(): SavedTicket[] {
  const account = preferences.read("account");
  const storedTickets = preferences.read("tickets", isRecord(account) ? account.tickets : []);
  if (!Array.isArray(storedTickets)) return [];

  return storedTickets.filter((ticket): ticket is Record<string, unknown> & { title: string } =>
    isRecord(ticket) && typeof ticket.title === "string"
  ).map(ticket => ({
    type: isPrizeKind(ticket.type) ? ticket.type : "normal",
    color: isCapsuleColor(ticket.color) ? ticket.color : "blue",
    title: ticket.title,
    store: typeof ticket.store === "string" ? ticket.store : "",
    expiry: typeof ticket.expiry === "string" ? ticket.expiry : "",
    obtained: typeof ticket.obtained === "string" ? ticket.obtained : undefined,
  }));
}
