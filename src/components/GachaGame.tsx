import { CoinFlightScene } from "@/components/CoinFlightScene";
import { GachaHeader } from "@/components/gacha/GachaHeader";
import { GachaMachine } from "@/components/gacha/GachaMachine";
import { GachaOverlays } from "@/components/gacha/GachaOverlays";
import { GachaController } from "@/components/GachaController";

export function GachaGame({ previewCount, softFinish = Boolean(previewCount) }: {
  previewCount?: 1 | 10;
  softFinish?: boolean;
} = {}) {
  return (
    <>
      <GachaController />
      <CoinFlightScene softFinish={softFinish} />
      <GachaHeader />
      <GachaMachine previewCount={previewCount} />
      <GachaOverlays />
    </>
  );
}
