// The main window: the TSS site, with links that leave it opened in the
// system browser. It gets zero Tauri API access (capabilities/default.json).
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tauri::webview::{Color, NewWindowResponse, PageLoadEvent};
use tauri::{
    AppHandle, Manager, Theme, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tokio::sync::Notify;
use url::Url;

use crate::site::{is_site_page, is_start_page, page_language, site_url};

pub(crate) const MAIN: &str = "main";

/// Signalled each time the start page has loaded.
static START_SHOWN: Notify = Notify::const_new();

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
    ENGLISH.store(
        saved_language(app).as_deref() == Some("en"),
        Ordering::Relaxed,
    );
    let site = site_url();
    let nav_site = site.clone();
    let nav_app = app.clone();
    let popup_site = site.clone();
    let popup_app = app.clone();
    let load_site = site.clone();
    // The bundled start page (src/index.html) shows at once; open_site
    // then replaces it with the site.
    let window = WebviewWindowBuilder::new(app, MAIN, WebviewUrl::App("index.html".into()))
        .title("Two Steps Studio")
        .inner_size(1280.0, 800.0)
        .min_inner_size(400.0, 600.0)
        .initialization_script(INIT_SCRIPT)
        .zoom_hotkeys_enabled(true)
        // The browser's list of saved names and addresses under form fields.
        .general_autofill_enabled(false)
        // "Paste" in the page's right-click menu, without the browser asking.
        // Only site pages open here, and frames need the site's leave.
        .enable_clipboard_access()
        .on_download(|webview, event| crate::native_feel::on_download(webview.app_handle(), event))
        // Sign-in providers, Stripe and other sites open in the browser:
        // Google refuses sign-in inside an embedded window, and a payment
        // page belongs in the browser the person trusts.
        .on_navigation(move |url| {
            if is_site_page(&nav_site, url) || is_start_page(url) {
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
        .on_page_load(move |window, page| {
            if page.event() != PageLoadEvent::Finished {
                return;
            }
            if is_start_page(page.url()) {
                START_SHOWN.notify_one();
            } else if is_site_page(&load_site, page.url()) {
                remember_language(window.app_handle(), page.url());
            }
        })
        .decorations(!cfg!(windows));
    #[cfg(windows)]
    let window = window.initialization_script(crate::titlebar::SCRIPT);
    let window = window
        .visible(!crate::settings::starts_hidden(app))
        .build()?;
    #[cfg(windows)]
    crate::titlebar::set_up(&window)?;
    // The start page's --bg, so the window does not flash white before a
    // page paints.
    let background = match window.theme() {
        Ok(Theme::Dark) => Color(0x14, 0x14, 0x16, 0xff),
        _ => Color(0xf7, 0xf4, 0xee, 0xff),
    };
    let _ = window.set_background_color(Some(background));
    #[cfg(windows)]
    set_icons(&window);
    #[cfg(windows)]
    {
        let app = app.clone();
        window.with_webview(move |view| crate::native_feel::replace_error_page(&app, view))?;
        window.with_webview(crate::native_feel::allow_microphone)?;
    }

    // The X button hides to the tray, or quits if the person prefers that.
    let main = window.clone();
    window.on_window_event(move |event| match event {
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            let app = main.app_handle();
            // A game on its way goes on in the tray.
            if crate::settings::read(app).close_quits && !crate::games::is_downloading(app) {
                app.exit(0);
            } else {
                hide(&main);
            }
        }
        // Minimizing and restoring both arrive as a resize.
        WindowEvent::Focused(true) => crate::tray::window_in_front(main.app_handle()),
        WindowEvent::Resized(_) => rest_when_unseen(&main),
        _ => {}
    });
    rest_when_unseen(&window);
    open_site(app);
    Ok(())
}

/// Takes the window's small icon and the taskbar's from the .exe (icon.ico),
/// each in the exact size for the screen's scaling. Tauri sets only the small
/// one, scaled down from the largest picture, and the taskbar can stay blank.
#[cfg(windows)]
fn set_icons(window: &WebviewWindow) {
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetSystemMetrics, LoadImageW, SendMessageW, ICON_BIG, ICON_SMALL, IDI_APPLICATION,
        IMAGE_ICON, LR_DEFAULTCOLOR, SM_CXICON, SM_CXSMICON, WM_SETICON,
    };

    let Ok(hwnd) = window.hwnd() else { return };
    for (kind, metric) in [(ICON_SMALL, SM_CXSMICON), (ICON_BIG, SM_CXICON)] {
        // tauri-build stores the app's icon under the number of IDI_APPLICATION.
        unsafe {
            let exe = GetModuleHandleW(std::ptr::null());
            let size = GetSystemMetrics(metric);
            let icon = LoadImageW(
                exe,
                IDI_APPLICATION,
                IMAGE_ICON,
                size,
                size,
                LR_DEFAULTCOLOR,
            );
            if !icon.is_null() {
                SendMessageW(hwnd.0, WM_SETICON, kind as usize, icon as isize);
            }
        }
    }
}

pub(crate) fn navigate(app: &AppHandle, url: Url) {
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.navigate(url);
        show_main_window(app);
    }
}

fn hide(window: &WebviewWindow) {
    let _ = window.hide();
    rest_when_unseen(window);
}

/// WebView2 keeps drawing and running timers at full speed in a minimized or
/// hidden window until the app tells it nobody is looking. Sound and game
/// downloads go on. WebKit (Linux, macOS) notices by itself.
#[cfg(windows)]
fn rest_when_unseen(window: &WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows_core::Interface;

    static RESTING: AtomicBool = AtomicBool::new(false);
    let unseen = !window.is_visible().unwrap_or(true) || window.is_minimized().unwrap_or(false);
    if RESTING.swap(unseen, Ordering::Relaxed) == unseen {
        return;
    }
    let _ = window.with_webview(move |webview| unsafe {
        let controller = webview.controller();
        let _ = controller.SetIsVisible(!unseen);
        // Missing in old WebView2 versions, which then only stop drawing.
        if let Ok(core) = controller
            .CoreWebView2()
            .and_then(|core| core.cast::<ICoreWebView2_19>())
        {
            let _ = core.SetMemoryUsageTargetLevel(if unseen {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
            } else {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
            });
        }
    });
}

#[cfg(not(windows))]
fn rest_when_unseen(_: &WebviewWindow) {}

fn language_path(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().app_config_dir().ok()?.join("language"))
}

/// The language of the last page, so the next start opens /pl or /en
/// directly. The bare address costs a redirect, and has no offline copy.
fn remember_language(app: &AppHandle, url: &Url) {
    let (Some(language), Some(path)) = (page_language(url.path()), language_path(app)) else {
        return;
    };
    ENGLISH.store(language == "en", Ordering::Relaxed);
    if std::fs::read_to_string(&path).is_ok_and(|saved| saved == language) {
        return;
    }
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let _ = std::fs::write(path, language);
    crate::tray::refresh(app);
}

/// The last page was in English. A flag, so that code far from the app, such
/// as a failed download, can say things in the right language too.
static ENGLISH: AtomicBool = AtomicBool::new(false);

/// The text in the language of the last page.
pub(crate) fn say(pl: &'static str, en: &'static str) -> &'static str {
    if ENGLISH.load(Ordering::Relaxed) {
        en
    } else {
        pl
    }
}

fn saved_language(app: &AppHandle) -> Option<String> {
    // Read back through page_language: the file could hold anything.
    let saved = std::fs::read_to_string(language_path(app)?).ok()?;
    page_language(&saved).map(Into::into)
}

fn home_page(app: &AppHandle) -> Url {
    let mut home = site_url();
    if let Some(language) = saved_language(app) {
        home.set_path(&language);
    }
    home
}

fn open_outside(app: &AppHandle, url: &Url) {
    if matches!(url.scheme(), "http" | "https" | "mailto") {
        if let Err(err) = open::that_detached(url.as_str()) {
            log_error(app, &format!("failed to open {url} outside the app: {err}"));
        }
    }
}

pub(crate) fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.unminimize();
        let _ = window.show();
        rest_when_unseen(&window);
        let _ = window.set_focus();
    }
}

pub(crate) fn toggle_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN) {
        if window.is_visible().unwrap_or(false) {
            hide(&window);
        } else {
            show_main_window(app);
        }
    }
}

/// The start page, then the site again: the way back from a page that
/// failed to load, as the window has no address bar or reload button.
pub(crate) fn open_home(app: &AppHandle) {
    let start = if cfg!(windows) {
        "http://tauri.localhost/index.html"
    } else {
        "tauri://localhost/index.html"
    };
    navigate(app, Url::parse(start).expect("a valid URL"));
    open_site(app);
}

/// Opens the site once it answers. Until then the start page says what is
/// wrong, instead of the browser's own error page. Stops as soon as the
/// window shows anything else, such as a tss:// link. Asking first
/// costs no time: the answer comes while the web view is still starting.
fn open_site(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let site = site_url();
        let home = home_page(&app);
        // Until the start page has loaded, the window still has its previous
        // address (none at all at start), and a quick answer from the site
        // would look like somebody else's page: the site would never open.
        let start_shown = tokio::time::timeout(Duration::from_secs(5), START_SHOWN.notified());
        let (_, mut problem) = tokio::join!(start_shown, site_problem(&site));
        loop {
            let Some(window) = app.get_webview_window(MAIN) else {
                return;
            };
            if !window.url().is_ok_and(|url| is_start_page(&url)) {
                return;
            }
            let Some(kind) = problem else {
                let _ = window.navigate(home);
                return;
            };
            let _ = window.eval(format!("window.showStatus?.('{kind}', '{home}')"));
            tokio::time::sleep(Duration::from_secs(3)).await;
            problem = site_problem(&site).await;
        }
    });
}

/// None when the site answers, else "offline" or "down" (src/start.js).
async fn site_problem(site: &Url) -> Option<&'static str> {
    let health = site.join("api/health").ok()?;
    // No HTTP client: let the window try on its own.
    let client = crate::games::http_client().ok()?;
    let request = client.get(health).timeout(Duration::from_secs(8)).send();
    match request.await {
        Err(_) => Some("offline"),
        Ok(response) if response.status().is_server_error() => Some("down"),
        Ok(_) => None,
    }
}

/// Errors go to desktop.log in the app's log folder: a release build on
/// Windows has no console.
pub(crate) fn log_error(app: &AppHandle, message: &str) {
    eprintln!("[tss-desktop] {message}");
    let Ok(dir) = app.path().app_log_dir() else {
        return;
    };
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join("desktop.log");
    // Start over at 1 MB rather than grow forever.
    let keep = std::fs::metadata(&path).is_ok_and(|m| m.len() < 1_000_000);
    if let Ok(mut file) = std::fs::OpenOptions::new()
        .create(true)
        .write(true)
        .append(keep)
        .truncate(!keep)
        .open(path)
    {
        let time = crate::games::iso_time(std::time::SystemTime::now());
        let _ = writeln!(file, "{time} {message}");
    }
}
