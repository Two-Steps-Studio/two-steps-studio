// The server deploys main by itself (scripts/auto-update.sh), so this has to
// catch a bot that would not start: it loads index.js with every module it
// uses, without connecting to Discord or the database. Modules start timers
// when loaded, hence --test-force-exit in package.json.
const test = require('node:test');
const assert = require('node:assert');
const { Client, SlashCommandBuilder } = require('discord.js');
const { GlobalFonts, loadImage } = require('@napi-rs/canvas');

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test';
process.env.DISCORD_TOKEN = 'test';

test('the bot loads, logs in and has valid slash commands', (t) => {
    const login = t.mock.method(Client.prototype, 'login', async () => 'test');
    // toJSON() throws on a command Discord would reject for its shape.
    const toJSON = t.mock.method(SlashCommandBuilder.prototype, 'toJSON');

    require('../index.js');

    assert.strictEqual(login.mock.callCount(), 1);
    const names = toJSON.mock.calls.map((call) => call.result.name);
    assert.ok(names.length > 0);
    assert.deepStrictEqual(names, [...new Set(names)], 'two commands share a name');
    assert.ok(names.length <= 100, 'Discord takes at most 100 commands');
});

test('profile and welcome cards render in our font', async () => {
    const { createProfileCard } = require('../profileGenerator');
    const { createWelcomeCard } = require('../cards');
    assert.ok(GlobalFonts.has('Metropolis Bold'));
    assert.ok(GlobalFonts.has('Metropolis Regular'));

    const user = { username: 'Zażółć', level: 5, xp: 100, money: 10, bank: 20, roles: [], memberCount: 3 };
    const profile = await loadImage(await createProfileCard(user));
    assert.deepStrictEqual([profile.width, profile.height], [1000, 500]);
    const welcome = await loadImage(await createWelcomeCard(user));
    assert.deepStrictEqual([welcome.width, welcome.height], [1000, 400]);
});
