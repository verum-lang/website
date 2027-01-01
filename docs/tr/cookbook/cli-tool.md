---
title: "CLI aracı oluşturma"
description: "Argümanlar, core.cli ile alt komutlar, yapılandırma dosyaları, hata zincirleri, çıkış kodları ve dönen göstergeler."
locale: "tr"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/tr/docs/cookbook/cli-tool"
---

# CLI aracı oluşturma {#building-a-cli-tool}

Verum hem küçük betikler için düşük düzeyli süreç ilkelleri
(`core.base.env`, `core.io.stdio`) hem de alt komutlar, kalıcı bayraklar,
ortam değişkeni yedekleri, otomatik oluşturulan yardım metinleri ve
`sysexits.h` uyumlu çıkış kodları sunan yapılandırılmış bir CLI çerçevesi
(`core.cli`) sağlar.

### En basit hali (doğrudan `env.args`) {#minimal-direct-env-args}

:::note{title="env için açık bir mount gerekir"}
`core.base.env`, `args() -> List<Text>` işlevini bildirir ve üç yazımın
üçü de çalışır:

| `mount` | çağrı yeri |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(gerekmez)* | `core.base.env.args()` |

`core.base.env` bağlanmadan yalın bir `env`, `core.meta.contexts` modülündeki
prelude meta yardımcısı `fn env(key: Text) -> Maybe<Text>` işlevine
çözümlenir ve bilinmeyen tanımlayıcı hatası yerine `fn(Text) -> Maybe<Text>`
üzerinde metot bulunamadı tür hatası üretir.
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

### `core.cli` ile yapılandırılmış CLI {#structured-cli-with-core-cli}

Alt komutlar, bayraklar, ortam değişkeni yedekleri, kullanım örnekleri ve
`--help` / `--version` çıktısı gerektiren araçlar için `core.cli` kullanın:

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

`parse_argv`; bayrakları, argümanları, ortam değişkeni yedeklerini ve alt
komutları `CommandSpec`'e göre doğrular ve herhangi bir işleve doğrudan
dağıtabileceğiniz bir `ParseOutcome` döndürür.
`App.from_spec(spec).try_run(argv)`, süreci sonlandırmadan `--help`,
`--version` ve yapılandırılmış ayrıştırma tanılarını işler (`App.run_or_exit()`
ise bağımsız ikili dosyalarda elde edilen `ExitCode` ile çıkar; kullanıcı
tanımlı işlev işaretçilerini `App.register` yöntemine geçirmek şu anda
modüller arası eşzamanlı çağrılabilir (sync-callable) sınır denetimine
takıldığından, uygulama kodunda doğrudan `ParseOutcome` üzerinden dağıtım
yapın).

### Elle yazılmış alt komut ayrıştırma {#hand-rolled-subcommand-parsing}

Çerçeve yükü olmadan çalışmak istediğinizde `env.args()` değerini doğrudan
bir toplam türüne (sum type) ayrıştırın:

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

`List<T>.get(index)` işlevinin değer olarak `Maybe<T>` döndürdüğünü ve
`Text.strip_prefix(&prefix)` işlevinin elle bayt dilimlemeye gerek kalmadan
`Maybe<Text>` döndürdüğünü unutmayın (açık sınırlarınız olduğunda
`Text.slice(start, end)` de kullanılabilir).

### Yapılandırma dosyalarını okuma {#reading-config-files}

`core.configuration.toml` bir TOML ayrıştırıcısı (`parse` ve `parse_table`),
`core.encoding.json` ise JSON yapılandırmaları için `parse_strict` sunar:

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

Notlar:

- Verum, bir biçim makrosu yerine `f"..."` dize enterpolasyonunu kullanır.
- `Maybe<T>`, hemen hesaplanan varsayılanlar için `.unwrap_or(default)` ve
  tembel varsayılanlar için `.unwrap_or_else(|| ...)` ile birlikte `match`
  yapısını da destekler.
- `StreamError` (`IoError`), türünü `.kind()` yöntemiyle sunar.
  `core.base.result.Error` döndürürken `IoError` ve `TomlError` türlerini
  `.map_err(...)` ile açıkça dönüştürün.

### Renkli hata çıktısı ve hata zincirleri {#coloured-error-output-and-error-chains}

:::caution{title="Style ANSI dizelerini doğrudan işlemez"}
`core.term.style.Style`, terminal hücre arabelleği
(`core.term.render.buffer.set_style`) için öznitelikleri tanımlar. Bir `Text`
değerini ANSI kaçış kodlarıyla sarmalamak için bir yöntem sunmaz. Standart
hata akışına (stderr) doğrudan renk yazmak, kaçış dizilerini kendiniz
yaymak anlamına gelir.
:::

`ErrorSource` uygulayan herhangi bir hata üzerindeki nedensel zincirleri
`core.base.error.ErrorChain` ile dolaşın (veya tüm zinciri tek çağrıda
`format_error_chain(e)` ile biçimlendirin):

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

### Çıkış kodları {#exit-codes}

Alan hata varyantlarını temiz biçimde `core.cli.error.ExitCode` değerine
eşleyin (`sysexits.h` uyumlu değerler `.code()` ile `Int` türüne dönüştürülür):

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

### İlerleme çubukları ve dönen göstergeler {#progress-bars-spinners}

CLI ilerleme çubukları ve dönen göstergeler `core.shell.progress`
modülünde yer alır (`Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop`).
Her ikisi de stdout bir TTY olmadığında temiz biçimde uyum sağlar:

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

`Spinner.start(label)` geçerli eşzamansız çalışma zamanında bir animasyon
görevi başlatır; `spin.stop(message)` görevi iptal eder ve animasyon
sonlandığında satırı temizleyip son iletiyi yazdıran bir `SpinnerStop`
future'ı döndürür. (Tam ekran TUI'ler için `core.term.widget.Spinner`, bir
`Buffer` içine işlenen bir `StatefulWidget` bileşenidir.)

### Ayrıca bkz. {#see-also}

- **[cli](/tr/docs/stdlib/cli)** — `AppBuilder`, `FlagBuilder`,
  `ArgBuilder`, `ExitCode` ve yardım işleme.
- **[configuration](/tr/docs/stdlib/configuration)** — `core.configuration.toml`
  ve biçimden bağımsız yapılandırma yükleme.
- **[shell](/tr/docs/stdlib/shell)** — `Progress`, `Spinner` ve kabuk
  komutu yürütme.
- **[base → env](/tr/docs/stdlib/base)** — CLI argümanları, ortam değişkenleri,
  çıkış kodları.
- **[io → process](/tr/docs/stdlib/io)** — harici komutları çalıştırma.
- **[term](/tr/docs/stdlib/term)** — tam TUI pencere öğeleri ve stiller.
