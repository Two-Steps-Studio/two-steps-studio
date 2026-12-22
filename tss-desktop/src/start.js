// Called by windows.rs while the site does not answer (it keeps trying).
// `kind`: "offline" (no connection) or "down" (the server answers with an error).
window.showStatus = function (kind, site) {
  var offline = kind === "offline";
  document.getElementById("title").textContent = offline
    ? "Brak połączenia z internetem"
    : "Strona chwilowo nie działa";
  document.getElementById("hint").textContent = offline
    ? "Aplikacja otworzy się sama, gdy połączenie wróci."
    : "To problem po naszej stronie. Aplikacja otworzy się sama, gdy serwer wróci.";
  document.getElementById("open").href = site;
  document.querySelector("main").dataset.status = "problem";
};
