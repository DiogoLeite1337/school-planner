//! The window on the beamer: a second screen gets a full window of its own, the planner stays where it is.
//! The page sends what is to be seen (src/pages/projector.js), dist/projector.html shows it and sends back the keys.

use tauri::{AppHandle, Manager};

const LABEL: &str = "projector";

fn main_js(app: &AppHandle, code: String) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.eval(code);
    }
}

/// how many screens the desktop has; a beamer that shows the same picture is not one of its own
#[tauri::command]
pub async fn projector_screens(app: AppHandle) -> usize {
    app.get_webview_window("main").and_then(|w| w.available_monitors().ok()).map(|m| m.len()).unwrap_or(1)
}

/// async: a window made inside a normal command blocks on Windows
#[tauri::command]
pub async fn projector_open(app: AppHandle, title: String) -> Result<(), String> {
    #[cfg(mobile)]
    let _ = (&app, &title);
    #[cfg(desktop)]
    {
        if let Some(w) = app.get_webview_window(LABEL) {
            return w.set_focus().map_err(|e| e.to_string());
        }
        let main = app.get_webview_window("main").ok_or("no window")?;
        let here = main.current_monitor().map_err(|e| e.to_string())?;
        let all = main.available_monitors().map_err(|e| e.to_string())?;
        let there = all.iter().position(|m| here.as_ref().map(|h| h.position() != m.position()).unwrap_or(true)).ok_or("one screen")?;
        let m = &all[there];
        let f = m.scale_factor();
        let (p, s) = (m.position().to_logical::<f64>(f), m.size().to_logical::<f64>(f));
        let w = tauri::WebviewWindowBuilder::new(&app, LABEL, tauri::WebviewUrl::App("projector.html".into()))
            .title(title)
            .position(p.x + 40.0, p.y + 40.0)
            .inner_size((s.width - 80.0).max(480.0), (s.height - 80.0).max(320.0))
            .skip_taskbar(true)
            .focused(false)
            .build()
            .map_err(|e| e.to_string())?;
        full(&w, m.position().x, m.position().y);
        let _ = main.set_focus();
    }
    Ok(())
}

/// Linux: only GTK can name the screen, on Wayland a program may not place its windows
#[cfg(target_os = "linux")]
fn full(w: &tauri::WebviewWindow, x: i32, y: i32) {
    use gtk::prelude::*;
    let win = w.clone();
    let _ = w.run_on_main_thread(move || {
        let Ok(g) = win.gtk_window() else { return };
        let screen = GtkWindowExt::screen(&g);
        let display = WidgetExt::display(&g);
        let n = (0..display.n_monitors()).find(|i| {
            display.monitor(*i).is_some_and(|m| {
                let (r, f) = (m.geometry(), m.scale_factor());
                (r.x() * f, r.y() * f) == (x, y) || (r.x(), r.y()) == (x, y)
            })
        });
        match (screen, n) {
            (Some(s), Some(n)) => g.fullscreen_on_monitor(&s, n),
            _ => g.fullscreen(),
        }
    });
}
#[cfg(all(desktop, not(target_os = "linux")))]
fn full(w: &tauri::WebviewWindow, _x: i32, _y: i32) {
    let _ = w.set_fullscreen(true);
}

#[tauri::command]
pub fn projector_draw(app: AppHandle, msg: serde_json::Value) -> Result<(), String> {
    let w = app.get_webview_window(LABEL).ok_or("closed")?;
    w.eval(format!("window.__proj && window.__proj({msg})")).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn projector_close(app: AppHandle) {
    #[cfg(desktop)]
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.destroy();
    }
    let _ = app;
}

/// a key pressed in the window on the beamer: the planner knows what it means
#[tauri::command]
pub fn projector_key(app: AppHandle, key: String) {
    let key = serde_json::to_string(&key).unwrap_or_default();
    main_js(&app, format!("window.__spProjKey && window.__spProjKey({key})"));
}

/// closed by hand: the planner has to know
pub fn window_event(w: &tauri::Window, e: &tauri::WindowEvent) {
    if w.label() == LABEL && matches!(e, tauri::WindowEvent::Destroyed) {
        main_js(w.app_handle(), "window.__spProjClosed && window.__spProjClosed()".into());
    }
}
