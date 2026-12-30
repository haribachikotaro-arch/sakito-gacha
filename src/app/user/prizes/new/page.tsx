"use client";

import { useEffect, useRef, useState } from "react";
import { prizeList as prizes } from "@/lib/gacha/catalog";
import {
  BONUS_INTERVAL,
  PREVIEW_START_POINTS,
  PREVIEW_WIN_RATE,
  previewStock,
  readPreview,
  resetPreview,
  WEEKLY_DRAW_LIMIT,
} from "@/lib/gacha/preview";
import { COIN_COST } from "@/lib/gacha/types";

export default function PrizeSelection() {
  const [preview, setPreview] = useState<ReturnType<typeof readPreview>>();
  const [resetMessage, setResetMessage] = useState("");
  const confirmation = useRef<HTMLDialogElement>(null);
  const prizeList = useRef<HTMLDialogElement>(null);
  const prizeRate = useRef<HTMLDialogElement>(null);
  const resetDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const refresh = () => setPreview(readPreview());
    refresh();
    window.addEventListener("pageshow", refresh);
    return () => window.removeEventListener("pageshow", refresh);
  }, []);

  const points = preview?.points ?? 0;
  const remaining = Math.max(0, WEEKLY_DRAW_LIMIT - (preview?.draws ?? 0));
  const stock = preview ? previewStock(preview) : 0;
  const single = Boolean(preview && remaining >= 1 && points >= COIN_COST && stock >= 1);
  const ten = Boolean(preview && remaining >= 10 && points >= COIN_COST * 10 && stock >= 10);

  return (
    <section className="sakito-selection">
      <h1>引換券ガチャ</h1>
      <p>ガチャ1回あたり{COIN_COST}ポイントを消費します。</p>
      <p>累計{BONUS_INTERVAL}回ごとにボーナスチケットがもらえます。</p>
      <p>1週間に{WEEKLY_DRAW_LIMIT}回まで引くことができます。</p>
      {preview && <p>今週はあと{remaining}回引けます。</p>}
      {preview && !remaining && <p role="status">今週のガチャ回数の上限に達しました</p>}
      {preview && remaining > 0 && stock === 0 && <p role="status">今週の引換券はすべて排出されました</p>}
      {preview && remaining > 0 && stock > 0 && points < COIN_COST && <p role="status">ポイントが不足しています</p>}
      <div className="sakito-selection-actions">
        <div className="sakito-draw-options">
          {single ? (
            <a className="sakito-action" href="/user/prizes/animation?count=1">
              1回回す <small>{points}ポイント → {points - COIN_COST}ポイント</small>
            </a>
          ) : <button className="sakito-action" disabled>1回回す</button>}
          <button className="sakito-action" disabled={!ten} onClick={() => confirmation.current?.showModal()}>
            10連で回す
            {ten && <small>{points}ポイント → {points - COIN_COST * 10}ポイント</small>}
            {preview && !ten && <small>{remaining < 10 ? `今週あと${remaining}回のため不可` : stock < 10 ? "在庫が足りません" : `${COIN_COST * 10}ポイント必要です`}</small>}
          </button>
        </div>
        <button className="sakito-action sakito-list-action" onClick={() => prizeList.current?.showModal()}>
          引換券排出一覧
        </button>
        <button className="sakito-action sakito-list-action" onClick={() => prizeRate.current?.showModal()}>
          排出確率
        </button>
      </div>
      <button className="sakito-preview-reset" disabled={!preview} onClick={() => resetDialog.current?.showModal()}>
        プレビューのポイントと回数を戻す
      </button>
      {resetMessage && <p role="status">{resetMessage}</p>}

      <dialog ref={confirmation} className="sakito-selection-dialog">
        <h2>10連ガチャの確認</h2>
        <p>{COIN_COST * 10}ポイントを消費し、今週の回数を10回分使います。</p>
        <p>{points}ポイント → {points - COIN_COST * 10}ポイント / 今週あと{remaining}回 → {remaining - 10}回</p>
        <div className="sakito-dialog-actions">
          <button type="button" onClick={() => confirmation.current?.close()}>キャンセル</button>
          <a className="sakito-action" href="/user/prizes/animation?count=10">10連で回す</a>
        </div>
      </dialog>

      <dialog ref={prizeList} className="sakito-selection-dialog">
        <h2>引換券排出一覧</h2>
        {["ラテラ", "アクア"].map(store => (
          <section key={store} className="sakito-prize-group">
            <h3>{store}</h3>
            <ul>{prizes.filter(prize => prize.store === store).map(prize => (
              <li key={prize.title}>{prize.title}</li>
            ))}</ul>
          </section>
        ))}
        <button onClick={() => prizeList.current?.close()}>閉じる</button>
      </dialog>
      <dialog ref={prizeRate} className="sakito-selection-dialog">
        <h2>排出確率</h2>
        <p>プレビューの当選確率：{PREVIEW_WIN_RATE * 100}%</p>
        <button onClick={() => prizeRate.current?.close()}>閉じる</button>
      </dialog>
      <dialog ref={resetDialog} className="sakito-selection-dialog">
        <h2>プレビューをリセット</h2>
        <p>{PREVIEW_START_POINTS}ポイントと今週{WEEKLY_DRAW_LIMIT}回の状態に戻し、プレビュー用の景品在庫を補充します。引換券と累計回数は残ります。</p>
        <div className="sakito-dialog-actions">
          <button type="button" onClick={() => resetDialog.current?.close()}>キャンセル</button>
          <button className="sakito-action" onClick={() => {
            setPreview(resetPreview());
            setResetMessage(`${PREVIEW_START_POINTS}ポイント、今週あと${WEEKLY_DRAW_LIMIT}回に戻しました。`);
            resetDialog.current?.close();
          }}>リセットする</button>
        </div>
      </dialog>
    </section>
  );
}
