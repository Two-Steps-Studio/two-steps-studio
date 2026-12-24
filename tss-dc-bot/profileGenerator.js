// profileGenerator.js – the /profile card and the list of its backgrounds.
const path = require('path');
const fs = require('fs');
const { num } = require('./theme');
const {
    createCanvas, loadStatic, loadArt, loadCoin, loadAvatar,
    panel, drawAvatar, text, fitText, standing,
    display, bold, INK, PAPER, MUTED, TEAL, GOLD,
} = require('./cardKit');

const BACKGROUND_DIR = path.join(__dirname, 'assets', 'discord', 'backgrounds');
let availableBackgrounds = [];

// Załaduj dostępne tła
function loadAvailableBackgrounds() {
    try {
        const files = fs.readdirSync(BACKGROUND_DIR);
        availableBackgrounds = files
            .filter(file => /\.(jpg|jpeg|png|gif)$/i.test(file))
            .map(file => path.parse(file).name);
        console.log(`[BACKGROUNDS] Załadowano ${availableBackgrounds.length} teł:`, availableBackgrounds);
        return availableBackgrounds;
    } catch (err) {
        console.error('[BACKGROUNDS] Błąd ładowania teł:', err.message);
        availableBackgrounds = ['default']; // fallback
        return availableBackgrounds;
    }
}

// Odśwież listę tła co 30 minut
setInterval(() => {
    console.log('[BACKGROUNDS] Odświeżanie listy tła...');
    loadAvailableBackgrounds();
}, 30 * 60 * 1000);

// Załaduj tła przy uruchomieniu
loadAvailableBackgrounds();

const ROLE_STYLES = {
    "〔 👑︱Owner 〕": { color: "#dc3545", label: "OWNER" },
    "〔 👑︱Owner Records 〕": { color: "#9b59b6", label: "OWNER RECORDS" },
    "〔 👑︱ Co-Owner Games 〕": { color: "#3cd5d3", label: "CO-OWNER GAMES" },
    "〔 🛡️︱Administrator 〕": { color: "#f6db6f", label: "ADMIN" },
    "〔 🌐︱Moderator 〕": { color: "#2da4f3", label: "MOD" },
    "〔 💜︱Server Booster 〕": { color: "#a61cb3", label: "BOOSTER" },

    // VIP
    "〔 🦣 ︱ MVIP〕": { color: "#ee1616", label: "MVIP" },
    "〔 🐄 ︱ SVIP〕": { color: "#cea009", label: "SVIP" },
    "〔 🐨 ︱ VIP〕": { color: "#a7b11a", label: "VIP" },

    // Records
    "〔 🎙️︱Wykonawca 〕": { color: "#c8a800", label: "EXEC" },
    "〔 💽︱Producent 〕": { color: "#e09000", label: "PROD" },

    // Marketing
    "〔 📢︱Główny Marketingowiec 〕": { color: "#e81313", label: "HEAD MKT" },
    "〔 📢︱Marketingowiec 〕": { color: "#e81313", label: "MKT" },

    // Programiści
    "〔 💻︱Główny Programista 〕": { color: "#00bcd4", label: "HEAD DEV" },
    "〔 💻︱Programista 〕": { color: "#2979ff", label: "DEV" },

    // Level Design
    "〔 🗺️︱Główny Projektantant Poziomów 〕": { color: "#43a047", label: "HEAD LD" },
    "〔 🗺️︱Projektantant Poziomów 〕": { color: "#43a047", label: "LD" },

    // Artyści 2D
    "〔 🎨︱Główny Artysta 2D 〕": { color: "#8d4e1a", label: "HEAD 2D" },
    "〔 🎨︱Artysta 2D 〕": { color: "#e07820", label: "2D" },

    // Artyści 3D
    "〔 🧱︱ Główny Artysta 3D 〕": { color: "#8d4e1a", label: "HEAD 3D" },
    "〔 🧱︱Artysta 3D 〕": { color: "#e07820", label: "3D" },

    // VFX
    "〔✨︱Główny Artysta Efektów 〕": { color: "#d4c400", label: "HEAD VFX" },
    "〔✨︱Artysta Efektów 〕": { color: "#d4c400", label: "VFX" },

    // Dźwiękowcy
    "〔 🎧︱Główny Dzwiękowiec 〕": { color: "#9e9e9e", label: "HEAD SFX" },
    "〔 🎧︱Dzwiękowiec 〕": { color: "#9e9e9e", label: "SFX" },

    // Animatorzy
    "〔 🕺︱Główny Animator  〕": { color: "#1565c0", label: "HEAD ANIM" },
    "〔 🕺︱ Animator  〕": { color: "#2979ff", label: "ANIM" },

    // Testerzy
    "〔 🎮︱ Główny Tester  〕": { color: "#9c27b0", label: "HEAD QA" },
    "〔 🎮︱Tester  〕": { color: "#ce93d8", label: "QA" },

    // E-Sport
    "〔 💀︱ Call Of Duty 〕": { color: "#607d8b", label: "COD" },

    // Levele
    "〔 📊︱Level 100 〕": { color: "#23d160", label: "LVL 100" },
    "〔 📊︱Level 90 〕":  { color: "#23d160", label: "LVL 90" },
    "〔 📊︱Level 80 〕":  { color: "#23d160", label: "LVL 80" },
    "〔 📊︱Level 70 〕":  { color: "#23d160", label: "LVL 70" },
    "〔 📊︱Level 60 〕":  { color: "#23d160", label: "LVL 60" },
    "〔 📊︱Level 50 〕":  { color: "#23d160", label: "LVL 50" },
    "〔 📊︱Level 40 〕":  { color: "#23d160", label: "LVL 40" },
    "〔 📊︱Level 30 〕":  { color: "#23d160", label: "LVL 30" },
    "〔 📊︱Level 20 〕":  { color: "#23d160", label: "LVL 20" },
    "〔 📊︱Level 10 〕":  { color: "#23d160", label: "LVL 10" },
    "〔 📊︱Level 5 〕":   { color: "#23d160", label: "LVL 5" },
    "〔 📊︱Level 4 〕":   { color: "#23d160", label: "LVL 4" },
    "〔 📊︱Level 3 〕":   { color: "#23d160", label: "LVL 3" },
    "〔 📊︱Level 2 〕":   { color: "#23d160", label: "LVL 2" },
    "〔 📊︱Level 1 〕":   { color: "#23d160", label: "LVL 1" },
};

const ROLE_ORDER = Object.keys(ROLE_STYLES);

// The sprite on the card wears the clothes of the member's department.
const SPRITES = [
    { sprite: 'records', role: /Records|Wykonawca|Producent|Dzwiękowiec/ },
    { sprite: 'dev', role: /Programista/ },
    { sprite: 'games', role: /Games|Artysta|Animator|Tester|Projektantant/ },
];
const spriteFor = (roles) =>
    SPRITES.find(({ role }) => roles.some((name) => ROLE_STYLES[name] && role.test(name)))?.sprite ?? 'base';

const RARITY_COLOR = { common: '#d9d4ca', rare: '#7cc4f5', epic: '#ad83f8', legendary: GOLD }; // website: src/lib/achievements.ts

const xpForLevel = (level) => Math.pow(level * 10, 2);

/** File of a background, or the studio one when it is unknown or was never chosen. */
function backgroundFile(name) {
    const known = availableBackgrounds.includes(name) ? name : 'Two Steps Studio';
    return ['.png', '.jpg', '.jpeg', '.gif']
        .map((ext) => path.join(BACKGROUND_DIR, known + ext))
        .find((file) => fs.existsSync(file));
}

function readableOn(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? INK : '#ffffff';
}

function drawRoles(ctx, roles, x, y, maxX) {
    const known = roles
        .filter((name) => ROLE_STYLES[name])
        .sort((a, b) => ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b));
    for (const name of known) {
        const { label, color } = ROLE_STYLES[name];
        ctx.font = bold(19);
        const width = ctx.measureText(label).width + 28;
        if (x + width > maxX) return;
        panel(ctx, x, y, width, 36, 18, { fill: color, line: 3 });
        text(ctx, label, x + width / 2, y + 25, { font: bold(19), color: readableOn(color), align: 'center' });
        x += width + 10;
    }
}

// One medal per kind of achievement: a coloured disc (rarity) with a drawn
// icon and the reached threshold under it.
const ICONS = {
    level(ctx) {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const r = i % 2 ? 7 : 16;
            const a = -Math.PI / 2 + (i * Math.PI) / 5;
            ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
    },
    messages(ctx) {
        ctx.beginPath();
        ctx.roundRect(-15, -13, 30, 21, 8);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-9, 5);
        ctx.lineTo(-9, 16);
        ctx.lineTo(3, 6);
        ctx.fill();
    },
    voice_minutes(ctx) {
        ctx.beginPath();
        ctx.roundRect(-6, -16, 12, 20, 6);
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = INK;
        ctx.beginPath();
        ctx.arc(0, -2, 11, 0.15, Math.PI - 0.15);
        ctx.moveTo(0, 9);
        ctx.lineTo(0, 16);
        ctx.stroke();
    },
};
const MEDAL_LABEL = {
    level: (value) => `poz. ${value}`,
    messages: (value) => (value >= 1000 ? `${value / 1000} tys.` : String(value)),
    voice_minutes: (value) => `${Math.round(value / 60)} h`,
};

function drawMedals(ctx, badges, right, cy) {
    badges.filter(({ type }) => ICONS[type]).slice(0, 3).reverse().forEach(({ type, value, rarity }, i) => {
        const cx = right - 32 - i * 82;
        ctx.beginPath();
        ctx.arc(cx, cy, 30, 0, Math.PI * 2);
        ctx.fillStyle = RARITY_COLOR[rarity] || RARITY_COLOR.common;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = INK;
        ICONS[type](ctx);
        ctx.restore();
        text(ctx, MEDAL_LABEL[type](value), cx, cy + 53, { font: bold(16), color: MUTED, align: 'center' });
    });
}

function drawProgress(ctx, x, y, width, height, share) {
    panel(ctx, x, y, width, height, height / 2, { fill: '#e6e1d7', line: 4 });
    if (share <= 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, width - 4, height - 4, height / 2 - 2);
    ctx.clip();
    ctx.fillStyle = TEAL;
    ctx.fillRect(x, y, Math.max(12, width * share), height);
    ctx.fillStyle = INK;
    if (share < 1) ctx.fillRect(x + Math.max(12, width * share), y, 4, height);
    ctx.restore();
}

/**
 * Creates a profile card image buffer.
 * @param {Object} userData
 * @param {string} userData.username
 * @param {number} userData.level
 * @param {number} userData.xp
 * @param {number} [userData.money]
 * @param {number} [userData.bank]
 * @param {string[]} [userData.roles]
 * @param {{ type: string, value: number, rarity: string }[]} [userData.badges]
 * @param {string} [userData.avatarURL] Discord address only, see loadAvatar()
 * @param {string} [userData.background]
 */
async function createProfileCard({ username, level, xp, money = 0, bank = 0, roles = [], badges = [], avatarURL, background }) {
    const [backdrop, sprite, coin, avatar] = await Promise.all([
        loadStatic(backgroundFile(background)),
        loadArt(`${spriteFor(roles)}-happy`),
        loadCoin(),
        loadAvatar(avatarURL),
    ]);
    const canvas = createCanvas(1000, 500);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(backdrop, 0, 0, canvas.width, canvas.height);

    // Everything readable sits on paper, so any background works behind it.
    standing(ctx, sprite, 870, 153, 128);
    panel(ctx, 24, 150, 952, 326, 28);
    drawAvatar(ctx, avatar, username, 152, 168, 92);

    const medalsLeft = 948 - badges.length * 82;
    fitText(ctx, username, 272, 214, { face: display, size: 50, min: 30, maxWidth: medalsLeft - 290 });
    drawRoles(ctx, roles, 272, 238, medalsLeft - 10);
    drawMedals(ctx, badges, 948, 200);

    // Level and progress to the next one
    const from = xpForLevel(level);
    const to = xpForLevel(level + 1);
    const share = Math.min(Math.max((xp - from) / (to - from), 0), 1);
    text(ctx, `Poziom ${level}`, 56, 345, { font: display(38) });
    text(ctx, `${num(xp)} XP`, 540, 343, { font: bold(24), align: 'right' });
    drawProgress(ctx, 56, 364, 484, 40, share);
    text(ctx, `Do poziomu ${level + 1} brakuje ${num(Math.max(0, to - xp))} XP`, 56, 438, { font: bold(20), color: MUTED });

    // Money
    for (const [label, amount, y] of [['Portfel', money, 300], ['Bank', bank, 380]]) {
        panel(ctx, 580, y, 364, 66, 20, { fill: '#ffffff', line: 4 });
        ctx.drawImage(coin, 596, y + 14, 38, 38);
        text(ctx, label, 648, y + 41, { font: bold(22), color: MUTED });
        fitText(ctx, num(amount), 924, y + 44, { face: display, size: 30, min: 18, maxWidth: 180, align: 'right' });
    }

    return canvas.toBuffer('image/png');
}

/** Names shown to people: the files are in English. */
const BACKGROUND_NAMES = {
    'Two Steps Studio': 'Studio', 'Two Steps Games': 'Games', 'Two Steps Records': 'Records',
    'Two Steps DEV': 'DEV', 'Two Steps E-Sport': 'E-Sport',
    Blue: 'Niebieskie', Brown: 'Brązowe', Cow: 'Krowa', Flowers: 'Kwiaty', Green: 'Zielone',
    'Light Blue': 'Błękitne', 'Light Green': 'Jasnozielone', Orange: 'Pomarańczowe', Panther: 'Pantera',
    Pink: 'Różowe', Purple: 'Fioletowe', Red: 'Czerwone', Triangles: 'Trójkąty', Yellow: 'Żółte', Zebra: 'Zebra',
};
const backgroundLabel = (name) => BACKGROUND_NAMES[name] || name;

/** All backgrounds as one picture, in the order of `names`. */
async function createBackgroundsCard(names = availableBackgrounds) {
    const columns = 4;
    const [tileW, tileH, gap] = [225, 112, 20];
    const rows = Math.ceil(names.length / columns);
    const canvas = createCanvas(1000, rows * (tileH + 52) + gap);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const [i, name] of names.entries()) {
        const x = gap + (i % columns) * (tileW + gap);
        const y = gap + Math.floor(i / columns) * (tileH + 52);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, tileW, tileH, 16);
        ctx.clip();
        ctx.drawImage(await loadStatic(backgroundFile(name)), x, y, tileW, tileH);
        ctx.restore();
        panel(ctx, x, y, tileW, tileH, 16, { fill: 'transparent', line: 4 });
        text(ctx, backgroundLabel(name), x + tileW / 2, y + tileH + 27, { font: bold(20), align: 'center' });
    }
    return canvas.toBuffer('image/png');
}

module.exports = { createProfileCard, createBackgroundsCard, backgroundLabel, getBackgrounds: () => availableBackgrounds };
