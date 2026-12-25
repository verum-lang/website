---
sidebar_position: 30
title: "core.cli — kerangka kerja CLI deklaratif"
description: "Bangun alat baris perintah ala Verum: protokol argumen bertipe (FromArg / ValueEnum), pembangun AppBuilder.new yang fasih, pengurai berbasis kombinator, diagnostik maksud-Anda, kode keluar selaras sysexits, dan sintaks deklaratif @command."
status: regression-only
slug: "/id/docs/stdlib/cli"
locale: "id"
canonicalId: "stdlib/cli"
canonicalSha256: "73af86bb4a117376"
---

# `core.cli` — kerangka kerja CLI deklaratif {#core-cli-declarative-cli-framework}

`core.cli` adalah perkakas kelas satu Verum untuk membangun alat
baris perintah. Modul ini memperlakukan CLI sebagai permukaan bertipe — setiap bendera, argumen,
dan subperintah adalah spesifikasi deklaratif yang diuraikan runtime menjadi
nilai terurai dengan diagnostik terstruktur — dan meninggalkan penguraian `args.next()`
ad-hoc ala Rust di pojok uji-kompilator tempat ia
berada.

> **Titik masuk satu baris.** `mount core.cli.*;` mengimpor segala hal
> yang dibutuhkan skrip: tipe, pembangun, runtime, model galat, perender
> bantuan. Tanpa cog kedua, tanpa tarian makro prosedural.

## 1. Model mental {#1-the-mental-model}

Sebuah program CLI adalah pohon perintah. Setiap perintah membawa:

- **Bendera** — opsi panjang (`--verbose`) dan / atau pendek (`-v`)
  yang dapat menerima nilai (`--output FILE`).
- **Argumen posisional** — wajib atau opsional, dengan **aritas**
  opsional (tunggal, berulang, semua-sisanya).
- **Subperintah** — perintah anak yang dimasuki pengurai secara rekursif.
- **Penangan (handler)** — fungsi Verum yang menerima rekaman argumen
  terurai dan sebuah konteks, lalu mengembalikan `ExitCode`.

Segala hal lainnya (teks bantuan, pelengkapan otomatis, halaman manual,
deskripsi skema JSON, mode dry-run) diturunkan dari spesifikasi ini oleh
runtime.

### Membaca argumen di `main` {#read-arguments-in-main}

Di penafsir dan berkas eksekusi macOS asli, `fn main()` dapat membaca
`core.base.env.args()`. Elemen pertamanya adalah nama program.

Pada keduanya, `fn main(args: List<Text>) -> Int` menerima daftar milik
sendiri berisi argumen pengguna secara berurutan. Argumen pengguna pertama adalah `args[0]`. Tidak meneruskan
argumen menghasilkan daftar kosong. String kosong tetap dihitung sebagai satu
argumen. Bilangan bulat yang dikembalikan menetapkan kode keluar.

Berkas eksekusi macOS asli menolak UTF-8 tidak valid sebelum memanggil titik masuk
ini. Build Windows asli menolak tanda tangan ini karena kode
permulaan tidak dapat memasok daftar argumen. Gunakan `fn main()` untuk target tersebut.

### Memverifikasi pohon perintah {#verify-a-command-tree}

`core.cli.verify.verify(&command)` memeriksa akar dan setiap subperintah dalam
urutan deklarasi. `VerificationReport.is_clean()` melaporkan apakah ditemukan
galat. `to_text()` menyertakan jalur perintah lengkap, seperti
`error [tool > stage]: group 'one' references unknown flag '--missing'`.

`core.cli.smt_verify.verify_smt(&command, &properties)` mengunjungi pohon
yang sama. `Property.RequiredReachable` memeriksa apakah setiap bendera wajib dapat
berpartisipasi dalam pemanggilan yang valid.

Diagnostik untuk bendera panjang duplikat menyertakan jalur perintah dan nama
bendera yang berulang. Di macOS, eksekusi asli dari klien verifikasi
bersarang dapat berhenti sebelum mengembalikan laporan.

### Mengkueri kendala Boolean {#query-a-boolean-constraint}

`BoolFormula` memiliki operannya sendiri. Gunakan `iff` untuk ekuivalensi dan
`imply_` untuk implikasi. Evaluator meminjam formula, sehingga Anda dapat
mengajukan beberapa pertanyaan tentang pohon yang sama. Di bawah penugasan parsial,
`evaluate` mengembalikan `EvalResult.Unknown` ketika salah satu sisi
ekuivalensi masih belum ditentukan.

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` mengembalikan penugasan yang memenuhi jika ada.
`is_valid(&formula)` mencari contoh penyangkal dan mengembalikan benar
ketika setiap penugasan memenuhi kendala.

## 2. API Deklaratif — derivasi `@command` {#2-declarative-api-command-derive-phase-1}

:::caution{title="Sintaks deklaratif"}
Kompilator tidak menghasilkan pengurai perintah dari `@command`.
Contoh di bawah ini mengilustrasikan sintaksnya. Penangan yang menerima rekaman
`Args` kustom tidak dapat berfungsi sebagai titik masuk program.

Deklarasi di `core/cli/derive_example.vr` menggunakan `=` untuk argumen
atribut dan penangan bernama yang menerima `&HandlerContext`.
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// Siapa yang disapa.
    @arg(positional, required) name: Text,

    /// Ulangi sapaan N kali.
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// Hilangkan baris baru di akhir.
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

Atribut `@command` mengilustrasikan rancangan permukaan deklaratif, yang
mencerminkan rantai `AppBuilder` yang menghasilkan `CommandSpec` dan `App` untuk
`core.cli.runtime`.

## 3. API Pembangun — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

Saat Anda membutuhkan kendali penuh — pembuatan spesifikasi secara terprogram, pendaftaran
subperintah dinamis, logika pelengkapan kustom — bangun pohon perintah
secara langsung dengan `AppBuilder`:

Pembangunnya adalah `AppBuilder`, dan ia menerima nama DAN deskripsi satu
baris secara bersamaan — tidak ada langkah `.about(…)`. Sifat nilai-atau-sakelar
suatu bendera dipilih oleh KONSTRUKTOR-nya (`FlagSpec.value` vs
`FlagSpec.switch`), bukan oleh pembangun `.takes_value()`, dan setiap konstruktor
spesifikasi menerima teks bantuannya sebagai argumen kedua.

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

`AppBuilder.build()` mengembalikan **`CommandSpec`** — deskripsi dari
perintah — dan `App.from_spec` mengubahnya menjadi `App` yang dapat dijalankan.
`App` tidak bersifat generik: bentuknya adalah `{ spec, registry, style }`, dan penangan
dipasang dengan `.register(name, handler)`.

Pembangun per-argumen adalah `ArgBuilder` dan `FlagBuilder`; masing-masing diakhiri
dengan `.build()` dan menghasilkan spesifikasi yang sesuai. Gunakan konstruktor `ArgSpec` /
`FlagSpec` secara langsung jika tidak memerlukan langkah tambahan:

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

Sebuah `App` dapat dipanggil dengan beberapa cara:

```verum
// Standar: urai argv dari `env`, kirimkan, dan keluar dari proses.
// `run_or_exit` mengembalikan `!` — ia tidak kembali. Di dalamnya, ia
// membaca `env.args()`, memanggil `try_run`, dan meneruskan `code.code()` ke
// `env.exit`.
app.run_or_exit();

// Mode uji: urai vektor argv buatan dan dapatkan kembali kode keluarnya
// alih-alih keluar. Digunakan dalam `@test` dan perangkat uji emas.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Ekspor skema-JSON: spesifikasi diserialisasikan menjadi skema stabil untuk
// editor / shell / mesin pelengkapan. Ini adalah fungsi bebas atas
// SPESIFIKASI, bukan metode pada app —
// `core.cli.json_schema.{render, render_compact}`.
let schema = json_schema.render(&spec);
```

Bendera panjang yang menerima nilai menerima baik `--mode value` maupun `--mode=value`.
Hanya tanda sama dengan pertama yang memisahkan nama dari nilai. Misalnya,
`--mode=λ=x` memasok `λ=x`, dan `--mode=` memasok nilai kosong.
Pengurai perintah dan kombinator bendera menggunakan aturan yang sama.

Kombinator pengurai membaca irisan bersama dari token argv. Panggil
`parser.parse(tokens, at)` dengan posisi 0 untuk daftar yang diteruskan ke
`main(args: List<Text>)` atau posisi 1 untuk melewati nama program di
`env.args()`. Hasilnya adalah
`core.cli.parser.ParseStep<A>` dengan tiga varian.

| Hasil | Makna |
| --- | --- |
| `Matched { value, next }` | Pengurai menghasilkan nilai. Lanjutkan pada `next`, yang dapat sama dengan panjang irisan. Nilai dapat meminjam dari masukan. |
| `Mismatch(error)` | Pengurai menolak masukan pada posisi awal. Pengurai lain dapat mencoba posisi tersebut. |
| `Failed(error)` | Pengurai melaporkan galat berkomitmen, seperti bendera panjang yang cocok namun kehilangan nilainya. |

Misalnya, `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
mengumpulkan nilai `--mode` yang berurutan dan berhenti pada token pertama yang berbeda.
Setiap pengulangan yang berhasil harus maju di dalam irisan. Posisi
tidak valid atau kecocokan yang tidak membuat kemajuan menghasilkan `Failed`.

Gunakan `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
untuk membaca paling banyak satu kemunculan. Bila bendera tidak ada, hasilnya
berisi `Maybe.None` dan posisi semula. Bendera yang hadir namun kehilangan
nilai melaporkan galatnya melalui kedua kombinator tersebut.

## 4. Model galat {#4-the-error-model}

`App.try_run` mengembalikan `ParseError` ketika penguraian argumen gagal. Gunakan
`message()` untuk meminjam ringkasannya dan `diagnostics()` untuk meminjam irisan terurut
berisi petunjuk. Setiap petunjuk dapat merender dirinya sendiri dengan `to_text()`. Jenis
galat menentukan status keluar melalui `exit_code()`. Misalnya, bendera
tak dikenal memetakan ke `ExitCode.Usage`, yang kode numeriknya adalah 2.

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

## 5. Modul berlapis {#5-layered-modules}

Ketika Anda hanya ingin mengimpor apa yang dibutuhkan, kerangka kerja ini mengekspos
setiap komponen sebagai sub-modul dari `core.cli`:

| Modul | Tujuan |
|---|---|
| `core.cli.spec`         | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types`        | Protokol `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error`        | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser`       | pengurai argv berbasis kombinator (`Parser<A>`, `parse_argv`) |
| `core.cli.help`         | perender bantuan adaptif (menggunakan `core.term.style`) |
| `core.cli.builder`      | rantai `AppBuilder.new(…)` yang fasih |
| `core.cli.runtime`      | runtime `App` + pengirim `HandlerContext` |
| `core.cli.derive`       | dukungan metadata derivasi `@command` |
| `core.cli.completion`   | pembuatan skrip pelengkapan shell (bash, zsh, fish, powershell) |
| `core.cli.manpage`      | perender format `man(1)` |
| `core.cli.config`       | resolusi berkas-konfigurasi bergaya XDG |
| `core.cli.frontmatter`  | pengurai blok metadata subset-TOML `//! ---` untuk CLI pustaka |
| `core.cli.permissions`  | pemeriksaan perintah `Permission` / `PermissionPolicy` berbutir kasar |
| `core.cli.repl`         | host REPL interaktif |
| `core.cli.plugin`       | model eksplisit `PluginManifest` / `PluginRegistry` |
| `core.cli.json_schema`  | ekspor skema-JSON dari `CommandSpec` mana pun |
| `core.cli.refinement`   | validator argumen bertipe penyempurnaan (`Int { self > 0 }`, dll.) |
| `core.cli.testing`      | pembantu pengurai, fuzz, dan snapshot mode `@test` |

## 6. Disiplin kode keluar {#6-exit-code-discipline}

CLI Verum mengikuti keluarga `sysexits.h` BSD. `ExitCode` membawa
daftar kanonis berikut:

| Varian | Kode | Kapan |
|---|---:|---|
| `Ok` | 0 | berhasil |
| `GenericError` | 1 | galat umum |
| `Usage` | 2 | argv buruk / galat penguraian |
| `DataErr` | 65 | data masukan tidak valid |
| `NoInput` | 66 | berkas masukan tidak dapat dibaca |
| `NoUser` | 67 | penerima tidak dikenal |
| `NoHost` | 68 | host tidak dikenal |
| `Unavailable` | 69 | layanan tidak tersedia |
| `Software` | 70 | galat perangkat lunak internal |
| `OsErr` | 71 | galat tingkat OS |
| `CantCreate` | 73 | tidak dapat membuat keluaran |
| `IoErr` | 74 | kegagalan I/O umum |
| `TempFail` | 75 | kegagalan sementara (coba lagi) |
| `NoPerm` | 77 | izin ditolak |
| `ConfigErr` | 78 | galat konfigurasi |
| `SigInt` | 130 | terganggu (Ctrl-C) |
| `SigTerm` | 143 | dihentikan |
| `Custom(Int)` | *n* | kode apa pun yang tidak dinamai daftar di atas |

`ExitCode` hanya mengonversi satu arah: `code(&self) -> Int` menghasilkan
angka POSIX (`Ok` → 0, `Usage` → 2, `DataErr` → 65, …). Tidak ada
`from_raw`; untuk keluar dengan angka yang tidak dinamai enum, panggil
`env.exit(n)` secara langsung.

## 7. Integrasi izin {#7-permissions-integration}

`core.cli.permissions` mendefinisikan kapabilitas `Permission` berbutir kasar
(`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, `NoPerm`), wadah
`PermissionPolicy` (`unrestricted()`, `empty()`, `grant(...)`,
`allows(...)`), dan `check_command(&spec, &required, &policy)`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` mengembalikan `Result.Err(ParseError)` yang menamai izin pertama
yang hilang; aplikasi yang memetakan penolakan secara langsung ke kode keluar proses menggunakan
`ExitCode.NoPerm` (`77`). Untuk kotak pasir skrip `--allow=<scope>[=<targets>]` dan
`--deny-all` yang ditegakkan CLI, lihat
[Izin mode skrip](../getting-started/script-mode.md).

## 8. Pengujian {#8-testing}

`core.cli.testing` menyediakan pembantu penguraian argv dalam-proses, fuzzing, dan
snapshot (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`,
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

Gunakan `snapshot_help(&spec, &expected)` atau `snapshot_text(&actual, &expected, &label)`
untuk membandingkan keluaran bantuan, pelengkapan, atau halaman manual yang dirender terhadap string yang diharapkan.

## 9. Penemuan plugin {#9-plugin-discovery}

Pustaka standar menyediakan registri plugin eksplisit untuk aplikasi
yang menyusun permukaan perintahnya sendiri.

`core.cli.plugin` memodelkan plugin alih-alih mencarinya:
`PluginManifest.new(name, version)`, serta `PluginRegistry` tempat Anda melakukan
`install`, menanyakan `count`, dan `attach_to` ke suatu `CommandSpec`.
Mencacah apa yang sebenarnya ada di `PATH` bukanlah bagian darinya — tidak ada
`discover()`, dan registri diisi oleh pemanggil.

## 10. Lihat juga {#10-see-also}

- [Mode skrip](../getting-started/script-mode.md) — mode berkas-tunggal ramah-shebang
  milik Verum yang menggunakan `core.cli` di balik layar.
- [`core.term`](./term.md) — penataan gaya terminal, dasar bagi
  perenderan `core.cli.help`.
- [Buku Resep: membangun alat CLI](../cookbook/cli-tool.md) — contoh
  lengkap yang bekerja.
