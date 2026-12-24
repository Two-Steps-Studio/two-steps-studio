// moderation.js – kick/ban/timeout/warn + mod-log helper
const { embed, time } = require('./theme');
const { getSetting } = require('./settings');

// member.kickable/bannable/moderatable are computed against the BOT's own
// highest role, not the invoking moderator's - they say nothing about
// whether the moderator outranks the target. Without this, anyone holding
// the Kick/Ban/Timeout Members permission (e.g. a junior mod role) could
// take action against another moderator or admin whose role merely sits
// below the bot's, a classic privilege-escalation gap.
function canModerate(interaction, target) {
    if (target.id === interaction.guild.ownerId) return false;
    if (interaction.user.id === interaction.guild.ownerId) return true;
    return interaction.member.roles.highest.position > target.roles.highest.position;
}

// ── Mod-log: posts to MOD_LOG_CHANNEL_ID if set, otherwise falls back to
//    a channel matched by name (same convention as the welcome channel in
//    index.js) ───────────────────────────────────────────────────────────
async function sendModLog(guild, log) {
    try {
        const channelId = getSetting('MOD_LOG_CHANNEL_ID');
        const ch = channelId
            ? guild.channels.cache.get(channelId)
            : guild.channels.cache.find(c =>
                c.isTextBased?.() && (c.name.includes('mod-log') || c.name.includes('modlog') || c.name.includes('logi'))
            );
        if (ch?.isTextBased?.()) {
            await ch.send({ embeds: [log] });
        }
    } catch (e) {
        console.error('[MODLOG] Błąd wysyłania logu:', e.message);
    }
}

// Persists kick/ban/timeout so the admin bot panel's Logi tab can show
// them (mirrors mod_warnings, which /warn already wrote to) - these used
// to only ever reach the mod-log Discord channel, with no queryable
// history anywhere. Best-effort: a logging failure shouldn't undo an
// already-applied moderation action.
async function logModAction(supabase, { type, userId, moderatorId, reason, durationMinutes }) {
    try {
        const { error } = await supabase.from('mod_actions').insert({
            type, user_id: userId, moderator_id: moderatorId, reason,
            duration_minutes: durationMinutes ?? null,
        });
        if (error) console.error('[MODLOG] Błąd zapisu akcji:', error.message);
    } catch (e) {
        console.error('[MODLOG] Błąd zapisu akcji:', e.message);
    }
}

// ── /kick ──────────────────────────────────────────────────────────────
async function handleKick(interaction, supabase) {
    const target = interaction.options.getUser('uzytkownik');
    const reason = interaction.options.getString('powod') || 'Brak podanego powodu';

    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) {
        return interaction.editReply('❌ Nie znaleziono tego użytkownika na serwerze.');
    }
    if (!canModerate(interaction, member)) {
        return interaction.editReply('❌ Nie możesz wyrzucić tego użytkownika (ma rangę równą lub wyższą od Twojej).');
    }
    if (!member.kickable) {
        return interaction.editReply('❌ Nie mogę wyrzucić tego użytkownika (zbyt wysoka ranga lub brak uprawnień bota).');
    }

    try {
        await member.kick(reason);
    } catch (e) {
        console.error('[MOD] Kick error:', e.message);
        return interaction.editReply('❌ Wystąpił błąd podczas wyrzucania użytkownika.');
    }

    const log = embed('danger')
        .setTitle('👢 Użytkownik wyrzucony')
        .addFields(
            { name: 'Użytkownik', value: `${target.tag} (${target.id})`, inline: true },
            { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
            { name: 'Powód', value: reason, inline: false },
        )
        .setTimestamp();

    await interaction.editReply({ embeds: [log] });
    await sendModLog(interaction.guild, log);
    await logModAction(supabase, { type: 'kick', userId: target.id, moderatorId: interaction.user.id, reason });
}

// ── /ban ───────────────────────────────────────────────────────────────
async function handleBan(interaction, supabase) {
    const target = interaction.options.getUser('uzytkownik');
    const reason = interaction.options.getString('powod') || 'Brak podanego powodu';
    const deleteDays = Math.min(Math.max(interaction.options.getInteger('usun_wiadomosci_dni') ?? 0, 0), 7);

    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (member && !canModerate(interaction, member)) {
        return interaction.editReply('❌ Nie możesz zbanować tego użytkownika (ma rangę równą lub wyższą od Twojej).');
    }
    if (member && !member.bannable) {
        return interaction.editReply('❌ Nie mogę zbanować tego użytkownika (zbyt wysoka ranga lub brak uprawnień bota).');
    }

    try {
        await interaction.guild.members.ban(target.id, { reason, deleteMessageSeconds: deleteDays * 86400 });
    } catch (e) {
        console.error('[MOD] Ban error:', e.message);
        return interaction.editReply('❌ Wystąpił błąd podczas banowania użytkownika.');
    }

    const log = embed('danger')
        .setTitle('🔨 Użytkownik zbanowany')
        .addFields(
            { name: 'Użytkownik', value: `${target.tag} (${target.id})`, inline: true },
            { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
            { name: 'Powód', value: reason, inline: false },
        )
        .setTimestamp();

    await interaction.editReply({ embeds: [log] });
    await sendModLog(interaction.guild, log);
    await logModAction(supabase, { type: 'ban', userId: target.id, moderatorId: interaction.user.id, reason });
}

// ── /timeout ───────────────────────────────────────────────────────────
async function handleTimeout(interaction, supabase) {
    const target = interaction.options.getUser('uzytkownik');
    const minutes = interaction.options.getInteger('minuty');
    const reason = interaction.options.getString('powod') || 'Brak podanego powodu';

    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) {
        return interaction.editReply('❌ Nie znaleziono tego użytkownika na serwerze.');
    }
    if (!canModerate(interaction, member)) {
        return interaction.editReply('❌ Nie możesz wyciszyć tego użytkownika (ma rangę równą lub wyższą od Twojej).');
    }
    if (!member.moderatable) {
        return interaction.editReply('❌ Nie mogę wyciszyć tego użytkownika (zbyt wysoka ranga lub brak uprawnień bota).');
    }

    try {
        await member.timeout(minutes * 60000, reason);
    } catch (e) {
        console.error('[MOD] Timeout error:', e.message);
        return interaction.editReply('❌ Wystąpił błąd podczas wyciszania użytkownika.');
    }

    const log = embed('warning')
        .setTitle('🔇 Użytkownik wyciszony')
        .addFields(
            { name: 'Użytkownik', value: `${target.tag} (${target.id})`, inline: true },
            { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
            { name: 'Czas', value: `${minutes} min`, inline: true },
            { name: 'Powód', value: reason, inline: false },
        )
        .setTimestamp();

    await interaction.editReply({ embeds: [log] });
    await sendModLog(interaction.guild, log);
    await logModAction(supabase, { type: 'timeout', userId: target.id, moderatorId: interaction.user.id, reason, durationMinutes: minutes });
}

// ── /warn ──────────────────────────────────────────────────────────────
async function handleWarn(interaction, supabase) {
    const target = interaction.options.getUser('uzytkownik');
    const reason = interaction.options.getString('powod');

    const { error } = await supabase.from('mod_warnings').insert({
        user_id: target.id,
        moderator_id: interaction.user.id,
        reason,
    });
    if (error) {
        console.error('[MOD] Warn insert error:', error.message);
        return interaction.editReply('❌ Wystąpił błąd podczas zapisywania ostrzeżenia.');
    }

    const { count } = await supabase
        .from('mod_warnings')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', target.id);

    const log = embed('warning')
        .setTitle('⚠️ Ostrzeżenie')
        .addFields(
            { name: 'Użytkownik', value: `${target.tag} (${target.id})`, inline: true },
            { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
            { name: 'Łącznie ostrzeżeń', value: `${count ?? '?'}`, inline: true },
            { name: 'Powód', value: reason, inline: false },
        )
        .setTimestamp();

    await interaction.editReply({ embeds: [log] });
    await sendModLog(interaction.guild, log);

    // Best-effort DM - many users have DMs closed to non-friends, that's
    // not an error worth surfacing to the moderator.
    try {
        const member = await interaction.guild.members.fetch(target.id).catch(() => null);
        await member?.send(`⚠️ Masz ostrzeżenie na serwerze **${interaction.guild.name}**.\nPowód: ${reason}`);
    } catch { /* DMs closed, ignore */ }
}

// ── /warnings ──────────────────────────────────────────────────────────
async function handleWarnings(interaction, supabase) {
    const target = interaction.options.getUser('uzytkownik') || interaction.user;

    const { data, error } = await supabase
        .from('mod_warnings')
        .select('*')
        .eq('user_id', target.id)
        .order('created_at', { ascending: false })
        .limit(10);

    if (error) {
        console.error('[MOD] Warnings fetch error:', error.message);
        return interaction.editReply('❌ Wystąpił błąd podczas pobierania ostrzeżeń.');
    }

    if (!data || data.length === 0) {
        return interaction.editReply(`✅ **${target.tag}** nie ma żadnych ostrzeżeń.`);
    }

    const log = embed('warning')
        .setTitle(`⚠️ Ostrzeżenia: ${target.tag}`)
        .setDescription(
            data.map((w, i) =>
                `**${i + 1}.** ${w.reason}\nOd <@${w.moderator_id}>, ${time(w.created_at, 'd')}`
            ).join('\n\n')
        );

    await interaction.editReply({ embeds: [log] });
}

module.exports = { sendModLog, logModAction, handleKick, handleBan, handleTimeout, handleWarn, handleWarnings };
