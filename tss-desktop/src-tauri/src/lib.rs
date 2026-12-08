// Two Steps Studio desktop app (decision 11: the window loads the site
// online). Split across:
// - site.rs: the site URL and how tss:// links map onto it (tested);
// - windows.rs: the main window and which links stay in it;
// - tray.rs + updater.rs: tray menu and signed updates;
// - here: plugins and tss:// handling.
//
// The main window shows remote content and gets zero Tauri API access
// (capabilities/default.json). Before adding a plugin or command, check it
// gives that window nothing new to reach for.
mod site;
mod tray;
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
        // back hidden after quitting from the tray.
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::all()
                        & !tauri_plugin_window_state::StateFlags::VISIBLE,
                )
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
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
