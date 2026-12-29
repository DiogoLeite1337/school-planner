//! The window opens as large as it was left, and at the same place (on Wayland the desktop alone decides about the place).

use serde::{Deserialize, Serialize};
use std::{path::PathBuf, sync::Mutex};
use tauri::{AppHandle, LogicalSize, Manager, PhysicalPosition, WebviewWindow};

/// size without the scaling of the screen, place in real pixels
#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Debug)]
struct Place {
    w: f64,
    h: f64,
    x: i32,
    y: i32,
    max: bool,
}

#[derive(Default)]
pub struct WindowPlace {
    saved: Mutex<Option<Place>>,
    /// what was asked for at the start, and what the desktop made of it: some count the title bar in. Without this difference the
    /// window would grow a little with every start.
    asked: Mutex<Option<(f64, f64)>>,
    got: Mutex<Option<(f64, f64)>>,
}

fn file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("window.json"))
}

fn size(w: &WebviewWindow) -> Option<(f64, f64)> {
    let s = w.inner_size().ok()?.to_logical::<f64>(w.scale_factor().ok()?);
    Some((s.width.round(), s.height.round()))
}

pub fn restore(app: &AppHandle) {
    let Some(w) = app.get_webview_window("main") else { return };
    let Some(p) = file(app).and_then(|f| std::fs::read_to_string(f).ok()).and_then(|s| serde_json::from_str::<Place>(&s).ok()) else { return };
    let screens = w.available_monitors().unwrap_or_default();
    // not larger than the largest screen that is there today
    let most = screens.iter().map(|m| m.size().to_logical::<f64>(m.scale_factor())).fold((800.0f64, 600.0f64), |a, s| (a.0.max(s.width), a.1.max(s.height)));
    let (pw, ph) = (p.w.clamp(380.0, most.0), p.h.clamp(520.0f64.min(most.1), most.1));
    let _ = w.set_size(LogicalSize::new(pw, ph));
    // the screen it stood on may be gone: enough of the title has to be in sight
    let seen = screens.iter().any(|m| {
        let (o, s) = (m.position(), m.size());
        p.x + 200 > o.x && p.x + 100 < o.x + s.width as i32 && p.y >= o.y - 10 && p.y + 60 < o.y + s.height as i32
    });
    if seen {
        let _ = w.set_position(PhysicalPosition::new(p.x, p.y));
    }
    if p.max {
        let _ = w.maximize();
    }
    let st = app.state::<WindowPlace>();
    *st.asked.lock().unwrap() = Some((pw, ph));
    *st.saved.lock().unwrap() = Some(p);
}

/// every few seconds, and when the window closes
pub fn save(app: &AppHandle) {
    let Some(w) = app.get_webview_window("main") else { return };
    if !w.is_visible().unwrap_or(false) || w.is_minimized().unwrap_or(true) || w.is_fullscreen().unwrap_or(true) {
        return;
    }
    let st = app.state::<WindowPlace>();
    let max = w.is_maximized().unwrap_or(false);
    let before = *st.saved.lock().unwrap();
    let Some((mut width, mut height)) = size(&w) else { return };
    let pos = w.outer_position().map(|p| (p.x, p.y)).unwrap_or((0, 0));
    let place = if max {
        // the size before it was maximized is the one to go back to
        let b = before.unwrap_or(Place { w: 1360.0, h: 860.0, x: pos.0, y: pos.1, max });
        Place { max, ..b }
    } else {
        if let Some(asked) = *st.asked.lock().unwrap() {
            let got = *st.got.lock().unwrap().get_or_insert((width, height));
            let (dw, dh) = (got.0 - asked.0, got.1 - asked.1);
            if dw.abs() < 90.0 && dh.abs() < 90.0 {
                width -= dw;
                height -= dh;
            }
        }
        Place { w: width, h: height, x: pos.0, y: pos.1, max }
    };
    if before == Some(place) || place.w < 200.0 || place.h < 200.0 {
        return;
    }
    if let Some(f) = file(app) {
        let _ = f.parent().map(std::fs::create_dir_all);
        if std::fs::write(&f, serde_json::to_string(&place).unwrap_or_default()).is_ok() {
            *st.saved.lock().unwrap() = Some(place);
        }
    }
}
