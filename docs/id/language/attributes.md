---
sidebar_position: 18
title: "Atribut"
description: "Anotasi waktu kompilasi @name di Verum: derivasi, tata letak memori, verifikasi, FFI, optimasi, pengujian, dan kompilasi kondisional."
locale: "id"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/id/docs/language/attributes"
---

# Atribut {#attributes}

Atribut (ditulis `@name` atau `@name(args)`) adalah anotasi waktu kompilasi
yang ditempelkan pada deklarasi, blok, bidang, varian, cabang pencocokan, atau perulangan yang
tepat mengikutinya. Atribut mengendalikan derivasi protokol, tata letak memori,
strategi verifikasi, penautan FFI, petunjuk optimasi, pengujian, dan
kompilasi kondisional.

Halaman ini merupakan panduan penggunaan. Untuk tabel per-atribut lengkap dan
kode validasi, lihat
**[Registri atribut](/id/docs/reference/attribute-registry)**.

## Mulai cepat {#quick-start}

Gabungkan `@derive(Clone, PartialEq, Eq)`, `@repr(C)`, dan `@inline(always)` pada sebuah
tipe dan fungsi pembantu dalam satu berkas yang dapat dijalankan:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## Sintaks {#syntax}

```verum
@derive(Clone, PartialEq)                  // pada tipe
@verify(thorough)                          // pada fungsi
@cfg(feature = "gpu")                      // pada item atau blok apa pun
@test                                      // menandai uji unit
public fn api_entry() { ... }
```

Bentuk:

- `@name` — atribut polos.
- `@name(arg1, arg2)` — argumen posisional.
- `@name(key = value)` atau `@name(key: value)` — argumen bernama (`=` lebih
  disukai pada kode baru; baik `=` maupun `:` diterima oleh tata bahasa).

Atribut selalu menempel pada item **berikutnya**. Atribut tingkat modul
(seperti `@profile(systems)`, `@no_implicit_prelude`, atau `@cfg(...)`)
ditempatkan tepat di atas tajuk `module`. Verum menggunakan awalan `@`
secara seragam dan tidak memiliki sintaks atribut berkurung siku.

## Keluarga atribut umum {#common-attribute-families}

### Derivasi — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

Pada jalur kompilasi sumber biasa, kompiler mengekspansi:

- `Clone` (dengan opsi `@clone(copy)` pada bidang `Copy`), `PartialEq`, `Eq`,
  dan `Hash` untuk tipe rekaman dan tipe jumlah nominal.
- `Ord` dan `Default` untuk rekaman proyek yang tidak kosong (`PartialOrd` disediakan
  secara otomatis oleh implementasi menyeluruh pustaka standar untuk `Ord`).

Meminta protokol yang tidak didukung di dalam `@derive(...)` memancarkan peringatan `W0507`;
implementasikan protokol tersebut secara eksplisit dengan `implement Proto for T { ... }`. Lihat
**[Implementasi protokol turunan](/id/docs/language/meta/derives)**.

### Tata letak — `@repr`, `@align`, `@packed`, `@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // tata letak kompatibel-C
@repr(transparent) type Wrapper is (Int);                   // tata letak identik dengan tipe dalam
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // paksa perataan 16-bita
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // hapus bantalan antar-bidang

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` sah **hanya pada tipe** (tidak pernah pada fungsi). `@bitfield` tidak dapat
digabungkan dengan `@repr` atau `@packed`.

### Verifikasi — `@verify` {#verification-verify}

```verum
@verify(runtime)           // hanya asersi runtime
@verify(static)            // pemeriksaan tingkat-tipe statis dan CBGR
@verify(formal)            // verifikasi SMT penuh (bawaan produksi yang disarankan)
@verify(fast)              // batas waktu singkat; dapat menyerah pada tujuan yang sulit
@verify(proof)             // bukti taktik yang disediakan pengguna, diperiksa ulang oleh kernel
@verify(thorough)          // balapan portofolio dengan batas waktu diperpanjang + pemeriksaan terminasi
@verify(reliable)          // thorough + kesepakatan bulat pemecah ganda
@verify(certified)         // reliable + sertifikat bukti yang dapat diekspor & diperiksa ulang oleh kernel
@verify(synthesize)        // mensintesis istilah dari spesifikasi
@verify(complexity_typed)  // verifikasi waktu-polinomial aritmetika terbatas
@verify(coherent_static)   // pemeriksaan koherensi operasional statis
@verify(coherent_runtime)  // coherent_static + emisi monitor runtime
@verify(coherent)          // verifikasi koherensi statis + runtime dua arah penuh
```

Strategi menentukan **jaminan jenis apa** yang Anda inginkan; subsistem pemecah
memilih **backend mana** yang melunasi kewajiban tersebut melalui perute
kapabilitas.

**Semantik strategi:**

| Strategi | SMT? | Pengali batas waktu | Validasi silang | Ekspor sertifikat | Kapan digunakan |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | t/a | — | — | pengembangan / awakutu, menerima biaya runtime |
| `static` | — | t/a | — | — | pemeriksaan struktural / CBGR saja |
| `formal` | ✓ | 1× | — | — | bawaan untuk kewajiban penyempurnaan |
| `proof` | ✓ / taktik | 1× | pemeriksaan ulang kernel | — | bukti taktik yang disediakan pengguna |
| `fast` | ✓ | 0.3× | — | — | IDE / saat mengetik, menerima cakupan parsial |
| `thorough` | ✓ | 2× | portofolio | — | build rilis, invarian wajib & terminasi |
| `reliable` | ✓ | 2× | kesepakatan pemecah ganda | — | kode berjaminan tinggi yang mensyaratkan kesepakatan pemecah |
| `certified` | ✓ | 3× | portofolio + pemutaran ulang kernel | ✓ | pengiriman sertifikat bukti yang dapat diekspor |
| `synthesize` | ✓ | 5× | — | — | menurunkan badan fungsi dari spesifikasi |
| `complexity_typed` | ✓ | terbatas | — | — | fragmen waktu-polinomial aritmetika terbatas |
| `coherent_static` | ✓ | 1× | — | — | pemeriksaan koherensi operasional waktu kompilasi |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` ditambah emisi monitor runtime |
| `coherent` | ✓ | 2× | dua arah | — | validasi koherensi statis + runtime penuh |

Pengaturan sisi pemecah (batas waktu, batas memori, strategi kuantor, tembolok) berada
di `verum.toml` di bawah `[verify.solver]` — lihat
**[verifikasi → penyetelan pemecah](/id/docs/verification/solver-tuning)** dan
**[verifikasi → perutean SMT](/id/docs/verification/smt-routing)**.

**Prioritas** (tertinggi → terendah):

1. Tanda CLI (`verum verify --mode thorough` atau `-m thorough`).
2. `[verify.profiles.<name>]` jika `--verify-profile <name>` disetel.
3. Atribut `@verify(<strategy>)` pada item.
4. `[verify].default_strategy` tingkat atas.
5. Bawaan built-in (`formal`).

:::note{title="Penimpaan manifes per modul"}
`[verify.modules."<path>"]` diterima oleh pengurai manifes `verum.toml` sebagai
bagian berpandangan ke depan yang dicadangkan, namun pengiriman per modul belum
terhubung ke alur verifikasi. Gunakan atribut `@verify(...)` tingkat item atau
profil bernama `[verify.profiles.<name>]` dengan `--verify-profile` untuk penimpaan aktif.
:::

`@verify` tidak dapat diulang (`W0403` jika ditumpuk dua kali pada satu item). Rangkaikan
strategi cadangan dalam satu atribut (`@verify([proof, static, runtime])`):

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... badan bukti formal ...
}
```

Verifikasi cadangan lingkup-proyek dikonfigurasi di `verum.toml` melalui
`[verify].default_strategy` (untuk alur verifikasi) dan
`[profile.<name>].verification` (untuk profil build):

```toml
[verify]
default_strategy = "formal"       # salah satu dari 13 strategi tata bahasa

[profile.release]
verification = "certified"        # strategi apa pun atau "none" (huruf kecil, tanpa garis bawah)
```

| Pengaturan | Bawaan | Nilai yang diterima |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | Salah satu dari 13 strategi tata bahasa (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`). |
| `[profile.<name>].verification` | `"runtime"` | `"none"` atau tingkat verifikasi apa pun yang diserialisasi dalam huruf kecil (`runtime`, `static`, `fast`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `synthesize`, `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`). |

### Determinisme — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // peringatan pada callee non-deterministik (bawaan)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // galat pada callee non-deterministik
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` adalah **kontrak determinisme titik-mengambang yang menanggung beban** yang mengunci
fungsi ke semantik titik-mengambang yang dapat direproduksi bit demi bit:

1. **Mode pembulatan** — bulat-ke-terdekat-genap; badannya tidak boleh membuka cakupan
   `with_rounding(...)`.
2. **Tanpa kontraksi FMA** — *codegen* memancarkan instruksi `mul` + `add` terpisah
   bahkan pada perangkat keras dengan FMA nativ.
3. **Pembatasan pustaka matematika** — pemanggilan transendental dibatasi pada
   himpunan bagian kanonik [`core.math.ieee754_deterministic`](/id/docs/stdlib/math).
   Pemanggilan ke fungsi `libm` platform akan ditandai.

Properti ini merambat: memanggil *callee* non-deterministic-fp memancarkan peringatan
di bawah `@deterministic_fp` dan galat keras di bawah `@deterministic_fp(strict)`.

#### Mengapa ini terpisah dari `pure fn` {#why-this-is-separate-from-pure-fn}

`pure fn` (dan alias `@pure`-nya) mendeklarasikan properti komputasional waktu-kompilasi `Pure`
(tanpa efek samping, biaya *runtime* nol). Determinisme FP adalah
sumbu yang independen: sebuah fungsi dapat murni namun bergantung pada perangkat keras (menggunakan FMA
atau `libm` platform), atau tidak murni namun deterministik FP (melakukan *logging* sembari membatasi
operasi titik-mengambang pada himpunan bagian deterministik).

| Jalur | Rekomendasi |
|---|---|
| Komputasi *block-hash* konsensus / *state-root* | `@deterministic_fp(strict)` |
| Langkah CPTP / Lindbladian pada matriks densitas holon | `@deterministic_fp(strict)` |
| Pembangkitan polinomial jejak STARK / Halo2 | `@deterministic_fp(strict)` |
| Kernel numerik *reproducible-build* | `@deterministic_fp(strict)` |
| Rendering UI terikat-performa, *hot loop* simulasi | biarkan tanpa anotasi (FMA + matematika nativ diizinkan) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### Optimasi — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize` menerima `@vectorize`, `@vectorize(force)`, atau
  `@vectorize(width: N)` pada perulangan atau fungsi.
- `@unroll(N)` dan `@unroll(full)` berlaku untuk **perulangan** (`@no_unroll` menonaktifkan
  pembukaan perulangan).
- Pasangan yang bertentangan (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` +
  `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`) memancarkan
  `W0402`.

### Pengujian — `@test`, `@property`, `@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### Kompilasi kondisional — `@cfg` {#conditional-compilation-cfg}

Kondisi yang ditumpuk pada sebuah deklarasi harus semuanya terpenuhi. Kondisi pada cabang
tipe jumlah mengendalikan apakah cabang tersebut ada. Kondisi pada bidang *payload* bernama
mengendalikan bidang apa saja yang tersedia bagi konstruktor dan pola.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

Di macOS, `Data` memiliki satu bidang dan `Darwin` tersedia. Di Windows,
`Data` juga memiliki `extra`, dan `ArmWindows` tersedia di AArch64.

`@cfg` tidak terbatas pada deklarasi. Ia juga menyaring **blok
pernyataan**, **metode di dalam blok `implement`**, dan dapat dibaca
sebagai **nilai `Bool`**:

```verum
fn tune() {
    // Blok pernyataan: blok yang dikecualikan tidak dikompilasi DAN tidak
    // diperiksa tipenya, sehingga boleh mereferensikan nama khusus platform.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Posisi nilai: nilai kebenaran dari predikat itu sendiri.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Blok yang disaring adalah sebuah **pernyataan** dan tidak menghasilkan nilai, sehingga rantai blok `@cfg`
tidak dapat menjadi ekspresi ekor fungsi:

```verum
// SALAH — badannya terdiri dari dua pernyataan, sehingga `pick` menghasilkan Unit:
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Gunakan pernyataan `return` eksplisit (dengan ekspresi ekor cadangan untuk platform
yang tidak tercantum), atau angkat predikat ke dalam ekspresi `if` ketika cabang menghasilkan nilai:

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

Di dalam blok `implement`, saring definisi metode per-platform secara langsung:

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

Badan yang dikecualikan dibuang sebelum pemeriksaan tipe, sehingga ia dapat menggunakan impor dan
intrinsik yang spesifik bagi targetnya. Setiap impor yang hanya dibutuhkan oleh blok tersaring
harus membawa `@cfg(...)` yang sesuai.

### Pembantu serialisasi {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### Validasi {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### Dokumentasi {#documentation}

Komentar `///` diubah menjadi `@doc("...")`. Pasang `@doc("...")` secara eksplisit saat
menghasilkan dokumentasi secara terprogram.

### Ekstraksi program {#program-extraction}

```verum
// Ekstrak bukti konstruktif sebagai kode yang dapat dijalankan (target Verum bawaan).
@extract
public fn double(n: Int) -> Int { n + n }

// Ekstrak ke Lean 4.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Ikat spesifikasi terverifikasi ke intrinsik runtime tanpa kehilangan
// tanda tangan permukaan yang diperiksa bukti.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

Lihat **[Verifikasi → Ekstraksi program](/id/docs/verification/program-extraction)**
dan **[Referensi → Registri atribut](/id/docs/reference/attribute-registry#program-extraction)**.

## Target atribut {#attribute-targets}

Setiap atribut terdaftar menentukan target AST mana yang boleh dianotasinya
(fungsi, tipe, bidang, varian, blok `implement`, protokol, modul,
perulangan, pernyataan, ekspresi, parameter, atau statis).

Kompiler menegakkan aturan target secara langsung:

- Menerapkan `@repr(...)` pada fungsi **ditolak tanpa syarat** di seluruh
  `verum check`, `verum verify`, dan `verum run`:

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- Ketidakcocokan target lainnya memancarkan `W0401` (`@name is not valid on <target>`),
  nama atribut tidak dikenal memancarkan `W0400` (atau `W0402` dalam mode validasi ketat),
  konflik memancarkan `W0402`, dan duplikat atribut yang tidak dapat diulang memancarkan `W0403`.

Lihat **[Registri atribut](/id/docs/reference/attribute-registry)** untuk target
yang diizinkan masing-masing atribut.

## Atribut kustom {#custom-attributes}

Penangan waktu kompilasi ditulis sebagai deklarasi `meta fn` menggunakan konteks
meta standar (`AstAccess`, `TypeInfo`, `CompileDiag`, `Hygiene`), dan
didaftarkan dengan `@derive_macro("Name")`, `@tagged_literal("tag")`, atau
`@interpolation_handler("name")`. Atribut penasihat juga dapat diperiksa
secara langsung melalui `core.meta.attribute.Attribute`.

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Validasi `content` saat waktu kompilasi dan pancarkan token via `quote { ... }`.
    quote { Bytes.from_hex($content) }
}
```

Lihat **[Metapemrograman](/id/docs/language/meta/overview)** dan
**[Empat jenis makro](/id/docs/language/meta/macro-kinds)** untuk model registrasi
dan ekspansi yang lengkap.

## Penumpukan {#stacking}

Beberapa atribut menumpuk dari atas ke bawah pada sebuah deklarasi:

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

Kompiler memvalidasi setiap atribut dalam tumpukan terhadap item target
serta memeriksa konflik dan duplikat yang tidak dapat diulang.
