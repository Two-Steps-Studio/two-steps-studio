// fishing/fishing.js – logika łowienia zintegrowana z Supabase
const { FISH, RARITY_STYLES, FISHING_COOLDOWN, TRASH_CHANCE, MAX_LOCATION_LEGENDARY_BOOST, getUnlockedFish } = require('./fish.config');
const { getGearStats } = require('./gear.config');
const { fetchGearRow, rowToGearObj } = require('./wedka');
const { COIN, num, coins, plural, time, embed } = require('../theme');
const { sendRanking } = require('../rankings');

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

async function handleFishing(interaction, supabase, profile) {
    const userId = interaction.user.id;

    // 1. Cooldown z pamięci – przed defer, żeby nie blokować
    if (cooldowns.has(userId)) {
        const remaining = Math.ceil((cooldowns.get(userId) - Date.now()) / 1000);
        if (remaining > 0) {
            return interaction.reply({
                content: `⏳ Następny rzut ${time(cooldowns.get(userId), 'R')}.`,
                flags: 1 << 6,
            });
        }
    }

    if (inFlight.has(userId)) {
        return interaction.reply({
            content: '⏳ Poprzedni rzut jeszcze trwa, poczekaj chwilę.',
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
                content: `❌ Za mało monet na przynętę. Potrzebujesz ${coins(BAIT_COST)}.`,
            });
        }

        // 5. Ustaw właściwy cooldown i pokaż animację
        cooldowns.set(userId, Date.now() + effectiveCooldown * 1000);
        setTimeout(() => cooldowns.delete(userId), effectiveCooldown * 1000);

        await interaction.editReply({ content: '🎣 Wędka w wodzie...' });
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

        // Active gear bonuses go to the footer
        const bonusLines = [];
        if (valueBonus > 0)        bonusLines.push(`wartość +${Math.round(valueBonus * 100)}%`);
        if (cooldownReduction > 0) bonusLines.push(`czekanie -${cooldownReduction} s`);
        if (rarityBonus > 0)       bonusLines.push(`rzadkość +${Math.round(rarityBonus * 100)}%`);
        if (baitDiscount > 0)      bonusLines.push(`przynęta -${baitDiscount}`);
        if (xpBonus > 0)           bonusLines.push(`XP +${Math.round(xpBonus * 100)}%`);

        const result = embed()
            .setColor(style.color)
            .setAuthor({ name: interaction.member?.displayName ?? interaction.user.username, iconURL: interaction.user.displayAvatarURL() })
            .setTitle(`${fish.emoji} ${fish.name}`)
            .setDescription(isTrash
                ? `Tym razem śmieci. ${netGain >= 0 ? '+' : ''}${num(netGain)} ${COIN}`
                : `${style.emoji} **${style.label}**, ${num(weight)} kg`);

        if (!isTrash) {
            result.addFields(
                { name: 'Zysk',    value: `**${netGain >= 0 ? '+' : ''}${num(netGain)}** ${COIN}`, inline: true },
                { name: 'XP',      value: `**+${num(xpGain)}**`, inline: true },
                { name: 'Portfel', value: coins(newMoney), inline: true },
            );
        }
        if (bonusLines.length) result.setFooter({ text: `Sprzęt: ${bonusLines.join(', ')}` });

        await interaction.editReply({ content: null, embeds: [result] });
    } finally {
        inFlight.delete(userId);
    }
}

// ── /catches ─────────────────────────────────────────────────

async function handleFishInventory(interaction, supabase) {
    const userId = interaction.user.id;

    const { data: catches } = await supabase
        .from('fishing_catches')
        .select('*')
        .eq('user_id', userId)
        .order('caught_at', { ascending: false })
        .limit(10);

    if (!catches || catches.length === 0) {
        return interaction.editReply('Nie masz jeszcze żadnych ryb. Zacznij od `/fish`.');
    }

    const list = catches.map(c => {
        const s = RARITY_STYLES[c.rarity] || RARITY_STYLES.common;
        return `${s.emoji} **${c.fish_name}**, ${num(c.weight)} kg, ${num(c.value)} ${COIN}`;
    }).join('\n');

    const { data: stats } = await supabase
        .from('fishing_catches')
        .select('value, weight, fish_name')
        .eq('user_id', userId);

    const totalCaught = stats?.length || 0;
    const totalEarned = stats?.reduce((s, c) => s + (c.value || 0), 0) || 0;
    const biggest     = stats?.reduce((max, c) => c.weight > (max?.weight || 0) ? c : max, null);

    return interaction.editReply({ embeds: [
        embed()
            .setAuthor({ name: interaction.member?.displayName ?? interaction.user.username, iconURL: interaction.user.displayAvatarURL() })
            .setTitle('Ostatnie połowy')
            .setDescription(list)
            .addFields(
                { name: 'Złapane', value: `**${plural(totalCaught, 'ryba', 'ryby', 'ryb')}**`, inline: true },
                { name: 'Zarobione', value: coins(totalEarned), inline: true },
                { name: 'Największa', value: biggest ? `**${biggest.fish_name}**, ${num(biggest.weight)} kg` : 'Brak', inline: true },
            ),
    ] });
}

// ── /top_fish ────────────────────────────────────────────────

async function handleFishTop(interaction, supabase) {
    // Aggregated in Postgres (fishing_top_anglers RPC, db/fishing_top_anglers.sql)
    // instead of pulling every row in fishing_catches and grouping in JS -
    // that table is append-only with no pruning, so this scales with total
    // catches ever made instead of a fixed top-10 response.
    const { data: rows, error } = await supabase.rpc('fishing_top_anglers', { p_limit: 10 });

    if (error) throw new Error(error.message);

    return sendRanking(interaction, {
        title: 'Najlepsi wędkarze',
        showCoin: true,
        rows: rows.map(r => ({ userId: r.user_id, value: num(r.total_value), detail: plural(Number(r.catch_count), 'ryba', 'ryby', 'ryb') })),
    });
}

module.exports = { handleFishing, handleFishInventory, handleFishTop };
