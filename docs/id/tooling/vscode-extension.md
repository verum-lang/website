---
sidebar_position: 7
title: Ekstensi VS Code
description: Verum untuk VS Code — penyorotan sintaks, LSP, inlay hint, debugger, dasbor profil.
locale: "id"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "47b634f3baa6017c"
slug: "/id/docs/tooling/vscode-extension"
---

# Ekstensi VS Code {#vs-code-extension}

Ekstensi **Verum for VS Code** adalah integrasi IDE utama
untuk Verum. Ekstensi ini merupakan pembungkus VS Code tipis di atas `verum lsp` dan
`verum dap` — pekerjaan berat (penguraian, pemeriksaan tipe, validasi
penyempurnaan, analisis CBGR — referensi generasional berbasis kapabilitas, verifikasi berbasis SMT) terjadi di dalam
biner `verum`. Ekstensi menyediakan permukaan editor:
penyorotan, cuplikan kode (snippet), perintah, inlay hint, tindakan kode,
dasbor profil, dan integrasi debug.

## Instalasi {#install}

### Dari Marketplace {#from-the-marketplace}

Instal [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) dari Marketplace atau jalankan perintah berikut di terminal. Ekstensi ini memerlukan VS Code 1.150 atau versi lebih baru.

```bash
code --install-extension MaximSereda.verum-vscode
```

### Dari berkas `.vsix` {#from-a-vsix-file}

Di tampilan Extensions, buka menu **…**, pilih **Install from VSIX…**, lalu pilih berkas `verum-vscode-<version>.vsix` yang telah diunduh.

Ekstensi ini memerlukan biner `verum` pada `$PATH` (atau atur
`verum.lsp.serverPath` ke jalur absolut). Instal toolchain
sesuai [Instalasi](/id/docs/getting-started/installation).

## Apa yang tersedia di dalamnya {#what-ships-inside}

| Komponen | Fungsinya | Didukung oleh |
|----------|-----------|---------------|
| **Tata bahasa TextMate** | Penyorotan sintaks luring yang lengkap secara tata bahasa terhadap [spesifikasi EBNF](../reference/grammar-ebnf.md) — kata kunci, predikat penyempurnaan, string multibaris mentah, literal bertanda, `@attribute(args)`. | `syntaxes/verum.tmLanguage.json` |
| **Penyorotan semantik** | Tambahan berbasis LSP di atas TextMate: tipe penyempurnaan vs. tipe reguler, tingkat referensi CBGR, pengenal bukti, penyedia / konsumen konteks. | `verum lsp` → `textDocument/semanticTokens` |
| **Cuplikan (Snippets)** | Kerangka berbasis prefiks untuk `type is`, `is protocol { }`, `implement for`, `mount`, `fn-verify-formal`, `nursery`, `select`, bentuk penyempurnaan, literal bertanda, blok bukti. | `snippets/verum.json` |
| **Diagnostik** | Diagnostik kompilator berversi untuk buffer yang terbuka; hasil penyempurnaan kursor eksplisit memiliki status pembuktian terpisah. | `verum lsp` → `textDocument/publishDiagnostics` |
| **Tindakan kode** | Promosikan `&T` → `&checked T`, sisipkan cadangan pemeriksaan runtime, perlemah penyempurnaan, konversi ke tipe sigma. | `textDocument/codeAction` |
| **Inlay hints** | Tipe penyempurnaan yang disimpulkan, parameter generik yang disimpulkan, petunjuk tingkat CBGR. | `textDocument/inlayHint` |
| **Dasbor profil** | Webview yang menampilkan metrik verifikasi / CBGR / kompilasi, navigasi hot-spot. | permintaan khusus `verum/getProfile` |
| **Adaptor debug** | Luncurkan / langkah / breakpoint melalui `verum dap` yang berkomunikasi dengan DAP melalui stdio. | `verum dap --transport stdio` |
| **Penyedia tugas** | `build` / `run` / `test` / `check` terhubung ke `verum` dengan pencocok masalah `$verum`. | API tugas VS Code |
| **Tautan terminal** | `file.vr:42:10` di terminal mana pun menjadi tautan yang dapat diklik. | API tautan-terminal VS Code |

## Aktivasi {#activation}

Ekstensi aktif pada salah satu kondisi berikut:

- Membuka berkas `.vr` (`onLanguage:verum`).
- Membuka ruang kerja yang berisi `verum.toml` atau berkas `.vr` mana pun.
- Memulai sesi debug dengan `type: verum`.

Saat aktivasi, ekstensi menjalankan:

```
${verum.lsp.serverPath} lsp --transport stdio
```

dan menjaga klien tetap hidup selama jendela terbuka. Berkas `.vr` pertama
yang Anda buka dianalisis sebagai sebuah modul. Suntingan berikutnya menghasilkan
analisis berversi; tipe yang diimpor dan kontrak seluruh proyek memerlukan pemeriksaan proyek.

## Jelajahi arsitektur {#explore-architecture}

Buka **Verum: Show Architecture** untuk memeriksa deklarasi berkas aktif,
persyaratan konteks eksplisit, impor, dan diagnostik. Pohon ini menggunakan respons
`verum/documentSnapshot` yang sama dengan [Verum Studio](./studio.md), tanpa parser kedua
di dalam ekstensi. Memilih sebuah item akan menavigasi ke rentang sumbernya.

Sebuah snapshot harus cocok dengan URI, versi, dan hash sumber dari buffer yang terbuka. Menyunting,
menutup, atau mengganti dokumen akan menghapus entri usang; respons yang datang terlambat tidak dapat
memulihkannya. Ini adalah tampilan tingkat sumber dari Architecture as Type, bukan bukti
perilaku runtime maupun analisis lintas-modul yang lengkap. Perbarui biner `verum`
bersamaan dengan ekstensi untuk menyediakan protokol ini.

Tindakan penyempurnaan kursor bersifat eksplisit dan memerlukan sumber yang tersimpan. Hasil dan
suntingan yang disarankan diperiksa terhadap revisi dokumen sebelum ditampilkan atau
diterapkan. Empat hasil validasi adalah **valid**, **invalid**, **unknown**,
dan **not applicable**; daftar diagnostik yang kosong tidak pernah dilabeli sebagai terverifikasi.
Lihat [hasil verifikasi](./lsp.md#analysis-revisions-and-verification-outcomes)
untuk batasan yang tepat.

## Perintah {#commands}

Semua perintah berada di bawah kategori **`Verum`** (Ctrl/Cmd-Shift-P):

| Perintah | Pintasan bawaan | Efek |
|----------|-----------------|------|
| `Verum: Run Current File` | `Cmd+Shift+R` | `verum run <file>` di terminal editor. |
| `Verum: Run Test` | — | `verum test <file> --filter <fn>` pada posisi kursor. |
| `Verum: Verify Function Contracts` | — | Verifikasi kontrak tingkat-fungsi tidak diekspos oleh server bahasa; gunakan alur kerja pembuktian kompilator. |
| `Verum: Show Escape Analysis` | — | Tampilkan laporan analisis pelolosan (escape analysis) CBGR untuk sigil `&` di posisi kursor. Mengirim ulang ke `editor.action.showHover`; gelembung hover sudah berisi markdown terstruktur (tingkat, mutabilitas, putusan pelolosan, ketersediaan promosi). Dipancarkan oleh tindakan kode LSP "View escape analysis details". |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` | Meminta server meningkatkan `&T` → `&checked T` disertai komentar bukti. |
| `Verum: Add Runtime Check (Result<T, E>)` | — | Membungkus dalam cadangan runtime ketika analisis pelolosan gagal. |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` | Meminta server memberikan saran tipe penyempurnaan untuk simbol di kursor. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` | Validasi SMT satu kali untuk tipe penyempurnaan di posisi kursor. |
| `Verum: Profile Current File` | — | Menjalankan pemrofilan; hasilnya mengisi dasbor. |
| `Verum: Open Profile Dashboard` | — | Memfokuskan webview panel penjelajah. |
| `Verum: Restart Language Server` | — | Mematikan dan menjalankan ulang `verum lsp`. |
| `Verum: Show Language Server Status` | — | Status saat ini + jumlah crash. |
| `Verum: Format Document` | `Cmd+Shift+F` | Mendelegasikan ke pemformat LSP. |

Metode JSON-RPC `verum/*` yang didukung di balik inspeksi bahasa dibagikan bersama Verum Studio;
server merutekannya melalui
`LspService.build(...).custom_method(...)`. Lapisan SMT diisolasi di balik
thread OS khusus `verum-smt-worker` sehingga future penanganannya bersifat
`Send` — lihat
[LSP → Metode JSON-RPC khusus `verum/*` — arsitektur](/id/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture)
untuk jalur panggilan lengkapnya.

## Konfigurasi {#configuration}

Ekstensi membaca pengaturan di bawah `verum.*`. Nilai bawaannya sesuai dengan
rekomendasi di [CLI](/id/docs/tooling/cli) dan
[LSP](/id/docs/tooling/lsp).

### LSP {#lsp}

| Pengaturan | Bawaan | Arti |
|------------|--------|------|
| `verum.lsp.enable` | `true` | Sakelar utama. |
| `verum.lsp.serverPath` | `"verum"` | Jalur ke biner `verum`. |
| `verum.lsp.validationMode` | `"quick"` | `quick` (batas 100 ms) / `thorough` (1 dtk) / `complete` (batas waktu terkonfigurasi). |
| `verum.lsp.enableRefinementValidation` | `true` | Aktifkan validasi penyempurnaan kursor eksplisit; diagnostik kompilator standar tetap independen. |
| `verum.lsp.showCounterexamples` | `true` | Lampirkan nilai saksi konkret pada galat penyempurnaan. |
| `verum.lsp.showInlayHints` | `true` | Tampilkan tipe yang disimpulkan dan tingkat CBGR secara sebaris. |
| `verum.lsp.diagnosticDelay` | `200` ms | Penundaan debounce untuk menyegarkan tampilan arsitektur setelah penyuntingan. |
| `verum.lsp.verificationEngine` | `"auto"` | Mode verifikasi agnostik-solver (`auto` / `fast` / `balanced` / `thorough` / `disabled`). Mesin verifikasi di bawahnya adalah internal kompilator. |
| `verum.lsp.verificationTimeout` | `50` ms | Batas waktu verifikasi per kewajiban untuk validasi kursor langsung (batas waktu saat build terpisah; lihat `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Singgah (cache) hasil kursor berdasarkan isi sumber, posisi, mode, dan konfigurasi. |
| `verum.lsp.cacheTtlSeconds` | `300` | TTL entri cache. Server menukar kapasitas/TTL secara langsung pada `workspace/didChangeConfiguration` — tanpa memulai ulang. |
| `verum.lsp.cacheMaxEntries` | `1000` | Kapasitas cache. Saat diperkecil, entri terlama dikeluarkan. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Jumlah maksimum langkah jejak eksekusi yang dilampirkan ke contoh penyangkal. |
| `verum.lsp.trace.server` | `"off"` | `messages` / `verbose` mencatat lalu lintas LSP ke saluran keluaran. |

### CBGR {#cbgr}

| Pengaturan | Bawaan | Arti |
|------------|--------|------|
| `verum.cbgr.enableProfiling` | `false` | Aktifkan pemrofilan per-deref CBGR (target `< 15 ns` per pemeriksaan). |
| `verum.cbgr.showOptimizationHints` | `false` | Inlay hint opsional pada setiap referensi `&` — lencana ringkas (`0ns` untuk yang dapat dipromosikan, `~1.5ns` untuk CBGR Tingkat 0, tidak ada pada `&checked` / `&unsafe`). Dilewati pada posisi tipe (`fn f(p: &T)`). Nonaktif secara bawaan; gelembung hover sudah menampilkan informasi ini sesuai permintaan. |

### Verifikasi {#verification}

| Pengaturan | Bawaan | Arti |
|------------|--------|------|
| `verum.verification.showCostWarnings` | `true` | Peringatkan ketika satu kewajiban melampaui ambang batas lambat. |
| `verum.verification.slowThresholdMs` | `5000` | Ambang batas verifikasi lambat. |

### Integrasi lint dan pemformatan {#lint-and-formatting-integration}

| Pengaturan | Bawaan | Arti |
|------------|--------|------|
| `verum.lint.enabled` | `true` | Jalankan `verum lint` pada penerbitan diagnostik untuk buffer yang tersimpan. |
| `verum.lint.profile` | `null` | `--profile NAME` opsional yang diteruskan ke `verum lint`. |
| `verum.lint.binary` | `null` | Jalur ke biner `verum` yang digunakan untuk linting (`null` mencari dari `PATH`). |
| `verum.fmt.enabled` | `true` | Gunakan `verum fmt` sebagai sumber kebenaran untuk `textDocument/formatting` (`false` beralih ke pemformat di dalam LSP). |
| `verum.fmt.binary` | `null` | Jalur ke biner `verum` yang digunakan untuk pemformatan (`null` mencari dari `PATH`). |

### Code lens / pemformatan / debug {#code-lens-formatting-debug}

| Pengaturan | Bawaan | Arti |
|------------|--------|------|
| `verum.codeLens.enable` | `true` | Semua code lens aktif/nonaktif. |
| `verum.codeLens.showRunButton` | `true` | "▶ Run" di atas `fn main`. |
| `verum.codeLens.showTestButton` | `true` | "▶ Test" di atas `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Jumlah referensi di atas setiap simbol tingkat atas. |
| `verum.formatting.enable` | `true` | Format saat menyimpan. |
| `verum.semanticHighlighting.enable` | `true` | Gunakan token semantik LSP di atas TextMate. |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter` (VBC — bytecode Verum, dukungan penuh step/breakpoint) atau `aot` (LLVM, terbatas). |
| `verum.debug.dapServerPath` | `""` | Timpa jalur server DAP; kosong akan kembali menggunakan `verum.lsp.serverPath`. |

Perubahan pengaturan diteruskan secara langsung melalui
`workspace/didChangeConfiguration` — tidak ada yang memerlukan mulai ulang.

## Model penyorotan sintaks {#syntax-highlighting-model}

Tata bahasanya **berbasis tata bahasa**: setiap kata kunci, bentuk literal, dan
bentuk atribut dalam [spesifikasi EBNF](../reference/grammar-ebnf.md)
memiliki pola TextMate yang sesuai. Poin utama:

- **Kata kunci**. Keempat tingkatannya — cadangan (`let` / `fn` / `is`),
  primer (`type` / `where` / `using`), alur kendali, async, bukti —
  dicocokkan secara menyeluruh. Gaya Rust `struct` / `enum` / `trait` /
  `impl` / `ref` / `move` / `drop` **bukan** sintaks Verum dan
  tidak disorot.
- **String**. Kutip rangkap tiga `"""..."""` (selalu mentah, selalu
  multibaris), string byte `b"..."`, terinterpolasi `f"..."` /
  `f"""..."""` (dengan cakupan penentu format `{expr:format}` di dalamnya),
  literal karakter `'x'`.
- **Literal bertanda**. `sql#"""..."""` beserta ~40 rekan tag formatnya
  (`json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv`,
  `rx`, `url`, `d`, `dur`, `ip`, `b64`, `hex`, `sh`, `css`, `lua`,
  `asm`, …) dengan cakupan tertanam spesifik bahasa jika relevan,
  ditambah interpolasi `${expr}`.
- **Predikat penyempurnaan**. Bentuk `{ self > 0 && self <= 100 }`
  setelah referensi tipe dideteksi secara heuristik dan
  dicakup sebagai `meta.refinement.verum`, dengan `self` disorot sebagai
  variabel bahasa.
- **Atribut**. `@derive(A, B)` menyorot setiap turunan;
  `@verify(formal)` memvalidasi terhadap 13 strategi dalam
  tata bahasa; `@name(args)` memperoleh cakupan parameter/nilai generik.
- **Tanpa `#[...]`**. Verum menggunakan `@` secara eksklusif; tidak ada
  atribut pagar gaya Rust.
- **Tanpa makro `name!`**. Verum tidak memiliki sintaks makro-tanda-seru —
  konstruk waktu kompilasi semuanya menggunakan `@` (`@derive`, `@const`,
  `@cfg`, `@sql_query`, `@my_macro` yang didefinisikan pengguna).

## Contekan cuplikan kode {#snippets-cheatsheet}

Prefiks yang paling umum:

| Prefiks | Mengembang menjadi |
|---------|--------------------|
| `fn` | Definisi fungsi |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | Fungsi dengan batas galat bertipe |
| `fn-using` | Fungsi dengan klausa `using [Context]` |
| `type` | Alias tipe |
| `type-refined` | Tipe penyempurnaan (`Int { self > 0 }`) |
| `type-record` / `type-variant` | Tipe rekaman / tipe jumlah |
| `type-newtype` | Pembungkus opak (`type X is (Int);`) |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | Bentuk `implement [Proto] for Type` |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | Impor modul |
| `match-maybe` / `match-result` | Pencocokan pola pada `Maybe<T>` / `Result<T, E>` |
| `try` / `try-finally` / `try-full` | Blok penanganan galat |
| `defer` / `errdefer` | Pembersihan tercakup (scoped cleanup) |
| `async-fn` / `spawn` / `nursery` / `select` | Async / konkurensi terstruktur |
| `ref-checked` / `ref-unsafe` | Sigil tingkat CBGR |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | Konstruk pembuktian |
| `sql` / `rx` / `json` / `html` / `url` / `date` | Kerangka literal bertanda |
| `fstring` / `fstring-multi` / `raw-string` | Bentuk literal string |

## Debugging {#debugging}

Ekstensi menyediakan tipe konfigurasi debug VS Code `verum`.
Tekan F5 di dalam berkas `.vr` mana pun untuk meluncurkan konfigurasi bawaan:

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"` menjalankan program melalui interpreter VBC
dengan dukungan DAP penuh (step-into, step-over, breakpoint, inspeksi
variabel). `tier: "aot"` menautkan secara native dan menyediakan set
breakpoint yang lebih terbatas. Palet konfigurasi awal menyediakan tiga
kerangka: *Debug Current File*, *Debug with Arguments*, *Debug
(Stop on Entry)*.

## Tugas {#tasks}

Ekstensi mendaftarkan tipe tugas `verum`. Di `.vscode/tasks.json`:

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

Pencocok masalah `$verum` mengurai keluaran `error[V####]: …` / `--> file.vr:L:C`
dan menampilkannya sebagai diagnostik di panel Problems.

## Pemecahan masalah {#troubleshooting}

### Bilah status menampilkan `Verum: Error` {#status-bar-shows-verum-error}

Server LSP gagal dimulai. Periksa saluran keluaran *Verum Language Server*
untuk melihat stderr yang sebenarnya. Penyebab paling mungkin:

- `verum` tidak ada di `$PATH` — perbaiki `verum.lsp.serverPath`.
- Versi `verum` terlalu lama untuk tata bahasa dalam berkas Anda — unduh ulang
  biner dari [GitHub Releases](https://github.com/verum-lang/verum/releases)
  dan ganti `/usr/local/bin/verum`.
- VPN perusahaan menulis ulang sertifikat — tidak terkait; LSP menggunakan stdio.

### `verum.lsp.verificationEngine` yang disetel ke `fast` atau `disabled` melewatkan penyempurnaan kompleks {#verum-lsp-verificationengine-set-to-fast-or-disabled-skips-complex-refinements}

Sudah semestinya — `fast` menggunakan anggaran verifikasi yang dikurangi untuk latensi interaktif,
sedangkan `disabled` menonaktifkan kueri penyempurnaan kursor (mengembalikan `unknown`).
Gunakan `auto` atau `balanced` untuk pemeriksaan penyempurnaan sehari-hari, atau `thorough` ketika
secara aktif membuktikan kewajiban yang lebih sulit. Lihat
[Verifikasi / perutean SMT](/id/docs/verification/smt-routing).

### Kewajiban `@verify(formal)` habis waktu saat mengetik {#verify-formal-obligations-time-out-while-typing}

`verum.lsp.validationMode` secara bawaan bernilai `quick` (anggaran ≤ 100 ms).
Untuk berkas aktif yang sedang Anda buktikan, naikkan ke `thorough` — mode ini
menerima batas atas 1 dtk dan mencoba ulang dengan taktik yang berbeda. Untuk anggaran
solver penuh, verifikasi saat build melalui `verum check` alih-alih
saat mengetik.

### Pesan galat "Cannot promote: escape analysis could not prove safety" {#cannot-promote-escape-analysis-could-not-prove-safety}

`Verum: Promote to &checked Reference` meminta kompilator meningkatkan
referensi CBGR ke tingkat nol-biaya. Jika analisis pelolosan (escape analysis) tidak dapat
membuktikan bahwa referensi bersifat lokal di stack, promosi ditolak.
Sebagai gantinya, gunakan `Verum: Add Runtime Check (Result<T, E>)`, yang membungkus
deref dalam hasil yang dapat gagal (fallible).

## Lihat juga {#see-also}

- **[LSP](/id/docs/tooling/lsp)** — rangkaian fitur tingkat protokol yang
  disajikan oleh ekstensi.
- **[CLI](/id/docs/tooling/cli)** — perintah yang dipanggil oleh tindakan tugas /
  run / test / debug.
- **[Instalasi](/id/docs/getting-started/installation)** — instal
  biner `verum` yang dijalankan oleh ekstensi.
- **[Verum Studio](/id/docs/tooling/studio)** — ruang kerja grafis yang menggunakan layanan bahasa bersama.
