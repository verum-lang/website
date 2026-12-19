#!/usr/bin/env python3
"""Small positive and negative controls for the Pages release checks."""

from importlib import import_module
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import patch

pages = import_module('check-pages-artifact')


class PagesChecks(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.site = Path(directory.name) / 'site'
        self.archive = self.site.parent / 'artifact.tar'
        (self.site / 'ru').mkdir(parents=True)
        (self.site / '.nojekyll').touch()
        (self.site / '.lumen-generation.json').write_text('{}')
        (self.site / 'index.html').write_bytes(b'x' * 513)
        os.link(self.site / 'index.html', self.site / 'ru' / 'index.html')
        (self.site / 'ru' / ('а' * 60 + '.md')).write_bytes(b'long utf8 path')

    def pack(self, dereference=True):
        with tarfile.open(self.archive, 'w', format=tarfile.GNU_FORMAT,
                          dereference=dereference) as package:
            package.add(self.site, arcname='.',
                        filter=lambda item: None if item.name.startswith('./.') else item)

    def test_action_matches_preflight(self):
        if sys.platform.startswith('linux'):
            # Exercise the exact archive flags from upload-pages-artifact v5.0.1.
            subprocess.run(['tar', '--dereference', '--hard-dereference',
                            '--directory', self.site, '-cf', self.archive,
                            '--exclude=.git', '--exclude=.github', '--exclude=.[^/]*', '.'],
                           check=True)
        else:
            self.pack()
        entries = pages.inventory(self.site)
        self.assertEqual(pages.tar_size(entries), self.archive.stat().st_size)
        self.assertNotIn('.lumen-generation.json', entries)
        self.assertEqual(entries['ru/index.html'], 513)
        pages.verify_archive(self.site, entries, self.archive)

    def test_tar_overhead_counts_towards_budget(self):
        entries = pages.inventory(self.site)
        size = pages.tar_size(entries)
        with patch.object(pages, 'BUDGET', size):
            pages.report(entries, size)
        with patch.object(pages, 'BUDGET', size - 1):
            with self.assertRaisesRegex(ValueError, 'exceeds'):
                pages.report(entries, size)

    def test_symlink_in_build(self):
        (self.site / 'other').symlink_to('index.html')
        with self.assertRaisesRegex(ValueError, 'symbolic'):
            pages.inventory(self.site)

    def test_hidden_content_would_be_lost(self):
        (self.site / 'ru' / '.docs').mkdir()
        with self.assertRaisesRegex(ValueError, 'omitted'):
            pages.inventory(self.site)

    def test_tar_must_not_use_hard_links(self):
        self.pack(dereference=False)
        with self.assertRaisesRegex(ValueError, 'link'):
            pages.verify_archive(self.site, pages.inventory(self.site), self.archive)

    def test_missing_file(self):
        self.pack()
        (self.site / 'llms-full.txt').write_text('all pages')
        with self.assertRaisesRegex(ValueError, 'missing'):
            pages.verify_archive(self.site, pages.inventory(self.site), self.archive)

    def test_same_size_changed_content(self):
        self.pack()
        (self.site / 'index.html').write_bytes(b'y' * 513)
        with self.assertRaisesRegex(ValueError, 'content differs'):
            pages.verify_archive(self.site, pages.inventory(self.site), self.archive)


if __name__ == '__main__':
    unittest.main()
