#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! Thin shell: windows, tray and the Python process. The product lives in frontend/ and backend/.

use std::{
    io::{BufRead, BufReader, Write},
    os::windows::process::CommandExt,
    path::PathBuf,
    process::{Child, ChildStdin, Command, Stdio},
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, RunEvent, State, WindowEvent,
};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Default)]
struct Backend {
    stdin: Mutex<Option<ChildStdin>>,
    child: Mutex<Option<Child>>,
}

impl Backend {
    fn send(&self, message: &serde_json::Value) {
        if let Some(stdin) = self.stdin.lock().unwrap().as_mut() {
            let _ = writeln!(stdin, "{message}");
        }
    }

    /// Closing stdin is the backend's signal to finish; kill it only if it does not.
    fn stop(&self) {
        self.stdin.lock().unwrap().take();
        if let Some(mut child) = self.child.lock().unwrap().take() {
            let deadline = Instant::now() + Duration::from_secs(2);
            while Instant::now() < deadline {
                if matches!(child.try_wait(), Ok(Some(_))) {
                    return;
                }
                std::thread::sleep(Duration::from_millis(20));
            }
            let _ = child.kill();
        }
    }
}

fn backend_command(app: &AppHandle) -> Command {
    if cfg!(debug_assertions) {
        let folder = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../backend");
        let mut command = Command::new(folder.join(".venv/Scripts/python.exe"));
        command.args(["-m", "stzlyrics"]).current_dir(folder);
        command
    } else {
        let folder = app.path().resource_dir().unwrap_or_default().join("backend");
        Command::new(folder.join("stzlyrics-backend.exe"))
    }
}

/// Runs the backend and forwards each line it prints; restarts it if it ever dies.
fn run_backend(app: AppHandle) {
    std::thread::spawn(move || loop {
        let started = Instant::now();
        let spawned = backend_command(&app)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
        match spawned {
            Ok(mut child) => {
                let output = child.stdout.take().unwrap();
                let backend = app.state::<Backend>();
                *backend.stdin.lock().unwrap() = child.stdin.take();
                *backend.child.lock().unwrap() = Some(child);
                backend.send(&serde_json::json!({ "cmd": "hello" }));
                for line in BufReader::new(output).lines().map_while(Result::ok) {
                    if let Ok(message) = serde_json::from_str::<serde_json::Value>(&line) {
                        let _ = app.emit("backend", message);
                    }
                }
                if backend.stdin.lock().unwrap().is_none() {
                    return; // stopped on purpose
                }
            }
            Err(error) => {
                let _ = app.emit("backend", serde_json::json!({ "type": "fatal", "message": error.to_string() }));
            }
        }
        if started.elapsed() < Duration::from_secs(5) {
            std::thread::sleep(Duration::from_secs(3));
        }
    });
}

#[tauri::command]
fn backend_send(message: serde_json::Value, backend: State<Backend>) {
    backend.send(&message);
}

#[link(name = "user32")]
extern "system" {
    fn SetWindowPos(window: isize, after: isize, x: i32, y: i32, w: i32, h: i32, flags: u32) -> i32;
}

/// Puts the overlay back above the taskbar, which is topmost as well.
#[tauri::command]
fn raise_overlay(window: tauri::WebviewWindow) {
    const TOPMOST: isize = -1;
    const NOSIZE_NOMOVE_NOACTIVATE_NOOWNERZORDER: u32 = 0x0001 | 0x0002 | 0x0010 | 0x0200;
    if let Ok(handle) = window.hwnd() {
        // SAFETY: the handle belongs to this live window and no pointers are passed.
        unsafe { SetWindowPos(handle.0 as isize, TOPMOST, 0, 0, 0, 0, NOSIZE_NOMOVE_NOACTIVATE_NOOWNERZORDER) };
    }
}

fn open_settings(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("settings") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        let _ = app.emit("settings-open", true);
    }
}

struct TrayItems {
    settings: MenuItem<tauri::Wry>,
    toggle: MenuItem<tauri::Wry>,
    reload: MenuItem<tauri::Wry>,
    quit: MenuItem<tauri::Wry>,
}

#[tauri::command]
fn update_tray(
    items: State<TrayItems>, settings: String, toggle: String, reload: String, quit: String,
) -> tauri::Result<()> {
    items.settings.set_text(settings)?;
    items.toggle.set_text(toggle)?;
    items.reload.set_text(reload)?;
    items.quit.set_text(quit)
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let item = |id| MenuItem::with_id(app, id, "…", true, None::<&str>);
    let settings = item("settings")?;
    let toggle = item("toggle")?;
    let reload = item("reload")?;
    let quit = item("quit")?;
    let line = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&settings, &toggle, &reload, &line, &quit])?;
    app.manage(TrayItems { settings, toggle, reload, quit });
    TrayIconBuilder::new()
        .icon(app.default_window_icon().unwrap().clone())
        .tooltip("STZLyrics")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "settings" => open_settings(app),
            "quit" => app.exit(0),
            other => {
                let _ = app.emit("tray", other);
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                open_settings(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| open_settings(app)))
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        .manage(Backend::default())
        .invoke_handler(tauri::generate_handler![backend_send, raise_overlay, update_tray])
        .setup(|app| {
            build_tray(app.handle())?;
            run_backend(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the settings only hides them; the app lives in the tray.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                if window.label() == "settings" {
                    let _ = window.hide();
                    let _ = window.emit("settings-open", false);
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("could not start STZLyrics")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                app.state::<Backend>().stop();
            }
        });
}
