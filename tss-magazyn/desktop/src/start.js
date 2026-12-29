// Shown for a moment at start: opens the library, or says it is not there.
const LIBRARY = "https://magazyn.twostepsstudio.gg";
const problem = document.querySelector("main");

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
