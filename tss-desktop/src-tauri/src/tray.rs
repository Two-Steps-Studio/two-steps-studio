// The tray icon: left click shows or hides the window; the menu also opens
// the home page (the window has no reload button), checks for updates and
// quits (the window's X only hides it).
use tauri::menu::{MenuBuilder, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::App;

use crate::updater;
use crate::windows::{open_home, toggle_main_window};

pub(crate) fn setup(app: &mut App) -> tauri::Result<()> {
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

    updater::check_regularly(app.handle(), &update);

    TrayIconBuilder::new()
        // Not the default icon: that is the largest one, and scaled down to
        // the tray it is a blur.
        .icon(tauri::include_image!("icons/32x32.png"))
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
