---
sidebar_position: 5
title: "Lifecycle — CVE 7 sembollü taksonomi"
description: "Verum'un her mimari yapıtın olgunluğunu nasıl kodladığı: yedi kanonik CVE simgesine eşlenen dokuz varyant."
slug: "/tr/docs/architecture-types/primitives/lifecycle"
locale: "tr"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle — CVE 7 sembollü taksonomi {#lifecycle-cve-7-symbol-taxonomy}

Her Verum cog'u `ModuleShape.lifecycle` (çekirdek `Shape.lifecycle`)
değerini bildirir — bu, yapıtın [CVE yedi sembollü
taksonomisi](../cve/seven-symbols.md) içindeki konumudur. Bildirim;
denetim mekanizması, linter, derleyicinin karşıt örüntü kataloğu ve hem
geliştiriciye hem de denetçiye dönük görünümleri üreten çift hedefli
yüzey tarafından okunur.

Bu sayfa işlemsel başvurudur. Yedi sembolün arkasındaki kavramsal öykü
için [CVE — Kurucu / Doğrulanabilir / Yürütülebilir](../cve/overview.md)
sayfasını, kanonik simge tablosu için [CVE — yedi kanonik
sembol](../cve/seven-symbols.md) sayfasını okuyun. Bu sayfa her ikisini
de varsayar.

## 1. Lifecycle varyantı {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Dokuz varyant — bunların yedisi kanonik CVE simgelerine karşılık gelir;
ikisi (`Plan` ve `Obsolete`) geriye dönük uyumluluk için korunan ATS-V
eski varyantlarıdır.

| Varyant | CVE simgesi (`lifecycle_cve_glyph`) | Etiket (`lifecycle_tag`) | Sıra (`lifecycle_rank`) | Olgun külliyatta kabul edilir mi? |
|---------|-----------------------------------|-----------------------|-------------------------|---------------------------|
| `Theorem(since)` | `[T]` (`"T"`) | `"theorem"` | 6 | evet (eksiksiz CVE kapanışı gerektirir) |
| `Definition` | `[D]` (`"D"`) | `"definition"` | 5 | evet |
| `Conditional(conditions)` | `[C]` (`"C"`) | `"conditional"` | 5 | evet |
| `Postulate(citation)` | `[P]` (`"P"`) | `"postulate"` | 4 | evet |
| `Plan(target_completion)` | `"Plan"` (eski) | `"plan"` | 3 | ek açıklamasız olduğunda eski varsayılan |
| `Hypothesis(confidence)` | `[H]` (`"H"`) | `"hypothesis"` | 2 | çekirdek `@plan(...)` gerektirir (`AP-034`, şu anda derleyici/CLI içinde koşulsuz olarak tetiklenir) |
| `Interpretation(reason)` | `[I]` (`"I"`) | `"interpretation"` | 1 | hayır — `strict: true` içinde yasaktır (`AP-035`; külliyat bayrağı bağlı değil) |
| `Retracted(reason, repl)` | `[✗]` (`"✗"`) | `"retracted"` | 0 | hayır — atıf yapmak `AP-033` üretir |
| `Obsolete(reason, repl)` | `[O]` (`"O"`, eski) | `"obsolete"` | 0 | hayır — kaldırmadan önce değiştirin |

## 2. Bildirim yerleri {#2-declaration-sites}

Bir cog, Lifecycle'ı yalnızca bir kez, `module …;` deyimi üzerindeki
`@arch_module(...)` özniteliğinde bildirir:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

İki doğal sonuç:

1. **Cog başına tek Lifecycle.** Lifecycle modül düzeyinde bir
   iddiadır, işlev başına bir öznitelik değildir. İşlev düzeyinde
   doğrulama ayrıntı düzeyi `@verify(strategy)` (doğrulama merdiveni) ile
   ifade edilir. (`verum_kernel::arch_parse::parse_lifecycle` içinde
   `Hypothesis(...)` şu anda `ConfidenceLevel.Medium` değerine
   normalleştirilir, `Conditional(...)` koşullar listesini boş olarak
   normalleştirir ve `Retracted(...)` ise `replacement` alanını
   `Maybe.None` olarak normalleştirir; `@plan(...)` henüz
   `DiagnosticContext.has_plan_attribute` içine ayrıştırılmamaktadır.)
2. **Varsayılanlar ve katılık.** `@arch_module(...)` içinde `lifecycle`
   atlandığında `shape_default_for_unannotated()` bunu varsayılan olarak
   `Lifecycle.Plan("unspecified")` değerine ayarlar. `strict: true`
   belirlendiğinde ayrıştırıcı eksiksiz CVE kapanışı (`cve_closure` veya
   üç düz `cve_closure_*` alanı) gerektirir, `AP-035`
   `Lifecycle.Interpretation` değerini reddeder, `AP-037`
   `declarations.purpose` alanını zorunlu kılar ve `Lifecycle.Theorem(...)`
   için `AP-038` `declarations.substrate` alanını gerektirir.

## 3. Lifecycle sıralaması ve atıf disiplini {#3-lifecycle-ordering-and-citation-discipline}

`Lifecycle` üzerindeki kısmi sıralama, mimari denetleyicide *yük
taşıyıcıdır*.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
her doğrudan atıf üzerinde tek bir katı sıra eşitsizliğini zorunlu
kılar:

> Sırası `R` olan bir Lifecycle'a sahip bir cog, yalnızca sırası
> `≥ R` olan Lifecycle'a sahip cog'lara atıf yapabilir (ihlaller
> `citing.lifecycle.rank() > cited.lifecycle.rank()` olduğunda tetiklenir).

Sıra düzeni şöyledir:

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

Sıralama kümesinin sonuçları:

- Bir `[T]` `Theorem` cog'u (sıra 6), `[T]` cog'larına (sıra 6) atıf
  yapabilir; kesin olarak daha düşük sıradaki herhangi bir cog'a
  (örneğin 5'teki `[D]`/`[C]`, 4'teki `[P]` veya 2'deki `[H]`) atıf
  yapmak `AP-009`'u tetikler.
- Bir `[D]` `Definition` veya `[C]` `Conditional` cog'u (sıra 5), `[T]`
  (6), `[D]` (5) veya `[C]` (5)'e atıf yapabilir; ancak `[P]` (4), `Plan`
  (3), `[H]` (2), `[I]` (1) veya `[✗]`/`[O]` (0)'a atıf yapamaz.
- Bir `[P]` `Postulate` cog'u (sıra 4), sıra `≥ 4` olanlara atıf
  yapabilir ve kısmi sıralama boyunca bu şekilde devam eder.

Yaygın bir tuzak *geçişli* yaşam döngüsü gerilemesidir: `A` cog'u (sıra
6) `B` cog'una (sıra 6) atıf yapar, o da `C` cog'una (sıra 2 `[H]`) atıf
yapar. Doğrudan `A → B` kenarı `AP-009`'u sağlar, ancak 2 sekmeli
`A → B → C` zinciri `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`
üzerinden
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
hatasını tetikler.

## 4. Varyantlara göre işlemsel kılavuz {#4-variant-by-variant-operational-guide}

Her varyantın *ne zaman kullanılacağına*, *hangi ek özniteliklerin
ekleneceğine* ve *nasıl olgunlaştırılacağına* ilişkin önerilen bir
disiplini vardır.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Ne zaman:** Cog tamamen kanıtlanmış, doğrulama iddiaları bildirilen
`VerifyStrategy` düzeyinde karşılanmış ve üç CVE ekseninin tümü
(Kurucu, Doğrulanabilir, Yürütülebilir) kapatılmış olduğunda.

**Eşlik eden öznitelikler:** Genel işlevlerde `@verify(certified)` (veya
başka bir güçlü strateji), eksiksiz `cve_closure` (`cve_closure:
CveClosure { ... }` kaydı ya da düz `cve_closure_C` /
`cve_closure_V_strategy` / `cve_closure_E` alanları) ve isteğe bağlı
olarak atıf yapılan dış sonuçlar için `@framework(...)` işaretçileri.
**Katı kipte**, cog ayrıca şunları da bildirmelidir:

- `declarations.purpose: Maybe.Some(Purpose { ... })` — denetimi
  sınırlayan bildirilen eşikler
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —
  bilişsel alt katman beyanı
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Maybe.Some(...)` — `Foundation`, altı CHL etki
  alanı profili `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  **dışında** olduğunda zorunludur
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**E ekseni anlamı.** Bir `[T]` Theorem, [CVE üç eksen
§3.0](../cve/three-axes.md#three-senses) uyarınca **`StructuralReadiness`**
anlamında E gerektirir. «Üretimde hâlihazırda çalışıyor»
(`CurrentExecution`) ve «geçmişte çalıştı» (`PostFactumChronicle`)
ayrı kavramlardır; bunları yapısal hazırlıkla karıştırmak bir düzlem
çarpışmasıdır.

**Uygulama.** Tam olarak kapatılmış bir CVE üçlüsü olmadan
`Lifecycle.Theorem(...)` bildirmek, `strict` bayrağından **bağımsız
olarak** `verum_kernel::arch_anti_pattern` içinde `Error` önem
düzeyinde [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010)
uyarısını tetikler (AT-2 kapanışı `check_theorem_cve_required_v`).
`CveIncomplete` karşılanmamış bir yükümlülük
(`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`) olarak sınıflandırıldığı
için olağan derleme bunu `ATS-V-AP-010` taşıyan bir uyarı olarak yüzeye
çıkarır ve kanıt borcu bağımlılar boyunca zincirlenmez; buna karşılık
`verum arch check --strict` ve `verum audit` bunu başarısızlığa yol
açan bir hata olarak ele alır (ve `strict: true`, ayrıştırma zamanında
üç CVE alanının tümünü zorunlu kılar). Standart kütüphane üstbilgilerinin
varsayılan olarak `Lifecycle.Definition` olmasının nedeni budur: bir
teorem iddiasında bulunmadan yüzeyini tanımlayan bir modül bunu dürüstçe
belirtir ve CVE kapanışıyla birlikte `Theorem` düzeyine yükseltilir.

**Olgunlaşma yolu:** Yok — `[T]` son durumdur. Bir `[T]`'yi *geri
çekmek* için `Lifecycle.Retracted(reason, Maybe.Some(replacement))`
durumuna geçin.

**Örnek:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Ne zaman:** Cog bir *sınır* oluşturduğunda — türler, yetenek ontolojisi
girdileri, yapılandırma sabitleri. Kanıtlanacak bir teorem yoktur;
içeriğin kendisi tanımlardır.

**Eşlik eden öznitelikler:** Protokol türetmeleri için `@derive(...)`,
FFI ile ilgili kayıtlar için `@repr(C)`.

**Olgunlaşma yolu:** Yok — `Definition` son durumdur. Sınır biçimsel
karşılama gerektiren teoremler kazanırsa, eksiksiz CVE kapanışı ile
birlikte `Conditional` veya `Theorem` düzeyine yükseltin.

**Örnek:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Ne zaman:** Cog *listelenen varsayımlar altında* kanıtlandığında.
Varsayımların dışında cog'un iddiaları geçerli olmaz. Kanıtlar dış
değişmezlere (işletim sistemi garantileri, donanım davranışları veya
açık protokol önkoşulları) dayandığında kullanışlıdır.

**Eşlik eden öznitelikler:** Koşullu özellikleri karşılayan işlevlerde
`@verify(formal)` (veya daha güçlüsü).

**Olgunlaşma yolu:** Koşulları karşılayın (`[T]`'ye taşıyın) veya
koşullar sağlanamıyorsa `[H]`'ye düşürün.

**Örnek:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

*(Not: `parse_lifecycle` şu anda `Lifecycle.Conditional(...)` yapısını
kabul eder ve ayrıştırılan `Shape` içinde boş bir koşullar listesi
saklar.)*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Ne zaman:** Cog iç kanıt *olmadan*, dış bir atıf gücüne dayanılarak
kabul edildiğinde: hakemli bir makale, yayımlanmış bir kanıt külliyatı
veya bir çekirdek karşılama aksiyomu.

**Eşlik eden öznitelikler:** `verum audit --framework-axioms` ve
`verum audit --arch-discharges` komutlarının listeleyebilmesi için
varsayılan aksiyomlar üzerinde `@framework(name, "citation")` veya
`@kernel_discharge("...")`.

**Olgunlaşma yolu:** Genellikle son durumdur. Bir postulatı
içselleştirmek (dış güveni iç kanıtla değiştirmek) için `[C]` veya
`[T]` düzeyine geçin ve çerçeve aksiyomu atfını kaldırın.

**Örnek:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(eski)* {#4-5-plan-targetcompletion-text-legacy}

**Ne zaman:** Taahhüt edilmiş, ancak henüz gerçekleştirilmemiş çalışma.
`[P]` Postulate'tan (dış atıf desteği taşır) ayrıdır. Ayrıca
`shape_default_for_unannotated()` içinde varsayılan `lifecycle` olarak
da kullanılır (`Lifecycle.Plan("unspecified")`).

**Neden korundu.** Mevcut `@arch_module(lifecycle: Lifecycle.Plan(...))`
bildirimleri geriye dönük uyumluluk için desteklenmeye devam etmektedir.

**Değiştirme kılavuzu.** Yeni kod, henüz biçimselleştirilmemiş niyet
için açık bir olgunlaşma planıyla eşleştirilmiş
`Lifecycle.Hypothesis(ConfidenceLevel.Medium)` kullanımını (`@plan(...)`
özniteliğinin henüz `DiagnosticContext.has_plan_attribute` içine
bağlanmadığını unutmayın), atıf yapılan varsayımlar için `Postulate`'ı
ve koşullu kanıtlar için `Conditional`'ı yeğlemelidir.

**Denetim muamelesi.** `Plan`, sıra `3` (2'deki `Hypothesis`'in üstünde
ve 4'teki `Postulate`'ın altında) ile `"plan"` etiketi / `"Plan"`
simgesi taşır. Tek başına bir hata tetiklemez; ancak daha yüksek sıralı
cog'lar (`Theorem`, `Definition`, `Conditional`, `Postulate`),
`AP-009 LifecycleRegression` tetiklemeden bir `Plan` cog'una atıf
yapamaz.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Ne zaman:** Henüz kanıtı veya testleri olmayan spekülasyon ya da etkin
tasarım. Çekirdek yüklemi `check_hypothesis_without_maturation_plan`
içinde `ctx.has_plan_attribute` olmayan bir `[H]` cog'u
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
uyarısını tetikler (katı kipte `Error`, esnek kipte `Warning`). Güncel
derleyici ve CLI geçişinde `@plan(...)` henüz `has_plan_attribute`
içine ayrıştırılmadığından, `AP-034` her `Lifecycle.Hypothesis` cog'unda
tetiklenir (ve `parse_lifecycle` ayrıştırılan güven düzeyini
`ConfidenceLevel.Medium` olarak normalleştirir).

**Eşlik eden öznitelikler:** `@plan(target: "...", milestones: [...])`
(`has_plan_attribute` içine bağlanana kadar belgeleme kuralı).

**Olgunlaşma yolu:** Cog olgunlaştıkça şuna geçin:

- Açık hipotezler altında bir kanıt mevcut olduğunda `Conditional(...)`,
- Tam CVE kapanışı ile koşulsuz bir kanıt mevcut olduğunda `Theorem(...)` veya
- Hipotez terk edilir ya da çürütülürse `Retracted(...)`.

**Örnek:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**Ne zaman:** Cog, üç CVE ekseninin tümü eksik olarak ve olgunlaşma
planı olmaksızın yazıldığında. *Yalnızca geçiş amaçlıdır*. Olgun bir
külliyat sıfır `[I]` girdisi içerir — her Interpretation gönderilmeden
önce ya daha yüksek bir duruma olgunlaşmalı ya da kaldırılmalıdır.

`strict: true` kipinde (veya çekirdek denetimlerinde `ctx.in_mature_corpus`
ayarlandığında — `phase_ats_v` ve `verum audit --arch-corpus` şu anda
`in_mature_corpus` değerini `false` olarak bıraktığından derleyici/CLI
yolunda bunu yalnızca `strict: true` tetikler) `Lifecycle.Interpretation(...)`
bildirmek
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
(`Error`) uyarısını tetikler ve `lifecycle_is_mature_corpus_forbidden`
yalnızca `Interpretation` için `true` döndürür.

**Olgunlaşma yolu:** Kanıtlayın (`→ [T]` / `[C]`), bir planla düşürün
(`→ [H]` + `@plan(...)`) veya silin.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Ne zaman:** Yapıt kasıtlı olarak geri çekildiğinde — çürütüldü,
kullanımdan kaldırıldı veya kapsam dışına çıkarıldı. Kayıt, denetim
tarihçesinde *olumsuz örnek* olarak korunur.

Geri çekilmemiş herhangi bir yaşam döngüsünden bir `[✗]` cog'una atıf
yapmak, atıf yapan cog'un sırasından bağımsız olarak `Error` önem
düzeyinde
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
uyarısını tetikler. (Bir `[✗]` cog'unun başka bir `[✗]` cog'una atıf
yapmasına tarihçe bağlantısı için izin verilir.)

**Örnek:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(Not: `parse_lifecycle` şu anda ilk dize argümanını `reason` olarak
yakalar ve `replacement` alanını `Maybe.None` olarak ayarlar.)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(eski)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Ne zaman:** Kullanımdan kaldırılmış ve kaldırılmak üzere planlanmış.
`[✗]` Retracted'dan daha az katıdır: çağıranlar geçiş yaparken yapıt
hâlâ çalışır ve ona atıf yapmak `AP-033`'ü tetiklemez (ancak daha yüksek
sıralı cog'ların sıra-0 bir `Obsolete` cog'una atıf yapması yine de
`AP-009 LifecycleRegression` tetikler).

**Değiştirme kılavuzu.** Yeni kod, açık geri çekmeler için
`Lifecycle.Retracted(reason, Maybe.Some(replacement))`, `[D]` sınır
modülleri için ise `Lifecycle.Definition` kullanımını yeğlemelidir.

## 5. Derleme zamanı denetimleri özeti {#5-compile-time-checks-summary}

Mimari tür denetleyicisi `verum_kernel::arch_anti_pattern` ve
`verum_kernel::arch_parse` içinde Lifecycle ile ilgili aşağıdaki
denetimleri zorunlu kılar:

| Denetim | Kod / Hata | Ne zaman tetiklenir |
|-------|--------------|---------------|
| Atıf yapan cog, atıf yapılan cog'dan kesin olarak daha yüksek sıraya sahip | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) (`ATS-V-AP-009`) | doğrudan atıf |
| Geçişli zincir (`depth ≥ 2`) daha düşük sıralı bir cog'a ulaşır | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) (`ATS-V-AP-024`) | geçişli eş yürüyüşü |
| Tam CVE kapanışı olmadan `Lifecycle.Theorem(...)` (veya CVE eksenleri eksik `strict: true`) | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) (`ATS-V-AP-010`) / `ArchParseError.MissingRequired` | bildirim / mimari denetim |
| Etkin cog bir `[✗]` `Retracted` cog'una atıf yapar | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) (`ATS-V-AP-033`) | doğrudan atıf |
| `has_plan_attribute` olmadan `[H]` `Hypothesis` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) (`ATS-V-AP-034`) | bildirim yeri (`@plan` bağlı olmadığından şu anda tüm `Hypothesis` cog'larında tetiklenir) |
| `strict: true` içinde (veya çekirdek `in_mature_corpus`) `[I]` `Interpretation` | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) (`ATS-V-AP-035`) | bildirim yeri (derleyici/CLI içinde `strict: true`) |
| `declarations.substrate` olmadan katı `[T]` `Theorem` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) (`ATS-V-AP-038`) | bildirim yeri |
| `declarations.anchoring` olmadan CHL dışı temel altında `[T]` `Theorem` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) (`ATS-V-AP-039`) | bildirim yeri |

Bunların tümü derleme veya denetim zamanında sıfır çalışma zamanı ek
yüküyle durağan olarak çalışır.

## 6. Denetim zamanı listeleme {#6-audit-time-enumeration}

`verum audit --arch-corpus` ek açıklamalı her cog'u gezer, külliyat
genelinde 46 karşıt örüntü denetiminin tümünü çalıştırır, cog başına bir
tablo yazdırır ve `target/audit-reports/arch-corpus.json` dosyasını
yazar (bu dosya her cog'un `lifecycle_tag`, `foundation`, `stratum`,
`mount_count` ve `violations` alanlarını kaydeder):

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

Aşağı akış arşivleme veya yaşam döngüsü dağılım sorguları için
yapılandırılmış JSON yükünü doğrudan standart çıktıya yaymak üzere
`--format json` seçeneğini geçirin.

## 7. Programatik erişim {#7-programmatic-access}

Her iki taraf da [`cross-side-pin`](../cross-side-pin.md) ile
sabitlenmiş hizalı saf veri erişimcileri sunar:

**Verum tarafı (`core.architecture.types`):**

- `lifecycle_tag(lc: Lifecycle) -> Text` — tek belirteçli etiket
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — kanonik simge
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle_rank(lc: Lifecycle) -> Int` — `AP-009` ve `AP-024`
  tarafından kullanılan `0..=6` tam sayı sırası.
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` —
  yalnızca `Interpretation(_)` ise `true`.

**Çekirdek tarafı (`verum_kernel::arch::Lifecycle`):**

- `lifecycle.meta() -> LifecycleMeta` — `{ tag, cve_glyph, rank }`
  döndüren tek doğruluk kaynağı.
- `lifecycle.tag()`, `lifecycle.cve_glyph()`, `lifecycle.rank()` ve
  `lifecycle.is_mature_corpus_forbidden()` — `meta()` üzerindeki
  izdüşümler.

## 8. Çapraz başvurular {#8-cross-references}

- [CVE genel bakış](../cve/overview.md) — evrensel doğruluk çerçevesi.
- [CVE — yedi kanonik sembol](../cve/seven-symbols.md) — simge
  başvurusu.
- [CVE — yedi katman](../cve/seven-layers.md) — Lifecycle'ın CVE'nin
  katmanlı uygulamasında oturduğu yer.
- [Shape](./shape.md) — Lifecycle'ın bir alanı olduğu bütüncül taşıyıcı.
- [Karşıt örüntü AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Karşıt örüntü AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [Karşıt örüntü AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [Karşıt örüntü AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Karşıt örüntü AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Karşıt örüntü AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
