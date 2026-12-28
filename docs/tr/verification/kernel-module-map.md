---
sidebar_position: 5
title: "Çekirdek modül haritası — güvenilir altyapı envanteri"
description: "verum_kernel sandığındaki her modül, ne yaptığı, hangi güveni taşıdığı ve denetim kapılarının onu nasıl tükettiği."
slug: "/tr/docs/verification/kernel-module-map"
locale: "tr"
canonicalId: "verification/kernel-module-map"
canonicalSha256: "e347bf6cf6b98c1a"
---

# Çekirdek modül haritası {#kernel-module-map}

`verum_kernel` sandığı kanıt denetleyicileri, çıkarım mekanizmaları,
üstveri kayıt defterleri ve tanısal denetimler içerir. Bu sandıkta yer almak
her modüle kanıt yetkisi vermez. Bu harita onların rollerini birbirinden ayırır;
bir güven incelemesi, sertifikanın kullandığı belirli kabul yolunu izlemelidir.

Katmanlı mimari genel bakışı için
[Güvenilir çekirdek](./trusted-kernel.md) belgesine bakın. Bu modülleri tüketen
denetim kapıları için
[Denetim protokolü](../architecture-types/audit-protocol.md) belgesine bakın.

---

## Hızlı başlangıç {#quick-start}

Verum'un indirgenemez temel çekirdek ile diferansiyel denetim katmanı arasındaki katmanlı güven sınırını sınıflandırın:

```verum
/// Model Verum's layered trust boundary: minimal core kernel vs differential audit layer.
type TrustLayer is CoreKernel | DifferentialAudit;

fn layer_name(layer: &TrustLayer) -> Text {
    match layer {
        TrustLayer.CoreKernel => "Layer A (irreducible core)",
        TrustLayer.DifferentialAudit => "Layer B (differential audit)",
    }
}

fn main() {
    let a = TrustLayer.CoreKernel;
    assert_eq(layer_name(&a), "Layer A (irreducible core)");
    print(f"kernel-module-map: {layer_name(&a)}");
}
```

## Verum'da bir türleme bağlamını inceleme {#inspecting-a-typing-context-in-verum}

Standart kütüphanede `core.verify.kernel_soundness.judgment.Context`, ad ve tür bağlamalarının sıralı bir dizisinin sahibidir. `Context.new()` ile boş bir bağlam oluşturun ve `bind` ile genişletin. İki bağlama aynı adı paylaştığında `context_lookup` en güncel türü ödünç alır. Eksik bir ad `Maybe.None` döndürür. `context_length`, gölgelenenler dahil her bağlamayı sayar. Bağlam yükünü korurken ödünç alınan bir terimin dış biçimini incelemek için `core_term_head` kullanın.

## 1. Güven katmanı A — indirgenemez çekirdek {#1-trust-layer-a-the-irreducible-core}

Sağlamlık için güvenilmesi gereken en küçük çekirdek:

| Modül | Rol |
|--------|------|
| `proof_checker` | İkame tabanlı Π/Σ/Id, birinci dereceden indeksli-tümevarımsal ve saydam `Let` denetleyicisi (17 kural): çift yönlü `infer` / `check`, evren yönetimi, yakıt sınırlı `whnf` ve yakalamadan kaçınan ikame. |
| `proof_checker_nbe` | Kapanışlar ve düzey indeksli alıntılama kullanan değerlendirmeyle normalleştirme (NbE) denetleyicisi. Sağlanan yargılar üzerindeki tutarlılık denetimleri için [diferansiyel test](./two-kernel-architecture.md) belgesine bakın. |
| `proof_checker_meta` | `shift_universes` ve `shift_universes_in_context` dahil evren yükseltme işlemleri. Bir terim dönüşümü kendi kendine tutarlılık teoremi tesis etmez. |
| `support` | Paylaşılan `CoreTerm` normalleştirici ailesi (`NORMALIZE_STEP_LIMIT`-sınırlı bir sürücü üzerinde `normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives`), yakalamadan kaçınan `substitute`, `definitional_eq` / `definitional_eq_with_axioms` ve kapalı-hata `replay_smt_cert` / `replay_smt_cert_with_obligation` zarf doğrulayıcıları (zarf şemasını/özetini doğrular ve `Err(KernelError::UnsupportedSmtCertificate)` döndürür). Eş-lifleme ve aralık işlemleri `cofibration.rs` ve `interval.rs` içinde ayrı olarak yer alır. |
| `term` | `CoreTerm` veri türü — kanıt terimi temsili. `Var` / `Constructor` / `Universe` / Π / Σ + kübik (`PathTy` / `Refl` / `PathOver` / `HComp` / `Transport` / `Glue`) + iyileştirme + bölüm (`Quotient` / `QuotIntro` / `QuotElim`) + tümevarımsal (`Inductive` / `Elim`) + SMT zarfı (`SmtProof`) + çerçeve aksiyomu + Diakrisis (`EpsilonOf` / `AlphaOf` / `ModalBox` / `ModalDiamond` / `ModalBigAnd` / `Shape` / `Flat` / `Sharp`) kapsayan 32 kurucu. |
| `ctx` | Türleme bağlamı (`Context`) + çerçeve aksiyomu ilişkilendirmesi (`FrameworkId`). Yüzey: `extend` / `lookup` / `depth`; kayıtlı her aksiyom bir `FrameworkId` taşır, böylece `verum audit --framework-axioms` tam dış güven kümesini listeleyebilir. |
| `errors` | `CheckError` / `KernelError` — çekirdeğin hata yüzeyi. |
| `verdict` | `StructuralOnly` dahil kanonik `VerificationVerdict`. Toplama işlemi yapısal yükümlülükleri korur; bunlar ilgisiz kabul edilmiş yargılarla birleştirilerek yerine getirilmiş kanıtlara dönüşemez. |
| `canonical_battery` | 24 sertifikalı kanonik batarya — `verum audit --differential-kernel` (süreç içi N-çekirdek) ve `--differential-lean-checker` (Rust ↔ Lean) tarafından paylaşılan tek doğruluk kaynağı. Her `CanonicalCert` kendi `expected_outcome` değerini taşır (paralel arama tablosu yoktur). |
| `equivalence` | Adlandırılmış `CoreTerm` sözdiziminin alfa-denkliği; serbest ad kimliğini korurken sözlüksel gölgeleme dahil bağlı adları bağlayıcı konumuna göre karşılaştırır. |
| `antichain` | Aralık ve eş-lifleme cebirleri tarafından kullanılan sonlu dağıtımlı-kafes normal biçimleri için paylaşılan kanonikleştirme (`minimal`). |
| `record_telescope` | Sıralı ikame ve kısmi yazma planları aracılığıyla çekirdeğin olağan Σ kurallarına ayrıntılandırılan adlandırılmış kayıt işlemleri. |

`verum_proof` içindeki taşınabilir yerel kabul yolu, kesin bir yargı için
ikame ve normalleştirme denetleyicilerini kullanır. Kaynak sertifikasyonu bu yola
ayrıştırıcıyı ve kapsamlı ayrıntılandırıcıyı ekler. Diğer `CoreTerm` kuralları,
çözücü bağdaştırıcıları ve önyükleme manifestoları ayrı güven yükümlülüklerine
sahiptir; yerel bir denetleyiciye atıfta bulunmak bu bağdaştırıcıların doğruluğunu
kanıtlamaz.

---

## 2. Güven katmanı B — diferansiyel ve kayıt defteri katmanı {#2-trust-layer-b-the-differential-and-registry-layer}

| Modül | Rol |
|--------|------|
| `differential` | Diferansiyel çekirdek test donanımı — her sertifikayı kayıtlı her çekirdek üzerinden çalıştırır. |
| `differential_fuzz` | Çekirdek kayıt defteri üzerinde özellik tabanlı mutasyon fuzzing aracı (11 varyantlı mutasyon grameri). |
| `kernel_registry` | N-çekirdek kayıt defteri özelliği `KernelChecker` (`name` + `description` + `verify`) + `KernelV0Kernel` (Algoritma C) + bir `AgreementVerdict` üreten `verify_all` toplayıcısı. |

Bu modüller denetim zamanında *çekirdek uygulaması* güvenini görünür kılar
(`verum audit --differential-kernel{,-fuzz}`).

---

## 3. Güven katmanı C — denetim kayıt defteri ve üst-sağlamlık {#3-trust-layer-c-the-audit-registry-meta-soundness}

| Modül | Rol |
|--------|------|
| `zfc_self_recognition` | 7 kurallı `KernelRuleId` denetim kayıt defteri + kural başına ZFC + erişilemez ayrıştırma. |
| `reflection_tower` | Bildirilen ayak izleri ve sonlu yansıma tanıları; `StructuralOnly`, kanıt boşaltımı yoktur ([yansıma kulesi](./reflection-tower.md)). |
| `reflection` | Üst-düzey yansıma ilkel öğeleri (Gödel kodlaması, terim yansıması). |
| `godel_coding` | Üst-düzey kanıt işleme için Gödel numaralandırması. |

Bu modüller hedeflenen üst-kuramı ve tanılarını düzenler. Sonlu bir örnek,
bildirilen bir kardinal ayak izi veya kaynakça kaydı, adı geçen matematiksel
teoremin kanıtı değildir. Özellikle bu kayıt defteri, Gödel'in eksiklik
teoremlerini aşan bir yol tesis etmez.

---

## 4. Mimari tür sistemi (ATS-V) {#4-architectural-type-system-ats-v}

| Modül | Rol |
|--------|------|
| `arch` | Altı üst-düzey mimari ilkel öğe — `Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape` (bileşim ilişkileri `arch_composition` içinde, MSFS katman sınıflandırması `MsfsStratum` içindedir). |
| `arch_parse` | `@arch_module(...)` adlandırılmış argümanlar → `Shape` ayrıştırıcısı. |
| `arch_phase` | Mimari tür denetimi aşaması — derleyici boru hattına bağlanmış mimari tür denetimi aşaması. |
| `arch_anti_pattern` | Yapısal mimari, MTAC, eklemleme hijyeni ve kanıt dürüstlüğünü kapsayan kararlı hata kodlarına sahip 46 örüntülü karşıt-örüntü kataloğu (`ATS-V-AP-001`..`ATS-V-AP-046`). |
| `arch_composition` | Bileşim cebiri `Shape ⊗ Shape`. |
| `arch_corpus` | Sandıklar-arası (cross-cog) derlem değişmezleri (döngü tespiti, geçişli yaşam döngüsü gerilemesi). |
| `arch_mtac` | Modal-Zamansal Mimari Kalkülüs ilkel öğeleri (Decision / Observer / ModalAssertion / TimePoint / ArchProposition). |
| `arch_probe` | Yürütülebilir karşı-örnek yoklamaları — karşıt-örüntü listesi kodu başına bir yanlışlanabilir `Shape` + `DiagnosticContext` yoklaması. |
| `arch_rows` | Çıkarım-öncelikli yetenek-satırı cebiri (tepe `⊤` olmayan kafes, köken çarpımı, `carry(T)` bileşimi ve alan-akışı denetimleri). |
| `arch_counterfactual` | Karşı-olgusal akıl yürütme motoru + metrik çıkarımı. |
| `arch_adjunction` | Yeniden düzenleme için bitişiklik (adjunction) çözümleyicisi (4 kanonik bitişiklik). |
| `arch_yoneda` | ATS-V belirtimi §20.7 uyarınca Yoneda-eşdeğerlik denetleyicisi. |
| `arch_capability_inference` | Yetenek ontolojisi — `PhaseInputs.inferred_used_capabilities` girdisini besleyen ilkel-çağrı → `Capability` çözümleyicisi (AP-001 CapabilityEscalation). |
| `arch_transitive` | Çok atlamalı ATS-V denetimleri için geçişli eş grafiği gezintisi (AP-019 FoundationDowngrade vb.). |

Yüzey dokümantasyonu için
[Türler Olarak Mimari](../architecture-types/index.md) belgesine bakın.

---

## 5. Doğrulama hedefleri ve dağıtıcılar {#5-verification-goals-dispatchers}

| Modül | Rol |
|--------|------|
| `verification_goal` | Birleşik `VerificationGoal` türü — işlev sözleşmelerini, teorem önermelerini ve iyileştirme türü yüklemlerini kapsayan tek doğrulama yüzeyi. |
| `separation_logic` | Yığın-farkındalıklı ayırma mantığı ilkel öğeleri — durumlu programlar için doğrulama yüzeyi ([ayırma mantığı](./separation-logic.md)). |
| `cert` | Güvenilmez `SmtCertificate` çözücü zarfı (şema sürümlü, opak iz baytları ve yükümlülük özeti taşır). Opak çözücü izleri denetlenmiş kanıt yeniden yapılandırmasından yoksun olduğu için `replay_smt_cert` zarf üstverisini doğrular ve tanınan tüm zarfları `KernelError::UnsupportedSmtCertificate` ile reddeder; otomatik çözücüler bu zarf tarafından TCB'den çıkarılmaz. |
| `intrinsic_dispatch` | İçkin tanı dağıtımı. Hesaplanan bayraklar ve atıflar yapısal kanıt üretir; bir ek açıklamanın adlandırdığı teoremi kanıtlamaz. |
| `inductive` | Tümevarımsal tür kaydı + kesin-pozitiflik gezgini (`K-Pos`). |
| `infer` | Daha geniş çekirdek yüzeyi için tür çıkarımı mekanizması. |

---

## 6. Kategorik ve kübik altyapı {#6-categorical-and-cubical-infrastructure}

Çekirdeğin önemli bir bölümü, kanıt derlemleri tarafından kullanılan
∞-kategorik ve kübik ilkel öğeleri içerir. Her modül adlandırılmış bir
matematiksel yapıya karşılık gelir:

| Modül | Matematiksel yapı |
|--------|----------------------|
| `adjoint_functor` | Bitişik Fonktör Teoremi (HTT 5.5.2.9 / Özel AFT) — çözüm-kümesi koşullarından L ⊣ R bitişik çiftleri oluşturan V0 algoritmik çekirdek kuralı. |
| `cartesian_fibration` | Kartezyen / eş-Kartezyen liflemeler (HTT 3.1) + Düzleştirme / Ters Düzleştirme (HTT 3.2.0.1) — algoritmik çekirdek kuralları. |
| `cofibration` | Kübik eş-lifleme kalkülüsü — aralık kapsama ve yüz-formülü cebiri. |
| `factorisation` | (∞,1)-kategoriler üzerinde çarpanlara ayırma sistemleri — V0 algoritmik çekirdek kuralı (HTT 5.2.8). |
| `grothendieck` | ∞-Grothendieck inşası (HTT 5.1.4) — algoritmik çekirdek kuralı. |
| `infinity_category` | Yerel (∞,n)-kategorik çekirdek altyapısı. |
| `infinity_topos` | (∞,1)-topos altyapısı — algoritmik çekirdek kuralı (Lurie HTT 6.1). |
| `interval` | Uç nokta eş-liflemelerinden ve lifli evren terimlerinden ayrı, serbest De Morgan aralık cebiri (`IntervalLiteral` / `IntervalExpr`). |
| `limits_colimits` | (∞,1)-kategorilerde limitler ve eş-limitler — algoritmik çekirdek kuralı (HTT 1.2.13 + HTT 5.5.3 + HTT 4.4). |
| `pronk_fractions` | Pronk kesirler bikategorisi (Pronk 1996, *Compositio Mathematica* 102.3). |
| `reflective_subcategory` | Yansıtıcı alt kategoriler (HTT 5.2.7) — algoritmik çekirdek kuralı. |
| `total_glue` (`total_glue.rs` + `total_glue/equivalence.rs`, `total_glue/partial.rs`, `total_glue/partial/substitution.rs`) | Özelleştirilmiş `Equiv<T, A>` alan izdüşümü ve tek-koordinatlı aralık ikamesi dahil olmak üzere, toplam bir yüz veya sonlu kısmi örtü (`GlueCover`) üzerinde türetilmiş katı `Glue` kuralları. |
| `truncation` | (∞,1)-kategoriler için n-kesme τ_{≤n} — V0 algoritmik çekirdek kuralı (HTT 5.5.6). |
| `universe_ascent` | Kategorik-tutarlılık `K-Universe-Ascent` çekirdek kuralı + `UniverseTier` — `M_stack(α)` üst-sınıflandırıcı uygulamalarının evren hiyerarşisinde sağlam biçimde yükseldiğini doğrular. |
| `whitehead` | (∞,n)-eşdeğerlik için Whitehead ölçütü — V0 algoritmik çekirdek kuralı (HTT 1.2.4.3 genelleştirilmiş). |
| `yoneda` | Yoneda gömmesi + ∞-Kan genişlemeleri — algoritmik çekirdek kuralları. |

Bu modüller yayımlanmış matematik literatürüne atıfta bulunur; içerikleri
[çerçeve aksiyomları denetimi](./framework-axioms.md) için görünür olan
`@framework(...)` işaretçileri altında kabul edilir.

---

## 7. Sağlamlık bağdaştırıcıları {#7-soundness-adapters}

| Modül | Rol |
|--------|------|
| `axiom` | `CoreTerm::Axiom` kurucusu — dış atıftan çekirdek tarafından denetlenebilir bir terime giden tek yol. |
| `framework_citation` | `@framework(name, "...")` → `FrameworkCitation` veri katmanı + manifesto toplayıcısı. |
| `accessibility` | Adámek-Rosický 1.26 — κ-erişilebilir kategorilerin algoritmik λ-filtreli eş-limit kapanışı (HTT 5.1.4 Grothendieck inşasından sonra ikinci MSFS yük taşıyan dayanak noktası; MSFS §6.1 β-bölümü Adım 4 ve AR-AFT tabanlı Lemma 10.3 (ι, r) inşasının önünü açar). |
| `foundation_profile` | `FoundationProfile` numaralandırması — ZFC ailesini (`Zfc`, `ZfcOneInaccessible`, `ZfcTwoInaccessibles`, `ZfcThreeInaccessibles`), MLTT ailesini (`Mltt`, `MlttUip`, `PredicativeMltt`), `Hott`, `Cubical` ve `Cic` kapsayan 10 varyant. Derlem başına temel sınıflandırmasını + denetim filtrelemesini yönlendirir. |
| `foreign_system` | `ForeignSystem` numaralandırması — Verum'un dışa aktardığı / karşı yeniden denetlediği 7 dış kanıt sistemi için tek doğruluk kaynağı (`Coq`, `Lean4`, `Mizar`, `Isabelle`, `Agda`, `Dedukti`, `Metamath`). |
| `diakrisis_bridge` | Gidiş-dönüş ve tutarlılık yardımcılarının tüketicileri için açıkça varsayılan köprü sonuçlarını bir `BridgeAudit` içinde kaydeder. |
| `eps_mu` | Sağlanan eklemleme ve yürürlüğe koyma terimleri üzerindeki koşulları denetler. Genel τ-tanığı bir köprü varsayımı olarak kalır. Bu nedenle şema envanteri genel `K_Eps_Mu` türleme kuralını dışarıda bırakır. |
| `depth` | İyileştirme ailesi için M-yineleme derinliği tanıkları — hem `m_depth` (sonlu değerli, Diakrisis T-2f*, temel `K-Refine` tarafından kullanılır) hem de `m_depth_omega` (ε₀ altında Cantor normal biçimi ön eki aracılığıyla ordinal değerli, Teorem 136.T sonlu-ötesi katmanlaşma, `K-Refine-omega` tarafından kullanılır). |

### 7a. `soundness/` alt modülü {#7a-the-soundness-submodule}

`soundness/` alt modülü, dış kanıt yardımcıları için kural-modeli yayıcılarını
içerir. Bunlar yerel kaynak sertifikasyonundan ayrıdır. Üretilen bir model kendi
türleme kurallarını varsayabilir, bir sonucu postulat olarak koyabilir veya
basitleştirilmiş bir temsil hakkında bir iddiayı kanıtlayabilir; tek başına bir
dış kanıtlayıcı tarafından kabul edilmek, Verum uygulamasının sağlamlığını
veya özgün bir derlem teoremiyle örtüşmesini tesis etmez. Modüller şunları içerir:

| Modül | Rol |
|--------|------|
| `soundness::mod` | Kanonik kural durum envanterinin, kayıtlı IOU varsayımlarının ve kayma denetimlerinin sahibidir. Yerel retleri ve eksik model yargılarını ayrı olarak kaydeder. |
| `soundness::lean` | Desteklenen soyut `Typing` şemalarını ve bunların kurucu kanıtlarını Lean'de yayar. |
| `soundness::coq` | Desteklenen soyut `Typing` şemalarını ve bunların kurucu kanıtlarını Coq'ta yayar. |
| `soundness::isabelle` | Değişkenleri, evrenleri, bağımlı işlevleri ve bağımlı çiftleri kapsayan yapısal parça için bir kanıt yayar. |
| `soundness::agda` | Cubical Agda'da bir kural envanteri yayar. Yapay olgu atıfları ve eksiklikleri kaydeder ve hiçbir türleme kanıtı sağlamaz. |
| `soundness::discharge_status` | Önyükleme ve kod üretimi tasdik manifestoları tarafından kullanılan ayrı `DischargeStatus` tanımlar. |
| `soundness::kernel_v0_manifest` | `kernel_v0` manifesto doğrulayıcı tablosu (10 önyükleme kuralı: K-Var/K-Univ/K-Pi-Form/…). |
| `soundness::apply_graph` | Bağımlılık çözümleme gezgini. `dependencies_resolved` bilgisini `proof_status` ve `unverified_theorems` bilgilerinden ayrı bildirir; kanıt uygulamalarını tür denetiminden geçirmez. |
| `soundness::corpus_export` | Temel başına derlem serileştiricisi. |
| `soundness::expr_translate` + `soundness::proof_body_translate` | AST → temel başına ifade / taktik betiği çeviricileri. |

`verum audit --trust-extension-report`, `canonical_rules()` içindeki kuralları
`Proved`, `UnverifiedFrameworkReference`, `Admitted`, `Unsupported` veya
`ModelUnavailable` olarak sınıflandırır. `Proved` sınıflandırması soyut kural
şemasıyla ilgilidir. [Çerçeve aksiyomları](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

---

## 8. Kod üretimi tasdiki {#8-codegen-attestation}

| Modül | Rol |
|--------|------|
| `codegen_attestation` | Geçiş başına kod üretimi çekirdek boşaltım manifestosu (CompCert tarzı benzetim teoremleri). |

`verum audit --codegen-attestation` denetim kapısı, her kod üretimi
geçişinin geçiş başına değişmezini dolaşır.

---

## 9. Taktik ve kanıt altyapısı {#9-tactic-proof-infrastructure}

| Modül | Rol |
|--------|------|
| `tactic_elaborator` | Taktikten kanıt terimine ayrıntılandırma — Verum kanıt gövdelerini (`proof { ... }` blokları) `CoreTerm` aracılığıyla çekirdek tarafından denetlenebilir `Certificate` değerlerine bağlar. |
| `tactics_industrial` | Endüstriyel düzeyde taktik altyapısı — alt hedefleri SMT yetkilendirmesiyle **değil**, karar yordamları veya yapısal tümevarım yoluyla kapatan üretim taktikleri (`lia` / `decide` / `induction` / `congruence` / `eauto` / …). |
| `proof_tree` | Verum-yerel, kanonik ve ALETHE kanıt biçimi tüketimi için `KernelProofNode` + kanıt ağacı yeniden oynatma temeli. |
| `proof_view` | Etkileşimli kanıt durumu gezgini — çekirdeğin çıkarım ağacında adım adım ilerlemek için mevcut yüzey. |
| `mechanisation_roadmap` | HTT + Adámek-Rosický mekanizasyon yol haritası manifestoları — atıflı kabullerden tam olarak çekirdek tarafından denetlenen boşaltımlara giden yörüngeyi sabitleyen V0 algoritmik çekirdek kuralı. |

---

## 10. Gidiş-dönüş ve çapraz biçim {#10-round-trip-cross-format}

| Modül | Rol |
|--------|------|
| `round_trip` | Sağlanan terimleri yapısal ve kanonik biçim işlemleri üzerinden karşılaştırır. `check_round_trip_v2` kullandığı köprü varsayımlarını kaydeder. Şema envanteri genel `K_Round_Trip` türleme kuralını dışarıda bırakır. |
| `cross_format_gate` | Çapraz biçim CI sert kapısı — hangi kanıtların hangi kanıtlayıcıya aktarıldığını izleyen ve boşlukları denetim boru hattına çıkaran kapsama matrisi. |

Bu modüller çeviri ve kapsama denetimlerini kaydeder. Genel
[kanıt dışa aktarımı](./proof-export.md) kabul sınırı ayrı kalır: kayıplı
yabancı teorem dışa aktarımı bir sertifika olarak yayımlanmak yerine reddedilir.

---

## 11. Performans ve önbellekleme {#11-performance-caching}

| Modül | Rol |
|--------|------|
| `normalize_cache` | `NormalizeCache` — kararlı bir yapısal özet üzerinde anahtarlanan `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives` için DashMap bellek içi önbelleği; `definitional_eq` hızlı yolu. |
| `ordinal` | Çekirdek için yerel ordinal aritmetiği — büyük-kardinal uzantılarıyla Cantor normal biçimi; kip-derinlik mekanizması (`depth::m_depth_omega`) ve yansıma kulesi tarafından tüketilir. |

---

## 12. Kütüphane giriş noktası {#12-the-library-entry-point}

| Modül | Rol |
|--------|------|
| `lib` | Sandığın `lib.rs` dosyası — genel API ile birlikte entegrasyon kodunu (`KERNEL_RULE_NAMES` sabiti, genel-API `KernelProofNode` yeniden dışa aktarımı, `record_inference` yardımcısı vb.) yeniden dışa aktarır. |

---

## 13. Modül sayısı özeti {#13-module-count-summary}

```text
Katman A — indirgenemez çekirdek ve çekirdek sözdizimi : 12 dosya
Katman B — diferansiyel / kayıt defteri                 :  3 dosya (kernel_registry.rs içindeki KernelV0Kernel dahil)
Katman C — üst-sağlamlık                                :  4 dosya
ATS-V                                                   : 14 dosya (arch_probe, arch_rows, arch_capability_inference, arch_transitive dahil)
Doğrulama hedefleri / dağıtıcılar                       :  6 dosya
Kategorik ve kübik altyapı                              : 19 dosya (16 üst düzey + total_glue/ altında 3 dosya)
Sağlamlık bağdaştırıcıları                              : 20 dosya (8 üst düzey + soundness/ altında 12 dosya)
Kod üretimi tasdiki                                     :  1 dosya
Taktikler / kanıt ağacı                                 :  5 dosya
Gidiş-dönüş / çapraz biçim                              :  2 dosya
Performans / önbellekleme                               :  2 dosya
Kütüphane giriş noktası                                 :  1 dosya (lib.rs)
                                                        ──────────
                                                          toplam 89 .rs dosyası
```

Katman A indirgenemez çekirdek (`proof_checker.rs` + her çekirdek kuralının
normalleştirme ve tanımsal eşitlik için tükettiği destekleyici `support.rs` sürücüsü),
denetçi tarafından okunabilir güvenilir tabandır. Geri kalan her şey ya Katman A'ya
atıfta bulunur ya da çıktısını tüketir. `cargo test -p verum_kernel --lib`, bu sınıra
karşı kapsamlı bir kütüphane test paketini ve entegrasyon testlerini sabitler.

---

## 14. Çapraz referanslar {#14-cross-references}

- [Güvenilir çekirdek](./trusted-kernel.md) — üç katmanlı kural
  mimarisi.
- [Üç çekirdekli mimari](./two-kernel-architecture.md) — Katman B.
- [Yansıma kulesi](./reflection-tower.md) — Katman C.
- [Ayırma mantığı](./separation-logic.md) — `separation_logic`
  modülünün kullanıcı yüzeyi.
- [Çerçeve aksiyomları](./framework-axioms.md) — `framework_citation`
  tüketen atıf envanteri.
- [Türler Olarak Mimari](../architecture-types/index.md) — `arch_*`
  modülleri.
- [Denetim protokolü](../architecture-types/audit-protocol.md) —
  yukarıdakilerin tümünü tüketen kapılar.
