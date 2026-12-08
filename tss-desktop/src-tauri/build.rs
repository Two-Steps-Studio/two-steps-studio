fn main() {
    // The game manager's commands (src/games.rs). Listing them here
    // generates their allow-<name> permissions, which
    // capabilities/games.json grants to the site's own origin only.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "game_get_library",
            "game_choose_install_dir",
            "game_sync_start",
            "game_cancel_sync",
            "game_launch",
            "game_uninstall",
            "game_get_status",
        ]),
    ))
    .expect("failed to run tauri-build");
}
