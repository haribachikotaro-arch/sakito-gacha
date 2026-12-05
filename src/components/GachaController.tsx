"use client";

import { useEffect } from "react";
import { initializeGacha } from "@/lib/gacha/controller";

// Start the imperative game logic only after the static markup is hydrated.
export function GachaController() {
  useEffect(() => initializeGacha(), []);
  return null;
}
