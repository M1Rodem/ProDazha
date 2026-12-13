//! Команды автообновления.

use serde_json::Value;
use tauri::AppHandle;

use crate::services::updater;

/// Проверка последнего релиза на GitHub
#[tauri::command]
pub async fn updater_check(
    current_version: String,
    token: Option<String>,
) -> Result<Value, String> {
    updater::check(&current_version, token.as_deref())
        .await
        .map_err(|e| e.to_string())
}

/// Скачать установщик релиза и запустить тихую установку; приложение закроется
/// и перезапустится установщиком (/R)
#[tauri::command]
pub async fn updater_install(
    app: AppHandle,
    url: String,
    token: Option<String>,
) -> Result<String, String> {
    updater::install(&app, &url, token.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    Ok("launched".into())
}
