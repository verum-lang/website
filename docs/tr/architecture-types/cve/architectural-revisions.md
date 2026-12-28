---
sidebar_position: 7
title: "CVE — mimari revizyon güncesi"
description: "§20.4 öz-uygulama güncesi — CVE mimari belirtiminin eleştiri altında nasıl evrildiği, kusurların nasıl kayıt altına alındığı ve kapsamına göre revizyonların L4 veya L2 katmanına nasıl işlendiği."
slug: "/tr/docs/architecture-types/cve/architectural-revisions"
locale: "tr"
canonicalId: "architecture-types/cve/architectural-revisions"
canonicalSha256: "29d313c6c0473d5b"
---

# CVE — mimari revizyon güncesi {#cve-architectural-revisions-chronicle}

## Belge CVE öz-uygulaması {#document-cve-declarations}

Bu sayfa yapısı gereği L4 düzeyinde öz-uygulamalıdır: CVE-L4
mimari yasasının evrim geçirdiği prosedürü belgeler ve bu prosedür
doğrudan bu belgenin kendisi üzerinde işler.

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "L4 chronicle of architectural revisions — record format + first/second entries + open invariants",
        k_min: CveThresholdK.FullWitness,        // her kusur kaydı §3 şemasını taşır
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "verum_kernel::arch::ArchitecturalDefect application",
        fixed_point:    "the CVE-L4 architectural law surviving repeated chronicle entries",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §20 self-application — the law's stable core under the revision operator"
        ),
    }),
}
```

`Lifecycle`: `[T]` Teorem (güncenin kendi §1 bölümü bu günce yapıtının
CVE kapanışını kanıtlar — aşağıda §1’e bakınız). `self_reference` bildirimi `Maybe.None` değildir çünkü bu belge kendi
altındaki operatörün sabit noktasıdır (**fixed point**).

Açık bir revizyon mekanizmasından yoksun bir CVE-L4 mimari yasası,
barındırdığı bilgi sisteminin evrilme hızıyla doğru orantılı olarak
dogmaya dönüşür. Katılaşmayı önlemek için CVE mimarisi, CVE-L5’teki
denetim güncesiyle simetrik olan ancak doğrudan mimari yasanın kendisi
üzerinde işleyen **açık bir revizyon prosedürünü** CVE-L4’te taşır
(bkz. [yedi katman](./seven-layers.md)).
Kusurlar mimariye karşı kayıt altına alınır, türüne göre
sınıflandırılır ve uygun katmanda çözüme kavuşturulur:

- **L4-revizyonu** — mimari yasanın kendisini değiştirir
  (bir bölümü yeniden yazar, açıklayıcı bir ilkel ekler, eksenleri
  yeniden ifade eder).
- **L2-iyileştirmesi** — mimari yasaya dokunmadan uygulama metodolojisi
  katmanını iyileştirir (bir anti-kalıp denetimi, bir çekirdek doğrulama
  çıktısı veya çift taraflı sabitleme ekler; bir eksen için alana özgü
  ölçütleri inceltir).

Bu sayfa güncenin yapısını, onu işlevsel kılan Verum tarafındaki
`ArchitecturalDefect` kaydını, ilk revizyondaki öz-uygulamayı
(önceki mimarideki yedi kusur, tümü L4’te çözüldü — aşağıda §4’e
bakınız) ve ikinci revizyonu (§16 ifade hijyeninin tipli bir bildirim
özelliği olarak işlevselleştirilmesi ve
[açık değişmez 4’ün](#open-invariant-4) kapatılması — aşağıda §7’ye
bakınız) belgeler.

## 1. CVE-kapalı bir yapıt olarak günce {#1-the-chronicle-as-a-cve-closed-artefact}

Mimari revizyon güncesi de bizzat CVE kapanışına tabidir:

- **K (Yapıcı / Constructive)** — kayıt biçimi eksiksiz biçimde
  belirtilmiştir (aşağıda §3’e bakınız) ve Verum tarafındaki
  `ArchitecturalDefect` kaydıyla birebir yansıtılır.
- **V (Doğrulanabilir / Verifiable)** — kaydedilen her revizyon,
  mimari yasanın öz-denetiminin üç taşıyıcı ölçütüne göre doğrulanır:
  1. **Üretkenlik.** İlkenin uygulanması CVE denetiminden geçen
     yapıtlar üretiyor mu? CVE’ye göre inşa edilen derlemler
     sistematik biçimde `[T]` olgunluğunda yapıtlar sunuyorsa, ilke
     üretkenliğini kanıtlamış demektir. CVE’ye bağlılık taahhüt eden
     sistemler `[I]` ihlalcileriyle doluyorsa, ilke gerçekte
     uygulanmıyor ya da yetersiz tanımlanmış demektir.
  2. **Eleştiri altında antifragilite.** Bu güncede kayıtlı bir dizi
     bağımsız denetim ve çürütme girişimi, mimariyi ya değişmeden
     bırakmalı ya da taşıyıcı çekirdeği yıkmadan iyileştirmelidir.
     Her eleştiri önemli bir parçayı yıkıyorsa, ilke kararsızdır.
  3. **Katmanlaşma minimalliği.** Yedi katman ve üç eksen, katmanlar
     arası sızıntı olmadan yapıtların temiz ayrışımını sağlamalıdır.
     Kusurlar sistematik olarak tek bir katmanda yerelleşemiyorsa,
     ilke gereksiz veya eksik kategoriler taşıyor demektir.
- **E (Yürütülebilir / Executable)** — çözüm prosedürü L3
  meta-metodolojik yönlendirmesi üzerinden yürütülebilir: L4-revizyonu
  olarak sınıflandırılan kusurlar mimari yasayı değiştirir;
  L2-iyileştirmesi olarak sınıflandırılan kusurlar L4’e dokunmadan
  metodoloji katmanını değiştirir. Verum tarafındaki
  [`AntiPatternCode` listesi](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  (`core.architecture.anti_patterns.AntiPatternCode`)
  ve [`ArchitecturalDefect` kaydı](#defect-record)
  (`core.architecture.types.ArchitecturalDefect`) prosedürü
  makine tarafından işlenebilir kılar.

Bu durum mimari yasanın özyinelemesini kapatır: yasanın evrimi,
dış bir otoriteye başvurmaksızın bizzat kendisi tarafından yönetilir.

Mimari yasanın doğrulanması, nesne düzeyindeki teoremlerin
doğrulanmasından farklı bir katmana aittir. Nesne düzeyindeki iddialar
(teoremler, programlar, yasalar) tam CVE⁺-kapanışına tabidir. Mimari
yasalar ise — diğer yapıtların kapanışının **kendilerine göre**
ölçüldüğü yasalar — biçimsel doğrulamaya değil, **işlemsel
doğrulamaya** (yukarıdaki 1–3 ölçütleri) tabidir. Bu bir muafiyet
veya boşluk değildir; mimarinin kendi katmanı (L4) üzerinde doğru
bir **öz-yerelleştirmesidir**. L4 içinde farklı olgunluk ölçütleri
geçerlidir: işlemsel üretkenlik, araç-değişmezliği, olgun sistemler
üretebilme yeteneği. CVE mimarisi bu ölçütleri karşılar.

Bu tür işlemsel doğrulama mimari yasalar için tipiktir (örneğin
ISO/IEC/IEEE 15288 bir teoremle değil, endüstriyel pratikle
doğrulanır). Yeterince zengin bir meta-kategoride CVE’nin bir
L0-teoremi olarak gelecekte biçimselleştirilmesi mümkündür (bilgi
yapıtları kategorileri arasındaki morfizmler hakkında kategori
kuramsal bir ifade). Böyle bir biçimselleştirme, özgün sistemdeki
L4 rolünü iptal etmeden daha zengin bir sistemde CVE’yi L4’ten L0’a
yükseltir. Bu tipik bir örüntüdür: bir sistemin meta-iddiaları daha
zengin bir sistemde nesne hâline gelir.

## 2. Kusur türü sınıflandırması {#defect-kinds}

Kayıtlı her kusur, dört kanonik türden birini taşır
(`core.architecture.types.DefectKind` /
`verum_kernel::arch::DefectKind`):

| Tür | Varyant | Semantik |
|---|---|---|
| **Yanlış ret** | `DefectKind.FalseRejection` | İlke, pratiğin olgun ve dayanıklı olduğunu gösterdiği yapıtları sistematik olarak reddeder. İlkenin yüklemlerinin aşırı katı olduğunun kanıtıdır. |
| **Yanlış kabul** | `DefectKind.FalseAcceptance` | İlke, sonradan kararsız olduğu ortaya çıkan yapıtları sistematik olarak olgun statüsüne kabul eder. İlkenin yüklemlerinin yetersiz sıkılıkta olduğunun kanıtıdır. |
| **Katmanlar arası sızıntı** | `DefectKind.InterLayerLeak` | Yedi katmanlı katmanlaşmanın tek bir katmanında yerelleştirilemeyen kusur — mevcut katmanlaşmanın aşırı kaba, aşırı ince veya yanlış bölünmüş olduğunun kanıtıdır. |
| **Diğer** | `DefectKind.OtherDefect(reason)` | Üç kanonik türün dışındaki kusurlar; triyaj için serbest biçimli bir açıklama taşır. |

Tür, çözüm yolunu belirler. Yanlış ret ve yanlış kabul kusurları
genellikle L4’te çözülür (yüklem hatalıdır); katmanlar arası sızıntı
kusurları genellikle L2’de çözülür (metodoloji katmanının katman
sınırlarını okuması hatalıdır) ancak katmanlaşmanın kendisi revizyon
gerektiriyorsa L4’e yükselebilir.

## 3. `ArchitecturalDefect` kaydı {#defect-record}

```verum
public type ArchitecturalDefect is {
    short_name: Text,            // kısa tanımlayıcı
    arch_version: Text,          // hakkında bildirim yapılan mimari sürümü
    submitted_on: Text,          // mutlak tarih (ISO biçimi)
    submitter: Text,             // bildirenin tanımlayıcısı
    kind: DefectKind,            // FalseRejection | FalseAcceptance |
                                 // InterLayerLeak | OtherDefect(Text)
    witness_artefact: Text,      // kusuru gösteren somut bir yapıta
                                 // işaretçi
    application_context: Text,   // kusurun ortaya çıktığı alan ve görev
    observed_result: Text,       // ne oldu
    expected_result: Text,       // doğru olan ne olurdu
    proposed_resolution: Resolution, // L4Revision | L2Refinement |
                                     // OtherResolution(Text)
};
```

Rust tarafındaki karşılığı `verum_kernel::arch::ArchitecturalDefect`
olup `crates/verum_kernel/tests/k_arch_v_alignment.rs` içindeki
`pin_architectural_defect_format` tarafından sabitlenmiştir.

## 4. İlk günce girdisi — öz-uygulama {#first-entry}

Mimarinin kendi revizyon prosedürü ilk olarak mimarinin kendisi
üzerinde uygulandı. Önceki revizyona (v0.3) karşı yedi kusur kayıt
altına alındı ve bu günce aracılığıyla çözülerek v0.4 üretildi.
Disiplini örneklemek amacıyla ilk kusur tam kayıt biçiminde
verilmiştir; kalan altısı özet biçimde sunulmuştur (her bir durumdaki
§3’e göre tam kayıt alanları özet anlatıdan çıkarılabilir).

### Kusur 1 — E ekseninde anlamsal bulanıklık {#defect-1-semantic-blur-on-the-e-axis}

**Kayıt (CVE-L4).**

| Alan | Değer |
|---|---|
| **Kısa ad** | E ekseninde anlamsal bulanıklık |
| **Mimari sürümü** | v0.3 |
| **Tür** | `DefectKind.OtherDefect("conflation across three senses of executability")` |
| **Tanık yapıt** | Önceki revizyonun §2.3 bölümü; anlamları ayrıştırmadan kullanılan çıplak "working representation" ifadesi |
| **Uygulama bağlamı** | Yürütme geçmişine sahip ancak yeniden dağıtım için güncel yapısal hazırlığı bulunmayan programların CVE denetimi |
| **Gözlenen sonuç** | Yapıt, geçmiş yürütme nedeniyle "E-kapalı" statüsü kazandı; oysa mevcut hâlinde dağıtılabilir değildi — biçimsel E ekseni gerçek işlemsel durumu yansıtmadı |
| **Beklenen sonuç** | E ekseni, mevcut yürütme olgusundan ve geçmiş kullanım güncesinden ayrı olarak **dağıtım için yapısal hazırlık** talep eder |
| **Önerilen çözüm** | `Resolution.L4Revision` — açık üç-anlamlılık ayrıştırması getir, E’nin kanonik okuması olarak `StructuralReadiness` değerini sabitle |
| **Uygulanan çözüm** | `StructuralReadiness` / `CurrentExecution` / `PostFactumChronicle` ayrımını yapan yeni bölüm; ilke ifadesi, karar kuralı, denetim kaydı biçimi ve ana sonuç boyunca yayılım; her iki tarafta yeni `ExecutabilitySense` türü; sağlamlık sabitlemesi `executability_sense_canonical_unique` tek kanonik okumayı zorunlu kılar; denetim sırasında üç anlamın sessizce karıştırılamamasını sağlar |

**İşlevselleştirme (CVE-L0).**

- `core/architecture/types.vr` içinde üç varyantlı
  [`ExecutabilitySense`](./three-axes.md#three-senses) enumu;
- `core/architecture/types.vr` içinde `executability_sense_canonical_unique`
  sağlamlık sabitlemesi;
- `core/architecture/types.vr` içinde `ShapeDeclarations.e_sense: Maybe<ExecutabilitySense>`
  alanı;
- denetim kaydı biçimi `e_sense` alanını açıkça taşır.

### Kusur 2 — Denetim sonlandırma ölçütünün eksikliği {#defect-2-audit-termination-missing}

**Kayıt (CVE-L4).**

**Tür.** `DefectKind.OtherDefect("no halting criterion for the audit procedure")` — eksik bir işlemsel öğe.

**Tanık.** Önceki revizyonun §3.3’ündeki karar kuralı, kusurlu bir
yapıtla yapılacak eylemleri (tamamla, derecesini düşür, sil)
belirliyordu ancak denetim prosedürünün kendisini kapatacak bir
ölçüt içermiyordu.

**Gözlenen.** CVE denetimi, durma noktası olmayan süresiz bir
cilalamaya sürükleniyordu — *sınırsız denetim* anti-kalıbı.

**Çözüm.** `Resolution.L4Revision` —
[beyan edilen amaç üzerinden açık denetim sonlandırma ölçütü](./overview.md#purpose-disclosure)
getir: yapıtın yapılandırması `Purpose` içinde beyan edilen eşikleri
karşıladığında denetim kapanır. Denetim kaydı biçimi `Purpose` ve
`audit_complete?` alanlarını kazandı; karar kuralı, amaç
karşılandığında üç eylemden hiçbirinin uygulanmadığını netleştirir
([dördüncü karar](./seven-configurations.md#deciding-rule):
değişiklik yapmadan koruma).

**İşlevselleştirme (CVE-L0).**

- `core/architecture/types.vr` ve `crates/verum_kernel/src/arch.rs`
  içinde yeni `Purpose`, `CveThresholdK`, `CveThresholdV` ve
  `CveThresholdE` türleri;
- `core/architecture/types.vr` içinde `ShapeDeclarations.purpose: Maybe<Purpose>`
  alanı;
- [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037),
  beyan edilmiş bir `Purpose` içermeyen tüm `strict: true` cog’larda
  `Error` şiddetinde tetiklenir — `crates/verum_kernel/src/arch_anti_pattern.rs`
  içindeki `check_boundless_audit` yüklemi (şu anda `d.purpose.is_some()`
  koşulunu denetler; `k_min`/`v_min`/`e_min` ayrıştırılır ve alt akış
  denetim tüketicileri için `ShapeDeclarations` üzerinde saklanır).

### Kusur 3 — Örtük bilişsel-metodolojik evrenselcilik {#defect-3-implicit-cognitive-methodological-universalism}

**Kayıt (CVE-L4).**

**Tür.** `DefectKind.FalseRejection` — ilke, analitik ifade
edilebilirliğin ötesindeki alanlarda (bir ustanın canlı deneyimi,
özgün üslup, bütüncül-ilişkisel pratikler) olgun yapıtları
sistematik olarak reddediyordu.

**Tanık.** Önceki revizyonun §1 bölümü kendi dayanağını beyan
etmiyordu; sınırlı bölgesi olmayan evrensel-tarafsız bir aygıt gibi
sunuluyordu.

**Gözlenen.** İfade edilemeyen ustalık alanlarındaki yapıtlar, kendi
dayanaklarında olgun olmalarına karşın (CVE’nin analitik-ayrıştırıcı
yargı kipinden farklı bir olgunluk yargısı kipi) biçimsel olarak
`[I]` ihlalcileri olarak sınıflandırılıyordu.

**Çözüm.** `Resolution.L4Revision` —
[analitik-ayrıştırıcı dayanağı](./overview.md#substrate-disclosure)
açıkça beyan et; alternatif dayanakların eşdeğerliğini onayla;
CVE bölgesini her yapıtın *ifade edilebilir çerçevesiyle* sınırla;
[CVE bölgesi ile CVE dışı bölge](./overview.md#cve-zone) sınırını
açık hâle getir.

**İşlevselleştirme (CVE-L0).**

- `core/architecture/types.vr` ve `crates/verum_kernel/src/arch.rs`
  içinde dört varyantlı (`AnalyticDecompositional`,
  `HolisticRelational`, `ActionCentric`, `TraditionTransmitting`)
  yeni `CognitiveSubstrate` türü;
- `core/architecture/types.vr` içinde `ShapeDeclarations.substrate: Maybe<CognitiveSubstrate>`
  alanı;
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038),
  beyan edilmiş bir dayanağı olmayan katı kip `[T]` cog üzerinde
  `Error` şiddetinde tetiklenir — `crates/verum_kernel/src/arch_anti_pattern.rs`
  içindeki `check_implicit_substrate` yüklemi.

### Kusur 4 — Curry-Howard-Lawvere aşırı genelleştirmesi {#defect-4-curry-howard-lawvere-over-extrapolation}

**Kayıt (CVE-L4).**

**Tür.** `DefectKind.OtherDefect("the eponymous formal anchoring extrapolated beyond its current state of development")`.

**Tanık.** Önceki revizyonun §4 bölümü "Formal base" (biçimsel taban)
başlığını taşıyordu ("anchoring" — temellendirme değil); birkaç paralel
temellendirme arasından en gelişmiş olanı olmak yerine CHL’nin
CVE’nin evrensel temellendirmesi olduğunu ima ediyordu.

**Gözlenen.** CHL biçimselleştirmesi olmayan alanlar (kontrol
kuramı, dağıtık protokoller, kurumsal tasarım) sağlamadıkları CHL
semantiğini sessizce devralıyordu; alana özgü kendi
temellendirmeleri tanınmıyordu.

**Çözüm.** `Resolution.L4Revision` — §4 başlığını "Biçimsel
temellendirme" (Formal anchoring) olarak değiştir; paralel alan
temellendirmeleriyle (otomata kuramı, kontrol kuramı, dağıtık
protokoller, işlevsel sistemler, kurumsal tasarım) §4.5’i ekle;
*metodolojik CVE* (biçimsel temellendirme öncesi) ile
*temellendirilmiş-biçimsel CVE* (sonrası) ayrımını yap.

**İşlevselleştirme (CVE-L0).**

- `core/architecture/types.vr` ve `crates/verum_kernel/src/arch.rs`
  içinde yedi varyantlı yeni `FormalAnchoring` türü;
- `core/architecture/types.vr` içinde `ShapeDeclarations.anchoring: Maybe<FormalAnchoring>`
  alanı;
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039),
  CHL dışı bir temel (`CustomFoundation`) altında beyan edilmiş bir
  temellendirmesi olmayan herhangi bir `[T]` cog’da tetiklenir
  (katı kipte `Error`, aksi durumda `Warning`) —
  `crates/verum_kernel/src/arch_anti_pattern.rs` içindeki
  `check_anchoring_overextension` yüklemi.

### Kusur 5 — Kültürel olarak tikel soykütük {#defect-5-culturally-particular-lineage}

**Kayıt (CVE-L4).**

**Tür.** `DefectKind.FalseRejection` — katı bilgi çalışmasının olgun
paralel geleneklerine atıfta bulunulmaması.

**Tanık.** Önceki revizyonun §19 bölümü, kültürel yerelleşmesini
beyan etmeden beş Batılı kurucu çizgiyi listeliyordu.

**Gözlenen.** Paralel gelenekler (Klasik Hint Nyāya, Ortaçağ İslam
kelâmı / usûl-i fıkıh, Çin hukuk kodifikasyonu, Mādhyamika /
Dignāga–Dharmakīrti üzerinden Budist kavramsal çözümleme,
Helenistik kıyas kuramı) sanki yokmuş veya daha düşük düzeydeymiş
gibi soykütükten sessizce dışlanıyordu.

**Çözüm.** `Resolution.L4Revision` — bu seçimi bir tercih değil,
*güncel biçimsel hazırlığın* bir tespiti (CHL’nin kristalleştiği
Batılı matematiksel-mühendislik çizgisi) olarak sabitle;
[paralel gelenekleri](./overview.md#lineage-boundary) açık bir
araştırma yönü olarak kaydet; Batı’ya özgü benzersizlik iddia
**etme**; biçimselleştirmeleri olgunlaştıkça paralel temellendirmeleri
kabul et.

**İşlevselleştirme (CVE-L0).**

- [soykütük sınırı bölümü](./overview.md#lineage-boundary) seçimi
  ve açık yönleri belgeler;
- `FormalAnchoring.CustomAnchoring(name)` varyantı
  (`core/architecture/types.vr`, karşılığı
  `verum_kernel::arch::FormalAnchoring::CustomAnchoring`) her
  gelenekten kullanıcı tarafından kaydedilen temellendirmeleri
  destekler.

### Kusur 6 — Katmanlaşma dogması {#defect-6-stratification-dogma}

**Kayıt (CVE-L4).**

**Tür.** `DefectKind.OtherDefect("operational choice presented as necessity")`.

**Tanık.** Önceki revizyonun §6 bölümü yedi katmanı "asgari küme"
(the minimal set) olarak adlandırarak bunun tek doğru katmanlaşma
olduğunu ima ediyordu.

**Gözlenen.** Daha kaba veya daha ince katmanlaşmalar incelenmeden
reddediliyordu; katman sayısını revize etmek kabul edilebilir
görülmüyordu.

**Çözüm.** `Resolution.L4Revision` — yedi katmanı, sistematik
gözlemler katmanlar arası sızıntılar veya araç yinelemesi
gösterdiğinde doğrudan bu günce aracılığıyla revize edilme
olasılığı açık olan bir **çalışma kümesi** olarak yeniden formüle
et. Seçimin dogmatik değil, işlemsel olduğunu açıkça belirt.

**İşlevselleştirme (CVE-L0).**

- [yedi katman girişi](./seven-layers.md) katmanlaşmayı bir çalışma
  kümesi olarak çerçeveler;
- günce, gerektiğinde katman sayısını revize etmenin kanonik
  mekanizmasıdır.

### Kusur 7 — Gelecek pratiklerin belirtiminde öngörücü aşırı yatırım {#defect-7-predictive-over-investment-in-future-practices-specification}

**Kayıt (CVE-L4).**

**Tür.** `DefectKind.OtherDefect("scenario-bound validity claim — methodological L3 specification confused with prediction of future practices")`.

**Tanık.** Önceki revizyonun §21 bölümü, CVE’nin geçerliliğini
belirli senaryoların gerçekleşmesine bağlayan bildirme kipini
("AGI X, CVE-kapanışı Y gerektirecektir") kullanıyordu.

**Gözlenen.** Gelecek pratiklerin tartışılması bir öngörü gibi
okunuyordu; bir senaryo gerçekleşmezse CVE’nin uygulanabilirliği
sarsılmış gibi görünüyordu.

**Çözüm.** `Resolution.L4Revision` — §21’i **koşul kipinde** yeniden
yaz: "eğer X alanı ortaya çıkarsa, onun CVE-kapanışı Y gerektirir".
Belirtim, henüz var olmayan bir disiplinin var olacağına dair bir
öngörü değil, o disiplin için *neyin gerekeceğine* dair metodolojik
bir L3 ifadesi olarak durur.

**İşlevselleştirme (CVE-L0).** Tip sistemi düzeyinde yoktur — koşul
kipi disiplini kullanıcı kodu üzerinde denetlenebilir bir yüklem
değil, belirtim için bir yazım uzlaşımıdır. Aşağıda §7’de
[açık değişmez 6](#finding-r6) olarak izlenir.

### İlk revizyonun özet kararı {#summary-verdict-of-the-first-revision}

Yedi kusurun tamamı **L4 (mimari revizyon)** düzeyinde çözüldü —
bunlar herhangi bir alandaki uygulama metodolojisiyle değil,
doğrudan mimari yasanın kendisiyle ilgiliydi. **Taşıyıcı çekirdek**
— K/V/E üçlü kapanışı, yedi katmanlı katmanlaşma, denetim
protokolü, statü taksonomisi — değiştirilmeden korundu. Revizyon,
belgenin **açık öz-farkındalığını genişletti**:

- kendi bilişsel dayanağı (analitik-ayrıştırıcı);
- biçimsel temellendirme sınırı (CHL ad verici, paralel
  temellendirmeler tanınır);
- soykütüğün kültürel yerelleşmesi (bir tercih değil, bir tespit
  olarak Batılı matematiksel-mühendislik çizgisi);
- katmanlaşmanın işlemselliği (bir çalışma kümesi olarak yedi
  katman);
- denetimin sonlandırma ölçütü (beyan edilen amaç);
- öngörülü belirtimlerin koşul kipi statüsü.

Çekirdek yeniden kurulmadı. Bu, mimari revizyon güncesinin doğrudan
mimarinin kendi malzemesi üzerinde işleyişinin **ilk kamusal
gösterimidir** — betimleme olarak L4 öz-uygulamasından,
gözlemlenebilir eylem olarak L4 öz-uygulamasına geçiş.

Bu yedi kusurun düzeltmelerinin Verum tarafındaki
işlevselleştirmesi iki katmanda yer alır:

- **Tip sistemi katmanı** — `core/architecture/types.vr` içindeki
  türler (`crates/verum_kernel/src/arch.rs` içinde yansıtılır):
  `ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`,
  `CveThresholdK`, `CveThresholdV`, `CveThresholdE`, `Purpose`,
  `ArchitecturalDefect`, `DefectKind`, `Resolution`.
- **Anti-kalıp katmanı** — amaç, dayanak ve temellendirme beyanı için
  kanonik 46-kalıplık listenin `AP-037`, `AP-038`, `AP-039` girdileri
  (`AP-033`..`AP-036` atıf, hipotez, yorum ve gözlemci taklidi
  hijyenini kapsar; `AP-040` ise aşağıda §7’deki açık değişmez 4’ü
  kapatır).

## 5. Yeni bir kusur nasıl kayıt altına alınır {#5-how-a-new-defect-gets-registered}

Prosedür belirtim §20.4’ü yansıtır:

1. **Gözlemle.** Bir incelemeci veya dış araştırmacı, mimari ilkenin
   (a) pratiğin olgun olduğunu gösterdiği bir yapıtı sistematik
   olarak reddettiği, (b) sonradan kararsız olduğu ortaya çıkan bir
   yapıtı olgun statüsüne kabul ettiği veya (c) mevcut katmanlaşma
   tarafından çözülemeyen bir katmanlar arası sızıntı ürettiği bir
   durumu gösterir.
2. **Belgele.** Tanık yapıt, uygulama bağlamı, gözlenen ve beklenen
   sonuçlarla birlikte `ArchitecturalDefect` kaydını doldur.
3. **Triyaj.** L3 meta-metodolojik incelemesi kusuru sınıflandırır:
   kusur mimari yasanın kendisinde mi yatıyor (L4-revizyonu gerekir)
   yoksa uygulama metodolojisinde mi (L2-iyileştirmesi yeterli)?
   `proposed_resolution` alanı kararı kaydeder.
4. **Çöz.** L4-revizyonları mimari belgenin yeni bir kamusal
   sürümüne işlenir. L2-iyileştirmeleri ise belirtim metnine
   dokunmadan metodoloji katmanına (bu site altındaki
   `architecture-types/*.md` belgeleri, `verum_kernel` `check_*`
   yüklemleri vb.) işlenir.
5. **Sabitle.** Her çözüm, mimarinin metni ile işlemsel
   gerçekleştirimi arasındaki sessiz kaymayı önleyen bir çift
   taraflı sabitleme testi (çekirdek ↔ Verum) ile sabitlenir.

## 6. Öz-uygulama — güncenin güncesi {#6-self-application-the-chronicle-s-chronicle}

Mimari revizyon güncesi de evrime tabi bir mimari yapıttır.
[`pin_architectural_defect_format`](../cross-side-pin.md) çift
taraflı testi, kanonik biçimin sürümler arasında kararlı kaldığını
doğrular; biçimin kendisi L4 düzeyinde revize edilebilir, ancak
yalnızca belgelenmiş bir günce girdisi aracılığıyla.

Bu durum özyinelemeyi kapatır: mimarinin evrim mekanizması, dış bir
otorite olmaksızın belgelenmiş bir prosedürle bizzat kendisi
üzerinden evrilir. Ortaya çıkan özellik **eleştiri altında
antifragilite**dir — yayımlanan her denetim, her hasım saldırı
analizi, her dış inceleme günceye geri beslenir ve mimariyi yerinden
etmek yerine güçlendirir.

## 7. Açık değişmezler ve kabul edilen sınırlamalar {#7-open-invariants}

Mimari revizyon prosedürü, her biri somut karara bağlanmış açık
sınırlamalar ve çözülmüş bulgulardan oluşan izlenen bir **açık
değişmezler** kümesi üzerinde işler.

### Açık değişmez 1 — `[P]` Postülat V ekseni ifadesi {#open-invariant-1}

Belirtim §3.5 `[P]`’yi "C kabul edildi, V yok, E kabul edildi"
olarak tanımlarken, işlemsel okuma (`Lifecycle.Postulate(citation)` /
`verum_kernel::arch::Lifecycle::Postulate` içinde yansıtılır ve
[seven-symbols.md](./seven-symbols.md#3-4-p-postulate-accepted-via-citation)
bölümünde sunulur) V eksenini yok olarak değil, **harici bir
güvenilir tabana devredilmiş** olarak ele alır. İki okuma işlemsel
olarak uyuşur — atıf harici V’nin ta kendisidir — ancak ifade
"dahili olarak yok" ile "harici" arasında farklılaşır. **Çözüm:**
belgeler tutarlı biçimde "harici V" ifadesini kullanır; işlemsel
semantik belirsiz değildir.

### Açık değişmez 2 — Tanımın E ekseni "aşikar biçimde yürütülebilir" {#open-invariant-2}

Belirtim §3.5 `[D]`’yi "E mevcut" olarak tanımlar; `seven-symbols.md`
bunu "aşikar anlamda yürütülebilir — tanımlar kendilerine indirgenir"
şeklinde sunar. İkisi eşdeğerdir: bir tanımın E tanığı türün
kendisidir. **Çözüm:** belirtim ve gerçekleştirim arasında tutarlıdır;
kusur yoktur.

### Açık değişmez 3 — evrensel iddia ifadesi ile dayanağa bağlı bölge {#open-invariant-3}

Belirtim §22 CVE’yi "bilgi mühendisliğinin evrensel mimari yasası"
olarak ilan eder; belirtim §1.5 CVE bölgesini analitik-ayrıştırıcı
dayanakla sınırlar. **Çözüm:** belirtim §22’deki "evrensel",
"açık ifadeye elverişli her yapıta uygulanabilir" anlamında okunur;
ifade edilemeyen ustalık yapısı gereği CVE bölgesinin dışında
kalır. Sınır
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
ile işlevselleştirilir ve
[dayanak beyanı](./overview.md#substrate-disclosure) aracılığıyla
açıklanır. Kusur yoktur; sınırlama açıktır.

### Açık değişmez 4 — ifade hijyeni öz-gönderim disiplini (çözüldü) {#open-invariant-4}

**Arka plan:** Belirtim §16 "asla öz-X değil, her zaman operatör +
sabit nokta" ilkesini bir ifade hijyeni kuralı olarak biçimselleştirir.
Başlangıçta `AP-006 RegisterMixing` ve `AP-036 ObserverImpersonation`
ifade düzeyi çakışmalarını kapsıyordu, ancak operatör tanığını
atlayan öz-gönderimli bir `Shape` üzerinde tetiklenen özel bir
denetim yoktu.

**Çözüm:** Açık değişmez 4, her iki tarafta birinci sınıf türler ve
özel bir anti-kalıp ile kapatılmıştır:

1. **`FixpointClass`** — bir sabit nokta teoreminin evrensel-özellik
   sınıflandırıcısı; üç bileşen enumu (`FixpointCategory`,
   `EndomorphismClass`, `FixpointTheorem`) ve dört akıllı kurucu
   (`fixpoint_class_banach`, `fixpoint_class_tarski`,
   `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`) içeren
   $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
   kaydı. Bkz.
   [ifade hijyeni §8.1](./articulation-hygiene.md#fixpoint-class-universal).
2. **`SelfReferenceWitness`** — operatör + sabit nokta çiftini
   birinci sınıf beyan edilmiş özellik olarak paketleyen
   `{ operator, fixed_point, fixpoint_class }` kaydı.
3. **`ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`**
   — tanığı `purpose`, `substrate`, `anchoring` ve `e_sense` ile
   birlikte paketler.
4. **`AP-040 SelfReferenceWithoutOperator`** — `ctx.self_module_path`
   sağlandığında ve `declarations.self_reference` `Maybe.None` iken
   cog’un `Shape`’i bir öz-X örüntüsü (`composes_with` içinde `self_path`,
   `exposes`/`requires` içinde `Read`/`Write` kaynak etiketleri veya
   `CustomCapability` etiketleri) sergilediğinde tetiklenen (katı kipte
   `Error`, aksi durumda `Warning`) çekirdek yüklemi
   (`check_self_reference_without_operator`). (`ctx.self_module_path`
   boş olduğunda yüklem `None` döndürür; `self_module_path`’in
   `phase_ats_v`, `verum arch check` ve `verum audit --arch-corpus`
   içine bağlanması, çekirdek yükleminden ve sondadan ayrı olarak
   izlenir.)
5. **`@kernel_discharge("kernel_arch_self_reference_check")`** —
   `core/architecture/anti_patterns.vr` içindeki çekirdek doğrulama
   çıktısı köprüsü.

Bu kapanış §16’yı gayriresmî bir inceleme protokolünden, çekirdek
kataloğunda ve sonda paketinde tipli bir L4 mimari özelliğine yükseltir.
Bkz.:

- Yüklem, algılama kapsamı ve giderme reçetesi için
  [`AP-040` girdisi](../anti-patterns/articulation.md#ap-040).
- Operatör+sabit nokta disiplini ve işlenmiş örnekler için
  [İfade hijyeni §8](./articulation-hygiene.md#self-reference-spec).
- Çekirdek tarafı: `verum_kernel::arch::{FixpointClass, SelfReferenceWitness}`
  ve `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`.
- Çift taraflı sabitlemeler:
  `crates/verum_kernel/tests/k_arch_v_alignment.rs` içindeki
  `pin_fixpoint_class_four_canonical` ve
  `pin_self_reference_witness_format`.

### Açık değişmez 5 — açık yüklemi olmayan L5 yeniden üretilebilirlik {#open-invariant-5}

Belirtim §6.6 "yeniden üretilebilirliği" (derlemin ilkeller + çıkarım
kurallarından yeniden kurulabilmesi) taşıyıcı bir L5 özelliği olarak
listeler. `verum audit --bundle` yürütme tanıları üretir
(`l4_load_bearing: false`) ve **tüm derlem yeniden üretilebilirliği**
için bir yüklem değerlendirmez. **Çözüm:** ertelendi. Yeniden
üretilebilirliği yürütülebilir bir yükleme dönüştürmek, ilkel
kümesinin ve çıkarım kurallarının belirsizliğe yer bırakmayacak
biçimde belirtilmesini gerektirir;
`kind: DefectKind.OtherDefect("regenerability predicate not yet operational")`
ve `proposed_resolution: Resolution.L2Refinement` ile
`ArchitecturalDefect` olarak izlenmeye devam etmektedir.

### Açık değişmez 6 — koşul kipi senaryoları uzlaşımı {#finding-r6}

Belirtim §21, yukarıdaki Kusur 7 uyarınca koşul kipini kullanır
("eğer X alanı ortaya çıkarsa, onun CVE-kapanışı Y gerektirir").
Derleyici düzyazı belgelerde dilbilgisel kip zorlamaz; bildirme
kipinde öngörüler yazan bir yazar, bir anti-kalıp tetiklemeden
belirtim yazım uzlaşımını ihlal eder. **Çözüm:** kasıtlı. §21 koşul
kipi disiplini, kullanıcı kodu üzerinde denetlenebilir bir mimari
yüklem değil, belirtimler için bir editöryal uzlaşımdır.

Bu altı madde mimarinin **açık değişmez yüzeyini** oluşturur.
Olgun bilgi sistemleri, tek bir ilkenin örneği olarak saldırıların,
kusurların ve yanıtların açık bir güncesini tutar: **yapıta karşı
yöneltilen eleştirilerin ve bunlara verilen yanıtların tarihçesini
sabitle**.

## 8. Çapraz referanslar {#8-cross-references}

[Üç eksen §5](./three-axes.md#5-cross-references) içinde tanıtılan
uzlaşıma göre ilişki işaretçileri:

- *çerçeve:* [CVE genel bakış](./overview.md) — evrensel CVE
  mimari yasası (bu sayfa evriminin güncesini tutar).
- *iyileştirme:* [İfade hijyeni](./articulation-hygiene.md) —
  CVE-AH bandının işlevselleştirdiği L6 ifade düzeyi yasağı
  disiplini.
- *işlevselleştirme:* [Anti-kalıp kataloğu — CVE ifade hijyeni bandı](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  — mimarinin taşıyıcı ilkellerini uygulayan sekiz somut anti-kalıp
  (atıf hijyeni, hipotez olgunlaşması, olgun derlemde yorumlama,
  gözlemci taklidi, sınırsız denetim, örtük dayanak, temellendirme
  aşımı, operatör+sabit nokta olmadan öz-gönderim).
- *işlevselleştirme:* [Hasım tehdit modellemesi — AT-6..AT-10](../red-team.md#attack-vector-at-6-retracted-citation-laundering)
  — CVE-AH ilkellerine karşı saldırı vektörü kapanışları.
- *sabitleme:* [Çift taraflı sabitleme disiplini](../cross-side-pin.md)
  — belirtim, Verum yüzeyi ve çekirdek gerçekleştirimini hizada
  tutan değişmez.
