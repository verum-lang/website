---
sidebar_position: 8
title: "Stratum — mantıksal kabul edilebilirlik katmanı"
description: "MsfsStratum ilkelinin tanıtımı: bir cog'un mantıksal kabul edilebilirlik profili (LFnd / LCls / LClsTop / LAbs — inşacı / klasik / klasik+yansıma / mutlak). LAbs, AFN-T α uyarınca koşulsuz olarak kabul edilemez (AP-011)."
slug: "/tr/docs/architecture-types/primitives/stratum"
locale: "tr"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum — mantıksal kabul edilebilirlik katmanı {#stratum-logical-admissibility-stratum}

ATS-V'de **stratum (katman)**, bir cog'un **mantıksal kabul
edilebilirlik profilidir**: içeriğinin hangi akıl yürütme ilkelerini
kullanmasına izin verildiğini ve katman kafesi boyunca nasıl bileştiğini
belirler. Stratum ilkelinin yanıtladığı soru şudur: *"bu cog ne kadar
mantıksal taahhüt taşıyor?"*

:::info{title="Ad ödünç alma — 𝔐'nin MSFS katmanlandırması değil"}
`LFnd` / `LCls` / `LClsTop` / `LAbs` varyant adları MSFS'ten
([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781))
ödünç alınmıştır, ancak ATS-V katmanı **farklı bir şeyi** ölçer.
MSFS'in kendisinde katmanlar `𝔐` modül uzayının nesnelerini **role
göre** sınıflandırır — `L_Fnd` = Zengin temeller (R1)–(R5), `L_Cls` =
*sınıflandırıcılar* (M1)–(M5) (∞-kosmoslar veya Univalent Foundations
gibi üst-çerçeveler; "klasik sistemler" değil), `L_Cls^⊤` = maksimal
sınıflandırıcılar — oysa ATS-V katmanı bir cog'un *akıl yürütme
taahhüdünü* derecelendirir: inşacı → klasik → klasik + yansıma → mutlak.
İki merdiven yalnızca en tepede birbirine değer: `LAbs` burada kabul
edilemezdir *çünkü* AFN-T orada `L_Abs = ∅` olduğunu kanıtlar. Bir
teoremin makaleye sadık MSFS koordinatı için bkz.
[MSFS Koordinatı](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Artan mantıksal taahhüt sırasıyla dört katman:

| Katman | Etiket (`stratum_tag`) | Okuma | Kabul edilebilirlik (`stratum_is_admissible`) |
|--------|------------------------|-------|-----------------------------------------------|
| **`LFnd`** | `"l_fnd"` | Temel düzey — inşacı taban içeriği | `true` (varsayılan) |
| **`LCls`** | `"l_cls"` | Klasik düzey — klasik akıl yürütme ilkeleri | `true` |
| **`LClsTop`** | `"l_cls_top"` | Klasik-üst düzey — üst düzey yansımalı klasik akıl yürütme | `true` |
| **`LAbs`** | `"l_abs"` | Mutlak düzey — mutlak / yansımalı niceliklendirme | `false` — AFN-T α (MSFS Teorem 5.1) uyarınca **koşulsuz olarak kabul edilemez** |

## 1. Neden bir katmanlandırma? {#1-why-a-stratification}

MSFS disiplini, biçimsel temellerdeki temel bir sorunu ele alır:
kanıt-kuramsal güçte tırmandıkça daha güçlü akıl yürütme ilkeleri
kazanırsınız, ancak aynı zamanda daha güçlü üst-kuramsal taahhütler
de üstlenirsiniz. Açık katmanlandırma, güçlü içeriği *adreslenebilir*
tutarken nitelenmemiş bir iddianın olanaksız mutlak sınıra ulaşmasını
önler.

Verum'un `MsfsStratum` türü bu katmanlandırmayı birinci sınıf hale
getirir. Bir cog'un katmanı `@arch_module(stratum: ...)` içinde
bildirilir ve [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
ile bütün değişmezi [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim)
tarafından zorlanır.

## 2. Ayrıntılı olarak dört katman {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — temel {#2-1-lfnd-foundational}

Taban düzeyi. Buradaki içerik:

- Klasik aksiyomlar (LEM, AC) olmaksızın inşacı akıl yürütme kullanır.
- Her `Foundation` profili altında kabul edilebilir.

`shape_default_for_unannotated()` içinde varsayılan katmandır.
Uygulama ve standart kütüphane cog'larının çoğu `LFnd` düzeyinde kalır.

### 2.2 `LCls` — klasik {#2-2-lcls-classical}

Klasik düzey. Buradaki içerik:

- Klasik ilkeleri (LEM veya AC gibi) kullanabilir.
- Klasik temellerle (`ZfcTwoInacc`, `Cic`) doğal biçimde eşleşir.
- Salt inşacı temeller (`Hott`, `Cubical`) altında klasik varsayımlar
  açık koşullar veya köprüler olarak yalıtılmalıdır.

### 2.3 `LClsTop` — üst düzey yansımalı klasik {#2-3-lclstop-classical-with-top-level-reflection}

Klasik-üst düzeyi üst düzey yansımayı ekler — kabul edilebilir
merdivenin tepesindeki yansıma ilkeleri üzerinde akıl yürütme:

- Klasik ilkeleri yansıma kulesi yükümlülük kapatmasıyla (reflection-tower
  discharge) birleştirir (bkz. [yansıma kulesi](../../verification/reflection-tower.md)).
- ATS-V'deki en yüksek kabul edilebilir katmandır (`stratum_is_admissible(LClsTop) == true`).

### 2.4 `LAbs` — mutlak {#2-4-labs-absolute}

Mutlak düzey, AFN-T α'nın (MSFS Teorem 5.1) tekbiçimli olarak boş
(`L_Abs = ∅`) olduğunu kanıtladığı kısıtsız mutlak niceliklendirmeyi
temsil eder:

- `stratum_is_admissible(MsfsStratum.LAbs)` koşulsuz olarak `false`
  döndürür (`core.architecture.types` içindeki
  `stratum_l_abs_unique_inadmissible()` ve `verum_kernel::arch` içindeki
  `msfs_stratum_l_abs_is_inadmissible` tarafından sabitlenmiştir).
- `stratum: MsfsStratum.LAbs` bildirmek,
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  denetimini `Error` düzeyinde ve
  [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim)
  bütün değişmezini koşulsuz olarak başarısız kılar.

Bu varyant `MsfsStratum` içinde tam olarak şu nedenle vardır: mutlak
sınırı iddia etme girişimi sessizce yok sayılmak yerine temsil
edilebilir, ayrıştırılabilir ve denetleyici tarafından belirlenimci
olarak reddedilebilir olsun.

## 3. Katman kabul edilebilirlik denetimi {#3-the-stratum-admissibility-check}

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
(`verum_kernel::arch_anti_pattern::check_stratum_admissible`), bir cog
`stratum: MsfsStratum.LAbs` bildirdiğinde `Error` düzeyinde tetiklenir:

```verum
// HATA: ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs) tetikler
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

Tanı özeti:

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

Çözüm her zaman, cog'un gerçek akıl yürütme disipliniyle eşleşen
`{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` kümesinden
kabul edilebilir bir katman seçmektir.

## 4. `LAbs`'in neden geçersiz kılma yolu yoktur — yardımcılar ve bileşim {#4-why-labs-has-no-override-helpers-and-composition}

Katmanlar arası çağrıların (`@bridge_tier`) veya temeller arası
ek yerlerinin (`@framework(bridge_corpus, ...)`) aksine,
`MsfsStratum.LAbs` **hiçbir** geçersiz kılma özniteliği veya sertifika
kaçış kapısı kabul etmez: AFN-T α bu katmanın boş olduğunu kanıtlar,
bu nedenle hem tekil cog denetimi (`AP-011`) hem de tüm bütün denetimi
(`CorpusInvariant.NoLAbsClaim`) bunu koşulsuz olarak reddeder.

`verum_kernel::arch_composition` içindeki ikili bileşim
`compose(A, B)` boyunca:

- `A.stratum` veya `B.stratum` değerlerinden biri `LAbs` ise bileşim
  `AP-011 AbsoluteBoundaryAttempt` ile reddedilir.
- Aksi halde bileşik şekil, kabul edilebilir `LFnd < LCls < LClsTop`
  zinciri üzerindeki **alt sınır (meet)** (`min`) değerini alır:
  örneğin, bir `LFnd` cog'unu bir `LCls` cog'uyla bileştirmek `LFnd`
  verir.

`core.architecture.types` içindeki saf veri yardımcıları
(`verum_kernel::arch::MsfsStratum` üzerinde yansıtılır):

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`, `"l_cls"`,
  `"l_cls_top"`, `"l_abs"`.
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `LAbs` için `false`,
  `LFnd`, `LCls`, `LClsTop` için `true`.
- `stratum_l_abs_unique_inadmissible() -> Bool` — `LAbs`'in tek kabul
  edilemez varyant olduğunu doğrulayan sağlamlık sabiti.

## 5. MSFS koordinatı ve temel hizalama denetimleri {#5-the-msfs-coordinate-and-foundation-alignment-audits}

ATS-V'nin cog başına `(Foundation, MsfsStratum)` bildirimi, Verum'un
teorem düzeyindeki MSFS koordinatı düzeneğiyle birlikte çalışır:

- **`verum audit --arch-corpus`** açıklanmış her cog'u gezer, her
  cog'un `foundation` ve `stratum` etiketlerini raporlar ve külliyata
  bağlı anti-kalıp denetimlerini çalıştırır — bunlar arasında
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  (kabul edilemez `LAbs`) ile
  [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) /
  [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
  (cog'lar arası temel uyuşmazlıkları) yer alır. Gövde-vs-bildirilen
  temel denetimi olan
  [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
  derleyicinin `phase_ats_v` aşamasında çalışır (`verum audit --arch-corpus`
  komutunun `foreign_foundation_constructs` alanını boş bıraktığını
  unutmayın).
- **`verum audit --coord`**, **`--coord-consistency`** ve
  **`--no-coord`**, kanıt terimleri üzerinde teorem düzeyindeki
  `(Framework, ν, τ)` MSFS koordinatını hesaplar ve doğrular (bkz.
  [MSFS Koordinatı](../../verification/msfs-coord.md)).

Önerilen `(Foundation, Stratum)` eşleştirme disiplini:

| Temel | Katman | Tipik Yaşam Döngüsü |
|-------|--------|---------------------|
| `ZfcTwoInacc` | `LFnd` | Herhangi bir kabul edilebilir durum (`Definition`, `Conditional`, `Postulate`, CVE kapanışlı `Theorem`) |
| `ZfcTwoInacc` | `LCls` | Açık klasik varsayımlarla `Definition` / `Conditional` / `Theorem` |
| `ZfcTwoInacc` | `LClsTop` | Yansıma kulesi kapatması altında `Postulate` / `Conditional` |
| `Hott` / `Cubical` | `LFnd` | İnşacı univalent/kübik içerik |
| Herhangi biri | `LAbs` | **Yasaklı** (`AP-011` ve `CorpusInvariant.NoLAbsClaim`) |

## 6. Stratum ve kayıt karıştırma kalıbı {#6-stratum-and-the-register-mixing-pattern}

Stratum (`MsfsStratum`) ve
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) farklı,
birbirini tamamlayan denetimlerdir:

- **`MsfsStratum`**, `AP-011` ve `CorpusInvariant.NoLAbsClaim` tarafından
  zorlanan bir cog'un *mantıksal akıl yürütme taahhüdünü* derecelendirir
  (`LFnd` / `LCls` / `LClsTop` / yasaklı `LAbs`).
- **`AP-006 RegisterMixing`**, CVE L6 felsefe karşıtı kayıt yasağını
  (`verum_kernel::arch_anti_pattern::check_register_mixing`) uygular:
  biçimsel teoremler, cog hangi kabul edilebilir katmanda yer alırsa
  alsın, yük taşıyıcı gerekçe olarak yasaklı epistemik kayıtlara
  (`ForbiddenRegisterKind`: `AuthoritativeAppeal`, `Phenomenological`,
  `Traditional`, `Interpretive`, `OntologicalDeclaration`) atıf
  yapmamalıdır.

`LCls` veya `LClsTop` düzeyinde bile yük taşıyıcı gerekçeler yapısal
kalmalı, çekirdek tarafından kapatılmalı veya `@framework(...)`
aracılığıyla biçimsel olarak atıf yapılmalıdır.

## 7. Varsayılan katman davranışı {#7-default-stratum-behaviour}

Açık bir `stratum:` alanı olmayan cog'lar `shape_default_for_unannotated()`
aracılığıyla varsayılan olarak `MsfsStratum.LFnd` alır. Bu en tutucu
kabul edilebilir düzeydir — cog'lar varsayılan olarak inşacı kalır ve
gerektiğinde açıkça `LCls` veya `LClsTop` içine geçer.

## 8. İşlenmiş örnek — çok katmanlı proje {#8-worked-example-multi-stratum-project}

```verum
// LFnd katmanı: üretim kodu, inşacı taban
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// LCls katmanı: klasik teoremlerde kullanılan klasik içerik
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// LClsTop katmanı: üst düzey yansımalı klasik içerik
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

Bütün denetimi açıklanmış her cog'u gezer ve temelini, katmanını,
bağlamalarını (mounts) ve ihlal sayısını yazdırır:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

Cog başına bir satır yer alır ve `Stratum` sütunu kurallı etiketi
(`l_fnd`, `l_cls`, `l_cls_top`) gösterir. `target/audit-reports/arch-corpus.json`
dosyasından `stratum` alanını programatik olarak incelemek veya
toplamak için `--format json` geçirin.

Cog'ların büyük çoğunluğunu `LFnd` düzeyinde tutmak sağlıklı taban
çizgisidir; `LCls` veya `LClsTop` düzeyine çıkmak bilinçli ve açık
olmalıdır.

## 9. Çapraz başvurular {#9-cross-references}

- [Foundation ilkelinin tanıtımı](./foundation.md) — Stratum ile
  eşleştirilen üst-kuramsal profil.
- [Lifecycle ilkelinin tanıtımı](./lifecycle.md) — CVE 7 sembollü
  taksonomi.
- [Composition ilkelinin tanıtımı](./composition.md) — `LFnd < LCls < LClsTop`
  üzerinde alt sınır (meet) semantiği.
- [Corpus ilkelinin tanıtımı](./corpus.md) — `CorpusInvariant.NoLAbsClaim`.
- [Anti-kalıp AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —
  CVE L6 yasaklı epistemik kayıt atıfları.
- [Anti-kalıp AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —
  kurallı katman kabul edilebilirlik denetimi (`stratum ≠ LAbs`).
- [Anti-kalıp AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —
  gövde ile bildirilen temel hizalaması.
- [Doğrulama → MSFS koordinatı](../../verification/msfs-coord.md) —
  teorem düzeyindeki `(Framework, ν, τ)` MSFS koordinatı düzeneği.
- [Doğrulama → yansıma kulesi](../../verification/reflection-tower.md) —
  yansıma kulesi tanıları.
