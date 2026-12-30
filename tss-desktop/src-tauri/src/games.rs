// Game manager: installs, updates, repairs, launches and removes games from
// TSS releases. A port of the Electron app's electron/game-manager.js with
// the same commands, payloads and events, so the site's useGameDownload
// hook works unchanged (src/lib/desktop-games.ts maps it onto these).
//
// The site's own origin may call these commands (capabilities/games.json),
// so they treat every argument as untrusted:
// - files go only into a folder the app suggested or the person picked in the
//   native dialog during this run (or a game already installed or started there);
// - every manifest path stays inside that folder;
// - bytes come only from the TSS storage host and must match their SHA-256;
// - only the executable recorded at install time is ever started, with no
//   arguments and no shell.
use std::collections::{HashMap, HashSet};
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tokio::io::AsyncWriteExt;
use url::Url;

use crate::notify::when_unseen;
use crate::windows::{say, MAIN};

#[derive(Default)]
pub(crate) struct GameState {
    syncing: Mutex<HashMap<String, Arc<AtomicBool>>>,
    /// Process ids; None while the game is starting.
    running: Mutex<HashMap<String, Option<u32>>>,
    /// Folders suggested, or picked in the dialog, during this run.
    picked: Mutex<HashSet<PathBuf>>,
    /// Serialises read-modify-write of game-library.json.
    library: tokio::sync::Mutex<()>,
}

impl GameState {
    /// Lists the game as starting, so that a second click cannot start it
    /// twice and an update cannot begin meanwhile.
    fn reserve_launch(&self, game_id: &str) -> Result<(), String> {
        let mut running = self.running.lock().unwrap();
        if running.contains_key(game_id) {
            return Err(say("Gra jest już uruchomiona", "The game is already running").into());
        }
        if self.syncing.lock().unwrap().contains_key(game_id) {
            return Err(say(
                "Trwa aktualizacja gry - poczekaj aż się zakończy",
                "The game is being updated - wait until it is done",
            )
            .into());
        }
        running.insert(game_id.to_string(), None);
        Ok(())
    }
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FileEntry {
    pub(crate) path: String,
    pub(crate) size: u64,
    pub(crate) sha256: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SyncFile {
    #[serde(flatten)]
    pub(crate) file: FileEntry,
    pub(crate) signed_url: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SyncPayload {
    game_id: String,
    release_id: String,
    version: String,
    platform: String,
    mode: String,
    install_dir: PathBuf,
    executable_path: String,
    files: Vec<SyncFile>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct LibraryEntry {
    game_id: String,
    release_id: String,
    version: String,
    platform: String,
    install_dir: PathBuf,
    executable_path: String,
    manifest: Vec<FileEntry>,
    installed_at: String,
    updated_at: String,
}

type Library = HashMap<String, LibraryEntry>;

// --- Pure rules (tested below) -----------------------------------------

/// Same rules as src/lib/game-manifest.ts's isSafeRelativePath.
pub(crate) fn is_safe_relative_path(p: &str) -> bool {
    !p.is_empty()
        && p.len() <= 1024
        && !p.contains('\0')
        && !p.contains('\\')
        && !p.starts_with('/')
        && !(p.len() >= 2 && p.as_bytes()[1] == b':')
        && p.split('/').all(|s| !s.is_empty() && s != "." && s != "..")
}

/// `rel` under `base`, or an error if it could leave it.
pub(crate) fn safe_join(base: &Path, rel: &str) -> Result<PathBuf, String> {
    if !is_safe_relative_path(rel) {
        return Err(format!(
            "{}: {rel}",
            say("Nieprawidłowa ścieżka", "Invalid path")
        ));
    }
    let joined = base.join(rel);
    if joined
        .components()
        .any(|c| matches!(c, Component::ParentDir))
        || !joined.starts_with(base)
    {
        return Err(format!(
            "{}: {rel}",
            say(
                "Ścieżka wychodzi poza folder gry",
                "A path leaves the game's folder"
            )
        ));
    }
    Ok(joined)
}

/// Downloads come only over https from the TSS storage hosts baked in at build
/// time (TSS_STORAGE_HOST, comma-separated, set by desktop-release.yml), or
/// any *.supabase.co in a build without it.
pub(crate) fn is_allowed_download(url: &str, storage_hosts: Option<&str>) -> bool {
    let Ok(url) = Url::parse(url) else {
        return false;
    };
    let Some(host) = url.host_str() else {
        return false;
    };
    url.scheme() == "https"
        && match storage_hosts {
            Some(allowed) => allowed.split(',').any(|a| a == host),
            None => host.ends_with(".supabase.co"),
        }
}

fn storage_host() -> Option<&'static str> {
    option_env!("TSS_STORAGE_HOST").filter(|h| !h.is_empty())
}

pub(crate) fn safe_folder_name(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| {
            if "\\/:*?\"<>|".contains(c) || c.is_control() {
                '_'
            } else {
                c
            }
        })
        .collect();
    let cleaned = cleaned.trim().trim_matches('.').trim();
    if cleaned.is_empty() {
        "Game".into()
    } else {
        cleaned.chars().take(100).collect()
    }
}

/// The game's folder in the picked one. Picking the game's own folder, to
/// continue an install, must not nest a second copy in it.
fn game_dir(picked: PathBuf, name: &str) -> PathBuf {
    if picked.file_name().is_some_and(|n| n == name) {
        picked
    } else {
        picked.join(name)
    }
}

/// Where a new game goes unless the person says otherwise: next to the game
/// installed last, else in Games in the home folder. Only a new folder there:
/// next to the games can be the person's own files, and a page names the folder.
fn suggested_dir(last_game: Option<&Path>, home: &Path, name: &str) -> PathBuf {
    last_game
        .and_then(Path::parent)
        .filter(|games| games.is_dir())
        .map(|games| games.join(name))
        .filter(|dir| !dir.exists())
        .unwrap_or_else(|| home.join("Games").join("Two Steps Studio").join(name))
}

/// UTC time as an ISO 8601 string, like JavaScript's toISOString().
pub(crate) fn iso_time(t: SystemTime) -> String {
    let d = t.duration_since(UNIX_EPOCH).unwrap_or_default();
    let secs = d.as_secs() as i64;
    let (days, rem) = (secs.div_euclid(86_400), secs.rem_euclid(86_400));
    // Howard Hinnant's civil_from_days.
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}.{:03}Z",
        rem / 3600,
        rem / 60 % 60,
        rem % 60,
        d.subsec_millis()
    )
}

// --- Library file -------------------------------------------------------

const INSTALLED: &str = "game-library.json";
/// Installs that were cancelled or cut off: what they brought waits next to
/// its place (partial_path), and the next attempt goes on from there.
const UNFINISHED: &str = "game-unfinished.json";

fn library_path(app: &AppHandle, file: &str) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join(file))
}

fn read_library(app: &AppHandle) -> Library {
    read_games(app, INSTALLED)
}

fn read_games(app: &AppHandle, file: &str) -> Library {
    library_path(app, file)
        .ok()
        .and_then(|p| std::fs::read(p).ok())
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

fn write_library(app: &AppHandle, library: &Library) -> Result<(), String> {
    write_games(app, INSTALLED, library)?;
    crate::tray::refresh(app);
    Ok(())
}

fn write_games(app: &AppHandle, file: &str, library: &Library) -> Result<(), String> {
    let path = library_path(app, file)?;
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let tmp = path.with_extension("json.tmp");
    let json = serde_json::to_vec_pretty(library).map_err(|e| e.to_string())?;
    // On disk before it replaces the old one: a power cut in between would
    // leave an empty library, and every game would look uninstalled.
    let write = || {
        let mut file = std::fs::File::create(&tmp)?;
        file.write_all(&json)?;
        file.sync_all()?;
        std::fs::rename(&tmp, &path)
    };
    write().map_err(|e| e.to_string())
}

/// The library keeps no titles, but the game's folder is named after it.
fn game_name(install_dir: &Path) -> String {
    let name = install_dir.file_name().unwrap_or_default();
    name.to_string_lossy().into_owned()
}

/// (id, name) of the installed games, the last installed or updated first.
pub(crate) fn installed(app: &AppHandle) -> Vec<(String, String)> {
    let mut games: Vec<_> = read_library(app).into_values().collect();
    games.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    let named = |g: LibraryEntry| (g.game_id, game_name(&g.install_dir));
    games.into_iter().map(named).collect()
}

pub(crate) fn is_downloading(app: &AppHandle) -> bool {
    !app.state::<GameState>().syncing.lock().unwrap().is_empty()
}

/// A file error in words a player can act on.
pub(crate) fn io_error(e: std::io::Error) -> String {
    use std::io::ErrorKind;
    // ERROR_SHARING_VIOLATION: another program has the file open.
    if cfg!(windows) && e.raw_os_error() == Some(32) {
        return say(
            "Plik gry jest używany przez inny program. Zamknij grę i spróbuj ponownie",
            "Another program is using a file of the game. Close the game and try again",
        )
        .into();
    }
    match e.kind() {
        ErrorKind::StorageFull => say("Brak miejsca na dysku", "The disk is full").into(),
        ErrorKind::PermissionDenied => say(
            "Brak uprawnień do zapisu w folderze gry. Wybierz inny folder albo zamknij grę",
            "No permission to write to the game's folder. Choose another folder or close the game",
        )
        .into(),
        _ => e.to_string(),
    }
}

/// Runs `fut` until it ends or the player cancels. A stalled connection
/// sends no chunks, so checking only between chunks would ignore Cancel.
async fn or_cancel<T>(cancel: &AtomicBool, fut: impl std::future::Future<Output = T>) -> Option<T> {
    tokio::pin!(fut);
    loop {
        if cancel.load(Ordering::Relaxed) {
            return None;
        }
        if let Ok(done) = tokio::time::timeout(Duration::from_millis(250), &mut fut).await {
            return Some(done);
        }
    }
}

/// Progress on the taskbar or dock icon, for a download left in the
/// background. None clears it.
pub(crate) fn show_taskbar_progress(app: &AppHandle, percent: Option<u64>) {
    use tauri::window::{ProgressBarState, ProgressBarStatus};
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.set_progress_bar(ProgressBarState {
            status: Some(match percent {
                Some(_) => ProgressBarStatus::Normal,
                None => ProgressBarStatus::None,
            }),
            progress: percent,
        });
    }
}

pub(crate) fn emit(app: &AppHandle, event: &str, payload: Value) {
    let _ = app.emit_to(MAIN, event, payload);
}

// --- Commands -----------------------------------------------------------
// A plain command runs on the main thread, and Windows can keep any file
// operation waiting: an antivirus reads a new game first, a sleeping disk has
// to start. The window would turn white and "not responding" for that long, so
// the commands that touch files are `async`: they run on other threads.

#[tauri::command(async)]
pub(crate) fn game_get_library(app: AppHandle) -> Value {
    json!({
        "success": true,
        "library": read_library(&app),
        "unfinished": read_games(&app, UNFINISHED),
    })
}

#[tauri::command(async)]
pub(crate) fn game_suggest_install_dir(
    app: AppHandle,
    state: State<'_, GameState>,
    folder_name: String,
) -> Result<PathBuf, String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    let library = read_library(&app);
    let last = library
        .values()
        .max_by(|a, b| a.updated_at.cmp(&b.updated_at));
    let last = last.map(|game| game.install_dir.as_path());
    let dir = suggested_dir(last, &home, &safe_folder_name(&folder_name));
    state.picked.lock().unwrap().insert(dir.clone());
    Ok(dir)
}

#[tauri::command]
pub(crate) async fn game_choose_install_dir(
    app: AppHandle,
    state: State<'_, GameState>,
    suggested_folder_name: Option<String>,
) -> Result<Value, String> {
    let picked = app
        .dialog()
        .file()
        .set_title(say("Wybierz folder na grę", "Choose a folder for the game"))
        .blocking_pick_folder();
    let Some(folder) = picked.and_then(|p| p.into_path().ok()) else {
        return Ok(json!({ "canceled": true }));
    };
    let dir = game_dir(
        folder,
        &safe_folder_name(suggested_folder_name.as_deref().unwrap_or("Game")),
    );
    state.picked.lock().unwrap().insert(dir.clone());
    Ok(json!({ "canceled": false, "path": dir }))
}

#[tauri::command(async)]
pub(crate) fn game_sync_start(
    app: AppHandle,
    state: State<'_, GameState>,
    payload: SyncPayload,
) -> Value {
    match start_sync(&app, &state, payload) {
        Ok(()) => json!({ "success": true }),
        Err(error) => json!({ "success": false, "error": error }),
    }
}

fn start_sync(app: &AppHandle, state: &GameState, payload: SyncPayload) -> Result<(), String> {
    if !matches!(payload.mode.as_str(), "install" | "update" | "repair") {
        return Err("Unknown sync mode".into());
    }
    let known_dir = [INSTALLED, UNFINISHED].iter().any(|file| {
        let games = read_games(app, file);
        let game = games.get(&payload.game_id);
        game.is_some_and(|e| e.install_dir == payload.install_dir)
    });
    if !known_dir && !state.picked.lock().unwrap().contains(&payload.install_dir) {
        return Err(say("Wybierz folder na grę", "Choose a folder for the game").into());
    }
    if !is_safe_relative_path(&payload.executable_path) {
        return Err(format!(
            "{}: {}",
            say("Nieprawidłowa ścieżka", "Invalid path"),
            payload.executable_path
        ));
    }
    let host = storage_host();
    for f in &payload.files {
        safe_join(&payload.install_dir, &f.file.path)?;
        if f.file.sha256.len() != 64 || !f.file.sha256.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err(format!("Invalid SHA-256: {}", f.file.path));
        }
        if !is_allowed_download(&f.signed_url, host) {
            return Err(format!("Not from the TSS storage: {}", f.file.path));
        }
    }
    let cancel = Arc::new(AtomicBool::new(false));
    {
        // Held until the sync is listed, so the game cannot start in between.
        let running = state.running.lock().unwrap();
        // Windows locks a running game's files, so the update would stop half way.
        if running.contains_key(&payload.game_id) {
            return Err(say(
                "Zamknij grę przed aktualizacją lub naprawą",
                "Close the game before you update or verify it",
            )
            .into());
        }
        let mut syncing = state.syncing.lock().unwrap();
        if syncing.contains_key(&payload.game_id) {
            let error = say(
                "Pobieranie tej gry już trwa",
                "This game is already downloading",
            );
            emit(
                app,
                "game-sync-error",
                json!({ "gameId": payload.game_id, "error": error }),
            );
            return Err(error.into());
        }
        syncing.insert(payload.game_id.clone(), cancel.clone());
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let game_id = payload.game_id.clone();
        let mode = payload.mode.clone();
        let version = payload.version.clone();
        let name = game_name(&payload.install_dir);
        let result = run_sync(&app, payload, &cancel).await;
        // Before the events: the page may launch the game as soon as it
        // hears "complete", and launch refuses while a sync is listed.
        app.state::<GameState>()
            .syncing
            .lock()
            .unwrap()
            .remove(&game_id);
        show_taskbar_progress(&app, None);
        match result {
            Ok(entry) => {
                let text = say("Gra jest gotowa. Miłej zabawy!", "Ready to play.");
                when_unseen(&app, &name, text, Some("/games/library"));
                emit(
                    &app,
                    "game-sync-complete",
                    json!({ "gameId": game_id, "mode": mode, "installedVersion": version }),
                );
                emit(
                    &app,
                    "game-library-updated",
                    json!({ "gameId": game_id, "entry": entry }),
                );
            }
            Err(_) if cancel.load(Ordering::Relaxed) => {
                emit(&app, "game-sync-cancelled", json!({ "gameId": game_id }))
            }
            Err(error) => {
                when_unseen(&app, &name, &error, Some("/games/library"));
                emit(
                    &app,
                    "game-sync-error",
                    json!({ "gameId": game_id, "error": error }),
                )
            }
        }
    });
    Ok(())
}

/// Whether `path` already holds this exact file. A different size answers
/// without reading it.
async fn is_up_to_date(path: &Path, f: &FileEntry) -> bool {
    let (path, size) = (path.to_path_buf(), f.size);
    let hash = tauri::async_runtime::spawn_blocking(move || {
        let mut file = std::fs::File::open(path).ok()?;
        if file.metadata().ok()?.len() != size {
            return None;
        }
        let (hasher, _) = hash_rest(&mut file).ok()?;
        Some(hex(&hasher.finalize()))
    });
    let hash = hash.await.ok().flatten();
    hash.is_some_and(|h| h.eq_ignore_ascii_case(&f.sha256))
}

/// The hash of everything left in `file`, and how many bytes that was.
pub(crate) fn hash_rest(file: &mut std::fs::File) -> std::io::Result<(Sha256, u64)> {
    let mut hasher = Sha256::new();
    let mut buf = vec![0; 64 * 1024];
    let mut total = 0;
    loop {
        match file.read(&mut buf) {
            Ok(0) => return Ok((hasher, total)),
            Ok(n) => {
                hasher.update(&buf[..n]);
                total += n as u64;
            }
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => {}
            Err(e) => return Err(e),
        }
    }
}

pub(crate) fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

struct Progress<'a> {
    app: &'a AppHandle,
    game_id: &'a str,
    name: String,
    file_count: usize,
    bytes_total: u64,
    bytes_done: u64,
    last: Instant,
    /// On the taskbar now. Each change is a call to the system from the main thread.
    percent: Option<u64>,
}

impl Progress<'_> {
    fn emit(&mut self, phase: &str, file: &str, index: usize, force: bool) {
        if !force && self.last.elapsed() < Duration::from_millis(200) {
            return;
        }
        self.last = Instant::now();
        let percent = (self.bytes_done * 100).checked_div(self.bytes_total);
        if percent != self.percent {
            self.percent = percent;
            show_taskbar_progress(self.app, percent.map(|p| p.min(100)));
        }
        emit(
            self.app,
            "game-sync-progress",
            json!({
                "gameId": self.game_id, "name": self.name, "phase": phase, "fileIndex": index + 1,
                "fileCount": self.file_count, "currentFile": file,
                "bytesDone": self.bytes_done, "bytesTotal": self.bytes_total,
            }),
        );
    }
}

async fn run_sync(
    app: &AppHandle,
    p: SyncPayload,
    cancel: &AtomicBool,
) -> Result<LibraryEntry, String> {
    let previous = read_library(app).get(&p.game_id).cloned();
    let now = iso_time(SystemTime::now());
    let entry = LibraryEntry {
        game_id: p.game_id.clone(),
        release_id: p.release_id.clone(),
        version: p.version.clone(),
        platform: p.platform.clone(),
        install_dir: p.install_dir.clone(),
        executable_path: p.executable_path.clone(),
        manifest: p.files.iter().map(|f| f.file.clone()).collect(),
        installed_at: previous
            .as_ref()
            .map_or_else(|| now.clone(), |e| e.installed_at.clone()),
        updated_at: now,
    };
    if previous.is_none() {
        change_unfinished(app, |games| {
            games.insert(entry.game_id.clone(), entry.clone());
        })
        .await?;
    }
    tokio::fs::create_dir_all(&p.install_dir)
        .await
        .map_err(io_error)?;
    let mut progress = Progress {
        app,
        game_id: &p.game_id,
        name: game_name(&p.install_dir),
        file_count: p.files.len(),
        bytes_total: p.files.iter().map(|f| f.file.size).sum(),
        bytes_done: 0,
        last: Instant::now() - Duration::from_secs(1),
        percent: None,
    };

    // Files that still have to come, and files that only have to be put in
    // place at the end.
    let (mut missing, mut arrived) = (Vec::new(), Vec::new());
    for (i, f) in p.files.iter().enumerate() {
        if cancel.load(Ordering::Relaxed) {
            return Err("cancelled".into());
        }
        let dest = safe_join(&p.install_dir, &f.file.path)?;
        // Installs check too: an install that was cancelled or cut off picks
        // up where it stopped instead of downloading everything again.
        if is_up_to_date(&dest, &f.file).await {
            progress.bytes_done += f.file.size;
        } else if is_up_to_date(&partial_path(&dest), &f.file).await {
            progress.bytes_done += f.file.size;
            arrived.push(dest);
        } else {
            missing.push((f, dest));
        }
        progress.emit("verifying", &f.file.path, i, false);
    }

    let missing_bytes = still_to_write(&missing);
    if let Some(free) = free_space(&p.install_dir).filter(|free| *free < missing_bytes) {
        // Rounded up: freeing exactly that much has to be enough.
        let short = (missing_bytes - free).div_ceil(100_000_000);
        return Err(say(
            "Za mało miejsca na dysku. Zwolnij jeszcze {},{} GB i spróbuj ponownie",
            "Not enough disk space. Free another {}.{} GB and try again",
        )
        .replacen("{}", &(short / 10).to_string(), 1)
        .replacen("{}", &(short % 10).to_string(), 1));
    }

    // Files already in place count as done: "120/200" on the page.
    let first = p.files.len() - missing.len();
    let progress = Mutex::new(progress);
    download_all(&http_client()?, &missing, cancel, |started, f, bytes| {
        let mut progress = progress.lock().unwrap();
        progress.bytes_done = progress.bytes_done.saturating_add_signed(bytes);
        progress.emit("downloading", &f.file.path, first + started, false);
    })
    .await?;
    // Only now, all at once: an update that is cancelled or cut off leaves the
    // installed version whole, so the game still starts.
    arrived.extend(missing.into_iter().map(|(_, dest)| dest));
    let mut progress = progress.into_inner().unwrap();
    progress.file_count = arrived.len();
    // An antivirus can make this last: the page says so instead of standing
    // at 99%.
    progress.emit("finalizing", "", 0, true);
    for (i, dest) in arrived.iter().enumerate() {
        put_in_place(dest).await?;
        progress.emit("finalizing", "", i, false);
    }

    #[cfg(unix)]
    make_executable(&safe_join(&p.install_dir, &p.executable_path)?).await?;

    // Update: drop files the new release no longer has. Repair never deletes.
    if p.mode == "update" {
        if let Some(prev) = &previous {
            let keep: HashSet<&str> = p.files.iter().map(|f| f.file.path.as_str()).collect();
            for old in prev
                .manifest
                .iter()
                .filter(|o| !keep.contains(o.path.as_str()))
            {
                if let Ok(path) = safe_join(&p.install_dir, &old.path) {
                    let _ = tokio::fs::remove_file(path).await;
                }
            }
        }
    }

    {
        let state = app.state::<GameState>();
        let _guard = state.library.lock().await;
        let mut library = read_library(app);
        library.insert(entry.game_id.clone(), entry.clone());
        write_library(app, &library)?;
    }
    // The game works: a leftover note about its install is not worth an error.
    let _ = change_unfinished(app, |games| {
        games.remove(&entry.game_id);
    })
    .await;
    Ok(entry)
}

async fn change_unfinished(
    app: &AppHandle,
    change: impl FnOnce(&mut Library),
) -> Result<(), String> {
    let state = app.state::<GameState>();
    let _guard = state.library.lock().await;
    let mut games = read_games(app, UNFINISHED);
    change(&mut games);
    write_games(app, UNFINISHED, &games)
}

/// Moves a downloaded file over the old one.
async fn put_in_place(dest: &Path) -> Result<(), String> {
    tokio::fs::rename(partial_path(dest), dest)
        .await
        .map_err(io_error)
}

/// How much the disk has to take: less what earlier attempts left. The files
/// they replace stay until everything has arrived.
fn still_to_write(files: &[(&SyncFile, PathBuf)]) -> u64 {
    let size = |path: &Path| std::fs::metadata(path).map_or(0, |m| m.len());
    files
        .iter()
        .map(|(f, dest)| f.file.size.saturating_sub(size(&partial_path(dest))))
        .sum()
}

#[cfg(windows)]
fn free_space(dir: &Path) -> Option<u64> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    let dir: Vec<u16> = dir.as_os_str().encode_wide().chain([0]).collect();
    let mut free = 0;
    let none = std::ptr::null_mut();
    let ok = unsafe { GetDiskFreeSpaceExW(dir.as_ptr(), &mut free, none, none) };
    (ok != 0).then_some(free)
}

/// Not known here: a full disk still stops the download with io_error's text.
#[cfg(not(windows))]
fn free_space(_: &Path) -> Option<u64> {
    None
}

/// Downloads carry no file mode, so on Linux and macOS the game could not start.
#[cfg(unix)]
async fn make_executable(path: &Path) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    let mut mode = tokio::fs::metadata(path)
        .await
        .map_err(io_error)?
        .permissions();
    mode.set_mode(mode.mode() | 0o755);
    tokio::fs::set_permissions(path, mode)
        .await
        .map_err(io_error)
}

pub(crate) fn http_client() -> Result<reqwest::Client, String> {
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        // Deprecated only for lacking post-quantum key exchange. The updater
        // plugin installs this same provider; aws-lc-rs would add a second one.
        #[allow(deprecated)]
        let provider = rustls::crypto::ring::default_provider();
        let _ = provider.install_default();
    }
    reqwest::Client::builder()
        .user_agent(concat!("TSSDesktop/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(20))
        // No data for this long counts as a lost connection and is retried.
        .read_timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())
}

/// (message, worth retrying). Drops reqwest's text: it holds the whole signed URL.
fn network_error(_: reqwest::Error) -> (String, bool) {
    (
        say(
            "Połączenie z serwerem zostało przerwane. Sprawdź internet i spróbuj ponownie",
            "The connection to the server was lost. Check the internet and try again",
        )
        .into(),
        true,
    )
}

/// Attempts in a row that bring nothing new. With the pauses between them a
/// lost connection has over a minute to come back.
const ATTEMPTS: u32 = 9;
const MAX_PAUSE: Duration = Duration::from_secs(15);

/// Full downloads of one file that may turn out damaged.
const DAMAGED: u32 = 3;

/// Downloads `files`, four at a time (in a game of many small files, waiting
/// for each answer takes longer than the bytes), and stops at the first that
/// fails. The files wait next to their places. `on_progress` gets how many
/// files were started before this one, the file, and its change in bytes.
async fn download_all(
    client: &reqwest::Client,
    files: &[(&SyncFile, PathBuf)],
    cancel: &AtomicBool,
    on_progress: impl Fn(usize, &SyncFile, i64),
) -> Result<(), String> {
    let next = AtomicUsize::new(0);
    let worker = || async {
        loop {
            let i = next.fetch_add(1, Ordering::Relaxed);
            let Some((f, dest)) = files.get(i) else {
                return Ok(());
            };
            let mut counted = 0;
            let on_bytes = |so_far: u64| {
                on_progress(i, f, so_far as i64 - counted);
                counted = so_far as i64;
            };
            download_beside(client, f, dest, cancel, on_bytes)
                .await
                .map_err(|(message, _)| message)?;
        }
    };
    tokio::try_join!(worker(), worker(), worker(), worker()).map(|_| ())
}

fn partial_path(dest: &Path) -> PathBuf {
    PathBuf::from(format!("{}.tmp", dest.display()))
}

/// What an earlier attempt left of a file: its hash so far and its length.
async fn partial(tmp: &Path, size: u64) -> (Sha256, u64) {
    let tmp = tmp.to_path_buf();
    let read = move || {
        let mut file = std::fs::File::open(tmp).ok()?;
        if file.metadata().ok()?.len() >= size {
            return None;
        }
        hash_rest(&mut file).ok()
    };
    tauri::async_runtime::spawn_blocking(read)
        .await
        .ok()
        .flatten()
        .unwrap_or_default()
}

/// One attempt at a file, hashed while it streams into `tmp`. It continues
/// what `tmp` already holds, so a game packed in one big file does not start
/// over after a lost connection. Err is (message, worth retrying).
async fn fetch(
    client: &reqwest::Client,
    f: &SyncFile,
    tmp: &Path,
    cancel: &AtomicBool,
    mut on_bytes: impl FnMut(u64),
) -> Result<(), (String, bool)> {
    let cancelled = || ("cancelled".to_string(), false);
    let (mut hasher, have) = partial(tmp, f.file.size).await;
    let mut request = client.get(&f.signed_url);
    if have > 0 {
        request = request.header(reqwest::header::RANGE, format!("bytes={have}-"));
    }
    let mut response = or_cancel(cancel, request.send())
        .await
        .ok_or_else(cancelled)?
        .map_err(network_error)?;
    let status = response.status();
    if !status.is_success() {
        let retry = status.as_u16() == 408 || status.as_u16() == 429 || status.is_server_error();
        return Err((
            format!(
                "{} (HTTP {})",
                say("Pobieranie nie powiodło się", "The download failed"),
                status.as_u16()
            ),
            retry,
        ));
    }
    // A server that ignores the range sends the whole file.
    let resumed = have > 0 && status == reqwest::StatusCode::PARTIAL_CONTENT;
    if resumed {
        on_bytes(have);
    } else {
        hasher = Sha256::new();
    }
    let mut out = tokio::fs::OpenOptions::new()
        .create(true)
        .write(true)
        .append(resumed)
        .truncate(!resumed)
        .open(tmp)
        .await
        .map_err(|e| (io_error(e), false))?;
    loop {
        let chunk = match or_cancel(cancel, response.chunk()).await {
            Some(Ok(Some(chunk))) => chunk,
            Some(Ok(None)) => break,
            stopped => {
                // Keep what arrived for the next attempt.
                let _ = out.flush().await;
                return Err(match stopped {
                    Some(Err(e)) => network_error(e),
                    _ => cancelled(),
                });
            }
        };
        hasher.update(&chunk);
        out.write_all(&chunk)
            .await
            .map_err(|e| (io_error(e), false))?;
        on_bytes(chunk.len() as u64);
    }
    out.flush().await.map_err(|e| (io_error(e), false))?;
    // Closing waits for the antivirus on Windows.
    let out = out.into_std().await;
    let _ = tauri::async_runtime::spawn_blocking(move || drop(out)).await;
    if !hex(&hasher.finalize()).eq_ignore_ascii_case(&f.file.sha256) {
        // Leftovers of another version or a damaged transfer: start over.
        let _ = tokio::fs::remove_file(tmp).await;
        return Err((
            format!(
                "{}: {}",
                say("Plik dotarł uszkodzony", "A file arrived damaged"),
                f.file.path
            ),
            true,
        ));
    }
    Ok(())
}

/// One file, all the way to `dest`. Err is (message, network fault).
pub(crate) async fn download(
    client: &reqwest::Client,
    f: &SyncFile,
    dest: &Path,
    cancel: &AtomicBool,
    on_progress: impl FnMut(u64),
) -> Result<(), (String, bool)> {
    download_beside(client, f, dest, cancel, on_progress).await?;
    put_in_place(dest).await.map_err(|e| (e, false))
}

/// One file into its partial_path, retried on network and 5xx errors for as long as attempts bring
/// it further. `on_progress` gets the bytes of this file so far, which go back
/// when an attempt has to start over. Err is (message, network fault).
async fn download_beside(
    client: &reqwest::Client,
    f: &SyncFile,
    dest: &Path,
    cancel: &AtomicBool,
    mut on_progress: impl FnMut(u64),
) -> Result<(), (String, bool)> {
    if let Some(dir) = dest.parent() {
        tokio::fs::create_dir_all(dir)
            .await
            .map_err(|e| (io_error(e), false))?;
    }
    let tmp = partial_path(dest);
    let mut attempt = 1;
    let mut furthest = 0;
    let mut damaged = 0;
    loop {
        let mut so_far = 0;
        let result = fetch(client, f, &tmp, cancel, |bytes| {
            so_far += bytes;
            on_progress(so_far);
        })
        .await;
        let Err((error, retry)) = result else {
            return Ok(());
        };
        if so_far >= f.file.size {
            damaged += 1;
        }
        if so_far > furthest {
            furthest = so_far;
            attempt = 1;
        }
        if !retry || attempt == ATTEMPTS || damaged == DAMAGED {
            return Err((error, retry));
        }
        let pause = tokio::time::sleep(pause_after(attempt));
        if or_cancel(cancel, pause).await.is_none() {
            return Err((error, retry));
        }
        attempt += 1;
    }
}

/// 0.5 s, 1 s, 2 s... up to MAX_PAUSE.
fn pause_after(attempt: u32) -> Duration {
    Duration::from_millis(500 << (attempt - 1).min(10)).min(MAX_PAUSE)
}

#[tauri::command]
pub(crate) fn game_cancel_sync(state: State<'_, GameState>, game_id: String) -> Value {
    let found = state
        .syncing
        .lock()
        .unwrap()
        .get(&game_id)
        .map(|c| c.store(true, Ordering::Relaxed));
    json!({ "success": found.is_some() })
}

#[tauri::command]
pub(crate) async fn game_launch(app: AppHandle, game_id: String) -> Value {
    match launch(&app, &game_id).await {
        Ok(pid) => json!({ "success": true, "pid": pid }),
        Err(error) => json!({ "success": false, "error": error }),
    }
}

/// Starting a program waits until the antivirus has read it: seconds for a
/// game that has just arrived.
pub(crate) async fn launch(app: &AppHandle, game_id: &str) -> Result<u32, String> {
    let (app, game_id) = (app.clone(), game_id.to_string());
    tauri::async_runtime::spawn_blocking(move || launch_and_wait(&app, &app.state(), &game_id))
        .await
        .map_err(|e| e.to_string())?
}

fn launch_and_wait(app: &AppHandle, state: &GameState, game_id: &str) -> Result<u32, String> {
    let entry = read_library(app).remove(game_id).ok_or(say(
        "Gra nie jest zainstalowana",
        "The game is not installed",
    ))?;
    state.reserve_launch(game_id)?;
    let started = game_command(&entry.install_dir, &entry.executable_path).and_then(|mut game| {
        game.spawn().map_err(|e| {
            let failed = say(
                "Nie udało się uruchomić gry",
                "The game could not be started",
            );
            format!("{failed}: {e}")
        })
    });
    let mut running = state.running.lock().unwrap();
    let mut child = match started {
        Ok(child) => child,
        Err(error) => {
            running.remove(game_id);
            return Err(error);
        }
    };
    let pid = child.id();
    running.insert(game_id.to_string(), Some(pid));
    drop(running);
    // Started from the tray, the page has to hear about it.
    emit(
        app,
        "game-process-start",
        json!({ "gameId": game_id, "pid": pid }),
    );
    let app = app.clone();
    let game_id = game_id.to_string();
    std::thread::spawn(move || {
        let status = child.wait();
        app.state::<GameState>()
            .running
            .lock()
            .unwrap()
            .remove(&game_id);
        let code = status.as_ref().ok().and_then(|s| s.code());
        emit(
            &app,
            "game-process-exit",
            json!({ "gameId": game_id, "code": code, "signal": null }),
        );
    });
    Ok(pid)
}

/// Checked again at launch: the library file or the folder could have been
/// changed since the install (a symlink pointing out, for one).
fn game_command(install_dir: &Path, executable: &str) -> Result<std::process::Command, String> {
    let exe = safe_join(install_dir, executable)?;
    let real = |p: &Path| {
        p.canonicalize().map_err(|e| {
            let missing = say(
                "Brakuje pliku gry. Kliknij Zweryfikuj na stronie gry",
                "A file of the game is missing. Use Verify on the game's page",
            );
            format!("{missing} ({e})")
        })
    };
    if !real(&exe)?.starts_with(real(install_dir)?) {
        return Err(say(
            "Plik gry wskazuje poza jej folder",
            "The game's file points outside its folder",
        )
        .into());
    }
    // Not the canonical paths: on Windows those start with \\?\, and many
    // games cannot open their files from such a working folder.
    let mut command = std::process::Command::new(&exe);
    command.current_dir(exe.parent().unwrap_or(install_dir));
    Ok(command)
}

/// Deletes only the files this app wrote, then folders left empty: a game
/// installed into a folder with other files never takes them along. The
/// executable goes first: Windows locks it while the game runs, so a refusal
/// leaves the game whole.
fn remove_game_files(
    install_dir: &Path,
    executable: &str,
    manifest: &[FileEntry],
) -> std::io::Result<()> {
    let rest = manifest.iter().map(|f| f.path.as_str());
    for rel in std::iter::once(executable).chain(rest) {
        let Ok(path) = safe_join(install_dir, rel) else {
            continue;
        };
        match std::fs::remove_file(&path) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(e),
            _ => {}
        }
        let _ = std::fs::remove_file(partial_path(&path));
        remove_empty_folders(install_dir, &path);
    }
    Ok(())
}

/// What an unfinished install brought. Files already in their places stay:
/// without the library's word they could be the person's own.
fn remove_partial_files(install_dir: &Path, manifest: &[FileEntry]) {
    for file in manifest {
        if let Ok(path) = safe_join(install_dir, &file.path) {
            let _ = std::fs::remove_file(partial_path(&path));
            remove_empty_folders(install_dir, &path);
        }
    }
}

/// From the file's folder up to the game's own.
fn remove_empty_folders(install_dir: &Path, file: &Path) {
    for dir in file.ancestors().skip(1) {
        if !dir.starts_with(install_dir) || std::fs::remove_dir(dir).is_err() {
            break;
        }
    }
}

#[tauri::command]
pub(crate) async fn game_uninstall(
    app: AppHandle,
    state: State<'_, GameState>,
    game_id: String,
) -> Result<Value, String> {
    if state.running.lock().unwrap().contains_key(&game_id) {
        return Ok(
            json!({ "success": false, "error": say("Zamknij grę przed odinstalowaniem", "Close the game before you uninstall it") }),
        );
    }
    if state.syncing.lock().unwrap().contains_key(&game_id) {
        return Ok(
            json!({ "success": false, "error": say("Poczekaj aż zakończy się pobieranie gry", "Wait until the download is done") }),
        );
    }
    let _guard = state.library.lock().await;
    let mut library = read_library(&app);
    let mut unfinished = read_games(&app, UNFINISHED);
    if let Some(entry) = unfinished
        .remove(&game_id)
        .filter(|_| !library.contains_key(&game_id))
    {
        remove_partial_files(&entry.install_dir, &entry.manifest);
        write_games(&app, UNFINISHED, &unfinished)?;
        emit(
            &app,
            "game-library-updated",
            json!({ "gameId": game_id, "entry": null }),
        );
        return Ok(json!({ "success": true }));
    }
    let Some(entry) = library.remove(&game_id) else {
        return Ok(
            json!({ "success": false, "error": say("Gra nie jest zainstalowana", "The game is not installed") }),
        );
    };
    let removed = tauri::async_runtime::spawn_blocking(move || {
        remove_game_files(&entry.install_dir, &entry.executable_path, &entry.manifest)
    })
    .await
    .map_err(|e| e.to_string())?;
    if removed.is_err() {
        // Still in the library, so it can be tried again.
        return Ok(
            json!({ "success": false, "error": say("Nie udało się usunąć plików gry. Zamknij grę i spróbuj ponownie", "The game's files could not be removed. Close the game and try again") }),
        );
    }
    write_library(&app, &library)?;
    emit(
        &app,
        "game-library-updated",
        json!({ "gameId": game_id, "entry": null }),
    );
    Ok(json!({ "success": true }))
}

/// Shows an installed game's folder in the file manager.
#[tauri::command(async)]
pub(crate) fn game_open_folder(app: AppHandle, game_id: String) -> Value {
    let dir = read_library(&app).remove(&game_id).map(|e| e.install_dir);
    // Only a folder: opening a file would run it.
    let opened = dir.is_some_and(|dir| dir.is_dir() && open::that_detached(dir).is_ok());
    json!({ "success": opened })
}

#[tauri::command]
pub(crate) fn game_get_status(state: State<'_, GameState>, game_id: String) -> Value {
    if let Some(Some(pid)) = state.running.lock().unwrap().get(&game_id) {
        return json!({ "status": "running", "pid": pid });
    }
    if state.syncing.lock().unwrap().contains_key(&game_id) {
        return json!({ "status": "syncing" });
    }
    json!({ "status": "idle" })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn relative_paths_match_the_site_rules() {
        for ok in ["game.exe", "data/level1.pak", "a b/c.txt"] {
            assert!(is_safe_relative_path(ok), "{ok}");
        }
        for bad in [
            "",
            "/etc/passwd",
            "../x",
            "a/../b",
            "a//b",
            "./a",
            "a\\b",
            "C:/x",
            "a\0b",
        ] {
            assert!(!is_safe_relative_path(bad), "{bad:?}");
        }
    }

    #[test]
    fn a_game_starts_once_and_not_during_its_update() {
        let state = GameState::default();
        assert!(state.reserve_launch("7").is_ok());
        assert!(state.reserve_launch("7").is_err());
        state
            .syncing
            .lock()
            .unwrap()
            .insert("8".into(), Default::default());
        assert!(state.reserve_launch("8").is_err());
        assert!(!state.running.lock().unwrap().contains_key("8"));
    }

    #[test]
    fn joins_stay_inside_the_install_folder() {
        let base = Path::new("/games/Pixel Courier");
        assert_eq!(safe_join(base, "bin/game").unwrap(), base.join("bin/game"));
        assert!(safe_join(base, "../other").is_err());
        assert!(safe_join(base, "/abs").is_err());
    }

    #[test]
    fn downloads_only_from_tss_storage() {
        let url = "https://abc.supabase.co/storage/v1/object/sign/games/x?token=1";
        assert!(is_allowed_download(url, None));
        assert!(is_allowed_download(url, Some("abc.supabase.co")));
        assert!(!is_allowed_download(url, Some("xyz.supabase.co")));
        let both = Some("abc.supabase.co,api.twostepsstudio.gg");
        assert!(is_allowed_download(url, both));
        assert!(is_allowed_download("https://api.twostepsstudio.gg/x", both));
        assert!(!is_allowed_download("https://twostepsstudio.gg/x", both));
        assert!(!is_allowed_download("http://abc.supabase.co/x", None));
        assert!(!is_allowed_download("https://evil.com/x", None));
        assert!(!is_allowed_download(
            "https://abc.supabase.co.evil.com/x",
            None
        ));
        assert!(!is_allowed_download("not a url", None));
    }

    #[test]
    fn folder_names_are_cleaned() {
        assert_eq!(safe_folder_name("Pixel: Courier?"), "Pixel_ Courier_");
        assert_eq!(safe_folder_name(".."), "Game");
        assert_eq!(safe_folder_name("a/../b"), "a_.._b");
        assert_eq!(safe_folder_name(""), "Game");
    }

    #[test]
    fn picking_the_games_own_folder_does_not_nest_it() {
        let own = PathBuf::from("/gry/Pixel Courier");
        assert_eq!(game_dir("/gry".into(), "Pixel Courier"), own);
        assert_eq!(game_dir(own.clone(), "Pixel Courier"), own);
    }

    /// Answers one request per item with it, and returns the requests.
    fn serve(answers: Vec<&'static str>) -> (String, std::thread::JoinHandle<Vec<String>>) {
        use std::io::{Read, Write};
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/f", server.local_addr().unwrap());
        let requests = std::thread::spawn(move || {
            let answer = |answer: &str| {
                let (mut socket, _) = server.accept().unwrap();
                let mut request = Vec::new();
                while !request.ends_with(b"\r\n\r\n") {
                    let mut byte = [0];
                    socket.read_exact(&mut byte).unwrap();
                    request.push(byte[0]);
                }
                socket.write_all(answer.as_bytes()).unwrap();
                String::from_utf8(request).unwrap().to_lowercase()
            };
            answers.into_iter().map(answer).collect()
        });
        (url, requests)
    }

    #[test]
    fn a_cut_off_file_continues_where_it_stopped() {
        let (signed_url, requests) = serve(vec![
            "HTTP/1.1 200 OK\r\ncontent-length: 10\r\nconnection: close\r\n\r\n0123",
            "HTTP/1.1 206 Partial Content\r\ncontent-length: 6\r\nconnection: close\r\n\r\n456789",
            // Ignores the range: the whole file again.
            "HTTP/1.1 200 OK\r\ncontent-length: 10\r\nconnection: close\r\n\r\n0123456789",
        ]);
        let file = SyncFile {
            file: FileEntry {
                path: "a.pak".into(),
                size: 10,
                sha256: hex(&Sha256::digest(b"0123456789")),
            },
            signed_url,
        };
        let tmp = std::env::temp_dir().join(format!("tss-resume-{}.tmp", std::process::id()));
        let _ = std::fs::remove_file(&tmp);
        let client = http_client().unwrap();
        let cancel = AtomicBool::new(false);
        let attempt = || {
            let mut counted = 0;
            let result =
                tauri::async_runtime::block_on(fetch(&client, &file, &tmp, &cancel, |n| {
                    counted += n
                }));
            (result, counted)
        };

        let (cut, _) = attempt();
        assert!(cut.unwrap_err().1, "worth retrying");
        assert_eq!(std::fs::read(&tmp).unwrap(), b"0123");
        assert_eq!(attempt(), (Ok(()), 10));
        assert_eq!(std::fs::read(&tmp).unwrap(), b"0123456789");

        std::fs::write(&tmp, "stale").unwrap();
        assert_eq!(attempt(), (Ok(()), 10));
        assert_eq!(std::fs::read(&tmp).unwrap(), b"0123456789");
        std::fs::remove_file(&tmp).unwrap();

        let requests = requests.join().unwrap();
        assert!(!requests[0].contains("range:"));
        assert!(requests[1].contains("range: bytes=4-"));
        assert!(requests[2].contains("range: bytes=5-"));
    }

    #[test]
    fn all_files_arrive_and_the_progress_adds_up() {
        let (url, requests) = serve(vec![
            "HTTP/1.1 200 OK\r\ncontent-length: 4\r\nconnection: close\r\n\r\nsame";
            6
        ]);
        let dir = std::env::temp_dir().join(format!("tss-all-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let files: Vec<SyncFile> = (0..6)
            .map(|i| SyncFile {
                file: FileEntry {
                    path: format!("data/{i}"),
                    size: 4,
                    sha256: hex(&Sha256::digest(b"same")),
                },
                signed_url: url.clone(),
            })
            .collect();
        let missing: Vec<_> = files
            .iter()
            .map(|f| (f, safe_join(&dir, &f.file.path).unwrap()))
            .collect();
        let done = Mutex::new(0);
        let cancel = AtomicBool::new(false);
        let client = http_client().unwrap();
        let all = download_all(&client, &missing, &cancel, |_, _, bytes| {
            *done.lock().unwrap() += bytes;
        });
        assert_eq!(tauri::async_runtime::block_on(all), Ok(()));
        assert_eq!(*done.lock().unwrap(), 24);
        // Nothing is in its place before everything has arrived.
        assert!(missing.iter().all(|(_, dest)| !dest.exists()));
        for (f, dest) in &missing {
            tauri::async_runtime::block_on(put_in_place(dest)).unwrap();
            assert!(tauri::async_runtime::block_on(is_up_to_date(dest, &f.file)));
        }
        requests.join().unwrap();
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn retries_outlast_a_minute_without_a_connection() {
        let total: Duration = (1..ATTEMPTS).map(pause_after).sum();
        assert!(total > Duration::from_secs(60), "{total:?}");
        assert_eq!(pause_after(1), Duration::from_millis(500));
        assert_eq!(pause_after(100), MAX_PAUSE);
    }

    #[test]
    fn cancel_stops_a_stalled_download() {
        let cancel = AtomicBool::new(false);
        std::thread::scope(|scope| {
            scope.spawn(|| {
                std::thread::sleep(Duration::from_millis(50));
                cancel.store(true, Ordering::Relaxed);
            });
            let stalled = or_cancel(&cancel, std::future::pending::<()>());
            assert_eq!(tauri::async_runtime::block_on(stalled), None);
        });
        let running = AtomicBool::new(false);
        let done = tauri::async_runtime::block_on(or_cancel(&running, async { 7 }));
        assert_eq!(done, Some(7));
    }

    #[cfg(unix)]
    #[test]
    fn an_installed_game_can_be_started() {
        use std::os::unix::fs::PermissionsExt;
        let path = std::env::temp_dir().join(format!("tss-exec-{}", std::process::id()));
        std::fs::write(&path, "x").unwrap();
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o644)).unwrap();
        tauri::async_runtime::block_on(make_executable(&path)).unwrap();
        let mode = std::fs::metadata(&path).unwrap().permissions().mode();
        std::fs::remove_file(&path).unwrap();
        assert_eq!(mode & 0o777, 0o755);
    }

    fn installed(name: &str) -> (PathBuf, Vec<FileEntry>) {
        let root = std::env::temp_dir().join(format!("tss-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(root.join("bin/data")).unwrap();
        let files = ["bin/game.exe", "bin/data/a.pak"];
        let manifest = files.map(|path| {
            std::fs::write(root.join(path), "x").unwrap();
            FileEntry {
                path: path.into(),
                size: 1,
                sha256: String::new(),
            }
        });
        (root, manifest.into())
    }

    #[test]
    fn a_game_starts_in_its_own_folder_by_a_plain_path() {
        let (root, _) = installed("launch");
        let command = game_command(&root, "bin/game.exe").unwrap();
        assert_eq!(command.get_current_dir(), Some(root.join("bin").as_path()));
        assert_eq!(command.get_program(), root.join("bin/game.exe"));
        assert!(game_command(&root, "bin/missing.exe").is_err());
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn uninstall_keeps_files_the_game_did_not_bring() {
        let (root, manifest) = installed("uninstall");
        std::fs::write(root.join("bin/save.dat"), "mine").unwrap();
        remove_game_files(&root, "bin/game.exe", &manifest).unwrap();
        assert!(!root.join("bin/game.exe").exists());
        assert!(!root.join("bin/data").exists());
        assert!(root.join("bin/save.dat").exists());
        // Again after a half-finished uninstall: missing files are fine.
        std::fs::remove_file(root.join("bin/save.dat")).unwrap();
        std::fs::write(root.join("bin/game.exe"), "x").unwrap();
        remove_game_files(&root, "bin/game.exe", &manifest).unwrap();
        assert!(!root.exists());
    }

    #[test]
    fn dropping_an_unfinished_install_takes_only_what_it_brought() {
        let (root, manifest) = installed("unfinished");
        std::fs::write(root.join("bin/data/a.pak.tmp"), "x").unwrap();
        remove_partial_files(&root, &manifest);
        assert!(!root.join("bin/data/a.pak.tmp").exists());
        assert!(root.join("bin/data/a.pak").exists());
        std::fs::remove_file(root.join("bin/game.exe")).unwrap();
        std::fs::rename(root.join("bin/data/a.pak"), root.join("bin/data/a.pak.tmp")).unwrap();
        remove_partial_files(&root, &manifest);
        assert!(!root.exists());
        std::fs::remove_dir_all(&root).ok();
    }

    /// Windows keeps the .exe of a running game locked.
    #[test]
    fn uninstall_stops_at_a_locked_executable() {
        let (root, manifest) = installed("locked");
        // A folder in its place cannot be removed as a file on any system.
        std::fs::remove_file(root.join("bin/game.exe")).unwrap();
        std::fs::create_dir(root.join("bin/game.exe")).unwrap();
        assert!(remove_game_files(&root, "bin/game.exe", &manifest).is_err());
        assert!(root.join("bin/data/a.pak").exists());
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn only_what_the_disk_lacks_counts_as_missing() {
        let (root, _) = installed("space");
        std::fs::write(root.join("new.pak.tmp"), "1234").unwrap();
        let file = |path: &str, size| SyncFile {
            file: FileEntry {
                path: path.into(),
                size,
                sha256: String::new(),
            },
            signed_url: String::new(),
        };
        let (started, bigger, smaller) = (
            file("new.pak", 10),
            file("bin/game.exe", 5),
            file("bin/data/a.pak", 0),
        );
        let files = [&started, &bigger, &smaller].map(|f| (f, root.join(&f.file.path)));
        assert_eq!(still_to_write(&files), 6 + 5);
        assert_eq!(free_space(&root).is_some_and(|b| b > 0), cfg!(windows));
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn a_new_game_is_suggested_next_to_the_last_one() {
        let (root, _) = installed("suggest");
        let home = root.join("home");
        let default = home.join("Games").join("Two Steps Studio");
        let last = root.join("bin");
        assert_eq!(suggested_dir(None, &home, "Duszki"), default.join("Duszki"));
        assert_eq!(
            suggested_dir(Some(&last), &home, "Duszki"),
            root.join("Duszki")
        );
        // Not into a folder that is already there, nor on a disk that is gone.
        assert_eq!(
            suggested_dir(Some(&last), &home, "bin"),
            default.join("bin")
        );
        let gone = root.join("gone").join("game");
        assert_eq!(
            suggested_dir(Some(&gone), &home, "Duszki"),
            default.join("Duszki")
        );
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn a_full_disk_is_named() {
        let full = std::io::Error::from(std::io::ErrorKind::StorageFull);
        assert_eq!(io_error(full), "Brak miejsca na dysku");
    }

    #[test]
    fn iso_time_matches_javascript() {
        let t = UNIX_EPOCH + Duration::from_millis(1_765_190_400_123);
        assert_eq!(iso_time(t), "2025-12-08T10:40:00.123Z");
        assert_eq!(iso_time(UNIX_EPOCH), "1970-01-01T00:00:00.000Z");
    }
}
