---
sidebar_position: 1
title: "Metaprogramming"
description: "Sistem metaprogramming Verum — satu bahasa yang digunakan pada waktu kompilasi dan waktu eksekusi, menyatukan atribut, derive, makro, kuotasi, penangan literal, dan refleksi waktu kompilasi."
locale: "id"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/id/docs/language/meta/overview"
---

# Metaprogramming {#metaprogramming}

Metaprogramming di Verum bukanlah dialek terpisah. **Bahasa yang Anda gunakan pada
waktu kompilasi adalah bahasa yang sama dengan yang Anda gunakan pada waktu eksekusi**,
dengan sistem tipe, resolusi modul, sistem konteks, dan perkakas yang sama —
dieksekusi pada tahap yang lebih awal. Tidak ada pemisahan antara `macro_rules!`
dan makro prosedural, serta tidak ada akhiran `!` di mana pun dalam sintaksnya.

Halaman ini merupakan peta dari subsistem tersebut. Setiap bentuk permukaan
waktu kompilasi di Verum — `@attribute`, `@derive`, `@cfg(...)`, `@const(...)`,
`sql#"..."`, `f"..."`, `meta fn`, dan `quote { ... }` — diselesaikan melalui
mekanisme yang dijelaskan di sini.

Evaluasi waktu kompilasi mendukung sebagian bentuk ekspresi; penerimaan sintaks
tidak serta-merta berarti dukungan evaluator. Tanda kurung mempertahankan
komputasi. Evaluasi yang tidak didukung menghasilkan diagnostik alih-alih
kuotasi implisit: gunakan `quote { ... }` ketika hasilnya harus berupa sintaks,
bukan nilai yang dievaluasi. Deklarasi meta dengan parameter generik yang belum
diinstansiasi tidak dieksekusi semata-mata karena tidak memiliki parameter nilai.

## Mulai cepat {#quick-start}

Evaluasi fungsi `@const` pada waktu kompilasi untuk mengisi item `const`
dan periksa metadata sumber waktu kompilasi dengan `@file()`:

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## Apa yang diberikan Verum waktu kompilasi kepada Anda {#what-compile-time-verum-gives-you}

Empat kapabilitas, dalam urutan daya ekspresi yang meningkat:

1. **Evaluasi waktu kompilasi** — `@const`, pelipatan konstanta (*constant folding*),
   dan komputasi waktu kompilasi murni. Nilai dihitung selama kompilasi dan
   dilipat ke dalam keluaran.
2. **Pembuatan kode** — derive (`@derive`), makro derive kustom
   (`@derive_macro`), transformasi atribut, `meta fn` mirip-fungsi, dan aturan
   `meta` deklaratif.
3. **Refleksi waktu kompilasi** — memeriksa tipe, bidang (*field*), varian,
   protokol, atribut, metadata proyek, dan dependensi modul melalui konteks
   meta bertipe.
4. **Ekstensi literal** — literal bertag (`sql#"..."`, `rx#"..."`,
   `json#"..."`, `sh#"..."`) dan penangan interpolasi yang aman
   (`@interpolation_handler`).

Keempatnya berjalan dalam lingkungan waktu kompilasi yang deterministik dan
terisolasi (*sandboxed*) dengan kebutuhan kapabilitas eksplisit yang
dideklarasikan melalui klausa `using [...]` yang sama dengan yang digunakan
untuk konteks waktu eksekusi.

## Model mental dalam satu gambar {#mental-model-in-one-picture}

```text
sumber (.vr)
    │
    │  lintasan 1: urai setiap berkas, daftarkan item dan penangan meta
    ▼
registri meta  ────────┐
    │                  │
    │  lintasan 2:     │  penangan berjalan dengan:
    │  ekspansi makro  │  • metadata tipe lengkap
    │                  │  • aliran token / masukan AST
    │  ◄───────────────┘  • konteks higiene
    ▼
AST terekspansi
    │
    │  lintasan 3: pemeriksaan tipe, CBGR, konteks, verifikasi
    ▼
bytecode VBC → interpreter / AOT
```

Arsitektur multi-lintasan (*multi-pass*) menyelesaikan masalah ayam-dan-telur:
makro membutuhkan deklarasi untuk diperiksa, sementara pemeriksaan tipe
membutuhkan makro diekspansi terlebih dahulu. Dengan mendaftarkan deklarasi di
seluruh modul sebelum ekspansi, kedua lintasan melihat program yang koheren.
Lihat [Model kompilasi](./compilation-model).

## Bentuk permukaan, sekilas {#the-surface-forms-at-a-glance}

### Atribut — anotasi waktu kompilasi {#attributes-compile-time-annotations}

Setiap konstruksi berawalan `@` pada posisi deklarasi adalah atribut yang
divalidasi terhadap registri atribut kompiler:

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — mensintesis `implement P for T`. Lihat [Derives](./derives)
  untuk derive yang diekspansi pada jalur sumber biasa.
- `@verify(strategy)` — memilih strategi verifikasi untuk item tersebut.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` —
  mengontrol tata letak memori tipe.
- `@cfg(predicate)` — kompilasi kondisional pada item, metode, bidang, varian,
  dan blok.
- `@differentiable(wrt = "...")` — diferensiasi otomatis.
- `@specialize` — spesialisasi implementasi protokol.

Lihat [Atribut](/id/docs/language/attributes) dan
[Registri Atribut](/id/docs/reference/attribute-registry) untuk daftar lengkapnya.

### `meta fn` — fungsi waktu kompilasi {#meta-fn-the-compile-time-function}

Sebuah `meta fn` adalah fungsi waktu kompilasi murni. Ia menggunakan sintaks
Verum biasa untuk parameter, batasan generik, penyempurnaan (*refinement*), dan
konteks meta `using [...]`, serta umumnya mengembalikan `TokenStream`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

Sebuah `meta fn` berjalan pada tahap 1 (waktu kompilasi) di dalam
[kotak pasir meta](./compilation-model#the-meta-sandbox).

### `quote { ... }` — konstruksi kode terstruktur {#quote-structured-code-construction}

`quote { ... }` membangun `TokenStream` secara langsung dari sintaks Verum,
dengan operator splice yang menarik masuk nilai-nilai waktu kompilasi:

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` menyisipkan (*splice*) sebuah nilai ke dalam sintaks yang dikutip.
  Untuk konstruksi terprogram dari nama, literal, dan aliran, lihat
  [Membangun aliran token](./quote-and-hygiene#building-token-streams).
- `$var` adalah singkatan untuk `${var}` pada suatu pengidentifikasi.
- `$[for x in xs { ... }]` mengulang templat token di atas sebuah urutan.
- `$(stage N){ expr }` mengevaluasi `expr` pada tahap `N` dan menyisipkan
  hasilnya.
- `$$var` melintasi batas tahap di dalam kuotasi bersarang (lihat
  [Penahapan](./staging)).
- `lift(value)` mengangkat nilai waktu kompilasi menjadi token pada tahap saat
  ini.

Referensi lengkap: [Kuotasi dan higiene](./quote-and-hygiene).

### Aliran token dan refleksi {#token-streams-and-reflection}

Ketika fungsi meta perlu memeriksa token atau metadata tipe secara langsung,
ia menggunakan `TokenStream` / `TokenTree` / `Token` dari `core.meta.token`,
pegangan AST buram (*opaque AST handles*) (`MetaExpr`, `core.meta.contexts.Type`,
`Item`, `Pattern`, `Statement`, `MetaBlock`) melalui `AstAccess`, dan rekaman
refleksi (`FieldInfo`, `VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`)
dari `core.meta.reflection`. Lihat [API aliran token](./token-api).

### Penangan literal {#literal-handlers}

Literal bertag (`d#"..."`, `rx#"..."`, `json#"..."`, `sql#"..."`, `sh#"..."`)
menetapkan tipe domain nominal di `verum_types` dan dipasangkan dengan pengurai
waktu-kompilasi di `LiteralRegistry` (dipanggil selama `MacroExpansionPhase`
di `verum_compiler::api::compile_with_config`). Dalam `CompilationPipeline`
bawaan CLI (`verum check`, `verum run`, `verum build`), validasi konten
`LiteralRegistry` tidak dijalankan — `json#` dan `sh#` menerima
pemeriksaan struktural waktu-urai dasar dan `sh#` diturunkan langsung ke
`ShellCommand.new(...)`. Penangan buatan pengguna dideklarasikan dengan
`@tagged_literal("tag")` dan `@interpolation_handler("name")`. Lihat
[Literal bertag](/id/docs/language/tagged-literals) dan
[Penangan literal](./literal-handlers).

### Empat jenis makro {#the-four-macro-kinds}

Verum mengorganisasi pembuatan sintaks waktu kompilasi ke dalam empat bentuk
permukaan (lihat [Jenis makro](./macro-kinds)):

- **Derive** — `@derive(P)` pada deklarasi tipe; memancarkan blok `implement`.
- **Atribut** — `@name(args)` pada sebuah item; memeriksa atau mentransformasi
  deklarasi.
- **Mirip-fungsi** — `@name(args)` / `@name[...]` / `@name{...}` pada posisi
  ekspresi atau pernyataan, menggunakan awalan `@` (tidak pernah `!`).
- **Deklaratif** — penulisan ulang berbasis aturan `meta name(x: expr) { pattern => expr }`
  (`grammar/verum.ebnf` `meta_def`).

## Empat belas konteks waktu kompilasi {#the-fourteen-compile-time-contexts}

Setiap fungsi meta mendeklarasikan kapabilitas waktu kompilasinya dengan
`using [...]`. Empat belas konteks meta didefinisikan dalam `core.meta.contexts`:

| Konteks | Peran utama |
|---------|-------------|
| `TypeInfo` | Refleksi tipe — nama, bidang, varian, generik, protokol, tata letak |
| `AstAccess` | Mengurai aliran token menjadi pegangan AST, kunjungan AST, pemformatan, rentang |
| `CompileDiag` | Kesalahan, peringatan, catatan, bantuan, dan pembangun diagnostik terstruktur |
| `Hygiene` | `gensym`, `call_site` / `def_site` / `mixed_site`, `invocation_id`, `stage_unique_ident` |
| `BuildAssets` | Pembacaan berkas lingkup proyek (`load`, `load_text`, `exists`, `list_dir`, `metadata`) |
| `MetaRuntime` | Konfigurasi build, versi kompiler, batas sumber daya kotak pasir aktif |
| `MacroState` | Tembolok lintas-pemanggilan (`cache_get`, `cache_set`, `memo`) dan pelacakan dependensi |
| `SourceMap` | Pelacakan asal-usul (*provenance*) dan pemetaan rentang untuk kode yang dihasilkan |
| `StageInfo` | Tahap saat ini, tahap target kuotasi, rantai generasi, batas per-tahap |
| `ProjectInfo` | Metadata manifes cog, dependensi, fitur yang diaktifkan, triple target |
| `CodeSearch` | Kueri basis kode untuk fungsi, tipe, penggunaan, dan modul |
| `Schema` | Validasi struktural atas `TokenStream` yang dihasilkan |
| `DepGraph` | Graf dependensi modul, deteksi siklus, urutan topologis |
| `MetaBench` | Pewaktuan waktu kompilasi, penggunaan memori, dan penghitung |

Grup konteks standar (juga di `core.meta.contexts`) membundel subhimpunan umum:
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`,
`MetaTypes = [TypeInfo]`, `MetaSafe = [TypeInfo, AstAccess, CompileDiag]`,
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
dan `MetaFull`. Rincian API lengkap tersedia di **[stdlib → meta](/id/docs/stdlib/meta)**.

## Higiene, dalam satu kalimat {#hygiene-in-one-sentence}

Pengidentifikasi yang diperkenalkan di dalam `quote { ... }` tidak dapat secara
tidak sengaja menangkap pengikatan (*binding*) pemanggil, dan pengidentifikasi
yang disisipkan ke dalam kuotasi mempertahankan tanda cakupan aslinya. Lihat
[Kuotasi dan higiene](./quote-and-hygiene).

## Penahapan (staging), dalam satu paragraf {#staging-in-one-paragraph}

Sebuah `meta fn` biasa berjalan pada tahap 1; `quote { ... }` atau
`quote(0) { ... }` di dalamnya menghasilkan kode waktu eksekusi tahap-0. Ketika
Anda membutuhkan fungsi waktu kompilasi yang menghasilkan fungsi waktu kompilasi
lain, tulis `meta(2) fn` dengan `quote(1) { ... }` (tahap target selalu lebih
kecil secara ketat daripada tahap saat ini). Nilai lintas-tahap menggunakan
`lift(value)` atau `$(stage N){ expr }`. Lihat [Penahapan](./staging).

## Sandbox meta, dalam satu paragraf {#the-meta-sandbox-in-one-paragraph}

Setiap `meta fn` dieksekusi di dalam kotak pasir (*sandbox*) deterministik yang
melarang I/O jaringan, jam, keacakan, pembuatan proses, kode `unsafe`, dan
variabel global yang dapat diubah (*mutable globals*). Satu-satunya akses sistem
berkas yang diizinkan adalah pemuatan baca-saja berlingkup proyek melalui
`BuildAssets`. Hal ini menjaga kompilasi sebagai fungsi murni dari masukannya,
sehingga memungkinkan build yang dapat direproduksi dan penembolokan inkremental.
Lihat [Model kompilasi → sandbox](./compilation-model#the-meta-sandbox).

## Kapan menggunakan apa {#when-to-reach-for-what}

| Masalah | Perkakas |
|---------|----------|
| Menambahkan `Clone`, `PartialEq`, `Eq`, `Hash`, `Ord`, atau `Default` | `@derive(...)` |
| Mendefinisikan penangan derive kustom | `@derive_macro("Name")` pada `meta fn` |
| Menyisipkan evaluasi waktu kompilasi ke dalam konstanta | `@const(expr)` atau `meta fn` |
| Menulis literal SQL, regex, JSON, URI, atau shell bertipe-domain | Literal bertag bawaan (`sql#`, `rx#`, `json#`, `uri#`, `sh#`) |
| Menambahkan literal bertag khusus domain | `@tagged_literal("tag")` pada `meta fn` |
| Meloloskan (*escape*) nilai terinterpolasi secara otomatis | `@interpolation_handler("name")` pada `meta fn` |
| Pencocokan pola sintaks menjadi sintaks yang lebih sederhana | Deklaratif `meta name(params) { pattern => expr }` |
| Menghasilkan kode dari berkas skema proyek | `meta fn` dengan `using [BuildAssets, Schema, CompileDiag]` |
| Memproduksi `meta fn` tahap-1 dari generator tahap-2 | `meta(2) fn` mengembalikan `quote(1) { ... }` |

## Contoh kecil yang lengkap {#a-complete-small-example}

Penangan derive kustom yang mensintesis `to_url_query()` dan
`from_url_query()` untuk tipe rekaman menggunakan `TypeInfo`, `Hygiene`, dan
`CompileDiag`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`, `percent_decode`, `UrlError`, dan `UrlErrorKind` (`MissingScheme`,
`InvalidScheme`, `InvalidAuthority`, `InvalidPort`, `InvalidPercentEscape`,
`UrlTooLong`) berada dalam `core.net.url` (`parse_query_map` adalah pembantu
lokal-aplikasi yang memisahkan pasangan `k=v&...` menjadi `Map<Text, Text>`).
Perhatikan bahwa `$[for item in list { ... }]` mengambil pengidentifikasi
daftar polos (bukan `list.iter()`) dan mengekspansi pohon-token yang dikutip
mentah — hitung pengidentifikasi tahap-1 (`Token.ident`, `lift`) sebelum
`quote` dan sisipkan aliran token yang dihasilkan ke dalam pengulangan tersebut.

:::note{title="Status ekspansi saat ini untuk derive buatan pengguna"}

`@derive_macro("Name")` mendaftarkan penangan di `MetaRegistry` kompiler
selama Lintasan 1. Pada jalur kompilasi sumber biasa, derive bawaan (`Clone`,
`PartialEq`, `Eq`, `Hash`, ditambah `Ord` dan `Default` dalam build proyek)
diekspansi secara langsung, sedangkan nama derive yang tidak diterapkan
menghasilkan `W0507`. Lihat
[Implementasi protokol turunan](./derives).

:::

## Observabilitas {#observability}

- Diagnostik `CompileDiag` mengalir melalui jalur kompilasi standar
  (`verum build`, `verum check`, LSP, dan CI).
- Metrik pewaktuan dan memori waktu kompilasi tersedia secara terprogram melalui
  konteks `MetaBench`.
- Flag CLI khusus untuk membuang hasil ekspansi makro (`expand-macros`,
  `--show-expansions`) saat ini belum diimplementasikan pada `verum build` atau
  `verum check`.

## Bacaan lanjutan {#further-reading}

Bagian lain dari panduan metaprogramming:

- **[Model kompilasi](./compilation-model)** — jalur kompilasi multi-lintasan,
  kotak pasir, jaminan determinisme, dan batas sumber daya.
- **[Jenis makro](./macro-kinds)** — bentuk derive, atribut, mirip-fungsi, dan
  deklaratif.
- **[Kuotasi dan higiene](./quote-and-hygiene)** — `quote { ... }`, operator
  splice, `QuoteBuilder`, dan higiene himpunan-cakupan.
- **[Penahapan](./staging)** — `meta(N)` dan `quote(M)` multi-tahap, `lift`,
  `$(stage N){ ... }`, dan pelolosan `$$`.
- **[API aliran token](./token-api)** — `TokenStream`, `Token`, `Literal`,
  `MetaSpan`, `CompileDiag`, dan `core.meta.reflection`.
- **[Derives](./derives)** — derive bawaan dan semantik kode yang dihasilkan
  secara persis.
- **[Penangan literal](./literal-handlers)** — literal bertag bawaan,
  `@tagged_literal`, dan `@interpolation_handler`.
- **[Diagnostik](./error-codes)** — `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446`,
  `W0400`–`W0403`, `W0507`, `W1000`–`W1002`, dan saran `MetaLinter`.

Dan pada bagian terkait:

- **[Atribut](/id/docs/language/attributes)** — panduan penggunaan untuk atribut
  deklarasi.
- **[Referensi → fungsi meta](/id/docs/reference/meta-functions)** — registri
  lengkap fungsi `@name(...)` pada posisi ekspresi.
- **[Referensi → registri atribut](/id/docs/reference/attribute-registry)** —
  setiap atribut deklarasi terdaftar beserta target dan semantiknya.
- **[stdlib → meta](/id/docs/stdlib/meta)** — permukaan API dari setiap konteks
  meta.
- **[Buku panduan → menulis derive](/id/docs/cookbook/write-a-derive)** —
  panduan langkah demi langkah berbasis tugas.
- **[DSL Pembuktian](/id/docs/language/proof-dsl)** — integrasi taktik dan
  pembuktian.
