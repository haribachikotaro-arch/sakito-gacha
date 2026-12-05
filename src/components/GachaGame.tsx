import { CoinFlightScene } from "@/components/CoinFlightScene";
import { GachaHeader } from "@/components/gacha/GachaHeader";
import { GachaMachine } from "@/components/gacha/GachaMachine";
import { GachaOverlays } from "@/components/gacha/GachaOverlays";
import { GachaController } from "@/components/GachaController";
// Keep the page shell server-rendered; isolate browser-only initialization in its controller.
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
