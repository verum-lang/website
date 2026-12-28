---
sidebar_position: 18
title: "Higienitas Artikulasi"
description: "Dokumentasi Verum: Higienitas Artikulasi."
locale: "id"
canonicalId: "verification/articulation-hygiene"
canonicalSha256: "adb2182ea3755c0d"
slug: "/id/docs/verification/articulation-hygiene"
---

# Higienitas Artikulasi {#articulation-hygiene}

> Setiap permukaan "self-X" dalam Verum difaktorisasi sebagai `(Φ, Φ^κ, t)` di mana
> Φ adalah endofungktor eksplisit, Φ^κ iterasi-κ-nya, dan t objek
> terminal atau tetap. Saksi kedalaman memblokir skema paradoks Yanofsky
> pada waktu kompilasi tanpa memerlukan trik per paradoks.

Higienitas Artikulasi (*Articulation Hygiene*) adalah pendamping sintaksis-permukaan
untuk pemeriksaan kedalaman [`K-Refine`](trusted-kernel.md) milik kernel. Di mana `K-Refine`
menegakkan stratifikasi kedalaman iterasi-M secara ketat pada tingkat CoreTerm,
Higienitas Artikulasi mengangkat disiplin yang sama ke sintaksis permukaan
Verum: setiap tipe rekursif, pengamatan korekursif, sel jalur HIT,
fungsi rekursif, atau badan protokol yang memuat `self`
wajib menerima faktorisasi `(Φ, κ, t)`, di mana Φ adalah
endofungktor eksplisit dan κ saksi kedalaman.

Halaman ini bersifat normatif untuk [VVA](../architecture/verification-pipeline.md)
§13.

---

## Mulai cepat {#quick-start}

Gunakan tipe pembungkus nominal yang berbeda untuk menjaga batas konseptual alih-alih menggabungkan strata independen menjadi bilangan bulat mentah:

```verum
/// Distinct domain types keep conceptual layers explicit instead of collapsing them to raw Ints.
type LayerRank is (Int);
type StratumRank is (Int);

fn describe_coordinate(layer: LayerRank, stratum: StratumRank) -> Text {
    f"L{layer.0}/S{stratum.0}"
}

fn main() {
    let coord = describe_coordinate(LayerRank(2), StratumRank(1));
    assert_eq(coord, "L2/S1");
    print(f"articulation-hygiene coordinate = {coord}");
}
```

## 1. Prinsip (NO-19) {#1-principle-no-19}

Prinsip higienitas adalah satu hukum penulisan ulang:

> **NO-19.** Setiap bentuk permukaan Verum yang menamai dirinya sendiri secara refleksif
> (`Self`, `This`, `Same`, `Own`, nama tipe itu sendiri dalam argumen
> konstruktor, penanda `@recursive` / `@corecursive`,
> varian sel jalur dari HIT, sintaksis kuotasi di dalam meta) harus dapat
> direduksi menjadi tripel `(Φ, Φ^κ, t)` di mana:
>
> - **Φ** adalah endofungktor *eksplisit* pada kategori pembawa;
> - **Φ^κ** adalah iterasi-κ-nya dengan κ suatu ordinal pasti (1, ω,
>   ω^op, …);
> - **t** adalah objek terminal atau tetap yang *bernama* yang dicapai oleh
>   iterasi tersebut.

Tripel tersebut adalah *saksi kedalaman*: keberadaan `(Φ, κ, t)` berarti
rujukan-diri melalui jumlah langkah iterasi-M yang pasti, dan
kernel dapat menolak setiap penggunaan refleksif yang akan memaksa
`dp(self) ≥ dp(carrier) + 1`. Ini adalah tepat pertidaksamaan yang ditunjukkan
[Yanofsky 2003](https://arxiv.org/abs/math/0305282) sebagai syarat
bagi skema paradoks universal; memblokirnya di permukaan menutup
paradoks Russell, Curry, Cantor, Burali-Forti, Tarski, Lawvere, Girard,
diagonal bergaya Gödel, Löb, Grelling–Nelson — semuanya sekaligus.

Verum berada di antara dua ekstrem di sini:

- **Coq / Lean / Agda**: melarang impredikativitas dengan pemeriksaan
  positivitas ketat pada konstruktor induktif, lalu menambal
  masalah tersisa kasus demi kasus (sakelar `Set` impredicative-Prop
  milik Coq, bukti kesahihan aksioma kuosien milik Lean, `--without-K`
  milik Agda). Setiap sistem menginternalisasi himpunan pemblokir
  paradoks yang *berbeda*.
- **Haskell / OCaml**: tidak memblokir paradoks sama sekali (System F mengizinkan
  pengetikan Russell jika `forall a. a` berpenghuni; kesahihan berasal dari
  runtime).

Sikap Verum: satu aturan tunggal (`K-Refine` + Higienitas Artikulasi sebagai
pengangkatan permukaannya) menutup setiap skema paradoks secara bersamaan, dan
biaya implementasinya dibatasi oleh ukuran tabel faktorisasi §13.2
— delapan baris.

---

## 2. Tabel higienitas (§13.2) {#2-the-hygiene-table-13-2}

| Bentuk permukaan | Faktorisasi `(Φ, κ, t)` |
|---|---|
| `Self` (dalam badan protokol) | `(Id, 1, receiver_object)` |
| `Self.Item` | `(AssocProj<Item>, 1, receiver_type)` |
| `@recursive fn f(... -> Self) ...` | `(unfold_f, ω, fix_f)` |
| `&mut self` mutabel | `(Id_via_write, 1, current)` |
| Induktif `Rec(...)` dalam `type T is Base \| Rec(T)` | `(T_succ, ω, least_fp)` |
| Koinduktif `type Stream<A> is coinductive { ... }` | `(T_prod_A, ω^op, greatest_fp)` |
| HIT `S1` dengan `Loop() = Base..Base` | `(loop_action, ω, base)` |
| Kuotasi `quote { expr }` (meta) | `(Meta_lift, 1, expr_ast)` |

**Membaca tripel.** Setiap tripel harus dibaca sebagai: bentuk permukaan
menandakan iterat ke-κ dari Φ yang diterapkan pada t.

- `(Id, 1, receiver_object)` — faktorisasi trivial: `self`
  dalam badan protokol adalah penerima, setelah satu penerapan
  fungtor identitas.
- `(T_succ, ω, least_fp)` — tipe induktif adalah titik tetap
  terkecil dari *fungtor penerus* `T_succ(X) = Base + Rec(X)`,
  yang dicapai setelah ω iterasi dari `Base`.
- `(T_prod_A, ω^op, greatest_fp)` — tipe koinduktif adalah titik
  tetap *terbesar* (ω^op = konstruksi limit invers) dari
  `T_prod_A(X) = A × X`.
- `(loop_action, ω, base)` — varian sel jalur HIT `Loop() =
  Base..Base` menandakan aksi sebuah *loop* `Loop : base = base` setelah
  ω iterasi.
- `(Meta_lift, 1, expr_ast)` — mengutip ekspresi dalam
  sistem-meta adalah satu penerapan `Meta_lift`, fungtor promosi
  sintaksis-ke-AST.

Faktorisasi ini penting di dua tempat: **sebagai dokumentasi**, ia
memungkinkan pembaca memahami struktur kategoris setiap konstruksi;
**sebagai disiplin kompilator**, ia memberi kernel nilai κ pasti untuk
disubstitusikan ke dalam perhitungan `dp` milik `K-Refine`.

---

## 3. Penegakan kompilator {#3-compiler-enforcement}

Higienitas ditahapkan di dua lapisan — *pelapor* yang memunculkan
profil sebuah korpus dan *lintasan kernel* pengikat yang mengubah
rujukan-diri yang tak dapat difaktorisasi menjadi galat waktu kompilasi.

### 3.1 Pelapor audit {#3-1-the-audit-reporter}

```bash
verum audit --hygiene
verum audit --hygiene --format json   # ramah CI
```

Pelapor menelusuri setiap berkas `.vr` di bawah direktori manifes proyek saat
ini (tidak ada argumen jalur posisional yang diterima), memeriksa deklarasi
tipe dan fungsi serta mengklasifikasikan setiap bentuk permukaan rujukan-diri
menurut tabel §13.2. Ia bersifat tidak mengikat — tujuannya adalah memunculkan
profil higienitas korpus agar penulis dapat meninjaunya.

Permukaan yang dikenali:

| Permukaan terdeteksi | Kelas higienitas | Faktorisasi |
|---|---|---|
| `type T is Base \| Rec(T)` (rujukan-diri Path) | `inductive` | `(T_succ, ω, least_fp)` |
| `type Tree<A> is Branch(Tree<A>, Tree<A>)` (rujukan-diri Generik) | `inductive` | seperti di atas |
| `type Stream<A> is coinductive { ... }` | `coinductive` | `(T_prod, ω^op, greatest_fp)` |
| `type S1 is Base \| Loop() = Base..Base` (varian sel jalur) | `higher-inductive` | `(path_action, ω, base)` |
| `type X is (Y)` (badan newtype) | `newtype` | `(Id, 1, base)` |
| `@recursive fn f(...) -> Self` | `recursive-fn` | `(unfold_f, ω, fix_f)` |
| `@corecursive fn g(...)` | `corecursive-fn` | `(corec_g, ω^op, fix_g)` |

Penelusur rekursi sengaja bersifat konservatif: ia turun
melalui `TypeKind::{Path, Generic, Tuple, Array, Slice, Function,
Reference, DependentApp, PathType}` sehingga rekursi melalui posisi
tipe bersarang apa pun terdeteksi, tetapi tidak mengikuti alias tipe.
Konservativitas ke arah ini (negatif palsu) dapat diterima;
arah sebaliknya (penandaan berlebih) akan memblokir kode yang valid.

**Contoh keluaran:**

```text
Articulation Hygiene factorisations 
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 7 self-referential surface(s) across 5 hygiene class(es):

  ▸ coinductive  factorisation=(T_prod, ω^op, greatest_fp)
    · Stream  —  src/lib.vr

  ▸ corecursive-fn  factorisation=(corec_g, ω^op, fix_g)
    · naturals  —  src/lib.vr

  ▸ higher-inductive  factorisation=(path_action, ω, base)
    · S1  —  src/lib.vr

  ▸ inductive  factorisation=(T_succ, ω, least_fp)
    · Nat  —  src/lib.vr
    · IntList  —  src/lib.vr
    · Tree  —  src/lib.vr

  ▸ recursive-fn  factorisation=(unfold_f, ω, fix_f)
    · ackermann  —  src/lib.vr
```

Keluaran JSON mencerminkan data yang sama dengan `schema_version: 1` untuk
konsumsi CI yang deterministik.

### 3.2 Gerbang higienitas ketat {#3-2-the-strict-hygiene-gate}

```bash
verum audit --hygiene-strict
verum audit --hygiene-strict --format json
```

Gerbang ketat mempromosikan pemeriksaan higienitas dari pelaporan penasihat
menjadi kegagalan CI yang mengikat. Ia menelusuri setiap berkas `.vr` di bawah
direktori manifes proyek dan memeriksa badan fungsi:

1. Metode dengan parameter penerima `self` (di mana `self` dan proyeksi
   terkait seperti `Self.Item` atau `&mut self` terikat secara sah oleh
   deklarasi yang melingkupinya) diizinkan.
2. Fungsi bebas diperiksa secara rekursif di seluruh pohon ekspresinya untuk
   kemunculan `self` mentah yang tidak difaktorisasi.
3. Setiap `self` mentah dalam badan fungsi bebas dilaporkan dengan kode
   `E_HYGIENE_UNFACTORED_SELF`, yang menyebabkan `verum audit --hygiene-strict`
   keluar dengan kode bukan-nol.

Ketika higienitas ketat diaktifkan di CI, rujukan `self` yang tidak
difaktorisasi menggagalkan build secara mekanis; `--hygiene` menyediakan profil
penasihat pendamping di seluruh permukaan induktif, koinduktif, HIT, newtype,
rekursif, dan korekursif.

---

## 4. Contoh kerja {#4-worked-examples}

### 4.1 `Nat` — induktif kanonik {#4-1-nat-the-canonical-inductive}

```verum
public type Nat is Zero | Succ(Nat);
```

Klasifikasi pelapor: `inductive`, faktorisasi `(T_succ, ω,
least_fp)`. Fungtor penerus `T_succ(X) = 1 + X` memiliki titik tetap
terkecil pada ω iterasi dari `Zero` — konstruksi ℕ yang dikenal luas
sebagai aljabar awal dari monad-maybe.

Dalam istilah `K-Refine`: `dp(Nat) = 1` (satu langkah iterasi-M di luar
semesta konstruktornya), sehingga setiap predikat atas `Nat` harus
memenuhi `dp(P) < 2` — yaitu `P` hidup di semesta ≤ 1. Predikat
seperti `Nat.eq` hidup di semesta 0 dan memenuhi pertidaksamaan tersebut;
predikat diagonal `λ n. ¬(P_n n)` (bergaya Russell) akan mendorong
`dp(P)` melewati ambang batas dan ditolak.

### 4.2 `Stream<A>` — koinduktif kanonik {#4-2-stream-the-canonical-coinductive}

```verum
public type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};
```

Klasifikasi pelapor: `coinductive`, faktorisasi `(T_prod,
ω^op, greatest_fp)`. Fungtor `T_prod_A(X) = A × X` memiliki titik tetap
terbesarnya sebagai limit invers — dual kategoris dari
kasus induktif. Produktivitas (setiap langkah pengamatan berhenti)
adalah sisi korekursi dari `K-Refine`.

### 4.3 `S1` — lingkaran (HIT) {#4-3-s1-a-circle-hit}

```verum
public type S1 is Base | Loop() = Base..Base;
```

Klasifikasi pelapor: `higher-inductive`, faktorisasi
`(path_action, ω, base)`. Varian sel jalur `Loop() =
Base..Base` menandakan aksi sebuah *loop* pada pembawa — isi
teori-homotopi yang membedakan HIT dari tipe
induktif biasa. Faktorisasi κ = ω menunjukkan bahwa
iterasi aksi *loop* sebanyak apa pun dapat diterima
(`Loop ∘ Loop ∘ Loop = Loop` dalam homotopi).

### 4.4 Fungsi `@recursive` dan `@corecursive` {#4-4-recursive-and-corecursive-functions}

```verum
@recursive
public fn ackermann(m: Int, n: Int) -> Int { ... }

@corecursive
public fn naturals() -> Stream<Int> { ... }
```

`@recursive` difaktorisasi sebagai `(unfold_f, ω, fix_f)` — pembukaan
eksplisit fungsi hingga titik tetapnya. `@corecursive`
difaktorisasi secara dual sebagai `(corec_g, ω^op, fix_g)`. Atributnya adalah
penanda permukaan yang diklasifikasikan oleh pelapor; lintasan kernel
sebagai tambahan memeriksa terminasi / produktivitas di dalam badan.

---

## 5. Hubungan dengan sistem lain {#5-relation-to-other-systems}

| Sistem | Cara memblokir skema paradoks Yanofsky |
|---|---|
| Coq | Pemeriksaan positivitas ketat pada `Inductive`; sakelar impredicative-`Prop`; tinjauan kesahihan per aksioma (`Acc` untuk rekursi berdasar-baik). |
| Lean 4 | Positivitas ketat; kesahihan aksioma kuosien tertanam dalam kernel; tidak ada `Type` impredikatif. |
| Agda | Flag `--without-K`; pemeriksa positivitas; tanpa impredikativitas; tipe berukuran sebagai opsi. |
| Idris 2 | Teori Tipe Kuantitatif; pemeriksa totalitas menolak korekursi yang tidak produktif. |
| F* | Subtipe penyempurnaan dengan pelunasan SMT; tidak ada dukungan HIT bawaan. |
| Verum (ini) | Satu aturan kernel `K-Refine` (`dp(P) < dp(A) + 1`) + Higienitas Artikulasi sebagai pengangkatan permukaannya. Tabel §13.2 adalah enumerasi *lengkap* dari bentuk permukaan rujukan-diri; setiap bentuk memetakan ke tripel yang dapat disubstitusikan kernel ke dalam pemeriksaan kedalaman. |

Pertimbangan yang diambil Verum adalah *keseragaman di atas keluasan*: satu aturan
tunggal mencakup semua bentuk paradoks, dengan biaya mengharuskan setiap konstruksi
rujukan-diri memiliki entri §13.2. Konstruksi rujukan-diri baru
memerlukan perluasan tabel higienitas sebelum dapat
menjadi sintaksis permukaan yang sah.

---

## 6. Tempat melihat di basis kode {#6-where-to-look-in-the-codebase}

| Permukaan | Sumber |
|---------|--------|
| Pelapor — `verum audit --hygiene` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_with_format`) |
| Gerbang ketat — `verum audit --hygiene-strict` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_strict_with_format`), dibatasi melalui `crates/verum_cli/src/commands/audit_gate.rs` |
| Diagnostik `E_HYGIENE_UNFACTORED_SELF` | `crates/verum_cli/src/commands/audit.rs` |
| Rangkaian regresi bentuk permukaan | `vcs/specs/L1-core/hygiene/articulation_hygiene_classes.vr` |
| Primitif sisi kernel | `crates/verum_kernel/src/{factorisation,depth,truncation}.rs` |

---

## 7. Permukaan implementasi — primitif sisi kernel {#7-implementation-surface-the-kernel-side-primitives}

Disiplin higienitas artikulasi berada di tiga modul
kernel (dikatalogkan dalam [peta modul kernel](./kernel-module-map.md)):

| Modul | Peran |
|--------|------|
| `verum_kernel::factorisation` | Tipe data `FactorisationSystem` + `Factorisation`, predikat terputuskan `is_orthogonal`, pembangun algoritmik `factorise`, `build_epi_mono_factorisation` (HTT 5.2.8.4), `build_n_truncation_factorisation` (HTT 5.2.8.16), `build_localisation_factorisation` (HTT 5.2.7.5), `factorisation_uniqueness`, `closure_under_composition` |
| `verum_kernel::depth` | `m_depth(term)` untuk kedalaman iterasi-M berhingga (Diakrisis T-2f*); `m_depth_omega(term) -> OrdinalDepth` untuk kedalaman modal bernilai ordinal (stratifikasi transfinit Teorema 136.T); titik masuk aturan kernel `check_refine_omega` yang menyaring pembentukan tipe penyempurnaan pada `md^ω(P) < md^ω(A) + 1` |
| `verum_kernel::truncation` | Pemotongan-n (*n-truncation*) `τ_{≤n}` (Lurie HTT 5.5.6) yang digunakan dalam faktorisasi sel jalur HIT `(loop_action, ω, base)` |

Tripel `(Φ, κ, t)` dari §1 berkorespondensi langsung dengan:
- `Φ` ↔ generator kelas `FactorisationSystem.left_class_name` / `Factorisation.left_factor`,
- `κ` ↔ nilai bentuk normal Cantor `OrdinalDepth`,
- `t` ↔ rekaman `truncation::Truncation` (membawa `level: Ordinal`).

Lintasan CLI `verum audit --hygiene` dan `--hygiene-strict` adalah
penelusur AST atas deklarasi proyek yang menolak referensi `self` mentah
yang tidak difaktorkan dengan `E_HYGIENE_UNFACTORED_SELF` (terpisah dari
primitif di dalam kernel `verum_kernel::{factorisation, depth, truncation}`).

## 8. Bacaan lanjutan {#8-further-reading}

- [Peta modul kernel](./kernel-module-map.md) — inventaris lengkap
  modul kernel yang digunakan oleh disiplin ini.
- [Kernel tepercaya](./trusted-kernel.md) — aturan `K-Refine` dan
  metateorinya.
- [Pengantar Cubical / HoTT](./cubical-hott.md) — sel jalur HIT,
  sumber faktorisasi `(loop_action, ω, base)`.
- [Aksioma kerangka kerja](./framework-axioms.md) — bagaimana permukaan terikat aksioma
  berinteraksi dengan pemeriksaan higienitas.
- [Menara refleksi](./reflection-tower.md) — lapisan kesahihan-meta berbasis MSFS
  tempat disiplin higienitas berada.
- Yanofsky N.S. 2003. *A Universal Approach to Self-Referential
  Paradoxes, Incompleteness and Fixed Points.* Bulletin of Symbolic
  Logic 9(3):362–386. <https://arxiv.org/abs/math/0305282>
