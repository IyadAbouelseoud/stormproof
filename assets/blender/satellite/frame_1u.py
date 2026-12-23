"""The 1U body. Everything is in _frame.py."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _frame import build  # noqa: E402

build("1U")
