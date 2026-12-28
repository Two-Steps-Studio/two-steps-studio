// activityLog.js – tiny helper for the website dashboard's "live activity" feed
const { ChannelType, PermissionFlagsBits } = require('discord.js');

/**
 * Whether every member can read the channel, so its messages may be shown on
 * the public dashboard (kenic, 2026-12-28). `memberRoleId` is the role every
 * member gets (AUTO_ROLE_ID); without one, @everyone decides. When in doubt
 * the answer is no. Threads take the permissions of their channel.
 */
function isPublicChannel(channel, memberRoleId) {
    if (channel.type === ChannelType.PrivateThread) return false;
    const { cache, everyone } = channel.guild.roles;
    const role = cache.get(memberRoleId) ?? everyone;
    return channel.permissionsFor(role)?.has(PermissionFlagsBits.ViewChannel) ?? false;
}

async function logActivity(supabase, type, username, detail = null) {
    try {
        const { error } = await supabase.from('activity_log').insert({ type, username, detail });
        if (error) console.error('[ACTIVITY LOG] insert error:', error.message);
    } catch (e) {
        // Never let a logging failure break the caller's actual work (a
        // join, level-up, or purchase already succeeded by the time this
        // runs) - this is purely a "nice to have" feed.
        console.error('[ACTIVITY LOG] error:', e.message);
    }
}

module.exports = { logActivity, isPublicChannel };
