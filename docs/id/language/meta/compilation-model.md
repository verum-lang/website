---
sidebar_position: 2
title: Model Kompilasi
description: "Cara kompilator Verum menjadwalkan metaprogramming — arsitektur multi-lintasan, sandbox meta, jaminan determinisme, dan batas sumber daya."
locale: "id"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "6a920236c2dfa04c"
slug: "/id/docs/language/meta/compilation-model"
---

# Model kompilasi metaprogramming {#the-metaprogramming-compilation-model}

Metaprogramming dibangun langsung ke dalam pipeline kompilasi Verum, bukan
ditempelkan sebagai praprosesor teks. Halaman ini menjelaskan **kapan** kode
waktu-kompilasi berjalan, **apa** yang diizinkan dan dilarang oleh sandbox,
serta **batas** sumber daya mana yang menjaga setiap evaluasi.

## Mulai cepat {#quick-start}

Hitung konstanta tata letak selaras selama evaluasi waktu kompilasi dan
gunakan kembali fungsi `@const` yang sama pada waktu eksekusi:

```verum
@const
fn align_up(size: Int, align: Int) -> Int {
    ((size + align - 1) / align) * align
}

const HEADER_ALIGNED: Int = align_up(20, 8);

fn main() {
    assert_eq(HEADER_ALIGNED, 24);
    assert_eq(align_up(16, 8), 16);
    print(f"meta-compilation ok: aligned={HEADER_ALIGNED}");
}
```

## Masalah ayam-dan-telur {#the-chicken-and-egg-problem}

Dalam pipeline satu-lintasan yang naif, resolusi nama menghendaki setiap item
yang dihasilkan sudah ada sebelum dijalankan, sementara ekspansi makro
menghendaki tipe yang dideklarasikan dan item lintas-berkas sudah terlihat
sebelum melakukan ekspansi.

Verum menghindari konflik ini dengan **model kompilasi multi-lintasan** yang
mendaftarkan deklarasi di seluruh modul sebelum menjalankan ekspansi atau
pemeriksaan semantik.

### Lintasan 1 — Urai + Daftarkan {#pass-1-parse-register}

Berkas sumber di dalam cog diuraikan menjadi AST, dan fase registri meta
(`crates/verum_compiler/src/phases/meta_registry_phase.rs`) memindai deklarasi
tingkat atas sebelum ekspansi makro apa pun dijalankan:

- Mendaftarkan deklarasi `meta fn`, handler `@derive_macro("Name")`, handler
  `@tagged_literal("tag")`, handler `@interpolation_handler("name")`, dan
  deklarasi `@differentiable` ke dalam `MetaRegistry` dan `LiteralRegistry`.
- Mencatat deklarasi FFI `extern` sehingga sandbox meta dapat memblokir
  pemanggilan waktu-kompilasi ke fungsi asing.
- Memeriksa ketergantungan sirkular antar fungsi meta (`M005`).

Pada akhir Lintasan 1, kompilator memiliki pandangan lintas-berkas atas semua
handler yang terdaftar terlepas dari urutan berkas atau deklarasi.

### Lintasan 2 — Ekspansi Makro {#pass-2-expand-macros}

Dengan menggunakan registri dari Lintasan 1, `MacroExpansionPhase`
(`crates/verum_compiler/src/phases/macro_expansion.rs`, yang dihubungkan ke
`verum_compiler::api::compile_with_config`) mengekspansi konstruksi
waktu-kompilasi:

1. Derive bawaan menghasilkan blok `implement` biasa (`verum_compiler::api::compile_with_config` menjalankan `expand_source_derives` untuk `Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`, dan `MysqlTypedRow` sebelum Lintasan 1; `MacroExpansionPhase` menggunakan `DeriveRegistry::new()` yang mencakup `Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`, `ShellRender`, dan `Command` bersama keenam derive tersebut, sementara `Ord` disuntikkan pada jalur penguraian proyek di `pipeline/derive_inject.rs`).
2. Literal berpenanda (`LiteralKind::Tagged`) diurai dan divalidasi melalui
   `LiteralRegistry`.
3. `MetaLinter` menganalisis fungsi meta untuk pola tidak aman
   (`@safe`/`@unsafe`).
4. Sambungan kutipan (quote splices) diekspansi di bawah sistem kebersihan
   (hygiene), diikuti oleh pemeriksaan kebersihan pasca-sambungan untuk
   menangkap penangkapan nama yang tidak disengaja.

:::note{title="Pipeline CLI bawaan vs MacroExpansionPhase"}

`CompilationPipeline` CLI bawaan (`verum check`, `verum run`,
`verum build`) tidak memanggil `LiteralRegistry::parse_literal` pada literal
berpenanda: `verum_fast_parser` memeriksa struktur dasar untuk `json#` dan
`sh#`, `verum_types` menetapkan tipe tag nominal, dan `verum_vbc` menurunkan
`sh#` secara langsung ke `ShellCommand.new(...)`. Lihat
**[Literal bertag](/id/docs/language/tagged-literals)** dan
**[Penangan literal](./literal-handlers)** untuk batas pipeline persisnya.

:::

### Lintasan 3 — Analisis Semantik {#pass-3-semantic-analysis}

Setelah ekspansi, inferensi tipe, pemeriksaan penyempurnaan, analisis CBGR,
pemeriksaan konteks, dan verifikasi berjalan pada AST yang telah diekspansi.
Pesan galat dan diagnostik LSP beroperasi pada kode yang diekspansi dengan
rentang sumber yang menunjuk kembali ke lokasi asalnya.

### Resolusi lintas-berkas dalam praktik {#cross-file-resolution-in-practice}

```verum
// file: domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// file: api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

Karena Lintasan 1 mendaftarkan deklarasi di seluruh modul sebelum Lintasan 2
mengekspansi atribut, derive milik `UserRecord` dapat melihat `User` tanpa
pengurutan berkas secara manual atau deklarasi maju (forward declarations).

## Sandbox meta {#the-meta-sandbox}

Karena `meta fn` berjalan di dalam kompilator, I/O tak terbatas, jam sistem,
keacakan, atau subproses akan merusak build yang dapat direproduksi dan cache
inkremental. Verum memberlakukan **sandbox** pada eksekusi waktu-kompilasi di
seluruh penguraian, linting statis, dan evaluasi.

### Apa yang diizinkan sandbox {#what-the-sandbox-allows}

| Kategori | Operasi yang diizinkan |
|----------|------------------------|
| Komputasi murni | Semua aritmetika, logika, alur kendali, pencocokan pola |
| Koleksi | `List`, `Map`, `Set`, `Text` |
| Pengutipan (Quoting) | `quote { ... }`, `QuoteBuilder`, manipulasi `TokenStream` |
| Refleksi | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`, `CodeSearch`, `Schema` |
| Diagnostik | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `emit_help`, `diagnostic()` |
| Kebersihan (Hygiene) | `Hygiene.gensym`, `call_site`, `def_site`, `mixed_site`, `invocation_id`, `stage_unique_ident` |
| Aset build | `BuildAssets.load`, `load_text`, `exists`, `list_dir`, `metadata` (baca-saja dalam cakupan proyek) |
| Caching | `MacroState.cache_get`, `cache_set`, `memo`, `depend_on_file`, `depend_on_type` |
| Kerja meta paralel | `meta async fn` untuk pekerjaan waktu-kompilasi yang terikat CPU |

### Apa yang dilarang sandbox {#what-the-sandbox-forbids}

| Kategori | Operasi yang dilarang | Kode galat |
|----------|-----------------------|------------|
| I/O Jaringan | Soket, klien HTTP, panggilan jaringan apa pun | `M306` |
| I/O Berkas tak tercakup | Penulisan sistem berkas apa pun, atau pembacaan di luar `BuildAssets` / akar proyek (`..` atau jalur absolut) | `M306`, `M308` |
| Jam dan keacakan | Jam sistem, pewaktu monotonik, RNG | `M301` |
| Pembuatan proses & FFI | Eksekusi subproses dan pemanggilan FFI `extern` | `M301` |
| Blok `unsafe` | Pointer mentah / konstruksi `unsafe` di dalam kode meta | `M307` |
| Global yang dapat diubah | Keadaan global yang dapat diubah bersama di antara pemanggilan | `M301` |

Operasi terlarang ditolak secara statis atau saat masuk evaluasi dengan
diagnostik sandbox (`M301`–`M308`).

### Jaminan determinisme {#determinism-guarantees}

1. **Keluaran ditentukan oleh masukan.** Dengan token sumber dan masukan
   `BuildAssets` yang sama, fungsi meta menghasilkan keluaran identik pada
   setiap build.
2. **Dapat di-cache.** `MacroState.cache_get` / `cache_set` dan cache
   inkremental kompilator mengindeks hasil berdasarkan sidik jari masukan.
3. **Build yang dapat direproduksi.** Mengompilasi cog yang sama pada mesin
   berbeda menghasilkan keluaran VBC dan metadata bukti yang identik.
4. **Distribusi cog yang aman.** Konsumen dapat memverifikasi cog pembawa bukti
   tanpa harus mempercayai host build milik penulis.

### `BuildAssets` — berkas baca-saja cakupan proyek {#buildassets-project-scoped-read-only-files}

Memuat berkas versi, skema, atau templat statis menggunakan konteks
`BuildAssets`:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{BuildAssets, CompileDiag, Hygiene};

meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag, Hygiene]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(
                f"failed to read VERSION: {e.message()}",
                Hygiene.call_site(),
            );
            TokenStream.empty()
        }
    }
}
```

Aturan yang ditegakkan oleh `BuildAssets`:

- Jalur diselesaikan secara relatif terhadap akar proyek atau direktori aset
  yang dikonfigurasi; jalur absolut dan penelusuran `..` diblokir (`M308`).
- Symlink yang mengarah ke luar akar proyek ditolak sebelum dibaca.
- Tidak ada API penulisan; fungsi meta tidak dapat memodifikasi sistem berkas.
- Pembacaan aset terintegrasi dengan pelacakan ketergantungan
  (`MacroState.depend_on_file`).

## Fungsi asinkron meta {#meta-async-functions}

`meta async fn` mendukung pekerjaan waktu-kompilasi paralel yang terikat CPU
(misalnya memproses tipe atau skema independen secara bersamaan):

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{TypeInfo, AstAccess};

meta async fn generate_all(names: List<Text>) -> TokenStream
    using [TypeInfo, AstAccess]
{
    let mut out = TokenStream.empty();
    for name in names {
        let part = generate_one(name).await;
        out = out.append(part);
    }
    out
}
```

Aturan sandbox tetap ditegakkan secara ketat di dalam `meta async fn`: konteks
I/O waktu jalan (`Http`, `FileSystem`, `Database`) tidak pernah berada dalam
cakupan pada waktu kompilasi.

## Linter meta {#the-meta-linter}

Di luar pemeriksaan sandbox keras, `MetaLinter`
(`crates/verum_compiler/src/meta/linter/`) menganalisis tubuh `meta fn` secara
statis untuk bahaya keamanan dan keselamatan:

- **Pola keamanan (galat):** injeksi SQL, injeksi perintah, penelusuran jalur
  (path traversal), eksekusi kode dinamis, akses memori tidak aman, I/O
  tersembunyi, mutasi global, dan paparan data sensitif.
- **Peringatan keselamatan dan performa:** penyambungan atau pemformatan string
  tanpa escape dengan masukan eksternal, cast yang tidak diperiksa, potensi
  panik waktu-kompilasi (`panic` / `unwrap`), rekursi atau perulangan tak
  terbatas, akses API waktu jalan, operasi non-deterministik, dan kompleksitas
  siklomatik tinggi.
- **Anotasi keamanan:** `meta fn` yang diberi anotasi `@safe` gagal dalam
  linting jika pola tidak aman apa pun terdeteksi; fungsi tanpa anotasi yang
  terdeteksi memiliki pola tidak aman diberi peringatan dan ditandai `@unsafe`
  secara otomatis.

Lihat [Diagnostik](./error-codes) untuk katalog diagnostik lengkap.

## Batas sumber daya waktu-kompilasi {#compilation-time-resource-limits}

Setiap pemanggilan meta dieksekusi di bawah batas sumber daya eksplisit yang
ditegakkan oleh `ResourceLimiter`
(`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`):

| Sumber daya | Bawaan sandbox | Profil restriktif | Profil permisif | Kode galat |
|-------------|----------------|-------------------|-----------------|------------|
| Iterasi perulangan | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| Kedalaman rekursi | `1_000` (`DEFAULT_RECURSION_LIMIT = 256` di `core.meta`) | `100` | `10_000` | `M303` |
| Alokasi memori | `100 MB` (`DEFAULT_MEMORY_LIMIT = 64 MB` di `core.meta`) | `10 MB` | `1 GB` | `M302` |
| Batas waktu eksekusi | `30_000 ms` (30 dtk) | `5_000 ms` (5 dtk) | `300_000 ms` (5 mnt) | `M305` |

Sebuah `meta fn` dapat memeriksa batas aktifnya pada waktu kompilasi melalui
`MetaRuntime` (`MetaRuntime.recursion_limit()`, `iteration_limit()`,
`memory_limit()`, `timeout_ms()`) atau per tahap melalui `StageInfo`
(`stage_recursion_limit()`, `stage_iteration_limit()`, `stage_memory_limit()`,
`stage_timeout_ms()`).

Saat makro mendekati anggaran sumber daya, simpan hasil sub-komputasi yang
berulang ke cache dengan `MacroState.memo` / `MacroState.cache_set` alih-alih
bergantung pada batas yang lebih tinggi.

## Observabilitas {#observability}

Diagnostik waktu-kompilasi yang dipancarkan melalui `CompileDiag` muncul
langsung di `verum build`, `verum check`, dan LSP, serta `MetaBench` mengekspos
pewaktu waktu-kompilasi dan penghitung memori di dalam kode meta. Flag CLI
khusus untuk membuang sumber yang diekspansi (seperti `--show-expansions`)
saat ini belum diimplementasikan pada `verum build` atau `verum check`.

## Lihat juga {#see-also}

- **[Jenis makro](./macro-kinds)** — bentuk derive, atribut, mirip-fungsi, dan
  deklaratif.
- **[Kutipan dan kebersihan](./quote-and-hygiene)** — `quote { ... }`,
  `QuoteBuilder`, dan kebersihan sets-of-scopes.
- **[Staging](./staging)** — pengutipan N-tahap, `lift`, dan referensi
  lintas-tahap.
- **[API aliran token](./token-api)** — `TokenStream`, `Token`, `Literal`, dan
  `MetaSpan`.
- **[Diagnostik](./error-codes)** — setiap kode `M0xx`–`M6xx`, `E0410`,
  `E0441`–`E0446`, dan `W04xx` yang dipancarkan oleh subsistem meta.
