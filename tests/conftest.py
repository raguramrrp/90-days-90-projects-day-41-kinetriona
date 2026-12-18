from __future__ import annotations

import os
import shutil
import tempfile
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
PROD_DB = ROOT_DIR / "backend" / "kinetriona.db"

if PROD_DB.exists():
    tmp_dir = Path(tempfile.mkdtemp(prefix="kinetriona_test_"))
    test_db = tmp_dir / "kinetriona_test.db"
    shutil.copy2(PROD_DB, test_db)
    os.environ["DATABASE_URL"] = f"sqlite:///{test_db.as_posix()}"
