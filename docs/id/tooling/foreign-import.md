---
sidebar_position: 16
title: Impor sistem eksternal
description: "Dokumentasi Verum: Impor sistem eksternal."
locale: "id"
canonicalId: "tooling/foreign-import"
canonicalSha256: "3e308847fcb1c900"
slug: "/id/docs/tooling/foreign-import"
---

# `verum foreign-import` — Membaca teorema Coq / Lean4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import` adalah **kebalikan dari ekspor lintas-format**.
Perintah ini membaca berkas sumber Coq / Lean4 / Mizar / Isabelle dan memancarkan
kerangka `.vr` Verum dengan satu deklarasi berbadan `@axiom` per
teorema yang diimpor, yang diatribusikan kembali ke sumber aslinya melalui
`@framework(<system>, "<source>:<line>")`.

Pengguna / taktik LLM kemudian mengisi badan bukti dengan taktik
Verum, atau mempertahankan `@axiom` dan memperlakukan sistem eksternal sebagai
batas kepercayaan. Bagaimanapun juga, **rantai sitasi tetap terjaga**:
`verum audit --framework-axioms` memunculkan setiap teorema yang diatribusikan
ke sistem eksternal di dalam korpus.

## Model mental {#mental-model}

Korpus Verum dan korpus eksternal mendeskripsikan teorema yang sama dari
sudut pandang fondasional yang berbeda. Mengimpor membuat korpus eksternal
**dapat dijangkau dari sumber Verum**: berkas `Mathlib.Algebra.Group.Basic` Lean4
menjadi berkas `.vr` dengan satu kerangka teorema Verum per teorema Lean,
siap untuk (a) diselesaikan dengan taktik Verum, atau (b)
diakui melalui `@axiom` sambil mempertahankan Lean sebagai batas kepercayaan.

## Subperintah {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Tag sistem `--from` {#from-system-tag}

Nama kanonik + alias:

| Kanonik | Alias | Ekstensi sumber |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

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
// 3 declaration(s) extracted.  Proof bodies admitted as
// `@axiom`; replace with a Verum proof to discharge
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
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;
```

Anda kemudian menerjemahkan pernyataan Coq asli (yang dipertahankan sebagai
komentar) ke dalam proposisi Verum dan mengganti `proof by axiom`
dengan badan taktik Verum.

### Mengimpor berkas Lean4 / Mathlib {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr kini berisi satu deklarasi Verum
# berbadan `@axiom` per teorema Mathlib, yang diatribusikan kembali ke
# nomor baris aslinya.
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

Pengimpor mengekstrak **pernyataan** (tanda tangan + proposisi);
badan bukti diakui sebagai `@axiom`. Ekstraksi tingkat pernyataan
mengisi korpus Verum dengan inventaris teorema eksternal; penerjemahan
term bukti penuh belum diimplementasikan.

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

## Reproduksibilitas dua arah {#bidirectional-reproducibility}

Bersama `verum export`, perintah ini menutup
lingkaran netral-fondasi:

```text
   sumber eksternal               korpus Verum                  target eksternal
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  badan bukti sisi Verum
                                      │  (atau dipertahankan sebagai @axiom)
```

Teorema yang dibuktikan di Verum dapat diekspor ke Lean; teorema yang dibuktikan
di Lean dapat diimpor ke Verum dan dibuktikan (ulang) oleh kernel Verum.
Ketidaksepakatan pada langkah mana pun adalah bug di suatu tempat dalam rantai —
**pemeriksaan konsistensi lintas-sistem** menggunakan identitas bolak-balik untuk
menemukan bug di kernel salah satu sistem.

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
  — arah sebaliknya (Verum → eksternal).
- **[Verifikasi → aksioma kerangka kerja](/id/docs/verification/framework-axioms)**
  — arti atribusi `@framework(...)` dan bagaimana permukaan audit
  menggunakannya.
- **[Generator makalah otomatis](/id/docs/tooling/auto-paper)** — setiap
  teorema yang diimpor muncul dalam makalah yang dirender beserta
  atribusi sistem sumbernya.
- **[Verifikasi → korpus bukti](/id/docs/verification/proof-corpora)**
  — konvensi tingkat korpus (tata letak berkas, atribusi, kebersihan).
