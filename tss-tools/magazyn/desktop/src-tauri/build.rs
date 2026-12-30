fn main() {
    // Listing the commands makes their allow-<name> permissions, which
    // capabilities/magazyn.json grants to the library's address only.
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(&["prepare", "drag_out"])),
    )
    .expect("failed to run tauri-build");
}
