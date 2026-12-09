// fishing/fishing.js – logika łowienia zintegrowana z Supabase
const { EmbedBuilder } = require('discord.js');
const { FISH, RARITY_STYLES, FISHING_COOLDOWN, TRASH_CHANCE, MAX_LOCATION_LEGENDARY_BOOST, getUnlockedFish } = require('./fish.config');
const { getGearStats } = require('./gear.config');
const { fetchGearRow, rowToGearObj } = require('./wedka');

const cooldowns = new Map();
// Belt-and-braces guard alongside the cooldowns placeholder below: that
// placeholder is a fixed 5s window meant to cover the fetchGearRow()
// round-trip, but under a Supabase latency spike the fetch can take longer
// than that, letting the placeholder expire and a second /fish call slip
// through before the real cooldown (set from actual gear stats) lands -
// reopening the double-catch race the placeholder exists to close.
// inFlight has no fixed duration - it's only cleared once this exact call
// finishes, so it holds regardless of how long the DB round-trip takes.
const inFlight = new Set();

// ── Losowanie ryby z uwzględnieniem bonusu rzadkości ─────────

// catchChance (Wędka gear) used to be defined and shown to the player
// ("Szansa: +X%") but never actually read anywhere - every cast already
// always returned a fish or trash, so the stat had nothing to modify.
// Wired in as a reduction of TRASH_CHANCE: a maxed Wędka (+39%) cuts the
// trash roll from 10% down to ~6.1%, so it does what the flavor text
// promises ("higher chance of catching something [worthwhile]") without
// introducing a new "caught nothing" outcome that would make casts worse
// for anyone who hasn't bought it.
function rollFish(rarityBonus = 0, locationSlots = 0, catchChance = 0) {
    if (Math.random() * 100 < TRASH_CHANCE * (1 - catchChance)) {
        const trash = Object.values(FISH).filter(f => f.rarity === 'trash');
        return trash[Math.floor(Math.random() * trash.length)];
    }

    const pool = getUnlockedFish(locationSlots);

    const BOOSTED_RARITIES = new Set(['rare', 'epic', 'legendary']);
    const legendaryBoost = locationSlots >= 4 ? MAX_LOCATION_LEGENDARY_BOOST : 0;
    const boostedPool = pool.map(fish => ({
        ...fish,
        chance: fish.rarity === 'legendary'
            ? fish.chance * (1 + rarityBonus + legendaryBoost)
            : BOOSTED_RARITIES.has(fish.rarity)
                ? fish.chance * (1 + rarityBonus)
                : fish.chance,
    }));

    const total = boostedPool.reduce((s, f) => s + f.chance, 0);
    let roll = Math.random() * total;

    for (const fish of boostedPool) {
        roll -= fish.chance;
        if (roll <= 0) return pool.find(f => f.name === fish.name) || fish;
    }
    return pool[pool.length - 1];
}

function rollWeight(fish) {
    const w = fish.minWeight + Math.random() * (fish.maxWeight - fish.minWeight);
    return Math.round(w * 100) / 100;
}

function calcValue(fish, weight, valueBonus = 0) {
    const ratio    = (weight - fish.minWeight) / ((fish.maxWeight - fish.minWeight) || 1);
    const baseCalc = Math.round(fish.baseValue + ratio * fish.baseValue * 0.5);
    return Math.round(baseCalc * (1 + valueBonus));
}

// ── XP z bonusem zanęty ───────────────────────────────────────

function calcXp(fish, xpBonus = 0) {
    return Math.round(fish.xp * (1 + xpBonus));
}

function getLevelFromXP(xp) {
    if (xp < 100) return 0;
    return Math.floor(0.1 * Math.sqrt(xp));
}

// ── /fish ────────────────────────────────────────────────────

async function handleFishing(interaction, supabase, profile, COIN = '<:CoinTSS:1548220404693213195>') {
    const userId = interaction.user.id;

    // 1. Cooldown z pamięci – przed defer, żeby nie blokować
    if (cooldowns.has(userId)) {
        const remaining = Math.ceil((cooldowns.get(userId) - Date.now()) / 1000);
        if (remaining > 0) {
            return interaction.reply({
                content: `⏳ Poczekaj jeszcze **${remaining}s** zanim znowu zarzucisz wędkę!`,
                flags: 1 << 6,
            });
        }
    }

    if (inFlight.has(userId)) {
        return interaction.reply({
            content: '⏳ Poprzednie zarzucenie wędki jeszcze się przetwarza, poczekaj chwilę...',
            flags: 1 << 6,
        });
    }
    inFlight.add(userId);

    try {
        // Reserve a placeholder cooldown synchronously, before the DB round-trips
        // below -- otherwise two near-simultaneous /fish calls can both pass
        // the check above before either call actually sets one, letting a user
        // catch (and get paid for) two fish off a single cooldown/bait check.
        // Corrected to the real duration once gear stats are known.
        cooldowns.set(userId, Date.now() + 5000);

        // 2. Defer – wszystkie operacje DB mogą teraz trwać ile chcą
        await interaction.deferReply();

        // 3. Pobierz sprzęt z Supabase
        const gearRow = await fetchGearRow(supabase, userId);
        const gearObj = rowToGearObj(gearRow);
        const { valueBonus, cooldownReduction, rarityBonus, baitDiscount, xpBonus, locationSlots, catchChance } = getGearStats(gearObj);

        const effectiveCooldown = Math.max(5, FISHING_COOLDOWN - cooldownReduction);
        const BAIT_COST         = Math.max(0, 10 - baitDiscount);

        // 4. Sprawdź gotówkę
        if ((profile.money || 0) < BAIT_COST && BAIT_COST > 0) {
            cooldowns.delete(userId); // release the reservation -- no catch happened
            return interaction.editReply({
                content: `❌ Nie stać Cię na przynętę! Potrzebujesz **${BAIT_COST} ${COIN}**.`,
            });
        }

        // 5. Ustaw właściwy cooldown i pokaż animację
        cooldowns.set(userId, Date.now() + effectiveCooldown * 1000);
        setTimeout(() => cooldowns.delete(userId), effectiveCooldown * 1000);

        await interaction.editReply({ content: '🎣 Zarzucasz wędkę...' });
        await new Promise(r => setTimeout(r, 2000));

        // 6. Losuj i oblicz
        const fish    = rollFish(rarityBonus, locationSlots, catchChance);
        const weight  = rollWeight(fish);
        const value   = calcValue(fish, weight, valueBonus);
        const xpGain  = calcXp(fish, fish.rarity === 'trash' ? 0 : xpBonus); // śmieci bez bonusu XP
        const style   = RARITY_STYLES[fish.rarity];
        const isTrash = fish.rarity === 'trash';

        const newLevel = getLevelFromXP((profile.xp || 0) + xpGain);

        // 7. Zapisz do DB
        const { data: fishRewardData, error: rewardError } = await supabase.rpc('apply_xp_money_reward', {
            p_user_id: profile.id,
            p_xp_delta: xpGain,
            p_money_delta: value - BAIT_COST,
            p_new_level: newLevel,
        });
        if (rewardError) {
            console.error('[FISHING] reward error:', rewardError.message);
            return interaction.editReply({ content: '❌ Nie udało się zapisać połowu. Spróbuj ponownie.' });
        }
        const newMoney = fishRewardData?.[0]?.money ?? Math.max(0, (profile.money || 0) - BAIT_COST + value);

        if (!isTrash) {
            const { error: catchError } = await supabase.from('fishing_catches').insert({
                user_id:   userId,
                fish_name: fish.name,
                rarity:    fish.rarity,
                weight,
                value,
            });
            if (catchError) console.error('[FISHING] catch log error:', catchError.message);
        }

        // 8. Embed z wynikiem
        const netGain = value - BAIT_COST;

        const embed = new EmbedBuilder()
            .setColor(style.color)
            .setTitle(isTrash
                ? `${fish.emoji} Wyciągnąłeś... śmieci`
                : `${fish.emoji} Złapałeś ${fish.name}!`)
            .addFields(
                { name: '📦 Rzadkość', value: `${style.emoji} ${style.label}`, inline: true },
                { name: '⚖️ Waga',     value: `${weight} kg`,                  inline: true },
                {
                    name:  '💰 Zysk',
                    value: isTrash
                        ? `Strata przynęty (-${BAIT_COST} ${COIN})`
                        : `${netGain >= 0 ? '+' : ''}${netGain} ${COIN}`,
                    inline: true,
                },
            );

        if (!isTrash) {
            embed.addFields(
                { name: '✨ XP',      value: `+${xpGain} XP`,     inline: true },
                { name: '💵 Gotówka', value: `${newMoney} ${COIN}`, inline: true },
            );
        }

        // Aktywne bonusy w footerze
        const bonusLines = [];
        if (valueBonus > 0)        bonusLines.push(`🪢 Wartość +${Math.round(valueBonus * 100)}%`);
        if (cooldownReduction > 0) bonusLines.push(`🎡 Cooldown -${cooldownReduction}s`);
        if (rarityBonus > 0)       bonusLines.push(`🪝 Rzadkość +${Math.round(rarityBonus * 100)}%`);
        if (baitDiscount > 0)      bonusLines.push(`🪱 Przynęta -${baitDiscount}$`);
        if (xpBonus > 0)           bonusLines.push(`🫙 XP +${Math.round(xpBonus * 100)}%`);

        embed.setFooter({
            text: `Cooldown: ${effectiveCooldown}s | Przynęta: ${BAIT_COST}$` +
                (bonusLines.length ? ` | ${bonusLines.join(' · ')}` : ''),
        });

        await interaction.editReply({ content: null, embeds: [embed] });
    } finally {
        inFlight.delete(userId);
    }
}

// ── /catches ─────────────────────────────────────────────────

async function handleFishInventory(interaction, supabase, COIN = '<:CoinTSS:1548220404693213195>') {
    const userId = interaction.user.id;

    const { data: catches } = await supabase
        .from('fishing_catches')
        .select('*')
        .eq('user_id', userId)
        .order('caught_at', { ascending: false })
        .limit(10);

    if (!catches || catches.length === 0) {
        return interaction.editReply('🎣 Nie masz jeszcze żadnych ryb! Użyj `/fish` żeby zacząć.');
    }

    const list = catches.map(c => {
        const s = RARITY_STYLES[c.rarity] || RARITY_STYLES.common;
        return `${s.emoji} **${c.fish_name}** – ${c.weight}kg – ${c.value} ${COIN}`;
    }).join('\n');

    const { data: stats } = await supabase
        .from('fishing_catches')
        .select('value, weight, fish_name')
        .eq('user_id', userId);

    const totalCaught = stats?.length || 0;
    const totalEarned = stats?.reduce((s, c) => s + (c.value || 0), 0) || 0;
    const biggest     = stats?.reduce((max, c) => c.weight > (max?.weight || 0) ? c : max, null);

    const embed = new EmbedBuilder()
        .setColor(0x3498db)
        .setTitle(`🎣 Ostatnie połowy – ${interaction.user.username}`)
        .setDescription(list)
        .addFields(
            { name: '🐟 Złapano',           value: `${totalCaught}`,                                              inline: true },
            { name: '💰 Zarobiono łącznie', value: `${totalEarned} ${COIN}`,                                      inline: true },
            { name: '🏆 Rekord',            value: biggest ? `${biggest.fish_name} (${biggest.weight}kg)` : '—',  inline: true },
        );

    return interaction.editReply({ embeds: [embed] });
}

// ── /top_fish ────────────────────────────────────────────────

async function handleFishTop(interaction, supabase, COIN = '<:CoinTSS:1548220404693213195>') {
    // Aggregated in Postgres (fishing_top_anglers RPC, db/fishing_top_anglers.sql)
    // instead of pulling every row in fishing_catches and grouping in JS -
    // that table is append-only with no pruning, so this scales with total
    // catches ever made instead of a fixed top-10 response.
    const { data: rows, error } = await supabase.rpc('fishing_top_anglers', { p_limit: 10 });

    if (error) console.error('[FISHING] top_fish rpc error:', error.message);

    if (!rows || rows.length === 0) {
        return interaction.editReply('Brak danych.');
    }

    const list = rows
        .map((r, i) => `**${i + 1}.** <@${r.user_id}> – ${r.catch_count} ryb, ${r.total_value} ${COIN}`)
        .join('\n');

    const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle('🏆 Top Wędkarze')
        .setDescription(list);

    return interaction.editReply({ embeds: [embed] });
}

module.exports = { handleFishing, handleFishInventory, handleFishTop };