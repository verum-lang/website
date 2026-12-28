---
sidebar_position: 14
title: "Çift hedef kitleli yüzey"
description: "Her ATS-V yapıtı aynı anda iki hedef kitle için işlenir: özlü geliştirici ergonomisi + kapsamlı, makine tarafından okunabilir denetçi yüzeyi."
slug: "/tr/docs/architecture-types/dual-audience"
locale: "tr"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# Çift hedef kitleli yüzey {#dual-audience-surface}

ATS-V, gereksinimleri maddi olarak farklı iki hedef kitleye hizmet
eder:

- **Geliştiriciler** — özlü, ergonomik sözdizimi, tek satırlık geri
  bildirim, hızlı yineleme isterler. Günde yüzlerce kez kod okur
  ve yazarlar.
- **Denetçiler** — kapsamlı, makine tarafından okunabilir JSON,
  kararlı tanımlayıcılarla numaralandırılabilir iddialar, arşiv
  niteliğinde raporlar isterler. Haftalar veya aylar arayla onay
  oturumlarında aynı kodu incelerler.

Her iki gereksinimi de tek bir ek açıklama yüzeyiyle karşılamak, ya
günlük kullanım için fazla ayrıntılı ya da onay süreçleri için fazla
yüzeysel olurdu. ATS-V bu asimetriyi, *her yapıtı aynı kaynaktan
her iki hedef kitle için de işleyerek* çözer. Bu sayfa bu disiplini
belgeler.

## 1. Aynı Shape’in iki görünümü {#1-two-views-of-the-same-shape}

Bir cog kendi `Shape` bildirimini bir kez yapar. Araç zinciri, bu
Shape’i ve çıkarsanan yetki yüzeyini iki görünümde işler:

### 1.1 Geliştirici görünümü — kaynak kod {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

Ek açıklama, geliştiricinin düzenleme sırasında okuduğu yüzeydir.
Her alan adlandırılmıştır; atlanan isteğe bağlı alanlar için
varsayılanlar örtüktür ve katı mod (`strict`), CVE kapanışı ile
CVE-AH bildirimlerinin mevcut olduğunu denetler.

### 1.2 Denetçi görünümü — JSON {#1-2-auditor-view-the-json}

Aynı derlenmiş `Shape` için örnek bir normalleştirilmiş JSON
izdüşümü (canlı tek dosya yetki sorgusu JSON sözleşmesi
`verum arch query --at FILE --json` komutu tarafından üretilir ve
[ATS-V-2 sorgu sözleşmesi](./ats-v2-direction.md#what-ships-today)
bölümünde belgelenmiştir):

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

JSON, denetçinin tükettiği yüzeydir. Her alan açıktır, her
varsayılan somutlaştırılmıştır ve her varyant ilişkili üstverisini
(sıra numarası, glif, kararlı etiket) taşır.

## 2. Aynı tanı iletisinin iki görünümü {#2-two-views-of-the-same-diagnostic}

Aşağıdaki örnek gösterimler, bir yetki tanı iletisinin koruması
gereken bilgileri sergiler. Güncel makine tarafından okunabilir
yetki sorgusu
[sorgu sözleşmesi](./ats-v2-direction.md#what-ships-today) içinde
belgelenmiştir.

### 2.1 Geliştirici görünümü — ileti {#2-1-developer-view-the-message}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

Yoğun, konum işaretçili, düzeltme önerisi ve kararlı bir
belgelendirme bağlantısı içerir. Geliştirici hatayı saniyeler içinde
giderir.

### 2.2 Denetçi görünümü — JSON {#2-2-auditor-view-the-json}

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

Her alan numaralandırılabilir durumdadır. Denetçiler koda, cog’a
veya aşamaya göre filtreleyebilir, revizyonlar arasındaki farkları
hesaplayabilir ve JSON’u kalıcı kayıt olarak arşivleyebilir.

## 3. Aynı denetim kapısının iki görünümü {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` her iki görünümü de aynı anda üretir (JSON
paket yükünü doğrudan standart çıktıya yazdırmak için
`--format json` kullanın).

### 3.1 Geliştirici görünümü — özet {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

PR açıklaması için kapı bazlı geçti/kaldı satırlarıyla birlikte tek
bir özet satırı.

### 3.2 Denetçi görünümü — paket {#3-2-auditor-view-the-bundle}

`verum audit --bundle`, `bundle.json` dosyasını yazar ve alttaki
kapı çalıştırıcılarını `target/audit-reports/` altında çağırır:

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # toplu yürütme alındısı
```

Bağımsız denetim bayrakları (`--arch-coverage`, `--framework-axioms`,
`--kernel-rules`, `--kernel-recheck` ve `kernel-soundness/` altında
Coq ve Lean şema dosyaları üreten `--kernel-soundness` gibi),
doğrudan çağrıldıklarında aynı dizine ek raporlar yazar.

Paket (`bundle`), çalıştırma ve kapı ile tanımlanan güncel yürütme
alındılarını taşır. Kapı bazlı dosyalar ayrı tanı çıktılarıdır;
paket bunları kanıt delili olarak okumaz çünkü kesin girdi/çalıştırma
bağlamından yoksundurlar. Paketin `l4_load_bearing` alanı `false`
değerindedir. Güven sınırı için [denetim protokolü](./audit-protocol.md)
sayfasına bakın.

## 4. Disiplin — tek kaynak, iki gösterim {#4-the-discipline-one-source-two-renderings}

Çift hedef kitleli yüzeyin işlemesini üç ilke sağlar:

1. **Tek doğruluk kaynağı.** Her iki görünüm de *aynı* derlenmiş
   `Shape` ve satır-çözümlü çıkarsama özetlerinden hesaplanır.
   Birbirinden sapabilecek paralel bir "geliştirici biçimi" ile
   "denetçi biçimi" yoktur.
2. **Kararlı kodlar.** Her tanı iletisi, her `Lifecycle`, her
   yetki, her anti-örüntü kararlı bir RFC kodu veya varyant etiketi
   taşır (`ATS-V-AP-001` .. `ATS-V-AP-046`). Düz metin açıklamalar
   yeniden yazılsa bile kodlar korunur; araçlar bunlara kalıcı
   tanımlayıcılar olarak güvenir.
3. **Şema sürümlendirilmiş JSON.** Makine tarafından okunabilir her
   rapor bir `schema_version` alanı (veya
   `verum arch query --at <FILE> --json` içindeki gibi yalnızca ekleme
   yapılabilir sözleşme) taşır. Şema değişiklikleri, alt tüketicileri
   sessizce bozmak yerine açıkça sürümlendirilir.

Sonuç: geliştiriciler özlü metin okur, denetçiler yapılandırılmış
JSON okur ve her iki görünüm de *aynı* temel yapıtı betimler.

## 5. İşleyiciler {#5-the-renderers}

Derleyici ve CLI, her iki hedef kitle yüzeyini de aynı çekirdek
türleri (`verum_kernel::arch::Shape`,
`verum_kernel::arch_anti_pattern::AntiPatternViolation` ve
`verum_compiler::arch_query::ArchQueryReport`) üzerinden sunar:

- **Düz / geliştirici yüzeyi** — `phase_ats_v` tarafından üretilen
  derleyici tanı iletileri, yetkiler için kanonik `Display`
  yazımları (bunlar doğrudan `@arch_module(...)` içine
  gidip-dönebilir) ve `verum arch check` / `catalog` / `explain` ile
  `verum audit` komutlarının `--format plain` çıktısı
  (`verum arch query --at FILE` varsayılan olarak düz metin yazdırır ve
  JSON çıktısı için `--format` yerine `--json` kullanır).
- **JSON / denetçi yüzeyi** — `verum audit` ve `verum arch check` /
  `catalog` / `explain` genelinde `--format json` çıktısı ile
  `verum arch query --at FILE --json`.

Her ikisi de derlenmiş `Shape`, çıkarsanan satırlar ve ihlal
yapıları üzerinde saf izdüşümlerdir. Paylaşılan değiştirilebilir bir
işleme durumu yoktur: düz çıktıdaki bir biçimlendirme ayarı JSON
şemasını değiştiremez ve bunun tersi de geçerlidir.

## 6. CI entegrasyon örüntüleri {#6-ci-integration-patterns}

Çift yüzeyden yararlanan iki önerilen CI örüntüsü:

### 6.1 PR açıklaması geliştirici görünümünü alır {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

PR açıklaması özet satırını ve kapı bazlı sonuçları alır. Gözden
geçirenler kararı bir bakışta görür.

### 6.2 Denetim günlüğü denetçi görünümünü alır {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

Yapılandırılmış JSON her commit için arşivlenir. Denetim günlüğü,
projenin kararlarının kronolojik kaydını oluşturur; denetçiler
projenin iddialarının nasıl evrildiğini görmek için revizyonlar
arasındaki farkı alır.

## 7. Neden tek bir biçim değil? {#7-why-not-a-single-format}

Doğal bir tasarım içgüdüsü şudur: *"Neden isteğe bağlı ayrıntı
bayraklarıyla tek bir biçim olmasın?"* İki nedeni vardır:

- **Farklı tüketiciler.** Geliştirici çıktısındaki bir `--verbose`
  bayrağı hâlâ düz metin üretirdi; denetçiler JSON ister. JSON
  çıktısındaki bir `--format json` bayrağı ise geliştiricileri
  tatmin etmezdi; JSON satır içi tanı iletileri için fazla
  ayrıntılıdır.
- **Farklı kararlılık güvenceleri.** Metin biçimi insan
  okunabilirliği için eniyilenmiştir ve sürümler arasında yeniden
  biçimlendirilebilir (tipografi, renkler, konum işaretçisi stili).
  JSON biçimi *şema-kilitlidir* — alanlar sürümlendirilmiştir veya
  yalnızca eklenebilir durumdadır ve şema sürümü artırılmadan
  kaldırılamaz ya da yeniden adlandırılamaz.

İki biçim, *kararlılık güvenceleri bakımından* kasıtlı olarak
birbirinden ayrılır. Geliştirici görünümü serbestçe evrilir; denetçi
görünümü yalnızca açık şema sürümlendirmesiyle evrilir.

## 7.5. CVE-bölgesi sınırı {#7-5-the-cve-zone-boundary}

Çift hedef kitleli yüzey, her yapıtın **aktarılabilir ifade
edilebilir çevresini** mekanikleştirir. Her bilgi yapıtının,
yürütücüler arasında kimlik kaybı olmadan aktarılabilen bir bölümü
(**CVE-bölgesi**) ve yalnızca bireysel bir ustanın çalışmasında
ortaya çıkan, talimatla aktarılamayan bir bölümü (**CVE-bölgesi
dışı**) vardır; kanonik ayrım için
[CVE — CVE-bölgesi ve CVE-bölgesi dışı](./cve/overview.md#cve-zone)
sayfasına bakın.

| | CVE-bölgesi | CVE-bölgesi dışı |
|---|---|---|
| **Alt-katman (Substrate)** | `AnalyticDecompositional` (varsayılan); ayrıca `HolisticRelational`, `ActionCentric`, `TraditionTransmitting` alt-katmanlarının ifade edilebilir çevresi | Bu alt-katmanların ifade edilemeyen yüzeyi — estetik beğeni, kişiye özgü üslup, emsalsiz durumlardaki tekil kararlar |
| **ATS-V’nin denetledikleri** | Yetki disiplini, yaşam döngüsü, CVE-kapanışı, bildirilen amaç, bildirilen alt-katman, bildirilen dayanaklandırma | Hiçbiri — bu boyutlar meşrudur ancak tasarım gereği ATS-V denetiminin dışındadır |
| **Aktarılabilirlik** | İkinci bir yürütücü, yapıtı bildirilen `Shape` ve belgelenen yordamdan yeniden üretebilir | Yeniden üretim bireysel ustalık çalışması gerektirir; yalnızca yapıttan türetilemez |
| **Olgun pratiğin duruşu** | Neyin aktarılabilir (CVE-bölgesi) ve neyin ustalığa bağlı (CVE-bölgesi dışı) olduğunu bilir ve bu iki düzlemi birbirine karıştırmaz | — |

Bildirilen yaşam döngüsü `[T]` Theorem olan bir zanaat cog’unun
CVE-bölgesi tamamen kapatılmış olmalıdır (protokol, ölçülebilir
belirteçler, sertifikasyon yüzeyi). CVE-bölgesinin dışında kalan
boyutlar (ustanın kendine özgü zamanlaması, benzersiz estetik
kalibrasyonu) **meşrudur**, ancak ATS-V denetimine tabi değildir.
Çift hedef kitleli yüzey yalnızca CVE-bölgesini işler — denetçi
görünümü ifade edilemeyen ustalığı dışarıda bıraktığında eksik
değildir; doğru biçimde sınırlandırılmıştır.

İki düzlemi birbirine karıştırmak — yapıtın kimliği aslında
CVE-bölgesinin dışında dururken `[T]` iddiasında bulunmak —
(alt-katman atlanmışsa)
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
veya (`[T]` iddiasına rağmen yapıt örtük olarak `[I]` ise)
[`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)
ihlallerini tetikler.

## 8. Çapraz başvurular {#8-cross-references}

- [Denetim protokolü](./audit-protocol.md) — her iki görünümü de
  üreten kapı çalıştırıcısı.
- [ATS-V-2 sorgu sözleşmesi](./ats-v2-direction.md#what-ships-today) —
  makine tarafından okunabilir `verum arch query --at <FILE> --json` sözleşmesi.
- [Anti-örüntü genel bakışı](./anti-patterns/overview.md) — tanı
  iletileri çift işlenen 46 örüntülük katalog.
- [Öz-uygulama](./self-application.md) — yine çift işlenen ATS-V
  öz-tasdiki.
- [CVE genel bakışı — bilişsel alt-katman beyanı](./cve/overview.md#substrate-disclosure)
  — CVE-bölgesini sınırlandıran belirtim temel yapı taşı.
