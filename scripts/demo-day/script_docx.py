"""Print the demo-day presenter script as a Word file, for memorizing on paper.

Why: docs/DEMO-DAY.md reads well in the repo, but the presenter rehearses from a printed copy.
This draws the same content from the data script-doc.ts writes, so the two never differ.

In:  runtime/demo-day/script/script.json (scripts/demo-day/script-doc.ts).
Out: runtime/demo-day/script/gapline-demo-day-script.docx.

Run: npm run demo-day -- script  (calls this through uv with python-docx pinned)
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from docx.text.paragraph import Paragraph

FONT = "Pretendard"
INK = RGBColor(0x1A, 0x1A, 0x1A)
MUTED = RGBColor(0x5F, 0x63, 0x68)
CUE = RGBColor(0x1F, 0x5F, 0xA8)
WARN = RGBColor(0x9A, 0x4A, 0x00)
KEY = RGBColor(0x0B, 0x6E, 0x4F)
SAY_PT = 13
BODY_PT = 10
SMALL_PT = 9


def _font(run, size: float, color: RGBColor = INK, bold: bool = False, italic: bool = False):
    # The model keeps Markdown code ticks around file names and commands; paper shows them plain.
    run.text = run.text.replace("`", "")
    run.font.name = FONT
    # Word picks the East Asian font separately; without this, Korean falls back to a default.
    run._element.get_or_add_rPr().get_or_add_rFonts().set(qn("w:eastAsia"), FONT)
    run.font.size = Pt(size)
    run.font.color.rgb = color
    run.font.bold = bold
    run.font.italic = italic
    return run


def _para(doc, text: str = "", size: float = BODY_PT, **style) -> Paragraph:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(3)
    if text:
        _font(p.add_run(text), size, **style)
    return p


def _heading(doc, text: str, level: int) -> None:
    p = doc.add_heading(level=level)
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.space_before = Pt(14 if level <= 2 else 8)
    _font(p.add_run(text), 18 if level == 1 else 13, bold=True)


def _table(doc, header: list[str], rows: list[list[str]], widths_cm: list[float]) -> None:
    table = doc.add_table(rows=1, cols=len(header))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    for cell, text in zip(table.rows[0].cells, header):
        _font(cell.paragraphs[0].add_run(text), SMALL_PT, bold=True)
    for row in rows:
        for cell, text in zip(table.add_row().cells, row):
            _font(cell.paragraphs[0].add_run(text), SMALL_PT)
    for column, width in zip(table.columns, widths_cm):
        column.width = Cm(width)  # the grid LibreOffice reads
        for cell in column.cells:
            cell.width = Cm(width)
    doc.add_paragraph()


def _read(paragraph: Paragraph, read: str, size: float) -> None:
    """talk.ts's reading marks on paper: *stress* in bold, the "/" pauses kept as they are."""
    for i, part in enumerate(read.split("*")):
        if part:
            _font(paragraph.add_run(part), size, bold=i % 2 == 1)


def _item(doc, item: dict) -> None:
    kind = item["kind"]
    if kind == "key":
        p = _para(doc, item["text"], SMALL_PT, color=KEY, bold=True)
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.keep_with_next = True
    elif kind == "cue":
        p = _para(doc)
        p.paragraph_format.keep_with_next = True
        if item.get("at"):
            _font(p.add_run(f"{item['at']}  "), SMALL_PT, MUTED, bold=True)
        if item["text"]:
            _font(p.add_run("화면 ▸ "), SMALL_PT, CUE, bold=True)
            _font(p.add_run(item["text"]), SMALL_PT, CUE)
    elif kind == "listen":
        p = _para(
            doc, f"[ 조용히 {item['seconds']}초 — 영상 소리 ]", SMALL_PT, color=CUE, bold=True
        )
        p.paragraph_format.keep_with_next = True
    elif kind == "say":
        en = _para(doc)
        _read(en, item["read"], SAY_PT)
        en.paragraph_format.left_indent = Cm(0.6)
        en.paragraph_format.space_before = Pt(4)
        en.paragraph_format.space_after = Pt(1)
        en.paragraph_format.keep_with_next = True
        if item["optional"]:
            _font(en.add_run("  (생략 가능)"), SMALL_PT, MUTED, italic=True)
        ko = _para(doc, item["ko"], BODY_PT, color=MUTED)
        ko.paragraph_format.left_indent = Cm(0.6)
        ko.paragraph_format.space_after = Pt(1 if item.get("tone") else 6)
        if item.get("tone"):
            ko.paragraph_format.keep_with_next = True
            tone = _para(doc, f"말투: {item['tone']}", SMALL_PT, color=MUTED, italic=True)
            tone.paragraph_format.left_indent = Cm(0.6)
            tone.paragraph_format.space_after = Pt(6)
    elif kind == "note":
        p = _para(doc, f"⚠ {item['text']}", SMALL_PT, color=WARN)
        p.paragraph_format.left_indent = Cm(0.6)
    else:
        raise ValueError(f"Unknown script item kind: {kind}")


def print_demo_day_script(model: dict, out: Path) -> None:
    """Writes the Word copy of the script.

    Args:
        model: the script as data (script-doc.ts's ScriptModel).
        out: the .docx path to write.
    """
    doc = Document()
    for section in doc.sections:
        section.page_height, section.page_width = Cm(29.7), Cm(21.0)
        section.left_margin = section.right_margin = Cm(2.0)
        section.top_margin = section.bottom_margin = Cm(1.8)
    _heading(doc, model["title"], 1)
    for text in model["intro"]:
        _para(doc, text.replace("**", ""), BODY_PT, color=MUTED)
    _heading(doc, "발음", 2)
    # term, reading, tip: 17 cm of text width.
    _table(doc, model["pronunciation"]["header"], model["pronunciation"]["rows"], [5.5, 6.5, 5.0])
    _heading(doc, "한눈에 보기", 2)
    # page, chapter, screen, length, full film: 17 cm of text width.
    _table(doc, model["runsheet"]["header"], model["runsheet"]["rows"], [1.2, 7.6, 3.8, 2.2, 2.2])
    for page in model["pages"]:
        _heading(doc, page["heading"], 2)
        for item in page["items"]:
            _item(doc, item)
    _heading(doc, "라이브가 어긋날 때", 2)
    _table(doc, model["fallbacks"]["header"], model["fallbacks"]["rows"], [4.0, 7.5, 5.5])
    _heading(doc, "준비 체크리스트", 2)
    for group in model["checklist"]:
        _heading(doc, group["when"], 3)
        for text in group["items"]:
            _para(doc, f"☐  {text}")
    _heading(doc, "예상 질문", 2)
    _para(doc, model["qa"]["intro"], BODY_PT, color=MUTED)
    for i, qa in enumerate(model["qa"]["items"], start=1):
        q = _para(doc, f"{i}. {qa['q']}", BODY_PT, bold=True)
        q.paragraph_format.keep_with_next = True
        a = _para(doc)
        _read(a, f"“{qa['a']}”", SAY_PT - 1)
        a.paragraph_format.left_indent = Cm(0.6)
        a.paragraph_format.keep_with_next = True
        ko = _para(doc, qa["ko"], BODY_PT, color=MUTED)
        ko.paragraph_format.left_indent = Cm(0.6)
    out.parent.mkdir(parents=True, exist_ok=True)
    doc.save(out)


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("usage: script_docx.py <script.json> <out.docx>")
    model = json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
    print_demo_day_script(model, Path(sys.argv[2]))


if __name__ == "__main__":
    main()
