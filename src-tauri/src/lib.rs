//! School Planner — native layer for the Tauri app.
//! The planner itself is the single HTML file in `dist/`; this file only adds what a browser page cannot do:
//! fetching calendars without CORS, reading/writing a sync folder, opening print views in the system browser,
//! and a short-lived local-network transfer (QR code) between a computer and a phone.

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde::Serialize;
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::{Duration, Instant, UNIX_EPOCH},
};
use tauri::{Manager, State};

#[cfg_attr(mobile, allow(dead_code))]
mod projector;
mod remind;
#[cfg(desktop)]
mod window_place;

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

// ---------------------------------------------------------------- calendars (WebUntis, MyIFEN)
const MAX_TEXT: usize = 30 * 1024 * 1024;

#[tauri::command]
async fn fetch_text(url: String) -> Result<String, String> {
    let url = if url.to_ascii_lowercase().starts_with("webcal://") { format!("https://{}", &url[9..]) } else { url };
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Only http(s) addresses can be fetched".into());
    }
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(40))
        .user_agent(concat!("SchoolPlanner/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(err)?;
    let mut res = client.get(&url).send().await.map_err(err)?;
    if !res.status().is_success() {
        return Err(format!("HTTP {}", res.status().as_u16()));
    }
    // a calendar has some hundred KB; an address that sends without end must not fill the memory
    let mut body: Vec<u8> = Vec::new();
    while let Some(part) = res.chunk().await.map_err(err)? {
        if body.len() + part.len() > MAX_TEXT {
            return Err("The answer is too big for a calendar".into());
        }
        body.extend_from_slice(&part);
    }
    Ok(String::from_utf8_lossy(&body).into_owned())
}

// ---------------------------------------------------------------- sync / backup folder
#[derive(Serialize)]
struct Entry {
    name: String,
    dir: bool,
    size: u64,
    mtime: u64,
}

fn entry(p: &Path) -> Option<Entry> {
    let m = fs::metadata(p).ok()?;
    Some(Entry {
        name: p.file_name()?.to_string_lossy().into_owned(),
        dir: m.is_dir(),
        size: m.len(),
        mtime: m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0),
    })
}

fn checked(path: &str) -> Result<PathBuf, String> {
    let p = PathBuf::from(path);
    if !p.is_absolute() || p.components().any(|c| matches!(c, std::path::Component::ParentDir)) {
        return Err("Invalid path".into());
    }
    Ok(p)
}

/// write next to the target, then rename: a sync tool never sees a half-written file.
/// The ".syncthing." prefix makes Syncthing ignore the temporary file.
fn write_atomic(p: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(dir) = p.parent() {
        fs::create_dir_all(dir).map_err(err)?;
    }
    let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let tmp = p.with_file_name(format!(".syncthing.{name}.sp-tmp"));
    {
        // flushed to the disk before the rename: a power cut never leaves an empty planner-data file
        use std::io::Write;
        let mut f = fs::File::create(&tmp).map_err(err)?;
        f.write_all(bytes).and_then(|_| f.sync_all()).map_err(|e| {
            let _ = fs::remove_file(&tmp);
            err(e)
        })?;
    }
    // Windows: OneDrive, Syncthing or an antivirus may hold the file open for a moment — try again for about a second
    let mut last = None;
    for attempt in 0..8 {
        match fs::rename(&tmp, p) {
            Ok(()) => return Ok(()),
            Err(e) => {
                last = Some(e);
                std::thread::sleep(Duration::from_millis(60 + attempt * 30));
            }
        }
    }
    let _ = fs::remove_file(&tmp);
    Err(last.map(err).unwrap_or_else(|| "rename failed".into()))
}

#[tauri::command(async)] // off the main thread: big files and retries never freeze the window
fn fs_list(path: String) -> Result<Vec<Entry>, String> {
    let p = checked(&path)?;
    if !p.exists() {
        return Ok(vec![]);
    }
    let mut out: Vec<Entry> = fs::read_dir(&p)
        .map_err(err)?
        .filter_map(|e| e.ok())
        .filter_map(|e| entry(&e.path()))
        .filter(|e| !e.name.starts_with(".syncthing.") && !e.name.starts_with("~syncthing~"))
        .collect();
    out.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(out)
}
#[tauri::command(async)]
fn fs_stat(path: String) -> Result<Option<Entry>, String> {
    Ok(entry(&checked(&path)?))
}
#[tauri::command(async)]
fn fs_read_text(path: String) -> Result<String, String> {
    fs::read_to_string(checked(&path)?).map_err(err)
}
#[tauri::command(async)]
fn fs_read_b64(path: String) -> Result<String, String> {
    fs::read(checked(&path)?).map(|b| B64.encode(b)).map_err(err)
}
#[tauri::command(async)]
fn fs_write_text(path: String, text: String) -> Result<(), String> {
    write_atomic(&checked(&path)?, text.as_bytes())
}
#[tauri::command(async)]
fn fs_write_b64(path: String, data: String) -> Result<(), String> {
    let bytes = B64.decode(data).map_err(err)?;
    write_atomic(&checked(&path)?, &bytes)
}
#[tauri::command(async)]
fn fs_mkdir(path: String) -> Result<(), String> {
    fs::create_dir_all(checked(&path)?).map_err(err)
}
/// Deletes one file. The planner never deletes a folder, so this never does either, whatever it is asked.
#[tauri::command(async)]
fn fs_remove(path: String) -> Result<(), String> {
    let p = checked(&path)?;
    match fs::symlink_metadata(&p) {
        Err(_) => Ok(()),
        Ok(m) if m.is_dir() => Err("Folders are not deleted".into()),
        Ok(_) => fs::remove_file(p).map_err(err),
    }
}

// ---------------------------------------------------------------- the programs of the system
/// Opens a file, folder or address with the program the system has set for it.
/// An AppImage starts with library paths of its own; a program started from it (Dolphin, LibreOffice, the browser) would load
/// those libraries and fail or look wrong, so on Linux it gets the environment of the desktop back.
fn open_with_system(app: &tauri::AppHandle, what: &str) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    if let Some(appdir) = std::env::var_os("APPDIR").filter(|_| std::env::var_os("APPIMAGE").is_some()) {
        let _ = app;
        let appdir = appdir.to_string_lossy().into_owned();
        let mut c = std::process::Command::new("xdg-open");
        c.arg(what);
        for (k, v) in std::env::vars_os() {
            let v = v.to_string_lossy();
            if !v.contains(&appdir) {
                continue;
            }
            // lists (PATH, XDG_DATA_DIRS, LD_LIBRARY_PATH …) keep their other entries
            let rest: Vec<&str> = v.split(':').filter(|x| !x.is_empty() && !x.contains(&appdir)).collect();
            if rest.is_empty() {
                c.env_remove(&k);
            } else {
                c.env(&k, rest.join(":"));
            }
        }
        for k in ["APPDIR", "APPIMAGE", "ARGV0", "OWD", "GTK_THEME", "GDK_BACKEND", "PYTHONHOME", "PYTHONPATH"] {
            c.env_remove(k);
        }
        use std::process::Stdio;
        let mut child = c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map_err(err)?;
        std::thread::spawn(move || child.wait());
        return Ok(());
    }
    use tauri_plugin_opener::OpenerExt;
    if what.contains("://") || what.starts_with("mailto:") || what.starts_with("tel:") {
        app.opener().open_url(what, None::<&str>).map_err(err)
    } else {
        app.opener().open_path(what, None::<&str>).map_err(err)
    }
}
#[tauri::command(async)]
fn open_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let l = url.to_ascii_lowercase();
    if !["https://", "http://", "mailto:", "tel:"].iter().any(|p| l.starts_with(p)) {
        return Err("Invalid address".into());
    }
    open_with_system(&app, &url)
}
#[tauri::command(async)]
fn open_path(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let p = checked(&path)?;
    if !p.exists() {
        return Err("not found".into());
    }
    open_with_system(&app, &path)
}
/// shows a file in the file manager of the system (Dolphin, Explorer, Finder …)
#[tauri::command(async)]
fn show_in_folder(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let p = checked(&path)?;
    #[cfg(desktop)]
    {
        use tauri_plugin_opener::OpenerExt;
        if app.opener().reveal_item_in_dir(&p).is_ok() {
            return Ok(());
        }
    }
    let dir = p.parent().ok_or("no folder")?.to_string_lossy().into_owned();
    open_with_system(&app, &dir)
}
/// A stored document for another program: a copy in the cache folder. The planner looks at it again (fs_stat) and
/// offers to take a changed version over.
#[tauri::command(async)]
fn open_copy(app: tauri::AppHandle, id: String, name: String, data: String) -> Result<String, String> {
    let clean = |s: &str| -> String { s.chars().map(|c| if c.is_control() || "/\\:*?\"<>|".contains(c) { '_' } else { c }).collect() };
    let id: String = id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').take(60).collect();
    let name = clean(name.trim().trim_start_matches('.'));
    if id.is_empty() || name.is_empty() {
        return Err("Invalid name".into());
    }
    let dir = app.path().app_cache_dir().map_err(err)?.join("open").join(id);
    let file = dir.join(name);
    write_atomic(&file, &B64.decode(data).map_err(err)?)?;
    let p = file.to_string_lossy().into_owned();
    open_with_system(&app, &p)?;
    Ok(p)
}

// ---------------------------------------------------------------- print views / html in the system browser
#[tauri::command(async)]
fn open_html(app: tauri::AppHandle, name: String, html: String) -> Result<String, String> {
    let dir = app.path().app_cache_dir().map_err(err)?.join("print");
    fs::create_dir_all(&dir).map_err(err)?;
    // keep the folder small: remove print views older than a day
    if let Ok(rd) = fs::read_dir(&dir) {
        for e in rd.flatten() {
            if e.metadata().and_then(|m| m.modified()).map(|t| t.elapsed().unwrap_or_default() > Duration::from_secs(86_400)).unwrap_or(false) {
                let _ = fs::remove_file(e.path());
            }
        }
    }
    let safe: String = name.chars().map(|c| if c.is_alphanumeric() || c == '-' || c == '_' || c == ' ' { c } else { '_' }).take(60).collect();
    let stamp = UNIX_EPOCH.elapsed().unwrap_or_default().as_millis();
    let file = dir.join(format!("{}-{stamp}.html", if safe.trim().is_empty() { "print" } else { safe.trim() }));
    fs::write(&file, html).map_err(err)?;
    let p = file.to_string_lossy().into_owned();
    open_with_system(&app, &p)?;
    Ok(p)
}

// ---------------------------------------------------------------- QR transfer on the local network
#[derive(Default)]
struct Transfer {
    stop: Mutex<Option<Arc<AtomicBool>>>,
    incoming: Arc<Mutex<Option<String>>>,
    served: Arc<Mutex<u32>>,
}

#[derive(Serialize)]
struct TransferInfo {
    ips: Vec<String>,
    port: u16,
}

fn lan_ips() -> Vec<String> {
    let mut v: Vec<(u8, String)> = local_ip_address::list_afinet_netifas()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|(_, ip)| match ip {
            std::net::IpAddr::V4(v4) if !v4.is_loopback() && !v4.is_link_local() => {
                let o = v4.octets();
                let rank = if o[0] == 192 && o[1] == 168 { 0 } else if o[0] == 10 { 1 } else if o[0] == 172 && (16..32).contains(&o[1]) { 2 } else { 3 };
                Some((rank, v4.to_string()))
            }
            _ => None,
        })
        .collect();
    v.sort();
    v.dedup_by(|a, b| a.1 == b.1);
    v.into_iter().map(|x| x.1).collect()
}

fn cors(mut r: tiny_http::Response<std::io::Cursor<Vec<u8>>>) -> tiny_http::Response<std::io::Cursor<Vec<u8>>> {
    for (k, v) in [("Access-Control-Allow-Origin", "*"), ("Access-Control-Allow-Methods", "GET, POST, OPTIONS"), ("Access-Control-Allow-Headers", "Content-Type"), ("Cache-Control", "no-store")] {
        r.add_header(tiny_http::Header::from_bytes(k.as_bytes(), v.as_bytes()).unwrap());
    }
    r
}

/// Serve one encrypted package (already encrypted in the planner with a one-time key that only travels in the QR code)
/// for at most `minutes`, and accept one package sent back. Only requests with the secret token are answered.
#[tauri::command(async)]
fn transfer_start(state: State<'_, Transfer>, payload: String, token: String, minutes: u64, port: Option<u16>) -> Result<TransferInfo, String> {
    if token.len() < 16 {
        return Err("token too short".into());
    }
    if let Some(s) = state.stop.lock().unwrap().take() {
        s.store(true, Ordering::SeqCst);
    }
    *state.incoming.lock().unwrap() = None;
    *state.served.lock().unwrap() = 0;
    // a fixed port (default 47613) so a firewall rule can allow it once; any free port if it is taken
    let wanted = port.unwrap_or(47613);
    // a transfer stopped a moment ago still holds the port for up to 0.4 s: wait for it before taking another port
    let mut server = None;
    for _ in 0..6 {
        if let Ok(s) = tiny_http::Server::http(("0.0.0.0", wanted)) {
            server = Some(s);
            break;
        }
        std::thread::sleep(Duration::from_millis(150));
    }
    let server = match server {
        Some(s) => s,
        None => tiny_http::Server::http("0.0.0.0:0").map_err(err)?,
    };
    let port = server.server_addr().to_ip().map(|a| a.port()).ok_or("no port")?;
    let stop = Arc::new(AtomicBool::new(false));
    *state.stop.lock().unwrap() = Some(stop.clone());
    let incoming = state.incoming.clone();
    let served = state.served.clone();
    let path = format!("/sp/{token}");
    let deadline = Instant::now() + Duration::from_secs(minutes.clamp(1, 30) * 60);
    let payload = Arc::new(payload.into_bytes());
    std::thread::spawn(move || {
        while !stop.load(Ordering::SeqCst) && Instant::now() < deadline {
            let Ok(Some(mut req)) = server.recv_timeout(Duration::from_millis(400)) else { continue };
            let ok_path = req.url() == path;
            let resp = match (req.method(), ok_path) {
                (tiny_http::Method::Options, _) => tiny_http::Response::from_data(Vec::new()),
                (tiny_http::Method::Get, true) => {
                    *served.lock().unwrap() += 1;
                    tiny_http::Response::from_data(payload.as_ref().clone())
                }
                (tiny_http::Method::Post, true) => {
                    let mut body = String::new();
                    let limited = req.as_reader().take(400 * 1024 * 1024).read_to_string(&mut body);
                    if limited.is_ok() && !body.is_empty() {
                        *incoming.lock().unwrap() = Some(body);
                        tiny_http::Response::from_data(b"ok".to_vec())
                    } else {
                        tiny_http::Response::from_data(b"bad".to_vec()).with_status_code(400)
                    }
                }
                _ => tiny_http::Response::from_data(b"not found".to_vec()).with_status_code(404),
            };
            let _ = req.respond(cors(resp));
        }
    });
    Ok(TransferInfo { ips: lan_ips(), port })
}

#[derive(Serialize)]
struct TransferStatus {
    served: u32,
    incoming: Option<String>,
}
#[tauri::command]
fn transfer_poll(state: State<'_, Transfer>) -> TransferStatus {
    TransferStatus { served: *state.served.lock().unwrap(), incoming: state.incoming.lock().unwrap().take() }
}
#[tauri::command]
fn transfer_stop(state: State<'_, Transfer>) {
    if let Some(s) = state.stop.lock().unwrap().take() {
        s.store(true, Ordering::SeqCst);
    }
}

/// the other side: fetch the package / send ours (plain HTTP on the local network, from Rust — no WebView limits)
#[tauri::command]
async fn transfer_get(url: String) -> Result<String, String> {
    if !url.starts_with("http://") {
        return Err("Invalid transfer address".into());
    }
    let c = reqwest::Client::builder().timeout(Duration::from_secs(120)).build().map_err(err)?;
    let r = c.get(&url).send().await.map_err(err)?;
    if !r.status().is_success() {
        return Err(format!("HTTP {}", r.status().as_u16()));
    }
    r.text().await.map_err(err)
}
#[tauri::command]
async fn transfer_post(url: String, body: String) -> Result<(), String> {
    if !url.starts_with("http://") {
        return Err("Invalid transfer address".into());
    }
    let c = reqwest::Client::builder().timeout(Duration::from_secs(300)).build().map_err(err)?;
    let r = c.post(&url).header("Content-Type", "text/plain").body(body).send().await.map_err(err)?;
    if !r.status().is_success() {
        return Err(format!("HTTP {}", r.status().as_u16()));
    }
    Ok(())
}

#[tauri::command]
fn platform_info() -> serde_json::Value {
    serde_json::json!({ "os": std::env::consts::OS, "arch": std::env::consts::ARCH, "version": env!("CARGO_PKG_VERSION") })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();
    #[cfg(desktop)]
    {
        // one window only: a second start brings the open planner to the front (one database, no conflicts)
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| remind::show_window(app)))
            .plugin(tauri_plugin_autostart::Builder::new().arg("--hidden").app_name("School Planner").build());
    }
    builder = builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init());
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build()).plugin(tauri_plugin_process::init());
    }
    #[cfg(desktop)]
    {
        builder = builder.manage(window_place::WindowPlace::default());
    }
    builder
        .manage(Transfer::default())
        .manage(remind::Reminders::default())
        .manage(remind::Links::default())
        .setup(|app| {
            #[cfg(desktop)]
            window_place::restore(app.handle());
            remind::setup(app.handle());
            Ok(())
        })
        .on_window_event(|w, e| {
            projector::window_event(w, e);
            remind::window_event(w, e);
        })
        .invoke_handler(tauri::generate_handler![
            fetch_text, fs_list, fs_stat, fs_read_text, fs_read_b64, fs_write_text, fs_write_b64, fs_mkdir, fs_remove, open_html,
            transfer_start, transfer_poll, transfer_stop, transfer_get, transfer_post, platform_info,
            open_url, open_path, show_in_folder, open_copy,
            remind::remind_plan, remind::remind_now, remind::remind_opened, remind::background_set, remind::autostart_get, remind::autostart_set, remind::app_quit, remind::tray_links,
            projector::projector_screens, projector::projector_open, projector::projector_draw, projector::projector_close, projector::projector_key
        ])
        .run(tauri::generate_context!())
        .expect("error while running School Planner");
}
