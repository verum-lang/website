---
sidebar_position: 2
title: "CVE — üç eksen (C / V / E)"
description: "Yapıcı / Doğrulanabilir / Yürütülebilir: birleşimleri CVE yedi sembollü taksonomisini üreten üç bağımsız boyut."
slug: "/tr/docs/architecture-types/cve/three-axes"
locale: "tr"
canonicalId: "architecture-types/cve/three-axes"
canonicalSha256: "511a058c73c26184"
---

# CVE — üç eksen (C / V / E) {#cve-three-axes-c-v-e}

## Belge CVE öz-uygulaması {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "axis-by-axis specification of C, V, E with independence demonstration",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Tanım (üç ekseni tanımlar; kanıtlanacak bir teorem
değildir). §4'teki bağımsızlık gösterimi `[T]` Teoremdir (doğruluk
tablosunun her hücresi için bir tanık mevcuttur).

Yapıcı / Doğrulanabilir / Yürütülebilir (Constructive / Verifiable /
Executable) çerçevesi, üç ekseninin **bağımsızlığına** dayanır. Herhangi
bir eksen bir diğerinden türetilebilir olsaydı, çerçeve iki boyutlu bir
ızgaraya çökerdi; yedi kanonik durum da buna karşılık olarak dörde
çökerdi. Dolayısıyla bağımsızlık estetik değildir — çerçeveyi taşıyıcı
kılan yapısal özelliktir.

Bu sayfa her ekseni kesin olarak belgeler, tam mevcut/kısmi/yok aralığı
boyunca örnekler verir ve her anlamlı birleşimde yapıtlar sergileyerek
bağımsızlığı gösterir.

## 1. Eksen 1 — Yapıcı (C) {#1-axis-1-constructive-c}

Bir sav, dilin birinci sınıf bir varlık olarak işleyebileceği bir tanık
— bir değer, bir kanıt terimi, bir hesaplama nesnesi — üreten bir
yordam bulunduğunda **yapıcıdır**.

### 1.1 Yapıcılık aralığı {#1-1-range-of-constructiveness}

| Kip | Anlam | Verum yüzeyi |
|------|---------|---------------|
| **Mevcut** | Kurucu gerçekleştirilmiş; tanık hesaplanabilir. | `fn id<T>(x: T) -> T { x }` — çok biçimli birim fonksiyonu bir kurucudur. |
| **Kısmi** | Kurucu formüle edilmiş; tanık türü var ancak örneği sergilenmemiş. | `type Halts is (Program);` (kurucusu yok) |
| **Yok** | Kısmi bile olsa kurucu yok; sav salt betimleyicidir. | "Bu problem zordur." |

### 1.2 Yapıcılık neden önemlidir {#1-2-why-constructiveness-matters}

Bir tanık sergilemeden klasik olmayana ergi (reductio) ile kanıtlanan
bir teorem *doğrudur* ancak *yapıcı değildir*. Doğrulama bağlamında bu
ayrımın gerçek sonuçları vardır:

- `∃ x. P(x)` önermesinin yapıcı bir kanıtı, programın tanığı
  *kullanmasına* — onu çıkarmasına, göndermesine, çalıştırmasına — olanak
  tanır.
- Yapıcı olmayan bir kanıt programa tanığın var olduğunu söyler ancak
  onu elde etmenin hiçbir yolunu sunmaz.

Verum'un `verum extract` + program-çıkarım tasarımı yapıcılığa dayanır
(`verum extract` şu anda tam işlenmiş kanıt terimi çıkarımı gerçekleştirmek
yerine `@extract` / `@extract_witness` / `@extract_contract`
özniteliklerinden hedef başına kaynak iskeletleri — `.vr`, `.ml`, `.lean`,
`.v` — üretir). Yalnızca klasik kanıt içeriğine sahip bir `[T]` Teorem,
çalıştırılabilir koda indirgenmek yerine meta-kuramsal kalır.

### 1.3 Yapıcılık ve kanıt ilgililiği karşılaştırması {#1-3-constructiveness-vs-proof-relevance}

Yapıcılık, kanıt-ilgililiğinin önermeler-türler-gibidir (propositions-as-types)
disipliniyle *aynı şey değildir*. Önermesel olarak ilgili bir kanıt hala
klasik olabilir (dahili olarak LEM kullanarak); yapıcı bir kanıt
önermesel olarak ilgisiz olabilir (`Set`/`Type` yerine `Prop` içinde
kurulmuş).

Verum her iki ayrımı da bağımsız olarak taşır:

- Yapıcılık C ekseninde yaşar.
- Kanıt ilgililiği evren-düzeyi disiplininde (`Type vs Prop`) yaşar.

İki eksen çıkarım zamanında etkileşime girer: yapıcı + ilgili kanıtlar
temiz biçimde çıkarılır; yapıcı olmayan + ilgisiz kanıtlar hiç
çıkarılmaz. Tam çıkarım matrisi için bkz.
[doğrulama → program çıkarımı](../../verification/program-extraction.md).

## 2. Eksen 2 — Doğrulanabilir (V) {#2-axis-2-verifiable-v}

Bir sav, aday bir tanık verildiğinde onun savı karşılayıp
karşılamadığına karar veren etkili bir yordam — bir tür denetleyicisi,
bir çekirdek, bir kanıt-sertifikası yeniden oynatma mekanizması, bir
karar yordamı — bulunduğunda **doğrulanabilirdir**.

### 2.1 Doğrulanabilirlik aralığı {#2-1-range-of-verifiability}

| Kip | Anlam | Verum yüzeyi |
|------|---------|---------------|
| **Mevcut** | Algoritmik denetim, sınırlı süre. | `Int { self > 0 }` — otomatik doğrulama motoru örnekleri karara bağlar. |
| **Koşullu** | Yalnızca belirtilen varsayımlar altında etkilidir. | "Sonlanan girdilerde durma" — koşullu denetim. |
| **Harici** | Denetim güvenilir bir harici tabana devredilmiştir. | Yayımlanmış bir teoremi alıntılayan `[P]` Postulat. |
| **Yok** | Kısmi bile olsa denetim yok. | Yordam olmadan ileri sürülen bir sav. |

### 2.2 Doğrulanabilirlik denetim alt tabakasıdır {#2-2-verifiability-is-the-audit-substrate}

Doğrulanabilirlik önemlidir çünkü bir savın *denetimi*, doğrulayıcının
yeniden çalıştırılmasına bağlıdır. Yapıcı ancak doğrulanabilir olmayan
bir sav *yararlıdır* (tanık mevcuttur) fakat *denetlenemez* — hiçbir
üçüncü taraf, tanığı yeniden türetmeden bunu doğrulayamaz.

Verum'un `[T]` Teorem durumunun hem C hem de V gerektirmesinin nedeni
budur: teorem yapıcı olarak kanıtlanabilir OLMALI *ve* kanıt bir yordam
— tipik olarak bir kanıt sertifikasını yeniden oynatan güvenilir
çekirdek — tarafından yeniden denetlenebilir OLMALIDIR.

### 2.3 Doğrulayıcı hiyerarşisi {#2-3-the-verifier-hierarchy}

Verum'un `core.architecture.types` içindeki `VerifyStrategy` merdiveni
(kesin olarak sıralanmış dokuz strateji; tam `@verify(...)` dilbilgisi
merdiveni için bkz.
[doğrulama → kademeli doğrulama](../../verification/gradual-verification.md)),
tam olarak bir V hiyerarşisidir:

- `runtime` — doğrulanabilirlik "ifade çalışma zamanında çalışır"
  anlamındadır; en zayıf V.
- `static` — veri akışı düzeyinde denetimler; yalnızca tür düzeyi.
- `fast` — sınırlı otomatik boşaltım.
- `formal` — tam otomatik boşaltım; teslim edilen kod için tipik V.
- `proof` — çekirdek tarafından denetlenen taktik kanıtı.
- `thorough` / `reliable` / `certified` / `synthesize` — giderek daha
  güçlü V (`certified`, sertifika somutlaştırması ve çekirdek yeniden
  denetimi ekler).

Bir savın *en güçlü V'si*, onu kabul eden en güçlü stratejidir. Verum,
her yapıt için kaydedilen en güçlü stratejiyi raporlar — `formal`
stratejisini kabul eden bir sav bu şekilde kaydedilir, sessizce
`runtime` düzeyine düşürülmez.

## 3. Eksen 3 — Yürütülebilir (E) {#3-axis-3-executable-e}

Bir sav, kurucu savın ileri sürdüğü özelliği kaybetmeden çalıştırılabilir
makine koduna — bayt kodu, yerel makine kodu, GPU çekirdeği —
indirgendiğinde **yürütülebilirdir**.

### 3.0 Yürütülebilirliğin üç anlamı {#three-senses}

Günlük kullanımda "yürütülebilir" terimi, işlemsel olarak birbirinden
ayrı birkaç anlam taşır. Bunları birbirine karıştırmak, bir yapıtın
gerçek durumunu maskeleyen belirsiz yargıların tipik bir kaynağıdır.
CVE-E ekseni bu anlamlardan **birine** dayanır ve onu komşularından
ayırt etmelidir. Verum'un `ExecutabilitySense` numaralandırması
(`core.architecture.types.ExecutabilitySense`) her üçünü de sunar;
sağlamlık sabitleme testi `executability_sense_canonical_unique`
(`core/architecture/types.vr`) bunlardan tam olarak birinin
(`StructuralReadiness`) CVE-E'ye dayanak oluşturmasını zorunlu kılar.

| Anlam | İşlemsel anlamı | CVE-E için kanonik mi? |
|-------|---------------------|----------------------|
| **`StructuralReadiness`** | Yapıt, bildirilen sınıftaki herhangi bir ortamda konuşlandırılabilir işleyen bir temsili kabul eder. Mevcut yürütme olgusu değil, **yapıtın bir özelliği** olarak hazırlık durumu. | Evet — E ekseninin içeriği BUDUR. |
| **`CurrentExecution`** | Yapıt tam şu anda üretimde çalışmaktadır: program üretimde yürütülür, yasa mahkemede uygulanır, model isteklere hizmet verir. | Daha güçlüdür; tam L0 olgunluğunu ([yedi sembol](./seven-symbols.md) anlamında `[T]` Teorem) niteler, ancak E ekseni DEĞİLDİR. |
| **`PostFactumChronicle`** | Geçmiş yürütmelerin birikmiş tarihçesi: yürütme günlükleri, yapıtın tarihsel izi. | Anti-kırılganlık kroniği için malzemedir (bkz. [genel bakış §1.2 aşınmalar](./overview.md#three-erosions) ve [mimari revizyonlar kroniği](./architectural-revisions.md)), E ekseni DEĞİLDİR. |

**Tipik karıştırmalar.** *"Yapıt yürütülebilirdir çünkü bir zamanlar
yürütüldü"* (üçüncü anlam birinciyi gasp eder); *"yapıt yürütülebilirdir
çünkü şu anda çalışıyor"* (mevcut çalışma, yeni konuşlandırma için
yapısal hazırlık anlamına gelmeyebileceği halde ikinci anlam birinciyi
gasp eder); *"yapıt yürütülebilirdir çünkü ilke olarak yürütülebilir"* —
yapısal hazırlığın doğrulanması olmadan — içeriksiz retoriktir.

E ekseninin CVE denetimi her zaman **birinci** anlamı denetler: yapıtın
tanımına dayanarak, harici doğrulanamaz kaynaklara başvurmaksızın uygun
bir ortamda işleyen bir temsil inşa etmek veya konuşlandırmak mümkündür.
Kanonik formülasyondaki "işleyen temsil" budur.

Kanoniklik taşıyıcıdır: bir `[T]` Teorem, "şu anda çalışıyor" veya
"geçmişte çalıştı" olmasını değil, **yapısal hazırlığı** gerektirir.
Geçmiş yürütmeyi E'nin kanıtı olarak göstermek,
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
söylem düzlemi çarpışmasının tipik giriş noktasıdır — yapıt yeniden
konuşlandırılabilir olmadığı halde "yürütülebilir" okuyan bir denetim.

Verum yardımcısı `executability_sense_is_canonical_e` (çekirdek yöntemi
`verum_kernel::arch::ExecutabilitySense::is_canonical_e`'yi yansıtır), üç kurucusu arasından
yalnızca `StructuralReadiness`'in kanonik-E olduğunu doğrular:

| Kurucu              | `is_canonical_e()` |
|--------------------------|:-----------------:|
| `StructuralReadiness`    | `true`            |
| `CurrentExecution`       | `false`           |
| `PostFactumChronicle`    | `false`           |

```verum
// Verum side — declare the sense explicitly when it matters
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.cog.build",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum build",
    declarations: ShapeDeclarations {
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.cog;
```

### 3.1 Yürütülebilirlik aralığı {#3-1-range-of-executability}

| Kip | Anlam | Verum yüzeyi |
|------|---------|---------------|
| **Mevcut** | Kurucu, yerel hızda (denklik çıtası) yürütülen çalıştırılabilir bir yapıta çıkarılır. | `@extract(verum)` ile `@verify(formal)` bir fonksiyon. |
| **Önemsiz** | Yürütülebilirlik söz konusu değildir; sav bir tanım veya sınırdır. | `type X is …;` bildirimi. |
| **Yok** | Kurucu meta-kuramda vardır ancak çalıştırılabilir koda indirgenmez. | Kanıtları AC (Seçim Aksiyomu) kullanan birçok klasik matematik teoremi. |

### 3.2 Yürütülebilirlik doğrulamayı üretime indirir {#3-2-executability-lands-verification}

Yürütülebilirlik, doğrulamanın *üretime inmesini* sağlayan şeydir.
Yürütülebilir koda indirgenmeyen bir kanıt sertifikası sonsuza dek kanıt
külliyatında yaşar ancak çalışan programı asla etkilemez. Verum agresif
biçimde C-ve-V-ve-E-pozitif kanıtları tercih eder çünkü teslim edilenler
onlardır.

Verum'un [program-çıkarım boru
hattının](../../verification/program-extraction.md) yan bir özellik
değil birinci sınıf bir alt sistem olmasının nedeni de budur: çıkarım,
E eksenini işlemsel kılmak üzere tasarlanmıştır (tam işlenmiş kanıt terimi
alçaltması ayrı kalırken `verum extract` şu anda `@extract` özniteliklerinden
hedef başına `.vr`, `.ml`, `.lean` ve `.v` kaynak iskeletleri üretir).

### 3.3 Yürütülebilirlik ve verimlilik karşılaştırması {#3-3-executability-vs-efficiency}

Yürütülebilirlik ikilidir (program çalışıyor mu? evet/hayır). Verimlilik
buna diktir (ortogonaldir) — yavaş bir program hala E-pozitiftir. Verum
performansı [doğrulama → performans](../../verification/performance.md)
kapıları üzerinden ayrı bir ilgi alanı olarak izler.

## 4. Bağımsızlığın gösterilmesi {#4-demonstrating-the-independence}

Üç eksenin bağımsızlığı, her ilginç birleşimde yapıtlar sergilenerek
gösterilebilir.

| C | V | E | Glif | Gerçek dünya örneği |
|---|---|---|-------|--------------------|
| mevcut | mevcut | mevcut | `[T]` Theorem | Çıkarımlı bir `@verify(certified)` fonksiyonu. |
| mevcut | önemsiz | mevcut | `[D]` Definition | `type DatabaseUrl is Text { … };`. |
| koş. | koş. | koş. | `[C]` Conditional | Yalnızca POSIX konaklarında geçerli olan bir çekirdek sonucu. |
| mevcut | harici | mevcut | `[P]` Postulate | Joux 2009 alt sınırı, alıntılanmış ancak dahili hale getirilmemiş. |
| kısmi | yok | yok | `[H]` Hypothesis | `@plan(...)` özniteliğine sahip kanıtlanmamış bir tasarım fikri. |
| yok | yok | yok | `[I]` Interpretation | Gerçekleştirilmeyi bekleyen salt düz yazı taslağı. |
| mevcut | mevcut | yok | (nadir) | Çıkarım olmadan külliyatta sunulan kağıt-kalem kanıtı. |
| yok | mevcut | mevcut | (nadir) | Tanığı olmayan hesaplanabilir bir denetim — örn. bir çalışma zamanı doğrulaması. |
| mevcut | yok | mevcut | (nadir) | Çalışan ancak belirtimi olmayan kod — tipik "TODO: daha sonra kanıtla". |

"Nadir" satırlar gerçektir ancak yaygın değildir. Yedi kanonik glif
*yaygın* üretken birleşimleri kapsar; nadir birleşimler sahada mevcuttur
ancak tipik olarak projenin ömrü içinde kanonik yediden birine geçer.

Basit bağımsızlık testi: *iki eksende uzlaşan ve üçüncüde ayrışan iki
yapıt sergileyin.* Üç eksenin tümü bunu kabul eder, dolayısıyla üçü de
bağımsızdır.

## 5. Çapraz başvurular {#5-cross-references}

Her çapraz başvuru italik bir **ilişki belirteci** taşır:
*çerçeve* (bu sayfanın özelleştirdiği kanonik ifade),
*özelleştirme* (bu sayfanın içeriğinin daha özel bir durumu),
*iyileştirme* (kapsamı değiştirmeden ayrıntı ekler),
*örneklendirme* (bu sayfanın içeriğinin somut uygulaması),
*işlemselleştirme* (bu sayfanın içeriğini mekanize eder) veya
*sabitleme* (taraflar arası değişmez testi).

- *çerçeve:* [CVE genel bakışı](./overview.md) —
  [bilişsel alt tabaka bildirimi](./overview.md#substrate-disclosure) ve
  [biçimsel dayanak sınırı](./overview.md#anchoring-disclosure) dahil
  olmak üzere evrensel CVE mimari yasası.
- *özelleştirme:* [Yedi yapılandırma](./seven-configurations.md) — C/V/E
  üzerinde yedi üretken hücre üreten doğruluk tablosu.
- *özelleştirme:* [Yedi kanonik sembol](./seven-symbols.md) — C/V/E
  eksenlerinden türeyen glif taksonomisi.
- *iyileştirme:* [Yedi katman](./seven-layers.md) — aynı üç eksenin
  katmanlı uygulaması.
- *iyileştirme:* [İfade hijyeni](./articulation-hygiene.md) — CVE-L6
  öz-uygulama + CVE-AH bandı anti-örüntüleri.
- *çerçeve:* [Mimari revizyon kroniği](./architectural-revisions.md) —
  eksenlerin kendi evrimini yöneten L4 kroniği.
- *işlemselleştirme:* [Yaşam döngüsü ilkeli](../primitives/lifecycle.md)
  — yedi glifi taşıyan ATS-V ilkeli.
- *işlemselleştirme:* [Denetim protokolü](../audit-protocol.md) —
  bildirilen `Purpose` aracılığıyla sonlandırma (bkz.
  [genel bakış §4.3](./overview.md#purpose-disclosure)).
