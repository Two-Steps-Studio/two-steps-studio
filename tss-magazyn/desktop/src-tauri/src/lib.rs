// Magazyn in its own window. The page is the same one the browser opens;
// the app adds dragging real files into other programs (files.rs).
mod files;

use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
use url::Url;

pub(crate) const LIBRARY: &str = "https://magazyn.twostepsstudio.gg";
pub(crate) const MAIN: &str = "main";

fn is_library(url: &Url) -> bool {
    url.origin() == Url::parse(LIBRARY).expect("a valid address").origin()
}

/// The library, the bundled start page, and Discord for signing in.
fn stays_inside(url: &Url) -> bool {
    let start_page = url.scheme() == "tauri" || url.host_str() == Some("tauri.localhost");
    is_library(url)
        || start_page
        || (url.scheme() == "https" && url.host_str() == Some("discord.com"))
}

fn open_outside(url: &Url) {
    if matches!(url.scheme(), "https" | "http") {
        let _ = open::that_detached(url.as_str());
    }
}

fn create_window(app: &AppHandle) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, MAIN, WebviewUrl::App("index.html".into()))
        .title("Magazyn")
        .inner_size(1360.0, 860.0)
        .min_inner_size(420.0, 560.0)
        // Tauri's own handler would keep files dropped on the window from the page.
        .disable_drag_drop_handler()
        .zoom_hotkeys_enabled(true)
        .on_navigation(|url| {
            let inside = stays_inside(url);
            if !inside {
                open_outside(url);
            }
            inside
        })
        // Links to a source or a licence.
        .on_new_window(|url, _| {
            open_outside(&url);
            NewWindowResponse::Deny
        })
        .build()?;
    Ok(())
}

pub fn run() {
    // reqwest comes without a TLS provider (Cargo.toml). Deprecated since
    // rustls 0.23.48 for having no post-quantum algorithms; the other provider
    // (aws-lc) needs a C toolchain on Windows.
    #[allow(deprecated)]
    let _ = rustls::crypto::ring::default_provider().install_default();
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window(MAIN) {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::new().build())
        .manage(files::Cache::default())
        .invoke_handler(tauri::generate_handler![files::prepare, files::drag_out])
        .setup(|app| {
            files::forget_old(app.handle());
            create_window(app.handle())?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Magazyn");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_library_and_sign_in_stay_in_the_window() {
        let inside = |s: &str| stays_inside(&Url::parse(s).unwrap());
        assert!(inside("https://magazyn.twostepsstudio.gg/?id=1"));
        assert!(inside("https://discord.com/oauth2/authorize?x=1"));
        assert!(inside("http://tauri.localhost/index.html"));
        assert!(!inside("http://magazyn.twostepsstudio.gg/"));
        assert!(!inside("https://magazyn.twostepsstudio.gg.evil.example/"));
        assert!(!inside("https://discord.com.evil.example/"));
        assert!(!inside("https://freesound.org/"));
    }
}
