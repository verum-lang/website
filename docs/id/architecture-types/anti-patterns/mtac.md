---
sidebar_position: 5
title: "Anti-pola modal-temporal (AP-027 .. AP-032)"
description: "Pita MTAC: inkonsistensi temporal, kerapuhan kontrafaktual, adjoint terlewat, pelanggaran sifat universal, evolusi hantu, pemfaktoran ulang tak-setara Yoneda."
slug: "/id/docs/architecture-types/anti-patterns/mtac"
locale: "id"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# Anti-pola modal-temporal (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

Pita 3 mencakup cacat arsitektural dalam **kalkulus arsitektural
modal-temporal** (sesuai spec §20–§23). Pola dalam pita ini memerlukan masukan
tambahan di luar `Shape` cog — khususnya bidang
[`DiagnosticContext`](../../reference/glossary) berupa `temporal_samples`,
`counterfactual_pairs`, `refactorings_without_adjoint`,
`claimed_universal_property` / `uniqueness_witness`, `declared_evolutions`,
dan `yoneda_observer_diff`.

Oleh karena itu, pola-pola ini terpicu pada fase **bundle**, ketika gerbang
audit memiliki akses ke proyek penuh beserta sampel modal-temporal yang
disediakan oleh harness audit.

Halaman ini memparafrasekan predikat setiap entri dari
`crates/verum_kernel/src/arch_anti_pattern.rs`. Untuk struktur keseluruhan
katalog lihat [Ikhtisar anti-pola](./overview.md). Untuk primitif MTAC itu
sendiri lihat [halaman arsitektur MTAC](../mtac.md).

---

## AP-027 — TemporalInconsistency {#ap-027}

**Tingkat keparahan:** galat · **Fase:** bundle · **Pita:** mtac

**Predikat.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. Di setiap pasangan titik waktu yang
disampel (ketika setidaknya dua sampel disediakan), fondasi cog harus tetap
stabil.

**Mengapa hal ini penting.** Invarian MTAC `Always(Φ)` mensyaratkan `Φ` berlaku
di setiap titik waktu mendatang. Stabilitas fondasi adalah instans kanonik dari
hal ini untuk arsitektur: cog yang berupa HoTT pada `t₀` dan Cubical pada `t₁`
memiliki dua fondasi meta-teoretis yang berbeda, dan teorema apa pun yang dikutip
melintasi batas temporal akan kehilangan kekuatan meta-teoretisnya.

**Diagnostik.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Remediasi.** Selaraskan fondasi di sepanjang lintasan (pertahankan satu
fondasi di seluruh sampel waktu), atau deklarasikan jembatan fondasi eksplisit
melalui `@arch_corpus(foundation_bridges: [...])` atau
`@framework(bridge_corpus, ...)`.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Tingkat keparahan:** peringatan · **Fase:** bundle · **Pita:** mtac

**Predikat.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
!pair.stability_invariants.is_empty()`. Setiap pasangan keputusan kontrafaktual
yang dideklarasikan harus menentukan setidaknya satu invarian stabilitas yang
dievaluasi di antara keputusan dasar dan keputusan alternatif.

**Mengapa hal ini penting.** Kerapuhan kontrafaktual adalah analog arsitektural
dari mengklaim stabilitas karena ketiadaan bukti: pertukaran keputusan dengan
daftar `stability_invariants` kosong tidak menyatakan apa pun mengenai apa yang
bertahan ketika keputusan alternatif dipilih.

**Remediasi.** Isi `stability_invariants` pada setiap `CounterfactualPair`
(misalnya `[ArchProposition.PublicApiUnchanged,
ArchProposition.FoundationStable]`) dan verifikasi bahwa setiap invarian yang
tercantum berlaku di bawah kedua keputusan melalui evaluator kontrafaktual.

---

## AP-029 — MissedAdjoint {#ap-029}

**Tingkat keparahan:** peringatan · **Fase:** bundle · **Pita:** mtac

**Predikat.** `DiagnosticContext.refactorings_without_adjoint.is_empty()`.
Setiap pemfaktoran ulang yang dideklarasikan harus memiliki pasangan adjoint
inversnya yang dideklarasikan (melalui `AdjunctionWitness` di
[`core.architecture.mtac`](../mtac.md)).

**Mengapa hal ini penting.** Pemfaktoran ulang adalah funktor `F: Old → New`.
Pemfaktoran ulang tanpa adjoint kanannya `G: New → Old` tidak dapat dibatalkan —
arsitektur kehilangan opsionalitasnya. Setiap pemfaktoran ulang kanonik
(`Inline ⊣ Extract`, `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
`Strengthen ⊣ Weaken`) adalah pasangan adjoint; mendeklarasikan hanya satu
paruh melanggar disiplin reversibilitas.

**Remediasi.** Pasangkan setiap pemfaktoran ulang dengan padanan adjointnya di
[`AdjunctionWitness`](../adjunctions) (`forward_name`, `backward_name`,
`preserved`, dan `gained`), atau tandai evolusi secara eksplisit sebagai tak
terbalikkan (`Reversibility.Irreversible`).

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Tingkat keparahan:** galat · **Fase:** bundle · **Pita:** mtac

**Predikat.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. Setiap ketunggalan sifat
universal yang diklaim harus disertai saksi.

**Mengapa hal ini penting.** Klaim sifat universal ("ini adalah satu-satunya
cog yang memenuhi X") lebih kuat daripada klaim eksistensial; tanpa saksi
ketunggalan, cog tidak dapat berfungsi sebagai model kanonik Yoneda.

**Remediasi.** Sertakan `uniqueness_witness` bersama klaim sifat universal,
atau perlemah klaim menjadi eksistensial.

---

## AP-031 — PhantomEvolution {#ap-031}

**Tingkat keparahan:** peringatan · **Fase:** bundle · **Pita:** mtac

**Predikat.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
!e.trigger.is_empty() ∧ e.trigger != "never"`. Setiap jalur evolusi yang
dideklarasikan harus membawa pemicu yang konkret dan dapat dipenuhi, alih-alih
string kosong atau `"never"`.

**Mengapa hal ini penting.** Evolusi hantu adalah jalur evolusi yang
*dideklarasikan* arsitektur dengan pemicu yang tidak akan pernah terpicu. Hal
ini menyesatkan peninjau manusia maupun perkakas otomatis sehingga mengasumsikan
jalur peningkatan tersedia padahal sistem tidak pernah dapat mencapai pemicu
tersebut.

**Remediasi.** Berikan kondisi pemicu yang konkret pada entri `ArchEvolution`
atau hapus deklarasi evolusi tersebut.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Tingkat keparahan:** galat · **Fase:** bundle · **Pita:** mtac

**Predikat.** `forall (observer, equivalent) ∈
DiagnosticContext.yoneda_observer_diff. equivalent == true`, dan (di bawah
pemeriksaan penutupan AT-3 `check_yoneda_canonical_roster_complete_v`) setiap
putusan `equivalent: true` yang diklaim dalam `yoneda_verdicts_claimed` harus
mencakup kelima pengamat kanonik (`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`).

**Mengapa hal ini penting.** Menurut prinsip Yoneda arsitektural, dua
arsitektur setara secara Yoneda jika dan hanya jika proyeksi setiap pengamat
kanonik sepakat (lihat [`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda)).
Pemfaktoran ulang yang diklaim setara secara Yoneda sambil mengubah proyeksi
bagi pengamat mana pun — atau menghilangkan pengamat kanonik dari pemeriksaan —
adalah klaim kesetaraan yang tidak sahih.

**Remediasi.** Perbarui pemfaktoran ulang sehingga kelima pengamat kanonik
(`observer_full_canonical_roster()`) sepakat, atau turunkan klaim ke relasi
struktural yang lebih lemah dan beri tahu pengamat yang terdampak.

---

## Lihat juga {#see-also}

- [Ikhtisar katalog anti-pola](./overview.md) — halaman pengindeksan dengan
  tabel 46 entri lengkap serta pita kejujuran-bukti (AP-041..AP-046).
- [Inti kapabilitas / komposisi (AP-001..AP-010)](./classical.md)
- [Ontologi batas / siklus hidup / kapabilitas + higienitas artikulasi CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Halaman arsitektur MTAC](../mtac.md) — primitif modal-temporal yang
  diperluas oleh pita ini.
- [Adjungsi](../adjunctions.md) — landasan formal untuk
  AP-029 `MissedAdjoint`.
- [Penalaran kontrafaktual](../counterfactual.md) — landasan formal untuk
  AP-028 `CounterfactualBrittleness`.
