---
sidebar_position: 19
title: "Mesin lint"
description: "Bagaimana verum lint menggabungkan mesin pemindaian teks yang toleran terhadap penguraian dan mesin pass AST verum_fast_parser dengan aturan kustom deklaratif serta singgahan digest per berkas."
locale: "id"
canonicalId: "architecture/lint-engine"
canonicalSha256: "fee8d297b37b46e9"
slug: "/id/docs/architecture/lint-engine"
---

# Arsitektur mesin lint {#lint-engine-architecture}

`verum lint` menghadirkan **dua mesin yang bekerja sama** di dalam biner yang
sama, keduanya dipanggil dari `commands::lint::lint_file`:

1. **Mesin pemindaian teks (*text-scan engine*)** — cepat, berbasis baris,
   murah. Menangkap kelas "rust-isme" (`Box::new`, `Vec`, `String`, …) dan
   aturan apa pun yang buktinya berbentuk regex. Diimplementasikan sebaris
   (*inline*) di modul `lint`.
2. **Mesin AST** — mengurai berkas langsung ke AST kompilator
   (`verum_ast::Module`) melalui `verum_lexer` + `verum_fast_parser`
   (`verum_fast_parser::VerumParser`), lalu menelusuri `Module` yang dihasilkan
   dengan trait `verum_ast::Visitor` produksi. Digunakan oleh setiap aturan
   yang membutuhkan pengetahuan struktural: predikat penyempurnaan, daftar
   atribut, klausa `using [...]`, jalur `mount`, dan tanda tangan tipe.
   Diimplementasikan dalam modul `lint_engine`.

   Pohon sintaks merah-hijau nirhilang (*lossless*) (`verum_parser` /
   `verum_syntax`) hanya untuk IDE/LSP (`verum_lsp`) dan tidak digunakan oleh
   `verum lint` maupun alur kompilator.

Kedua mesin ini bersifat ortogonal — aturan pemindaian teks tidak memiliki
AST, dan aturan AST tidak memiliki tampilan string. Masing-masing berjalan
secara independen per berkas dan menggabungkan diagnostik menjadi satu daftar
masalah yang disaring oleh `LintConfig::effective_level`.

## Mulai cepat {#quick-start}

Jalankan fungsi penyempurnaan ringkas yang lolos baik pass lint sintaksis cepat maupun pass lint penyempurnaan semantik/CBGR:

```verum
/// Clean code obeying refinement clarity and explicit borrow discipline checked by the lint engine.
type Limit is Int{>= 1 && <= 1000};

fn take_prefix_len(total: Int, cap: Limit) -> Int {
    if total < cap { total } else { cap }
}

fn main() {
    let n = take_prefix_len(250, 100);
    assert_eq(n, 100);
    print(f"lint-engine prefix_len = {n}");
}
```

## Mengapa dua mesin {#why-two-engines}

Pemindaian teks unggul dalam:

- pencocokan pola terhadap regex (`\.unwrap\(\)`),
- kecepatan (tanpa penguraian — satu lintasan, berbasis baris),
- bekerja pada berkas yang belum dapat diurai (keadaan IDE saat tengah
  disunting).

AST unggul dalam:

- introspeksi atribut (apakah `@verify` ada? apakah `@hot` ada?),
- inspeksi bentuk tipe (`TypeKind::Refined { predicate, .. }`),
- mengetahui *cakupan pengikatan* sebuah nama (impor terpakai vs tak terpakai,
  deteksi penutupan nama/*shadowing*, resolusi `it` dalam predikat
  penyempurnaan),
- kekebalan terhadap positif palsu (`TODO` di dalam literal string *bukan*
  komentar TODO di AST).

Mesin terpadu yang melakukan keduanya dengan kekuatan penuh harus membangun
ulang pemindai teks yang toleran terhadap pengurai (pilihan clippy — dan clippy
tinggal di dalam rustc) atau kehilangan ketangguhan pemindaian teks. Pemisahan
dua mesin pada Verum menjaga masing-masing tetap pada kemampuan terbaiknya.

## Antarmuka pass lint {#the-lint-pass-interface}

Setiap aturan AST adalah satu *pass*. Sebuah pass adalah unit kecil yang
memaparkan lima fakta tentang dirinya ditambah satu titik masuk tunggal yang
menjalankannya:

| Item            | Peran |
|-----------------|-------|
| `name`          | Pengidentifikasi stabil yang dirujuk oleh konfigurasi `[lint]`. |
| `description`   | Ringkasan satu baris yang menghadap pengguna, ditampilkan oleh `verum lint --explain`. |
| `default_level` | Tingkat keparahan yang dipancarkan pass saat pengguna belum menimpanya. |
| `category`      | Wadah yang digunakan oleh prasetel (`naming`, `architecture`, `refinement-policy`, `cbgr-budget`, `capability`, `style`, …). |
| `check(ctx)`    | Menjalankan pass terhadap konteks per berkas dan mengembalikan temuan mentahnya. |

Himpunan pass adalah **registri statis**: mesin menyertakan setiap pass yang
tersedia pada waktu kompilasi dan tidak ada pemuat pengaya (*plugin loader*).
Menambahkan aturan berarti menambahkan satu entri ke registri dan satu
deskriptor ke tabel aturan — tanpa skrip build dan tanpa makro pendaftaran.

Pass umumnya bersifat tanpa status (*stateless*) — status per pemanggilan
berada di dalam visitor baru yang dibangun oleh pass di dalam `check`. Visitor
tersebut adalah visitor AST produksi yang diekspor oleh `verum_ast`; mesin
lint tidak memelihara penelusur paralel. Pass baru hanya menimpa metode
kunjungan (*visit*) yang relevan dengan kepentingannya; setiap simpul lainnya
menelusuri dirinya sendiri secara bawaan.

## Konteks lint {#the-lint-context}

Setiap pass menerima konteks per berkas dengan tiga bidang:

| Bidang   | Peran |
|----------|-------|
| `file`   | Jalur yang sedang diperiksa, digunakan untuk lokasi diagnostik. |
| `source` | Teks sumber asli, digunakan oleh pass yang membutuhkan pencarian tingkat byte. |
| `module` | AST yang sudah diurai. |

Pass selalu melihat modul yang **sudah diurai** — I/O berkas dan penguraian
terjadi sekali per berkas, bukan sekali per pass. Menambahkan pass baru pada
dasarnya tidak memakan biaya tambahan.

## Span → (baris, kolom) {#span-line-column}

Rentang (*span*) Verum berupa rentang byte. Diagnostik lint memerlukan
`(line, column)` untuk editor, sehingga mesin menyediakan pembantu yang
menelusuri sumber sekali per pemanggilan (linear terhadap ukuran berkas). Untuk
kardinalitas lint yang lazim — puluhan masalah per berkas — biaya ini dapat
diabaikan.

## Integrasi mesin {#engine-integration}

`lint_file` menjalankan kedua mesin secara berurutan:

1. **Baca** berkas sekali.
2. **Aturan pemindaian teks** berjalan pada teks mentah, menggunakan deskriptor
   ringan berbasis baris yang dihasilkan oleh satu lintasan sumber. Tahap ini
   toleran terhadap penguraian dan selalu berjalan.
3. **Pass AST** berjalan hanya jika berkas terurai dengan bersih. Modul yang
   terurai dibagikan ke setiap pass melalui konteks lint.
4. **Agregasikan** daftar masalah yang dihasilkan dan kembalikan ke pemanggil.

Jika penguraian gagal, pass AST cukup tidak dijalankan — temuan pemindaian teks
tetap dilaporkan. Hal ini memberi linter ketangguhan yang sama seperti yang
diharapkan IDE dari berkas yang baru setengah diketik.

## Resolusi tingkat keparahan {#severity-resolution}

Kedua mesin memancarkan masalah pada tingkat *bawaan* masing-masing aturan.
Penyaringan terjadi **setelah** pengumpulan: untuk setiap masalah mentah,
tingkat efektif dihitung dengan menelusuri tumpukan presedensi dan memancarkan
masalah pada tingkat yang teresolusi atau membuangnya ketika aturan dikonfigurasi
mati.

Tumpukan presedensi didokumentasikan di
[konfigurasi lint → tumpukan presedensi](/id/docs/reference/lint-configuration#precedence-stack):
`severity_map` → preset → disabled / denied / allowed / warned → default.

## Pelajaran yang diambil {#lessons-borrowed}

| Sumber | Yang kami adopsi |
|--------|------------------|
| **rustc / clippy** (LateLintPass) | Idiom "pass menelusuri AST" dan pola visitor-menelusuri-secara-bawaan. Kami berbeda karena tidak memiliki padanan MIR — setiap pass adalah AST satu tahap. |
| **scalafix** (penemuan aturan) | Model registri statis alih-alih pemuat pengaya. Menambahkan aturan = menambahkan ke irisan (*slice*); tanpa skrip build, tanpa makro pendaftaran. |
| **biome / oxc** (JS/TS) | Agregasi hasil — pass memancarkan temuan mentah, mesin menyaring menurut tingkat keparahan di hilir. Konsisten dengan hubungan singkat `LintLevel::Off` kami. |
| **golangci-lint** | Gagasan *menjalankan beberapa linter dengan status berkas bersama*. Pemisahan dua mesin kami mencerminkan ini; setiap pass berbagi `Module` yang telah diurai alih-alih mengurai ulang per aturan. |

## Menambahkan aturan baru {#adding-a-new-rule}

1. Tambahkan struct dengan satu implementasi `LintPass` di modul
   `lint_engine`.
2. Tambahkan entri `LintRule { name, level, description, category }` di
   konstanta `LINT_RULES` pada `lint.rs` agar `--list-rules`, `--explain`, dan
   `--validate-config` melihatnya.
3. Tambahkan struct tersebut ke irisan `PASSES` di `lint_engine::passes()`.
4. Dokumentasikan di bawah [aturan lint → kategori](/id/docs/reference/lint-rules).

Itu saja — tidak ada berkas lain yang perlu disentuh. CLI, pemformat JSON /
GitHub Actions, dan jalur `severity-map` / prasetel / `--validate-config`
semuanya aktif secara otomatis.

## Aturan AST yang ditulis pengguna {#user-authored-ast-rules}

Pass bawaan bukan satu-satunya cara untuk menambahkan lint struktural —
`[[lint.custom]]` menerima blok `[lint.custom.ast_match]` yang mendeskripsikan
bentuk AST secara deklaratif. `CustomAstRulesPass` membaca setiap aturan
pengguna dari `LintConfig` yang dimuat dan menjalankan `Visitor` kecil
terhadap modul yang diurai per berkas.

Mengapa satu pass tunggal untuk *semua* aturan AST pengguna alih-alih satu pass
per aturan:

- Nama aturan pengguna berada di `LintConfig`, bukan di registri statis
  `PASSES` — aturan tersebut ditemukan saat runtime, bukan pada waktu
  kompilasi.
- Pencocok setiap aturan pengguna adalah salah satu dari empat bentuk tetap —
  tidak ada logika yang disediakan pengguna, hanya data. Jadi satu pass + satu
  `match` pada `spec.kind` mencakup semuanya.
- Satu visitor per berkas, semua aturan digabungkan di dalamnya, membuat AST
  ditelusuri tepat satu kali berapa pun jumlah aturan pengguna yang
  didefinisikan.

Aturan AST pengguna mendukung tepat empat nilai `kind`, masing-masing
mencocokkan satu bentuk AST yang terdefinisi dengan baik:

| `kind`         | Mencocokkan terhadap |
|----------------|----------------------|
| `method_call`  | Ekspresi pemanggilan metode (`receiver.name(args)`). |
| `call`         | Ekspresi pemanggilan fungsi. |
| `attribute`    | Atribut yang melekat pada item tingkat modul. |
| `unsafe_block` | Blok ekspresi `unsafe { ... }`. |

Aturan pengguna adalah data, bukan kode: pencocoknya adalah salah satu dari
keempat bentuk di atas dan mesin melakukan dispatch murni berdasarkan bidang
`kind`. Diagnostik setiap aturan pengguna ditandai dengan `name` aturan yang
dikonfigurasi, lalu diambil secara otomatis oleh setiap pemformat hilir.

Aturan pengguna berpartisipasi dalam setiap fitur hilir secara gratis:
`[lint.severity]`, penimpaan per berkas, atribut `@allow(...)`, penyaringan
`--severity`, `--format sarif|tap|json|github-actions`.

## Singgahan digest per berkas {#per-file-digest-cache}

Karena diagnostik lint bersifat deterministik untuk suatu
`(source, LintConfig, verum_cli version)`, linter menyimpan secara persisten
hasil per berkas di `target/lint-cache/<config-hash>/<source-hash>.json`
bersamaan dengan `index.json` tingkat atas (diimplementasikan di
`commands::lint_cache`). Setiap perubahan pada pengaturan `[lint]`, prasetel,
aturan kustom, atau versi `verum_cli` menghasilkan direktori `<config-hash>`
baru; kunci per berkas melipat jalur berkas maupun byte sumber sehingga aturan
yang peka jalur mengalami invalidasi secara akurat.

Lihat **[kompilasi inkremental](/id/docs/architecture/incremental-compilation)**
untuk direktori singgahan kompilasi dan verifikasi yang terpisah.

## Kontrak performa {#performance-contract}

Linter dirancang di sekitar anggaran latensi yang dapat diprediksi baik untuk
eksekusi satu berkas yang interaktif maupun pemindaian repositori paralel:

| Skenario | Target | Profil biaya |
|----------|--------|--------------|
| Satu berkas (~1.000 baris, setiap aturan aktif) | `< 5 ms` | Satu pembacaan sumber, satu lintasan atas baris, dan satu penelusuran AST bersama di seluruh pass terdaftar |
| Pemindaian repositori dingin 100 berkas (8 thread) | `< 500 ms` | Pekerjaan per berkas didistribusikan ke thread pekerja tanpa keadaan AST dapat-diubah yang dibagikan |
| Pemindaian repositori singgahan hangat 100 berkas (8 thread) | `< 50 ms` | Dilayani dari `target/lint-cache/` setelah pemeriksaan konfigurasi dan digest sumber |
| Penskalaan paralel multi-berkas (200 berkas) | `>= 1.5x` percepatan dibanding sekuensial | Penskalaan linear terhadap jumlah berkas, menjaga agar tidak terjadi pemindaian kuadratik yang tidak disengaja |

CI terus melakukan uji regresi terhadap anggaran ini di seluruh beban kerja
satu berkas dan multi-berkas sehingga regresi `O(n²)` yang tidak disengaja
gagal sebelum rilis.

## Lihat juga {#see-also}

- **[Referensi → Aturan lint](/id/docs/reference/lint-rules)** — setiap aturan yang saat ini diperiksa oleh linter.
- **[Referensi → Konfigurasi lint](/id/docs/reference/lint-configuration)** — skema `[lint]`.
- modul `lint_engine` — sumber mesin AST.
- modul `lint` — mesin pemindaian teks + `LintConfig` + prasetel.
