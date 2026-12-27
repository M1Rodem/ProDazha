//! Сервис каталога предметов: встроенный индекс + докачка новых предметов с GitHub.

use futures::future::join_all;
use serde_json::Value;
use tauri::Manager;

use crate::infra::config::{GITHUB_DB, GITHUB_RAW};
use crate::infra::http::{client_for, err_chain};

/// Встроенный на момент сборки индекс (запас, если файла ещё нет)
const BUNDLED_INDEX: &str = include_str!("../../resources/items-index.json");

fn index_path(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Каталог данных: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("create_dir_all: {e}"))?;
    Ok(dir.join("items-index.json"))
}

fn read_index(app: &tauri::AppHandle) -> Result<Value, String> {
    let path = index_path(app)?;
    if let Ok(raw) = std::fs::read_to_string(&path) {
        if let Ok(v) = serde_json::from_str::<Value>(&raw) {
            return Ok(v);
        }
    }
    serde_json::from_str(BUNDLED_INDEX).map_err(|e| format!("Базовый индекс: {e}"))
}

/// Каталог предметов: сохранённый индекс + встроенный (сохранённый перекрывает)
pub fn load(app: &tauri::AppHandle) -> Result<Value, String> {
    read_index(app)
}

fn chrono_now() -> String {
    // без внешних крейтов: метка времени через SystemTime
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("unix:{secs}")
}

/// Обновляет индекс предметов с GitHub: дерево файлов → параллельная докачка новых JSON → слияние.
/// В базе предметы лежат на глубине 4 (ru/items/<cat>/<id>.json) и 5 (<cat>/<sub>/<id>.json);
/// глубже — служебные _variants (не торгуемые, иконок нет). Категория хранится как полный
/// вложенный путь — иконки в базе зеркальны предметам.
pub async fn update(app: &tauri::AppHandle) -> Result<Value, String> {
    let client = client_for("https://api.github.com", false).await?;

    let tree: Value = client
        .get(format!("{GITHUB_DB}/git/trees/main?recursive=1"))
        .send()
        .await
        .map_err(|e| format!("GitHub дерево: {}", err_chain(&e)))?
        .json()
        .await
        .map_err(|e| format!("GitHub дерево JSON: {e}"))?;

    let paths: Vec<String> = tree["tree"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|t| t["path"].as_str())
                .filter(|p| {
                    let segs: Vec<&str> = p.split('/').collect();
                    p.starts_with("ru/items/")
                        && p.ends_with(".json")
                        && segs.len() >= 4
                        && segs.len() <= 5
                        && !segs.iter().any(|s| *s == "_variants")
                })
                .map(|p| p.to_string())
                .collect()
        })
        .unwrap_or_default();

    if paths.is_empty() {
        return Err("GitHub вернул пустое дерево (лимит запросов?)".into());
    }

    let current = read_index(app)?;
    let have: Vec<String> = current["items"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|x| x["i"].as_str().map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default();
    let have_set: std::collections::HashSet<&str> = have.iter().map(|s| s.as_str()).collect();

    let missing: Vec<String> = paths
        .iter()
        .filter(|p| {
            let id = p.rsplit('/').next().unwrap_or("").trim_end_matches(".json");
            !have_set.contains(id)
        })
        .take(3000)
        .cloned()
        .collect();

    let mut items: Vec<Value> = current["items"].as_array().cloned().unwrap_or_default();
    let mut added = 0usize;

    // параллельная докачка чанками по 24 — тысячи последовательных запросов слишком медленны
    for chunk in missing.chunks(24) {
        let mut tasks = Vec::new();
        for p in chunk {
            let id = p
                .rsplit('/')
                .next()
                .unwrap_or("")
                .trim_end_matches(".json")
                .to_string();
            let url = format!("{GITHUB_RAW}/{p}");
            let client = client.clone();
            let path = p.clone();
            tasks.push(tauri::async_runtime::spawn(async move {
                let Ok(resp) = client.get(&url).send().await else {
                    return None;
                };
                let Ok(text) = resp.text().await else {
                    return None;
                };
                let Ok(v) = serde_json::from_str::<Value>(&text) else {
                    return None;
                };
                let name = &v["name"];
                let ru = name["lines"]["ru"]
                    .as_str()
                    .unwrap_or("")
                    .trim()
                    .to_string();
                if ru.is_empty() {
                    return None;
                }
                let segs: Vec<&str> = path.split('/').collect();
                let category = segs[2..segs.len() - 1].join("/");
                Some(serde_json::json!({
                    "i": v["id"].as_str().unwrap_or(&id),
                    "c": category,
                    "n": ru,
                    "e": name["lines"]["en"].as_str().unwrap_or(""),
                    "k": v["color"].as_str().unwrap_or(""),
                }))
            }));
        }
        let results = join_all(tasks).await;
        for r in results {
            if let Ok(Some(item)) = r {
                items.push(item);
                added += 1;
            }
        }
        // прогресс-пауза не нужна: чанки выполняются параллельно
    }

    items.sort_by(|a, b| {
        let an = a["n"].as_str().unwrap_or("").to_lowercase();
        let bn = b["n"].as_str().unwrap_or("").to_lowercase();
        an.cmp(&bn)
    });

    let out = serde_json::json!({
        "v": 1,
        "realm": "ru",
        "updated": chrono_now(),
        "items": items,
    });

    let path = index_path(app)?;
    let pretty = out.to_string();
    std::fs::write(&path, pretty).map_err(|e| format!("Сохранение индекса: {e}"))?;

    Ok(serde_json::json!({ "added": added, "total": items.len(), "index": out }))
}
