---
sidebar_position: 4
title: Registri Atribut
description: "Referensi lengkap atribut deklarasi Verum, target yang valid, argumen, dan aturan validasinya."
locale: "id"
canonicalId: "reference/attribute-registry"
canonicalSha256: "f23ee3426830ea74"
slug: "/id/docs/reference/attribute-registry"
---

# Registri Atribut {#attribute-registry}

Semua atribut deklarasi standar, disusun berdasarkan tujuan. Setiap tabel mencantumkan
penulisan atribut, target yang valid, dan semantiknya.

Atribut deklarasi divalidasi oleh validator atribut parser
(`crates/verum_fast_parser/src/attr_validation.rs`) dan registri atribut
standar (`crates/verum_types/src/attr/standard.rs`). Setiap atribut di
`standard.rs` dikenali oleh `attr_validation.rs`, bersama dengan atribut
spesifikasi yang dikonsumsi oleh kompiler dan awalan `@builtin_*`.

:::caution{title="Kode validasi atribut dan nama yang tidak terdaftar"}

Validator parser mengeluarkan empat kode diagnostik pada atribut deklarasi:

| Kode | Arti |
|------|------|
| `W0400` | Atribut tidak dikenal (diterima sebagai peringatan tanpa efek pada mode bawaan). |
| `W0401` | Atribut valid yang ditempatkan pada target yang tidak didukung (misalnya `@inline` pada field atau `@value` pada fungsi). |
| `W0402` | Pasangan atribut yang bertentangan pada satu item (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`), atau atribut tidak dikenal yang ditolak pada mode ketat (`allow_unknown = false`). |
| `W0403` | Duplikat atribut yang tidak dapat diulang (`@inline`, `@cold`, `@hot`, `@repr`, `@derive`, `@verify`, `@specialize`, `@align`, `@packed`, `@optimize`, `@test`, `@bench`, `@ignore`, `@profile`, `@feature`). |

Selain itu, `@repr` pada fungsi ditolak tanpa syarat sebagai galat kompilasi
selama validasi target alur kerja kompilasi
(`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`,
dipanggil dari `phase_type_check`).

**Atribut yang saat ini tidak terdaftar (mengeluarkan `W0400`):** nama-nama berikut
didokumentasikan sebagai anotasi tingkat desain atau tidak didukung dan **tidak**
terdaftar di `attr_validation.rs`:

- `@cap` — tidak didukung sebagai anotasi otorisasi bawaan (lihat
  [kapabilitas](/id/docs/stdlib/security/capabilities)).
- `@fuzz` — anotasi fuzz-harness VCS (tidak ada dalam tabel atribut kompiler).
- `@requires_runtime` — penanda ketergantungan fitur runtime yang tidak terdaftar (tidak diimplementasikan; mengeluarkan `W0400` pada kode sumber).
- `@tactic` — taktik pembuktian dideklarasikan melalui sintaks taktik, bukan melalui atribut.
- `@vbc_direct_lowering` — penanda lowering internal, bukan atribut kode sumber yang terdaftar.

**Konvensi penamaan Verum:** Verum mendeklarasikan makro dengan `meta fn`,
`meta name(...) { ... }`, `@derive_macro("Name")`, `@tagged_literal("tag")`,
dan `@interpolation_handler("name")` — semuanya terdaftar. Gunakan
penulisan kanonis `@noreturn`, `@offset(N)`, dan `@ignore`.

:::

## Mulai cepat {#quick-start}

Gabungkan `@derive(Clone, PartialEq, Eq)`, `@repr(C)`, dan `@inline(always)` pada sebuah
rekaman dan fungsi pembantu yang diperiksa oleh registri atribut:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## Derivasi {#derive}

| Atribut | Target | Hasil |
| --- | --- | --- |
| `@derive(Clone)` | Tipe nilai nominal | Merekonstruksi nilai menggunakan operasi yang dideklarasikan dari komponennya. |
| `@clone(copy)` | Field bernama dari tipe yang menurunkan `Clone` | Menyalin nilai yang disimpan secara persis. Memerlukan `Copy` pada pembawanya dan mempertahankan penyempurnaan yang dideklarasikan pada field tersebut. |
| `@derive(PartialEq)` | Tipe nilai nominal | Menghasilkan perbandingan struktural menggunakan implementasi field. |
| `@derive(Eq)` | Tipe nilai nominal | Menghasilkan perbandingan struktural dan memerlukan `Eq` pada komponennya. |
| `@derive(Hash)` | Tipe nilai nominal | Melakukan hash pada field dan diskriminator aktif untuk tipe jumlah. |
| `@derive(Ord)` | Rekaman proyek tidak kosong | Menghasilkan perbandingan leksikografis. Pustaka standar menyediakan `PartialOrd` melalui implementasi selimutnya untuk `Ord`. |
| `@derive(Default)` | Rekaman proyek tidak kosong | Membangun rekaman dari nilai bawaan tipe field-nya. |

Derivasi yang tidak didukung dalam sebuah proyek menghasilkan `W0507`. Tipe yang memerlukan `Copy`,
serialisasi, tampilan, atau builder membutuhkan implementasi eksplisit dari
kontrak yang sesuai kecuali dibangun melalui generator derivasi yang terdaftar di perkakas.
Lihat [implementasi protokol turunan](/id/docs/language/meta/derives).

## Tata Letak {#layout}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@repr(C)` | type | tata letak kompatibel dengan C, tanpa pengurutan ulang field |
| `@repr(transparent)` | type (satu field) | tata letak identik dengan field di dalamnya |
| `@repr(align(N))` | type | paksa perataan ke `N` byte |
| `@repr(packed)` | type | tanpa padding di antara field |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | tipe jumlah | pilih lebar diskriminan (`Int8`..`Int64` bertanda, `Byte`, `USize`/`ISize`, dan alias huruf kecil seperti `u8`..`u64` juga diterima) |
| `@align(N)` | type, field | paksa perataan ke `N` byte |
| `@packed` | type | hapus padding di antara field (bertentangan dengan `@bitfield`) |
| `@bitfield` | type | deklarasikan wadah bitfield padat (bertentangan dengan `@repr` dan `@packed`) |
| `@bits(N)` | field | tentukan lebar bit `N` untuk sebuah field dalam tipe `@bitfield` |
| `@offset(N)` | field | tentukan offset bit eksplisit `N` dalam tata letak `@bitfield` jarang |
| `@endian(big \| little \| native)` | type, field | tentukan urutan byte untuk bitfield multi-byte dan serialisasi |
| `@register_block` | type | tandai blok register perangkat keras yang dipetakan ke memori |
| `@used` | static, const | cegah eliminasi kode mati pada simbol |

[Kueri tata letak tipe](/id/docs/language/type-properties) dapat menurunkan ukuran
dan perataan sebuah tipe jumlah dengan data di setiap varian untuk satu representasi
unsigned 8-, 16-, atau 32-bit. Field pertama dimulai pada batas delapan-byte
berikutnya.

## Verifikasi {#verification}

Atribut `@verify` menerima **strategi semantik** — solver di balik layar
(adapter tunggal, portofolio, …) adalah detail implementasi yang dipilih
oleh perute kapabilitas. Strategi disusun pada tangga ν-ordinal yang
monoton secara ketat; lihat
**[verifikasi → verifikasi bertahap](../verification/gradual-verification.md)**
untuk tangga lengkap dan semantik operasionalnya.

Kumpulan lengkap yang diterima oleh tata bahasa:

| Atribut | Target | ν-ordinal | Semantik |
|---------|--------|:---------:|----------|
| `@verify(runtime)` | fn, type | 0 | pemeriksaan asersi runtime saja; tanpa pembuktian formal |
| `@verify(static)` | fn, type | 1 | verifikasi tingkat tipe statis saja |
| `@verify(fast)` | fn, type | 2 | optimalkan untuk verifikasi cepat (perute kapabilitas dengan batas waktu yang dikurangi); dapat mengorbankan kelengkapan pada target yang sulit |
| `@verify(complexity_typed)` | fn, type | < ω (n) | verifikasi aritmetika terbatas (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); waktu polinomial; anggaran CI ≤ 30 dtk. Gunakan untuk protokol kripto, waktu nyata, tertanam |
| `@verify(formal)` | fn, type | ω | verifikasi SMT penuh dengan strategi bawaan (bawaan produksi yang direkomendasikan) |
| `@verify(proof)` | fn, type | ω + 1 | blok taktik yang disediakan pengguna; kernel memeriksa ulang. Mendominasi SMT dan mengizinkan induksi. Gunakan untuk teorema / lema dasar |
| `@verify(thorough)` | fn, type | ω · 2 | kelengkapan maksimum; perlombaan portofolio dengan batas waktu diperpanjang; wajib `decreases` / `invariant` / `frame` |
| `@verify(reliable)` | fn, type | ω · 2 + 1 | `thorough` + kesepakatan lintas solver: dua adapter solver independen harus keduanya mengembalikan UNSAT; ketidaksepakatan apa pun → UNKNOWN |
| `@verify(certified)` | fn, type | ω · 2 + 2 | `reliable` + materialisasi sertifikat, pemeriksaan ulang kernel, ekspor multi-format — diperlukan untuk ekspor `.verum-cert` (Coq / Lean / Dedukti / Metamath) |
| `@verify(coherent_static)` | fn, type | ω · 2 + 3 | koherensi operasional lemah — α-cert + klaim ε simbolis; polinomial dalam `\|P\|·\|φ\|`; CI ≤ 60 dtk |
| `@verify(coherent_runtime)` | fn, type | ω · 2 + 4 | koherensi operasional hibrida — α-cert + pemantau ε runtime; terbatas jejak; CI ≤ 5 mnt |
| `@verify(coherent)` | fn, type | ω · 2 + 5 | koherensi operasional ketat — pemeriksaan dua arah α/ε; eksponensial tunggal; CI ≤ 30 mnt. Gunakan untuk kode keselamatan kritis yang memerlukan koherensi operasional penuh |
| `@verify(synthesize)` | fn, type | ≤ ω · 3 + 1 | mode sintesis — hasilkan term yang memenuhi spesifikasi alih-alih memeriksanya; perute kapabilitas mengirim ke adapter berkemampuan sintesis (berbasis SyGuS) |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | tandai pernyataan sebagai aksioma tepercaya yang dipinjam dari kerangka kerja eksternal. Ditampilkan oleh `verum audit --framework-axioms`. |
| `@framework_translate(src, dst, "citation")` | axiom, theorem, lemma | — | sitasi jembatan translasi lintas kerangka kerja. |

Beberapa strategi dapat dirangkai (`@verify([proof, static, runtime])`) untuk
menyatakan *rantai cadangan* verifikasi — strategi pertama yang berhasil menang;
strategi berikutnya berfungsi sebagai jaring pengaman untuk kewajiban yang tidak
dapat diselesaikan oleh strategi sebelumnya. Rantai ditulis dari paling tepercaya di kiri;
tangga strategi di sisi kernel memberlakukan monotonisitas ketat, sehingga
`@verify([runtime, proof])` ditolak sebagai rantai yang tidak terbentuk dengan baik.

## Keamanan {#safety}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@trusted` | fn | tandai fungsi sebagai terverifikasi-aman meskipun terdapat operasi tidak aman (dilacak audit) |
| `@unsafe_fn` | fn | tandai fungsi sebagai memerlukan konteks tidak aman |
| `@must_use` / `@must_use("msg")` | fn, type | beri peringatan jika nilai kembalian tidak digunakan |
| `@must_consume` | type | alias untuk `type linear` — nilai harus dikonsumsi tepat satu kali |
| `@must_handle` | type | tipe galat/hasil yang wajib ditangani pemanggil |
| `@noescape` | param | batasi peminjaman parameter terkelola pada panggilan sinkron |
| `@unreachable` | match arm, expr | dokumentasikan bahwa jalur kode ini tidak dapat dijangkau |
| `@pure` | fn | alias atribut yang menyatakan tidak ada efek samping (lebih disarankan pengubah `pure fn`) |
| `@deterministic_fp` | fn | semantik titik-mengambang yang dapat direproduksi bit-demi-bit. Mengunci mode pembulatan ke round-to-nearest-even; melarang kontraksi FMA; membatasi panggilan libm ke `core.math.ieee754_deterministic`. Bawaannya memperingatkan pada pemanggil non-deterministik. |
| `@deterministic_fp(strict)` | fn | mode ketat: setiap panggilan ke callee non-deterministic-fp adalah galat waktu kompilasi, bukan peringatan. |
| `@constant_time` | fn | tandai jalur kode kriptografis sebagai berwaktu konstan |

Catatan: status fungsi murni secara kanonis menggunakan pengubah kata kunci **`pure fn`**
dalam tanda tangan fungsi (dilacak oleh `verum_types::computational_properties`
pada waktu kompilasi dengan nol overhead runtime), bukan `@pure`. Lihat
**[bahasa → atribut](/id/docs/language/attributes)**.

## Ekstraksi program {#program-extraction}

Atribut `@extract*` menandai bukti konstruktif dan teorema untuk
**ekstraksi program** oleh `verum extract`: berkas yang dihasilkan berisi
*konten komputasional* fungsi dalam bahasa target yang dipilih.
Hal ini berbeda dari `verum export`, yang menghasilkan *sertifikat pembuktian*
untuk diperiksa ulang oleh pembukti eksternal.

### Tata bahasa argumen {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

Kwarg `realize=` memotong jalur sintesis badan —
emiter menghasilkan pembungkus tipis yang mendelegasikan ke fungsi
asli yang disebutkan. Ini mempertahankan tanda tangan permukaan yang terverifikasi
sambil mengikat perancah hasil ekstraksi ke primitif runtime tulisan tangan
(stub kripto, pembungkus intrinsik, syscall asing).

### Tabel atribut {#attribute-table}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@extract` | fn, theorem, lemma, corollary | ekstrak sebagai program yang dapat dijalankan pada target bawaan (`verum`). |
| `@extract(<target>)` | sama | ekstrak ke `verum` \| `ocaml` \| `lean` \| `coq`. |
| `@extract(realize="fn")` | sama | ikat permukaan terverifikasi ke fungsi asli `fn` alih-alih menyintesis. Target bawaan = `verum`. |
| `@extract(<target>, realize="fn")` | sama | kombinasi target eksplisit + pengikatan asli. |
| `@extract_witness` | theorem | hasilkan hanya saksi eksistensial dari bukti eksistensi konstruktif; kewajiban pembuktian diselesaikan dalam tangga verifikasi Verum, tidak dihasilkan ulang. |
| `@extract_witness(<target>)` | theorem | sama dengan target eksplisit. |
| `@extract_witness(realize="fn")` | theorem | pengikatan saksi ke fungsi asli. |
| `@extract_witness(<target>, realize="fn")` | theorem | kombinasi lengkap. |
| `@extract_contract` | fn bertipe penyempurnaan | pertahankan penyempurnaan sebagai pemeriksaan kontrak runtime dalam kode hasil ekstraksi. |
| `@extract_contract(<target>)` | sama | dengan target eksplisit. |
| `@extract_contract(realize="fn")` | sama | pembungkus kontrak yang terikat ke primitif asli. |
| `@extract_contract(<target>, realize="fn")` | sama | kombinasi lengkap. |

Satu deklarasi dapat membawa beberapa atribut `@extract*` —
masing-masing menghasilkan berkas terpisah di direktori targetnya.

### Jalur keluaran {#output-paths}

`verum extract` menulis satu berkas per pasangan (deklarasi, target):

| Target | Jalur | Dapat diperiksa ulang oleh |
|--------|-------|----------------------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

Timpa direktori induk dengan `verum extract --output <dir>`.

### Contoh {#examples}

```verum
// Ekstraksi Verum bawaan — dapat diperiksa ulang oleh `verum check`.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Ekstraksi OCaml dengan badan lengkap.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// Ekstraksi saksi saja (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// Ekstraksi yang mempertahankan kontrak melintasi batas FFI.
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// Ikat spesifikasi terverifikasi ke pembungkus intrinsik runtime.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Kombinasi target Coq + pengikatan asli.
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// Penerapan multi-target dari satu definisi terverifikasi.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

Untuk panduan lengkap — matriks cakupan, jejak audit, jebakan umum, dan
integrasi alur kerja pembangunan — lihat
**[Verifikasi → Ekstraksi program](/id/docs/verification/program-extraction)**.

Setelan bawaan tingkat proyek dan penimpaan per-modul berada di bagian `[verify]`
dari `verum.toml` — lihat
**[referensi → verum.toml](/id/docs/reference/verum-toml#verify-formal-verification)**.

## FFI dan platform {#ffi-and-platform}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@extern("C")` | fn, blok extern | tautan C |
| `@extern("C", calling_convention = "X")` | fn | timpa konvensi pemanggilan |
| `@export` / `@export("C")` | fn | ekspor simbol untuk FFI |
| `@import(from = "lib", name = "sym")` | fn | impor simbol eksternal |
| `@link(name = "lib", kind = static \| dylib)` | module | tautkan pustaka eksternal |
| `@calling_convention(C \| stdcall \| ...)` | fn | tentukan konvensi pemanggilan fungsi |
| `@no_mangle` | fn, static | pertahankan nama simbol untuk penautan |
| `@link_name("name")` | fn | timpa nama simbol penaut |
| `@link_section("name")` | fn | tempatkan simbol di bagian ELF / Mach-O / PE bernama |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | item ffi | transfer kepemilikan di batas |
| `@ownership(borrow)` / `@ownership(shared)` | item ffi | kepemilikan dipinjam atau dibagikan melintasi batas |
| `@console` | `fn main` | Windows PE `/SUBSYSTEM:CONSOLE` (bawaan; diabaikan di non-Windows) |
| `@gui` | `fn main` | Windows PE `/SUBSYSTEM:WINDOWS` (tanpa jendela konsol; diabaikan di non-Windows) |

## Target, pengiriman, dan konkurensi {#target-dispatch-and-concurrency}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@device(cpu)` | fn | jalankan di CPU (bawaan) |
| `@device(gpu)` | fn | arahkan melalui lowering GPU |
| `@kernel` | fn | tandai sebagai kernel GPU dengan semantik peluncuran kernel |
| `@differentiable(wrt = "x, y", mode = ...)` | fn | aktifkan diferensiasi otomatis (eksperimental) |
| `@thread_local` | static, const | penyimpanan per-thread |
| `@lock_level(level = N)` | type | deklarasikan tingkat pengurutan kunci untuk pencegahan deadlock |
| `@deadlock_detection(enabled = ..., timeout = ...)` | fn, module | aktifkan deteksi deadlock runtime |
| `@naked` | fn | hilangkan prolog dan epilog fungsi (hanya trampolin assembly) |
| `@interrupt` | fn | tandai penangan interupsi |
| `@intrinsic("name")` | fn | ikat deklarasi ke intrinsik VBC yang disediakan kompiler |

## Optimasi {#optimisation}

### Inlining {#inlining}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@inline` | fn | sarankan inlining (kompiler memutuskan — setara dengan `@inline(suggest)`) |
| `@inline(always)` | fn | paksa inlining di setiap titik pemanggilan |
| `@inline(never)` | fn | larang inlining (untuk jalur galat dingin) |
| `@inline(release)` | fn | lakukan inline hanya pada build rilis; diperlakukan sebagai `suggest` pada build debug |
| `@hot` | fn | tandai sebagai jalur panas; arahkan optimasi / tata letak (bertentangan dengan `@cold`) |
| `@cold` | fn | tandai sebagai jalur dingin; jauhkan bias (bertentangan dengan `@hot` dan `@inline`) |
| `@likely` | expr, match arm | petunjuk prediksi cabang — kemungkinan besar diambil (bertentangan dengan `@unlikely`) |
| `@unlikely` | expr, match arm | petunjuk prediksi cabang — kemungkinan kecil diambil (bertentangan dengan `@likely`) |

### Perulangan & vektorisasi {#loops-vectorisation}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@unroll(N)` | loop | buka gulungan perulangan sebanyak `N` iterasi (bertentangan dengan `@no_unroll`) |
| `@unroll(full)` | loop | buka gulungan perulangan sepenuhnya |
| `@no_unroll` | loop | cegah pembukaan gulungan perulangan (bertentangan dengan `@unroll`) |
| `@vectorize` | loop, fn | aktifkan vektorisasi otomatis (bawaan — setara dengan `@vectorize(auto)`) |
| `@vectorize(force)` | loop, fn | paksa vektorisasi; keluarkan diagnostik jika perulangan tidak dapat divektorisasi |
| `@vectorize(width: N)` | loop, fn | petunjuk lebar SIMD opsional (mis. 4, 8, 16); ortogonal terhadap mode |
| `@simd` / `@simd(prefer)` / `@simd(never)` | loop, fn | alias vektorisasi SIMD untuk `@vectorize` |
| `@no_vectorize` | loop, fn | nonaktifkan vektorisasi sepenuhnya (bertentangan dengan `@vectorize`) |
| `@no_alias` | loop, fn, param | nyatakan bahwa pointer tidak saling beralias |
| `@ivdep` | loop | nyatakan tidak ada ketergantungan data antar-iterasi |
| `@parallel` | loop | tandai untuk eksekusi perulangan paralel |
| `@reduce(op)` | loop | deklarasikan operator reduksi (`add`, `multiply`, `min`, `max`, `bitand`, `bitor`, `bitxor`, `and`, `or`, atau token operator yang sesuai) |
| `@prefetch(access = read \| write, locality = N)` | stmt, expr | petunjuk prefetch cache; `locality` bernilai 0–3 (0 = streaming; 3 = lokalitas temporal tinggi) |
| `@assume(expr)` | stmt, expr | berikan predikat asumsi optimasi |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | deklarasikan pola akses untuk optimasi tata letak / prefetch |

### Pembuatan kode {#code-generation}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@optimize(none \| size \| speed \| balanced)` | fn, module | timpa tingkat optimasi |
| `@multiversion` | fn | hasilkan beberapa versi untuk pengiriman fitur CPU |
| `@cpu_dispatch(features)` | fn | tabel pengiriman per-fitur-target |
| `@target_cpu("name")` | fn, module | targetkan CPU tertentu (mis. `"native"`, `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | fn | aktifkan atau nonaktifkan fitur CPU tertentu |
| `@black_box` | expr | penghalang optimasi yang mencegah pelipatan konstanta melalui nilai tolok ukur |
| `@optimize_barrier` | stmt | cegah pengurutan ulang kompiler melintasi sebuah pernyataan |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | paksa evaluasi / pelipatan / propagasi waktu kompilasi |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | semantik titik-mengambang yang dapat direproduksi bit-demi-bit — lihat [Keamanan](#safety) |

### LTO & keterkaitan {#lto-linkage}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@no_lto` | fn, module | kecualikan dari optimasi waktu tautan (LTO) |
| `@lto(always)` | fn, module | paksa LTO bahkan pada build debug |
| `@lto(thin)` | fn, module | gunakan Thin LTO untuk unit ini |
| `@visibility(hidden \| default \| protected)` | fn | visibilitas simbol |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn | keterkaitan berbutir halus (`weak` / `linkonce*` / `common` menggabungkan duplikat) |
| `@weak` | fn | singkatan untuk `@linkage(weak)` |
| `@noreturn` | fn | fungsi tidak pernah kembali (panik, abort, atau berulang selamanya) |
| `@section("name")` | fn | tempatkan simbol di bagian penaut bernama |

### PGO (optimasi terpandu profil) dan kontrol modul {#pgo-profile-guided-optimisation-and-module-control}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@profile(application \| systems \| research)` | module | deklarasikan profil bahasa modul |
| `@feature(enable: ["..."])` | module | aktifkan fitur bahasa opsional untuk modul |
| `@no_implicit_prelude` | module | nonaktifkan impor prelude implisit |
| `@frequency(N)` | fn | perkiraan panggilan per detik yang diberikan manual saat data PGO tidak tersedia |
| `@branch_probability(P)` | expr, match arm | probabilitas cabang diambil yang diberikan manual (`0.0`–`1.0`) |

### Disiplin tingkat {#tier-discipline}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@llvm_only` / `@llvm_only(reason = "...")` | fn | fungsi tidak dapat berjalan di interpreter VBC Tingkat 0; `--tier=interpret` menolak panggilan yang mencapainya |
| `@vbc_direct_lowering` | fn (intrinsik) | penanda internal tidak terdaftar (bukan atribut untuk pengguna; mengeluarkan `W0400` di kode sumber) |
| `@requires_runtime` | fn | penanda tidak terdaftar (tidak diimplementasikan; mengeluarkan `W0400` di kode sumber) |

## Pengujian {#testing}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@test` | fn (tanpa argumen) | daftarkan sebagai pengujian unit; lulus jika dan hanya jika kembali tanpa panik |
| `@property` | fn (parameter bertipe) | pengujian berbasis properti — harness memasukkan masukan acak (bawaan 256) dan menyusutkan saat gagal. Lihat **[Perkakas → Pengujian properti](/id/docs/tooling/property-testing)**. |
| `@property(runs = N)` | fn | timpa jumlah iterasi per-properti (bilangan bulat positif). |
| `@property(seed = 0x…)` | fn | sematkan satu seed deterministik untuk CI atau reproduksi. |
| `@test_case(args…)` | fn (parameter posisional) | parameterisasi pengujian. Mengulang atribut akan memperluasnya menjadi kasus uji terpisah yang menerima literal `Int`, `Bool`, `Text`, dan `Float`. |
| `@ignore` / `@ignore("reason")` | fn | lewati pada eksekusi normal; aktifkan kembali dengan `--include-ignored` atau `--ignored`. |
| `@should_panic` / `@should_panic(expected = "...")` | fn | pengujian lulus hanya jika ia memicu panik (secara opsional mencocokkan substring pesan). |
| `@bench` / `@bench(group)` | fn | daftarkan sebagai tolok ukur — lihat **[Perkakas → Tolok Ukur](/id/docs/tooling/testing#benchmarking)**. |
| `@fuzz` | fn | penanda fuzz-harness VCS (tidak terdaftar di validator parser; mengeluarkan `W0400`). |

## Kompilasi bersyarat {#conditional-compilation}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@cfg(feature = "X")` | apa saja | sertakan jika fitur `X` diaktifkan |
| `@cfg(target_os = "X")` | apa saja | penjaga OS target (`"linux"`, `"macos"`, `"windows"`, …) |
| `@cfg(target_arch = "X")` | apa saja | penjaga arsitektur target (`"x86_64"`, `"aarch64"`, …) |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | apa saja | penjaga build debug atau pengujian |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | apa saja | kombinator predikat boolean |

## Parameter, serialisasi, dan validasi {#parameters-serialization-and-validation}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@unused` | param, field, item | senyapkan peringatan tidak digunakan |
| `@must_use` | fn, type | beri peringatan jika hasil dibuang |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | type, field | batasan validasi |
| `@range(min = X, max = Y)` | field | batasan rentang numerik |
| `@length(min = N, max = N, exact = N)` | field | batasan panjang teks atau koleksi |
| `@pattern("regex")` | field | batasan ekspresi reguler |
| `@custom(validator_path)` | type, field | fungsi validator kustom |
| `@serialize(rename = "...", as = ..., with = path)` | type, field, varian | sesuaikan serialisasi |
| `@deserialize(rename = "...", default = ..., with = path)` | type, field | sesuaikan deserialisasi |
| `@skip_serialize` | field | kecualikan field dari serialisasi |
| `@skip_deserialize` | field | kecualikan field dari deserialisasi |
| `@rename(name = "...")` | field, varian | nama terserialisasi alternatif |
| `@flatten` | field | sisipkan field bersarang secara sebaris selama serialisasi |
| `@default` / `@default(expr)` | field, varian | nilai bawaan ketika tidak ada selama deserialisasi |
| `@flag("-x")` / `@positional` | field | penanda argumen baris perintah `ShellRender` |

## Registrasi sistem meta {#meta-system-registration}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@derive_macro("Name")` | `meta fn` | daftarkan penangan makro derivasi kustom |
| `@tagged_literal("tag")` | `meta fn` | daftarkan penangan literal bertag waktu kompilasi (`tag#"..."`) |
| `@interpolation_handler("name")` | `meta fn` | daftarkan penangan interpolasi string aman (`name"..."`) |
| `@const_eval` | fn | paksa evaluasi waktu kompilasi |
| `@llvm_only` | fn | tidak dapat berjalan di interpreter VBC |

## Dokumentasi {#documentation}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@doc("...")` | apa saja (dapat diulang) | komentar dokumentasi (`///` diturunkan ke `@doc`) |
| `@deprecated(since = "...", use = "...", reason = "...")` | apa saja | tandai item sebagai usang |
| `@experimental` | apa saja | tandai API sebagai eksperimental / tidak stabil |
| `@todo` / `@todo("...")` | apa saja (dapat diulang) | tandai implementasi yang belum selesai |

## Protokol dan lain-lain {#protocols-and-miscellaneous}

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@std` / `@std(Group)` | fn | penyediaan konteks standar otomatis |
| `@specialize` / `@specialize(negative = ..., rank = N)` | impl | spesialisasi implementasi protokol |
| `@marker` | protocol | tandai protokol sebagai protokol penanda (tanpa metode) |
| `@auto` | protocol | implementasikan protokol secara otomatis untuk tipe yang memenuhi syarat |
| `@sealed` | protocol, type | cegah implementasi atau ekstensi eksternal |
| `@prototype` | fn, module | aktifkan inferensi tipe yang dilonggarkan untuk pembuatan prototipe cepat |
| `@internal` | apa saja | khusus internal (dikecualikan dari dokumen yang dihasilkan) |
| `@universe_poly` | fn, type | tandai deklarasi sebagai polimorfik semesta |
| `@sync_cleanup` | type | semantik pembersihan sinkron |
| `@cap(name = "X", domain = "Y")` | fn | tidak terdaftar / tidak didukung sebagai anotasi otorisasi bawaan; lihat [keterbatasan kapabilitas](/id/docs/stdlib/security/capabilities). |

## Penekanan / promosi lint {#lint-suppression-promotion}

Penimpaan tingkat keparahan di dalam kode sumber untuk `verum lint`. Argumen pertama adalah
nama aturan (cocok dengan kunci `[lint.severity]`); `reason = "..."` bersifat opsional
dan direkomendasikan.

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@allow("rule", reason = "...")` | apa saja (dapat diulang) | tekan diagnostik dari aturan yang disebutkan di dalam rentang item |
| `@deny("rule")` | apa saja (dapat diulang) | paksa aturan yang disebutkan menjadi **error** di dalam rentang item |
| `@warn("rule")` | apa saja (dapat diulang) | paksa aturan yang disebutkan menjadi **warning** |

Contoh:

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

Penekanan paling spesifik (rentang sumber terkecil) menang saat tumpang tindih;
atribut di dalam kode sumber selalu mengalahkan `[lint.severity]` dan flag CLI.
Lihat **[Referensi → Konfigurasi lint → tumpukan prioritas](/id/docs/reference/lint-configuration#precedence-stack)**.

## Atribut penasihat Diakrisis {#diakrisis-advisory-attributes}

Atribut ini menganotasi fungsi, teorema, dan tipe di sepanjang sumbu
fondasional Diakrisis. Mereka bersifat *penasihat* — kompiler menerimanya tanpa
pengiriman berkode keras, dan penguraian semantik berada di `core/meta/diakrisis_attrs.vr`
sehingga perkakas hilir (audit, IDE, tangga verifikasi) dapat memeriksanya.

Perhatikan bahwa `@effect(<kind>)` di sini adalah pengklasifikasi penasihat Diakrisis — ini
terpisah dari **properti komputasional** Verum yang disimpulkan (`Pure`, `IO`,
`Async`, `Fallible`, `Mutates`) dan **konteks** runtime (`using [...]`).

| Atribut | Target | Semantik |
|---------|--------|----------|
| `@effect(<kind>)` | fn, theorem | Pengklasifikasi penasihat Diakrisis. Jenis: `pure` \| `io` \| `state` \| `async` \| `exception` (alias `exn`) \| `nondet` (alias `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | type | Tingkat (∞,∞)-kategorikal: bilangan bulat \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | Koordinat titik tetap ε + anggaran aproksimasi kedalaman berhingga. |
| `@ludic_design` | type, value | menandai nilai sebagai desain ludik (pohon pembuktian yang dievaluasi malas). |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | fn, theorem | batas langkah eliminasi potongan (bawaan 1000). |

Contoh:

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### Membaca atribut penasihat {#reading-advisory-attributes}

Baca nama dan rentang sumber melalui `Attribute.name()` dan `Attribute.span()`.
`first_arg()` dan `get_arg(index)` meminjam argumen sesuai urutan sumber. Argumen yang
hilang, indeks negatif, atau indeks melewati akhir mengembalikan `Maybe.None`.
`AttributeArg.is_named()` membedakan argumen bernama dari argumen posisional.
`has_name(name)`, `as_ident()`, `as_string()`, dan `as_int()` memeriksa
nama argumen dan jenis nilainya.

`get_named_arg(name)` meminjam argumen pertama yang cocok. `named_args()` dan
`positional_args()` mempertahankan urutan sumber, termasuk duplikat. `as_key_values()`
mengembalikan nama yang dimiliki dan nilai yang dipinjam; `into_key_values()` mengonsumsi
atribut untuk menghasilkan pasangan kunci-nilai yang dimiliki. Keduanya mempertahankan nama duplikat dan menghilangkan
entri posisional.

`as_ident_list()` menyalin nilai pengidentifikasi dari argumen posisional dan bernama
sesuai urutan sumber, melewati literal string dan angka.

Pengurai penasihat di `core.meta.diakrisis_attrs` (`parse_effect_attr`,
`parse_infinity_category`, `parse_autopoietic`, `parse_ludic_design`,
`parse_cut_elimination`) mempertahankan rentang sumber yang diberikan. Misalnya, sebuah
pengidentifikasi `ExN` yang diteruskan ke `parse_effect_attr` menghasilkan
`DiakrisisEffectKind.Exception`, sedangkan literal string dengan ejaan yang sama
menghasilkan `Maybe.None`. Baca nilai yang tervalidasi dengan `kind()`, `level()`,
`epsilon()` dan `depth()`, atau `bound()`.

## Atribut kustom {#custom-attributes}

Penangan waktu kompilasi yang didefinisikan pengguna ditulis dengan `meta fn` dan didaftarkan
dengan `@derive_macro("Name")`, `@tagged_literal("tag")`, atau
`@interpolation_handler("name")` (lihat
**[Bahasa → Metapemrograman](/id/docs/language/meta/overview)**). Pengklasifikasi
penasihat juga dapat diurai langsung dari nilai `Attribute` menggunakan
`core.meta.attribute`, persis seperti yang dilakukan `core.meta.diakrisis_attrs`.

## Lihat juga {#see-also}

- **[Bahasa → Atribut](/id/docs/language/attributes)** — panduan tingkat
  penggunaan.
- **[Bahasa → Metapemrograman](/id/docs/language/meta/overview)** —
  menulis fungsi meta dan penangan.
- **[Referensi → Fungsi meta](/id/docs/reference/meta-functions)** —
  fungsi posisi ekspresi `@name(...)`.
- **[Referensi → Tata bahasa](/id/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** —
  produksi tata bahasa atribut.
