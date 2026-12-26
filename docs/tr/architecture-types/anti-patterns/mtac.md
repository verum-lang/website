---
sidebar_position: 5
title: "Kipli-zamansal anti-kalıplar (AP-027 .. AP-032)"
description: "MTAC bandı: zamansal tutarsızlık, karşı-olgusal kırılganlık, kaçırılmış eşlenik, evrensel özellik ihlali, hayalet evrim, Yoneda-eşdeğer olmayan yeniden düzenleme."
slug: "/tr/docs/architecture-types/anti-patterns/mtac"
locale: "tr"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# Kipli-zamansal anti-kalıplar (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

3. Bant, **kipli-zamansal mimari kalkülüste** (belirtim §20–§23 uyarınca)
yer alan mimari kusurları kapsar. Bu banttaki kalıplar cog'un `Shape`
değerinin ötesinde ek girdiler gerektirir — özellikle
[`DiagnosticContext`](../../reference/glossary) içindeki
`temporal_samples`, `counterfactual_pairs`,
`refactorings_without_adjoint`, `claimed_universal_property` /
`uniqueness_witness`, `declared_evolutions` ve
`yoneda_observer_diff` alanlarını.

Bu kalıplar dolayısıyla **bundle** evresinde, denetim kapısı tüm
projeye ve denetim donanımı tarafından sağlanan kipli-zamansal
örneklere erişebildiğinde tetiklenir.

Bu sayfa, her girdinin yüklemini `crates/verum_kernel/src/arch_anti_pattern.rs`
dosyasından aktarır. Kataloğun genel yapısı için
[Anti-kalıp genel bakışına](./overview.md) bakın. MTAC ilkelerinin
kendileri için [MTAC mimarisi sayfasına](../mtac.md) bakın.

---

## AP-027 — TemporalInconsistency {#ap-027}

**Önem derecesi:** hata · **Evre:** bundle · **Bant:** mtac

**Yüklem.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. Örneklenen her zaman noktası
çiftinde (en az iki örnek sağlandığında), cog'un temeli kararlı
kalmalıdır.

**Neden önemlidir.** Bir MTAC `Always(Φ)` değişmezi, `Φ` önermesinin
gelecekteki her zaman noktasında geçerli olmasını gerektirir. Mimari için
bunun kanonik örneği temel kararlılığıdır: `t₀` anında HoTT, `t₁`
anında Cubical olan bir cog iki farklı meta-kuramsal temele sahiptir ve
zamansal sınır boyunca atıf yapılan herhangi bir teorem meta-kuramsal
gücünü kaybeder.

**Tanılama.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Giderme.** Ya yörünge boyunca temeli hizalayın (zaman örnekleri
boyunca tek bir temel koruyun) ya da
`@arch_corpus(foundation_bridges: [...])` veya
`@framework(bridge_corpus, ...)` aracılığıyla açık bir temel köprüsü
bildirin.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Önem derecesi:** uyarı · **Evre:** bundle · **Bant:** mtac

**Yüklem.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
!pair.stability_invariants.is_empty()`. Bildirilen her karşı-olgusal
karar çifti, temel ve alternatif kararlar boyunca değerlendirilen en az
bir kararlılık değişmezi belirtmelidir.

**Neden önemlidir.** Karşı-olgusal kırılganlık, kanıt yokluğundan
kararlılık iddia etmenin mimari karşılığıdır: boş bir
`stability_invariants` listesine sahip bir karar değiş tokuşu,
alternatif bir karar seçildiğinde nelerin korunduğu hakkında hiçbir şey
ileri sürmez.

**Giderme.** Her `CounterfactualPair` üzerinde `stability_invariants`
alanını doldurun (örneğin `[ArchProposition.PublicApiUnchanged,
ArchProposition.FoundationStable]`) ve listelenen her değişmezin
karşı-olgusal değerlendirici aracılığıyla her iki karar altında da
sağlandığını doğrulayın.

---

## AP-029 — MissedAdjoint {#ap-029}

**Önem derecesi:** uyarı · **Evre:** bundle · **Bant:** mtac

**Yüklem.** `DiagnosticContext.refactorings_without_adjoint.is_empty()`.
Bildirilen her yeniden düzenlemenin ([`core.architecture.mtac`](../mtac.md)
içindeki `AdjunctionWitness` aracılığıyla) ters eşlenik çifti
bildirilmiş olmalıdır.

**Neden önemlidir.** Yeniden düzenlemeler `F: Old → New` funktorlarıdır.
Sağ eşleniği `G: New → Old` olmayan bir yeniden düzenleme geri
alınamaz — mimari esnekliğini kaybeder. Her kanonik yeniden düzenleme
(`Inline ⊣ Extract`, `Specialise ⊣ Generalise`,
`Decompose ⊣ Compose`, `Strengthen ⊣ Weaken`) bir eşlenik çiftidir;
yalnızca tek bir yarısını bildirmek tersinirlik disiplinini ihlal eder.

**Giderme.** Her yeniden düzenlemeyi
[`AdjunctionWitness`](../adjunctions) içinde eşlenik karşılığıyla
(`forward_name`, `backward_name`, `preserved` ve `gained`) eşleştirin
veya evrimi açıkça tersinmez (`Reversibility.Irreversible`) olarak
işaretleyin.

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Önem derecesi:** hata · **Evre:** bundle · **Bant:** mtac

**Yüklem.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. İddia edilen her
evrensel özellik tekilliği bir tanık taşımalıdır.

**Neden önemlidir.** Evrensel özellik iddiaları ("bu, X'i sağlayan tek
cog'dur") varoluşsal iddialardan daha güçlüdür; bir tekillik tanığı
olmadan cog, Yoneda-kanonik bir model olarak hizmet edemez.

**Giderme.** Ya evrensel özellik iddiasıyla birlikte
`uniqueness_witness` sağlayın ya da iddiayı varoluşsal düzeye zayıflatın.

---

## AP-031 — PhantomEvolution {#ap-031}

**Önem derecesi:** uyarı · **Evre:** bundle · **Bant:** mtac

**Yüklem.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
!e.trigger.is_empty() ∧ e.trigger != "never"`. Bildirilen her evrim
yolu, boş bir dize veya `"never"` yerine somut, karşılanabilir bir
tetikleyici taşımalıdır.

**Neden önemlidir.** Hayalet evrim, mimarinin hiçbir zaman
tetiklenemeyecek bir tetikleyiciyle *bildirdiği* bir evrim yoludur.
Sistem tetikleyiciye hiçbir zaman ulaşamayacağı hâlde insan denetçileri
ve otomatik araçları bir yükseltme yolunun var olduğunu varsaymaya
yöneltir.

**Giderme.** Ya `ArchEvolution` girdisi üzerinde somut bir tetikleyici
koşulu sağlayın ya da evrim bildirimini kaldırın.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Önem derecesi:** hata · **Evre:** bundle · **Bant:** mtac

**Yüklem.** `forall (observer, equivalent) ∈
DiagnosticContext.yoneda_observer_diff. equivalent == true` ve
(`check_yoneda_canonical_roster_complete_v` AT-3 kapanış denetimi
altında) `yoneda_verdicts_claimed` içinde iddia edilen her
`equivalent: true` hükmü beş kanonik gözlemcinin tamamını (`EndUser`,
`PeerCog`, `Stakeholder`, `Auditor`, `Adversary`) kapsamalıdır.

**Neden önemlidir.** Mimari Yoneda ilkesi uyarınca, iki mimari yalnızca
ve yalnızca her kanonik gözlemcinin izdüşümü uyuştuğunda
Yoneda-eşdeğerdir (bkz. [`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda)).
Herhangi bir gözlemci için izdüşümü değiştirirken — veya kanonik
gözlemcileri denetimden dışlarken — Yoneda-eşdeğer olduğu iddia edilen
bir yeniden düzenleme sağlam olmayan bir eşdeğerlik iddiasıdır.

**Giderme.** Ya beş kanonik gözlemcinin tamamının
(`observer_full_canonical_roster()`) uyuşması için yeniden düzenlemeyi
güncelleyin ya da iddiayı daha zayıf bir yapısal ilişkiye indirip
etkilenen gözlemcileri bilgilendirin.

---

## Ayrıca bkz. {#see-also}

- [Anti-kalıp kataloğu genel bakışı](./overview.md) — 46 girdilik tam
  tabloyu ve kanıt dürüstlüğü bandını (AP-041..AP-046) içeren dizin sayfası.
- [Yetkinlik / bileşim çekirdeği (AP-001..AP-010)](./classical.md)
- [Sınır / yaşam döngüsü / yetkinlik ontolojisi + CVE ifade hijyeni (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [MTAC mimarisi sayfası](../mtac.md) — bu bant tarafından genişletilen
  kipli-zamansal ilkeller.
- [Eşlenikler](../adjunctions.md) — AP-029 `MissedAdjoint` için
  biçimsel dayanak.
- [Karşı-olgusal akıl yürütme](../counterfactual.md) — AP-028
  `CounterfactualBrittleness` için biçimsel dayanak.
