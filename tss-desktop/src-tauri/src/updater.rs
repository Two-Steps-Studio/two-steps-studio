// Updates from the GitHub release's latest.json (tauri.conf.json), signed
// with the key from RELEASING.md. Called from Rust only, so no window
// needs an updater permission.
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde_json::json;
use tauri::menu::MenuItem;
use tauri::{AppHandle, Wry};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_updater::UpdaterExt;

use crate::games::{emit, show_taskbar_progress};
use crate::messages::{self, AppMessage, Shown};
use crate::windows::{log_error, say, show_main_window};

pub(crate) fn idle_label() -> &'static str {
    say("Sprawdź aktualizacje", "Check for updates")
}

/// The version the person was last asked about, and when.
static OFFERED: Mutex<Option<(String, Instant)>> = Mutex::new(None);
/// "Later" means about a day.
const ASK_AGAIN: Duration = Duration::from_secs(20 * 60 * 60);

/// The app can sit in the tray for weeks: it checks this often, and when its
/// window comes to the front after at least SOON without a check.
const EVERY: Duration = Duration::from_secs(30 * 60);
const SOON: Duration = Duration::from_secs(5 * 60);
static CHECKED: Mutex<Option<Instant>> = Mutex::new(None);

/// From the check to the end of the install, so a second one never starts
/// over the first.
static BUSY: AtomicBool = AtomicBool::new(false);

struct Busy;

impl Busy {
    fn start() -> Option<Self> {
        (!BUSY.swap(true, Ordering::Relaxed)).then_some(Busy)
    }
}

impl Drop for Busy {
    fn drop(&mut self) {
        BUSY.store(false, Ordering::Relaxed);
    }
}

fn idle(item: &MenuItem<Wry>) {
    let _ = item.set_text(idle_label());
    let _ = item.set_enabled(true);
}

/// How long a page has to show a message before a system window does.
const PATIENCE: Duration = Duration::from_secs(5);
/// For a check nobody asked for: at start the site is still loading.
const QUIET_PATIENCE: Duration = Duration::from_secs(60);

/// Says it on the page, or in a system window when there is no page to.
async fn tell(app: &AppHandle, message: AppMessage) {
    let (text, kind) = match &message {
        AppMessage::UpdateFailed { detail } => (
            format!(
                "{}: {detail}",
                say(
                    "Nie udało się zaktualizować aplikacji",
                    "The app could not be updated"
                )
            ),
            MessageDialogKind::Error,
        ),
        _ => (
            say("Masz najnowszą wersję.", "You have the newest version.").into(),
            MessageDialogKind::Info,
        ),
    };
    if messages::show(app, message, PATIENCE).await == Shown::Nobody {
        app.dialog()
            .message(text)
            .title(say("Aktualizacja", "Update"))
            .kind(kind)
            .buttons(MessageDialogButtons::Ok)
            .show(|_| {});
    }
}

/// Asks on the page, or in a system window when there is no page to.
async fn wants_update(app: &AppHandle, version: &str, current: &str, patience: Duration) -> bool {
    let message = AppMessage::UpdateAvailable {
        version: version.into(),
        current: current.into(),
    };
    if let Some(answer) = messages::ask_update(app, message, patience).await {
        return answer;
    }
    let (send, answer) = tokio::sync::oneshot::channel();
    app.dialog()
        .message(
            say(
                "Jest nowa wersja aplikacji: {version} (masz {current}).\n\nPobrać i zainstalować teraz?",
                "There is a new version of the app: {version} (you have {current}).\n\nDownload and install it now?",
            )
            .replace("{version}", version)
            .replace("{current}", current),
        )
        .title(say("Aktualizacja", "Update"))
        .kind(MessageDialogKind::Info)
        .buttons(MessageDialogButtons::YesNo)
        .show(move |yes| {
            let _ = send.send(yes);
        });
    answer.await.unwrap_or(false)
}

/// At start and then EVERY.
pub(crate) fn check_regularly(app: &AppHandle, item: &MenuItem<Wry>) {
    let (app, item) = (app.clone(), item.clone());
    tauri::async_runtime::spawn(async move {
        loop {
            check(&app, &item, true);
            tokio::time::sleep(EVERY).await;
        }
    });
}

/// The window came to the front.
pub(crate) fn check_on_look(app: &AppHandle, item: &MenuItem<Wry>) {
    if due(*CHECKED.lock().unwrap(), SOON) {
        check(app, item, true);
    }
}

fn due(last: Option<Instant>, after: Duration) -> bool {
    last.is_none_or(|last| last.elapsed() >= after)
}

fn should_offer(offered: Option<&(String, Instant)>, version: &str) -> bool {
    offered.is_none_or(|(last, at)| last != version || due(Some(*at), ASK_AGAIN))
}

/// `quiet`: a check nobody asked for. It stays silent unless there is an
/// update, and offers each version once a day.
pub(crate) fn check(app: &AppHandle, item: &MenuItem<Wry>, quiet: bool) {
    if !quiet {
        // The answer shows in the window.
        show_main_window(app);
    }
    let Some(busy) = Busy::start() else {
        return;
    };
    *CHECKED.lock().unwrap() = Some(Instant::now());
    let _ = item.set_enabled(false);
    let _ = item.set_text(say("Sprawdzam...", "Checking..."));
    let app = app.clone();
    let item = item.clone();
    tauri::async_runtime::spawn(async move {
        let _busy = busy;
        let result = match app.updater() {
            Ok(updater) => updater.check().await,
            Err(err) => Err(err),
        };
        idle(&item);
        let update = match result {
            Ok(Some(update)) => update,
            Ok(None) if quiet => return,
            Ok(None) => return tell(&app, AppMessage::UpToDate).await,
            Err(err) => {
                log_error(&app, &format!("update check failed: {err}"));
                if !quiet {
                    let detail = err.to_string();
                    tell(&app, AppMessage::UpdateFailed { detail }).await;
                }
                return;
            }
        };
        if quiet && !should_offer(OFFERED.lock().unwrap().as_ref(), &update.version) {
            return;
        }
        if quiet {
            let title = say(
                "Jest nowa wersja aplikacji",
                "There is a new version of the app",
            );
            crate::notify::when_unseen(&app, title, &update.version, None);
        }
        let patience = if quiet { QUIET_PATIENCE } else { PATIENCE };
        if !wants_update(&app, &update.version, &update.current_version, patience).await {
            // From the answer on: the question can wait on the screen for days.
            *OFFERED.lock().unwrap() = Some((update.version, Instant::now()));
            return;
        }
        let _ = item.set_enabled(false);
        let _ = item.set_text(say("Pobieram aktualizację...", "Downloading the update..."));
        crate::settings::show_next_start(&app);
        let (mut done, mut shown) = (0, None);
        let on_bytes = |bytes: usize, total: Option<u64>| {
            done += bytes as u64;
            let percent = total.and_then(|total| (done * 100).checked_div(total));
            if percent != shown {
                shown = percent;
                show_taskbar_progress(&app, percent);
                emit(&app, "app-update-progress", json!(percent));
            }
        };
        match update.download_and_install(on_bytes, || {}).await {
            Ok(()) => app.restart(),
            Err(err) => {
                show_taskbar_progress(&app, None);
                idle(&item);
                log_error(&app, &format!("update failed: {err}"));
                let detail = err.to_string();
                tell(&app, AppMessage::UpdateFailed { detail }).await;
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_version_put_off_is_offered_again_the_next_day() {
        let ago = |time| Instant::now().checked_sub(time);
        let Some(yesterday) = ago(ASK_AGAIN) else {
            return; // This computer has been on for less than that.
        };
        assert!(should_offer(None, "2.6.0"));
        assert!(!should_offer(
            Some(&("2.6.0".into(), Instant::now())),
            "2.6.0"
        ));
        assert!(should_offer(
            Some(&("2.5.0".into(), Instant::now())),
            "2.6.0"
        ));
        assert!(should_offer(Some(&("2.6.0".into(), yesterday)), "2.6.0"));
    }

    #[test]
    fn one_check_at_a_time() {
        let first = Busy::start();
        assert!(first.is_some());
        assert!(Busy::start().is_none());
        drop(first);
        assert!(Busy::start().is_some());
    }
}
