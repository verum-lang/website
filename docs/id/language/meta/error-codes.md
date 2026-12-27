---
sidebar_position: 9
title: Diagnostik Meta
description: "Referensi lengkap kode galat sistem meta (M0xx–M6xx), galat fungsi-meta posisi-ekspresi (E0410, E0441–E0446), peringatan atribut (W0400–W0403), peringatan tahap (W1000–W1002), dan anjuran linter-meta."
locale: "id"
canonicalId: "language/meta/error-codes"
canonicalSha256: "612e7e3ea94f4c53"
slug: "/id/docs/language/meta/error-codes"
---

# Diagnostik subsistem meta {#meta-subsystem-diagnostics}

Subsistem metaprogramming memancarkan diagnostik terstruktur melalui pipeline
diagnostik kompilator standar (`verum build`, `verum check`, dan LSP).

Halaman ini mendokumentasikan setiap kode yang dipancarkan oleh:

1. **Validasi fungsi-meta & atribut** (`crates/verum_error/src/registry.rs`,
   `verum_fast_parser::attr_validation`, `verum_types::infer`) — `E0410`,
   `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002`.
2. **Evaluator meta, sandbox, pengutipan, dan kebersihan**
   (`crates/verum_compiler/src/meta/error.rs::MetaError`) — `M001`–`M607`.
3. **Linter meta** (`crates/verum_compiler/src/meta/linter/`) — pemeriksaan
   keamanan dan keselamatan pada tubuh `meta fn`.

## Mulai cepat {#quick-start}

Panggil fungsi-meta posisi-ekspresi yang telah diimplementasikan (`@file()`,
`@stringify(...)`) dengan aritas tepatnya divalidasi oleh registri kompilator:

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## Galat fungsi-meta posisi-ekspresi (`E0410`, `E0441`–`E0446`) {#expression-position-meta-function-errors-e0410-e0441-e0446}

Divalidasi terhadap otoritas tunggal `verum_ast::meta_fn::REGISTRY` sebelum
inferensi tipe:

| Kode | Kondisi |
|------|---------|
| `E0410` | Fungsi-meta tidak dikenal: `@name(...)` bukan merupakan fungsi-meta kompilator terdaftar, bukan `@builtin_*`, maupun deklarasi `meta` dalam cakupan. |
| `E0441` | `@name(...)` merujuk pada makro `meta` yang dideklarasikan dalam cakupan, tetapi ekspansi makro tingkat-ekspresi belum diturunkan. |
| `E0442` | `@name(...)` terdaftar dengan `Status::Unimplemented` (dicadangkan oleh bahasa, belum ada penurunan). |
| `E0443` | Fungsi-meta dipanggil dengan jumlah argumen yang salah (pelanggaran `Arity`). |
| `E0444` | Argumen fungsi-meta melanggar `ArgKind`-nya (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), atau penanda tipe kubikal digunakan pada posisi nilai. |
| `E0445` | Galat waktu-kompilasi dimunculkan oleh pemanggilan `@error("...")` milik program itu sendiri. |
| `E0446` | Fungsi-meta beraritas bukan nol ditulis telanjang tanpa tanda kurung (tidak dapat diteruskan sebagai nilai; bungkus dalam lambda). |
| `E0000` / `W0000` | Diagnostik dimunculkan di dalam `meta fn` melalui bawaan `compile_error` / `compile_warning` (`using [CompileDiag]`); pada posisi ekspresi, gunakan `@error("...")` (`E0445`) atau `@warning("...")`. |

## Peringatan atribut deklarasi, derive, dan tahap {#declaration-attribute-derive-and-stage-warnings}

| Kode | Kategori | Arti |
|------|----------|------|
| `W0400` | Atribut | Atribut tidak dikenal (diterima sebagai peringatan tanpa-operasi dalam mode validasi bawaan). |
| `W0401` | Atribut | Atribut valid ditempatkan pada target yang tidak didukung (catatan: `@repr` pada fungsi adalah galat kompilasi tanpa syarat). |
| `W0402` | Atribut | Atribut yang saling bertentangan pada satu item (mis. `@cold` + `@hot`), atau atribut tidak dikenal ditolak dalam mode ketat (`allow_unknown = false`). |
| `W0403` | Atribut | Duplikat atribut yang tidak dapat diulang pada satu item (mis. dua atribut `@verify` atau dua `@inline`). |
| `W0507` | Derive | `@derive(...)` diterima secara sintaksis tetapi tidak menghasilkan implementasi untuk protokol yang diminta pada tipe ini. |
| `W1000` | Staging | Ketidakcocokan tahap dalam ekspresi `quote`. |
| `W1001` | Staging | Tahap meta tidak terpakai. |
| `W1002` | Staging | Peringatan penurunan tingkat tahap (stage downgrade). |

## Kode galat evaluator meta (`M0xx`–`M6xx`) {#meta-evaluator-error-codes-m0xx-m6xx}

`MetaError` (`crates/verum_compiler/src/meta/error.rs`) mengelompokkan galat
evaluasi waktu-kompilasi ke dalam tujuh keluarga bernomor. Kode tertentu juga
membawa akhiran kode `E` standar yang setara (dicatat dalam tanda kurung)
untuk kompatibilitas perkakas.

### `M0xx` — Galat meta inti {#m0xx-core-meta-errors}

| Kode | Varian | Arti |
|------|--------|------|
| `M001` | `MetaFunctionNotFound` (`E100`) | Fungsi meta tidak ditemukan dalam cakupan |
| `M002` | `MetaArityMismatch` | Jumlah argumen ke fungsi meta salah |
| `M003` | `TypeMismatch` (`E101`) | Ketidakcocokan tipe dalam ekspresi meta |
| `M004` | `MetaEvaluationFailed` | Kegagalan evaluasi waktu-kompilasi umum |
| `M005` | `CircularDependency` | Ketergantungan pemanggilan sirkular antar fungsi meta |
| `M006` | `InvalidMetaStage` | Tingkat tahap tidak valid dalam `meta(N)` atau `quote(M)` |
| `M007` | `MetaStageMismatch` | Pelanggaran koherensi tahap (`current` vs `target`) |
| `M008` | `MetaFunctionNotPure` | Fungsi meta memiliki efek samping yang dilarang pada waktu kompilasi |

### `M1xx` — Galat bawaan meta {#m1xx-meta-builtin-errors}

| Kode | Varian | Arti |
|------|--------|------|
| `M101` | `UnknownBuiltin` | Nama bawaan meta tidak dikenal |
| `M102` | `ArityMismatch` | Jumlah argumen ke bawaan meta salah |
| `M103` | `TypeMismatchBuiltin` (`E101`) | Tipe argumen tidak cocok dengan tanda tangan bawaan |
| `M104` | `BuiltinEvalError` | Eksekusi bawaan meta gagal |
| `M105` | `BuiltinNotAvailable` | Bawaan tidak tersedia pada tahap saat ini |
| `M106` | `AssertionFailed` | Asersi gagal selama eksekusi waktu-kompilasi |

### `M2xx` — Galat konteks meta {#m2xx-meta-context-errors}

| Kode | Varian | Arti |
|------|--------|------|
| `M201` | `MissingContext` (`E100/E101`) | Bawaan memerlukan konteks yang tidak dideklarasikan di `using [...]` |
| `M202` | `UnknownContext` (`E100`) | Nama konteks tidak dikenal dalam klausa `using` |
| `M203` | `ContextCapabilityDenied` | Operasi ditolak oleh kapabilitas konteks yang aktif |
| `M204` | `ContextScopeViolation` | Konteks meta digunakan di luar cakupannya yang valid |
| `M205` | `DuplicateContext` | Konteks yang sama dicantumkan lebih dari sekali dalam `using [...]` |

### `M3xx` — Galat sandbox dan batas sumber daya {#m3xx-sandbox-and-resource-limit-errors}

| Kode | Varian | Arti |
|------|--------|------|
| `M301` | `ForbiddenOperation` (`E103`) | Operasi dilarang di dalam sandbox meta (jam, RNG, pembuatan proses, FFI, global dapat diubah) |
| `M302` | `MemoryLimitExceeded` | Anggaran memori terlampaui (bawaan sandbox: `100 MB`) |
| `M303` | `RecursionLimitExceeded` | Kedalaman rekursi terlampaui (bawaan sandbox: `1_000`) |
| `M304` | `IterationLimitExceeded` | Anggaran iterasi perulangan terlampaui (bawaan sandbox: `1_000_000`) |
| `M305` | `TimeoutExceeded` | Anggaran waktu eksekusi terlampaui (bawaan sandbox: `30_000 ms`) |
| `M306` | `IONotAllowed` (`E103`) | I/O berkas atau jaringan dicoba dalam konteks meta |
| `M307` | `UnsafeNotAllowed` (`E103`) | Konstruksi `unsafe` dicoba dalam konteks meta |
| `M308` | `PathTraversalBlocked` | Jalur absolut, penelusuran `..`, atau symlink yang keluar diblokir di `BuildAssets` |

Saat menemui `M301` atau `M306`, beralihlah ke alternatif waktu-kompilasi
yang diizinkan: `BuildAssets.load_text` / `BuildAssets.load` untuk berkas
baca-saja cakupan proyek, `ProjectInfo.package_version()` /
`ProjectInfo.target_triple()` untuk metadata build yang deterministik, dan
`Hygiene.gensym(...)` untuk pengidentifikasi unik.

### `M4xx` — Galat kutipan dan kebersihan {#m4xx-quote-and-hygiene-errors}

| Kode | Varian | Arti |
|------|--------|------|
| `M400` | `InvalidQuoteSyntax` | Sintaks tidak valid di dalam blok `quote { ... }` |
| `M401` | `UnquoteOutsideQuote` | Sambungan `$` digunakan di luar blok `quote` mana pun |
| `M402` | `HygieneViolation` | Penangkapan nama tak disengaja terdeteksi oleh pemeriksaan kebersihan |
| `M403` | `GensymCollision` | Tabrakan simbol yang dihasilkan secara internal |
| `M404` | `ScopeResolutionFailed` | Pengikatan tidak dapat diselesaikan dalam kode yang dihasilkan |
| `M405` | `QuoteStageError` | Tahap target tidak valid (`quote(target)` dengan `target >= current`) |
| `M406` | `LiftTypeMismatch` | `lift(...)` dipanggil pada tipe tanpa representasi token waktu-kompilasi |
| `M407` | `InvalidTokenTree` | Pohon token tidak valid di dalam kutipan |
| `M408` | `CaptureNotDeclared` | Pengidentifikasi ditangkap tanpa pengikatan eksplisit atau sambungan parameter |
| `M409` | `RepetitionMismatch` | Panjang urutan tidak cocok dalam ekspansi `$[for ...]` |

### `M5xx` — Galat komputasi tingkat-tipe {#m5xx-type-level-computation-errors}

| Kode | Varian | Arti |
|------|--------|------|
| `M501` | `TypeReductionFailed` | Komputasi tingkat-tipe gagal direduksi |
| `M502` | `NormalizationDiverged` | Normalisasi tipe melampaui batas iterasi |
| `M503` | `SMTVerificationFailed` | Pemecah SMT tidak dapat memverifikasi batasan tipe |
| `M504` | `ProofConstructionFailed` | Gagal membangun term bukti untuk sasaran |
| `M505` | `RefinementViolation` | Predikat penyempurnaan dilanggar pada waktu kompilasi |
| `M506` | `MetaWhereUnsatisfied` | Batasan `where meta` tidak terpenuhi |

### `M6xx` — Galat evaluasi const {#m6xx-const-evaluation-errors}

| Kode | Varian | Arti |
|------|--------|------|
| `M601` | `NonConstExpression` | Ekspresi tidak dapat dievaluasi pada waktu kompilasi |
| `M602` | `ConstOverflow` | Luapan bilangan bulat selama evaluasi const |
| `M603` | `DivisionByZero` | Pembagian dengan nol selama evaluasi const |
| `M604` | `ConstTypeMismatch` | Ketidakcocokan tipe dalam ekspresi const |
| `M605` | `IndexOutOfBounds` | Indeks larik atau irisan di luar batas dalam evaluasi const |
| `M606` | `PatternNotExhaustive` | Pola tidak tuntas dalam `match` const |
| `M607` | `NoMatchingArm` | Tidak ada cabang yang cocok dalam `match` const |

## Memancarkan diagnostik dari fungsi meta (`CompileDiag`) {#emitting-diagnostics-from-meta-functions-compilediag}

Penulis meta melaporkan diagnostik yang menghadap pemanggil melalui
`core.meta.contexts.CompileDiag`:

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

Tidak ada metode `abort`: pancarkan diagnostik dan kembalikan
`TokenStream.empty()` agar kompilasi melaporkan semua temuan dalam satu
lintasan. `CompileDiag.has_errors()`, `.error_count()`, dan `.warning_count()`
memeriksa hitungan yang terakumulasi.

Untuk diagnostik multi-rentang dengan saran perbaikan, gunakan
`DiagnosticBuilder`:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record or write an explicit implement block")
    .emit();
```

## Anjuran linter meta (`MetaLinter`) {#meta-linter-advisories-metalinter}

`MetaLinter` (`crates/verum_compiler/src/meta/linter/patterns.rs`) memeriksa
tubuh `meta fn` terhadap delapan belas pola keamanan dan keselamatan:

- **Galat keamanan (selalu `error`):** injeksi SQL, injeksi perintah,
  penelusuran jalur (path traversal), eksekusi kode dinamis, akses memori tidak
  aman, I/O tersembunyi, mutasi global, dan paparan data sensitif.
- **Peringatan keselamatan dan performa (bawaan `warning`):** penyambungan
  string dengan masukan eksternal, interpolasi format tidak aman, kebingungan
  tipe, cast yang tidak diperiksa, potensi panik waktu-kompilasi (`panic` /
  `unwrap`), rekursi tak terbatas, perulangan tak terbatas, akses API waktu
  jalan, operasi non-deterministik, penggunaan sumber daya berlebihan, dan
  kompleksitas siklomatik di atas ambang batas.
- **Penegakan anotasi:** fungsi yang ditandai `@safe` dan memicu pola tidak
  aman apa pun gagal dengan galat lint; fungsi tanpa anotasi yang memiliki
  pola tidak aman menerima peringatan dan ditandai `@unsafe` secara otomatis.

## Membaca diagnostik {#reading-a-diagnostic}

Setiap diagnostik melaporkan tingkat keparahan, kode, pesan, rentang utama,
serta rentang sekunder, catatan, dan baris bantuan opsional:

```text
error[M402]: Hygiene violation for 'x': accidental capture of caller binding
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ resolves to caller's `x` without being spliced
   |
   = help: pass `x` as a parameter to the meta function and splice it with `$x`
```

`verum build` dan `verum check` merender diagnostik dalam bentuk yang dapat
dibaca manusia pada stderr (kedua perintah tersebut saat ini tidak menerima
flag `--format json`). Diagnostik JSON yang dapat dibaca mesin tersedia
melalui LSP dan pada perintah yang mendukung keluaran JSON, seperti
`verum lint --format json`, `verum test --format json`,
`verum bench --format json`, `verum audit --format json`, dan
`verum verify --lsp-mode`.

## Lihat juga {#see-also}

- **[Model kompilasi](./compilation-model)** — aturan sandbox dan anggaran
  sumber daya.
- **[Kutipan dan kebersihan](./quote-and-hygiene)** — kebersihan sets-of-scopes
  dan `M400`–`M409`.
- **[Staging](./staging)** — aritmetika tahap dan `M006` / `M007` / `M405` /
  `M406`.
- **[Referensi → fungsi meta](/id/docs/reference/meta-functions)** — `E0410`
  dan `E0441`–`E0446`.
- **[stdlib → meta](/id/docs/stdlib/meta)** — referensi API `CompileDiag`.
