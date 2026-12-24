// cardKit.js – shared drawing helpers for the image cards (profileGenerator.js,
// cards.js): fonts, cached art, paper panels and text that always fits.
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const path = require('path');

// The fonts of the website: Titan One for headings, Metropolis for text. One
// family name per file: canvas 1.x draws every weight of a shared family with
// the file registered last. registerFromPath() doesn't throw on failure (a
// broken file, or missing system fontconfig -- see Dockerfile), it just leaves
// the family out and the card gets some other font or no text at all, so
// check and log it.
const FONTS = {
    'Metropolis Bold': 'Metropolis-700.woff2',
    'Metropolis Regular': 'Metropolis-400.woff2',
    'Titan One': 'TitanOne-latin.woff2',
    'Titan One Ext': 'TitanOne-latin-ext.woff2', // ż, ł, ę...
};
for (const [family, file] of Object.entries(FONTS)) {
    if (!GlobalFonts.registerFromPath(path.join(__dirname, 'assets', 'fonts', file), family)) {
        console.error(`[CARDS] ${file} failed to register - card text will be wrong or missing.`);
    }
}
const EMOJI = '"Noto Color Emoji"'; // Dockerfile; nicknames often have emoji
const display = (size) => `${size}px "Titan One", "Titan One Ext", ${EMOJI}`;
const bold = (size) => `${size}px "Metropolis Bold", ${EMOJI}`;
const regular = (size) => `${size}px "Metropolis Regular", ${EMOJI}`;

const INK = '#2b1d32';   // outline of the site's art
const PAPER = '#f7f4ee';
const MUTED = '#5c5a55';
const TEAL = '#1bbdbd';
const GOLD = '#ffcb2f';

const ART_DIR = path.join(__dirname, 'assets', 'art');
const COIN_FILE = path.join(__dirname, 'assets', 'discord', 'Coin TSS.png');

// Static assets are the same file on every card: decode each one once.
const staticImageCache = new Map(); // path -> loaded Image
async function loadStatic(file) {
    if (!staticImageCache.has(file)) staticImageCache.set(file, await loadImage(file));
    return staticImageCache.get(file);
}
const loadArt = (name) => loadStatic(path.join(ART_DIR, `${name}.png`));
const loadCoin = () => loadStatic(COIN_FILE);

// Pass only avatar URLs that come from Discord: loadImage() would fetch any
// address, and profiles.avatar_url can be edited on the website.
async function loadAvatar(url) {
    if (!url) return null;
    let timer;
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(null), 4000); });
    try {
        return await Promise.race([loadImage(url), timeout]);
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

function panel(ctx, x, y, w, h, r, { fill = PAPER, stroke = INK, line = 5 } = {}) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
    if (!stroke) return;
    ctx.lineWidth = line;
    ctx.strokeStyle = stroke;
    ctx.stroke();
}

function drawAvatar(ctx, image, name, cx, cy, radius, { ring = PAPER, ringWidth = 8, line = 5 } = {}) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius + ringWidth, 0, Math.PI * 2);
    ctx.fillStyle = ring;
    ctx.fill();
    ctx.lineWidth = line;
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    if (image) {
        ctx.drawImage(image, cx - radius, cy - radius, radius * 2, radius * 2);
    } else {
        ctx.fillStyle = TEAL;
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
        text(ctx, [...(name || '?')][0].toUpperCase(), cx, cy + radius * 0.36, { font: display(radius), align: 'center' });
    }
    ctx.restore();
}

function text(ctx, value, x, y, { font, color = INK, align = 'left' }) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
}

/** Shrinks the text down to `min`, then cuts it with an ellipsis. Returns the drawn width. */
function fitText(ctx, value, x, y, { face, size, min, maxWidth, ...style }) {
    let fontSize = size;
    const width = (s) => ctx.measureText(s).width;
    ctx.font = face(fontSize);
    while (width(value) > maxWidth && fontSize > min) ctx.font = face(--fontSize);
    if (width(value) > maxWidth) {
        const chars = [...value]; // code points, so an emoji is never cut in half
        while (chars.length > 1 && width(`${chars.join('')}…`) > maxWidth) chars.pop();
        value = `${chars.join('').trimEnd()}…`;
    }
    text(ctx, value, x, y, { ...style, font: ctx.font });
    return width(value);
}

/** Art standing on the line `bottom`, centred on `cx`. */
function standing(ctx, image, cx, bottom, height) {
    const width = image.width * (height / image.height);
    ctx.drawImage(image, cx - width / 2, bottom - height, width, height);
}

module.exports = {
    createCanvas, loadStatic, loadArt, loadCoin, loadAvatar,
    panel, drawAvatar, text, fitText, standing,
    display, bold, regular, INK, PAPER, MUTED, TEAL, GOLD,
};
