---
sidebar_position: 1
title: "Tür Olarak Mimari (ATS-V)"
description: "Verum’un Mimari Tür Sistemi — mimarinin kendisini türlendirilmiş, derleyici tarafından denetlenen bir yapıta dönüştürür. Sekiz temel yapı taşı, kırk altı anti-örüntü, çift hedef kitleli yüzey."
slug: "/tr/docs/architecture-types"
locale: "tr"
canonicalId: "architecture-types/index"
canonicalSha256: "79839accb5f42ce9"
---

# Tür Olarak Mimari (ATS-V) {#architecture-as-types-ats-v}

**Verum İçin Mimari Tür Sistemi (ATS-V)**, mimari niyeti — *kimin
neyi, hangi sınır boyunca, hangi disiplin altında yapabileceğini* —
düz metinden tür sisteminin içine yükselten çerçevedir. Bir diyagram
zamandaki bir ekran görüntüsüdür; bir ATS-V `Shape` ise kodla
birlikte taşınan, derleyici tarafından denetlenen bir yükümlülüktür.

Bu sayfa kavramsal giriş noktasıdır. ATS-V’nin sunduğu sekiz temel
yapı taşını, bunların bileşim disiplinini, kanonik 46 örüntülük
anti-örüntü kataloğunu ve çift hedef kitleli yüzeyi (geliştirici
odaklı ergonomi + denetçi odaklı titizlik) tanıtır.

## Hızlı başlangıç {#quick-start}

Bir modülü `@arch_module(...)` ile ek açıklayın, ardından CLI üzerinden mimari şeklini inceleyin ve denetleyin:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # çıkarsanan yetkiler ile @arch_module sabiti
verum arch check src/config_loader.vr              # anti-örüntü kataloğunu @arch_module üzerinde çalıştır
verum arch explain [COG]                           # insan tarafından okunabilir Shape özeti (şu an varsayılan-Shape taslağı)
verum arch catalog                                 # kanonik ATS-V-AP-NNN kodlarını listele
```

## 1. Kayma sorunu {#1-the-drift-problem}

Uzun ömürlü her sistem iki mimari yapıt taşır:

- Bir **harita** — diyagramlar (C4 / UML / ArchiMate), düz metin
  README dosyaları, beyaz tahta çizimleri.
- Bir **arazi** — çalışan kod: işlev imzaları, modül sınırları,
  çalışma zamanı yetkileri, dağıtılan ikili dosyalar.

Ekip sürüm çıkardığı anda bu ikisi birbirinden kaymaya başlar.
Haritalar yeniden düzenlemelerin gerisinde kalır; yeniden
düzenlemeler haritaların kodladığı değişmezleri bozar; kod tabanı
tek yetkili kaynak hâline gelir, ancak kod tabanı *neden* bu
şekilde biçimlendiğini anlatmaz. Gözden geçirenler niyeti `grep`,
`blame` ve sözlü ekip hafızasından yeniden kurmak zorunda kalır.

ATS-V bu kaymayı **haritayı arazinin içine indirgeyerek** ortadan
kaldırır. Mimari niyet, sıradan türlerle aynı yüzey sözdizimiyle —
varyantlar, kayıtlar, protokoller, öznitelikler — ifade edilir ve
`Int + Int : Int` ifadesini denetleyen aynı derleyici tarafından
denetlenir. Tam olarak tek bir doğruluk kaynağı vardır ve o da
kodun kendisidir.

## 2. Sekiz mimari temel yapı taşı {#2-the-eight-architectural-primitives}

Her ATS-V ek açıklaması, her biri mevcut Verum sözdizimiyle ifade
edilen sekiz çekirdek cog-başı temel yapı taşından (CVE tasdiki ve
bütünleşik külliyat düzeyindeki yüzeylerle eşleştirilmiş olarak)
oluşur. Hiçbiri yeni bir dilbilgisi kuralı getirmez: dilde hâlihazırda
bulunan varyantlar, kayıtlar, öznitelikler ve protokoller tüm yükü
taşır.

| Temel yapı taşı | Taşıyıcı | Yanıtladığı soru |
|-----------------|----------|------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …` (varyant) | Bu cog ne *yapabilir*? |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }` (kayıt) | Cog’un kenarından ne geçer ve hangi disiplin altında geçer? |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | Başka hangi cog’lar bununla yasal olarak bileşebilir? |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …` (varyant) | Bu yapıt hangi olgunlaşma aşamasındadır? |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …` (varyant) | Kanıt külliyatı hangi meta-kuramsal profili mesken tutar? |
| **[Tier](./primitives/tier.md)** | `type Tier is …` (varyant) | Bu kod nerede yürütülür? |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …` (varyant) | Hangi mantıksal kabul edilebilirlik tabakasını (yapısal → klasik → +yansıma → mutlak) işgal eder? |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }` (çekirdek `Shape`) | Toplam taşıyıcı — bir `Shape`, türlendirilmiş bir mimari parmak izi*dir*. |

Bir cog (derleme birimi), kendi `Shape` bildirimini `module …;`
deyimi üzerindeki `@arch_module(...)` özniteliğiyle yapar.

### En yalın biçim {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

Derleyici bunu bir yükümlülük olarak okur. Yazılan her iddia — *şu
yetkileri gerektiririm, bileşim için şunları dışa açarım, şu sınır
değişmezlerini korurum, şu katmanda çalışırım, kanıt külliyatım şu
temel üzerine kuruludur* — gerçek kod gövdesine ve çevresindeki cog
çizgesine karşı denetlenir.

### Üretim düzeyinde katı biçim {#production-grade-strict-form}

Katı modlu (`strict`) üretim cog’ları, `@arch_module(...)`
özniteliklerinde kanonik `Capability.<Variant>(...)` kurucularını
kullanarak `declarations:` altında [CVE temel yapı taşları](./primitives/cve.md)
ile birlikte tam CVE kapanışı sağlar:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**Temel alan özeti** (derinlemesine incelemeler için
[primitives/overview](./primitives/overview.md) sayfasına bakın):

| Alan | Tür | Nerede okunur |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | cog-başı temel yapı taşları | [foundation](./primitives/foundation.md), [stratum](./primitives/stratum.md), [lifecycle](./primitives/lifecycle.md), [tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | yetki listeleri + sınır değişmezleri | [capability](./primitives/capability.md), [boundary](./primitives/boundary.md) |
| `composes_with` | bileşim çizgesi kenarları | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | CVE tasdik yüzeyi | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` (veya `cve_closure` kaydı) | eksen başına kapatma atıfları (katı modda zorunlu) | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | cog’un tam CVE-kapanışı ve CVE-AH varlığını zorunlu kılıp kılmadığı | [audit-protocol](./audit-protocol.md) |

## 3. Mimari tür denetimi — derleyici ne yapar? {#3-architectural-type-checking-what-the-compiler-does}

Sıradan bir tür denetleyicisi şunu sorar: *bu yuvaya akan değer doğru
türe sahip mi?* Mimari tür denetleyicisi aynı soruyu bir düzey
yukarıdan sorar: *bu bileşim yuvasına akan cog doğru Shape’e sahip
mi ve cog gövdesi bildirilen yetki kısıtının içinde kalıyor mu?*

Denetim nominal değil, yapısaldır:

- **Gövde ve `requires`** — satır tabanlı geçişli yetki çıkarsaması,
  cog gövdesindeki tanınan çağrılar tarafından kullanılan yetkileri
  çıkarır ve bunları açıkça yazılmış `requires` listesine karşı
  denetler (`AP-001 CapabilityEscalation`). `requires` alanının
  atlanması kısıt koymaz; `requires: []` ise gövdeyi sıfır
  gereksinimli yetkiye sabitler.
- **Bileşim (`B.requires ⊆ A.exposes`)** — A cog’unun `Shape.exposes`
  alanı `Capability.Read(ResourceTag.Database("ledger"))` içeriyor ve
  B cog’unun `Shape.requires` alanı bunu listeliyorsa yapısal bileşim
  denetimi devri kabul eder; aksi durumda bileşim, her iki cog’u da
  adıyla işaret eden kararlı bir RFC koduyla (`AP-018 MissingHandoff`,
  `AP-005 FoundationDrift`, …) reddedilir.

Çıkarsanan yüzeylere karşı sabitlenen yüzeyleri doğrudan
`verum arch query --at FILE [--json]` ile inceleyin veya bir dosyayı
`verum arch check FILE [--strict]` ile denetleyin (bkz.
[ATS-V-2 çıkarsama-öncelikli mimari](./ats-v2-direction.md)).

Mimari tanı iletileri sıradan tür hatalarıyla aynı tanı altyapısı
altında görünür — aynı konum işaretçileri, aynı LSP entegrasyonu,
aynı `verum check` iş akışı. Mimari artık ayrı bir gözden geçirme
aşaması değildir; derleyicinin bir parçasıdır.

ATS-V aşaması (`phase_ats_v`), bir modülü ayrıştıran **her yolda** —
`verum check`, `verum build`, `verum run`, tek dosya veya proje
kipinde — modülün bildirimleri var olduğu anda çalışır. Hatalı
biçimlendirilmiş bir `@arch_module(...)` sessizlikle geçiştirilmez,
kendisi bir derleme hatasıdır: bilinmeyen bir alan (`UnknownField`,
yazım önerisiyle birlikte), bilinmeyen bir enum değeri (`UnknownVariant`
— örn. `{LFnd, LCls, LClsTop, LAbs}` dışında bir tabaka) veya eksik
bir zorunlu argüman, ayrıştırıcının kabul edemediği şeyi tam adıyla
bildirir. Hiç `@arch_module(...)` taşımayan bir modül boşlukla
geçer — ek açıklama isteğe bağlıdır, ancak ek açıklama yaptığınız
şey üzerindeki yargı değildir.

## 4. Kırk altı anti-örüntü kataloğu {#4-the-forty-six-anti-pattern-catalog}

Yukarıdaki denetim temeldir; ATS-V bunun üzerine
`verum_kernel::arch_anti_pattern` içinde birer yüklem olarak kayıtlı
ve `core.architecture.anti_patterns` içinde yansıtılan **kırk altı**
mimari kusurdan oluşan kanonik bir katalog yerleştirir. Katalog beş
banda ayrılır:

- **Yetki / bileşim çekirdeği (`AP-001` .. `AP-010`)** — yetki
  tırmanması, yetki sızıntısı, bağımlılık döngüsü, katman
  karıştırma, temel sapması, düzlem karıştırma, işlem / kaynak
  çakışması, yaşam döngüsü gerilemesi, CVE-kapanışı bütünlüğü. Bkz.
  [klasik anti-örüntüler](./anti-patterns/classical.md).

- **Sınır / yaşam döngüsü / yetki ontolojisi (`AP-011` .. `AP-026`)** —
  tabaka kabul edilebilirliği, sınır değişmezleri, askıda ileti
  türleri, kimlik doğrulamasız ağ geçişleri, `@deterministic`
  disiplini, doğrusal / ilgili yetki biçimleri, eksik devirler,
  temel düşürmeleri, kalıcılık ve süre-sınırı sözleşmeleri, yetki
  aklama, geçişli yaşam döngüsü, bildirim ve gövde sapması, temel-içerik
  hizalaması. Bkz.
  [sınır / yaşam döngüsü / yetki ontolojisi anti-örüntüleri](./anti-patterns/articulation.md).

- **Kipsel-zamansal (`AP-027` .. `AP-032`)** — zamansal tutarsızlık,
  karşı-olgusal kırılganlık, kaçırılan eşlenik, evrensel özellik
  ihlali, hayalet evrim, Yoneda-eşdeğer olmayan yeniden düzenleme. Bkz.
  [kipsel-zamansal anti-örüntüler](./anti-patterns/mtac.md) ve
  [MTAC temel yapı taşı kümesi](./mtac.md).

- **CVE ifade hijyeni (`AP-033` .. `AP-040`)** —
  [CVE-mimarisi](./cve/overview.md) yük taşıyan kavramlarını
  işlemselleştirir: geri çekilmiş atıf kullanımı, olgunlaşma planı
  olmayan hipotez, olgun külliyatta yorum, gözlemci taklidi,
  sınırsız denetim, örtük alt-katman, dayanaklandırma aşırı
  genişletmesi, işleç+sabit nokta olmadan öz-gönderim. Bkz.
  [CVE ifade hijyeni bandı](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).

- **Kanıt dürüstlüğü ve ödül istismarına karşı koruma (`AP-041` .. `AP-046`)** —
  boş sözleşmeler (`ensures true`, `requires == ensures`,
  sağlanamayan öncüller), sessiz `admit`/`sorry` sızıntıları, çıplak
  `Bool` tanık alanları, eksik boşluksuzluk tanıkları, sertifikasız
  yerleşikler veya aksiyomlar ve eksik anlamsal negatif kontroller.
  Bkz.
  [kanıt dürüstlüğü bandı](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046).

Her anti-örüntü şunları yayımlar:

1. **Kararlı bir RFC kodu** (`ATS-V-AP-NNN`) — düz metin açıklama
   yeniden yazılsa bile kod asla değişmez.
2. **Bir denetim yüklemi** — örüntünün hangi biçimsel koşul altında
   tetiklendiği.
3. **Yürütülebilir bir sonda** — `verum_kernel::arch_probe` içindeki
   temiz taban çizgisiyle eşleştirilmiş en küçük sentetik `Shape` +
   `DiagnosticContext` karşı örneği.
4. **Bir giderim reçetesi** — kusuru çözen somut kod dönüşümü.

Kataloğun tamamı `verum audit --arch-discharges` ve `verum arch catalog`
aracılığıyla numaralandırılabilir; dolayısıyla özel bir derleyici
meselesi değil, külliyatın dış arayüzünün bir parçasıdır.

## 5. CVE hizalaması — Yapısal / Doğrulanabilir / Yürütülebilir {#5-the-cve-alignment-constructive-verifiable-executable}

ATS-V’nin `Lifecycle` temel yapı taşı, **CVE yedi simgeli kanonik
taksonomisini** taşır:

| Glif | Varyant | Yapısal | Doğrulanabilir | Yürütülebilir |
|------|---------|---------|----------------|---------------|
| `[T]` | `Theorem(since)` | evet | evet | evet |
| `[D]` | `Definition` | evet | önemsiz | evet |
| `[C]` | `Conditional(conds)` | koşullu | koşullu | koşullu |
| `[P]` | `Postulate(citation)` | evet | harici | evet |
| `[H]` | `Hypothesis(confidence)` | kısmi | yok | yok |
| `[I]` | `Interpretation(reason)` | yok | yok | yok |
| `[✗]` | `Retracted(reason, repl)` | geçersiz (geri çekilmiş) | — | — |

CVE, Verum’un yalnızca mimariye değil her önermeye uyguladığı
*evrensel doğruluk çerçevesidir*. Bir işlev gövdesi CVE-türlüdür:
*bir kurucu (C) taşır mı, bir denetimi (V) kabul eder mi,
yürütülebilir koda (E) indirgenir mi?* Bir teorem ifadesi CVE-türlüdür.
Bir mimari Shape CVE-türlüdür. Yedi simge, denetçinin tam olarak
hangi yuvaların olgun (`[T]`/`[D]`) olduğunu ve hangilerinin hâlâ
kapatılmayı (`[H]`/`[I]`) beklediğini glife göre sıralamasını
sağlayan kesişen taksonomidir.

Tam CVE çerçevesi — üç eksen, yedi yapılandırma, yedi katman
L0..L6 — şu sayfalarda belgelenmiştir:

- [CVE — üç eksen](./cve/three-axes.md) — ortogonal boyutlar olarak
  Yapısal (Constructive), Doğrulanabilir (Verifiable), Yürütülebilir
  (Executable).
- [CVE — yedi yapılandırma](./cve/seven-configurations.md) — üç
  eksen üzerindeki doğruluk tablosu ve her hücrenin anlamı.
- [CVE — yedi simge](./cve/seven-symbols.md) — Lifecycle, denetim
  raporları ve çift hedef kitleli yüzeyde kullanılan kanonik glif
  taksonomisi.
- [CVE — yedi katman](./cve/seven-layers.md) — L0’dan (nesne) L6’ya
  (anti-felsefi) ve ATS-V’nin iç alt-katmanları L0..L7’nin neden
  yalnızca CVE-L4’te yer aldığı.
- [İfade hijyeni](./cve/articulation-hygiene.md) — CVE-L6 düzlem
  yasağı disiplini.

## 6. Üç ortogonal eksen — Yetki, Özellik, Bağlam {#6-three-orthogonal-axes-capability-property-context}

Verum, rutin olarak birbirine karıştırılan üç bağımsız boyut taşır.
ATS-V bu ortogonalliği açık ve denetlenebilir hâle getirir.

| Eksen | Taşıyıcı | Aşama | Maliyet | İzlediği şey |
|-------|----------|-------|---------|--------------|
| **Yetki (Capability)** | `@arch_module(requires: …, exposes: …)`, `Capability` enum’u | derleme zamanı mimari | 0 ns | Cog’un ne yapmasına *izin verildiği* |
| **Özellik (Property)** | `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | işlev türleri üzerinde derleme zamanı | 0 ns | İşlevin *gövdesinin* gerçekte ne yaptığı |
| **Bağlam (Context)** | `using [Database, Logger, Clock]` | çalışma zamanı bağımlılık enjeksiyonu (DI) | ~5–30 ns arama | İşlevin *şimdi* hangi sağlayıcılara gereksinim duyduğu |

Bu üçü serbestçe birleşir. Bir işlev aynı anda şunları yapabilir:

- `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]`
  ile kısıtlanmış bir cog’a ait olabilir (mimari olarak giden TCP
  bağlantıları açmasına izin verilmiştir).
- `{Async, Fallible, IO}` hesaplama özelliklerini taşıyabilir
  (gövdesi gerçekten başarısız olabilen asenkron G/Ç gerçekleştirir).
- `using [Logger, MetricsSink]` çalışma zamanı bağlamını
  gerektirebilir (çağırıcı bu bağımlılıkları `provide` etmelidir).

Her hata kendi katmanına aittir:

- Cog’un yazılmış `requires` listesi dışında tanınan bir yetkiyi
  kullanan bir gövde,
  [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001)
  ihlalini tetikler.
- `{IO}` veya `{Mutates}` işlemi çağıran bir `pure fn`, hesaplama
  özellikleri denetiminde başarısız olur (`E503`).
- Çevreleyen bir `provide` olmadan `using [...]` işlevini çağıran
  bir çağrı yeri, bağlam denetiminde başarısız olur (`E600`).

Ayrıntılı tartışma için [Üç ortogonal eksen](./orthogonality.md)
sayfasına bakın.

## 7. Çift hedef kitleli yüzey {#7-the-dual-audience-surface}

ATS-V’nin eş zamanlı iki hedef kitlesi vardır ve ürettiği her yapıt
her ikisi için de işlenir:

**Geliştirici yüzeyi** — özlü, ergonomik, isteğe bağlı.

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

Ek açıklama saniyeler içinde okunur. Gövde eşleştiğinde derleyici
sıfır tanı iletisi üretir; geliştiriciden koddan zaten çıkarılabilen
hiçbir bilgiyi yinelemesi istenmez.

**Denetçi yüzeyi** — kapsamlı, makine tarafından okunabilir, zorunlu.

```bash
$ verum arch query --at src/checkout.vr --json # çıkarsanan ve sabitlenen yetki satırları
$ verum audit --arch-discharges                # 46 anti-örüntü + çekirdek mimari yerleşikleri
$ verum audit --counterfactual                 # bir kararı değiştirirsek neler değişir?
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # 3 yuvalı denetim: substitution + NbE + kernel_v0 ilke sarmalayıcısı
$ verum audit --reflection-tower               # yapısal yansıma tanıları (structural_only; teorem yeniden oynatma yok)
$ verum audit --bundle                         # güncel kapı yürütme tanı çıktıları; toplu kanıt iddiası yok
```

Denetçi kararlı RFC kodlarını, atıfları, geçişli kanıt-çizgesi
bağımlılıklarını ve çerçeve-aksiyom envanterlerini görür — bunların
hiçbirini geliştiricinin elle sürdürmesi gerekmemiştir. Aynı kaynak
her iki görünümü de üretir.

Ayrıntılı düzen [Çift hedef kitleli yüzey](./dual-audience.md)
sayfasındadır; denetim kapıları [Denetim protokolü](./audit-protocol.md)
sayfasında kataloglanmıştır.

## 8. Statik denetimlerin ötesinde — kipsel ve karşı-olgusal akıl yürütme {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V yalnızca statik bir şekil denetleyicisi değildir. Mimari çizge
üzerinde çalışan üç akıl yürütme motoru taşır:

- **[Kipsel-Zamansal Mimari Hesaplama (MTAC)](./mtac.md)** — bir
  mimari kararın *ne zaman* alındığı (`TimePoint`: `Past`, `Now`,
  `Future`, `Counterfactual`), *kim* tarafından gözlemlendiği ve
  *hangi kip altında* geçerli olduğu hakkında konuşmaya yarayan temel
  yapı taşları. Altı Kipsel Mimari Mantık (MAL) işleci (`Necessity`
  □, `Possibility` ◇, `Eventually` ◇F, `Always` □G, `Until` U,
  `CounterfactualImpl` ⇨) beş kanonik Yoneda gözlemcisiyle (`EndUser`,
  `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`) bileşir.

- **[Karşı-olgusal akıl yürütme motoru](./counterfactual.md)** —
  mimari çizge hakkındaki *ya şöyle olsaydı?* sorularını yanıtlayan
  yıkıcı olmayan bir değerlendirici. Bir kararı değiştirin, bir
  `Foundation`’ı değiştirin veya bir yetki kümesini dönüştürün —
  motor hangi değişmezlerin her iki senaryoda da geçerli kaldığını
  (`HoldsBoth` — kararlı), yalnızca tabanda geçerli olduğunu
  (`HoldsBaseOnly` — gerileme), yalnızca seçenekte geçerli olduğunu
  (`HoldsAltOnly` — iyileşme) ya da hiçbirinde geçerli olmadığını
  (`HoldsNeither` — kararsız) raporlar. Karşı-olgusal rapor birinci
  sınıf bir yapıttır; şema sürümlendirilmiş bir JSON biçimi taşır ve
  denetim günlüklerinde uzun süreli saklamaya uygundur.

- **[Eşleniklik çözümleyicisi](./adjunctions.md)** — tasarım
  çizgesinde dört kanonik eşlenikliği (`Inline ⊣ Extract`,
  `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
  `Strengthen ⊣ Weaken`, artı `CustomAdjunction`) tanır. Her örnek,
  adım boyunca hangi değişmezlerin korunduğunu ve hangi
  yükümlülüklerin kazanıldığını açıklayan bir koruma/kazanım
  bildirisiyle birlikte gelir.

## 9. Öz-uygulama — ATS-V kendi kendisini türlendirir {#9-self-application-ats-v-types-itself}

*Yabancı kavram yok* disiplini uyarınca ATS-V’nin kendisi de bir
Verum cog’udur: `core.architecture.types` kendi `@arch_module(...)`
ek açıklamasını bildirir. `Capability`, `Boundary`, `Lifecycle`,
`ModuleShape` vb. tür tanımları, tam olarak aynı tür denetleyicisinin
doğruladığı `.vr` dosyalarında yer alır. Ayrıcalıklı bir kaçış
kapısı yoktur. ATS-V tür sistemi bir `Shape`’i reddederse buna kendi
gerçekleşimine ait `Shape`’ler de dahildir.

Bu, estetikten fazlasıdır. Öz-uygulama, ATS-V’nin temel yapı
taşlarının yeterli olduğunun *testidir*. ATS-V’nin kendisinin
gereksinim duyduğu ancak kendi yüzeyinde ifade edemediği bir temel
yapı taşı, tasarım gereği kanonik kümeye ait olmayan bir temel yapı
taşıdır.

Biçimsel öz-tasdik için [Öz-uygulama](./self-application.md) sayfasına
bakın.

## 10. Bu bölümde neler var? {#10-what-this-section-contains}

Bu kategori, bu genel bakıştan aşağıdaki kapsamlı belgelere yayılır.
Her biri kendi içinde bütündür — herhangi birini başlangıç noktası
olarak okuyabilir ve iç çapraz başvuruları izleyerek diğerlerine
dönebilirsiniz.

```text
architecture-types/
├── index.md                         (bu sayfa)
│
├── primitives/
│   ├── overview.md                  · temel yapı taşlarının özeti
│   ├── capability.md                · birinci sınıf olanak
│   ├── boundary.md                  · cog’lar arası türlendirilmiş trafik disiplini
│   ├── composition.md               · cog bileşim cebiri
│   ├── lifecycle.md                 · CVE 7 simgeli taksonomi
│   ├── foundation.md                · meta-kuramsal profil
│   ├── tier.md                      · yürütme yerleşimi
│   ├── stratum.md                   · mantıksal kabul edilebilirlik tabakası
│   ├── shape.md                     · toplam taşıyıcı
│   ├── cve.md                       · CVE tasdik bildirimleri
│   └── corpus.md                    · cog’lar arası külliyat değişmezleri
│
├── cve/
│   ├── overview.md                  · evrensel doğruluk çerçevesi
│   ├── three-axes.md                · C / V / E boyutları
│   ├── seven-configurations.md      · doğruluk tablosu anlambilimi
│   ├── seven-symbols.md             · kanonik glif taksonomisi
│   ├── seven-layers.md              · L0 .. L6 tabakalaşması
│   ├── articulation-hygiene.md      · CVE-L6 öz-uygulama disiplini
│   └── architectural-revisions.md   · L4 revizyon günlüğü
│
├── anti-patterns/
│   ├── overview.md                  · 46 örüntülük katalog + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · tam örüntü dizini AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Yetki / Özellik / Bağlam — üç eksen
├── mtac.md                          · kipsel-zamansal mimari hesaplama
├── counterfactual.md                · karşı-olgusal akıl yürütme motoru
├── adjunctions.md                   · kanonik mimari eşleniklikler
├── audit-protocol.md                · külliyat-denetim iş akışı
├── dual-audience.md                 · geliştirici yüzeyi ve denetçi yüzeyi
├── self-application.md              · ATS-V tarafından ek açıklanmış ATS-V
├── operationalisation.md            · saf veri yardımcıları ve sağlamlık iğneleri
├── ats-v2-direction.md              · çıkarsama-öncelikli mimari ve verum arch query
├── red-team.md                      · hasmane tehdit modellemesi — saldırı vektörleri ve kapanışlar
└── cross-side-pin.md                · çekirdek ↔ Verum hizalama disiplini
```

Verum tarafındaki `core/architecture/` kütüphanesi, işlemsel ATS-V
katmanını sunan ve `mod.vr` tarafından yeniden dışa aktarılan on bir
alt modül dosyasına sahiptir: `types.vr`, `capability_ontology.vr`,
`anti_patterns.vr`, `mtac.vr`, `counterfactual.vr`, `adjunction.vr`,
`yoneda.vr`, `composition.vr`, `corpus.vr`, `phase.vr` ve `parse.vr`.
Her biri türlerini, yardımcı işlevlerini ve `crates/verum_kernel/src/arch*.rs`
içindeki çekirdek tarafı karşılığına uzanan `@kernel_discharge(...)`
aksiyom köprülerini sunar. Tam katalog için
[işlemselleştirme](./operationalisation.md) sayfasına ve her iki tarafı
adım adım kilitli tutan hizalama güvencesi için
[karşı taraf iğnesi](./cross-side-pin.md) sayfasına bakın.

Mimari türlendirmeye yeni başlayan bir okuyucu
**[primitives/overview](./primitives/overview.md) →
[lifecycle](./primitives/lifecycle.md) →
[anti-patterns/overview](./anti-patterns/overview.md) →
[orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)**
yolunu izlemelidir. Doğrulama mühendisliği geçmişinden gelen bir
okuyucu ise **[CVE/overview](./cve/overview.md) →
[primitives/foundation](./primitives/foundation.md) →
[mtac](./mtac.md) → [counterfactual](./counterfactual.md)** yolunu
yeğleyebilir.

## 11. ATS-V’nin geniş Verum resmindeki yeri {#11-where-ats-v-fits-in-the-wider-verum-picture}

ATS-V, Verum’un taşıdığı kesişen üç tür sistemi boyutundan biridir:

- **Değer tür sistemi** — iyileştirme türleri (refinement types),
  bağımlı türler, doğrusallık ve satır çokbiçimliliği ile
  Hindley-Milner. [Dil → Türler](/tr/docs/language/types) altında
  belgelenmiştir.
- **Doğrulama merdiveni** — `runtime` düzeyinden `certified` ve
  `synthesize` düzeyine uzanan sıralı anlamsal stratejiler
  (`core.architecture.types` içinde dokuz sıralı `VerifyStrategy`
  düzeyi ve on üç `@verify(...)` dilbilgisi anahtar sözcüğü ile).
  [Doğrulama](/tr/docs/category/verification) altında belgelenmiştir.
- **Mimari tür sistemi** — *bu* kategorinin kapsadığı alan.

Bu üç boyut aynı derleyiciyi, aynı tanı altyapısını ve aynı güvenilir
sınırı paylaşır. Doğrulama düzeneğindeki bir hata ATS-V’yi sağlamlıktan
düşüremez; mimari denetleyicideki bir hata da kanıt külliyatına
yanlış teoremler enjekte edemez. Ortogonallik yalnızca biçemsel değil,
yapısaldır.

Üçünü birbirine bağlayan üst düzey vizyon için
[Felsefe → İlkeler](/tr/docs/foundations/principles) sayfasına bakın.
