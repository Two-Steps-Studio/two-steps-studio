// Remembers what was last written so the 60 s loop only sends rows that
// changed. Rewriting every member's presence each minute was the bot's
// biggest source of writes.
function changedOnly() {
    const written = new Map();
    return {
        /** [key, value] pairs whose value differs from the last saved one. */
        pick: (entries) => entries.filter(([key, value]) => written.get(key) !== value),
        /** Call after the write succeeded; a failed write is picked again next time. */
        saved: (entries) => { for (const [key, value] of entries) written.set(key, value); },
    };
}

module.exports = { changedOnly };
