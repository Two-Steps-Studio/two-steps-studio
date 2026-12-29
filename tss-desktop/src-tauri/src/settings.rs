// The person's choices about the app itself, shown in the site's settings
// (tss-website/src/components/settings/AppSettings.tsx) and kept in
// settings.json. "Start with Windows" is not in the file: Windows keeps it,
// so switching it off in Task Manager shows here too.
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use serde_json::json;
use tauri::{AppHandle, Manager};

/// On the command line when Windows starts the app: it goes to the tray.
pub(crate) const HIDDEN_ARG: &str = "--hidden";

/// false is what everybody starts with.
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub(crate) struct Settings {
    /// The window's X quits instead of hiding to the tray.
    pub(crate) close_quits: bool,
    pub(crate) notifications_off: bool,
    /// Set before an update, which starts the app again with the same
    /// arguments: the person was looking at the window.
    show_next_start: bool,
}

fn path(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().app_config_dir().ok()?.join("settings.json"))
}

pub(crate) fn read(app: &AppHandle) -> Settings {
    path(app)
        .and_then(|path| std::fs::read(path).ok())
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

fn change(app: &AppHandle, change: impl FnOnce(&mut Settings)) -> std::io::Result<()> {
    let path = path(app).ok_or(std::io::ErrorKind::NotFound)?;
    let mut settings = read(app);
    change(&mut settings);
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    std::fs::write(path, serde_json::to_vec_pretty(&settings)?)
}

pub(crate) fn show_next_start(app: &AppHandle) {
    let _ = change(app, |s| s.show_next_start = true);
}

/// Whether the app should start in the tray, without its window.
pub(crate) fn starts_hidden(app: &AppHandle) -> bool {
    let show = read(app).show_next_start;
    if show {
        let _ = change(app, |s| s.show_next_start = false);
    }
    !show && std::env::args().any(|arg| arg == HIDDEN_ARG)
}

/// null: not available on this system, so the page leaves the switch out.
#[tauri::command]
pub(crate) fn app_settings_get(app: AppHandle) -> serde_json::Value {
    let settings = read(&app);
    json!({
        "version": app.package_info().version.to_string(),
        "autostart": autostart::is_on(),
        "closeToTray": !settings.close_quits,
        "notifications": cfg!(windows).then_some(!settings.notifications_off),
    })
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Setting {
    Autostart,
    CloseToTray,
    Notifications,
}

#[tauri::command]
pub(crate) fn app_settings_set(app: AppHandle, setting: Setting, on: bool) -> Result<(), String> {
    match setting {
        Setting::Autostart => autostart::set(on),
        Setting::CloseToTray => change(&app, |s| s.close_quits = !on).map_err(|e| e.to_string()),
        Setting::Notifications => {
            change(&app, |s| s.notifications_off = !on).map_err(|e| e.to_string())
        }
    }
}

#[cfg(windows)]
mod autostart {
    use windows_registry::CURRENT_USER;

    const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
    /// Where Task Manager and Windows' settings note what they switched off.
    const APPROVED: &str =
        r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";
    /// The product name: the uninstaller removes the value of this name.
    const NAME: &str = "Two Steps Studio";

    pub(super) fn is_on() -> Option<bool> {
        let listed = CURRENT_USER
            .open(RUN)
            .is_ok_and(|key| key.get_string(NAME).is_ok());
        // An odd first byte means switched off.
        let blocked = CURRENT_USER
            .open(APPROVED)
            .and_then(|key| key.get_value(NAME))
            .is_ok_and(|value| value.first().is_some_and(|b| b % 2 == 1));
        Some(listed && !blocked)
    }

    pub(super) fn set(on: bool) -> Result<(), String> {
        let write = || -> windows_registry::Result<()> {
            let run = CURRENT_USER.create(RUN)?;
            if !on {
                return match run.get_string(NAME) {
                    Ok(_) => run.remove_value(NAME),
                    Err(_) => Ok(()),
                };
            }
            if let Ok(approved) = CURRENT_USER.options().read().write().open(APPROVED) {
                let _ = approved.remove_value(NAME);
            }
            let exe = std::env::current_exe().unwrap_or_default();
            run.set_string(NAME, format!("\"{}\" {}", exe.display(), super::HIDDEN_ARG))
        };
        write().map_err(|e| e.to_string())
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn autostart_switches_on_and_off() {
            set(true).unwrap();
            assert_eq!(is_on(), Some(true));
            let command = CURRENT_USER.open(RUN).unwrap().get_string(NAME).unwrap();
            assert!(command.ends_with("\" --hidden"), "{command}");

            // Switched off in Task Manager.
            let approved = CURRENT_USER.create(APPROVED).unwrap();
            approved
                .set_bytes(NAME, windows_registry::Type::Bytes, &[3, 0, 0, 0])
                .unwrap();
            assert_eq!(is_on(), Some(false));

            set(true).unwrap();
            assert_eq!(is_on(), Some(true));
            set(false).unwrap();
            assert_eq!(is_on(), Some(false));
            set(false).unwrap();
        }
    }
}

#[cfg(not(windows))]
mod autostart {
    pub(super) fn is_on() -> Option<bool> {
        None
    }

    pub(super) fn set(_: bool) -> Result<(), String> {
        Err("not available on this system".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_older_or_empty_file_keeps_the_defaults() {
        let settings: Settings = serde_json::from_str(r#"{ "closeQuits": true }"#).unwrap();
        assert!(settings.close_quits && !settings.notifications_off && !settings.show_next_start);
    }

    #[test]
    fn the_page_names_settings_as_it_reads_them() {
        for name in ["autostart", "closeToTray", "notifications"] {
            assert!(serde_json::from_value::<Setting>(json!(name)).is_ok());
        }
        assert!(serde_json::from_value::<Setting>(json!("showNextStart")).is_err());
    }
}
