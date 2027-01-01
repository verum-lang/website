---
title: Membangun alat CLI
description: Argumen, subperintah dengan core.cli, berkas konfigurasi, rantai galat, kode keluar, dan spinner.
locale: "id"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/id/docs/cookbook/cli-tool"
---

# Membangun alat CLI {#building-a-cli-tool}

Verum menyediakan primitif proses tingkat rendah (`core.base.env`,
`core.io.stdio`) untuk skrip kecil serta kerangka kerja CLI terstruktur
(`core.cli`) dengan subperintah, bendera persisten, cadangan lingkungan,
bantuan yang dibuat otomatis, dan kode keluar yang selaras dengan `sysexits.h`.

### Minimal (`env.args` langsung) {#minimal-direct-env-args}

:::note{title="env memerlukan mount eksplisit"}
`core.base.env` mendeklarasikan `args() -> List<Text>`, dan ketiga ejaan
berikut dapat digunakan:

| `mount` | lokasi pemanggilan |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(tidak perlu)* | `core.base.env.args()` |

Tanpa me-mount `core.base.env`, `env` saja akan teresolusi ke pembantu meta
prelude `fn env(key: Text) -> Maybe<Text>` dari `core.meta.contexts`, yang
menghasilkan galat tipe method-not-found pada `fn(Text) -> Maybe<Text>`
alih-alih galat unknown-identifier.
:::

```verum
mount core.base.env;

fn main() {
    let argv = env.args();
    match argv.get(1) {
        Maybe.Some(first) => {
            if first == "--help" || first == "-h" {
                print_help();
            } else {
                greet(&first);
            }
        }
        Maybe.None => print_help(),
    }
}

fn greet(name: &Text) {
    print(f"Hello, {name}!");
}

fn print_help() {
    print("usage: greet <name>");
}
```

### CLI terstruktur dengan `core.cli` {#structured-cli-with-core-cli}

Untuk alat yang memiliki subperintah, bendera, cadangan variabel lingkungan,
contoh penggunaan, dan perenderan `--help` / `--version`, gunakan `core.cli`:

```verum
mount core.cli.prelude.*;
mount core.cli.parser.{ParseOutcome, parse_argv};
mount core.io.stdio;

fn build_spec() -> CommandSpec {
    let verbose = FlagBuilder.switch("verbose", "Enable verbose output")
        .short('v')
        .persistent()
        .build();

    let build_cmd = AppBuilder.new("build", "Build the project")
        .arg(ArgBuilder.new("target", "Build target name").build())
        .flag(FlagBuilder.switch("release", "Build with optimisations").build())
        .build();

    let test_cmd = AppBuilder.new("test", "Run tests")
        .flag(
            FlagBuilder.value("filter", "Only run matching tests")
                .env("MYTOOL_TEST_FILTER")
                .build(),
        )
        .build();

    AppBuilder.new("mytool", "Project automation CLI")
        .version("1.0.0")
        .flag(verbose)
        .subcommand(build_cmd)
        .subcommand(test_cmd)
        .require_subcommand()
        .build()
}

fn dispatch(outcome: &ParseOutcome) -> ExitCode {
    let path = outcome.command_path();
    let sub = if path.len() >= 2 { path[1].clone() } else { "".clone() };
    if sub == "build" {
        let args = outcome.args();
        let target = if args.len() > 0 && args[0].values().len() > 0 {
            args[0].values()[0].clone()
        } else {
            "default".clone()
        };
        stdio.println(&f"Built {target}");
        return ExitCode.ok();
    }
    if sub == "test" {
        stdio.println(&"Running tests");
        return ExitCode.ok();
    }
    ExitCode.usage()
}

fn main() {
    let spec = build_spec();

    // Parse argv and dispatch directly on the matched subcommand.
    let argv: List<Text> = ["mytool", "-v", "build", "app", "--release"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let code = dispatch(&outcome);
    assert_eq(code.code(), 0);

    // `App.try_run` handles `--help` and `--version` without exiting the process.
    let ver_argv: List<Text> = ["mytool", "--version"];
    let ver_code = App.from_spec(spec).try_run(ver_argv).unwrap();
    assert_eq(ver_code.code(), 0);
}
```

`parse_argv` memvalidasi bendera, argumen, cadangan variabel lingkungan, dan
subperintah terhadap `CommandSpec`, lalu mengembalikan `ParseOutcome` yang
dapat Anda salurkan langsung ke fungsi mana pun.
`App.from_spec(spec).try_run(argv)` menangani `--help`, `--version`, dan
diagnostik penguraian terstruktur tanpa keluar dari proses (sedangkan
`App.run_or_exit()` keluar dengan `ExitCode` yang dihasilkan pada biner
mandiri; meneruskan pointer fungsi yang didefinisikan pengguna ke
`App.register` saat ini terkena pemeriksaan batas pemanggilan sinkron
(sync-callable) lintas modul, sehingga lakukan penyaluran langsung pada
`ParseOutcome` di kode aplikasi).

### Penguraian subperintah secara manual {#hand-rolled-subcommand-parsing}

Ketika Anda menginginkan nol beban kerangka kerja, urai `env.args()` langsung
ke dalam tipe jumlah (*sum type*):

```verum
mount core.base.env;
mount core.base.result.Error;
mount core.io.stdio.{eprintln};

type Command is
    | Build { release: Bool, target: Maybe<Text> }
    | Test  { filter: Maybe<Text> }
    | Version;

fn parse_args(args: &List<Text>) -> Result<Command, Error> {
    match args.get(1) {
        Maybe.Some(cmd) if cmd == "build" => {
            let mut release = false;
            let mut target: Maybe<Text> = Maybe.None;
            for a in args.iter().skip(2) {
                if a == "--release" {
                    release = true;
                } else if let Maybe.Some(val) = a.strip_prefix(&"--target=") {
                    target = Maybe.Some(val);
                } else {
                    return Result.Err(Error.new(f"unknown flag: {a}"));
                }
            }
            Result.Ok(Command.Build { release, target })
        }
        Maybe.Some(cmd) if cmd == "test" => {
            let filter = args.get(2);
            Result.Ok(Command.Test { filter })
        }
        Maybe.Some(cmd) if cmd == "version" => Result.Ok(Command.Version),
        Maybe.Some(c) => Result.Err(Error.new(f"unknown command: {c}")),
        Maybe.None    => Result.Err(Error.new("no command given")),
    }
}

fn dispatch(cmd: Command) -> Result<(), Error> {
    match cmd {
        Command.Build { release, target } => {
            let name = target.unwrap_or("default");
            print(f"build {name} (release={release})");
            Result.Ok(())
        }
        Command.Test { filter } => {
            let pat = filter.unwrap_or("all");
            print(f"test {pat}");
            Result.Ok(())
        }
        Command.Version => {
            print("1.0.0");
            Result.Ok(())
        }
    }
}

fn main() {
    let outcome = match parse_args(&env.args()) {
        Result.Ok(cmd) => dispatch(cmd),
        Result.Err(e) => Result.Err(e),
    };
    match outcome {
        Result.Ok(()) => (),
        Result.Err(e) => {
            eprintln(&f"error: {e}");
            env.exit(1);
        }
    }
}
```

Perhatikan bahwa `List<T>.get(index)` mengembalikan `Maybe<T>` berdasarkan nilai,
dan `Text.strip_prefix(&prefix)` mengembalikan `Maybe<Text>` tanpa pengirisan
byte manual (`Text.slice(start, end)` juga tersedia ketika Anda memiliki batas
eksplisit).

### Membaca berkas konfigurasi {#reading-config-files}

`core.configuration.toml` menyediakan pengurai TOML (`parse` dan `parse_table`),
dan `core.encoding.json` menyediakan `parse_strict` untuk konfigurasi JSON:

```verum
mount core.base.env;
mount core.base.result.Error;
mount core.configuration.toml;
mount core.io.fs;
mount core.io.path.Path;
mount core.io.protocols.IoErrorKind;

type AppConfig is {
    color: Bool,
    jobs:  Int,
};

implement AppConfig {
    fn defaults() -> AppConfig {
        AppConfig { color: true, jobs: 4 }
    }
}

fn decode_app_config(table: &Map<Text, toml.TomlValue>) -> Result<AppConfig, Error> {
    let mut cfg = AppConfig.defaults();
    if let Maybe.Some(toml.TomlValue.TomlBool(b)) = table.get("color") {
        cfg.color = b;
    }
    if let Maybe.Some(toml.TomlValue.TomlInt(n)) = table.get("jobs") {
        cfg.jobs = n;
    }
    Result.Ok(cfg)
}

fn load_config() -> Result<AppConfig, Error> {
    let home = env.home_dir().unwrap_or(".");
    let path = env.var_opt(&"MYTOOL_CONFIG")
        .unwrap_or_else(|| f"{home}/.mytool/config.toml");

    match fs.read_to_string(&Path.new(&path)) {
        Result.Ok(text) => {
            let table = toml.parse_table(&text)
                .map_err(|e| Error.new(f"invalid config at {path}: {e}"))?;
            decode_app_config(&table)
        }
        Result.Err(e) if e.kind() == IoErrorKind.NotFound => Result.Ok(AppConfig.defaults()),
        Result.Err(e) => Result.Err(Error.new(f"cannot read {path}: {e}")),
    }
}
```

Catatan:

- Verum menggunakan interpolasi string `f"..."` alih-alih makro pemformatan.
- `Maybe<T>` mendukung baik `.unwrap_or(default)` untuk nilai bawaan langsung
  maupun `.unwrap_or_else(|| ...)` untuk nilai bawaan malas, serta `match`.
- `StreamError` (`IoError`) memaparkan jenisnya melalui metode `.kind()`.
  Konversi `IoError` dan `TomlError` secara eksplisit dengan `.map_err(...)`
  ketika mengembalikan `core.base.result.Error`.

### Keluaran galat berwarna dan rantai galat {#coloured-error-output-and-error-chains}

:::caution{title="Style tidak merender string ANSI secara langsung"}
`core.term.style.Style` mendeskripsikan atribut untuk buffer sel terminal
(`core.term.render.buffer.set_style`). Tipe ini tidak memaparkan metode
untuk membungkus `Text` dalam urutan escape ANSI. Menulis warna langsung ke
stderr berarti memancarkan urutan escape tersebut secara langsung.
:::

Telusuri rantai kausal pada galat apa pun yang mengimplementasikan `ErrorSource`
dengan `core.base.error.ErrorChain` (atau format seluruh rantai dalam satu
pemanggilan dengan `format_error_chain(e)`):

```verum
mount core.base.error.ErrorChain;
mount core.base.protocols.ErrorSource;
mount core.io.stdio.{eprint, eprintln};

const RED_BOLD: Text = "\x1b[1;31m";
const RESET:    Text = "\x1b[0m";

fn report_error(e: &dyn ErrorSource) {
    let mut chain = ErrorChain.new(e);
    if let Maybe.Some(top) = chain.next() {
        eprint(&f"{RED_BOLD}error: {RESET}");
        eprintln(&top);
    }
    for cause in chain {
        eprintln(&f"  caused by: {cause}");
    }
}
```

### Kode keluar {#exit-codes}

Petakan varian galat domain dengan rapi ke `core.cli.error.ExitCode`
(nilai yang selaras dengan `sysexits.h` yang dikonversi menjadi `Int` melalui
`.code()`):

```verum
mount core.base.env;
mount core.base.result.Error;
mount core.cli.error.ExitCode;
mount core.io.stdio.eprintln;

type AppError is
    | Usage(Text)
    | Config(Text)
    | Runtime(Error);

fn run() -> Result<(), AppError> {
    Result.Ok(())
}

fn main() {
    match run() {
        Result.Ok(()) => env.exit_success(),
        Result.Err(AppError.Usage(msg)) => {
            eprintln(&f"usage error: {msg}");
            env.exit(ExitCode.Usage.code());      // 2
        }
        Result.Err(AppError.Config(msg)) => {
            eprintln(&f"config error: {msg}");
            env.exit(ExitCode.ConfigErr.code());  // 78 (EX_CONFIG)
        }
        Result.Err(AppError.Runtime(e)) => {
            eprintln(&f"runtime error: {e}");
            env.exit(ExitCode.GenericError.code()); // 1
        }
    }
}
```

### Bilah kemajuan & spinner {#progress-bars-spinners}

Bilah kemajuan (*progress bar*) dan *spinner* CLI berada di `core.shell.progress`
(`Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop`). Keduanya terdegradasi
dengan rapi ketika stdout bukan TTY:

```verum
mount core.shell.progress.{Progress, ProgressStyle, Spinner};
mount core.time.Instant;

async fn run_with_spinner() {
    let started = Instant.now();
    let spin = Spinner.start("loading index");
    let _result = heavy_compute().await;
    spin.stop(f"done in {started.elapsed().as_millis()}ms").await;
}

fn run_with_progress(items: &List<Item>) {
    let mut bar = Progress.new("uploading", items.len())
        .with_style(ProgressStyle.Bar2);
    for item in items {
        upload(item);
        bar.advance();
    }
    bar.done("upload complete");
}
```

`Spinner.start(label)` meluncurkan tugas animasi pada runtime asinkron saat ini;
`spin.stop(message)` membatalkannya dan mengembalikan future `SpinnerStop` yang
membersihkan baris serta mencetak pesan akhir setelah animasi berhenti. (Untuk
TUI layar penuh, `core.term.widget.Spinner` adalah `StatefulWidget` yang
dirender ke dalam `Buffer`.)

### Lihat juga {#see-also}

- **[cli](/id/docs/stdlib/cli)** — `AppBuilder`, `FlagBuilder`,
  `ArgBuilder`, `ExitCode`, dan perenderan bantuan.
- **[configuration](/id/docs/stdlib/configuration)** — `core.configuration.toml`
  dan pemuatan konfigurasi yang independen terhadap format.
- **[shell](/id/docs/stdlib/shell)** — `Progress`, `Spinner`, dan eksekusi
  perintah shell.
- **[base → env](/id/docs/stdlib/base)** — argumen CLI, variabel lingkungan, kode keluar.
- **[io → process](/id/docs/stdlib/io)** — menjalankan perintah eksternal.
- **[term](/id/docs/stdlib/term)** — widget dan gaya TUI lengkap.
