"""Large battery: three rows of three cells."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _battery import build  # noqa: E402

build("large", 3, "nine cells: enough for a power-hungry camera, with copper straps to take the heat to the frame")
