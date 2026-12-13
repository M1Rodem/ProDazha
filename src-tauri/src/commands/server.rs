//! Команда транспорта к серверу ProDazha.

use serde_json::Value;

use crate::services::server;

/// GET к серверу ProDazha (CORS и DNS спрятаны в бэкенде)
#[tauri::command]
pub async fn server_get(endpoint: String) -> Result<Value, String> {
    server::get(&endpoint).await
}
