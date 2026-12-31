"""Turns the three labelling sheets into eval/labels.csv.  python eval/collect-labels.py <folder with the sheets>

Takes labels-<name>.txt, the line that the labelling page copies, or else the Excel sheet.
Each request has two labellers who worked alone. Writes request number, set, decision and both labels. No request text.
"""
import csv
import pathlib
import sys

import openpyxl

DECISIONS = ["deadline", "pages", "payments", "text_by", "photos_by", "revisions", "finished_when", "enquiry_form", "self_edit"]
folder = pathlib.Path(sys.argv[1])
requests = list(csv.DictReader(open(folder / "request-list.csv", encoding="utf-8-sig")))
given = {}
for person in ("Saud", "Harsh", "Parva"):
    line = folder / f"labels-{person.lower()}.txt"
    if line.exists():
        words = line.read_text("utf8").split()
        if words[:2] != ["READBACK", person]:
            sys.exit(f"{line.name} is not from {person}")
        for word in words[2:]:
            number, letters = word.split(":")
            if len(letters) != 9 or set(letters) - set("SUN."):
                sys.exit(f"{person}, request {number}: '{letters}' is not nine letters S, U or N")
            for d, x in zip(DECISIONS, letters):
                given[person, number, d] = x.replace(".", "")
        continue
    number, i = None, 0
    for row in openpyxl.load_workbook(folder / f"labels-{person.lower()}.xlsx")["Label"].iter_rows(min_row=2, max_col=4, values_only=True):
        if row[0] is not None:
            number, i = str(row[0]), 0
        value = str(row[3] or "").strip().upper()
        if value not in ("", "S", "U", "N"):
            sys.exit(f"{person}, request {number}, {DECISIONS[i]}: '{value}' is not S, U or N")
        given[person, number, DECISIONS[i]] = value
        i += 1
empty = {p: sum(1 for (who, _, _), v in given.items() if who == p and not v) for p in ("Saud", "Harsh", "Parva")}
with open("eval/labels.csv", "w", newline="", encoding="utf-8") as f:
    out = csv.writer(f)
    out.writerow(["request", "set", "decision", "person 1", "person 2"])
    for r in requests:
        for d in DECISIONS:
            out.writerow([r["no"], r["used_for"], d, given[r["labeller_1"], r["no"], d], given[r["labeller_2"], r["no"], d]])
print("rows:", len(requests) * 9, "| still empty:", empty)
