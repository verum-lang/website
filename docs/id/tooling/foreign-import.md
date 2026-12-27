---
sidebar_position: 16
title: Impor sistem eksternal
description: "Dokumentasi Verum: Impor sistem eksternal."
locale: "id"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/id/docs/tooling/foreign-import"
---

# `verum foreign-import` — Membaca teorema Coq / Lean 4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import` membaca berkas sumber Coq, Lean 4, Mizar, atau Isabelle
dan memancarkan kerangka deklarasi `.vr` Verum untuk setiap pernyataan yang
diekstrak, yang diatribusikan kembali ke berkas dan baris sumber aslinya melalui
`@framework(<tag>, "<source>:<line>")`.

Kerangka teorema, lema, dan korolari dipancarkan dengan badan placeholder
`proof by axiom;`. Anda kemudian menerjemahkan setiap pernyataan eksternal
(yang dipertahankan sebagai komentar) ke dalam proposisi Verum dan mengganti
`proof by axiom;` dengan bukti Verum — atau membiarkan deklarasi tersebut diakui
dan memperlakukan sistem eksternal sebagai batas kepercayaan. Bagaimanapun juga,
**rantai sitasi tetap terjaga**: `verum audit --framework-axioms` memunculkan
setiap deklarasi yang diatribusikan ke sistem eksternal di dalam korpus.

## Mulai cepat {#quick-start}

Definisikan struktur header `@repr(C)` yang kompatibel dengan ABI C dengan
bidang tak bertanda berlebar tetap (`UInt32`) dan validasi nilai tata letaknya langsung di Verum:

```verum
@repr(C)
type CHeader is {
    magic: UInt32,
    length: UInt32,
};

fn is_valid_header(h: &CHeader) -> Bool {
    h.magic == 0x56455255_u32 && h.length > 0_u32
}

fn main() {
    let hdr = CHeader { magic: 0x56455255_u32, length: 64_u32 };
    assert(is_valid_header(&hdr));
    print(f"foreign-import ok: len={hdr.length}");
}
```

## Model mental {#mental-model}

Korpus Verum dan korpus eksternal mendeskripsikan teorema yang sama dari
sudut pandang fondasional yang berbeda. Mengimpor membuat inventaris teorema
eksternal **dapat dijangkau dari sumber Verum**: berkas `Mathlib.Algebra.Group.Basic`
Lean 4 menjadi berkas `.vr` dengan satu kerangka deklarasi Verum per teorema
Lean yang diekstrak, siap untuk (a) diterjemahkan dan dituntaskan dengan bukti
Verum, atau (b) dipertahankan sebagai pengakuan beratribusi eksternal dengan
Lean sebagai batas kepercayaan eksplisit.

## Subperintah {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Tag sistem `--from` {#from-system-tag}

Nama kanonik, alias yang diterima, dan tag `@framework` yang dipancarkan:

| Kanonik | Alias | Ekstensi sumber | Tag `@framework` yang dipancarkan |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

Hanya keempat sistem ini yang menyediakan pengimpor pernyataan (`verum foreign-import`
tidak mengimpor berkas sumber Agda, Dedukti, atau Metamath).

### `--format` {#format}

| Format | Keluaran |
|---|---|
| `skeleton` (bawaan) | Sumber `.vr` lengkap yang dapat Anda salin ke proyek Anda. |
| `json` | Muatan terstruktur untuk perkakas — setiap teorema yang diimpor dicantumkan dengan `name`, `kind`, `line`, `statement`, `framework_citation`. |
| `summary` | Hitungan yang dapat dibaca manusia + daftar nama. |

### `--out` {#out}

Tanpa `--out`, keluaran diarahkan ke stdout. Dengan `--out <PATH>`,
keluaran ditulis ke disk.

## Contoh {#examples}

### Mengimpor berkas Coq {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted. Translate each statement and
// replace `proof by axiom;` with a Verum proof to discharge
// each citation.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: translate the foreign statement above */ true;
```

:::warning{title="Mengedit deklarasi aksioma yang diimpor"}
Dalam tata bahasa Verum (`axiom_decl`), deklarasi `axiom` diakhiri langsung
dengan `;` dan **tidak** menerima klausa `proof by` (hanya deklarasi `theorem`,
`lemma`, dan `corollary` yang menerima badan bukti). Pemancar kerangka saat ini
menambahkan `proof by axiom;` secara seragam ke semua deklarasi yang dipancarkan
— termasuk kerangka `public axiom` — dan merujuk `@axiom` pada komentar header
yang dihasilkannya (Verum tidak memiliki atribut `@axiom`; `axiom` adalah kata
kunci deklarasi polos). Saat mengompilasi berkas hasil impor yang memuat entri
`public axiom`, hapus klausa `proof by axiom;` di bagian belakang sehingga setiap
`axiom` diakhiri dengan `;`.
:::

Anda kemudian menerjemahkan pernyataan Coq asli (yang dipertahankan sebagai
komentar) ke dalam proposisi Verum dan mengganti `proof by axiom;` pada
teorema dan lema dengan badan taktik Verum.

### Mengimpor berkas Lean 4 / Mathlib {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr kini berisi satu kerangka
# deklarasi Verum per item Mathlib yang diekstrak, diatribusikan melalui
# @framework(lean_mathlib4, "<source>:<line>").
```

### Keluaran JSON untuk perkakas {#json-output-for-tooling}

```bash
$ verum foreign-import --from lean4 src.lean --format json
{
  "schema_version": 1,
  "system": "lean4",
  "source": "src.lean",
  "count": 1,
  "theorems": [
    { "name": "add_comm", "kind": "theorem", "line": 1,
      "statement": "∀ a b : Nat, a + b = b + a",
      "framework_citation": "src.lean:1" }
  ]
}
```

### Keluaran ringkasan {#summary-output}

```bash
$ verum foreign-import --from coq algebra.v --format summary
Imported 3 declaration(s) from coq source `algebra.v`:

  By kind:
    axiom        1
    lemma        1
    theorem      1

  Names:
    algebra.v:1  add_comm
    algebra.v:4  succ_pos
    algebra.v:7  choice
```

## Kontrak ekstraksi per sistem {#per-system-extraction-contract}

Pengimpor mengekstrak **pernyataan** (jenis deklarasi, nama, jalur cakupan,
baris sumber, dan teks pernyataan eksternal verbatim); badan bukti tidak
diterjemahkan dan dipancarkan sebagai placeholder `proof by axiom;` (dengan
item `Definition` / `def` dipetakan ke kerangka `axiom` yang buram). Ekstraksi
tingkat pernyataan mengisi korpus Verum dengan inventaris teorema eksternal;
penerjemahan term bukti penuh belum diimplementasikan.

### Coq {#coq}

Mengenali kata kunci tingkat atas `Theorem` / `Lemma` / `Corollary` /
`Axiom` / `Definition`. Pernyataan berjalan dari `:` setelah nama
hingga `.` pengakhir (pemutus pernyataan Coq). Komentar `(* ... *)`
dihapus sebelum ekstraksi.

### Lean 4 {#lean-4}

Mengenali `theorem` / `lemma` / `axiom` / `def`. Pernyataan berjalan
dari `:` setelah nama hingga `:=` (pemisah bukti). Berhenti di
akhir baris jika tidak ada `:=` (aksioma). Komentar baris `-- ...`
dihapus sebelum ekstraksi.

### Mizar {#mizar}

Mengenali `theorem` / `definition`. Pernyataan berjalan hingga `;`
berikutnya (pemutus pernyataan Mizar). Komentar baris `:: ...`
dihapus sebelum ekstraksi.

### Isabelle/HOL {#isabelle-hol}

Mengenali `theorem` / `lemma` / `axiomatization`. Pernyataan
memanjang hingga kata kunci `proof` / `by` / `apply` berikutnya (tempat
badan bukti dimulai). Komentar blok `(* ... *)` dihapus sebelum
ekstraksi.

## Kontrak validasi — `verum foreign-import` {#validation-contract}

| Aturan | Kesalahan |
|---|---|
| `--from` tidak ada dalam daftar kanonik / alias | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` bukan `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| Berkas sumber tidak ada | Kesalahan I/O dilaporkan di stderr, keluar bukan nol. |

## Amplop reproduksibilitas {#reproducibility-envelope}

Atribusi `@framework(<system>, "<source>:<line>")` bertahan
hingga pipeline audit Verum: `verum audit --framework-axioms` mencantumkan
setiap teorema yang diimpor yang dikelompokkan berdasarkan sistem sumber, sehingga peninjau melihat
teorema mana saja yang didelegasikan Verum ke fondasi eksternal
yang mana. Dikombinasikan dengan generator makalah otomatis, artefak terbitan
Anda mengutip sumber sistem eksternal sebagai batas kepercayaan kelas satu.

## Hubungan dengan `verum export` {#relationship-to-verum-export}

`verum foreign-import` adalah **alur kerja impor pernyataan satu arah** dari
berkas eksternal Coq, Lean 4, Mizar, dan Isabelle menjadi kerangka `.vr` Verum:

```text
   sumber eksternal               korpus Verum                    pemeriksaan natif Verum
   (Coq / Lean 4 /                (kerangka .vr dengan            (verum verify /
    Mizar / Isabelle)              atribusi @framework)            pemutaran ulang bukti natif)
       │                              │                                │
       │  verum foreign-import        │  terjemahkan pernyataan &      │
       └────────────────────────────► │  ganti `proof by axiom;` ────► │
```

Saat ini perintah ini **tidak** membentuk lingkaran bolak-balik dua arah dengan
`verum export`. `verum export` mengaktifkan `typed-ir` dan `owl2-fs` serta
**menolak** target bukti eksternal (`coq`, `lean`, `dedukti`, `agda`, dan
`metamath`) sebelum membuat berkas keluaran karena penerjemahan bukti yang
mempertahankan pernyataan secara persis ke target tersebut belum
diimplementasikan. Lihat
**[Verifikasi → ekspor bukti](/id/docs/verification/proof-export)** untuk
batasan ekspor dan
**[Pemutaran ulang bukti natif](/id/docs/tooling/native-proof-replay)** untuk
memeriksa ulang bukti yang diterjemahkan secara natif di Verum.

## Penggunaan CI {#ci-usage}

```bash
# Impor Mathlib harian: tarik Mathlib terbaru, hasilkan ulang kerangka
# aksioma Verum, jalankan `verum audit --framework-axioms` untuk melihat
# delta dari impor kemarin.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## Referensi silang {#cross-references}

- **[Verifikasi → ekspor bukti](/id/docs/verification/proof-export)**
  — batasan ekspor saat ini (`verum export` mengaktifkan `typed-ir` dan
  `owl2-fs` serta menolak target bukti eksternal `coq`, `lean`, `dedukti`,
  `agda`, dan `metamath` sebelum menulis).
- **[Verifikasi → aksioma kerangka kerja](/id/docs/verification/framework-axioms)**
  — arti atribusi `@framework(...)` dan bagaimana permukaan audit
  menggunakannya.
- **[Generator makalah otomatis](/id/docs/tooling/auto-paper)** — setiap
  teorema yang diimpor muncul dalam makalah yang dirender beserta
  atribusi sistem sumbernya.
- **[Verifikasi → korpus bukti](/id/docs/verification/proof-corpora)**
  — konvensi tingkat korpus (tata letak berkas, atribusi, kebersihan).
