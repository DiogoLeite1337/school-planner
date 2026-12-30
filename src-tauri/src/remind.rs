//! Notifications on computers, and the planner running on in the background.
//! The page decides what is worth a notification and when (src/app/remind-plan.js) and hands over the list; this file only keeps the
//! clock: timers of a hidden page are slowed down by the web engines, a thread here is not. Android does the same in Reminders.kt.

use serde::{Deserialize, Serialize};
use std::{
    collections::HashSet,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    time::{Duration, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager, State};

/// a button; `act` is only understood by the page (src/app/remind-actions.js)
#[derive(Deserialize, Serialize, Clone)]
pub struct Act {
    act: String,
    label: String,
}

#[derive(Deserialize, Clone)]
pub struct Item {
    key: String,
    /// when it is shown, and until when it still makes sense (computer asleep or switched on later); milliseconds
    at: i64,
    until: i64,
    title: String,
    #[serde(default)]
    body: String,
    /// where a click leads, understood by the page
    #[serde(default)]
    open: String,
    #[serde(default)]
    acts: Vec<Act>,
}

#[derive(Deserialize, Clone, Default)]
pub struct Labels {
    open: String,
    quit: String,
    running: String,
    running_text: String,
}

#[derive(Default)]
pub struct Reminders {
    plan: Mutex<Vec<Item>>,
    fired: Mutex<HashSet<String>>,
    /// clicked before the page was ready
    opened: Mutex<Option<String>>,
    labels: Mutex<Labels>,
    background: AtomicBool,
    told: AtomicBool,
}

/// a line in the menu of the tray icon; empty = a line between two groups
#[derive(Deserialize, Clone, PartialEq)]
pub struct Link {
    open: String,
    label: String,
}
#[derive(Default)]
pub struct Links(Mutex<Vec<Link>>);

fn now_ms() -> i64 {
    UNIX_EPOCH.elapsed().map(|d| d.as_millis() as i64).unwrap_or(0)
}
fn js(app: &AppHandle, code: String) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.eval(code);
    }
}
fn quoted<T: serde::Serialize>(v: &T) -> String {
    serde_json::to_string(v).unwrap_or_else(|_| "null".into())
}

pub fn show_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        #[cfg(desktop)]
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}
fn clicked(app: &AppHandle, open: String) {
    show_window(app);
    if open.is_empty() {
        return;
    }
    *app.state::<Reminders>().opened.lock().unwrap() = Some(open);
    js(app, "window.__spOpened && window.__spOpened()".into());
}

/// a button was pressed: the page does it, the window stays where it is
fn pressed(app: &AppHandle, act: &str, note: &serde_json::Value) {
    js(app, format!("window.__spAct && window.__spAct({}, {})", quoted(&act), quoted(note)));
}
fn note(title: &str, body: &str, open: &str, acts: &[Act]) -> serde_json::Value {
    serde_json::json!({ "title": title, "body": body, "open": open, "acts": acts, "ch": "due" })
}

/// Linux: sent directly, with the name and icon of the planner (the notification plugin only knows the name of the program file)
#[cfg(target_os = "linux")]
fn show(app: &AppHandle, title: &str, body: &str, open: &str, acts: &[Act]) {
    let icon = app.path().app_cache_dir().ok().map(|d| d.join("notification.png"));
    if let Some(p) = icon.as_ref().filter(|p| !p.exists()) {
        let _ = std::fs::create_dir_all(p.parent().unwrap());
        let _ = std::fs::write(p, include_bytes!("../icons/128x128.png"));
    }
    // the notification servers read a little HTML in the text
    let plain = |s: &str| s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;");
    let mut n = notify_rust::Notification::new();
    n.appname("School Planner").summary(title).body(&plain(body)).action("default", "");
    for a in acts {
        n.action(&a.act, &a.label);
    }
    if let Some(p) = icon {
        n.icon(&p.to_string_lossy());
    }
    n.hint(notify_rust::Hint::DesktopEntry("School Planner".into()));
    let (app, open, all) = (app.clone(), open.to_owned(), note(title, body, open, acts));
    std::thread::spawn(move || {
        if let Ok(h) = n.show() {
            h.wait_for_action(|a| match a {
                "default" => clicked(&app, open),
                "__closed" => {}
                a => pressed(&app, a, &all),
            });
        }
    });
}
#[cfg(not(target_os = "linux"))]
fn show(app: &AppHandle, title: &str, body: &str, open: &str, acts: &[Act]) {
    use tauri_plugin_notification::{Action, ActionType, NotificationExt};
    let mut n = app.notification().builder().title(title).body(body).extra("open", open).extra("note", note(title, body, open, acts));
    if !acts.is_empty() {
        // the buttons are registered as a set; notifications with the same buttons share it
        let id = acts.iter().map(|a| a.act.as_str()).collect::<Vec<_>>().join("\n");
        let set = ActionType::builder(&id).actions(acts.iter().map(|a| Action::builder(&a.act, &a.label).build()).collect()).build();
        if app.notification().register_action_types(vec![set]).is_ok() {
            n = n.action_type_id(id);
        }
    }
    let _ = n.show();
}

/// what is due now is shown and reported to the page, which remembers it
fn check(app: &AppHandle) {
    let st = app.state::<Reminders>();
    let now = now_ms();
    let due: Vec<Item> = {
        let mut plan = st.plan.lock().unwrap();
        let (hit, rest): (Vec<Item>, Vec<Item>) = plan.drain(..).partition(|x| x.at <= now);
        *plan = rest;
        hit
    };
    if due.is_empty() {
        return;
    }
    let mut keys = vec![];
    for x in due {
        if !st.fired.lock().unwrap().insert(x.key.clone()) {
            continue;
        }
        if now <= x.until {
            show(app, &x.title, &x.body, &x.open, &x.acts);
        }
        keys.push(x.key);
    }
    js(app, format!("window.__spFired && window.__spFired({})", quoted(&keys)));
}

pub fn setup(app: &AppHandle) {
    if cfg!(mobile) {
        return;
    }
    #[cfg(not(any(target_os = "linux", mobile)))]
    {
        use tauri_plugin_notification::NotificationExt;
        let a = app.clone();
        let _ = app.notification().on_action(move |p| {
            if p.action_id() != "tap" {
                if let Some(note) = p.notification().and_then(|n| n.extra().get("note")) {
                    pressed(&a, p.action_id(), note);
                }
                return;
            }
            let open = p.notification().and_then(|n| n.extra().get("open")).and_then(|v| v.as_str()).unwrap_or("").to_owned();
            clicked(&a, open);
        });
    }
    // started with the computer: in the background, the window comes with the tray icon or a second start
    if std::env::args().any(|a| a == "--hidden") {
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.hide();
        }
    }
    let app = app.clone();
    std::thread::spawn(move || {
        // the program file may have been moved or renamed since the autostart was switched on
        #[cfg(desktop)]
        {
            use tauri_plugin_autostart::ManagerExt;
            if app.autolaunch().is_enabled().unwrap_or(false) && app.autolaunch().enable().is_ok() {
                quote_autostart(&app);
            }
        }
        let mut n = 0u32;
        loop {
            std::thread::sleep(Duration::from_secs(10));
            check(&app);
            #[cfg(desktop)]
            crate::window_place::save(&app);
            n += 1;
            if n % 30 == 0 {
                js(&app, "window.__spTick && window.__spTick()".into()); // every 5 minutes: calendars, new day
            }
        }
    });
}

pub fn window_event(w: &tauri::Window, e: &tauri::WindowEvent) {
    let tauri::WindowEvent::CloseRequested { api, .. } = e else { return };
    if w.label() != "main" {
        return;
    }
    let app = w.app_handle();
    #[cfg(desktop)]
    crate::window_place::save(app);
    crate::projector::projector_close(app.clone()); // never alone on the beamer
    let st = app.state::<Reminders>();
    if !st.background.load(Ordering::SeqCst) {
        return;
    }
    api.prevent_close();
    js(app, "window.__spHidden && window.__spHidden()".into());
    let _ = w.hide();
    // said once per start, otherwise nobody knows that the planner still runs
    if !st.told.swap(true, Ordering::SeqCst) {
        let l = st.labels.lock().unwrap().clone();
        if !l.running.is_empty() {
            show(app, &l.running, &l.running_text, "", &[]);
        }
    }
}

#[tauri::command]
pub fn remind_plan(app: AppHandle, st: State<'_, Reminders>, items: Vec<Item>) {
    *st.plan.lock().unwrap() = items.into_iter().filter(|x| !x.key.is_empty() && x.until >= x.at).take(500).collect();
    // answer first, then show: the page is waiting for this call
    std::thread::spawn(move || check(&app));
}
#[tauri::command]
pub fn remind_now(app: AppHandle, title: String, body: String, open: String, acts: Option<Vec<Act>>) {
    show(&app, &title, &body, &open, &acts.unwrap_or_default());
}
#[tauri::command]
pub fn remind_opened(st: State<'_, Reminders>) -> Option<String> {
    st.opened.lock().unwrap().take()
}

/// closing the window hides it; a tray icon brings it back
#[tauri::command]
pub fn background_set(app: AppHandle, st: State<'_, Reminders>, on: bool, told: bool, labels: Labels) -> Result<(), String> {
    *st.labels.lock().unwrap() = labels.clone();
    st.background.store(on, Ordering::SeqCst);
    if told {
        st.told.store(true, Ordering::SeqCst);
    }
    #[cfg(desktop)]
    tray(&app, on, labels)?;
    let _ = app;
    Ok(())
}

/// the next lesson and the short ways stand above “Open” and “Quit”
#[cfg(desktop)]
fn tray_menu(h: &AppHandle, l: &Labels) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
    let menu = Menu::new(h)?;
    let links = h.state::<Links>().0.lock().unwrap().clone();
    for x in &links {
        if x.open.is_empty() {
            menu.append(&PredefinedMenuItem::separator(h)?)?;
        } else {
            // “&” would make the next letter a shortcut
            menu.append(&MenuItem::with_id(h, format!("go {}", x.open), x.label.replace('&', "&&"), true, None::<&str>)?)?;
        }
    }
    if !links.is_empty() {
        menu.append(&PredefinedMenuItem::separator(h)?)?;
    }
    menu.append(&MenuItem::with_id(h, "open", &l.open, true, None::<&str>)?)?;
    menu.append(&MenuItem::with_id(h, "quit", &l.quit, true, None::<&str>)?)?;
    Ok(menu)
}

/// new lines for the menu of the tray icon (src/app/quick-links.js)
#[tauri::command]
pub fn tray_links(app: AppHandle, st: State<'_, Links>, links: Vec<Link>) {
    let links: Vec<Link> = links.into_iter().take(12).collect();
    {
        let mut now = st.0.lock().unwrap();
        if *now == links {
            return;
        }
        *now = links;
    }
    #[cfg(desktop)]
    {
        let h = app.clone();
        let _ = app.run_on_main_thread(move || {
            let l = h.state::<Reminders>().labels.lock().unwrap().clone();
            if let (Some(t), Ok(m)) = (h.tray_by_id("main"), tray_menu(&h, &l)) {
                let _ = t.set_menu(Some(m));
            }
        });
    }
    let _ = app;
}

#[cfg(desktop)]
fn tray(app: &AppHandle, on: bool, l: Labels) -> Result<(), String> {
    let h = app.clone();
    app.run_on_main_thread(move || {
        let _ = h.remove_tray_by_id("main");
        if !on {
            return;
        }
        let build = || -> tauri::Result<()> {
            use tauri::{
                tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
            };
            let menu = tray_menu(&h, &l)?;
            let mut t = TrayIconBuilder::with_id("main").tooltip("School Planner").menu(&menu).show_menu_on_left_click(false);
            if let Some(i) = h.default_window_icon() {
                t = t.icon(i.clone());
            }
            t.on_menu_event(|app, e| match e.id().as_ref() {
                "open" => show_window(app),
                "quit" => quit_soon(app),
                x => {
                    if let Some(open) = x.strip_prefix("go ") {
                        clicked(app, open.to_owned());
                    }
                }
            })
            .on_tray_icon_event(|t, e| {
                if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                    show_window(t.app_handle());
                }
            })
            .build(&h)?;
            Ok(())
        };
        // a desktop without a tray (GNOME): the planner still runs, starting it again shows the window
        if let Err(e) = build() {
            eprintln!("tray icon: {e}");
        }
    })
    .map_err(|e| e.to_string())
}

/// the page saves first and then calls app_quit; if it does not answer, the planner closes anyway
#[cfg(desktop)]
fn quit_soon(app: &AppHandle) {
    js(app, "window.__spQuit && window.__spQuit()".into());
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(4));
        app.exit(0);
    });
}
#[tauri::command]
pub fn app_quit(app: AppHandle) {
    app.exit(0);
}

/// Linux: a program path with spaces (“School Planner_10.18.AppImage”) has to be in quotes in the autostart file
#[cfg(desktop)]
fn quote_autostart(app: &AppHandle) {
    #[cfg(target_os = "linux")]
    if let Ok(f) = app.path().config_dir().map(|d| d.join("autostart").join("School Planner.desktop")) {
        if let Ok(text) = std::fs::read_to_string(&f) {
            let fixed: Vec<String> = text
                .lines()
                .map(|l| match l.strip_prefix("Exec=").and_then(|x| x.strip_suffix(" --hidden")) {
                    Some(p) if p.contains(' ') && !p.starts_with('"') => format!("Exec=\"{p}\" --hidden"),
                    _ => l.to_owned(),
                })
                .collect();
            let _ = std::fs::write(&f, fixed.join("\n") + "\n");
        }
    }
    let _ = app;
}

#[tauri::command]
pub fn autostart_get(app: AppHandle) -> bool {
    #[cfg(desktop)]
    {
        use tauri_plugin_autostart::ManagerExt;
        return app.autolaunch().is_enabled().unwrap_or(false);
    }
    #[cfg(mobile)]
    {
        let _ = app;
        false
    }
}
#[tauri::command]
pub fn autostart_set(app: AppHandle, on: bool) -> Result<(), String> {
    #[cfg(desktop)]
    {
        use tauri_plugin_autostart::ManagerExt;
        let a = app.autolaunch();
        return if on { a.enable().map(|_| quote_autostart(&app)) } else { a.disable() }.map_err(|e| e.to_string());
    }
    #[cfg(mobile)]
    {
        let _ = (app, on);
        Ok(())
    }
}
