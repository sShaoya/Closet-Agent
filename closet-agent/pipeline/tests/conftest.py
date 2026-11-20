"""Make the pipeline modules importable from tests (they import each other by plain name)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
