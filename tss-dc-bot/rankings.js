// rankings.js – /top_money, /top_level and the picture every ranking uses.
const { AttachmentBuilder } = require('discord.js');
const { createLeaderboardCard } = require('./cards');
const { num, embed } = require('./theme');

/** rows: [{ userId, name, value, detail }], best first. Uses editReply (already deferred). */
async function sendRanking(interaction, { title, rows, showCoin }) {
    if (!rows.length) {
        return interaction.editReply({ embeds: [embed('muted').setTitle(title).setDescription('Nie ma jeszcze nikogo w tym rankingu.')] });
    }
    // Name and avatar come from Discord, never from profiles.avatar_url (see loadAvatar).
    const people = rows.map(({ userId, ...row }) => {
        const member = interaction.guild?.members.cache.get(userId);
        return {
            ...row,
            name: member?.displayName ?? row.name ?? 'Nieznany',
            avatarURL: member?.displayAvatarURL({ extension: 'png', size: 128 }),
        };
    });
    const buffer = await createLeaderboardCard({ title, rows: people, showCoin });
    // Screen readers get the same list as text (Discord allows 1024 characters).
    const description = people.map((p, i) => `${i + 1}. ${p.name}: ${p.value}`).join(', ').slice(0, 1024);
    return interaction.editReply({ files: [new AttachmentBuilder(buffer, { name: 'ranking.png', description })] });
}

async function handleTopMoney(interaction, supabase) {
    const { data, error } = await supabase
        .from('profiles').select('id, username, money')
        .order('money', { ascending: false }).limit(10);
    if (error) throw new Error(error.message);
    await sendRanking(interaction, {
        title: 'Najbogatsi w studiu',
        showCoin: true,
        rows: data.map((p) => ({ userId: p.id, name: p.username, value: num(p.money) })),
    });
}

async function handleTopLevel(interaction, supabase) {
    const { data, error } = await supabase
        .from('profiles').select('id, username, level, xp')
        .order('xp', { ascending: false }).limit(10);
    if (error) throw new Error(error.message);
    await sendRanking(interaction, {
        title: 'Najwyższe poziomy',
        rows: data.map((p) => ({ userId: p.id, name: p.username, value: `Poziom ${p.level || 0}`, detail: `${num(p.xp)} XP` })),
    });
}

module.exports = { sendRanking, handleTopMoney, handleTopLevel };
