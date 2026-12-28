// Which channels' messages may reach the public dashboard. Built from real
// discord.js objects, so the permissions are worked out as they are live.
const test = require('node:test');
const assert = require('node:assert');
const { ChannelType, Client, Guild, PermissionFlagsBits } = require('discord.js');
const { isPublicChannel } = require('../activityLog');

const GUILD = '100', MEMBER = '200', TEAM = '300';
const VIEW = String(PermissionFlagsBits.ViewChannel);
const allow = (id) => ({ id, type: 0, allow: VIEW, deny: '0' });
const deny = (id) => ({ id, type: 0, allow: '0', deny: VIEW });
const role = (id, permissions) => ({ id, name: id, permissions, position: 0, color: 0, colors: {} });
const channel = (id, overwrites) => ({ id, name: id, type: ChannelType.GuildText, permission_overwrites: overwrites });

const client = new Client({ intents: [] });
const guild = Reflect.construct(Guild, [client, {
    id: GUILD, name: 'TSS', owner_id: '1',
    roles: [role(GUILD, VIEW), role(MEMBER, '0'), role(TEAM, '0')],
    channels: [
        channel('1', []),
        channel('2', [deny(GUILD), allow(TEAM)]),
        channel('3', [deny(GUILD), allow(MEMBER)]),
    ],
    threads: [
        { id: '4', name: 'open', type: ChannelType.PublicThread, parent_id: '1' },
        { id: '5', name: 'private', type: ChannelType.PrivateThread, parent_id: '1' },
        { id: '6', name: 'team', type: ChannelType.PublicThread, parent_id: '2' },
    ],
}]);
const isPublic = (id, memberRoleId) => isPublicChannel(guild.channels.cache.get(id), memberRoleId);

test('open channels and their threads are public', () => {
    assert.equal(isPublic('1'), true);
    assert.equal(isPublic('4'), true);
    assert.equal(isPublic('1', MEMBER), true);
});

test('team channels, their threads and private threads are not', () => {
    for (const memberRoleId of [undefined, MEMBER]) {
        for (const id of ['2', '5', '6']) assert.equal(isPublic(id, memberRoleId), false, id);
    }
});

test('a channel opened by the role every member gets is public', () => {
    assert.equal(isPublic('3', MEMBER), true);
    assert.equal(isPublic('3'), false);
    assert.equal(isPublic('3', 'deleted-role'), false);
});
