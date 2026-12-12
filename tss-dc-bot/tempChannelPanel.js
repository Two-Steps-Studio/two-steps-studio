// tempChannelPanel.js – who can see a join-to-create voice channel, and the
// owner's control panel posted in that channel's built-in text chat.
// Roles that see new channels are set once by an admin in /admin/bot
// (TEMP_CHANNEL_ROLE_IDS, kenic 2026-12-12); empty = everyone sees them.
const {
    ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags,
    ModalBuilder, OverwriteType, PermissionFlagsBits, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const { getSetting } = require('./settings');

const { ViewChannel, Connect, SendMessages, EmbedLinks, ManageChannels, MoveMembers } = PermissionFlagsBits;

function visibleRoleIds() {
    return (getSetting('TEMP_CHANNEL_ROLE_IDS') || '')
        .split(',')
        .map((id) => id.trim())
        .filter((id) => /^\d{17,20}$/.test(id));
}

// Overwrites for a new temp channel. The owner overwrite (ManageChannels +
// MoveMembers) is also how voiceChannels.js recognises temp channels and
// how this panel recognises the owner - the bot's own overwrite has neither.
function tempChannelOverwrites(guild, ownerId) {
    const overwrites = [{ id: ownerId, allow: [ViewChannel, Connect, ManageChannels, MoveMembers] }];
    const roleIds = visibleRoleIds().filter((id) => guild.roles.cache.has(id));
    if (roleIds.length === 0) return overwrites;
    return [
        ...overwrites,
        { id: guild.roles.everyone.id, deny: [ViewChannel] },
        { id: guild.members.me.id, allow: [ViewChannel, Connect, SendMessages, EmbedLinks] },
        ...roleIds.map((id) => ({ id, allow: [ViewChannel] })),
    ];
}

function ownerId(channel) {
    const o = channel.permissionOverwrites.cache.find((ow) =>
        ow.type === OverwriteType.Member && ow.allow.has(ManageChannels) && ow.allow.has(MoveMembers));
    return o?.id ?? null;
}

function isLocked(channel) {
    return Boolean(channel.permissionOverwrites.cache.get(channel.guild.roles.everyone.id)?.deny.has(Connect));
}

function buildPanel(channel) {
    const locked = isLocked(channel);
    const roles = channel.permissionOverwrites.cache
        .filter((o) => o.type === OverwriteType.Role && o.allow.has(ViewChannel))
        .map((o) => `<@&${o.id}>`);
    const embed = new EmbedBuilder()
        .setColor('#1bbdbd')
        .setTitle('🎛️ Panel kanału')
        .setDescription(`Właściciel: <@${ownerId(channel)}>. Tylko on może używać przycisków.`)
        .addFields(
            { name: 'Kto widzi', value: roles.length ? roles.join(' ') : 'Wszyscy', inline: true },
            { name: 'Limit osób', value: channel.userLimit ? String(channel.userLimit) : 'Bez limitu', inline: true },
            { name: 'Wejście', value: locked ? '🔒 Zablokowane' : '🔓 Otwarte', inline: true },
        );
    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('vc:rename').setLabel('Zmień nazwę').setEmoji('✏️').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('vc:limit').setLabel('Limit osób').setEmoji('👥').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('vc:lock')
            .setLabel(locked ? 'Odblokuj' : 'Zablokuj')
            .setEmoji(locked ? '🔓' : '🔒')
            .setStyle(locked ? ButtonStyle.Success : ButtonStyle.Danger),
    );
    return { embeds: [embed], components: [row] };
}

async function postPanel(channel) {
    await channel.send(buildPanel(channel)).catch((e) => console.error('[VOICE] Błąd wysyłania panelu:', e.message));
}

function textModal(id, title, label, value, maxLength) {
    return new ModalBuilder().setCustomId(`${id}-modal`).setTitle(title).addComponents(
        new ActionRowBuilder().addComponents(
            new TextInputBuilder().setCustomId('value').setLabel(label)
                .setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(maxLength).setValue(value),
        ),
    );
}

const ephemeral = (content) => ({ content, flags: MessageFlags.Ephemeral });

// Buttons and modal submits whose customId starts with "vc:". Runs before
// the commands-channel block in index.js: the panel lives in the voice
// channel's own chat, never in the commands channel.
async function handleTempPanel(interaction) {
    const channel = interaction.channel;
    if (!channel || interaction.user.id !== ownerId(channel)) {
        return interaction.reply(ephemeral('❌ Tym kanałem zarządza tylko jego właściciel.'));
    }
    const id = interaction.customId;
    try {
        if (id === 'vc:rename') {
            return await interaction.showModal(textModal('vc:rename', 'Nazwa kanału', 'Nowa nazwa', channel.name, 90));
        }
        if (id === 'vc:limit') {
            return await interaction.showModal(textModal('vc:limit', 'Limit osób', 'Liczba 0-99 (0 = bez limitu)', String(channel.userLimit || 0), 2));
        }
        if (!['vc:lock', 'vc:rename-modal', 'vc:limit-modal'].includes(id)) return;
        // Renames can wait on Discord's rate limit - answer within 3 s first.
        await interaction.deferUpdate();
        if (id === 'vc:lock') {
            await channel.permissionOverwrites.edit(channel.guild.roles.everyone, { Connect: isLocked(channel) ? null : false });
        } else if (id === 'vc:rename-modal') {
            const name = interaction.fields.getTextInputValue('value').trim();
            if (!name) return interaction.followUp(ephemeral('❌ Nazwa nie może być pusta.'));
            // Discord allows 2 renames per channel per 10 minutes; a third
            // waits instead of failing, so don't hold the panel on it.
            const renamed = await Promise.race([
                channel.setName(name).then(() => true),
                new Promise((resolve) => setTimeout(() => resolve(false), 5000)),
            ]);
            if (!renamed) return interaction.followUp(ephemeral('⏳ Discord pozwala zmienić nazwę 2 razy na 10 minut. Nowa nazwa pojawi się, gdy limit minie.'));
        } else {
            const limit = Number(interaction.fields.getTextInputValue('value').trim());
            if (!Number.isInteger(limit) || limit < 0 || limit > 99) {
                return interaction.followUp(ephemeral('❌ Podaj liczbę od 0 do 99.'));
            }
            await channel.setUserLimit(limit);
        }
        return await interaction.editReply(buildPanel(channel));
    } catch (e) {
        console.error('[VOICE] Panel error:', e.message);
        const msg = ephemeral('❌ Nie udało się. Spróbuj ponownie.');
        await (interaction.deferred || interaction.replied ? interaction.followUp(msg) : interaction.reply(msg)).catch(() => {});
    }
}

module.exports = { tempChannelOverwrites, postPanel, handleTempPanel };
