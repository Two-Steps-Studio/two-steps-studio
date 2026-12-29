// The tray icon's menu on Windows, drawn by us (src/tray.html). A window of
// its own that exists only while it is open, so in the tray it costs nothing.
// It has no commands at all: its label is in no file of capabilities/, and a
// choice reaches the app as a link to /pick, which never opens.
use serde_json::json;
use tauri::webview::PageLoadEvent;
use tauri::{
    AppHandle, Manager, PhysicalPosition, PhysicalRect, PhysicalSize, WebviewUrl,
    WebviewWindowBuilder, WindowEvent,
};

use crate::tray::{self, Entry};
use crate::windows::{log_error, say};

pub(crate) const LABEL: &str = "tray-menu";

// Matches src/tray.css.
const WIDTH: f64 = 264.0;
const ROW: f64 = 38.0;
const LINE: f64 = 13.0;
const PADDING: f64 = 6.0;

/// Opens the menu at the mouse, or closes the open one.
pub(crate) fn toggle(app: &AppHandle, mouse: PhysicalPosition<f64>) {
    if let Some(open) = app.get_webview_window(LABEL) {
        let _ = open.destroy();
        return;
    }
    let app = app.clone();
    // Building a window inside an event handler hangs on Windows.
    tauri::async_runtime::spawn(async move {
        if let Err(err) = open(&app, mouse) {
            log_error(&app, &format!("tray menu: {err}"));
            if let Some(half_made) = app.get_webview_window(LABEL) {
                let _ = half_made.destroy();
            }
            tray::show_system_menu(&app);
        }
    });
}

fn open(app: &AppHandle, mouse: PhysicalPosition<f64>) -> tauri::Result<()> {
    let groups = tray::entries(app);
    let height = height(&groups);
    let language = say(app, "pl", "en");
    let data = json!({ "language": language, "groups": groups });
    let picked_app = app.clone();

    let window = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("tray.html".into()))
        .title("Two Steps Studio - menu")
        .inner_size(WIDTH, height)
        .initialization_script(format!("window.MENU = {data};"))
        .on_navigation(move |url| {
            if url.path() == "/pick" {
                let id = url.query_pairs().find(|(key, _)| key == "id");
                close(&picked_app);
                if let Some((_, id)) = id {
                    tray::chosen(&picked_app, &id);
                }
                return false;
            }
            url.path() == "/tray.html"
        })
        // Hidden until it has something to show.
        .on_page_load(|window, page| {
            if page.event() == PageLoadEvent::Finished {
                let _ = window.show();
                let _ = window.set_focus();
            }
        })
        .visible(false)
        .focused(false)
        .decorations(false)
        .shadow(true)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .build()?;

    let app = app.clone();
    let menu = window.clone();
    window.on_window_event(move |event| {
        // Still hidden, the new window can get and lose the focus on its own.
        if matches!(event, WindowEvent::Focused(false)) && menu.is_visible().unwrap_or(false) {
            close(&app);
        }
    });

    if let Some(monitor) = window.monitor_from_point(mouse.x, mouse.y)? {
        let scale = monitor.scale_factor();
        let size = PhysicalSize::new((WIDTH * scale) as u32, (height * scale) as u32);
        window.set_position(place(mouse, size, monitor.work_area()))?;
        // After the move: another screen can have another scale.
        window.set_size(size)?;
    }
    Ok(())
}

fn close(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(LABEL) {
        let _ = window.destroy();
    }
}

fn height(groups: &[Vec<Entry>]) -> f64 {
    let rows: usize = groups.iter().map(Vec::len).sum();
    2.0 * PADDING + ROW * rows as f64 + LINE * groups.len().saturating_sub(1) as f64
}

/// Up and to the left of the mouse, but never over the taskbar or off the
/// screen: the taskbar can be on any side.
fn place(
    mouse: PhysicalPosition<f64>,
    size: PhysicalSize<u32>,
    free: &PhysicalRect<i32, u32>,
) -> PhysicalPosition<i32> {
    let fit = |mouse: f64, size: u32, start: i32, length: u32| {
        let last = start + length.saturating_sub(size) as i32;
        (mouse as i32 - size as i32).clamp(start, last)
    };
    let (at, area) = (free.position, free.size);
    PhysicalPosition::new(
        fit(mouse.x, size.width, at.x, area.width),
        fit(mouse.y, size.height, at.y, area.height),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_menu_stays_off_the_taskbar_and_on_the_screen() {
        let size = PhysicalSize::new(264, 200);
        let at = |x: f64, y: f64, free: (i32, i32, u32, u32)| {
            let free = PhysicalRect {
                position: PhysicalPosition::new(free.0, free.1),
                size: PhysicalSize::new(free.2, free.3),
            };
            let p = place(PhysicalPosition::new(x, y), size, &free);
            (p.x, p.y)
        };
        // Taskbar at the bottom, the top, the left; a second screen on the left.
        assert_eq!(at(1700.0, 1060.0, (0, 0, 1920, 1032)), (1436, 832));
        assert_eq!(at(1700.0, 20.0, (0, 48, 1920, 1032)), (1436, 48));
        assert_eq!(at(30.0, 1000.0, (60, 0, 1860, 1080)), (60, 800));
        assert_eq!(at(-100.0, 1060.0, (-1920, 0, 1920, 1032)), (-364, 832));
        // A screen lower than the menu.
        assert_eq!(at(500.0, 90.0, (0, 0, 800, 100)), (236, 0));
    }
}
