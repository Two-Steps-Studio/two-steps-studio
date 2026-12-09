// Announcements and moderation queued from the website's /admin/bot panel
// (bot_commands, picked up by processBotCommands in index.js). The website
// validates the payload (tss-website/src/lib/bot-commands.ts) and checks the
// admin role; here we only check what the bot alone can: the channel kind
// and that the target sits below the bot and is not the server owner.
const { EmbedBuilder } = require('discord.js');
const { sendModLog, logModAction } = require('./moderation');

const MAX_TIMEOUT_MINUTES = 28 * 24 * 60;

function guildOf(client) {
    const guild = client.guilds.cache.first();
    if (!guild) throw new Error('Bot nie jest na żadnym serwerze.');
    return guild;
}

async function sendAnnouncement(client, { channel_id, title, description, color }) {
    const channel = await client.channels.fetch(channel_id).catch(() => null);
    if (!channel || !channel.isTextBased?.()) throw new Error(`Nie znaleziono kanału tekstowego o ID ${channel_id}.`);

    const embed = new EmbedBuilder().setDescription(String(description).slice(0, 4000));
    if (title) embed.setTitle(String(title).slice(0, 256));
    if (/^#[0-9a-f]{6}$/i.test(color || '')) embed.setColor(color);

    // No pings from the panel: @everyone / roles / users in the text stay plain text.
    await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
}

function modEmbed({ color, title, user, moderatorId, reason, extra }) {
    const embed = new EmbedBuilder()
        .setColor(color)
        .setTitle(title)
        .addFields(
            { name: 'Użytkownik', value: user, inline: true },
            { name: 'Moderator', value: moderatorId ? `<@${moderatorId}> (panel)` : 'Panel admina', inline: true },
            { name: 'Powód', value: reason, inline: false },
        )
        .setTimestamp();
    if (extra) embed.addFields(extra);
    return embed;
}

async function memberOrNull(guild, userId) {
    return guild.members.fetch(userId).catch(() => null);
}

function refuseOwner(guild, userId) {
    if (userId === guild.ownerId) throw new Error('Nie można moderować właściciela serwera.');
}

async function runModeration(client, supabase, type, { user_id: userId, reason, minutes }, requestedBy) {
    const guild = guildOf(client);
    refuseOwner(guild, userId);
    const member = await memberOrNull(guild, userId);
    const user = member ? `${member.user.tag} (${userId})` : `<@${userId}> (${userId})`;
    const base = { user, moderatorId: requestedBy, reason };

    if (type === 'mod_warn') {
        const { error } = await supabase.from('mod_warnings').insert({ user_id: userId, moderator_id: requestedBy, reason });
        if (error) throw new Error(`Nie zapisano ostrzeżenia: ${error.message}`);
        await sendModLog(guild, modEmbed({ ...base, color: '#f39c12', title: '⚠️ Ostrzeżenie' }));
        return;
    }

    if (type === 'mod_timeout') {
        if (!member) throw new Error('Tego użytkownika nie ma na serwerze.');
        if (!member.moderatable) throw new Error('Nie mogę wyciszyć tego użytkownika (ranga równa lub wyższa od bota).');
        const mins = Math.min(Math.max(Number(minutes) || 0, 1), MAX_TIMEOUT_MINUTES);
        await member.timeout(mins * 60000, reason);
        await sendModLog(guild, modEmbed({ ...base, color: '#e67e22', title: '🔇 Wyciszenie', extra: { name: 'Czas', value: `${mins} min`, inline: true } }));
        await logModAction(supabase, { type: 'timeout', userId, moderatorId: requestedBy, reason, durationMinutes: mins });
        return;
    }

    if (type === 'mod_ban') {
        if (member && !member.bannable) throw new Error('Nie mogę zbanować tego użytkownika (ranga równa lub wyższa od bota).');
        await guild.members.ban(userId, { reason });
        await sendModLog(guild, modEmbed({ ...base, color: '#992d22', title: '🔨 Ban' }));
        await logModAction(supabase, { type: 'ban', userId, moderatorId: requestedBy, reason });
        return;
    }

    if (type === 'mod_unban') {
        const ban = await guild.bans.fetch(userId).catch(() => null);
        if (!ban) throw new Error('Ten użytkownik nie ma bana.');
        await guild.members.unban(userId, reason);
        await sendModLog(guild, modEmbed({ ...base, color: '#27ae60', title: '♻️ Odbanowanie' }));
        await logModAction(supabase, { type: 'unban', userId, moderatorId: requestedBy, reason });
        return;
    }

    throw new Error(`Nieznany typ polecenia: ${type}`);
}

// Returns true when it handled the command type.
async function runPanelCommand(client, supabase, cmd) {
    if (cmd.type === 'announcement') {
        await sendAnnouncement(client, cmd.payload);
        return true;
    }
    if (String(cmd.type).startsWith('mod_')) {
        await runModeration(client, supabase, cmd.type, cmd.payload || {}, cmd.requested_by);
        return true;
    }
    return false;
}

module.exports = { runPanelCommand };
