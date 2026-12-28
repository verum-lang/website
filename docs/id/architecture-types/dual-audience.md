---
sidebar_position: 14
title: "Permukaan audiens ganda"
description: "Setiap artefak ATS-V dirender untuk dua audiens secara bersamaan: ergonomi pengembang yang ringkas + permukaan auditor yang lengkap dan dapat dibaca mesin."
slug: "/id/docs/architecture-types/dual-audience"
locale: "id"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# Permukaan audiens ganda {#dual-audience-surface}

ATS-V melayani dua audiens dengan kebutuhan yang berbeda secara material:

- **Pengembang** — menginginkan sintaks yang ringkas dan ergonomis,
  umpan balik satu baris, dan iterasi cepat. Mereka membaca dan
  menulis kode ratusan kali sehari.
- **Auditor** — menginginkan JSON yang lengkap dan dapat dibaca mesin,
  klaim yang dapat dienumerasi dengan pengenal stabil, serta laporan
  berkualitas arsip. Mereka meninjau kode yang sama pada momen
  persetujuan (*sign-off*) yang berjarak berminggu-minggu atau
  berbulan-bulan.

Satu permukaan anotasi tunggal yang memenuhi kedua kebutuhan tersebut
akan terlalu bertele-tele untuk penggunaan harian atau terlalu tipis
untuk persetujuan. ATS-V memecahkan asimetri ini dengan merender
*setiap artefak untuk kedua audiens dari sumber yang sama*. Halaman
ini mendokumentasikan disiplin tersebut.

## 1. Dua tampilan dari Shape yang sama {#1-two-views-of-the-same-shape}

Sebuah cog mendeklarasikan `Shape`-nya sekali. Rantai alat (*toolchain*)
merender Shape tersebut beserta permukaan kapabilitas terinferensinya
dalam dua tampilan:

### 1.1 Tampilan pengembang — sumber kode {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

Anotasi inilah yang dibaca pengembang saat menyunting. Setiap ruas
bernama, nilai bawaan (*default*) bersifat implisit untuk ruas
opsional yang dihilangkan, dan mode ketat (*strict mode*) memeriksa
bahwa deklarasi penutupan CVE (*CVE closure*) dan CVE-AH tersedia.

### 1.2 Tampilan auditor — JSON {#1-2-auditor-view-the-json}

Proyeksi JSON ternormalisasi yang bersifat ilustratif dari `Shape`
terkompilasi yang sama (kontrak JSON kueri kapabilitas berkas tunggal
yang aktif dipancarkan oleh `verum arch query --at FILE --json` dan
didokumentasikan dalam
[kontrak kueri ATS-V-2](./ats-v2-direction.md#what-ships-today)):

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

JSON inilah yang dikonsumsi auditor. Setiap ruas eksplisit, setiap
nilai bawaan diwujudkan, dan setiap varian membawa metadata terkaitnya
(peringkat, glif, tag stabil).

## 2. Dua tampilan dari diagnostik yang sama {#2-two-views-of-the-same-diagnostic}

Perenderan ilustratif berikut menunjukkan informasi yang perlu
dipertahankan oleh sebuah diagnostik kapabilitas. Kueri kapabilitas
terbaca-mesin saat ini didokumentasikan dalam
[kontrak kueri](./ats-v2-direction.md#what-ships-today).

### 2.1 Tampilan pengembang — pesan {#2-1-developer-view-the-message}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

Ringkas, menunjuk rentang (*span*) secara tepat, dilengkapi panduan
perbaikan dan tautan dokumentasi yang stabil. Pengembang dapat
memperbaikinya dalam hitungan detik.

### 2.2 Tampilan auditor — JSON {#2-2-auditor-view-the-json}

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

Setiap ruas dapat dienumerasi. Auditor dapat menyaring berdasarkan
kode, cog, atau fase, menghitung delta antar-revisi, dan mengarsipkan
JSON tersebut sebagai catatan permanen.

## 3. Dua tampilan dari gerbang audit yang sama {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` menghasilkan kedua tampilan secara bersamaan
(gunakan `--format json` untuk mencetak muatan bundel JSON langsung ke
stdout).

### 3.1 Tampilan pengembang — ringkasan {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

Satu baris ringkasan tunggal bersama baris lulus/gagal per gerbang
untuk deskripsi PR.

### 3.2 Tampilan auditor — bundel {#3-2-auditor-view-the-bundle}

`verum audit --bundle` menulis `bundle.json` dan memanggil pelaksana
gerbang di bawahnya pada `target/audit-reports/`:

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # tanda terima eksekusi agregat
```

Flag audit mandiri (seperti `--arch-coverage`, `--framework-axioms`,
`--kernel-rules`, `--kernel-recheck`, dan `--kernel-soundness`, yang
memancarkan berkas skema Coq dan Lean di bawah `kernel-soundness/`)
menulis laporan tambahan ke direktori yang sama ketika dipanggil secara
langsung.

Bundel memuat tanda terima eksekusi saat ini, yang diidentifikasi oleh
eksekusi dan gerbang. Berkas per-gerbang adalah diagnostik terpisah;
bundel tidak membacanya sebagai bukti pembuktian karena berkas tersebut
tidak memiliki pengikatan masukan/eksekusi yang pasti. Ruas
`l4_load_bearing`-nya bernilai `false`. Lihat
[protokol audit](./audit-protocol.md) untuk batas kepercayaannya.

## 4. Disiplin — satu sumber, dua perenderan {#4-the-discipline-one-source-two-renderings}

Tiga prinsip membuat permukaan audiens ganda bekerja:

1. **Satu sumber kebenaran.** Kedua tampilan dihitung dari `Shape`
   terkompilasi yang *sama* dan ringkasan inferensi terpecahkan-baris
   (*row-solved*). Tidak ada "format pengembang" dan "format auditor"
   paralel yang berisiko menyimpang.
2. **Kode yang stabil.** Setiap diagnostik, setiap Lifecycle, setiap
   kapabilitas, dan setiap anti-pola membawa kode RFC atau tag varian
   yang stabil (`ATS-V-AP-001` .. `ATS-V-AP-046`). Kode-kode ini tetap
   bertahan meski penulisan ulang prosa terjadi; perkakas
   mengandalkannya sebagai pengenal permanen.
3. **JSON berversi-skema.** Setiap laporan terbaca-mesin membawa ruas
   `schema_version` (atau kontrak hanya-tambah seperti pada
   `verum arch query --at <FILE> --json`). Perubahan skema diberi versi secara
   eksplisit alih-alih merusak konsumen hilir secara diam-diam.

Hasilnya: pengembang membaca teks ringkas, auditor membaca JSON
terstruktur, dan kedua tampilan mendeskripsikan artefak dasar yang
*sama*.

## 5. Perender {#5-the-renderers}

Kompilator dan CLI memaparkan kedua permukaan audiens di atas tipe
kernel yang sama (`verum_kernel::arch::Shape`,
`verum_kernel::arch_anti_pattern::AntiPatternViolation`, dan
`verum_compiler::arch_query::ArchQueryReport`):

- **Permukaan polos / pengembang** — diagnostik kompilator yang
  dipancarkan oleh `phase_ats_v`, ejaan `Display` kanonis untuk
  kapabilitas (yang dapat diputar balik secara langsung ke dalam
  `@arch_module(...)`), dan keluaran `--format plain` dari
  `verum arch check` / `catalog` / `explain` serta `verum audit`
  (`verum arch query --at FILE` mencetak teks polos secara bawaan
  dan menggunakan `--json`, bukan `--format`, untuk keluaran JSON).
- **Permukaan JSON / auditor** — `--format json` di seluruh
  `verum audit` dan `verum arch check` / `catalog` / `explain`, serta
  `verum arch query --at FILE --json`.

Keduanya adalah proyeksi murni di atas `Shape` terkompilasi, baris
terinferensi, dan struct pelanggaran. Tidak ada status perenderan
bersama yang dapat berubah (*mutable*): penyesuaian pemformatan pada
keluaran polos tidak dapat mengubah skema JSON, dan begitu pula
sebaliknya.

## 6. Pola integrasi CI {#6-ci-integration-patterns}

Dua pola CI yang direkomendasikan dengan memanfaatkan permukaan ganda:

### 6.1 Deskripsi PR menerima tampilan pengembang {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

Deskripsi PR menerima baris ringkasan beserta putusan per gerbang.
Peninjau melihat putusannya dalam sekejap.

### 6.2 Kronik audit menerima tampilan auditor {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

JSON terstruktur diarsipkan per komit. Kronik audit membentuk catatan
kronologis atas putusan proyek; auditor membandingkan revisi untuk
melihat bagaimana klaim proyek berevolusi.

## 7. Mengapa tidak satu format saja? {#7-why-not-a-single-format}

Sebuah naluri desain yang wajar: *"mengapa tidak satu format saja
dengan flag verbositas opsional?"* Ada dua alasannya:

- **Konsumen yang berbeda.** Flag `--verbose` pada keluaran
  pengembang tetap akan merender teks; auditor menginginkan JSON. Flag
  `--format json` pada keluaran JSON tidak akan memuaskan pengembang;
  JSON terlalu panjang untuk diagnostik sebaris.
- **Jaminan stabilitas yang berbeda.** Format teks dioptimalkan untuk
  keterbacaan manusia dan dapat diformat ulang lintas rilis (tipografi,
  warna, gaya penunjuk rentang). Format JSON *terkunci-skema* —
  ruasnya berversi atau hanya-tambah dan tidak dapat dihapus atau
  diganti namanya tanpa menaikkan versi skema.

Kedua format sengaja dibedakan *dalam jaminan stabilitasnya*. Tampilan
pengembang berevolusi secara bebas; tampilan auditor hanya berevolusi
dengan pemversian skema yang eksplisit.

## 7.5. Batas zona-CVE {#7-5-the-cve-zone-boundary}

Permukaan audiens ganda memekanisasi **kontur yang dapat diartikulasikan
dan ditransmisikan** dari setiap artefak. Setiap artefak pengetahuan
memiliki bagian yang bertahan saat dipindahkan antar-pelaksana tanpa
kehilangan identitas (**zona-CVE**) dan bagian yang hanya muncul dalam
karya seorang empu (*master*) secara individual dan tidak dapat
ditransmisikan melalui instruksi (**di luar zona-CVE**); lihat
[CVE — zona-CVE vs di luar zona-CVE](./cve/overview.md#cve-zone) untuk
pembedaan kanonisnya.

| | Zona-CVE | Di luar zona-CVE |
|---|----------|------------------|
| **Substrat** | `AnalyticDecompositional` (bawaan); ditambah kontur yang dapat diartikulasikan dari `HolisticRelational`, `ActionCentric`, `TraditionTransmitting` | Permukaan yang tidak dapat diartikulasikan dari substrat tersebut — selera estetika, gaya idiosinkratik, keputusan unik dalam situasi yang belum pernah terjadi sebelumnya |
| **Apa yang diaudit ATS-V** | Disiplin kapabilitas, siklus hidup, penutupan-CVE, tujuan terdeklarasi, substrat terdeklarasi, penambatan terdeklarasi | Tidak ada — aspek-aspek ini sah tetapi berada di luar audit ATS-V secara konstruksi |
| **Transmisibilitas** | Pelaksana kedua dapat mereproduksi artefak dari `Shape` yang dideklarasikan dan prosedur yang terdokumentasi | Reproduksi memerlukan kerja penguasaan individual; tidak dapat diturunkan dari artefak saja |
| **Postur praktik yang matang** | Mengetahui mana yang dapat ditransmisikan (zona-CVE) dan mana yang terikat penguasaan (di luar zona-CVE) serta tidak mencampuradukkan kedua register tersebut | — |

Sebuah cog keahlian (*craft cog*) yang siklus hidup terdeklarasinya
adalah `[T]` Theorem harus menutup zona-CVE-nya secara penuh
(protokol, penanda terukur, permukaan sertifikasi). Aspek-aspek yang
berada di luar zona-CVE (pengaturan waktu idiosinkratik sang empu,
kalibrasi estetika yang unik) adalah **sah** tetapi tidak menjadi
subjek audit ATS-V. Permukaan audiens ganda hanya merender zona-CVE —
tampilan auditor tidak kurang ketika mengabaikan penguasaan yang tidak
dapat diartikulasikan; ia dibatasi secara tepat.

Mencampuradukkan kedua register tersebut — mengklaim `[T]` padahal
identitas artefak sesungguhnya berada di luar zona-CVE — memicu
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(jika substrat dihilangkan) atau
[`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)
(jika artefak diam-diam berupa `[I]` meskipun mengklaim `[T]`).

## 8. Referensi silang {#8-cross-references}

- [Protokol audit](./audit-protocol.md) — pelaksana gerbang yang
  menghasilkan kedua tampilan.
- [Kontrak kueri ATS-V-2](./ats-v2-direction.md#what-ships-today) —
  kontrak `verum arch query --at <FILE> --json` yang dapat dibaca mesin.
- [Ikhtisar anti-pola](./anti-patterns/overview.md) — katalog 46 pola
  yang diagnostiknya dirender secara ganda.
- [Penerapan-diri](./self-application.md) — swaatestasi ATS-V, juga
  dirender secara ganda.
- [Ikhtisar CVE — pengungkapan substrat kognitif](./cve/overview.md#substrate-disclosure)
  — primitif spesifikasi yang membatasi zona-CVE.
