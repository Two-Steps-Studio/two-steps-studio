// giveaways.js – /giveaway start/end, ending checked on a DB-backed
// interval (not setTimeout) so a bot restart doesn't lose track of an
// in-progress giveaway - same lesson as the AFK fishing session limitation
// flagged earlier this session, applied here from the start.
const { MessageFlags } = require('discord.js');

const { embed, time } = require('./theme');

const GIVEAWAY_EMOJI = '🎉';

function buildGiveawayEmbed({ prize, winnerCount, endsAt, hostTag, winners = null }) {
    // `winners` is set once the giveaway is over.
    const lines = winners
        ? [winners.length ? `Wygrane: ${winners.map(w => `<@${w.id}>`).join(', ')}` : 'Skończyło się bez zgłoszeń.']
        : [`Kliknij ${GIVEAWAY_EMOJI} pod wiadomością, żeby wziąć udział.`, `Koniec: ${time(endsAt, 'R')}`, `Liczba nagród: **${winnerCount}**`];
    return embed(winners ? 'muted' : 'reward')
        .setAuthor({ name: winners ? 'Rozdanie zakończone' : 'Rozdanie' })
        .setTitle(prize)
        .setDescription([...lines, `Organizuje: ${hostTag}`].join('\n'));
}

// ── /giveaway start ────────────────────────────────────────────
async function handleGiveawayStart(interaction, supabase) {
    const prize = interaction.options.getString('nagroda');
    const minutes = interaction.options.getInteger('minuty');
    const winnerCount = interaction.options.getInteger('zwyciezcy') ?? 1;
    const endsAt = new Date(Date.now() + minutes * 60000);

    const post = buildGiveawayEmbed({ prize, winnerCount, endsAt, hostTag: `<@${interaction.user.id}>` });
    // editReply() already returns the Message in discord.js v14 (no
    // fetchReply option needed, unlike the older v13 reply() pattern).
    const message = await interaction.editReply({ embeds: [post] });
    await message.react(GIVEAWAY_EMOJI).catch(() => {});

    const { error } = await supabase.from('giveaways').insert({
        guild_id: interaction.guild.id,
        channel_id: interaction.channel.id,
        message_id: message.id,
        prize,
        winner_count: winnerCount,
        ends_at: endsAt.toISOString(),
        created_by: interaction.user.id,
    });
    if (error) {
        console.error('[GIVEAWAY] Create error:', error.message);
        // The message/reaction are already live at this point - not worth
        // deleting over a logging-table failure, but flag it so it doesn't
        // silently never get picked up by the scheduler below.
        await interaction.followUp({ content: '⚠️ Rozdanie wystartowało, ale nie udało się go zapisać do bazy - nie zakończy się automatycznie.', flags: MessageFlags.Ephemeral }).catch(() => {});
    }
}

// ── Start from the website's admin panel command queue (index.js's
//    processBotCommands) - no Discord interaction to reply to/reuse here,
//    so this posts straight to the channel instead of going through
//    handleGiveawayStart's interaction.editReply() flow. Kept as its own
//    function rather than refactoring that one, to not risk changing the
//    behavior of the already-working slash command. ─────────────────────
async function createGiveawayFromQueue(client, supabase, { channel_id, prize, winner_count, minutes, requested_by }) {
    const guild = client.guilds.cache.first();
    if (!guild) throw new Error('Bot nie jest na żadnym serwerze.');

    const channel = await client.channels.fetch(channel_id).catch(() => null);
    if (!channel || !channel.isTextBased?.()) {
        throw new Error(`Nie znaleziono kanału tekstowego o ID ${channel_id}.`);
    }

    const winnerCount = winner_count || 1;
    const endsAt = new Date(Date.now() + minutes * 60000);
    const hostTag = requested_by ? `<@${requested_by}>` : 'Panel admina';

    const post = buildGiveawayEmbed({ prize, winnerCount, endsAt, hostTag });
    const message = await channel.send({ embeds: [post] });
    await message.react(GIVEAWAY_EMOJI).catch(() => {});

    const { error } = await supabase.from('giveaways').insert({
        guild_id: guild.id,
        channel_id,
        message_id: message.id,
        prize,
        winner_count: winnerCount,
        ends_at: endsAt.toISOString(),
        created_by: requested_by || guild.ownerId,
    });
    if (error) throw new Error(`Rozdanie wystartowało, ale nie zapisało się do bazy: ${error.message}`);
}

// ── /giveaway end (manual, before the timer) ──────────────────
async function handleGiveawayEnd(interaction, supabase, client) {
    const messageId = interaction.options.getString('message_id');

    const { data: giveaway, error } = await supabase
        .from('giveaways')
        .select('*')
        .eq('message_id', messageId)
        .eq('ended', false)
        .maybeSingle();

    if (error || !giveaway) {
        return interaction.editReply('❌ Nie znaleziono aktywnego rozdania o tym ID wiadomości.');
    }

    const claimed = await endGiveaway(giveaway, client, supabase);
    await interaction.editReply(claimed
        ? '✅ Rozdanie zakończone.'
        : 'To rozdanie właśnie się skończyło.');
}

// ── Shared ending logic (manual /giveaway end or the scheduler) ────────
// The `ended=false` claim below runs FIRST and is the only thing standing
// between a moderator's /giveaway end and the scheduler tick both grabbing
// the same giveaway at once - both handleGiveawayEnd and the scheduler
// fetch with .eq('ended', false), and there's a real window (Discord
// round-trips, reaction fetching) between that read and the old
// "update ended=true in a finally block" for two concurrent calls to both
// pass the read and both post a winner announcement. Claiming atomically
// here means only the caller whose UPDATE actually matched a still-false
// row proceeds; the loser returns immediately having posted nothing.
// reaction.users.fetch() returns at most 100 users, so a bigger giveaway
// only ever drew from the first 100 entrants. Page through all of them.
async function fetchAllReactors(reaction) {
    const all = [];
    let after;
    try {
        for (;;) {
            const page = await reaction.users.fetch({ limit: 100, after });
            all.push(...page.values());
            if (page.size < 100) break;
            after = page.lastKey();
        }
    } catch (e) {
        console.error('[GIVEAWAY] Fetch entrants error:', e.message);
    }
    return all;
}

// Fisher-Yates - sort(() => Math.random() - 0.5) is not a fair shuffle.
function shuffle(items) {
    const a = [...items];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

async function endGiveaway(giveaway, client, supabase) {
    const { data: claimed, error: claimError } = await supabase
        .from('giveaways')
        .update({ ended: true })
        .eq('id', giveaway.id)
        .eq('ended', false)
        .select()
        .maybeSingle();
    if (claimError) {
        console.error('[GIVEAWAY] Claim error:', claimError.message);
        return false;
    }
    if (!claimed) {
        // Someone else's call already flipped ended=true first.
        return false;
    }

    try {
        const channel = await client.channels.fetch(giveaway.channel_id).catch(() => null);
        const message = channel ? await channel.messages.fetch(giveaway.message_id).catch(() => null) : null;

        if (channel && message) {
            const reaction = message.reactions.cache.get(GIVEAWAY_EMOJI);
            const entrants = reaction ? (await fetchAllReactors(reaction)).filter(u => !u.bot) : [];
            const winners = shuffle(entrants).slice(0, giveaway.winner_count);

            const resultText = winners.length > 0
                ? `🎉 Gratulacje, ${winners.map(w => `<@${w.id}>`).join(', ')}. Nagroda: **${giveaway.prize}**.`
                : `Rozdanie **${giveaway.prize}** skończyło się bez zgłoszeń.`;

            await channel.send(resultText).catch(() => {});
            await message.edit({
                embeds: [buildGiveawayEmbed({ prize: giveaway.prize, winnerCount: giveaway.winner_count, endsAt: new Date(giveaway.ends_at), hostTag: `<@${giveaway.created_by}>`, winners })],
            }).catch(() => {});
        }
    } catch (e) {
        console.error('[GIVEAWAY] End error:', e.message);
    }
    return true;
}

// ── Scheduler: call once at startup ────────────────────────────
function startGiveawayScheduler(client, supabase) {
    setInterval(async () => {
        const { data: due, error } = await supabase
            .from('giveaways')
            .select('*')
            .eq('ended', false)
            .lte('ends_at', new Date().toISOString());
        if (error) {
            console.error('[GIVEAWAY] Scheduler fetch error:', error.message);
            return;
        }
        for (const giveaway of due || []) {
            await endGiveaway(giveaway, client, supabase);
        }
    }, 30000);
}

module.exports = { handleGiveawayStart, handleGiveawayEnd, startGiveawayScheduler, createGiveawayFromQueue };
