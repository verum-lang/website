#!/usr/bin/env python3
"""Positive and negative unit tests for Cloudflare Pages validation and staging."""

from contextlib import redirect_stdout
import errno
from importlib import import_module
import io
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

pages = import_module('check-pages-artifact')


def write_sparse(path: Path, size: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('wb') as handle:
        handle.truncate(size)


class CloudflarePagesChecks(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.site = self.root / 'build'
        self.stage = self.root / 'build-cf'
        self.site.mkdir(parents=True)

        # Required Cloudflare Pages files.
        (self.site / 'index.html').write_text('<!doctype html><h1>Verum</h1>', encoding='utf-8')
        (self.site / '404.html').write_text('<!doctype html><h1>404</h1>', encoding='utf-8')
        (self.site / '_headers').write_text('/*\n  X-Content-Type-Options: nosniff\n', encoding='utf-8')
        (self.site / '_redirects').write_text('/pt /pt-br/ 301\n', encoding='utf-8')
        (self.site / 'llms.txt').write_text('# Verum\n', encoding='utf-8')
        (self.site / 'asset-manifest.json').write_text('{"index.html": {"path": "index.html"}}\n', encoding='utf-8')

        # Build-only / legacy files that should be skipped or excluded during staging.
        (self.site / '.nojekyll').touch()
        (self.site / '.lumen-generation.json').write_text('{}', encoding='utf-8')
        (self.site / 'CNAME').write_text('verum-lang.org\n', encoding='utf-8')

        # English + translated mirrors across all 15 translated locales.
        (self.site / 'index.md').write_text('# Home EN\n\nWelcome to Verum.\n', encoding='utf-8')
        (self.site / 'docs' / 'intro.md').parent.mkdir(parents=True, exist_ok=True)
        (self.site / 'docs' / 'intro.md').write_text('# Intro EN\n\nEnglish documentation body.\n', encoding='utf-8')
        for loc in pages.TRANSLATED_LOCALES:
            (self.site / f'{loc}.md').write_text(f'# Home {loc.upper()}\n', encoding='utf-8')
            loc_doc = self.site / loc / 'docs' / 'intro.md'
            loc_doc.parent.mkdir(parents=True, exist_ok=True)
            loc_doc.write_text(f'# Intro {loc.upper()}\n\nLocalized body for {loc}.\n', encoding='utf-8')

    def test_stage_narrows_oversized_llms_full_to_english_only_and_hardlinks(self):
        # Simulate Lumen's >25 MiB multi-locale llms-full.txt.
        write_sparse(self.site / 'llms-full.txt', pages.MAX_FILE_BYTES + 1024)

        # Raw check without --stage allows oversized llms-full.txt with a note.
        raw_entries = pages.inventory(self.site)
        pages.validate_limits(raw_entries, allow_oversized_llms_full=True)
        buf = io.StringIO()
        with redirect_stdout(buf):
            pages.report(raw_entries, staged=False)
        self.assertIn('exceeds 25 MiB', buf.getvalue())

        # Staging builds an English-only llms-full.txt strictly < 25 MiB and hardlinks assets.
        staged = pages.stage_cloudflare(self.site, self.stage)
        self.assertNotIn('CNAME', staged)
        self.assertNotIn('.nojekyll', staged)
        self.assertNotIn('.lumen-generation.json', staged)
        self.assertIn('llms-full.txt', staged)
        self.assertLess(staged['llms-full.txt'], pages.MAX_FILE_BYTES)

        llms_text = (self.stage / 'llms-full.txt').read_text(encoding='utf-8')
        self.assertIn('English documentation body.', llms_text)
        self.assertIn('Welcome to Verum.', llms_text)
        for loc in pages.TRANSLATED_LOCALES:
            self.assertNotIn(f'Localized body for {loc}.', llms_text)
            self.assertNotIn(f'# Home {loc.upper()}', llms_text)

        # Verify zero-copy hardlink on same filesystem.
        self.assertEqual(
            (self.site / 'index.html').stat().st_ino,
            (self.stage / 'index.html').stat().st_ino,
        )

    def test_deep_shared_directories_and_clean_restage(self):
        parts = self.site / 'pagefind' / 'index' / 'en'
        parts.mkdir(parents=True)
        first = parts / 'one.bin'
        second = parts / 'two.bin'
        first.write_bytes(b'one')
        second.write_bytes(b'two')
        (parts.parent / 'shared.json').write_text('{}', encoding='utf-8')

        entries = pages.stage_cloudflare(self.site, self.stage)
        for path in (first, second, parts.parent / 'shared.json'):
            relative = path.relative_to(self.site)
            self.assertEqual(entries[relative.as_posix()], path.stat().st_size)
            self.assertTrue(path.samefile(self.stage / relative))

        first.unlink()
        updated = pages.stage_cloudflare(self.site, self.stage)
        self.assertNotIn(first.relative_to(self.site).as_posix(), updated)
        self.assertFalse((self.stage / first.relative_to(self.site)).exists())
        self.assertTrue(second.samefile(self.stage / second.relative_to(self.site)))

    def test_stage_falls_back_to_copy_across_filesystems(self):
        (self.site / 'llms-full.txt').write_text('small', encoding='utf-8')
        with patch.object(os, 'link', side_effect=OSError(errno.EXDEV, 'Cross-device link')):
            staged = pages.stage_cloudflare(self.site, self.stage)
        self.assertIn('index.html', staged)
        self.assertEqual(
            (self.stage / 'index.html').read_text(encoding='utf-8'),
            (self.site / 'index.html').read_text(encoding='utf-8'),
        )

    def test_oversized_non_llms_file_rejected(self):
        write_sparse(self.site / 'assets' / 'huge.wasm', pages.MAX_FILE_BYTES + 1)
        entries = pages.inventory(self.site)
        with self.assertRaisesRegex(ValueError, '25 MiB'):
            pages.validate_limits(entries, allow_oversized_llms_full=True)
        with self.assertRaisesRegex(ValueError, '25 MiB'):
            pages.stage_cloudflare(self.site, self.stage)

    def test_exact_25_mib_file_allowed(self):
        write_sparse(self.site / 'assets' / 'exact.bin', pages.MAX_FILE_BYTES)
        entries = pages.inventory(self.site)
        pages.validate_limits(entries, allow_oversized_llms_full=False)

    def test_symlink_rejected(self):
        (self.site / 'alias.html').symlink_to('index.html')
        with self.assertRaisesRegex(ValueError, 'symbolic'):
            pages.inventory(self.site)

    def test_hidden_dotfiles_and_dirs_rejected(self):
        (self.site / '.secret').write_text('x', encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'hidden file'):
            pages.inventory(self.site)
        (self.site / '.secret').unlink()

        (self.site / 'pt-br' / '.hidden').mkdir(parents=True)
        with self.assertRaisesRegex(ValueError, 'hidden directory'):
            pages.inventory(self.site)

    def test_missing_or_empty_required_files_rejected(self):
        for required in ('_headers', '_redirects', '404.html', 'index.html', 'llms.txt', 'asset-manifest.json'):
            target = self.site / required
            original = target.read_bytes()
            with self.subTest(missing=required):
                target.unlink()
                with self.assertRaisesRegex(ValueError, f'Missing or empty {required}'):
                    pages.inventory(self.site)
            with self.subTest(empty=required):
                target.write_bytes(b'')
                with self.assertRaisesRegex(ValueError, f'Missing or empty {required}'):
                    pages.inventory(self.site)
            target.write_bytes(original)

    def test_file_count_limit_enforced_and_free_plan_note_printed(self):
        entries = pages.inventory(self.site)
        count = len(entries)
        # Exact limit passes; count - 1 fails.
        pages.validate_limits(entries, max_files=count)
        with self.assertRaisesRegex(ValueError, 'exceeding limit'):
            pages.validate_limits(entries, max_files=count - 1)
        with self.assertRaisesRegex(ValueError, 'exceeding limit'):
            pages.stage_cloudflare(self.site, self.stage, max_files=count - 2)

        # Exceeding FREE_MAX_FILES prints Workers Paid + Wrangler advisory without failing.
        buf = io.StringIO()
        with patch.object(pages, 'FREE_MAX_FILES', count - 1), redirect_stdout(buf):
            pages.report(entries, max_files=count + 10, staged=True)
        self.assertIn('Cloudflare Workers Paid', buf.getvalue())
        self.assertIn('Wrangler >= 4.34', buf.getvalue())

    def test_overlapping_stage_directory_rejected(self):
        with self.assertRaisesRegex(ValueError, 'must not overlap'):
            pages.stage_cloudflare(self.site, self.site)
        with self.assertRaisesRegex(ValueError, 'must not overlap'):
            pages.stage_cloudflare(self.site, self.site / 'nested')

    def test_cli_end_to_end(self):
        write_sparse(self.site / 'llms-full.txt', pages.MAX_FILE_BYTES + 1)
        script = Path(__file__).with_name('check-pages-artifact.py')
        result = subprocess.run(
            [sys.executable, str(script), str(self.site), '--stage', str(self.stage)],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('Cloudflare Pages staged output', result.stdout)
        self.assertTrue((self.stage / '_headers').is_file())
        self.assertTrue((self.stage / '_redirects').is_file())
        self.assertFalse((self.stage / 'CNAME').exists())
        self.assertLess((self.stage / 'llms-full.txt').stat().st_size, pages.MAX_FILE_BYTES)


if __name__ == '__main__':
    unittest.main()
