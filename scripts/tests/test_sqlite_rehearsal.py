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
    def test_only_reviewed_manual_transition_can_add_the_library(self):
        with sqlite3.connect(":memory:") as db:
            db.execute("CREATE TABLE qr_codes (id TEXT PRIMARY KEY)")
            with self.assertRaises(AssertionError):
                rehearsal.expected_schema([list(row) for row in rehearsal.schema(db)], "0.10.0", "manual")
            db.execute(rehearsal.DESIGN_DDL)
            original = [list(row) for row in rehearsal.schema(db)]
            for version, lane in [("0.10.0", "auto"), ("0.9.2", "manual"), (None, "manual")]:
                with self.assertRaises(AssertionError):
                    rehearsal.expected_schema(original, version, lane)
            expected = rehearsal.expected_schema(original, "0.10.0", "manual")
            for ddl in (rehearsal.FOLDER_DDL, rehearsal.LIBRARY_DDL):
                db.execute(ddl)
                partial = [list(row) for row in rehearsal.schema(db)]
                with self.assertRaises(AssertionError):
                    rehearsal.expected_schema(partial, "0.10.0", "manual")
            db.execute(rehearsal.INDEX_DDL)
            upgraded = [list(row) for row in rehearsal.schema(db)]
            self.assertEqual(expected, upgraded)
            self.assertEqual(rehearsal.expected_schema(upgraded, "0.11.0", "auto"), upgraded)
            db.execute("ALTER TABLE qr_library ADD COLUMN extra TEXT")
            unexpected = [list(row) for row in rehearsal.schema(db)]
            self.assertNotEqual(expected, unexpected)
            with self.assertRaises(AssertionError):
                rehearsal.expected_schema(unexpected, "0.10.0", "manual")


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
