export interface Stats {
  online_users: number;
  total_members: number;
  total_voice_minutes: number;
  messages_today: number;
  bot_online?: boolean;
}

export interface ActivityEvent {
  type: "join" | "leave" | "level_up" | "purchase" | "message";
  username: string;
  detail?: string | null;
  created_at: string;
}

export interface LeaderUser {
  id: string;
  username?: string | null;
  avatar_url?: string | null;
  level?: number | null;
  money?: number | null;
  online?: boolean;
}

/** One point of the 24-hour chart: website and Discord together. */
export interface OnlinePoint {
  time: string;
  online: number;
}
