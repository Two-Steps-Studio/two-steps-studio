// Updates from the GitHub release's latest.json (tauri.conf.json), signed
// with the key from RELEASING.md. Called from Rust only, so no window
// needs an updater permission.
use tauri::menu::MenuItem;
use tauri::{AppHandle, Wry};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_updater::UpdaterExt;

pub(crate) const IDLE_LABEL: &str = "Sprawdź aktualizacje";

fn idle(item: &MenuItem<Wry>) {
    let _ = item.set_text(IDLE_LABEL);
    let _ = item.set_enabled(true);
}

fn tell(app: &AppHandle, title: &str, message: String, kind: MessageDialogKind) {
    app.dialog()
        .message(message)
        .title(title)
        .kind(kind)
        .buttons(MessageDialogButtons::Ok)
        .show(|_| {});
}

/// `quiet`: the start-up check, which stays silent unless there is an update.
pub(crate) fn check(app: &AppHandle, item: &MenuItem<Wry>, quiet: bool) {
    let _ = item.set_enabled(false);
    let _ = item.set_text("Sprawdzam...");
    let app = app.clone();
    let item = item.clone();
    tauri::async_runtime::spawn(async move {
        let result = match app.updater() {
            Ok(updater) => updater.check().await,
            Err(err) => Err(err),
        };
        idle(&item);
        match result {
            Ok(Some(update)) => {
                let install_app = app.clone();
                let install_item = item.clone();
                app.dialog()
                    .message(format!(
                        "Jest nowa wersja aplikacji: {} (masz {}).\n\nPobrać i zainstalować teraz?",
                        update.version, update.current_version
                    ))
                    .title("Aktualizacja")
                    .kind(MessageDialogKind::Info)
                    .buttons(MessageDialogButtons::YesNo)
                    .show(move |yes| {
                        if !yes {
                            return;
                        }
                        let _ = install_item.set_enabled(false);
                        let _ = install_item.set_text("Pobieram aktualizację...");
                        tauri::async_runtime::spawn(async move {
                            match update.download_and_install(|_, _| {}, || {}).await {
                                Ok(()) => install_app.restart(),
                                Err(err) => {
                                    idle(&install_item);
                                    tell(
                                        &install_app,
                                        "Aktualizacja",
                                        format!("Nie udało się zainstalować aktualizacji: {err}"),
                                        MessageDialogKind::Error,
                                    );
                                }
                            }
                        });
                    });
            }
            Ok(None) if !quiet => tell(
                &app,
                "Aktualizacja",
                "Masz najnowszą wersję.".into(),
                MessageDialogKind::Info,
            ),
            Err(err) if !quiet => tell(
                &app,
                "Aktualizacja",
                format!("Nie udało się sprawdzić aktualizacji: {err}"),
                MessageDialogKind::Error,
            ),
            Err(err) => crate::windows::log_error(&app, &format!("update check failed: {err}")),
            Ok(None) => {}
        }
    });
}
