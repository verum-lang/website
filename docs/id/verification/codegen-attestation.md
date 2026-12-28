---
sidebar_position: 11
title: "Atestasi codegen — kompilasi terverifikasi bergaya CompCert"
description: "Atestasi pelunasan kernel per-lintasan untuk enam lintasan codegen, melacak status Discharged, DischargedByFramework, AdmittedWithIou, dan NotYetAttested."
slug: "/id/docs/verification/codegen-attestation"
locale: "id"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# Atestasi codegen — kompilasi terverifikasi bergaya CompCert {#codegen-attestation-compcert-style-verified-compilation}

Pembuktian `theorem T` hanya sahih sejauh *kompilator*
yang menghasilkan biner yang berjalan juga sahih. Saluran verifikasi
Verum membawa bukti melalui `verum_kernel`; saluran *codegen*
(VBC → LLVM → kode mesin) membawanya melalui enam
lintasan kanonik. **Atestasi codegen** adalah permukaan audit
yang melacak, *per lintasan*, apakah invarian pelestarian-semantik
lintasan tersebut dilunasi kernel, diakui dengan IOU yang diterbitkan, atau
belum diatestasi (`NotYetAttested`).

Disiplin ini mencerminkan **CompCert** (Leroy 2009), yang melampirkan
*teorema simulasi* per lintasan yang membuktikan setiap fase kompilator
mempertahankan perilaku teramati. Manifes atestasi Verum dalam
`verum_kernel::codegen_attestation` mencatat invarian, kewajiban
pembuktian, dan status pelunasan setiap lintasan sehingga lintasan dapat maju
satu per satu dari IOU yang diakui menuju bukti kerangka kerja yang dikutip
atau bukti yang dilunasi kernel.

Halaman ini mendokumentasikan enam pengidentifikasi lintasan, empat status
atestasi, rekaman `PassAttestation` dan skema JSON, serta gerbang audit.

## Mulai cepat {#quick-start}

Modelkan status atestasi per-lintasan yang dicatat di seluruh lintasan codegen kanonik Verum:

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. Enam lintasan codegen kanonik {#1-the-six-canonical-codegen-passes}

Saluran codegen AOT Verum berjalan melalui enam lintasan kanonik:

```text
   bytecode VBC
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / VBC IR → LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  invarian regalloc generik
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  alokator linear-scan
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  bentuk akhir LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  batas kotak hitam LLVM
   └──────────────────────────┘
        ↓
   biner asli
```

Setiap entri dalam `CodegenPassId` membawa *invarian simulasi* yang menegaskan
bahwa lintasan tersebut mempertahankan perilaku teramati, dipasangkan dengan
intrinsik pelunasan-kernel bernama `kernel_<pass_tag>_preserves_semantics`
dan modul sitasi di bawah `core/verify/codegen_soundness/<pass_tag>.vr`.

| Lintasan | Tag | Implementasi | Intrinsik kernel |
|------|-----|----------------|------------------|
| VBC Lowering | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| SSA Construction | `ssa_construction` | LLVM `mem2reg` (didelegasikan) | `kernel_ssa_construction_preserves_semantics` |
| Register Allocation | `register_allocation` | invarian generik | `kernel_register_allocation_preserves_semantics` |
| Linear-Scan Regalloc | `linear_scan_regalloc` | alokator bawaan | `kernel_linear_scan_regalloc_preserves_semantics` |
| LLVM IR Emission | `llvm_emission` | ekor saluran AOT | `kernel_llvm_emission_preserves_semantics` |
| Machine-Code Emission | `machine_code_emission` | backend LLVM (kotak hitam) | `kernel_machine_code_emission_preserves_semantics` |

Batas `MachineCodeEmission` adalah *transisi kepercayaan* —
melewati titik ini pekerjaan berlangsung di dalam LLVM, yang berada di luar
TCB Verum. Oleh karena itu, atestasi pada lintasan ini adalah
*penanda batas* (yang muatannya menyatakan "kita mempercayai LLVM pada
titik ini") alih-alih bukti pelunasan internal.

## 2. Empat status atestasi {#2-the-four-attestation-statuses}

`AttestationStatus` adalah alias tipe untuk enum kanonik
[`DischargeStatus`](./trusted-kernel.md) yang dibagi bersama manifes
kernel_v0. Sumber kebenaran tunggal di seluruh setiap manifes Verum
yang melacak pelunasan kesahihan.

`DischargeStatus` memiliki empat konstruktor:

| Status                  | Muatan | Arti |
|-------------------------|---------|---------|
| `Discharged`            | —       | Dibuktikan secara internal oleh kernel. |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — mis. `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`, `framework = "mathlib4"`, `citation = "Mathlib.Computability.Lambda.ChurchRosser"`. | Diselesaikan oleh kerangka kerja hulu yang terdaftar. |
| `AdmittedWithIou`       | `{ iou }` — pengidentifikasi kewajiban yang bernama tetapi belum terselesaikan. | Kesenjangan yang diakui secara eksplisit; tidak bersih audit. |
| `NotYetAttested`        | —       | Tidak ada atestasi tercatat; dipercaya hanya melalui tinjauan kode. |

| Status | Bersih audit | Arti |
|--------|:-----------:|---------|
| `Discharged` | Ya | Lintasan membawa bukti simulasi yang *dilunasi kernel*. Kewajiban pembuktian terkait telah dimekanisasi dan diperiksa ulang melalui basis tepercaya. |
| `DischargedByFramework` | Ya | IOU lintasan **diselesaikan** oleh bukti hulu yang telah ditelaah dalam kerangka kerja terdaftar (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). Tripel sitasi `(lemma_path, framework, citation)` mengikat artefak hulu spesifik yang dapat diverifikasi secara independen oleh peninjau. **Dapat diterima L4.** |
| `AdmittedWithIou { iou }` | Tidak | Lintasan diakui dengan IOU properti-struktural yang *bernama-tetapi-belum-terselesaikan*. Muatan `iou` menamai lema yang hilang — eksplisit mengenai kesenjangannya, dan tidak dapat diterima L4 tanpa sitasi hulu yang terikat atau bukti kernel. |
| `NotYetAttested` | Tidak | Lintasan *tidak* memiliki atestasi — dipercaya hanya melalui tinjauan kode. |

### 2.1 Siklus hidup pelunasan {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (tanpa bukti)      (IOU bernama        (diselesaikan oleh        (terbukti,
                       tetapi belum        bukti hulu yang           diperiksa
                       terselesaikan)      dikutip)                  kernel)
   dipercaya oleh     kesenjangan jujur   delegasi kepercayaan      paritas
   tinjauan kode      dengan lema hilang  dapat diterima L4         CompCert penuh
```

Setiap transisi mengurangi permukaan perluasan kepercayaan sebesar satu
tingkat. Predikat `is_audit_clean()` mengembalikan `true` untuk dua
keadaan paling kanan; keduanya dapat diterima L4 untuk putusan
*bersih* dari gerbang audit.

Setiap lintasan dalam `verum_kernel::codegen_attestation::manifest()` membawa
`AdmittedWithIou` dengan IOU literatur konkret (CompCert §5.2,
Beringer-Stark 2002 §3, George-Appel 1996 §6, Poletto-Sarkar 1999 §3,
Mössenböck-Pfeiffer 2002 §4, Vellvm POPL 2012 §4–5, dan Wang-Wilke-Leroy
POPL 2020 §6) dan deklarasi `core/verify/codegen_soundness/<tag>.vr`
yang cocok. Promosi ke `DischargedByFramework` mengharuskan pengikatan setiap
sitasi hulu sebagai tripel terstruktur `(lemma_path, framework, citation)`.

Untuk contoh kerja entri `DischargedByFramework`, manifes `kernel_v0`
mencatat enam aturan yang dilunasi kerangka kerjanya — `K-Pi-Form`,
`K-Lam-Intro`, `K-App-Elim`, `K-Beta`, `K-Eta`, dan `K-Sub` — dengan
sitasi `mathlib4` / `lean4_stdlib`. Lihat [kernel_v0](./kernel-v0.md) §7.

## 3. Rekaman PassAttestation {#3-the-passattestation-record}

Setiap entri dalam `verum_kernel::codegen_attestation::manifest()` adalah
`PassAttestation` yang membawa empat medan (dengan `kernel_intrinsic` diturunkan
melalui `pass.kernel_intrinsic_name()` dan disertakan dalam laporan audit JSON):

| Medan               | Peran |
|---------------------|------|
| `pass`              | Pengidentifikasi `CodegenPassId` dari lintasan codegen yang diatestasi (`vbc_lowering`, `ssa_construction`, …). |
| `semantic_invariant`| Pernyataan satu baris tentang perilaku teramati yang dipertahankan oleh lintasan. |
| `proof_obligation`  | Teorema simulasi konkret atau kewajiban batas yang diperlukan untuk melunasi invarian. |
| `status`            | Status atestasi (`AttestationStatus`, alias untuk `DischargeStatus`). |

`proof_obligation` menyatakan tujuan simulasi formal secara harfiah dalam
laporan audit:

- **VBC Lowering**: untuk setiap suku AST bertipe baik `e` dan konteks
  evaluasi `K`, `K[e] ⇓ v` jikka `lower(K)[lower(e)] ⇓ lower(v)` dalam semantik
  operasional VBC.
- **SSA Construction**: untuk setiap situs `alloca` `a` yang diangkat menjadi nilai SSA
  `v`, pemuatan yang didominasi oleh penyimpanan pendefinisi `a` dievaluasi menjadi `store(v)`
  pasca-`mem2reg`.
- **Register Allocation**: cakupan rentang-hidup/interval dari setiap
  register virtual sesuai dengan aliran data masukan pada setiap titik program.

Invarian dan kewajiban muncul secara harfiah dalam keluaran audit sehingga
auditor dapat memeriksanya secara langsung tanpa penerjemahan.

## 4. Gerbang audit — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation` membaca `verum_kernel::codegen_attestation::manifest()`,
memeriksa silang bahwa setiap entri non-tertunda memiliki baik berkas sitasi
`core/verify/codegen_soundness/<tag>.vr` yang cocok maupun pengirim intrinsik
`kernel_<tag>_preserves_semantics` yang terdaftar, mencetak ringkasan teks polos atau
JSON (`--format plain|json`), dan menulis
`target/audit-reports/codegen-attestation.json` (`schema_version: 2`):

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

Laporan JSON mencatat `schema_version`, `kernel_version`, `pass_count`,
`attested_count`, `admitted_count`, `pending_count`,
`all_attested_claim_supported`, `vr_citations_missing`,
`dispatchers_missing`, `cross_check_passed`, dan larik lengkap per lintasan
(`pass`, `display_name`, `kernel_intrinsic`, `semantic_invariant`,
`proof_obligation`, `status`, `iou`). Sitasi `.vr` yang hilang atau pengirim
kernel yang hilang menggagalkan pemeriksaan silang.

## 5. Diagram delegasi kepercayaan {#5-the-trust-delegation-diagram}

Lapisan atestasi-codegen berada *di antara* bukti sisi-kernel dari
`theorem T` dan biner yang berjalan:

```text
   theorem T ─[ periksa ulang kernel ]─► bukti diakui
                                              │
                                              │ pengguna menjalankan verum build
                                              ▼
   bytecode VBC dari program T
                │
                │  enam lintasan codegen, masing-masing membawa
                │  atestasi pelestarian-semantik
                ▼
                ┌──────────────────────────────────────┐
                │  Discharged            → bukti kernel│
                │  DischargedByFramework → bukti kutip │
                │  AdmittedWithIou       → IOU bernama │
                │  NotYetAttested        → tinjauan    │
                └──────────────────────────────────────┘
                │
                ▼
   biner berjalan yang secara operasional memenuhi T
```

Sebuah biner terverifikasi sepenuhnya jikka *setiap* lintasan melunasi. Jika tidak,
kronik audit mencatat kesenjangan secara eksplisit — lintasan mana yang dilunasi,
mana yang mendelegasikan ke kerangka kerja yang dikutip, mana yang membawa IOU, dan mana yang
hanya tinjauan — sehingga batas kepercayaan tetap dapat dienumerasi.

## 6. Mengapa ini penting dalam praktik {#6-why-this-matters-in-practice}

Tanpa atestasi codegen, kesenjangan "kernel mengakui `T` tetapi
LLVM mungkin salah mengompilasinya" tidak terlihat dalam kronik audit.
Kutu (*bug*) dalam (katakanlah) konstruksi SSA akan secara diam-diam menghasilkan biner
yang melanggar `T` meskipun `verum verify` melaporkan keberhasilan.

CompCert menunjukkan bahwa kesenjangan ini dapat dilacak dan ditutup per lintasan untuk
kompilator C yang realistis. Verum menerapkan disiplin atestasi per lintasan
yang sama pada saluran VBC → LLVM → kode mesin.

Peran gerbang audit adalah akuntansi eksplisit dari batas kepercayaan:
auditor yang membaca kronik biner buatan Verum melihat lintasan mana yang memiliki
bukti terbayar lunas, mana yang membawa IOU bernama, dan mana yang bergantung pada tinjauan kode.

## 7. Gerbang audit mekanisasi terkait {#7-the-mechanisation-roadmap}

Pelacakan mekanisasi per area berada di `verum_kernel::mechanisation_roadmap`
dan `verum_kernel::codegen_attestation`, dimunculkan melalui tiga flag audit:

- `verum audit --htt-roadmap` — tabel cakupan mekanisasi
  Lurie Higher Topos Theory (`Mechanised`, `Partial`, `SkeletonOnly`, `AxiomCited`, `Pending`).
- `verum audit --ar-roadmap` — tabel cakupan mekanisasi kategori
  *locally presentable* Adámek-Rosický.
- `verum audit --codegen-attestation` — pelacak atestasi codegen per lintasan
  (gerbang ini).

## 8. Referensi silang {#8-cross-references}

- [Kernel tepercaya](./trusted-kernel.md) — lapisan pelunasan kernel
  yang menjadi landasan atestasi codegen.
- [Arsitektur tiga kernel](./two-kernel-architecture.md) — pemeriksaan
  diferensial pada kernel.
- [Menara refleksi](./reflection-tower.md) — lapisan kesahihan-meta.
- [Gerbang kesahihan](./soundness-gates.md) — formalisasi
  tingkat predikat.
- [Protokol audit](../architecture-types/audit-protocol.md) —
  katalog lengkap gerbang audit.
- [Arsitektur → codegen](../architecture/codegen.md) — saluran
  codegen tingkat implementasi.
- [Arsitektur → bytecode VBC](../architecture/vbc-bytecode.md)
  — masukan bagi VbcLowering.
