// What the app tells the person: shown by the site's page in its own look
// (tss-website/src/components/native-ui/DesktopShell.tsx). A page takes the
// message when it loads or on the "app-message" event. If none does (no
// internet, an older site), `show` says so and the caller opens a system
// window instead (updater.rs).
use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use serde_json::json;
use tauri::AppHandle;
use tokio::sync::oneshot;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub(crate) enum AppMessage {
    UpdateAvailable { version: String, current: String },
    UpToDate,
    UpdateFailed { detail: String },
}

#[derive(Debug, PartialEq)]
pub(crate) enum Shown {
    ByPage,
    /// A newer message took its place.
    Replaced,
    Nobody,
}

/// The message no page has taken yet, and who to tell once one does.
static WAITING: Mutex<Option<(AppMessage, oneshot::Sender<()>)>> = Mutex::new(None);
/// The update question on the screen. Kept until answered, so that a page
/// opened meanwhile asks it again.
static QUESTION: Mutex<Option<(AppMessage, oneshot::Sender<bool>)>> = Mutex::new(None);

pub(crate) async fn show(app: &AppHandle, message: AppMessage, patience: Duration) -> Shown {
    wait_for_page(message, patience, || {
        crate::games::emit(app, "app-message", json!(null))
    })
    .await
}

async fn wait_for_page(message: AppMessage, patience: Duration, announce: impl FnOnce()) -> Shown {
    let (taken, mut on_taken) = oneshot::channel();
    *WAITING.lock().unwrap() = Some((message, taken));
    announce();
    match tokio::time::timeout(patience, &mut on_taken).await {
        Ok(Ok(())) => Shown::ByPage,
        Ok(Err(_)) => Shown::Replaced,
        Err(_) => {
            // The lock settles a page that takes it at this very moment.
            let mut waiting = WAITING.lock().unwrap();
            match on_taken.try_recv() {
                Ok(()) => Shown::ByPage,
                Err(oneshot::error::TryRecvError::Closed) => Shown::Replaced,
                Err(oneshot::error::TryRecvError::Empty) => {
                    *waiting = None;
                    Shown::Nobody
                }
            }
        }
    }
}

/// Asks about an update. None when no page could ask.
pub(crate) async fn ask_update(
    app: &AppHandle,
    message: AppMessage,
    patience: Duration,
) -> Option<bool> {
    let (answer, on_answer) = oneshot::channel();
    *QUESTION.lock().unwrap() = Some((message.clone(), answer));
    match show(app, message, patience).await {
        Shown::ByPage => Some(on_answer.await.unwrap_or(false)),
        Shown::Replaced => Some(false),
        Shown::Nobody => {
            *QUESTION.lock().unwrap() = None;
            None
        }
    }
}

/// An update question is waiting for its answer.
pub(crate) fn is_asking() -> bool {
    QUESTION.lock().unwrap().is_some()
}

#[tauri::command]
pub(crate) fn app_message_take() -> Option<AppMessage> {
    let mut waiting = WAITING.lock().unwrap();
    if let Some((message, taken)) = waiting.take() {
        let _ = taken.send(());
        return Some(message);
    }
    let question = QUESTION.lock().unwrap();
    question.as_ref().map(|(message, _)| message.clone())
}

/// A page can only answer a question the app asked; the update itself comes
/// from the updater, signed.
#[tauri::command]
pub(crate) fn app_update_answer(install: bool) {
    if let Some((_, answer)) = QUESTION.lock().unwrap().take() {
        let _ = answer.send(install);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SOON: Duration = Duration::from_millis(50);

    // One test: the waiting message is shared by the whole app.
    #[tokio::test]
    async fn a_message_reaches_one_page_or_falls_back() {
        let failed = AppMessage::UpdateFailed { detail: "x".into() };

        let shown = wait_for_page(AppMessage::UpToDate, SOON, || {
            assert_eq!(app_message_take(), Some(AppMessage::UpToDate));
            assert_eq!(app_message_take(), None);
        });
        assert_eq!(shown.await, Shown::ByPage);

        assert_eq!(
            wait_for_page(failed.clone(), SOON, || {}).await,
            Shown::Nobody
        );
        assert_eq!(app_message_take(), None);

        let (first, second) = tokio::join!(
            wait_for_page(AppMessage::UpToDate, SOON, || {}),
            wait_for_page(failed.clone(), SOON, || {
                assert_eq!(app_message_take(), Some(failed.clone()));
            }),
        );
        assert_eq!((first, second), (Shown::Replaced, Shown::ByPage));

        // A page opened while the question is on the screen asks it again.
        let offer = AppMessage::UpdateAvailable {
            version: "2.3.0".into(),
            current: "2.2.0".into(),
        };
        let (answer, on_answer) = oneshot::channel();
        *QUESTION.lock().unwrap() = Some((offer.clone(), answer));
        assert_eq!(app_message_take(), Some(offer.clone()));
        assert_eq!(app_message_take(), Some(offer.clone()));
        app_update_answer(true);
        assert_eq!(on_answer.await, Ok(true));
        assert!(!is_asking());
        assert_eq!(app_message_take(), None);

        // The names DesktopShell.tsx reads.
        assert_eq!(
            json!(offer),
            json!({ "kind": "update-available", "version": "2.3.0", "current": "2.2.0" })
        );
        assert_eq!(json!(AppMessage::UpToDate), json!({ "kind": "up-to-date" }));
    }
}
