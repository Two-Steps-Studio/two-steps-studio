"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { seasonOf } from "@/lib/season";
import { UI_PREFS_EVENT, seasonalOff, snowSettleOn } from "@/lib/storage";

// Loaded only when it will run, so visitors outside winter (or with the
// effect off) never download it.
const SeasonalSnow = dynamic(() => import("./SeasonalSnow"), { ssr: false });

/** Snow in winter; off with "Animacje", "Efekty pór roku" or the OS reduce-motion setting. It settles on the page only with "Śnieg osiada na stronie". */
export function SeasonalEffects({ motionOff }: { motionOff: boolean }) {
  const [on, setOn] = useState(false);
  const [settle, setSettle] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setOn(seasonOf(new Date()) === "winter" && !seasonalOff() && !reduce.matches);
      setSettle(snowSettleOn());
    };
    sync();
    window.addEventListener(UI_PREFS_EVENT, sync);
    window.addEventListener("storage", sync);
    reduce.addEventListener("change", sync);
    return () => {
      window.removeEventListener(UI_PREFS_EVENT, sync);
      window.removeEventListener("storage", sync);
      reduce.removeEventListener("change", sync);
    };
  }, []);
  return on && !motionOff ? <SeasonalSnow settle={settle} /> : null;
}
