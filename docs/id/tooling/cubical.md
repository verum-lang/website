---
sidebar_position: 22
title: Katalog Kubikal / HoTT
description: "Dokumentasi Verum: Katalog Kubikal / HoTT."
locale: "id"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/id/docs/tooling/cubical"
---

# `verum cubical` — Katalog primitif teori tipe kubikal + HoTT {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum bersifat netral terhadap fondasi: logika klasik, teori tipe kubikal,
dan HoTT semuanya hidup berdampingan di bawah pengaturan per korpus. Halaman ini membahas
**inventaris primitif bertipe** untuk lapisan kubikal / HoTT —
blok penyusun yang diperiksa oleh kernel dan dirujuk oleh pembuktian
ketika memerlukan induksi lintasan (*path induction*), transpor, penempelan (*glue*), atau univalensi.

## Mulai cepat {#quick-start}

Konstruksi saksi refleksivitas `refl(x)` bertipe `HottPath<T>(x, x)` dari
`core.math.hott` dalam modul yang dapat dijalankan:

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## Model mental {#mental-model}

Teori tipe kubikal menggantikan kesamaan proposisional dengan **lintasan
bertipe** (*typed paths*). Sebuah lintasan antara `x` dan `y` di `A` adalah objek bertipe dari
tipe `Path A x y`. Fungsi bekerja pada lintasan secara funktorial (`ap`),
lintasan dapat dibalik (`sym`) dan dikomposisikan (`trans`), serta suatu
eliminator universal (`J` / induksi lintasan) memungkinkan Anda mereduksi
motif sembarang di atas lintasan ke kasus refleksif.

Di atas lintasan, lapisan kubikal menambahkan:

- **Transpor** (`transp` / `coe` / `subst`) — memindahkan suku melintasi suatu
  garis tipe. Primitif komputasional fundamental.
- **Komposisi** (`hcomp` / `comp`) — mengisi kubus; struktur
  Kan-fibransi yang membuat lintasan berperilaku baik
  secara komputasional.
- **Penempelan** (*Glue*: `Glue` / `unglue`) — menempelkan tipe parsial di sepanjang suatu muka (*face*).
  Inilah primitif yang menjadikan **univalensi konstruktif**.
- **Univalensi** (`ua : Equiv A B → Path U A B`) — tipe-tipe yang ekuivalen
  adalah sama (di dalam `U`). Dapat diturunkan secara konstruktif dari `Glue`.

Verum menyertakan semua ini sebagai satu katalog bertipe tunggal; IDE / dokumentasi / CI
semuanya mengonsumsi data yang sama.

## Referensi subperintah {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

Mencantumkan setiap entri katalog dengan ringkasan semantik satu baris.
`--category` menyaring menurut kelompok konseptual; nilai yang valid adalah
`identity`, `path_ops`, `induction`, `transport`, `composition`,
`glue`, `universe`.

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain` {#explain}

Dokumentasi terstruktur lengkap untuk satu primitif: tanda tangan, semantik,
contoh kanonis, aturan komputasi yang diikutinya, dan
jangkar dokumentasi yang stabil.

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

Alias: `transport` → `transp`, `ua` → `univalence`, `J` /
`path_induction` → `j_rule`, `coercion` → `coe`, dan seterusnya. Nama yang
tidak dikenal menghasilkan keluaran bukan nol.

### `rules` {#rules}

Inventaris aturan komputasi lengkap — setiap aturan reduksi yang
didokumentasikan oleh katalog. Katalog mendokumentasikan **32 aturan kanonis** yang mencakup
identitas (`path-refl`, `path-J`, `path-J-refl-elim`), operasi lintasan (`sym-sym-id`,
`sym-refl`, `trans-assoc`, `ap-trans`, `apd-refl`), transpor (`transp-const`,
`transp-fill`, `coe-uncurry`, `subst-refl`), komposisi (`hcomp-id-when-empty-system`,
`comp-collapses-to-hcomp`), penempelan (`glue-on-true-face`, `glue-on-false-face`,
`glue-equiv`, `unglue-glue`), ekuivalensi (`equiv-id`, `equiv-trans`, `equiv-sym`),
dan univalensi (`ua-id`, `ua-trans`, `ua-sym`, `ua-unique`).

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

Mengurai + memvalidasi rumus muka CCHM — kondisi batas
yang menggerakkan `hcomp` / `comp` / `Glue`.

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

Pengurai menerima tata bahasa Unicode kanonis (`∧` / `∨` /
`⊤` / `⊥`) dan alternatif ASCII (`/\` / `\/` / `top` / `bot` /
`and` / `or`). Prioritas operator: `∧` mengikat lebih erat daripada `∨`; tanda kurung
mengubah prioritas. Konstanta: `0` / `1` / `⊤` / `⊥` / `top` / `bot`.

Keluaran JSON mengirimkan AST yang telah diurai + perenderan kanonis + variabel
bebas — berguna untuk integrasi IDE yang perlu memeriksa
struktur batas kubus secara terprogram.

## 17 primitif kanonis {#the-17-canonical-primitives}

### Identitas (3) {#identity-3}

- **`path`** — kesamaan bertipe. `Path A x y` adalah tipe lintasan
  dari `x` ke `y` di dalam `A`.
- **`path_over`** — lintasan heterogen di atas lintasan dasar. Digunakan dalam
  funktorialitas bergantung (*dependent functoriality*).
- **`refl`** — refleksivitas. `refl A x : Path A x x`.

### Operasi lintasan (4) {#path-operations-4}

- **`sym`** — simetri lintasan. Involutif: `sym (sym p) ≡ p`.
- **`trans`** — penggabungan lintasan (*path concatenation*). Asosiatif; identitas kiri + kanan
  adalah `refl`.
- **`ap`** — aksi funktorial pada lintasan.
- **`apd`** — aksi funktorial bergantung.

### Induksi (1) {#induction-1}

- **`j_rule`** (alias: `j`, `path_induction`) — aturan-J.
  Induksi lintasan; mereduksi eliminator pada `refl` ke kasus
  dasar.

### Transpor (3) {#transport-3}

- **`transp`** (alias: `transport`) — transpor di sepanjang garis
  tipe. Primitif HoTT.
- **`coe`** (alias: `coercion`) — koersi melintasi suatu lintasan. Dapat didefinisikan
  sebagai `transp`.
- **`subst`** — substitusi di sepanjang suatu lintasan.

### Komposisi (2) {#composition-2}

- **`hcomp`** — komposisi homogen. Primitif CCHM yang
  menggerakkan Kan-fibransi.
- **`comp`** — komposisi heterogen. Generalisasi `hcomp`
  di atas garis tipe yang bervariasi.

### Penempelan (2) {#glue-2}

- **`glue`** — menempelkan tipe parsial di sepanjang suatu muka. Primitif
  yang memungkinkan univalensi.
- **`unglue`** — destruktor untuk suku *glue*.

### Semesta (2) {#universe-2}

- **`equiv`** — tipe dari ekuivalensi bertipe.
- **`univalence`** (alias: `ua`) — `Equiv A B → Path U A B`.
  Dapat diturunkan secara konstruktif dari `Glue`. `ua-unique` menegakkan
  ketunggalan hingga ke lintasan kanonis.

## Batasan implementasi {#implementation-boundaries}

CLI mengekspos katalog primitif, aturan komputasi bernama, dan
pengurai rumus muka dengan sintaks Unicode dan ASCII, prioritas operator, tanda kurung,
serta pelacakan variabel bebas. Mengurai dan merender sebuah muka tidak mensertifikasi
pembuktian kubikal.

Konsumen pustaka dapat menggunakan `FaceFormula::lower_scoped` dari
`verum_verification::cubical` untuk memeriksa cakupan dimensi eksplisit dan menurunkannya
ke dalam aljabar muka kanonis milik kernel. Dimensi yang tidak dikenal ditolak
sebelum penyederhanaan. Normalisasi mempertahankan pembedaan antara
kedua muka titik ujung dan seluruh interval.

Kernel bernama mendukung transpor lintasan biasa dan pembentukan
lintasan bergantung. `CoreTerm::HComp` umum, `CoreTerm::Glue` sembarang, dan eliminasi
induktif tingkat tinggi ditolak oleh `verum_kernel::infer` hingga
penilaian batas dan koherensi penuhnya diimplementasikan, sementara
`verum_kernel::total_glue` menyediakan aturan Glue isomorfisme-ketat turunan
(`TotalGlue`, `PartialGlue`, `GlueCover`) di atas muka total dan penutup parsial
berhingga. Aturan matematis katalog mendeskripsikan operasi kubikal
penuh; aturan tersebut bukanlah bukti bahwa setiap operasi telah
diimplementasikan secara umum. Lihat
[batasan pembuktian kubikal](/id/docs/verification/cubical-hott#computational-univalence).

## Penggunaan CI {#ci-usage}

Sematkan bentuk katalog sehingga setiap commit di masa depan yang menambah /
menghapus primitif tanpa memperbarui konsumen hilir akan gagal:

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## Referensi silang {#cross-references}

- **[Katalog taktik](/id/docs/tooling/tactic-catalogue)** — permukaan
  kombinator yang menggerakkan badan pembuktian; primitif kubikal
  adalah operasi tingkat kernel yang dimanipulasi oleh taktik.
- **[Verifikasi → cubical-hott](/id/docs/verification/cubical-hott)**
  — integrasi sisi verifikasi: bagaimana primitif kubikal
  berpartisipasi dalam `@verify(formal)`.
- **[Generator makalah otomatis](/id/docs/tooling/auto-paper)** — setiap
  `doc_anchor` milik primitif dikonsumsi untuk pranala hiper lintas format
  yang stabil dalam makalah yang dirender.
