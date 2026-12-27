---
sidebar_position: 11
title: Lint configuration
description: "Verum documentation: Lint configuration."
---

# `[lint]` configuration

`verum lint` reads its policy from the `[lint]` block in `verum.toml`,
or — when you'd rather keep the manifest clean — from a dedicated
`.verum/lint.toml`. The schema mirrors the rest of the manifest
(`[verify]`, `[linker]`, `[codegen]`), so picking it up feels familiar
the moment you've configured anything else in Verum.

What sets it apart from the linters you've used before is that the
rules are **language-aware** in ways a generic AST visitor cannot be:

- **Refinement-aware** — rules can read predicate shapes
  (`Int{ x > 0 }`) and react to redundant or missing constraints.
- **Capability-aware** — `[lint.capability_policy]` rules are configured
  for explicit capability annotations (note: `@cap(...)` is currently
  unregistered in the attribute validator and emits `W0400`; see the
  [attribute registry](/docs/reference/attribute-registry)).
- **Context-aware** — the `using [Database, Logger]` clause is a
  first-class rule input.
- **CBGR-tier-aware** — managed `&` (~15 ns) vs `&checked` (0 ns)
  vs `&unsafe` shows up in the diagnostics, with budget rules
  enforcing per-module cost ceilings.

The reference below documents the complete `verum lint` configuration schema.

## Quick start

The defaults are sane — a project with no `[lint]` block uses the
`recommended` preset. To customise:

```toml
# verum.toml
[lint]
extends = "recommended"           # or "minimal" | "strict" | "relaxed"

# tweak severity per rule
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# rule-specific knobs
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# per-file overrides
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

That's it. The remaining sections show every available knob.

### Runnable lint-clean example {#runnable-lint-clean-example}

Save the following file and run `verum lint` alongside `verum run` to confirm that refined types, borrowed parameters, and explicit assertions pass the `recommended` and `strict` presets cleanly:

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## Top-level `[lint]`

```toml
[lint]
extends  = "recommended"          # base preset (§ Presets)
disabled = []                     # rules to silence (synonym: severity = "off")
denied   = ["deprecated-syntax"]  # rules forced to error severity
allowed  = []                     # rules silenced ("allow" lint-class verbs)
warned   = []                     # rules forced to warn

include  = ["src/**/*.vr", "tests/**/*.vr"]
exclude  = ["target/**", "vendor/**", "**/*.generated.vr"]
```

| Key | Type | Default | Meaning |
|-----|------|---------|---------|
| `extends` | string | `"recommended"` | Built-in preset to inherit from. See [§ Presets](#presets). |
| `disabled` | list of strings | `[]` | Rules to disable entirely. Same effect as `severity.<rule> = "off"`. |
| `denied` | list of strings | `[]` | Force severity to `error`. |
| `warned` | list of strings | `[]` | Force severity to `warn`. |
| `allowed` | list of strings | `[]` | Silence (synonym for `disabled`; libtest convention). |
| `include` | list of glob | `["src/**/*.vr", "tests/**/*.vr", "benches/**/*.vr"]` | Files the linter walks. |
| `exclude` | list of glob | `["target/**", "vendor/**"]` | Subtracted from `include`. |

## Per-rule severity

Override the default level of a rule without disabling it:

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # equivalent to disabled = ["todo-in-code"]
```

Accepted values: `error | warn | info | hint | off`.

The rule-name list is validated at load time — typos surface as
`error: unknown lint rule 'unbounded-cahnnel' — did you mean 'unbounded-channel'?`.

## Per-rule configuration

Rules with parameters live under `[lint.rules.<rule_name>]`:

```toml
[lint.rules.cbgr-hotspot]
loop-iteration-threshold = 1000
hot-deref-threshold      = 50
exempt-fn-attribute      = "@hot"

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash", "Span"]

[lint.rules.max-fn-lines]
soft-limit          = 80
hard-limit          = 200
exempt-fn-attribute = "@long_fn_ok"

[lint.rules.max-cognitive-complexity]
threshold           = 15
exempt-fn-attribute = "@complex_ok"

[lint.rules.todo-in-code]
exempt-tags         = ["TODO(release)"]
require-issue-link  = true              # require TODO form

[lint.rules.unbounded-channel]
exempt-modules      = ["test.fixtures", "core.runtime.*"]

[lint.rules.shadow-binding]
allow-shadow-of-loop-var = true
allow-mut-shadow         = false

[lint.rules.unused-import]
report-glob-imports      = true         # `mount foo.*` matching nothing

[lint.rules.missing-error-context]
required-fns        = ["?", "Result.context"]

[lint.rules.public-must-have-doc]
require-since-tag    = false
require-example-block = false
```

Each rule documents its options under `verum lint --explain
<rule>`. Unknown keys inside a known rule's section are errors.

## Per-file overrides

Glob (or substring) match against the relative path:

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

Each override accepts the same keys as the top-level: `allow`,
`deny`, `warn`, `disable`, `include` (replaces parent), `exclude`.

## Profiles

Named profiles are selected via `verum lint --profile <name>` (or
the `VERUM_LINT_PROFILE` env var). Profiles inherit by default and
can override any top-level key:

```toml
[lint.profiles.ci]
extends                  = "strict"
auto_fix                 = "off"
treat_warnings_as_errors = true
output.format            = "sarif"

[lint.profiles.dev]
extends                  = "recommended"
auto_fix                 = "safe-only"

[lint.profiles.legacy]
extends                  = "relaxed"
include                  = ["src/legacy/**/*.vr"]
public_must_have_doc     = false
```

This mirrors `[verify.profiles.<name>]`.

## Architecture / layering

Layering and ban lists turn module-import constraints into
mechanically-enforced rules:

```toml
[lint.architecture]
strict_layering = true                 # error on any banned import
report_metrics  = true                 # surface fan-in / fan-out hints

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# direction-aware: "X cannot import from Y"
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

Resolution: every `mount X.Y.Z` is matched against the rules of the
importing file's layer plus any explicit ban. Violations surface as
`architecture-violation` lint hits.

## Naming conventions

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # FFI types match foreign convention
```

Recognised values: `snake_case`, `kebab-case`, `PascalCase`,
`camelCase`, `SCREAMING_SNAKE_CASE`, `lowercase`, `UPPERCASE`.
Unrecognised values are config-load errors.

## Verum-unique policy blocks

These blocks are the linter's killer feature — no other language has
them because no other language exposes refinement types, a context
system, capabilities, and a tiered memory model at the type level.

### `[lint.refinement_policy]`

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # public fns: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # refined params imply @verify
disallow_redundant_refinements    = true   # `Int{ true }` etc.
disallow_post_hoc_refinement      = false
```

### `[lint.capability_policy]`

:::note{title="Forward-looking @cap(...) attribute status"}
The `[lint.capability_policy]` schema keys below are parsed in `verum.toml`,
but `@cap(...)` is not yet registered in the compiler's attribute validator
(using `@cap(...)` currently emits `W0400`; see
[Reference → Attribute registry](/docs/reference/attribute-registry)).
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ @cap declaration
require_cap_for_ffi      = true
require_cap_for_io       = false
unauthorised_cap_use     = "error"
allowed_caps             = ["fs.read", "fs.write", "net.outbound"]
```

### `[lint.context_policy]`

```toml
[lint.context_policy]
allow_io_in_pure_modules = false

[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

The keys `forbid`, `allow`, `forbid_all` mirror VPN-style explicit
lists. Resolution follows manifest-section glob precedence (more-
specific path wins).

### `[lint.cbgr_budgets]`

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ &checked / &unsafe required
```

Read by `cbgr-budget-exceeded`. When a valid profile file is configured via
`measurements`, the lint compares the recorded `deref_ns_p99` value to
the budget; otherwise it falls back to the static 15 ns per-deref estimate.

### `[lint.verification_policy]`

```toml
[lint.verification_policy]
public_must_have_verify       = true       # public fn ⇒ @verify(...) required
default_strategy_for_lint     = "fast"     # what mode the auto-suggest uses
```

## Documentation policy

```toml
[lint.documentation]
public_must_have_doc      = true
public_must_have_example  = false          # heavy lift — opt in
example_must_compile      = true           # /// @example blocks must `verum check`
```

## Style policy beyond naming

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
max_cognitive_complexity    = 15
trailing_whitespace         = "error"
```

## Severity / output / fix policy

```toml
[lint.policy]
auto_fix                  = "safe-only"    # off | safe-only | all | manual
max_issues_per_file       = 50
treat_warnings_as_errors  = false
sort_issues_by            = "severity"     # severity | path | rule
group_by                  = "rule"         # rule | file | layer
emit_disabled_summary     = true
error_on_unknown_rule     = true           # typo guard

[lint.output]
format     = "pretty"        # pretty | human | json | sarif | github-actions | tap
colour     = "auto"
file       = ""              # "" = stdout
```

`auto_fix` levels:

- `off` — never apply, just suggest in the output.
- `safe-only` (default) — apply rules that are formally
  proven not to change semantics (whitespace, redundant clone, glob-
  to-explicit imports).
- `all` — apply every rule that has a `suggestion` field. May reformat
  for readability; review the diff.
- `manual` — emit a unified diff to `target/lint/fixes.diff` for the
  user to apply.

## Output schemas

Each `--format` produces a stable, documented stream — CI scripts
and dashboards can rely on the shape staying the same across
patch releases.

### `--format human` — span-underlined diagnostics

The shape every Rust / Python / JS developer recognises: rule code
in brackets, file path with `--> `, the offending source line, a
caret underline at the column the issue points to, and a help line
when the rule provides a suggestion. For `Box::new(5)`, the allocation
diagnostic appears at column 13. A second diagnostic points to the
`::` separator at column 16.

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

Caret length walks through the identifier-like token starting at
the column, capped at 80 characters so a runaway long line never
fills the screen. ANSI colour is added through the existing
`--color`-aware path; setting `NO_COLOR=1` produces the same
diagnostic in monochrome — useful for CI logs that strip ANSI.

This format is the recommended default for human readers. The
`pretty` format remains available (and is the default)
for compatibility with existing scripts that parse its output.

### `--format json` — newline-delimited JSON

One issue per line. Every line carries `schema_version` so a
consumer can assert it understands the shape before parsing fields.
Adding new fields is non-breaking; renaming or removing fields
bumps the version. The allocation diagnostic below is expanded for readability.

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| Field | Type | Notes |
|-------|------|-------|
| `event` | string | Always `"lint"` for diagnostic lines |
| `schema_version` | integer | `1` |
| `rule` | string | Kebab-case rule name |
| `level` | string | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | string | Path relative to invocation directory |
| `line` | integer | 1-indexed |
| `column` | integer | 1-indexed |
| `message` | string | Human-readable summary |
| `fixable` | boolean | `true` when `--fix` knows how to repair this issue |
| `suggestion` | string | Replacement / hint text. Present when `fixable` is `true`; may also appear on non-fixable issues as a manual-action hint |
| `fix.edits` | array | LSP-style structured edits when an autofix is available. Present only on `fixable` issues that have a precise replacement. Each element: `{start_line, start_column, end_line, end_column, new_text}`, all 1-indexed. Adding this field is non-breaking — `schema_version` stays at 1; consumers that don't understand `fix` ignore it |

#### Streaming + ordering

`--format json` runs in **streaming mode** when the run uses
neither `--baseline` (read or `--write-baseline`) nor `--fix`.
Diagnostics flush to stdout as each file's per-file phase
completes, with cross-file findings emitted at the end of the
cross-file phase. Time-to-first-byte drops from "whole-corpus
latency" to "single-file latency" — useful for IDE / CI
consumers that want to render the first issues while later
files are still being analysed.

Consequence: **the order is not file-sorted**. Streaming order
follows worker-thread completion, which is non-deterministic
under rayon parallelism. The schema-stable identity of a
diagnostic is `(rule, file, line, column)` — consumers that
need a sorted list should sort post-hoc on those keys.

When any of `--baseline` / `--write-baseline` / `--fix` are in
effect, the runner falls back to the non-streaming path: every
diagnostic is buffered, sorted, filtered, and emitted as a
single block. The schema and field set are identical; only the
order changes.

### `--format sarif` — SARIF 2.1.0

One JSON document per run, conformant to the OASIS SARIF 2.1.0
schema. Used by GitHub Code Scanning, Azure DevOps, and most
static-analysis aggregators. The level vocabulary maps as follows:

| Verum level | SARIF level |
|-------------|-------------|
| error | error |
| warning | warning |
| info, hint | note |
| off | (omitted) |

### `--format tap` — TAP v13

`TAP version 13` followed by a `1..N` plan and one `ok` /
`not ok` line per issue. Errors and warnings emit `not ok`; info
and hint emit `ok ... # SKIP info` so strict TAP consumers don't
fail on non-blocking issues. Each `not ok` carries a YAML
diagnostic block with the rule, level, file, line, and column.

### `--format github-actions`

One workflow-annotation line per issue:
`::error file=path,line=N,col=M,title=<rule><message>`. Newlines
in the message are encoded as `%0A` so multi-line messages survive
GitHub's line-oriented annotation parser.

## In-source attributes

Override for one item without touching `verum.toml`. Kebab-case rule
names must be quoted as string literals (without quotes, `unused-import`
parses as the subtraction `unused - import`):

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

`reason = "..."` is required when `require_allow_reason = true`
(default in `strict` preset). The reason ends up in `--format json`
output so reviewers see *why* a lint was silenced.

Attribute scope:

- on a `fn` → covers the function's source span
- on a `type` → covers the type declaration's source span
- on a `theorem`, `lemma`, `corollary`, or `axiom` → covers that declaration's source span
- at module (file) level → covers every line in the file

## Rule deprecations & migration

When a rule is renamed (or slated for removal), it doesn't
disappear immediately — that would break every config that
references it. Instead the rule moves to *Deprecated* status: it
no longer fires its own diagnostics, but references to it
(`[lint.severity]`, `@allow / @deny / @warn`, CLI flags) keep
working for one minor release and emit a hint pointing at the
replacement.

The deprecation cycle:

1. **Mark deprecated.** The rule moves into the `DEPRECATED_RULES`
   side-map with `since: "<version>"` and `replacement: Some(...)`.
   `--list-rules` annotates it: `[DEPRECATED — use new-name]`.
2. **One-release grace.** During this window both names work; the
   old one's suppressions still apply to the new one's fires.
3. **Removal.** The next minor release drops the entry from both
   the catalogue and the deprecated map. Configs that still
   reference the old name fail `--validate-config`.

The deprecated rule list is empty until rules are renamed or
retired through this deprecation workflow.

## Lint groups

`extends` accepts the four built-in presets *and* `verum::<group>`
handles for opt-in rule families. Use a group when you want a
named bundle of rules switched on without enumerating each name in
`[lint.severity]`.

```toml
[lint]
extends = "verum::strict"
```

Available groups:

| Group | Members |
|-------|---------|
| `verum::correctness` | every error-level rule. The bare-minimum gate that catches actual bugs. |
| `verum::strict` | every safety + verification rule, plus every error-level rule. CI-grade. |
| `verum::pedantic` | every hint-level rule. Refactor-the-codebase mode. |
| `verum::nursery` | experimental rules (`inconsistent-public-doc`, `unused-public`, `mount-cycle-via-stdlib`). Off by default in every other preset. |
| `verum::deprecated` | rules slated for removal; empty when no rules are deprecated. |

Run `verum lint --list-groups` to print every group with its
current member rules — the registry is the source of truth, so
this command always agrees with whatever the binary actually
applies.

## Custom rules

Two flavours: **regex** rules (text-scan — fast, fuzzy, useful for
catching string conventions like TODO formats) and **AST-pattern**
rules (AST-aware, strictly more precise — they walk the parsed
module so they cannot fire on substrings inside string literals or
comments). A rule provides exactly one of `pattern` or
`[lint.custom.ast_match]`.

### Regex rules

```toml
[[lint.custom]]
name        = "no-todo-without-issue"
pattern     = "\\bTODO(?!\\(#\\d+\\))"
message     = "TODO must reference an issue: TODO"
level       = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
suggestion  = "TODO(#XXXX)"   # auto-fix replacement (optional)
```

### AST-pattern rules

```toml
# 1. Method-call match: any `.method(...)` invocation.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. Free-call match: dotted path callee.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. Attribute match: any item with this @attribute.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Unsafe-block match: any `unsafe { ... }` block.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

The four `kind` values exhaustively cover the AST shapes most teams
need — method calls, free calls, attribute checks, and `unsafe`
blocks. Each rule walks the parsed module via `verum_ast.Visitor`
and emits diagnostics under its `name`, so the same `[lint.severity]`,
per-file overrides, `@allow(...)` attributes, and `--severity` filter
that built-in rules use applies uniformly to user rules.

| Field | Required | Meaning |
|-------|----------|---------|
| `name` | yes | rule name (kebab-case, no built-in conflicts) |
| `pattern` | one of pattern / ast_match | PCRE-flavoured regex |
| `ast_match.kind` | one of pattern / ast_match | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | for `method_call` | the method name (e.g. `"unwrap"`); empty matches any method |
| `ast_match.path` | for `call` | dotted callee path (e.g. `"core.unsafe.from_raw"`); empty matches any free call |
| `ast_match.name` | for `attribute` | attribute name without `@` (e.g. `"deprecated"`) |
| `message` / `description` | yes | what to display |
| `level` / `severity` | no | `error \| warn \| info \| hint`; default `warn` |
| `paths` | no | glob includes |
| `exclude` | no | glob excludes |
| `suggestion` | no | replacement text for `--fix` (regex rules only) |

## Presets

Built-in `extends` values. Each preset fills the severity map from
the table below; explicit `[lint.severity]` entries always win over
preset choices, so `extends = "strict"` and
`severity.deprecated-syntax = "warn"` keep strict everywhere except
that single rule.

| Preset | Behaviour |
|--------|-----------|
| `minimal` | Only `Error`-level rules survive at error; everything else is `Off`. Useful when porting legacy code into Verum without a flood of warnings. |
| `recommended` *(default)* | Each rule keeps its built-in level. Status quo behaviour when no preset is set. |
| `strict` | Every error stays an error; **Safety** and **Verification** warnings are *promoted to errors*; everything else keeps its level. CI-grade. |
| `relaxed` | Errors stay errors; warnings → info; info → hint. Useful as an IDE-only "suggestion mode" without breaking the build. |

The table shows how the presets affect common rules. Use `verum lint --list-rules`
for the full catalog.

| Rule | category | default | minimal | recommended | strict | relaxed |
|------|---------|---------|---------|------------|--------|---------|
| `missing-context-decl` | safety | error | error | error | error | error |
| `deprecated-syntax` | style | error | error | error | error | error |
| `mutable-capture-in-spawn` | safety | error | error | error | error | error |
| `empty-refinement-bound` | verification | error | error | error | error | error |
| `unchecked-refinement` | verification | warn | off | warn | error | info |
| `unused-import` | style | warn | off | warn | warn | info |
| `missing-error-context` | safety | warn | off | warn | error | info |
| `large-copy` | performance | warn | off | warn | warn | info |
| `unused-result` | safety | warn | off | warn | error | info |
| `missing-cleanup` | safety | warn | off | warn | error | info |
| `unbounded-channel` | performance | warn | off | warn | warn | info |
| `missing-timeout` | safety | warn | off | warn | error | info |
| `redundant-clone` | performance | warn | off | warn | warn | info |
| `empty-match-arm` | style | warn | off | warn | warn | info |
| `todo-in-code` | style | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | safety | warn | off | warn | error | info |
| `cbgr-hotspot` | performance | info | off | info | info | hint |
| `single-variant-match` | style | hint | off | hint | hint | hint |
| `missing-type-annotation` | style | hint | off | hint | hint | hint |
| `redundant-refinement` | verification | hint | off | hint | hint | hint |
| `shadow-binding` | style | info | off | info | info | hint |

Implementation: see `LintPreset.level_for` in
`lint` module.

## Precedence stack

When `verum lint` resolves the effective severity for `(rule, file,
item)`, it applies rules in this order — highest priority first:

1. **In-source attributes** — `@allow("rule")`, `@deny("rule")`,
   `@warn("rule")` on the item or enclosing file (smallest matching
   line span wins). `@allow` drops matching diagnostics before
   configuration severity lookup runs; `@deny` and `@warn` set the
   item's diagnostic level unless overridden by a file or rule config
   entry.
2. **Active profile** — selected via `--profile <name>` or
   `$VERUM_LINT_PROFILE` (`[lint.profiles.<name>]`), merged on top of
   the base configuration.
3. **Per-file override** — `[lint.per_file_overrides]` (longest
   matching glob pattern wins).
4. **Per-rule severity** — `[lint.severity]`.
5. **Allow / deny / warn / disable lists** — top-level `[lint]`
   (`disabled`, `allowed`, `denied`, `warned`).
6. **Extends preset or group** — `recommended` / `strict` / `minimal` /
   `relaxed` or `verum::<group>`.
7. **Built-in default** — the rule's intrinsic level.

Empty or unset entries fall through. Explicit `off` (or `allow` /
`disable`) suppresses the rule at that layer. After per-rule severity
is resolved, CLI run-time options apply: `--severity <level>` filters
output to diagnostics at or above that threshold, `--baseline` silences
baselined issues, and `--deny-warnings` / `--max-warnings <N>` control
exit status.

## CLI surface

Beyond `--fix` and `--deny-warnings`:

```bash
verum lint --profile ci                  # active profile
verum lint --explain unused-import       # docs + examples for a rule
verum lint --list-rules                  # every known rule + category
verum lint --list-groups                 # every lint group + member rules
verum lint --validate-config             # config-only validation, exits 0/non-0
verum lint --since origin/main           # only files changed vs ref
verum lint --new-only-since origin/main  # only new issues introduced vs ref
verum lint --severity error              # report at this level or higher
verum lint --format human                # span-underlined human output
verum lint --format sarif > x.sarif      # machine-readable
verum lint --format github-actions       # ::warning file=…::msg annotations
verum lint --max-warnings 50             # fail if warnings exceed budget
verum lint --no-cache                    # bypass the per-file digest cache
verum lint --clean-cache                 # wipe target/lint-cache/ and exit
verum lint --watch                       # watch for changes, re-lint on save
verum lint --threads 4                   # worker count (0 = sequential)
```

`verum lint` does **not** accept `-D`, `-W`, `-A`, or `-F` flags — those
flags belong to `verum build` for compiler build lints (such as
`missing_intrinsic`, `missing_docs`, `missing_param_docs`, and
`doc_integrity`). To adjust individual `verum lint` rules, use
`[lint.severity]`, `[lint.per_file_overrides]`, `[lint.profiles.*]`, or
in-source `@allow` / `@deny` / `@warn` attributes.

### `--max-warnings N` budget — `verum lint` {#--max-warnings-n-budget}

Fails the run when more than N warnings are emitted (after every
filter — severity_map, per-file overrides, `--severity`, baseline,
`@allow`). Errors always fail regardless of N — the budget is for
the warning bucket only.

| Invocation | Effect |
|------------|--------|
| `--max-warnings 0` | Any warning fails. Equivalent to `--deny-warnings`. |
| `--max-warnings 50` | Pass while warnings ≤ 50, fail when > 50. |
| (omitted) | No cap. `--deny-warnings` semantics apply when set. |

A typical CI gate during gradual cleanup:

```bash
verum lint --severity warn --max-warnings 50
```

When the team fixes warnings, lower the budget. The build fails the
moment someone adds a 51st warning, so the line never moves
backwards.

## Validation

Config errors must be helpful. The loader validates, in order:

1. **Schema** — every key recognised; unknown keys emit
   `error: unknown lint config key 'auto_ix' — did you mean 'auto_fix'?`.
2. **Rule-name** — every referenced rule must be a known rule. Typos
   include suggestions.
3. **Threshold ranges** — negative or out-of-range values rejected.
4. **Profile cycles** — `extends` cycles between profiles caught with
   a cycle trace.
5. **Layer references** — bans referencing undeclared layers warn.

`verum lint --validate-config` runs only the validator. Exit code is
0 / non-zero — usable in pre-commit hooks and CI.

## Sample configs

### A small library — minimum ceremony

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### A production application — strict

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # hot paths must be tier-promoted

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture]
strict_layering = true
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc     = true
public_must_have_example = false

[lint.profiles.ci]
treat_warnings_as_errors = true
output.format            = "sarif"
auto_fix                 = "off"
```

### A research codebase — IDE-only suggestions

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## See also

- **[Reference → CLI commands → verum lint](/docs/reference/cli-commands#verum-lint)** — every flag.
- **[Reference → verum.toml](/docs/reference/verum-toml)** — full manifest schema.
- **[Reference → Attribute registry](/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
- **[Tooling → CLI](/docs/tooling/cli)** — the quick reference.
