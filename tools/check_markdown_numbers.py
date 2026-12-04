#!/usr/bin/env python3
"""check_markdown_numbers.py - guard against invented or mistyped numbers in a transcription.

usage: check_markdown_numbers.py <transcription.md> <page texts dir> [--min-coverage PERCENT] [--json]

The Markdown is split into pages by markers `<!-- page N -->`. For each page
N, the text of the original page is read from <dir>/page-NNN.txt (written by
paper_to_text.py). Then:

  * a number of the Markdown that does not exist in the text of the same page is
    UNKNOWN (integers 1 to 9 and the page number itself are not checked);
  * the coverage of a page is the share of the numbers of at least two digits of
    the original page that are found again in the Markdown.

Numbers are compared in a normal form: thousands separators (space, no-break
space, point) are removed and the decimal separator is a comma, so "1 234,50",
"1.234,50" and "1234,50" are the same number "1234,50".

Exit code: 0 no unknown number (and coverage at least --min-coverage when given),
1 an unknown number or a coverage too low, 2 wrong usage or unreadable input.
Standard library only.
"""
import json
import os
import re
import sys

THOUSAND = "[   .]"
NUMBER = re.compile(
    r"(?<![\d.,])(\d{1,3}(?:" + THOUSAND + r"\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)(?!\d)"
)
PLAIN = re.compile(r"\d+(?:[.,]\d+)?")
MARKER = re.compile(r"<!--\s*page\s+(\d+)\s*-->", re.I)
LIST_PREFIX = re.compile(r"^\s*\d{1,2}[.)]\s+", re.M)


def normalize(token):
    """Normal form of a number: no thousands separator, decimal comma."""
    t = token.replace(" ", " ").replace(" ", " ")
    m = re.fullmatch(r"(\d{1,3}(?:[ .]\d{3})+)([.,]\d+)?", t)
    if m and not m.group(1).startswith("0"):
        integer = re.sub(r"[ .]", "", m.group(1))
        decimals = m.group(2)
        return integer + ("," + decimals[1:] if decimals else "")
    return t.replace(".", ",")


def numbers(text):
    """Numbers of a text, in normal form (with repetitions)."""
    return [normalize(m.group(1)) for m in NUMBER.finditer(text)]


def page_numbers(text):
    """Every number a page can be said to contain: grouped ones and the plain parts.
    Layout text puts columns one space apart, so '1 200 1 300' is ambiguous;
    the plain parts make the check fair to the Markdown."""
    found = set(numbers(text))
    found.update(normalize(m.group(0)) for m in PLAIN.finditer(text))
    return found


def digits(n):
    return len(re.sub(r"\D", "", n))


def split_pages(markdown):
    """[(page number, text)] from the markers; text before the first marker is ignored."""
    parts = MARKER.split(markdown)
    return [(int(parts[i]), parts[i + 1]) for i in range(1, len(parts) - 1, 2)]


def analyse(markdown, pages_dir):
    pages = split_pages(markdown)
    if not pages:
        raise ValueError("no page marker found: write <!-- page N --> before the text of each page")
    report = []
    seen = set()
    for n, md_text in pages:
        if n in seen:
            raise ValueError("page %d appears twice in the Markdown" % n)
        seen.add(n)
        path = os.path.join(pages_dir, "page-%03d.txt" % n)
        if not os.path.isfile(path):
            raise ValueError("no source text for page %d (expected %s)" % (n, path))
        with open(path, encoding="utf-8") as f:
            source = f.read()
        known = page_numbers(source)
        md_clean = LIST_PREFIX.sub("", MARKER.sub("", md_text))
        md_numbers = numbers(md_clean)
        unknown = sorted({x for x in md_numbers
                          if x not in known and not (x.isdigit() and (1 <= int(x) <= 9 or int(x) == n))})
        md_set = set(md_numbers) | {normalize(m.group(0)) for m in PLAIN.finditer(md_clean)}
        wanted = [x for x in numbers(source) if digits(x) >= 2]
        missing = []
        for x in wanted:
            if x not in md_set and x not in missing:
                missing.append(x)
        total = len(set(wanted))
        found = total - len(missing)
        report.append({
            "page": n,
            "unknown": unknown,
            "coverage": 100.0 if total == 0 else round(100.0 * found / total, 1),
            "sourceNumbers": total,
            "missing": missing,
        })
    return report


def main(argv):
    args = argv[1:]
    as_json = "--json" in args
    args = [a for a in args if a != "--json"]
    min_cov = None
    if "--min-coverage" in args:
        i = args.index("--min-coverage")
        try:
            min_cov = float(args[i + 1])
        except (IndexError, ValueError):
            print("check_markdown_numbers: --min-coverage needs a number", file=sys.stderr)
            return 2
        del args[i:i + 2]
    if len(args) != 2:
        print("usage: check_markdown_numbers.py <transcription.md> <page texts dir> "
              "[--min-coverage PERCENT] [--json]", file=sys.stderr)
        return 2
    md_path, pages_dir = args
    try:
        with open(md_path, encoding="utf-8") as f:
            report = analyse(f.read(), pages_dir)
    except (OSError, ValueError) as e:
        print("check_markdown_numbers: %s" % e, file=sys.stderr)
        return 2
    unknown_total = sum(len(p["unknown"]) for p in report)
    low = [p for p in report if min_cov is not None and p["coverage"] < min_cov]
    ok = unknown_total == 0 and not low
    if as_json:
        print(json.dumps({"ok": ok, "unknownNumbers": unknown_total, "pages": report}, indent=2, ensure_ascii=False))
    else:
        for p in report:
            line = "page %d: %d unknown number(s), coverage %.1f%% (%d number(s) of two digits or more in the source)" % (
                p["page"], len(p["unknown"]), p["coverage"], p["sourceNumbers"])
            print(line)
            if p["unknown"]:
                print("  unknown: " + ", ".join(p["unknown"]))
            if p["missing"]:
                print("  not found in the Markdown: " + ", ".join(p["missing"][:15]) + (" ..." if len(p["missing"]) > 15 else ""))
        print("check_markdown_numbers: %s" % ("OK, no unknown number" if ok else
              "FAILED, %d unknown number(s)%s" % (unknown_total, "" if not low else
                  ", coverage below %.0f%% on page(s) %s" % (min_cov, ", ".join(str(p["page"]) for p in low)))))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
