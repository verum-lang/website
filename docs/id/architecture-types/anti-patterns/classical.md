---
sidebar_position: 2
title: "Inti kapabilitas / komposisi (AP-001 .. AP-010)"
description: "Sepuluh anti-pola ATS-V pertama: disiplin kapabilitas, aljabar komposisi, pengurutan siklus hidup, pergeseran fondasi, pencampuran register, pelangkahan transaksi / sumber daya, kelengkapan penutupan-CVE."
slug: "/id/docs/architecture-types/anti-patterns/classical"
locale: "id"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "3b834e9daff1f655"
---

# Inti kapabilitas / komposisi (AP-001 .. AP-010) {#capability-composition-core-ap-001-ap-010}

Pita 1 mencakup sepuluh cacat arsitektural inti yang mengikuti langsung dari
delapan [primitif ATS-V](../primitives/overview.md) dan disiplin
[penutupan-CVE](../cve/overview.md). Pola dalam pita ini terpicu baik selama
**arch-check** (cog demi cog) maupun **post-arch** (resolusi mitra lintas-cog),
dan masing-masing memiliki remediasi yang terarah.

Halaman ini adalah referensi operasional: setiap entri menyatakan predikat
yang diperiksa oleh `crates/verum_kernel/src/arch_anti_pattern.rs`, mengapa
hal itu penting, keluaran diagnostik representatif, dan remediasi kanoniknya.

Untuk struktur keseluruhan katalog lihat
[Ikhtisar anti-pola](./overview.md). Untuk formalisasi tingkat predikat lihat
[verifikasi → gerbang kesahihan](../../verification/soundness-gates.md).

---

## AP-001 — CapabilityEscalation {#ap-001}

**Tingkat keparahan:** galat pada mode ketat, peringatan pada mode lunak · **Fase:** arch-check · **Pita:** core

**Predikat.** Saat `@arch_module(requires: [...])` ditulis,
`forall c ∈ inferred_used_capabilities(cog). c ∈ Shape.requires`. Bidang
`requires` yang dihilangkan tidak diperlakukan sebagai kendala kosong; setelah
`requires` dideklarasikan secara eksplisit, tubuh cog tidak boleh memanggil
kapabilitas apa pun di luarnya.

**Mengapa hal ini penting.** Deklarasi kapabilitas adalah jejak audit
arsitektur: cog yang *menggunakan* sesuatu yang tidak ia *deklarasikan*
adalah permukaan yang tidak diaudit. Auditor yang membaca atribut `@arch_module`
akan menyimpulkan cog tersebut tidak berbahaya; runtime akan berpendapat lain.

**Diagnostik.**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**Remediasi.** Tambahkan kapabilitas yang disimpulkan ke daftar `requires`,
atau hapus penggunaannya di dalam tubuh.

```verum
// Sebelum — tubuh menggunakan pembacaan basis data, atribut hanya mendeklarasikan pembacaan logger.
@arch_module(requires: [Capability.Read(ResourceTag.Logger)])
module my_app.checkout;

// Sesudah — deklarasi cocok dengan permukaan kapabilitas yang disimpulkan.
@arch_module(requires: [
    Capability.Read(ResourceTag.Database("main")),
    Capability.Read(ResourceTag.Logger),
])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** core

**Predikat.** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`.
Kapabilitas linear / afina (di bawah `@quantity(1)`) harus dikonsumsi di
dalam cakupan penerbitnya tanpa lolos keluar.

**Mengapa hal ini penting.** Kapabilitas linear mengkodekan sumber daya yang
tidak boleh terduplikasi (token sekali pakai, pegangan berkas yang harus
ditutup, otorisasi yang harus dijalankan). Membiarkan salah satunya lolos dari
cakupan penerbitnya merusak kontrak multiplisitas — pemanggil dapat secara
tidak sengaja membelanjakan ganda.

**Diagnostik.**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**Remediasi.** Konsumsi kapabilitas di dalam cakupan, atau ubah `@quantity(1)`
menjadi `@quantity(omega)` jika duplikasi dapat diterima.

---

## AP-003 — DependencyCycle {#ap-003}

**Tingkat keparahan:** galat · **Fase:** post-arch · **Pita:** core

**Predikat.** `acyclic(composes_with_graph)`. Cog tidak boleh berpartisipasi
dalam siklus deklarasi `@arch_module(composes_with: [...])` mana pun.

**Mengapa hal ini penting.** Komposisi arsitektural adalah sebuah hutan
(forest), bukan graf sembarang. Siklus berarti arsitektur tidak memiliki
urutan konstruksi yang berdasar baik — cog saling bergantung tanpa kasus dasar.
Hal ini sering menandakan batas protokol yang hilang yang seharusnya memutus
siklus tersebut.

**Deteksi.** Setiap siklus yang melibatkan cog (swalingkar, atau dua atau lebih
cog yang membentuk komponen terhubung kuat) memicu pemeriksaan ini.
Keterjangkauan murni ke *suatu* komponen siklik di hilir **tidak** memicu —
pemeriksaan menanyakan apakah cog ini berpartisipasi dalam siklus, bukan apakah
ia mencapai siklus di hilir.

**Diagnostik.**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**Remediasi.** Putus siklus dengan memperkenalkan batas protokol
(`type ... is protocol { ... }` yang digunakan kedua cog) atau dengan
mengekstrak urusan bersama ke cog ketiga.

---

## AP-004 — TierMixing {#ap-004}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** core

**Predikat.** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`.
Kompatibilitas tingkat (sesuai `tier_compatible_with` dan kernel `verum_kernel::arch::Tier::compatible_with`):

- Komposisi pada tingkat yang sama selalu kompatibel.
- `MultiTier(allowed)` kompatibel dengan setiap tingkat dalam `allowed`.
- Tingkat `Check` tidak kompatibel dengan tingkat runtime mana pun (`Interp`,
  `Aot`, `Gpu`), karena hanya bersifat pemeriksaan tipe.
- Tingkat runtime yang berbeda tanpa jembatan tingkat eksplisit tidak kompatibel.

**Mengapa hal ini penting.** Tingkat 0 (`Interp`), Tingkat 1 (`Aot`), dan
Tingkat 2 (`Gpu`) memiliki semantik eksekusi, konvensi pemanggilan, dan invarian
runtime yang berbeda. Melintasi tingkat tanpa jembatan eksplisit merusak
isolasi tingkat.

**Remediasi.** Ubah `at_tier` menjadi `MultiTier` dengan menyertakan tingkat
yang dipanggil, atau perkenalkan anotasi `@bridge_tier(from: Tier.X, to: Tier.Y)`
eksplisit (diurai oleh `verum_kernel::arch_parse::parse_bridge_tier`) yang
mendeskripsikan batas lintas-tingkat.

---

## AP-005 — FoundationDrift {#ap-005}

**Tingkat keparahan:** galat · **Fase:** post-arch · **Pita:** core

**Predikat.**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`.
Dua cog hanya boleh berkomposisi ketika fondasinya sama, atau salah satunya
*disubsumsi langsung* oleh yang lain (hanya inklusi kanonik: `Mltt → Cic` dan
`Hott → Cubical`). Komposisi lintas-paradigma mensyaratkan jembatan-funktor
eksplisit yang dikutip melalui `@framework(bridge_corpus, ...)` atau
`@arch_corpus(foundation_bridges: [...])`.

**Mengapa hal ini penting.** Fondasi membawa asumsi kekuatan meta-teoretis.
Mengomposisikan cog HoTT dengan cog khusus-ZFC mencampurkan disiplin penaikan
semesta / kumulativitas yang secara terdemonstrasi berbeda; tanpa jembatan,
teorema yang dibuktikan dalam satu fondasi tidak dapat dikutip di fondasi
lainnya.

**Remediasi.** Selaraskan fondasi (pindahkan cog yang berkomposisi ke fondasi
yang sama), atau tambahkan deklarasi jembatan-funktor yang menerjemahkan
predikat secara setia.

---

## AP-006 — RegisterMixing {#ap-006}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** core

**Predikat.** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`.
Sesuai CVE §6.7 (invarian antifilosofis L6), teorema formal tidak boleh
mengutip sumber seruan otoritatif, fenomenologis, tradisional, interpretatif,
atau deklarasi ontologis sebagai pembenaran penahan beban. Taksonomi register
terlarang adalah [`ForbiddenRegisterKind`](../../reference/glossary)
(`AuthoritativeAppeal`, `Phenomenological`, `Traditional`,
`Interpretive`, `OntologicalDeclaration`).

**Mengapa hal ini penting.** Pembenaran penahan beban dari bukti formal harus
bersifat struktural / diselesaikan-kernel / dikutip secara formal. Seruan
kepada otoritas ("X berkata demikian") adalah cacat arsitektural pada
tingkat bukti: hal itu tidak dapat dikomposisikan di bawah disiplin kutipan
transitif.

**Remediasi.** Ganti kutipan register terlarang dengan referensi struktural /
diselesaikan-kernel / dikutip secara formal.

---

## AP-007 — TxStraddling {#ap-007}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** core

**Predikat.** `forall tx : Affine. !crosses_async(tx)`. Transaksi afina
(yang dipegang di bawah `@quantity(1)`) tidak boleh melampaui cakupan
asinkronnya.

**Mengapa hal ini penting.** Transaksi yang dipegang melintasi titik `await`
menjadi ambigu — apakah tugas yang ditangguhkan masih memegang kunci
transaksi tersebut? Runtime asinkron yang berbeda menjawab secara berbeda;
aturan arsitektural menghilangkan ambiguitas dengan pelarangan struktural.

**Remediasi.** Lakukan commit / rollback sebelum titik await, atau atur ulang
blok pembawa transaksi di dalam `nursery { ... }` agar konkurensi terstruktur
menegakkan cakupan.

---

## AP-008 — ResourceStraddling {#ap-008}

**Tingkat keparahan:** galat · **Fase:** arch-check · **Pita:** core

**Predikat.** `forall h : LinearResource. !escapes_scope(h)`.
Pegangan berkas, koneksi basis data, mutex — setiap sumber daya linear harus
dilepaskan di dalam cakupan penerbitnya (baik ditutup secara eksplisit maupun
dijatuhkan saat keluar cakupan).

**Mengapa hal ini penting.** Sumber daya linear memiliki invarian yang dilacak
sistem tipe: pegangan berkas yang sudah ditutup tidak boleh dapat dibaca,
mutex yang sudah dilepaskan tidak boleh dipegang dua kali. Membiarkan sumber
daya lolos dari cakupannya berarti invarian tersebut bocor ke dalam konteks yang
tidak dapat menegakkannya.

**Remediasi.** Gunakan `defer resource.close()` agar setiap jalur keluar
melepaskan pegangan di dalam cakupan, atau kembalikan kepemilikan secara
eksplisit kepada pemanggil melalui `@quantity(1)`.

---

## AP-009 — LifecycleRegression {#ap-009}

**Tingkat keparahan:** galat · **Fase:** post-arch · **Pita:** core

**Predikat.** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≤ cited.lifecycle.rank()`.
Artefak berperingkat lebih tinggi tidak boleh mengutip artefak berperingkat
lebih rendah secara ketat (pelanggaran terpicu kapan pun
`citing.lifecycle.rank() > cited.lifecycle.rank()`). Pemeringkatan ini bersifat
tetap (sesuai `lifecycle_rank` dan kernel `verum_kernel::arch::Lifecycle::rank`):

`Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3) > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)`.

**Mengapa hal ini penting.** Kutipan mengangkut kekuatan penahan beban: sebuah
Theorem `[T]` yang mengutip Hypothesis `[H]` membuat teorema tersebut hanya
sekuat hipotesisnya. Dokumen yang mengklaim sebagai korpus matang tidak boleh
secara diam-diam melemahkan dirinya melalui kutipan mundur.

**Diagnostik.**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle theorem cog cites lower-rank: my_app.experimental.zk_proof (hypothesis)
  A cog at lifecycle stage [theorem] cites cogs at lower stages.
  Higher-confidence artifacts must not depend on lower-confidence ones.
```

**Remediasi.** Matangkan artefak yang dikutip hingga setidaknya menyamai
peringkat artefak pengutip, atau turunkan peringkat artefak pengutip secara
eksplisit.

---

## AP-010 — CveIncomplete {#ap-010}

**Tingkat keparahan:** galat pada mode ketat dan untuk `Lifecycle.Theorem` (kewajiban belum terpenuhi) · **Fase:** arch-check · **Pita:** core

**Predikat.** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`, dan tanpa
syarat `Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`.
Cog di bawah salah satu premis tersebut harus mendeklarasikan ketiga sumbu
penutupan-CVE:

- **C** — Saksi konstruktif (jalur fungsi atau konstruktor).
- **V** — Strategi verifikasi (salah satu dari sembilan anak tangga `@verify(...)`).
- **E** — Artefak eksekusi (titik masuk atau perintah audit).

Dalam `arch_anti_pattern.rs`, `check_cve_incomplete` mengeluarkan `Error` saat
`strict: true` (mengembalikan `None` untuk cog non-ketat), dan pemeriksaan
penutupan AT-2 pendamping `check_theorem_cve_required_v` mengeluarkan
`CveIncomplete` pada tingkat keparahan `Error` untuk `Lifecycle.Theorem(…)`
terlepas dari `strict` (lihat [Siklus hidup §4.1](../primitives/lifecycle.md)
dan [Penutupan tim merah](../red-team.md)). Karena `AntiPatternCode.CveIncomplete`
diklasifikasikan sebagai kewajiban belum terpenuhi (`is_unmet_obligation()`),
kompilasi biasa menampilkannya sebagai peringatan dengan kode stabil yang
sama, sementara `verum arch check --strict` dan `verum audit` memperlakukannya
sebagai galat yang menggagalkan. Perhatikan pula bahwa `@arch_module(strict: true)`
mensyaratkan ketiga sumbu CVE saat waktu penguraian
(`ArchParseError.MissingRequired`).

**Mengapa hal ini penting.** Penutupan-CVE adalah kontrak rekayasa
operasional: setiap klaim memiliki saksi konstruktif, mekanisme verifikasi,
dan artefak eksekusi. Hilangnya satu sumbu berarti klaim tersebut tidak dapat
dikomposisikan di bawah disiplin CVE.

**Remediasi.** Tambahkan sumbu yang hilang — baik dengan penulisan rekaman

```verum
@arch_module(
    cve_closure: CveClosure {
        constructive:        Maybe.Some("explicit_constructor_path"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum extract --target=rust"),
    },
)
module my_app.checkout;
```

maupun bidang datar `cve_closure_C: "…", cve_closure_V_strategy: Certified,
cve_closure_E: "…"` (kedua penulisan mengisi tripel yang sama) — **atau**
turunkan siklus hidup ke status yang jujur (`Definition` / `Conditional` /
`Postulate` / `Plan` / `Hypothesis`).

---

## Lihat juga {#see-also}

- [Ikhtisar katalog anti-pola](./overview.md) — halaman pengindeksan dengan
  tabel 46 entri lengkap serta pita kejujuran-bukti (AP-041..AP-046).
- [Ontologi batas / siklus hidup / kapabilitas + higienitas artikulasi CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Anti-pola modal-temporal (AP-027..AP-032)](./mtac.md)
- [Penutupan tiga sumbu CVE](../cve/overview.md)
- [Primitif ATS-V — kapabilitas, fondasi, tingkat, siklus hidup](../primitives/overview.md)
