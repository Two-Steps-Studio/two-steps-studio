// voiceChannels.js – "join to create" temporary voice channels
const { ChannelType, OverwriteType, PermissionFlagsBits } = require('discord.js');
const { getSetting } = require('./settings');

// In-memory only; after a restart adoptTempChannels() finds them again by
// the owner overwrite every temp channel gets (see isTempChannel).
const tempChannels = new Set();

async function handleVoiceStateUpdate(oldState, newState) {
    const triggerChannelId = getSetting('JOIN_TO_CREATE_CHANNEL_ID');
    if (!triggerChannelId) return; // feature disabled unless configured

    // Joined the trigger channel -> spin up a personal channel and move them in.
    if (newState.channelId === triggerChannelId && oldState.channelId !== triggerChannelId) {
        try {
            const guild = newState.guild;
            const triggerChannel = newState.channel;
            const newChannel = await guild.channels.create({
                name: `Kanał ${newState.member.displayName}`.slice(0, 90),
                type: ChannelType.GuildVoice,
                parent: triggerChannel?.parentId ?? null,
                permissionOverwrites: [
                    {
                        id: newState.member.id,
                        allow: [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers],
                    },
                ],
            });
            let moved = true;
            await newState.member.voice.setChannel(newChannel).catch(() => { moved = false; });
            if (!moved) {
                // Member disconnected/changed state between create and move -
                // nobody will ever be "in" this channel, so the leave-based
                // cleanup below can never fire for it. Without this it's
                // orphaned permanently, not just until the next restart.
                await newChannel.delete().catch(() => {});
                return;
            }
            tempChannels.add(newChannel.id);
        } catch (e) {
            console.error('[VOICE] Błąd tworzenia kanału:', e.message);
        }
    }

    // Left a channel this feature created, and it's now empty -> clean up.
    if (oldState.channelId && tempChannels.has(oldState.channelId)) {
        await deleteIfEmpty(oldState.channel);
    }
}

async function deleteIfEmpty(channel) {
    if (!channel || channel.members.size !== 0) return;
    // Only untrack after a confirmed delete - untracking first and
    // then failing the delete (permissions, API hiccup) left the
    // channel alive on Discord but dropped from tempChannels, so
    // nothing would ever retry cleaning it up.
    try {
        await channel.delete();
        tempChannels.delete(channel.id);
    } catch (e) {
        console.error('[VOICE] Błąd usuwania kanału:', e.message);
    }
}

// A temp channel for a full /ekipa squad: same category as the join-to-create
// channel and the same leave-based cleanup. Nobody is moved in, so if nobody
// ever joins, the leave cleanup never fires - delete it after a grace period.
// Returns null when join-to-create is not configured (caller pings only).
const UNUSED_GRACE_MS = 10 * 60_000;
async function createTempVoiceChannel(guild, name, ownerId) {
    const triggerChannelId = getSetting('JOIN_TO_CREATE_CHANNEL_ID');
    if (!triggerChannelId) return null;
    const triggerChannel = await guild.channels.fetch(triggerChannelId).catch(() => null);
    const channel = await guild.channels.create({
        name: name.slice(0, 90),
        type: ChannelType.GuildVoice,
        parent: triggerChannel?.parentId ?? null,
        permissionOverwrites: [
            { id: ownerId, allow: [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers] },
        ],
    });
    tempChannels.add(channel.id);
    setTimeout(() => deleteIfEmpty(guild.channels.cache.get(channel.id)), UNUSED_GRACE_MS);
    return channel;
}

// Temp channels are the only voice channels next to the trigger whose
// overwrites give a single member both ManageChannels and MoveMembers.
function isTempChannel(channel, triggerChannelId) {
    if (channel.type !== ChannelType.GuildVoice || channel.id === triggerChannelId) return false;
    return channel.permissionOverwrites.cache.some((o) =>
        o.type === OverwriteType.Member &&
        o.allow.has(PermissionFlagsBits.ManageChannels) &&
        o.allow.has(PermissionFlagsBits.MoveMembers));
}

// Run once on start: re-track temp channels made before a restart, and
// delete the ones that emptied while the bot was down.
async function adoptTempChannels(client) {
    const triggerChannelId = getSetting('JOIN_TO_CREATE_CHANNEL_ID');
    if (!triggerChannelId) return;
    const trigger = await client.channels.fetch(triggerChannelId).catch(() => null);
    if (!trigger?.parentId) return; // no category = can't tell temp channels apart
    const siblings = await trigger.guild.channels.fetch().catch(() => null);
    if (!siblings) return;
    for (const channel of siblings.values()) {
        if (channel?.parentId !== trigger.parentId || !isTempChannel(channel, triggerChannelId)) continue;
        tempChannels.add(channel.id);
        await deleteIfEmpty(channel);
    }
}

module.exports = { handleVoiceStateUpdate, createTempVoiceChannel, adoptTempChannels };
