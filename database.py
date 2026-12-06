import json
import sqlite3
from werkzeug.security import check_password_hash, generate_password_hash


def get_connection(db_path: str) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db(db_path: str) -> None:
    with get_connection(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                voice_goal TEXT DEFAULT 'General Singing',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS singing_analyses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                duration_sec REAL NOT NULL,
                overall_score INTEGER NOT NULL,
                pitch_consistency_score INTEGER NOT NULL,
                stability_score INTEGER NOT NULL,
                volume_score INTEGER NOT NULL,
                lowest_note TEXT NOT NULL,
                highest_note TEXT NOT NULL,
                vocal_range TEXT NOT NULL,
                avg_rms_db REAL NOT NULL,
                detected_notes_json TEXT NOT NULL,
                unstable_sections_json TEXT NOT NULL,
                waveform_json TEXT NOT NULL,
                pitch_contour_json TEXT NOT NULL,
                coach_feedback_json TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS practice_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                exercise_id TEXT NOT NULL,
                exercise_name TEXT NOT NULL,
                duration_sec INTEGER NOT NULL,
                completed_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS user_progress (
                user_id INTEGER PRIMARY KEY,
                total_analyses INTEGER DEFAULT 0,
                total_practice_sessions INTEGER DEFAULT 0,
                best_score INTEGER DEFAULT 0,
                average_score REAL DEFAULT 0,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );
            """
        )


def create_user(db_path: str, name: str, email: str, password: str, voice_goal: str = "General Singing") -> int:
    pw_hash = generate_password_hash(password)
    with get_connection(db_path) as conn:
        cur = conn.execute(
            "INSERT INTO users (name, email, password_hash, voice_goal) VALUES (?, ?, ?, ?)",
            (name.strip(), email.strip().lower(), pw_hash, voice_goal.strip()),
        )
        user_id = cur.lastrowid
        conn.execute("INSERT INTO user_progress (user_id) VALUES (?)", (user_id,))
        return int(user_id)


def authenticate_user(db_path: str, email: str, password: str):
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email.strip().lower(),)).fetchone()
        if row and check_password_hash(row["password_hash"], password):
            return dict(row)
    return None


def save_analysis(db_path: str, user_id: int, title: str, result: dict) -> int:
    with get_connection(db_path) as conn:
        cur = conn.execute(
            """
            INSERT INTO singing_analyses (
                user_id, title, duration_sec, overall_score, pitch_consistency_score,
                stability_score, volume_score, lowest_note, highest_note, vocal_range,
                avg_rms_db, detected_notes_json, unstable_sections_json,
                waveform_json, pitch_contour_json, coach_feedback_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                title,
                result["duration_sec"],
                result["overall_score"],
                result["pitch_consistency_score"],
                result["stability_score"],
                result["volume_score"],
                result["lowest_note"],
                result["highest_note"],
                result["vocal_range"],
                result["avg_rms_db"],
                json.dumps(result["detected_notes"]),
                json.dumps(result["unstable_sections"]),
                json.dumps(result["waveform"]),
                json.dumps(result["pitch_contour"]),
                json.dumps(result["coach_feedback"]),
            ),
        )
        conn.execute(
            """
            UPDATE user_progress SET
                total_analyses = (SELECT COUNT(*) FROM singing_analyses WHERE user_id = ?),
                best_score = (SELECT COALESCE(MAX(overall_score), 0) FROM singing_analyses WHERE user_id = ?),
                average_score = (SELECT COALESCE(AVG(overall_score), 0) FROM singing_analyses WHERE user_id = ?),
                updated_at = CURRENT_TIMESTAMP
            WHERE user_id = ?
            """,
            (user_id, user_id, user_id, user_id),
        )
        return int(cur.lastrowid)
