# Procedure to Visio

### Automated Business Process Diagram Generation with Python, BPMN, and ELK

Procedure to Visio is a document-processing and workflow automation application that transforms procedural documents into structured business process diagrams and editable Microsoft Visio files.

The application combines document extraction, workflow modeling, automated graph layout, and file conversion into a unified pipeline. It reduces the manual effort required to translate written procedures into visual process diagrams while maintaining consistency in the generated outputs.

Built with **Python, Streamlit, Node.js, and Eclipse Layout Kernel (ELK)**, the project demonstrates how multiple technologies can be integrated to automate a document-intensive business process.

## Key Features

- **Automated document processing:** Extracts procedural information from Microsoft Word (`.docx`) documents.
- **Structured workflow representation:** Transforms extracted procedure data into an intermediate JSON representation.
- **Business process modeling:** Generates BPMN diagrams representing workflow activities, connections, and process structure.
- **Intelligent graph layout:** Uses the ELK layout engine to automatically calculate diagram positions and connections, replacing manually assigned coordinates.
- **A4-oriented diagram layout:** Organizes workflow elements for landscape A4 output, subject to diagram complexity.
- **SVG preview generation:** Produces an SVG representation for reviewing the diagram.
- **Microsoft Visio integration:** Converts generated BPMN diagrams into editable `.vsdx` files.
- **Optional Visio post-processing:** Supports additional formatting of swimlane labels.
- **Multiple execution methods:** Provides both a Streamlit interface and a command-line interface.

## Technology Stack

| Technology | Purpose |
|---|---|
| Python | Document processing, workflow transformation, pipeline orchestration |
| Streamlit | Interactive web application |
| Node.js | Execution environment for the layout engine |
| Eclipse Layout Kernel (ELK) | Automated graph layout and diagram positioning |
| BPMN | Business process modeling and diagram structure |
| JSON | Intermediate structured workflow representation |
| SVG | Diagram preview and visualization |
| Microsoft Visio (VSDX) | Editable diagram output |

## System Architecture

The application follows a modular document-to-diagram processing pipeline:

```text
               Microsoft Word (.docx)
                         |
                         v
               Document Extraction
                (Section 6 Table)
                         |
                         v
                 Workflow Parser
                         |
                         v
                  Workflow JSON
                         |
                         v
                Node.js + ELK
            Automated BPMN Layout
                         |
                         v
                   BPMN + DI
              (Diagram Coordinates)
                         |
               +---------+---------+
               |                   |
               v                   v
          SVG Preview         VSDX Conversion
                                   |
                                   v
                          Optional Microsoft
                          Visio Post-processing
                                   |
                                   v
                           Editable Diagram
```

### 1. Document Extraction

The pipeline begins by reading a Microsoft Word document and extracting the procedural information from its Section 6 table.

This stage prepares the source information for subsequent workflow processing.

### 2. Workflow Parsing

The extracted procedure is transformed into a structured JSON representation.

This intermediate format separates document interpretation from diagram generation, allowing the layout and conversion stages to operate on structured workflow data.

### 3. Automated Diagram Layout

The application uses a Node.js-based layout engine powered by **Eclipse Layout Kernel (ELK)**.

ELK calculates the positioning of workflow elements and their connections, reducing the need for manually defined diagram coordinates.

The layout is designed around A4 landscape constraints.

### 4. BPMN Generation

The application generates a BPMN file containing Diagram Interchange (DI) coordinates calculated by the layout engine.

This representation captures both the process structure and the spatial information required for visualization.

### 5. Visualization and Visio Conversion

The generated BPMN diagram is used to produce an SVG preview and an editable Microsoft Visio (`.vsdx`) file.

An optional post-processing step can adjust swimlane labels in Microsoft Visio.

## Getting Started

### Prerequisites

Before running the application, ensure the following tools are installed:

- Python
- Node.js and npm
- Git (optional, for cloning the repository)

Additional system dependencies may be required by the BPMN-to-VSDX conversion or optional Visio post-processing components.

### 1. Clone the Repository

```bash
git clone <repository-url>
cd <repository-folder>
```

### 2. Configure the Python Environment

Create a Python virtual environment:

```bash
python -m venv .venv
```

Activate the environment.

**Windows:**

```powershell
.venv\Scripts\activate
```

**macOS / Linux:**

```bash
source .venv/bin/activate
```

Install the Python dependencies:

```bash
pip install -r requirements.txt
```

### 3. Install the Layout Engine Dependencies

```bash
cd layout_engine
npm install
cd ..
```

### 4. Run the Application

**Option A — Streamlit Web Interface**

```bash
python -m streamlit run app.py
```

Open the local Streamlit URL displayed in your terminal.

**Option B — Command-Line Interface**

```bash
python main.py "path\to\procedure.docx"
```

Replace the example path with the location of your procedural Word document.

## Engineering Design Decisions

### Why ELK Instead of Manual Coordinates?

The previous implementation generated BPMN layout coordinates using ProcessPiper and attempted to fit diagrams onto A4 pages through predefined positioning constants.

Although this approach worked for certain processes, it became increasingly difficult to maintain as workflow complexity increased.

Different procedures introduced variations in the number of activities, decision points, connections, and swimlanes.

To address these limitations, the layout responsibility was moved to **Eclipse Layout Kernel (ELK)**.

This architectural change provides several advantages:

- **Separation of concerns:** Python handles extraction, parsing, and file conversion, while ELK manages diagram positioning.
- **Improved maintainability:** Diagram coordinates no longer depend on extensive case-specific adjustments.
- **Better adaptability:** The layout engine can organize workflows with different structures and levels of complexity.
- **Modular architecture:** The layout component can evolve independently of the document-processing pipeline.

This design demonstrates the use of specialized software components to address a complex integration and layout problem.

## Current Limitations

### A4 Page Constraints

The application targets A4 landscape diagrams.

However, physical page dimensions limit how much information can be displayed while preserving readability.

For example, a procedure containing more than 30 activities may not fit legibly on a single A4 page.

The use of an automated graph layout engine improves the organization of diagram elements but does not eliminate these physical constraints.

### Future Improvements

Potential improvements include:

- Automatic multi-page A4 diagram generation.
- Enhanced support for increasingly complex business processes.
- Additional validation of workflow structures before diagram generation.
- Improved diagram formatting and customization.
- Expanded automated testing for document parsing and diagram conversion.

## Project Relevance

Procedure to Visio demonstrates practical experience in:

- End-to-end workflow automation.
- Document processing and data transformation.
- Business process modeling.
- Integration between Python and Node.js components.
- Structured data exchange using JSON.
- Modular application architecture.
- Automated diagram generation and file conversion.

The project illustrates how software engineering can reduce repetitive work and transform structured business information into usable technical artifacts.

## Author
Copyright (c) 2026 Xavier Andres Carpio Layedra 
All rights reserved.
