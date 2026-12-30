import { redirect } from "next/navigation";
import { GachaGame } from "@/components/GachaGame";

export default async function AnimationPage({
  searchParams,
}: {
  searchParams: Promise<{ count?: string | string[] }>;
}) {
  const { count } = await searchParams;
  if (count !== "1" && count !== "10") redirect("/user/prizes/new");

  return (
    <>
      <link rel="preload" as="image" href="/gacha/cabinet.webp" />
      <div id="gacha-root" data-gacha-count={count} data-preview-count={count}>
        <GachaGame previewCount={count === "10" ? 10 : 1} />
      </div>
      <nav className="sakito-gacha-back" aria-label="ガチャの移動">
        <a href="/user/prizes/new">← ガチャ選択画面に戻る</a>
      </nav>
    </>
  );
}
