//! Одноразовая миграция папки данных со старого идентификатора на новый.
//!
//! При изменении `identifier` в `tauri.conf.json` Tauri на Windows начинает
//! хранить данные в `%LOCALAPPDATA%\ProDazha` вместо
//! `%LOCALAPPDATA%\com.staro.prodazhnik`. При первом запуске 1.1.1 данные
//! переносятся туда ровно один раз, и приложение сразу работает на новом пути
//! со всеми предметами, сделками, настройками, темой/языком и бэкапами.

use std::path::{Path, PathBuf};

use chrono::Utc;
use serde::Serialize;

pub const LEGACY_IDENTIFIER: &str = "com.staro.prodazhnik";
pub const CURRENT_IDENTIFIER: &str = "ProDazha";
pub const MIGRATION_MARKER: &str = "migration-v1.json";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MigrationMarker {
    pub schema: u8,
    pub from: &'static str,
    pub to: &'static str,
    pub migrated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum MigrationOutcome {
    /// Папки со старым именем нет — чистая установка.
    NoLegacy,
    /// Маркер уже есть — миграция выполнена раньше.
    AlreadyMigrated,
    /// В новой папке уже есть данные приложения — не перезаписываем.
    AlreadyHasData,
    /// Данные перенесены.
    Migrated { moved: Vec<String>, skipped: Vec<String> },
}

/// `%LOCALAPPDATA%` — корневая папка локальных данных пользователя на Windows.
pub fn local_data_root() -> Option<PathBuf> {
    std::env::var_os("LOCALAPPDATA")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
}

/// Перенос данных из `%LOCALAPPDATA%\com.staro.prodazhnik`
/// в `%LOCALAPPDATA%\ProDazha`.
pub fn migrate_legacy_data() -> Result<MigrationOutcome, String> {
    #[cfg(target_os = "windows")]
    {
        let local = local_data_root()
            .ok_or_else(|| "Не удалось определить LOCALAPPDATA".to_string())?;
        migrate_in(&local)
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(MigrationOutcome::NoLegacy)
    }
}

pub fn migrate_in(local: &Path) -> Result<MigrationOutcome, String> {
    let legacy = local.join(LEGACY_IDENTIFIER);
    let target = local.join(CURRENT_IDENTIFIER);

    if !legacy.is_dir() {
        return Ok(MigrationOutcome::NoLegacy);
    }

    let marker = target.join(MIGRATION_MARKER);
    if marker.exists() {
        return Ok(MigrationOutcome::AlreadyMigrated);
    }
    if target.join("EBWebView").exists() {
        return Ok(MigrationOutcome::AlreadyHasData);
    }

    let entries: Vec<PathBuf> = std::fs::read_dir(&legacy)
        .map_err(|e| format!("Чтение {}: {e}", legacy.display()))?
        .collect::<Result<Vec<_>, std::io::Error>>()
        .map_err(|e| format!("Чтение {}: {e}", legacy.display()))?
        .into_iter()
        .map(|e| e.path())
        .collect();

    let target_existed = target.exists();
    std::fs::create_dir_all(&target).map_err(|e| format!("Создание {}: {e}", target.display()))?;

    let mut renamed: Vec<(PathBuf, PathBuf)> = Vec::new();
    // (источник, копия) для слитых файлов: источник удаляем только после записи маркера
    let mut copied_files: Vec<(PathBuf, PathBuf)> = Vec::new();
    let mut moved: Vec<String> = Vec::new();
    let mut skipped: Vec<String> = Vec::new();

    let result: Result<(), String> = (|| {
        for src in &entries {
            let name = src
                .file_name()
                .ok_or_else(|| format!("Некорректное имя в {}", legacy.display()))?;
            let name_str = name.to_string_lossy().to_string();
            let dst = target.join(&name);

            if !dst.exists() {
                std::fs::rename(src, &dst)
                    .map_err(|e| format!("Перенос {}: {e}", src.display()))?;
                renamed.push((src.clone(), dst));
                moved.push(name_str);
            } else if src.is_dir() && dst.is_dir() {
                merge_dir(src, &dst, &mut copied_files)?;
                moved.push(name_str);
            } else {
                skipped.push(name_str);
            }
        }
        Ok(())
    })();

    let rollback = |renamed: &[(PathBuf, PathBuf)], copied: &[(PathBuf, PathBuf)]| {
        let _ = std::fs::remove_file(&marker); // неполный маркер, если запись началась
        for (_, dst) in copied.iter().rev() {
            let _ = std::fs::remove_file(dst);
        }
        for (src, dst) in renamed.iter().rev() {
            let _ = std::fs::rename(dst, src);
        }
        if !target_existed {
            let _ = std::fs::remove_dir(&target);
        }
    };

    if let Err(e) = result {
        rollback(&renamed, &copied_files);
        return Err(e);
    }

    // маркер миграции — пишется только после успешного переноса
    let info = MigrationMarker {
        schema: 1,
        from: LEGACY_IDENTIFIER,
        to: CURRENT_IDENTIFIER,
        migrated_at: Utc::now().to_rfc3339(),
    };
    let json = match serde_json::to_string_pretty(&info) {
        Ok(j) => j,
        Err(e) => {
            rollback(&renamed, &copied_files);
            return Err(e.to_string());
        }
    };
    if let Err(e) = std::fs::write(&marker, json) {
        rollback(&renamed, &copied_files);
        return Err(format!("Запись маркера миграции: {e}"));
    }

    // Коммит: удаляем источники слитых файлов и старую папку целиком,
    // если в ней не осталось пропущенных элементов (конфликтующие копии
    // вроде одноимённых бэкапов уже есть в новой папке).
    for (src, _) in &copied_files {
        let _ = std::fs::remove_file(src);
    }
    if skipped.is_empty() {
        let _ = std::fs::remove_dir_all(&legacy);
    } else {
        for entry in &entries {
            if entry.is_dir() {
                let _ = std::fs::remove_dir(entry);
            }
        }
    }

    Ok(MigrationOutcome::Migrated { moved, skipped })
}

/// Копирование файлов из вложенной папки старой версии в существующую папку новой версии
/// (например, слияние папок `backups`). Конфликтующие имена не перезаписываются;
/// источники не удаляются до успешной записи маркера.
fn merge_dir(
    src: &Path,
    dst: &Path,
    copied_files: &mut Vec<(PathBuf, PathBuf)>,
) -> Result<(), String> {
    let entries: Vec<PathBuf> = std::fs::read_dir(src)
        .map_err(|e| format!("Чтение {}: {e}", src.display()))?
        .collect::<Result<Vec<_>, std::io::Error>>()
        .map_err(|e| format!("Чтение {}: {e}", src.display()))?
        .into_iter()
        .map(|e| e.path())
        .collect();

    let mut copied_here: Vec<(PathBuf, PathBuf)> = Vec::new();

    let result: Result<(), String> = (|| {
        for s in &entries {
            if !s.is_file() {
                // вложенные папки в `backups` не ожидаются — оставляем как есть
                continue;
            }
            let name = s.file_name().ok_or_else(|| "Некорректное имя файла".to_string())?;
            let d = dst.join(&name);
            if d.exists() {
                continue; // конфликт — версия новой папки остаётся приоритетной
            }
            std::fs::copy(s, &d).map_err(|e| format!("Копирование {}: {e}", s.display()))?;
            copied_here.push((s.clone(), d));
        }
        Ok(())
    })();

    if let Err(e) = result {
        for (_, d) in copied_here.iter().rev() {
            let _ = std::fs::remove_file(d);
        }
        return Err(e);
    }

    copied_files.extend(copied_here);
    Ok(())
}

/// Перенос кэша каталога предметов из `%APPDATA%\com.staro.prodazhnik`
/// в `%APPDATA%\ProDazha`. Лучшее усилие — не прерывает запуск при ошибке.
pub fn migrate_roaming_cache() {
    let Some(roaming) = std::env::var_os("APPDATA")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
    else {
        return;
    };
    migrate_roaming_in(&roaming);
}

fn migrate_roaming_in(roaming: &Path) {
    let legacy = roaming.join(LEGACY_IDENTIFIER);
    let target = roaming.join(CURRENT_IDENTIFIER);
    if !legacy.is_dir() {
        return;
    }

    if let Ok(entries) = std::fs::read_dir(&legacy) {
        let _ = std::fs::create_dir_all(&target);
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() && path.extension().map(|e| e == "json").unwrap_or(false) {
                if let Some(name) = path.file_name() {
                    let dst = target.join(name);
                    // уже существующий кэш в новой папке приоритетнее
                    let moved = if dst.exists() {
                        true
                    } else {
                        std::fs::copy(&path, &dst).is_ok()
                    };
                    if moved {
                        let _ = std::fs::remove_file(&path);
                    }
                }
            }
        }
    }

    // старая папка удаляется, если в ней не осталось ничего
    let _ = std::fs::remove_dir(&legacy);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_dir(name: &str) -> PathBuf {
        let base = std::env::temp_dir().join(format!(
            "prodazha-migrate-test-{}-{}",
            std::process::id(),
            name
        ));
        let _ = std::fs::remove_dir_all(&base);
        base
    }

    fn mk_legacy(local: &Path) -> PathBuf {
        let legacy = local.join(LEGACY_IDENTIFIER);
        std::fs::create_dir_all(legacy.join("EBWebView")).unwrap();
        std::fs::create_dir_all(legacy.join("backups")).unwrap();
        std::fs::write(legacy.join("EBWebView").join("Local Storage"), "old").unwrap();
        std::fs::write(legacy.join("backups").join("backup-20261228-120000.json"), "{}").unwrap();
        legacy
    }

    #[test]
    fn no_legacy_is_noop() {
        let local = test_dir("nolegacy");
        assert_eq!(migrate_in(&local).unwrap(), MigrationOutcome::NoLegacy);
        assert!(!local.join(CURRENT_IDENTIFIER).exists());
    }

    #[test]
    fn migrates_into_missing_target() {
        let local = test_dir("missing-target");
        mk_legacy(&local);
        let res = migrate_in(&local).unwrap();
        assert!(matches!(res, MigrationOutcome::Migrated { .. }));
        let target = local.join(CURRENT_IDENTIFIER);
        assert!(target.join("EBWebView").exists());
        assert!(target.join("backups").join("backup-20261228-120000.json").exists());
        assert!(target.join(MIGRATION_MARKER).exists());
        assert!(!legacy_path(&local).exists());
    }

    #[test]
    fn second_call_is_already_migrated() {
        let local = test_dir("second-call");
        mk_legacy(&local);
        migrate_in(&local).unwrap();
        // воссоздаём старую папку — маркер уже есть, миграция не повторяется
        mk_legacy(&local);
        assert_eq!(
            migrate_in(&local).unwrap(),
            MigrationOutcome::AlreadyMigrated
        );
        assert!(legacy_path(&local).join("EBWebView").exists());
    }

    #[test]
    fn target_with_data_is_not_overwritten() {
        let local = test_dir("target-with-data");
        mk_legacy(&local);
        std::fs::create_dir_all(local.join(CURRENT_IDENTIFIER).join("EBWebView")).unwrap();
        std::fs::write(local.join(CURRENT_IDENTIFIER).join("EBWebView").join("keep.txt"), "new").unwrap();
        assert_eq!(
            migrate_in(&local).unwrap(),
            MigrationOutcome::AlreadyHasData
        );
        assert!(legacy_path(&local).join("EBWebView").exists());
        assert!(local.join(CURRENT_IDENTIFIER).join("EBWebView").join("keep.txt").exists());
    }

    #[test]
    fn merges_into_existing_install_dir() {
        let local = test_dir("existing-install");
        mk_legacy(&local);
        std::fs::create_dir_all(local.join(CURRENT_IDENTIFIER)).unwrap();
        std::fs::write(local.join(CURRENT_IDENTIFIER).join("prodazha.exe"), "bin").unwrap();
        std::fs::write(local.join(CURRENT_IDENTIFIER).join("backups-backup.json"), "{}").unwrap();
        let res = migrate_in(&local).unwrap();
        assert!(matches!(res, MigrationOutcome::Migrated { .. }));
        assert!(local.join(CURRENT_IDENTIFIER).join("prodazha.exe").exists());
        assert!(local.join(CURRENT_IDENTIFIER).join("EBWebView").exists());
        assert!(!legacy_path(&local).exists());
    }

    #[cfg(windows)]
    #[test]
    fn rollback_when_file_is_locked() {
        use std::os::windows::fs::OpenOptionsExt;

        let local = test_dir("rollback");
        let legacy = mk_legacy(&local);
        // файл без FILE_SHARE_DELETE блокирует переименование папки backups
        let lock_path = legacy.join("backups").join("backup-20261228-120000.json");
        let lock = std::fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(&lock_path)
            .unwrap();

        let err = migrate_in(&local).unwrap_err();
        assert!(!err.is_empty());
        drop(lock);

        // всё возвращается на место, маркера нет, в старой папке оба элемента
        let target = local.join(CURRENT_IDENTIFIER);
        assert!(legacy.join("EBWebView").exists());
        assert!(legacy.join("backups").exists());
        assert!(!target.join("EBWebView").exists());
        assert!(!target.join(MIGRATION_MARKER).exists());

        // после снятия блокировки миграция проходит
        let res = migrate_in(&local).unwrap();
        assert!(matches!(res, MigrationOutcome::Migrated { .. }));
        assert!(target.join("EBWebView").exists());
        assert!(!legacy.exists());
    }

    #[test]
    fn merges_backups_without_overwriting() {
        let local = test_dir("merge-backups");
        mk_legacy(&local);
        let target = local.join(CURRENT_IDENTIFIER);
        std::fs::create_dir_all(target.join("backups")).unwrap();
        std::fs::write(target.join("backups").join("backup-new.json"), "new").unwrap();
        // одноимённый бэкап остаётся из новой папки, уникальный переезжает
        std::fs::write(
            target.join("backups").join("backup-20261228-120000.json"),
            "old-target",
        )
        .unwrap();
        let res = migrate_in(&local).unwrap();
        assert!(matches!(res, MigrationOutcome::Migrated { .. }));
        let target_backups = target.join("backups");
        assert!(target_backups.join("backup-new.json").exists());
        assert_eq!(
            std::fs::read_to_string(target_backups.join("backup-20261228-120000.json")).unwrap(),
            "old-target"
        );
        assert!(!legacy_path(&local).exists());
        assert!(target.join(MIGRATION_MARKER).exists());
    }

    #[test]
    fn moves_roaming_cache_and_removes_legacy() {
        let roaming = test_dir("roaming");
        std::fs::create_dir_all(roaming.join(LEGACY_IDENTIFIER)).unwrap();
        std::fs::write(roaming.join(LEGACY_IDENTIFIER).join("items-index.json"), "idx").unwrap();
        migrate_roaming_in(&roaming);
        assert_eq!(
            std::fs::read_to_string(roaming.join(CURRENT_IDENTIFIER).join("items-index.json")).unwrap(),
            "idx"
        );
        assert!(!roaming.join(LEGACY_IDENTIFIER).exists());
    }

    #[test]
    fn roaming_keeps_newer_cache_and_removes_legacy() {
        let roaming = test_dir("roaming-existing");
        std::fs::create_dir_all(roaming.join(LEGACY_IDENTIFIER)).unwrap();
        std::fs::create_dir_all(roaming.join(CURRENT_IDENTIFIER)).unwrap();
        std::fs::write(roaming.join(LEGACY_IDENTIFIER).join("items-index.json"), "old").unwrap();
        std::fs::write(roaming.join(CURRENT_IDENTIFIER).join("items-index.json"), "new").unwrap();
        migrate_roaming_in(&roaming);
        assert_eq!(
            std::fs::read_to_string(roaming.join(CURRENT_IDENTIFIER).join("items-index.json")).unwrap(),
            "new"
        );
        assert!(!roaming.join(LEGACY_IDENTIFIER).exists());
    }

    fn legacy_path(local: &Path) -> PathBuf {
        local.join(LEGACY_IDENTIFIER)
    }
}
