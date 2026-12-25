// Audio plugin manager: shows, installs, updates and removes the TSS audio
// plugins (VST3) on this computer. Windows only, like the plugins.
//
// It runs the same installers the site offers (Inno Setup, the tss-plugins
// repo), so a plugin installed by hand from the site is managed here too, and
// one installed here can be removed in Windows settings. Nothing is recorded
// by the app: Windows' own list of installed programs says what is there.
//
// The site's pages may call these commands (capabilities/plugins.json), so a
// page can only name a plugin. The app asks the site for that plugin's
// installer itself, checks its SHA-256, and Windows asks for permission
// before it runs. TSS plugins only: other plugins on the computer are never
// listed to a page.
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::sync::Mutex;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager, State};

use crate::games::{download, emit, http_client, FileEntry, SyncFile};
#[cfg(windows)]
use crate::plugins_windows as system;
use crate::site::site_url;
use crate::windows::log_error;

/// What is being done right now. One at a time: Windows shows one permission
/// prompt at a time as well.
#[derive(Default)]
pub(crate) struct PluginState {
    busy: Mutex<Option<Busy>>,
}

#[derive(Serialize, Clone, PartialEq, Debug)]
struct Busy {
    slug: String,
    /// "downloading", "installing" or "uninstalling".
    phase: &'static str,
    percent: u64,
}

/// A plugin its installer registered in Windows.
pub(crate) struct Registered {
    /// The installer's name for it, e.g. "CineView".
    pub(crate) name: String,
    pub(crate) version: String,
    pub(crate) uninstaller: PathBuf,
    pub(crate) app_dir: PathBuf,
}

/// Why an action failed: a code the site puts into words
/// (recordsPlugins.manage.errors), and the program in the way for "in-use".
#[derive(Debug, PartialEq)]
pub(crate) struct Failure {
    pub(crate) code: &'static str,
    pub(crate) detail: String,
}

impl Failure {
    pub(crate) fn new(code: &'static str, detail: impl ToString) -> Self {
        Failure {
            code,
            detail: detail.to_string(),
        }
    }
}

// --- Pure rules (tested below) -----------------------------------------

/// The site's slug and the installer's name of one plugin give the same key:
/// "warm-tape" and "WarmTape".
fn key(name: &str) -> String {
    name.chars()
        .filter(char::is_ascii_alphanumeric)
        .map(|c| c.to_ascii_lowercase())
        .collect()
}

/// "TwoStepsStudio.CineView_is1" -> "CineView": AppId in tss-plugins'
/// installer/plugin.iss, plus Inno Setup's own suffix.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn name_from_app_id(app_id: &str) -> Option<&str> {
    app_id
        .strip_prefix("TwoStepsStudio.")?
        .strip_suffix("_is1")
        .filter(|name| !name.is_empty())
}

/// GET /api/plugins on the site.
#[derive(Deserialize)]
struct Catalog {
    data: Vec<Listed>,
}

#[derive(Deserialize)]
struct Listed {
    slug: String,
    installer: Option<Installer>,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Installer {
    asset_id: u64,
    size: u64,
    sha256: String,
}

fn installer_of(catalog: Catalog, slug: &str) -> Option<Installer> {
    catalog
        .data
        .into_iter()
        .find(|p| p.slug == slug)?
        .installer
        .filter(|i| i.sha256.len() == 64 && i.sha256.bytes().all(|b| b.is_ascii_hexdigit()))
}

/// The `<name>.vst3` folder of this plugin among the names in the VST3 folder.
fn vst3_name(folder_names: impl Iterator<Item = String>, slug: &str) -> Option<String> {
    folder_names
        .filter_map(|n| n.strip_suffix(".vst3").map(str::to_string))
        .find(|n| key(n) == key(slug))
}

// --- This computer -------------------------------------------------------

/// There are no TSS plugins for other systems yet.
#[cfg(not(windows))]
mod system {
    use super::{Failure, Registered};
    use std::path::{Path, PathBuf};

    pub(crate) fn registered() -> Vec<Registered> {
        Vec::new()
    }
    pub(crate) fn vst3_dir() -> Option<PathBuf> {
        None
    }
    pub(crate) fn program_using(_: &[PathBuf]) -> Option<String> {
        None
    }
    pub(crate) fn install(_: &Path, _: &str, _: isize) -> Result<(), Failure> {
        Err(Failure::new("unavailable", ""))
    }
    pub(crate) fn uninstall(_: &Path, _: isize) -> Result<(), Failure> {
        Err(Failure::new("unavailable", ""))
    }
}

fn registered(slug: &str) -> Option<Registered> {
    system::registered()
        .into_iter()
        .find(|p| key(&p.name) == key(slug))
}

/// The plugin's name in the shared VST3 folder, however it got there.
fn in_vst3_dir(slug: &str) -> Option<(PathBuf, String)> {
    let dir = system::vst3_dir()?;
    let names = std::fs::read_dir(&dir)
        .ok()?
        .filter_map(|e| e.ok()?.file_name().into_string().ok());
    let name = vst3_name(names, slug)?;
    Some((dir, name))
}

/// Windows locks a plugin open in a DAW, so replacing or removing it would
/// stop half way. The installer could close the DAW, along with unsaved work,
/// so the person is asked to do it instead.
fn check_not_in_use(slug: &str) -> Result<(), Failure> {
    let mut files = Vec::new();
    if let Some((dir, name)) = in_vst3_dir(slug) {
        let file = format!("{name}.vst3");
        files.push(dir.join(&file).join("Contents/x86_64-win").join(&file));
        // A single-file .vst3, the older layout.
        files.push(dir.join(&file));
    }
    if let Some(p) = registered(slug) {
        files.push(p.app_dir.join(format!("{}.exe", p.name)));
    }
    files.retain(|f| f.is_file());
    match system::program_using(&files) {
        Some(program) => Err(Failure::new("in-use", program)),
        None => Ok(()),
    }
}

// --- Commands -----------------------------------------------------------

/// Which of `slugs`, the plugins the page shows, are on this computer.
/// `version` is null for one copied by hand from a zip.
#[tauri::command]
pub(crate) async fn plugin_get_installed(
    state: State<'_, PluginState>,
    slugs: Vec<String>,
) -> Result<Value, String> {
    let installed = tauri::async_runtime::spawn_blocking(move || {
        let registered = system::registered();
        slugs
            .into_iter()
            .filter_map(|slug| {
                let known = registered.iter().find(|p| key(&p.name) == key(&slug));
                match known {
                    Some(p) => Some(json!({ "slug": slug, "version": p.version })),
                    None => in_vst3_dir(&slug).map(|_| json!({ "slug": slug, "version": null })),
                }
            })
            .collect::<Vec<_>>()
    })
    .await
    .map_err(|e| e.to_string())?;
    let busy = state.busy.lock().unwrap().clone();
    Ok(json!({ "supported": cfg!(windows), "installed": installed, "busy": busy }))
}

/// Installs the plugin's newest version, over an older one if there is one.
#[tauri::command]
pub(crate) async fn plugin_install(app: AppHandle, slug: String) -> Value {
    run(&app, &slug, "downloading", install(&app, &slug)).await
}

#[tauri::command]
pub(crate) async fn plugin_uninstall(app: AppHandle, slug: String) -> Value {
    run(&app, &slug, "uninstalling", uninstall(&app, &slug)).await
}

/// Runs one action with the busy state around it. Every page of the site sees
/// it through "plugin-busy" (null once it is over), so leaving the page and
/// coming back does not lose track.
async fn run(
    app: &AppHandle,
    slug: &str,
    phase: &'static str,
    action: impl std::future::Future<Output = Result<(), Failure>>,
) -> Value {
    let started = Busy {
        slug: slug.into(),
        phase,
        percent: 0,
    };
    if !begin(&app.state::<PluginState>(), started.clone()) {
        return json!({ "success": false, "error": "busy" });
    }
    emit(app, "plugin-busy", json!(started));
    let result = action.await;
    *app.state::<PluginState>().busy.lock().unwrap() = None;
    emit(app, "plugin-busy", Value::Null);
    match result {
        Ok(()) => json!({ "success": true }),
        Err(Failure { code, detail }) => {
            log_error(app, &format!("plugin {slug}: {code} {detail}"));
            // Only the program's name is meant for the person.
            let program = (code == "in-use").then_some(detail);
            json!({ "success": false, "error": code, "program": program })
        }
    }
}

fn begin(state: &PluginState, busy: Busy) -> bool {
    let mut current = state.busy.lock().unwrap();
    if current.is_some() {
        return false;
    }
    *current = Some(busy);
    true
}

fn set_phase(app: &AppHandle, slug: &str, phase: &'static str, percent: u64) {
    let busy = Busy {
        slug: slug.into(),
        phase,
        percent,
    };
    let state = app.state::<PluginState>();
    let mut current = state.busy.lock().unwrap();
    if current.as_ref() != Some(&busy) {
        *current = Some(busy.clone());
        drop(current);
        emit(app, "plugin-busy", json!(busy));
    }
}

/// Runs blocking Windows calls off the async threads.
async fn blocking(
    work: impl FnOnce() -> Result<(), Failure> + Send + 'static,
) -> Result<(), Failure> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .unwrap_or_else(|e| Err(Failure::new("failed", e)))
}

/// The window the permission prompt belongs to; without one Windows may only
/// flash it on the taskbar.
fn window_handle(app: &AppHandle) -> isize {
    #[cfg(windows)]
    if let Some(window) = app.get_webview_window(crate::windows::MAIN) {
        return window.hwnd().map_or(0, |h| h.0 as isize);
    }
    let _ = app;
    0
}

async fn fetch_catalog(client: &reqwest::Client) -> Result<Catalog, Failure> {
    let url = site_url()
        .join("api/plugins")
        .map_err(|e| Failure::new("failed", e))?;
    let response = client
        .get(url)
        .timeout(Duration::from_secs(20))
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| Failure::new("offline", e))?;
    let body = response
        .bytes()
        .await
        .map_err(|e| Failure::new("offline", e))?;
    serde_json::from_slice(&body).map_err(|e| Failure::new("failed", e))
}

async fn install(app: &AppHandle, slug: &str) -> Result<(), Failure> {
    let client = http_client().map_err(|e| Failure::new("failed", e))?;
    let installer = installer_of(fetch_catalog(&client).await?, slug)
        .ok_or_else(|| Failure::new("unavailable", ""))?;
    // Before the download, so the person does not wait for it in vain.
    let owned = slug.to_string();
    blocking(move || check_not_in_use(&owned)).await?;

    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| Failure::new("failed", e))?;
    let setup = dir.join(format!("{}-setup.exe", key(slug)));
    let url = site_url()
        .join(&format!("api/plugins/download/{}", installer.asset_id))
        .map_err(|e| Failure::new("failed", e))?;
    let file = SyncFile {
        file: FileEntry {
            path: slug.into(),
            size: installer.size,
            sha256: installer.sha256.clone(),
        },
        signed_url: url.into(),
    };
    let never = AtomicBool::new(false);
    download(&client, &file, &setup, &never, |done| {
        let percent = (done * 100).checked_div(installer.size).unwrap_or(0);
        set_phase(app, slug, "downloading", percent.min(100));
    })
    .await
    .map_err(|(e, network)| Failure::new(if network { "offline" } else { "failed" }, e))?;

    set_phase(app, slug, "installing", 100);
    let (path, owned, window) = (setup.clone(), slug.to_string(), window_handle(app));
    let result = blocking(move || {
        check_not_in_use(&owned)?;
        system::install(&path, &installer.sha256, window)
    })
    .await;
    remove_quietly(&setup).await;
    result
}

async fn remove_quietly(path: &Path) {
    let _ = tokio::fs::remove_file(path).await;
}

async fn uninstall(app: &AppHandle, slug: &str) -> Result<(), Failure> {
    let (owned, window) = (slug.to_string(), window_handle(app));
    blocking(move || {
        let plugin = registered(&owned).ok_or_else(|| Failure::new("not-installed", ""))?;
        check_not_in_use(&owned)?;
        system::uninstall(&plugin.uninstaller, window)
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slugs_match_installer_names() {
        assert_eq!(key("cineview"), key("CineView"));
        assert_eq!(key("warm-tape"), key("Warm Tape"));
        assert_ne!(key("cineview"), key("CineView2"));
    }

    #[test]
    fn only_tss_installers_are_recognised() {
        assert_eq!(
            name_from_app_id("TwoStepsStudio.CineView_is1"),
            Some("CineView")
        );
        for other in [
            "CineView_is1",
            "TwoStepsStudio.CineView",
            "TwoStepsStudio._is1",
        ] {
            assert_eq!(name_from_app_id(other), None, "{other}");
        }
    }

    #[test]
    fn a_plugin_copied_by_hand_is_found_by_its_folder() {
        let names = || {
            ["Serum.vst3", "VoiceShift.vst3", "CineView.txt"]
                .map(String::from)
                .into_iter()
        };
        assert_eq!(vst3_name(names(), "voiceshift"), Some("VoiceShift".into()));
        assert_eq!(vst3_name(names(), "cineview"), None);
    }

    #[test]
    fn an_installer_needs_a_checksum() {
        let catalog = |sha: &str| -> Catalog {
            serde_json::from_value(json!({ "success": true, "data": [
                { "slug": "eq", "version": "1.0", "installer": null },
                { "slug": "cineview", "version": "1.3.0",
                  "installer": { "assetId": 7, "size": 10, "sha256": sha } },
            ]}))
            .unwrap()
        };
        let good = "a".repeat(64);
        assert_eq!(
            installer_of(catalog(&good), "cineview").unwrap().asset_id,
            7
        );
        assert!(installer_of(catalog("abc"), "cineview").is_none());
        assert!(installer_of(catalog(&good), "eq").is_none());
        assert!(installer_of(catalog(&good), "other").is_none());
    }

    #[test]
    fn one_action_at_a_time() {
        let state = PluginState::default();
        let busy = |slug: &str| Busy {
            slug: slug.into(),
            phase: "downloading",
            percent: 0,
        };
        assert!(begin(&state, busy("a")));
        assert!(!begin(&state, busy("b")));
        assert_eq!(state.busy.lock().unwrap().as_ref().unwrap().slug, "a");
    }
}
