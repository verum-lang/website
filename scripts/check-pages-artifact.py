#!/usr/bin/env python3
"""Check the Pages upload before packaging and, in CI, the exact tar before deploy."""

import argparse
from collections import Counter
import os
from pathlib import Path
import stat
import tarfile

# https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
# https://github.com/actions/upload-pages-artifact#artifact-validation
# Keep the complete uncompressed tar, including headers, within the 1 GB budget.
BUDGET = 1_000_000_000
ROOT = Path(__file__).resolve().parents[1]


def inventory(root):
    """Match upload-pages-artifact's default exclusions and hard dereferencing."""
    entries = {}
    pending = [root]
    while pending:
        path = pending.pop()
        name = path.relative_to(root).as_posix()
        info = path.lstat()
        if stat.S_ISDIR(info.st_mode):
            entries[name] = None
            pending.extend(path.iterdir())
        elif stat.S_ISREG(info.st_mode):
            # Actions deploys the built files directly, without a Jekyll build.
            if name in ('.nojekyll', '.lumen-generation.json'):
                continue
            entries[name] = info.st_size
        else:
            raise ValueError(f'{name}: symbolic links and special files are not publishable')
        if path != root and path.name.startswith('.'):
            raise ValueError(f'{name}: hidden path would be omitted by upload-pages-artifact')
    if not entries.get('index.html'):
        raise ValueError('Missing or empty index.html in the Pages root')
    return entries


def tar_size(entries):
    # GNU tar records ./, each directory and each filename. Model its headers,
    # long names, data padding and trailer without reading or duplicating the site.
    total = 2 * tarfile.BLOCKSIZE
    for name, size in entries.items():
        header = tarfile.TarInfo('.' if name == '.' else './' + name)
        if size is None:
            header.type = tarfile.DIRTYPE
        else:
            header.size = size
            total += size + (-size % tarfile.BLOCKSIZE)
        total += len(header.tobuf(format=tarfile.GNU_FORMAT))
    return total + (-total % tarfile.RECORDSIZE)


def report(entries, total):
    groups = Counter()
    for name, size in entries.items():
        if size is None:
            continue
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
    print(f'Pages files: {sum(groups.values()):,} bytes')
    for group, size in groups.most_common():
        print(f'  {group}: {size:,}')
    print(f'Pages tar: {total:,} of {BUDGET:,} bytes')
    if total > BUDGET:
        raise ValueError(f'Pages tar exceeds the release budget by {total - BUDGET:,} bytes')


def verify_archive(root, entries, archive):
    """Validate the same tar that Actions uploaded, without unpacking it."""
    remaining = entries.copy()
    with tarfile.open(archive, 'r:') as package:
        for member in package:
            name = member.name.removeprefix('./')
            if not (member.isdir() or member.isfile()):
                raise ValueError(f'{name}: tar contains a link or special entry')
            if name not in remaining:
                raise ValueError(f'{name}: unexpected or duplicate tar entry')
            if remaining.pop(name) != (None if member.isdir() else member.size):
                raise ValueError(f'{name}: tar entry type or size differs from build')
            if member.isfile():
                with package.extractfile(member) as packed, (root / name).open('rb') as source:
                    for chunk in iter(lambda: packed.read(1 << 20), b''):
                        if chunk != source.read(len(chunk)):
                            raise ValueError(f'{name}: tar content differs from build')
    if remaining:
        raise ValueError(f'{len(remaining)} missing tar entries, including {min(remaining)}')
    print(f'Validated {len(entries)} Pages tar entries against the build')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', nargs='?', type=Path,
                        default=ROOT / (os.environ.get('LUMEN_OUT_DIR') or 'build'))
    parser.add_argument('--archive', type=Path, help='Inspect the uploaded artifact.tar')
    args = parser.parse_args()
    try:
        entries = inventory(args.root)
        expected = tar_size(entries)
        report(entries, args.archive.stat().st_size if args.archive else expected)
        if args.archive:
            verify_archive(args.root, entries, args.archive)
            if args.archive.stat().st_size != expected:
                raise ValueError(f'Unexpected tar size, GNU tar preflight predicted {expected:,} bytes')
    except (OSError, ValueError, tarfile.TarError) as error:
        parser.exit(1, f'Pages verification failed: {error}\n')


if __name__ == '__main__':
    main()
