// The app has no title bar of its own on Windows: the site reaches the top of
// the window, and titlebar.js puts the window's buttons over its header. They
// are part of every page, so they follow its colours, light or dark.
//
// Moving, double click and the system menu on right click come from
// `app-region: drag` in titlebar.js and the site's header. Resizing comes from
// Tauri, the maximize button's Windows 11 snap layouts from `snap`.
use tauri::{WebviewWindow, WindowEvent};

pub(crate) const SCRIPT: &str = include_str!("titlebar.js");

/// For a window built without decorations and with SCRIPT.
pub(crate) fn set_up(window: &WebviewWindow) -> tauri::Result<()> {
    snap::install(window)?;
    let resized = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::Resized(_) = event {
            let maximized = resized.is_maximized().unwrap_or(false);
            tell_page(&resized, &format!("{{maximized:{maximized}}}"));
            update_system_menu(&resized, maximized);
        }
    });
    update_system_menu(window, window.is_maximized().unwrap_or(false));
    Ok(())
}

/// `state` is a JavaScript object, see __tssWindow in titlebar.js.
fn tell_page(window: &WebviewWindow, state: &str) {
    let _ = window.eval(format!("window.__tssWindow?.({state})"));
}

/// Windows greys out the menu's items by itself only for its own title bar.
fn update_system_menu(window: &WebviewWindow, maximized: bool) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnableMenuItem, GetSystemMenu, MF_ENABLED, MF_GRAYED, SC_MAXIMIZE, SC_MOVE, SC_RESTORE,
        SC_SIZE,
    };
    let Ok(hwnd) = window.hwnd() else { return };
    let menu = unsafe { GetSystemMenu(hwnd.0, 0) };
    for (item, enabled) in [
        (SC_RESTORE, maximized),
        (SC_MOVE, !maximized),
        (SC_SIZE, !maximized),
        (SC_MAXIMIZE, !maximized),
    ] {
        let state = if enabled { MF_ENABLED } else { MF_GRAYED };
        unsafe { EnableMenuItem(menu, item, state) };
    }
}

fn toggle_maximized(window: &WebviewWindow) {
    let _ = if window.is_maximized().unwrap_or(false) {
        window.unmaximize()
    } else {
        window.maximize()
    };
}

#[tauri::command]
pub(crate) fn window_button(window: WebviewWindow, button: String) {
    let _ = match button.as_str() {
        "minimize" => window.minimize(),
        // Hides to the tray (windows.rs).
        "close" => window.close(),
        "maximize" => {
            toggle_maximized(&window);
            Ok(())
        }
        _ => Ok(()),
    };
}

/// Where the page shows its maximize button, in physical pixels. Answers
/// whether the window is maximized, for a page that has just loaded.
#[tauri::command]
pub(crate) fn maximize_button_area(
    window: WebviewWindow,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
) -> bool {
    let _ = window.run_on_main_thread(move || snap::place(x, y, width, height));
    window.is_maximized().unwrap_or(false)
}

/// Windows 11 offers its window layouts only over something that calls itself
/// a maximize button, which a web page cannot do. So an invisible native
/// window lies over the page's button and passes the mouse on.
mod snap {
    use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering};
    use std::sync::OnceLock;

    use tauri::WebviewWindow;
    use windows_sys::w;
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        TrackMouseEvent, TME_LEAVE, TME_NONCLIENT, TRACKMOUSEEVENT,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, RegisterClassW, SetWindowPos, HTMAXBUTTON, HWND_TOP,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, WM_NCHITTEST, WM_NCLBUTTONDBLCLK,
        WM_NCLBUTTONDOWN, WM_NCLBUTTONUP, WM_NCMOUSELEAVE, WM_NCMOUSEMOVE, WNDCLASSW, WS_CHILD,
        WS_CLIPSIBLINGS, WS_VISIBLE,
    };

    /// The app has one window.
    static WINDOW: OnceLock<WebviewWindow> = OnceLock::new();
    static OVERLAY: AtomicIsize = AtomicIsize::new(0);
    static HOVERED: AtomicBool = AtomicBool::new(false);
    static PRESSED: AtomicBool = AtomicBool::new(false);

    pub(super) fn install(window: &WebviewWindow) -> tauri::Result<()> {
        let parent = window.hwnd()?;
        let _ = WINDOW.set(window.clone());
        let class = w!("TssMaximizeButton");
        // It never paints (no background), so the page's button shows through.
        let overlay = unsafe {
            let instance = GetModuleHandleW(std::ptr::null());
            RegisterClassW(&WNDCLASSW {
                lpfnWndProc: Some(on_message),
                hInstance: instance,
                lpszClassName: class,
                ..std::mem::zeroed()
            });
            CreateWindowExW(
                0,
                class,
                class,
                WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS,
                0,
                0,
                0,
                0,
                parent.0,
                std::ptr::null_mut(),
                instance,
                std::ptr::null(),
            )
        };
        // Without it the page's own button still works.
        if !overlay.is_null() {
            OVERLAY.store(overlay as isize, Ordering::Relaxed);
            // A new child window starts below the others, here the web view.
            let flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE;
            unsafe { SetWindowPos(overlay, HWND_TOP, 0, 0, 0, 0, flags) };
        }
        Ok(())
    }

    pub(super) fn place(x: i32, y: i32, width: i32, height: i32) {
        let overlay = OVERLAY.load(Ordering::Relaxed) as HWND;
        if !overlay.is_null() {
            unsafe {
                SetWindowPos(
                    overlay,
                    std::ptr::null_mut(),
                    x,
                    y,
                    width,
                    height,
                    SWP_NOZORDER | SWP_NOACTIVATE,
                );
            }
        }
    }

    fn show(hovered: bool, pressed: bool) {
        let changed = HOVERED.swap(hovered, Ordering::Relaxed) != hovered;
        let changed = PRESSED.swap(pressed, Ordering::Relaxed) != pressed || changed;
        if let (true, Some(window)) = (changed, WINDOW.get()) {
            let state = match (hovered, pressed) {
                (_, true) => "pressed",
                (true, _) => "hovered",
                _ => "",
            };
            super::tell_page(window, &format!("{{mouse:'{state}'}}"));
        }
    }

    unsafe extern "system" fn on_message(
        overlay: HWND,
        message: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        match message {
            WM_NCHITTEST => return HTMAXBUTTON as LRESULT,
            WM_NCMOUSEMOVE => {
                show(true, PRESSED.load(Ordering::Relaxed));
                let mut track = TRACKMOUSEEVENT {
                    cbSize: std::mem::size_of::<TRACKMOUSEEVENT>() as u32,
                    dwFlags: TME_LEAVE | TME_NONCLIENT,
                    hwndTrack: overlay,
                    dwHoverTime: 0,
                };
                TrackMouseEvent(&mut track);
            }
            WM_NCMOUSELEAVE => show(false, false),
            WM_NCLBUTTONDOWN | WM_NCLBUTTONDBLCLK => show(true, true),
            WM_NCLBUTTONUP => {
                let clicked = PRESSED.load(Ordering::Relaxed);
                show(true, false);
                if let (true, Some(window)) = (clicked, WINDOW.get()) {
                    super::toggle_maximized(window);
                }
            }
            _ => return DefWindowProcW(overlay, message, wparam, lparam),
        }
        0
    }
}
