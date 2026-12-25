#!/usr/bin/env python3
"""Check ordered, complete verification with one or more HTML parsers."""

from importlib import import_module
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

docs = import_module('check-rendered-docs')


class RenderedChecks(unittest.TestCase):
    def test_worker_budget(self):
        self.assertEqual(docs.parser_count(1), 1)
        self.assertEqual(docs.parser_count(127), 1)
        self.assertIn(docs.parser_count(100_000), range(1, 5))

    def test_complete_ordered_results(self):
        with TemporaryDirectory() as root:
            files = []
            for index in range(35):
                page = Path(root) / f'{index}.html'
                page.write_text(
                    f'<article><h1>Title</h1><aside data-conformance-status="partial">Page {index}</aside>'
                    '<table><tr><th>A</th><th>B</th></tr><tr><td>A</td></tr></table>'
                    '<pre><code>import "./example";</code></pre>'
                    f'<p>import "./leak-{index}";</p></article>',
                    encoding='utf-8',
                )
                files.append(page)
            serial = list(docs.inspect_files(files, 1))
            self.assertEqual(list(docs.inspect_files(files, 2)), serial)
            self.assertEqual(len(serial), len(files))
            for index, (tables, rows, issues, panels) in enumerate(serial):
                self.assertEqual((tables, rows), (1, 2))
                self.assertEqual(issues, [
                    'table 1 row 2: header has 2 columns, row covers 1',
                    f'raw component import: import "./leak-{index}";',
                ])
                self.assertEqual(panels, docs.Panels(['partial'], [2], [3], [[f'Page {index}']]))

    def test_missing_input_is_fatal(self):
        with TemporaryDirectory() as root:
            for workers in (1, 2):
                with self.subTest(workers=workers), self.assertRaises(FileNotFoundError):
                    list(docs.inspect_files([Path(root) / 'missing.html'], workers))

    def test_unclosed_tags_and_excluded_content(self):
        page = docs.inspect('<article><code>import "./ignored";<code></article>'
                            '<article><p>import "./visible";</p></article>')
        self.assertEqual(page.issues, ['raw component import: import "./visible";'])


if __name__ == '__main__':
    unittest.main()
