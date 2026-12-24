// services.js – /uslugi: public price list of studio services (studio_services table).
// Ordering itself happens on the website (Stripe checkout needs a logged-in account).
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { embed } = require('./theme');

const SITE_URL = (process.env.SITE_URL || 'https://twostepsstudio.gg').replace(/\/$/, '');
const PLN = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' });
const CATEGORY_ICON = { graphics: '🎨', coding: '💻', discord: '🚀', music: '🎵' };

async function handleServices(interaction, supabase) {
    const { data: services, error } = await supabase
        .from('studio_services')
        .select('name, description, price, category')
        .eq('is_active', true)
        .order('price', { ascending: true })
        .limit(25); // Discord embed field cap

    if (error) {
        console.error('[SERVICES] Fetch error:', error.message);
        return interaction.editReply('❌ Nie udało się pobrać listy usług. Spróbuj ponownie później.');
    }

    const list = embed()
        .setTitle('Usługi studia')
        .setURL(`${SITE_URL}/services`);

    if (!services || services.length === 0) {
        list.setDescription('Teraz nie przyjmujemy zamówień. Zajrzyj tu później.');
        return interaction.editReply({ embeds: [list] });
    }

    for (const s of services) {
        const icon = CATEGORY_ICON[s.category] || '✨';
        list.addFields({
            name: `${icon} ${s.name}`.slice(0, 256),
            value: `**${PLN.format(s.price)}**\n${s.description || ''}`.slice(0, 1024),
            inline: false,
        });
    }
    list.setFooter({ text: 'Płatność kartą albo BLIK-iem' });

    await interaction.editReply({
        embeds: [list],
        components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setLabel('Zamów na stronie').setStyle(ButtonStyle.Link).setURL(`${SITE_URL}/services`),
        )],
    });
}

module.exports = { handleServices };
