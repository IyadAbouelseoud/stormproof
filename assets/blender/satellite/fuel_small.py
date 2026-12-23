"""The small fuel tank. Everything is in _tank.py."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _tank import build  # noqa: E402

build(False)
