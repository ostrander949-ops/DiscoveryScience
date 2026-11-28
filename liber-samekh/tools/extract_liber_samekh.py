#!/usr/bin/env python3
"""
Build content/liber_samekh.json from a locally saved copy of the O.T.O. Hungary
HTML edition of Liber DCCC (Liber Samekh).

    python3 -I tools/extract_liber_samekh.py <saved-source.html> content/liber_samekh.json

The source HTML itself is NOT committed: it contains modern editorial footnotes
(c) O.T.O. Hungary 2014-2019 (proof-read and edited by Frater D.M.T.).  Only
Crowley's text (first published 1929 as Appendix IV of *Magick in Theory and
Practice*) and the footnotes classified below as Crowley's own are reproduced.
Modern editorial notes are recorded as *present but not reproduced*, with the
note number so a reader can consult them in the source.

Nothing is invented: lines the source itself leaves incomplete are flagged
`unresolved` and left as they are.
"""
import hashlib
import html
import json
import re
import sys

# ---------------------------------------------------------------------------
# Footnote attribution table.  Key: (point, section, note-number).
#   "crowley"   - note judged to be Crowley's own (present in the 1929 text)
#   "editorial" - modern editorial note (not reproduced)
#   "uncertain" - attribution not established; not reproduced, flagged
# Bracketed notes "[...]" are the source editor's convention for insertions.
# Classification is PROVISIONAL until checked against a scan of the 1929
# Lecram Press printing (see HISTORICAL_SOURCES.md, item V-1).
# Paragraph-level overrides: a note whose later paragraphs are editorial.
# ---------------------------------------------------------------------------
C, E, U = "crowley", "editorial", "uncertain"
ATTRIB = {
    ("I", "A", "*"): E, ("I", "A", "1"): E, ("I", "A", "2"): E, ("I", "A", "3"): E,
    ("I", "Aa", "1"): E, ("I", "Aa", "2"): E, ("I", "Aa", "3"): E,
    ("I", "B", "1"): C, ("I", "D", "1"): C, ("I", "D", "2"): E,
    ("I", "E", "1"): C, ("I", "E", "2"): C, ("I", "F", "1"): C, ("I", "F", "2"): E,
    ("I", "G", "1"): C, ("I", "G", "2"): E, ("I", "G", "3"): C, ("I", "G", "4"): C,
    ("I", "G", "5"): U, ("I", "G", "6"): E, ("I", "J", "1"): C,
    ("II", "A", "1"): E, ("II", "A", "2"): E, ("II", "A", "3"): E, ("II", "A", "4"): C,
    ("II", "A", "5"): E, ("II", "A", "6"): E, ("II", "A", "7"): U,
    ("II", "Aa", "1"): E, ("II", "Aa", "2"): E,
    ("II", "B", "1"): E, ("II", "B", "2"): E, ("II", "B", "3"): E, ("II", "B", "4"): E,
    ("II", "B", "5"): E, ("II", "B", "6"): E, ("II", "B", "7"): C, ("II", "B", "8"): C,
    ("II", "B", "9"): C, ("II", "C", "1"): E, ("II", "F", "1"): E, ("II", "Ff", "1"): E,
    ("II", "G", "1"): C, ("II", "Gg", "1"): E, ("II", "Gg", "2"): E, ("II", "Gg", "3"): C,
    ("II", "Gg", "4"): E, ("II", "Gg", "5"): C,
    ("II", "J", "1"): C, ("II", "J", "2"): E, ("II", "J", "3"): E, ("II", "J", "4"): C,
    ("II", "J", "5"): E, ("II", "J", "6"): E, ("II", "J", "7"): C, ("II", "J", "8"): C,
    ("II", "J", "9"): C, ("II", "J", "10"): C, ("II", "J", "11"): E, ("II", "J", "12"): E,
    ("III", "S", "1"): E, ("III", "S", "2"): E, ("III", "S", "3"): C, ("III", "S", "4"): C,
    ("III", "S", "5"): C, ("III", "S", "6"): E, ("III", "S", "7"): E, ("III", "S", "8"): C,
    ("III", "S", "9"): C, ("III", "S", "10"): E, ("III", "S", "11"): C, ("III", "S", "12"): C,
    ("III", "S", "13"): E, ("III", "S", "14"): E, ("III", "S", "15"): C, ("III", "S", "16"): C,
}
# Notes whose first paragraph is Crowley's but whose continuation is editorial.
FIRST_PARA_ONLY = {("I", "B", "1"), ("I", "E", "2"), ("II", "J", "9")}

# Lines the source leaves visibly incomplete (verified in the saved HTML).
UNRESOLVED_FRAGMENTS = [
    "applicable only to the relation",
    "and also of the power",
    "Abode of the Light ....",
]

# Probable transcription slips in the web witness. Recorded, NOT corrected.
SUSPECTED_TYPOS = ["The Beas that", "conception of of", "AOPHRASZ", "inscrutable in inviolable",
                   "that is should", "for forces of the Adept", "valid an vital", "ecstasic"]

# Point I section titles exactly as printed in the source.
DIRECTIONS = {  # from Point II of the same text (provenance: primary text)
    "B": {"element": "Air", "quarter": "East", "bearing_deg": 90, "colour": "golden glory",
          "colour_hex": "#EACB70", "zootype": "Solar-Phallic Bird, of a Mercurial nature",
          "point2_ref": "II.B: 'This Section B invokes Air in the East, with a shaft of golden glory.'"},
    "C": {"element": "Fire", "quarter": "South", "bearing_deg": 180, "colour": "flame red",
          "colour_hex": "#C8402E", "zootype": "Solar-Phallic Lion of a Uranian nature",
          "point2_ref": "II.C: 'The adept now invokes Fire in the South; flame red are the rays...'"},
    "D": {"element": "Water", "quarter": "West", "bearing_deg": 270, "colour": "blue radiance",
          "colour_hex": "#4C7FD0", "zootype": "Solar-Phallic Dragon-Serpent, of a Neptunian nature",
          "point2_ref": "II.D: 'He invokes Water in the West, his Wand billowing forth blue radiance.'"},
    "E": {"element": "Earth", "quarter": "North", "bearing_deg": 0, "colour": "green flame",
          "colour_hex": "#4FA36A", "zootype": "Solar-Phallic Hippopotamus of a Venereal nature",
          "point2_ref": "II.E: 'He goes to the North to invoke Earth; flowers of green flame flash from his weapon.'"},
    "F": {"element": "Spirit", "quarter": "Vertical (upward), facing Boleskine", "bearing_deg": None,
          "colour": None, "colour_hex": "#8064BC", "zootype": None,
          "point2_ref": "II.F: returns to the Tiphereth square, invokes spirit facing toward Boleskine ... extending his will ... vertically upward."},
    "G": {"element": "Spirit", "quarter": "Withdrawn; Passive Invoking Pentagram of Spirit", "bearing_deg": None,
          "colour": None, "colour_hex": "#8064BC", "zootype": None,
          "point2_ref": "II.G: repeats the signs as before, save that he makes the Passive Invoking Pentagram of Spirit."},
}

SEC_RE = re.compile(r"^Section ([A-Z][a-z]?)\.?\s*(?:—\s*(.*))?$")
LINE_RE = re.compile(r"^Line ([\d,\s]+)$")
NOTE_RE = re.compile(r"^\[(\*|\d+)\]\s*(.*)$")


def html_to_text(raw: str) -> str:
    s = re.sub(r"(?is)<(script|style).*?</\1>", "", raw)
    s = re.sub(r"(?i)<br\s*/?>", "\n", s)
    s = re.sub(r"(?i)</(p|div|h\d|li|tr|table)>", "\n", s)
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s).replace("\xa0", " ")
    return re.sub(r"\n\s*\n+", "\n\n", s)


def norm(s: str) -> str:
    return re.sub(r"[ \t]+", " ", s).strip()


def mark_note_refs(text: str, numbers: list, start_hint: int = 0):
    """Replace inline footnote digits with {n} markers, sequentially."""
    out, pos, found = text, 0, []
    for n in numbers:
        if n == "*":
            m = re.search(r"(?<=[A-Za-z\.])\*", out[pos:])
        else:
            tail = r"(?![0-9\-–]|[.,][0-9])"
            m = re.search(r"(?<=[A-Za-z\)\"”!\.,;:\]'’?-])" + re.escape(n) + tail, out[pos:]) or \
                re.search(r"((?<=[A-Za-z\)\"”!\.,;:\]'’?-])\s|(?<=[0-9]) )" + re.escape(n) + tail, out[pos:])
        if not m:
            continue
        a, b = pos + m.start(), pos + m.end()
        out = out[:a] + "{" + n + "}" + out[b:]
        pos = a + len(n) + 2
        found.append(n)
    return out, found


def parse(text: str):
    lines = text.split("\n")
    # locate the three Points and the appendix
    idx = {k: i for i, l in enumerate(lines) for k in ["POINT I", "POINT II", "POINT III", "APPENDIX"] if l.strip() == k}
    head = [norm(l) for l in lines[: idx["POINT I"]] if norm(l)]
    return head, lines[idx["POINT I"] + 1: idx["POINT II"]], lines[idx["POINT II"] + 1: idx["POINT III"]], lines[idx["POINT III"] + 1: idx["APPENDIX"]]


def split_blocks(block_lines, point):
    """Yield (section_id, title, body_lines, note_lines) per section."""
    sections, cur = [], None
    preamble = []
    for raw in block_lines:
        s = norm(raw)
        m = SEC_RE.match(s)
        if m:
            cur = {"id": m.group(1), "title": (m.group(2) or "").strip(), "body": [], "notes": [], "in_notes": False}
            sections.append(cur)
            continue
        if cur is None:
            preamble.append(raw)
            continue
        if s == "Notes:":
            cur["in_notes"] = True
            continue
        (cur["notes"] if cur["in_notes"] else cur["body"]).append(raw)
    return preamble, sections


def parse_notes(note_lines, point, sec):
    notes, cur = [], None
    for raw in note_lines:
        s = norm(raw)
        if not s:
            if cur:
                cur["_paras"].append("")
            continue
        m = NOTE_RE.match(s)
        if m:
            cur = {"n": m.group(1), "_paras": [m.group(2)]}
            notes.append(cur)
        elif cur:
            cur["_paras"].append(s)
    result = []
    for nt in notes:
        paras, buf = [], []
        for p in nt["_paras"] + [""]:
            if p == "":
                if buf:
                    paras.append(" ".join(buf))
                    buf = []
            else:
                buf.append(p)
        key = (point, sec, nt["n"])
        attrib = ATTRIB.get(key, U)
        entry = {"n": nt["n"], "attribution": attrib, "classification_status": "provisional"}
        if attrib == C:
            keep = paras[:1] if key in FIRST_PARA_ONLY else paras
            entry["text"] = keep
            entry["provenance"] = "author_commentary"
            if key in FIRST_PARA_ONLY and len(paras) > 1:
                entry["editorial_continuation_omitted"] = len(paras) - 1
        else:
            entry["text"] = None
            entry["provenance"] = "later_interpretation" if attrib == E else "unresolved"
            entry["omitted_reason"] = ("Modern editorial note in the O.T.O. Hungary web edition (c) 2014-2019; not reproduced."
                                       if attrib == E else
                                       "Attribution (Crowley vs. modern editor) not yet verified against the 1929 printing; not reproduced.")
            entry["sha256_of_source_note"] = hashlib.sha256(" ".join(paras).encode()).hexdigest()
        result.append(entry)
    return result


def flag_unresolved(s):
    return any(f in s for f in UNRESOLVED_FRAGMENTS)


def point1(sections):
    out = []
    for sec in sections:
        notes = parse_notes(sec["notes"], "I", sec["id"])
        nums = [n["n"] for n in notes]
        body = [l for l in sec["body"]]
        items, i = [], 0
        clean = [(len(l) - len(l.lstrip(" ")), norm(l)) for l in body]
        clean = [c for c in clean if c[1]]
        while i < len(clean):
            ind, s = clean[i]
            nxt = clean[i + 1][1] if i + 1 < len(clean) else ""
            is_name = (ind >= 5 and re.match(r"^[A-Z][A-Za-z\-:\s]*\d?$", s) and not s.startswith("I am")
                       and (nxt.startswith('"') or nxt.startswith("(Vide") or nxt.startswith("“")))
            if is_name:
                items.append({"type": "barbarous_name", "name": s, "gloss": nxt})
                i += 2
                continue
            if (s.startswith("Hear me") or s.startswith("Hear Me")) and len(s) > 40:
                t = "charge_refrain"
            elif "conception" in s.lower():
                t = "rubric_conception"
            else:
                t = "invocation_line"
            items.append({"type": t, "text": s})
            i += 1
        # footnote markers, sequentially through the section
        joined = " ".join(it.get(k, "") for it in items for k in ("name", "gloss", "text"))
        found = [n for n in nums if not mark_note_refs(joined, [n])[1]]  # absent: pre-mark as handled
        for it in items:
            for k in ("name", "gloss", "text"):
                if k in it:
                    rest = [n for n in nums if n not in found]
                    it[k], f = mark_note_refs(it[k], rest)
                    found += f
            sus = [t for t in SUSPECTED_TYPOS if t in it.get("gloss", "") + it.get("text", "")]
            if sus:
                it["suspected_transcription_error"] = sus
            if flag_unresolved(it.get("gloss", "") + it.get("text", "")):
                it["unresolved"] = "Text in the source is visibly incomplete (ellipsis/truncation). Not reconstructed."
        for it in items:
            if it["type"] == "barbarous_name":
                it["name_clean"] = re.sub(r"\{[^}]+\}", "", it["name"]).strip()
        out.append({
            "id": f"I.{sec['id']}", "letter": sec["id"], "title": sec["title"],
            "provenance": "primary_text", "items": items, "notes": notes,
            "direction": DIRECTIONS.get(sec["id"]),
            "note_markers_located": found,
        })
    return out


def commentary(sections, point):
    out = []
    for sec in sections:
        notes = parse_notes(sec["notes"], point, sec["id"])
        nums = [n["n"] for n in notes]
        parts, cur = [], {"line": None, "paragraphs": []}
        for raw in sec["body"]:
            s = norm(raw)
            if not s:
                continue
            m = LINE_RE.match(s)
            if m:
                if cur["paragraphs"] or cur["line"]:
                    parts.append(cur)
                cur = {"line": m.group(1).replace(" ", ""), "paragraphs": []}
                continue
            cur["paragraphs"].append(s)
        parts.append(cur)
        joined = " ".join(t for p in parts for t in p["paragraphs"])
        found = [n for n in nums if not mark_note_refs(joined, [n])[1]]
        for p in parts:
            for k, para in enumerate(p["paragraphs"]):
                rest = [n for n in nums if n not in found]
                txt, f = mark_note_refs(para, rest)
                found += f
                p["paragraphs"][k] = txt
            p["suspected_transcription_error"] = [t for t in SUSPECTED_TYPOS for x in p["paragraphs"] if t in x]
            p["unresolved"] = [i for i, t in enumerate(p["paragraphs"]) if flag_unresolved(t)]
        out.append({"id": f"{point}.{sec['id']}", "letter": sec["id"], "provenance": "author_commentary",
                    "parts": parts, "notes": notes, "note_markers_located": found})
    return out


def main():
    src_path, dest = sys.argv[1], sys.argv[2]
    raw = open(src_path, encoding="utf-8", errors="replace").read()
    text = html_to_text(raw)
    head, p1, p2, p3 = parse(text)
    _, s1 = split_blocks(p1, "I")
    pre1 = [norm(l) for l in p1 if norm(l)][:6]
    pre2, s2 = split_blocks(p2, "II")
    # Point III: single scholion; give it the pseudo-section id "S"
    p3_lines = ["Section S"] + p3
    pre3, s3 = split_blocks(p3_lines, "III")
    p3_head = [norm(l) for l in p3 if norm(l)][:2]
    data = {
        "schema": "discoveryscience.libersamekh.text/1",
        "work": "Liber Samekh: Theurgia Goetia Summa (Congressus Cum Daemone), sub figura DCCC",
        "author": "Aleister Crowley (1875-1947)",
        "first_publication": "Appendix IV, Magick in Theory and Practice (Paris: Lecram Press, 1929)",
        "composition": "Prepared An XVII, Sun in Virgo (September 1921), Abbey of Thelema, Cefalu, for Frater Progradior (Frank Bennett), per the text's own heading.",
        "witness": {
            "id": "SRC-OTOHU-DCCC",
            "url": "https://www.otohungary.org/documents/publication/english/Liber_DCCC.html",
            "retrieved_utc": "2026-11-28",
            "sha256_of_retrieved_html": hashlib.sha256(raw.encode("utf-8", "replace")).hexdigest(),
            "note": "Digital edition proof-read and edited by Frater D.M.T. for Bahlasti Ompehda O.T.O. Hungary. Editorial footnotes omitted here.",
        },
        "text_version": None,
        "front_matter": head[head.index("Liber Samekh"):] if "Liber Samekh" in head else head,
        "point_I": {"title": "POINT I", "heading": pre1, "sections": point1(s1)},
        "point_II": {"title": "POINT II", "heading": [norm(l) for l in pre2 if norm(l)], "sections": commentary(s2, "II")},
        "point_III": {"title": "POINT III", "heading": p3_head, "sections": commentary(s3, "III")},
        "appendix_in_source": "The source's appendix (Greek text of the Stele of Jeu, editorial) is not reproduced.",
    }
    # strip the Point III heading lines from the scholion paragraphs
    sch = data["point_III"]["sections"][0]["parts"][0]["paragraphs"]
    while sch and sch[0] in p3_head:
        sch.pop(0)
    body = json.dumps({k: data[k] for k in ("point_I", "point_II", "point_III")}, ensure_ascii=False, sort_keys=True)
    data["text_version"] = "dccc-otohu-" + hashlib.sha256(body.encode()).hexdigest()[:12]
    with open(dest, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    # report
    for pt in ("point_I", "point_II", "point_III"):
        for s in data[pt]["sections"]:
            nn = [n["n"] for n in s["notes"]]
            joined = json.dumps(s.get("items", s.get("parts")), ensure_ascii=False)
            miss = [n for n in nn if "{" + n + "}" not in joined]
            print(pt, s["id"], "items" if pt == "point_I" else "parts", len(s.get("items", s.get("parts", []))),
                  "notes", len(nn), "unlocated", miss)
    print("text_version", data["text_version"])


if __name__ == "__main__":
    main()
