---
sidebar_position: 4
title: "CVE — Yedi kanonik sembol"
description: "Her Verum yapıtını sınıflandıran yedi glifli taksonomi: [T] [D] [C] [P] [H] [I] [✗]."
slug: "/tr/docs/architecture-types/cve/seven-symbols"
locale: "tr"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "3ae3b2ad64344617"
---

# CVE — Yedi kanonik sembol {#cve-seven-canonical-symbols}

## Belge CVE öz-uygulaması {#document-cve-declarations}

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

`Lifecycle`: `[D]` Tanım (yedi glif burada tanımlanır; alt akış yerleri
bu tanımları kullanır). Taraflar arası sabitleme testi:
`crates/verum_kernel/tests/k_arch_v_alignment.rs` içindeki
`pin_lifecycle_variants_aligned`.

Her Verum yapıtı, derli toplu bir glif olarak sunulan yedi kanonik CVE
durumundan tam olarak birini taşır. Bu glifler denetim raporlarında,
[`Lifecycle`](../primitives/lifecycle.md) ATS-V ilkelinde ve derleyici,
linter ve LSP tarafından üretilen tanılamalarda kullanılır.

Bu yedi glif, [CVE doğruluk tablosunun](./seven-configurations.md) *her*
üretken hücresini kapsar. Tabloda gösterilmeyen yapılandırmalar gözden
kaçırılmış değildir — bunlar geçişseldir veya uygulamada ulaşılamazdır
("doğrulanabilir ancak yapıcı olmayan" bir sav kararlı değildir).

## 1. Bir bakışta taksonomi {#1-the-taxonomy-at-a-glance}

| Glif | Varyant adı | C | V | E | Tek satırlık özet |
|---|---|---|---|---|---|
| `[T]` | Theorem (Teorem) | mevcut | mevcut | mevcut | Tam kapanış — kanıtlanmış, yürütülebilir, en güçlü sav. |
| `[D]` | Definition (Tanım) | mevcut | önemsiz | mevcut | Doğrudan kararla konulan sınır; kanıtlanacak bir şey yok. |
| `[C]` | Conditional (Koşullu) | koş. | koş. | koş. | Listelenen hipotezler altında kanıtlanmış. |
| `[P]` | Postulate (Postulat) | mevcut | harici | mevcut | Harici alıntı yoluyla kabul edilmiş. |
| `[H]` | Hypothesis (Hipotez) | kısmi | yok | yok | Olgunlaştırma planına sahip spekülatif sav. |
| `[I]` | Interpretation (Yorum) | yok | yok | yok | Yalnızca betimleyici; geçişsel durum. |
| `[✗]` | Retracted (Geri Çekilmiş) | yok/geçersiz | yok/geçersiz | yok/geçersiz | Geri çekilmiş; kayıt negatif örnek olarak tutulur. |

Ayrı bir eski durum olan `Obsolete` (`lifecycle_cve_glyph` tarafından
`"O"` olarak işlenir), "kullanımdan kaldırılmış, silinmesi planlanmış"
anlamı için korunur. `[✗]` Geri Çekilmiş durumundan *daha az* katıdır:
yapıt hala çalışır ancak yerini başka bir şeyin alması beklenir. Yeni
kodlar bilinçli geri çekmeler için `[✗]` tercih etmelidir.

### 1.1. E'nin (yürütülebilirlik) üç anlamı {#three-senses-of-e}

CVE-E ekseni, "yürütülebilir" sözcüğünün işlemsel olarak birbirinden
ayrı üç anlamını netleştirir — kanonik anlam ayrımı için bkz.
[three-axes §3.0](./three-axes.md#three-senses):

| Anlam | Anlamı | E için kanonik mi? |
|---|---|---|
| **Yapısal hazırlık** | Yapıt, uygun bir ortamda konuşlandırılabilir işleyen bir temsili kabul eder | Evet — E ekseni BUDUR |
| **Mevcut yürütme** | Yapıt şu anda üretimde çalışmaktadır | Daha güçlüdür — L0 olgunluğunu niteler, E ekseni DEĞİLDİR |
| **Olgu-sonrası kronik** | Geçmiş yürütmelerin birikmiş tarihçesi | §15 anti-kırılganlık kroniği için malzemedir, E ekseni DEĞİLDİR |

Verum tarafındaki `ExecutabilitySense` numaralandırması
(`core.architecture.types.ExecutabilitySense`) her üçünü de sunar;
sağlamlık sabitleme testi `executability_sense_canonical_unique`
(`core/architecture/types.vr`) bunlardan tam olarak birinin
(`StructuralReadiness`) CVE-E'ye dayanak oluşturmasını zorunlu kılar.
Anlamları birbirine karıştırmak bir söylem düzlemi çarpışmasıdır ve
sessiz denetim-kroniği kusurlarına yol açar (denetim "yürütülebilir"
okur ancak yapıt konuşlandırılabilir değildir veya tersi).

Yedi sembollü taksonomi, E'yi **yapısal hazırlık anlamında** ele alır:
bir `[T]` Teorem, yapıtın yalnızca "bugün çalışıyor" veya "dün çalıştı"
olmasını değil, konuşlandırılabilir olmasını gerektirir.

## 2. Lifecycle kısmi sıralaması {#2-the-lifecycle-poset}

Yedi sembol (artı eski `Plan` ve `Obsolete`), `rank` altında bir kısmi
sıralama oluşturur.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
anti-örüntüsü, yüksek dereceli bir yapıttan kesinlikle daha düşük
dereceli alıntılanan bir yapıta yapılan alıntıları reddetmek için bu
sıralamayı kullanır.

```text
  rank 6  [T] Theorem ─────────────────────────────────────┐
                                                            │
  rank 5  [D] Definition ── [C] Conditional ── (eşdeğer)   │
                                                            │
  rank 4  [P] Postulate                                    │
                                                            │
  rank 3  Plan (ATS-V eski — taahhüt edilmiş ama inşa edilmemiş)
                                                            │
  rank 2  [H] Hypothesis                                   │
                                                            │
  rank 1  [I] Interpretation                               │
                                                            │
  rank 0  [✗] Retracted ── [O] Obsolete ── (eşdeğer)       │
                                                            │
   ↑ yüksek dereceli bir yapıt yüksek dereceli bir yapıtı alıntılayabilir ┘
   ↓ yüksek dereceli bir yapıt düşük dereceli bir yapıtı ALINTILAMAMALIDIR
```

Bu kısmi sıralama tam sıralama değildir — `[D]` ve `[C]` eşdeğerdir
(derece 5) ve `[✗]` ile `[O]` eşdeğerdir (derece 0). Kısmi sıralama
içe aktarmalar, `mount` bildirimleri ve `composes_with` kenarları
boyunca korunur. Bir `[T]` cog'unun bir `[H]` cog'unu alıntılaması,
alıntılayan cog'un adını, alıntılanan cog'un adını ve derece farkını
içeren bir derleme zamanı `LifecycleRegression` tanılaması üretir.

## 3. Glif bazında belirtim {#3-glyph-by-glyph-specification}

### 3.1 `[T]` Teorem — tam CVE kapanışı {#3-1-t-theorem-full-cve-closure}

**Varyant:** `Lifecycle.Theorem(since)`

**CVE:** C ∧ V ∧ E — her üç eksen de pozitiftir.

**Kurucu:** açık, hesaplanabilir, birinci sınıf.
**Denetim:** algoritmik, sınırlı, çekirdek tarafından denetlenebilir.
**Yürütülebilir:** çalışma zamanı doğrulama geri dönüşü olmadan
çalıştırılabilir koda çıkarılır.

**Ne zaman kullanılır:** yapıt tamamen kanıtlanmıştır, kanıt güvenilir
çekirdek tarafından yeniden denetlenmiştir ve çalışma zamanı davranışı
belirtimle eşleşir. Verum'un yapabileceği en güçlü savdır. Bir
`Theorem` cog'u başka herhangi bir yaşam döngüsünden alıntılanabilir,
herhangi bir hedefe çıkarılabilir ve "güvenlik-kritik" etiketlemesi için
uygun olan tek yaşam döngüsüdür.

**İşlenmiş örnek:**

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

`@verify(certified)` dekorasyonu son-koşulu çapraz doğrulamalı doğrulama
motorlarıyla boşaltır, bir kanıt sertifikası dışa aktarır ve bunu
çekirdek üzerinden yeniden denetler. `Lifecycle.Theorem("v1.0")`
açıklaması (AT-2 / `AP-010` uyarınca zorunlu CVE-kapanışı alanlarıyla
birlikte) bu olguyu mimari katmanda sabitler.

### 3.2 `[D]` Tanım — doğrudan kararla sınır {#3-2-d-definition-boundary-by-fiat}

**Varyant:** `Lifecycle.Definition`

**CVE:** C ∧ trivial ∧ E — kurucu mevcuttur, denetim önemsizdir
(tanımların doğrulanacak bir içeriği yoktur), önemsiz anlamda
yürütülebilirdir (tanımlar kendilerine indirgenir).

**Ne zaman kullanılır:** yapıt bir *sınır* belirler — bir tür bildirimi,
bir yetenek ontolojisi girdisi, temel bir sabit. Kanıtlanacak bir teorem
yoktur; tanımın *kendisi* içeriktir.

**İşlenmiş örnek:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl`, bu kod tabanında veritabanı URL'si olmanın ne anlama
geldiğini tanımlar. Tanımın kendisi hakkında kanıtlanacak bir teorem
yoktur; bir `DatabaseUrl` üreten alt akış kodu iyileştirmeyi karşılamak
zorundadır, ancak tanımın kendi CVE durumu `[D]`'dir.

### 3.3 `[C]` Koşullu — hipotezler altında kanıtlanmış {#3-3-c-conditional-proven-under-hypotheses}

**Varyant:** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE:** C ∧ V ∧ E — *listelenen koşullara göre*. Koşulların dışında
yapıt tanımsızdır; içinde ise `[T]` Teorem olarak okunur.

**Ne zaman kullanılır:** kanıt, yapıtın kendisinin boşaltmadığı
varsayımlara dayanır — tipik olarak yetenek kısıtları, ortam
değişmezleri veya harici sağlamlık savları. Koşullar harfi harfine
listelenir; böylece alt akış denetçileri bunları çağrı noktasında
doğrulayabilir.

**İşlenmiş örnek:**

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

Fonksiyonun doğruluğu, `fs.realpath`'ın kanonik bir yol döndürmesi
koşuluna bağlıdır — bu, çevreleyen işletim sisteminin programa borçlu
olduğu bir özelliktir. Denetçiler koşulları harici olarak doğrular;
yapıtın kendisi `[C]`'dir.

### 3.4 `[P]` Postulat — alıntı yoluyla kabul edilmiş {#3-4-p-postulate-accepted-via-citation}

**Varyant:** `Lifecycle.Postulate(citation: Text)`

**CVE:** C ∧ external ∧ E — kurucu mevcuttur, denetim harici bir
güvenilir tabana devredilmiştir, yürütülebilirdir.

**Ne zaman kullanılır:** yapıt dahili bir kanıt *olmaksızın*, harici
bir alıntının gücüne dayanarak kabul edilir: hakemli bir makale,
yayımlanmış bir kanıt külliyatı, bir çekirdek boşaltım aksiyomu. Alıntı
zorunludur ve makine tarafından okunabilir olmalıdır.

**İşlenmiş örnek:**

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

Cog, içeriğinin kendisi güvenilir taban tarafından kabul edilen
çekirdeğin `K-Universe-Ascent` kuralına dayandığını bildirir.
`@framework(...)` özniteliğinin (`module` başlığının kendisine değil)
modül içindeki `axiom` / `theorem` / `lemma` / `corollary`
bildirimlerine eklendiğini unutmayın; böylece
`verum audit --framework-axioms` alıntılanan her öğeyi sıralar.

### 3.5 `[H]` Hipotez — planlı spekülasyon {#3-5-h-hypothesis-speculative-with-a-plan}

**Varyant:** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE:** C-kısmi ∧ V-yok ∧ E-yok — formülasyon mevcut olabilir ancak
denetim ve yürütülebilir biçim yoktur.

**Ne zaman kullanılır:** yapıt ekibin yaptığı bir *öngörü/bahistir* —
formüle edilmiş, güven dereceli (`Low` / `Medium` / `High`), ancak ne
kanıtlanmış ne de uygulanmıştır. Bir `[H]` yapıtı bir olgunlaştırma
planıyla eşleştirilir; çekirdek kataloğunda, plansız bir hipotez
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
uyarısını tetikler. (Mevcut ayrıştırıcı/derleyici geçişinde `@plan(...)`
henüz `DiagnosticContext.has_plan_attribute` içine bağlanmadığından
`AP-034` şu anda her `Lifecycle.Hypothesis` cog'u üzerinde tetiklenir;
`parse_lifecycle` ayrıca `Hypothesis(...)` varyantını
`ConfidenceLevel.Medium`'a, `Conditional(...)` varyantını boş bir koşul
listesine ve `Retracted(...)` varyantını `replacement: Maybe.None`
değerine normalleştirir.)

**İşlenmiş örnek:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

Cog etkin tasarım aşamasındadır. Üretim kodu bunu ALINTILAMAMALIDIR: bir
`[T]` Teoremden (derece 6) veya daha yüksek dereceli herhangi bir
cog'dan `[H]` (derece 2) alıntılamak `AP-009 LifecycleRegression` (ve
çok atlamalı zincirler `AP-024 TransitiveLifecycleRegression`) hatasını
tetikler.

### 3.6 `[I]` Yorum — yalnızca betimleyici {#3-6-i-interpretation-descriptive-only}

**Varyant:** `Lifecycle.Interpretation(reason: Text)`

**CVE:** C-yok ∧ V-yok ∧ E-yok — üç eksenden hiçbiri mevcut değildir.
Yapıt *yalnızca* betimleyici düz yazı olarak vardır.

**Ne zaman kullanılır:** *geçişsel* — yapıt yazıya dökülmüştür ancak henüz
daha yüksek durumlardan herhangi birinde yeniden ifade edilmemiştir.
Olgun külliyatlar sıfır `[I]` girdisi İÇERMELİDİR.
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035),
`strict: true` kipinde veya olgun bir külliyat içinde bildirilen bir cog
üzerindeki herhangi bir `[I]` açıklamasını işaretler; tanılama, yazarı
ya yükseltmeye (planlı `[H]`, koşullu `[C]` veya daha yükseği) ya da
açıklamayı kaldırmaya zorlar.

**Neden var olduğu:** erken mimari keşif sırasında bazı yapıtlar, C/V/E
mekanizmasının herhangi bir parçası gerçekleştirilmeden önce yazıya
dökülür. Durumu "yapılacak" ("todo") yerine `[I]` olarak adlandırmak,
ekibi ya onu açıkça olgunlaştırmaya ya da açıkça geri çekmeye zorlar —
`[I]`'den "üretimde" durumuna sessiz bir yol yoktur.

### 3.7 `[✗]` Geri Çekilmiş — geri alınmış {#37-retracted--withdrawn}

**Varyant:** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE:** uygulanamaz — yapıt geri çekilmiştir.

**Ne zaman kullanılır:** daha önce bildirilmiş bir yapıt çürütülmüş,
kullanımdan kaldırılmış veya değiştirilmiştir. Kayıt denetim kroniğinde
*negatif örnek* olarak korunur, ancak hiçbir etkin cog bir `[✗]`
yapıtını alıntılayamaz.

Bir `[✗]` açıklaması MUTLAKA şunları taşımalıdır:

1. Bir `reason` — neden geri çekildi? (çürütüldü, değiştirildi, kapsam
   dışı bırakıldı vb.)
2. İsteğe bağlı bir `replacement` — varsa, onun yerine geçen yapıtın
   kanonik adı.

Etkin bir yaşam döngüsünden bir `[✗]` cog'unu alıntılamak derleme zamanı
hatası üretir
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

## 4. Eski `Plan` ve `Obsolete` varyantları {#4-the-legacy-plan-and-obsolete-variants}

Geriye dönük uyumluluk için iki ek `Lifecycle` varyantı daha vardır:

- **`Plan(target_completion: Text)`** — "taahhüt edilmiş ancak henüz
  uygulanmamış" için ATS-V eski varyantı. `[P]` Postulattan farklıdır;
  `lifecycle_cve_glyph` değişmez `"Plan"` dizgisini döndürür (yedi
  sembollü alfabenin dışında). Yeni kodlar `[H]` Hipotezi (bir
  olgunlaştırma planıyla birlikte; `@plan(...)` özniteliğinin henüz
  `has_plan_attribute` içine bağlanmadığını unutmayın) veya saplama
  (stub) gerçekleştirimli `[D]` Tanımı tercih ETMELİDİR.
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** — "kullanımdan
  kaldırılmış, silinmesi planlanmış" için eski varyant
  (`lifecycle_cve_glyph` tarafından `"O"` olarak işlenir; çekirdek alanı
  `deprecation_reason`). `[✗]` Geri Çekilmiş durumundan farklıdır: yapıt
  hala çalışır ancak değiştirilmesi beklenmektedir. Tarihsel yapıtlar bu
  varyantı korur; yeni kullanımdan kaldırmalar `[✗]` tercih etmelidir.

Yedi kanonik glif *birincil* taksonomidir; eski varyantlar geçiş için
mevcuttur.

## 5. Yüzeyler genelinde glif gösterimi {#5-glyph-rendering-across-surfaces}

| Yüzey | `[T]` Teorem gösterimi |
|---|---|
| Kaynak kodu (Verum) | `Lifecycle.Theorem("v1.0")` |
| Tanılama iletisi | `[T]` |
| Çekirdek `verum_kernel::arch::Lifecycle::meta()` | `tag = "theorem"`, `cve_glyph = "T"`, `rank = 6` |
| Denetim külliyatı JSON (`--arch-corpus`) | `"lifecycle_tag": "theorem"` |
| LSP üzerine gelme (hover) (`verum_lsp/src/hover.rs`) | Henüz işlenmiyor (LSP hover şu anda `@arch_module` / `Lifecycle` gliflerini değil, öğe türlerini/belgelerini gösterir) |

`verum export` yalnızca `typed-ir` ve `owl2-fs` biçimlerini destekler
ve haricî kanıt yardımcısı teorem dışa aktarımını (`coq`, `lean`, `agda`,
`dedukti`, `metamath`) kapalı biçimde başarısız olarak `106` çıkış
koduyla reddeder (yalnızca soyut çekirdek kuralı şema kataloğu
`verum audit --kernel-soundness` tarafından ayrıca yayımlanır).

Gösterimler sürümler arasında kararlıdır. Kanonik glif belirteçleri
`"T"`, `"D"`, `"C"`, `"P"`, `"H"`, `"I"`, `"✗"` (Unicode ballot X,
U+2717), ayrıca eski `Obsolete` için `"O"` ve eski `Plan` için
`"Plan"`dır.

## 6. Bir cog'un CVE glifine programlı erişim {#6-programmatic-access-to-a-cog-s-cve-glyph}

**Rust çekirdek tarafında**, `verum_kernel::arch::Lifecycle`
`.cve_glyph() -> &'static str`, `.tag() -> &'static str` ve
`.rank() -> u8` yöntemlerini sunar (tümü
`verum_kernel::arch::Lifecycle::meta()` üzerinde ince yansıtmalardır).

**Verum stdlib tarafında**, `core.architecture.types`,
`ModuleShape.lifecycle` üzerinde eşleşen saf-veri fonksiyonları
`lifecycle_cve_glyph`, `lifecycle_tag` ve `lifecycle_rank`'i sunar:

```verum
mount core.architecture.types.{lifecycle_cve_glyph, lifecycle_tag};

let lifecycle = shape.lifecycle;
print(f"status: {lifecycle_cve_glyph(lifecycle)} ({lifecycle_tag(lifecycle)})");
// status: T (theorem)
```

Araçlar ve Verum tarafı tüketiciler, glifleri varyant adlarından yeniden
türetmek yerine bu kanonik erişimcileri çağırmalıdır. Tam `Lifecycle`
tür bildirimi ve yardımcı listesi için bkz.
[`core.architecture.types.Lifecycle`](../primitives/lifecycle.md).

## 7. Çapraz başvurular {#7-cross-references}

[Three-axes §5](./three-axes.md#5-cross-references) içinde tanıtılan
uzlaşım uyarınca ilişki belirteçleri:

- *çerçeve:* [Üç eksen](./three-axes.md) — yapılandırmaları bu yedi
  glifi üreten ortogonal C/V/E eksenleri.
- *çerçeve:* [Yedi yapılandırma](./seven-configurations.md) — her glifin
  altında yatan doğruluk tablosu semantiği.
- *iyileştirme:* [Yedi katman](./seven-layers.md) — nesne / kanıt /
  yöntem / temel / biçim / iletişim / çerçeve boyunca CVE çerçevesinin
  katmanlı uygulaması.
- *iyileştirme:* [İfade hijyeni](./articulation-hygiene.md) — öz-uygulama
  üzerinde CVE-L6 söylem düzlemi yasakları.
- *işlemselleştirme:* [primitives/lifecycle](../primitives/lifecycle.md)
  — bu glifleri taşıyan ATS-V `Lifecycle` ilkeli.
- *işlemselleştirme:* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
  ve [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
  — yaşam döngüsü sıralamasını tüketen anti-örüntüler.
