//! Сервис данных рынка: транспорт к серверу ProDazha.
//! Ключи и логика источников данных — на сервере, клиент только получает ответ.

use serde_json::Value;

use crate::infra::config::SERVER_URL;
use crate::infra::http::{client_for, err_chain, invalidate};

/// GET-запрос к серверу ProDazha с ретраями (3 попытки, при сбое инвалидируется DNS).
pub async fn get(endpoint: &str) -> Result<Value, String> {
    let url = format!(
        "{}/{}",
        SERVER_URL.trim_end_matches('/'),
        endpoint.trim_start_matches('/')
    );

    let mut last_err = String::new();
    let mut resp = None;
    for attempt in 1..=3u8 {
        let client = match client_for(SERVER_URL, attempt > 1).await {
            Ok(c) => c,
            Err(e) => {
                last_err = e;
                break;
            }
        };

        match client.get(&url).send().await {
            Ok(r) => {
                resp = Some(r);
                break;
            }
            Err(e) => {
                last_err = err_chain(&e);
                invalidate(SERVER_URL);
                if attempt < 3 {
                    tokio::time::sleep(std::time::Duration::from_millis(400)).await;
                }
            }
        }
    }

    let resp = resp.ok_or_else(|| format!("Ошибка сети после 3 попыток: {last_err}"))?;

    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|e| format!("Ошибка чтения ответа: {}", err_chain(&e)))?;

    if !status.is_success() {
        let short: String = text.chars().take(300).collect();
        return Err(format!("API вернул {status}: {short}"));
    }

    serde_json::from_str(&text).map_err(|e| format!("Некорректный JSON: {e}"))
}
