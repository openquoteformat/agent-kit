#!/usr/bin/env python3
"""paper_to_text.py - turn a PDF into one text file per page.

usage: paper_to_text.py <file.pdf> <output dir> [--pages 2-4,7]

Writes <output dir>/page-001.txt, page-002.txt, ... (the page number is the page
of the PDF, counted from 1) and prints one line per page. The text keeps the
layout of the page (columns stay aligned), which is what the Markdown
transcription and check_markdown_numbers.py need.

It calls `pdftotext -layout` (poppler). Without it, the tool says so and stops
with exit code 2. A page with no text is reported: the PDF is probably a scan,
and no tool of this kit can read a scan.

Standard library only. Exit codes: 0 done, 1 some requested page has no text or
does not exist, 2 missing tool or wrong usage.
"""
import os
import re
import shutil
import subprocess
import sys


def fail(message, code=2):
    print("paper_to_text: " + message, file=sys.stderr)
    sys.exit(code)


def parse_pages(spec, last):
    """'2-4,7' -> [2, 3, 4, 7]; None -> every page."""
    if spec is None:
        return list(range(1, last + 1))
    pages = []
    for part in spec.split(","):
        part = part.strip()
        m = re.fullmatch(r"(\d+)(?:-(\d+))?", part)
        if not m:
            fail("bad page list '%s' (write for example 2-4,7)" % spec)
        a = int(m.group(1))
        b = int(m.group(2) or a)
        if a < 1 or b < a:
            fail("bad page range '%s'" % part)
        pages.extend(range(a, b + 1))
    return sorted(set(pages))


def page_count(pdf):
    """Number of pages, from pdfinfo (poppler) when present, else None."""
    if not shutil.which("pdfinfo"):
        return None
    out = subprocess.run(["pdfinfo", pdf], capture_output=True, text=True)
    m = re.search(r"^Pages:\s+(\d+)", out.stdout, re.M)
    return int(m.group(1)) if m else None


def extract(pdf, n):
    """Text of page n, layout kept. Returns None when pdftotext fails."""
    run = subprocess.run(
        ["pdftotext", "-layout", "-f", str(n), "-l", str(n), pdf, "-"],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    if run.returncode != 0:
        return None
    return run.stdout.replace("\f", "")


def main(argv):
    args = argv[1:]
    spec = None
    if "--pages" in args:
        i = args.index("--pages")
        if i + 1 >= len(args):
            fail("--pages needs a value")
        spec = args[i + 1]
        del args[i:i + 2]
    if len(args) != 2 or any(a.startswith("--") for a in args):
        fail("usage: paper_to_text.py <file.pdf> <output dir> [--pages 2-4,7]")
    pdf, out_dir = args
    if not os.path.isfile(pdf):
        fail("no such file: %s" % pdf)
    if not shutil.which("pdftotext"):
        fail("pdftotext is not installed. Install poppler (the package that provides "
             "pdftotext and pdfinfo) and run again.")
    last = page_count(pdf)
    if last is None and spec is None:
        fail("cannot count the pages (pdfinfo is missing): give --pages, for example --pages 1-20")
    pages = parse_pages(spec, last or 10 ** 6)
    os.makedirs(out_dir, exist_ok=True)
    bad = 0
    for n in pages:
        if last is not None and n > last:
            print("page %d: the PDF has only %d page(s)" % (n, last))
            bad += 1
            continue
        text = extract(pdf, n)
        if text is None:
            print("page %d: pdftotext failed" % n)
            bad += 1
            continue
        name = os.path.join(out_dir, "page-%03d.txt" % n)
        with open(name, "w", encoding="utf-8") as f:
            f.write(text)
        chars = len(text.strip())
        if chars == 0:
            print("page %d: NO TEXT (a scan? nothing can be read from it)" % n)
            bad += 1
        else:
            print("page %d: %d characters -> %s" % (n, chars, name))
    print("%d page(s) written, %d problem(s)" % (len(pages) - bad, bad))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
