// window.MENU comes from tray_menu.rs. A choice goes back as a link to /pick.
const ICONS = { // lucide, as on the site
  game: "M6 3l14 9-14 9z",
  show: "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM2 9h20",
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM9 21v-8h6v8",
  update: "M3 12a9 9 0 0 1 15.4-6.4L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.4 6.4L3 16M3 21v-5h5",
  quit: "M12 2v10M18.4 6.6a9 9 0 1 1-12.8 0",
};
const menu = document.querySelector("[role=menu]");
document.documentElement.lang = window.MENU.language;

function line({ id, label, enabled }) {
  const kind = id.split(":")[0];
  const button = document.createElement("button");
  button.setAttribute("role", "menuitem");
  button.tabIndex = -1;
  button.className = kind;
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[kind]}"/></svg><span></span>`;
  button.lastChild.textContent = label;
  if (enabled) button.addEventListener("click", () => location.assign(`/pick?id=${encodeURIComponent(id)}`));
  else button.setAttribute("aria-disabled", "true");
  button.addEventListener("pointermove", () => button.focus());
  return button;
}

window.MENU.groups.forEach((group, i) => {
  if (i) menu.append(document.createElement("hr"));
  menu.append(...group.map(line));
});

const lines = [...menu.querySelectorAll("button")];
menu.addEventListener("pointerleave", () => menu.focus());
document.addEventListener("contextmenu", (event) => event.preventDefault());
document.addEventListener("keydown", (event) => {
  const at = lines.indexOf(document.activeElement);
  const next = {
    ArrowDown: (at + 1) % lines.length,
    ArrowUp: at < 1 ? lines.length - 1 : at - 1,
    Home: 0,
    End: lines.length - 1,
  }[event.key];
  if (event.key === "Escape") location.assign("/pick");
  else if (next !== undefined) lines[next].focus();
  else if (event.key !== "Enter" && event.key !== " ") return event.preventDefault();
  else return;
  event.preventDefault();
});
menu.focus();
