// Shown for a moment at start: opens the library, or says it is not there.
const LIBRARY = "https://assets.twostepsstudio.gg";
const problem = document.querySelector("main");
if (/^pl\b/i.test(navigator.language)) {
  document.documentElement.lang = "pl";
  document.querySelector("h1").textContent = "Nie ma połączenia z magazynem";
  document.querySelector("button").textContent = "Spróbuj jeszcze raz";
}

async function open() {
  problem.hidden = true;
  try {
    // no-cors: only whether it answers matters.
    await fetch(`${LIBRARY}/api/health`, { mode: "no-cors", cache: "no-store", signal: AbortSignal.timeout(10000) });
    location.replace(LIBRARY);
  } catch {
    problem.hidden = false;
  }
}
document.querySelector("button").addEventListener("click", open);
open();
