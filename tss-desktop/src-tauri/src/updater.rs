// Updates from the GitHub release's latest.json (tauri.conf.json), signed
// with the key from RELEASING.md. Called from Rust only, so no window
// needs an updater permission.
use std::sync::Mutex;
use std::time::Duration;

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

/// The version the person was last asked about.
static OFFERED: Mutex<Option<String>> = Mutex::new(None);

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

/// The app can sit in the tray for weeks, so it checks at start and then
/// twice a day.
pub(crate) fn check_regularly(app: &AppHandle, item: &MenuItem<Wry>) {
    let (app, item) = (app.clone(), item.clone());
    tauri::async_runtime::spawn(async move {
        loop {
            check(&app, &item, true);
            tokio::time::sleep(Duration::from_secs(12 * 60 * 60)).await;
        }
    });
}

/// `quiet`: a check nobody asked for. It stays silent unless there is an
/// update, and offers each version once per run.
pub(crate) fn check(app: &AppHandle, item: &MenuItem<Wry>, quiet: bool) {
    if !quiet {
        // The answer shows in the window.
        show_main_window(app);
    }
    if messages::is_asking() {
        return;
    }
    let _ = item.set_enabled(false);
    let _ = item.set_text(say("Sprawdzam...", "Checking..."));
    let app = app.clone();
    let item = item.clone();
    tauri::async_runtime::spawn(async move {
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
        let offered = OFFERED.lock().unwrap().replace(update.version.clone());
        if quiet && offered.as_ref() == Some(&update.version) {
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
