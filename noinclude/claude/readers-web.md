# The Reader's Web

The Reader's Web is a new part of the browsable web where reader, not the publisher decides what web pages look like. It is similar in philosophy to RSS — the site owner provides only the content, while the reader's software decides how to style and display it — but unlike RSS it is based on standalone documents that can show up in browser tabs, and it supports visible connections between pages.

Eearlier, the Reader's Web was also referred to as **Static Web**, **Default Web** or **Web 1.1**.

## Document Formats

There are three new standalone document formats and three equivalent embedded variants.

### Standalone Formats

| Format | Root element | Content | File extension |
|--------|-------------|---------|----------------|
| **HDOC** | `<hdoc>` | HTML or plain text (no scripts, no styles) | `.hdoc` |
| **CDOC** | `<cdoc>` | An SVG image (a collage) | `.cdoc` |
| **CONDOC** | `<condoc>` | A connection-only document that loads another site's page as the main doc | `.condoc` |

**HDOC** is the primary text document type. It is XML-based, script-free, style-free. Structure: `<metadata>`, `<header>`, `<fallback>`, `<content>` (HTML/text), `<panels>`, `<copy-info>`, `<connections>`.

**CDOC** content is an SVG image (a collage). Connections attach to specific coordinate points on the SVG.

**CONDOC** loads an external URL as the left-panel document and connects it with visible connections to pages on the right. It allows annotating any third-party page with connections without modifying it.

### Embedded Variants

Embedded versions **piggyback on regular HTML pages** — they serve both ordinary visitors and HDOC-aware clients from the same URL:

- **Embedded HDOC** — the HTML page contains a `<div class="hdoc-content">` with the main content and a `<script type="application/json" id="hdoc-data">` block with structured metadata (header, panels, connections, removal-selectors).
- **Embedded CDOC** — a `<script type="application/json" id="cdoc-data">` block with structured data (`svg`, `connections`, `republishing-policy`). The title is the page's `document.title`. The reader turns it into a standalone CDOC (`reader/parsers/EmbCDOCParser.js`) and passes that to the CDOC parser.
- **Embedded CONDOC** — the same pattern, using `id="condoc-data"` (`main`, `description`, `connections`; the title is again `document.title`).
- **Legacy embedded CDOC/CONDOC** — `id="cdoc-source"` / `id="condoc-source"` with the whole standalone source in one `"source"` string. It is still supported temporarily; the structured `-data` script wins if both are present.

### Visible Connections

Documents connect to each other using **visible connections** (called "floating links" or "flinks" in the code). A connection specifies:
- The **target document URL**
- The **source anchor** (a text range in an HDOC, or an x/y point in a CDOC)
- The **destination anchor** (text range in the target HDOC, or point in a target CDOC)

The main document is shown on the left; any connected documents open in tabs on the right (within the reader UI, not regular browser tabs).

### The `forced` flag

All three embedded variants support an optional `"forced": true` (in the `hdoc-data`, `cdoc-data` or `condoc-data` JSON, or in the legacy `cdoc-source` / `condoc-source` JSON). When forced, the extension opens the page in the reader right away. When it is unforced, the normal HTML page is shown: the user can press Ctrl+] to open it in the reader, and the popup hides the parsing-rules editor button. Connected documents are parsed whatever the flag says (embedded HDOC and CDOC; CONDOCs are never connected documents).

## Specs

The specs live in a separate repo, [kgcoder/readers-web-specs](https://github.com/kgcoder/readers-web-specs), under `specs/`. Make all spec changes there. Files: `hdoc.md`, `cdoc.md`, `condoc.md`, `embedded-hdoc.md`, `embedded-cdoc.md`, `embedded-condoc.md`, `connections.md`, `parsing-rules.md`, `static-comments.md`.
