export type Phase = "idle" | "charging" | "coin" | "throwing"
  | "ready" | "turning" | "drawing" | "ejecting" | "reveal" | "result" | "error";

export type PrizeKind = "gold" | "normal";
export type DrawKind = PrizeKind | "none" | "miss";
export type CapsuleColor = "gold" | "black" | "gray" | "blue" | "orange" | "green" | "red" | "purple";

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
  points: number;
  tickets: SavedTicket[];
  sound: boolean;
  volume: number;
  progress: number;
  coinPointer: CoinPointer | null;
  run: number;
  result: DrawResult | null;
  skip: boolean;
  refundDue: boolean;
  animations: Set<Animation>;
  request: AbortController | null;
  autoTurning: boolean;
}

declare global {
  interface Window {
    SAKITO_DRAW_ENDPOINT?: string;
    SAKITO_INITIAL_POINTS?: number;
    SAKITO_UNLIMITED_POINTS?: boolean;
    webkitAudioContext?: typeof AudioContext;
  }
}
