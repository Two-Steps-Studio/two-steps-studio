"use client";

import { useState } from "react";
import { Dices, Trophy, Users } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useLanguage } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";
import { EasingTool } from "./EasingTool";
import { DropChanceTool } from "./GameDesignTools";
import { ToolGroups } from "./ToolGroups";
import { EsportTools } from "./EsportTools";
import { randomInt, shuffle } from "./random";
import { CopyButton, Segmented, ToolCard } from "./shared";

const actionButton = "rounded-xl border-[var(--border-color)]";
const resultBox = "rounded-2xl border border-[var(--border-color)] bg-[var(--surface)] p-4";

/* ------------------------------------ Dice -------------------------------------- */

const DICE = ["4", "6", "8", "10", "12", "20", "100"] as const;
type Die = (typeof DICE)[number];

function DiceTool() {
  const { t } = useLanguage();
  const [sides, setSides] = useState<Die>("6");
  const [count, setCount] = useState(2);
  const [rolls, setRolls] = useState<number[]>([]);
  const [coin, setCoin] = useState<"heads" | "tails" | null>(null);
  // Bumped on every roll so the result re-mounts and replays its pop-in even
  // when the numbers happen to come out identical.
  const [rollId, setRollId] = useState(0);

  const roll = () => {
    setRolls(Array.from({ length: count }, () => randomInt(Number(sides)) + 1));
    setCoin(null);
    setRollId((n) => n + 1);
  };
  const flip = () => {
    setCoin(randomInt(2) === 0 ? "heads" : "tails");
    setRolls([]);
    setRollId((n) => n + 1);
  };

  return (
    <ToolCard title={t.devTools.diceTitle} description={t.devTools.diceDesc}>
      <Segmented options={DICE.map((d) => ({ value: d, label: `d${d}` }))} value={sides} onChange={setSides} label={t.devTools.diceSides} />
      <div className="space-y-2">
        <Label>{t.devTools.diceCount}: {count}</Label>
        <Slider value={[count]} onValueChange={([v]) => setCount(v)} min={1} max={10} step={1} aria-label={t.devTools.diceCount} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className={actionButton} onClick={roll}>
          <Dices /> {t.devTools.diceRoll} {count}d{sides}
        </Button>
        <Button type="button" variant="outline" className={actionButton} onClick={flip}>
          {t.devTools.coinFlip}
        </Button>
      </div>
      <div aria-live="polite">
        {rolls.length > 0 && (
          <div key={`d${rollId}`} className={cn(resultBox, "animate-in fade-in-0 zoom-in-95 duration-200")}>
            <div className="flex flex-wrap gap-2">
              {rolls.map((r, i) => (
                <span key={i} className="grid size-11 place-items-center rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)] font-mono text-lg font-bold text-[var(--text)]">
                  {r}
                </span>
              ))}
            </div>
            {rolls.length > 1 && (
              <p className="mt-3 text-sm text-[var(--text-muted)]">
                {t.devTools.diceTotal}: <span className="font-mono text-lg font-bold text-[var(--text)]">{rolls.reduce((a, b) => a + b, 0)}</span>
              </p>
            )}
          </div>
        )}
        {coin && (
          <p key={`c${rollId}`} className="mt-3 animate-in fade-in-0 zoom-in-95 text-center text-2xl font-bold text-[var(--text)] duration-200">
            {coin === "heads" ? t.devTools.coinHeads : t.devTools.coinTails}
          </p>
        )}
      </div>
    </ToolCard>
  );
}

/* ------------------------------- Picker & teams --------------------------------- */

function PickerTool() {
  const { t } = useLanguage();
  const [names, setNames] = useState("");
  const [teamCount, setTeamCount] = useState(2);
  const [winner, setWinner] = useState<string | null>(null);
  const [teams, setTeams] = useState<string[][]>([]);
  const [drawId, setDrawId] = useState(0);

  const list = names.split("\n").map((n) => n.trim()).filter(Boolean);

  const pick = () => {
    setTeams([]);
    setWinner(list[randomInt(list.length)]);
    setDrawId((n) => n + 1);
  };
  // Shuffle once, then deal round-robin so team sizes differ by at most 1.
  const split = () => {
    const dealt: string[][] = Array.from({ length: teamCount }, () => []);
    shuffle(list).forEach((name, i) => dealt[i % teamCount].push(name));
    setWinner(null);
    setTeams(dealt);
    setDrawId((n) => n + 1);
  };

  const teamsText = teams.map((team, i) => `${t.devTools.pickerTeam} ${i + 1}: ${team.join(", ")}`).join("\n");

  return (
    <ToolCard title={t.devTools.pickerTitle} description={t.devTools.pickerDesc}>
      <div className="space-y-2">
        <Label htmlFor="dt-picker">{t.devTools.pickerNames} ({list.length})</Label>
        <Textarea id="dt-picker" value={names} onChange={(e) => setNames(e.target.value)} rows={5} placeholder={"Ania\nBartek\nCyryl\nDaria"} />
      </div>
      <div className="space-y-2">
        <Label>{t.devTools.pickerTeams}: {teamCount}</Label>
        <Slider value={[teamCount]} onValueChange={([v]) => setTeamCount(v)} min={2} max={8} step={1} aria-label={t.devTools.pickerTeams} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className={actionButton} onClick={pick} disabled={list.length < 2}>
          <Trophy /> {t.devTools.pickerPick}
        </Button>
        <Button type="button" variant="outline" className={actionButton} onClick={split} disabled={list.length < teamCount}>
          <Users /> {t.devTools.pickerSplit}
        </Button>
      </div>
      <div aria-live="polite">
        {winner && (
          <div key={drawId} className={cn(resultBox, "animate-in fade-in-0 zoom-in-95 text-center duration-200")}>
            <p className="text-xs text-[var(--text-muted)]">{t.devTools.pickerWinner}</p>
            <p className="text-3xl font-bold text-[var(--text)]">{winner}</p>
          </div>
        )}
        {teams.length > 0 && (
          <div key={drawId} className="animate-in fade-in-0 space-y-3 duration-200">
            <div className="grid gap-2 sm:grid-cols-2">
              {teams.map((team, i) => (
                <div key={i} className={resultBox}>
                  <p className="mb-1 text-xs font-bold text-[var(--text-muted)]">{t.devTools.pickerTeam} {i + 1}</p>
                  <p className="text-sm text-[var(--text)]">{team.join(", ")}</p>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <CopyButton value={teamsText} />
            </div>
          </div>
        )}
      </div>
    </ToolCard>
  );
}

export function GameTools() {
  const { t } = useLanguage();
  return (
    <ToolGroups
      tab="games"
      groups={[
        { id: "party", title: t.devTools.catGamesParty, content: <><DiceTool /><PickerTool /></> },
        { id: "esport", title: t.devTools.catGamesEsport, content: <EsportTools /> },
        { id: "gamedev", title: t.devTools.catGamesDesign, content: <><DropChanceTool /><EasingTool /></> },
      ]}
    />
  );
}
