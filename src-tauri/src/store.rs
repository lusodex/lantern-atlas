use rusqlite::{params, Connection, TransactionBehavior};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::Mutex;

#[derive(Debug, Deserialize, Serialize, PartialEq, Clone)]
pub struct Pin {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub x: f64,
    pub y: f64,
    pub revealed: bool,
    pub caption: String,
    pub note: String,
}

#[derive(Debug, Serialize)]
pub struct Snapshot {
    pub revision: i64,
    pub pins: Vec<Pin>,
}

pub struct Store(Mutex<Connection>);

fn message(err: impl std::fmt::Display) -> String {
    err.to_string()
}

impl Store {
    pub fn open(path: &Path) -> rusqlite::Result<Self> {
        let connection = Connection::open(path)?;
        connection.execute_batch(
            "CREATE TABLE IF NOT EXISTS markers (
                id TEXT PRIMARY KEY, position INTEGER UNIQUE NOT NULL,
                name TEXT NOT NULL, icon TEXT NOT NULL,
                x REAL NOT NULL CHECK(x BETWEEN 0 AND 1),
                y REAL NOT NULL CHECK(y BETWEEN 0 AND 1),
                revealed INTEGER NOT NULL DEFAULT 0 CHECK(revealed IN (0,1)),
                caption TEXT NOT NULL, note TEXT NOT NULL
            ) STRICT;
            CREATE TABLE IF NOT EXISTS atlas (
                name TEXT PRIMARY KEY, revision INTEGER NOT NULL
            ) STRICT;
            INSERT OR IGNORE INTO atlas VALUES('Bellwater', 0);",
        )?;
        Ok(Self(Mutex::new(connection)))
    }

    pub fn load(&self) -> Result<Snapshot, String> {
        let mut db = self.0.lock().map_err(message)?;
        let tx = db.transaction().map_err(message)?;
        let revision = tx
            .query_row(
                "SELECT revision FROM atlas WHERE name = 'Bellwater'",
                [],
                |row| row.get(0),
            )
            .map_err(message)?;
        let pins = tx.prepare("SELECT id, name, icon, x, y, revealed, caption, note FROM markers ORDER BY position")
            .map_err(message)?
            .query_map([], |row| Ok(Pin {
                id: row.get(0)?, name: row.get(1)?, icon: row.get(2)?,
                x: row.get(3)?, y: row.get(4)?, revealed: row.get(5)?,
                caption: row.get(6)?, note: row.get(7)?,
            })).map_err(message)?.collect::<rusqlite::Result<Vec<_>>>().map_err(message)?;
        tx.commit().map_err(message)?;
        Ok(Snapshot { revision, pins })
    }

    // A stale second window must never replace a newer campaign.
    pub fn save(&self, revision: i64, pins: &[Pin]) -> Result<i64, String> {
        let mut db = self.0.lock().map_err(message)?;
        let tx = db
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(message)?;
        let updated = tx.execute(
            "UPDATE atlas SET revision = revision + 1 WHERE name = 'Bellwater' AND revision = ?1",
            [revision],
        ).map_err(message)?;
        if updated == 0 {
            return Err(
                "Bellwater changed in another window. Reload to see the saved version.".into(),
            );
        }
        tx.execute("DELETE FROM markers", []).map_err(message)?;
        {
            let mut insert = tx
                .prepare(
                    "INSERT INTO markers (id,position,name,icon,x,y,revealed,caption,note)
                VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",
                )
                .map_err(message)?;
            for (index, p) in pins.iter().enumerate() {
                insert
                    .execute(params![
                        p.id, index, p.name, p.icon, p.x, p.y, p.revealed, p.caption, p.note
                    ])
                    .map_err(message)?;
            }
        }
        tx.commit().map_err(message)?;
        Ok(revision + 1)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn pin() -> Pin {
        Pin {
            id: "light".into(),
            name: "Old Light".into(),
            icon: "lighthouse".into(),
            x: 0.757,
            y: 0.49,
            revealed: true,
            caption: "Green lamp".into(),
            note: "Secret route".into(),
        }
    }

    #[test]
    fn restart_preserves_order_visibility_and_empty_maps() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.sqlite3");
        let mut hidden = pin();
        hidden.id = "cove".into();
        hidden.revealed = false;
        let pins = vec![pin(), hidden];
        let db = Store::open(&path).unwrap();
        assert_eq!(db.load().unwrap().revision, 0);
        assert_eq!(db.save(0, &pins).unwrap(), 1);
        drop(db);
        let next = Store::open(&path).unwrap();
        assert_eq!(next.load().unwrap().pins, pins);
        next.save(1, &[]).unwrap();
        let empty = next.load().unwrap();
        assert_eq!(empty.revision, 2);
        assert!(empty.pins.is_empty());
    }

    #[test]
    fn failed_edits_and_stale_windows_cannot_overwrite_markers() {
        let db = Store::open(Path::new(":memory:")).unwrap();
        db.save(0, &[pin()]).unwrap();
        assert!(db.save(0, &[]).is_err());
        let mut bad = pin();
        bad.y = 1.01;
        assert!(db.save(1, &[bad]).is_err());
        assert!(db.save(1, &[pin(), pin()]).is_err());
        let saved = db.load().unwrap();
        assert_eq!(saved.revision, 1);
        assert_eq!(saved.pins, [pin()]);
    }
}
