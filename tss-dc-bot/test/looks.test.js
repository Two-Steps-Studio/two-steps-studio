// What the bot shows, without Discord or a database: rankings, medals, /pomoc
// and the panels built from user data (Discord rejects a whole message when
// one field is too long or empty).
const test = require('node:test');
const assert = require('node:assert');
const { MessagePayload } = require('discord.js');
const { loadImage } = require('@napi-rs/canvas');
const { num, plural, bar } = require('../theme');
const { bestBadges } = require('../badges');
const { sendRanking } = require('../rankings');
const { backgroundChoices } = require('../backgrounds');
const { handleEventList } = require('../events/events');
const { handleShop } = require('../shop');

/** Every query-builder call returns itself; awaiting it gives the table's rows. */
function fakeSupabase(tables) {
    return { from: (table) => new Proxy({}, {
        get: (_, key, self) => (key === 'then'
            ? (resolve) => resolve({ data: tables[table] ?? [], error: null })
            : () => self),
    }) };
}

function fakeInteraction() {
    const sent = [];
    return {
        sent,
        user: { id: '1', username: 'ktoś', displayAvatarURL: () => 'https://cdn.discordapp.com/a.png' },
        editReply: async (options) => {
            // Runs the builders' own validation (limits, required fields).
            sent.push(MessagePayload.create({ client: { options: {} } }, options).resolveBody().body ?? options);
        },
    };
}

test('numbers and Polish plurals', () => {
    assert.strictEqual(num(1500).replace(/\s/g, ' '), '1 500');
    const fish = (n) => plural(n, 'ryba', 'ryby', 'ryb');
    assert.deepStrictEqual([1, 3, 5, 12, 22].map(fish), ['1 ryba', '3 ryby', '5 ryb', '12 ryb', '22 ryby']);
    assert.strictEqual(bar(2, 4, 4), '▰▰▱▱');
    assert.strictEqual(bar(0, 0, 3), '▱▱▱');
});

test('a card shows the highest reached achievement of each kind', () => {
    const level = (value, rarity) => ({ requirement_type: 'level', requirement_value: value, rarity });
    const catalog = [level(5, 'common'), level(25, 'rare'), level(50, 'epic'), { requirement_type: 'messages', requirement_value: 100, rarity: 'common' }];
    assert.deepStrictEqual(bestBadges(catalog, { level: 27, messages: 3, voice_minutes: 0 }), [{ type: 'level', value: 25, rarity: 'rare' }]);
});

test('/pomoc lists only commands that exist', (t) => {
    const { Client, SlashCommandBuilder } = require('discord.js');
    process.env.SUPABASE_URL = 'http://127.0.0.1:9';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test';
    process.env.DISCORD_TOKEN = 'test';
    t.mock.method(Client.prototype, 'login', async () => 'test');
    const toJSON = t.mock.method(SlashCommandBuilder.prototype, 'toJSON');
    require('../index.js');
    const names = new Set(toJSON.mock.calls.map((call) => call.result.name));
    for (const [, commands] of require('../help').SECTIONS) {
        for (const [command] of commands) assert.ok(names.has(command.split(' ')[0]), command);
    }
});

test('a ranking is a picture, and an empty one is a message', async () => {
    let reply;
    const interaction = { editReply: async (r) => { reply = r; } };
    const row = (i) => ({ userId: String(i), name: `Gracz ${i}`, value: num(1000 - i), detail: '5 ryb' });
    for (const count of [1, 3, 10]) {
        await sendRanking(interaction, { title: 'Ranking', rows: Array.from({ length: count }, (_, i) => row(i)) });
        assert.strictEqual((await loadImage(reply.files[0].attachment)).width, 1000);
    }
    await sendRanking(interaction, { title: 'Ranking', rows: [] });
    assert.strictEqual(reply.embeds.length, 1);
});

test('backgrounds can be found by their Polish or file name', () => {
    assert.deepStrictEqual(backgroundChoices('krow'), [{ name: 'Krowa', value: 'Cow' }]);
    assert.deepStrictEqual(backgroundChoices('cow'), [{ name: 'Krowa', value: 'Cow' }]);
    assert.ok(backgroundChoices('').length <= 25);
});

test('the event list and the shop fit in Discord limits', async () => {
    const interaction = fakeInteraction();
    const event = (id) => ({ id, name: 'N'.repeat(200), description: 'o'.repeat(500), event_date: '2030-01-01T18:00:00Z', max_participants: 5 });
    await handleEventList(interaction, fakeSupabase({
        e_sport_events: [event(1), event(2)],
        event_participants: Array.from({ length: 8 }, (_, i) => ({ event_id: 1, user_id: String(i) })),
    }));
    const item = (i) => ({ id: `item${i}`, category: 'frame', name: 'R'.repeat(120), description: '', price: 5000 });
    await handleShop(interaction, fakeSupabase({ shop_items: Array.from({ length: 12 }, (_, i) => item(i)) }), { money: 100 });
    assert.strictEqual(interaction.sent.length, 2);
});
