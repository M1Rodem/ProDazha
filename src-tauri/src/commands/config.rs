//! Команды блока «Данные»: открыть папку данных, сохранить/загрузить конфиг файлом.

use serde::Serialize;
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
pub async fn config_save_dialog(lang: Option<String>) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let en = lang.as_deref() == Some("en");
        let file = rfd::FileDialog::new()
            .set_title(if en { "Save ProDazha config" } else { "Сохранить конфиг ProDazha" })
            .add_filter(if en { "ProDazha config (JSON)" } else { "Конфиг ProDazha (JSON)" }, &["json"])
            .set_file_name("prodazha-config.json")
            .save_file();
        Ok(file.map(|p| p.to_string_lossy().to_string()))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Диалог экспорта журнала (CSV): возвращает выбранный путь или null (отмена)
#[tauri::command]
pub async fn export_csv_dialog(lang: Option<String>) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let en = lang.as_deref() == Some("en");
        let stamp = chrono::Local::now().format("%Y%m%d-%H%M");
        let file = rfd::FileDialog::new()
            .set_title(if en { "Export ProDazha journal" } else { "Экспорт журнала ProDazha" })
            .add_filter(if en { "Table (CSV)" } else { "Таблица (CSV)" }, &["csv"])
            .set_file_name(format!("prodazha-journal-{stamp}.csv"))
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
pub async fn config_load_dialog(lang: Option<String>) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let en = lang.as_deref() == Some("en");
        let file = rfd::FileDialog::new()
            .set_title(if en { "Load ProDazha config" } else { "Загрузить конфиг ProDazha" })
            .add_filter(if en { "ProDazha config (JSON)" } else { "Конфиг ProDazha (JSON)" }, &["json"])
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

// ── Бэкапы: скользящее окно последних 5 снапшотов состояния ──

#[derive(Serialize)]
pub struct BackupInfo {
    pub file: String,
    pub created: String,
    pub deals: usize,
    pub items: usize,
    pub bytes: u64,
}

fn backups_dir(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("Путь данных: {e}"))?
        .join("backups");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn backup_info(path: &std::path::Path) -> Option<BackupInfo> {
    let name = path.file_name()?.to_string_lossy().to_string();
    let stamp = name.strip_prefix("backup-")?.strip_suffix(".json")?;
    if stamp.len() != 15 {
        return None;
    }
    let (d, t) = (&stamp[..8], &stamp[9..]);
    // stamp = YYYYMMDD-HHMMSS: часы t[0..2], минуты t[2..4] (раньше ошибочно брались t[3..5] — «минуты+секунды»)
    let created = format!(
        "{}.{}.{} {}:{}",
        &d[6..8],
        &d[4..6],
        &d[0..4],
        &t[0..2],
        &t[2..4]
    );
    let content = std::fs::read_to_string(path).ok()?;
    let (deals, items) = match serde_json::from_str::<Value>(&content) {
        Ok(v) => (
            v.get("deals")
                .and_then(|x| x.as_array())
                .map(|a| a.len())
                .unwrap_or(0),
            v.get("items")
                .and_then(|x| x.as_array())
                .map(|a| a.len())
                .unwrap_or(0),
        ),
        Err(_) => (0, 0),
    };
    let bytes = std::fs::metadata(path).ok()?.len();
    Some(BackupInfo {
        file: name,
        created,
        deals,
        items,
        bytes,
    })
}

/// Оставляем только 5 самых свежих бэкапов: новый вытесняет самый старый
fn prune_backups(dir: &std::path::Path) -> Result<(), String> {
    let mut files: Vec<_> = std::fs::read_dir(dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| p.extension().map(|x| x == "json").unwrap_or(false))
        .collect();
    files.sort();
    while files.len() > 5 {
        let oldest = files.remove(0);
        let _ = std::fs::remove_file(oldest);
    }
    Ok(())
}

fn valid_backup_name(name: &str) -> bool {
    name.starts_with("backup-")
        && name.ends_with(".json")
        && !name.contains('/')
        && !name.contains('\\')
        && !name.contains("..")
}

/// Создать бэкап из переданного JSON-состояния (скользящее окно 5 шт.)
#[tauri::command]
pub fn backups_create(app: AppHandle, state_json: String) -> Result<BackupInfo, String> {
    let dir = backups_dir(&app)?;
    let stamp = chrono::Local::now().format("%Y%m%d-%H%M%S");
    let path = dir.join(format!("backup-{stamp}.json"));
    std::fs::write(&path, &state_json).map_err(|e| e.to_string())?;
    prune_backups(&dir)?;
    backup_info(&path).ok_or_else(|| "Не удалось прочитать созданный бэкап".into())
}

/// Список бэкапов, новые сверху
#[tauri::command]
pub fn backups_list(app: AppHandle) -> Result<Vec<BackupInfo>, String> {
    let dir = backups_dir(&app)?;
    let mut list: Vec<BackupInfo> = std::fs::read_dir(&dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter_map(|p| backup_info(&p))
        .collect();
    list.sort_by(|a, b| b.file.cmp(&a.file));
    Ok(list)
}

/// Вернуть JSON-содержимое бэкапа
#[tauri::command]
pub fn backups_restore(app: AppHandle, file: String) -> Result<String, String> {
    if !valid_backup_name(&file) {
        return Err("Недопустимое имя файла".into());
    }
    let dir = backups_dir(&app)?;
    std::fs::read_to_string(dir.join(file)).map_err(|e| e.to_string())
}

/// Открыть папку с автобэкапами в Проводнике
#[tauri::command]
pub fn backups_open_folder(app: AppHandle) -> Result<(), String> {
    let dir = backups_dir(&app)?;
    std::process::Command::new("explorer")
        .arg(&dir)
        .spawn()
        .map_err(|e| format!("Explorer: {e}"))?;
    Ok(())
}

/// Удалить бэкап
#[tauri::command]
pub fn backups_delete(app: AppHandle, file: String) -> Result<(), String> {
    if !valid_backup_name(&file) {
        return Err("Недопустимое имя файла".into());
    }
    let dir = backups_dir(&app)?;
    std::fs::remove_file(dir.join(file)).map_err(|e| e.to_string())
}
