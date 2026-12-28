---
sidebar_position: 7
title: Ekstensi VS Code
description: Verum untuk VS Code — penyorotan sintaks, LSP, inlay hint, debugger, dasbor profil.
locale: "id"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "84d0cc4bd553493e"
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

## Mulai cepat {#quick-start}

Buat satu berkas `.vr` di ruang kerja VS Code Anda untuk memastikan penyorotan, tipe hover, inlay hint, dan debugging `verum run` / `verum dap` berjalan ujung ke ujung:

```verum
/// Minimal file for verifying syntax highlighting, hover types, inlay hints,
/// and `verum run` / `verum dap` debugging in Verum for VS Code.
type BuildTarget is {
    name: Text,
    tier: Int,
};

fn describe(target: &BuildTarget) -> Text {
    f"{target.name} (tier {target.tier})"
}

fn main() {
    let target = BuildTarget { name: "api-service", tier: 1 };
    let label = describe(&target);
    assert_eq(label, "api-service (tier 1)");
    print(f"vscode workspace ready: {label}");
}
```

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
- Memulai atau meresolusi sesi debug dengan `type: verum` (`onDebugResolve:verum`).
- Menjalankan atau meresolusi tugas Verum (`onTaskType:verum`).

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
| `Verum: Run Current File` | `Cmd+Shift+R` / `Ctrl+Shift+R` | Menjalankan `verum run <file>` sebagai tugas VS Code (menambahkan `-- <args>` bila `verum.run.defaultArgs` tidak kosong). |
| `Verum: Run Test` | — | Menjalankan `verum test --filter <fn>` saat kursor berada pada deklarasi `fn`, atau `verum test` di seluruh proyek (`verum test` menemukan pengujian proyek dan tidak menerima argumen posisional `<file>`). |
| `Verum: Show Architecture` | — | Memfokuskan tampilan penjelajah `Verum Architecture` yang didukung oleh `verum/documentSnapshot`. |
| `Verum: Show Escape Analysis` | — | Menampilkan laporan analisis pelolosan (*escape analysis*) CBGR untuk sigil `&` di posisi kursor dengan memanggil `editor.action.showHover` (gelembung hover merender tingkat, mutabilitas, putusan pelolosan, dan ketersediaan promosi). Dipancarkan oleh tindakan kode LSP "View escape analysis details". |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` / `Ctrl+Alt+C` | Meminta `verum/promoteToChecked` untuk meningkatkan `&T` → `&checked T` disertai komentar bukti. |
| `Verum: Show Quick Fixes` | — | Memicu tindakan perbaikan cepat editor (termasuk cadangan pemeriksaan runtime saat promosi analisis pelolosan tidak tersedia). |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` / `Ctrl+Alt+R` | Meminta `verum/inferRefinement` untuk simbol di kursor. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` / `Ctrl+Alt+V` | Meminta `verum/validateRefinement` untuk validasi eksplisit satu kali atas penyempurnaan di posisi kursor. |
| `Verum: Profile Current File` | — | Meminta `verum/getProfile` untuk berkas aktif dan mengisi dasbor profil. |
| `Verum: Open Profile Dashboard` | — | Memfokuskan webview penjelajah `Verum Profile`. |
| `Verum: Show CBGR Performance Profile` | — | Menampilkan rincian CBGR dari profil berkas aktif. |
| `Verum: Show Verification Timing Availability` | — | Melaporkan apakah data pewaktuan verifikasi per fungsi tersedia untuk berkas aktif. |
| `Verum: Show Type Hierarchy` | — | Membuka tampilan hierarki tipe LSP untuk simbol di kursor. |
| `Verum: Find All References` | — | Membuka tampilan referensi LSP untuk simbol di kursor. |
| `Verum: Show Implementations` | — | Membuka tampilan implementasi LSP untuk simbol di kursor. |
| `Verum: Restart Language Server` | — | Menghentikan dan memulai ulang `verum lsp`. |
| `Verum: Show Language Server Status` | — | Mencatat status server saat ini ke saluran keluaran *Verum Language Server*. |
| `Verum: Format Document` | `Cmd+Shift+F` | Mendelegasikan ke `editor.action.formatDocument` melalui pemformat LSP. |

Verifikasi kontrak tingkat-fungsi (`verum.verifyFunction`) tidak diekspos oleh
server bahasa; gunakan `verum verify` dari CLI untuk kewajiban bukti seluruh
fungsi.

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
| `verum.lsp.enable` | `true` | Sakelar utama untuk server bahasa Verum. |
| `verum.lsp.serverPath` | `"verum"` | Jalur ke eksekutabel CLI `verum` (`verum lsp --transport stdio`). |
| `verum.lsp.validationMode` | `"quick"` | `quick` (batas < 100 ms) / `thorough` (< 1 dtk) / `complete` (menggunakan batas waktu terkonfigurasi). |
| `verum.lsp.enableRefinementValidation` | `true` | Aktifkan validasi penyempurnaan kursor eksplisit; diagnostik kompilator standar tetap independen. |
| `verum.lsp.showCounterexamples` | `true` | Lampirkan nilai saksi konkret pada galat penyempurnaan. |
| `verum.lsp.showInlayHints` | `true` | Tampilkan tipe yang disimpulkan dan petunjuk sisipan (inlay hint) LSP standar secara sebaris. |
| `verum.lsp.diagnosticDelay` | `200` ms | Penundaan debounce (`0`–`2000` ms) sebelum menyegarkan tampilan Architecture setelah penyuntingan. |
| `verum.lsp.smtTimeout` | `50` ms | Batas waktu verifikasi per kewajiban (`10`–`1000` ms) untuk validasi kursor langsung, diteruskan ke `verum lsp` (batas waktu saat build terpisah; lihat `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Singgah (*cache*) hasil kursor berdasarkan isi sumber, posisi, mode, dan konfigurasi. |
| `verum.lsp.cacheTtlSeconds` | `300` | TTL entri cache (`60`–`3600` dtk). Server menukar kapasitas/TTL secara langsung pada `workspace/didChangeConfiguration` — tanpa memulai ulang. |
| `verum.lsp.cacheMaxEntries` | `1000` | Kapasitas cache (`100`–`10000`). Saat diperkecil, entri terlama dikeluarkan. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Jumlah maksimum langkah jejak eksekusi (`1`–`20`) yang dilampirkan ke contoh penyangkal. |
| `verum.lsp.showBreakingFixes` | `true` | Sertakan perbaikan cepat yang mungkin merusak pemanggil yang sudah ada. |
| `verum.lsp.trace.server` | `"off"` | `off` / `messages` / `verbose` mencatat lalu lintas LSP ke saluran keluaran. |

:::note{title="Pengaturan ekstensi vs. opsi inisialisasi server LSP"}
`verum lsp` menerima kunci sisi server tambahan di `initializationOptions`
LSP dan `workspace/didChangeConfiguration` — termasuk `verificationEngine`
(`"auto"` / `"fast"` / `"balanced"` / `"thorough"` / `"disabled"`),
`verificationTimeout` (yang menerima `smtTimeout` sebagai alias),
`lint.{enabled, profile, binary}`, dan `fmt.{enabled, binary}` (lihat
[LSP → Konfigurasi](/id/docs/tooling/lsp#configuration)). Skema ekstensi
VS Code saat ini mendeklarasikan `verum.lsp.smtTimeout` di atas dan tidak
mendeklarasikan pengaturan `verum.lsp.verificationEngine`,
`verum.lsp.verificationTimeout`, `verum.lint.*`, atau `verum.fmt.*`; di dalam
VS Code, kenop sisi server tersebut tetap berada pada bawaan `verum lsp`
(`verificationEngine: "auto"`, `lint.enabled: true`, `fmt.enabled: true`).
:::

### CBGR {#cbgr}

| Pengaturan | Bawaan | Arti |
|------------|--------|------|
| `verum.cbgr.enableProfiling` | `false` | Aktifkan estimasi CBGR terperinci dari server bahasa (target `< 15 ns` per pemeriksaan). |
| `verum.cbgr.showOptimizationHints` | `false` | Inlay hint opsional pada setiap referensi `&` yang menyarankan promosi ke `&checked T`. Nonaktif secara bawaan; gelembung hover sudah menampilkan informasi ini sesuai permintaan. |

### Verifikasi {#verification}

| Pengaturan | Bawaan | Arti |
|------------|--------|------|
| `verum.verification.showCostWarnings` | `true` | Peringatkan ketika satu kewajiban melampaui ambang batas lambat. |
| `verum.verification.slowThresholdMs` | `5000` | Ambang batas verifikasi lambat (`100`–`60000` ms). |

### Code lens, run, pemformatan, dan debug {#code-lens-run-formatting-and-debug}

| Pengaturan | Bawaan | Arti |
|------------|--------|------|
| `verum.codeLens.enable` | `true` | Semua code lens aktif/nonaktif. |
| `verum.codeLens.showRunButton` | `true` | "▶ Run" di atas `fn main`. |
| `verum.codeLens.showTestButton` | `true` | "▶ Test" di atas `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Jumlah referensi di atas simbol tingkat atas. |
| `verum.run.defaultArgs` | `[]` | Argumen baris perintah bawaan yang diteruskan setelah `--` oleh `Verum: Run Current File`. |
| `verum.formatting.enable` | `true` | Aktifkan pemformatan melalui server bahasa Verum (gunakan `editor.formatOnSave` untuk memformat saat menyimpan). |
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
  primer (`type` / `where` / `using`), alur kendali, async, bukti, dan
  pengubah kepemilikan (`ref` / `move`) — dicocokkan secara menyeluruh.
  Deklarasi bergaya Rust `struct` / `enum` / `trait` dan makro `!`
  **bukan** sintaks Verum dan tidak disorot sebagai kata kunci Verum.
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
| `sql` / `regex` / `json` / `html` / `url` / `date` | Kerangka literal bertanda |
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

Pencocok masalah `$verum` mencocokkan header diagnostik berkurung siku
berbentuk `(error|warning|info)[A-Z\d+]: …` yang diikuti oleh
`--> file.vr:L:C`. Karena CLI Verum saat ini memformat kode diagnostik di
dalam kurung sudut (misalnya `error<E400>: …`), pencocokan keluaran tugas
hanya menangkap baris berkurung siku; gunakan diagnostik LSP langsung di
panel Problems atau tautan terminal ekstensi yang dapat diklik
(`file.vr:L:C`) untuk melompat langsung ke galat CLI.

## Pemecahan masalah {#troubleshooting}

### Bilah status menampilkan `Verum: Error` {#status-bar-shows-verum-error}

Server LSP gagal dimulai. Periksa saluran keluaran *Verum Language Server*
untuk melihat stderr yang sebenarnya. Penyebab paling mungkin:

- `verum` tidak ada di `$PATH` — perbaiki `verum.lsp.serverPath`.
- Versi `verum` terlalu lama untuk tata bahasa dalam berkas Anda — unduh ulang
  biner dari [GitHub Releases](https://github.com/verum-lang/verum/releases)
  dan ganti `/usr/local/bin/verum`.
- VPN perusahaan menulis ulang sertifikat — tidak terkait; LSP menggunakan stdio.

### Validasi penyempurnaan kursor mengembalikan `unknown` atau melewatkan penyempurnaan kompleks {#cursor-refinement-validation-returns-unknown-or-skips-complex-refinements}

Ketika validasi kursor langsung mengembalikan `unknown` untuk suatu
penyempurnaan kompleks, naikkan `verum.lsp.validationMode` dari `"quick"`
(< 100 ms) ke `"thorough"` (< 1 dtk) atau `"complete"`, dan tingkatkan
`verum.lsp.smtTimeout` (bawaan `50` ms, hingga `1000` ms). Pada klien LSP
kustom yang mengonfigurasi `verificationEngine` secara langsung, perhatikan
bahwa `"fast"` menggunakan anggaran yang dikurangi dan `"disabled"`
mematikan kueri worker (selalu mengembalikan `unknown`). Untuk anggaran
solver penuh, jalankan `verum verify` dari CLI. Lihat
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
Sebagai gantinya, gunakan `Verum: Show Quick Fixes` untuk menyisipkan cadangan
pemeriksaan runtime bila tersedia untuk referensi tersebut.

## Lihat juga {#see-also}

- **[LSP](/id/docs/tooling/lsp)** — rangkaian fitur tingkat protokol yang
  disajikan oleh ekstensi.
- **[CLI](/id/docs/tooling/cli)** — perintah yang dipanggil oleh tindakan tugas /
  run / test / debug.
- **[Instalasi](/id/docs/getting-started/installation)** — instal
  biner `verum` yang dijalankan oleh ekstensi.
- **[Verum Studio](/id/docs/tooling/studio)** — ruang kerja grafis yang menggunakan layanan bahasa bersama.
