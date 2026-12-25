#!/usr/bin/env python3
"""Validate Lumen output for Cloudflare Pages and stage a zero-copy upload directory."""

import argparse
from collections import Counter
import errno
import os
from pathlib import Path
import shutil
import stat

# https://developers.cloudflare.com/pages/platform/limits/
MAX_FILE_BYTES = 25 * 1024 * 1024  # 25 MiB hard per-file limit on all Cloudflare Pages plans
FREE_MAX_FILES = 20_000            # Cloudflare Pages Free plan file limit
PAID_MAX_FILES = 100_000           # Cloudflare Pages Paid plan file limit (Wrangler v4)

ROOT = Path(__file__).resolve().parents[1]
TRANSLATED_LOCALES = (
    'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh',
    'pt-br', 'ko', 'zh-tw', 'pl', 'it', 'tr', 'vi', 'id',
)
SKIP_FILES = frozenset({'.nojekyll', '.lumen-generation.json'})
STAGE_EXCLUDE = frozenset({'llms-full.txt', 'CNAME', '.nojekyll', '.lumen-generation.json'})
REQUIRED_FILES = (
    'index.html',
    '404.html',
    '_headers',
    '_redirects',
    'llms.txt',
    'asset-manifest.json',
)


def inventory(root: Path) -> dict[str, int]:
    """Scan a static output tree iteratively and return {relative_posix_path: size_bytes}."""
    if not root.exists() or not root.is_dir():
        raise ValueError(f'{root}: build directory does not exist')
    entries: dict[str, int] = {}
    pending = [root]
    while pending:
        path = pending.pop()
        name = path.relative_to(root).as_posix()
        info = path.lstat()
        if stat.S_ISDIR(info.st_mode):
            if path != root and path.name.startswith('.'):
                raise ValueError(f'{name}: hidden directory is not publishable on Cloudflare Pages')
            pending.extend(path.iterdir())
        elif stat.S_ISREG(info.st_mode):
            if name in SKIP_FILES:
                continue
            if path.name.startswith('.'):
                raise ValueError(f'{name}: hidden file is not publishable on Cloudflare Pages')
            entries[name] = info.st_size
        else:
            raise ValueError(f'{name}: symbolic links and special files are not publishable')
    for required in REQUIRED_FILES:
        if not entries.get(required):
            raise ValueError(f'Missing or empty {required} in the Pages root')
    return entries


def validate_limits(
    entries: dict[str, int],
    max_files: int = PAID_MAX_FILES,
    *,
    allow_oversized_llms_full: bool = False,
) -> None:
    """Enforce Cloudflare Pages file-size (25 MiB) and file-count limits."""
    if max_files <= 0:
        raise ValueError(f'max_files must be positive, got {max_files}')
    oversized = []
    for name, size in sorted(entries.items()):
        if size > MAX_FILE_BYTES:
            if allow_oversized_llms_full and name == 'llms-full.txt':
                continue
            oversized.append((name, size))
    if oversized:
        details = ', '.join(f'{name} ({size:,} bytes)' for name, size in oversized[:5])
        raise ValueError(
            f'{len(oversized)} file(s) exceed Cloudflare Pages 25 MiB ({MAX_FILE_BYTES:,} bytes) limit: {details}'
        )
    if len(entries) > max_files:
        raise ValueError(
            f'Pages output contains {len(entries):,} files, exceeding limit of {max_files:,}'
        )


def english_markdown_paths(entries: dict[str, int]) -> list[str]:
    """Return sorted English .md mirror paths, excluding translated locale subtrees and roots."""
    translated = frozenset(TRANSLATED_LOCALES)
    result = []
    for name in sorted(entries):
        if not name.endswith('.md'):
            continue
        parts = name.split('/')
        if parts[0] in translated:
            continue
        if len(parts) == 1 and name[:-3] in translated:
            continue
        result.append(name)
    return result


def build_english_llms_full(build_dir: Path, entries: dict[str, int], dest: Path) -> int:
    """Write a canonical English-only llms-full.txt from English .md mirrors in build_dir."""
    md_paths = english_markdown_paths(entries)
    if md_paths:
        chunks = []
        for rel in md_paths:
            content = (build_dir / rel).read_text(encoding='utf-8').strip()
            if content:
                chunks.append(content)
        body = '# Complete Knowledge Graph Corpus\n\n' + '\n\n---\n\n'.join(chunks) + '\n'
        dest.write_text(body, encoding='utf-8')
        return dest.stat().st_size
    source = build_dir / 'llms-full.txt'
    if source.is_file():
        shutil.copy2(source, dest)
        return dest.stat().st_size
    return 0


def _link_or_copy(src: Path, dst: Path) -> None:
    try:
        os.link(src, dst)
    except OSError as exc:
        if exc.errno not in (errno.EXDEV, errno.EPERM, errno.EACCES, errno.EMLINK, errno.EOPNOTSUPP):
            raise
        shutil.copy2(src, dst)


def stage_cloudflare(
    build_dir: Path,
    stage_dir: Path,
    max_files: int = PAID_MAX_FILES,
) -> dict[str, int]:
    """Recreate stage_dir cleanly via zero-copy hardlinks and an English-only llms-full.txt."""
    src_resolved = build_dir.resolve()
    dst_resolved = stage_dir.resolve()
    if (
        dst_resolved == src_resolved
        or src_resolved in dst_resolved.parents
        or dst_resolved in src_resolved.parents
    ):
        raise ValueError(f'Stage directory {stage_dir} must not overlap build directory {build_dir}')

    entries = inventory(build_dir)
    pre_entries = {name: size for name, size in entries.items() if name not in STAGE_EXCLUDE}
    validate_limits(pre_entries, max_files=max_files, allow_oversized_llms_full=False)

    if stage_dir.exists() or stage_dir.is_symlink():
        if stage_dir.is_symlink() or stage_dir.is_file():
            stage_dir.unlink()
        else:
            shutil.rmtree(stage_dir)
    stage_dir.mkdir(parents=True, exist_ok=True)

    # The staging root is empty. Create parents before children once, instead
    # of retrying mkdir and stat for each file in a large search index.
    directories = {parent for name in pre_entries for parent in Path(name).parents}
    for directory in sorted(directories - {Path('.')}):
        (stage_dir / directory).mkdir()
    for name in sorted(pre_entries):
        _link_or_copy(build_dir / name, stage_dir / name)

    build_english_llms_full(build_dir, entries, stage_dir / 'llms-full.txt')

    staged_entries = inventory(stage_dir)
    validate_limits(staged_entries, max_files=max_files, allow_oversized_llms_full=False)
    return staged_entries


def report(entries: dict[str, int], max_files: int = PAID_MAX_FILES, *, staged: bool = False) -> None:
    groups: Counter[str] = Counter()
    for name, size in entries.items():
        if name.startswith('pagefind/'):
            group = 'pagefind'
        elif name.endswith('.html'):
            group = 'html'
        elif name.endswith('.md'):
            group = 'markdown'
        elif name in ('llms.txt', 'llms-full.txt'):
            group = 'llms'
        else:
            group = 'assets and other'
        groups[group] += size
    largest_name, largest_size = max(entries.items(), key=lambda item: item[1])
    label = 'Cloudflare Pages staged output' if staged else 'Pages build output'
    print(f'{label}: {len(entries):,} / {max_files:,} files, {sum(groups.values()):,} bytes')
    for group, size in groups.most_common():
        print(f'  {group}: {size:,}')
    print(f'  largest file: {largest_name} ({largest_size:,} / {MAX_FILE_BYTES:,} bytes)')
    if not staged and entries.get('llms-full.txt', 0) > MAX_FILE_BYTES:
        print(
            f'  note: raw llms-full.txt ({entries["llms-full.txt"]:,} bytes) exceeds 25 MiB; '
            'pass --stage to narrow it to English-only for Cloudflare Pages'
        )
    if len(entries) > FREE_MAX_FILES:
        print(
            f'  note: {len(entries):,} files exceed the Cloudflare Free plan limit '
            f'({FREE_MAX_FILES:,}); Cloudflare Workers Paid (100,000 static assets) + '
            'Wrangler >= 4.34 is required'
        )


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        'root',
        nargs='?',
        type=Path,
        default=ROOT / (os.environ.get('LUMEN_OUT_DIR') or 'build'),
        help='Build output directory to inspect (default: LUMEN_OUT_DIR or ./build)',
    )
    parser.add_argument(
        '--stage',
        type=Path,
        help='Stage a clean Cloudflare Pages directory via hardlinks with English-only llms-full.txt',
    )
    parser.add_argument(
        '--max-files',
        type=int,
        default=PAID_MAX_FILES,
        help=f'Maximum allowed file count (default: {PAID_MAX_FILES:,})',
    )
    args = parser.parse_args(argv)
    try:
        if args.stage is not None:
            entries = stage_cloudflare(args.root, args.stage, max_files=args.max_files)
            report(entries, max_files=args.max_files, staged=True)
        else:
            entries = inventory(args.root)
            validate_limits(entries, max_files=args.max_files, allow_oversized_llms_full=True)
            report(entries, max_files=args.max_files, staged=False)
    except (OSError, ValueError) as error:
        parser.exit(1, f'Cloudflare Pages verification failed: {error}\n')


if __name__ == '__main__':
    main()
