---
sidebar_position: 30
title: "core.cli — declarative CLI framework"
description: "Build command-line tools the Verum way: typed argument protocols (FromArg / ValueEnum), fluent AppBuilder.new builder, combinator-based parser, did-you-mean diagnostics, sysexits-aligned exit codes, and declarative @command syntax."
status: regression-only
slug: /docs/stdlib/cli
---

# `core.cli` — declarative CLI framework

`core.cli` is Verum's first-class toolkit for building command-line
tools.  It treats the CLI as a typed surface — every flag, argument,
and subcommand is a declarative spec the runtime resolves into a
parsed value with structured diagnostics — and it leaves Rust-style
ad-hoc `args.next()` parsing in the compiler-test corner where it
belongs.

> **One-line entry-point.** `mount core.cli.*;` imports everything
> a script needs: types, builder, runtime, error model, help
> renderer.  No second cog, no procedural-macro dance.

## 1. The mental model

A CLI program is a tree of commands.  Each command carries:

- **Flags** — long (`--verbose`) and / or short (`-v`) options
  that may take values (`--output FILE`).
- **Positional arguments** — required or optional, with an
  optional **arity** (single, repeated, all-remaining).
- **Subcommands** — child commands the parser recurses into.
- **A handler** — a Verum function that receives the parsed
  argument record and a context, and returns an `ExitCode`.

Everything else (help text, completions, man pages, JSON-schema
description, dry-run mode) is derived from this spec by the
runtime.

### Read arguments in `main`

In the interpreter and native macOS executables, `fn main()` can read
`core.base.env.args()`. Its first element is the program name.

On both, `fn main(args: List<Text>) -> Int` receives an owned list of
user arguments in order. The first user argument is `args[0]`. Passing
no arguments gives an empty list. An empty string still counts as one
argument. The returned integer sets the exit code.

A native macOS executable rejects invalid UTF-8 before calling this entry
point. Native Windows builds reject this signature because the startup
code cannot supply the argument list. Use `fn main()` for that target.

### Verify a command tree

`core.cli.verify.verify(&command)` checks the root and each subcommand in
declaration order. `VerificationReport.is_clean()` reports whether it found an
error. `to_text()` includes the full command path, such as
`error [tool > stage]: group 'one' references unknown flag '--missing'`.

`core.cli.smt_verify.verify_smt(&command, &properties)` visits the same
tree. `Property.RequiredReachable` checks whether each required flag can
participate in a valid invocation.

The diagnostic for a duplicate long flag includes the command path and the
repeated flag name. On macOS, native execution of a nested verification
client can stop before returning a report.

### Query a Boolean constraint

A `BoolFormula` owns its operands. Use `iff` for equivalence and
`imply_` for implication. The evaluator borrows a formula, so you can
ask several questions about the same tree. Under a partial assignment,
`evaluate` returns `EvalResult.Unknown` when either side of an
equivalence remains undetermined.

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` returns a satisfying assignment when one exists.
`is_valid(&formula)` searches for a counterexample and returns true
when every assignment satisfies the constraint.

## 2. Declarative API — `@command` derive {#2-declarative-api-command-derive-phase-1}

:::caution{title="Declarative syntax"}
The compiler does not generate a command parser from `@command`.
The example below illustrates the syntax. A handler taking a custom
`Args` record cannot serve as the program entry point.

The declaration in `core/cli/derive_example.vr` uses `=` for attribute
arguments and a named handler taking `&HandlerContext`.
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// Who to greet.
    @arg(positional, required) name: Text,

    /// Repeat the greeting N times.
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// Suppress trailing newline.
    @flag(long: "no-newline")
    no_newline: Bool,
};

fn main(args: Args) -> ExitCode {
    for _ in 0 .. args.count {
        if args.no_newline {
            print(&f"hello, {args.name}");
        } else {
            print(&f"hello, {args.name}\n");
        }
    }
    ExitCode.Ok
}
```

The `@command` attribute illustrates the declarative surface design, which
mirrors an `AppBuilder` chain producing a `CommandSpec` and `App` for
`core.cli.runtime`.

## 3. Builder API — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

When you need full control — programmatic spec generation, dynamic
subcommand registration, custom completion logic — build the command tree
directly with `AppBuilder`:

The builder is `AppBuilder`, and it takes the name AND the one-line
description together — there is no `.about(…)` step. A flag's
value-or-switch nature is chosen by its CONSTRUCTOR (`FlagSpec.value` vs
`FlagSpec.switch`), not by a `.takes_value()` builder, and every spec
constructor takes its help text as the second argument.

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec);
```

`AppBuilder.build()` returns a **`CommandSpec`** — the description of
the command — and `App.from_spec` turns that into the runnable `App`.
`App` is not generic: it is `{ spec, registry, style }`, and handlers
are attached with `.register(name, handler)`.

The per-argument builders are `ArgBuilder` and `FlagBuilder`; each ends
in `.build()` and yields the corresponding spec. Use the `ArgSpec` /
`FlagSpec` constructors directly when you need no extra steps:

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

An `App` can be invoked several ways:

```verum
// Standard: parse argv from `env`, dispatch, and exit the process.
// `run_or_exit` returns `!` — it does not come back. Internally it
// reads `env.args()`, calls `try_run`, and passes `code.code()` to
// `env.exit`.
app.run_or_exit();

// Test mode: parse a manufactured argv vector and get the exit code
// back instead of exiting. Used in `@test` and golden-test harnesses.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// JSON-schema export: a spec serialises to a stable schema for
// editors / shells / completion engines. It is a free function over
// the SPEC, not a method on the app —
// `core.cli.json_schema.{render, render_compact}`.
let schema = json_schema.render(&spec);
```

A value-taking long flag accepts both `--mode value` and `--mode=value`.
Only the first equals sign separates the name from the value. For example,
`--mode=λ=x` supplies `λ=x`, and `--mode=` supplies an empty value.
The command parser and the flag combinator use the same rule.

A parser combinator reads a shared slice of argv tokens. Call
`parser.parse(tokens, at)` with position 0 for the list passed to
`main(args: List<Text>)` or position 1 to skip the program name in
`env.args()`. The result is a
`core.cli.parser.ParseStep<A>` with three variants.

| Result | Meaning |
| --- | --- |
| `Matched { value, next }` | The parser produced a value. Continue at `next`, which may equal the length of the slice. A value can borrow from the input. |
| `Mismatch(error)` | The parser declined the input at the starting position. Another parser can try that position. |
| `Failed(error)` | The parser reports a committed error, such as a matching long flag missing its value. |

For example, `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
collects consecutive `--mode` values and stops at the first different
token. Each successful repetition must advance within the slice. An
invalid position or a match that makes no progress produces `Failed`.

Use `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
to read at most one occurrence. When the flag is absent, the result
contains `Maybe.None` and the original position. A present flag with a
missing value reports its error through both combinators.

## 4. The error model

`App.try_run` returns a `ParseError` when argument parsing fails. Use
`message()` to borrow its summary and `diagnostics()` to borrow the ordered
slice of hints. Each hint can render itself with `to_text()`. The error
kind determines the exit status through `exit_code()`. For example, an
unknown flag maps to `ExitCode.Usage`, whose numeric code is 2.

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(error.message());
    for hint in error.diagnostics() {
        print(hint.to_text());
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

## 5. Layered modules

When you want to import only what you need, the framework exposes
each component as a sub-module of `core.cli`:

| Module | Purpose |
|---|---|
| `core.cli.spec`         | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types`        | `FromArg`, `ValueEnum`, `ArgKind` protocols |
| `core.cli.error`        | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser`       | combinator-based argv parser (`Parser<A>`, `parse_argv`) |
| `core.cli.help`         | adaptive help renderer (uses `core.term.style`) |
| `core.cli.builder`      | fluent `AppBuilder.new(…)` chain |
| `core.cli.runtime`      | `App` runtime + `HandlerContext` dispatcher |
| `core.cli.derive`       | `@command` derive metadata support |
| `core.cli.completion`   | shell-completion script generation (bash, zsh, fish, powershell) |
| `core.cli.manpage`      | `man(1)`-format renderer |
| `core.cli.config`       | XDG-style config-file resolution |
| `core.cli.frontmatter`  | `//! ---` TOML-subset metadata block parser for library CLIs |
| `core.cli.permissions`  | coarse-grained `Permission` / `PermissionPolicy` command checks |
| `core.cli.repl`         | interactive REPL host |
| `core.cli.plugin`       | explicit `PluginManifest` / `PluginRegistry` model |
| `core.cli.json_schema`  | JSON-schema export of any `CommandSpec` |
| `core.cli.refinement`   | refinement-typed arg validators (`Int { self > 0 }`, etc.) |
| `core.cli.testing`      | `@test`-mode parser, fuzz, and snapshot helpers |

## 6. Exit-code discipline

Verum CLIs follow the BSD `sysexits.h` family.  `ExitCode` carries
the canonical roster:

| Variant | Code | When |
|---|---:|---|
| `Ok` | 0 | success |
| `GenericError` | 1 | generic error |
| `Usage` | 2 | bad argv / parse error |
| `DataErr` | 65 | invalid input data |
| `NoInput` | 66 | input file unreadable |
| `NoUser` | 67 | addressee unknown |
| `NoHost` | 68 | host unknown |
| `Unavailable` | 69 | service unavailable |
| `Software` | 70 | internal software error |
| `OsErr` | 71 | OS-level error |
| `CantCreate` | 73 | cannot create output |
| `IoErr` | 74 | generic I/O failure |
| `TempFail` | 75 | temporary failure (try again) |
| `NoPerm` | 77 | permission denied |
| `ConfigErr` | 78 | configuration error |
| `SigInt` | 130 | interrupted (Ctrl-C) |
| `SigTerm` | 143 | terminated |
| `Custom(Int)` | *n* | any code the roster above does not name |

`ExitCode` converts in one direction only: `code(&self) -> Int` gives
the POSIX number (`Ok` → 0, `Usage` → 2, `DataErr` → 65, …). There is no
`from_raw`; to exit with a number the enum does not name, call
`env.exit(n)` directly.

## 7. Permissions integration

`core.cli.permissions` defines coarse-grained `Permission` capabilities
(`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, `NoPerm`), a
`PermissionPolicy` container (`unrestricted()`, `empty()`, `grant(...)`,
`allows(...)`), and `check_command(&spec, &required, &policy)`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` returns `Result.Err(ParseError)` naming the first missing
permission; applications mapping denials directly to a process exit code use
`ExitCode.NoPerm` (`77`). For CLI-enforced `--allow=<scope>[=<targets>]` and
`--deny-all` script sandboxing, see
[Script mode permissions](../getting-started/script-mode.md).

## 8. Testing

`core.cli.testing` provides in-process argv parsing, fuzzing, and snapshot
helpers (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`,
`SimResult`):

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.ArgSpec;
mount core.cli.testing.{try_parse, argv_of, fuzz_one};

@test
fn parses_count_flag() {
    let spec = AppBuilder.new("wave", "Greet")
        .arg(ArgSpec.required("name", "Who to greet"))
        .flag(FlagBuilder.value("count", "Repeat count").short('n').default("1").build())
        .build();
    let argv = argv_of(List.from(["Maxim", "--count", "3"]));
    assert(try_parse(&spec, argv.clone()).is_ok());
    let sim = fuzz_one(&spec, argv);
    assert(sim.ok());
}
```

Use `snapshot_help(&spec, &expected)` or `snapshot_text(&actual, &expected, &label)`
to diff rendered help, completion, or manpage output against an expected string.

## 9. Plugin discovery

The standard library provides an explicit plugin registry for applications
that assemble their own command surface.

`core.cli.plugin` models plugins rather than finding them:
`PluginManifest.new(name, version)`, and a `PluginRegistry` you
`install` into, ask `count` of, and `attach_to` a `CommandSpec`.
Enumerating what is actually on `PATH` is not part of it — there is no
`discover()`, and the registry is populated by the caller.

## 10. See also

- [Script mode](../getting-started/script-mode.md) — Verum's
  shebang-friendly single-file mode that uses `core.cli` under
  the hood.
- [`core.term`](./term.md) — terminal styling, the basis for
  `core.cli.help`'s rendering.
- [Cookbook: building a CLI tool](../cookbook/cli-tool.md) — a
  complete worked example.
