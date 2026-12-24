// events/events.js – obsługa eventów społeczności
const { ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
const { time, plural, embed } = require('../theme');

// ── /event_create ─────────────────────────────────────────────
// Permission check used to be a hardcoded role-name string ('Admin') that
// never matched this server's actual admin role name, silently locking
// everyone (including real admins) out of event creation. Command
// registration now gates this with setDefaultMemberPermissions(ManageGuild)
// (see index.js), same as every other admin command in this bot (giveaway,
// tag, promo, ticket_panel) - no in-handler check needed.

async function handleEventCreate(interaction, supabase) {
    const name            = interaction.options.getString('nazwa');
    const description     = interaction.options.getString('opis') || null;
    const dateStr         = interaction.options.getString('data');
    // getInteger() already returns null when the option wasn't provided --
    // `|| null` on top of that collapsed a real 0 (announcement-only,
    // zero-capacity event) into "no limit" too, since 0 is falsy.
    const maxParticipants = interaction.options.getInteger('max_uczestnikow');

    const parts = dateStr.match(/^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})$/);
    if (!parts) {
        return interaction.reply({
            content: '❌ Nie rozumiem tej daty. Wpisz ją tak: `25.12.2026 18:00`.',
            flags: 1 << 6,
        });
    }

    const [, day, month, year, hour, minute] = parts;
    const eventDate = new Date(`${year}-${month}-${day}T${hour}:${minute}:00`);

    if (isNaN(eventDate.getTime()) || eventDate < new Date()) {
        return interaction.reply({
            content: '❌ Ta data nie istnieje albo już minęła.',
            flags: 1 << 6,
        });
    }

    await interaction.deferReply();

    const { data, error } = await supabase.from('e_sport_events').insert({
        name,
        description,
        event_date:       eventDate.toISOString(),
        max_participants: maxParticipants,
    }).select().single();

    if (error) {
        console.error('[EVENT] Create error:', error.message);
        return interaction.editReply('❌ Błąd podczas tworzenia eventu. Spróbuj ponownie.');
    }

    const created = embed()
        .setTitle(data.name)
        .setDescription(description)
        .addFields(
            { name: 'Kiedy',   value: `${time(eventDate, 'F')}\n${time(eventDate, 'R')}`, inline: true },
            { name: 'Miejsca', value: maxParticipants ? `**${maxParticipants}**` : 'Bez limitu', inline: true },
        )
        .setFooter({ text: `Nowy event #${data.id}. Zapisy: /event_list` });

    await interaction.editReply({ embeds: [created] });
}

// ── /event_list ───────────────────────────────────────────────

async function handleEventList(interaction, supabase) {

    const { data: events, error } = await supabase
        .from('e_sport_events')
        .select('*')
        .gte('event_date', new Date().toISOString())
        .order('event_date', { ascending: true })
        .limit(10);

    if (error) {
        console.error('[EVENT] List error:', error.message);
        return interaction.editReply('❌ Błąd podczas pobierania eventów.');
    }

    if (!events || events.length === 0) {
        return interaction.editReply({
            embeds: [embed('muted').setTitle('Nadchodzące eventy').setDescription('Na razie nic nie planujemy. Zajrzyj tu później.')],
        });
    }

    // Pobierz uczestników dla wszystkich eventów naraz
    const eventIds = events.map(e => e.id);
    const { data: allParticipants } = await supabase
        .from('event_participants')
        .select('event_id, user_id, username')
        .in('event_id', eventIds);

    const list = embed()
        .setTitle('Nadchodzące eventy')
        .setFooter({ text: 'Wybierz event z menu, żeby się zapisać' });

    for (const event of events) {
        const participants = allParticipants?.filter(p => p.event_id === event.id) || [];
        const count        = participants.length;
        const seats        = event.max_participants ? `**${count}/${event.max_participants}** miejsc zajętych` : `Zapisy: **${count}**`;
        const preview      = participants.slice(0, 5).map(p => `<@${p.user_id}>`).join(', ');
        const more         = count > 5 ? ` i ${plural(count - 5, 'osoba', 'osoby', 'osób')} więcej` : '';
        const lines        = [`${time(event.event_date, 'F')} (${time(event.event_date, 'R')})`, event.description, seats, count ? `${preview}${more}` : null];

        // Discord's limits (256/1024): one older, longer row would otherwise
        // throw here and break /event_list for everyone.
        list.addFields({
            name:  `#${event.id} ${event.name}`.slice(0, 256),
            value: lines.filter(Boolean).join('\n').slice(0, 1024),
        });
    }

    const menu = new StringSelectMenuBuilder()
        .setCustomId('event_join')
        .setPlaceholder('Zapisz się na event')
        .addOptions(events.map(event => ({
            label: event.name.slice(0, 100),
            description: new Date(event.event_date).toLocaleString('pl-PL', { dateStyle: 'long', timeStyle: 'short' }),
            value: String(event.id),
        })));

    await interaction.editReply({ embeds: [list], components: [new ActionRowBuilder().addComponents(menu)] });
}

// ── /event_join ───────────────────────────────────────────────

const handleEventJoin = (interaction, supabase) => joinEvent(interaction, supabase, interaction.options.getInteger('id'));
// Menu under /event_list
const handleEventSelect = (interaction, supabase) => joinEvent(interaction, supabase, Number(interaction.values[0]));

async function joinEvent(interaction, supabase, eventId) {
    await interaction.deferReply({ flags: 1 << 6 });

    // Pobierz event
    const { data: event, error: eventError } = await supabase
        .from('e_sport_events')
        .select('*')
        .eq('id', eventId)
        .single();

    if (eventError || !event) {
        return interaction.editReply(`❌ Nie ma eventu **#${eventId}**. Listę zobaczysz przez \`/event_list\`.`);
    }

    const eventDate = new Date(event.event_date);
    if (eventDate < new Date()) {
        return interaction.editReply('❌ Ten event już się odbył.');
    }

    // join_event() (db/join_event_atomic.sql) does the "already joined"
    // check, the capacity check and the insert as one locked DB
    // transaction, closing the race where two concurrent joins for the
    // same event could both pass a separate count check before either
    // insert landed and oversell max_participants.
    const { error: joinError } = await supabase.rpc('join_event', {
        p_event_id: eventId,
        p_user_id:  interaction.user.id,
        p_username: interaction.user.username,
    });

    if (joinError) {
        const reason = joinError.message || '';
        if (reason.includes('already_joined')) {
            return interaction.editReply(`✅ Masz już miejsce na evencie **${event.name}**.`);
        }
        if (reason.includes('event_full')) {
            return interaction.editReply(`❌ Na evencie **${event.name}** nie ma już miejsc (${event.max_participants}/${event.max_participants}).`);
        }
        if (reason.includes('event_not_found')) {
            return interaction.editReply(`❌ Nie znaleziono eventu o ID **#${eventId}**.`);
        }
        console.error('[EVENT] Join error:', joinError.message);
        return interaction.editReply('❌ Błąd podczas zapisywania. Spróbuj ponownie.');
    }

    const { data: participants } = await supabase
        .from('event_participants')
        .select('user_id, username')
        .eq('event_id', eventId);

    const allAfterJoin = participants || [{ user_id: interaction.user.id }];
    const newCount     = allAfterJoin.length;
    const limit        = event.max_participants ? `${newCount}/${event.max_participants}` : `${newCount}`;
    const preview      = allAfterJoin.slice(0, 10).map(p => `<@${p.user_id}>`).join(', ');
    const extra        = allAfterJoin.length > 10 ? ` i ${plural(allAfterJoin.length - 10, 'osoba', 'osoby', 'osób')} więcej` : '';

    const joined = embed()
        .setTitle(`Masz miejsce: ${event.name}`.slice(0, 256))
        .setDescription(event.description || null)
        .addFields(
            { name: 'Kiedy',  value: `${time(eventDate, 'F')}\n${time(eventDate, 'R')}`, inline: true },
            { name: 'Zapisy', value: `**${limit}**`, inline: true },
            { name: 'Skład',  value: `${preview}${extra}` },
        );

    await interaction.editReply({ embeds: [joined] });
}

// ── /event_delete ─────────────────────────────────────────────

async function handleEventDelete(interaction, supabase) {
    const eventId = interaction.options.getInteger('id');

    const { data: event, error: fetchError } = await supabase
        .from('e_sport_events')
        .select('*')
        .eq('id', eventId)
        .single();

    if (fetchError || !event) {
        return interaction.editReply(`❌ Nie znaleziono eventu o ID **#${eventId}**.`);
    }

    // Pobierz liczbę uczestników przed usunięciem
    const { data: participants } = await supabase
        .from('event_participants')
        .select('user_id')
        .eq('event_id', eventId);

    const count = participants?.length || 0;

    // Usuń event (uczestnicy usuną się automatycznie przez ON DELETE CASCADE)
    const { error: deleteError } = await supabase
        .from('e_sport_events')
        .delete()
        .eq('id', eventId);

    if (deleteError) {
        console.error('[EVENT] Delete error:', deleteError.message);
        return interaction.editReply('❌ Błąd podczas usuwania eventu.');
    }

    const deleted = embed('danger')
        .setTitle('Event usunięty')
        .addFields(
            { name: 'Nazwa',  value: event.name, inline: true },
            { name: 'Kiedy',  value: time(event.event_date, 'F'), inline: true },
            { name: 'Zapisy', value: `**${count}**`, inline: true },
        );

    await interaction.editReply({ embeds: [deleted] });
}

module.exports = { handleEventCreate, handleEventList, handleEventJoin, handleEventSelect, handleEventDelete };
