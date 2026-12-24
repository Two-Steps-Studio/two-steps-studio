// Members kept in step between the website and Discord (website:
// src/db/migrations/add-member-sync.sql, /admin/members). role_mappings
// says which Discord role stands for which team (members or leads) or site
// role (ADMIN, MODERATOR). kenic's rule: the last change wins, both ways.
//
// - member_sync (queued by the panel): set the person's mapped roles on
//   Discord to match team_members / user_roles. Optional welcome DM.
// - role_mapping_sync (queued when a mapping is added): merge both sides,
//   so nobody loses a role just because a mapping was added.
// - onMemberRolesChanged (guildMemberUpdate): a mapped role given or taken
//   by hand on Discord is written back to the site, then the person is
//   synced once so a lead role always comes with the members' role.
// Only mapped roles are ever touched.

const SNOWFLAKE = /^\d{15,20}$/;

// ── Pure rules (memberSync.test.js) ───────────────────────────
/** Discord role ids a person should hold, from their teams and site roles. */
function desiredRoleIds(mappings, teams, roles) {
    const want = new Set();
    for (const m of mappings) {
        const ok = m.global_role
            ? roles.includes(m.global_role)
            : teams.some(t => t.team_id === m.team_id && (m.team_role === 'member' || t.role === 'lead'));
        if (ok) want.add(m.discord_role_id);
    }
    return want;
}

/** Site writes for mapped roles given (added) or taken (removed) on Discord. */
function siteChangesFor(mappings, added, removed) {
    const byId = new Map(mappings.map(m => [m.discord_role_id, m]));
    const out = [];
    for (const id of added) {
        const m = byId.get(id);
        if (!m) continue;
        if (m.global_role) out.push({ kind: 'role_on', role: m.global_role });
        else out.push({ kind: m.team_role === 'lead' ? 'team_lead' : 'team_join', team_id: m.team_id });
    }
    for (const id of removed) {
        const m = byId.get(id);
        if (!m) continue;
        if (m.global_role) out.push({ kind: 'role_off', role: m.global_role });
        else out.push({ kind: m.team_role === 'lead' ? 'team_unlead' : 'team_leave', team_id: m.team_id });
    }
    return out;
}

// ── Database ──────────────────────────────────────────────────
async function loadMappings(supabase) {
    const { data, error } = await supabase.from('role_mappings').select('discord_role_id, team_id, team_role, global_role');
    if (error) {
        if (error.code === 'PGRST205' || error.code === '42P01') return [];
        throw new Error(`role_mappings: ${error.message}`);
    }
    return data || [];
}

async function sitePlaces(supabase, userId) {
    const [tm, ur] = await Promise.all([
        supabase.from('team_members').select('team_id, role').eq('profile_id', userId),
        supabase.from('user_roles').select('role').eq('user_id', userId),
    ]);
    if (tm.error) throw new Error(`team_members: ${tm.error.message}`);
    if (ur.error) throw new Error(`user_roles: ${ur.error.message}`);
    return { teams: tm.data || [], roles: (ur.data || []).map(r => r.role) };
}

async function applySiteChange(supabase, userId, c) {
    let res;
    if (c.kind === 'team_join') {
        res = await supabase.from('team_members').upsert({ team_id: c.team_id, profile_id: userId, role: 'member' }, { onConflict: 'team_id,profile_id', ignoreDuplicates: true });
    } else if (c.kind === 'team_lead') {
        res = await supabase.from('team_members').upsert({ team_id: c.team_id, profile_id: userId, role: 'lead' }, { onConflict: 'team_id,profile_id' });
    } else if (c.kind === 'team_unlead') {
        res = await supabase.from('team_members').update({ role: 'member' }).eq('team_id', c.team_id).eq('profile_id', userId).eq('role', 'lead');
    } else if (c.kind === 'team_leave') {
        res = await supabase.from('team_members').delete().eq('team_id', c.team_id).eq('profile_id', userId);
    } else if (c.kind === 'role_on') {
        const { data } = await supabase.from('user_roles').select('id').eq('user_id', userId).eq('role', c.role).limit(1);
        if (data && data.length) return;
        res = await supabase.from('user_roles').insert({ user_id: userId, role: c.role });
    } else if (c.kind === 'role_off') {
        res = await supabase.from('user_roles').delete().eq('user_id', userId).eq('role', c.role);
    }
    if (res && res.error) throw new Error(`${c.kind}: ${res.error.message}`);
}

async function audit(supabase, action, target, detail) {
    const { error } = await supabase.from('admin_audit_log').insert({ actor_id: 'discord', action, target, detail });
    if (error && error.code !== 'PGRST205' && error.code !== '42P01') console.error('[MEMBER SYNC] audit:', error.message);
}

// ── Discord ───────────────────────────────────────────────────
function guildOf(client) {
    const guild = client.guilds.cache.first();
    if (!guild) throw new Error('Bot nie jest na żadnym serwerze.');
    return guild;
}

/** Bring one member's mapped roles in line with the site. Returns problems as text. */
async function syncMember(guild, supabase, mappings, userId) {
    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member) return [];
    const { teams, roles } = await sitePlaces(supabase, userId);
    const want = desiredRoleIds(mappings, teams, roles);
    const problems = [];
    for (const m of mappings) {
        const role = guild.roles.cache.get(m.discord_role_id);
        if (!role) { problems.push(`rola ${m.discord_role_id} nie istnieje`); continue; }
        const has = member.roles.cache.has(role.id);
        if (has === want.has(role.id)) continue;
        if (!role.editable) { problems.push(`@${role.name} stoi wyżej niż rola bota`); continue; }
        try {
            if (has) await member.roles.remove(role, 'Panel /admin/members');
            else await member.roles.add(role, 'Panel /admin/members');
        } catch (e) {
            problems.push(`@${role.name}: ${e.message}`);
        }
    }
    return problems;
}

async function runMemberSync(client, supabase, payload) {
    const ids = (Array.isArray(payload?.user_ids) ? payload.user_ids : []).filter(id => SNOWFLAKE.test(String(id)));
    const guild = guildOf(client);
    const mappings = await loadMappings(supabase);
    const problems = [];
    for (const id of ids) {
        problems.push(...await syncMember(guild, supabase, mappings, id));
        if (payload.welcome_team) {
            const user = await client.users.fetch(id).catch(() => null);
            await user?.send(`Witaj w dziale **${String(payload.welcome_team).slice(0, 60)}** w Two Steps Studio. Twój zespół znajdziesz na https://twostepsstudio.gg/team`).catch(() => null);
        }
    }
    if (problems.length) throw new Error([...new Set(problems)].join('; ').slice(0, 900));
}

async function runRoleMappingSync(client, supabase, payload, ensureProfile) {
    const roleId = String(payload?.discord_role_id || '');
    const guild = guildOf(client);
    const mappings = await loadMappings(supabase);
    const mapping = mappings.find(m => m.discord_role_id === roleId);
    if (!mapping) return; // removed again before the bot got to it
    const role = guild.roles.cache.get(roleId);
    if (!role) throw new Error(`Rola ${roleId} nie istnieje na serwerze.`);

    // Discord -> site: everyone holding the role gets the place.
    await guild.members.fetch();
    const [change] = siteChangesFor([mapping], [roleId], []);
    for (const member of role.members.values()) {
        if (member.user.bot) continue;
        await ensureProfile(member);
        await applySiteChange(supabase, member.id, change);
    }

    // Site -> Discord: everyone with the place gets the role.
    const holders = mapping.global_role
        ? (await supabase.from('user_roles').select('user_id').eq('role', mapping.global_role).not('user_id', 'is', null)).data?.map(r => r.user_id)
        : (await supabase.from('team_members').select('profile_id, role').eq('team_id', mapping.team_id)).data
            ?.filter(r => mapping.team_role === 'member' || r.role === 'lead').map(r => r.profile_id);
    const problems = [];
    for (const id of new Set([...(holders || []), ...role.members.keys()])) {
        problems.push(...await syncMember(guild, supabase, mappings, id));
    }
    await audit(supabase, 'role_mapping.synced', roleId, { holders: role.members.size });
    if (problems.length) throw new Error([...new Set(problems)].join('; ').slice(0, 900));
}

/** guildMemberUpdate: a mapped role given or taken by hand goes back to the site. */
async function onMemberRolesChanged(supabase, oldMember, newMember, ensureProfile) {
    if (oldMember.partial || newMember.user.bot) return;
    const before = oldMember.roles.cache;
    const after = newMember.roles.cache;
    const added = [...after.keys()].filter(id => !before.has(id));
    const removed = [...before.keys()].filter(id => !after.has(id));
    if (!added.length && !removed.length) return;

    try {
        const mappings = await loadMappings(supabase);
        const changes = siteChangesFor(mappings, added, removed);
        if (!changes.length) return;
        // The bot's own member_sync lands here too: when Discord already
        // matches the site there is nothing to write back or log.
        const { teams, roles } = await sitePlaces(supabase, newMember.id);
        const want = desiredRoleIds(mappings, teams, roles);
        if (mappings.every(m => want.has(m.discord_role_id) === after.has(m.discord_role_id))) return;
        await ensureProfile(newMember);
        for (const c of changes) await applySiteChange(supabase, newMember.id, c);
        await audit(supabase, 'member.discord_sync', newMember.id, { changes });
        // A lead role taken by hand still leaves a member, a member role
        // taken leaves the lead role behind: one sync makes it whole again.
        await syncMember(newMember.guild, supabase, mappings, newMember.id);
    } catch (e) {
        console.error('[MEMBER SYNC] Discord -> strona:', e.message);
    }
}

module.exports = { desiredRoleIds, siteChangesFor, runMemberSync, runRoleMappingSync, onMemberRolesChanged };
