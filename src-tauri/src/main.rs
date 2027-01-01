#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! Thin shell: windows, tray and the Python process. The product lives in frontend/ and backend/.

use std::{
    io::{BufRead, BufReader, Write},
    os::windows::process::CommandExt,
    path::PathBuf,
    process::{Child, ChildStdin, Command, Stdio},
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    time::{Duration, Instant},
};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, PhysicalPosition, RunEvent, State, WindowEvent,
};
use tauri_plugin_updater::{Update, UpdaterExt};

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

static SETTINGS_OPEN: AtomicBool = AtomicBool::new(false);

/// The sound comes 60 times a second, so only the windows that draw them get them.
fn forward(app: &AppHandle, message: serde_json::Value) {
    let window = match message["type"].as_str() {
        Some("bands") => "visualizer",
        Some("pulse") => "overlay",
        _ => {
            let _ = app.emit("backend", message);
            return;
        }
    };
    let _ = app.emit_to(window, "sound", &message);
    if SETTINGS_OPEN.load(Ordering::Relaxed) {
        let _ = app.emit_to("settings", "sound", &message);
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
                        forward(&app, message);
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
    fn GetForegroundWindow() -> isize;
    fn GetWindowLongPtrW(window: isize, index: i32) -> isize;
    fn SetWindowLongPtrW(window: isize, index: i32, value: isize) -> isize;
    fn GetWindowThreadProcessId(window: isize, process: *mut u32) -> u32;
    fn SetWindowRgn(window: isize, region: isize, redraw: i32) -> i32;
    fn GetWindowRgnBox(window: isize, rect: *mut [i32; 4]) -> i32;
    fn GetWindowRect(window: isize, rect: *mut [i32; 4]) -> i32;
    fn GetClassNameW(window: isize, name: *mut u16, size: i32) -> i32;
}

#[link(name = "gdi32")]
extern "system" {
    fn CreateRectRgn(left: i32, top: i32, right: i32, bottom: i32) -> isize;
}

/// Undecorated windows still carry the style of a title bar. In one with a region Windows may paint it, in
/// the look of old, so that style has to go. Other changes to the window can bring it back.
fn drop_frame(window: isize) {
    const STYLE: i32 = -16;
    const CAPTION_AND_SYSTEM_MENU: isize = 0x00C0_0000 | 0x0008_0000;
    const NOSIZE_NOMOVE_NOZORDER_NOACTIVATE_FRAMECHANGED: u32 = 0x0001 | 0x0002 | 0x0004 | 0x0010 | 0x0020;
    // SAFETY: callers pass the handle of a live window, and no pointers are involved.
    unsafe {
        let style = GetWindowLongPtrW(window, STYLE);
        if style & CAPTION_AND_SYSTEM_MENU != 0 {
            SetWindowLongPtrW(window, STYLE, style & !CAPTION_AND_SYSTEM_MENU);
            SetWindowPos(window, 0, 0, 0, 0, 0, NOSIZE_NOMOVE_NOZORDER_NOACTIVATE_FRAMECHANGED);
        }
    }
}

/// The rows of the controls window that should be there, or none for all of them.
static CLIP: Mutex<Option<(i32, i32)>> = Mutex::new(None);

/// Windows forgets the region when the window hides and comes back, and then the empty room above the
/// buttons would take clicks meant for what is behind.
fn keep_clip(window: isize) {
    drop_frame(window);
    let range = *CLIP.lock().unwrap();
    let mut rect = [0i32; 4];
    // SAFETY: callers pass the handle of a live window, and the buffer outlives the call.
    if range.is_some() && unsafe { GetWindowRgnBox(window, &mut rect) } == 0 {
        apply_clip(window, range);
    }
}

fn apply_clip(window: isize, range: Option<(i32, i32)>) {
    // SAFETY: callers pass the handle of a live window, and Windows takes ownership of the region.
    unsafe {
        let region = range.map_or(0, |(top, bottom)| CreateRectRgn(0, top, i32::from(i16::MAX), bottom));
        SetWindowRgn(window, region, 1);
    }
}

/// Leaves only the rows from `top` to `bottom` of the window there; clicks elsewhere reach what is behind.
/// Changing this, unlike the size, never makes the content jump. Without a range the window is whole.
#[tauri::command]
fn clip_window(window: tauri::WebviewWindow, range: Option<(i32, i32)>) {
    if let Ok(handle) = window.hwnd() {
        *CLIP.lock().unwrap() = range;
        drop_frame(handle.0 as isize);
        apply_clip(handle.0 as isize, range);
    }
}

/// Whether a game or a video fills the monitor this window is on, which hides the taskbar too.
#[tauri::command]
fn is_covered(window: tauri::WebviewWindow) -> bool {
    let Ok(Some(monitor)) = window.current_monitor() else { return false };
    let mut rect = [0i32; 4];
    let mut name = [0u16; 64];
    // SAFETY: both buffers outlive the calls and their sizes are the real ones.
    let length = unsafe {
        let front = GetForegroundWindow();
        if front == 0 || GetWindowRect(front, &mut rect) == 0 {
            return false;
        }
        GetClassNameW(front, name.as_mut_ptr(), name.len() as i32)
    };
    // The desktop, the task view and the start menu are as large, but the taskbar stays.
    let class = String::from_utf16_lossy(&name[..length.max(0) as usize]);
    if ["Progman", "WorkerW", "XamlExplorerHostIslandWindow", "Windows.UI.Core.CoreWindow"].contains(&class.as_str()) {
        return false;
    }
    let (at, size) = (monitor.position(), monitor.size());
    // Maximized windows end where the taskbar starts.
    rect[0] <= at.x && rect[1] <= at.y && rect[2] >= at.x + size.width as i32 && rect[3] >= at.y + size.height as i32
}

/// Puts the overlay back above the taskbar, which is topmost as well.
#[tauri::command]
fn raise_overlay(window: tauri::WebviewWindow) {
    const TOPMOST: isize = -1;
    const NOSIZE_NOMOVE_NOACTIVATE_NOOWNERZORDER: u32 = 0x0001 | 0x0002 | 0x0010 | 0x0200;
    if let Ok(handle) = window.hwnd() {
        // SAFETY: the handle belongs to this live window and no pointers are passed.
        unsafe { SetWindowPos(handle.0 as isize, TOPMOST, 0, 0, 0, 0, NOSIZE_NOMOVE_NOACTIVATE_NOOWNERZORDER) };
        if window.label() == "controls" {
            keep_clip(handle.0 as isize);
        }
    }
}

/// For the first run, when the window itself asks to be seen.
#[tauri::command]
fn show_settings(app: AppHandle) {
    open_settings(&app);
}

fn open_settings(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("settings") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        SETTINGS_OPEN.store(true, Ordering::Relaxed);
        let _ = app.emit("settings-open", true);
    }
}

/// The newer version found by the last check.
#[derive(Default)]
struct Found(Mutex<Option<Update>>);

#[tauri::command]
async fn check_update(app: AppHandle) -> Result<Option<String>, String> {
    let handle = app.clone();
    let updater = app
        .updater_builder()
        // The installer replaces the backend's files, so it has to be gone first.
        .on_before_exit(move || handle.state::<Backend>().stop())
        .build()
        .map_err(|error| error.to_string())?;
    let update = updater.check().await.map_err(|error| error.to_string())?;
    let version = update.as_ref().map(|update| update.version.clone());
    *app.state::<Found>().0.lock().unwrap() = update;
    Ok(version)
}

/// Downloads, verifies and runs the installer, which closes the app and opens the new version.
#[tauri::command]
async fn install_update(app: AppHandle) -> Result<(), String> {
    let update = app.state::<Found>().0.lock().unwrap().clone().ok_or("no update")?;
    let mut done = 0;
    let progress = |chunk: usize, total: Option<u64>| {
        done += chunk as u64;
        let _ = app.emit_to("settings", "update-progress", total.map(|total| done as f64 / total as f64));
    };
    update.download_and_install(progress, || {}).await.map_err(|error| error.to_string())
}

struct TrayItems {
    menu: Menu<tauri::Wry>,
    update: MenuItem<tauri::Wry>,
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

/// Shows the update entry on top of the tray menu, or takes it away.
#[tauri::command]
fn update_notice(app: AppHandle, items: State<TrayItems>, label: Option<String>) -> tauri::Result<()> {
    let _ = app.emit_to("menu", "update-label", &label);
    let shown = items.menu.get("update").is_some();
    match label {
        Some(label) => {
            items.update.set_text(label)?;
            if shown { Ok(()) } else { items.menu.prepend(&items.update) }
        }
        None if shown => items.menu.remove(&items.update),
        None => Ok(()),
    }
}

#[tauri::command]
fn tray_action(app: AppHandle, id: String) {
    match id.as_str() {
        "settings" => open_settings(&app),
        "quit" => app.exit(0),
        other => {
            if other == "update" {
                open_settings(&app); // shows the progress
            }
            let _ = app.emit("tray", other);
        }
    }
}

/// Where the tray icon was clicked, once our menu is drawn and able to open.
#[derive(Default)]
struct MenuSpot {
    ready: AtomicBool,
    click: Mutex<Option<PhysicalPosition<f64>>>,
}

/// Our menu, or the plain one of Windows while ours is not there yet.
fn open_menu(app: &AppHandle, click: PhysicalPosition<f64>) {
    let spot = app.state::<MenuSpot>();
    *spot.click.lock().unwrap() = Some(click);
    match app.get_webview_window("menu") {
        Some(window) if spot.ready.load(Ordering::Relaxed) => {
            place_menu(app);
            let _ = app.emit_to("menu", "menu-open", ());
            let _ = window.show();
            let _ = window.set_focus();
        }
        _ => {
            if let Some(window) = app.get_webview_window("overlay") {
                let _ = window.popup_menu(&app.state::<TrayItems>().menu);
            }
        }
    }
}

/// The menu lost the focus. Its own switches open and close windows of ours, which can take the focus
/// for a moment; anything else means that the user went elsewhere.
fn leave_menu(app: AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(60));
        let Some(menu) = app.get_webview_window("menu") else { return };
        if !menu.is_visible().unwrap_or(false) {
            return;
        }
        let settings = app.get_webview_window("settings").and_then(|window| window.hwnd().ok()).map(|handle| handle.0 as isize);
        let mut process = 0;
        // SAFETY: both only read, and `process` outlives the call.
        let front = unsafe {
            let front = GetForegroundWindow();
            GetWindowThreadProcessId(front, &mut process);
            front
        };
        if process == std::process::id() && Some(front) != settings {
            let _ = menu.set_focus();
        } else {
            let _ = menu.hide();
        }
    });
}

/// Beside the click and inside the part of the monitor that the taskbar leaves free.
fn place_menu(app: &AppHandle) {
    const GAP: f64 = 8.0;
    let (Some(click), Some(window)) = (*app.state::<MenuSpot>().click.lock().unwrap(), app.get_webview_window("menu")) else { return };
    let (Ok(Some(monitor)), Ok(size)) = (app.monitor_from_point(click.x, click.y), window.outer_size()) else { return };
    let area = monitor.work_area();
    let (left, top) = (f64::from(area.position.x), f64::from(area.position.y));
    let (right, bottom) = (left + f64::from(area.size.width), top + f64::from(area.size.height));
    let (width, height) = (f64::from(size.width), f64::from(size.height));
    let gap = GAP * monitor.scale_factor();
    let x = (click.x - width / 2.0).min(right - width - gap).max(left + gap);
    let y = if click.y > (top + bottom) / 2.0 { click.y.min(bottom) - height - gap } else { click.y.max(top) + gap };
    let _ = window.set_position(PhysicalPosition::new(x, y.max(top + gap)));
}

/// The menu has its size: it can open, and stays where it belongs if it is already open.
#[tauri::command]
fn menu_ready(app: AppHandle) {
    app.state::<MenuSpot>().ready.store(true, Ordering::Relaxed);
    place_menu(&app);
}

/// Only our own pages: the site, the code and the communities.
fn is_ours(url: &str) -> bool {
    ["https://stzlabs.com/", "https://github.com/starzynhobr", "https://discord.com/invite/", "https://www.youtube.com/@STZLabs", "https://www.tiktok.com/@stzlabs"]
        .iter()
        .any(|start| url.starts_with(start))
        && url.chars().all(|c| c.is_ascii_alphanumeric() || "-._~:/?#@=&%".contains(c))
}

#[tauri::command]
fn open_link(url: String) {
    if is_ours(&url) {
        let _ = Command::new("rundll32.exe").args(["url.dll,FileProtocolHandler", &url]).spawn();
    }
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let item = |id| MenuItem::with_id(app, id, "…", true, None::<&str>);
    let settings = item("settings")?;
    let toggle = item("toggle")?;
    let reload = item("reload")?;
    let quit = item("quit")?;
    let line = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&settings, &toggle, &reload, &line, &quit])?;
    app.manage(TrayItems { menu: menu.clone(), update: item("update")?, settings, toggle, reload, quit });
    app.on_menu_event(|app, event| tray_action(app.clone(), event.id.0));
    TrayIconBuilder::new()
        .icon(app.default_window_icon().unwrap().clone())
        .tooltip("STZLyrics")
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button, button_state: MouseButtonState::Up, position, .. } = event {
                match button {
                    MouseButton::Left => open_settings(tray.app_handle()),
                    MouseButton::Right => open_menu(tray.app_handle(), position),
                    MouseButton::Middle => {}
                }
            }
        })
        .build(app)?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| open_settings(app)))
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Backend::default())
        .manage(Found::default())
        .manage(MenuSpot::default())
        .invoke_handler(tauri::generate_handler![backend_send, raise_overlay, is_covered, clip_window, show_settings, tray_action, menu_ready, open_link, update_tray, check_update, install_update, update_notice])
        .setup(|app| {
            build_tray(app.handle())?;
            run_backend(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            // A menu goes away as soon as something else is clicked.
            if matches!(event, WindowEvent::Focused(false)) && window.label() == "menu" {
                leave_menu(window.app_handle().clone());
            }
            // Closing the settings only hides them; the app lives in the tray.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                if window.label() == "settings" {
                    let _ = window.hide();
                    SETTINGS_OPEN.store(false, Ordering::Relaxed);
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

#[cfg(test)]
mod tests {
    use super::is_ours;

    #[test]
    fn opens_only_our_pages() {
        assert!(is_ours("https://stzlabs.com/pt/projects/stz-suite"));
        assert!(is_ours("https://discord.com/invite/cTsJhtMzSe"));
        for url in ["https://stzlabs.com.evil.com/", "http://stzlabs.com/", "file:///c:/x.exe", "https://stzlabs.com/\" & calc", "calc.exe"] {
            assert!(!is_ours(url), "{url}");
        }
    }
}
