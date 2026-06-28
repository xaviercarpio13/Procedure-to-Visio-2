# Procedure to Visio - ELK layout version

This version replaces the ProcessPiper/manual-coordinate BPMN layout with a Node + ELK layout engine.

## Why

The previous version generated BPMN coordinates using ProcessPiper and then tried to force the diagram into A4 with constants. That becomes fragile case by case. This version keeps your Python extraction/parser/converter pipeline, but delegates diagram layout to ELK, a real graph layout engine.

## Setup

Python:

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

Node layout engine:

```bash
cd layout_engine
npm install
cd ..
```

Run:

```bash
python -m streamlit run app.py
```

Or CLI:

```bash
python main.py "path\to\procedure.docx"
```

## Pipeline

```text
DOCX
→ extract section 6 table
→ workflow JSON
→ Node + ELK A4 BPMN layout
→ BPMN file with DI coordinates
→ SVG preview
→ VSDX conversion
→ optional Visio post-process for lane labels
```

## Important note about A4

A4 landscape is physically limited. For very large processes, no layout engine can make a 30+ step process both single-page and readable. The next production feature should be automatic multi-page A4 splitting.
