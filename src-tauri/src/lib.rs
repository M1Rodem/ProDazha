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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            commands::server::server_get,
            commands::items::load_items_index,
            commands::items::update_items_index,
            commands::updater::updater_check,
            commands::updater::updater_install
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
