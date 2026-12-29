// The tray icon: left click shows or hides the window; the menu also starts
// installed games, opens the home page (the window has no reload button),
// checks for updates and quits. In the language of the site.
use tauri::menu::{Menu, MenuBuilder, MenuItem, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Manager, Wry};

use crate::windows::{log_error, open_home, say, toggle_main_window};
use crate::{games, notify, updater};

/// Games in the menu, the ones installed or updated last.
const MAX_GAMES: usize = 5;
const GAME: &str = "game:";

struct Tray {
    icon: TrayIcon,
    /// The updater changes its text, so it is the same one in every menu.
    update: MenuItem<Wry>,
}

pub(crate) fn setup(app: &mut App) -> tauri::Result<()> {
    let update =
        MenuItemBuilder::with_id("update", updater::idle_label(app.handle())).build(app)?;
    updater::check_regularly(app.handle(), &update);

    let check = update.clone();
    let icon = TrayIconBuilder::new()
        // Not the default icon: that is the largest one, and scaled down to
        // the tray it is a blur.
        .icon(tauri::include_image!("icons/32x32.png"))
        .tooltip("Two Steps Studio")
        .menu(&menu(app.handle(), &update)?)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "show" => toggle_main_window(app),
            "home" => open_home(app),
            "update" => updater::check(app, &check, false),
            "quit" => app.exit(0),
            id => {
                if let Some(game) = id.strip_prefix(GAME) {
                    start_game(app, game);
                }
            }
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
    app.manage(Tray { icon, update });
    Ok(())
}

fn menu(app: &AppHandle, update: &MenuItem<Wry>) -> tauri::Result<Menu<Wry>> {
    let mut menu = MenuBuilder::new(app);
    let games = games::installed(app);
    for (id, name) in games.iter().take(MAX_GAMES) {
        let play = say(app, "Zagraj w", "Play");
        // One & would underline the next letter instead of showing.
        let label = format!("{play} {}", name.replace('&', "&&"));
        menu = menu.text(format!("{GAME}{id}"), label);
    }
    if !games.is_empty() {
        menu = menu.separator();
    }
    menu.text("show", say(app, "Pokaż / ukryj", "Show / hide"))
        .text("home", say(app, "Strona główna", "Home page"))
        .item(update)
        .separator()
        .text("quit", say(app, "Zamknij", "Quit"))
        .build()
}

/// After the language or the installed games have changed.
pub(crate) fn refresh(app: &AppHandle) {
    let Some(tray) = app.try_state::<Tray>() else {
        return; // The app is still starting.
    };
    // Disabled: it says what the updater is doing.
    if tray.update.is_enabled().unwrap_or(false) {
        let _ = tray.update.set_text(updater::idle_label(app));
    }
    let shown = menu(app, &tray.update).and_then(|menu| tray.icon.set_menu(Some(menu)));
    if let Err(err) = shown {
        log_error(app, &format!("tray menu: {err}"));
    }
}

fn start_game(app: &AppHandle, id: &str) {
    if let Err(error) = games::launch(app, &app.state(), id) {
        log_error(app, &format!("game {id} did not start: {error}"));
        let title = say(app, "Gra się nie uruchomiła", "The game did not start");
        notify::show(app, title, &error, Some("/games/library"));
    }
}
