// The window's own buttons, on every page of the app on Windows, which has no
// system title bar (titlebar.rs). They float in the top right corner; the
// site's header leaves room for them (.window-bar in
// tss-website/src/app/globals.css, for <html data-window-buttons>).
(function () {
  if (window.top !== window) return;
  var root;
  var invoke = function (command, args) { return window.__TAURI__.core.invoke(command, args); };
  var polish = navigator.language.indexOf("pl") === 0;
  var names = polish
    ? { minimize: "Minimalizuj", maximize: "Maksymalizuj", restore: "Przywróć w dół", close: "Zamknij" }
    : { minimize: "Minimize", maximize: "Maximize", restore: "Restore Down", close: "Close" };
  var icons = {
    minimize: '<path d="M2 8h12"/>',
    maximize: '<rect class="full" x="2.5" y="2.5" width="11" height="11" rx="3"/><path class="restore" d="M5.5 2.5h5a3 3 0 0 1 3 3v5M4.5 5.5h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z"/>',
    close: '<path d="m3 3 10 10M13 3 3 13"/>',
  };

  // On a page without the site's header the whole page moves the window.
  var pageStyle = new CSSStyleSheet();
  pageStyle.replaceSync(
    "body:not(:has(.window-bar)), .window-bar, .window-drag { app-region: drag }" +
    "a, button, input, textarea, select, [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [data-radix-popper-content-wrapper] { app-region: no-drag }");

  var style = new CSSStyleSheet();
  style.replaceSync(
    ":host { all: initial; position: fixed; top: 0; right: 0; z-index: 2147483647; display: flex; padding-right: 8px; color: var(--text, CanvasText); app-region: no-drag }" +
    // The button reaches the window's edges, so the corner of the screen
    // closes a maximized window; only the rounded part inside shows.
    "button { all: unset; box-sizing: border-box; width: 44px; height: 64px; padding: 12px 2px; app-region: no-drag }" +
    "#close { width: 52px; margin-right: -8px; padding-right: 10px }" +
    "span { display: grid; place-items: center; height: 40px; border-radius: 14px; transition: background-color .15s, color .15s }" +
    "svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round }" +
    "button:hover span, .hovered span { background: color-mix(in srgb, currentColor 9%, transparent) }" +
    "button:active span, .pressed span { background: color-mix(in srgb, currentColor 16%, transparent) }" +
    "#close:hover span { background: #dc3545; color: #fff } #close:active span { background: #b52a38; color: #fff }" +
    "button:focus-visible span { outline: 2px solid #1bbdbd }" +
    ".restore, .maximized .full { display: none } .maximized .restore { display: inline }" +
    "@media (prefers-reduced-motion: reduce) { span { transition: none } }");

  var host = document.createElement("tss-window-buttons");
  var shadow = host.attachShadow({ mode: "closed" });
  shadow.adoptedStyleSheets = [style];
  var buttons = {};
  ["minimize", "maximize", "close"].forEach(function (id) {
    var button = document.createElement("button");
    button.id = id;
    button.type = "button";
    button.innerHTML = '<span><svg viewBox="0 0 16 16" aria-hidden="true">' + icons[id] + "</svg></span>";
    button.addEventListener("click", function () { invoke("window_button", { button: id }); });
    shadow.appendChild(button);
    buttons[id] = button;
    name(button, names[id]);
  });

  function name(button, text) {
    button.title = text;
    button.setAttribute("aria-label", text);
  }

  // Called by titlebar.rs. The mouse over the maximize button reaches a native
  // window there, not this page.
  window.__tssWindow = function (state) {
    if ("maximized" in state) {
      buttons.maximize.classList.toggle("maximized", state.maximized);
      name(buttons.maximize, state.maximized ? names.restore : names.maximize);
    }
    if ("mouse" in state) {
      buttons.maximize.classList.toggle("hovered", state.mouse === "hovered");
      buttons.maximize.classList.toggle("pressed", state.mouse === "pressed");
    }
  };

  // Where that native window goes, in screen pixels. Zoom counts too.
  function place() {
    var box = buttons.maximize.querySelector("span").getBoundingClientRect();
    var scale = document.fullscreenElement ? 0 : window.devicePixelRatio;
    invoke("maximize_button_area", {
      x: Math.round(box.left * scale), y: Math.round(box.top * scale),
      width: Math.round(box.width * scale), height: Math.round(box.height * scale),
    }).then(function (maximized) { window.__tssWindow({ maximized: maximized }); });
  }

  function show() {
    if (!document.body || host.isConnected) return;
    root.appendChild(host);
    place();
  }

  function start() {
    root = document.documentElement;
    root.dataset.windowButtons = "";
    document.adoptedStyleSheets = document.adoptedStyleSheets.concat(pageStyle);
    // Also puts them back if the page rebuilds itself.
    new MutationObserver(show).observe(root, { childList: true });
    show();
    addEventListener("resize", place);
    document.addEventListener("fullscreenchange", place);
  }
  if (document.documentElement) start();
  else new MutationObserver(function (_, observer) {
    if (document.documentElement) { observer.disconnect(); start(); }
  }).observe(document, { childList: true });
})();
