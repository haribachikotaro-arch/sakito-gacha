import { normalizeDrawResult, prizeList } from "./catalog";
import { DrawRejected, type DrawResponse } from "./gateway";
import { COIN_COST, type DrawCount, type DrawResult } from "./types";

const storageKey = "sakito-gacha-preview";
export const WEEKLY_DRAW_LIMIT = 20;
export const BONUS_INTERVAL = 7;
export const PREVIEW_WIN_RATE = .5;
export const PREVIEW_START_POINTS = WEEKLY_DRAW_LIMIT * COIN_COST;
const copiesPerPrize = 4;

interface PreviewProgress {
  points: number;
  draws: number;
  totalDraws: number;
  stockUsed: Record<string, number>;
}

function weekKey() {
  const date = new Date(Date.now() + 9 * 60 * 60 * 1000);
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
}

const initialProgress = (): PreviewProgress => ({
  points: PREVIEW_START_POINTS,
  draws: 0,
  totalDraws: 0,
  stockUsed: {},
});

let inMemory: (PreviewProgress & { week: string }) | undefined;

export function readPreview(): PreviewProgress {
  let saved = inMemory;
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) saved = JSON.parse(stored);
  } catch {
    // Keep the current session usable when browser storage is unavailable.
  }
  if (!saved) return initialProgress();
  const currentWeek = saved.week === weekKey();
  return {
    points: saved.points ?? PREVIEW_START_POINTS,
    draws: currentWeek ? saved.draws : 0,
    totalDraws: saved.totalDraws ?? saved.draws,
    stockUsed: currentWeek ? saved.stockUsed ?? {} : {},
  };
}

function savePreview(progress: PreviewProgress) {
  inMemory = { ...progress, week: weekKey() };
  try {
    localStorage.setItem(storageKey, JSON.stringify(inMemory));
  } catch {
    // Retain progress in memory for this page when storage is unavailable.
  }
}

export function resetPreview() {
  const progress = {
    ...initialProgress(),
    totalDraws: readPreview().totalDraws,
  };
  savePreview(progress);
  return progress;
}

export function previewStock(progress: PreviewProgress, prizeTitle?: string): number {
  if (prizeTitle) return Math.max(0, copiesPerPrize - (progress.stockUsed[prizeTitle] ?? 0));
  return prizeList.reduce((total, prize) => total + previewStock(progress, prize.title), 0);
}

export function weeklyLimitMessage(remaining: number) {
  return remaining > 0
    ? `今週は残り${remaining}回のため、10連は回せません`
    : "今週のガチャ回数の上限に達しました";
}

export function drawPreview(count: DrawCount): DrawResponse {
  const progress = readPreview();
  if (progress.draws + count > WEEKLY_DRAW_LIMIT) throw new DrawRejected(weeklyLimitMessage(WEEKLY_DRAW_LIMIT - progress.draws));
  if (progress.points < COIN_COST * count) throw new DrawRejected("ポイントが不足しています");

  const stock = previewStock(progress);
  if (!stock) throw new DrawRejected("今週の引換券はすべて排出されました");
  if (count === 10 && stock < 10) throw new DrawRejected("引換券の残りが少ないため、10連は引けません");

  const results: DrawResult[] = [];
  const expiry = new Date();
  const day = expiry.getDate();
  expiry.setDate(1);
  expiry.setMonth(expiry.getMonth() + 6);
  const lastDay = new Date(expiry.getFullYear(), expiry.getMonth() + 1, 0).getDate();
  expiry.setDate(Math.min(day, lastDay));

  for (let index = 0; index < count; index++) {
    const available = prizeList.flatMap(prize => Array.from({ length: previewStock(progress, prize.title) }, () => prize));
    if (!available.length) break;
    const prize = Math.random() < PREVIEW_WIN_RATE ? available[Math.floor(Math.random() * available.length)] : undefined;
    if (prize) {
      progress.stockUsed[prize.title] = (progress.stockUsed[prize.title] ?? 0) + 1;
      results.push({ ...prize, expiry: expiry.toLocaleDateString("ja-JP") });
    } else {
      results.push(normalizeDrawResult({ type: "miss" }));
    }
  }

  const previousBonus = Math.floor(progress.totalDraws / BONUS_INTERVAL);
  progress.totalDraws += results.length;
  progress.draws += results.length;
  progress.points -= COIN_COST * results.length;
  savePreview(progress);

  const messages: string[] = [];
  if (Math.floor(progress.totalDraws / BONUS_INTERVAL) > previousBonus) {
    messages.push(`累計${BONUS_INTERVAL}回ごとの特典として、ボーナスチケットを獲得しました。`);
  }
  if (results.length < count) messages.push(`引換券がなくなったため、${results.length}回で終了しました。`);

  return {
    results,
    points: progress.points,
    weeklyRemaining: WEEKLY_DRAW_LIMIT - progress.draws,
    notice: messages.join(" ") || undefined,
  };
}
