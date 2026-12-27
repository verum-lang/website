---
sidebar_position: 4
title: LSP
description: Language Server Protocol 3.17 — diagnostik, pelengkapan, hover, contoh penyangkal penyempurnaan, petunjuk CBGR.
locale: "id"
canonicalId: "tooling/lsp"
canonicalSha256: "0954b911e8920d91"
slug: "/id/docs/tooling/lsp"
---

# Server Bahasa {#language-server}

`verum lsp` menjalankan server **Language Server Protocol 3.17** melalui
stdin/stdout secara bawaan, dan juga mendukung `--transport socket --port <PORT>`
(TCP pada `127.0.0.1`) serta `--transport pipe` (soket domain Unix
`/tmp/verum-lsp.sock` atau pipa bernama Windows `\\.\pipe\verum-lsp`). Setiap editor
utama dapat terhubung. Server berbagi infrastruktur pengindeksannya dengan
[Studio](/id/docs/tooling/studio) dan REPL.

## Mulai cepat {#quick-start}

Buka berkas mandiri ini di editor mana pun yang mendukung LSP untuk memeriksa tanda tangan hover penyempurnaan, tingkat pinjaman CBGR, dan diagnostik langsung dari `verum lsp`:

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## Verifikasi pengaturan LSP Anda dalam 60 detik {#verify-lsp-in-60-seconds}

1. **Pastikan biner server berjalan:** jalankan `verum lsp --help` dan pastikan editor Anda mengarah ke eksekutabel `verum` yang sama pada `PATH` (gunakan `verum doctor` untuk memeriksa ketersediaan metadata stdlib).
2. **Periksa mode transpor:** sebagian besar editor meluncurkan `verum lsp` melalui stdio; untuk penelusuran kesalahan jarak jauh atau inspeksi manual, teruskan `--transport socket --port 9257` atau `--transport pipe`.
3. **Inspeksi cakupan analisis langsung:** arahkan kursor ke simbol prelud (`List`, `Maybe`) atau impor `mount core.*`. Jika diagnostik melaporkan metadata stdlib hilang di host mandiri, pastikan artefak `.core_metadata` tertanam pada biner rilis dalam keadaan utuh.
4. **Sesuaikan mode skrip vs modul:** berkas tanpa frontmatter `#!` atau `// /// script` menggunakan sintaks modul secara bawaan; buka skrip awal tingkat atas dengan `languageId: "verum-script"` atau tambahkan header skrip.
5. **Konfirmasi pemeriksaan seluruh proyek:** LSP memeriksa buffer terbuka dan deklarasi dependensi yang dirujuk untuk umpan balik berlatensi rendah; jalankan `verum check` atau `verum verify` dari CLI untuk penerimaan build dan kontrak proyek penuh.

## Fitur {#features}

### Diagnostik {#diagnostics}

Dokumen terbuka diurai dan diperiksa tipenya terhadap generasi sumber
proyek yang ditangkap. Layanan ini berbagi resolusi kandidat modul, visibilitas ekspor,
resolusi impor, dan persiapan deklarasi dengan kompilator. Oleh karena itu, tipe proyek,
fungsi, alias, dan ekspor ulang memasok diagnostik, pelengkapan nama
yang diimpor, hover, dan navigasi definisi dari registri sumber yang sama.

Berkas sumber yang diawali dengan `#!` (toleran terhadap UTF-8 BOM) atau blok
frontmatter sebaris `// /// script` dianalisis sebagai skrip. Pernyataan
tingkat atasnya menggunakan cakupan skrip kompilator, dan diagnostik mempertahankan posisi
sumber aslinya. Ketika blok frontmatter `// /// script` ... `// ///`
mendeklarasikan dependensi `path` lokal — baik dalam bentuk array-of-tables
(`dependencies = [{ name = "helper", path = "./helper" }]`) maupun bentuk tabel
(`[dependencies]` / `helper = { path = "./helper" }`) — server bahasa
mengekstrak dan meresolusi modul lokal tersebut secara otomatis untuk diagnostik, hover,
pelengkapan, dan go-to-definition tanpa memerlukan `verum.toml`. Berkas
tanpa header skrip menggunakan sintaks modul secara bawaan. Klien dapat secara eksplisit
membuka entri dengan `languageId: "verum-script"` untuk mengizinkan pernyataan tingkat atas,
atau `"verum"` untuk mempertahankan deklarasi sumber. Mode tersebut melekat pada
dokumen tersebut, berpartisipasi dalam revisi proyek, dan bertahan melintasi suntingan inkremental.
Mode itu tidak mengotorisasi sintaks skrip dalam berkas yang diimpor. Untuk mengubah mode,
tutup dan buka kembali dokumen dengan ID bahasa yang sesuai. Studio
mengekspos kebijakan bersama ini dalam opsi eksekusinya.

Manifes `Verum.toml` atau `verum.toml` memasok nama cog dan dependensi
jalur lokal, serta memilih `src/` sebagai root sumber ketika direktori tersebut ada.
Tanpa manifes, direktori ruang kerja tetap menjadi root sumber. Buffer terbuka
menimpa isi disk yang ditangkap. Perubahan pada isi dependensi efektif memeriksa ulang konsumen yang terbuka,
termasuk konsumen yang versi dokumennya belum berubah. Membuka atau menutup
sumber tersimpan yang tidak berubah menggunakan ulang analisis dokumen lain. Menutup
dependensi yang disunting dalam tata letak sumber memulihkan isi disknya dan membatalkan validitas
konsumen ketika isi tersebut berbeda. Menutup berkas yang belum pernah disimpan menghapus
deklarasinya dari generasi. Penggunaan ulang didasarkan pada data modul aktual yang dibaca oleh
pemeriksa, termasuk pencarian yang gagal dan alias. Suntingan yang tidak terkait dapat mempertahankan
pemeriksaan yang telah selesai sambil memajukan tanda terima generasi proyeknya. Ekspor ulang,
perubahan deklarasi yang diamati, dan impor yang baru dapat diresolusi membatalkan penggunaan ulang tersebut;
pemindaian katalog secara konservatif bergantung pada keseluruhan katalog. Pemberitahuan pemantau berkas dan permintaan analisis juga
mendeteksi sumber disk dan manifes yang berubah.

Entri terbuka di dalam proyek tetapi di luar root sumber yang dikonfigurasi juga
berpartisipasi dalam analisis. Kepemilikan modul relatif-proyek dan byte buffer
persisnya memasuki generasi sumber yang sama; layanan tidak perlu
menyimpannya terlebih dahulu atau mencari direktori tambahan. Entri ini berpartisipasi
selama terbuka. Impor, tipe, dan navigasi menggunakan registri yang sama seperti sumber
proyek reguler. Dua berkas sumber yang mengklaim modul yang sama ditolak sebagai
ambigu; tidak ada berkas yang menimpa yang lain. Mode skrip eksplisit tidak
memintas aturan ini atau mengizinkan entri menggantikan modul pustaka terpasang.
Kepemilikan modul dipertahankan saat namespace proyek dikonfigurasi. Modul
lokal dan dependensi dengan akhiran yang sama mempertahankan identitas yang berbeda;
permintaan relatif yang ambigu harus dikualifikasikan alih-alih memilih salah satu berdasarkan
urutan pendaftaran.

Setiap himpunan diagnostik yang diterbitkan menyertakan versi dokumennya; permintaan snapshot
juga mengembalikan hash generasi proyek yang diturunkan dari sumber efektif, konfigurasi
proyek, dan identitas pustaka. Versi dokumen dan inkarnasi pembukaan ulang
tetap menjadi penjaga publikasi yang terpisah. Generasi diagnostik yang kedaluwarsa tidak dapat menggantikan
hasil saat ini. `verum/getProfile` melaporkan pemeriksaan proyek yang selesai dalam
`compilationMetrics.projectChecks`, sehingga penggunaan ulang dokumen yang tidak berubah dapat diamati. Posisi menggunakan kolom UTF-16 LSP, termasuk karakter
non-BMP dan akhiran baris CRLF. Tanpa root ruang kerja, analisis tetap
bersifat lokal terhadap modul.

CLI rilis memasok metadata tipe pustaka standar tertanamnya ke layanan
ini. Impor pustaka menggunakan proyeksi ekspor-modul dan pemeriksa tipe milik
kompilator, termasuk kepemilikan deklarasi, visibilitas publik, konstanta, dan nilai
statis. Snapshot menyertakan `library_metadata.sha256`; identitas artefak juga
berpartisipasi dalam hash generasi proyek. Simbol pustaka tanpa teks sumber
menyediakan informasi tipe tanpa lokasi navigasi yang dibuat-buat.

Host mandiri dapat memasok artefak `.core_metadata` rilis yang cocok.
Tanpanya, `analysis_scope` melaporkan analisis dengan bawaan (builtins). Cog biner
yang terpasang di registri tidak dimuat oleh layanan editor. Penyemaian protokol
menyeluruh (blanket protocol) khusus-sumber tetap menjadi tanggung jawab kompilator. Daftar diagnostik kosong mencakup
badan modul terbuka dan deklarasi dependensi yang tersedia,
bukan setiap badan dependensi atau kontrak seluruh proyek. Gunakan pemeriksa
proyek CLI untuk penerimaan build. Lint disk opsional hanya berjalan ketika sumber
tersimpan cocok dengan buffer; validasi penyempurnaan kursor adalah permintaan terpisah.

Rentang diagnostik dimiliki oleh berkas dan revisi sumber yang menghasilkannya.
Kesalahan yang ditemukan saat mengimpor dependensi diterbitkan untuk dependensi tersebut,
termasuk berkas tertutup; respons penarikan diagnostik menyertakannya sebagai laporan
dokumen terkait. Snapshot dokumen mengeksposnya dalam `dependency_diagnostics`, dengan
URI sumber dan SHA-256, secara terpisah dari diagnostik untuk buffer saat ini.
Kolom Unicode menggunakan koordinat UTF-16 LSP.

Permintaan `verum/documentSnapshot` dan `verum/projectSnapshot` mengekspos deklarasi
yang sama ini, pengikatan teresolusi, hash sumber, revisi proyek, dan masalah
penangkapan ke Studio, tampilan Arsitektur VS Code, dan alat agen yang ditinjau. Penangkapan
sumber dibatasi hingga 4.096 berkas, 512 KiB per berkas, dan total 64 MiB; melebihi
batas melaporkan analisis tidak tersedia alih-alih mempertahankan generasi yang lebih lama.
Direktori pustaka-sumber eksplisit dapat dipasok melalui peta startup
`initializationOptions.libraryRoots` dari nama cog ke root sumber absolut.
Pemilihan fitur build kustom, mount relatif-berkas, dan pemuatan arsip biner
tetap menjadi tanggung jawab build kompilator.

### Pohon sintaks IDE nirhilang {#lossless-ide-syntax-tree}

Dokumen terbuka diurai melalui pipeline pohon sintaks inkremental nirhilang
(`LosslessParser` / `EventBasedParser` dengan `AstSink`), yang mempertahankan
teks sumber bolak-balik secara verbatim di samping AST semantik yang digunakan untuk diagnostik,
navigasi, dan pemfaktoran ulang.

Deklarasi protokol di setiap ejaan permukaan — `protocol`,
`context protocol`, `context type ... is protocol`, `type ... is protocol`, dan
`unsafe type ... is protocol` — didelegasikan langsung ke tata bahasa kompilator
kanonik alih-alih parser tereduksi yang terpisah. Baik pohon sintaks konkret
nirhilang maupun pembawa protokol `TypeDecl` kanonik yang diturunkan mempertahankan identitas
`FileId` persis, span akurat per byte, atribut luar terdepan yang bersebelahan
(seperti `@cfg` dan `@deprecated`), pengubah visibilitas (termasuk `public(in ...)`
yang dibatasi), parameter generik, batas `extends`, klausa `where` dan
`where meta`, tipe dan konstanta terkait, serta tanda tangan metode
konteks. Ketika pemulihan sintaks berjalan di dalam deklarasi protokol yang cacat,
setiap diagnostik parser yang dipulihkan dipancarkan pada span token bermasalahnya yang tepat.

### Navigasi kode {#code-navigation}

- **Buka definisi / deklarasi / definisi tipe / implementasi.**
- **Temukan referensi** — termasuk pengiriman metode protokol.
  Untuk fungsi yang di-mount, server mengikuti deklarasi melintasi berkas
  terbuka, termasuk pemanggilan melalui alias impor. Pengikatan lokal dengan
  nama yang sama dimiliki oleh deklarasi yang berbeda.
- **Simbol dokumen** — pohon item tingkat atas yang dapat diciutkan.
- **Simbol ruang kerja** — pencarian fuzzy di seluruh cog.
- **Sorotan & tautan dokumen** — penyorotan simbol yang sama dan tautan
  `mount` yang dapat diklik.
- **Rentang pemilihan & pelipatan** — perluas/ciutkan pilihan yang sadar sintaks dan
  pelipatan kode.
- **Hierarki panggilan** — siapa yang memanggil fungsi ini, siapa yang dipanggilnya.
- **Hierarki tipe** — siapa yang mengimplementasikan protokol ini, siapa yang memperluas protokol itu.
- **Code lens & nilai debug sebaris** — titik masuk yang dapat dijalankan dan inspeksi
  nilai debugger.

### Penyuntingan {#editing}

- **Pelengkapan** — sadar konteks, metode protokol setelah `.`,
  pelengkapan pola di `match`, item modul setelah `mount`.
  Argumen atribut dengan himpunan nilai yang diizinkan terbatas memancarkan cuplikan
  pilihan LSP: mengetik `@inline(` menawarkan `always | never | hint
  | release` secara sebaris; `@repr(` menawarkan `C | packed | transparent |
  cache_optimal`; `@optimize(` menawarkan `none | size | speed |
  balanced`; `@device(` menawarkan `cpu | gpu`.
- **Bantuan tanda tangan** — petunjuk argumen langsung saat Anda mengetik pemanggilan.
- **Hover** — tipe lengkap, penyempurnaan, kontrak, atribut, komentar
  dokumentasi, dan properti **efektif** yang dihitung (mis. "dipromosikan ke
  `&checked`").
- **Petunjuk sebaris (Inlay hints)**:
  - Tipe terinferensi pada pengikatan `let`.
  - Tingkat CBGR (`&T` → `&checked T` setelah promosi).
  - Bit kapabilitas (`Database with [Read]`).
  - Klausa konteks `using [...]` (saat implisit).
  - Predikat penyempurnaan (saat terinferensi).
- **Ubah nama** — sadar simbol, menghormati visibilitas.
  Untuk fungsi yang di-mount, buka berkas pengimpor sebelum mengubah nama
  deklarasi. Jika grafik proyek mengidentifikasi pengimpor yang tertutup,
  server menolak pengubahan nama untuk menghindari suntingan parsial. Server juga menolak
  suntingan ambigu dan perubahan yang akan menimpa alias impor lokal.
- **Tindakan kode**:
  - Impor otomatis.
  - Turunkan metode protokol yang hilang.
  - Tambahkan anotasi `@verify(...)`.
  - Pisahkan / gabungkan lengan `match`.
  - Promosikan ke `&checked` jika pembuktian berhasil.
  - Konversi `if let` ke `match`.
  - Perluas makro secara sebaris.
  - "Ekstrak fungsi" dengan propagasi `using [...]` otomatis.

### Pemformatan {#formatting}

- **Pemformatan berkas penuh, rentang, dan saat mengetik** (dipicu pada `}`, `;`, `\n`, dan
  `>` untuk pipeline `|>`) melalui `verum fmt` (dengan cadangan dalam-LSP ketika
  `fmt.enabled` bernilai `false`).
- Dapat dikonfigurasi melalui `[fmt]` (atau `[format]`) di `verum.toml` atau `.verum.toml`:

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### Pemfaktoran ulang {#refactoring}

- **Ekstrak fungsi / variabel.**
- **Sebariskan fungsi / variabel.**
- **Konversi bentuk penyempurnaan** — sebaris ↔ tingkat-tipe ↔
  klausa `requires` polos.
- **Angkat / turunkan** — pindahkan pengikatan ke atas atau ke bawah struktur blok.
- **Desugar** — `if let Some(x) = … else { return }` ↔
  `let Some(x) = … else { return };` ↔ `let x = …?;`.

### Token semantik {#semantic-tokens}

Penyorotan sintaks berbutir halus berdasarkan analisis statis:

- Membedakan variabel **tidak terpakai** / bermutasi / dipindahkan.
- Mewarnai **referensi berkapabilitas** secara berbeda.
- Menunjukkan jalur kode **terverifikasi** vs tidak terverifikasi.
- Nuansa berbeda untuk fungsi **murni** versus fungsi yang menggunakan konteks
  atau memiliki efek samping.

## Konfigurasi {#configuration}

Server menghormati setiap opsi konfigurasi yang dikirim klien melalui
`initializationOptions` (saat startup) **dan** melalui
`workspace/didChangeConfiguration` (langsung, tanpa mulai ulang). Objek
bersarang `{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }`
yang dikirim melalui `workspace/didChangeConfiguration` diratakan ke kunci
`LspConfig` yang sama seperti yang ditunjukkan di bawah ini.

### Kunci `initializationOptions` {#initializationoptions-keys}

| Kunci | Tipe | Bawaan | Tujuan |
|-----|------|---------|---------|
| `enableRefinementValidation` | bool | `true` | Sakelar utama untuk diagnostik penyempurnaan. |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | Tenggat per pemanggilan: 100 ms, 1 dtk, atau `verificationTimeout` yang dikonfigurasi. |
| `showCounterexamples` | bool | `true` | Sertakan contoh penyangkal konkret dalam diagnostik. |
| `maxCounterexampleTraces` | int | `5` | Batas langkah jejak eksekusi dalam contoh penyangkal. |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | Strategi verifikasi agnostik-solver untuk validasi penyempurnaan kursor (`"disabled"` menonaktifkan kueri worker dan mengembalikan `unknown`). |
| `verificationTimeout` | int (ms) | `50` | Batas waktu verifikasi per kueri untuk validasi kursor langsung (juga menerima alias `smtTimeout`). |
| `cacheValidationResults` | bool | `true` | Simpan cache kueri verifikasi agar penyempurnaan yang tidak berubah tidak dijalankan ulang. |
| `cacheTtlSeconds` | int | `300` | TTL entri cache. |
| `cacheMaxEntries` | int | `1000` | Kapasitas cache. Saat diperkecil, entri tertua dikeluarkan. |
| `cbgrEnableProfiling` | bool | `false` | Aktifkan instrumentasi pemrofilan runtime CBGR. |
| `cbgrShowOptimizationHints` | bool | `false` | Petunjuk sebaris CBGR opt-in (lencana `0ns` / `~1.5ns`). |
| `verificationShowCostWarnings` | bool | `true` | Terbitkan diagnostik ketika fungsi lambat diverifikasi. |
| `verificationSlowThresholdMs` | int | `5000` | Ambang batas di atasnya fungsi dianggap "lambat". |
| `lint.enabled` | bool | `true` | Jalankan `verum lint` pada dokumen tersimpan selama publikasi diagnostik (alias datar: `lintEnabled`). |
| `lint.profile` | string \| null | `null` | `--profile NAME` opsional yang diteruskan ke `verum lint` (alias datar: `lintProfile`). |
| `lint.binary` | string \| null | `null` | Jalur eksplisit ke biner `verum` untuk linting (`null` menggunakan `PATH`; alias datar: `lintBinary`). |
| `fmt.enabled` | bool | `true` | Arahkan `textDocument/formatting` melalui `verum fmt` (`false` kembali ke pemformat dalam-LSP; alias datar: `fmtEnabled`). |
| `fmt.binary` | string \| null | `null` | Jalur eksplisit ke biner `verum` untuk pemformatan (`null` menggunakan `PATH`; alias datar: `fmtBinary`). |
| `libraryRoots` | Record\<string, string\> | `{}` | Peta startup opsional dari nama cog ke direktori root sumber absolut untuk pustaka sumber. |

Server menerapkan kunci-kunci ini sekali pada waktu `initialize` dan menerapkannya kembali
setiap kali melihat `workspace/didChangeConfiguration`. Cache
di-`resize` di tempat — entri hangat tetap bertahan ketika kapasitas baru
memungkinkan. Perhatikan bahwa `verum_lsp` membaca konfigurasinya dari `initializationOptions`
LSP dan `workspace/didChangeConfiguration`, bukan dari bagian
`[lsp]` di `verum.toml`.

### Penimpaan sisi editor (VS Code) {#editor-side-overrides-vs-code}

Ekstensi VS Code menyumbangkan setelan `verum.*` berikut di `settings.json`
serta meneruskan kunci-kunci sisi servernya saat startup dan pada perubahan
konfigurasi langsung:

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="Skema VS Code vs. opsi inisialisasi LSP lengkap"}
`verum.lsp.smtTimeout` diteruskan sebagai `smtTimeout` (yang diterima oleh
`verum lsp` bersama `verificationTimeout`). Kunci sisi server tambahan
`verificationEngine`, `verificationTimeout`, `lint.*`, `fmt.*`, dan
`libraryRoots` diterima langsung oleh `verum lsp` melalui `initializationOptions`
LSP (misalnya di Neovim atau klien LSP kustom) alih-alih dideklarasikan sebagai
setelan di manifes ekstensi VS Code.
:::

### Metode JSON-RPC `verum/*` kustom — arsitektur {#custom-verum-json-rpc-methods-architecture}

Metode `verum/*` yang didukung tercantum di bawah [Ekstensi LSP kustom](#custom-lsp-extensions). Jalur pemanggilannya adalah:

1. Klien mengirim `verum/validateRefinement` (atau sejenisnya) melalui
   transpor stdio / TCP / pipe.
2. Router LSP mengirimkan ke metode asinkron `handle_*` yang cocok,
   yang didaftarkan melalui rantai metode kustom standar.
3. Penangan penyempurnaan menangkap dokumen terbuka dan menganalisis sumber yang persis itu.
   Validasi mengirim pekerjaan SMT ke thread `verum-smt-worker` khusus. Respons
   ditolak jika dokumen diubah, ditutup, atau dibuka kembali selama analisis.
4. Thread worker secara eksklusif memiliki konteks adaptor-solver; ia mengembalikan
   `SmtCheckResult` melalui `tokio.sync.oneshot`. Hanya tipe `Send`
   yang melintasi batas await.
5. `getEscapeAnalysis` dan `getProfile` tidak menyentuh lapisan SMT — keduanya berjalan di
   konteks asinkron penangan secara langsung.

Permukaan sisi klien pelengkap:

- `verum.showEscapeAnalysis` (perintah VS Code) memosisikan ulang kursor
  dan memanggil `editor.action.showHover` — gelembung hover sudah
  berisi markdown CBGR lengkap yang dikembalikan server.
- Perbaikan cepat / promosikan-ke-checked juga tersedia melalui
  `textDocument/codeAction` standar, yang sudah diarahkan oleh LSP.
- Perintah CLI `verum profile` / `verum verify --profile` tetap menjadi
  titik masuk non-interaktif.

## Integrasi editor {#editor-integration}

### VS Code {#vs-code}

Pasang [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) dari Marketplace atau jalankan perintah berikut di terminal. Ekstensi ini memerlukan VS Code 1.150 atau yang lebih baru.

```bash
code --install-extension MaximSereda.verum-vscode
```

Fitur khusus ekstensi VS Code:

- Penjelajah contoh penyangkal sebaris.
- Code lens "Run test at cursor".
- Validasi penyempurnaan kursor eksplisit dengan hasil tak-inkonklusif yang berbeda.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### IDE JetBrains {#jetbrains-ides}

Pasang plugin **Verum** dari marketplace. Plugin ini mendaftarkan
klien LSP asli dan mengekspos perbaikan cepat khusus Verum di
menu intention IntelliJ.

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / editor apa pun yang mendukung LSP {#kate-sublime-any-lsp-capable-editor}

Pengaturan LSP generik: perintah `verum lsp`, penanda root `verum.toml`,
jenis berkas `.vr`.

## Ekstensi LSP kustom {#custom-lsp-extensions}

Di luar LSP 3.17 standar, server Verum mengarahkan metode JSON-RPC berikut:

| Metode                       | Tujuan                                                                                                      |
|------------------------------|-------------------------------------------------------------------------------------------------------------|
| `verum/stdlibSource`         | Mengembalikan teks sumber pustaka standar tertanam untuk URI modul `core.*` (digunakan untuk pergi-ke-definisi ke dalam stdlib). |
| `verum/validateRefinement`   | Memvalidasi penyempurnaan pada posisi kursor; mengembalikan `{ status, valid, diagnostics, performance_ms }` dengan contoh penyangkal dan suntingan perbaikan cepat. |
| `verum/promoteToChecked`     | Meningkatkan `&T` → `&checked T` dengan komentar bukti; mengembalikan `TextEdit` untuk diterapkan.          |
| `verum/inferRefinement`      | Menginferensi tipe penyempurnaan terketat untuk suatu simbol dari penggunaannya; mengembalikan `{ inferred_type, confidence, usages, edits }`. |
| `verum/getEscapeAnalysis`    | Laporan analisis pelolosan CBGR untuk sigil referensi di bawah kursor; mengembalikan `{ markdown, range, sigil, tier, derefCostNs, promotable }`. |
| `verum/getProfile`           | Mengembalikan ringkasan pemrofilan kompilasi / CBGR per dokumen yang di-cache yang digunakan oleh webview dasbor. |
| `verum/documentSnapshot`     | Mengembalikan `verum-document-analysis/1` untuk dokumen terbuka (hash sumber, versi, diagnostik, deklarasi, konteks, mount, diagnostik dependensi). |
| `verum/documentEvidence`     | Mengembalikan bukti verifikasi dan analisis terstruktur untuk snapshot dokumen terbuka.                     |
| `verum/projectSnapshot`      | Mengembalikan `verum-project-analysis/1` di seluruh dokumen terbuka dan dependensi sumber (`coverage: "open-documents-and-source-dependencies"`), termasuk topologi impor dan metadata pustaka. |
| `verum/checkSnapshot`        | Memeriksa dokumen terbuka (jalur hangat) atau draf sumber alternatif sementara sambil memulihkan buffer terbuka saat kembali. |

Metode-metode ini didaftarkan melalui rantai metode kustom layanan
LSP. Sesi adaptor-SMT yang menggerakkan metode penyempurnaan
berjalan pada thread OS khusus (`verum-smt-worker`)
yang terisolasi dari runtime asinkron, sehingga future yang melintasi
batas `Send` tidak pernah menangkap tipe pengikatan adaptor non-`Send`.

## Revisi analisis dan hasil verifikasi {#analysis-revisions-and-verification-outcomes}

`verum/documentSnapshot` menerima `{ textDocument: { uri }, version }` dan mengembalikan
`verum-document-analysis/1`: hash sumber persis, versi, diagnostik kompilator,
rentang deklarasi, kebutuhan konteks, dan mount. Versi yang tidak cocok
ditolak dengan `ContentModified`. `verum/documentEvidence` memeriksa bukti
terstruktur untuk snapshot dokumen terbuka, dan `verum/checkSnapshot` memeriksa baik
buffer terbuka hangat maupun draf sumber sementara sambil memulihkan buffer
terbuka saat keluar. `verum/projectSnapshot` mengembalikan `verum-project-analysis/1`
di seluruh dokumen terbuka dan dependensi sumber dengan
`coverage: "open-documents-and-source-dependencies"`; ini bukan bukti seluruh
proyek. [Studio](./studio.md) dan [ekstensi VS Code](./vscode-extension.md)
mengkonsumsi proyeksi bersama ini.

Metode penyempurnaan menggunakan bidang snake_case: `text_document`, `include_proof`,
`inferred_type`, dan `performance_ms`. Dokumen harus terbuka dalam sesi LSP.
`verum/validateRefinement` melaporkan salah satu dari:

| Status | Arti |
|--------|---------|
| `valid` | Kewajiban penyempurnaan yang dipilih telah diselesaikan. |
| `invalid` | Contoh penyangkal ditemukan untuk kewajiban tersebut. |
| `unknown` | Validasi dinonaktifkan, tidak didukung oleh worker yang dipilih, melewati batas waktu, atau tidak meyakinkan. |
| `not_applicable` | Tidak ada kewajiban penyempurnaan yang didukung yang ditemukan di kursor. |

Bidang kompatibilitas `valid` bernilai true hanya untuk status `valid`. Kewajiban
yang tidak ada, hasil yang hilang, atau batas waktu habis tidak boleh disajikan sebagai bukti.
Cache validasi terikat pada isi sumber, posisi kursor, mode, dan
konfigurasi. Hasil yang tidak meyakinkan tidak di-cache. Menyetel
`verificationEngine` ke `"disabled"` menghasilkan `unknown` alih-alih mengklaim
validitas. Operasi kursor ini tidak menetapkan kebenaran seluruh fungsi atau
seluruh proyek; gunakan perintah verifikasi untuk kewajiban tersebut.

## Kinerja {#performance}

Server bahasa menggabungkan tiga mekanisme inkremental agar penyuntingan tetap
responsif pada ruang kerja besar:

- **Sidik jari antarmuka deklarasi-vs-badan**: Setiap modul menghitung
  hash tak-peka-span dari deklarasi yang diekspornya secara terpisah dari badan
  fungsi. Suntingan hanya-badan dalam dependensi menggunakan ulang hasil pemeriksaan tipe
  yang di-cache untuk konsumen yang tidak berubah dan menyegarkan span definisi di tempat tanpa
  memeriksa ulang tipe modul dependen; perubahan tanda tangan atau ekspor memeriksa ulang
  konsumen yang terdampak.
- **Worker verifikasi malas (lazy)**: Thread worker verifikasi latar belakang
  khusus dimunculkan secara malas pada permintaan validasi penyempurnaan pertama alih-alih
  selama startup server, menjaga waktu cold-start tetap rendah untuk penyuntingan biasa.
  Kueri penyempurnaan menghormati tenggat per pemanggilan dan menggunakan ulang hasil yang di-cache pada
  sumber dan setelan yang identik; batas waktu habis tidak pernah dihitung sebagai
  keberhasilan verifikasi.
- **`CoreMetadataIndex` `VRMETA2` terpecah (sharded)**: Metadata tipe pustaka standar
  dimuat dari sidecar `VRMETA2` terpecah yang hanya mendekode direktori modul
  di awal (tanpa salinan untuk metadata rilis tertanam) dan mendekode
  pecahan modul stdlib individual sesuai permintaan saat impor merujuknya.

## Pencatatan log dan diagnostik {#logging-and-diagnostics}

Karena `stdout` dan `stderr` membawa aliran JSON-RPC LSP dalam mode stdio,
`verum lsp` menambahkan log pelacakan server ke `/tmp/verum-lsp.log`:

```bash
tail -f /tmp/verum-lsp.log
```

Anda juga dapat menyetel tingkat pelacakan LSP editor ke `"verbose"` untuk memeriksa
pesan JSON-RPC, pewaktuan permintaan, rasio hit cache, dan keputusan worker
verifikasi secara langsung di panel keluaran editor Anda.

## Ketangguhan terhadap masukan adversari {#robustness-against-adversarial-input}

LSP berjalan di dalam proses editor atau sebagai subproses server
berumur panjang; panic di penangan permintaan mana pun mematikan koneksi
server bahasa dan memaksa mulai ulang manual. LSP Verum memegang kontrak
keras **tanpa-panic-pada-masukan-apa-pun**: setiap titik masuk yang menerima
teks dokumen sembarang dan posisi kursor harus selesai
tanpa crash, bahkan pada:

- **Kursor UTF-8 multi-byte** — aksen penggabung (`U+0301`),
  titik kode bidang tambahan 4-byte (`U+1F980`), pengenal CJK
  (`测试`, `函数`), huruf Yunani / Sirilik / Ibrani / Arab pada posisi pengenal atau
  komentar. Posisi kursor yang dikirim oleh LSP dapat mendarat
  di dalam urutan multi-byte (pembulatan kolom UTF-16 ↔ UTF-8);
  server menjepit ke batas karakter terdekat sebelumnya
  alih-alih mengalami panic pada slice.
- **Pembatas tidak seimbang** (mis. `((((((`, `}}}}}}`,
  `({[<({[<({[<` yang saling berselang-seling).
- **Token terpotong** — setiap kata kunci dan bentuk struktural terpotong
  di tengah kata.
- **Masukan struktural patologis** — generik bersarang sedalam 256 tingkat,
  `match` 1000 lengan, rantai metode 1000 langkah, atribut `@inline` bertumpuk 256
  kali, satu baris 64 KB, dokumen 100K baris kosong.
- **Urutan escape cacat** dalam literal string dan karakter,
  termasuk bentuk yang tidak diakhiri.
- **Byte NUL** di tengah sumber.

Primitif teks aman-UTF-8 milik server berada di
`verum_common::text_utf8` dan dibagikan di seluruh LSP, REPL,
diagnostik, serta disassembler bytecode:

- `clamp_to_char_boundary(text, byte_offset)` — membulatkan offset
  byte KE BAWAH ke batas karakter terdekat sebelumnya.
- `safe_prefix(text, byte_offset)` — pengganti `&text[..n]`
  yang aman-UTF-8.
- `truncate_chars(text, max_chars)` — pemotongan hitungan karakter
  (untuk cuplikan pratinjau diagnostik).
- `find_word_bounds(text, byte_offset, is_word_char)` — mengembalikan
  batas byte awal/akhir kata pada batas karakter; digunakan oleh
  `prepare_rename`, `word_at_position`, `complete_at_position`.

Primitif ini tanpa alokasi pada jalur panas, hanya menggunakan stdlib
(`is_char_boundary` / `char_indices`), dan berjalan dalam
`O(prefix-length)` — batas yang sama dengan kode ad-hoc bermasalah
yang digantikannya.

## Lihat juga {#see-also}

- **[CLI](/id/docs/tooling/cli)** — subperintah `verum lsp`.
- **[Studio](/id/docs/tooling/studio)** — ruang kerja grafis yang menggunakan layanan bahasa yang sama.
- **[REPL](/id/docs/tooling/repl)** — mode interaktif berorientasi baris.
- **[Instalasi](/id/docs/getting-started/installation)** — pengaturan
  editor.
