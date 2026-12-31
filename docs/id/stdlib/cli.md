---
sidebar_position: 30
title: "core.cli — kerangka kerja CLI deklaratif"
description: "Bangun alat baris perintah ala Verum: protokol argumen bertipe (FromArg / ValueEnum), AppBuilder yang fasih, pengurai kombinator, diagnostik terstruktur, kode keluar selaras sysexits, pelengkapan shell, halaman manual, skema JSON, resolusi konfigurasi, pelacakan taint, host REPL, dan verifikasi tata bahasa SAT/struktural."
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus di seluruh rangkaian submodul dalam core-tests/cli (builder, completion, config, context, derive, error, example, frontmatter, help, json_schema, manpage, parser, permissions, plugin, prelude, refinement, repl, runtime, sat, smt_verify, spec, tainted, testing, types, dan verify). Derivasi @command pada tipe rekaman menghasilkan __cli_spec_for_<TypeName>, sementara subperintah tipe jumlah dan pemuatan disk ConfigSource.FileSource belum diimplementasikan; meneruskan penunjuk fungsi yang didefinisikan pengguna ke App.register saat ini terbentur pemeriksaan batas callable-sinkron lintas-modul (penangan yang didefinisikan arsip seperti core.cli.example.build_demo_app dikirim secara normal), dan paritas AOT native dilacak secara terpisah."
slug: "/id/docs/stdlib/cli"
locale: "id"
canonicalId: "stdlib/cli"
canonicalSha256: "5c8abfd3a2ca09d3"
---

# `core.cli` — kerangka kerja CLI deklaratif {#core-cli-declarative-cli-framework}

**Lapisan:** Ring 5 (`domain`) · **Mount:** `mount core.cli.*;` atau `mount core.cli.prelude.*;`

`core.cli` adalah perkakas pustaka standar Verum untuk membangun antarmuka
baris perintah. Modul ini memodelkan CLI sebagai pohon `CommandSpec` bertipe
nilai — argumen, bendera, subperintah, grup relasional, penyempurnaan, cadangan
lingkungan, dan contoh — tempat penguraian, perenderan bantuan adaptif,
pelengkapan shell, halaman `man(1)`, ekspor skema JSON, pengiriman REPL, dan
verifikasi tata bahasa statis semuanya diturunkan dari satu definisi tunggal.

Pilih `core.cli` saat membangun alat berbendera-banyak atau digerakkan
subperintah yang diuntungkan oleh spesifikasi bertipe, pembuatan
bantuan/pelengkapan/halaman manual otomatis, dan verifikasi tata bahasa. Untuk
skrip otomasi berkas-tunggal yang ringan yang hanya memeriksa `args()`
posisional atau menjalankan proses eksternal, utamakan
[`core.shell.script`](/id/docs/stdlib/shell#script).

### Memilih gaya API {#choosing-an-api-style}

| Pendekatan | Modul / Fitur | Paling cocok untuk |
|---|---|---|
| **`AppBuilder` fasih + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | CLI multi-subperintah produksi dengan bantuan lengkap, pelengkapan, halaman man, dan skema JSON |
| **Derivasi `@command` pada tipe rekaman** | `core.cli.derive` (`__cli_spec_for_<Type>`) | Menghasilkan `CommandSpec` langsung dari rekaman flag/arg bertipe |
| **Pengurai kombinator** | `core.cli.parser` | Tata bahasa argumen kustom atau penyematan penguraian flag tanpa pengiriman `App` |
| **Skrip shell ringan** | [`core.shell.script`](./shell.md#script) | Skrip DevOps/otomasi berkas-tunggal yang membaca `args()` dan memanggil alat |

## Mulai cepat {#quick-start}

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

    // Opsional: ekspor deskripsi JSON yang dapat dibaca mesin dari spesifikasi.
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // Urai argv dan periksa nilai yang tertangkap melalui pengakses ParseOutcome.
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // Atau kirim melalui App (gunakan app.run_or_exit() dalam biner mandiri).
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## Tata letak modul {#module-layout}

`mount core.cli.*;` mengekspor ulang simbol inti spesifikasi, protokol, galat,
pengurai, bantuan, pembangun, dan runtime (`CommandSpec`, `ArgSpec`,
`FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`,
`ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`,
`CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`,
`RefinementHandle`, `FromArg`, `ValueEnum`, `ArgKind`, `ParseError`,
`ParseErrorKind`, `ParseDiagnostic`, `ExitCode`, `ParseOutcome`, `parse_argv`,
`render_help`, `HelpStyle`, `AppBuilder`, `ArgBuilder`, `FlagBuilder`, `App`,
`HandlerContext`, `dispatch`).

`mount core.cli.prelude.*;` menyediakan subset sehari-hari yang sama (tidak
termasuk `DeprecationNote`, `ParseOutcome`, dan `parse_argv`) sebagai prelude
skrip terkurasi.

| Submodul | Permukaan utama |
| --- | --- |
| `core.cli.prelude` | Ekspor ulang terkurasi untuk spesifikasi, tipe, galat, pembangun, runtime, dan bantuan |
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
| `core.cli.manpage` | `Section`, `render` (pemancar `man(1)`–`man(8)` groff/troff) |
| `core.cli.json_schema` | `render`, `render_compact` |
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse` (metadata `//! ---` dan `// /// script`) |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, konstruktor, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | Contoh spesifikasi dan pengiriman CLI yang dapat dijalankan |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## Model mental dan argumen titik masuk {#mental-model-and-entry-point-arguments}

Program CLI adalah pohon simpul `CommandSpec`. Setiap perintah mendeklarasikan
argumen posisional (`ArgSpec`), opsi bernama (`FlagSpec`), subperintah anak
(`CommandSpec`), grup bendera relasional (`ArgGroup`), contoh penggunaan
(`Example`), pengaturan (`CommandSettings`), dan referensi penangan
(`HandlerRef`).

### Membaca argumen di `main` {#reading-arguments-in-main}

Di interpreter dan eksekutabel macOS native, `fn main()` dapat membaca
`core.base.env.args()`, yang elemen pertamanya (`args[0]`) adalah nama program.

Pada kedua target, `fn main(args: List<Text>) -> Int` menerima daftar milik
sendiri berisi argumen pengguna secara berurutan dengan argumen pengguna pertama
berada di `args[0]`. Tidak memberikan argumen menghasilkan daftar kosong; string
kosong tetap dihitung sebagai satu argumen; nilai `Int` yang dikembalikan
menetapkan kode keluar proses.

Eksekutabel macOS native menolak UTF-8 tidak valid sebelum memanggil
`main(args)`. Build Windows native menolak tanda tangan
`fn main(args: List<Text>) -> Int` karena kode startup tidak menyediakan daftar
tersebut — gunakan `fn main()` di Windows.

## Model spesifikasi (`core.cli.spec`) {#specification-model-core-cli-spec}

### Deskriptor inti dan aritas {#core-descriptors-and-arity}

| Tipe | Konstruktor / Varian | Tujuan |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | Deskriptor root atau subperintah bertipe nilai |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | Spesifikasi argumen posisional |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + pengubah `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | Deskriptor opsi `--long` / `-s` bernama |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited`; pembantu `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | Jumlah token argv yang dikonsumsi suatu argumen atau bendera |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | Kendala relasional bernama atas himpunan nama-panjang bendera |
| `GroupKind` | `Exclusive` (paling banyak satu), `Required` (tepat satu), `RequiredAll` (semua wajib), `OptionalAll` (semua atau tidak sama sekali) | Semantik kendala relasional |
| `Example` | `Example.new(command, description)` | Contoh penggunaan yang dirender di bantuan dan halaman manual |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | Metadata pengusangan untuk perintah |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | Referensi penangan simbolis yang diselesaikan oleh `HandlerRegistry` |
| `RefinementHandle` | Membawa `expression` predikat yang dapat dibaca manusia ditambah petunjuk opsional `lower` dan `upper` | Menghubungkan bidang spesifikasi ke keluaran bantuan dan `core.cli.refinement` |

### Pengaturan dan enum kebijakan {#settings-and-policy-enums}

| Tipe | Varian / Bidang | Peran |
| --- | --- | --- |
| `CommandSettings` | Bendera pengurai & bantuan privat/internal (`disable_help_flag`, `disable_version_flag`, `subcommand_required`, `allow_negative_numbers`, `color`, `error_format`, `topic_separator`, `invocation_style`, dll.; buat melalui `CommandSettings.default()`) | Perilaku pengurai dan bantuan per perintah (`Default` menyediakan pengaturan standar; tipe rekaman/enum `spec.vr` menurunkan `Clone`) |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | Kebijakan penataan gaya ANSI |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | Format keluaran diagnostik |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | Gaya pemisah subperintah |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | Konvensi pohon perintah tingkat atas |
| `InteractivePolicy` | `Never`, `OnTty` (bawaan), `Always` | Kebijakan cadangan interaktif saat slot wajib tidak ada |
| `CompletionSource` | `NoCompletion` (bawaan), `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | Sumber saran nilai untuk generator pelengkapan shell |

## API pembangun (`core.cli.builder`) dan runtime (`core.cli.runtime`) {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`, `ArgBuilder`, dan `FlagBuilder` membangun nilai `CommandSpec`,
`ArgSpec`, dan `FlagSpec` secara fasih. `AppBuilder.new(name, about)` menerima
nama perintah dan deskripsi satu baris secara bersamaan; `FlagBuilder.switch` vs
`FlagBuilder.value` memilih aritas sakelar vs pembawa-nilai saat konstruksi.

| Pembangun | Metode yang dapat dirantai | Finalisator |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### Pengiriman dengan `App` dan `HandlerContext` {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)` membungkus `CommandSpec` dengan `HandlerRegistry` kosong
dan `HelpStyle` bawaan:

- `.register(name: Text, h: CliHandler) -> App` mengikat `CliHandler` (`fn(&HandlerContext) -> ExitCode`) ke `HandlerRef.NamedHandler(name)`.
- `.with_help_style(style: HelpStyle) -> App` menimpa perenderan bantuan (`HelpStyle.default()`, `HelpStyle.plain()`, `HelpStyle.resolve_color(&choice, stdout_is_tty)`).
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` mengurai `argv` (di mana `argv[0]` adalah nama biner), melakukan hubung singkat `--help`/`-h` dan `--version`/`-V`, menerapkan nilai `env_fallback` untuk bendera yang tidak diberikan di sepanjang jalur perintah yang cocok, menjalankan validasi, dan mengirim ke penangan yang cocok tanpa keluar dari proses.
- `.run_or_exit() -> !` membaca `core.base.env.args()`, menjalankan `try_run`, merender galat ke stderr, dan memanggil `core.base.env.exit(...)`.
- `dispatch(spec, handler) -> !` adalah pembantu praktis tingkat atas untuk skrip perintah tunggal yang spesifikasi akarnya mengikat `HandlerRef.NamedHandler("root")`.

Di dalam penangan, `HandlerContext` menyediakan:

| Metode | Tanda tangan | Perilaku |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | Meminjam rekaman bendera yang tertangkap (`CapturedFlag` mengekspos `values(&self) -> &List<Text>` dan `occurrences(&self) -> Int`; `CapturedArg` mengekspos `values(&self) -> &List<Text>`) |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `true` bila `occurrences > 0` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | Nilai pertama yang tertangkap untuk `long` |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | Nilai pertama yang tertangkap untuk argumen posisional `name` |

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

// Mode uji: urai argv buatan tanpa keluar.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Ekspor skema JSON atas spesifikasi (`render` atau `render_compact`).
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` membangun bendera dengan aritas wajib (`Arity.Exact(1)`). Panggil `.arity(Arity.optional())` saat bendera pembawa-nilai boleh dihilangkan dari `argv`, termasuk anggota opsional dari grup `ArgGroup.exclusive(...)`.

## API deklaratif — derivasi `@command` {#declarative-api-command-derive}

:::caution{title="Status penurunan atribut deklaratif"}
`@command` terhubung di pass `DeriveCommand` milik kompilator untuk **tipe rekaman**, menghasilkan pabrik `__cli_spec_for_<TypeName>() -> CommandSpec`. Enum subperintah tipe-jumlah (sum-type) dan parameter `Args` kustom langsung pada `fn main` belum terhubung; untuk pohon subperintah lengkap dan pengiriman kustom, bangun spesifikasi dengan `AppBuilder` dan daftarkan penangan yang menerima `&HandlerContext`.
:::

`core.cli.derive` mendefinisikan pembantu penurunan (`FieldKindHint`,
`flag_from_meta`, `arg_from_meta`, `handler_ref`) yang menargetkan sintaksis
atribut yang didemonstrasikan dalam `core/cli/derive_example.vr`:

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

## Aturan penguraian dan kombinator (`core.cli.parser`) {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>`
mengonsumsi `argv[0]` sebagai nama biner dan mengurai opsi bergaya GNU-getopt:

- Opsi panjang: `--flag value`, `--flag=value` (hanya `=` pertama yang memisahkan nama dan nilai, sehingga `--mode=λ=x` menghasilkan `λ=x` dan `--mode=` menghasilkan `""`), dan `--no-flag` untuk bendera bertanda `.negatable()`.
- Opsi pendek: `-f value`, `-fvalue` (nilai terlampir), dan sakelar terbundel `-abc` (masing-masing beraritas `Exactly(0)`).
- Hubung singkat bawaan: `--help` / `-h` (kecuali `disable_help_flag`) dan `--version` / `-V` (kecuali `disable_version_flag`).
- Sentinel: `--` mengakhiri penguraian opsi (token berikutnya ditangkap di `ParseOutcome`, dapat dibaca melalui `trailing(&self) -> &List<Text>`, bersama `command_path(&self) -> &List<Text>`, `help_requested(&self) -> Bool`, dan `version_requested(&self) -> Bool`), `-` polos diperlakukan sebagai posisional, dan `-1` diperlakukan sebagai posisional bila `allow_negative_numbers` diaktifkan.

### Permukaan kombinator {#combinator-surface}

`Parser<A>` beroperasi pada slice pinjaman `tokens: &[Text]` mulai dari indeks
`at` (`0` untuk `main(args)` atau `1` untuk melewati `argv[0]` dari `env.args()`):

| Varian `ParseStep<A>` | Arti |
| --- | --- |
| `Matched { value, next }` | Berhasil; lanjutkan penguraian pada indeks `next` (yang boleh sama dengan `tokens.len()`) |
| `Mismatch(error)` | Menolak masukan pada `at`; kombinator lain boleh mencoba `at` |
| `Failed(error)` | Galat penguraian berkomitmen (misalnya, bendera panjang yang cocok tetapi kehilangan nilainya atau indeks di luar batas) |

Kombinator bawaan: `arg(ArgSpec) -> ArgParser`, `flag(FlagSpec) -> FlagParser`,
`optional<A, P>(inner: P) -> OptionalParser<A, P>`, dan
`many<A, P>(inner: P) -> ManyParser<A, P>`. Setiap iterasi `many` harus
memajukan `next > cursor`; kecocokan tanpa kemajuan mengembalikan
`ParseStep.Failed`. `ParserTransformer` (`ParserTransformer.new(name)`)
mendefinisikan bentuk deskriptor transformator.

## Protokol argumen bertipe (`core.cli.types`) {#typed-argument-protocols-core-cli-types}

| Protokol / Tipe | Kontrak |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` dan bawaan `fn arg_kind() -> ArgKind`. Implementasi bawaan: `Text`, `Int`, `Float`, `Bool` (`true`/`1`/`yes`/`y`/`on`, `false`/`0`/`no`/`n`/`off`), `Char`, `Maybe<T: FromArg>`, `List<Byte>`. |
| `ValueEnum` | Alfabet string tetap: `variants() -> List<Text>`, `from_variant(s: &Text) -> Result<Self, ParseError>`, `to_variant(&self) -> Text`. |
| `ArgKind` | Enum placeholder dan petunjuk pelengkapan (`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`) dengan `placeholder(&self) -> Text` dan `tag(&self) -> Text`. |

## Model galat dan kode keluar (`core.cli.error`) {#error-model-and-exit-codes-core-cli-error}

`ParseError` (mengimplementasikan `Display` dan `Debug`) membawa `ParseErrorKind`, `field` dan `value` opsional, ringkasan
manusia melalui `message(&self) -> &Text`, petunjuk berurutan
`diagnostics(&self) -> &[ParseDiagnostic]` (`DidYouMean`, `ExpectedOneOf`,
`ValidRange`, `SeeHelp`, `Note`, masing-masing mengimplementasikan `to_text()`),
serta `exit_code(&self) -> ExitCode`. Bendera tidak dikenal dan subperintah
tidak dikenal melampirkan petunjuk maksud-Anda Levenshtein secara otomatis.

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

### `ExitCode` (keselarasan `sysexits.h`) {#exitcode-sysexits-h-alignment}

`ExitCode` (mengimplementasikan `Display` dan `Debug`) memetakan setiap varian ke status keluar POSIX-nya melalui `ExitCode.code(&self) -> Int`.
Pembantu praktis `ExitCode.ok()`, `ExitCode.usage()`, dan `ExitCode.fail()` juga
membangun `Ok`, `Usage`, dan `GenericError`; status sebarang menggunakan
`ExitCode.Custom(n)` atau `core.base.env.exit(n)`.

| Varian | Kode | Arti |
| --- | ---: | --- |
| `Ok` | 0 | Berhasil |
| `GenericError` | 1 | Galat umum |
| `Usage` | 2 | argv buruk atau galat penguraian |
| `DataErr` | 65 | Data masukan tidak valid atau penyempurnaan gagal |
| `NoInput` | 66 | Berkas masukan tidak dapat dibaca |
| `NoUser` | 67 | Penerima tidak dikenal |
| `NoHost` | 68 | Host tidak dikenal |
| `Unavailable` | 69 | Layanan tidak tersedia |
| `Software` | 70 | Galat perangkat lunak internal |
| `OsErr` | 71 | Galat tingkat OS |
| `CantCreate` | 73 | Tidak dapat membuat keluaran |
| `IoErr` | 74 | Kegagalan I/O umum |
| `TempFail` | 75 | Kegagalan sementara (dapat dicoba ulang) |
| `NoPerm` | 77 | Izin ditolak |
| `ConfigErr` | 78 | Galat konfigurasi |
| `SigInt` | 130 | Terinterupsi (`Ctrl-C`) |
| `SigTerm` | 143 | Dihentikan |
| `Custom(Int)` | *n* | Kode keluar kustom |

`ParseErrorKind` menyediakan 13 varian (`UnknownFlag`, `UnknownSubcommand`,
`MissingRequired`, `MissingValue`, `InvalidValue`, `DuplicateFlag`,
`TooFewValues`, `TooManyValues`, `RefinementFailed`, `MutexConflict`,
`RequiresMissing`, `NotATty`, `InternalError`) dengan `to_exit(&self) -> ExitCode`
dan `tag(&self) -> Text`.

## Konteks, bendera persisten, dan hook siklus hidup (`core.cli.context`) {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| Tipe | API | Tujuan |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | Metadata TTY, warna, dan identitas di seluruh aplikasi |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | Potret termaterialisasi dari semua bendera `persistent` yang tertangkap di sepanjang jalur perintah aktif |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | Keputusan kendali hook siklus hidup (`HookAbort` membawa kode keluar) |
| `Hook` | `fn(&CliContext) -> HookOutcome` | Tipe fungsi hook |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | Rantai hook siklus hidup terurut (berhenti pada hasil non-`HookContinue` pertama) |

## Masukan terlacak-taint (`core.cli.tainted`) {#taint-tracked-input-core-cli-tainted}

`Tainted<T>` membungkus masukan CLI tidak tepercaya dengan tag asal-usul
`origin: Text` (`Tainted.new(inner, origin)`, `origin(&self) -> &Text`,
`into_unchecked(self) -> T`). Karena `Tainted<Text>` tidak mengimplementasikan
`core.shell.escape.ShellEscape`, meneruskannya langsung ke `sh#"..."` adalah
galat tipe sampai disanitasi:

| Metode pada `Tainted<Text>` | Tipe kembalian | Perilaku |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | Hanya menerima byte dalam `[A-Za-z0-9._/:=-]` (tanpa metakarakter shell atau spasi putih); mengembalikan `Result.Err` yang menyebut `origin` jika tidak |
| `quote_shell(self)` | `Text` | Membungkus string dalam tanda kutip tunggal POSIX, meloloskan `'` tertanam sebagai `'\''` |
| `sanitize_filename(self)` | `Result<Text, Text>` | Hanya menerima byte dalam `[A-Za-z0-9._/-]`; menolak karakter lain dengan `Result.Err` |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## Resolusi konfigurasi (`core.cli.config`) {#configuration-resolution-core-cli-config}

`core.cli.config` menyelesaikan nilai bendera di seluruh lapisan prioritas
terurut dengan pelacakan asal-usul per kunci:

| Tipe | API / Varian | Tujuan |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | Lapisan resolusi (`EnvSource` menggunakan `FlagSpec.env_fallback` atau menurunkan `<prefix><UPPER_LONG>`) |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | Jalur berkas konfigurasi statis atau dihitung secara malas |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault`; `to_text(&self)` | Tag asal-usul untuk nilai yang terselesaikan |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | Nilai berpasangan dengan sumber pemenangnya |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | Tabel pencarian terselesaikan berkunci `config_path` (atau nama-panjang bendera) |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | Menelusuri sumber sesuai urutan prioritas di sepanjang `outcome.command_path` |

:::note{title="Status FileSource"}
`ConfigSource.FileSource` diterima dalam rantai `ConfigResolver`, tetapi saat ini mengembalikan `Maybe.None` tanpa membaca berkas disk. `CliSource`, `EnvSource`, dan `DefaultSource` menyelesaikan nilai secara langsung.
:::

## Pelengkapan, halaman manual, dan skema JSON {#completions-man-pages-and-json-schema}

### Pelengkapan shell (`core.cli.completion`) {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` memancarkan skrip pelengkapan
untuk enam shell target: `Shell.Bash`, `Shell.Zsh`, `Shell.Fish`,
`Shell.PowerShell`, `Shell.Nushell`, dan `Shell.Elvish` (masing-masing
mendukung `shell.name() -> Text`).

### Halaman manual (`core.cli.manpage`) {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text` memancarkan dokumen
groff/troff dengan bagian `NAME`, `SYNOPSIS`, `DESCRIPTION`, `OPTIONS`,
`COMMANDS`, `EXAMPLES`, `ENVIRONMENT`, `EXIT STATUS`, dan `AUTHOR`. `Section`
mencakup `UserCommands` (1), `SystemCalls` (2), `LibraryCalls` (3),
`SpecialFiles` (4), `FileFormats` (5), `Games` (6), `Misc` (7), dan
`SystemAdmin` (8), dengan `section.number() -> Int`.

### Skema JSON (`core.cli.json_schema`) {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text` menghasilkan JSON berformat rapi yang mencakup `name`,
`about`, `version`, `author`, `long_about`, `aliases`, `args`, `flags` (dengan
aritas, jenis, bendera persistent/counter/repeated/negatable, penyempurnaan, dan
cadangan env), `groups`, `subcommands`, dan `hidden`. `render_compact(&spec) -> Text`
memancarkan objek ringkasan satu baris.

## Frontmatter skrip sebaris (`core.cli.frontmatter`) {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>`
mengekstrak blok metadata setelah shebang `#!` opsional, mendukung blok
`//! ---` ... `//! ---` maupun blok `// /// script` ... `// ///`.

| Tipe | Bidang / Varian | Catatan |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` atau `verum`), `requires_cogs: List<Text>` (`requires-cogs` atau `dependencies`), `extras: Map<Text, Text>`; konstruktor `Frontmatter.empty()` | Subset kunci/nilai datar dan array string (bukan pengurai TOML umum) |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)`; metode `to_text(&self) -> Text` | Mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`; dikembalikan pada penanda hilang, baris cacat, atau kunci duplikat |

## Host REPL interaktif (`core.cli.repl`) {#interactive-repl-host-core-cli-repl}

`core.cli.repl` mengubah `App` apa pun menjadi shell interaktif mode-baris
yang menggunakan ulang `CommandSpec` aplikasi dan registri penangannya:

| Item | Tanda tangan / Varian | Tujuan |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)`, ditambah getter `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | Konfigurasi sesi (bawaan: prompt `"<app_name>> "`, riwayat diaktifkan dengan batas `1000`, `verbose_errors = false`) |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | Buffer riwayat dalam-sesi |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | Klasifikasi baris masukan mentah |
| `classify` | `fn(line: &Text) -> LineAction` | Mengenali `:exit`/`:quit`/`:q`, `:help`/`?`, `:history`/`:h`, atau meneruskan argv bertoken |
| `tokenise` | `fn(line: &Text) -> List<Text>` | Memecah token spasi putih sambil menghormati rentang kutip-ganda `"..."` |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | Membaca baris stdin, mengirim melalui `app.try_run`, dan mengembalikan `ExitCode` penangan terakhir |

## Validasi penyempurnaan (`core.cli.refinement`) {#refinement-validation-core-cli-refinement}

`core.cli.refinement` memasangkan metadata `RefinementHandle` dengan validator
runtime (`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`):

| Item | Tanda tangan | Perilaku |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | Memetakan nama bidang/bendera ke fungsi predikat runtime |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | Mencari `field_name` saat penyempurnaan ada dan memetakan kegagalan ke `ParseError.refinement_failed` (lolos jika tidak ada predikat terdaftar) |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | Memeriksa penguraian bilangan bulat dan selang tertutup `[lo, hi]` |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | Memeriksa penguraian float dan selang tertutup `[lo, hi]` |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | Memeriksa `v.len()` dalam `[min_len, max_len]` |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | Memeriksa keanggotaan persis dalam `values` |

## Verifikasi tata bahasa statis (`verify`, `sat`, `smt_verify`) {#static-grammar-verification-verify-sat-smtverify}

`core.cli` menyediakan dua lapisan verifikasi pohon perintah yang saling
melengkapi yang didukung oleh pemecah SAT DPLL proposisional mandiri. Semua
pemeriksaan mengembalikan `VerificationReport` yang `is_clean(&self) -> Bool`-nya
melaporkan apakah ada temuan `Severity.Error` yang tercatat, dan `to_text(&self) -> Text`-nya
merender jalur seperti `error [tool > stage]: group 'one' references unknown flag '--missing'`.

### Verifikasi struktural (`core.cli.verify`) {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` menelusuri
akar dan seluruh subperintah sesuai urutan deklarasi, memeriksa:

- Tidak ada nama bendera panjang duplikat dalam satu perintah.
- Tidak ada huruf bendera pendek duplikat dalam satu perintah.
- Setiap anggota `ArgGroup` menyebut bendera panjang yang ada.
- Tidak ada bendera wajib yang secara langsung `conflicts_with` bendera wajib lain.

Tipe: `Severity` (`Error`, `Warning`, `Info`), `Finding` (getter `severity(&self) -> &Severity`, `where_(&self) -> &Text`, `message(&self) -> &Text`), `VerificationReport` (`empty()`, `findings(&self) -> &List<Finding>`, `is_clean()`, `to_text()`).

### Pemecah SAT proposisional (`core.cli.sat`) {#propositional-sat-solver-core-cli-sat}

`BoolFormula` memiliki operand-nya (`True`, `False`, `Var(Text)`,
`Not(Heap<BoolFormula>)`, `And(List<BoolFormula>)`, `Or(List<BoolFormula>)`,
`Iff { left, right }`). Evaluator meminjam `&BoolFormula`, sehingga pohon
formula yang sama dapat dikueri berulang kali. Di bawah penugasan parsial,
`evaluate(&formula, &assignment) -> EvalResult` mengembalikan `EvalResult.Unknown`
kapan pun operand yang diperlukan untuk menentukan hasil belum ditugaskan.

| Grup | Fungsi |
| --- | --- |
| Konstruktor | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| Pembantu kardinalitas | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| Pemecahan & inspeksi | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### Koherensi kendala (`core.cli.smt_verify`) {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` mengodekan bendera wajib, kendala `ArgGroup`, implikasi
`requires`, dan eksklusi `conflicts_with` ke dalam formula proposisional lalu
memeriksa varian `Property` terpilih di seluruh pohon perintah:

| Item | Arti |
| --- | --- |
| `Property.CoherentGrammar` | Setidaknya satu pemanggilan valid memenuhi semua kendala bendera dan grup |
| `Property.MutexCoverage` | Setiap grup `GroupKind.Exclusive` melarang pengaktifan pasangan anggotanya secara bersamaan |
| `Property.RequiredReachable` | Setiap bendera wajib dapat bernilai benar dalam setidaknya satu pemanggilan valid |
| `Property.RequiredNoConflict` | Tidak ada rantai transitif `requires` / `conflicts_with` yang membuat bendera wajib tidak dapat dipenuhi bersamaan |
| `all_properties()` | Mengembalikan `List<Property>` berisi keempat properti tersebut |
| `verify_smt(&cmd, &properties)` | Menjalankan pemeriksaan SAT yang diminta di seluruh pohon perintah |
| `verify_smt_all(&cmd)` | Menjalankan keempat properti |
| `verify_full(&cmd, &properties)` | Menggabungkan `verify(&cmd)` struktural diikuti oleh `verify_smt(&cmd, &properties)` |

Di macOS, eksekusi native klien verifikasi yang bersarang dalam dapat
berhenti sebelum mengembalikan laporan; jalankan rangkaian verifikasi pada
interpreter saat memvalidasi pohon bersarang besar.

## Integrasi izin (`core.cli.permissions`) {#permissions-integration-core-cli-permissions}

`core.cli.permissions` mendefinisikan kapabilitas `Permission` berbutir kasar
(`NoPerm`, `FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`,
`NetworkInbound`, `ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`,
masing-masing dengan `.name() -> Text`), wadah `PermissionPolicy`
(`unrestricted()`, `empty()`, `grant(p)`, `allows(&p)`), dan
`check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` mengembalikan `Result.Err(ParseError)` yang menyebut izin
pertama yang hilang; aplikasi yang memetakan penolakan langsung ke kode keluar
proses menggunakan `ExitCode.NoPerm` (`77`). Untuk sandboxing skrip
`--allow=<scope>[=<targets>]` dan `--deny-all` yang ditegakkan CLI, lihat
[Izin mode skrip](/id/docs/getting-started/script-mode).

## Registri plugin dan subperintah eksternal (`core.cli.plugin`) {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` menyediakan dua mekanisme eksplisit:

- **Manifes plugin dalam-proses:** `PluginManifest.new(name, version)` menyimpan metadata plugin dan subperintah `CommandSpec` kontribusinya; `PluginRegistry.new()`, `.install(manifest)`, `.count()`, dan `.attach_to(&mut root_spec)` menggabungkan subperintah tersebut ke dalam spesifikasi akar. Tidak ada `discover()` otomatis pada cog atau sistem berkas.
- **Pencarian jalur subperintah eksternal:** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` memecah `$PATH` (pada `:` di Unix, `;` di Windows) dan memformat `<dir>/<app_name>-<subcmd>`. Saat ini fungsi ini mengembalikan jalur kandidat tak kosong pertama yang disusun dari `$PATH` tanpa memeriksa keberadaan berkas atau izin eksekusi pada disk — pemanggil harus memverifikasi jalur yang dikembalikan dengan `core.io.fs` sebelum melakukan spawn.

## Pembantu pengujian (`core.cli.testing`) {#testing-helpers-core-cli-testing}

`core.cli.testing` menyediakan penguraian argv dalam-proses, fuzzing, dan
perbandingan cuplikan (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`,
`snapshot_text`, `SimResult`, `ArgvFuzzCallback`):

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

Gunakan `snapshot_help(&spec, &expected)` atau
`snapshot_text(&actual, &expected, &label)` untuk membandingkan keluaran
bantuan, pelengkapan, atau halaman manual yang dirender terhadap string yang
diharapkan.

## Status {#status}

| Submodul | Status | Rangkaian kesesuaian |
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
| `core.cli.runtime` (termasuk `prelude`, `example`) | **partial** | [core-tests/cli/runtime](https://github.com/verum-lang/verum/tree/main/core-tests/cli/runtime) |
| `core.cli.tainted` | **partial** | [core-tests/cli/tainted](https://github.com/verum-lang/verum/tree/main/core-tests/cli/tainted) |
| `core.cli.refinement` | **partial** | [core-tests/cli/refinement](https://github.com/verum-lang/verum/tree/main/core-tests/cli/refinement) |
| `core.cli.verify` | **partial** | [core-tests/cli/verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/verify) |
| `core.cli.json_schema` | **partial** | [core-tests/cli/json_schema](https://github.com/verum-lang/verum/tree/main/core-tests/cli/json_schema) |
| `core.cli.types` | **partial** | [core-tests/cli/types](https://github.com/verum-lang/verum/tree/main/core-tests/cli/types) |
| `core.cli.testing` | **partial** | [core-tests/cli/testing](https://github.com/verum-lang/verum/tree/main/core-tests/cli/testing) |

## Lihat juga {#see-also}

- [Mode skrip](/id/docs/getting-started/script-mode) — skrip berkas tunggal ramah-shebang dengan izin frontmatter.
- [`core.shell`](/id/docs/stdlib/shell) — pembuatan skrip shell bertipe, alur perintah, dan pembantu `core.shell.script`.
- [`core.term`](/id/docs/stdlib/term) — penataan gaya terminal, dasar bagi keluaran adaptif `core.cli.help`.
- [Buku resep: membangun alat CLI](/id/docs/cookbook/cli-tool) — contoh lengkap ujung-ke-ujung.
