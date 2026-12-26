// Parts of the browser that would otherwise show through: its download
// panel and its error page. The right-click menu and shortcuts are handled by
// the page (tss-website/src/components/native-ui/DesktopShell.tsx).
use serde_json::json;
use tauri::webview::DownloadEvent;
use tauri::AppHandle;

/// Files go to Downloads, as in a browser, but the page says so
/// ("app-download") instead of WebView2's panel in the corner.
pub(crate) fn on_download(app: &AppHandle, event: DownloadEvent<'_>) -> bool {
    if let DownloadEvent::Finished {
        url, path, success, ..
    } = event
    {
        // No path after a failure, and never on macOS.
        let name = path
            .as_deref()
            .and_then(|path| path.file_name())
            .map(|name| name.to_string_lossy().into_owned())
            .or_else(|| Some(url.path_segments()?.next_back()?.to_owned()))
            .unwrap_or_default();
        crate::games::emit(
            app,
            "app-download",
            json!({ "name": name, "success": success }),
        );
    }
    true
}

/// A page that cannot be reached brings back the start page, which says what
/// is wrong and reopens the site by itself, instead of Edge's error page.
#[cfg(windows)]
pub(crate) fn replace_error_page(app: &AppHandle, webview: tauri::webview::PlatformWebview) {
    use std::sync::Mutex;
    use std::time::{Duration, Instant};
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use webview2_com::NavigationCompletedEventHandler;

    static LAST: Mutex<Option<Instant>> = Mutex::new(None);
    let app = app.clone();
    let handler = NavigationCompletedEventHandler::create(Box::new(move |_, args| {
        let Some(args) = args else { return Ok(()) };
        let mut status = COREWEBVIEW2_WEB_ERROR_STATUS::default();
        unsafe { args.WebErrorStatus(&mut status)? };
        // Not every failure: a link the app opened outside counts as one too.
        let unreachable = [
            COREWEBVIEW2_WEB_ERROR_STATUS_SERVER_UNREACHABLE,
            COREWEBVIEW2_WEB_ERROR_STATUS_TIMEOUT,
            COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_ABORTED,
            COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_RESET,
            COREWEBVIEW2_WEB_ERROR_STATUS_DISCONNECTED,
            COREWEBVIEW2_WEB_ERROR_STATUS_CANNOT_CONNECT,
            COREWEBVIEW2_WEB_ERROR_STATUS_HOST_NAME_NOT_RESOLVED,
        ]
        .contains(&status);
        if unreachable {
            // Failing again right away: going back and forth would not help.
            let last = LAST.lock().unwrap().replace(Instant::now());
            if last.is_none_or(|last| last.elapsed() > Duration::from_secs(10)) {
                crate::windows::open_home(&app);
            }
        }
        Ok(())
    }));
    let added = unsafe {
        webview
            .controller()
            .CoreWebView2()
            .and_then(|core| core.add_NavigationCompleted(&handler, &mut 0))
    };
    let _ = added;
}
