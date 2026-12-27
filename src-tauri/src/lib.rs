//! ProDazha — торговый терминал для трейдеров STALZONE.
//!
//! Слоистая архитектура бэкенда:
//! - `commands`  — транспортный слой: Tauri-команды (приём параметров → сервис → ответ)
//! - `services`  — бизнес-логика: обновления, каталог предметов, сервер данных
//! - `infra`     — адаптеры: HTTP-транспорт с DNS-кешем, GitHub, конфиг адресов
//! - `domain`    — типизированные ошибки ядра (thiserror)

mod commands;
mod domain;
mod infra;
mod services;

use tauri::{AppHandle, Manager};

use sysinfo::System;

/// Убить осиротевшие WebView2-процессы предыдущего запуска:
/// при жёстком убийстве приложения msedgewebview2 остаются висеть и держат
/// блокировку папки данных — новый запуск получает чёрный экран.
/// Вызывается ДО создания своего WebView, поэтому задевает только «мертвецов».
fn kill_orphaned_webviews() {
    let mut sys = System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
    for (pid, proc) in sys.processes() {
        let name = proc.name().to_string_lossy().to_lowercase();
        let cmd = proc
            .cmd()
            .iter()
            .map(|a| a.to_string_lossy())
            .collect::<Vec<_>>()
            .join(" ");
        if name.contains("msedgewebview2") && cmd.contains("com.staro.prodazhnik") {
            let _ = proc.kill();
            let _ = pid; // для отладки при необходимости
        }
    }
}

// ── Suspend/Resume WebView2 (v1.0.9, docs/BACKLOG.md): спрятанное в трей окно
//    замирает почти в ноль памяти; перед показом — будим. Windows-only. ──

#[cfg(target_os = "windows")]
mod webview_memory {
    use tauri::{AppHandle, Manager};
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL, ICoreWebView2_3, ICoreWebView2_19,
        ICoreWebView2TrySuspendCompletedHandler,
    };
    use webview2_com::TrySuspendCompletedHandler;
    use windows_core::Interface as _;

    /// Усыпить renderer: COM-невидимость + цель по памяти = LOW + TrySuspend.
    /// TrySuspend возвращает ошибку, если контроллер IsVisible=TRUE — поэтому
    /// сначала явно гасим видимость контроллера (hide() прячет лишь нативное окно).
    /// Диагностика пишется в %TEMP%\prodazha_suspend_debug.txt (временно, до приёмки).
    pub fn suspend(app: &AppHandle) {
        let _ = app.get_webview_window("main").map(|w| {
            w.with_webview(move |webview| unsafe {
                let controller = webview.controller();
                let _ = controller.SetIsVisible(false);
                let core = match controller.CoreWebView2() {
                    Ok(c) => c,
                    Err(e) => {
                        let _ = std::fs::write(
                            std::env::temp_dir().join("prodazha_suspend_debug.txt"),
                            format!("CORE GETTER FAIL: {e:?}"),
                        );
                        return;
                    }
                };
                let r_low = core
                    .cast::<ICoreWebView2_19>()
                    .and_then(|w19| {
                        w19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL(1))
                    });
                let handler = TrySuspendCompletedHandler::create(Box::new(
                    move |error_code, ok| {
                        let _ = std::fs::write(
                            std::env::temp_dir().join("prodazha_suspend_debug.txt"),
                            format!("COMPLETE: hr={error_code:?} ok={ok:?}"),
                        );
                        Ok(())
                    },
                ));
                let r_susp = core
                    .cast::<ICoreWebView2_3>()
                    .and_then(|w3| w3.TrySuspend(&handler));
                let r_susp2 = core.cast::<ICoreWebView2_3>().and_then(|w3| {
                    let mut flag = windows_core::BOOL::default();
                    let r = w3.IsSuspended(&mut flag);
                    r.map(|_| flag.0 != 0)
                });
                let _ = std::fs::write(
                    std::env::temp_dir().join("prodazha_suspend_debug.txt"),
                    format!("low={r_low:?}\nsuspend={r_susp:?}\nis_suspended={r_susp2:?}"),
                );
            })
        });
    }

    /// Разбудить renderer перед показом окна: Resume + COM-видимость + Normal.
    pub fn resume(app: &AppHandle) {
        let _ = app.get_webview_window("main").map(|w| {
            w.with_webview(move |webview| unsafe {
                let controller = webview.controller();
                let core = match controller.CoreWebView2() {
                    Ok(c) => c,
                    Err(_) => return,
                };
                if let Ok(w3) = core.cast::<ICoreWebView2_3>() {
                    let _ = w3.Resume();
                }
                if let Ok(w19) = core.cast::<ICoreWebView2_19>() {
                    let _ =
                        w19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL(0));
                }
                let _ = controller.SetIsVisible(true);
            })
        });
    }
}

#[cfg(not(target_os = "windows"))]
mod webview_memory {
    use tauri::AppHandle;
    pub fn suspend(_app: &AppHandle) {}
    pub fn resume(_app: &AppHandle) {}
}

/// Фронтенд вызывает после скрытия окна в трей (автобэкап делается до hide)
#[tauri::command]
fn tray_suspend(app: AppHandle) {
    webview_memory::suspend(&app);
}

/// Rust вызывает при любом показе окна (трей/single-instance)
#[tauri::command]
fn tray_resume(app: AppHandle) {
    webview_memory::resume(&app);
}

fn show_and_focus(app: &tauri::AppHandle) {
    // сначала будим renderer, потом показываем
    webview_memory::resume(app);
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    kill_orphaned_webviews();

    // хэндл приложения для single-instance: повторный запуск показывает окно
    // (актуально, когда окно спрятано в трее)
    let handle_cell: std::sync::Arc<std::sync::Mutex<Option<tauri::AppHandle>>> =
        std::sync::Arc::new(std::sync::Mutex::new(None));
    let handle_for_plugin = handle_cell.clone();
    let handle_for_setup = handle_cell.clone();

    tauri::Builder::default()
        // второй экземпляр приложения не запускается: окно первого показывается и ловит фокус
        // (двойной запуск блокировал папку данных WebView2 -> чёрный экран)
        .plugin(tauri_plugin_single_instance::init(
            move |_args, _cwd, _pid| {
                if let Some(app) = handle_for_plugin.lock().ok().and_then(|g| g.clone()) {
                    show_and_focus(&app);
                }
            },
        ))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            commands::server::server_get,
            commands::items::load_items_index,
            commands::items::update_items_index,
            commands::updater::updater_check,
            commands::updater::updater_install,
            commands::config::config_open_folder,
            commands::config::config_save_dialog,
            commands::config::config_save_file,
            commands::config::config_load_dialog,
            commands::config::export_csv_dialog,
            commands::config::backups_create,
            commands::config::backups_list,
            commands::config::backups_restore,
            commands::config::backups_delete,
            tray_suspend,
            tray_resume
        ])
        .setup(move |app| {
            // сохраняем хэндл для single-instance
            *handle_for_setup.lock().unwrap() = Some(app.handle().clone());

            // TODO(v1.0.9): suspend/resume WebView2 при скрытии в трей — см. docs/BACKLOG.md
            // (SetMemoryUsageTargetLevel(LOW) + TrySuspend после hide(), Resume перед show():
            // в трее ~40 МБ вместо ~134)

            // иконка в трее: ЛКМ — показать/фокус, ПКМ — меню (Открыть / Выход)
            use tauri::{
                menu::{Menu, MenuItem},
                tray::TrayIconBuilder,
            };
            let open_item = MenuItem::with_id(app, "open", "Открыть ProDazha", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &quit_item])?;
            TrayIconBuilder::with_id("prodazha-tray")
                .icon(app.default_window_icon().cloned().unwrap())
                .tooltip("ProDazha")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_tray_icon_event(|tray, event| {
                    if let tauri::tray::TrayIconEvent::Click {
                        button: tauri::tray::MouseButton::Left,
                        button_state: tauri::tray::MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_and_focus(tray.app_handle());
                    }
                })
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_and_focus(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
