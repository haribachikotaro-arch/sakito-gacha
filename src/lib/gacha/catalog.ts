import { isDrawKind, isPrizeKind, isRecord } from "./preferences";
import type { CapsuleColor, DrawKind, DrawResult, PrizeKind } from "./types";

export const capsulePalette: Record<CapsuleColor, string> = {
  gold: "#ffce26",
  black: "#394965",
  gray: "#9ccce0",
  blue: "#299bff",
  orange: "#ff9026",
  green: "#25be65",
  red: "#ff4d5e",
  purple: "#a65aff",
};

type PrizeColor = Exclude<CapsuleColor, "gray" | "black">;
type Prize = Omit<DrawResult, "expiry" | "type"> & { type: PrizeKind };

const prizeCatalog: Record<PrizeColor, readonly Prize[]> = {
  gold: [
    { type: "gold", color: "gold", title: "KITランチ", store: "ラテラ" },
  ],
  purple: [
    { type: "normal", color: "purple", title: "カツカレー", store: "ラテラ" },
    { type: "normal", color: "purple", title: "カツ丼", store: "ラテラ" },
  ],
  red: [
    { type: "normal", color: "red", title: "ハーゲンダッツ", store: "アクア" },
  ],
  blue: [
    { type: "normal", color: "blue", title: "たまご丼", store: "ラテラ" },
    { type: "normal", color: "blue", title: "カレーライス", store: "ラテラ" },
  ],
  orange: [
    { type: "normal", color: "orange", title: "フライドチキン", store: "アクア" },
    { type: "normal", color: "orange", title: "唐揚げ", store: "アクア" },
  ],
  green: [
    { type: "normal", color: "green", title: "ドリンク（お茶・コーヒー・水）", store: "アクア" },
    { type: "normal", color: "green", title: "アイスクリーム（ハーゲンダッツ除く）", store: "アクア" },
  ],
};

export const prizeList = Object.values(prizeCatalog).flat();
const resultTemplates: Record<DrawKind, Omit<DrawResult, "expiry">> = {
  gold: prizeCatalog.gold[0],
  normal: prizeCatalog.purple[0],
  none: { type: "none", color: "gray", title: "+1 pt", store: "次のガチャに使えます" },
  miss: { type: "miss", color: "black", title: "景品なし", store: "ポイントは加算されません" },
};

export function normalizeDrawResult(value: unknown): DrawResult {
  if (!isRecord(value) || !isDrawKind(value.type)) throw new Error("Invalid draw result");
  const prize = isPrizeKind(value.type) && typeof value.title === "string"
    ? prizeList.find(item => item.title === value.title)
    : undefined;
  const base = prize ?? resultTemplates[value.type];
  const expiry = new Date();
  expiry.setDate(expiry.getDate() + 30);
  const storedExpiry = typeof value.expiry === "string" && value.expiry;

  return {
    ...base,
    expiry: storedExpiry || expiry.toLocaleDateString("ja-JP"),
  };
}

export function drawForCapsule(color: CapsuleColor): DrawResult {
  if (color === "gray") return normalizeDrawResult(resultTemplates.none);
  if (color === "black") return normalizeDrawResult(resultTemplates.miss);

  const prizes = prizeCatalog[color];
  return normalizeDrawResult(prizes[Math.floor(Math.random() * prizes.length)]);
}
export function writePrizeTitle(element: HTMLElement, title: string) {
  const match = title.trim().match(/^(.+?)\s*([（(][^）)]+[）)])$/u);
  if (!match) {
    element.textContent = title;
    return;
  }
  const qualifier = document.createElement("span");
  qualifier.className = "ticket-qualifier";
  qualifier.textContent = match[2];
  qualifier.style.setProperty("--qualifier-fit", `${98 / Array.from(match[2]).length}cqi`);
  element.replaceChildren(match[1], document.createElement("br"), qualifier);
}

