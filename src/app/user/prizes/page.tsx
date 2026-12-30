"use client";

import { useEffect, useState } from "react";
import { readTickets } from "@/lib/gacha/preferences";
import { BONUS_INTERVAL, readPreview } from "@/lib/gacha/preview";

export default function MyPrizesPage() {
  const [data, setData] = useState<{ tickets: ReturnType<typeof readTickets>; bonuses: number }>();

  useEffect(() => {
    const refresh = () => setData({
      tickets: readTickets(),
      bonuses: Math.floor(readPreview().totalDraws / BONUS_INTERVAL),
    });
    refresh();
    window.addEventListener("pageshow", refresh);
    return () => window.removeEventListener("pageshow", refresh);
  }, []);

  return (
    <section className="sakito-selection">
      <h1>マイ引換券</h1>
      {data && <>
        <p>ボーナスチケット（プレビュー）：{data.bonuses}枚</p>
        {data.tickets.length ? (
          <ul className="sakito-ticket-list">
            {data.tickets.map((ticket, index) => (
              <li key={`${ticket.obtained}-${index}`}>
                <strong>{ticket.title}</strong>
                <small>{ticket.store}・有効期限 {ticket.expiry}</small>
              </li>
            ))}
          </ul>
        ) : <p>まだ引換券はありません。</p>}
      </>}
      <a href="/user/prizes/new">ガチャ選択画面に戻る</a>
    </section>
  );
}
