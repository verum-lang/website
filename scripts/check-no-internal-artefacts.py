#!/usr/bin/env python3
"""Gate: public docs must not carry internal-development artefacts.

`AGENTS.md` bans five classes from `docs/` — internal feature-version
identifiers, commit hashes, tracker numbers, source-LOC counts and
specific test counts. The rule has been written down since the site
existed and nothing enforced it; a census on 2026-09-04 found 243
occurrences across 30 files, the worst page giving 373 of its 1407
lines to a chronological defect log.

BASELINE IS ZERO, DELIBERATELY. A ratchet at today's count legitimises
today's count: it makes "no new artefacts" the standard, when the
standard is "none". The pages were cleaned first and the gate landed
after, in that order, so zero is a fact rather than an aspiration.

--------------------------------------------------------------------
WHAT THIS GATE DOES **NOT** FLAG, and why each exclusion exists
--------------------------------------------------------------------

A gate that is red on a correct page gets an exception added, and the
exception is what weakens it. Three exclusions, each paid for:

1. A RUST SOURCE PATH IS NOT BANNED — it is the PRESCRIBED replacement
   for a commit hash. `AGENTS.md`'s own table says: "Cite the file path
   + structural property (`crates/verum_kernel/src/proof_tree.rs::
   KernelRule`)". A first version of the census keyed on `crates/` and
   reported 69 violations that were the rule being FOLLOWED.

   The measure is not whether `crates/` appears but whether the reader
   can get there. `arch.rs:1126` names a line that has already moved;
   a GitHub blob URL to the same file opens when clicked. Neither is
   matched here, because a path is not the class this gate is about.

2. A HEX-LOOKING TOKEN IS NOT NECESSARILY A HASH — ask the repository.
   A `[0-9a-f]{7,40}` sweep over one half of the docs reported 72
   candidates; `git cat-file -e` resolved 21 and refused 20. Among the
   refused: `deadbeef` and `abc1234`, which are placeholders a reader
   is MEANT to see, and `4028235e38` — the tail of `3.4028235e38`, the
   maximum Float, on a page about numeric limits.

   So a candidate is a violation only if the verum repository can
   resolve it as an object. Without that repository the gate reports
   candidates as UNVERIFIED and does not fail on them, because failing
   on an unanswerable question is how a gate teaches people to ignore
   it.

3. `ed25519` IS SEVEN CHARACTERS OF `[0-9a-f]`. So are `ed448`,
   `x25519` and `c25519`. They are algorithm names, they appear in the
   cryptography pages, and they are indistinguishable from an
   abbreviated hash by shape alone. The `git cat-file` step happens to
   reject them too, but they are named here so the reason survives
   without the repository.

--------------------------------------------------------------------

USAGE
    check-no-internal-artefacts.py [--verum-repo DIR] [--report]

    --report   list every occurrence and exit 0 (for a cleanup pass)
    default    exit 1 if any occurrence is confirmed
"""

import re
import subprocess
import sys
from collections import Counter
from collections.abc import Iterator
from pathlib import Path

DOCS = Path(__file__).resolve().parent.parent / "docs"
DEFAULT_VERUM = Path(__file__).resolve().parent.parent.parent / "verum"

# Hex tokens that are names, not hashes. See exclusion 3.
HEX_NAMES = {"ed25519", "ed448", "x25519", "c25519", "deadbeef", "abc1234"}

CLASSES = {
    # A tracker number. `#N` bare is EXCLUDED: it is a markdown anchor
    # (`[§5](#5-bug-class…)`) and an assembly immediate (`mov w0, #0`)
    # at least as often as it is a ticket, and both are correct.
    "task number": re.compile(
        # NUMBERED and NAMED. The numbered spellings were here from the
        # start; the NAMED ones were not, and `docs/stdlib/sys.md`
        # carried `Task #FUNDAMENTAL-SYS-RAW` and
        # `#FUNDAMENTAL-CTX-INTRINSICS` straight through a green gate.
        # A tracker label is meaningless to a reader whether or not it
        # happens to be spelled with digits.
        r"[Tt]asks?\s*#\d+|\bT0\d{3}\b|\(#\d{1,3}\)|#\d+\s*[-+]\s*#\d+"
        r"|[Tt]asks?\s*#[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+|#[A-Z]{4,}(?:-[A-Z0-9]+)+"
    ),
    "FV identifier": re.compile(r"\b(?:Pre-|post-)?FV-\d+\b"),
    # Wiki-link syntax from the sessions' own note files.  It renders as
    # literal brackets on the site and names a file no reader can open.
    # Three of them sat in `docs/stdlib/base.md`, all pointing at the same
    # private note.
    "private note link": re.compile(r"\[\[[a-z0-9_]{3,}\]\]"),
    "test count": re.compile(
        # The first two spellings were here; the third was not, and
        # `docs/stdlib/sys.md` carried five of it — "8 unit + 6 property
        # + 6 integration + 2 regression tests" — past a green gate. A
        # suite-size number drifts on every commit whichever noun it
        # is attached to.
        #
        # The FOURTH, found 2026-09-10: `docs/language/dependent-types.md`
        # said "1 506 / 1 507 conformance checks pass". A ratio, like the
        # second spelling, but the second one insists the word after it be
        # `green` or `passing` — this one puts a NOUN there and the verb
        # two words later. Same claim, same drift, and the gate had been
        # green over it since the page was written.
        #
        # So the ratio alternative no longer names the noun. It is
        # anchored on the RATIO, which is what keeps `all 6 tests passed`
        # (a tutorial's own expected output, legal and pinned below)
        # out: that sentence has no ratio in it.
        # The digit group already consumes whitespace. Avoid a second
        # unbounded whitespace run revisiting every possible split.
        r"\b\d[\d\s,]*\s(?:lib tests|full suite)"
        r"|\b\d+\s+(?:unit|property|integration|regression)\s+tests?\b"
        # ONE ratio alternative now, and the words between the ratio and
        # the verdict are OPTIONAL.  They were mandatory — `\w+(?:\s+\w+)?`
        # with no `?` on the first — so `85/85 GREEN` matched neither this
        # nor the older `\d+/\d+\s+(?:green|passing)` it was meant to
        # subsume, that one being case-sensitive.  Six pages carried the
        # uppercase form.  A parenthetical may sit in the gap too
        # (`56/56 (\x60test_slice_*\x60 filter) green`).
        r"|\b\d[\d\s,]*/\s*\d[\d\s,]*(?:\([^)]{0,40}\)\s*)?"
        r"(?:\w+\s+){0,2}(?i:pass(?:es|ed|ing)?|green|fail(?:s|ed|ing)?)\b"
        # A ratio wearing a percentage is a pass RATE whatever noun
        # follows it, and often no noun does: `docs/stdlib/text.md`
        # carried a whole "Tests pass" COLUMN of them — `23 / 23 (100%)`,
        # `27 / 45 (60%)` — plus `49 / 52 regression GREEN`, which the
        # case-sensitive spelling above walked straight past.  Found
        # 2026-09-10 while chasing the rows that carry a status with no
        # conformance link; the two populations overlap because the same
        # table does both.
        r"|\b\d[\d\s,]*/\s*\d[\d\s,]*(?:\*+\s*)?\(\d{1,3}(?:\.\d+)?\s*%\)"
    ),
    # NARROWER THAN THE RULE'S WORDING, AND DELIBERATELY SO.
    #
    # `AGENTS.md` bans "source LOC counts (`~2.4K`, `633-LOC`, `5 000
    # lines of Rust`)" and, four paragraphs later, KEEPS performance
    # budgets that describe user-facing behaviour, giving "compiles at
    # >50K LOC/s" and "50 KLOC project takes ~N seconds" as examples.
    #
    # A pattern matching `LOC` at all reports twenty occurrences and
    # every one of them is the second kind:
    #
    #     "Typical responsiveness on a 50 K-LOC project"
    #     "One ~1 KLOC file, every rule on | < 5 ms"
    #     "| `kernel_loc` | 5,000 LOC | 200,000 LOC | …"
    #
    # `~2.4K` and `633-LOC` cannot be told from those by shape — only
    # by what the number is COUNTING, which is a question about the
    # sentence and not about the token. So this class matches only the
    # unambiguous spelling. A gate that fires on a correct page gets an
    # exception added, and the exception is what weakens it.
    "source LOC count": re.compile(r"\d[\d\s,]*(?:[Kk]\s*)?lines of (?:Rust|code)"),
}


def relevant_classes(line: str) -> Iterator[str]:
    """Cheap necessary literals for each class, including every alternative."""
    if "#" in line or "T0" in line:
        yield "task number"
    if "FV-" in line:
        yield "FV identifier"
    if "[[" in line:
        yield "private note link"
    if "/" in line or "test" in line or "full suite" in line:
        yield "test count"
    if "lines of " in line:
        yield "source LOC count"


# THE RULE PERMITS THESE, and a pattern narrow enough to miss them would
# also miss real ones written the same way — so they are a ROSTER, keyed
# on (page, matched text), each carrying its reason.  `check_exempt_roster`
# below fails when an entry stops appearing, so a page that drops one
# cannot leave a silent permission behind.
EXEMPT: dict[tuple[str, str], str] = {}


# Classes whose finding inside a fenced block is content, not a claim.
FENCE_EXEMPT = {"test count", "private note link"}


def check_exempt_roster(docs: Path) -> list[str]:
    """Every exemption must still have something to exempt."""
    stale = []
    for (rel, text), _reason in EXEMPT.items():
        f = docs / rel
        if not f.is_file() or text not in f.read_text(
            encoding="utf-8", errors="replace"
        ):
            stale.append(f"{rel}: {text!r}")
    return stale


HEX_RUN = re.compile(r"[0-9a-f]{7}")
HASH_CANDIDATE = re.compile(r"`([0-9a-f]{7,40})`")
# The backticks were doing more filtering than anybody intended.  Measured
# 2026-09-10: `docs/stdlib/collections.md` carried four hashes written
# `(commit 0360a343e)` — no backticks, so never a candidate, so never
# resolved, so never reported, on a gate whose whole point is that class.
# Bare candidates are cheap to add because RESOLUTION is the filter, not
# the shape: 35 distinct bare hex words in the corpus, of which the ones
# that are not hashes (`1714478400`, `4294967295`, a hex alphabet in a
# code sample) simply fail `git cat-file`.  Nine characters minimum, so
# `deadbeef` and friends stay out by length as well as by HEX_NAMES.
BARE_HASH_CANDIDATE = re.compile(r"(?<![`\w/.-])\b([0-9a-f]{9,40})\b(?![`\w./-])")


def hash_candidates(line: str) -> Iterator[str]:
    # The shortest quoted and bare forms both need nine characters. Run
    # the boundary checks only on lines with enough contiguous hex digits.
    if len(line) < 9 or not HEX_RUN.search(line):
        return
    seen = set()
    for rx in (HASH_CANDIDATE, BARE_HASH_CANDIDATE):
        for match in rx.finditer(line):
            token = match.group(1)
            if token not in HEX_NAMES and token not in seen:
                seen.add(token)
                yield token


# A SIXTH CLASS, AND IT IS NOT "DOES IT LOOK INTERNAL" BUT "DOES IT
# RESOLVE". Proposed by verum-6c after measuring 49 `verum_x::y::Z`
# citations on one page: 48 name things the tree contains and are the
# GOOD version of an internal reference — they name a thing rather than
# a location, and they move only when the API moves. One did not
# resolve. That one is the defect.
#
# The case that motivated it, from `stdlib/base.md`:
#
#     "this constant must update in lockstep with
#      `verum_runtime::cbgr::HEADER_SIZE`"
#
# There is no `verum_runtime` crate and no `HEADER_SIZE` anywhere. The
# instruction was right about the discipline and pointed at nothing for
# it to hold against — worse than a stale reference, because a reader
# cannot tell an unfollowable citation from one they failed to follow.
#
# THE MESSAGE IS AN OBSERVATION, NOT A DIAGNOSIS. Its first run found
# `verum_audit::self_audit` in a table whose other rows are DOTTED Verum
# module paths (`core.math.diakrisis.canonicalize`). So the anomaly may
# be a dead crate OR a Verum path written with Rust `::` syntax, and the
# gate cannot tell. It reports what it checked — no `crates/<name>` in
# the tree — and leaves the reading to whoever owns the page.
#
# CONSERVATIVE ON PURPOSE: only the CRATE is checked. Resolving
# `::module::Item` would need the module tree and would start refusing
# re-exports, which is how a check acquires exceptions. A crate that
# does not exist is unambiguous.
CRATE_CITATION = re.compile(r"(?<![\w/.])(verum_\w+)::")


def crate_exists(name: str, repo: Path) -> bool:
    return (repo / "crates" / name).is_dir() or any(
        (repo / "crates").glob(f"*/{name}")
    )


# A PAGE MAY LEGITIMATELY NAME THINGS OUTSIDE THIS TREE, and the only
# thing separating that from rot is prose this gate cannot read.
#
# The case, measured: `articulation-hygiene.md` has a table headed "the
# discipline applied to existing chain features" whose rows name a
# SIBLING project — `synarc.cognition.holon_operator`,
# `core.math.diakrisis.canonicalize`. None of them resolves here, and
# none of them is a defect. One row was spelled `verum_audit::self_audit`
# and that spelling — not its resolvability — is what made it look
# different from its neighbours. Two sessions read that cell opposite
# ways and both were wrong, because neither looked at the row beside it.
#
# So: a citation whose TABLE SIBLINGS are also unresolvable is about
# something else, and is skipped. A single dead reference sitting among
# live ones still fires, which is the case this class exists for.
_ROW = re.compile(r"^\s*\|")
_ANY_PATH = re.compile(r"(?<![\w/.])([a-z][\w]*(?:(?:::|\.)[\w]+)+)")


def siblings_also_unresolvable(lines: list[str], i: int, repo: Path) -> bool:
    """Is this hit inside a table whose OTHER rows also name nothing here?"""
    if not _ROW.match(lines[i]):
        return False
    lo = i
    while lo > 0 and _ROW.match(lines[lo - 1]):
        lo -= 1
    hi = i
    while hi + 1 < len(lines) and _ROW.match(lines[hi + 1]):
        hi += 1
    others = 0
    unresolved = 0
    for j in range(lo, hi + 1):
        if j == i:
            continue
        for m in _ANY_PATH.finditer(lines[j]):
            others += 1
            # WALK THE WHOLE PATH, not its head. `core.math.diakrisis`
            # has a head that resolves — `core/` is the stdlib — and a
            # tail that does not, and checking only the head made every
            # such row count as live. That is what let the sibling test
            # fail on its own three-pole probe.
            segs = re.split(r"::|\.", m.group(1))
            live = crate_exists(segs[0], repo)
            if not live:
                base = repo.joinpath(*segs)
                live = (
                    base.exists()
                    or base.with_suffix(".vr").exists()
                    or base.with_suffix(".rs").exists()
                )
            if not live:
                unresolved += 1
    # Needs company: one sibling proves nothing, and a table of one row
    # is not a table.
    return others >= 2 and unresolved == others


def resolve_commits(tokens: set[str], repo: Path) -> set[str]:
    """Resolve each distinct token once, preserving the commit-only Git query."""
    if not tokens:
        return set()
    names = sorted(tokens)
    requests = [f"{name}^{{commit}}" for name in names]
    result = subprocess.run(
        ["git", "cat-file", "--batch-check=%(objecttype)"],
        input="\n".join(requests) + "\n", text=True, cwd=repo,
        capture_output=True, timeout=20, check=True,
    )
    replies = result.stdout.splitlines()
    if len(replies) != len(names):
        raise ValueError(f"expected {len(names)} Git replies, got {len(replies)}")
    commits = set()
    for name, request, reply in zip(names, requests, replies):
        if reply == "commit":
            commits.add(name)
        elif reply not in (f"{request} missing", f"{request} ambiguous"):
            raise ValueError(f"unexpected Git result for {name}: {reply!r}")
    return commits


# EVERY CLASS CARRIES BOTH POLES, and the gate refuses to run if any of
# them is wrong.
#
# The failure this prevents: a baseline of ZERO makes "the pattern found
# nothing" and "the pattern stopped working" the same output. Four of
# the five classes currently report zero, so four fifths of this gate
# would be indistinguishable from a typo.
#
# The NEGATIVE poles are the ones that cost measurement. Each is a real
# string from these docs that a coarser pattern flagged and the rule
# explicitly permits — recorded so the reason survives the next person
# who decides the pattern is "too narrow".
SELFTEST = [
    # (class, must-match, must-NOT-match, why the negative is legal)
    ("task number", "closed in task #47", "[§5](#5-bug-class-this-gate)",
     "a Docusaurus heading anchor; `#N` is an anchor far more often than a ticket"),
    ("task number", "pinned as T0148", "mov w0, #0; ret",
     "an assembly immediate in a code block"),
    ("FV identifier", "landed in FV-12", "IPv4-2 addressing",
     "not the FV- prefix"),
    ("private note link", "same root as [[btree_pattern_match_ref]]",
     "an index range `xs[[0]]` is not this",
     "the inner brackets must hold a bare snake_case word"),
    ("test count", "1 341 lib tests pass", "all 6 tests passed",
     "a tutorial's own expected OUTPUT — the reader sees this when they "
     "run what the page told them to build; removing it breaks the page"),
    ("test count", "1,234   full suite", "a full suite of examples",
     "a suite without a count makes no numeric claim"),
    ("test count", "3 property tests", "all 3 tests passed",
     "a tutorial may show its output without counting a named suite"),
    ("test count", "12 / 13**  (92.3 %)", "12 / 13** examples",
     "the percentage may follow Markdown emphasis"),
    ("test count", "60/60 green under --interp", "1.5/2 of the way",
     "not a pass count"),
    ("test count", "85/85 GREEN", "a 16 / 9 aspect ratio",
     "the words between ratio and verdict are OPTIONAL; making them "
     "mandatory hid every `N/N GREEN` in the corpus"),
    ("test count", "56/56 (`test_slice_*` filter) green", "3 / 4 (see below)",
     "a parenthetical may sit in the gap, but it does not substitute "
     "for the verdict word"),
    ("test count", "23 / 23 (100%)", "a 16 / 9 aspect ratio",
     "a ratio wearing a percentage is a pass rate; a bare ratio is not"),
    ("test count", "49 / 52 regression GREEN", "25 / 30 GREENHOUSE gases",
     "case is ignored on the verdict word, but it still has to BE the "
     "word: `GREENHOUSE` fails the trailing boundary. Note the slack this "
     "alternative carries — up to two words may sit between the ratio and "
     "the verdict, which is what lets `1 506 / 1 507 conformance checks "
     "pass` match, and it means `N / M <two words> green` is read as a "
     "test count wherever it appears"),
    ("test count", "1 506 / 1 507 conformance checks pass",
     "a 16 / 9 aspect ratio",
     "a ratio with no pass verb after it — the alternative is anchored "
     "on ratio-plus-verdict, not on any two numbers with a slash"),
    ("source LOC count", "5 000 lines of Rust", "a 50 K-LOC project",
     "a performance characteristic, which AGENTS.md keeps under its own "
     "heading: budgets describing user-facing behaviour stay"),
    ("source LOC count", "roughly 2.4K lines of code", "target >= 50 KLOC/s",
     "a rate, not a source size"),
]


# THE SIBLING NARROWING GETS ITS OWN THREE POLES, because its failure
# mode is silence — it can only ever REMOVE findings, so a broken
# version reports the same clean zero as a clean tree. Its first
# version passed two of these three: a table row whose siblings were
# `core.math.diakrisis.canonicalize` counted as live, because the test
# looked at the path's HEAD (`core/` exists) instead of walking it.
SIBLING_SELFTEST = [
    (["A lone dead reference: `verum_nowhere::thing`."], 0, True,
     "prose, no table — must fire"),
    (["| live | `verum_smt::backend` | ok |",
      "| live | `verum_kernel::proof_tree` | ok |",
      "| dead | `verum_alsonowhere::x` | fires |"], 2, True,
     "a dead row among live ones — must fire"),
    (["| other | `synarc.cognition.holon_operator` | elsewhere |",
      "| other | `core.math.diakrisis.canonicalize` | elsewhere |",
      "| other | `verum_thirdnowhere::y` | skipped |"], 2, False,
     "every sibling names another project — must be silent"),
]


def sibling_selftest(repo: Path) -> int:
    bad = 0
    for lines, idx, want_fire, why in SIBLING_SELFTEST:
        skipped = siblings_also_unresolvable(lines, idx, repo)
        fired = not skipped
        if fired != want_fire:
            print(f"  SELFTEST FAIL [siblings] fired={fired}, wanted {want_fire}: {why}")
            bad += 1
    return bad


def selftest() -> int:
    bad = 0
    for cls, positive, negative, why in SELFTEST:
        rx = CLASSES[cls]
        if cls not in relevant_classes(positive) or not rx.search(positive):
            print(f"  SELFTEST FAIL [{cls}] must match: {positive!r}")
            bad += 1
        if rx.search(negative):
            print(f"  SELFTEST FAIL [{cls}] must NOT match: {negative!r}")
            print(f"                 ({why})")
            bad += 1
    for line, expected in (
        ("`123abcd`", ["123abcd"]),
        ("123abcdef", ["123abcdef"]),
        ("a `123abcdef` and 123abcdef plus 987fedcba", ["123abcdef", "987fedcba"]),
        ("123abcd `abc1234` `deadbeef` /123abcdef/ v.123abcdef 123abcdef-", []),
    ):
        if list(hash_candidates(line)) != expected:
            print(f"  SELFTEST FAIL [hash candidates]: {line!r}")
            bad += 1
    return bad


def main(argv: list[str]) -> int:
    report = "--report" in argv
    if "--self-test" in argv:
        n = selftest()
        print("  self-test: OK" if not n else f"  self-test: {n} failure(s)")
        return 1 if n else 0
    if selftest():
        print("PROBE-FAILED: a class does not match its own example, or matches")
        print("its counter-example. Every count below would be meaningless.")
        return 2
    repo = DEFAULT_VERUM
    if "--verum-repo" in argv:
        repo = Path(argv[argv.index("--verum-repo") + 1])
    have_repo = (repo / ".git").exists()
    if "--verum-repo" in argv and not have_repo:
        print(f"Missing Verum checkout at {repo}", file=sys.stderr)
        return 2

    # CONTROL FIRST. If the repository is present, a known-good hash must
    # resolve and a known-bad one must not; otherwise every hash silently
    # reads as "not a hash" and the largest class goes quiet.
    if have_repo:
        try:
            head = subprocess.run(
                ["git", "rev-parse", "--short=10", "HEAD"],
                cwd=repo, capture_output=True, text=True, timeout=20, check=True,
            ).stdout.strip()
            probes = resolve_commits({head, "ed25519"}, repo)
        except (OSError, subprocess.SubprocessError, ValueError) as error:
            print(f"PROBE-FAILED: cannot check commits in {repo}: {error}")
            return 2
        if not head or head not in probes:
            print(f"PROBE-FAILED: HEAD ({head!r}) does not resolve in {repo}.")
            print("The hash check would report every hash as clean; refusing to run.")
            return 2
        # The sibling narrowing can only ever REMOVE findings, so a
        # broken one is silent. Its three poles run here, where the
        # repository it needs is known. Verified by inverting a pole and
        # watching this refuse — the first wiring did NOT run and the
        # inversion changed nothing, which is exactly the failure the
        # narrowing itself is guarding against.
        if sibling_selftest(repo):
            print("PROBE-FAILED: the sibling narrowing disagrees with its own")
            print("examples. It would silently drop findings; refusing to run.")
            return 2
        if "ed25519" in probes:
            print("PROBE-FAILED: `ed25519` resolved as an object; the probe is not selective.")
            return 2

    rows: list[tuple[str, int, str, str]] = []
    unverified = 0

    for f in sorted(DOCS.rglob("*.md")):
        rel = str(f.relative_to(DOCS))
        lines = f.read_text(encoding="utf-8", errors="replace").splitlines()
        fenced = False
        for idx, line in enumerate(lines):
            i = idx + 1
            if line.lstrip().startswith("```"):
                fenced = not fenced
                continue
            for name in relevant_classes(line):
                # Inside a fenced block the text is CONTENT BEING SHOWN,
                # not a claim the page makes, and for these two classes
                # that flips the verdict:
                #
                #   test count        `verum analyze --escape` prints
                #                     tier-promotion ratios; the audit
                #                     bundle prints `14 / 14 gates green`;
                #                     a tutorial prints what the reader
                #                     will see. Removing them breaks the
                #                     page.
                #   private note link `[[language]]` and `[[cog]]` are
                #                     TOML array-of-tables headers. Three
                #                     of this class's first six findings
                #                     were that, in helix and Verum.lock
                #                     samples — a FALSE POSITIVE, which is
                #                     the expensive direction: it asks an
                #                     author to break working config.
                #
                # NOT extended past these two. A commit hash or a tracker
                # number inside a fence is still a leak.
                if fenced and name in FENCE_EXEMPT:
                    continue
                for m in CLASSES[name].finditer(line):
                    if (rel, m.group(0)) in EXEMPT:
                        continue
                    rows.append((rel, i, name, m.group(0)))
            if have_repo and "verum_" in line:
                for m in CRATE_CITATION.finditer(line):
                    crate = m.group(1)
                    if not crate_exists(crate, repo) and not siblings_also_unresolvable(
                        lines, idx, repo
                    ):
                        rows.append((rel, i, "no such crate in the tree", crate))
            for token in hash_candidates(line):
                if (rel, token) in EXEMPT:
                    continue
                if not have_repo:
                    unverified += 1
                    continue
                rows.append((rel, i, "commit hash", token))

    if have_repo:
        # Keep each occurrence in document order. Only the Git queries are
        # deduplicated across lines, files and languages.
        try:
            commits = resolve_commits({r[3] for r in rows if r[2] == "commit hash"}, repo)
        except (OSError, subprocess.SubprocessError, ValueError) as error:
            print(f"PROBE-FAILED: cannot check commits in {repo}: {error}")
            return 2
        rows = [r for r in rows if r[2] != "commit hash" or r[3] in commits]
    found = Counter(r[2] for r in rows)
    if report:
        for rel, i, name, tok in rows:
            print(f"  {rel}:{i}  {name}: {tok}")
        print()

    total = sum(found.values())
    for name, n in found.most_common():
        print(f"  {n:>5}  {name}")
    if not total:
        print("  none")
    if unverified:
        print(f"  {unverified:>5}  hex candidates UNVERIFIED (no verum repo at {repo})")
    print()

    if report:
        return 0

    stale = check_exempt_roster(DOCS)
    if stale:
        print(f"check-no-internal-artefacts: {len(stale)} exemption(s) name text "
              "the page no longer carries:")
        for s in stale:
            print(f"    {s}")
        print("  Delete the row from EXEMPT — an exemption with nothing to")
        print("  exempt is a standing permission nobody can see being used.")
        return 1

    if total:
        print(f"check-no-internal-artefacts: {total} internal artefact(s) in public docs.")
        print("Baseline is ZERO. See AGENTS.md for what to write instead.")
        return 1
    # NAME WHAT WAS CHECKED. "OK (baseline 0)" is true and reads as a
    # statement about the docs rather than about this gate's five
    # classes. A peer measured 235 references of the form
    # `verum_x::y::Z` — no file path, so nothing here sees them — while
    # this printed a clean zero. The number was right; what a reader
    # took from it was not, and the repair belongs in the OUTPUT rather
    # than in the pattern, because the form is not one the rule bans.
    print(f"check-no-internal-artefacts: OK (baseline 0, {len(EXEMPT)} "
          "exemption(s), roster exact)")
    if have_repo:
        print("  checked: commit hashes (resolved against the verum repo),")
        print("           tracker numbers, FV identifiers, test counts, LOC counts.")
    else:
        print("  checked: tracker numbers, FV identifiers, test counts, LOC counts.")
        print("  UNVERIFIED: commit hashes and crate citations (no verum repo).")
    print("  NOT checked: anything the five banned classes in AGENTS.md do")
    print("           not name — a bare `verum_crate::module::Item`, for one,")
    print("           which RESOLVES — a `verum_x::y::Z` naming a crate the tree")
    print("           contains is the good version and is deliberately kept.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
