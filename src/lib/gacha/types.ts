export type Phase = "idle" | "charging" | "coin" | "throwing"
  | "ready" | "turning" | "drawing" | "ejecting" | "reveal" | "result" | "error";

export type PrizeKind = "gold" | "normal";
export type DrawKind = PrizeKind | "none" | "miss";
export type CapsuleColor = "gold" | "black" | "gray" | "blue" | "orange" | "green" | "red" | "purple";
export type DrawCount = 1 | 10;
export const COIN_COST = 10;

export const canStartRound = (phase: Phase) => phase === "idle" || phase === "error";
export const canCancelCoin = (phase: Phase) => phase === "charging" || phase === "coin";
export const canTurn = (phase: Phase) => phase === "ready" || phase === "turning";

export interface DrawResult {
  type: DrawKind;
  color: CapsuleColor;
  title: string;
  store: string;
  expiry: string;
}

export interface SavedTicket extends Omit<DrawResult, "type"> {
  type: PrizeKind;
  obtained?: string;
}

export interface CoinPointer {
  id: number;
  startX: number;
  startY: number;
  startedAt: number;
}

export interface GachaState {
  phase: Phase;
  drawCount: DrawCount;
  points: number;
  tickets: SavedTicket[];
  sound: boolean;
  volume: number;
  progress: number;
  coinPointer: CoinPointer | null;
  run: number;
  skip: boolean;
  refundDue: boolean;
  animations: Set<Animation>;
  request: AbortController | null;
}

declare global {
  interface Window {
    SAKITO_DRAW_ENDPOINT?: string;
    SAKITO_INITIAL_POINTS?: number;
    SAKITO_WEEKLY_REMAINING?: number;
    SAKITO_UNLIMITED_POINTS?: boolean;
    SAKITO_SINGLE_DRAW_ONLY?: boolean;
    SAKITO_COLLECTION_URL?: string;
    SAKITO_SELECTED_DRAW_COUNT?: DrawCount;
    webkitAudioContext?: typeof AudioContext;
  }
}
