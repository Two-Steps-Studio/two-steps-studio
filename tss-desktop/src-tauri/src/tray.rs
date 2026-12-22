// The tray icon: left click shows or hides the window; the menu also opens
// the home page (the window has no reload button), checks for updates and
// quits (the window's X only hides it).
use tauri::menu::{MenuBuilder, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::App;

use crate::updater;
use crate::windows::{log_error, open_home, toggle_main_window};

pub(crate) fn setup(app: &mut App) -> tauri::Result<()> {
    let Some(icon) = app.default_window_icon().cloned() else {
        log_error(
            app.handle(),
            "tray skipped: no window icon in tauri.conf.json",
        );
        return Ok(());
    };
    let show = MenuItemBuilder::with_id("show", "Pokaż / ukryj").build(app)?;
    let home = MenuItemBuilder::with_id("home", "Strona główna").build(app)?;
    let update = MenuItemBuilder::with_id("update", updater::IDLE_LABEL).build(app)?;
    let quit = MenuItemBuilder::with_id("quit", "Zamknij").build(app)?;
    let menu = MenuBuilder::new(app)
        .item(&show)
        .item(&home)
        .item(&update)
        .separator()
        .item(&quit)
        .build()?;

    // Quiet check at start: only an available update shows a dialog.
    updater::check(app.handle(), &update, true);

    TrayIconBuilder::new()
        .icon(icon)
        .tooltip("Two Steps Studio")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "show" => toggle_main_window(app),
            "home" => open_home(app),
            "update" => updater::check(app, &update, false),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_main_window(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}
