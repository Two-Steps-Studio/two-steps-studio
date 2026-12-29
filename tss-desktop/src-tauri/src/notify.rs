// Windows notifications, for what happens while nobody looks at the window:
// a game that finished downloading, a new version, something new on the
// site. With the window in front the page itself says it.
use tauri::{AppHandle, Manager};
use url::Url;

use crate::site::{is_site_page, site_url};
use crate::windows::MAIN;

/// A page of the site from its path, never anything outside it.
fn site_path(path: &str) -> Option<Url> {
    let site = site_url();
    let url = site.join(path).ok()?;
    (path.starts_with('/') && is_site_page(&site, &url)).then_some(url)
}

fn is_looked_at(app: &AppHandle) -> bool {
    app.get_webview_window(MAIN).is_some_and(|window| {
        window.is_focused().unwrap_or(false)
            && window.is_visible().unwrap_or(true)
            && !window.is_minimized().unwrap_or(false)
    })
}

/// `path`: the site's page a click opens; None only brings the window back.
pub(crate) fn when_unseen(app: &AppHandle, title: &str, text: &str, path: Option<&str>) {
    if !is_looked_at(app) && !crate::settings::read(app).notifications_off {
        show(app, title, text, path);
    }
}

#[cfg(windows)]
pub(crate) fn show(app: &AppHandle, title: &str, text: &str, path: Option<&str>) {
    use tauri_winrt_notification::Toast;

    let target = path.and_then(site_path);
    let clicked = app.clone();
    // The identifier is on the Start menu shortcut the installer makes, which
    // gives the notification the app's name and icon.
    let toast = Toast::new(&app.config().identifier)
        .title(title)
        .on_activated(move |_| {
            let (app, target) = (clicked.clone(), target.clone());
            let _ = clicked.run_on_main_thread(move || match target {
                Some(url) => crate::windows::navigate(&app, url),
                None => crate::windows::show_main_window(&app),
            });
            Ok(())
        });
    // An empty line would still take its place.
    let toast = if text.is_empty() {
        toast
    } else {
        toast.text1(text)
    };
    if let Err(err) = toast.show() {
        crate::windows::log_error(app, &format!("notification failed: {err}"));
    }
}

#[cfg(not(windows))]
pub(crate) fn show(_: &AppHandle, _: &str, _: &str, path: Option<&str>) {
    let _ = path.and_then(site_path);
}

/// Something new on the site, from its page in the hidden window. The page is
/// ours, but the names in the text are not: they stay short, plain text.
#[tauri::command]
pub(crate) fn app_notify(app: AppHandle, title: String, text: String, path: String) {
    let short = |s: &str| s.chars().filter(|c| !c.is_control()).take(200).collect();
    let (title, text): (String, String) = (short(&title), short(&text));
    when_unseen(&app, &title, &text, Some(&path));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_notification_opens_only_the_site() {
        assert_eq!(
            site_path("/pl/notifications").unwrap().as_str(),
            "https://twostepsstudio.gg/pl/notifications"
        );
        for bad in [
            "//evil.com/pl",
            "https://evil.com",
            "/\\evil.com",
            "javascript:alert(1)",
            "",
        ] {
            assert_eq!(site_path(bad), None, "{bad}");
        }
    }
}
