import { createContext, use } from "react";
import type { AssetCard, Session } from "../../shared/api.ts";

export interface Ask { title: string; text?: string; action: string }

export interface AppContext {
  session: Session;
  /** Grows after every change; lists and details read again. */
  version: number;
  changed(): void;
  toast(text: string, bad?: boolean): void;
  ask(question: Ask): Promise<boolean>;
  /** Runs a change, says what went wrong, refreshes. True when it worked. */
  act(work: () => Promise<unknown>, done?: string): Promise<boolean>;
  editCollection(id: string | null, thenAdd?: string[]): void;
}

export interface PlayerContext {
  current: AssetCard | null;
  playing: boolean;
  /** 0 to 1 */
  progress: number;
  play(asset: AssetCard, from?: number): void;
  toggle(asset?: AssetCard): void;
}

export const App = createContext<AppContext | null>(null);
export const Player = createContext<PlayerContext | null>(null);

export const useApp = () => use(App)!;
export const usePlayer = () => use(Player)!;
