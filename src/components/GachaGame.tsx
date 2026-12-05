import { CoinFlightScene } from "@/components/CoinFlightScene";
import { GachaHeader } from "@/components/gacha/GachaHeader";
import { GachaMachine } from "@/components/gacha/GachaMachine";
import { GachaOverlays } from "@/components/gacha/GachaOverlays";
import { GachaController } from "@/components/GachaController";

export function GachaGame() {
  return (
    <>
      <GachaController />
      <CoinFlightScene />
      <GachaHeader />
      <GachaMachine />
      <GachaOverlays />
    </>
  );
}
