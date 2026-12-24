// ekipa.js – /ekipa: looking-for-group posts with join/leave/close buttons
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { createTempVoiceChannel } = require('./voiceChannels');
const { bar, embed } = require('./theme');

const EXPIRY_MS = 6 * 60 * 60 * 1000;

// In-memory only, keyed by message id: a restart drops open squads and their
// buttons answer "To ogłoszenie wygasło" (accepted tradeoff, same as the
// temp voice channels in voiceChannels.js).
const squads = new Map();

// "20:00" / "9:30" -> unix seconds of that time today (tomorrow if already
// past), local time = Europe/Warsaw (TZ is set in the Dockerfile, same as
// events.js). Anything else -> null, and the raw text is shown instead.
function parseWhen(text, now = new Date()) {
    const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(text.trim());
    if (!m) return null;
    const date = new Date(now);
    date.setHours(Number(m[1]), Number(m[2]), 0, 0);
    if (date <= now) date.setDate(date.getDate() + 1);
    return Math.floor(date.getTime() / 1000);
}

function formatWhen(text) {
    const unix = parseWhen(text);
    return unix ? `<t:${unix}:t> (<t:${unix}:R>)` : text;
}

// Pure state change: returns an error message, or null when it applied.
function join(squad, userId) {
    if (squad.members.includes(userId)) return '❌ Już jesteś w tej ekipie.';
    if (squad.members.length >= squad.size) return '❌ Ekipa ma już komplet.';
    squad.members.push(userId);
    return null;
}

function leave(squad, userId) {
    if (userId === squad.authorId) return '❌ Autor nie może się wypisać - użyj „Zamknij”.';
    const i = squad.members.indexOf(userId);
    if (i === -1) return '❌ Nie jesteś w tej ekipie.';
    squad.members.splice(i, 1);
    return null;
}

function isFull(squad) {
    return squad.members.length >= squad.size;
}

function buildEmbed(squad, state = 'open') {
    const title = { open: 'Szukam ekipy', full: 'Mamy komplet', closed: 'Ogłoszenie zamknięte' }[state];
    const post = embed({ open: 'brand', full: 'reward', closed: 'muted' }[state])
        .setAuthor({ name: title })
        .setTitle(squad.game)
        .addFields(
            { name: 'Kiedy', value: squad.when ? formatWhen(squad.when) : 'Do ustalenia', inline: true },
            { name: 'Miejsca', value: `${bar(squad.members.length, squad.size, squad.size)} ${squad.members.length}/${squad.size}`, inline: true },
            { name: 'Skład', value: squad.members.map((id, i) => `${i + 1}. <@${id}>`).join('\n') },
        );
    if (squad.description) post.setDescription(squad.description);
    if (state === 'open') post.setFooter({ text: 'Ogłoszenie wygasa po 6 godzinach' });
    return post;
}

function buildRow(disabled = false) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('ekipa:join').setLabel('Dołączam').setStyle(ButtonStyle.Success).setDisabled(disabled),
        new ButtonBuilder().setCustomId('ekipa:leave').setLabel('Wypisz się').setStyle(ButtonStyle.Secondary).setDisabled(disabled),
        new ButtonBuilder().setCustomId('ekipa:close').setLabel('Zamknij').setStyle(ButtonStyle.Danger).setDisabled(disabled),
    );
}

function finish(messageId) {
    const squad = squads.get(messageId);
    if (squad) clearTimeout(squad.timer);
    squads.delete(messageId);
}

// ── /ekipa (SELF_REPLY: errors are private, the post is public) ──
async function handleEkipa(interaction) {
    const authorId = interaction.user.id;
    if ([...squads.values()].some(s => s.authorId === authorId)) {
        return interaction.reply({ content: '❌ Masz już otwarte ogłoszenie - zamknij je, zanim dodasz kolejne.', flags: MessageFlags.Ephemeral });
    }

    const squad = {
        authorId,
        game: interaction.options.getString('gra', true),
        size: interaction.options.getInteger('miejsca', true),
        when: interaction.options.getString('kiedy'),
        description: interaction.options.getString('opis'),
        members: [authorId],
    };

    await interaction.reply({ embeds: [buildEmbed(squad)], components: [buildRow()] });
    const message = await interaction.fetchReply();
    squad.timer = setTimeout(() => {
        finish(message.id);
        message.edit({ components: [buildRow(true)] }).catch(() => {});
    }, EXPIRY_MS);
    squads.set(message.id, squad);
}

// ── Buttons: ekipa:join / ekipa:leave / ekipa:close ──
async function handleEkipaButton(interaction) {
    const messageId = interaction.message.id;
    const squad = squads.get(messageId);
    if (!squad) {
        return interaction.reply({ content: '⌛ To ogłoszenie wygasło.', flags: MessageFlags.Ephemeral });
    }
    const userId = interaction.user.id;
    const action = interaction.customId.slice('ekipa:'.length);

    if (action === 'close') {
        if (userId !== squad.authorId) {
            return interaction.reply({ content: '❌ Tylko autor może zamknąć ogłoszenie.', flags: MessageFlags.Ephemeral });
        }
        finish(messageId);
        return interaction.update({ embeds: [buildEmbed(squad, 'closed')], components: [buildRow(true)] });
    }

    const error = action === 'join' ? join(squad, userId) : leave(squad, userId);
    if (error) return interaction.reply({ content: error, flags: MessageFlags.Ephemeral });

    if (!isFull(squad)) {
        return interaction.update({ embeds: [buildEmbed(squad)], components: [buildRow()] });
    }

    // Full: the squad is done - no more joining, leaving or closing.
    finish(messageId);
    await interaction.update({ embeds: [buildEmbed(squad, 'full')], components: [buildRow(true)] });

    let voice = null;
    try {
        voice = await createTempVoiceChannel(interaction.guild, `Ekipa: ${squad.game}`, squad.authorId);
    } catch (e) {
        console.error('[EKIPA] Błąd tworzenia kanału głosowego:', e.message);
    }
    const mentions = squad.members.map(id => `<@${id}>`).join(' ');
    await interaction.followUp({
        content: `Ekipa do **${squad.game}** ma komplet. ${mentions}${voice ? `\nWasz kanał głosowy: ${voice}` : ''}`,
        allowedMentions: { users: squad.members },
    });
}

module.exports = { handleEkipa, handleEkipaButton, parseWhen, join, leave, isFull };
