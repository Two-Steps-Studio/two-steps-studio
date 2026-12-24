// theme.js – one look for everything the bot writes: colours, coin, numbers.
// Colours follow the website (tss-website/src/app/globals.css).
const { EmbedBuilder } = require('discord.js');

const COLORS = {
    brand: 0x1bbdbd,   // default: panels, info, success
    reward: 0xffcb2f,  // money, rankings, giveaways
    warning: 0xe67e22, // warnings, timeouts, deleted messages
    danger: 0xdc3545,  // bans, kicks, automod
    muted: 0x8a8580,   // empty, ended, closed
};

const COIN = '<:CoinTSS:1548220404693213195>';

// pl-PL leaves 4-digit numbers ungrouped by default ("1500", but "12 840").
const numberFormat = new Intl.NumberFormat('pl-PL', { useGrouping: 'always' });
const num = (n) => numberFormat.format(n ?? 0);
const coins = (n) => `**${num(n)}** ${COIN}`;

/** "1 ryba", "3 ryby", "5 ryb": plural(n, 'ryba', 'ryby', 'ryb') */
function plural(n, one, few, many) {
    const tens = n % 100;
    const units = n % 10;
    if (n === 1) return `${num(n)} ${one}`;
    if (units >= 2 && units <= 4 && (tens < 12 || tens > 14)) return `${num(n)} ${few}`;
    return `${num(n)} ${many}`;
}

/** Text progress bar for embeds: ▰▰▰▱▱ */
function bar(value, max, size = 8) {
    const filled = max > 0 ? Math.round((Math.min(value, max) / max) * size) : 0;
    return '▰'.repeat(filled) + '▱'.repeat(size - filled);
}

/** Discord shows this in the reader's own time zone. */
const time = (date, style = 'f') => `<t:${Math.floor(new Date(date).getTime() / 1000)}:${style}>`;

const embed = (color = 'brand') => new EmbedBuilder().setColor(COLORS[color]);

module.exports = { COLORS, COIN, num, coins, plural, bar, time, embed };
