"""Turns the answers of two AI labellers into a labels file.

    python eval/collect-ai-labels.py <request list> <folder with the answers> "<first>=<files>" "<second>=<files>" <labels file>

Both got the same written instructions a person would get, only the messages, and never Readback's answers.
The column names say who labelled, and the site prints those names next to every number.
"""
import csv
import glob
import pathlib
import re
import sys

DECISIONS = ["deadline", "pages", "payments", "text_by", "photos_by", "revisions", "finished_when", "enquiry_form", "self_edit", "logo"]
requests = list(csv.DictReader(open(sys.argv[1], encoding="utf-8-sig")))
names, given = [], []
for arg in sys.argv[3:5]:
    name, files = arg.split("=")
    found = {}
    for f in sorted(glob.glob(f"{sys.argv[2]}/{files}")):
        for line in pathlib.Path(f).read_text("utf8").split():
            m = re.fullmatch(r"(\d+):([SUN]{9,10})", line)
            if not m or m[1] in found:
                sys.exit(f"{f}: can't use '{line}'")
            found[m[1]] = m[2]
    missing = [r["no"] for r in requests if r["no"] not in found]
    if missing or len(found) != len(requests):
        sys.exit(f"{name}: {len(found)} answers, missing {missing}")
    names.append(name); given.append(found)
POINTS = DECISIONS[:len(next(iter(given[0].values())))]  # the first test had no logo
with open(sys.argv[5], "w", newline="", encoding="utf-8") as f:
    out = csv.writer(f)
    out.writerow(["request", "set", "decision", *names])
    for r in requests:
        for i, d in enumerate(POINTS):
            out.writerow([r["no"], r["used_for"], d, given[0][r["no"]][i], given[1][r["no"]][i]])
same = sum(a == b for r in requests for a, b in zip(given[0][r["no"]], given[1][r["no"]]))
print(f"{len(requests) * len(POINTS)} points, the two agree on {same} ({same / len(requests) / len(POINTS):.0%})")
