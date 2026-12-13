//! Команды блока «Данные»: открыть папку данных, сохранить/загрузить конфиг файлом.

use serde_json::Value;
use tauri::{AppHandle, Manager};

/// Открыть папку, где хранятся данные приложения (хранилище WebView2)
#[tauri::command]
pub fn config_open_folder(app: AppHandle) -> Result<(), String> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("Путь данных: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    std::process::Command::new("explorer")
        .arg(&dir)
        .spawn()
        .map_err(|e| format!("Explorer: {e}"))?;
    Ok(())
}

/// Диалог сохранения: возвращает выбранный путь или null (отмена)
#[tauri::command]
pub async fn config_save_dialog() -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let file = rfd::FileDialog::new()
            .set_title("Сохранить конфиг ProDazha")
            .add_filter("ProDazha config (JSON)", &["json"])
            .set_file_name("prodazha-config.json")
            .save_file();
        Ok(file.map(|p| p.to_string_lossy().to_string()))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Записать JSON конфига в выбранный файл
#[tauri::command]
pub async fn config_save_file(path: String, content: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        std::fs::write(&path, content).map_err(|e| format!("Сохранение: {e}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Диалог загрузки: возвращает содержимое выбранного JSON-файла или null (отмена)
#[tauri::command]
pub async fn config_load_dialog() -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let file = rfd::FileDialog::new()
            .set_title("Загрузить конфиг ProDazha")
            .add_filter("ProDazha config (JSON)", &["json"])
            .pick_file();
        match file {
            Some(p) => std::fs::read_to_string(&p)
                .map(Some)
                .map_err(|e| format!("Чтение: {e}")),
            None => Ok(None),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Быстрая проверка структуры конфига (items + settings)
pub fn validate_config(raw: &str) -> Result<Value, String> {
    let parsed: Value =
        serde_json::from_str(raw).map_err(|e| format!("Некорректный JSON: {e}"))?;
    if parsed["items"].as_array().is_none() || parsed["settings"].is_null() {
        return Err("битый формат конфига".into());
    }
    Ok(parsed)
}
