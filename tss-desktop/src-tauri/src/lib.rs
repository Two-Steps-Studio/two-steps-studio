// Two Steps Studio desktop app (decision 11: the window loads the site
// online). Split across:
// - site.rs: the site URL and how tss:// links map onto it (tested);
// - windows.rs: the main window and which links stay in it;
// - titlebar.rs: the window's buttons on Windows, instead of a title bar;
// - tray.rs + tray_menu.rs + updater.rs: tray menu and signed updates;
// - messages.rs + native_feel.rs: updates, downloads and errors told by the
//   site's page or the start page, not by system windows or the browser;
// - games.rs: the game manager; plugins.rs + plugins_windows.rs: the audio
//   plugin manager;
// - settings.rs + notify.rs: start with Windows, what the X does, and
//   Windows notifications. These modules' commands are the only ones a page can call
//   (capabilities/: the site's own origin, nothing else);
// - here: plugins and tss:// handling.
//
// The main window shows remote content. Only https://twostepsstudio.gg
// pages get anything: the game and plugin commands, event listening and the
// window's buttons (capabilities/games.json, plugins.json, titlebar.json).
// Before adding a plugin or command, check what it would give a page.
mod games;
mod messages;
mod native_feel;
mod notify;
mod plugins;
#[cfg(windows)]
mod plugins_windows;
mod settings;
mod site;
#[cfg(windows)]
mod titlebar;
mod tray;
#[cfg(windows)]
mod tray_menu;
mod updater;
mod windows;

use tauri::AppHandle;
use tauri_plugin_deep_link::DeepLinkExt;

fn open_deep_link(app: &AppHandle, link: &str) {
    match site::deep_link_target(&site::site_url(), link) {
        Some(target) => windows::navigate(app, target),
        None => windows::show_main_window(app),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // First plugin (its docs): a second launch exits and lands here,
        // with the tss:// link in argv on Windows and Linux.
        .plugin(tauri_plugin_single_instance::init(
            |app, args, _cwd| match args.iter().find(|a| a.starts_with("tss://")) {
                Some(link) => open_deep_link(app, link),
                None => windows::show_main_window(app),
            },
        ))
        .plugin(tauri_plugin_deep_link::init())
        // Size and position only: restoring VISIBLE could bring the window
        // back hidden after quitting from the tray, and DECORATIONS saved by
        // an app up to 2.2.0 would bring the system title bar back.
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::all()
                        & !tauri_plugin_window_state::StateFlags::VISIBLE
                        & !tauri_plugin_window_state::StateFlags::DECORATIONS,
                )
                // The tray menu (tray_menu.rs) opens at the mouse.
                .with_denylist(&["tray-menu"])
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(games::GameState::default())
        .manage(plugins::PluginState::default())
        .invoke_handler(tauri::generate_handler![
            games::game_get_library,
            games::game_suggest_install_dir,
            games::game_choose_install_dir,
            games::game_sync_start,
            games::game_cancel_sync,
            games::game_launch,
            games::game_uninstall,
            games::game_open_folder,
            games::game_get_status,
            plugins::plugin_get_installed,
            plugins::plugin_install,
            plugins::plugin_uninstall,
            messages::app_message_take,
            messages::app_update_answer,
            settings::app_settings_get,
            settings::app_settings_set,
            notify::app_notify,
            #[cfg(windows)]
            titlebar::window_button,
            #[cfg(windows)]
            titlebar::maximize_button_area,
        ])
        .setup(|app| {
            windows::create_main_window(app.handle())?;
            tray::setup(app)?;
            // Installed builds register tss:// through the installer; dev
            // and AppImage runs register it here.
            #[cfg(any(windows, target_os = "linux"))]
            if let Err(err) = app.deep_link().register_all() {
                windows::log_error(app.handle(), &format!("tss:// registration failed: {err}"));
            }
            // A link that started the app, and links on macOS (no argv).
            let handle = app.handle().clone();
            if let Ok(Some(urls)) = app.deep_link().get_current() {
                if let Some(url) = urls.first() {
                    open_deep_link(&handle, url.as_str());
                }
            }
            app.deep_link().on_open_url(move |event| {
                if let Some(url) = event.urls().first() {
                    open_deep_link(&handle, url.as_str());
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the TSS desktop app");
}
