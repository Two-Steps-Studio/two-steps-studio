// fishing/afk_fishing.js – AFK wędkowanie przy jeziorze
// Mniej opłacalne niż ręczne (~40% mniej kasy, ~30% mniej XP)

const { EmbedBuilder } = require('discord.js');
const { FISH, RARITY_STYLES, TRASH_CHANCE, MAX_LOCATION_LEGENDARY_BOOST, getUnlockedFish } = require('./fish.config');
const { getGearStats } = require('./gear.config');
const { fetchGearRow, rowToGearObj } = require('./wedka');

// ── Stałe AFK ────────────────────────────────────────────────
// Obniżone z 0.60 - AFK wymaga zera uwagi i może iść całymi godzinami bez
// przerwy, więc powinno być wyraźnie gorsze od ręcznego łowienia, nie tylko
// nieznacznie.
const AFK_VALUE_PENALTY  = 0.40;  // gracz dostaje 40% normalnej wartości ryby
const AFK_XP_PENALTY     = 0.70;  // gracz dostaje 70% normalnego XP
const AFK_INTERVAL_MS    = 60_000; // łowi co 60 sekund
const AFK_BAIT_COST      = 10;    // bazowy koszt przynęty (przed rabatem ze sprzętu)

// Opcje czasu sesji (minuty)
const SESSION_OPTIONS = [
    { label: '15 minut',   value: '15',   minutes: 15   },
    { label: '30 minut',   value: '30',   minutes: 30   },
    { label: '1 godzina',  value: '60',   minutes: 60   },
    { label: '2 godziny',  value: '120',  minutes: 120  },
    { label: '4 godziny',  value: '240',  minutes: 240  },
    { label: '8 godzin',   value: '480',  minutes: 480  },
    { label: '24 godziny', value: '1440', minutes: 1440 },
];

// Real function for the "skrzynka" gear (was pure flavor text before - its
// own shop description already promised "more room before selling" but
// nothing enforced any limit). gearSlots is the skrzynka level (0-7,
// 1:1 - see gear.config.js) and gates how long an unattended AFK session
// is allowed to run: better storage = can stay out longer before needing
// to come back. Gives the two most expensive tiers (10000/23000 coins)
// a concrete payoff instead of a stat nothing ever read.
function maxAfkMinutesForGearSlots(gearSlots) {
    if (gearSlots >= 7) return 1440; // Magazyn Pro - full 24h
    if (gearSlots >= 6) return 480;  // Lodówka turystyczna - 8h
    if (gearSlots >= 4) return 240;  // Skrzynia/Kontener - 4h (previous global max)
    if (gearSlots >= 2) return 120;  // Plecak/Walizka - 2h
    return 60;                        // Brak/Torebka - 1h
}

// Map aktywnych sesji: userId → { interval, endTime, catches[], spent, supabase, profileId }
const activeSessions = new Map();

// ── Helpers (uproszczone wersje z fishing.js) ─────────────────
// See fishing.js's rollFish() for why catchChance reduces TRASH_CHANCE
// here instead of gating a new "caught nothing" outcome.
function rollFishAfk(rarityBonus = 0, locationSlots = 0, catchChance = 0) {
    if (Math.random() * 100 < TRASH_CHANCE * (1 - catchChance)) {
        const trash = Object.values(FISH).filter(f => f.rarity === 'trash');
        return trash[Math.floor(Math.random() * trash.length)];
    }
    const pool = getUnlockedFish(locationSlots);
    const BOOSTED = new Set(['rare', 'epic', 'legendary']);
    const legendaryBoost = locationSlots >= 4 ? MAX_LOCATION_LEGENDARY_BOOST : 0;
    const boosted = pool.map(f => ({
        ...f,
        chance: f.rarity === 'legendary'
            ? f.chance * (1 + rarityBonus + legendaryBoost)
            : BOOSTED.has(f.rarity) ? f.chance * (1 + rarityBonus) : f.chance,
    }));
    const total = boosted.reduce((s, f) => s + f.chance, 0);
    let roll = Math.random() * total;
    for (const fish of boosted) {
        roll -= fish.chance;
        if (roll <= 0) return pool.find(f => f.name === fish.name) || fish;
    }
    return pool[pool.length - 1];
}

function rollWeight(fish) {
    const w = fish.minWeight + Math.random() * (fish.maxWeight - fish.minWeight);
    return Math.round(w * 100) / 100;
}

function calcValueAfk(fish, weight, valueBonus = 0) {
    const ratio    = (weight - fish.minWeight) / ((fish.maxWeight - fish.minWeight) || 1);
    const base     = Math.round(fish.baseValue + ratio * fish.baseValue * 0.5);
    const withGear = Math.round(base * (1 + valueBonus));
    return Math.round(withGear * AFK_VALUE_PENALTY); // kara AFK
}

function getLevelFromXP(xp) {
    if (!xp || xp < 100) return 0;
    return Math.floor(0.1 * Math.sqrt(xp));
}

// ── Pojedyncze łowienie AFK (wywoływane przez setInterval) ────
async function afkCatch(userId, supabase, gearStats) {
    const session = activeSessions.get(userId);
    if (!session) return;

    const { valueBonus, rarityBonus, baitDiscount, locationSlots, catchChance } = gearStats;
    const baitCost = Math.max(0, AFK_BAIT_COST - baitDiscount);

    // Pobierz aktualny profil
    const { data: profile } = await supabase
        .from('profiles')
        .select('id, money, xp, level')
        .eq('id', userId)
        .single();

    if (!profile) return;

    // Czy stać na przynętę?
    if (baitCost > 0 && (profile.money || 0) < baitCost) {
        session.stoppedReason = 'brak_kasy';
        stopSession(userId, supabase);
        // Nothing called sendAfkSummary() for this path before - the
        // 'brak_kasy' branch existed in the reason text below but was
        // unreachable, so a user who ran out of bait mid-session never
        // got any notification their AFK session had ended.
        await sendAfkSummary(userId, session, session.interaction, session.COIN, 'brak_kasy');
        return;
    }

    const fish    = rollFishAfk(rarityBonus, locationSlots, catchChance);
    const isTrash = fish.rarity === 'trash';
    const weight  = rollWeight(fish);
    const value   = isTrash ? 0 : calcValueAfk(fish, weight, valueBonus);
    const xpGain  = isTrash ? 1 : Math.round((fish.xp || 5) * AFK_XP_PENALTY);

    const newLevel = getLevelFromXP((profile.xp || 0) + xpGain);
    const netGain  = value - baitCost;

    const { error: rewardError } = await supabase.rpc('apply_xp_money_reward', {
        p_user_id: userId,
        p_xp_delta: xpGain,
        p_money_delta: netGain,
        p_new_level: newLevel,
    });
    if (rewardError) {
        console.error('[AFK] reward error:', rewardError.message);
        return; // nothing was paid or charged - don't count this catch
    }

    if (!isTrash) {
        // No .catch() here: Supabase builders don't have one, and calling it
        // threw after the reward above was already paid - the catch never
        // reached fishing_catches or the session summary.
        const { error: catchError } = await supabase.from('fishing_catches').insert({
            user_id:   userId,
            fish_name: fish.name,
            rarity:    fish.rarity,
            weight,
            value,
        });
        if (catchError) console.error('[AFK] catch log error:', catchError.message);
    }

    // Zapisz do historii sesji
    session.catches.push({ fish, weight, value, xpGain, netGain, isTrash });
    session.totalEarned += netGain;
    session.totalXp     += xpGain;
    session.totalSpent  += baitCost;

    // Best-effort, same pattern as voice_sessions in index.js: marks how
    // far this session has actually been credited, so
    // reconcileAfkFishingSessions() only replays catches since this point
    // instead of redoing the whole session from start_time on every
    // restart (which would double-pay every catch already applied above).
    supabase.from('afk_fishing_sessions').update({ last_catch_at: new Date().toISOString() }).eq('user_id', userId)
        .then(({ error }) => { if (error) console.error('[AFK] last_catch_at update error:', error.message); })
        .catch(e => console.error('[AFK] last_catch_at update error:', e.message));
}

// ── Zatrzymanie sesji ─────────────────────────────────────────
function stopSession(userId, supabase) {
    const session = activeSessions.get(userId);
    if (!session) return;
    clearInterval(session.interval);
    clearTimeout(session.endTimeout);
    activeSessions.delete(userId);
    if (supabase) {
        supabase.from('afk_fishing_sessions').delete().eq('user_id', userId)
            .then(({ error }) => { if (error) console.error('[AFK] session cleanup error:', error.message); })
            .catch(e => console.error('[AFK] session cleanup error:', e.message));
    }
}

// ── /afk start – start ───────────────────────────────────
async function handleAfkFishing(interaction, supabase, profile, COIN = '<:CoinTSS:1548220404693213195>') {
    const userId = interaction.user.id;

    // Sprawdź czy już ma aktywną sesję
    if (activeSessions.has(userId)) {
        return interaction.reply({
            content: '🪑 Już siedzisz przy jeziorze! Użyj `/afk stop` żeby zakończyć sesję wcześniej.',
            flags: 1 << 6,
        });
    }

    // Reserve the slot synchronously, before any `await` below -- the setup
    // that follows (fetching gear, editing the reply) can take long enough
    // for the user to fire /afk start again in the meantime, and both calls
    // would otherwise pass the has() check above, race to the final
    // activeSessions.set() at the end of this function, and leave the
    // loser's interval orphaned (still running, but unreachable by
    // stopSession() since the Map entry it needs got overwritten).
    activeSessions.set(userId, { interval: null, endTimeout: null });

    try {
    // Pobierz sprzęt
    await interaction.deferReply();
    const gearRow  = await fetchGearRow(supabase, userId);
    const gearObj  = rowToGearObj(gearRow);
    const gearStats = getGearStats(gearObj);
    const baitCost  = Math.max(0, AFK_BAIT_COST - gearStats.baitDiscount);

    // Pobierz wybrany czas z subkomendy (domyślnie 60 minut)
    const minutesRaw = interaction.options.getInteger('czas', false) ?? 60;
    const option     = SESSION_OPTIONS.find(o => o.minutes === minutesRaw) || SESSION_OPTIONS[2];

    const maxAllowed = maxAfkMinutesForGearSlots(gearStats.gearSlots || 0);
    if (option.minutes > maxAllowed) {
        activeSessions.delete(userId); // release the reservation - session isn't starting
        const maxOption = SESSION_OPTIONS.find(o => o.minutes === maxAllowed);
        return interaction.editReply({
            content: `🧰 Twoja skrzynka na sprzęt jest za mała na **${option.label}** sesję. Maksimum dla Twojego poziomu: **${maxOption?.label || maxAllowed + ' min'}**. Ulepsz skrzynkę w \`/gear\`, żeby zostawać dłużej.`,
        });
    }

    const durationMs = option.minutes * 60 * 1000;
    const catches    = option.minutes; // ile połowów maksymalnie (1/min)

    // Sprawdź czy stać na minimum 1 połów
    if (baitCost > 0 && (profile.money || 0) < baitCost) {
        activeSessions.delete(userId); // release the reservation -- no session actually starting
        return interaction.editReply({
            content: `❌ Nie stać Cię nawet na jedną przynętę! Potrzebujesz **${baitCost} ${COIN}**.`,
        });
    }

    const endTime = Date.now() + durationMs;

    // Embed potwierdzenia
    const bonusLines = [];
    if (gearStats.valueBonus > 0)        bonusLines.push(`🪢 Wartość +${Math.round(gearStats.valueBonus * 100)}%`);
    if (gearStats.rarityBonus > 0)       bonusLines.push(`🪝 Rzadkość +${Math.round(gearStats.rarityBonus * 100)}%`);
    if (gearStats.baitDiscount > 0)      bonusLines.push(`🪱 Przynęta -${gearStats.baitDiscount}$`);

    const startEmbed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('🪑 Siadasz przy jeziorze...')
        .setDescription(
            `Rozkładasz sprzęt i zarzucasz wędkę. Bot będzie automatycznie łowić co minutę przez **${option.label}**.\n\n` +
            `⚠️ **AFK łowienie jest mniej opłacalne** niż ręczne:\n` +
            `• Wartość ryb: **-${Math.round((1 - AFK_VALUE_PENALTY) * 100)}%**\n` +
            `• Zdobywane XP: **-${Math.round((1 - AFK_XP_PENALTY) * 100)}%**\n\n` +
            `Użyj \`/afk stop\` żeby zakończyć wcześniej i zobaczyć podsumowanie.`
        )
        .addFields(
            { name: '⏱️ Czas sesji',        value: option.label,                      inline: true },
            { name: '🪱 Koszt przynęty',     value: `${baitCost} ${COIN}/połów`,       inline: true },
            { name: '🎣 Max połowów',        value: `~${catches}`,                     inline: true },
        );

    if (bonusLines.length) {
        startEmbed.addFields({ name: '🎁 Bonusy ze sprzętu', value: bonusLines.join('\n'), inline: false });
    }

    startEmbed.setFooter({ text: `Sesja kończy się o ${new Date(endTime).toLocaleTimeString('pl-PL')}` });

    await interaction.editReply({ embeds: [startEmbed] });

    // ── Zarejestruj sesję i uruchom timer ────────────────────
    const sessionData = {
        catches:      [],
        totalEarned:  0,
        totalXp:      0,
        totalSpent:   0,
        stoppedReason: null,
        startTime:    Date.now(),
        endTime,
        interaction,   // zapisujemy żeby wysłać followUp po zakończeniu
        channel:      interaction.channel, // used by sendAfkSummary when interaction has expired (>15min) or this session was resumed by reconcileAfkFishingSessions() after a restart, where there's no live interaction at all
        COIN,
        interval:  null,
        endTimeout: null,
    };

    // Pierwsze złowienie po 60s
    sessionData.interval = setInterval(async () => {
        try {
            await afkCatch(userId, supabase, gearStats);
        } catch (e) {
            console.error('[AFK] Błąd połowu:', e.message);
        }
    }, AFK_INTERVAL_MS);

    // Automatyczne zakończenie
    sessionData.endTimeout = setTimeout(async () => {
        stopSession(userId, supabase);
        await sendAfkSummary(userId, sessionData, interaction, COIN, 'czas');
    }, durationMs);

    activeSessions.set(userId, sessionData);

    // Persist so reconcileAfkFishingSessions() can resume or finalize this
    // session if the bot restarts before it naturally ends (see
    // db/afk_fishing_sessions_schema.sql) - best-effort, same non-fatal
    // pattern as voice_sessions in index.js.
    supabase.from('afk_fishing_sessions').upsert({
        user_id:       userId,
        channel_id:    interaction.channelId,
        start_time:    new Date(sessionData.startTime).toISOString(),
        end_time:      new Date(sessionData.endTime).toISOString(),
        last_catch_at: new Date(sessionData.startTime).toISOString(),
    }, { onConflict: 'user_id' }).then(({ error }) => {
        if (error) console.error('[AFK] session persist error:', error.message);
    }).catch(e => console.error('[AFK] session persist error:', e.message));
    } catch (e) {
        // Setup failed after the slot was reserved above -- release it so
        // the user isn't permanently locked out of /afk start by a
        // leftover placeholder no interval will ever come along to clear.
        activeSessions.delete(userId);
        console.error('[AFK] Błąd podczas startu sesji:', e.message);
        try {
            if (interaction.deferred || interaction.replied) {
                await interaction.editReply({ content: '❌ Wystąpił błąd podczas rozpoczynania sesji AFK.' });
            } else {
                await interaction.reply({ content: '❌ Wystąpił błąd podczas rozpoczynania sesji AFK.', flags: 1 << 6 });
            }
        } catch {}
    }
}

// ── /afk stop – wcześniejsze zakończenie ─────────────────────
async function handleAfkStop(interaction, supabase, COIN = '<:CoinTSS:1548220404693213195>') {
    const userId = interaction.user.id;
    const session = activeSessions.get(userId);

    if (!session) {
        return await interaction.reply({
            content: '❌ Nie masz aktywnej sesji AFK. Użyj `/afk start` żeby zacząć.',
            flags: 1 << 6,
        });
    }

    stopSession(userId, supabase);
    await interaction.deferReply();
    await sendAfkSummary(userId, session, interaction, COIN, 'manual');
}

// ── Podsumowanie sesji ────────────────────────────────────────
async function sendAfkSummary(userId, session, interaction, COIN, reason) {
    const duration = Math.round((Date.now() - session.startTime) / 60000);
    const catches  = session.catches.filter(c => !c.isTrash);
    const trash    = session.catches.filter(c => c.isTrash);

    // Zlicz rarities
    const rarityCount = {};
    for (const c of catches) {
        rarityCount[c.fish.rarity] = (rarityCount[c.fish.rarity] || 0) + 1;
    }

    const rarityLines = Object.entries(rarityCount)
        .map(([r, n]) => `${RARITY_STYLES[r]?.emoji || '•'} ${RARITY_STYLES[r]?.label || r}: **${n}**`)
        .join('\n') || '—';

    // Top 3 połowy wg wartości
    const top3 = [...catches]
        .sort((a, b) => b.value - a.value)
        .slice(0, 3)
        .map(c => `${c.fish.emoji} ${c.fish.name} – ${c.weight}kg – ${c.value} ${COIN}`)
        .join('\n') || '—';

    const reasonText = {
        czas:      '⏰ Sesja dobiegła końca',
        manual:    '🛑 Sesja zakończona ręcznie',
        brak_kasy: '💸 Skończyły się pieniądze na przynętę',
    }[reason] || 'Koniec sesji';

    const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle(`🎣 Podsumowanie AFK – ${reasonText}`)
        .addFields(
            { name: '⏱️ Czas przy jeziorze',  value: `${duration} min`,                                    inline: true },
            { name: '🐟 Złapanych ryb',        value: `${catches.length}`,                                  inline: true },
            { name: '🗑️ Śmieci',              value: `${trash.length}`,                                    inline: true },
            { name: '💰 Zarobiono netto',      value: `${session.totalEarned >= 0 ? '+' : ''}${session.totalEarned} ${COIN}`, inline: true },
            { name: '✨ XP zdobyte',           value: `+${session.totalXp} XP`,                             inline: true },
            { name: '🪱 Wydano na przynęty',   value: `${session.totalSpent} ${COIN}`,                      inline: true },
            { name: '📊 Rzadkości',            value: rarityLines,                                          inline: false },
            { name: '🏆 Najlepsze połowy',     value: top3,                                                 inline: false },
        )
        .setFooter({ text: `AFK łowienie daje ~${Math.round(AFK_VALUE_PENALTY * 100)}% wartości i ~${Math.round(AFK_XP_PENALTY * 100)}% XP relative do ręcznego łowienia` });

    if (session.stoppedReason === 'brak_kasy') {
        embed.setDescription('💸 Sesja została przerwana – skończyły Ci się pieniądze na przynętę!');
    }

    try {
        if (reason === 'manual') {
            // /afk stop's own interaction is still fresh - reply directly.
            await interaction.editReply({ embeds: [embed] });
        } else {
            // 'czas' and 'brak_kasy' fire from a setInterval/setTimeout, up
            // to 4 hours after /afk start - Discord interaction tokens are
            // only valid for 15 minutes, so followUp()/editReply() here
            // failed silently for every session longer than that (i.e.
            // nearly all of them) and the summary was just never delivered.
            // A plain channel message has no such expiry. session.channel
            // covers both a live session (interaction.channel, captured at
            // /afk start) and one resumed by reconcileAfkFishingSessions()
            // after a restart, where there's no interaction at all.
            await (session.channel || session.interaction?.channel)?.send({ content: `<@${userId}>`, embeds: [embed] });
        }
    } catch (e) {
        console.error('[AFK] Błąd wysyłania podsumowania:', e.message);
    }
}

// Runs once on startup - resumes or finalizes whatever afk_fishing_sessions
// rows survived the restart (see afkCatch()/handleAfkFishing() above for
// why they exist), the same pattern reconcileVoiceSessions() in index.js
// already uses for voice XP. Missed catches are replayed for real (through
// the same afkCatch() every live catch goes through, so rewards/DB writes
// are identical to normal operation) from last_catch_at up to either now
// or the session's end_time, whichever comes first - a restart mid-session
// no longer drops the rest of it silently.
async function reconcileAfkFishingSessions(client, supabase, COIN = '<:CoinTSS:1548220404693213195>') {
    try {
        const { data: sessions, error } = await supabase.from('afk_fishing_sessions').select('*');
        if (error) {
            if (error.code !== 'PGRST205') console.error('[AFK] reconcile fetch error:', error.message);
            return;
        }

        for (const row of sessions || []) {
            const userId      = row.user_id;
            const startTime   = new Date(row.start_time).getTime();
            const endTime     = new Date(row.end_time).getTime();
            const lastCatchAt = new Date(row.last_catch_at).getTime();
            const now         = Date.now();

            let channel = null;
            try {
                channel = await client.channels.fetch(row.channel_id);
            } catch { /* channel gone - still credit the catches, just can't deliver a summary */ }

            const gearRow    = await fetchGearRow(supabase, userId);
            const gearObj    = rowToGearObj(gearRow);
            const gearStats  = getGearStats(gearObj);

            const sessionData = {
                catches: [], totalEarned: 0, totalXp: 0, totalSpent: 0,
                stoppedReason: null, startTime, endTime,
                interaction: null, channel, COIN,
                interval: null, endTimeout: null,
            };
            activeSessions.set(userId, sessionData);

            const catchUpUntil = Math.min(now, endTime);
            // Sanity cap: sessions max out at 1440 catches anyway (24h, see
            // SESSION_OPTIONS), so this only bites if the bot was down far
            // longer than any session could ever run.
            const missed = Math.min(1440, Math.max(0, Math.floor((catchUpUntil - lastCatchAt) / AFK_INTERVAL_MS)));

            for (let i = 0; i < missed; i++) {
                if (!activeSessions.has(userId)) break; // afkCatch() already stopped it (e.g. ran out of bait money)
                try {
                    await afkCatch(userId, supabase, gearStats);
                } catch (e) {
                    console.error('[AFK] reconcile catch error:', e.message);
                    break;
                }
            }

            if (!activeSessions.has(userId)) continue; // already finalized (brak_kasy) inside the loop above

            if (now >= endTime) {
                stopSession(userId, supabase);
                await sendAfkSummary(userId, sessionData, null, COIN, 'czas');
            } else {
                const remainingMs = endTime - now;
                sessionData.interval = setInterval(async () => {
                    try {
                        await afkCatch(userId, supabase, gearStats);
                    } catch (e) {
                        console.error('[AFK] Błąd połowu:', e.message);
                    }
                }, AFK_INTERVAL_MS);
                sessionData.endTimeout = setTimeout(async () => {
                    stopSession(userId, supabase);
                    await sendAfkSummary(userId, sessionData, null, COIN, 'czas');
                }, remainingMs);
                activeSessions.set(userId, sessionData);
                await supabase.from('afk_fishing_sessions')
                    .update({ last_catch_at: new Date().toISOString() })
                    .eq('user_id', userId);
            }
        }
        if (sessions?.length) console.log(`[AFK] Reconciled ${sessions.length} session(s) from before restart`);
    } catch (e) {
        console.error('[AFK] reconcile error:', e.message);
    }
}

module.exports = { handleAfkFishing, handleAfkStop, activeSessions, reconcileAfkFishingSessions };
