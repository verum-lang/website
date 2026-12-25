---
title: Membangun alat CLI
description: Argumen, subperintah, konfigurasi, pelaporan galat.
locale: "id"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "e3b98b77082b299c"
slug: "/id/docs/cookbook/cli-tool"
---

# Membangun alat CLI {#building-a-cli-tool}

### Minimal {#minimal}

:::note{title="`env` memerlukan `mount`-nya, dan kegagalannya menyebut hal lain"}

`core.base.env` mendeklarasikan `args() -> List<Text>`, dan ketiga
penulisannya dapat dikompilasi saat ini:

| `mount` | lokasi pemanggilan |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(tidak perlu)* | `core.base.env.args()` |

Jika Anda menghilangkan mount tersebut, `env` saja **tidak** gagal sebagai nama yang tidak dikenal.
Ia teresolusi ke `fn env(key: Text) -> Maybe<Text>` milik `core/meta/contexts.vr`,
yang dibuat terlihat oleh prelude, sehingga galatnya adalah
`no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` —
galat tipe mengenai `env` yang berbeda sama sekali. Versi terdahulu dari
catatan ini membacanya sebagai resolusi nama yang rusak untuk modul tersebut. Bukan
demikian; mount-nya saja yang hilang.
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

### Dengan subperintah {#with-subcommands}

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

### Membaca berkas konfigurasi {#reading-config-files}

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

Catatan:

- Verum tidak memiliki makro `format!` — interpolasi string menggunakan
  literal `f"..."`.
- `Maybe<T>` (padanan `Option`) didekonstruksi melalui `match`,
  bukan `.unwrap_or_else(closure)` bergaya Rust. Gunakan `.unwrap_or(default)`
  untuk nilai bawaan yang dievaluasi secara eager.

### Keluaran galat berwarna {#coloured-error-output}

:::caution{title="`Style` tidak merender dirinya sendiri"}
`Style` mendeskripsikan himpunan atribut untuk PERENDER terminal
(`core.term.render.buffer.set_style` melukiskannya ke dalam penyangga sel). Ia
tidak memiliki `paint`, tidak memiliki `to_ansi`, dan tidak ada yang mengubah `Style` ditambah
`Text` menjadi string terbungkus-escape — telah diperiksa terhadap 25 metodenya.

Menulis warna langsung ke aliran berarti memancarkan kode escape sendiri,
seperti yang dilakukan `core/cli/help.vr`.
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

### Kode keluar {#exit-codes}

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

### Bilah progres & pemintal {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new(SpinnerFrames.dots());
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### Lihat juga {#see-also}

- **[base → env](/id/docs/stdlib/base)** — argumen CLI, variabel lingkungan, jalur.
- **[io → process](/id/docs/stdlib/io)** — menjalankan perintah eksternal.
- **[term](/id/docs/stdlib/term)** — warna, pemintal, TUI lengkap.
