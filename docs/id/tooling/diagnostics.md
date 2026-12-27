---
sidebar_position: 8
title: Diagnostik crash
description: Bagaimana toolchain Verum menangkap panic dan sinyal fatal, serta cara memeriksa laporan crash terstruktur yang dihasilkannya.
locale: "id"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/id/docs/tooling/diagnostics"
---

# Diagnostik crash {#crash-diagnostics}

Biner `verum` memasang pelapor crash saat proses dimulai. Setiap
panic dan setiap sinyal fatal (`SIGSEGV`, `SIGBUS`, `SIGILL`, `SIGFPE`,
`SIGABRT` di Unix; `SetUnhandledExceptionFilter` di Windows) menghasilkan
laporan terstruktur di disk yang berisi:

- perintah yang dijalankan pengguna, cwd-nya, dan tampilan lingkungan
  proses yang telah disaring (kunci yang tampak rahasia disunting);
- identitas build yang dibekukan — versi `verum`, git SHA,
  profil build, target triple, `rustc --version`;
- fase kompilator tempat terjadinya kesalahan, melalui **jejak breadcrumb**
  RAII yang dikelola oleh pipeline;
- backtrace Rust, yang diresolusi ke `file:line` ketika biner
  disertakan dengan tabel baris DWARF (lihat [profil](#debug-info-profile)).

Metadata build berasal dari berkas eksekusi yang memasang pelapor.
CLI `verum` dan perintah `lsp`-nya menggunakan identitas tertanam yang sama,
termasuk revisi Git dan status dirty, triple target dan build-host, versi
kompilator, profil build, serta stempel waktu. Arsip sumber tanpa metadata Git
melaporkan `unknown` untuk revisi dan status dirty.

Laporan disimpan di bawah `~/.verum/crashes/` sebagai pasangan yang cocok
antara `.log` (untuk manusia) dan `.json` (berversi skema). Pelapor
menyimpan 50 laporan terakhir secara bawaan dan merotasi laporan yang lebih lama.

Subperintah `verum diagnose` adalah antarmuka yang menghadap pengguna untuk
penyimpanan laporan — mencantumkan, menampilkan, membersihkan jalur, membundel, dan mengirim.

## Mulai cepat {#quick-start}

Susun `PanicReport` terstruktur dengan `Location` dan metadata thread dari
`core.diagnostics` serta periksa konteks `file:line:column` yang telah diformat:

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## Tata letak laporan {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← dapat dibaca manusia
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← terstruktur (skema v1)
```

Nama berkas diurutkan secara kronologis (tanggal ISO-8601 dengan `-` sebagai
pengganti `:` demi portabilitas sistem berkas).

### Contoh `.log` {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### Contoh `.json` {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## Jejak breadcrumb {#breadcrumbs}

Pipeline menginstrumentasikan fase-fase utamanya dengan breadcrumb RAII —
jejak nama fase dan detail per fase yang mengarah ke crash.
Fase umum:

| Fase | Kapan |
|-------|------|
| `compiler.run_native_compilation` | Penggerak build AOT |
| `compiler.phase.stdlib_loading` | stdlib tertanam |
| `compiler.phase.project_modules` | modul saudara |
| `compiler.phase.load_source` / `.parse` | front-end |
| `compiler.phase.type_check` | inferensi tipe |
| `compiler.phase.verify` | penyempurnaan / SMT |
| `compiler.phase.cbgr_analysis` | analisis tingkat CBGR |
| `compiler.phase.ffi_validation` | pemeriksaan batas FFI |
| `compiler.phase.rayon_fence` | menunggu worker rayon sebelum LLVM |
| `compiler.phase.generate_native` | codegen LLVM |
| `compiler.codegen.vbc_to_llvm` | penurunan VBC → LLVM internal |
| `compiler.phase.interpret` | Tingkat 0 (interpreter VBC) |

Kode pihak ketiga yang menanamkan `verum_compiler` / `verum_vbc` dapat
mendorong breadcrumb-nya sendiri dengan memperoleh penjaga bercakupan dari
`verum_error::breadcrumb::enter("mytool.stage", file_path)` (API crate Rust kompilator). Penjaga
tersebut otomatis dikeluarkan saat keluar cakupan, sehingga breadcrumb
tidak dapat melampaui masa hidup pekerjaan di sekitarnya.

Jejak ini dibatasi (64 entri) dan dicerminkan ke snapshot
lintas-thread sehingga penangan sinyal tetap dapat menyertakannya bahkan
ketika TLS thread yang bermasalah tidak dapat dijangkau.

## Data sensitif {#sensitive-data}

Pelapor bersikap konservatif terhadap apa yang ditangkapnya:

- `argv`, `cwd`, dan detail breadcrumb **dipertahankan secara verbatim**
  di laporan pada disk. Data tersebut ditujukan bagi pengembang yang menjalankan
  build — laporan bersifat lokal, tidak diunggah.
- Variabel lingkungan disaring. Hanya `VERUM_*`, `RUST*`,
  `CARGO*`, dan daftar putih terkurasi (`HOME`, `USER`, `LANG`,
  `TERM`, `TMPDIR`, `LLVM_*`, dll.) yang dipertahankan. Apa pun yang namanya
  mengandung `PASSWORD`, `SECRET`, `TOKEN`, `APIKEY`, `PRIVATE`,
  `SESSION`, `COOKIE`, `CREDENTIAL`, `AUTH`, atau `PASSPHRASE` akan
  diganti dengan `<redacted>` meskipun namanya masuk dalam daftar putih.

Saat membagikan laporan secara eksternal, gunakan `--scrub-paths` untuk mengganti
`$HOME` dengan `~` dan nama pengguna saat ini dengan `<user>` pada
keluaran yang dihasilkan. Berkas asli di disk tidak dimodifikasi.

## Perintah `verum diagnose` {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

Mencantumkan laporan terbaru di `~/.verum/crashes/`, yang terbaru terlebih dahulu,
dengan ringkasan satu baris untuk masing-masing (jenis, pesan, build, fase terakhir yang diketahui).

```bash
verum diagnose list                # 20 terakhir
verum diagnose list --limit 50     # perluas jendela
```

### `show` {#show}

Mencetak laporan lengkap ke stdout. Secara bawaan menampilkan yang terbaru.

```bash
verum diagnose show                                # .log terbaru
verum diagnose show path/to/report.log
verum diagnose show --json                         # bentuk terstruktur
verum diagnose show --scrub-paths                  # tampilan aman untuk dibagikan
```

### `bundle` {#bundle}

Mengemas laporan terbaru (baik `.log` maupun `.json`) menjadi satu berkas
`.tar.gz` yang siap dilampirkan ke isu. Berkas README di dalam arsip
menjelaskan tempat mengunggahnya.

```bash
verum diagnose bundle                              # 5 terakhir → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # bersihkan setiap berkas dalam arsip
```

`--scrub-paths` menulis ulang setiap berkas yang dibundel — berkas asli di bawah
`~/.verum/crashes` tidak tersentuh.

### `submit` {#submit}

Membuka isu GitHub baru melalui CLI `gh`. Jalur selalu dibersihkan
sebelum diunggah; jalur `.tar.gz` dicetak agar pengguna dapat melampirkannya
secara manual (CLI `gh` tidak menerima lampiran pada saat pembuatan
isu).

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # cetak pemanggilan gh
```

Memerlukan `gh auth login`.

### `env` {#env}

Mencetak snapshot lingkungan build/host yang ditangkap pelapor pada
saat pemasangan — berguna saat mendiagnosis pertanyaan "`verum` mana
yang sedang saya jalankan" tanpa memerlukan crash.

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

Menghapus semua laporan di `~/.verum/crashes/`.

```bash
verum diagnose clean          # meminta konfirmasi
verum diagnose clean --yes    # tanpa pengawasan
```

## Profil info debug {#debug-info-profile}

`[profile.release]` utama tetap di-strip demi ukuran biner dan
stabilitas runtime (menyimpan DWARF dalam rilis memunculkan kembali race
pendaftaran pass LLVM di macOS — lihat catatan di bawah). Profil khusus
menyimpan tabel baris sehingga backtrace laporan crash dapat diresolusi ke
`file:line`:

```bash
cargo build --profile release-debug-tables --bin verum
```

Ini menghasilkan `target/release-debug-tables/verum` ditambah bundel eksternal
`.dSYM` (macOS) atau `.dwp` (Linux) di sebelah biner. Ukuran biner utama
tidak berubah; data tambahan berada di dalam bundel, yang dikonsultasikan
secara otomatis oleh crate `backtrace` saat meresolusi frame.

Kirimkan build debug-tables kepada pengguna yang sedang melakukan triase bug
yang dilaporkan; pertahankan build `release` utama pada jalur produksi. **Jangan**
memasukkan `debug = "line-tables-only"` ke dalam `[profile.release]` —
pass pemancar DWARF tambahan memperluas permukaan lazy-init yang berlomba
dengan jalur bangun worker rayon, sehingga memunculkan kembali laju SIGSEGV ~70 %
pada langkah codegen `phase_generate_native`.

## Merangkai hook panic Anda sendiri {#chaining-your-own-panic-hook}

`crash.install` merangkai ke hook apa pun yang dipasang sebelumnya. Jika
Anda memerlukan metrik panic kustom sebagai tambahan laporan crash,
pasang hook Anda sendiri terlebih dahulu lalu panggil
`verum_error.crash.install(...)` — pelapor crash akan menyerahkan
ke hook yang dipasang sebelumnya sebelum melakukan tugasnya sendiri.

CLI Verum itu sendiri **tidak** memasang `PanicLogger` bawaan
dari `verum_error.panic_handler` secara default. Penandaan tolok ukur menunjukkan
bahwa hook tambahan tersebut secara terukur mendestabilkan build rilis pada
jalur race codegen; laporan terstruktur yang dihasilkan oleh pelapor crash
sudah berisi semua yang akan dicatat oleh `PanicLogger`,
ditambah jejak breadcrumb dan snapshot lingkungan.

## Catatan keamanan sinyal {#signal-safety-caveats}

Pelapor ini bersifat async-signal-safe dengan upaya terbaik, bukan secara ketat. Pelapor ini:

- dipasang pada stack sinyal alternatif (`sigaltstack`) sehingga stack
  overflow tetap mencapai penangan;
- membuat direktori laporan terlebih dahulu pada saat pemasangan;
- menggunakan crate `backtrace` untuk menangkap frame dari jalur sinyal
  (pilihan pragmatis — tidak sepenuhnya sig-safe tetapi berfungsi baik dalam praktik untuk
  alat pengembang);
- memicu ulang sinyal asli setelah menulis laporan sehingga
  kernel tetap menghasilkan core dump jika `ulimit -c` mengizinkannya.

Kesalahan keras dapat membuat alokator global teracuni; dalam kasus tersebut
penulisan JSON mungkin gagal dan hanya pemberitahuan stderr singkat yang bertahan.
Pemberitahuan tersebut tetap menyertakan ID laporan sehingga eksekusi berikutnya dapat
mengkorelasikan kedua peristiwa tersebut.

## Konfigurasi {#configuration}

Semua hal di atas dikendalikan oleh
`verum_error.crash.CrashReporterConfig`:

| Bidang | Bawaan | Apa yang dikendalikannya |
|-------|---------|------------------|
| `app_name` | `"verum"` | String merek verbatim yang muncul di lima tempat: header log `=== {Titlecased} crash report ===` (huruf pertama otomatis dikapitalisasi judul), baris `Build: {app_name} {ver} (...)` pada laporan manusia, bidang `app_name` pada blok `environment` pembungkus JSON, awalan stderr `{app_name}: internal compiler error...`, dan petunjuk `` run `{app_name} diagnose bundle` `` yang ditampilkan setelah crash. Penyemat (embedder) menimpa nilai ini untuk mengganti merek setiap permukaan di satu tempat. |
| `app_version` | `env!("CARGO_PKG_VERSION")` | Dicerminkan ke `EnvSnapshot.verum_version` (dipertahankan dengan nama tersebut demi stabilitas skema) dan dirender pada baris Build laporan manusia. |
| `build` | `BuildIdentity::default()` | Profil, target, host build, versi kompilator, revisi Git, status dirty, dan stempel waktu milik berkas eksekusi penyemat. Bidang yang tidak ditentukan menyatakan `not supplied`; CLI meneruskan identitas tertanamnya sendiri. |
| `report_dir` | `None` | Jika tidak disetel berarti `default_report_dir()`: `~/.verum/crashes/` saat `HOME` (atau `USERPROFILE`) teresolusi, dan `$TMPDIR/verum-crashes` saat tidak — kontainer CI headless menggunakan pilihan kedua. Dibuat saat pemasangan agar penangan sinyal tidak perlu membuatnya. |
| `retention` | `50` | Laporan yang lebih lama dirotasi keluar setelah setiap penulisan yang berhasil — perotasi menghapus yang tertua terlebih dahulu berdasarkan mtime. |
| `capture_backtrace` | `true` | Juga memaksa `RUST_BACKTRACE=1` sehingga symbolizer menangkap frame meskipun pengguna belum menyetel variabel env tersebut. |
| `install_signal_handlers` | `true` | Unix: `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT` pada stack sinyal alternatif melalui `sigaltstack`. Windows: `SetUnhandledExceptionFilter`. Setel ke `false` jika proses host memiliki penangannya sendiri. |
| `redact_sensitive_env` | `true` | Ketika true, variabel env yang namanya cocok dengan `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE` (substring tidak peka huruf besar/kecil) dirender sebagai `<redacted>` meskipun lolos daftar simpan. Setel ke `false` hanya di lingkungan pengembangan saat Anda memerlukan env mentah. |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | Dirender secara verbatim di bawah baris "Please file an issue at:" saat crash. Penyemat mengarahkan ini ke pelacak isu mereka sendiri. |

Alat hilir yang menyematkan kompilator harus memasang dengan
`app_name` + `issue_tracker_url` yang sesuai bagi mereka agar permukaan crash
mereka mengarahkan pengguna ke pelacak bug yang tepat. `app_name` mengalir
melalui setiap permukaan perenderan yang menghadap pengguna — header log, baris build,
pembungkus JSON, merek stderr, petunjuk diagnose-bundle — sehingga satu
penimpaan mengganti merek seluruh pelapor tanpa menyentuh kode perenderan
apa pun:

Dalam praktiknya, penyemat membangun `CrashReporterConfig`,
menyetel `app_name` dan `issue_tracker_url` ke pengenalnya sendiri, memasok
`BuildIdentity` tertanamnya melalui `build`, dan memanggil
`verum_error.crash.install(cfg)`. Pustaka penanganan kesalahan tidak menurunkan
identitas aplikasi dari kompilasinya sendiri atau dari variabel lingkungan
runtime.

Header mengapitalisasi huruf pertama judul, sehingga `myapp` dirender sebagai
`Myapp`. `app_name` huruf kecil digunakan secara verbatim pada
awalan stderr dan petunjuk `diagnose bundle`, mengikuti konvensi
shell untuk nama alat berhuruf kecil.

## Opsi konfigurasi perenderan {#render-configuration-knobs}

Penyemat yang menggerakkan `verum_diagnostics::Renderer` secara langsung
mengendalikan bentuk keluaran melalui `RenderConfig`. Setiap bidang yang terdokumentasi
dihormati oleh konsumen (tidak ada pertahanan yang tidak aktif):

| Bidang               | Bawaan  | Apa yang diaturnya                                     |
|----------------------|---------|--------------------------------------------------------|
| `colors`             | `true`  | Kode escape ANSI di sekitar tingkat keparahan / span. |
| `context_lines`      | `2`     | Baris yang ditampilkan di atas / bawah setiap baris berlabel. |
| `show_line_numbers`  | `true`  | Ketika `false`, gutter diisi dengan spasi selebar yang sama agar perataan pipa tetap konsisten bagi parser hilir. |
| `max_line_width`     | `120`   | Membatasi perenderan baris sumber. Baris yang lebih panjang dari batas dirender dengan akhiran elipsis (pemotongan hitungan karakter yang aman bagi UTF-8). `0` menonaktifkan pemotongan. Membatasi ukuran diagnostik pada beban kerja sumber yang diminifikasi. |
| `show_source`        | `true`  | Sakelar utama pada blok cuplikan berkas. |
| `show_suggestions`   | `true`  | Mengaktifkan/menonaktifkan saran perbaikan sebaris. |
| `show_doc_urls`      | `true`  | Mengaktifkan/menonaktifkan footer URL `verum-lang.org/errors/<code>`. |
| `unicode_output`     | `true`  | Glif gambar-kotak + panah vs cadangan ASCII. |
| `terminal_width`     | `80`    | Cermin baca melalui `Renderer::terminal_width()`. Perender itu sendiri tidak melakukan soft-wrap (terminal melakukannya secara otomatis); nilainya diekspos agar komposer eksternal (server LSP yang membungkus ke JSON-RPC, pencetak cantik CI) dapat memeriksa sikap yang dikonfigurasi. |
| `relative_paths`     | `false` | Ketika `true`, header cuplikan berkas menghapus awalan CWD dari jalur absolut. Kembali ke jalur asli pada kegagalan apa pun (kesalahan pencarian CWD, mount sistem berkas berbeda, jalur bukan anak dari CWD). |

## Lihat juga {#see-also}

- **[Referensi → Perintah CLI — `verum diagnose`](/id/docs/reference/cli-commands#verum-diagnose)** — referensi bendera lengkap.
- **[Panduan → Pemecahan masalah](/id/docs/guides/troubleshooting)** — resep kesalahan umum.
- **[Komunitas → Berkontribusi](/id/docs/community/contributing)** — cara melaporkan bug kompilator.
