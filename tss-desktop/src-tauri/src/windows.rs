// The main window: the TSS site, with links that leave it opened in the
// system browser. It gets zero Tauri API access (capabilities/default.json).
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use url::Url;

use crate::site::{is_site_page, site_url};

pub(crate) const MAIN: &str = "main";

/// Runs before the site's own scripts on every page of the main window.
/// Marks the document so the site knows it is in the app: login.tsx then
/// sends Discord/Google sign-in back through tss://auth/callback. Plain page
/// JavaScript, no API.
const INIT_SCRIPT: &str = r#"(function () {
  if (window.top !== window) return;
  function mark() { document.documentElement.dataset.desktop = "tauri"; }
  if (document.documentElement) mark();
  else new MutationObserver(function (_, o) {
    if (document.documentElement) { mark(); o.disconnect(); }
  }).observe(document, { childList: true });
})();"#;

pub(crate) fn create_main_window(app: &AppHandle) -> tauri::Result<()> {
    let site = site_url();
    let nav_site = site.clone();
    let nav_app = app.clone();
    let popup_site = site.clone();
    let popup_app = app.clone();
    let window = WebviewWindowBuilder::new(app, MAIN, WebviewUrl::External(site.clone()))
        .title("Two Steps Studio")
        .inner_size(1280.0, 800.0)
        .min_inner_size(400.0, 600.0)
        .initialization_script(INIT_SCRIPT)
        .zoom_hotkeys_enabled(true)
        // Sign-in providers, Stripe and other sites open in the browser:
        // Google refuses sign-in inside an embedded window, and a payment
        // page belongs in the browser the person trusts.
        .on_navigation(move |url| {
            if is_site_page(&nav_site, url) {
                return true;
            }
            open_outside(&nav_app, url);
            false
        })
        // target=_blank and window.open: site pages stay in this window.
        .on_new_window(move |url, _features| {
            if is_site_page(&popup_site, &url) {
                navigate(&popup_app, url);
            } else {
                open_outside(&popup_app, &url);
            }
            NewWindowResponse::Deny
        })
        .build()?;

    // The X button hides to the tray; "Zamknij" in the tray quits.
    let hide = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = hide.hide();
        }
    });
    Ok(())
}

pub(crate) fn navigate(app: &AppHandle, url: Url) {
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.navigate(url);
        show_main_window(app);
    }
}

fn open_outside(app: &AppHandle, url: &Url) {
    if matches!(url.scheme(), "http" | "https") {
        if let Err(err) = open::that_detached(url.as_str()) {
            log_error(app, &format!("failed to open {url} in the browser: {err}"));
        }
    }
}

pub(crate) fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub(crate) fn toggle_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN) {
        if window.is_visible().unwrap_or(false) {
            let _ = window.hide();
        } else {
            show_main_window(app);
        }
    }
}

pub(crate) fn log_error(_app: &AppHandle, message: &str) {
    eprintln!("[tss-desktop] {message}");
}
