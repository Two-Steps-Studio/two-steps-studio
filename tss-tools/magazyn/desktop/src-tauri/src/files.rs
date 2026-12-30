// Dragging assets out of the window. Unity, FL Studio or Blender want a file
// on the disk, so it is fetched into the app's cache first: when an asset is
// opened (prepare), or at the latest when the drag starts (drag_out).
//
// Every argument comes from the page and is checked: an id is a UUID, a name
// is made safe for Windows, and files come only from the library's address.
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State, WebviewWindow};
use tokio::io::AsyncWriteExt;

use crate::LIBRARY;

const MAX_FILES: usize = 500;
/// Larger files wait for a real drag.
const PREPARE_UP_TO: u64 = 200 * 1024 * 1024;
const KEEP: Duration = Duration::from_secs(14 * 24 * 3600);

#[derive(Deserialize, Clone)]
pub struct Wanted {
    id: String,
    name: String,
    size: u64,
}

/// What went wrong, in both languages; the page shows its own.
#[derive(Serialize, Debug)]
pub struct Problem {
    pl: String,
    en: String,
}

fn problem(pl: impl Into<String>, en: impl Into<String>) -> Problem {
    Problem {
        pl: pl.into(),
        en: en.into(),
    }
}

/// An error of the system, which has only its own words.
fn system(error: impl std::fmt::Display) -> Problem {
    problem(error.to_string(), error.to_string())
}

/// One lock per file, so prepare and drag_out never fetch the same one twice.
#[derive(Default)]
pub struct Cache(Mutex<HashMap<String, Arc<tokio::sync::Mutex<()>>>>);

fn is_id(id: &str) -> bool {
    id.len() == 36 && id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')
}

/// A name Windows accepts, never a path.
fn safe_name(name: &str) -> String {
    let clean: String = name
        .chars()
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    let clean = clean.trim_matches(|c| c == ' ' || c == '.');
    let stem = clean.split('.').next().unwrap_or("").trim_end();
    let upper = stem.to_ascii_uppercase();
    let device = matches!(upper.as_str(), "" | "CON" | "PRN" | "AUX" | "NUL")
        || (upper.len() == 4
            && (upper.starts_with("COM") || upper.starts_with("LPT"))
            && upper.ends_with(|c: char| c.is_ascii_digit()));
    if device {
        format!("_{clean}")
    } else {
        clean.to_string()
    }
}

fn folder(app: &AppHandle) -> Result<PathBuf, Problem> {
    let cache = app.path().app_cache_dir().map_err(system)?;
    Ok(cache.join("files"))
}

async fn fetch(window: &WebviewWindow, cache: &Cache, file: &Wanted) -> Result<PathBuf, Problem> {
    if !is_id(&file.id) {
        return Err(problem("Niepoprawny plik.", "Invalid file."));
    }
    let dir = folder(window.app_handle())?.join(&file.id);
    let path = dir.join(safe_name(&file.name));
    let lock = cache
        .0
        .lock()
        .unwrap()
        .entry(file.id.clone())
        .or_default()
        .clone();
    let _alone = lock.lock().await;
    // A stored file never changes, so the right size means the right file.
    if tokio::fs::metadata(&path)
        .await
        .is_ok_and(|m| m.len() == file.size)
    {
        return Ok(path);
    }
    tokio::fs::create_dir_all(&dir).await.map_err(disk)?;
    download(window, file, &path).await?;
    Ok(path)
}

fn disk(error: std::io::Error) -> Problem {
    problem(
        format!("Nie udało się zapisać pliku na dysku: {error}"),
        format!("Could not save the file to the disk: {error}"),
    )
}

async fn download(window: &WebviewWindow, file: &Wanted, path: &Path) -> Result<(), Problem> {
    let failed = |e: reqwest::Error| {
        let e = e.without_url();
        problem(
            format!("Nie udało się pobrać pliku: {e}"),
            format!("Could not download the file: {e}"),
        )
    };
    let address = url::Url::parse(LIBRARY).expect("a valid address");
    // The window's own sign-in.
    let cookies = window
        .cookies_for_url(address)
        .map_err(system)?
        .iter()
        .map(|c| format!("{}={}", c.name(), c.value()))
        .collect::<Vec<_>>()
        .join("; ");
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(30))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(failed)?;
    let mut answer = client
        .get(format!("{LIBRARY}/files/{}?download", file.id))
        .header("cookie", cookies)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(failed)?;
    let part = path.with_file_name("download.part");
    let mut out = tokio::fs::File::create(&part).await.map_err(disk)?;
    let mut size = 0;
    while let Some(chunk) = answer.chunk().await.map_err(failed)? {
        size += chunk.len() as u64;
        out.write_all(&chunk).await.map_err(disk)?;
    }
    out.flush().await.map_err(disk)?;
    drop(out);
    if size != file.size {
        return Err(problem(
            "Plik nie doszedł w całości.",
            "The file did not arrive whole.",
        ));
    }
    tokio::fs::rename(&part, path).await.map_err(disk)
}

#[tauri::command]
pub async fn prepare(
    window: WebviewWindow,
    cache: State<'_, Cache>,
    files: Vec<Wanted>,
) -> Result<(), Problem> {
    for file in files
        .iter()
        .take(MAX_FILES)
        .filter(|f| f.size <= PREPARE_UP_TO)
    {
        fetch(&window, &cache, file).await?;
    }
    Ok(())
}

#[tauri::command]
pub async fn drag_out(
    window: WebviewWindow,
    cache: State<'_, Cache>,
    files: Vec<Wanted>,
) -> Result<(), Problem> {
    if files.is_empty() || files.len() > MAX_FILES {
        return Err(problem(
            "Zaznacz od 1 do 500 plików.",
            "Select from 1 to 500 files.",
        ));
    }
    let mut paths = Vec::with_capacity(files.len());
    for file in &files {
        paths.push(fetch(&window, &cache, file).await?);
    }
    let (done, result) = tokio::sync::oneshot::channel();
    let source = window.clone();
    window
        .run_on_main_thread(move || {
            let _ = done.send(start_drag(&source, paths));
        })
        .map_err(system)?;
    result.await.map_err(system)?
}

/// Returns when the files are dropped (on Windows).
fn start_drag(window: &WebviewWindow, paths: Vec<PathBuf>) -> Result<(), Problem> {
    // With the button already up, Windows would drop the files at once,
    // wherever the pointer happens to be.
    if !button_is_down() {
        return Err(problem(
            "Plik jest już pobrany. Przeciągnij jeszcze raz.",
            "The file is ready now. Drag it once more.",
        ));
    }
    #[cfg(target_os = "linux")]
    let handle = window.gtk_window().map_err(system)?;
    #[cfg(not(target_os = "linux"))]
    let handle = window.clone();
    drag::start_drag(
        &handle,
        drag::DragItem::Files(paths),
        drag::Image::Raw(include_bytes!("../icons/32x32.png").to_vec()),
        |_, _| {},
        drag::Options::default(),
    )
    .map_err(system)
}

#[cfg(windows)]
fn button_is_down() -> bool {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, VK_LBUTTON, VK_RBUTTON,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_SWAPBUTTON};
    // It reports the physical button, also for people who swapped them.
    unsafe {
        let main = if GetSystemMetrics(SM_SWAPBUTTON) != 0 {
            VK_RBUTTON
        } else {
            VK_LBUTTON
        };
        GetAsyncKeyState(main.into()) < 0
    }
}
#[cfg(not(windows))]
fn button_is_down() -> bool {
    true
}

/// Programs copy what was dropped on them, so old files here are only space.
pub fn forget_old(app: &AppHandle) {
    let Ok(dir) = folder(app) else { return };
    std::thread::spawn(move || {
        for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
            let age = entry
                .metadata()
                .and_then(|m| m.modified())
                .ok()
                .and_then(|t| SystemTime::now().duration_since(t).ok());
            if age.is_some_and(|a| a > KEEP) {
                let _ = std::fs::remove_dir_all(entry.path());
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_are_never_paths() {
        assert_eq!(safe_name("Żółw krok_01.wav"), "Żółw krok_01.wav");
        assert_eq!(safe_name("../../evil.exe"), "_.._evil.exe");
        assert_eq!(safe_name("C:\\a?.wav"), "C__a_.wav");
        assert_eq!(safe_name("con.wav"), "_con.wav");
        assert_eq!(safe_name("COM1"), "_COM1");
        assert_eq!(safe_name("..."), "_");
        assert_eq!(safe_name("name. "), "name");
    }

    #[test]
    fn ids_are_uuids() {
        assert!(is_id("da98e5ce-5056-4647-942e-b60b6c6db182"));
        assert!(!is_id("../../../../../../../../../../etc/pwd"));
        assert!(!is_id(""));
    }
}
