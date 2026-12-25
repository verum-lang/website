---
title: "CLI aracı oluşturma"
description: "Argümanlar, alt komutlar, yapılandırma, hata raporlama."
locale: "tr"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "e3b98b77082b299c"
slug: "/tr/docs/cookbook/cli-tool"
---

# CLI aracı oluşturma {#building-a-cli-tool}

### En basit hali {#minimal}

:::note{title="`env` için `mount` gerekir ve hata başka bir şeyi adlandırır"}

`core.base.env`, `args() -> List<Text>` işlevini bildirir ve bugün üç yazımın
üçü de derlenir:

| `mount` | çağrı yeri |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(gerekmez)* | `core.base.env.args()` |

`mount` ifadesini atlarsanız yalın `env` bilinmeyen bir ad olarak **başarısız
olmaz**. Prelude tarafından görünür kılınan `core/meta/contexts.vr` içindeki
`fn env(key: Text) -> Maybe<Text>` işlevine çözümlenir; bu nedenle hata
`no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` olur —
tamamen başka bir `env` ile ilgili bir tür hatası. Bu notun daha önceki bir
sürümü bunu modül için ad çözümlemesinin bozuk olduğu şeklinde yorumlamıştı.
Öyle değildir; eksik olan `mount` ifadesiydi.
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

### Alt komutlarla {#with-subcommands}

```verum
mount core.base.env;

type Command is
    | Build { release: Bool, target: Maybe<Text> }
    | Test  { filter: Maybe<Text> }
    | Version;

fn parse_args(args: &List<Text>) -> Result<Command, Error> {
    match args.get(1).map(|s| s.as_str()) {
        Maybe.Some("build") => {
            let mut release = false;
            let mut target = Maybe.None;
            for a in args.iter().skip(2) {
                match a.as_str() {
                    "--release"              => release = true,
                    s if s.starts_with("--target=")
                        => target = Maybe.Some(s[9..].to_string()),
                    _ => return Result.Err(Error.new(&f"unknown flag {a}")),
                }
            }
            Result.Ok(Command.Build { release, target })
        }
        Maybe.Some("test") => {
            let filter = args.get(2).cloned();
            Result.Ok(Command.Test { filter })
        }
        Maybe.Some("version") => Result.Ok(Command.Version),
        Maybe.Some(c) => Result.Err(Error.new(&f"unknown command: {c}")),
        Maybe.None    => Result.Err(Error.new(&"no command given")),
    }
}

fn main() {
    match parse_args(&env.args()).and_then(dispatch) {
        Result.Ok(()) => (),
        Result.Err(e) => { eprintln(&f"error: {e}"); env.exit(1); }
    }
}
```

### Yapılandırma dosyalarını okuma {#reading-config-files}

```verum
fn load_config() -> Result<Config, Error> {
    let home = env.home_dir().unwrap_or(Text.from("."));
    let path = match env.var_opt(&Text.from("MYTOOL_CONFIG")) {
        Some(p) => p,
        None    => f"{home}/.mytool/config.toml",
    };

    match fs.read_to_string(&Path.from(&path)) {
        Result.Ok(text) => toml_parse(&text).map_err(Error.from),
        Result.Err(e) if e.kind == IoErrorKind.NotFound => Result.Ok(Config.default()),
        Result.Err(e) => Result.Err(Error.from(e)),
    }
}
```

Notlar:

- Verum'da `format!` makrosu yoktur — dize enterpolasyonu `f"..."` sabitini
  kullanır.
- `Maybe<T>` (`Option` eşdeğeri), Rust tarzı `.unwrap_or_else(closure)` yerine
  `match` aracılığıyla ayrıştırılır. Hemen hesaplanan (eager) bir varsayılan
  değer için `.unwrap_or(default)` kullanın.

### Renkli hata çıktısı {#coloured-error-output}

:::caution{title="`Style` kendi kendini işlemez (render etmez)"}
`Style`, terminal İŞLEYİCİSİ (RENDERER) için bir öznitelik kümesini tanımlar
(`core.term.render.buffer.set_style` bunu bir hücre arabelleğine boyar).
`paint` yok, `to_ansi` yok ve bir `Style` ile `Text`'i kaçış dizisiyle
sarmalanmış bir dizeye dönüştüren hiçbir şeyi yoktur — 25 yöntemine karşı
kontrol edilmiştir.

Bir akışa doğrudan renk yazmak, kaçış dizisini kendiniz yaymak anlamına gelir;
`core/cli/help.vr` dosyasının yaptığı da budur.
:::

```verum
const RED_BOLD: Text = "\x1b[1;31m";
const RESET:    Text = "\x1b[0m";

fn report_error(e: &Error) {
    eprint(&f"{RED_BOLD}error: {RESET}");
    eprintln(&e.to_string());
    for src in e.chain().skip(1) {
        eprintln(&f"  caused by: {src}");
    }
}
```

### Çıkış kodları {#exit-codes}

```verum
fn main() {
    match run() {
        Result.Ok(())                                  => env.exit_success(),
        Result.Err(e) if e.is_user_error()             => { report_error(&e); env.exit(1); }
        Result.Err(e) if e.is_config_error()           => { report_error(&e); env.exit(78); }  // sysexits EX_CONFIG
        Result.Err(e)                                  => { report_error(&e); env.exit(1); }
    }
}
```

### İlerleme çubukları ve dönen göstergeler {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new(SpinnerFrames.dots());
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### Ayrıca bakınız {#see-also}

- **[base → env](/tr/docs/stdlib/base)** — CLI argümanları, ortam değişkenleri, yollar.
- **[io → process](/tr/docs/stdlib/io)** — harici komutları çalıştırma.
- **[term](/tr/docs/stdlib/term)** — renkler, dönen göstergeler, tam TUI.
