import type { CapsuleColor, DrawResult, PrizeKind } from './types';

export const capsulePalette: Record<CapsuleColor, string> = {
    gold: "#d4a944", black: "#242923", gray: "#969c98",
    blue: "#6194b5", orange: "#d28b45", green: "#639263", red: "#bd6953", purple: "#9680ac"
  };

export const prizeTemplates: Record<PrizeKind, Omit<DrawResult, "expiry">> = {
    gold: { type: "gold", color: "gold", title: "KITランチ引換券", store: "ラテラ" },
    normal: { type: "normal", color: "black", title: "ドリンク券", store: "KITカフェテリア" },
    none: { type: "none", color: "gray", title: "+1 pt", store: "+1 pt" }
  };
