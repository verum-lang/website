---
sidebar_position: 3
title: "Ontologi batas / siklus hidup / kapabilitas + higienitas artikulasi CVE (AP-011..AP-026 + AP-033..AP-040)"
description: "Anti-pola ontologi batas, siklus hidup, dan kapabilitas (AP-011..AP-026) ditambah pita higienitas artikulasi CVE (AP-033..AP-040): admisibilitas stratum, invarian batas, deklarasi pesan, autentikasi, determinisme, ragam kapabilitas, transitivitas siklus hidup, pergeseran deklarasi, keselarasan fondasi, dan disiplin artikulasi CVE."
slug: "/id/docs/architecture-types/anti-patterns/articulation"
locale: "id"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# Ontologi batas / siklus hidup / kapabilitas + higienitas artikulasi CVE (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Halaman ini mencakup **24 anti-pola** yang diambil dari dua pita:

- **AP-011..AP-026 (16 pola)** — ontologi batas, siklus hidup, dan kapabilitas.
  Pola-pola ini mencakup **ontologi kapabilitas** (ragam linear / afina /
  relevan / tak terbatas), **disiplin batas** (deklarasi pesan, autentikasi,
  invarian), dan **transitivitas siklus hidup / fondasi** (rantai kutipan
  transitif, pergeseran deklarasi vs tubuh, keselarasan konten-fondasi).
- **AP-033..AP-040 (8 pola)** — higienitas artikulasi CVE. Pola-pola ini
  mencakup cara cog *mengartikulasikan* pemenuhan Constructive / Verifiable /
  Executable-nya: penggunaan kutipan yang ditarik kembali, hipotesis tanpa
  rencana pematangan, interpretasi dalam korpus matang, peniruan pengamat,
  audit tanpa batas, substrat implisit, perluasan berlebihan penjangkaran, dan
  swareferensi tanpa saksi operator eksplisit.

Pola pada halaman ini terpicu baik saat **arch-check** (predikat per-cog atas
`Shape` dan [`DiagnosticContext`](../../reference/glossary)) maupun saat
**post-arch** (predikat transitif yang menelusuri graf cog).

Setiap entri memparafrasekan predikat yang ditegakkan dalam
`crates/verum_kernel/src/arch_anti_pattern.rs`. Untuk indeks katalog lengkap
46 pola lihat [Ikhtisar anti-pola](./overview.md) dan
[Indeks katalog](./coherence.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** ontology

**Predikat.** `Shape.stratum ≠ MsfsStratum.LAbs`. Cog yang mendeklarasikan
`stratum: MsfsStratum.LAbs` melanggar AFN-T α (Teorema MSFS 5.1): stratum
fondasi absolut kosong secara seragam melalui konstruksi.

**Mengapa hal ini penting.** `LAbs` adalah penanda "di luar hierarki" milik
hierarki MSFS; cog yang *mengklaim* keanggotaan dalam `LAbs` menegaskan sesuatu
yang disanggah oleh AFN-T α. Pemeriksaan ini melindungi
[menara refleksi](../../verification/reflection-tower) dari korupsi stratum
diam-diam.

**Remediasi.** Ubah stratum menjadi salah satu dari
`{LFnd, LCls, LClsTop}` sesuai posisi aktual cog dalam ruang moduli.

---

## AP-012 — InvariantViolation {#ap-012}

**Tingkat keparahan:** galat · **Fase:** post-arch · **Pita:** ontology

**Predikat.** `forall (boundary, invariant, holds) ∈
DiagnosticContext.boundary_invariant_status. holds == true`. Setiap
`BoundaryInvariant` yang dideklarasikan (`AllOrNothing`,
`DeterministicSerialisation`, `AuthenticatedFirst`,
`BackpressureHonoured`, `CustomInvariant(Text)`) dalam `preserves` harus
dipertahankan oleh implementasi cog.

**Mengapa hal ini penting.** Invarian batas adalah kontrak yang disematkan
oleh kedua sisi. Batas yang *mendeklarasikan* `AllOrNothing` tetapi menerima
lalu lintas keadaan parsial memiliki semantik transaksional yang tidak sahih —
konsumen hilir bergantung pada dipatuhinya kontrak tersebut.

**Remediasi.** Hapus invarian dari `preserves` (akui kontrak yang lebih
longgar), atau atur ulang tubuh agar mematuhinya (misalnya dengan membungkus
pembaruan keadaan dalam koordinator atau commit dua fase).

---

## AP-013 — DanglingMessageType {#ap-013}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** ontology

**Predikat.** `DiagnosticContext.dangling_message_types.is_empty()`.
Setiap tipe pesan lintas-modul yang dikirim atau diterima oleh tubuh cog harus
dideklarasikan dalam daftar `messages_in` atau `messages_out` batas tersebut.

**Mengapa hal ini penting.** Lalu lintas lintas-modul yang tidak dideklarasikan
menyebabkan pergeseran skema diam-diam: konsumen tidak dapat memvalidasi apa
yang melintasi tepi, dan auditor tidak dapat memverifikasi kompatibilitas
antara pengirim dan penerima.

**Remediasi.** Tambahkan setiap tipe yang melintas ke daftar `messages_in` /
`messages_out` batas sebagai `MessageType` yang dideklarasikan (misalnya
`MessageType.TypedMessage(name, schema_hash)` di `core.architecture.types`)
yang dipasangkan dengan `WireEncoding` bertipe (`VerumNative`,
`ProtoBuf(Text)`, `JsonEncoding(Text)`, atau `MsgPack`; hindari `RawBytes`
tanpa pembenaran).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** ontology

**Predikat.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒
BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants` (diperiksa melalui
`DiagnosticContext.network_boundaries_without_auth`). Setiap batas jaringan
harus mendeklarasikan `BoundaryInvariant.AuthenticatedFirst`.

**Mengapa hal ini penting.** Lalu lintas jaringan tanpa autentikasi-terlebih-dahulu
mengizinkan perintah tak terautentikasi melintasi batas kepercayaan. Pemeriksaan
ini menjadikan autentikasi mitra sebelum pemrosesan payload sebagai syarat
arsitektural yang eksplisit.

**Remediasi.** Tambahkan `BoundaryInvariant.AuthenticatedFirst` ke daftar
`invariants` batas dan hubungkan mekanisme autentikasi yang sesuai (mTLS,
sertifikat klien TLS, token pembawa OAuth2, atau identitas SPIFFE).

---

## AP-015 — DeterministicViolation {#ap-015}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** ontology

**Predikat.** `DiagnosticContext.deterministic_violations.is_empty()`.
Setiap fungsi yang dianotasi dengan `@deterministic` tidak boleh memanggil
primitif non-deterministik (waktu sistem, pembangkitan angka acak, mtime
sistem berkas, atau pengurutan jaringan).

**Mengapa hal ini penting.** Fungsi `@deterministic` menopang verifikasi
pemutaran ulang dan pengujian simulasi deterministik (DST): keluarannya harus
berupa fungsi murni dari masukan dan benihnya di berbagai eksekusi, host, dan
domain jam.

**Remediasi.** Hapus `@deterministic`, atau suntikkan dependensi
non-deterministik secara eksplisit sebagai
[konteks](../../language/context-system) (`using [Clock, Rng]`) atau
parameter serta sediakan implementasi deterministik dalam pengujian.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** ontology

**Predikat.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1` (diperiksa melalui
`DiagnosticContext.linear_capability_duplications`). Kapabilitas linear
(`@quantity(1)`) boleh dikonsumsi paling banyak satu kali per pengikatan.

**Mengapa hal ini penting.** Linearitas adalah multiplisitas-1; menggunakan
kapabilitas linear dua kali setara dengan memalsukan kapabilitas baru dan
melanggar disiplin logika substruktural yang menopang akuntansi sumber daya
ATS-V.

**Remediasi.** Konsumsi kapabilitas satu kali, promosikan pengikatan dari
`@quantity(1)` menjadi `@quantity(omega)` bila duplikasi dapat diterima, atau
gunakan kombinator pemisah eksplisit jika sumber daya mendukung pemartisian.

---

## AP-017 — OrphanCapability {#ap-017}

**Tingkat keparahan:** peringatan · **Fase:** arch-check · **Pita:** ontology

**Predikat.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))` (diperiksa melalui
`DiagnosticContext.relevant_capability_orphans`). Kapabilitas relevan yang
dideklarasikan dalam `requires` harus dijalankan setidaknya satu kali di dalam
tubuh cog.

**Mengapa hal ini penting.** Kapabilitas relevan membawa kontrak
setidaknya-sekali. Kapabilitas relevan yang tidak digunakan menandakan kode
mati atau deklarasi `requires` usang yang melebih-lebihkan kebutuhan aktual cog.

**Remediasi.** Hapus kapabilitas yatim dari `requires` atau tambahkan situs
konsumsi yang hilang di dalam tubuh.

---

## AP-018 — MissingHandoff {#ap-018}

**Tingkat keparahan:** galat · **Fase:** post-arch · **Pita:** ontology

**Predikat.** Untuk setiap komposisi `A ⊗ B`, `B.requires ⊆ A.exposes`
(diperiksa melalui `DiagnosticContext.composition_handoff_gaps`). Setiap
kapabilitas yang disyaratkan oleh cog mitra dalam `composes_with` harus
diekspos dalam serah terima.

**Mengapa hal ini penting.** Komposisi `A ⊗ B` tidak dapat diperiksa tipenya
ketika mitra mensyaratkan kapabilitas yang tidak diekspos oleh cog pengirim;
serah terima yang tidak tercatat menyembunyikan aliran kapabilitas dari
auditor.

**Remediasi.** Tambahkan kapabilitas yang hilang ke `exposes`, atau hapus
mitra dari `composes_with` dan rutekan melalui cog perantara yang menyediakan
serah terima tersebut.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Tingkat keparahan:** galat · **Fase:** post-arch · **Pita:** ontology

**Predikat.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)` (diperiksa melalui `DiagnosticContext.foundation_downgrades`).
Rantai bukti — langsung maupun transitif — tidak boleh menurunkan fondasi
secara diam-diam di antara langkah tanpa jembatan-funktor eksplisit.

**Mengapa hal ini penting.** Berkomposisi dengan mitra yang fondasinya lebih
lemah secara ketat akan menurunkan peringkat bukti penahan beban secara
diam-diam. Dalam kasus transitif, rantai multi-lompatan seperti
`Cubical → HoTT → ZFC` dapat tampak masuk akal secara lokal padahal tetap
menjatuhkan fondasi secara ujung-ke-ujung.

**Implementasi.** Pemeriksaan berjalan baik pada permukaan tepi satu-lompatan
langsung maupun lapisan transitif yang ditopang oleh
`verum_kernel::arch_transitive::for_each_transitive_peer`. Pelanggaran tidak
langsung muncul pada `PhaseInputs.foundation_downgrades` dengan `depth ≥ 2`;
pemeriksa AP-019 mengonsumsi kedua sumber tersebut. Lihat
[Protokol audit → Lapisan resolusi-mitra transitif](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Remediasi.** Tambahkan jembatan-funktor yang dikutip melalui
`@framework(bridge_corpus, ...)` atau `@arch_corpus(foundation_bridges: [...])`,
atau selaraskan rantai bukti ke fondasi yang kompatibel di seluruh bagiannya.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** ontology

**Predikat.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)` (diperiksa melalui
`DiagnosticContext.time_bound_leaks`). `Capability.TimeBound` tidak boleh
digunakan melewati TTL yang dideklarasikan.

**Mengapa hal ini penting.** Menggunakan kapabilitas terikat-waktu melewati
masa berlakunya adalah padanan masa-pakai-kapabilitas dari use-after-free:
penerbit berasumsi hak tersebut akan kedaluwarsa sebelum situs pemanggilan
dieksekusi.

**Remediasi.** Perketat cakupan penerbitan atau sesuaikan TTL agar mencakup
jendela penggunaan, atau faktorkan operasi yang terlambat ke dalam cog terpisah
yang memperoleh kapabilitas terikat-waktu baru.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Tingkat keparahan:** peringatan · **Fase:** arch-check · **Pita:** ontology

**Predikat.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))` (diperiksa melalui
`DiagnosticContext.persistence_mismatches`). Deklarasi `Capability.Persist`
harus berkorespondensi dengan operasi yang memiliki semantik tahan lama.

**Mengapa hal ini penting.** Mendeklarasikan `Capability.Persist(PersistenceMedium.Disk(path))`
(atau `capability_persist_disk(path)`) untuk penulisan penyangga dalam memori
melebih-lebihkan jaminan ketahanan: kronik audit mencatat persistensi tahan
lama meskipun keadaan menguap saat proses keluar.

**Remediasi.** Tambahkan penghalang ketahanan (fsync, commit basis data, atau
penambahan log tahan lama) pada operasi, atau ganti `Persist` dengan
kapabilitas tidak tahan lama seperti `Write`.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Tingkat keparahan:** galat · **Fase:** post-arch · **Pita:** ontology

**Predikat.** `DiagnosticContext.capability_laundering_chain_length < 2`.
Rantai eskalasi hak istimewa multi-lompatan (seperti
`Escalate → Persist → Network`) melalui cog perantara tanpa pembenaran
eksplisit per lompatan ditolak.

**Mengapa hal ini penting.** Pencucian kapabilitas adalah analog arsitektural
dari eskalasi hak istimewa multi-lompatan: hak istimewa efektif yang
dijalankan di akhir rantai melampaui apa yang dibenarkan secara eksplisit
oleh satu deklarasi mana pun.

**Remediasi.** Jadikan setiap lompatan peningkat hak istimewa eksplisit
dalam daftar `composes_with` / `exposes` cog pengirim dan daftar `requires`
cog penerima, atau ciutkan rantai menjadi satu situs eskalasi yang dapat
ditinjau.

---

## AP-023 — FoundationForgery {#ap-023}

**Tingkat keparahan:** galat · **Fase:** post-arch · **Pita:** ontology

**Predikat.** `DiagnosticContext.foundation_forgeries.is_empty()` —
`Shape.foundation` harus cocok dengan korpus aksioma yang dikutip oleh
deklarasi `@framework(...)` di dalam cog.

**Mengapa hal ini penting.** Cog yang mendeklarasikan
`foundation: Foundation.Hott` sambil mengutip aksioma yang mensyaratkan ZFC
mengimpor asumsi dari semesta meta-teoretis yang keliru, sehingga korpus
bukti lokal menjadi tidak konsisten.

**Remediasi.** Selaraskan korpus yang dikutip dengan fondasi yang
dideklarasikan, ubah `Shape.foundation` agar cocok dengan korpus yang dikutip,
atau sisipkan jembatan fondasi eksplisit.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Tingkat keparahan:** galat · **Fase:** post-arch · **Pita:** ontology

**Predikat.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`. Cog tidak boleh secara transitif
mengutip artefak berperingkat siklus hidup lebih rendah secara ketat
(pelanggaran terpicu kapan pun ada cog terminal yang dapat dijangkau memenuhi
`lc.rank() < self_rank`). Hal ini mengangkat
[AP-009 LifecycleRegression](./classical.md#ap-009) ke rantai multi-lompatan.

**Mengapa hal ini penting.** Teorema `[T]` yang mengutip kondisional `[C]`
yang pada gilirannya mengutip hipotesis `[H]` atau interpretasi `[I]` tetap
bertumpu pada fondasi yang belum terbukti, meskipun kutipan langsungnya tampak
tidak berbahaya.

**Implementasi.** Diperiksa melalui
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`,
penelusur depth-first atas `Session.arch_shape_registry` dengan pencegahan
siklus dan `MAX_TRANSITIVE_DEPTH = 32`. Regresi kedalaman-1 ditangkap oleh
AP-009; rantai multi-lompatan (`depth ≥ 2`) muncul dalam
`PhaseInputs.transitive_lifecycle_regressions` dengan jalur cog perantara
dipertahankan.

**Remediasi.** Matangkan setiap tautan dalam rantai hingga setidaknya menyamai
peringkat artefak pengutip, atau tarik kembali / turunkan peringkat dependensi
pengutip.

---

## AP-025 — DeclarationDrift {#ap-025}

**Tingkat keparahan:** peringatan (galat untuk entri `consumes` AT-5 yang cacat bentuk) · **Fase:** arch-check · **Pita:** ontology

**Predikat.** `Shape == infer_shape(body(cog))` (diperiksa melalui
`DiagnosticContext.declaration_drift`), dan setiap entri dalam `Shape.consumes`
harus cocok dengan `<resource>/<positive_int> <unit>` dengan
`unit ∈ {bytes, ops, ms, ns}` (diperiksa oleh `check_consumes_format_v`, yang
mengeluarkan `AP-025` pada tingkat keparahan `Error`).

**Mengapa hal ini penting.** Pergeseran deklarasi berarti sidik jari
`@arch_module(...)` tidak sependapat dengan apa yang sebenarnya dilakukan
tubuh — baik menghilangkan kapabilitas yang digunakan (permukaan tersembunyi)
maupun mengklaim yang tidak digunakan (jejak usang). String `consumes` bentuk
bebas juga merusak akuntansi sumber daya hilir.

**Remediasi.** Perbarui `@arch_module(...)` agar cocok dengan bentuk yang
disimpulkan (atau sesuaikan tubuh agar cocok dengan deklarasi), dan tulis ulang
setiap entri `consumes` ke bentuk kanonik (misalnya `"randomness/16384 bytes"`
atau `"compute/1000000 ops"`).

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** ontology

**Predikat.** `forall (construct, f) ∈
DiagnosticContext.foreign_foundation_constructs.
f.directly_subsumed_by(&Shape.foundation)`. Setiap konstruk khusus-fondasi
yang digunakan di dalam tubuh harus termasuk dalam fondasi yang dideklarasikan
cog atau fondasi yang disubsumsi langsung olehnya (identitas, `Mltt → Cic`,
`Hott → Cubical`).

**Mengapa hal ini penting.** Sementara AP-023 memeriksa pemalsuan fondasi
pada tingkat deklarasi-ke-korpus, AP-026 menangkap konstruk fondasi-asing di
dalam tubuh itu sendiri (seperti eliminator khusus-CIC di dalam cog yang
dideklarasikan sebagai HoTT tanpa jembatan).

**Remediasi.** Sisipkan jembatan fondasi untuk konstruk tersebut, ubah
`Shape.foundation` menjadi fondasi yang mensubsumsinya, atau tulis ulang tubuh
menggunakan konstruk asli fondasi yang dideklarasikan.

---

## Pita higienitas artikulasi CVE (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

Pita higienitas artikulasi CVE mengoperasionalkan konsep penahan beban dari
[arsitektur-CVE](../cve/overview.md):
[tiga makna sumbu E](../cve/three-axes.md#three-senses),
[disiplin artikulasi tujuh-simbol](../cve/seven-symbols.md),
[pengungkapan substrat kognitif](../cve/overview.md#substrate-disclosure),
[batas penjangkaran formal](../cve/overview.md#anchoring-disclosure),
[penghentian audit melalui tujuan yang dideklarasikan](../cve/overview.md#purpose-disclosure),
disiplin register L6, dan aturan operator-plus-titik-tetap untuk
swareferensi. AP-040 menegakkan
[invarian revisi arsitektural **R4**](../cve/architectural-revisions.md).

Pola dalam pita ini terpicu baik saat **arch-check** (predikat per-cog yang
memeriksa `Shape.lifecycle` dan `Shape.declarations`) maupun saat **post-arch**
(pemeriksaan graf dan kronik).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Tingkat keparahan:** galat · **Fase:** post-arch · **Pita:** cve-ah

**Predikat.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒
forall (_, lc) ∈ DiagnosticContext.cited_lifecycles.
¬ matches(lc, Lifecycle.Retracted(..))`. Tidak ada cog aktif (tidak ditarik
kembali) yang boleh mengutip cog `[✗]` `Lifecycle.Retracted`.

**Mengapa hal ini penting.** Berbeda dengan
[AP-009 LifecycleRegression](./classical.md#ap-009): AP-009 terpicu pada
regresi peringkat secara umum; AP-033 terpicu secara khusus pada kutipan `[✗]`
terlepas dari peringkat pengutipnya. Bidang alasan penarikan kembali bersifat
penahan beban — kutipan diam-diam menggagalkan peran contoh-negatif dari
kronik audit sesuai
[spec cve-architecture §3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Remediasi.** Hapus kutipan tersebut, atau migrasikan ke artefak pengganti
yang dideklarasikan dalam rekaman penarikan kembali.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Tingkat keparahan:** galat pada mode ketat, peringatan jika tidak · **Fase:** arch-check · **Pita:** cve-ah

**Predikat.**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒
DiagnosticContext.has_plan_attribute`.

**Mengapa hal ini penting.** Sesuai
[spec cve-architecture §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
sebuah Hypothesis `[H]` membawa komitmen struktural terhadap jalur pematangan
yang terartikulasi. Tanpa `@plan(...)`, cog tersebut turun secara operasional
menjadi Interpretation `[I]` — pelanggar CVE yang tidak diakui.

**Remediasi.** Tambahkan `@plan(target: "...", milestones: [...])` pada cog,
atau turunkan secara eksplisit ke `Lifecycle.Interpretation("...")`.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** cve-ah

**Predikat.**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒
¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`.

**Mengapa hal ini penting.** Sesuai
[spec cve-architecture §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself),
korpus matang atau ketat harus mengandung nol entri `[I]`. Status `[I]`
menandai ketiga sumbu CVE tidak ada tanpa rencana formalisasi. Tutup setiap
`[I]` dengan membuktikannya (`[T]`/`[C]`), menurunkannya ke `[H]` dengan
`@plan(...)`, atau menghapus cog tersebut.

**Remediasi.** Terapkan salah satu dari tiga transformasi di atas alih-alih
membiarkan entri `[I]` berada di dalam korpus ketat atau matang.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Tingkat keparahan:** galat · **Fase:** post-arch · **Pita:** cve-ah

**Predikat.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`.
Setiap pemancaran bertanda-pengamat dalam kronik audit harus memiliki register
asersi yang cocok dengan peran pengamat yang dideklarasikan.

**Mengapa hal ini penting.** Sesuai
[spec cve-architecture §6.7 L6 + §16](../cve/articulation-hygiene.md),
tabrakan register di lintas peran pengamat (misalnya asersi `EndUser` yang
dilekatkan pada klaim bentuk-arsitektural dalam register `Auditor` atau
`Architect`) memperkenalkan cacat diam-diam dalam kronik audit. Berbeda
dengan [AP-029 MissedAdjoint](./mtac.md#ap-029): AP-029 terpicu pada
pemfaktoran ulang tanpa pasangan; AP-036 terpicu pada ketidakcocokan
pengamat/register dalam prosa kronik.

**Remediasi.** Persempit peran pengamat agar cocok dengan isi asersi, atau
kualifikasikan asersi untuk menentukan lapisan yang dicakupnya. Ini merupakan
kriteria peninjauan artikulasi; `verum audit --bundle` tidak menegakkan bukti
L6 universal atas properti ini.

---

## AP-037 — BoundlessAudit {#ap-037}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** cve-ah

**Predikat.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Mengapa hal ini penting.** Sesuai
[spec cve-architecture §14.6](../audit-protocol.md#purpose-termination),
audit berhenti relatif terhadap `Purpose` yang dideklarasikan. Tanpanya,
protokol tidak memiliki kriteria penghentian dan merosot menjadi pemolesan
tanpa ujung.

**Remediasi.** Tambahkan `Purpose` di dalam `@arch_module(declarations: ...)`:

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // atau TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // atau FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // atau DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** cve-ah

**Predikat.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒
Shape.declarations.substrate.is_some()`.

**Mengapa hal ini penting.** Sesuai
[spec cve-architecture §1.5](../cve/overview.md#substrate-disclosure),
mendeklarasikan substrat kognitif adalah bagian dari higienitas operasional —
CVE mengungkapkan mode analitiknya alih-alih menampilkan dirinya sebagai
perangkat universal yang netral.

**Remediasi.** Tambahkan `substrate` ke `@arch_module(declarations: ...)`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... atau HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Tingkat keparahan:** galat pada mode ketat, peringatan jika tidak · **Fase:** arch-check · **Pita:** cve-ah

**Predikat.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

Domain CHL adalah `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`;
`CustomFoundation(name, corpus)` berada **di luar** domain CHL.

**Mengapa hal ini penting.** Sesuai
[spec cve-architecture §4.5](../cve/overview.md#anchoring-disclosure),
memperluas hukum CVE melampaui penjangkaran Curry-Howard-Lawvere (teori
automata, teori kendali, protokol terdistribusi, sistem fungsional, desain
institusional) mensyaratkan deklarasi eksplisit agar artefak tidak mewarisi
semantik CHL yang tidak dipenuhinya secara diam-diam.

**Remediasi.** Sediakan `anchoring` di dalam `ShapeDeclarations` kapan pun cog
`Lifecycle.Theorem(...)` beroperasi di bawah fondasi kustom non-CHL. Karena
`verum_kernel::arch_parse::parse_foundation` saat ini hanya menerima enam
varian dasar CHL kanonis (`ZfcTwoInacc`, `Hott`, `Cubical`, `Cic`, `Mltt`,
`Eff`) dalam `@arch_module(foundation: ...)` dan menolak `CustomFoundation(...)`
dengan `ArchParseError.UnknownVariant`, fondasi kustom dikonstruksi secara
terprogram pada `ModuleShape` (atau dikutip melalui
`@framework(<corpus>, "<citation>")` bersama deklarasi atribut):

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... atau ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

Saat menggunakan `@arch_module(...)` pada modul yang korpus eksternalnya berada
di luar CHL, lampirkan `@framework(dfa_corpus, "...")` dan deklarasikan
`declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`
secara langsung pada atribut.

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Tingkat keparahan:** galat pada mode ketat, peringatan jika tidak · **Fase:** arch-check · **Pita:** cve-ah

**Predikat.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
dengan `self_path` adalah jalur modul berkualifikasi penuh milik cog
(`DiagnosticContext.self_module_path`; deteksi dilewati bila kosong).

**Mengapa hal ini penting.** Sesuai higienitas artikulasi
[spec cve-architecture §16](../cve/articulation-hygiene.md#self-reference-spec),
setiap klaim diri-X harus diartikulasikan ulang sebagai
`(operator T_X, fixed point Fix(T_X))` dengan teorema kelas titik-tetap yang
dikutip. Asersi diri-X telanjang (cog yang mengutip dirinya sendiri dalam
`composes_with` atau menargetkan jalurnya sendiri dalam suatu kapabilitas)
tidak dapat dibedakan dari konstruksi melingkar yang tidak sahih tanpa saksi
tersebut. AP-040 menegakkan
[invarian revisi arsitektural **R4**](../cve/architectural-revisions.md#7-open-invariants).

**Cakupan deteksi.** Pemeriksaan memeriksa tiga permukaan tekstual:

1. `shape.composes_with` — kutipan-diri langsung.
2. `shape.exposes` dan `shape.requires` — tag sumber daya `Read`/`Write`
   serta tag `CustomCapability` yang teks targetnya memuat `self_path`:
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
     yang dideklarasikan oleh `synarc.governance.constitution`.
   - `Capability.CustomCapability("synarc:holon/<self>")` yang dideklarasikan
     oleh cog yang jalurnya cocok dengan `<self>`.
3. Pemeriksaan ini bersifat **tingkat-string**, bukan semantik; siklus
   multi-cog ditangkap oleh [AP-003 `DependencyCycle`](./classical.md#ap-003).

**Remediasi.** Tambahkan `declarations.self_reference: Maybe.Some(...)` ke
`@arch_module(...)` menggunakan salah satu konstruktor pintar `FixpointClass`
dari `core.architecture.types` (diurai oleh
`verum_kernel::arch_parse::parse_fixpoint_class`):

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // atau fixpoint_class_tarski() / fixpoint_class_adamek()
            // atau fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` adalah rekaman `{ category: FixpointCategory,
endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` yang
konstruktor pintarnya memilih teorema yang memenuhi keberadaan (dan ketunggalan
bila berlaku) dari `Fix(T_X)`:

| Konstruktor pintar | `FixpointTheorem` | Kategori & kelas endomorfisma |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | Teorema kutipan pengguna (mensyaratkan `@framework(...)`) |

Cog operator harus memiliki siklus hidup ≥ `Conditional` dan memenuhi
kewajiban kelas titik-tetap yang dikutip.

**Contoh kasus.** Cog amendemen konstitusi tanpa saksi vs. dengan saksi:

```verum
// Memicu AP-040 pada mode ketat:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // DIRI SENDIRI
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // declarations dihilangkan
)
module synarc.governance.constitution;
```

```verum
// Diterima (konstitusi sebagai titik tetap dari operator amendemen):
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

Bentuk kedua mengartikulasikan ulang diri-X telanjang sebagai titik tetap
tunggal dari `synarc.governance.amendment_operator` di bawah teorema titik tetap
Banach. Cog operator-amendemen memenuhi batas koefisien-kontraksi; AP-040
menerima cog tersebut karena saksinya hadir.

---

## Lihat juga {#see-also}

- [Ikhtisar katalog anti-pola](./overview.md) — halaman pengindeksan dengan
  tabel 46 entri lengkap serta pita kejujuran-bukti (AP-041..AP-046).
- [Inti kapabilitas / komposisi (AP-001..AP-010)](./classical.md)
- [Anti-pola modal-temporal (AP-027..AP-032)](./mtac.md)
- [Menara refleksi](../../verification/reflection-tower) — landasan Teorema
  MSFS 5.1 untuk AP-011 (`LAbs`).
- [Model referensi tiga tingkat](../../language/memory-model) — disiplin
  substruktural terkait AP-016 `CapabilityDuplication`.
- [Ikhtisar CVE](../cve/overview.md) — primitif yang dioperasionalkan oleh
  pita CVE-AH (AP-033..AP-040).
- [Protokol audit — penghentian melalui Purpose](../audit-protocol.md#purpose-termination)
  — disiplin penghentian untuk AP-037.
- [Higienitas artikulasi — swareferensi](../cve/articulation-hygiene.md#self-reference-spec)
  — disiplin operator+titik-tetap di balik AP-040.
- [Kronik revisi arsitektural — penutupan R4](../cve/architectural-revisions.md)
  — invarian yang ditegakkan oleh AP-040.
