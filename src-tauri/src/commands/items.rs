//! Команды каталога предметов.

use serde_json::Value;
use tauri::AppHandle;

use crate::services::items_index;

/// Каталог предметов: сохранённый индекс + встроенный (сохранённый перекрывает)
#[tauri::command]
pub fn load_items_index(app: AppHandle) -> Result<Value, String> {
    items_index::load(&app)
}

/// Обновляет индекс предметов с GitHub: дерево файлов → докачка новых JSON → слияние.
#[tauri::command]
pub async fn update_items_index(app: AppHandle) -> Result<Value, String> {
    items_index::update(&app).await
}
