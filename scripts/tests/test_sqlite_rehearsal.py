"""The database-only backup contract: any file next to the SQLite store needs a reviewed backup."""
import importlib.util
from pathlib import Path
import sqlite3
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location("rehearsal", Path(__file__).parents[1] / "sqlite-rehearsal.py")
rehearsal = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(rehearsal)


class SchemaTests(unittest.TestCase):
    def test_only_reviewed_manual_transition_can_add_designs(self):
        with sqlite3.connect(":memory:") as db:
            db.execute("CREATE TABLE qr_codes (id TEXT PRIMARY KEY)")
            original = [list(row) for row in rehearsal.schema(db)]
            for version, lane in [("0.9.2", "auto"), ("0.9.1", "manual"), (None, "manual")]:
                with self.assertRaises(AssertionError):
                    rehearsal.expected_schema(original, version, lane)
            db.execute(rehearsal.DESIGN_DDL)
            upgraded = [list(row) for row in rehearsal.schema(db)]
            self.assertEqual(rehearsal.expected_schema(original, "0.9.2", "manual"), upgraded)
            self.assertEqual(rehearsal.expected_schema(upgraded, "0.10.0", "auto"), upgraded)
            db.execute("ALTER TABLE qr_designs ADD COLUMN extra TEXT")
            unexpected = [list(row) for row in rehearsal.schema(db)]
            self.assertNotEqual(rehearsal.expected_schema(original, "0.9.2", "manual"), unexpected)
            with self.assertRaises(AssertionError):
                rehearsal.expected_schema(unexpected, "0.9.2", "manual")


class InventoryTests(unittest.TestCase):
    def test_unreviewed_associated_file_blocks_the_database_only_backup_contract(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name in ("qrforge.db", "qrforge.db-wal", "qrforge.db-shm"):
                (root / name).touch()
            rehearsal.inventory(root)
            (root / "upload.png").touch()
            with self.assertRaises(ValueError):
                rehearsal.inventory(root)


if __name__ == "__main__":
    unittest.main()
