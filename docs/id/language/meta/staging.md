---
sidebar_position: 5
title: "Kuotasi Multi-Tahap"
description: "Metaprogramming bertahap N-tingkat di Verum — meta(N), quote(M), lift lintas-tahap, $(stage N){ ... }, dan pelolosan $$."
locale: "id"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/id/docs/language/meta/staging"
---

# Kuotasi multi-tahap {#multi-stage-quoting}

Dalam metaprogramming satu tahap, sebuah `meta fn` berjalan pada **tahap 1**
dan menghasilkan kode untuk **tahap 0** (waktu eksekusi). Verum menggeneralisasi
ini menjadi **kuotasi N-tahap**: fungsi tahap-2 menghasilkan fungsi meta
tahap-1, fungsi tahap-3 menghasilkan fungsi tahap-2, dan seterusnya.

## Mulai cepat {#quick-start}

Pisahkan pentahapan waktu kompilasi (`@const fn` dievaluasi menjadi
konstanta `const`) dari eksekusi waktu jalan tahap-0 di dalam `fn main()`:

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## Tahap dan aritmetika tahap {#stages-and-stage-arithmetic}

| Tahap | Sintaks | Menghasilkan |
|:-----:|---------|--------------|
| 0 | `fn` (waktu eksekusi) | Dieksekusi pada waktu eksekusi |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` atau `quote(0) { ... }` → kode tahap-0 |
| 2 | `meta(2) fn` | `quote { ... }` atau `quote(1) { ... }` → kode `meta fn` tahap-1 |
| 3 | `meta(3) fn` | `quote { ... }` atau `quote(2) { ... }` → kode `meta(2) fn` tahap-2 |

Invarian koherensi-tahap yang mendasar (`grammar/verum.ebnf` `meta_modifier` dan
`quote_expr`, ditegakkan oleh kode kesalahan **`M405`**):

> Di dalam fungsi pada tahap `N`, `quote { ... }` polos menargetkan tahap `N - 1`.
> Sebuah `quote(M) { ... }` eksplisit **harus memenuhi `M < N`**.

Menulis `quote(2) { ... }` secara langsung di dalam `meta(2) fn` adalah
kesalahan tahap (`M405: Quote stage 2 >= current stage 2`); fungsi tahap-2
mengutip kode **tahap-1** dengan `quote(1) { ... }` (atau `quote { ... }` polos),
dan di dalam `meta fn` tahap-1 yang dihasilkan tersebut, `quote(0) { ... }`
(atau `quote { ... }` polos) mengutip kode **tahap-0**.

## Kapan multi-tahap sepadan digunakan {#when-multi-stage-is-worth-it}

Sebagian besar kode waktu kompilasi hanya membutuhkan tahap 1. Gunakan
`meta(2)` ketika Anda memiliki masalah pembuatan kode dua-tingkat yang nyata:

- **Pustaka penghasil makro** — pustaka yang menghasilkan derive atau codec
  tahap-1 terkhusus yang disesuaikan dengan skema atau protokol yang diberikan
  pengguna.
- **Spesialisasi bertahap** — tahap 2 memancarkan generator tahap-1 yang
  dikhususkan pada dimensi atau tata letak tetap, yang kemudian diekspansi
  oleh tahap 1 menjadi kernel waktu eksekusi.
- **Generator taktik** — tahap 2 menghasilkan taktik pembuktian tahap-1 yang
  dapat digunakan kembali.

## Mendeklarasikan fungsi tahap-2 {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // Tahap 2 menghasilkan kode Tahap 1 dengan quote(1) (atau quote polos):
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Tahap 1 menghasilkan kode waktu eksekusi Tahap 0 dengan quote(0) (atau quote polos):
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

Membaca dari luar ke dalam:

1. `meta(2) fn generator_for<T>` berjalan pada tahap 2.
2. `quote(1) { ... }` menurunkan tahap dari 2 ke 1, menghasilkan token untuk
   `meta fn inner()` tahap-1.
3. Di dalam `inner()`, `quote(0) { ... }` menurunkan tahap dari 1 ke 0,
   menghasilkan fungsi waktu eksekusi.

## Referensi lintas-tahap {#cross-stage-references}

Pengikatan yang dibuat pada tahap `N` **tidak terlihat secara implisit** di
dalam blok kuotasi yang menargetkan tahap `N - 1` atau lebih rendah; Anda harus
melintasi batas tahap secara eksplisit. Tiga mekanisme menangani hal ini:

### `lift(expr)` — mengangkat nilai menjadi token {#lift-expr-lift-a-value-into-tokens}

`lift(expr)` mengevaluasi `expr` pada tahap saat ini dan menyematkan nilainya
sebagai literal token ke dalam keluaran yang dikutip (gula sintaktis untuk
`$(stage current){ expr }`):

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // pengikatan tahap-1
    quote(0) {
        let y: Int = lift(x);    // disematkan sebagai literal 42 dalam kode tahap-0
    }
}
```

### `$(stage N){ expr }` — pelolosan tahap eksplisit {#stage-n-expr-explicit-stage-escape}

Mengevaluasi `expr` pada tahap `N` dan menyisipkan hasilnya ke dalam kuotasi
yang melingkupinya:

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### Kedalaman splice multi-tahap (`$`, `$$`, `$$$`) {#multi-stage-splice-depth}

Jumlah karakter `$` di awal menentukan berapa tingkat kuotasi ke atas yang
dibaca oleh suatu splice:

- `$var` — menyisipkan dari penghasil kuotasi yang melingkupinya (tahap `N - 1`
  di dalam generator tahap-`N`, atau tahap 1 di dalam kuotasi tahap-0).
- `$$var` — menyisipkan dari satu tingkat kuotasi lebih luar (tahap 2 ke dalam
  kuotasi tahap-0 yang bersarang di dalam kuotasi tahap-1).
- `$$$var` — menyisipkan dari dua tingkat lebih luar (tahap 3 ke dalam tahap 0).

Aturan yang sama berlaku untuk splice ekspresi (`${expr}`, `$${expr}`) dan
pengulangan (`$[for ...]`, `$$[for ...]`).

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // disisipkan apa adanya dari tahap 2 ke tahap 0
            }
        }
    }
}
```

Menulis `$body` di dalam `quote(0)` bagian dalam akan mencari pengikatan tahap-1
bernama `body` alih-alih parameter tahap-2 tersebut.

## Kesalahan ketidakcocokan tahap {#stage-mismatch-errors}

Kompiler melacak tahap setiap fungsi, kuotasi, dan pengikatan, lalu
memunculkan kesalahan seri-`M` terstruktur dan peringatan lint `W10xx` jika
terjadi pelanggaran:

| Kode | Penyebab | Perbaikan |
|------|----------|-----------|
| `M006` | Tingkat tahap tidak valid dalam `meta(N)` atau `quote(M)` | Gunakan tingkat tahap bilangan bulat non-negatif yang valid |
| `M007` | Pelanggaran koherensi tahap | Jaga agar pemanggilan lintas-tahap berurutan dari tahap lebih tinggi ke tahap lebih rendah |
| `M405` | `QuoteStageError`: `quote(target)` memiliki `target >= current` | Pastikan `target < current` (mis. `quote(1)` di dalam `meta(2) fn`) |
| `M406` | `LiftTypeMismatch`: nilai tidak dapat diangkat menjadi token | Ekstrak representasi yang dapat diangkat (primitif, `Text`, `TokenStream`, `List`) sebelum memanggil `lift(...)` |
| `W1000` / `W1001` / `W1002` | Lint tahap: ketidakcocokan tahap kuotasi, tahap tidak terpakai, atau penurunan tahap | Selaraskan anotasi tahap dengan sarang kuotasi yang sebenarnya |

## Batasan `lift` {#lift-limits}

Nilai dengan representasi token waktu kompilasi kanonis dapat diangkat
(primitif seperti `Int`, `Float`, `Bool`, `Char`, `Text`, `TokenStream`, `Token`,
serta `List` dari nilai yang dapat diangkat). Nilai tanpa representasi sumber
tidak dapat diangkat dan gagal dengan **`M406`**:

- Penunjuk fungsi (*function pointer*) atau closure.
- Referensi (`&T`, `&checked T`, `&unsafe T`).
- Pegangan waktu eksekusi buram (soket, deskriptor berkas, mutex).

Ekstrak metadata yang dapat diserialisasi (nama, jumlah, konstanta primitif)
sebelum memanggil `lift(...)`.

## Penahapan (staging) dan higiene {#staging-and-hygiene}

Setiap tahap memelihara himpunan cakupan higienenya sendiri. Gunakan
`Hygiene.stage_unique_ident(base)` (atau `StageInfo.stage_unique_ident(base)`)
saat menghasilkan pengidentifikasi yang harus tetap berbeda di seluruh tahap
bersarang:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // pengikatan berbeda yang dihasilkan tahap-2
                let $inner_name = 2;   // pengikatan berbeda yang dihasilkan tahap-1
                $$outer_name + $inner_name
            }
        }
    }
}
```

## Mengawakutu kode multi-tahap {#debugging-multi-stage-code}

1. **Konteks `StageInfo` (`core.meta.contexts.StageInfo`)** — kueri keadaan tahap
   secara langsung di dalam `meta fn` dan catat melalui `CompileDiag.emit_note(...)`:
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - Batas per-tahap: `stage_iteration_limit()`, `stage_recursion_limit()`,
     `stage_memory_limit()`, `stage_timeout_ms()`.

2. **Diagnostik ketidakcocokan tahap** — melaporkan rentang yang bermasalah
   bersama tahap saat ini, tahap target, dan petunjuk korektif di dalam pesan
   diagnostik.

## Contoh praktis — spesialisasi kernel bertahap {#practical-example-staged-kernel-specialisation}

Generator tahap-2 menerima dimensi tensor waktu kompilasi dan memancarkan fungsi
meta tahap-1 yang disesuaikan dengan bentuk tersebut, yang pada gilirannya
memancarkan fungsi waktu eksekusi tahap-0 dengan ukuran ubin (*tile size*) yang
telah disematkan:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## Lihat juga {#see-also}

- **[Model kompilasi](./compilation-model)** — jalur kompilasi multi-lintasan dan
  jaminan kotak pasir.
- **[Kuotasi dan higiene](./quote-and-hygiene)** — kuotasi satu-tahap dan
  higiene himpunan-cakupan.
- **[API aliran token](./token-api)** — `TokenStream`, `Token`, `MetaSpan`,
  dan `StageInfo`.
- **[Diagnostik](./error-codes)** — `M006`, `M007`, `M405`, `M406`, dan
  `W1000`–`W1002`.
