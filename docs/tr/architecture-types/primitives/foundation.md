---
sidebar_position: 6
title: "Foundation — üst-kuramsal profil"
description: "Foundation ilkel öğesi: ZfcTwoInacc, Hott, Cubical, Cic, Mltt, Eff ve CustomFoundation — her cog kanıt külliyatının dayandığı temel profili bildirir."
slug: "/tr/docs/architecture-types/primitives/foundation"
locale: "tr"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation — üst-kuramsal profil {#foundation-meta-theoretic-profile}

ATS-V'de bir **temel (foundation)**, bir cog'un kanıt külliyatının
dayandığı üst-kuramsal profildir. Verum'un doğrulama mekanizması birden
fazla temeli kabul eder ve her çift kendiliğinden uyumlu değildir —
temelleri çelişen iki cog'u açık bir funktor köprüsü olmadan
birleştirmek
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005)
hatasını tetikler.

Foundation ilkel öğesi *"bu cog'un kanıt külliyatı hangi matematiksel
evrende yaşar?"* sorusunu yanıtlar. Temeller arası atıflar ve temel
profilleri `verum audit --framework-axioms`,
`verum audit --foundation-profiles`, `verum audit --framework-conflicts`
ve `verum audit --arch-corpus` komutlarıyla denetlenebilir.

## 1. Foundation varyantı {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (ad, çerçeve_külliyatı)
```

Altı kanonik profil artı özel bir kaçış kapısı (çekirdek tarafında
`verum_kernel::arch::Foundation::Custom { name, framework_corpus }`
olarak aynalanır):

| Foundation | Etiket (`foundation_tag`) | Anlamı | Tipik kullanım |
|------------|------------------------|---------|-------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Zermelo-Fraenkel küme kuramı + 2 kuvvetle erişilemez kardinal | Varsayılan. Verum'un çekirdek kuralları bu profil altında sağlamdır. |
| **`Hott`** | `"hott"` | Homotopi Tür Kuramı (Tekdeğerli Temeller) | Yüksek tümevarımsal türler, eşitlik-olarak-denklikler. |
| **`Cubical`** | `"cubical"` | Kübik Tür Kuramı | HoTT'un yol türlerinin hesaplamalı yorumu. |
| **`Cic`** | `"cic"` | Tümevarımsal Yapılandırmalar Hesabı | Coq/Rocq tarzı bağımlı tümevarımsal tür kuramı. |
| **`Mltt`** | `"mltt"` | Martin-Löf Tür Kuramı | Bağımlı tür kuramının sezgiselci çekirdeği. |
| **`Eff`** | `"eff"` | Etkin Topos | Hyland'ın gerçekleştirilebilirlik toposu (kurucu gerçekleştirilebilirlik anlambilimi). |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | Projeye özgü | Kayıtlı bir çerçeve külliyatına atıf yapan kullanıcı tanımlı temel. |

## 2. Varsayılan — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

`@arch_module(...)` bir temel belirtmediğinde derleyici varsayılan
olarak `Foundation.ZfcTwoInacc` seçer. Bu, şu özelliklerin kanıtlandığı
temeldir:

- Verum'un çekirdek kurallarının sağlam olduğu.
- Güvenilir taban çekirdeğinin evren hiyerarşisinin yorumlanabilir olduğu.
- Yansıma kulesinin sonlu yansıma tanılarının doğrulandığı.

### Etiket kullanım kuralı {#tag-usage-convention}

`Foundation` varyant türünün yedi kurucusu vardır, ancak `ZfcTwoInacc`
`core/` genelindeki — `core/math/hott.vr` ve `core/math/cubical.vr`
dahil — standart etikettir. Bu modüller HoTT ve kübik ilkeleri *dışa
açar*, ancak kendi `.vr` kaynakları Verum'un standart ZFC üst-kuramında
gerçekleştirilmiştir.

ZFC dışı kanonik varyantlar (`Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`),
kendi `.vr` anlambilimleri sağlamlık için o temelin aksiyomlarını
gerektiren cog'lara ayrılmıştır. `verum_kernel::arch_anti_pattern` içinde,
alıntılanan aksiyomlarla çelişen bir temel iddia etmek
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)
durumuna karşılık gelir (şu anda çekirdek testleri/yoklamaları içinde
çalıştırılmaktadır; `foundation_forgeries` henüz `phase_ats_v` veya
`verum audit --arch-corpus` tarafından doldurulmamaktadır).

## 3. Temel uyumluluk tablosu {#3-foundation-compatibility-table}

`foundation_directly_subsumed_by(src, target)` (`verum_kernel::arch::Foundation::directly_subsumed_by`
işlevini aynalar), açık bir köprü olmaksızın yalnızca özdeşliği ve iki
asimetrik kanonik kapsamayı tanır:

| `src` | `target` | Gerekçe |
|-------|----------|---------------|
| `F` | `F` (herhangi bir kanonik `F`) | Özdeşlik (yansıma) |
| `Mltt` | `Cic` | CIC, Martin-Löf Tür Kuramını kapsar (MLTT + tümevarımsal aileler) |
| `Hott` | `Cubical` | Kübik Tür Kuramı, Kitap HoTT'unu kapsar |

`foundation_directly_subsumed_by` bilerek **asimetriktir**:
`foundation_directly_subsumed_by(Cic, Mltt)` değeri `false`'tur ve
`foundation_directly_subsumed_by(Cubical, Hott)` değeri `false`'tur
(`core.architecture.types` içindeki `foundation_canonical_inclusions_hold()`
ile sabitlenmiştir).

`A` ve `B` cog'ları birleştirilirken `check_foundation_drift` (`AP-005`),
`compose(A, B)` ve `CorpusInvariant.FoundationConsistency` bu çifti ancak
`A.foundation == B.foundation` olduğunda veya iki yönden birinde doğrudan
kapsama geçerli olduğunda (`Mltt ↔ Cic`, `Hott ↔ Cubical`) kabul eder.
Tüm paradigmalar arası çiftler — örneğin `ZfcTwoInacc ↔ Hott`,
`ZfcTwoInacc ↔ Cic`, `ZfcTwoInacc ↔ Mltt` veya `CustomFoundation` içeren
herhangi bir çift — açık bir funktor köprüsü gerektirir.

## 4. Temelleri köprüleme — `@framework(bridge_corpus, ...)` ve `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

Uyumsuz temellerdeki iki cog'un birleştirilmesi gerektiğinde ATS-V,
temeller arası dikiş yerini iki öznitelik yüzeyi aracılığıyla belgeler:

1. `@framework(bridge_corpus, "...")` yoluyla **köprüleyici aksiyom veya
   teorem üzerindeki atıf işaretçisi**:

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. `@arch_corpus(foundation_bridges: [...])` yoluyla **külliyat düzeyinde
   köprü bildirimi** (`verum_kernel::arch_parse::parse_arch_corpus`
   tarafından ayrıştırılır; bu işlevin şu anda çekirdek birim testleri
   dışında derleyici/CLI çağırıcısı yoktur):

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

Mevcut denetleyici bağlantısına dair not:

- `@framework(bridge_corpus, "...")`, projenin makine tarafından
  okunabilir güvenilir sınırının bir parçası olarak
  `verum audit --framework-axioms` ve
  `verum audit --foundation-profiles` çıktılarında görünür ve denetçiler
  için yorumlama teoremini açık hale getirir.
- Bugün ne `check_foundation_drift` (`AP-005`) ne de
  `check_foundation_consistency` (`CorpusInvariant.FoundationConsistency`),
  `foundation_bridges` veya `@framework(bridge_corpus, ...)` temelinde
  uyumsuz temel çiftlerini bastırmaz; köprü duyarlı otomatik bastırma
  henüz derleyiciye veya CLI'a bağlanmamıştır.

## 5. Temeller neden önemlidir — sağlamlık sonuçları {#5-why-foundations-matter-soundness-consequences}

ATS-V'nin keyfi temeller arası bileşime izin vermek yerine temelleri açıkça
izlemesinin iki nedeni vardır:

### 5.1 Farklı temellerin uyumsuz aksiyomları vardır {#5-1-different-foundations-have-incompatible-axioms}

Voevodsky'nin tekdeğerlilik (univalence) aksiyomu `Hott` ve `Cubical`
içinde geçerlidir, ancak klasik `MlttUip` / `Cic` ortamlarındaki UIP
(özdeşlik kanıtlarının tekliği) ile uyumsuzdur. Tekdeğerliliğe bağımlı
bir cog'u, yalıtım veya açık bir köprü olmadan UIP'ye bağımlı bir cog ile
birleştirmek bir çelişki türetir.

Foundation ilkel öğesi sessiz paradigmalar arası bileşimi önler;
doğrudan kenarları
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) ile,
çok sekmeli zincirleri (`depth ≥ 2`) ise
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
ile yakalar.

### 5.2 Farklı temellerin farklı evren hiyerarşileri vardır {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` evrenleri iki kuvvetle erişilemez kardinal (`κ₁ < κ₂`)
aracılığıyla modellerken, `Cic`, `Mltt` ve `Hott` farklı birikimlilik ve
evren çokbiçimliliği disiplinleri taşır. Evren varsayımlarını açık bir
yorumlama olmaksızın temeller arasında karıştırmak sağlam olmayan evren
düzeyi akıl yürütmeye yol açar.

## 6. Temelleri ve çerçeve atıflarını denetleme {#6-auditing-foundations-and-framework-citations}

Dört `verum audit` bayrağı bir projenin temel yüzeyini inceler:

- **`verum audit --framework-axioms`** — `axiom`, `theorem`, `lemma` ve
  `corollary` bildirimlerine eklenen her `@framework(name, "citation")`
  işaretçisini çerçeve adına göre gruplayarak listeler:

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — her `@framework(...)`
  atıfını altta yatan mantıksal temeline
  (`verum_kernel::foundation_profile` içindeki `FoundationProfile`)
  göre sınıflandırır, temel başına sayıları ve çözümlenmemiş çerçeve
  adlarını yazdırır, uyumsuz çiftleri (örneğin UIP ⊥ tekdeğerlilik)
  işaretler ve `target/audit-reports/foundation-profiles.json` dosyasını
  yazar.
- **`verum audit --framework-conflicts`** — atıf yapılan farklı çerçeve
  adlarını bilinen uyumsuzluk matrisine karşı denetler ve çakışmalarda
  sıfır dışı çıkış koduyla sonlanır.
- **`verum audit --arch-corpus`** — ek açıklamalı her cog'un bildirdiği
  `@arch_module(foundation: ...)` etiketini cog'lar arası `AP-005` /
  `AP-019` ihlalleriyle birlikte
  `target/audit-reports/arch-corpus.json` içine raporlar.

## 7. Özel temeller {#7-custom-foundations}

Altı kanonik profilin dışında bir temel gerektiren projeler, Verum
tarafında `Foundation.CustomFoundation(name, framework_corpus)` değerini
oluşturur (`verum_kernel::arch::Foundation::Custom { name,
framework_corpus }` yapısını aynalar):

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

Özel temeller:

- Hem insan tarafından okunabilir bir `name` hem de bir
  `framework_corpus` atfı taşır ve `foundation_tag` üzerinden `"custom"`
  etiketini üretir.
- `foundation_directly_subsumed_by` açısından **opaktır** — başka bir
  temelle her bileşim açık bir köprü gerektirir.
- Açık bir `declarations.anchoring` alanı olmadan
  `Lifecycle.Theorem(...)` ile eşleştirildiğinde
  [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  uyarısını tetikler (çünkü özel temeller altı CHL etki alanı
  profilinin dışındadır).

**Ayrıştırıcı kısıtı:** `verum_kernel::arch_parse::parse_foundation`,
`@arch_module(foundation: ...)` içinde yalnızca altı kanonik çıplak
varyantı (`ZfcTwoInacc`, `Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`) kabul
eder. Özel bir temel altında çalışan cog'lar, programatik
`Foundation.CustomFoundation(...)` değerinin yanında dış külliyatlarına
`@framework(<corpus>, "<citation>")` aracılığıyla atıf yapar.

## 8. Temel karşıt örüntüleri {#8-foundation-anti-patterns}

Dört karşıt örüntü, bildirimler, gövdeler ve cog'lar arası graflar
boyunca temel disiplinini zorunlu kılar:

| Karşıt örüntü | Kapsam | Tetikleyici |
|--------------|--------|---------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | Doğrudan bileşim | Temelleri ne eşit ne de doğrudan kapsanan (`Mltt → Cic`, `Hott → Cubical`) iki cog'u köprü olmadan birleştirmek |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | Çok sekmeli (`depth ≥ 2`) | Geçişli `composes_with` zincirinin köprü olmadan uyumsuz bir temele ulaşması |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | Bildirim ↔ atıf | Bildirilen `Shape.foundation` değerinin alıntılanan çerçeve aksiyomlarıyla çelişmesi (çekirdek yüklemi testler/yoklamalar tarafından çalıştırılır; `foundation_forgeries` henüz derleyici/CLI içine bağlanmamıştır) |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | Bildirim ↔ gövde | Gövdenin `Shape.foundation` tarafından doğrudan kapsanmayan yabancı bir temelden yapılara atıf yapması |

Buna ek olarak, [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
altı CHL etki alanı temelinin dışındaki her `[T]` `Theorem` cog'unun
`declarations.anchoring` alanını açıkça bildirmesini gerektirir.

## 9. Çözümlü örnek — çok temelli proje {#9-worked-example-multi-foundation-project}

ZFC tabanlı bir üretim cog'unu, HoTT tabanlı bir araştırma cog'unu ve
açık bir külliyat köprüsünü bir araya getiren bir proje:

```verum
// Üretim cog'u — ZFC tabanlı
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Araştırma cog'u — HoTT tabanlı
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Köprü cog'u — açık çerçeve atfı
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` her cog'un bildirdiği temeli listeler
(köprüsüz temeller arası eşleri `AP-005` / `AP-019` aracılığıyla
işaretler); `verum audit --framework-axioms` ve
`verum audit --foundation-profiles` ise yük taşıyan
`@framework(bridge_corpus, ...)` atfını ortaya çıkarır.
(`@arch_corpus(foundation_bridges: ...)` çekirdek testlerinde
`verum_kernel::arch_parse::parse_arch_corpus` tarafından ayrıştırılır
ve henüz CLI'da `AP-005` bastırmak üzere bağlanmamıştır.)

## 10. Çapraz başvurular {#10-cross-references}

- [Lifecycle ilkel öğesi](./lifecycle.md) — Foundation ile birlikte
  bileşen CVE 7 sembollü taksonomi.
- [Stratum ilkel öğesi](./stratum.md) — Foundation ile eşleştirilen
  mantıksal kabul edilebilirlik katmanı.
- [Shape](./shape.md) — bütüncül taşıyıcı.
- [Karşıt örüntü AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Karşıt örüntü AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019).
- [Karşıt örüntü AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Karşıt örüntü AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026).
- [Doğrulama → çerçeve aksiyomları](../../verification/framework-axioms.md)
  — `@framework(...)` atıf ve envanter mekanizması.
- [Doğrulama → yansıma kulesi](../../verification/reflection-tower.md)
  — Foundation'ın katıldığı üst-kuramsal hiyerarşi.
