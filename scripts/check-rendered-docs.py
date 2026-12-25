#!/usr/bin/env python3
"""Check rendered documentation for leaked source, malformed tables and conformance panels."""
from concurrent.futures import ProcessPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from typing import NamedTuple
import json
import os
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
IDENT = r"[$A-Za-z_][$\w]*"
NAMED = r"\{[\w$\s,]*\}"
NAMESPACE = rf"\*\s+as\s+{IDENT}"
BINDING = rf"(?:{NAMED}|{NAMESPACE}|{IDENT}(?:\s*,\s*(?:{NAMED}|{NAMESPACE}))?)"
IMPORT = re.compile(rf"\b(?:import\s+{BINDING}|export\s+(?:{NAMED}|\*))\s+from\s+['\"][^'\"]+['\"]")
SIDE_EFFECT_IMPORT = re.compile(r"\bimport\s+[\"'][^\"']+[\"']\s*;?")
JSX_TEXT = re.compile(r"</?[A-Z][A-Za-z0-9_.]*(?:\s+[A-Za-z_:][\w:.-]*\s*=|\s*/>)")
COMPONENTS = {'stdlibstatus', 'modulestatus', 'lifecyclebadge', 'tierbadge', 'testcovbadge'}
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}


class TableWidths:
    """Track the rendered columns in one table, independently of nested tables."""

    def __init__(self, number):
        self.number = number
        self.widths = []
        self.header = None
        self.spans = []

    def start(self, tag, attrs, issues):
        if tag in ('thead', 'tbody', 'tfoot'):
            self.spans.clear()  # Row spans cannot cross row groups.
        elif tag == 'tr':
            row = len(self.widths) + 1
            self.spans = [(end, width) for end, width in self.spans if end >= row]
            self.widths.append(sum(width for _, width in self.spans))
        elif tag in ('th', 'td') and self.widths:
            row = len(self.widths)
            if tag == 'th' and self.header is None:
                self.header = row - 1
            try:
                width = int(attrs.get('colspan', '1'))
                height = int(attrs.get('rowspan', '1'))
                if width < 1 or height < 0:
                    raise ValueError
            except (TypeError, ValueError):
                issues.append(f'table {self.number} row {row}: invalid colspan or rowspan')
                return
            self.widths[-1] += width
            if height != 1:
                # rowspan="0" fills the remaining rows of the group.
                self.spans.append((row + height - 1 if height else float('inf'), width))

    def check(self, issues):
        if self.header is None:
            return
        expected = self.widths[self.header]
        for row, width in enumerate(self.widths, 1):
            if width != expected:
                issues.append(f'table {self.number} row {row}: header has {expected} columns, row covers {width}')


class RenderedDoc(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.prose = []
        self.issues = []
        self.statuses = []
        self.panel_text = []
        self.panel_depth = None
        self.tag_number = 0
        self.title_positions = []
        self.status_positions = []
        self.tables = []
        self.table_count = 0
        self.row_count = 0

    def handle_starttag(self, tag, attrs):
        self.tag_number += 1
        in_doc = tag == 'article' or 'article' in self.stack
        if in_doc and not any(t in self.stack for t in ('pre', 'code', 'script', 'style')):
            attr_map = dict(attrs)
            if tag == 'table':
                self.table_count += 1
                self.tables.append(TableWidths(self.table_count))
            elif self.tables and tag in ('thead', 'tbody', 'tfoot', 'tr', 'th', 'td'):
                self.tables[-1].start(tag, attr_map, self.issues)
            if tag == 'h1':
                self.title_positions.append(self.tag_number)
            if tag in COMPONENTS or JSX_TEXT.search(self.get_starttag_text()):
                self.issues.append(f'raw component element: {self.get_starttag_text()}')
            value = attr_map.get('data-conformance-status')
            if value is not None:
                self.statuses.append(value)
                self.status_positions.append(self.tag_number)
                self.panel_text.append([])
                self.panel_depth = len(self.stack)
        if tag not in VOID:
            self.stack.append(tag)
        if tag in ('pre', 'code', 'p', 'div'):
            self.prose.append('\n')

    def handle_endtag(self, tag):
        if tag == 'table' and self.tables:
            table = self.tables.pop()
            table.check(self.issues)
            self.row_count += len(table.widths)
        if self.panel_depth is not None and tag == 'aside' and len(self.stack) == self.panel_depth + 1:
            self.panel_depth = None
        if self.stack and self.stack[-1] == tag:
            self.stack.pop()
        elif tag in self.stack:
            # An unmatched inner element closes with its nearest matching ancestor.
            del self.stack[len(self.stack) - 1 - self.stack[::-1].index(tag):]
        if tag in ('pre', 'code', 'p', 'div'):
            self.prose.append('\n')

    def handle_data(self, data):
        if 'article' in self.stack and not any(t in self.stack for t in ('pre', 'code', 'script', 'style')):
            self.prose.append(data)
            if self.panel_depth is not None:
                self.panel_text[-1].append(data)

    def finish(self):
        text = ''.join(self.prose)
        self.issues.extend(f'raw component source: {m.group(0)}' for m in IMPORT.finditer(text))
        self.issues.extend(f'raw component import: {m.group(0)}' for m in SIDE_EFFECT_IMPORT.finditer(text))
        self.issues.extend(f'raw JSX text: {m.group(0)}' for m in JSX_TEXT.finditer(text))
        return self.issues


def inspect(html):
    doc = RenderedDoc()
    doc.feed(html)
    doc.finish()
    return doc


class Panels(NamedTuple):
    statuses: list[str]
    title_positions: list[int]
    status_positions: list[int]
    panel_text: list[list[str]]


def inspect_file(file: Path) -> tuple[int, int, list[str], Panels | None]:
    # Keep the parser and the full page text local to the process that reads it.
    doc = inspect(file.read_text(encoding='utf-8'))
    panels = Panels(doc.statuses, doc.title_positions, doc.status_positions, doc.panel_text) if doc.statuses else None
    return doc.table_count, doc.row_count, doc.issues, panels


def parser_count(page_count: int) -> int:
    if hasattr(os, 'process_cpu_count'):
        available = os.process_cpu_count()
    elif hasattr(os, 'sched_getaffinity'):
        available = len(os.sched_getaffinity(0))
    else:
        available = os.cpu_count()
    # Bound CPU and memory on shared runners. Small trees stay in this process.
    return max(1, min(4, available or 1, page_count // 128))


def inspect_files(files, workers):
    if workers == 1:
        yield from map(inspect_file, files)
    else:
        # map preserves diagnostic order even when later pages finish first.
        with ProcessPoolExecutor(max_workers=workers) as pool:
            yield from pool.map(inspect_file, files, chunksize=16)


def conformance_sources():
    # Read metadata once through Lumen. A partial YAML parser would silently
    # omit nested defect summaries from the rendered-content verification.
    data = subprocess.check_output(['node', 'scripts/conformance-sources.mjs'], cwd=ROOT)
    return json.loads(data)


def self_test():
    assert inspect("<article><p>import StdlibStatus from '@site/Status';</p></article>").issues
    assert inspect("<article>import './widget.css';</article>").issues
    assert inspect('<article><StdlibStatus status="partial" /></article>').issues
    assert inspect('<article>&lt;OtherStatus status="partial" /&gt;</article>').issues
    literal = "import StdlibStatus from '@site/Status'; &lt;StdlibStatus status=\"partial\" /&gt;"
    assert not inspect(f'<article><pre><code>{literal}</code></pre></article>').issues
    assert not inspect(f'<article><code>{literal}</code><p>List&lt;T&gt;</p></article>').issues
    panel = inspect('<article><h1>Title</h1><aside data-conformance-status="partial">Safe &lt;T&gt;</aside><p>Outside</p></article>')
    assert panel.statuses == ['partial']
    assert panel.panel_text == [['Safe <T>']]
    head = '<article><table><thead><tr><th colspan="2">AB</th><th>C</th></tr></thead><tbody>'
    end = '</tbody></table></article>'
    nested = '<table><tr><th>X</th></tr><tr><td>x</td></tr></table>'
    body = f'<tr><td rowspan="2">a</td><td colspan="2">{nested}</td></tr><tr><td>b</td><td>c</td></tr>'
    assert not inspect(head + body + end).issues
    assert inspect(head + '<tr><td>a</td><td>b</td></tr>' + end).issues == [
        'table 1 row 2: header has 3 columns, row covers 2']
    assert inspect(head + '<tr><td colspan="4">a</td></tr>' + end).issues == [
        'table 1 row 2: header has 3 columns, row covers 4']
    assert inspect(head + '<tr><td colspan="0">a</td></tr>' + end).issues


def main():
    self_test()
    build = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / (os.environ.get('LUMEN_OUT_DIR') or 'build')
    translated_locales = (
        'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh',
        'pt-br', 'ko', 'zh-tw', 'pl', 'it', 'tr', 'vi', 'id',
    )
    doc_roots = [build / 'docs'] + [build / loc / 'docs' for loc in translated_locales]
    files = sorted(p for root_dir in doc_roots if root_dir.exists() for p in root_dir.rglob('*.html'))
    if not files:
        print(f'FAIL: no rendered docs found in {build / "docs"}')
        return 1
    issues = []
    by_route = {}
    tables = rows = 0
    results = inspect_files(files, parser_count(len(files)))
    for file, (table_count, row_count, errors, panels) in zip(files, results, strict=True):
        tables += table_count
        rows += row_count
        if panels:
            rel = '/' + file.relative_to(build).as_posix()
            route = re.sub(r'/index\.html$', '', rel)
            route = re.sub(r'\.html$', '', route) or '/'
            by_route[route] = panels
        issues.extend(f'{file.relative_to(build)}: {issue}' for issue in errors)

    status_pages = 0
    for fm in conformance_sources():
        md = ROOT / fm['file']
        status_pages += 1
        status = fm['status']
        expected = 'unaudited' if status == 'undocumented' else status
        rel = md.relative_to(ROOT / 'docs').as_posix()[:-3]
        default_route = '/docs/' + re.sub(r'(?:^|/)index$', '', rel)
        route = fm.get('slug') or default_route
        route = route.rstrip('/') or '/'
        doc = by_route.pop(route, None)
        if not doc or doc.statuses != [expected]:
            issues.append(f'{route}: expected exactly one conformance status {expected!r}, got {doc.statuses if doc else "missing page"}')
            continue
        if not doc.title_positions or doc.status_positions[0] <= doc.title_positions[0]:
            issues.append(f'{route}: the conformance panel must follow the document title')
        visible = ' '.join(' '.join(doc.panel_text[0]).split())
        expected_text = [str(fm.get('status_detail', ''))]
        for defect in fm.get('status_defects') or []:
            if isinstance(defect, dict):
                expected_text.extend((str(defect.get('area', '')), str(defect.get('summary', ''))))
        for value in expected_text:
            norm = ' '.join(value.split())
            if norm and norm not in visible:
                issues.append(f'{route}: conformance content missing from the panel: {value}')

    for route in by_route:
        issues.append(f'{route}: unexpected conformance panel without a corresponding source status')
    for issue in issues:
        print(issue)
    print(f'rendered-docs: {len(files)} pages, {status_pages} status pages, {tables} tables, {rows} rows, {len(issues)} violation(s); self-tests passed')
    return bool(issues)


if __name__ == '__main__':
    sys.exit(main())
