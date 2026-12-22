import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase-server';
import { sharedCache } from '@/lib/shared-cache';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const EMPTY = { online_users: 0, member_count: 0, total_members: 0, messages_today: 0, total_voice_minutes: 0, bot_online: false };

async function loadStats() {
  const supabase = createServiceClient();
  // messages_today stays Discord-only (bot-tracked counter, no website
  // equivalent) regardless of which stats source below ends up used.
  // Service client: discord_stats has RLS with no anon-read policy.
  // get_unified_stats: members/online combining Discord with the website's
  // own accounts/sessions - see db/migrations/add-unified-stats.sql. Falls
  // back to Discord-only numbers if that migration isn't deployed yet.
  const [{ data: discordStats, error: discordError }, { data: unified, error: unifiedError }] = await Promise.all([
    supabase
      .from('discord_stats')
      .select('member_count, online_users, messages_today, recorded_at')
      .order('recorded_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .rpc('get_unified_stats')
      .single<{ total_members: number; total_online: number; total_voice_minutes: number }>(),
  ]);
  if (unifiedError) console.error('get_unified_stats RPC error:', unifiedError.message);
  // Both failed: the database is down, keep showing the last known numbers.
  if (discordError && unifiedError) throw discordError;

  // The bot upserts this row every 60s - if the last write is more than
  // ~2.5x that interval old, it's a reasonable bet the bot is down
  // (crashed, container stopped, etc.) rather than just running slightly
  // behind schedule.
  const botOnline = discordStats?.recorded_at
    ? Date.now() - new Date(discordStats.recorded_at).getTime() < 150_000
    : false;
  const totalMembers = unifiedError ? (discordStats?.member_count || 0) : (unified?.total_members ?? 0);
  return {
    online_users: unifiedError ? (discordStats?.online_users || 0) : (unified?.total_online ?? 0),
    total_members: totalMembers,
    member_count: totalMembers,
    messages_today: discordStats?.messages_today || 0,
    total_voice_minutes: unifiedError ? 0 : (unified?.total_voice_minutes ?? 0),
    bot_online: botOnline,
  };
}

// Every open tab polls this once a minute (Sidebar) for numbers that change
// slowly, so one result is shared for a minute.
export async function GET() {
  try {
    return NextResponse.json(await sharedCache('api:stats', 60_000, loadStats));
  } catch (error) {
    console.error('Stats error:', error);
    return NextResponse.json(EMPTY);
  }
}
