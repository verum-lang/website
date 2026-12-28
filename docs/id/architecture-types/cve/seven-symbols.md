---
sidebar_position: 4
title: "CVE — Tujuh simbol kanonis"
description: "Taksonomi tujuh glif yang mengklasifikasikan setiap artefak Verum: [T] [D] [C] [P] [H] [I] [✗]."
slug: "/id/docs/architecture-types/cve/seven-symbols"
locale: "id"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "3ae3b2ad64344617"
---

# CVE — Tujuh simbol kanonis {#cve-seven-canonical-symbols}

## Penerapan diri CVE dokumen {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definisi (ketujuh glif didefinisikan
di sini; lokasi hilir menggunakan definisi-definisi tersebut). Pin lintas-sisi:
`pin_lifecycle_variants_aligned` pada
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

Setiap artefak Verum menyandang tepat satu dari tujuh status kanonis
CVE, ditampilkan sebagai glif yang ringkas. Glif-glif ini digunakan di seluruh
laporan audit, dalam primitif ATS-V [`Lifecycle`](../primitives/lifecycle.md),
serta dalam diagnostik yang dipancarkan oleh kompilator,
linter, dan LSP.

Ketujuh simbol ini mencakup *setiap* sel produktif pada
[tabel kebenaran CVE](./seven-configurations.md). Konfigurasi yang tidak
ditampilkan pada tabel bukannya dihilangkan — melainkan bersifat transisional
atau tidak terjangkau dalam praktik (klaim yang "dapat diverifikasi tetapi tidak
konstruktif" tidaklah stabil).

## 1. Sekilas taksonomi {#1-the-taxonomy-at-a-glance}

| Glif | Nama varian | C | V | E | Ringkasan satu baris |
|---|---|---|---|---|---|
| `[T]` | Teorema (`Theorem`) | hadir | hadir | hadir | Penutupan penuh — terbukti, dapat dieksekusi, klaim terkuat. |
| `[D]` | Definisi (`Definition`) | hadir | trivial | hadir | Batas ditetapkan melalui ketetapan; tidak ada yang perlu dibuktikan. |
| `[C]` | Kondisional (`Conditional`) | kond. | kond. | kond. | Terbukti di bawah hipotesis yang dicantumkan. |
| `[P]` | Postulat (`Postulate`) | hadir | eksternal | hadir | Diterima melalui kutipan eksternal. |
| `[H]` | Hipotesis (`Hypothesis`) | parsial | absen | absen | Spekulatif, disertai rencana pematangan. |
| `[I]` | Interpretasi (`Interpretation`) | absen | absen | absen | Deskriptif saja; status transisional. |
| `[✗]` | Ditarik kembali (`Retracted`) | n/a | n/a | n/a | Ditarik kembali; catatan dipertahankan sebagai contoh negatif. |

Status lawas terpisah — `Obsolete` (dirender sebagai `"O"` oleh
`lifecycle_cve_glyph`) — dipertahankan untuk arti "dinyatakan usang, dijadwalkan
untuk penghapusan". Status ini *lebih longgar* daripada `[✗]` Ditarik kembali:
artefak tersebut masih berfungsi tetapi diharapkan untuk diganti. Kode baru
sebaiknya memilih `[✗]` untuk penarikan yang disengaja.

### 1.1. Tiga makna E (keterlaksanaan) {#three-senses-of-e}

Sumbu CVE-E mendisambiguasi tiga makna operasional yang berbeda dari
"dapat dieksekusi" — lihat [three-axes §3.0](./three-axes.md#three-senses)
untuk disambiguasi kanonisnya:

| Makna | Arti | Kanonis untuk E? |
|---|---|---|
| **Kesiapan struktural** | Artefak memiliki representasi kerja yang dapat diterapkan di lingkungan yang sesuai | Ya — INILAH sumbu E |
| **Eksekusi saat ini** | Artefak sedang berjalan di produksi pada saat ini | Lebih kuat — mencirikan kematangan L0, BUKAN sumbu E |
| **Kronik pasca-fakta** | Riwayat terakumulasi dari eksekusi masa lalu | Bahan untuk kronik antifragilitas §15, BUKAN sumbu E |

Enum `ExecutabilitySense` di sisi Verum
(`core.architecture.types.ExecutabilitySense`) memaparkan ketiganya;
pin kesahihan `executability_sense_canonical_unique`
(`core/architecture/types.vr`) menegakkan bahwa tepat satu nilai
(`StructuralReadiness`) menjangkarkan CVE-E. Mencampuradukkan makna-makna ini
adalah tabrakan register dan menghasilkan cacat kronik audit diam-diam
(audit membaca "dapat dieksekusi" padahal artefak tidak dapat diterapkan,
atau sebaliknya).

Taksonomi tujuh simbol memperlakukan E dalam **makna kesiapan
struktural**: sebuah `[T]` Teorema mensyaratkan artefak untuk siap diterapkan,
bukan sekadar "berjalan hari ini" atau "pernah berjalan kemarin".

## 2. Poset Lifecycle {#2-the-lifecycle-poset}

Ketujuh simbol (ditambah varian lawas `Plan` dan `Obsolete`) membentuk suatu
urutan parsial (*partial order*) berdasarkan `rank`. Antipola
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
menggunakan urutan ini untuk menolak kutipan yang mengarah dari suatu
artefak berperingkat tinggi ke artefak kutipan berperingkat lebih rendah secara ketat.

```text
  rank 6  [T] Theorem ─────────────────────────────────────┐
                                                            │
  rank 5  [D] Definition ── [C] Conditional ── (peers)     │
                                                            │
  rank 4  [P] Postulate                                    │
                                                            │
  rank 3  Plan (ATS-V legacy — committed but not built)    │
                                                            │
  rank 2  [H] Hypothesis                                   │
                                                            │
  rank 1  [I] Interpretation                               │
                                                            │
  rank 0  [✗] Retracted ── [O] Obsolete ── (peers)         │
                                                            │
   ↑ a high-rank artefact MAY cite a high-rank artefact ───┘
   ↓ a high-rank artefact MUST NOT cite a low-rank artefact
```

Poset ini bukanlah urutan total — `[D]` dan `[C]` setara
(peringkat 5), dan `[✗]` serta `[O]` setara (peringkat 0). Poset ini
dipertahankan melintasi impor, `mount`, dan sisi `composes_with`. Sebuah
cog `[T]` yang mengutip cog `[H]` menghasilkan diagnostik waktu kompilasi
`LifecycleRegression` berisi nama cog pengutip, nama cog
yang dikutip, dan selisih peringkatnya.

## 3. Spesifikasi glif demi glif {#3-glyph-by-glyph-specification}

### 3.1 `[T]` Teorema — penutupan CVE penuh {#3-1-t-theorem-full-cve-closure}

**Varian:** `Lifecycle.Theorem(since)`

**CVE:** C ∧ V ∧ E — ketiga sumbu bernilai positif.

**Konstruktor:** eksplisit, dapat dikomputasi, kelas satu.
**Pemeriksaan:** algoritmik, terbatas, dapat diperiksa oleh kernel.
**Dapat dieksekusi:** terekstrak menjadi kode yang dapat dijalankan tanpa
sandaran verifikasi waktu jalan.

**Kapan digunakan:** artefak telah dibuktikan sepenuhnya, buktinya
diperiksa ulang oleh kernel tepercaya, dan perilaku waktu jalannya
sesuai dengan spesifikasi. Klaim terkuat yang dapat dibuat Verum.
Cog `Theorem` *boleh* dikutip dari siklus hidup mana pun, boleh
diekstrak ke target mana pun, dan merupakan satu-satunya siklus hidup yang layak
untuk pelabelan "kritis-keselamatan".

**Contoh terperinci:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.crypto.aead.encrypt",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum test",
)
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Maybe.Some(plaintext))
{ … }
```

Dekorasi `@verify(certified)` melepaskan prakondisi/pascakondisi
dengan mesin verifikasi tervalidasi silang, mengekspor
sertifikat bukti, dan memeriksanya ulang melalui kernel. Anotasi
`Lifecycle.Theorem("v1.0")` (bersama dengan bidang wajib
penutupan-CVE menurut AT-2 / `AP-010`) mengunci fakta ini
pada lapisan arsitektural.

### 3.2 `[D]` Definisi — batas melalui ketetapan {#3-2-d-definition-boundary-by-fiat}

**Varian:** `Lifecycle.Definition`

**CVE:** C ∧ trivial ∧ E — konstruktor hadir, pemeriksaan trivial
(definisi tidak memiliki konten untuk diverifikasi), dapat dieksekusi dalam
arti trivial (definisi tereduksi menjadi dirinya sendiri).

**Kapan digunakan:** artefak menetapkan sebuah *batas* — suatu deklarasi
tipe, entri ontologi kapabilitas, atau konstanta fondasional.
Tidak ada teorema untuk dibuktikan; definisi itu *sendiri* adalah kontennya.

**Contoh terperinci:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl` mendefinisikan apa artinya menjadi sebuah URL basis data di dalam
basis kode ini. Tidak ada teorema yang perlu dibuktikan mengenai definisi itu
sendiri; kode hilir yang menghasilkan `DatabaseUrl` harus memenuhi
tipe penyempurnaan tersebut, namun status CVE definisi tersebut adalah `[D]`.

### 3.3 `[C]` Kondisional — terbukti di bawah hipotesis {#3-3-c-conditional-proven-under-hypotheses}

**Varian:** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE:** C ∧ V ∧ E — *relatif terhadap kondisi yang dicantumkan*.
Di luar kondisi tersebut, artefak tidak terdefinisi; di dalamnya, ia
terbaca sebagai `[T]` Teorema.

**Kapan digunakan:** pembuktian bertumpu pada asumsi yang tidak
dilepaskan sendiri oleh artefak — umumnya pembatasan kapabilitas,
invarian lingkungan, atau klaim kesahihan eksternal. Kondisi-kondisi tersebut
dicantumkan secara verbatim sehingga auditor hilir dapat memverifikasinya
di lokasi pemanggilan.

**Contoh terperinci:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Result.Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

Kebenaran fungsi ini bergantung secara kondisional pada `fs.realpath` yang
mengembalikan jalur kanonis — properti yang menjadi kewajiban OS di sekelilingnya
terhadap program. Auditor memverifikasi kondisi-kondisi tersebut secara eksternal;
artefak itu sendiri berstatus `[C]`.

### 3.4 `[P]` Postulat — diterima melalui kutipan {#3-4-p-postulate-accepted-via-citation}

**Varian:** `Lifecycle.Postulate(citation: Text)`

**CVE:** C ∧ eksternal ∧ E — konstruktor hadir, pemeriksaan
didelegasikan ke basis tepercaya eksternal, dapat dieksekusi.

**Kapan digunakan:** artefak diterima *tanpa* pembuktian internal,
berdasarkan kekuatan kutipan eksternal: makalah berpenelaahan sejawat,
korpus bukti terpublikasi, atau aksioma pelepasan kernel. Kutipan tersebut
bersifat wajib dan dapat dibaca mesin.

**Contoh terperinci:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Universe-Ascent"
    ),
)
module my_app.universe.bridge;

@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
public axiom k_universe_ascent_admitted() -> Bool;
```

Cog mendeklarasikan bahwa kontennya bertumpu pada aturan kernel
`K-Universe-Ascent`, yang diterima oleh basis tepercaya.
Perhatikan bahwa `@framework(...)` melekat pada deklarasi `axiom` / `theorem` /
`lemma` / `corollary` di dalam modul (bukan pada
header `module` itu sendiri) sehingga `verum audit --framework-axioms` mencacah
setiap butir yang dikutip.

### 3.5 `[H]` Hipotesis — spekulatif dengan rencana {#3-5-h-hypothesis-speculative-with-a-plan}

**Varian:** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE:** C-parsial ∧ V-absen ∧ E-absen — perumusan dapat
saja hadir, tetapi tanpa pemeriksaan dan tanpa bentuk yang dapat dieksekusi.

**Kapan digunakan:** artefak merupakan *taruhan* yang dibuat tim —
sudah dirumuskan, diberi tingkat keyakinan (`Low` / `Medium` / `High`), tetapi
belum dibuktikan maupun diimplementasikan. Sebuah artefak `[H]` dipasangkan dengan
rencana pematangan; dalam katalog kernel, hipotesis tanpa rencana
memicu [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(Pada lintasan pengurai/kompilator saat ini, `@plan(...)` belum dihubungkan ke
`DiagnosticContext.has_plan_attribute`, sehingga `AP-034` saat ini terpicu pada
setiap cog `Lifecycle.Hypothesis`; `parse_lifecycle` juga menormalisasi
`Hypothesis(...)` menjadi `ConfidenceLevel.Medium`, `Conditional(...)` menjadi daftar
kondisi kosong, dan `Retracted(...)` menjadi `replacement: Maybe.None`.)

**Contoh terperinci:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

Cog tersebut sedang dalam desain aktif. Kode produksi TIDAK BOLEH mengutipnya:
mengutip `[H]` (peringkat 2) dari `[T]` Teorema (peringkat 6) atau cog
berperingkat lebih tinggi mana pun memicu `AP-009 LifecycleRegression` (dan
rantai multi-loncatan memicu `AP-024 TransitiveLifecycleRegression`).

### 3.6 `[I]` Interpretasi — deskriptif saja {#3-6-i-interpretation-descriptive-only}

**Varian:** `Lifecycle.Interpretation(reason: Text)`

**CVE:** C-absen ∧ V-absen ∧ E-absen — tidak satu pun dari ketiga sumbu
yang hadir. Artefak eksis *hanya* sebagai prosa deskriptif.

**Kapan digunakan:** *transisional* — artefak telah dituliskan
tetapi belum diartikulasikan ulang ke dalam salah satu status yang lebih tinggi.
Korpus yang matang HARUS memiliki nol entri `[I]`.
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
menandai setiap anotasi `[I]` pada cog yang dideklarasikan dalam mode `strict: true`
atau di dalam korpus matang; diagnostik tersebut memaksa penulis
untuk meningkatkan statusnya (`[H]` dengan rencana, `[C]` dengan kondisi, atau
lebih tinggi) ataupun menghapus anotasinya.

**Mengapa ia ada sama sekali:** selama eksplorasi arsitektural awal,
beberapa artefak dituliskan sebelum perangkat C/V/E mana pun
direalisasikan. Menamai statusnya `[I]` alih-alih
"todo" memaksa tim untuk mematangkannya secara eksplisit atau menariknya
kembali secara eksplisit — tidak ada jalur diam-diam dari `[I]` menuju "dalam
produksi".

### 3.7 `[✗]` Ditarik kembali — ditarik {#37-retracted--withdrawn}

**Varian:** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE:** tidak berlaku — artefak telah ditarik kembali.

**Kapan digunakan:** artefak yang dideklarasikan sebelumnya telah
dibantah, dinyatakan usang, atau digantikan. Catatannya dipertahankan sebagai
*contoh negatif* di dalam kronik audit, namun tidak ada cog aktif yang boleh
mengutip `[✗]`.

Anotasi `[✗]` HARUS membawa:

1. Sebuah `reason` — mengapa ia ditarik kembali? (dibantah, digantikan, cakupan
   dihapus, dll.)
2. Sebuah `replacement` opsional — nama kanonis dari artefak yang
   menggantikannya, jika ada.

Mengutip cog `[✗]` dari siklus hidup aktif menghasilkan
kesalahan waktu kompilasi
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

## 4. Varian lawas `Plan` dan `Obsolete` {#4-the-legacy-plan-and-obsolete-variants}

Dua varian `Lifecycle` lainnya ada demi kompatibilitas mundur:

- **`Plan(target_completion: Text)`** — varian lawas ATS-V
  untuk "berkomitmen tetapi belum diimplementasikan". Berbeda dari
  `[P]` Postulat; `lifecycle_cve_glyph` mengembalikan literal
  `"Plan"` (di luar alfabet tujuh simbol). Kode baru SEBAIKNYA
  memilih `[H]` Hipotesis (disertai rencana pematangan; perhatikan
  `@plan(...)` belum dihubungkan ke `has_plan_attribute`), atau `[D]`
  Definisi dengan implementasi rangka (*stub*).
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** —
  varian lawas untuk "dinyatakan usang, dijadwalkan untuk penghapusan"
  (dirender `"O"` oleh `lifecycle_cve_glyph`; bidang kernel
  `deprecation_reason`). Berbeda dari `[✗]` Ditarik kembali: artefak
  masih berfungsi tetapi diharapkan untuk diganti.
  Artefak historis tetap mempertahankan varian ini; pengusangan baru
  sebaiknya memilih `[✗]`.

Ketujuh glif kanonis merupakan taksonomi *utama*; varian-varian lawas
ada untuk keperluan migrasi.

## 5. Perenderan glif di berbagai permukaan {#5-glyph-rendering-across-surfaces}

| Permukaan | Perenderan `[T]` Teorema |
|---|---|
| Kode sumber (Verum) | `Lifecycle.Theorem("v1.0")` |
| Pesan diagnostik | `[T]` |
| Kernel `verum_kernel::arch::Lifecycle::meta()` | `tag = "theorem"`, `cve_glyph = "T"`, `rank = 6` |
| JSON korpus audit (`--arch-corpus`) | `"lifecycle_tag": "theorem"` |
| Hover LSP (`verum_lsp/src/hover.rs`) | Belum dirender (hover LSP saat ini menampilkan tipe/dokumen butir, bukan glif `@arch_module` / `Lifecycle`) |

`verum export` hanya mendukung `typed-ir` dan `owl2-fs` serta menolak
ekspor teorema pembantu pembuktian eksternal (`coq`, `lean`, `agda`,
`dedukti`, `metamath`) secara gagal-aman (*fail-closed*) dengan kode
keluar `106` (hanya katalog skema aturan kernel abstrak yang dipancarkan
secara terpisah oleh `verum audit --kernel-soundness`).

Perenderan ini stabil lintas versi. Token glif kanonisnya
adalah `"T"`, `"D"`, `"C"`, `"P"`, `"H"`, `"I"`, `"✗"` (Unicode
ballot X, U+2717), ditambah `"O"` untuk `Obsolete` lawas dan `"Plan"`
untuk `Plan` lawas.

## 6. Akses terprogram ke glif CVE milik cog {#6-programmatic-access-to-a-cog-s-cve-glyph}

Pada **sisi kernel Rust**, `verum_kernel::arch::Lifecycle`
memaparkan `.cve_glyph() -> &'static str`, `.tag() -> &'static str`,
dan `.rank() -> u8` (semuanya proyeksi tipis atas
`verum_kernel::arch::Lifecycle::meta()`).

Pada **sisi stdlib Verum**, `core.architecture.types` memaparkan
fungsi data murni yang bersesuaian `lifecycle_cve_glyph`,
`lifecycle_tag`, dan `lifecycle_rank` atas `ModuleShape.lifecycle`:

```verum
mount core.architecture.types.{lifecycle_cve_glyph, lifecycle_tag};

let lifecycle = shape.lifecycle;
print(f"status: {lifecycle_cve_glyph(lifecycle)} ({lifecycle_tag(lifecycle)})");
// status: T (theorem)
```

Perkakas dan konsumen sisi-Verum sebaiknya memanggil pengakses kanonis
ini alih-alih menurunkan ulang glif dari nama varian. Untuk
deklarasi tipe `Lifecycle` lengkap beserta daftar pembantunya, lihat
[`core.architecture.types.Lifecycle`](../primitives/lifecycle.md).

## 7. Rujukan silang {#7-cross-references}

Penanda relasi mengikuti konvensi yang diperkenalkan pada
[three-axes §5](./three-axes.md#5-cross-references):

- *frame:* [Tiga sumbu](./three-axes.md) — sumbu C/V/E ortogonal
  yang konfigurasinya menghasilkan ketujuh glif ini.
- *frame:* [Tujuh konfigurasi](./seven-configurations.md) —
  semantik tabel kebenaran yang mendasari setiap glif.
- *refinement:* [Tujuh lapisan](./seven-layers.md) — penerapan
  berlapis dari kerangka CVE pada objek / bukti / metode
  / fondasi / bentuk / komunikasi / kerangka.
- *refinement:* [Higienitas artikulasi](./articulation-hygiene.md)
  — larangan register CVE-L6 pada penerapan diri.
- *operationalisation:* [primitives/lifecycle](../primitives/lifecycle.md)
  — primitif `Lifecycle` ATS-V yang membawa glif-glif ini.
- *operationalisation:* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
  dan [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
  — antipola yang mengonsumsi pengurutan siklus hidup.
