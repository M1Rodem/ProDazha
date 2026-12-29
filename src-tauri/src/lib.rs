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
mod migration;
mod services;

use tauri::{AppHandle, Manager};

use sysinfo::System;

/// Осиротевший WebView2-процесс ProDazha (старый или новый путь данных)
fn is_our_webview(proc: &sysinfo::Process) -> bool {
    let name = proc.name().to_string_lossy().to_lowercase();
    if !name.contains("msedgewebview2") {
        return false;
    }
    let cmd = proc
        .cmd()
        .iter()
        .map(|a| a.to_string_lossy())
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase();
    // профиль WebView2 старого (`com.staro.prodazhnik`) и нового (`ProDazha`)
    // пути данных; именно `\EBWebView`, чтобы не задеть установочную папку
    // и профили других приложений
    cmd.contains("com.staro.prodazhnik\\ebwebview")
        || cmd.contains("com.staro.prodazhnik/ebwebview")
        || cmd.contains("\\prodazha\\ebwebview")
        || cmd.contains("/prodazha/ebwebview")
}

/// Убить осиротевшие WebView2-процессы предыдущего запуска:
/// при жёстком убийстве приложения msedgewebview2 остаются висеть и держат
/// блокировку папки данных — новый запуск получает чёрный экран.
/// Вызывается ДО создания своего WebView, поэтому задевает только «мертвецов».
fn kill_orphaned_webviews() {
    let mut sys = System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);

    let mut killed = false;
    for proc in sys.processes().values() {
        if is_our_webview(proc) && proc.kill() {
            killed = true;
        }
    }
    if !killed {
        return;
    }

    // TerminateProcess асинхронен — ждём, пока процессы реально завершатся
    // и отпустят файлы EBWebView (иначе миграция данных может не найти файлы свободными).
    for _ in 0..40 {
        std::thread::sleep(std::time::Duration::from_millis(50));
        sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
        if !sys.processes().values().any(is_our_webview) {
            break;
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
    };
    use webview2_com::TrySuspendCompletedHandler;
    use windows_core::Interface as _;

    /// Усыпить renderer: цель по памяти = LOW + TrySuspend.
    /// TrySuspend требует контроллер IsVisible=FALSE — сначала гасим видимость.
    pub fn suspend(app: &AppHandle) {
        let _ = app.get_webview_window("main").map(|w| {
            w.with_webview(move |webview| unsafe {
                let controller = webview.controller();
                let _ = controller.SetIsVisible(false);
                if let Ok(core) = controller.CoreWebView2() {
                    let _ = core.cast::<ICoreWebView2_19>().and_then(|w19| {
                        w19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL(1))
                    });
                    let handler = TrySuspendCompletedHandler::create(Box::new(|_error_code, _ok| Ok(())));
                    let _ = core.cast::<ICoreWebView2_3>().and_then(|w3| w3.TrySuspend(&handler));
                }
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
                    let _ = w19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL(0));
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

    // Одноразовый перенос данных со старого identifier (`com.staro.prodazhnik`)
    // в новый (`ProDazha`) при обновлении до 1.1.1. Выполняется до создания
    // WebView2, чтобы приложение сразу открылось на новом пути со старыми данными.
    if let Err(e) = migration::migrate_legacy_data() {
        // Не запускаемся с пустым профилем, иначе старые данные потеряются:
        // просим закрыть старую версию и повторить запуск.
        rfd::MessageDialog::new()
            .set_level(rfd::MessageLevel::Error)
            .set_title("ProDazha")
            .set_description(format!(
                "Не удалось перенести данные из старой папки в новую:\n\n{e}\n\nЗакройте старую версию ProDazha и запустите приложение снова."
            ))
            .show();
        std::process::exit(1);
    }
    migration::migrate_roaming_cache();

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
            commands::config::backups_open_folder,
            tray_suspend,
            tray_resume
        ])
        .setup(move |app| {
            // сохраняем хэндл для single-instance
            *handle_for_setup.lock().unwrap() = Some(app.handle().clone());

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
