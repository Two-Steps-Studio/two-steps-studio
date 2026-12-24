// help.js – /pomoc: what a member can do with the bot. Admin commands are left
// out; Discord shows them only to people who can use them.
const { embed } = require('./theme');

const SECTIONS = [
    ['Profil', [
        ['profile', 'Twoja karta albo karta innej osoby'],
        ['backgrounds', 'wybór tła karty'],
        ['top_level', 'najwyższe poziomy'],
    ]],
    ['Monety', [
        ['daily', 'nagroda co 24 godziny'],
        ['weekly', 'nagroda co 7 dni'],
        ['work', 'praca, raz na godzinę'],
        ['balance', 'portfel i bank'],
        ['deposit', 'wpłata do banku'],
        ['withdraw', 'wypłata z banku'],
        ['pay', 'przelew do innej osoby'],
        ['shop', 'rangi, mnożniki i ozdoby'],
        ['kod', 'kod promocyjny'],
        ['top_money', 'najbogatsi'],
    ]],
    ['Wędkowanie', [
        ['fish', 'zarzuć wędkę'],
        ['afk start', 'bot łowi za Ciebie'],
        ['gear', 'ulepszanie sprzętu'],
        ['catches', 'Twoje połowy'],
        ['top_fish', 'najlepsi wędkarze'],
    ]],
    ['Społeczność', [
        ['ekipa', 'znajdź ludzi do gry'],
        ['event_list', 'eventy i zapisy'],
        ['bug', 'błąd albo opinia o naszej grze'],
        ['uslugi', 'cennik usług studia'],
        ['serverinfo', 'informacje o serwerze'],
        ['userinfo', 'informacje o osobie'],
    ]],
];

async function handleHelp(interaction, channelId) {
    await interaction.editReply({ embeds: [
        embed()
            .setTitle('Co potrafi bot')
            .setDescription(`Komendy działają na kanale <#${channelId}>. Monety i XP dostajesz też za wiadomości i rozmowy głosowe.`)
            .addFields(SECTIONS.map(([name, commands]) => ({
                name,
                value: commands.map(([command, what]) => `\`/${command}\` ${what}`).join('\n'),
            }))),
    ] });
}

module.exports = { handleHelp, SECTIONS };
