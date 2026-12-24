require('dotenv').config({ quiet: true });
const {
    Client,
    GatewayIntentBits,
    AttachmentBuilder,
    REST,
    Routes,
    SlashCommandBuilder,
    EmbedBuilder,
    Collection,
    ButtonBuilder,
    ButtonStyle,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    PermissionFlagsBits,
    Partials,
    ChannelType,
    MessageFlags,
} = require('discord.js');
const { createClient } = require('@supabase/supabase-js');
const { createProfileCard, createWelcomeCard, availableBackgrounds, refreshBackgrounds } = require('./profileGenerator');
const { handleFishing, handleFishInventory, handleFishTop } = require('./fishing/fishing');
const { handleShop, handleShopInteraction } = require('./shop');
const { handleWedka, handleGearInteraction } = require('./fishing/wedka');
const { handleAfkFishing, handleAfkStop, reconcileAfkFishingSessions } = require('./fishing/afk_fishing');
const { handleEventCreate, handleEventList, handleEventJoin, handleEventDelete } = require('./events/events');
const { handleServices } = require('./services');
const { sendModLog, handleKick, handleBan, handleTimeout, handleWarn, handleWarnings } = require('./moderation');
const { handleReactionRoleAdd, handleReactionRoleRemove, handleReactionAdd, handleReactionRemove } = require('./reactionRoles');
const { handleGiveawayStart, handleGiveawayEnd, startGiveawayScheduler, createGiveawayFromQueue } = require('./giveaways');
const { handleTicketPanel, handleTicketOpen, handleTicketClose, createTicketPanelFromQueue } = require('./tickets');
const { handlePromoCreate, handleRedeemCode } = require('./promo');
const { handleVoiceStateUpdate, adoptTempChannels } = require('./voiceChannels');
const { handleTempPanel } = require('./tempChannelPanel');
const { logActivity } = require('./activityLog');
const { getSetting, ensureFresh: ensureFreshSettings } = require('./settings');
const { getEarningsMultiplier } = require('./economyBonus');
const { runPanelCommand } = require('./panelCommands');
const { runMemberSync, runRoleMappingSync, onMemberRolesChanged } = require('./memberSync');
const { runStudioWatch } = require('./studioWatch');
const { runMeetingReminders } = require('./meetingReminders');
const { dbFetch } = require('./dbFetch');
const { changedOnly } = require('./changedOnly');
const { checkAutoMod } = require('./automod');
const { handleServerInfo, handleUserInfo, handleLock, handleUnlock, handleSlowmode } = require('./utility');
const { loadTags, handleTagAdd, handleTagRemove, handleTagList, checkTag } = require('./tags');
const { handleEkipa, handleEkipaButton } = require('./ekipa');
const { handleBugReport, handleBugAutocomplete } = require('./gameReports');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { global: { fetch: dbFetch } });

const COIN = '<:CoinTSS:1548220404693213195>';
// Set from /admin/bot (bot_settings); this id stays the default.
const commandsChannelId = () => getSetting('BOT_COMMANDS_CHANNEL_ID') || '1360920823258550353';

// ── Rangi Levelowe ───────────────────────────────────────────
const LEVEL_ROLES = [
    { minLevel: 100, name: '〔 📊︱Level 100 〕' },
    { minLevel: 90,  name: '〔 📊︱Level 90 〕'  },
    { minLevel: 80,  name: '〔 📊︱Level 80 〕'  },
    { minLevel: 70,  name: '〔 📊︱Level 70 〕'  },
    { minLevel: 60,  name: '〔 📊︱Level 60 〕'  },
    { minLevel: 50,  name: '〔 📊︱Level 50 〕'  },
    { minLevel: 40,  name: '〔 📊︱Level 40 〕'  },
    { minLevel: 30,  name: '〔 📊︱Level 30 〕'  },
    { minLevel: 20,  name: '〔 📊︱Level 20 〕'  },
    { minLevel: 10,  name: '〔 📊︱Level 10 〕'  },
    { minLevel: 5,   name: '〔 📊︱Level 5 〕'   },
    { minLevel: 4,   name: '〔 📊︱Level 4 〕'   },
    { minLevel: 3,   name: '〔 📊︱Level 3 〕'   },
    { minLevel: 2,   name: '〔 📊︱Level 2 〕'   },
    { minLevel: 1,   name: '〔 📊︱Level 1 〕'   },
];

const ALL_LEVEL_ROLE_NAMES = new Set(LEVEL_ROLES.map(r => r.name));

function getExpectedRoleName(level) {
    for (const entry of LEVEL_ROLES) {
        if (level >= entry.minLevel) return entry.name;
    }
    return null;
}

async function syncLevelRole(member, newLevel) {
    try {
        const guild        = member.guild;
        const expectedName = getExpectedRoleName(newLevel);

        const levelRolesOnServer = guild.roles.cache.filter(r => ALL_LEVEL_ROLE_NAMES.has(r.name));
        const memberLevelRoles   = member.roles.cache.filter(r => ALL_LEVEL_ROLE_NAMES.has(r.name));
        const expectedRole       = expectedName
            ? guild.roles.cache.find(r => r.name === expectedName)
            : null;

        if (
            expectedRole &&
            memberLevelRoles.size === 1 &&
            memberLevelRoles.has(expectedRole.id)
        ) return;

        const toRemove = memberLevelRoles.map(r => r.id);
        if (toRemove.length > 0) {
            await member.roles.remove(toRemove).catch(e =>
                console.error('[LEVEL ROLE] Błąd zdejmowania rang:', e.message)
            );
        }

        if (expectedRole) {
            await member.roles.add(expectedRole).catch(e =>
                console.error('[LEVEL ROLE] Błąd nadawania rangi:', e.message)
            );
        }
    } catch (e) {
        console.error('[LEVEL ROLE] syncLevelRole error:', e.message);
    }
}

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildPresences,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessageReactions,
    ],
    // Reaction role events on a message the bot doesn't have cached (e.g.
    // after a restart) arrive as partials - without declaring these,
    // reaction.fetch()/reaction.message.fetch() in reactionRoles.js would
    // themselves fail on exactly the messages most likely to need it.
    partials: [Partials.Message, Partials.Channel, Partials.Reaction],
});

const voiceSessions = new Collection();
const cooldowns = new Map();
// Separate, longer-window throttle for the "message" activity feed entry -
// the XP cooldown above is only 3s, which would let one chatty user
// dominate the dashboard's live activity feed.
const messageActivityCooldowns = new Map();
const MESSAGE_ACTIVITY_COOLDOWN_MS = 120000;
let messagesTodayCount = 0;
let lastDay = new Date().getDate();
let lastFullMemberFetch = 0;
const MEMBER_FETCH_INTERVAL_MS = 10 * 60 * 1000;

function getLevelFromXP(xp) {
    if (!xp || xp < 100) return 0;
    return Math.floor(0.1 * Math.sqrt(xp));
}

// Constants
const DEFAULT_STARTING_MONEY = 50;
const MESSAGE_XP_REWARD = 2;
const MESSAGE_MONEY_REWARD = 1;
const VOICE_XP_REWARD = 3;
const VOICE_MONEY_REWARD = 2;

// ── Slash Commands Definition ────────────────────────────────
const commands = [
    new SlashCommandBuilder()
        .setName('profile')
        .setDescription('Wyświetl kartę profilową Two Steps Studio')
        .addUserOption(option =>
            option
                .setName('uzytkownik')
                .setDescription('Użytkownik do wyświetlenia (opcjonalnie, domyślnie twój profil)')
                .setRequired(false)
        ),
    new SlashCommandBuilder()
        .setName('settings')
        .setDescription('Zarządzaj ustawieniami twojego profilu')
        .addStringOption(option =>
            option.setName('tlo')
                .setDescription('Zmień tło swojej karty profilowej')
                .setRequired(false)
                .setAutocomplete(true)
        ),
    new SlashCommandBuilder()
        .setName('backgrounds')
        .setDescription('Pokaż wszystkie dostępne tła'),
    new SlashCommandBuilder()
        .setName('balance')
        .setDescription('Sprawdź stan swojego konta i banku'),
    new SlashCommandBuilder()
        .setName('deposit')
        .setDescription('Wpłać monety do banku')
        .addIntegerOption(option =>
            option.setName('ilosc')
                .setDescription('Ile monet chcesz wpłacić (0 = wszystko)')
                .setRequired(true)
                .setMinValue(0)
        ),
    new SlashCommandBuilder()
        .setName('withdraw')
        .setDescription('Wypłać monety z banku')
        .addIntegerOption(option =>
            option.setName('ilosc')
                .setDescription('Ile monet chcesz wypłacić (0 = wszystko)')
                .setRequired(true)
                .setMinValue(0)
        ),
    new SlashCommandBuilder()
        .setName('top_money')
        .setDescription('Ranking najbogatszych graczy'),
    new SlashCommandBuilder()
        .setName('top_level')
        .setDescription('Ranking najwyższych poziomów'),
    new SlashCommandBuilder()
        .setName('work')
        .setDescription('Zarób trochę monet pracując dla studia'),
    new SlashCommandBuilder()
        .setName('daily')
        .setDescription('Odbierz codzienną nagrodę (raz na 24h)'),
    new SlashCommandBuilder()
        .setName('weekly')
        .setDescription('Odbierz tygodniową nagrodę (raz na 7 dni)'),
    new SlashCommandBuilder()
        .setName('shop')
        .setDescription('Kup ozdoby, rangi i dodatki'),
    new SlashCommandBuilder()
        .setName('fish')
        .setDescription('Zarzuć wędkę i złap coś cennego!'),
    new SlashCommandBuilder()
        .setName('catches')
        .setDescription('Zobacz swoje ostatnie połowy i statystyki'),
    new SlashCommandBuilder()
        .setName('top_fish')
        .setDescription('Ranking najlepszych wędkarzy'),
    new SlashCommandBuilder()
        .setName('gear')
        .setDescription('Ulepsz swój sprzęt wędkarski (żyłka, kołowrotek, haczyk, przynęta)'),
    new SlashCommandBuilder()
        .setName('afk')
        .setDescription('Zarządzaj sesją AFK - zacznij lub zakończ wędkowanie')
        .addSubcommand(sub =>
            sub.setName('start')
                .setDescription('Rozpocznij sesję AFK przy jeziorze')
                .addIntegerOption(opt =>
                    opt.setName('czas')
                        .setDescription('Jak długo chcesz siedzieć przy jeziorze?')
                        .setRequired(false)
                        .addChoices(
                            { name: '15 minut',   value: 15   },
                            { name: '30 minut',   value: 30   },
                            { name: '1 godzina',  value: 60   },
                            { name: '2 godziny',  value: 120  },
                            { name: '4 godziny',  value: 240  },
                            { name: '8 godzin',   value: 480  },
                            { name: '24 godziny', value: 1440 },
                        )
                )
        )
        .addSubcommand(sub =>
            sub.setName('stop')
                .setDescription('Zakończ sesję AFK i odbierz podsumowanie połowów')
        ),

    // ── Eventy ───────────────────────────────────────────────
    new SlashCommandBuilder()
        .setName('event_create')
        .setDescription('Utwórz nowy event')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addStringOption(opt =>
            opt.setName('nazwa')
                .setDescription('Nazwa eventu')
                .setRequired(true)
                // Discord embed field *names* (used in /event_list as
                // "#<id> – <name>") are capped at 256 chars; without this,
                // Discord's own 6000-char default allowed a name long
                // enough to throw building that field, breaking
                // /event_list for the whole server until the offending
                // event was found and deleted directly in the DB.
                .setMaxLength(200)
        )
        .addStringOption(opt =>
            opt.setName('data')
                .setDescription('Data w formacie DD.MM.YYYY HH:MM, np. 25.12.2025 18:00')
                .setRequired(true)
        )
        .addStringOption(opt =>
            opt.setName('opis')
                .setDescription('Opis eventu (opcjonalnie)')
                .setRequired(false)
                // Embed field *values* are capped at 1024 chars, and
                // /event_list packs date+limit+description+participants
                // into one field - leave plenty of room for the rest.
                .setMaxLength(500)
        )
        .addIntegerOption(opt =>
            opt.setName('max_uczestnikow')
                .setDescription('Maksymalna liczba uczestników (opcjonalnie)')
                .setRequired(false)
                // 0 or negative broke the join check in events.js (0
                // collapsed to "no limit" via `||`; negative made the
                // event permanently report full, since count>=negative is
                // always true) - only positive limits make sense anyway.
                .setMinValue(1)
        ),
    new SlashCommandBuilder()
        .setName('uslugi')
        .setDescription('Cennik usług Two Steps Studio (grafika, kod, boty Discord)'),
    new SlashCommandBuilder()
        .setName('event_list')
        .setDescription('Lista nadchodzących eventów'),
    new SlashCommandBuilder()
        .setName('event_join')
        .setDescription('Sprawdź szczegóły eventu i dołącz')
        .addIntegerOption(opt =>
            opt.setName('id')
                .setDescription('ID eventu z /event_list')
                .setRequired(true)
        ),
    new SlashCommandBuilder()
        .setName('event_delete')
        .setDescription('Usuń event (tylko admin)')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addIntegerOption(opt =>
            opt.setName('id')
                .setDescription('ID eventu do usunięcia')
                .setRequired(true)
        ),
    new SlashCommandBuilder()
        .setName('pay')
        .setDescription('Przelej monety innemu użytkownikowi')
        .addUserOption(option =>
            option.setName('uzytkownik')
                .setDescription('Użytkownik, który otrzyma przelew')
                .setRequired(true)
        )
        .addIntegerOption(option =>
            option.setName('ilosc')
                .setDescription('Ile monet chcesz przelać')
                .setRequired(true)
                .setMinValue(1)
        ),

    // ── Moderacja ──────────────────────────────────────────────
    // setDefaultMemberPermissions gates visibility/use at the Discord level
    // itself (server admins can further customize per-role in Integrations
    // settings) - sturdier than the hardcoded ADMIN_ROLE name string
    // events.js relies on, which can't be verified without live access.
    new SlashCommandBuilder()
        .setName('kick')
        .setDescription('Wyrzuć użytkownika z serwera')
        .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
        .addUserOption(opt => opt.setName('uzytkownik').setDescription('Kogo wyrzucić').setRequired(true))
        .addStringOption(opt => opt.setName('powod').setDescription('Powód').setRequired(false)),
    new SlashCommandBuilder()
        .setName('ban')
        .setDescription('Zbanuj użytkownika')
        .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
        .addUserOption(opt => opt.setName('uzytkownik').setDescription('Kogo zbanować').setRequired(true))
        .addStringOption(opt => opt.setName('powod').setDescription('Powód').setRequired(false))
        .addIntegerOption(opt =>
            opt.setName('usun_wiadomosci_dni')
                .setDescription('Usuń wiadomości z ostatnich X dni (0-7)')
                .setRequired(false)
                .setMinValue(0)
                .setMaxValue(7)
        ),
    new SlashCommandBuilder()
        .setName('timeout')
        .setDescription('Wycisz użytkownika na czas')
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption(opt => opt.setName('uzytkownik').setDescription('Kogo wyciszyć').setRequired(true))
        .addIntegerOption(opt =>
            opt.setName('minuty')
                .setDescription('Na ile minut (max 28 dni = 40320 min)')
                .setRequired(true)
                .setMinValue(1)
                .setMaxValue(40320)
        )
        .addStringOption(opt => opt.setName('powod').setDescription('Powód').setRequired(false)),
    new SlashCommandBuilder()
        .setName('warn')
        .setDescription('Daj ostrzeżenie użytkownikowi')
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption(opt => opt.setName('uzytkownik').setDescription('Kogo ostrzec').setRequired(true))
        .addStringOption(opt => opt.setName('powod').setDescription('Powód ostrzeżenia').setRequired(true).setMaxLength(300)),
    new SlashCommandBuilder()
        .setName('warnings')
        .setDescription('Pokaż historię ostrzeżeń użytkownika')
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption(opt => opt.setName('uzytkownik').setDescription('Czyje ostrzeżenia (domyślnie Twoje)').setRequired(false)),

    // ── Reaction roles ─────────────────────────────────────────
    new SlashCommandBuilder()
        .setName('reactionrole')
        .setDescription('Zarządzaj rolami przez reakcje')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        .addSubcommand(sub => sub
            .setName('add')
            .setDescription('Dodaj powiązanie reakcja -> rola na istniejącej wiadomości')
            .addStringOption(opt => opt.setName('message_id').setDescription('ID wiadomości (na tym kanale)').setRequired(true))
            .addStringOption(opt => opt.setName('emoji').setDescription('Emoji (unicode lub <:nazwa:id> dla emoji z serwera)').setRequired(true))
            .addRoleOption(opt => opt.setName('rola').setDescription('Rola do nadania').setRequired(true))
        )
        .addSubcommand(sub => sub
            .setName('remove')
            .setDescription('Usuń powiązanie reakcja -> rola')
            .addStringOption(opt => opt.setName('message_id').setDescription('ID wiadomości').setRequired(true))
            .addStringOption(opt => opt.setName('emoji').setDescription('Emoji do usunięcia').setRequired(true))
        ),

    // ── Giveaways ────────────────────────────────────────────────
    new SlashCommandBuilder()
        .setName('giveaway')
        .setDescription('Zarządzaj rozdaniami')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand(sub => sub
            .setName('start')
            .setDescription('Rozpocznij rozdanie')
            .addStringOption(opt => opt.setName('nagroda').setDescription('Co rozdajesz').setRequired(true).setMaxLength(200))
            .addIntegerOption(opt => opt.setName('minuty').setDescription('Czas trwania w minutach').setRequired(true).setMinValue(1))
            .addIntegerOption(opt => opt.setName('zwyciezcy').setDescription('Liczba zwycięzców (domyślnie 1)').setRequired(false).setMinValue(1).setMaxValue(20))
        )
        .addSubcommand(sub => sub
            .setName('end')
            .setDescription('Zakończ rozdanie wcześniej')
            .addStringOption(opt => opt.setName('message_id').setDescription('ID wiadomości rozdania').setRequired(true))
        ),

    // ── Zgłoszenia ─────────────────────────────────────────────
    new SlashCommandBuilder()
        .setName('ticket_panel')
        .setDescription('Wyślij panel z przyciskiem do otwierania zgłoszeń na tym kanale')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

    // ── Kody promocyjne ──────────────────────────────────────────
    new SlashCommandBuilder()
        .setName('promo')
        .setDescription('Zarządzaj kodami promocyjnymi')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand(sub => sub
            .setName('create')
            .setDescription('Stwórz nowy kod promocyjny')
            .addStringOption(opt => opt.setName('kod').setDescription('Treść kodu (np. LATO2026)').setRequired(true))
            .addIntegerOption(opt => opt.setName('coiny').setDescription('Ile coinów daje kod').setRequired(false).setMinValue(0))
            .addIntegerOption(opt => opt.setName('xp').setDescription('Ile XP daje kod').setRequired(false).setMinValue(0))
            .addIntegerOption(opt => opt.setName('limit').setDescription('Maks. liczba użyć (puste = bez limitu)').setRequired(false).setMinValue(1))
            .addIntegerOption(opt => opt.setName('wygasa_za_dni').setDescription('Kod wygasa po X dniach (puste = nigdy)').setRequired(false).setMinValue(1))
        ),
    new SlashCommandBuilder()
        .setName('kod')
        .setDescription('Odbierz kod promocyjny')
        .addStringOption(opt => opt.setName('kod').setDescription('Treść kodu').setRequired(true)),

    // ── Narzędzia ────────────────────────────────────────────────
    new SlashCommandBuilder()
        .setName('serverinfo')
        .setDescription('Pokaż informacje o serwerze'),
    new SlashCommandBuilder()
        .setName('userinfo')
        .setDescription('Pokaż informacje o użytkowniku')
        .addUserOption(opt => opt.setName('uzytkownik').setDescription('Kogo sprawdzić (domyślnie Ciebie)').setRequired(false)),
    new SlashCommandBuilder()
        .setName('lock')
        .setDescription('Zablokuj ten kanał dla @everyone')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
    new SlashCommandBuilder()
        .setName('unlock')
        .setDescription('Odblokuj ten kanał')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
    new SlashCommandBuilder()
        .setName('slowmode')
        .setDescription('Ustaw spowolnienie na tym kanale')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .addIntegerOption(opt =>
            opt.setName('sekundy')
                .setDescription('Sekundy między wiadomościami (0 = wyłącz)')
                .setRequired(true)
                .setMinValue(0)
                .setMaxValue(21600)
        ),

    // ── Custom tagi ──────────────────────────────────────────────
    new SlashCommandBuilder()
        .setName('tag')
        .setDescription('Zarządzaj tagami (auto-odpowiedziami)')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand(sub => sub
            .setName('add')
            .setDescription('Dodaj tag')
            .addStringOption(opt => opt.setName('trigger').setDescription('Słowo-klucz (dokładne dopasowanie)').setRequired(true))
            .addStringOption(opt => opt.setName('odpowiedz').setDescription('Co ma odpowiedzieć bot').setRequired(true).setMaxLength(2000))
        )
        .addSubcommand(sub => sub
            .setName('remove')
            .setDescription('Usuń tag')
            .addStringOption(opt => opt.setName('trigger').setDescription('Słowo-klucz do usunięcia').setRequired(true))
        )
        .addSubcommand(sub => sub.setName('list').setDescription('Lista wszystkich tagów')),

    // ── Społeczność ──────────────────────────────────────────────
    new SlashCommandBuilder()
        .setName('ekipa')
        .setDescription('Szukasz ekipy do gry? Dodaj ogłoszenie z zapisami')
        .addStringOption(opt => opt.setName('gra').setDescription('W co gracie').setRequired(true).setMaxLength(100))
        .addIntegerOption(opt => opt.setName('miejsca').setDescription('Ile osób w ekipie (razem z Tobą)').setRequired(true).setMinValue(2).setMaxValue(10))
        .addStringOption(opt => opt.setName('kiedy').setDescription('Np. 20:00 albo "teraz"').setRequired(false).setMaxLength(50))
        .addStringOption(opt => opt.setName('opis').setDescription('Dodatkowe informacje').setRequired(false).setMaxLength(500)),
    new SlashCommandBuilder()
        .setName('bug')
        .setDescription('Zgłoś błąd albo podziel się opinią o grze TSS')
        .addStringOption(opt => opt.setName('rodzaj').setDescription('Błąd czy opinia').setRequired(true)
            .addChoices({ name: 'błąd', value: 'bug' }, { name: 'opinia', value: 'feedback' }))
        .addStringOption(opt => opt.setName('gra').setDescription('Której gry dotyczy').setRequired(true).setAutocomplete(true).setMaxLength(120))
        .addStringOption(opt => opt.setName('opis').setDescription('Co się stało / co myślisz').setRequired(true).setMinLength(10).setMaxLength(2000))
        .addStringOption(opt => opt.setName('wersja').setDescription('Wersja gry').setRequired(false).setMaxLength(50))
        .addStringOption(opt => opt.setName('platforma').setDescription('Na czym grasz').setRequired(false)
            .addChoices(
                { name: 'PC', value: 'pc' },
                { name: 'Linux', value: 'linux' },
                { name: 'Mac', value: 'mac' },
                { name: 'Android', value: 'android' },
                { name: 'iOS', value: 'ios' },
                { name: 'Inne', value: 'other' },
            ))
        .addAttachmentOption(opt => opt.setName('screen').setDescription('Zrzut ekranu').setRequired(false)),
].map(cmd => cmd.toJSON());

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

async function registerCommands() {
    // CLAUDE.md documents commands as guild-specific, and CLIENT_ID/GUILD_ID
    // are already set in .env for exactly this - but this used to register
    // globally instead (Routes.applicationCommands, with the app ID
    // hardcoded rather than read from CLIENT_ID). Global commands can take
    // up to an hour to propagate after an update, and would silently become
    // available in any other guild the bot is ever added to.
    const clientId = process.env.CLIENT_ID || '1484253044421038261';
    const guildId = process.env.GUILD_ID;
    try {
        console.log('--- SYNCING SLASH COMMANDS ---');
        await rest.put(
            guildId ? Routes.applicationGuildCommands(clientId, guildId) : Routes.applicationCommands(clientId),
            { body: commands },
        );
        if (guildId) {
            // Clear the old global registration this used to create -
            // switching to guild commands alone doesn't remove it, and a
            // leftover global copy of every command would show up
            // duplicated (global + guild) until Discord's global cache
            // catches up, or forever if it never gets cleared.
            await rest.put(Routes.applicationCommands(clientId), { body: [] }).catch(err =>
                console.error('Failed to clear old global commands:', err.message)
            );
        }
        console.log(`--- SLASH COMMANDS SYNCED (${guildId ? 'guild-specific' : 'global - GUILD_ID not set'}) ---`);
    } catch (error) {
        console.error('Failed sync:', error);
    }
}

// ── Pobieranie/Tworzenie Profilu ─────────────────────────────
// The bot never overwrites an avatar the user set on the site unless they
// asked for it (profiles.discord_avatar_sync, add-discord-avatar-sync.sql).
// Without that column (migration not run yet) it only fills empty ones.
function shouldSyncAvatar(profile, discordAvatarUrl) {
    if (!discordAvatarUrl || profile.avatar_url === discordAvatarUrl) return false;
    return !profile.avatar_url || profile.discord_avatar_sync === true;
}

async function getProfile(userId, username, roles = [], avatarUrl = null) {
    try {
        let { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', userId)
            .maybeSingle();

        if (!profile) {
            console.log(`[DB] Tworzenie nowego profilu dla: ${username} (${userId})`);
            const { data: newProfile, error: insertError } = await supabase
                .from('profiles')
                .upsert({
                    id: userId,
                    discord_id: userId,
                    username: username || 'Nieznany',
                    avatar_url: avatarUrl,
                    xp: 0,
                    level: 0,
                    money: 50,
                    bank: 0,
                    discord_roles: roles,
                    background: 'default'
                }, { onConflict: 'id' })
                .select()
                .single();

            if (insertError) throw insertError;
            return newProfile;
        }

        // getProfile runs on every message and every slash command, and used
        // to unconditionally rewrite username/discord_roles every single
        // time even when nothing changed - doubling DB writes on the bot's
        // busiest paths for no reason. Only write when something did.
        //
        // avatar_url: fill it when empty (Discord-only members would stay
        // blank otherwise), but replace an existing one only when the user
        // turned on discord_avatar_sync in Settings - see shouldSyncAvatar.
        const rolesChanged    = JSON.stringify(profile.discord_roles || []) !== JSON.stringify(roles);
        const usernameChanged = profile.username !== username;
        const avatarChanged   = shouldSyncAvatar(profile, avatarUrl);
        if (!rolesChanged && !usernameChanged && !avatarChanged) {
            return profile;
        }

        const updatePayload = { username, discord_roles: roles };
        if (avatarChanged) updatePayload.avatar_url = avatarUrl;

        const { data: updatedProfile } = await supabase
            .from('profiles')
            .update(updatePayload)
            .eq('id', userId)
            .select()
            .single();

        return updatedProfile || profile;
    } catch (err) {
        console.error('[DB ERROR] getProfile:', err.message);
        return {
            id: userId,
            username,
            xp: 0,
            level: 0,
            money: 0,
            bank: 0,
            discord_roles: roles,
            background: 'default'
        };
    }
}

// ── Globalna obsługa błędów ───────────────────────────────────
client.on('error', (error) => {
    console.error('[CLIENT ERROR]', error.message);
});

process.on('unhandledRejection', (error) => {
    console.error('[UNHANDLED REJECTION]', error?.message || error);
});

client.once('clientReady', async () => {
    console.log(`Bot ${client.user.tag} stands ready!`);
    await registerCommands();
    updateDiscordStats();
    setInterval(updateDiscordStats, 60 * 1000);
    startGiveawayScheduler(client, supabase);
    await loadTags(supabase);
    await reconcileVoiceSessions();
    await reconcileAfkFishingSessions(client, supabase);
    await ensureFreshSettings(supabase);
    await adoptTempChannels(client);
});

// site_presence gets one INSERT every 30s per open page (see
// api/ping/route.ts) and is never cleaned up on the website side - only
// the last 24h is ever read (api/site-stats-history), so anything older
// is pure dead weight that makes that query scan more rows every day for
// no benefit. /dashboard is meant to run on a TV 24/7, so this table only
// ever grows. Throttled like updateStatsChannelName - no need to run this
// every 60s, just often enough that the table never gets far ahead of it.
let lastPresenceCleanup = 0;
async function cleanupSitePresence() {
    if (Date.now() - lastPresenceCleanup < 60 * 60 * 1000) return;
    lastPresenceCleanup = Date.now();
    try {
        const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
        const { error } = await supabase.from('site_presence').delete().lt('seen_at', cutoff);
        if (error) console.error('[PRESENCE CLEANUP] Błąd:', error.message);
    } catch (e) {
        console.error('[PRESENCE CLEANUP] Błąd:', e.message);
    }
}

// Same problem as site_presence above, just never fixed here too:
// updateDiscordStats() appends one row every 60s forever and only the last
// 24h is ever read (site-stats-history), so this table has grown to
// 15,786+ unpruned rows since it was added - a real, measured contributor
// to Supabase's "Disk IO Budget" warning, not a hypothetical one.
let lastOnlineHistoryCleanup = 0;
async function cleanupDiscordOnlineHistory() {
    if (Date.now() - lastOnlineHistoryCleanup < 60 * 60 * 1000) return;
    lastOnlineHistoryCleanup = Date.now();
    try {
        const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
        const { error } = await supabase.from('discord_online_history').delete().lt('recorded_at', cutoff);
        if (error) console.error('[ONLINE HISTORY CLEANUP] Błąd:', error.message);
    } catch (e) {
        console.error('[ONLINE HISTORY CLEANUP] Błąd:', e.message);
    }
}

// Command queue for the website's /admin/bot panel (see
// db/bot_commands_schema.sql) - the panel writes a pending row for actions
// only the bot process can actually perform (posting to Discord), this
// picks them up on the existing 60s loop instead of a dedicated interval.
// Limit 5/tick so a burst of queued commands can't hold up the stats loop.
async function processBotCommands() {
    try {
        // run_at (add-scheduled-announcements.sql): a scheduled announcement
        // waits until its time. Before that migration the column is missing
        // (42703) - then everything pending is due, as before.
        const due = () => supabase.from('bot_commands').select('*').eq('status', 'pending')
            .order('created_at', { ascending: true }).limit(5);
        let { data: pending, error } = await due().or(`run_at.is.null,run_at.lte.${new Date().toISOString()}`);
        if (error?.code === '42703') ({ data: pending, error } = await due());
        if (error) {
            if (error.code !== 'PGRST205') console.error('[BOT COMMANDS] Fetch error:', error.message);
            return; // table not created yet (PGRST205) - silently no-op
        }

        for (const cmd of pending || []) {
            try {
                if (cmd.type === 'giveaway_start') {
                    await createGiveawayFromQueue(client, supabase, cmd.payload);
                } else if (cmd.type === 'ticket_panel') {
                    await createTicketPanelFromQueue(client, cmd.payload);
                } else if (cmd.type === 'member_sync') {
                    await runMemberSync(client, supabase, cmd.payload);
                } else if (cmd.type === 'role_mapping_sync') {
                    await runRoleMappingSync(client, supabase, cmd.payload, ensureMemberProfile);
                } else if (!(await runPanelCommand(client, supabase, cmd))) {
                    throw new Error(`Nieznany typ polecenia: ${cmd.type}`);
                }
                await supabase.from('bot_commands').update({ status: 'done', processed_at: new Date().toISOString() }).eq('id', cmd.id);
            } catch (cmdError) {
                console.error('[BOT COMMANDS] Błąd wykonania:', cmdError.message);
                await supabase.from('bot_commands').update({
                    status: 'failed',
                    error: cmdError.message,
                    processed_at: new Date().toISOString(),
                }).eq('id', cmd.id);
            }
        }
    } catch (e) {
        console.error('[BOT COMMANDS] Błąd:', e.message);
    }
}

// Snapshot of the guild's text channels/roles into Supabase (see
// db/guild_options_schema.sql) so the website's admin panel can offer a
// dropdown of real names instead of admins copy-pasting raw IDs. Channel/
// role lists barely change, so this is throttled much looser than the
// other loop tasks - full replace (delete-then-insert) rather than
// upsert, since a renamed/deleted channel needs to actually disappear
// from the picker, not just never update.
let lastGuildOptionsSync = 0;
let savedGuildOptions = '';
async function syncGuildOptions(guild) {
    if (Date.now() - lastGuildOptionsSync < 10 * 60 * 1000) return;
    lastGuildOptionsSync = Date.now();
    try {
        const channels = guild.channels.cache
            .filter(c => c.type === ChannelType.GuildText || c.type === ChannelType.GuildVoice)
            .map(c => ({
                id: c.id,
                name: c.name,
                type: c.type === ChannelType.GuildVoice ? 'voice' : 'text',
                position: c.position || 0,
            }));
        const roles = guild.roles.cache
            .filter(r => r.name !== '@everyone')
            .map(r => ({ id: r.id, name: r.name, position: r.position || 0 }));

        const snapshot = JSON.stringify([channels, roles]);
        if (snapshot === savedGuildOptions) return;

        const results = [await supabase.from('guild_channels').delete().neq('id', '0')];
        if (channels.length) results.push(await supabase.from('guild_channels').insert(channels));

        results.push(await supabase.from('guild_roles').delete().neq('id', '0'));
        if (roles.length) results.push(await supabase.from('guild_roles').insert(roles));
        // Only a complete write counts, so a failed one is repeated next time.
        if (results.every(({ error }) => !error)) savedGuildOptions = snapshot;
    } catch (e) {
        // Table not created yet (PGRST205) or any other issue - silently
        // skip, same as processBotCommands' no-op for a missing table.
        if (e.code !== 'PGRST205') console.error('[GUILD OPTIONS] Błąd:', e.message);
    }
}

const HISTORY_INTERVAL_MS = 5 * 60 * 1000;
const presence = changedOnly();
let lastOnlineHistory = 0;
let lastProfileSweep = 0;
let siteAccounts = 0;
let statsRunning = false;

async function updateDiscordStats() {
    // A slow database can make one run outlast the 60 s interval; a second
    // run on top would only add to its load.
    if (statsRunning) return;
    statsRunning = true;
    try {
        await ensureFreshSettings(supabase);
        await cleanupSitePresence();
        await cleanupDiscordOnlineHistory();
        await processBotCommands();
        await runStudioWatch(client, supabase).catch(e => console.error('[STUDIO WATCH]', e.message));
        await runMeetingReminders(client, supabase).catch(e => console.error('[MEETINGS]', e.message));

        const guild = client.guilds.cache.first();
        if (!guild) return;

        await syncGuildOptions(guild);

        // GuildMembers + GuildPresences intents are both enabled (see the
        // client's intents list above), so discord.js keeps
        // guild.members.cache live via gateway events (join/leave/update,
        // presence changes) once it's populated - but that cache is only
        // complete for guilds at or under Discord's default
        // large_threshold (50 members); above that, the rest is never
        // backfilled without an explicit fetch at least once. A plain
        // guild.members.cache read (an earlier version of this fix) would
        // silently undercount member/online stats on any guild bigger
        // than 50. Refetched periodically instead of on every 60s tick -
        // gateway events keep the cache accurate in between - so this
        // still avoids the original redundant full REST call every
        // single tick, forever.
        if (Date.now() - lastFullMemberFetch > MEMBER_FETCH_INTERVAL_MS) {
            await guild.members.fetch();
            lastFullMemberFetch = Date.now();
        }
        const members  = guild.members.cache;
        const humans   = members.filter(m => !m.user.bot).size;
        const online   = members.filter(m => m.presence?.status === 'online' || m.presence?.status === 'dnd').size;
        const channels = guild.channels.cache.size;

        // Reading all profiles (account count here, avatars below) every
        // 10 minutes is enough: neither changes by the minute.
        const profileSweepDue = Date.now() - lastProfileSweep > MEMBER_FETCH_INTERVAL_MS;
        if (profileSweepDue) {
            lastProfileSweep = Date.now();
            // Pobierz liczbę kont na stronie z bazy profiles
            const { count, error } = await supabase
                .from('profiles')
                .select('id', { count: 'exact', head: true });
            if (!error) siteAccounts = count || 0;
        }

        const currentDay = new Date().getDate();
        if (currentDay !== lastDay) {
            messagesTodayCount = 0;
            lastDay = currentDay;
            console.log('[STATS] Nowa data, reset zlicznika wiadomości.');
        }

        // `recorded_at` is a fresh timestamp on every call, so upserting
        // onConflict: 'recorded_at' never actually collides with itself --
        // this either silently failed (no unique constraint on that column,
        // and the error was never checked) or inserted a new row every 60s
        // forever. `guild_id` is the real stable key for "this guild's
        // current stats" (see migrations/add-unified-stats.sql).
        const { error: statsError } = await supabase.from('discord_stats').upsert({
            guild_id:        guild.id,
            online_users:    online    || 0,
            active_channels: channels  || 0,
            member_count:    humans    || 0,
            site_accounts:   siteAccounts,
            messages_today:  messagesTodayCount || 0,
            recorded_at:     new Date().toISOString(),
        }, { onConflict: 'guild_id' });
        if (statsError) console.error('[STATS] Upsert error:', statsError.message);

        // Append-only history (unlike discord_stats above, which only ever
        // keeps the single latest row) so the website's 24h activity chart
        // can include Discord online counts instead of only ever showing
        // website session activity - the chart's numbers looked
        // disconnected from the "Online" tile above it, which already
        // combines Discord + website.
        // The chart has 15-minute buckets, so a reading every 5 is plenty.
        if (Date.now() - lastOnlineHistory >= HISTORY_INTERVAL_MS) {
            lastOnlineHistory = Date.now();
            const { error: historyError } = await supabase.from('discord_online_history').insert({
                online_count: online || 0,
            });
            if (historyError) console.error('[STATS] Online history insert error:', historyError.message);
        }

        // Per-user presence, for "who's online right now" badges on the
        // website (e.g. the /dashboard leaderboards) - discord_stats only
        // ever had a single aggregate count, nowhere to read an individual
        // member's status from. One batched upsert, only of the members
        // whose status changed since the last one.
        const changedPresence = presence.pick(members
            .filter(m => !m.user.bot)
            .map(m => [m.id, m.presence?.status || 'offline']));
        if (changedPresence.length > 0) {
            const updatedAt = new Date().toISOString();
            const { error: presenceError } = await supabase.from('discord_presence').upsert(
                changedPresence.map(([user_id, status]) => ({ user_id, status, updated_at: updatedAt })),
                { onConflict: 'user_id' },
            );
            if (presenceError) console.error('[STATS] Presence upsert error:', presenceError.message);
            else presence.saved(changedPresence);
        }

        // Bulk-backfill avatar_url for every existing profile, not just
        // whoever happens to send a message/run a command after a restart
        // (getProfile() only syncs the one user it's called for). Same rule
        // as getProfile: fill empty ones, replace only with
        // discord_avatar_sync on.
        const memberIds = members.filter(m => !m.user.bot).map(m => m.id);
        if (profileSweepDue && memberIds.length > 0) {
            const { data: existingProfiles, error: fetchError } = await supabase
                .from('profiles')
                .select('id, avatar_url, discord_avatar_sync')
                .in('id', memberIds);
            if (fetchError) {
                console.error('[STATS] Avatar backfill fetch error:', fetchError.message);
            } else {
                const profilesById = new Map((existingProfiles || []).map(p => [p.id, p]));
                const avatarRows = members
                    .filter(m => !m.user.bot && profilesById.has(m.id))
                    .map(m => ({ id: m.id, avatar_url: m.user.displayAvatarURL({ extension: 'png', size: 256 }) }))
                    .filter(row => shouldSyncAvatar(profilesById.get(row.id), row.avatar_url));
                if (avatarRows.length > 0) {
                    const { error: avatarError } = await supabase.from('profiles').upsert(avatarRows, { onConflict: 'id' });
                    if (avatarError) console.error('[STATS] Avatar backfill upsert error:', avatarError.message);
                }
            }
        }

        await updateStatsChannelName(guild, humans);
    } catch (e) {
        console.error('[STATS] Błąd:', e.message);
    } finally {
        statsRunning = false;
    }
}

// Renames STATS_CHANNEL_ID to show the live member count (feature is a
// no-op if unset). Throttled to once per ~10 min, independent of the 60s
// interval this is called from - Discord rate-limits channel renames to 2
// per 10 minutes per channel, and updateDiscordStats runs every 60s.
let lastStatsChannelUpdate = 0;
async function updateStatsChannelName(guild, memberCount) {
    const channelId = getSetting('STATS_CHANNEL_ID');
    if (!channelId) return;
    if (Date.now() - lastStatsChannelUpdate < 10 * 60 * 1000) return;

    const channel = guild.channels.cache.get(channelId);
    if (!channel) return;

    const name = `📊 Członkowie: ${memberCount}`;
    if (channel.name === name) return; // avoid a pointless rename call

    try {
        await channel.setName(name);
        lastStatsChannelUpdate = Date.now();
    } catch (e) {
        console.error('[STATS CHANNEL] Błąd zmiany nazwy:', e.message);
    }
}

// ── Pomocnik do bezpiecznej odpowiedzi ───────────────────────
// Używa editReply jeśli już zdeferowane, reply w przeciwnym razie
async function safeReply(interaction, options) {
    try {
        if (interaction.deferred || interaction.replied) {
            return await interaction.editReply(options);
        }
        return await interaction.reply(options);
    } catch (e) {
        console.error('[SAFE REPLY] Błąd odpowiedzi:', e.message);
    }
}

// ── Interactions ─────────────────────────────────────────────
// Moderation/tickets/reaction-roles/giveaways are meant to work on any
// channel (a ticket, by design, opens in a brand-new channel that can
// never be the commands channel - the "Zamknij zgłoszenie" button inside it
// would otherwise always hit the single-channel block below).
const CHANNEL_UNRESTRICTED_COMMANDS = new Set(['kick', 'ban', 'timeout', 'warn', 'warnings', 'reactionrole', 'giveaway', 'ticket_panel', 'lock', 'unlock', 'slowmode', 'serverinfo', 'userinfo']);
const CHANNEL_UNRESTRICTED_CUSTOM_IDS = new Set(['ticket_open', 'ticket_close']);
const SELF_REPLY_COMMANDS = new Set(['fish', 'afk', 'event_create', 'event_join', 'ekipa']);
// Replies only the caller should see: own balance changes/settings, a
// redeemed code, and admin set-up commands whose answer would leak (a new
// promo code) or just clutter the channel.
const PRIVATE_COMMANDS = new Set(['settings', 'deposit', 'withdraw', 'kod', 'promo', 'tag', 'reactionrole', 'ticket_panel', 'bug']);

client.on('interactionCreate', async interaction => {
    // Temp voice channel panel: lives in that channel's own chat, so it skips
    // the commands-channel block below (modal submits included).
    if ((interaction.isButton() || interaction.isModalSubmit()) && interaction.customId.startsWith('vc:')) {
        return handleTempPanel(interaction);
    }
    const isChannelUnrestricted =
        (interaction.isChatInputCommand() && CHANNEL_UNRESTRICTED_COMMANDS.has(interaction.commandName)) ||
        ((interaction.isButton() || interaction.isStringSelectMenu()) && CHANNEL_UNRESTRICTED_CUSTOM_IDS.has(interaction.customId));

    // Blokada kanału
    const allowedChannelId = commandsChannelId();
    if (!isChannelUnrestricted && interaction.channelId !== allowedChannelId) {
        if (interaction.isChatInputCommand() || interaction.isButton() || interaction.isStringSelectMenu()) {
            if (interaction.replied || interaction.deferred) return;
            return interaction.reply({
                content: `❌ Komend i funkcji bota można używać wyłącznie na kanale <#${allowedChannelId}>!`,
                flags: 1 << 6,
            });
        }
        return;
    }

    // Przyciski i select menu
    if (interaction.isButton() || interaction.isStringSelectMenu()) {
        // /shop and /gear panels are personal (they show the owner's money
        // and gear) - a click from anyone else used to repaint the owner's
        // panel with the clicker's data.
        const isPersonalPanel = interaction.customId.startsWith('shop_') || interaction.customId.startsWith('gear_');
        const panelOwnerId = interaction.message?.interactionMetadata?.user?.id;
        if (isPersonalPanel && panelOwnerId && panelOwnerId !== interaction.user.id) {
            return interaction.reply({
                content: '❌ To panel innej osoby. Otwórz swój przez `/shop` albo `/gear`.',
                flags: MessageFlags.Ephemeral,
            });
        }
        if (interaction.customId.startsWith('shop_page_') || interaction.customId.startsWith('shop_buy_')) {
            await handleShopInteraction(interaction, supabase);
            return;
        }
        if (interaction.customId === 'gear_upgrade_select' || interaction.customId === 'gear_refresh') {
            await handleGearInteraction(interaction, supabase);
            return;
        }
        if (interaction.customId === 'ticket_open') {
            await handleTicketOpen(interaction, supabase);
            return;
        }
        if (interaction.customId === 'ticket_close') {
            await handleTicketClose(interaction, supabase);
            return;
        }
        if (interaction.customId.startsWith('ekipa:')) {
            await handleEkipaButton(interaction).catch(e => console.error('[EKIPA] Button error:', e.message));
            return;
        }
    }

    // Autocomplete
    if (interaction.isAutocomplete()) {
        if (interaction.commandName === 'settings') {
            const focused = interaction.options.getFocused();
            const choices = availableBackgrounds
                .filter(bg => bg.toLowerCase().includes(focused.toLowerCase()))
                .slice(0, 25)
                .map(bg => ({ name: bg, value: bg }));
            return interaction.respond(choices);
        }
        if (interaction.commandName === 'bug') {
            return handleBugAutocomplete(interaction, supabase);
        }
        return;
    }

    if (!interaction.isChatInputCommand()) return;

    // ── NATYCHMIASTOWY DEFER ─────────────────────────────────
    // SELF_REPLY_COMMANDS answer on their own (a private cooldown/validation
    // reply first, then their own deferReply) - deferring them here too made
    // their reply()/deferReply() throw "already replied", so they always
    // ended in the generic error message. Everything else is deferred here,
    // privately for PRIVATE_COMMANDS.
    if (!SELF_REPLY_COMMANDS.has(interaction.commandName)) {
        await interaction.deferReply(PRIVATE_COMMANDS.has(interaction.commandName) ? { flags: MessageFlags.Ephemeral } : {});
    }

    const roles   = interaction.member?.roles.cache.filter(r => r.name !== '@everyone').map(r => r.name) || [];
    const profile = await getProfile(interaction.user.id, interaction.user.username, roles, interaction.user.displayAvatarURL({ extension: 'png', size: 256 }));

    await handleCommandWithErrors(interaction, async () => {
    switch (interaction.commandName) {

        case 'profile': {
            // Pobierz opcjonalnego użytkownika (domyślnie autor komendy)
            const targetUser = interaction.options.getUser('uzytkownik') || interaction.user;
            const isOtherUser = targetUser.id !== interaction.user.id;

            // Jeśli sprawdzamy innego użytkownika, pobierz jego profile i role
            let targetProfile = profile;
            let targetRoles = roles;
            if (isOtherUser) {
                const member = await interaction.guild?.members.fetch(targetUser.id).catch(() => null);
                if (!member) {
                    return interaction.editReply({
                        content: `❌ Nie udało się pobrać informacji o użytkowniku: ${targetUser.username}`,
                    });
                }
                targetRoles = member.roles.cache.filter(r => r.name !== '@everyone').map(r => r.name) || [];
                targetProfile = await getProfile(targetUser.id, targetUser.username, targetRoles, targetUser.displayAvatarURL({ extension: 'png', size: 256 }));
            }

            if (!targetProfile) {
                return interaction.editReply({
                    content: `❌ Nie znaleziono profilu dla: ${targetUser.username}`,
                });
            }

            try {
                const xp = targetProfile.xp ?? 0;
                // The `|| Math.floor(xp ** 0.1)` fallback used a completely
                // different formula than getLevelFromXP (0.1*sqrt(xp)) for
                // any xp 1-99, where the real formula correctly returns 0.
                // Every new member with a few messages saw the profile card
                // claim "LEVEL 1" while the DB, role sync, and /toplevel all
                // correctly had them at 0.
                const calculatedLevel = getLevelFromXP(xp);
                const buffer = await createProfileCard({
                    username:  interaction.guild?.members.cache.get(targetUser.id)?.displayName || targetUser.username,
                    level:     calculatedLevel,
                    money:     targetProfile.money ?? 0,
                    xp:        xp,
                    bank:      targetProfile.bank ?? 0,
                    background: targetProfile.background || 'default',
                    roles:     targetRoles,
                    avatarURL: targetUser.displayAvatarURL({ extension: 'png', size: 256 }),
                });
                const attachment = new AttachmentBuilder(buffer, { name: 'profile.png' });
                await interaction.editReply({ files: [attachment] });
            } catch (error) {
                console.error('[CC] Error:', error);
                await interaction.editReply('❌ Wystąpił błąd podczas generowania profilu.');
            }
            break;
        }

        case 'settings': {
            const backgroundName = interaction.options.getString('tlo');

            if (!backgroundName) {
                // Jeśli nie podano żadnych ustawień, pokaż obecne
                return await interaction.editReply({
                    content: `📋 Twoje ustawienia:\n• Tło profilu: \`${profile.background || 'default'}\`\n\nUżyj \`/settings tlo:bg_nazwa\` aby zmienić tło.`,
                });
            }

            if (!availableBackgrounds.includes(backgroundName)) {
                return await interaction.editReply({
                    content: `❌ Tło "${backgroundName}" nie istnieje. Dostępne tła: \`${availableBackgrounds.join(', ')}\``,
                });
            }

            try {
                const { error: bgError } = await supabase
                    .from('profiles')
                    .update({ background: backgroundName })
                    .eq('id', interaction.user.id);
                if (bgError) throw new Error(bgError.message);

                await interaction.editReply({
                    content: `✅ Ustawiono tło profilu na: **${backgroundName}**`,
                });
            } catch (err) {
                console.error('[BACKGROUND] Błąd zapisu:', err.message);
                await interaction.editReply({
                    content: '❌ Wystąpił błąd podczas ustawiania tła.',
                });
            }
            break;
        }

        case 'backgrounds': {
            // Odśwież listę tła przed wyświetleniem
            const backgrounds = refreshBackgrounds();

            // Formatowanie listy tła w postaci kolumn
            const itemsPerRow = 4;
            const rows = [];

            for (let i = 0; i < backgrounds.length; i += itemsPerRow) {
                const row = backgrounds.slice(i, i + itemsPerRow);
                rows.push(row.join(' | '));
            }

            const embed = new EmbedBuilder()
                .setTitle('🖼️ Dostępne tła')
                .setDescription(`Możesz zmienić tło komendą \`/settings tlo:<nazwa>\`\n\n${rows.join('\n')}`)
                .setColor('#22FF00')
                .setFooter({ text: `Dostępnych tła: ${backgrounds.length}` });

            await interaction.editReply({ embeds: [embed] });
            break;
        }

        case 'balance': {
            const embed = new EmbedBuilder()
                .setTitle(`💰 Portfel: ${interaction.user.username}`)
                .setColor('#1bbdbd')
                .addFields(
                    { name: '💵 Gotówka', value: `${profile.money ?? 0} ${COIN}`, inline: true },
                    { name: '🏦 Bank',    value: `${profile.bank  ?? 0} ${COIN}`, inline: true },
                )
                .setTimestamp();
            await interaction.editReply({ embeds: [embed] });
            break;
        }

        case 'deposit': {
            let amountInput = interaction.options.getInteger('ilosc');
            const currentMoney = profile.money ?? 0;
            const amount = amountInput === 0 ? currentMoney : amountInput;

            if (amount <= 0 || currentMoney <= 0) {
                return await interaction.editReply({ content: '❌ Nie masz monet do wpłaty.' });
            }
            if (currentMoney < amount) {
                return await interaction.editReply({ content: `❌ Masz tylko **${currentMoney}** ${COIN} w portfelu.` });
            }

            const { data: depositData, error: depositError } = await supabase.rpc('deposit_to_bank', {
                p_user_id: profile.id,
                p_amount: amount,
            });
            if (depositError || !depositData?.length) {
                return await interaction.editReply({ content: `❌ Masz tylko **${currentMoney}** ${COIN} w portfelu.` });
            }
            const { money: newMoney, bank: newBank } = depositData[0];

            await interaction.editReply({
                content: `✅ Wpłaciłeś **${amount}** ${COIN} do banku!\n💵 Portfel: **${newMoney}** ${COIN}\n🏦 Bank: **${newBank}** ${COIN}`,
            });
            break;
        }

        case 'withdraw': {
            let amountInput = interaction.options.getInteger('ilosc');
            const currentBank = profile.bank ?? 0;
            const amount = amountInput === 0 ? currentBank : amountInput;

            if (amount <= 0 || currentBank <= 0) {
                return await interaction.editReply({ content: '❌ Nie masz monet w banku do wypłaty.' });
            }
            if (currentBank < amount) {
                return await interaction.editReply({ content: `❌ Masz tylko **${currentBank}** ${COIN} w banku.` });
            }

            const { data: withdrawData, error: withdrawError } = await supabase.rpc('withdraw_from_bank', {
                p_user_id: profile.id,
                p_amount: amount,
            });
            if (withdrawError || !withdrawData?.length) {
                return await interaction.editReply({ content: `❌ Masz tylko **${currentBank}** ${COIN} w banku.` });
            }
            const { money: newMoney, bank: newBank } = withdrawData[0];

            await interaction.editReply({
                content: `✅ Wypłaciłeś **${amount}** ${COIN} z banku!\n💵 Portfel: **${newMoney}** ${COIN}\n🏦 Bank: **${newBank}** ${COIN}`,
            });
            break;
        }

        case 'pay': {
            const targetUser = interaction.options.getUser('uzytkownik');
            const amount = interaction.options.getInteger('ilosc');

            if (targetUser.id === interaction.user.id) {
                return await interaction.editReply({ content: '❌ Nie możesz przelać monet samemu sobie.' });
            }

            const currentMoney = profile.money ?? 0;
            if (amount <= 0 || currentMoney < amount) {
                return await interaction.editReply({
                    content: `❌ Nie masz wystarczająco monet! Potrzebujesz **${amount}** ${COIN}, a masz **${currentMoney}** ${COIN}.`,
                });
            }

            // Pobierz profil odbiorcy
            const targetMember = await interaction.guild?.members.fetch(targetUser.id).catch(() => null);
            if (!targetMember) {
                return await interaction.editReply({ content: `❌ Nie znaleziono użytkownika: ${targetUser.username}` });
            }

            const targetRoles = targetMember.roles.cache.filter(r => r.name !== '@everyone').map(r => r.name) || [];
            const targetProfile = await getProfile(targetUser.id, targetUser.username, targetRoles, targetUser.displayAvatarURL({ extension: 'png', size: 256 }));

            if (!targetProfile) {
                return await interaction.editReply({ content: `❌ Nie znaleziono profilu dla: ${targetUser.username}` });
            }

            // Wykonaj przelew
            const { data: payData, error: payError } = await supabase.rpc('pay_transfer', {
                p_sender_id: profile.id,
                p_recipient_id: targetProfile.id,
                p_amount: amount,
            });
            if (payError) {
                if (payError.message?.includes('INSUFFICIENT_FUNDS')) {
                    return await interaction.editReply({
                        content: `❌ Nie masz wystarczająco monet! Potrzebujesz **${amount}** ${COIN}, a masz **${currentMoney}** ${COIN}.`,
                    });
                }
                if (payError.message?.includes('RECIPIENT_NOT_FOUND')) {
                    return await interaction.editReply({ content: `❌ Nie znaleziono profilu dla: ${targetUser.username}` });
                }
                throw payError;
            }
            const { sender_money: newSenderMoney, recipient_money: newTargetMoney } = payData[0];

            const embed = new EmbedBuilder()
                .setTitle('💸 Przelew monet')
                .setColor('#1bbdbd')
                .addFields(
                    { name: '📤 Nadawca', value: `${interaction.user.username}`, inline: true },
                    { name: '📥 Odbiorca', value: `${targetUser.username}`, inline: true },
                    { name: '💰 Kwota', value: `**${amount}** ${COIN}`, inline: true },
                )
                .addFields(
                    { name: '💵 Portfel nadawcy', value: `**${newSenderMoney}** ${COIN}`, inline: true },
                    { name: '💵 Portfel odbiorcy', value: `**${newTargetMoney}** ${COIN}`, inline: true },
                )
                .setTimestamp();

            await interaction.editReply({ embeds: [embed] });
            break;
        }

        case 'top_money': {
            const { data: top } = await supabase
                .from('profiles').select('*')
                .order('money', { ascending: false }).limit(10);
            const list = top?.map((p, i) =>
                `**#${i + 1}** ${p.username} - **${p.money || 0} ${COIN}**`
            ).join('\n') || 'Brak danych.';
            await interaction.editReply({ embeds: [
                    new EmbedBuilder().setTitle('💰 Najbogatsi w Studiu').setColor('#22FF00').setDescription(list),
                ]});
            break;
        }

        case 'top_level': {
            const { data: top } = await supabase
                .from('profiles').select('*')
                .order('xp', { ascending: false }).limit(10);
            const list = top?.map((p, i) =>
                `**#${i + 1}** ${p.username} - Lvl ${p.level || 0} (${p.xp || 0} XP) 🏆`
            ).join('\n') || 'Brak danych.';
            await interaction.editReply({ embeds: [
                    new EmbedBuilder().setTitle('🏆 Top Level w Studiu').setColor('#ffcB2f').setDescription(list),
                ]});
            break;
        }

        case 'work': {
            const lastWork = profile.last_work ? new Date(profile.last_work) : 0;
            const diff     = Date.now() - lastWork;
            if (diff < 3600000) {
                const minsLeft = Math.ceil((3600000 - diff) / 60000);
                return await interaction.editReply(`⏳ Jesteś zmęczony! Odpocznij jeszcze **${minsLeft} min**.`);
            }
            const earnings = Math.round((Math.floor(Math.random() * 80) + 20) * getEarningsMultiplier(profile));
            const { data: workData, error: workError } = await supabase.rpc('apply_work_reward', {
                p_user_id: profile.id,
                p_earnings: earnings,
            });
            if (workError) {
                console.error('[DB ERROR] apply_work_reward failed:', workError.message);
                return await interaction.editReply('❌ Wystąpił błąd podczas pracy. Spróbuj ponownie.');
            }
            // apply_work_reward re-checks the cooldown atomically in the DB
            // (see db/atomic_mutations.sql REVISION 3) -- two /work calls
            // racing past the client-side check above with the same stale
            // cached profile.last_work would otherwise both earn money on
            // one cooldown. If the guard rejected the write, 0 rows come
            // back and we must not claim the user got paid.
            if (!workData || workData.length === 0) {
                return await interaction.editReply('⏳ Jesteś zmęczony! Odpocznij chwilę i spróbuj ponownie.');
            }
            await interaction.editReply(`⛏️ Zapracowałeś ciężko w Studiu i otrzymałeś **${earnings} ${COIN}!**`);
            break;
        }

        case 'daily': {
            const lastDaily = profile.last_daily ? new Date(profile.last_daily) : 0;
            const diff      = Date.now() - lastDaily;
            if (diff < 86400000) {
                const hoursLeft = Math.ceil((86400000 - diff) / 3600000);
                return await interaction.editReply(`⏳ Codzienną nagrodę odbierzesz za **${hoursLeft} h**.`);
            }
            const earnings = Math.round((Math.floor(Math.random() * 101) + 50) * getEarningsMultiplier(profile)); // 50-150 base
            const { data, error } = await supabase.rpc('apply_daily_reward', {
                p_user_id: profile.id,
                p_earnings: earnings,
            });
            if (error) {
                console.error('[DB ERROR] apply_daily_reward failed:', error.message);
                return await interaction.editReply('❌ Wystąpił błąd. Spróbuj ponownie.');
            }
            if (!data || data.length === 0) {
                return await interaction.editReply('⏳ Codzienną nagrodę już dziś odebrałeś.');
            }
            await interaction.editReply(`🎁 Odebrano codzienną nagrodę: **${earnings} ${COIN}!**`);
            break;
        }

        case 'weekly': {
            const lastWeekly = profile.last_weekly ? new Date(profile.last_weekly) : 0;
            const diff       = Date.now() - lastWeekly;
            if (diff < 604800000) {
                const daysLeft = Math.ceil((604800000 - diff) / 86400000);
                return await interaction.editReply(`⏳ Tygodniową nagrodę odbierzesz za **${daysLeft} dni**.`);
            }
            const earnings = Math.round((Math.floor(Math.random() * 301) + 300) * getEarningsMultiplier(profile)); // 300-600 base
            const { data, error } = await supabase.rpc('apply_weekly_reward', {
                p_user_id: profile.id,
                p_earnings: earnings,
            });
            if (error) {
                console.error('[DB ERROR] apply_weekly_reward failed:', error.message);
                return await interaction.editReply('❌ Wystąpił błąd. Spróbuj ponownie.');
            }
            if (!data || data.length === 0) {
                return await interaction.editReply('⏳ Tygodniową nagrodę już w tym tygodniu odebrałeś.');
            }
            await interaction.editReply(`🎁 Odebrano tygodniową nagrodę: **${earnings} ${COIN}!**`);
            break;
        }

        case 'fish':
            await handleFishing(interaction, supabase, profile, COIN);
            break;

        case 'catches':
            await handleFishInventory(interaction, supabase, COIN);
            break;

        case 'top_fish':
            await handleFishTop(interaction, supabase, COIN);
            break;

        case 'shop':
            await handleShop(interaction, supabase, profile, COIN);
            break;

        case 'gear':
            await handleWedka(interaction, supabase, profile);
            break;

        case 'afk': {
            const subcommand = interaction.options.getSubcommand();
            if (subcommand === 'start') {
                await handleAfkFishing(interaction, supabase, profile, COIN);
            } else if (subcommand === 'stop') {
                await handleAfkStop(interaction, supabase, COIN);
            }
            break;
        }

        // ── Eventy ───────────────────────────────────────────
        case 'event_create':
            await handleEventCreate(interaction, supabase);
            break;

        case 'uslugi':
            await handleServices(interaction, supabase);
            break;

        case 'event_list':
            await handleEventList(interaction, supabase);
            break;

        case 'event_join':
            await handleEventJoin(interaction, supabase);
            break;

        case 'event_delete':
            await handleEventDelete(interaction, supabase);
            break;

        // ── Moderacja ──────────────────────────────────────────
        case 'kick':
            await handleKick(interaction, supabase);
            break;

        case 'ban':
            await handleBan(interaction, supabase);
            break;

        case 'timeout':
            await handleTimeout(interaction, supabase);
            break;

        case 'warn':
            await handleWarn(interaction, supabase);
            break;

        case 'warnings':
            await handleWarnings(interaction, supabase);
            break;

        case 'reactionrole': {
            const sub = interaction.options.getSubcommand();
            if (sub === 'add') await handleReactionRoleAdd(interaction, supabase);
            else if (sub === 'remove') await handleReactionRoleRemove(interaction, supabase);
            break;
        }

        case 'giveaway': {
            const sub = interaction.options.getSubcommand();
            if (sub === 'start') await handleGiveawayStart(interaction, supabase);
            else if (sub === 'end') await handleGiveawayEnd(interaction, supabase, client);
            break;
        }

        case 'ticket_panel':
            await handleTicketPanel(interaction);
            break;

        case 'promo': {
            const sub = interaction.options.getSubcommand();
            if (sub === 'create') await handlePromoCreate(interaction, supabase);
            break;
        }

        case 'kod':
            await handleRedeemCode(interaction, supabase, profile);
            break;

        case 'serverinfo':
            await handleServerInfo(interaction);
            break;

        case 'userinfo':
            await handleUserInfo(interaction);
            break;

        case 'lock':
            await handleLock(interaction);
            break;

        case 'unlock':
            await handleUnlock(interaction);
            break;

        case 'slowmode':
            await handleSlowmode(interaction);
            break;

        case 'tag': {
            const sub = interaction.options.getSubcommand();
            if (sub === 'add') await handleTagAdd(interaction, supabase);
            else if (sub === 'remove') await handleTagRemove(interaction, supabase);
            else if (sub === 'list') await handleTagList(interaction);
            break;
        }

        case 'ekipa':
            await handleEkipa(interaction);
            break;

        case 'bug':
            await handleBugReport(interaction, supabase);
            break;
    }
    });
});

// Wrapper do obsługi błędów komend
async function handleCommandWithErrors(interaction, fn) {
    try {
        await fn();
    } catch (e) {
        console.error(`[COMMAND ERROR] /${interaction.commandName}:`, e.message);
        try {
            const errMsg = { content: '❌ Wystąpił błąd podczas wykonywania komendy.' };
            if (interaction.deferred || interaction.replied) {
                await interaction.editReply(errMsg);
            } else {
                await interaction.reply({ ...errMsg, flags: 1 << 6 });
            }
        } catch (_) { /* ignoruj jeśli nie można odpowiedzieć */ }
    }
}

// ── Text Leveling ────────────────────────────────────────────
client.on('messageCreate', async (message) => {
    if (message.author.bot || !message.guild) return;

    const wasBlocked = await checkAutoMod(message, sendModLog).catch(e => {
        console.error('[AUTOMOD] Błąd:', e.message);
        return false;
    });
    if (wasBlocked) return; // deleted for spam/links/mass-mentions - no XP, doesn't count toward messagesToday

    checkTag(message); // fire-and-forget: exact-match trigger -> auto-reply, doesn't affect XP

    messagesTodayCount++;

    // Rate limiting per user (3 seconds)
    const userCooldownKey = `msg_${message.author.id}`;
    if (cooldowns.has(userCooldownKey)) {
        const remaining = cooldowns.get(userCooldownKey) - Date.now();
        if (remaining > 0) return;
    }
    cooldowns.set(userCooldownKey, Date.now() + 3000);

    // Activity feed entry - shows a trimmed preview of what was said (per
    // explicit request; this feeds the public TV dashboard, so keep it
    // short and free of raw newlines/mentions clutter).
    const lastActivityLog = messageActivityCooldowns.get(message.author.id) || 0;
    if (Date.now() - lastActivityLog > MESSAGE_ACTIVITY_COOLDOWN_MS) {
        messageActivityCooldowns.set(message.author.id, Date.now());
        const preview = message.content.replace(/\s+/g, ' ').trim().slice(0, 120)
            || (message.attachments.size > 0 ? '[załącznik]' : null);
        logActivity(supabase, 'message', message.author.username, preview);
    }

    try {
        const roles   = message.member?.roles.cache.filter(r => r.name !== '@everyone').map(r => r.name) || [];
        const profile = await getProfile(message.author.id, message.author.username, roles, message.author.displayAvatarURL({ extension: 'png', size: 256 }));
        if (!profile) return;

        const mult = getEarningsMultiplier(profile);
        const xpDelta = Math.round(MESSAGE_XP_REWARD * mult);
        const moneyDelta = Math.round(MESSAGE_MONEY_REWARD * mult);
        const currentLevel = profile.level ?? 0;
        const newLevel     = getLevelFromXP((profile.xp ?? 0) + xpDelta);

        const { error: updateError } = await supabase.rpc('apply_xp_money_reward', {
            p_user_id: profile.id,
            p_xp_delta: xpDelta,
            p_money_delta: moneyDelta,
            p_new_level: newLevel,
        });

        if (updateError) {
            console.error('[DB ERROR] Failed to update profile:', updateError.message);
            return;
        }

        // Per-user message counter for the "messages" achievement tier -
        // apply_xp_money_reward doesn't track this (it only moves xp/money).
        // Non-fatal: an achievement-tracking hiccup shouldn't drop XP/level
        // updates that already succeeded above.
        supabase.rpc('increment_message_count', { p_user_id: profile.id })
            .then(({ error }) => { if (error) console.error('[ACHIEVEMENTS] message count error:', error.message); });

        if (newLevel > currentLevel) {
            await message.channel.send(
                `🎉 Gratulacje <@${message.author.id}>! Awans na poziom **${newLevel}**! 🏆`
            );
            if (message.member) {
                await syncLevelRole(message.member, newLevel);
            }
            logActivity(supabase, 'level_up', message.author.username, `poziom ${newLevel}`);
        }
    } catch (e) {
        console.error('[LEVELING] Text leveling error:', e.message);
    }
});

// ── Join-to-create voice channels (no-op unless JOIN_TO_CREATE_CHANNEL_ID
//    is set) - a second, independent listener on the same event is fine,
//    discord.js fires every registered listener. ──────────────────────
client.on('voiceStateUpdate', (oldState, newState) => handleVoiceStateUpdate(oldState, newState));

// ── Voice Leveling ───────────────────────────────────────────
// voiceSessions is in-memory only - a bot restart while someone is
// connected used to lose their entire session's XP/coins silently (the
// leave handler below finds nothing in the Map and just does nothing).
// Persisting the join time to voice_sessions (schema already existed,
// unused until now) lets reconcileVoiceSessions() on startup credit the
// elapsed time instead of dropping it. Best-effort: a failed write here
// only risks the same pre-existing "lost on restart" behavior, not a
// new failure mode.
// Voice time only counts outside the server's AFK channel and while the
// member can hear (not self- or server-deafened) - kenic 2026-12-09. Sitting
// alone on a channel still counts. Switching channels or (un)deafening
// starts/ends a session the same way joining/leaving does.
function earnsVoiceXp(state) {
    return Boolean(state?.channelId)
        && state.channelId !== state.guild.afkChannelId
        && !state.deaf;
}

client.on('voiceStateUpdate', (oldState, newState) => {
    const userId = newState.id;
    if (newState.member?.user.bot) return;
    const wasEarning = earnsVoiceXp(oldState);
    const isEarning  = earnsVoiceXp(newState);
    if (!wasEarning && isEarning) {
        voiceSessions.set(userId, Date.now());
        supabase.from('voice_sessions').upsert({
            user_id: userId,
            guild_id: newState.guild.id,
            joined_at: new Date().toISOString(),
        }, { onConflict: 'user_id' }).then(({ error }) => {
            if (error) console.error('[VOICE] session persist error:', error.message);
        }).catch(e => console.error('[VOICE] session persist error:', e.message));
    }
    if (wasEarning && !isEarning) {
        const startTime = voiceSessions.get(userId);
        if (startTime) {
            const minutes = Math.floor((Date.now() - startTime) / 60000);
            voiceSessions.delete(userId);
            if (minutes > 0) syncVoiceRewards(userId, minutes, newState.member, newState.member?.user.username || 'Unknown');
        }
        supabase.from('voice_sessions').delete().eq('user_id', userId).then(({ error }) => {
            if (error) console.error('[VOICE] session cleanup error:', error.message);
        }).catch(e => console.error('[VOICE] session cleanup error:', e.message));
    }
});

async function syncVoiceRewards(userId, minutes, member, username) {
    try {
        // getProfile()'s "profile already exists" branch unconditionally
        // overwrites discord_roles with whatever was passed in (defaulting
        // to [] when omitted) - every voice session ending here was wiping
        // the user's tracked roles until their next text message/command
        // re-synced them, breaking the website's DiscordRolesPanel and the
        // profile card's role badges in the meantime.
        const roles = member?.roles.cache.filter(r => r.name !== '@everyone').map(r => r.name) || [];
        const profile      = await getProfile(userId, username, roles, member?.user.displayAvatarURL({ extension: 'png', size: 256 }));
        const mult         = getEarningsMultiplier(profile);
        const xpDelta      = Math.round(minutes * VOICE_XP_REWARD * mult);
        const moneyDelta   = Math.round(minutes * VOICE_MONEY_REWARD * mult);
        const currentLevel = profile.level ?? 0;
        const newLevel     = getLevelFromXP((profile.xp || 0) + xpDelta);

        const { error: rewardError } = await supabase.rpc('apply_xp_money_reward', {
            p_user_id: profile.id,
            p_xp_delta: xpDelta,
            p_money_delta: moneyDelta,
            p_new_level: newLevel,
        });
        if (rewardError) {
            console.error('[VC] Reward error:', rewardError.message);
            return;
        }

        // Per-user voice-minutes counter for the "voice_minutes" achievement
        // tier - same non-fatal pattern as the message counter above.
        const { error: voiceCountError } = await supabase.rpc('increment_voice_minutes', {
            p_user_id: profile.id,
            p_minutes: minutes,
        });
        if (voiceCountError) console.error('[ACHIEVEMENTS] voice minutes error:', voiceCountError.message);

        if (newLevel > currentLevel && member) {
            await syncLevelRole(member, newLevel);
            logActivity(supabase, 'level_up', username, `poziom ${newLevel}`);
        }
    } catch (e) { console.error('[VC] Reward sync error:', e); }
}

// Runs once on startup - credits whatever voice_sessions rows survived the
// restart (see the voiceStateUpdate handler above for why they exist) so a
// deploy/crash/restart mid-session no longer drops that time entirely.
// Still-connected members get their elapsed time credited and their
// session re-armed (both in-memory and in the DB) so tracking continues
// seamlessly; members who left while the bot was down get credited once
// and the row is cleared.
async function reconcileVoiceSessions() {
    try {
        const { data: sessions, error } = await supabase.from('voice_sessions').select('*');
        if (error) {
            if (error.code !== 'PGRST205') console.error('[VOICE] reconcile fetch error:', error.message);
            return;
        }
        for (const session of sessions || []) {
            const minutes = Math.floor((Date.now() - new Date(session.joined_at).getTime()) / 60000);
            let member = null;
            try {
                const guild = await client.guilds.fetch(session.guild_id);
                member = await guild.members.fetch(session.user_id);
            } catch { /* guild/member no longer reachable - credit what we can, then drop the row */ }

            if (minutes > 0) {
                await syncVoiceRewards(session.user_id, minutes, member, member?.user.username || 'Unknown');
            }

            if (member && earnsVoiceXp(member.voice)) {
                voiceSessions.set(session.user_id, Date.now());
                await supabase.from('voice_sessions').update({ joined_at: new Date().toISOString() }).eq('user_id', session.user_id);
            } else {
                await supabase.from('voice_sessions').delete().eq('user_id', session.user_id);
            }
        }
        if (sessions?.length) console.log(`[VOICE] Reconciled ${sessions.length} session(s) from before restart`);
    } catch (e) {
        console.error('[VOICE] reconcile error:', e.message);
    }
}

// The name-substring match can hit a category or other non-text channel
// (e.g. a category literally named "👋 Welcome") which has no .send() --
// that used to throw synchronously inside the join listener, a spot
// neither client.on('error') nor process.on('unhandledRejection') catches,
// crashing the whole bot process on every subsequent join. Shared by both
// the join and leave handlers since servers typically use one channel for
// both.
function findWelcomeChannel(guild) {
    return guild.channels.cache.find(c =>
        c.isTextBased?.() && (c.name.includes('powitania') || c.name.includes('welcome'))
    );
}

async function giveAutoRole(member) {
    const autoRoleId = getSetting('AUTO_ROLE_ID');
    if (!autoRoleId) return;
    await member.roles.add(autoRoleId).catch(e => console.error('[AUTOROLE] Błąd nadawania roli:', e.message));
}

// team_members / user_roles point at profiles, so a Discord-only member gets
// one first (getProfile also refreshes the role names the panel compares).
function ensureMemberProfile(member) {
    const roles = member.roles.cache.filter(r => r.name !== '@everyone').map(r => r.name);
    return getProfile(member.id, member.user.username, roles, member.user.displayAvatarURL({ extension: 'png', size: 256 }));
}

client.on('guildMemberUpdate', async (oldMember, newMember) => {
    if (oldMember.pending && !newMember.pending) await giveAutoRole(newMember);
    await onMemberRolesChanged(supabase, oldMember, newMember, ensureMemberProfile);
});

// ── Welcome ──────────────────────────────────────────────────
client.on('guildMemberAdd', async member => {
    logActivity(supabase, 'join', member.user.username);

    // With Discord's rules screening on, the member is pending until they
    // accept - a role given now would let them skip it (see guildMemberUpdate).
    if (!member.pending) await giveAutoRole(member);

    const ch = findWelcomeChannel(member.guild);
    if (!ch) return;
    try {
        const buffer = await createWelcomeCard({
            username: member.displayName,
            avatarURL: member.user.displayAvatarURL({ extension: 'png', size: 256 }),
            memberCount: member.guild.memberCount,
        });
        const attachment = new AttachmentBuilder(buffer, { name: 'welcome.png' });
        await ch.send({ content: `Witaj <@${member.id}>! Cieszymy się, że do nas dołączyłeś.`, files: [attachment] });
    } catch (e) {
        console.error('[WELCOME] Błąd wysyłania powitania:', e.message);
    }
});

// ── Leave (pożegnanie) ──────────────────────────────────────────
client.on('guildMemberRemove', async member => {
    logActivity(supabase, 'leave', member.user.username);

    const ch = findWelcomeChannel(member.guild);
    if (!ch) return;
    try {
        await ch.send(`👋 **${member.user.tag}** opuścił/a serwer. Do zobaczenia! (zostało: ${member.guild.memberCount})`);
    } catch (e) {
        console.error('[LEAVE] Błąd wysyłania pożegnania:', e.message);
    }
});

// ── Mod-log: message delete/edit ──────────────────────────────
client.on('messageDelete', async message => {
    if (message.partial || message.author?.bot || !message.guild) return;
    const embed = new EmbedBuilder()
        .setColor('#e67e22')
        .setTitle('🗑️ Wiadomość usunięta')
        .addFields(
            { name: 'Autor', value: `${message.author?.tag ?? 'Nieznany'}`, inline: true },
            { name: 'Kanał', value: `${message.channel}`, inline: true },
            { name: 'Treść', value: (message.content || '*brak treści (np. załącznik)*').slice(0, 1024), inline: false },
        )
        .setTimestamp();
    await sendModLog(message.guild, embed);
});

client.on('messageUpdate', async (oldMessage, newMessage) => {
    if (newMessage.partial || newMessage.author?.bot || !newMessage.guild) return;
    if (oldMessage.content === newMessage.content) return; // pin/embed/reaction updates, not real edits
    const embed = new EmbedBuilder()
        .setColor('#3498db')
        .setTitle('✏️ Wiadomość edytowana')
        .addFields(
            { name: 'Autor', value: `${newMessage.author?.tag ?? 'Nieznany'}`, inline: true },
            { name: 'Kanał', value: `${newMessage.channel}`, inline: true },
            { name: 'Przed', value: (oldMessage.content || '*brak (nie w cache)*').slice(0, 512), inline: false },
            { name: 'Po', value: (newMessage.content || '*brak*').slice(0, 512), inline: false },
        )
        .setTimestamp();
    await sendModLog(newMessage.guild, embed);
});

// ── Reaction roles ─────────────────────────────────────────────
client.on('messageReactionAdd', (reaction, user) => handleReactionAdd(reaction, user, supabase));
client.on('messageReactionRemove', (reaction, user) => handleReactionRemove(reaction, user, supabase));

client.login(process.env.DISCORD_TOKEN);