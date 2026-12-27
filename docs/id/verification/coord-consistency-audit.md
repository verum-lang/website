---
title: "Audit konsistensi koordinat + kesahihan kerangka kerja"
sidebar_position: 19
description: "Dokumentasi Verum: Audit konsistensi koordinat + kesahihan kerangka kerja."
locale: "id"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f4527f260fa2a501"
slug: "/id/docs/verification/coord-consistency-audit"
---

# Audit konsistensi koordinat + kesahihan kerangka kerja {#coord-consistency-framework-soundness-audits}

Subperintah ini memeriksa sintaks deklarasi dan metadata kerangka kerja.
Subperintah ini tidak membuktikan proposisi, menetapkan konsistensi, maupun
menggantikan pemeriksaan bukti.

| Audit | Masukan | Apa yang diungkapkan |
|---|---|---|
| `verum audit --framework-soundness` | Sintaks proposisi aksioma dan kejujuran kontrak | Placeholder literal `true`, gema `requires == ensures` atau prakondisi kontradiktif, serta galat penguraian |
| `verum audit --coord-consistency` | Sitasi kerangka kerja dan anotasi verifikasi | Anotasi verifikasi tanpa silsilah kerangka kerja yang tercatat, ditambah klasifikasi koordinat |

Kedua perintah mendukung keluaran teks dan JSON pada keluaran standar.
Alihkan keluaran JSON saat berkas laporan diperlukan. Audit koordinat gagal
pada baris kerangka kerja yang hilang; audit kerangka kerja gagal pada galat
penguraian (berkas `.vr` yang tidak dapat diurai tidak pernah dilewati secara
diam-diam) dan melaporkan klasifikasi aksioma tanpa gagal pada placeholder.

## Mulai cepat {#quick-start}

Verifikasi invarian pengurutan peringkat transitif yang mewakili properti konsistensi yang diperiksa oleh `verum audit --coord-consistency`:

```verum
/// Coordinate monotonicity invariant checked alongside framework-soundness audits.
theorem monotonic_rank(lo: Int, mid: Int, hi: Int)
    requires lo <= mid && mid <= hi
    ensures lo <= hi
{
    proof by auto
}

fn main() {
    let lo = 1;
    let mid = 3;
    let hi = 7;
    assert(lo <= mid && mid <= hi && lo <= hi);
    print(f"coord-consistency rank chain: {lo} <= {mid} <= {hi}");
}
```

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Menelusuri setiap deklarasi `axiom` dalam proyek dan mengklasifikasikan
proposisi serta klausa kontraknya melalui `check_axiom_honesty` dan
`expr_is_trivially_true`:

| Klasifikasi | Kunci `totals` JSON | Definisi | Artinya |
|---|---|---|---|
| `sound` | `sound` | Proposisi non-trivial tanpa gema asumsi maupun prakondisi kontradiktif | Klasifikasi sintaksis; kebenaran dan konsistensi tidak ditetapkan |
| `trivial-placeholder` | `trivial_placeholder` | Proposisi berupa `true` (atau rantai-`&&` dari literal `true`) atau ditandai sebagai kontrak trivial | Proposisi tidak membawa klaim apa pun selain `true`; tinjau makna yang dimaksud |
| `tautological-echo` | `tautological_echo` | `requires == ensures` (gema asumsi) atau klausa `requires` yang kontradiktif | Aksioma benar secara hampa berdasarkan bentuk kontrak; perkuat atau nyatakan ulang |

Implementasinya berada di `crates/verum_cli/src/commands/audit.rs`
(`audit_framework_soundness_with_format` dan `expr_is_trivially_true`), yang
memanggil `verum_verification::contract_honesty::check_axiom_honesty`. Fungsi
ini tidak memanggil pemeriksaan `AxiomRegistry::register` milik kernel. Bahkan
literal `false` menerima klasifikasi `sound` karena bukan ekspresi `true`
trivial maupun gema asumsi; label tersebut bukanlah putusan bukti.

### Keluaran ilustratif {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### Skema JSON (v2) {#json-schema-v2}

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### Menafsirkan baris placeholder {#interpreting-placeholder-rows}

Sebuah placeholder dapat menandai definisi, sitasi sumber, atau batas
kepercayaan yang dimaksudkan. Nama atau sitasinya tidak menetapkan hukum
matematis terkait. Penanda yang proposisinya berupa `true` hanya membuktikan
`true`. Sebelum mengklaim hukum tersebut, nyatakan proposisinya yang sebenarnya
dan sertakan bukti yang diperiksa atau asumsi eksplisit yang telah ditinjau.

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

Dalam keluaran `verum audit --coord --format json` (skema 3), `frameworks[].origin` menunjukkan asal setiap label. Jika semua rujukan berasal dari `catalogue`, `per_theorem[].dependency_max` memuat nilai ν terbesar dari semua rujukan dalam bentuk string. `inferred_nu` juga memperhitungkan `@verify` saat menentukan nilai maksimum. `inferred_tau` adalah konjungsi semua nilai τ yang dirujuk.

Satu rujukan dengan asal `unregistered` atau `meta_classifier` membuat ketiga kolom bernilai `null`, meskipun ada `@verify`. Dalam `--coord-consistency`, setiap baris hanya menambah satu penghitung.

| Klasifikasi | Definisi | Artinya |
|---|---|---|
| `consistent` | `dependency_max ≠ null`, `inferred_nu = dependency_max` | Strategi mempertahankan nilai maksimum |
| `verify_lift` | `inferred_nu > dependency_max` | Strategi menaikkan nilai maksimum |
| `unclassified` | `unregistered` / `meta_classifier` | Hanya sebagai informasi. Periksa label yang dirujuk |
| `missing_framework` | Teorema memiliki `@verify(...)` tetapi **tidak** memiliki sitasi `@framework(...)` | **Pelanggaran** — klaim teorema tidak memiliki silsilah kerangka kerja yang tercatat |

Audit metadata tetap terpisah dari pemeriksaan bukti.
`infer_with_full_context` di `crates/verum_kernel/src/infer.rs` membawa
koordinat teorema melalui kewajiban pengetikan rekursif dan memeriksa setiap
referensi aksioma ketika kedua koordinat tersedia. Definisi transparan
mempertahankan persyaratan sitasi terkuat dari tipe dan badannya, sehingga
alias tidak dapat menghapusnya. Aksioma tanpa anotasi dan pemanggil tanpa
koordinat teorema tidak menerima pemeriksaan kebijakan koordinat ini;
klasifikasi audit saja tidak menetapkan keabsahan bukti.

### Keluaran ilustratif {#coord-consistency-output}

Cuplikan kedua laporan

`verum audit --coord --format json`

```json
{
  "schema_version": 3,
  "frameworks": [
    {"framework": "diakrisis", "origin": "meta_classifier"},
    {"framework": "owl2_fs", "origin": "catalogue"}
  ],
  "per_theorem": [
    {
      "frameworks_cited": ["owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": "1",
      "inferred_nu": "2",
      "inferred_tau": true,
      "minimum_depth": null,
      "minimum_status": "unproven"
    },
    {
      "frameworks_cited": ["diakrisis", "owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": null,
      "inferred_nu": null,
      "inferred_tau": null,
      "minimum_depth": null,
      "minimum_status": "unproven"
    }
  ]
}
```

`verum audit --coord-consistency --format json`

```json
{
  "schema_version": 2,
  "totals": {
    "consistent": 0,
    "verify_lift": 1,
    "unclassified": 1,
    "missing_framework": 0
  }
}
```

Penelusur keluar dengan kode 1 jika ditemukan baris `missing_framework`
apa pun.

### Membaca klasifikasi {#reading-the-classifications}

Setiap baris `per_theorem` memuat `minimum_depth: null` dan `minimum_status: "unproven"`. Untuk membuktikan kedalaman minimum, diperlukan saksi bersama pada kedalaman itu dan bukti bahwa saksi bersama tidak ada pada kedalaman yang lebih kecil.

Misalkan `k` bilangan asli sembarang, `n` kedalaman dan `w` nilai Boolean. Definisikan `P(n,w) = (w = false ∨ k ≤ n)` dan `Q(n,w) = (w = true)`. Pada kedalaman nol, `false` memenuhi P dan `true` memenuhi Q. Hanya `true` yang dapat menjadi saksi bersama, sehingga kedalaman bersama minimum adalah `k`, termasuk saat `k = 0`.

## Pola gerbang CI {#ci-gate-pattern}

Kedua audit terintegrasi ke dalam `Makefile` di sisi korpus:

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` mengembalikan kode keluar bukan nol pada pelanggaran
apa pun — `make audit-coord-consistency` menggagalkan build.
`audit-framework-soundness` memancarkan laporan tetapi tidak gagal (himpunan
`trivial-placeholder` diperkirakan tidak kosong pada korpus yang berisi
penanda semacam itu).

## Permukaan terkait {#related-surfaces}

* **[Audit kejujuran bukti](./proof-honesty.md)** — penelusur `verum audit --proof-honesty`
  untuk klasifikasi bentuk badan bukti.
* **[`verum audit --coord`](./msfs-coord.md)** — koordinat MSFS `(Framework, ν, τ)`
  per teorema (substrat yang divalidasi oleh audit ini).
* **[`verum audit --coherent`](./coherence.md)** — koherensi operasional
  (korespondensi α-cert ⟺ ε-cert).
* **[Kernel tepercaya](./trusted-kernel.md)** — inti LCF + gerbang admisi
  `K-FwAx` di modul `axiom`.
