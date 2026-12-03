import asyncio
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
from fastapi import HTTPException

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import db, main


def _init_test_db(monkeypatch, tmp_path):
    database_path = tmp_path / "jarvis.db"
    monkeypatch.setattr(db, "DATA_DIR", tmp_path)
    monkeypatch.setattr(db, "DB_PATH", database_path)
    monkeypatch.setattr(db, "LEGACY_DB_PATH", tmp_path / "legacy.db")
    monkeypatch.setattr(main, "get_connection", db.get_connection)
    db.init_db()
    return db.get_connection


def test_today_reminders_and_actions_use_persisted_records(monkeypatch, tmp_path):
    get_connection = _init_test_db(monkeypatch, tmp_path)
    due_at = datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%Y-%m-%d %H:%M")
    with get_connection() as connection:
        reminder_id = connection.execute(
            "INSERT INTO reminders (text, due_at, done, notified) VALUES (?, ?, 0, 1)",
            ("Submit report", due_at),
        ).lastrowid
        snoozable_id = connection.execute(
            "INSERT INTO reminders (text, due_at, done, notified) VALUES (?, ?, 0, 1)",
            ("Call the team", due_at),
        ).lastrowid

    today = asyncio.run(main.today_reminders())
    assert {item["id"] for item in today["reminders"]} == {reminder_id, snoozable_id}
    assert today["reminders"][0]["notified"] is True

    completed = asyncio.run(main.mark_reminder_complete(reminder_id))
    assert completed["done"] is True

    snoozed = asyncio.run(main.snooze_reminder(snoozable_id))
    assert snoozed["notified"] is False
    assert snoozed["due_at"] > due_at

    with pytest.raises(HTTPException) as error:
        asyncio.run(main.snooze_reminder(reminder_id))
    assert error.value.status_code == 409
