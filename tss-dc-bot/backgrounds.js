// backgrounds.js – /backgrounds (picture + menu) and /settings tlo.
const { ActionRowBuilder, AttachmentBuilder, MessageFlags, StringSelectMenuBuilder } = require('discord.js');
const { createBackgroundsCard, backgroundLabel, getBackgrounds } = require('./profileGenerator');

const MAX_CHOICES = 25; // Discord's limit for menus and autocomplete

async function handleBackgrounds(interaction) {
    const names = getBackgrounds();
    const menu = new StringSelectMenuBuilder()
        .setCustomId('bg_set')
        .setPlaceholder('Wybierz tło swojej karty')
        .addOptions(names.slice(0, MAX_CHOICES).map((name) => ({ label: backgroundLabel(name), value: name })));
    await interaction.editReply({
        content: 'Tła karty profilu. Wybierz swoje z menu, a potem sprawdź je przez `/profile`.',
        files: [new AttachmentBuilder(await createBackgroundsCard(names), { name: 'tla.png', description: 'Podgląd wszystkich teł karty profilu' })],
        components: [new ActionRowBuilder().addComponents(menu)],
    });
}

/** Saves the background and returns the text to answer with. */
async function saveBackground(supabase, userId, name) {
    if (!getBackgrounds().includes(name)) return '❌ Nie ma takiego tła. Wszystkie zobaczysz przez `/backgrounds`.';
    const { data, error } = await supabase.from('profiles').update({ background: name }).eq('id', userId).select('id');
    if (error) {
        console.error('[BACKGROUND] Błąd zapisu:', error.message);
        return '❌ Nie udało się zapisać tła. Spróbuj ponownie.';
    }
    // No row = this person has never written or used a command here.
    if (!data.length) return '❌ Nie masz jeszcze profilu. Użyj najpierw `/profile`.';
    return `✅ Tło karty: **${backgroundLabel(name)}**. Zobacz ją przez \`/profile\`.`;
}

// Anyone can use the menu under someone's /backgrounds: it only changes their own card.
async function handleBackgroundSelect(interaction, supabase) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(await saveBackground(supabase, interaction.user.id, interaction.values[0]));
}

async function handleSettings(interaction, supabase, profile) {
    const name = interaction.options.getString('tlo');
    if (name) return interaction.editReply(await saveBackground(supabase, interaction.user.id, name));
    const current = getBackgrounds().includes(profile?.background) ? profile.background : 'Two Steps Studio';
    return interaction.editReply(`Tło Twojej karty: **${backgroundLabel(current)}**. Zmienisz je przez \`/backgrounds\` albo \`/settings tlo\`.`);
}

function backgroundChoices(focused) {
    const query = focused.toLowerCase();
    return getBackgrounds()
        .filter((name) => `${name} ${backgroundLabel(name)}`.toLowerCase().includes(query))
        .slice(0, MAX_CHOICES)
        .map((name) => ({ name: backgroundLabel(name), value: name }));
}

module.exports = { handleBackgrounds, handleBackgroundSelect, handleSettings, backgroundChoices };
