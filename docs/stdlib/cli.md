---
sidebar_position: 30
title: "core.cli — declarative CLI framework"
description: "Build command-line tools the Verum way: typed argument protocols (FromArg / ValueEnum), fluent AppBuilder, combinator parser, structured diagnostics, sysexits-aligned exit codes, shell completions, man pages, JSON schema, config resolution, taint tracking, REPL host, and SAT/structural grammar verification."
status: partial
status_detail: "Interpreter conformance tests pass across submodule suites in core-tests/cli (builder, completion, config, context, derive, error, example, frontmatter, help, json_schema, manpage, parser, permissions, plugin, prelude, refinement, repl, runtime, sat, smt_verify, spec, tainted, testing, types, and verify). Record-type @command derives generate __cli_spec_for_<TypeName>, while sum-type subcommands and ConfigSource.FileSource disk loading remain unimplemented; passing user-defined function pointers to App.register currently hits the cross-module sync-callable bound check (archive-defined handlers such as core.cli.example.build_demo_app dispatch normally), and native AOT parity is tracked separately."
slug: /docs/stdlib/cli
---

# `core.cli` — declarative CLI framework

**Layer:** Ring 5 (`domain`) · **Mount:** `mount core.cli.*;` or `mount core.cli.prelude.*;`

`core.cli` is Verum's standard-library toolkit for building command-line interfaces. It models a CLI as a value-typed `CommandSpec` tree—arguments, flags, subcommands, relational groups, refinements, environment fallbacks, and examples—from which parsing, adaptive help rendering, shell completions, `man(1)` pages, JSON schema export, REPL dispatch, and static grammar verification are all derived from one definition.

Choose `core.cli` when building multi-flag or subcommand-driven tools that benefit from typed specs, generated help/completions/manpages, and grammar verification. For lightweight single-file automation scripts that only inspect positional `args()` or run external processes, prefer [`core.shell.script`](./shell.md#script).

### Choosing an API style {#choosing-an-api-style}

| Approach | Module / Feature | Best used for |
|---|---|---|
| **Fluent `AppBuilder` + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | Production multi-subcommand CLIs with full help, completions, man pages, and JSON schema |
| **`@command` derive on record types** | `core.cli.derive` (`__cli_spec_for_<Type>`) | Generating a `CommandSpec` directly from a typed flag/arg record |
| **Combinator parser** | `core.cli.parser` | Custom argument grammars or embedding flag parsing without `App` dispatch |
| **Lightweight shell script** | [`core.shell.script`](./shell.md#script) | Single-file DevOps/automation scripts reading `args()` and invoking tools |

## Quick start {#quick-start}

```verum
mount core.cli.prelude.*;
mount core.cli.parser.parse_argv;
mount core.cli.json_schema;

fn main() {
    let spec: CommandSpec = AppBuilder.new("wave", "Greet a target from the command line.")
        .version("0.1.0")
        .arg(ArgSpec.required("name", "Who to greet."))
        .flag(
            FlagBuilder.value("count", "Repeat the greeting N times.")
                .short('n')
                .default("1")
                .build()
        )
        .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
        .build();

    // Optional: export a machine-readable JSON description of the spec.
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // Parse argv and inspect captured values via ParseOutcome accessors.
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // Or dispatch through App (use app.run_or_exit() in a standalone binary).
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## Module layout

`mount core.cli.*;` re-exports the core spec, protocol, error, parser, help, builder, and runtime symbols (`CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`, `ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`, `CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`, `RefinementHandle`, `FromArg`, `ValueEnum`, `ArgKind`, `ParseError`, `ParseErrorKind`, `ParseDiagnostic`, `ExitCode`, `ParseOutcome`, `parse_argv`, `render_help`, `HelpStyle`, `AppBuilder`, `ArgBuilder`, `FlagBuilder`, `App`, `HandlerContext`, `dispatch`).

`mount core.cli.prelude.*;` provides the same day-to-day subset (excluding `DeprecationNote`, `ParseOutcome`, and `parse_argv`) as a curated script prelude.

| Submodule | Primary surface |
| --- | --- |
| `core.cli.prelude` | Curated re-exports of spec, types, error, builder, runtime, and help |
| `core.cli.spec` | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`, `ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`, `CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`, `RefinementHandle` |
| `core.cli.types` | `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error` | `ExitCode`, `ParseError`, `ParseErrorKind`, `ParseDiagnostic` |
| `core.cli.builder` | `AppBuilder`, `ArgBuilder`, `FlagBuilder` |
| `core.cli.parser` | `parse_argv`, `ParseOutcome`, `CapturedArg`, `CapturedFlag`, `Parser<A>`, `ParseStep<A>`, `ParserDescription`, `ArgParser`, `FlagParser`, `OptionalParser`, `ManyParser`, `ParserTransformer`, `arg`, `flag`, `optional`, `many` |
| `core.cli.help` | `HelpStyle`, `render_help`, `render_usage_line` |
| `core.cli.runtime` | `App`, `HandlerContext`, `CliHandler`, `HandlerRegistry`, `dispatch` |
| `core.cli.context` | `CliContext`, `GlobalFlags`, `HookOutcome`, `Hook`, `LifecycleHooks` |
| `core.cli.tainted` | `Tainted<T>`, `sanitize_shell`, `quote_shell`, `sanitize_filename` |
| `core.cli.config` | `ConfigResolver`, `ResolvedConfig`, `ResolvedValue`, `SourceTag`, `ConfigSource`, `FilePathOrPath` |
| `core.cli.completion` | `Shell`, `render` (Bash, Zsh, Fish, PowerShell, Nushell, Elvish) |
| `core.cli.manpage` | `Section`, `render` (groff/troff `man(1)`–`man(8)` emitter) |
| `core.cli.json_schema` | `render`, `render_compact` |
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse` (`//! ---` and `// /// script` metadata) |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, constructors, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | Runnable CLI specification and dispatch examples |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## Mental model and entry-point arguments

A CLI program is a tree of `CommandSpec` nodes. Each command declares positional arguments (`ArgSpec`), named options (`FlagSpec`), child subcommands (`CommandSpec`), relational flag groups (`ArgGroup`), usage examples (`Example`), settings (`CommandSettings`), and a handler reference (`HandlerRef`).

### Reading arguments in `main`

In the interpreter and native macOS executables, `fn main()` can read `core.base.env.args()`, whose first element (`args[0]`) is the program name.

On both targets, `fn main(args: List<Text>) -> Int` receives an owned list of user arguments in order where the first user argument is `args[0]`. Passing no arguments produces an empty list; an empty string still counts as one argument; the returned `Int` sets the process exit code.

A native macOS executable rejects invalid UTF-8 before invoking `main(args)`. Native Windows builds reject the `fn main(args: List<Text>) -> Int` signature because startup code does not supply the list—use `fn main()` on Windows.

## Specification model (`core.cli.spec`)

### Core descriptors and arity

| Type | Constructors / Variants | Purpose |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | Value-typed root or subcommand descriptor |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | Positional argument specification |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + modifiers `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | Named `--long` / `-s` option descriptor |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited`; helpers `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | Number of argv tokens an argument or flag consumes |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | Named relational constraint over a set of flag long-names |
| `GroupKind` | `Exclusive` (at most one), `Required` (exactly one), `RequiredAll` (all required), `OptionalAll` (all or none) | Relational constraint semantics |
| `Example` | `Example.new(command, description)` | Usage example rendered in help and man pages |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | Deprecation metadata for commands |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | Symbolic handler reference resolved by `HandlerRegistry` |
| `RefinementHandle` | Carries human-readable predicate `expression` plus optional `lower` and `upper` hints | Connects spec fields to help output and `core.cli.refinement` |

### Settings and policy enums

| Type | Variants / Fields | Role |
| --- | --- | --- |
| `CommandSettings` | Private/internal parser & help flags (`disable_help_flag`, `disable_version_flag`, `subcommand_required`, `allow_negative_numbers`, `color`, `error_format`, `topic_separator`, `invocation_style`, etc.; construct via `CommandSettings.default()`) | Per-command parser and help behavior (`Default` provides standard settings; `spec.vr` record/enum types derive `Clone`) |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | ANSI styling policy |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | Diagnostic output format |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | Subcommand separator style |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | Top-level command-tree convention |
| `InteractivePolicy` | `Never`, `OnTty` (default), `Always` | Interactive fallback policy when a required slot is absent |
| `CompletionSource` | `NoCompletion` (default), `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | Value suggestion source for shell completion generators |

## Builder API (`core.cli.builder`) and runtime (`core.cli.runtime`)

`AppBuilder`, `ArgBuilder`, and `FlagBuilder` construct `CommandSpec`, `ArgSpec`, and `FlagSpec` values fluently. `AppBuilder.new(name, about)` takes both the command name and one-line description together; `FlagBuilder.switch` vs `FlagBuilder.value` selects switch vs value-bearing arity at construction.

| Builder | Chainable methods | Finalizer |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### Dispatching with `App` and `HandlerContext`

`App.from_spec(spec)` wraps a `CommandSpec` with an empty `HandlerRegistry` and default `HelpStyle`:

- `.register(name: Text, h: CliHandler) -> App` binds a `CliHandler` (`fn(&HandlerContext) -> ExitCode`) to a `HandlerRef.NamedHandler(name)`.
- `.with_help_style(style: HelpStyle) -> App` overrides help rendering (`HelpStyle.default()`, `HelpStyle.plain()`, `HelpStyle.resolve_color(&choice, stdout_is_tty)`).
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` parses `argv` (where `argv[0]` is the binary name), short-circuits `--help`/`-h` and `--version`/`-V`, applies `env_fallback` values for unprovided flags along the matched command path, runs validation, and dispatches the matched handler without exiting the process.
- `.run_or_exit() -> !` reads `core.base.env.args()`, runs `try_run`, renders errors to stderr, and calls `core.base.env.exit(...)`.
- `dispatch(spec, handler) -> !` is a top-level convenience helper for single-command scripts whose root spec binds `HandlerRef.NamedHandler("root")`.

Inside a handler, `HandlerContext` provides:

| Method | Signature | Behavior |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | Borrows the captured flag record (`CapturedFlag` exposes `values(&self) -> &List<Text>` and `occurrences(&self) -> Int`; `CapturedArg` exposes `values(&self) -> &List<Text>`) |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `true` when `occurrences > 0` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | First captured value for `long` |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | First captured value for positional argument `name` |

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.error.{ExitCode, ParseError};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};
mount core.cli.json_schema;

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec.clone());

// Test mode: parse a manufactured argv without exiting.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// JSON-schema export over the spec (`render` or `render_compact`).
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` constructs a flag with required arity (`Arity.Exact(1)`). Call `.arity(Arity.optional())` when a value-bearing flag may be omitted from `argv`, including optional members of an `ArgGroup.exclusive(...)` group.

## Declarative API — `@command` derive

:::caution{title="Declarative attribute lowering status"}
`@command` is wired in the compiler's `DeriveCommand` pass for **record types**, generating a `__cli_spec_for_<TypeName>() -> CommandSpec` factory. Sum-type subcommand enums and custom `Args` parameters directly on `fn main` are not yet wired; for full subcommand trees and custom dispatch, build specs with `AppBuilder` and register handlers taking `&HandlerContext`.
:::

`core.cli.derive` defines the lowering helpers (`FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref`) targeting the attribute syntax demonstrated in `core/cli/derive_example.vr`:

```verum
mount core.cli.runtime.HandlerContext;
mount core.cli.error.ExitCode;

@command(
    name = "demo",
    version = "1.0.0",
    about = "Demo CLI built via the @command derive",
)
public type DemoCli is {
    @flag(short = 'v', long = "verbose", help = "Enable verbose output")
    verbose: Bool,

    @flag(long = "config", env = "DEMO_CONFIG", help = "Config file")
    config: Maybe<Text>,

    @flag(long = "tag", help = "Repeatable tag")
    tags: List<Text>,

    @arg(help = "Build target")
    target: Text,
};

public fn demo_handler(ctx: &HandlerContext) -> ExitCode {
    let target = ctx.arg_value(&"target").unwrap_or("unspecified");
    if ctx.switch_set(&"verbose") {
        let cfg = ctx.flag_value(&"config").unwrap_or("(none)");
        print(f"[demo] target={target} verbose=true config={cfg}\n");
    } else {
        print(f"target={target}\n");
    }
    ExitCode.Ok
}
```

## Parsing rules and combinators (`core.cli.parser`)

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>` consumes `argv[0]` as the binary name and parses GNU-getopt-style options:

- Long options: `--flag value`, `--flag=value` (only the first `=` separates name and value, so `--mode=λ=x` yields `λ=x` and `--mode=` yields `""`), and `--no-flag` for flags marked `.negatable()`.
- Short options: `-f value`, `-fvalue` (attached value), and bundled switches `-abc` (each with arity `Exactly(0)`).
- Built-in short-circuits: `--help` / `-h` (unless `disable_help_flag`) and `--version` / `-V` (unless `disable_version_flag`).
- Sentinels: `--` ends option parsing (subsequent tokens are captured in `ParseOutcome`, readable via `trailing(&self) -> &List<Text>`, alongside `command_path(&self) -> &List<Text>`, `help_requested(&self) -> Bool`, and `version_requested(&self) -> Bool`), bare `-` is treated as positional, and `-1` is treated as positional when `allow_negative_numbers` is enabled.

### Combinator surface

`Parser<A>` operates over a borrowed slice `tokens: &[Text]` starting at index `at` (`0` for `main(args)` or `1` to skip `argv[0]` from `env.args()`):

| `ParseStep<A>` variant | Meaning |
| --- | --- |
| `Matched { value, next }` | Succeeded; continue parsing at index `next` (which may equal `tokens.len()`) |
| `Mismatch(error)` | Declined input at `at`; another combinator may try `at` |
| `Failed(error)` | Committed parse error (for example, a matching long flag missing its value or an out-of-bounds index) |

Built-in combinators: `arg(ArgSpec) -> ArgParser`, `flag(FlagSpec) -> FlagParser`, `optional<A, P>(inner: P) -> OptionalParser<A, P>`, and `many<A, P>(inner: P) -> ManyParser<A, P>`. Each iteration of `many` must advance `next > cursor`; zero-progress matches return `ParseStep.Failed`. `ParserTransformer` (`ParserTransformer.new(name)`) defines the transformer descriptor shape.

## Typed argument protocols (`core.cli.types`)

| Protocol / Type | Contract |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` and default `fn arg_kind() -> ArgKind`. Built-in implementations: `Text`, `Int`, `Float`, `Bool` (`true`/`1`/`yes`/`y`/`on`, `false`/`0`/`no`/`n`/`off`), `Char`, `Maybe<T: FromArg>`, `List<Byte>`. |
| `ValueEnum` | Fixed string alphabet: `variants() -> List<Text>`, `from_variant(s: &Text) -> Result<Self, ParseError>`, `to_variant(&self) -> Text`. |
| `ArgKind` | Placeholder and completion hint enum (`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`) with `placeholder(&self) -> Text` and `tag(&self) -> Text`. |

## Error model and exit codes (`core.cli.error`)

`ParseError` (implements `Display` and `Debug`) carries a `ParseErrorKind`, optional `field` and `value`, a human summary via `message(&self) -> &Text`, ordered `diagnostics(&self) -> &[ParseDiagnostic]` hints (`DidYouMean`, `ExpectedOneOf`, `ValidRange`, `SeeHelp`, `Note`, each implementing `to_text()`), and `exit_code(&self) -> ExitCode`. Unknown flags and unknown subcommands attach Levenshtein did-you-mean hints automatically.

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(f"{error.message()}\n");
    for hint in error.diagnostics() {
        print(f"{hint.to_text()}\n");
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

### `ExitCode` (`sysexits.h` alignment)

`ExitCode` (implements `Display` and `Debug`) maps each variant to its POSIX exit status via `ExitCode.code(&self) -> Int`. Convenience helpers `ExitCode.ok()`, `ExitCode.usage()`, and `ExitCode.fail()` also construct `Ok`, `Usage`, and `GenericError`; arbitrary statuses use `ExitCode.Custom(n)` or `core.base.env.exit(n)`.

| Variant | Code | Meaning |
| --- | ---: | --- |
| `Ok` | 0 | Success |
| `GenericError` | 1 | Generic error |
| `Usage` | 2 | Bad argv or parse error |
| `DataErr` | 65 | Invalid input data or failed refinement |
| `NoInput` | 66 | Input file unreadable |
| `NoUser` | 67 | Addressee unknown |
| `NoHost` | 68 | Host unknown |
| `Unavailable` | 69 | Service unavailable |
| `Software` | 70 | Internal software error |
| `OsErr` | 71 | OS-level error |
| `CantCreate` | 73 | Cannot create output |
| `IoErr` | 74 | Generic I/O failure |
| `TempFail` | 75 | Temporary failure (retryable) |
| `NoPerm` | 77 | Permission denied |
| `ConfigErr` | 78 | Configuration error |
| `SigInt` | 130 | Interrupted (`Ctrl-C`) |
| `SigTerm` | 143 | Terminated |
| `Custom(Int)` | *n* | Custom exit code |

`ParseErrorKind` provides 13 variants (`UnknownFlag`, `UnknownSubcommand`, `MissingRequired`, `MissingValue`, `InvalidValue`, `DuplicateFlag`, `TooFewValues`, `TooManyValues`, `RefinementFailed`, `MutexConflict`, `RequiresMissing`, `NotATty`, `InternalError`) with `to_exit(&self) -> ExitCode` and `tag(&self) -> Text`.

## Context, persistent flags, and lifecycle hooks (`core.cli.context`)

| Type | API | Purpose |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | Application-wide TTY, color, and identity metadata |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | Materialized snapshot of all `persistent` flags captured along the active command path |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | Lifecycle hook control decision (`HookAbort` carries exit code) |
| `Hook` | `fn(&CliContext) -> HookOutcome` | Hook function type |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | Ordered lifecycle hook chains (stops on first non-`HookContinue` outcome) |

## Taint-tracked input (`core.cli.tainted`)

`Tainted<T>` wraps untrusted CLI input with an `origin: Text` provenance tag (`Tainted.new(inner, origin)`, `origin(&self) -> &Text`, `into_unchecked(self) -> T`). Because `Tainted<Text>` does not implement `core.shell.escape.ShellEscape`, passing it directly into `sh#"..."` is a type error until sanitized:

| Method on `Tainted<Text>` | Return type | Behavior |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | Accepts only bytes in `[A-Za-z0-9._/:=-]` (no shell metacharacters or whitespace); returns `Result.Err` naming `origin` otherwise |
| `quote_shell(self)` | `Text` | Wraps the string in POSIX single quotes, escaping embedded `'` as `'\''` |
| `sanitize_filename(self)` | `Result<Text, Text>` | Accepts only bytes in `[A-Za-z0-9._/-]`; rejects other characters with `Result.Err` |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## Configuration resolution (`core.cli.config`)

`core.cli.config` resolves flag values across ordered precedence layers with per-key provenance tracking:

| Type | API / Variants | Purpose |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | Resolution layer (`EnvSource` uses `FlagSpec.env_fallback` or derives `<prefix><UPPER_LONG>`) |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | Static or lazily computed config-file path |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault`; `to_text(&self)` | Provenance tag for a resolved value |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | Value paired with its winning source |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | Resolved lookup table keyed by `config_path` (or flag long-name) |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | Walks sources in priority order along `outcome.command_path` |

:::note{title="FileSource status"}
`ConfigSource.FileSource` is accepted in a `ConfigResolver` chain, but currently returns `Maybe.None` without reading disk files. `CliSource`, `EnvSource`, and `DefaultSource` resolve live values.
:::

## Completions, man pages, and JSON schema

### Shell completions (`core.cli.completion`)

`render(cmd: &CommandSpec, shell: Shell) -> Text` emits completion scripts for six target shells: `Shell.Bash`, `Shell.Zsh`, `Shell.Fish`, `Shell.PowerShell`, `Shell.Nushell`, and `Shell.Elvish` (each supporting `shell.name() -> Text`).

### Man pages (`core.cli.manpage`)

`render(cmd: &CommandSpec, section: Section) -> Text` emits a groff/troff document with `NAME`, `SYNOPSIS`, `DESCRIPTION`, `OPTIONS`, `COMMANDS`, `EXAMPLES`, `ENVIRONMENT`, `EXIT STATUS`, and `AUTHOR` sections. `Section` covers `UserCommands` (1), `SystemCalls` (2), `LibraryCalls` (3), `SpecialFiles` (4), `FileFormats` (5), `Games` (6), `Misc` (7), and `SystemAdmin` (8), with `section.number() -> Int`.

### JSON schema (`core.cli.json_schema`)

`render(&spec) -> Text` produces pretty-printed JSON including `name`, `about`, `version`, `author`, `long_about`, `aliases`, `args`, `flags` (with arity, kind, persistent/counter/repeated/negatable flags, refinements, and env fallbacks), `groups`, `subcommands`, and `hidden`. `render_compact(&spec) -> Text` emits a single-line summary object.

## Inline script frontmatter (`core.cli.frontmatter`)

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>` extracts metadata blocks after an optional `#!` shebang, supporting both `//! ---` ... `//! ---` blocks and `// /// script` ... `// ///` blocks.

| Type | Fields / Variants | Notes |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` or `verum`), `requires_cogs: List<Text>` (`requires-cogs` or `dependencies`), `extras: Map<Text, Text>`; constructor `Frontmatter.empty()` | Flat key/value and string-array subset (not a general TOML parser) |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)`; method `to_text(&self) -> Text` | Implements `Display`, `Debug`, `PartialEq`, and `Eq`; returned on missing markers, malformed lines, or duplicate keys |

## Interactive REPL host (`core.cli.repl`)

`core.cli.repl` turns any `App` into a line-mode interactive shell that re-uses the application's `CommandSpec` and handler registry:

| Item | Signature / Variants | Purpose |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)`, plus getters `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | Session configuration (defaults: prompt `"<app_name>> "`, history enabled with cap `1000`, `verbose_errors = false`) |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | In-session history buffer |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | Classification of a raw input line |
| `classify` | `fn(line: &Text) -> LineAction` | Recognizes `:exit`/`:quit`/`:q`, `:help`/`?`, `:history`/`:h`, or forwards tokenized argv |
| `tokenise` | `fn(line: &Text) -> List<Text>` | Splits whitespace tokens while respecting `"..."` double-quoted spans |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | Reads stdin lines, dispatches through `app.try_run`, and returns the last handler `ExitCode` |

## Refinement validation (`core.cli.refinement`)

`core.cli.refinement` pairs `RefinementHandle` metadata with runtime validators (`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`):

| Item | Signature | Behavior |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | Maps field/flag names to runtime predicate functions |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | Looks up `field_name` when a refinement is present and maps failures to `ParseError.refinement_failed` (passes through if no predicate is registered) |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | Checks integer parse and closed interval `[lo, hi]` |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | Checks float parse and closed interval `[lo, hi]` |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | Checks `v.len()` within `[min_len, max_len]` |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | Checks exact membership in `values` |

## Static grammar verification (`verify`, `sat`, `smt_verify`)

`core.cli` provides two complementary layers of command-tree verification backed by a self-contained propositional DPLL SAT solver. All checks return a `VerificationReport` whose `is_clean(&self) -> Bool` reports whether any `Severity.Error` finding was recorded, and whose `to_text(&self) -> Text` renders paths such as `error [tool > stage]: group 'one' references unknown flag '--missing'`.

### Structural verification (`core.cli.verify`)

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` walks the root and all subcommands in declaration order, checking:

- No duplicate long flag names within a command.
- No duplicate short flag letters within a command.
- Every `ArgGroup` member names an existing long flag.
- No required flag directly `conflicts_with` another required flag.

Types: `Severity` (`Error`, `Warning`, `Info`), `Finding` (getters `severity(&self) -> &Severity`, `where_(&self) -> &Text`, `message(&self) -> &Text`), `VerificationReport` (`empty()`, `findings(&self) -> &List<Finding>`, `is_clean()`, `to_text()`).

### Propositional SAT solver (`core.cli.sat`)

A `BoolFormula` owns its operands (`True`, `False`, `Var(Text)`, `Not(Heap<BoolFormula>)`, `And(List<BoolFormula>)`, `Or(List<BoolFormula>)`, `Iff { left, right }`). Evaluators borrow `&BoolFormula`, so the same formula tree can be queried repeatedly. Under a partial assignment, `evaluate(&formula, &assignment) -> EvalResult` returns `EvalResult.Unknown` whenever an operand needed to determine the result is unassigned.

| Group | Functions |
| --- | --- |
| Constructors | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| Cardinality helpers | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| Solving & inspection | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### Constraint coherence (`core.cli.smt_verify`)

`core.cli.smt_verify` encodes required flags, `ArgGroup` constraints, `requires` implications, and `conflicts_with` exclusions into a propositional formula and checks selected `Property` variants across the command tree:

| Item | Meaning |
| --- | --- |
| `Property.CoherentGrammar` | At least one valid invocation satisfies all flag and group constraints |
| `Property.MutexCoverage` | Every `GroupKind.Exclusive` group prohibits activating any pair of its members simultaneously |
| `Property.RequiredReachable` | Every required flag can be true in at least one valid invocation |
| `Property.RequiredNoConflict` | No transitive `requires` / `conflicts_with` chain makes required flags jointly unsatisfiable |
| `all_properties()` | Returns a `List<Property>` containing all four properties |
| `verify_smt(&cmd, &properties)` | Runs the requested SAT checks across the command tree |
| `verify_smt_all(&cmd)` | Runs all four properties |
| `verify_full(&cmd, &properties)` | Composes structural `verify(&cmd)` followed by `verify_smt(&cmd, &properties)` |

On macOS, native execution of deeply nested verification clients can terminate before returning a report; run verification suites on the interpreter when validating large nested trees.

## Permissions integration (`core.cli.permissions`)

`core.cli.permissions` defines coarse-grained `Permission` capabilities (`NoPerm`, `FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`, `ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, each with `.name() -> Text`), a `PermissionPolicy` container (`unrestricted()`, `empty()`, `grant(p)`, `allows(&p)`), and `check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` returns `Result.Err(ParseError)` naming the first missing permission; applications mapping denials directly to a process exit code use `ExitCode.NoPerm` (`77`). For CLI-enforced `--allow=<scope>[=<targets>]` and `--deny-all` script sandboxing, see [Script mode permissions](../getting-started/script-mode.md).

## Plugin registry and external subcommands (`core.cli.plugin`)

`core.cli.plugin` provides two explicit mechanisms:

- **In-process plugin manifests:** `PluginManifest.new(name, version)` holds plugin metadata and contributed `CommandSpec` subcommands; `PluginRegistry.new()`, `.install(manifest)`, `.count()`, and `.attach_to(&mut root_spec)` merge those subcommands into a root spec. There is no automatic cog or filesystem `discover()`.
- **External subcommand path lookup:** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` splits `$PATH` (on `:` on Unix, `;` on Windows) and formats `<dir>/<app_name>-<subcmd>`. Currently it returns the first non-empty candidate path constructed from `$PATH` without checking file existence or executable permissions on disk—callers should verify the returned path with `core.io.fs` before spawning.

## Testing helpers (`core.cli.testing`)

`core.cli.testing` provides in-process argv parsing, fuzzing, and snapshot comparison (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`, `SimResult`, `ArgvFuzzCallback`):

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

Use `snapshot_help(&spec, &expected)` or `snapshot_text(&actual, &expected, &label)` to diff rendered help, completion, or manpage output against an expected string.

## Status

| Submodule | Status | Conformance suite |
| --- | --- | --- |
| `core.cli.error` | **partial** | [core-tests/cli/error](https://github.com/verum-lang/verum/tree/main/core-tests/cli/error) |
| `core.cli.spec` | **partial** | [core-tests/cli/spec](https://github.com/verum-lang/verum/tree/main/core-tests/cli/spec) |
| `core.cli.help` | **partial** | [core-tests/cli/help](https://github.com/verum-lang/verum/tree/main/core-tests/cli/help) |
| `core.cli.context` | **partial** | [core-tests/cli/context](https://github.com/verum-lang/verum/tree/main/core-tests/cli/context) |
| `core.cli.config` | **partial** | [core-tests/cli/config](https://github.com/verum-lang/verum/tree/main/core-tests/cli/config) |
| `core.cli.completion` | **partial** | [core-tests/cli/completion](https://github.com/verum-lang/verum/tree/main/core-tests/cli/completion) |
| `core.cli.manpage` | **partial** | [core-tests/cli/manpage](https://github.com/verum-lang/verum/tree/main/core-tests/cli/manpage) |
| `core.cli.frontmatter` | **partial** | [core-tests/cli/frontmatter](https://github.com/verum-lang/verum/tree/main/core-tests/cli/frontmatter) |
| `core.cli.permissions` | **partial** | [core-tests/cli/permissions](https://github.com/verum-lang/verum/tree/main/core-tests/cli/permissions) |
| `core.cli.plugin` | **partial** | [core-tests/cli/plugin](https://github.com/verum-lang/verum/tree/main/core-tests/cli/plugin) |
| `core.cli.repl` | **partial** | [core-tests/cli/repl](https://github.com/verum-lang/verum/tree/main/core-tests/cli/repl) |
| `core.cli.derive` | **partial** | [core-tests/cli/derive](https://github.com/verum-lang/verum/tree/main/core-tests/cli/derive) |
| `core.cli.sat` | **partial** | [core-tests/cli/sat](https://github.com/verum-lang/verum/tree/main/core-tests/cli/sat) |
| `core.cli.smt_verify` | **partial** | [core-tests/cli/smt_verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/smt_verify) |
| `core.cli.builder` | **partial** | [core-tests/cli/builder](https://github.com/verum-lang/verum/tree/main/core-tests/cli/builder) |
| `core.cli.parser` | **partial** | [core-tests/cli/parser](https://github.com/verum-lang/verum/tree/main/core-tests/cli/parser) |
| `core.cli.runtime` (incl. `prelude`, `example`) | **partial** | [core-tests/cli/runtime](https://github.com/verum-lang/verum/tree/main/core-tests/cli/runtime) |
| `core.cli.tainted` | **partial** | [core-tests/cli/tainted](https://github.com/verum-lang/verum/tree/main/core-tests/cli/tainted) |
| `core.cli.refinement` | **partial** | [core-tests/cli/refinement](https://github.com/verum-lang/verum/tree/main/core-tests/cli/refinement) |
| `core.cli.verify` | **partial** | [core-tests/cli/verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/verify) |
| `core.cli.json_schema` | **partial** | [core-tests/cli/json_schema](https://github.com/verum-lang/verum/tree/main/core-tests/cli/json_schema) |
| `core.cli.types` | **partial** | [core-tests/cli/types](https://github.com/verum-lang/verum/tree/main/core-tests/cli/types) |
| `core.cli.testing` | **partial** | [core-tests/cli/testing](https://github.com/verum-lang/verum/tree/main/core-tests/cli/testing) |

## See also

- [Script mode](../getting-started/script-mode.md) — shebang-friendly single-file scripts with frontmatter permissions.
- [`core.shell`](./shell.md) — typed shell scripting, command pipelines, and `core.shell.script` helpers.
- [`core.term`](./term.md) — terminal styling, the basis for `core.cli.help`'s adaptive output.
- [Cookbook: building a CLI tool](../cookbook/cli-tool.md) — end-to-end worked example.
