//! Сервис обновлений: проверка релизов GitHub + тихая установка с автозапуском.

use serde_json::{json, Value};
use std::time::Duration;

use crate::domain::error::UpdaterError;
use crate::infra::github::{download, fetch_latest_release};

/// Репозиторий, откуда апдейтер берёт релизы
pub const UPDATE_REPO: &str = "M1Rodem/ProDazha";

pub fn version_gt(a: &str, b: &str) -> bool {
    let parse = |s: &str| -> Vec<u64> {
        s.trim()
            .trim_start_matches('v')
            .split('.')
            .map(|p| p.trim().parse::<u64>().unwrap_or(0))
            .collect()
    };
    let a = parse(a);
    let b = parse(b);
    for i in 0..3 {
        let av = a.get(i).copied().unwrap_or(0);
        let bv = b.get(i).copied().unwrap_or(0);
        if av != bv {
            return av > bv;
        }
    }
    false
}

/// Проверка последнего релиза: возвращает структуру для фронтенда
pub async fn check(
    current_version: &str,
    token: Option<&str>,
) -> Result<Value, UpdaterError> {
    let release = fetch_latest_release(token).await?;
    let tag = release["tag_name"]
        .as_str()
        .unwrap_or("")
        .trim_start_matches('v')
        .to_string();
    let name = release["name"].as_str().unwrap_or("").to_string();
    let notes = release["body"].as_str().unwrap_or("").to_string();
    let download_url = release["assets"]
        .as_array()
        .and_then(|assets| {
            assets
                .iter()
                .find(|a| {
                    a["name"]
                        .as_str()
                        .map(|n| n.ends_with("x64-setup.exe"))
                        .unwrap_or(false)
                })
                .and_then(|a| a["browser_download_url"].as_str())
                .map(|s| s.to_string())
        });

    let update_available = version_gt(&tag, current_version);

    Ok(json!({
        "current": current_version,
        "latest": tag,
        "update_available": update_available,
        "release_name": name,
        "notes": notes,
        "download_url": download_url,
        "asset_found": download_url.is_some(),
    }))
}

/// Скачать установщик релиза и запустить тихую установку; приложение закроется,
/// установщик сам перезапустит приложение (флаг /R).
pub async fn install(app: &tauri::AppHandle, url: &str, token: Option<&str>) -> Result<(), UpdaterError> {
    let bytes = download(url, token).await?;

    if bytes.len() < 100_000 {
        return Err(UpdaterError::SuspiciousFile);
    }

    let path = std::env::temp_dir().join("prodazha-update-setup.exe");
    std::fs::write(&path, &bytes).map_err(|e| UpdaterError::Save(e.to_string()))?;

    // тихая установка NSIS: /S — без вопросов, /R — запустить приложение после установки
    std::process::Command::new(&path)
        .arg("/S")
        .arg("/R")
        .spawn()
        .map_err(|e| UpdaterError::Spawn(e.to_string()))?;

    // дать фронту секунду показать сообщение, затем закрыть приложение
    let app2 = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(1500)).await;
        app2.exit(0);
    });

    Ok(())
}
