fn main() {
    // The commands of the game manager (src/games.rs), the plugin manager
    // (src/plugins.rs), the app's messages (src/messages.rs) and the window's
    // buttons (src/titlebar.rs). Listing them here generates their allow-<name>
    // permissions, which capabilities/*.json grant to the site's own origin only.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "game_get_library",
            "game_choose_install_dir",
            "game_sync_start",
            "game_cancel_sync",
            "game_launch",
            "game_uninstall",
            "game_get_status",
            "plugin_get_installed",
            "plugin_install",
            "plugin_uninstall",
            "app_message_take",
            "app_update_answer",
            "window_button",
            "maximize_button_area",
        ]),
    ))
    .expect("failed to run tauri-build");
}
