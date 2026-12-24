// cards.js – pictures the bot posts by itself or for a ranking: welcome,
// level-up and top 10. The /profile card is in profileGenerator.js.
const {
    createCanvas, loadArt, loadAvatar, loadCoin,
    panel, drawAvatar, text, fitText, standing,
    display, bold, regular, INK, PAPER, MUTED, GOLD,
} = require('./cardKit');

const SKY = '#dff4f3'; // website: --ocean-bg

function cloud(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.arc(30, 0, 24, Math.PI * 0.5, Math.PI * 1.35);
    ctx.arc(58, -20, 30, Math.PI * 1.1, Math.PI * 1.85);
    ctx.arc(98, -6, 30, Math.PI * 1.35, Math.PI * 0.5);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 5 / scale;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
}

/** @param {{ username: string, avatarURL?: string, memberCount: number }} user */
async function createWelcomeCard({ username, avatarURL, memberCount }) {
    const [island, avatar] = await Promise.all([loadArt('island-studio'), loadAvatar(avatarURL)]);
    const canvas = createCanvas(1000, 400);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = SKY;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    cloud(ctx, 590, 80, 0.8);
    cloud(ctx, 880, 300, 0.7);
    cloud(ctx, 330, 60, 0.55);
    standing(ctx, island, 795, 390, 372);

    drawAvatar(ctx, avatar, username, 130, 200, 82);
    text(ctx, 'Witaj w studiu', 244, 165, { font: bold(28), color: '#0a6a6a' });
    fitText(ctx, username, 244, 222, { face: display, size: 54, min: 28, maxWidth: 335 });
    text(ctx, `Osób na serwerze: ${memberCount}`, 244, 264, { font: regular(24), color: MUTED });
    return canvas.toBuffer('image/png');
}

/** @param {{ username: string, avatarURL?: string, level: number }} user */
async function createLevelUpCard({ username, avatarURL, level }) {
    const [sprite, avatar] = await Promise.all([loadArt('base-cheer'), loadAvatar(avatarURL)]);
    const canvas = createCanvas(900, 240);
    const ctx = canvas.getContext('2d');
    panel(ctx, 4, 4, 892, 232, 28, { fill: SKY });
    drawAvatar(ctx, avatar, username, 124, 120, 72);
    text(ctx, 'Nowy poziom', 226, 90, { font: bold(26), color: '#0a6a6a' });
    fitText(ctx, username, 226, 144, { face: display, size: 46, min: 26, maxWidth: 310 });
    panel(ctx, 560, 58, 124, 124, 62, { fill: GOLD });
    fitText(ctx, String(level), 622, 142, { face: display, size: 60, min: 30, maxWidth: 96, align: 'center' });
    standing(ctx, sprite, 792, 208, 176);
    return canvas.toBuffer('image/png');
}

const PLACE_COLORS = [GOLD, '#d5d8dc', '#e0a36a'];

/**
 * Top 10 as a picture: a podium for the first three, rows for the rest.
 * @param {{ title: string, showCoin?: boolean,
 *           rows: { name: string, avatarURL?: string, value: string, detail?: string }[] }} ranking
 */
async function createLeaderboardCard({ title, rows, showCoin = false }) {
    const top = rows.slice(0, 3);
    const rest = rows.slice(3, 10);
    const [coin, sprite, avatars] = await Promise.all([
        loadCoin(), loadArt('base-cheer'), Promise.all(rows.slice(0, 10).map((r) => loadAvatar(r.avatarURL))),
    ]);
    const canvas = createCanvas(1000, 404 + (rest.length ? rest.length * 62 + 26 : 0));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const drawValue = (value, right, y, size) => {
        const width = fitText(ctx, value, right, y, { face: display, size, min: 16, maxWidth: 230, align: 'right' });
        if (showCoin) ctx.drawImage(coin, right - width - size * 1.3, y - size * 0.9, size * 1.1, size * 1.1);
    };

    ctx.fillStyle = SKY;
    ctx.fillRect(0, 0, canvas.width, 380);
    ctx.fillStyle = INK;
    ctx.fillRect(0, 378, canvas.width, 5);
    text(ctx, title, 40, 66, { font: display(44) });
    standing(ctx, sprite, 930, 116, 100);

    // 2nd on the left, 1st in the middle, 3rd on the right
    const spots = [{ x: 500, h: 172 }, { x: 206, h: 148 }, { x: 794, h: 132 }];
    top.forEach((row, i) => {
        const { x, h } = spots[i];
        const ground = 380;
        panel(ctx, x - 135, ground - h, 270, h, [20, 20, 0, 0], { fill: '#ffffff' });
        const radius = i === 0 ? 54 : 44;
        const cy = ground - h - radius + 12;
        drawAvatar(ctx, avatars[i], row.name, x, cy, radius, { ringWidth: 6 });
        panel(ctx, x + radius - 24, cy + radius - 34, 40, 40, 20, { fill: PLACE_COLORS[i], line: 4 });
        text(ctx, String(i + 1), x + radius - 4, cy + radius - 6, { font: display(22), align: 'center' });
        fitText(ctx, row.name, x, ground - h + 56, { face: bold, size: 25, min: 18, maxWidth: 236, align: 'center' });

        ctx.font = display(26);
        const valueWidth = ctx.measureText(row.value).width;
        drawValue(row.value, x + valueWidth / 2 + (showCoin ? 17 : 0), ground - h + 90, 26);
        if (row.detail) text(ctx, row.detail, x, ground - h + 118, { font: bold(18), color: MUTED, align: 'center' });
    });

    rest.forEach((row, i) => {
        const y = 404 + i * 62;
        panel(ctx, 40, y, 920, 52, 18, { fill: '#ffffff', line: 3 });
        text(ctx, String(i + 4), 74, y + 34, { font: display(22), align: 'center' });
        drawAvatar(ctx, avatars[i + 3], row.name, 124, y + 26, 18, { ringWidth: 0, line: 3 });
        fitText(ctx, row.name, 158, y + 34, { face: bold, size: 23, min: 17, maxWidth: row.detail ? 330 : 480 });
        if (row.detail) text(ctx, row.detail, 640, y + 33, { font: bold(18), color: MUTED, align: 'right' });
        drawValue(row.value, 936, y + 35, 24);
    });
    return canvas.toBuffer('image/png');
}

module.exports = { createWelcomeCard, createLevelUpCard, createLeaderboardCard };
