// The Windows side of the plugin manager (plugins.rs): the list of installed
// programs, running an installer as administrator, and finding the program
// that has a plugin open.
use std::ffi::{c_void, OsStr};
use std::os::windows::ffi::OsStrExt;
use std::os::windows::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};
use std::ptr::null;

use windows_registry::LOCAL_MACHINE;
use windows_sys::Win32::Foundation::{
    CloseHandle, GetLastError, ERROR_CANCELLED, ERROR_MORE_DATA, ERROR_SUCCESS,
};
use windows_sys::Win32::System::Com::{
    CoInitializeEx, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE,
};
use windows_sys::Win32::System::RestartManager::{
    RmEndSession, RmGetList, RmRegisterResources, RmStartSession, CCH_RM_SESSION_KEY,
    RM_PROCESS_INFO,
};
use windows_sys::Win32::System::Threading::{GetExitCodeProcess, WaitForSingleObject, INFINITE};
use windows_sys::Win32::UI::Shell::{
    ShellExecuteExW, SEE_MASK_FLAG_NO_UI, SEE_MASK_NOASYNC, SEE_MASK_NOCLOSEPROCESS,
    SHELLEXECUTEINFOW,
};
use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

use crate::games::{hash_rest, hex};
use crate::plugins::{name_from_app_id, Failure, Registered};
use sha2::Digest;

const UNINSTALL: &str = r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall";

/// Inno Setup: no windows, no questions, never restart Windows. Without
/// /NOCLOSEAPPLICATIONS a silent installer closes the DAW that has the plugin
/// open, along with unsaved work.
const INSTALL_ARGS: &str = "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /NOCLOSEAPPLICATIONS";
const UNINSTALL_ARGS: &str = "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART";

pub(crate) fn registered() -> Vec<Registered> {
    let Ok(programs) = LOCAL_MACHINE.open(UNINSTALL) else {
        return Vec::new();
    };
    let Ok(ids) = programs.keys() else {
        return Vec::new();
    };
    ids.filter_map(|id| {
        let name = name_from_app_id(&id)?.to_string();
        let entry = programs.open(&id).ok()?;
        let path = |value| {
            let text = entry.get_string(value).ok()?;
            Some(PathBuf::from(text.trim_matches('"')))
        };
        Some(Registered {
            version: entry.get_string("DisplayVersion").ok()?,
            uninstaller: path("UninstallString")?,
            app_dir: path("InstallLocation").unwrap_or_default(),
            name,
        })
    })
    .collect()
}

/// Where the installers put plugins and DAWs look for them.
pub(crate) fn vst3_dir() -> Option<PathBuf> {
    Some(PathBuf::from(std::env::var_os("CommonProgramFiles")?).join("VST3"))
}

pub(crate) fn install(setup: &Path, sha256: &str, window: isize) -> Result<(), Failure> {
    // Open for reading only, and kept open, so nothing can swap the file
    // between this check and the start.
    const FILE_SHARE_READ: u32 = 1;
    let mut file = std::fs::OpenOptions::new()
        .read(true)
        .share_mode(FILE_SHARE_READ)
        .open(setup)
        .map_err(|e| Failure::new("failed", e))?;
    let (hasher, _) = hash_rest(&mut file).map_err(|e| Failure::new("failed", e))?;
    if !hex(&hasher.finalize()).eq_ignore_ascii_case(sha256) {
        return Err(Failure::new("failed", "the installer changed on disk"));
    }
    finished(run_elevated(setup, INSTALL_ARGS, window)?)
}

pub(crate) fn uninstall(uninstaller: &Path, window: isize) -> Result<(), Failure> {
    finished(run_elevated(uninstaller, UNINSTALL_ARGS, window)?)
}

fn finished(exit_code: u32) -> Result<(), Failure> {
    match exit_code {
        0 => Ok(()),
        code => Err(Failure::new("failed", format!("exit code {code}"))),
    }
}

fn wide(text: &OsStr) -> Vec<u16> {
    text.encode_wide().chain([0]).collect()
}

/// Runs a program as administrator (Windows asks the person) and waits for it.
fn run_elevated(program: &Path, args: &str, window: isize) -> Result<u32, Failure> {
    let verb = wide(OsStr::new("runas"));
    let file = wide(program.as_os_str());
    let args = wide(OsStr::new(args));
    // SAFETY: a zeroed SHELLEXECUTEINFOW is valid, and the strings it points
    // to outlive the call. The process handle is ours to close.
    unsafe {
        // Wanted by ShellExecuteEx; already initialised is fine.
        CoInitializeEx(
            null(),
            (COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE) as u32,
        );
        let mut info: SHELLEXECUTEINFOW = std::mem::zeroed();
        info.cbSize = size_of::<SHELLEXECUTEINFOW>() as u32;
        info.fMask = SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC | SEE_MASK_FLAG_NO_UI;
        info.hwnd = window as *mut c_void;
        info.lpVerb = verb.as_ptr();
        info.lpFile = file.as_ptr();
        info.lpParameters = args.as_ptr();
        info.nShow = SW_SHOWNORMAL;
        if ShellExecuteExW(&mut info) == 0 {
            let error = GetLastError();
            let code = if error == ERROR_CANCELLED {
                "refused"
            } else {
                "failed"
            };
            return Err(Failure::new(code, format!("Windows error {error}")));
        }
        if info.hProcess.is_null() {
            return Err(Failure::new("failed", "no process"));
        }
        let mut exit_code = 1;
        WaitForSingleObject(info.hProcess, INFINITE);
        GetExitCodeProcess(info.hProcess, &mut exit_code);
        CloseHandle(info.hProcess);
        Ok(exit_code)
    }
}

/// The name of a program that has one of `files` open, such as the DAW. None
/// also when Windows cannot tell: the installer then stops by itself.
pub(crate) fn program_using(files: &[PathBuf]) -> Option<String> {
    if files.is_empty() {
        return None;
    }
    let files: Vec<Vec<u16>> = files.iter().map(|f| wide(f.as_os_str())).collect();
    let pointers: Vec<*const u16> = files.iter().map(|f| f.as_ptr()).collect();
    let mut session = 0;
    let mut session_key = [0u16; CCH_RM_SESSION_KEY as usize + 1];
    // SAFETY: every pointer is to a live buffer of the length passed with it,
    // and the session is closed before returning.
    unsafe {
        if RmStartSession(&mut session, 0, session_key.as_mut_ptr()) != ERROR_SUCCESS {
            return None;
        }
        let registered = RmRegisterResources(
            session,
            pointers.len() as u32,
            pointers.as_ptr(),
            0,
            null(),
            0,
            null(),
        );
        let program = (registered == ERROR_SUCCESS)
            .then(|| first_program(session))
            .flatten();
        RmEndSession(session);
        program
    }
}

/// SAFETY: `session` must be an open Restart Manager session.
unsafe fn first_program(session: u32) -> Option<String> {
    let mut room = 4;
    // The list can grow between two calls, so a few tries.
    for _ in 0..4 {
        let mut programs: Vec<RM_PROCESS_INFO> = vec![std::mem::zeroed(); room as usize];
        let (mut needed, mut count, mut reboot) = (0, room, 0);
        let result = RmGetList(
            session,
            &mut needed,
            &mut count,
            programs.as_mut_ptr(),
            &mut reboot,
        );
        if result == ERROR_MORE_DATA {
            room = needed + 4;
            continue;
        }
        if result != ERROR_SUCCESS || count == 0 {
            return None;
        }
        let name = programs[0].strAppName;
        let end = name.iter().position(|&c| c == 0).unwrap_or(name.len());
        return Some(String::from_utf16_lossy(&name[..end]));
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_program_that_has_the_file_open_is_named() {
        // The test itself keeps its own .exe loaded, as a DAW does a plugin.
        let this = std::env::current_exe().unwrap();
        assert!(program_using(&[this]).is_some());
        let idle = std::env::temp_dir().join(format!("tss-idle-{}", std::process::id()));
        std::fs::write(&idle, "x").unwrap();
        assert_eq!(program_using(std::slice::from_ref(&idle)), None);
        std::fs::remove_file(&idle).unwrap();
    }

    /// CI runners have no permission prompt, a developer's computer does.
    #[test]
    fn an_elevated_program_reports_its_exit_code() {
        if std::env::var_os("CI").is_none() {
            return;
        }
        let cmd = PathBuf::from(std::env::var_os("ComSpec").unwrap());
        assert_eq!(run_elevated(&cmd, "/c exit 0", 0), Ok(0));
        assert_eq!(run_elevated(&cmd, "/c exit 3", 0), Ok(3));
        assert_eq!(finished(3).unwrap_err().code, "failed");
    }

    /// The whole way with a real Inno Setup installer made like tss-plugins'
    /// installer/plugin.iss: install, find, update, uninstall.
    #[test]
    fn a_real_installer_is_run_found_and_removed() {
        if std::env::var_os("CI").is_none() {
            return;
        }
        let dir = std::env::temp_dir().join(format!("tss-inno-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("plugin.txt"), "x").unwrap();
        let script = dir.join("probe.iss");
        std::fs::write(
            &script,
            r#"[Setup]
AppId=TwoStepsStudio.CiProbe
AppName=CiProbe
AppVersion={#Version}
DefaultDirName={autopf}\Two Steps Studio\CiProbe
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=.
OutputBaseFilename=setup-{#Version}
[Files]
Source: "plugin.txt"; DestDir: "{commoncf64}\VST3\CiProbe.vst3"; Flags: ignoreversion
"#,
        )
        .unwrap();
        let compiler = PathBuf::from(std::env::var_os("ProgramFiles(x86)").unwrap())
            .join(r"Inno Setup 6\ISCC.exe");
        let probe = || registered().into_iter().find(|p| p.name == "CiProbe");
        let plugin = vst3_dir().unwrap().join("CiProbe.vst3");

        for version in ["1.0.0", "1.1.0"] {
            let built = std::process::Command::new(&compiler)
                .arg("/Q")
                .arg(format!("/DVersion={version}"))
                .arg(&script)
                .status()
                .expect("Inno Setup 6 is installed by desktop-ci.yml");
            assert!(built.success());
            let setup = dir.join(format!("setup-{version}.exe"));
            let sha256 = hex(&sha2::Sha256::digest(std::fs::read(&setup).unwrap()));
            assert_eq!(install(&setup, &sha256, 0), Ok(()));
            assert_eq!(probe().unwrap().version, version);
            assert!(plugin.join("plugin.txt").is_file());
        }
        assert_eq!(uninstall(&probe().unwrap().uninstaller, 0), Ok(()));
        assert!(probe().is_none());
        assert!(!plugin.exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_changed_installer_is_not_started() {
        let setup = std::env::temp_dir().join(format!("tss-setup-{}.exe", std::process::id()));
        std::fs::write(&setup, "not the file from the site").unwrap();
        let result = install(&setup, &"a".repeat(64), 0);
        assert_eq!(result.unwrap_err().code, "failed");
        std::fs::remove_file(&setup).unwrap();
    }

    #[test]
    fn the_installed_programs_can_be_read() {
        // No TSS plugin on a CI runner; a developer may have some.
        for plugin in registered() {
            assert!(!plugin.name.is_empty());
        }
        assert!(vst3_dir().is_some());
    }
}
