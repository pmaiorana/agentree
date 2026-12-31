#!/usr/bin/env python3
"""Compile a Typst file to PDF with the typst Python package. Used by bin/booklet.mjs.

Usage: typst_pdf.py ROOT MAIN.typ OUT.pdf
"""
import sys

import typst

if len(sys.argv) != 4:
    sys.exit(__doc__)
root, main, out = sys.argv[1:]
try:
    typst.compile(main, output=out, root=root)
except Exception as e:  # the package raises its own error type, with the line in the text
    sys.exit(str(e))
