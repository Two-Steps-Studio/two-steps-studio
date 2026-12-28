"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useLanguage } from "@/hooks/use-translation";
import type { OnlinePoint } from "./types";

const AXIS = { stroke: "var(--text-muted)", fontSize: 14, tickLine: false, axisLine: false } as const;

export function OnlineChart({ data }: { data: OnlinePoint[] }) {
  const { t } = useLanguage();
  return (
    <div className="glass rounded-[var(--radius-card)] p-4 md:p-8">
      <ResponsiveContainer width="100%" height={420}>
        <AreaChart data={data} margin={{ left: -20, right: 8, top: 8 }}>
          <CartesianGrid stroke="var(--border-color)" vertical={false} />
          <XAxis dataKey="time" minTickGap={40} {...AXIS} />
          <YAxis allowDecimals={false} {...AXIS} />
          <Tooltip
            contentStyle={{ background: "var(--card-bg)", border: "1px solid var(--border-color)", borderRadius: 12, color: "var(--text)" }}
            itemStyle={{ color: "var(--text)" }}
          />
          <Area
            type="monotone"
            dataKey="online"
            name={t.dashboard.online}
            stroke="var(--color-ocean-art)"
            strokeWidth={3}
            fill="var(--ocean-bg)"
            fillOpacity={1}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
