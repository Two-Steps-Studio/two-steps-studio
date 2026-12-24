// badges.js – medals on the profile card: the highest unlocked achievement of
// each kind. Same rule as the website (tss-website/src/lib/achievements.ts).
const CACHE_MS = 60 * 60 * 1000;
let catalog = [];
let loadedAt = 0;

async function loadCatalog(supabase) {
    if (Date.now() - loadedAt < CACHE_MS) return catalog;
    loadedAt = Date.now(); // also after a failure: the card works without medals
    const { data, error } = await supabase
        .from('achievements')
        .select('rarity, requirement_type, requirement_value')
        .not('requirement_type', 'is', null);
    if (error) console.error('[BADGES] Fetch error:', error.message);
    else catalog = data;
    return catalog;
}

/** Highest reached achievement per kind, from a list of achievements. */
function bestBadges(achievements, stats) {
    return ['level', 'messages', 'voice_minutes'].flatMap((type) => {
        const best = achievements
            .filter((a) => a.requirement_type === type && a.requirement_value <= stats[type])
            .sort((a, b) => b.requirement_value - a.requirement_value)[0];
        return best ? [{ type, value: best.requirement_value, rarity: best.rarity }] : [];
    });
}

async function getBadges(supabase, profile, level) {
    return bestBadges(await loadCatalog(supabase), {
        level,
        messages: profile.total_messages || 0,
        voice_minutes: profile.total_voice_minutes || 0,
    });
}

module.exports = { getBadges, bestBadges };
