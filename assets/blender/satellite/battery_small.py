"""Small battery: one row of three cells."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _battery import build  # noqa: E402

build("small", 1, "three cells: light and low, and empty first on the night side")
