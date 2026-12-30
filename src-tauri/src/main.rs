#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod export;
mod store;

use store::{Pin, Snapshot, Store};
use tauri::{Manager, State};

#[tauri::command]
fn load_atlas(db: State<'_, Store>) -> Result<Snapshot, String> {
    db.load()
}

#[tauri::command]
fn save_atlas(db: State<'_, Store>, revision: i64, pins: Vec<Pin>) -> Result<i64, String> {
    db.save(revision, &pins)
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let filename = if std::env::args().any(|arg| arg == "--demo") {
                "demo.sqlite3"
            } else {
                "bellwater.sqlite3"
            };
            app.manage(Store::open(&dir.join(filename))?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_atlas,
            save_atlas,
            export::export_png
        ])
        .run(tauri::generate_context!())
        .expect("error starting Lantern Atlas");
}
