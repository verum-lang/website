---
sidebar_position: 6
title: Kubikal & HoTT
description: "Dokumentasi Verum: Kubikal & HoTT."
locale: "id"
canonicalId: "verification/cubical-hott"
canonicalSha256: "9efc95f8a7766588"
slug: "/id/docs/verification/cubical-hott"
---

# Teori Tipe Kubikal dan HoTT {#cubical-type-theory-and-hott}

Sistem tipe Verum mencakup fragmen **kubikal** — tipe jalur, tipe induktif
tingkat tinggi, dan univalensi komputasional. Ini memungkinkan penalaran
ekuasional yang tidak dapat diungkapkan oleh SMT biasa.

:::caution{title="Menjalankan operasi jalur"}

Interpreter bytecode mengevaluasi jalur refleksif pada salah satu titik ujung
interval. Untuk titik bilangan bulat, fungsi ini mengembalikan `54`.

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

Jika titik itu sendiri berupa fungsi, memanggil hasil penerapan jalur di
dalam interpreter memunculkan `callable ownership requires a declared function carrier`.
Di bawah penurunan (*lowering*) AOT natif (`crates/verum_codegen/src/llvm/instruction.rs`),
`CubicalSubOpcode::PathRefl` diturunkan langsung ke IR natif
(`lower_value_identity`), sedangkan `CubicalSubOpcode::PathApp` gagal secara
eksplisit selama penurunan LLVM dengan `LlvmLoweringError::unsupported`
alih-alih memancarkan simbol tautan yang tak terpecahkan.

Pemeriksa sumber memeriksa operan ekspresi `@builtin_*`, termasuk badan
klosur (closure). Pemeriksa ini melacak peminjaman yang dapat dibawa keluar
dari pemanggil oleh sebuah hasil. Misalnya, mengembalikan `@builtin_refl(&x)`
sebagai referensi ke variabel lokal `x` akan ditolak.

Pemeriksa sumber masih dapat menerima masukan bertipe `HottPath<Int>(2, 5)`
sebagai hasil bertipe `HottPath<Int>(5, 2)`. Bukti simetri memerlukan
pembalikan jalur tersebut.
:::

Fungsi `core.math.hott.happly<A: Copy, B>(f, g, p, x)` mengambil sebuah
jalur antara dua fungsi dan menerapkannya pada titik `x` bertipe `A`.
Mengevaluasi jalur dapat menggunakan titik itu berulang kali. Batasan `Copy`
mencegah referensi eksklusif diduplikasi melalui hasilnya.

Argumen `core.math.cubical.Square<A>` dimulai dengan keempat sudut
`a00, a01, a10, a11`. Tepi atas bergerak dari `a00` ke `a01`, bawah dari
`a10` ke `a11`, kiri dari `a00` ke `a10`, dan kanan dari `a01` ke `a11`.
Pemeriksa sumber menerima tepi terbalik pada batas ini.

## Mulai cepat {#quick-start}

Konstruksikan jalur refleksivitas (`refl(x)`) yang menyaksikan `HottPath<T>(x, x)` dari
`core.math.hott`:

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## Mengapa kubikal {#why-cubical}

Kesamaan tradisional dapat berupa salah satu dari dua hal:
- **Proposisional**: `a == b` adalah sebuah proposisi; bukti hidup di dalam
  semesta terpisah.
- **Defisional**: `a ≡ b` jika keduanya tereduksi ke bentuk normal yang sama;
  terlalu kasar.

**Kesamaan jalur** lebih baik: `HottPath<A>(a, b)` adalah _jalur kontinu_
dari `a` ke `b` dalam tipe `A`. Jalur dapat dikomposisikan, dibalik, dan
mentranspor nilai — dan bersifat komputasional, yang berarti `transport refl x`
benar-benar tereduksi menjadi `x`.

## Tipe jalur {#path-types}

`core/math/hott.vr` pada stdlib mendeklarasikan tipe tersebut beserta bentuk
pengenalan / eliminasinya. Berikut adalah tanda tangan kanoniknya —
kompilator mengikat setiap `@builtin_*` ke sub-operasi VBC `CubicalExtended`
melalui cabang `@builtin_refl` / `@builtin_transport` / `@builtin_sym` /
`@builtin_trans` di `verum_vbc::codegen::expressions::try_compile_builtin`.

```verum
// Jalur dalam tipe A dari a ke b. Secara konseptual merupakan fungsi dari
// interval [0, 1] ke A sedemikian sehingga p(i0) = a dan p(i1) = b.
public type HottPath<A>(a: A, b: A) is @builtin_path;

// Refleksivitas
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// Invers (simetri)
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// Penggabungan (transitivitas)
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

Deklarasi `@builtin_path` mengikat satu tipe pembawa dan dua titik ujung.
Kedua tipe titik ujung harus terselesaikan ke pembawa tersebut di dalam
modul pendaklarasi. Alias tipe transparan dapat menamai pembawa tersebut.

Kedua bentuk mencapai cabang pembangkitan kodenya dan memancarkan sub-operasi
`CubicalExtended` yang bersesuaian. Pemeriksa tipe menerima namespace `builtin_`;
penurunan (lowering) harus mempertahankan operasi yang dipilih.

## Interval `I` {#the-interval-i}

`core.math.hott` menyediakan dua titik ujung tertutup `i0` dan `i1`. Pembalikan
menukar keduanya. Meet memilih titik ujung bawah dan join memilih titik ujung
atas. Masing-masing operasi ini mengambil koordinat bertipe `I`.

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq` membandingkan dua titik ujung dan mengembalikan `Bool`.

## Transpor {#transport}

Transpor memindahkan suatu nilai sepanjang jalur tingkat tipe:

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Properti kunci: `transport(refl(A), x) ≡ x` tereduksi secara definisional.
Transpor sepanjang jalur non-refl menjalankan komputasi yang disandikan dalam
jalur tersebut — untuk jalur univalensi, ini adalah fungsi ekuivalensinya.

## Tipe induktif tingkat tinggi {#higher-inductive-types}

HIT mengizinkan konstruktor jalur:

```verum
// Lingkaran: satu titik dan satu loop non-trivial.
type Circle is
    | Base
    | Loop() = Base..Base;

// Interval: dua titik ujung dan satu jalur di antara keduanya.
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// Pemotongan proposisional: dua elemen sembarang sama secara jalur.
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

Pencocokan pola pada HIT harus menangani konstruktor nilai maupun konstruktor
jalur; kompilator memeriksa koherensinya.

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## Univalensi komputasional {#computational-univalence}

Aksioma univalensi berbunyi: _ekuivalensi tipe menyiratkan kesamaan tipe_.
Penormal kubikal Verum mengimplementasikannya secara komputasional. `ua`
dideklarasikan sebagai aksioma Verum di `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

Karena `ua` dideklarasikan di `core/math/hott.vr` tanpa atribut `@framework(...)`,
ia tidak dilaporkan oleh `verum audit --framework-axioms` (yang
mengenumerasi deklarasi beranotasi `@framework`). Dengan ekuivalensi konkret,
transpor sepanjang `ua(e)` tereduksi berdasarkan aturan penormal kubikal
(diimplementasikan di `verum_smt/src/cubical_tactic.rs`):

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

Kernel bernama mengimplementasikan `Transport` biasa atas refleksivitas
dan reduksi `PathOver` refleksif di
`crates/verum_kernel/src/support.rs::normalize_core`. Aturan-aturan ini
tidak menetapkan kewajiban Kan-fibrancy secara penuh.

`CoreTerm::HComp` dan `CoreTerm::Glue` bernama mentah ditolak dengan galat
`UnsupportedCubical`. Sintaksnya dipertahankan untuk diagnostik, tetapi baik
pengetikan maupun normalisasi tidak menafsirkan nama variabel sebagai bukti
muka (face evidence) maupun menetapkan aturan umum untuk suku `CoreTerm::HComp`
atau `CoreTerm::Glue` sembarang. Skema aturan ekspor abstrak atau entri
katalog tidak membuktikan penerimaan oleh kernel bernama.

Aljabar muka di `crates/verum_kernel/src/cofibration.rs` menyediakan join,
meet, implikasi, dan pembatasan titik ujung hingga yang kanonik. Bentuk
normalnya yang tak dapat diubah menghapus kontradiksi, klausa duplikat, dan
klausa terserap. Pengurai verifikasi menurunkannya ke dalam aljabar bersama
ini hanya setelah memeriksa semua dimensi yang disebutkan terhadap cakupan
eksplisit, termasuk dimensi yang kemunculannya lenyap selama penyederhanaan.
Ini memeriksa rumus muka; ia tidak menuntaskan kewajiban suku kubikal yang
tersisa. Secara khusus, `(i = 0) ∨ (i = 1)` bukanlah keseluruhan interval.

`crates/verum_kernel/src/interval.rs` menyediakan aljabar interval De Morgan
terpisah: titik ujung, dimensi, meet, join, involusi, dan substitusi.
Ekspresi kanoniknya mempertahankan `i ∧ ~i ≠ 0` dan `i ∨ ~i ≠ 1`;
memperlakukan interval sebagai nilai Boolean akan membatalkan penalaran
kubikal. Proyeksi titik ujung memetakan ekspresi interval ke dalam aljabar
muka bersama. `Context::extend_dimension` dan `Context::check_interval`
memeriksa namespace dimensi terpisah di `crates/verum_kernel/src/ctx.rs`.
`Context::assume_face` menambahkan asumsi muka bercakupan; `entails_face`
memeriksa cakupan dan `intervals_equal` memeriksa kesamaan interval di bawah
setiap disjung dari asumsi tersebut. Dimensi bebas mempertahankan struktur
De Morgan penuhnya: kesepakatan pada titik-titik ujungnya saja tidak cukup.
Galat cakupan ditolak bahkan di bawah asumsi yang kontradiktif. Substitusi
interval umum pada muka bersifat komutatif dengan proyeksi titik ujung.

Secara terpisah dari `CoreTerm::Glue` mentah, `crates/verum_kernel/src/total_glue.rs`
menyediakan **aturan strict-Glue turunan** pada fragmen `Pi`/`Sigma`/`Path`
terbatas (paling banyak 256 simpul AST dan kedalaman bersarang 16 per masukan,
registri aksioma kosong, dan tingkat semesta tertutup yang cocok):

- **Muka total (`GlueIndex` / `TotalGlue`):** `GlueIndex::introduce` memeriksa
  isomorfisme ketat (`f : T → A`, `g : A → T`, bagian definisional, retraksi,
  dan koherensi segitiga) pada muka yang diimplikasikan di dalam `Context`
  yang tidak kontradiktif, mengembalikan saksi grafik-`Sigma` terperiksa yang
  `TotalGlue::unglue` dan `GlueIndex::unglue_function`-nya diputar ulang melalui
  putusan `Pi`/`Sigma`/`Path` biasa. `GlueIndex::unglue_from_equivalence`
  memvalidasi setiap bidang dari `GlueEquivalence` khusus (`forward`, `backward`,
  `fwd`, `bwd`, dan `proof` `GlueHalfAdjoint` bersarang) terhadap jalur
  definisional ketat sebelum menurunkan `T → A`.
- **Penutup parsial hingga (`GlueCover` / `PartialGlue`):** `GlueCover::introduce`
  memeriksa pembawa global dan basis dengan sistem dinding hingga yang
  menutupi muka bercakupan (paling banyak 8 klausa total dan 16 literal per
  klausa), memverifikasi cakupan dinding yang tepat dan kesepakatan tumpang
  tindih berpasangan pada serat, kedua pemetaan, dan titik-titik di setiap
  irisan dinding tak kosong, serta mendukung proyeksi global (`project`),
  pembatasan dinding tunggal (`restrict`), pengindeksan ulang interval
  (`reindex`), abstraksi parameter (`unglue_function`), dan instansiasi suku
  (`instantiate`) dengan jalur `GlueAgreement` yang dapat diputar ulang.

Ekspresi interval bukanlah suku biasa dalam semesta fibran. Aturan strict-Glue
turunan ini hanya mencakup isomorfisme ketat dalam fragmen `Pi`/`Sigma`/`Path`
terbatas; aturan ini tidak menyediakan pengikat jalur kubikal umum, komposisi
Kan `HComp` umum, ekuivalensi dependen sembarang, ataupun aturan pengetikan
dan reduksi untuk `CoreTerm::Glue` mentah atau nilai runtime VBC.

Suku bernama `Transport(p, x)` mensyaratkan `p : Path(Type(u), A, B)` dan
`x : A`, serta mengembalikan suku bertipe `B`. Ia hanya tereduksi menjadi `x`
ketika `p` ternormalisasi menjadi `Refl(A)`. Jalur netral tetap eksplisit.
Nama lokal seperti `i1`, `true`, atau `1` tidak membawa otoritas komputasional.
Suku bernama yang diserialisasi menggunakan tag `Transport` dengan bidang
`path` dan `value`; muatan `Transp` lama dengan argumen regularitas ditolak.

Operasi ini tidak mengimplementasikan `transp` kubikal tergeneralisasi.
Operasi tersebut memerlukan interval bertipe dan putusan kekonstanan pada
muka yang ditentukan, sebagaimana dijelaskan dalam
[aturan transpor Cubical Agda](https://agda.readthedocs.io/en/latest/language/cubical.html#transport).
Kernel bernama tidak menyediakan putusan tersebut. Aturan refleksivitasnya
termasuk dalam eliminasi identitas biasa dan tidak boleh disajikan sebagai
kesamaan definisional Cubical Agda.

Untuk `PathOver(M, p, x, y)`, kernel bernama mensyaratkan bukti
`p : Path(B, a, b)`, keluarga `M : B → U`, dan titik ujung `x : M(a)` serta
`y : M(b)`. Anotasi tipe jalur tidak dapat menggantikan bukti jalur.
`PathOver(M, Refl(a), x, y)` tereduksi menjadi jalur homogen `Path(M(a), x, y)`.
Titik ujung yang berimpit dari suatu loop yang netral tidak mengizinkan
reduksi ini. Ini adalah kasus refleksif dari jalur dependen yang dijelaskan
dalam [A Cubical Approach to Synthetic Homotopy Theory](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf).
Eliminasi induktif tingkat tinggi tetap ditolak hingga bukti koherensi
jalurnya diperiksa; lihat [keterbatasan saat ini](/id/docs/architecture/verification-pipeline#current-limitations).

## Inventaris Cubical Agda {#cubical-agda-inventory}

Berkas yang diekspor `verification/external/agda/KernelSoundness.agda`
mendeskripsikan sintaks serta mencantumkan nama aturan yang didukung dan
yang dihilangkan. Mode kubikal Agda dapat memeriksa deklarasi ini. Artefak
tersebut tidak berisi penurunan transpor, komposisi, atau pengeleman (gluing)
untuk pemeriksa Verum. Pemeriksa natif menolak `HComp` dan `Glue` di mana
bukti batas akan diperlukan. Pemutaran ulang CLI menjalankan Lean, Coq, dan
Isabelle. [Verifikasi pembukti eksternal](/id/docs/architecture/external-prover-verification)

Aplikasi:
- **Tipe kuosien**: nyatakan `Q = A / R` sebagai HIT, buktikan sifat
  universal, dan gunakan secara komputasional.
- **Penyandian efek**: monad bebas dan penangan efek sebagai ekuivalensi
  antar fragmen program.
- **Memformalkan matematika**: grup, gelanggang, kategori di mana "ekuivalen"
  dan "sama" tidak seharusnya menyimpang.

## Penghapusan bukti {#proof-erasure}

Perangkat kubikal **dihapus** selama pembangkitan kode VBC
(`verum_compiler::phases::proof_erasure`). Jalur, transpor, dan kasus
jalur HIT dikompilasi menjadi operasi identitas / terusan (passthrough).
Kode Anda berjalan pada kecepatan penuh; tipe tersebut merupakan perkakas
waktu kompilasi.

## `Equiv<A, B>` {#equiv}

Suatu ekuivalensi adalah fungsi `A → B` yang dipasangkan dengan invers dua
sisi ditambah paket koherensi HoTT lengkap. `core/math/hott.vr` pada stdlib
mendeklarasikan tipe ini sebagai:

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

Rekaman ini menyimpan empat nilai fungsi murni terpisah. Di dalam `core.math.hott`,
`(e.forward)(a)` menerapkan fungsi yang tersimpan di `e.forward` pada `a`.
Modul yang mengimpor tidak dapat membaca bidang privat ini. Bidang `proof`
membawa saksi kuasi-invers `IsEquiv<A, B>`.

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* Koherensi HoTT — kedua cara untuk menunjukkan
                   f(g(f(a))) = f(a) sepakat */
};
```

Konstruksi di dalam `core.math.hott` menyediakan keempat fungsi beserta
rekaman buktinya. Tipe bidang memungkinkan keempat fungsi disediakan secara
independen.

## Taktik untuk kubikal {#tactics-for-cubical}

Tata bahasa mengekspos tiga taktik khusus kubikal dalam produksi
`tactic_name`-nya: `cubical`, `category_simp`, dan `category_law`, ditambah
pemverifikasi penurunan `descent_check`.

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical` mengirim ke penormal kubikal (`verum_smt::cubical_tactic`),
yang menormalkan kesamaan `lhs == rhs` atas `CubicalNorm` — mencakup
reduksi jalur (delapan aturan di atas) dan normalisasi transpor sepanjang
`refl` / `ua(e)` / `sym(ua(e))`. Pemeriksaan koherensi kasus-jalur HIT umum
dan reduksi `Glue` / `Unglue` tidak diimplementasikan di
`verum_smt::cubical_tactic` (aturan strict-Glue turunan berada secara
terpisah di `verum_kernel::total_glue`).

Lihat `verum_smt/src/cubical_tactic.rs` untuk peruteannya.

## Keterbatasan {#limitations}

- **Kesamaan yang dapat diputuskan** dalam fragmen kubikal tidak bersifat
  universal; sebagian tujuan jalur memerlukan suku bukti, bukan `by auto`.
- **Pencocokan pola HIT** memerlukan bukti koherensi untuk cabang pada
  konstruktor jalur — kompilator memancarkannya ketika kewajibannya bersifat
  sintaksis, jika tidak, kompilator memintanya kepada pengguna.
- **Kinerja**: reduksi kubikal dapat mahal pada waktu kompilasi untuk kode
  yang sangat banyak menggunakan tipe kuosien. Caching membantu meringankannya.
- **Permukaan stdlib yang dikirimkan melaporkan `Unit`.** Deklarasi di atas
  berfungsi apabila Anda menuliskannya sendiri — `type MyPath<A>(a, b) is
  @builtin_path;` lokal dengan konstruktor `@builtin_refl`-nya dikompilasi
  dan berjalan. Memanggil yang DIARSIPKAN tidak berhasil: `mount
  core.math.hott.{refl}; let x: Int = refl(7);` menjawab `expected 'Int',
  found 'Unit'`, sehingga arsip tersebut tidak mempertahankan tipe kembalian
  yang dideklarasikan `refl`. Segala sesuatu lainnya di halaman ini —
  aksioma, penormal, sub-operasi — hadir dan diperiksa.

## Kapan digunakan {#when-to-use}

- Memformalkan struktur aljabar (grup, monoid, gelanggang).
- Tipe kuosien yang harus benar-benar dapat dikomputasi.
- Ekuivalensi efek / program yang ingin Anda gunakan sebagai penulisan ulang.
- Riset — aplikasi HoTT di domain Anda.

Untuk sebagian besar kode Verum — CRUD, protokol, logika sistem — tipe
penyempurnaan dan tipe dependen sudah mencukupi. Kubikal tersedia saat
Anda membutuhkannya.

## Lihat juga {#see-also}

- **[Tipe dependen](/id/docs/language/dependent-types)** — Σ, Π, jalur pada
  tingkat permukaan; bagaimana semuanya berselingan dengan bagian bahasa
  lainnya.
- **[Pembuktian](/id/docs/verification/proofs)** — DSL taktik dan peran
  kernel dalam memeriksa ulang setiap suku bukti kubikal.
- **[Aksioma kerangka kerja](/id/docs/verification/framework-axioms)** —
  mempostulatkan hasil eksternal yang berdekatan dengan HoTT (∞-topoi Lurie
  HTT, koherensi Baez–Dolan, super-kohesi Schreiber DCCT) yang mekanisasinya
  berada di luar cakupan.
- **[Arsitektur → Integrasi SMT](/id/docs/architecture/smt-integration)**
  — pengiriman taktik kubikal.
- **[Arsitektur → Kernel tepercaya](/id/docs/architecture/trusted-kernel)**
  — aturan jalur yang didukung dan batas penerimaan bukti natif.
