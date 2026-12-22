// fetch for the Supabase client with a time limit. Without one, a call to a
// database that stopped answering hangs for up to five minutes (undici's
// default), and the 60 s stats loop kept adding more on top of it.
const DB_TIMEOUT_MS = 15_000;

function dbFetch(input, init = {}) {
    const timeout = AbortSignal.timeout(DB_TIMEOUT_MS);
    return fetch(input, { ...init, signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
}

module.exports = { dbFetch };
