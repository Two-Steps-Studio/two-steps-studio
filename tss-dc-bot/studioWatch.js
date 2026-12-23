// Studio watch (website: add-studio-status.sql, /admin pulpit). Every 5
// minutes the bot checks the website, the database, ZEANO and Guidon,
// writes the result to studio_status for the panel, and sends a private
// Discord message to ALERT_USER_IDS (default: the server owner):
// - once when something goes down (after two failed checks in a row, so a
//   single slow answer is not an alarm) and once when it is back;
// - one short list of what arrived since the last check (collaboration
//   submissions, recruitment, game reports, moderation reports).
// The bot cannot report its own death: the panel shows that from its
// heartbeat (discord_stats.recorded_at).

const { getSetting } = require('./settings');

const INTERVAL_MS = 5 * 60_000;
const TIMEOUT_MS = 8_000;
const FAILS_FOR_ALARM = 2;

// ── Pure rules (studioWatch.test.js) ──────────────────────────
/** Debounced state: { ok, since, fails } -> next state and the alarm to send, if any. */
function nextState(prev, ok, now) {
    // Nothing known yet (fresh start): count as up, so a real outage still alarms on the second failed check.
    if (!prev) prev = { ok: true, since: now, fails: 0 };
    if (ok) {
        const wasDown = !prev.ok;
        return { state: { ok: true, since: wasDown ? now : prev.since, fails: 0 }, alert: wasDown ? 'up' : null };
    }
    const fails = prev.fails + 1;
    if (prev.ok && fails >= FAILS_FOR_ALARM) return { state: { ok: false, since: now, fails }, alert: 'down' };
    return { state: { ...prev, fails }, alert: null };
}

const NEW_LABELS = {
    submissions: 'zgłoszenia współpracy',
    recruitment_applications: 'rekrutacje',
    game_reports: 'zgłoszenia z gier',
    reports: 'zgłoszenia do moderacji',
};

/** "Nowe w studiu: 2 zgłoszenia współpracy, 1 rekrutacje." or null when nothing came. */
function newItemsText(counts) {
    const parts = Object.entries(counts).filter(([, n]) => n > 0).map(([table, n]) => `${n} ${NEW_LABELS[table] || table}`);
    return parts.length ? `Nowe w studiu: ${parts.join(', ')}. https://twostepsstudio.gg/admin` : null;
}

// ── Checks ────────────────────────────────────────────────────
async function probeUrl(url) {
    const started = Date.now();
    try {
        const res = await fetch(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });
        return { ok: res.ok, detail: res.ok ? `${Date.now() - started} ms` : `HTTP ${res.status}` };
    } catch (e) {
        return { ok: false, detail: e.name === 'TimeoutError' ? `brak odpowiedzi w ${TIMEOUT_MS / 1000} s` : e.message.slice(0, 120) };
    }
}

async function probeDatabase(supabase) {
    const started = Date.now();
    const { error } = await supabase.from('discord_stats').select('guild_id', { head: true, count: 'exact' }).limit(1);
    return error ? { ok: false, detail: error.message.slice(0, 120) } : { ok: true, detail: `${Date.now() - started} ms` };
}

function targets() {
    const site = (getSetting('SITE_URL') || 'https://twostepsstudio.gg').replace(/\/$/, '');
    const list = [
        { key: 'site', label: 'Strona', url: `${site}/api/health` },
        { key: 'zeano', label: 'ZEANO', url: getSetting('ZEANO_URL') || 'https://zeano.vercel.app' },
    ];
    const guidon = getSetting('GUIDON_URL');
    if (guidon) list.push({ key: 'guidon', label: 'Guidon', url: `${guidon.replace(/\/$/, '')}/api/health` });
    return list;
}

// ── Loop ──────────────────────────────────────────────────────
const states = {};
let lastRun = 0;
let lastNewCheck = null;

async function recipients(client) {
    const ids = (getSetting('ALERT_USER_IDS') || '').split(/[\s,]+/).filter(id => /^\d{15,20}$/.test(id));
    if (ids.length) return ids;
    const guild = client.guilds.cache.first();
    return guild ? [guild.ownerId] : [];
}

async function notify(client, text) {
    for (const id of await recipients(client)) {
        const user = await client.users.fetch(id).catch(() => null);
        await user?.send(text).catch(e => console.error('[STUDIO WATCH] DM:', e.message));
    }
}

async function countNew(supabase, since) {
    const counts = {};
    for (const table of Object.keys(NEW_LABELS)) {
        const { count, error } = await supabase.from(table).select('id', { head: true, count: 'exact' }).gt('created_at', since);
        counts[table] = error ? 0 : count || 0;
    }
    return counts;
}

async function runStudioWatch(client, supabase) {
    if (Date.now() - lastRun < INTERVAL_MS) return;
    lastRun = Date.now();
    const now = new Date().toISOString();

    const checks = await Promise.all([
        ...targets().map(async t => ({ ...t, ...(await probeUrl(t.url)) })),
        probeDatabase(supabase).then(r => ({ key: 'database', label: 'Baza danych', ...r })),
    ]);

    const rows = [];
    for (const c of checks) {
        const { state, alert } = nextState(states[c.key], c.ok, now);
        states[c.key] = state;
        if (alert === 'down') await notify(client, `🔴 ${c.label} nie działa (${c.detail}). Sprawdzam dalej co 5 minut.`);
        if (alert === 'up') await notify(client, `🟢 ${c.label} znowu działa.`);
        rows.push({ key: c.key, ok: state.ok, detail: c.detail, since: state.since, checked_at: now });
    }
    // One write for all services (tss-supabase-load: the database is small).
    // With the database down there is nowhere to write, and no digest to read.
    const dbUp = checks.find(c => c.key === 'database')?.ok;
    if (!dbUp) return;
    const { error } = await supabase.from('studio_status').upsert(rows, { onConflict: 'key' });
    if (error && error.code !== 'PGRST205' && error.code !== '42P01') {
        console.error('[STUDIO WATCH] studio_status:', error.message);
    }

    // First run only sets the mark: a restart does not resend old items.
    if (lastNewCheck) {
        const text = newItemsText(await countNew(supabase, lastNewCheck));
        if (text) await notify(client, `📬 ${text}`);
    }
    lastNewCheck = now;
}

module.exports = { nextState, newItemsText, runStudioWatch };
