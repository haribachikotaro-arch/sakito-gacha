"use client";

import { useEffect } from "react";
import { initializeGacha } from "@/lib/gacha/controller";

/** Mounts the imperative game controller after the static page markup is hydrated. */
export function GachaController() {
  useEffect(() => initializeGacha(), []);
  return null;
}
