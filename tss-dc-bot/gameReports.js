// gameReports.js – /bug: bug reports and feedback for TSS games (game_reports)

const RATE_LIMIT = 5; // reports per discord user per hour
const MISSING_TABLE_CODES = new Set(['42P01', 'PGRST205']);
const NOT_READY = '❌ Zgłoszenia jeszcze nie działają.';

// Only characters that are safe inside a PostgREST or()/ilike filter.
function cleanQuery(text) {
    return text.replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 50);
}

function gamesQuery(supabase) {
    return supabase
        .from('projects')
        .select('id, slug, title_pl')
        .eq('island', 'games')
        .neq('visibility', 'private');
}

// ── Autocomplete for the `gra` option (value = slug) ──
async function handleBugAutocomplete(interaction, supabase) {
    const q = cleanQuery(interaction.options.getFocused());
    let query = gamesQuery(supabase).order('title_pl').limit(25);
    if (q) query = query.or(`title_pl.ilike.%${q}%,slug.ilike.%${q}%`);
    const { data, error } = await query;
    if (error) console.error('[BUG] Autocomplete error:', error.message);
    await interaction.respond((data || []).map(p => ({ name: p.title_pl.slice(0, 100), value: p.slug })))
        .catch(() => {});
}

// Picked from autocomplete -> slug; typed by hand -> slug or exact title.
async function findGame(supabase, input) {
    const { data: bySlug, error } = await gamesQuery(supabase).eq('slug', input.toLowerCase()).maybeSingle();
    if (error || bySlug) return { game: bySlug, error };
    // Case-insensitive exact title; wildcard characters become the
    // single-character wildcard so they can't widen the match.
    const title = input.replace(/[%_*\\]/g, '_');
    const { data, error: titleError } = await gamesQuery(supabase).ilike('title_pl', title).limit(1);
    return { game: data?.[0] ?? null, error: titleError };
}

// ── /bug (PRIVATE_COMMANDS: already deferred ephemerally) ──
async function handleBugReport(interaction, supabase) {
    const discordId = interaction.user.id;
    const body = interaction.options.getString('opis', true).trim();
    if (body.length < 10 || body.length > 2000) {
        return interaction.editReply('❌ Opis musi mieć od 10 do 2000 znaków.');
    }
    const screen = interaction.options.getAttachment('screen');
    if (screen && !screen.contentType?.startsWith('image/')) {
        return interaction.editReply('❌ Screen musi być obrazkiem.');
    }

    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count, error: countError } = await supabase
        .from('game_reports')
        .select('id', { count: 'exact', head: true })
        .eq('discord_id', discordId)
        .gte('created_at', hourAgo);
    if (countError) {
        if (MISSING_TABLE_CODES.has(countError.code)) return interaction.editReply(NOT_READY);
        throw new Error(countError.message);
    }
    if (count >= RATE_LIMIT) {
        return interaction.editReply(`❌ Możesz wysłać najwyżej ${RATE_LIMIT} zgłoszeń na godzinę. Spróbuj później.`);
    }

    const gameInput = interaction.options.getString('gra', true).trim();
    const { game, error: gameError } = await findGame(supabase, gameInput);
    if (gameError) {
        if (MISSING_TABLE_CODES.has(gameError.code)) return interaction.editReply(NOT_READY);
        throw new Error(gameError.message);
    }
    if (!game) {
        return interaction.editReply(`❌ Nie znaleziono gry „${gameInput.slice(0, 100)}”. Wybierz ją z listy podpowiedzi.`);
    }

    const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('id')
        .eq('discord_id', discordId)
        .maybeSingle();
    if (profileError) console.error('[BUG] Profile lookup error:', profileError.message);

    const kind = interaction.options.getString('rodzaj', true);
    const { error } = await supabase.from('game_reports').insert({
        project_id: game.id,
        reporter_id: profile?.id ?? null,
        discord_id: discordId,
        kind,
        body,
        version: interaction.options.getString('wersja')?.trim() || null,
        platform: interaction.options.getString('platforma'),
        screenshot_url: screen?.url ?? null,
        source: 'discord',
    });
    if (error) {
        if (MISSING_TABLE_CODES.has(error.code)) return interaction.editReply(NOT_READY);
        throw new Error(error.message);
    }

    await interaction.editReply(`✅ Dzięki! ${kind === 'bug' ? 'Zgłoszenie błędu' : 'Opinię'} dla **${game.title_pl}** zapisaliśmy.`);
}

module.exports = { handleBugReport, handleBugAutocomplete, cleanQuery };
