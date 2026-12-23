"""Solar panels, medium, cut to the 1U. Everything is in _panels.py."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _panels import build  # noqa: E402

build("medium", "1U")
