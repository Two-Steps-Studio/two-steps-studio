// The tray icon: left click shows or hides the window; the menu also starts
// installed games, opens the home page (the window has no reload button),
// checks for updates and quits. In the language of the site. On Windows the
// menu is ours (tray_menu.rs), elsewhere the system's: Linux does not tell
// about clicks on the icon.
use serde::Serialize;
use tauri::menu::{Menu, MenuBuilder, MenuItem, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Manager, Wry};

use crate::windows::{log_error, open_home, say, toggle_main_window};
use crate::{games, notify, updater};

/// Games in the menu, the ones installed or updated last.
const MAX_GAMES: usize = 5;
const GAME: &str = "game:";
const UPDATE: &str = "update";

struct Tray {
    #[cfg_attr(windows, allow(dead_code))]
    icon: TrayIcon,
    /// The updater changes its text, so it is the same one in every menu.
    update: MenuItem<Wry>,
}

/// One line of the menu.
#[derive(Serialize)]
pub(crate) struct Entry {
    id: String,
    label: String,
    enabled: bool,
}

pub(crate) fn setup(app: &mut App) -> tauri::Result<()> {
    let update = MenuItemBuilder::with_id(UPDATE, updater::idle_label()).build(app)?;
    updater::check_regularly(app.handle(), &update);

    let icon = TrayIconBuilder::new()
        // Not the default icon: that is the largest one, and scaled down to
        // the tray it is a blur.
        .icon(tauri::include_image!("icons/32x32.png"))
        .tooltip("Two Steps Studio")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| chosen(app, event.id().as_ref()))
        .on_tray_icon_event(|tray, event| match event {
            TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } => toggle_main_window(tray.app_handle()),
            #[cfg(windows)]
            TrayIconEvent::Click {
                button: MouseButton::Right,
                button_state: MouseButtonState::Up,
                position,
                ..
            } => crate::tray_menu::toggle(tray.app_handle(), position),
            _ => {}
        })
        .build(app)?;
    app.manage(Tray { icon, update });
    refresh(app.handle());
    Ok(())
}

/// The menu's lines, in groups with a line between them.
pub(crate) fn entries(app: &AppHandle) -> Vec<Vec<Entry>> {
    let entry = |id: &str, label: &str| Entry {
        id: id.into(),
        label: label.into(),
        enabled: true,
    };
    let play = say("Zagraj w", "Play");
    let games = games::installed(app).into_iter().take(MAX_GAMES);
    let games = games.map(|(id, name)| entry(&format!("{GAME}{id}"), &format!("{play} {name}")));
    let mut window = vec![
        entry("show", say("Pokaż / ukryj", "Show / hide")),
        entry("home", say("Strona główna", "Home page")),
    ];
    if let Some(tray) = app.try_state::<Tray>() {
        window.push(Entry {
            id: UPDATE.into(),
            label: tray.update.text().unwrap_or_default(),
            enabled: tray.update.is_enabled().unwrap_or(true),
        });
    }
    let quit = vec![entry("quit", say("Zamknij", "Quit"))];
    let mut groups = vec![games.collect(), window, quit];
    groups.retain(|group: &Vec<Entry>| !group.is_empty());
    groups
}

pub(crate) fn chosen(app: &AppHandle, id: &str) {
    match id {
        "show" => toggle_main_window(app),
        "home" => open_home(app),
        UPDATE => {
            if let Some(tray) = app.try_state::<Tray>() {
                updater::check(app, &tray.update, false);
            }
        }
        "quit" => app.exit(0),
        id => {
            if let Some(game) = id.strip_prefix(GAME) {
                start_game(app, game);
            }
        }
    }
}

/// The window came to the front: a good moment to notice an update.
pub(crate) fn window_in_front(app: &AppHandle) {
    if let Some(tray) = app.try_state::<Tray>() {
        updater::check_on_look(app, &tray.update);
    }
}

fn system_menu(app: &AppHandle, update: &MenuItem<Wry>) -> tauri::Result<Menu<Wry>> {
    let mut menu = MenuBuilder::new(app);
    for (i, group) in entries(app).into_iter().enumerate() {
        if i > 0 {
            menu = menu.separator();
        }
        for entry in group {
            menu = if entry.id == UPDATE {
                menu.item(update)
            } else {
                // One & would underline the next letter instead of showing.
                menu.text(entry.id, entry.label.replace('&', "&&"))
            };
        }
    }
    menu.build()
}

/// For when our own menu could not open: without one, nobody could quit.
#[cfg(windows)]
pub(crate) fn show_system_menu(app: &AppHandle) {
    let window = app.get_webview_window(crate::windows::MAIN);
    if let (Some(window), Some(tray)) = (window, app.try_state::<Tray>()) {
        let shown = system_menu(app, &tray.update).and_then(|menu| window.popup_menu(&menu));
        if let Err(err) = shown {
            log_error(app, &format!("system tray menu: {err}"));
        }
    }
}

/// After the language or the installed games have changed.
pub(crate) fn refresh(app: &AppHandle) {
    let Some(tray) = app.try_state::<Tray>() else {
        return; // The app is still starting.
    };
    // Disabled: it says what the updater is doing.
    if tray.update.is_enabled().unwrap_or(false) {
        let _ = tray.update.set_text(updater::idle_label());
    }
    // Ours is made anew each time it opens.
    #[cfg(not(windows))]
    {
        let shown = system_menu(app, &tray.update).and_then(|menu| tray.icon.set_menu(Some(menu)));
        if let Err(err) = shown {
            log_error(app, &format!("tray menu: {err}"));
        }
    }
}

fn start_game(app: &AppHandle, id: &str) {
    let (app, id) = (app.clone(), id.to_string());
    tauri::async_runtime::spawn(async move {
        if let Err(error) = games::launch(&app, &id).await {
            log_error(&app, &format!("game {id} did not start: {error}"));
            let title = say("Gra się nie uruchomiła", "The game did not start");
            notify::show(&app, title, &error, Some("/games/library"));
        }
    });
}
