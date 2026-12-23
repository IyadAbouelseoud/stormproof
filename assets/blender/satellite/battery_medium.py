"""Medium battery: two rows of three cells."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _battery import build  # noqa: E402

build("medium", 2, "six cells: a night of normal work with something left over")
