"""The database-only backup contract: any file next to the SQLite store needs a reviewed backup."""
import importlib.util
from pathlib import Path
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location("rehearsal", Path(__file__).parents[1] / "sqlite-rehearsal.py")
rehearsal = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(rehearsal)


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
