---
sidebar_position: 4
title: "Composition — cog-bileşim cebiri"
description: "Composition ilkeli: cog'ların nasıl bileştiği, korunum yasaları ve composes_with disiplini."
slug: "/tr/docs/architecture-types/primitives/composition"
locale: "tr"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Composition — cog-bileşim cebiri {#composition-cog-composition-algebra}

ATS-V'de **bileşim (composition)**, iki cog arasında birinin diğeriyle
bileştiği (bağladığı / alıntıladığı) türlü ilişkidir. Bildirimsel
`ModuleShape` yüzeyinde Composition tek bir liste alanı olarak görünür:

```verum
composes_with: List<Text>,    // bu cog'un bileştiği eş cog adları
```

Bu alanın arkasında, `verum_kernel::arch_composition` içinde gerçeklenen
ve `core.architecture.composition` içinde yansıtılan türlü bir **bileşim
cebiri** `A ⊗ B` yer alır: hangi cog'ların yasal olarak bileşebileceği,
sınır boyunca yeteneklerin ve üstverilerin nasıl birleşeceği ve ortaya
çıkan çizgenin hangi değişmezleri sağlaması gerektiği.

## 1. composes_with alanı {#1-the-composeswith-field}

Her cog, bileştiği eş cog'ları `@arch_module(composes_with: [...])`
aracılığıyla bildirir:

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

`composes_with` iki rejimle yönetilir:

- **`composes_with: ["a", "b", "c"]`** — açık eş listesi. ATS-V aşaması
  ve cog'lar arası denetleyiciler; doğrudan ve geçişli temel uyumluluğunu
  (`AP-005` / `AP-019`), yaşam döngüsü sıralamasını (`AP-009` / `AP-024`),
  katman uyumluluğunu (`AP-004`) ve geri çekilmiş alıntıları (`AP-033`)
  denetlemek için oturum şekil kayıt defterinde `"a"`, `"b"` ve `"c"`
  adlarını çözümler. Döngüsüzlük (`AP-003` /
  `CorpusInvariant.NoCircularDependencies`), `verum_kernel::arch_anti_pattern`
  ve `verum_kernel::arch_corpus` içinde yer alır (henüz `composes_with`
  üzerinden `phase_ats_v` içine bağlanmamıştır).
- **`composes_with: []` (veya atlanmış)** — dışa giden hiçbir bileşim eşi
  bildirilmemiştir (`shape_default_for_unannotated()` `composes_with`
  alanını `[]` olarak ilklendirir). Corpus denetimi düzeyinde
  `verum audit --arch-corpus`, `AP-003` için `composes_graph` çizgesini
  `.vr` dosyaları boyunca çözümlenen `mount` kenarlarından oluşturur
  (`composes_with` bildirimlerinden değil ve `verify_corpus`
  çağrılmaksızın).

## 2. Bileşim çizgesi {#2-the-composition-graph}

Proje genelinde `composes_with` bildirimleri eş denetimlerini sürerken,
`verum audit --arch-corpus` ise `AP-003` döngü çizgesini `.vr` dosyaları
boyunca çözümlenen `mount` kenarlarından oluşturur. Birlikte yönlü
bağımlılık çizgesini modellerler: `A` cog'undan `B` cog'una giden bir
kenar, `A`'nın `B`'ye bağımlı olduğunu veya `B` ile bileştiğini kaydeder.

Bu çizge projenin *mimari iskeletidir*. Üç özellik önem taşır:

1. **Döngüsüzlük.** Çizge bir DAG olmalıdır. Bir döngüde yer alan cog
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)
   tetikler ve corpus düzeyindeki
   [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies)
   denetimi tüm çizge boyunca çok adımlı döngüleri yakalar.
2. **Yetenek devir disiplini.** İkili `A ⊗ B` bileşiminde `B.requires`
   içindeki her yetenek `A.exposes` tarafından karşılanmalıdır
   (`B.requires ⊆ A.exposes`); eksik herhangi bir yetenek
   [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
   tetikler. Bkz. [Capability ilkesi](./capability.md#3-capability-conservation-across-composition).
3. **Yaşam döngüsü sıralaması altında kapalılık.** `A`, `B`'yi alıntılıyorsa
   ve `A`'nın `Lifecycle` derecesi `R` ise, `B`'nin `Lifecycle` derecesi
   `≥ R` olmalıdır (doğrudan: `AP-009`; geçişli: `AP-024`). Bkz.
   [Lifecycle ilkesi](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Bu denetimler *bileşim cebirinin* yapısal disiplinini oluşturur.

## 3. Dört kanonik bileşim hamlesi {#3-the-four-canonical-composition-moves}

[Eşleniklik çözümleyicisi](../adjunctions.md) (`core.architecture.adjunction`,
`verum_kernel::arch_adjunction` modülünün yansıması), mimari yeniden
düzenlemeleri dört kanonik eşlenik çift `F ⊣ G` (artı `CustomAdjunction(Text)`)
olarak sınıflandırır:

| Eşlenik çift (`CanonicalAdjunction`) | İleri (`F`) / Geri (`G`) | Şekil-farkı tanıyıcısı |
|--------------------------------------|--------------------------|------------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | Bileşim derecesi azalır / artar |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | Özelleşirken / genelleşirken temel ve katman (stratum) sabit kalır |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | Bir cog bir dikiş boyunca bölündükçe veya birleştikçe `composes_with` büyür / küçülür |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` büyür / küçülür |

Her hamle, `analyze_refactoring` tarafından doğrulanan ve
[eşleniklikler](../adjunctions.md) belgesinde açıklanan bir
koruma/kazanç kapsam manifestosu taşır.

## 4. Cog'lar arası yetenek akışı {#4-cross-cog-capability-flow}

`compose(A, B)` (`A ⊗ B`), `verum_kernel::arch_composition` içinde iki
şekli değerlendirdiğinde yetenek devrini zorunlu kılar ve bileşik
`ModuleShape` alanlarını belirlenimci biçimde hesaplar:

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (B.requires ⊆ A.exposes gerektirir)
                        ▼
   Bileşik (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

Özel olarak `compose(A, B)` aşağıdaki birleştirme kurallarını uygular:

- **`exposes`**: `A.exposes` ve `B.exposes` birleşiminden, `A.exposes`
  içinde olup `B.requires` tarafından tüketilen yeteneklerin çıkarılması
  (bunlar iç devirlere dönüşür ve artık dışa sunulmaz).
- **`requires`**: `A.requires` ile `A.exposes` tarafından karşılanmayan
  herhangi bir `B.requires` öğesinin birleşimi (1. kural başarılı
  olduğunda her `B.requires` öğesi `A.exposes` ile karşılanır, dolayısıyla
  `requires`, `A.requires` ile eşit olur).
- **`preserves`**, **`consumes`**, **`composes_with`**: her iki tarafın
  küme benzeri birleşimi (birleştirilen `preserves` girdileri bildirim
  olarak kalır ve tek başına davranışsal korunumu kanıtlamaz).
- **`foundation`**: `directly_subsumed_by` altında daha özgül olan temel
  (`Mltt ⊑ Cic`, `Hott ⊑ Cubical`).
- **`at_tier`**: katman kesişimi (`compose_tiers`); somut bir katman bir
  `MultiTier` kümesini daraltır ve iki `MultiTier` kümesi kesişir.
- **`stratum`**: `LFnd < LCls < LClsTop` üzerinde en büyük alt sınır (meet)
  (`LAbs` reddedilir).
- **`lifecycle`**: daha düşük dereceli yaşam döngüsü (`min(A.rank, B.rank)` —
  bileşim yalnızca en zayıf üyesi kadar olgundur).
- **`cve_closure`**: eksenler boyunca en büyük alt sınır (her eksen
  yalnızca her iki taraf da onu kapatıyorsa kapalıdır; `verifiable_strategy`
  daha düşük dereceli stratejiyi alır).
- **`strict`**: mantıksal VE (`A.strict && B.strict`).
- **`capability_fields`**: `CapabilityFieldPresence { requires: false,
  exposes: false }`, çünkü bileşim yeni bir bildirim yazmak yerine değerleri
  türetir.

`B.requires` içinde yer alıp `A.exposes` içinde bulunmayan herhangi bir
yetenek, `A ⊗ B` bileşimini
[`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018) ile
reddeder. Cog gövdesi ve çok adımlı düzeylerde ise
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) ve
[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022),
bildirilmemiş gövde kullanımına ve çok adımlı yetki yükseltmesine karşı
koruma sağlar.

## 5. Birleşme özelliği yasası {#5-the-associativity-law}

Mimari bileşimin ikili uyumlu üçlüler için **birleşme özelliğine (associative)**
sahip olması amaçlanır:

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

Uyumlu bir üçlüyü farklı biçimde parantezlemek, ortaya çıkan şekil
alanlarında (`foundation`, `stratum`, `tier`, `strict`, `lifecycle`)
uzlaşmalıdır. Bu durum özellikle makrolar veya çoklu cog derleme hatları
bileşimleri mekanik olarak bir araya getirdiğinde önem taşır.

Verum tarafında `core.architecture.composition`, çekirdek boşaltma
köprüsü `kernel_arch_composition_associative`'i bildirir; çekirdek
tarafında ise `verum_kernel::arch_composition` üzerindeki birim ve özellik
testleri üstveri cebirini doğrudan çalıştırır (özellik testleri, bileştirilmiş
gerçeklenimlerin davranışsal iyileştirilmesini kanıtlamak yerine cebirin
üstveri davranışını doğrular). Bir başarısızlık, 46 örüntülük kanonik
katalogda (`AP-001`..`AP-046`) ayrı bir `AP-NNN` kodu değildir — doğrudan
çekirdek bileşim test paketinin başarısız olmasına yol açar.

## 6. Birim öğe {#6-the-identity-element}

Aşikar birim şekil `shape_default_for_unannotated()`
(`verum_kernel::arch::Shape::default_for_unannotated()`) değeridir:

- `exposes: []`, `requires: []`, `preserves: []`, `consumes: []`,
  `composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`, `declarations: Maybe.None`

İki varsayılan şeklin bileştirilmesi aşikar biçimde başarılı olur
(`compose(u, u)`, `CompositionResult.Composed(...)` döndürür) ve ek
açıklamasız bir cog'un uyumlu herhangi bir ZFC/LFnd şekliyle
bileştirilmesi yeni bir yetenek gereksinimi veya sunumu eklemez.

## 7. Cog paketi bileşimi ve kaynak ağacı bileşimi {#7-cog-package-composition-vs-source-tree-composition}

`composes_with` alanı dosya yolu tabanlı değil, *cog adı* tabanlıdır.
Bileştirilen cog nerede bulunursa bulunsun aynı bileşimsel kurallar
geçerlidir:

- Aynı kaynak ağacı (yerel cog).
- Bir çalışma alanı bağımlılığı (kardeş cog).
- Kayıt defterinden getirilen bir cog paketi (uzak cog).

Mimari denetleyici fiziksel dosya düzeninden bağımsız olarak cog-adı
çizgesini dolaşır ve bileşim bildirimlerini dosya veya depo taşımaları
altında değişmez kılar.

## 8. Geçişli bileşim disiplini {#8-the-transitive-composition-discipline}

İnce bir soru: *`A`, `B` ile bileşiyorsa ve `B`, `C` ile bileşiyorsa,
`C`, `A`'yı nasıl etkiler?*

İki ayrı mekanizma geçerlidir:

- **Yetenek yüzeyi**: `A ⊗ B` içinde `A.exposes` kaynağından gelip
  `B.requires` tarafından tüketilen yetenekler iç devirlere dönüşür ve
  bileşik `exposes` listesinden düşer; `B`'nin yeniden sunmadığı
  yetenekler `B`'nin `Boundary` (`messages_in` / `messages_out`) sınırı
  arkasında kapsüllenmiş kalır.
- **Geçişli eş disiplini**: geçişli eş gezgini
  (`verum_kernel::arch_transitive::for_each_transitive_peer`, derinlik
  `32` ile sınırlandırılmıştır), çok adımlı yaşam döngüsü gerilemelerini
  ([`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024))
  ve çok adımlı temel düşürmelerini
  ([`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019))
  yakalamak için `composes_with` kenarları boyunca `A → B → C` yolunu
  yine de dolaşır.

Kapsülleme iç yetenekleri yukarı akış çağıranlarından gizler, ancak daha
zayıf temelleri veya kanıtlanmamış yaşam döngülerini geçişli denetim
gezgininden asla gizlemez.

## 9. composes_with ve CVE Yaşam Döngüsü {#9-composeswith-and-cve-lifecycle}

`composes_with` içinde bir eş bildirmek, [CVE](../cve/overview.md)
anlamında bir alıntı işlevi görür. Üç doğrudan ve geçişli sonuç ortaya
çıkar:

1. **Yaşam döngüsü sıralaması** — her doğrudan eş `B`'nin `Lifecycle`
   derecesi `≥ A`'nın derecesi olmalıdır (aksi halde `AP-009 LifecycleRegression`)
   ve derinliği `≥ 2` olan geçişli olarak erişilebilir her eş de benzer
   biçimde `rank ≥ A.rank` koşulunu sağlamalıdır (aksi halde
   `AP-024 TransitiveLifecycleRegression`). Herhangi bir etkin yaşam
   döngüsünden `[✗]` `Retracted` durumundaki bir cog'u alıntılamak
   `AP-033 RetractedCitationUse` tetikler.
2. **Temel uyumluluğu** — `B`'nin `Foundation` değeri `A`'nınkine eşit
   olmalı veya doğrudan onunla kapsanmalıdır (aksi halde doğrudan
   `AP-005 FoundationDrift`, geçişli olarak `AP-019 FoundationDowngrade`).
3. **Katman (stratum) kabul edilebilirliği** — her iki taraf da
   `MsfsStratum.LAbs` bildiremez (`AP-011 AbsoluteBoundaryAttempt`).

Dolayısıyla bileşim cebiri serbest bir monoit *değildir* — eksen başına
kabul edilebilirlik kurallarıyla kısıtlanmıştır.

## 10. İşletimselleştirme motoru — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

Yukarıdaki tartışma *bildirimsel* yüzeyi — `composes_with` alanını, kabul
edilebilirlik kurallarını ve korunum yasalarını — ele alır. ATS-V ayrıca
*işletimsel* yüzeyi, çekirdek tarafındaki `verum_kernel::arch_composition`
modülünü yansıtan Verum tarafı `core.architecture.composition` cog'u
olarak sunar.

İşletimsel yüzey şunları sunar:

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

Çekirdek motoru `verum_kernel::arch_composition::compose`, çok modüllü
zincirler boyunca `verum_kernel::arch_phase` içindeki
`verify_composition_chain` tarafından çağrılır
([`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)
tarafından yansıtılır). Bir zincirdeki her `(A, B)` adımı için
`compose(A, B)` dört ikili üstveri kuralını değerlendirir:

1. Yetenek akışı (`B.requires ⊆ A.exposes`, aksi halde `AP-018 MissingHandoff`).
2. Temel uyumluluğu (`directly_subsumed_by`, aksi halde `AP-005 FoundationDrift`).
3. Katman (tier) uyumluluğu (`tier_compatible_with`, aksi halde `AP-004 TierMixing`).
4. Katman (stratum) kabul edilebilirliği (her iki taraf da `LAbs` değildir, aksi halde `AP-011 AbsoluteBoundaryAttempt`).

Döngüsüzlük (`AP-003 DependencyCycle` ve
`CorpusInvariant.NoCircularDependencies`), tam `composes_with` çizgesinin
mevcut olduğu çizge ve corpus düzeylerinde zorunlu kılınır. Başarı
durumunda `compose`, `CompositionResult.Composed(merged_shape)` döndürür;
başarısızlık durumunda ise 46 örüntülük kanonik katalogdan
(`AP-001`..`AP-046`) kararlı kodlar taşıyan
`CompositionResult.Rejected(violations)` döndürür.

`compose` sağlanan mimari üstveriyi denetler; gerçeklenim gövdelerini
incelemez, davranışsal iyileştirmeyi kanıtlamaz veya çalışma zamanı
sahiplik karşılığını tesis etmez.

## 11. Çapraz başvurular {#11-cross-references}

- [Capability ilkesi](./capability.md) — bileşim içinden neyin aktığı.
- [Lifecycle ilkesi](./lifecycle.md) — bileşimin saygı duyması gereken
  derece disiplini.
- [Foundation ilkesi](./foundation.md) — bileşimin saygı duyması gereken
  meta-kuramsal profil.
- [Stratum ilkesi](./stratum.md) — bileşimin saygı duyması gereken
  mantıksal kabul edilebilirlik katmanı.
- [Boundary ilkesi](./boundary.md) — bileşimin geçişinin gerçekleştiği
  sınır trafiği disiplini.
- [Shape](./shape.md) — birleştirici taşıyıcı.
- [Corpus](./corpus.md) — cog'lar arası değişmezler ve geçişli eş gezgini.
- [Eşleniklikler](../adjunctions.md) — yeniden düzenleme çizgesindeki dört
  kanonik eşlenik çift.
- [İşletimselleştirme yüzeyi](../operationalisation.md) — saf-veri
  yardımcılarının ve sağlamlık sabitlerinin tam kataloğu.
- [Çapraz taraf sabitleme testleri](../cross-side-pin.md) — hizalama
  disiplini.
- [Anti-örüntü AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Anti-örüntü AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Anti-örüntü AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Anti-örüntü AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
