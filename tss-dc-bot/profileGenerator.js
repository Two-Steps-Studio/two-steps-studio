const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const path = require('path');
const fs = require('fs');

// Metropolis, the font of the website. One family name per file: canvas 1.x
// draws every weight of a shared family with the file registered last.
// registerFromPath() doesn't throw on failure (a broken file, or missing
// system fontconfig -- see Dockerfile), it just leaves the family out and the
// card gets some other font or no text at all, so check and log it.
const FONTS = { 'Metropolis Bold': 'Metropolis-700.woff2', 'Metropolis Regular': 'Metropolis-400.woff2' };
for (const [family, file] of Object.entries(FONTS)) {
    if (!GlobalFonts.registerFromPath(path.join(__dirname, 'assets', 'fonts', file), family)) {
        console.error(`[PROFILE] ${file} failed to register - card text will be wrong or missing.`);
    }
}

const BACKGROUND_DIR = path.join(__dirname, 'assets', 'discord', 'backgrounds');
const ASSETS_DIR = path.join(__dirname, 'assets', 'discord');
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

// Static assets (coin icon, background images) are the same file every
// time they're drawn - createProfileCard()/createWelcomeCard() used to
// loadImage() (disk read + PNG decode) them fresh on every single card,
// even though /profile is one of the most-used commands. Cache the
// decoded Image the first time each path is loaded instead. Per-user
// avatars are NOT cached here - those genuinely differ per call and are
// loaded separately.
const staticImageCache = new Map(); // path -> loaded Image
async function loadImageCached(imgPath) {
    if (staticImageCache.has(imgPath)) return staticImageCache.get(imgPath);
    const img = await loadImage(imgPath);
    staticImageCache.set(imgPath, img);
    return img;
}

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

/**
 * Creates a profile card image buffer.
 * @param {Object} userData
 * @param {string} userData.username
 * @param {number} userData.level
 * @param {string} [userData.avatarURL]
 * @param {string} [userData.background]
 */
async function createProfileCard(userData) {
    const canvas = createCanvas(1000, 500);
    const ctx = canvas.getContext('2d');

    // Załaduj monetę (coin)
    let coinImage = null;
    try {
        coinImage = await loadImageCached(path.join(ASSETS_DIR, 'Coin TSS.png'));
    } catch (e) {
        console.warn('[PROFILE] Coin image not found:', e.message);
    }

    // Helper do rysowania monety obok tekstu
    function drawCoin(x, y, size = 36) {
        if (coinImage) {
            ctx.drawImage(coinImage, x, y - size * 0.75, size, size);
        }
    }

    // Załaduj tło
    // There is no 'default.png' among assets/discord/backgrounds/ — fall
    // back to the studio brand background instead of a file that never
    // existed (every user without a chosen background was silently getting
    // loadImage's fallback flat fill, not an actual background image).
    let backgroundPath = path.join(BACKGROUND_DIR, 'Two Steps Studio.png');
    if (userData.background && availableBackgrounds.includes(userData.background)) {
        const ext = ['.png', '.jpg', '.jpeg', '.gif'].find(e =>
            fs.existsSync(path.join(BACKGROUND_DIR, userData.background + e))
        );
        if (ext) backgroundPath = path.join(BACKGROUND_DIR, userData.background + ext);
    }

    try {
        const backgroundImage = await loadImageCached(backgroundPath);
        ctx.drawImage(backgroundImage, 0, 0, canvas.width, canvas.height);
    } catch (e) {
        console.warn('[PROFILE] Nie znaleziono tła, użyto domyślnego koloru');
        ctx.fillStyle = '#22FF00';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    function drawRoundedRect(x, y, w, h, r, fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
        ctx.fill();
    }

    // 2. Main Containers
    drawRoundedRect(250, 190, 730, 85, 20, '#0A0A0A80');  // Roles box (czarne przezroczyste)
    drawRoundedRect(20, 310, 960, 170, 25, '#0A0A0A80');  // Bottom Section (czarne przezroczyste)

    // 3. Avatar Section
    const avatarX = 135;
    const avatarY = 145;
    const avatarSize = 230;

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(avatarX, avatarY, (avatarSize / 2) + 8, 0, Math.PI * 2);
    ctx.fill();

    if (userData.avatarURL) {
        try {
            const avatar = await loadImage(userData.avatarURL);
            ctx.save();
            ctx.beginPath();
            ctx.arc(avatarX, avatarY, avatarSize / 2, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(avatar, avatarX - avatarSize / 2, avatarY - avatarSize / 2, avatarSize, avatarSize);
            ctx.restore();
        } catch (e) {
            ctx.fillStyle = '#9FEFFF';
            ctx.beginPath();
            ctx.arc(avatarX, avatarY, avatarSize / 2, 0, Math.PI * 2);
            ctx.fill();
        }
    } else {
        ctx.fillStyle = '#9FEFFF';
        ctx.beginPath();
        ctx.arc(avatarX, avatarY, avatarSize / 2, 0, Math.PI * 2);
        ctx.fill();
    }

    // 4. Badges (Top right) - 5 odznak w jednej linii poziomo, lekko mniejsze
    const badgeRadius = 35; // lekko zmniejszone z 38
    const startX = 625; // pozycja startowa
    const gapX = 80; // odległość pozioma między odznakami
    const startY = 55;

    // rysowanie tylko 5 odznak w jednej linii
    ctx.fillStyle = '#FFFFFF';
    const maxBadges = 5;

    for (let c = 0; c < maxBadges; c++) {
        ctx.beginPath();
        ctx.arc(startX + c * gapX, startY, badgeRadius, 0, Math.PI * 2);
        ctx.fill();
    }

    // 5. Texts
    ctx.fillStyle = '#FFFFFF'; // Zmieniono kolor tekstu na biały dla lepszej widoczności

    // Nickname - skalowanie dla długich nazw
    ctx.textAlign = 'left';
    const maxNicknameWidth = 680;
    let fontSize = 85;
    ctx.font = `bold ${fontSize}px "Metropolis Bold"`;
    let displayName = userData.username;
    let nickWidth = ctx.measureText(displayName).width;

    while (nickWidth > maxNicknameWidth && fontSize > 40) {
        fontSize -= 5;
        ctx.font = `bold ${fontSize}px "Metropolis Bold"`;
        nickWidth = ctx.measureText(displayName).width;
    }
    // The shrink loop above bottoms out at fontSize 40 with no fallback -
    // a name still wider than maxNicknameWidth at the minimum size used to
    // just keep drawing past the card's right edge, unreadable/invisible.
    // Truncate with an ellipsis once shrinking alone can't fit it.
    while (nickWidth > maxNicknameWidth && displayName.length > 1) {
        displayName = displayName.slice(0, -1);
        nickWidth = ctx.measureText(displayName + '…').width;
    }
    if (displayName !== userData.username) displayName += '…';
    ctx.fillText(displayName, 265, 170);

    // Roles Label
    ctx.font = 'bold 35px "Metropolis Bold"';
    ctx.fillText('ROLES:', 265, 245);

    // Draw Role Badges
    if (userData.roles && userData.roles.length > 0) {
        const sortedRoles = userData.roles
            .filter(r => ROLE_STYLES[r])
            .sort((a, b) => ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b));

        let currentX = 410;
        // Slice(0, 5) zapobiega wyjściu rang poza box
        sortedRoles.slice(0, 5).forEach(roleName => {
            const style = ROLE_STYLES[roleName];
            ctx.font = 'bold 22px "Metropolis Bold"';
            const textWidth = ctx.measureText(style.label).width;
            const badgeWidth = textWidth + 30;

            drawRoundedRect(currentX, 215, badgeWidth, 40, 15, style.color);
            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.fillText(style.label, currentX + badgeWidth / 2, 243);

            currentX += badgeWidth + 10;
            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'left';
        });
    }

    // LEVEL Section
    ctx.textAlign = 'left';
    ctx.font = 'bold 35px "Metropolis Bold"';
    ctx.fillStyle = '#03b8ffff';
    ctx.fillText(`LEVEL ${userData.level}`, 35, 385);

    // XP Text
    ctx.textAlign = 'right';
    ctx.font = 'bold 25px "Metropolis Bold"';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`${userData.xp} XP`, 485, 385);

    // Progress Bar Background
    drawRoundedRect(35, 415, 450, 45, 22, '#0F340080');

    // Calculate Progress
    const currentLevelStartXP = Math.pow(userData.level / 0.1, 2);
    const nextLevelStartXP = Math.pow((userData.level + 1) / 0.1, 2);
    const neededXP = nextLevelStartXP - currentLevelStartXP;
    const currentProgressXP = userData.xp - currentLevelStartXP;
    const progressPercent = Math.min(Math.max(currentProgressXP / neededXP, 0), 1);

    if (progressPercent > 0) {
        const barWidth = Math.max(8, 450 * progressPercent);
        const dynamicRadius = Math.min(22, barWidth / 2);

        drawRoundedRect(35, 415, barWidth, 45, 22, '#22FF00');
    }

// ── MONEY Section (na dole karty) ────────────────────────
    const coinSize = 38;
    const moneyX  = 580;
    const moneyY  = 370;  // Pod sekcją LEVEL

// Nagłówek MONEY
    ctx.textAlign = 'right';
    ctx.font = 'bold 70px "Metropolis Bold"';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('MONEY', 940, moneyY);

// BANK: wartość [coin]
    ctx.textAlign = 'left';
    ctx.font = 'bold 35px "Metropolis Bold"';
    ctx.fillStyle = '#FFFFFF';

    ctx.fillText('BANK:', moneyX, moneyY + 50);
    const bankValue = userData.bank || 0;
    const bankText  = `${bankValue}`;
    const bankLabelWidth = ctx.measureText('BANK: ').width;
    ctx.fillText(bankText, moneyX + bankLabelWidth, moneyY + 50);
    const bankTextWidth = ctx.measureText(bankText).width;
    drawCoin(moneyX + bankLabelWidth + bankTextWidth + 5, moneyY + 50, coinSize);

// WALLET: wartość [coin]
    ctx.fillText('WALLET:', moneyX, moneyY + 87);

    const walletValue = userData.money || 0;
    const walletText  = `${walletValue}`;
    const walletLabelWidth = ctx.measureText('WALLET: ').width;
    ctx.fillText(walletText, moneyX + walletLabelWidth, moneyY + 87);
    const walletTextWidth = ctx.measureText(walletText).width;
    drawCoin(moneyX + walletLabelWidth + walletTextWidth + 5, moneyY + 87, coinSize);

    return canvas.toBuffer('image/png');
}

/**
 * Creates a welcome card image buffer for a new member.
 * @param {Object} userData
 * @param {string} userData.username
 * @param {string} [userData.avatarURL]
 * @param {number} userData.memberCount
 */
async function createWelcomeCard(userData) {
    const canvas = createCanvas(1000, 400);
    const ctx = canvas.getContext('2d');

    try {
        const backgroundImage = await loadImageCached(path.join(BACKGROUND_DIR, 'Two Steps Studio.png'));
        ctx.drawImage(backgroundImage, 0, 0, canvas.width, canvas.height);
    } catch (e) {
        console.warn('[WELCOME] Nie znaleziono tła, użyto domyślnego koloru');
        ctx.fillStyle = '#1bbdbd';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Dark overlay so white text stays readable over any background.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const avatarX = canvas.width / 2;
    const avatarY = 130;
    const avatarSize = 180;

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(avatarX, avatarY, avatarSize / 2 + 6, 0, Math.PI * 2);
    ctx.fill();

    if (userData.avatarURL) {
        try {
            const avatar = await loadImage(userData.avatarURL);
            ctx.save();
            ctx.beginPath();
            ctx.arc(avatarX, avatarY, avatarSize / 2, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(avatar, avatarX - avatarSize / 2, avatarY - avatarSize / 2, avatarSize, avatarSize);
            ctx.restore();
        } catch (e) {
            ctx.fillStyle = '#9FEFFF';
            ctx.beginPath();
            ctx.arc(avatarX, avatarY, avatarSize / 2, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // Username - same shrink-then-ellipsis approach as the profile card
    // (profileGenerator's createProfileCard) so a long Discord name can't
    // run off the canvas edge.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    const maxNameWidth = 900;
    let fontSize = 48;
    ctx.font = `bold ${fontSize}px "Metropolis Bold"`;
    let displayName = `WITAJ, ${userData.username}!`;
    let nameWidth = ctx.measureText(displayName).width;
    while (nameWidth > maxNameWidth && fontSize > 28) {
        fontSize -= 2;
        ctx.font = `bold ${fontSize}px "Metropolis Bold"`;
        nameWidth = ctx.measureText(displayName).width;
    }
    while (nameWidth > maxNameWidth && displayName.length > 1) {
        displayName = displayName.slice(0, -1);
        nameWidth = ctx.measureText(displayName + '…').width;
    }
    if (!displayName.endsWith('!')) displayName += '…';
    ctx.fillText(displayName, avatarX, 280);

    ctx.font = '28px "Metropolis Regular"';
    ctx.fillStyle = '#cccccc';
    ctx.fillText(`Jesteś członkiem #${userData.memberCount}`, avatarX, 330);

    return canvas.toBuffer('image/png');
}

// Eksportuj funkcję do odświeżania listy tła
function refreshBackgrounds() {
    return loadAvailableBackgrounds();
}

module.exports = { createProfileCard, createWelcomeCard, availableBackgrounds, refreshBackgrounds };
