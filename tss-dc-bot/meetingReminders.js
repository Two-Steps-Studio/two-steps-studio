// Team meetings (website: add-team-hub.sql, /team/<slug>). Every 5 minutes
// the bot looks for meetings starting within 15 minutes and posts one
// reminder in the chat of the team's voice channel (teams.discord_url),
// pinging the team's Discord role from role_mappings when there is one.
// Remembered in memory only: after a restart a meeting due within 15
// minutes may be reminded once more, which is harmless.

const INTERVAL_MS = 5 * 60_000;
const AHEAD_MS = 15 * 60_000;

// ── Pure rules (meetingReminders.test.js) ─────────────────────
/** "https://discord.com/channels/<guild>/<channel>" -> channel id, else null. */
function channelIdFromUrl(url) {
    const m = /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/channels\/\d+\/(\d{5,25})\/?$/.exec(url || '');
    return m ? m[1] : null;
}

/** The reminder text; roleId pings the team, if mapped. */
function reminderText(meeting, teamName, roleId, now) {
    const min = Math.max(1, Math.round((Date.parse(meeting.starts_at) - now) / 60_000));
    const ping = roleId ? `<@&${roleId}> ` : '';
    return `${ping}⏰ Za ${min} min spotkanie działu ${teamName}: **${meeting.title}** (${meeting.duration_min} min).`;
}

// ── Loop ──────────────────────────────────────────────────────
const reminded = new Set();
let lastRun = 0;

async function runMeetingReminders(client, supabase) {
    if (Date.now() - lastRun < INTERVAL_MS) return;
    lastRun = Date.now();
    const now = Date.now();
    const { data: meetings, error } = await supabase.from('team_meetings')
        .select('id, team_id, title, starts_at, duration_min')
        .gte('starts_at', new Date(now).toISOString())
        .lt('starts_at', new Date(now + AHEAD_MS).toISOString())
        .limit(20);
    if (error) {
        if (error.code !== 'PGRST205' && error.code !== '42P01') console.error('[MEETINGS]', error.message);
        return;
    }
    const due = (meetings || []).filter(m => !reminded.has(m.id));
    if (due.length === 0) return;

    const teamIds = [...new Set(due.map(m => m.team_id))];
    const [{ data: teams }, { data: roles }] = await Promise.all([
        supabase.from('teams').select('id, name, discord_url').in('id', teamIds),
        supabase.from('role_mappings').select('discord_role_id, team_id, team_role').in('team_id', teamIds).eq('team_role', 'member'),
    ]);
    for (const m of due) {
        reminded.add(m.id);
        const team = (teams || []).find(t => t.id === m.team_id);
        const channelId = channelIdFromUrl(team?.discord_url);
        if (!team || !channelId) continue;
        const channel = await client.channels.fetch(channelId).catch(() => null);
        if (!channel?.isTextBased?.()) continue;
        const roleId = (roles || []).find(r => r.team_id === m.team_id)?.discord_role_id ?? null;
        await channel.send({ content: reminderText(m, team.name, roleId, now), allowedMentions: { roles: roleId ? [roleId] : [] } })
            .catch(e => console.error('[MEETINGS] send:', e.message));
    }
    // Keep the memory small: ids of meetings long gone are no use.
    if (reminded.size > 500) reminded.clear();
}

module.exports = { runMeetingReminders, channelIdFromUrl, reminderText };
