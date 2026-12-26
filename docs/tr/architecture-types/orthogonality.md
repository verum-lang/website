---
sidebar_position: 10
title: "Üç ortogonal eksen — Capability, Property, Context"
description: "Verum'un neden üç bağımsız statik izleme boyutu taşıdığı, her birinin neyi izlediği ve bunları birleştirmenin neden bir kategori hatası olduğu."
slug: "/tr/docs/architecture-types/orthogonality"
locale: "tr"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "640b4e8855328911"
---

# Üç ortogonal eksen — Capability, Property, Context {#three-orthogonal-axes-capability-property-context}

Verum hakkında yaygın bir yanlış okuma şöyledir: *"yetkinlikler,
özellikler ve bağlam sistemi hepsi bir işlevin ne yaptığını tanımlıyor —
kesinlikle üç farklı sözdizimiyle aynı şeylerdir?"* Değildirler. Bu üçü
**ortogonaldir**: her biri farklı bir yönü izler, farklı bir aşamada
çalışır, farklı bir maliyete sahiptir ve farklı bir nedenle başarısız
olur. Bunları birbirine karıştırmak, kod tabanlarını incelikli biçimlerde
eksik belirtimli bırakan bir kategori hatasıdır.

Bu sayfa, örneklerle birlikte Verum'un bu üçünü neden ayrı tuttuğunu,
nasıl iş birliği yaptıklarını ve her birinin diğerlerinin yakalayamadığı
ne tür hataları yakaladığını açıklar.

## 1. Bir bakışta üç eksen {#1-the-three-axes-at-a-glance}

| Eksen | Yaşadığı yer | Neyi izler | Aşama | Maliyet | Hata modu |
|-------|--------------|------------|-------|---------|-----------|
| **Capability (Yetkinlik)** | `@arch_module(exposes: [...], requires: [...])` | `cog`'un ne yapmasına *izin verildiği* | derleme zamanı mimari | 0 ns | `ATS-V-AP-001 CapabilityEscalation` — gövde, açık `requires` kısıtının ötesinde bir yetkinlik kullanır |
| **Property (Hesaplama Özelliği)** | İşlev türlerinde taşınan `PropertySet` (`pure fn` denetimleri) | İşlevin *gövdesinin* fiilen ne yaptığı | derleme zamanı işlev-türü | 0 ns | `E503` — bir `pure fn`, `IO`, `Async`, `Mutates`, `FFI` veya `Spawns` işlemi çağırır |
| **Context (Bağlam)** | `fn` üzerinde `using [Database, Logger]` tümcesi | Çalışma zamanının *şimdi* hangi sağlayıcıları enjekte etmesi gerektiği | derleme zamanı DI imzası; çalışma zamanı araması | ~5–30 ns | `E600` / `E613` — çağrı noktasında eksik `provide` veya `using [...]` içinde bildirilmemiş bağlam |

Üç eksen, üç aşama, üç hata yüzeyi — seçilmelerinin nedeni, bir
gözden geçirenin bir işleve sorduğu üç farklı *mühendislik sorusuna*
karşılık gelmeleridir:

- *"Sistemin bu bölümünde buna izin veriliyor mu?"* — yetkinlik.
- *"Bu işlev fiilen ne hesaplıyor?"* — hesaplama özelliği.
- *"Bu işlevin çağrı anında neye ihtiyacı var?"* — bağlam.

Tek bir mekanizma, bunların en az ikisinde kesinlik kaybetmeden
üçüne birden yanıt veremez.

## 2. Ortogonalliğin gösterimi {#2-the-orthogonality-demonstrated}

Her biri bu üç eksenin farklı birleşimlerini taşıyan dört işlevi ele
alalım:

### 2.1 Saf aritmetik — üçünden hiçbiri {#2-1-pure-arithmetic-none-of-the-three}

```verum
pure fn square(x: Int) -> Int { x * x }
```

- **Yetkinlik (Capability):** yok — saf hesaplama.
- **Hesaplama özelliği (Property):** `{Pure}` — G/Ç, eşzamansızlık, değiştirme veya harici okuma/yazma yok.
- **Bağlam (Context):** yok — sağlayıcı gerekmiyor.

Mümkün olan en basit işlev. Üç eksenin tümü sıfırdadır. Tür denetleyicisi
her birini ayrı ayrı doğrular; hiçbiri diğerlerinden çıkarsanmaz.

### 2.2 Günlükleme — özellik + bağlam, cog düzeyinde yetkinlik {#2-2-logging-property-context-cog-level-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Yetkinlik (Capability):** *cog*, mimari yetkinlik yüzeyini
  sabitlerken `requires` içinde `Capability.Read(ResourceTag.Logger)`
  (veya `@arch_module(...)` içinde `Capability.Custom("logger")`
  biçiminde yazılan ve `core.architecture.types.Capability` içindeki
  `Capability.CustomCapability("logger")` Verum varyantına karşılık gelen
  kanonik özel yetkinlik) bildirir.
  İşlevin kendisi yeni bir mimari bildirim getirmez.
- **Hesaplama özelliği (Property):** `{IO}` — gövde `Logger` üzerinden
  G/Ç gerçekleştirir.
- **Bağlam (Context):** `using [Logger]` — çalışma zamanı bir `Logger`
  sağlayıcısı enjekte etmelidir.

Bir bağlam *kullanan* bir işlev çalışma zamanı DI gereksinimi taşırken,
`cog` mimari yetkinlikleri ayrı olarak sabitler. Bir hesaplama
özelliğine sahip bir işlev ise mutlaka bir bağlam gerektirmez (örneğin,
hiçbir bağlam sağlayıcısı olmadan doğrudan dosya işlemlerinin yol açtığı
`{IO}`).

### 2.3 Doğrudan dosya yazma — yetkinlik + özellik, bağlam yok {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Yetkinlik (Capability):** `cog`'un mimari sabitleyicisi
  `Capability.Write(ResourceTag.File("/tmp/dump"))` yetkinliğini hesaba
  katar.
- **Hesaplama özelliği (Property):** `{IO, Fallible}` — gövde, başarısız
  olabilecek dosya G/Ç işlemi gerçekleştirir.
- **Bağlam (Context):** yok — `write_bytes`, `using [...]` içinden çekilen
  bir sağlayıcı değil, `core.io.file` modülündeki serbest bir işlevdir.

Burada yetkinlikler ve hesaplama özellikleri birlikte hareket ederken
bağlamlar etmez. İşlev dosyaya durumsuz bir kütüphane katmanı aracılığıyla
ulaşır; çalışma zamanı bağlam listesi boştur.

### 2.4 Tam üçlü — giden gRPC + DI + özellik {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **Yetkinlik (Capability):** `cog`,
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)` (giden
  gRPC için), `Capability.Read(ResourceTag.Logger)` ve `@arch_module(...)`
  içinde `Capability.Custom("tracing")` (Verum `Capability`
  numaralandırmasında `Capability.CustomCapability("tracing")` olarak
  temsil edilir ve `core.architecture.capability_ontology` içinde
  kayıtlıdır) yetkinliklerini sabitler.
- **Hesaplama özelliği (Property):** `{Async, Fallible, IO}`.
- **Bağlam (Context):** `using [FraudClient, Logger, Tracer]`.

Üç eksenin tümü önemsiz olmayacak şekilde etkindir. Her biri farklı bir
hata sınıfını yakalar:

- *Yetkinlik* şunu yakalar: `cog`, giden gRPC'ye izin vermeden `requires`
  sabitlemesi yapar ancak gövde bunu kullanır — `ATS-V-AP-001`.
- *Hesaplama özelliği* şunu yakalar: bir `pure fn`, `fetch_score` işlevini
  çağırır — hesaplama özelliği hatası (`E503`).
- *Bağlam* şunu yakalar: çağrı noktası bir `FraudClient` için `provide`
  vermez — bağlam denetimi hatası (`E600`).

Bu eksenlerden herhangi birini kaldırmak, bu hata sınıflarından birinin
sessizce sızmasına izin verirdi.

## 3. Neden birleştirilmiyorlar? {#3-why-not-unify-them}

Doğal bir tasarım içgüdüsü "bu gereksiz tekrara benziyor; üçünü tek bir
mekanizmada birleştirelim" der. Buna karşı nedenler şunlardır:

### 3.1 Farklı soyutlama düzeyleri {#3-1-different-abstraction-levels}

- **Yetkinlik**, *cog* düzeyinde yaşar — derleme birimi hakkında statik
  bir mimari olgudur.
- **Hesaplama özelliği**, *işlev* düzeyinde yaşar — belirli bir işlevin
  gövdesi ve çağırdıkları hakkında statik bir olgudur.
- **Bağlam**, *çağrı* düzeyinde yaşar — `provide` kapsamları üzerinden
  çağrı başına çözümlenen dinamik bir bağımlılıktır.

Her biri farklı bir kapsamda anlamlıdır. Bu kapsamlardan herhangi birindeki
tek bir eksen, diğerlerindeki bilgiyi kaybeder.

### 3.2 Farklı hedef kitleler {#3-2-different-audiences}

- Yetkinlik **mimara/denetçiye** konuşur: "bu `cog` ne yapabilir?"
- Hesaplama özelliği **çağırana** konuşur: "bunu çağırdığımda ne
  beklemeliyim?"
- Bağlam **çalışma zamanına/operatöre** konuşur: "hangi sağlayıcıları
  bağlamalıyım?"

Birleştirilmiş bir mekanizma, her hedef kitleyi diğerlerine yönelik
bilgiler arasında ayıklama yapmaya zorlardı.

### 3.3 Farklı maliyet profilleri {#3-3-different-cost-profiles}

- Yetkinlik ve Hesaplama Özelliği denetimleri tamamen derleme zamanlıdır;
  sıfır maliyetlidir.
- Bağlam çözümlemesi çalışma zamanlıdır — sağlayıcı araması çağrı başına
  ~5–30 ns tutar.

Bağlamı mimari düzeye (yetkinliğe) yükseltmek dinamik dağıtımını
kaybettirir; yetkinliği çalışma zamanına indirmek ise derleme zamanı
yaptırımını kaybettirir. Maliyet asimetrisi ayrımı zorunlu kılar.

### 3.4 Farklı hata kurtarma biçimleri {#3-4-different-failure-recoveries}

- Bir yetkinlik hatası *mimari* bir kusurdur — `cog`'un fiili çağrıları,
  bildirilen `requires` sabitleyicisini aşar.
- Bir hesaplama özelliği uyumsuzluğu *işlev sözleşmesi* hatasıdır — bir
  `pure fn`, saflık sınırını ihlal eder.
- Bir bağlam çözümleme hatası *bağlama (wiring)* hatasıdır — çevreleyen
  kapsam gereken bağımlılığı `provide` ile sağlamamıştır.

Her hata kategorisi farklı bir giderme disiplini gerektirir.

## 4. Nasıl iş birliği yaparlar — gerektirme zinciri {#4-how-they-cooperate-the-implication-chain}

Üç eksen başarısızlıkta bağımsızdır ancak yeterlilikte ilişkilidir:

```text
context     →  capability   :  using [Database], requires içinde Read(Database) sabitlemesini motive eder
property    →  capability   :  gövdenin {IO} / Reads(Network) / Writes(FileSystem) özellikleri cog G/Ç'sini yansıtır
capability  ↛  property     :  bir yetkinlik bildirmek, her işlev gövdesinin onu kullandığı anlamına GELMEZ
property    ↛  context      :  gövdenin {IO} özelliği, bağlam güdümlü DI anlamına GELMEZ
```

Derleyicinin bugün sınırı nasıl denetlediği:

- Satır tabanlı yetkinlik çıkarımı (`phase_ats_v` ve `verum arch query`),
  işlev gövdelerindeki tanınan ilkel çağrılardan yetkinlik atomlarını
  çıkarır, bunları çözümlenen çağrılar ve protokol `@max_shape` sınırları
  boyunca geçişli olarak yayar ve yazılmış bir `@arch_module(requires: [...])`
  sabitleyicisine karşı yargılar.
- `exposes`, birleşim sırasında eş `cog`'lara sunulan yüzeyi bağımsız
  olarak bildirir (`B.requires ⊆ A.exposes`); gövdenin neyi kullanmasına
  izin verildiğini genişletmez.
- Fazla bildirim, çıkarılan yüzey kapalı olduğunda `dead_rights` olarak
  ayrıca yüzeye çıkarılır; açık bir `requires` sabitleyicisine karşı eksik
  bildirim ise `AP-001` yetki yükseltme hatasıdır.

## 5. Derleme zamanı / çalışma zamanı ayrımı {#5-the-compile-time-runtime-split}

Derleme zamanı işi sıralı aşamalarda gerçekleşir:

```text
   ┌─────────────────────────────────────┐
   │  Aşama 1: değer tür denetimi        │
   │  (Hindley-Milner + iyileştirmeler)  │
   │                                     │
   │  → hesaplama özelliklerini denetler │
   │  → bağlam imzalarını denetler(E6xx) │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Aşama 2: ATS-V mimari denetimi     │
   │  (phase_ats_v: Shape + satır çık.)  │
   │                                     │
   │  → yetkinlik disiplinini denetler   │
   │  → sınır ve yaşam döngüsü sab. den. │
   │  → kanıt dürüstlüğü girdilerini den.│
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Aşama 3: anti-desen kataloğu       │
   │  (46 RFC kodlu denetim)             │
   │                                     │
   │  → AP-001 .. AP-046                 │
   └─────────────────────────────────────┘
```

Değer tür denetimi ve ATS-V mimari denetimi bağımsız katmanlardır;
46 desenlik katalog ayrıştırılmış `Shape` yapısını, çıkarılan yetkinlik
yüzeyini, `cog`'lar arası kayıt defterini ve kanıt dürüstlüğü girdilerini
tüketir.

Çalışma zamanında *yalnızca* bağlam sistemi DI kalır. Yetkinlikler ve
hesaplama özellikleri silinir; bunlar yalnızca derleme zamanına özgüdür.

## 6. Somut tanılama yüzeyleri {#6-concrete-diagnostic-surfaces}

Her eksenin kararlı hata kodlarına sahip kendi tanılama ailesi vardır:

### 6.1 Yetkinlik tanılamaları — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not declare Network in `requires`.
   |
note: cog `payment.settlement` declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 Hesaplama özelliği tanılamaları — `E503` / `E504` {#6-2-computational-property-diagnostics-e503-e504}

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ calls a function with computational
   |                                 properties {Async, IO}, excluded by `pure fn`.
```

### 6.3 Bağlam tanılamaları — `E600` / `E613` {#6-3-context-diagnostics-e600-e613}

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider in scope.
   |
help: add `provide FraudClient = …;` in an enclosing scope, or
      declare `using [FraudClient]` on the enclosing function.
```

Kanonik terminoloji ve `ATS-V-AP-NNN` kayıt defteri için
[Sözlük](/tr/docs/reference/glossary) ve
[Anti-desenlere genel bakış](./anti-patterns/overview.md) sayfalarına bakın.

## 7. Çözümlü örnek — aynı kod, üç bakış açısı {#7-worked-example-the-same-code-three-perspectives}

Her eksenden bakılan tek bir işlev:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

Aynı işlev her açıdan:

| Açı | Bize ne anlatır |
|-----|-----------------|
| **Mimar** (yetkinlik ekseni) | Bu `cog`'un `requires` sabitleyicisi giden gRPC'ye, `users` veritabanını okumaya, günlüklemeye ve `fraud` yapılandırmasını okumaya izin verir; `exposes` yüzeyi eşlere veritabanı okuma sunar. |
| **Çağıran** (hesaplama özelliği ekseni) | Bu işlev `{Async, Fallible, IO}` taşır — askıya alınır, `Err` döndürebilir ve G/Ç gerçekleştirir. |
| **Operatör** (bağlam ekseni) | Çalışma zamanında çağrı noktası bir `FraudClient`, bir `Logger` ve bir `Config` sağlayıcısını `provide` ile vermelidir. |

Üç hedef kitle, üç bağımsız belirtim — hepsi aynı kod tarafından
taşınır. Bu üçünden hiçbiri, bilgi kaybı olmadan diğerlerinden
türetilemez.

## 8. Uygulamalı ortogonallik — doğru ekseni seçme {#8-the-orthogonality-applied-choosing-the-right-axis}

Kod gözden geçirenler için bir kılavuz:

- *"Bu `cog` asla diske yazmamalıdır."* → **Yetkinlik (Capability)**
  kısıtı. `@arch_module(requires: [...])` ile ifade edin ve yaptırım için
  `AP-001`'e (ve `verum arch query`'ye) güvenin.
- *"Bu işlev G/Ç yapmamalı veya çağıranın durumunu değiştirmemelidir."* →
  **Hesaplama özelliği (Property)** kısıtı. Derleyicinin `IO`, `Async`,
  `Mutates`, `ReadsExternal`, `WritesExternal`, `FFI` ve `Spawns`
  özelliklerini reddetmesi için işlevi `pure fn` olarak işaretleyin.
- *"Bu çağrının şu anda bir günlükleyiciye ihtiyacı var."* →
  **Bağlam (Context)** kısıtı. İşlev üzerinde `using [Logger]` ile ifade
  edin.

Ayrıntı düzeyine uyan ekseni seçin. Bir yetkinlik kısıtı `cog` içindeki
*tüm* koda uygulanır; bir hesaplama özelliği kısıtı *tek bir* işleve
uygulanır; bir bağlam kısıtı ise *tek bir* çağrıya uygulanır.

## 9. Yaygın kafa karışıklıklarının giderilmesi {#9-common-confusions-resolved}

### "`using [Logger]` zaten bir yetkinlik değil mi?" {#isn-t-using-logger-already-a-capability}

Hayır. `using [Logger]` bir *çalışma zamanı DI bağlamasıdır* — çağrı
noktasında `provide` aracılığıyla bir `Logger` sağlayıcısı verilmelidir.
Karşılık gelen mimari yetkinlik `Capability.Read(ResourceTag.Logger)`
(veya `core.architecture.types.Capability` içinde
`Capability.CustomCapability("logger")` olarak temsil edilen
`@arch_module(...)` yazımı `Capability.Custom("logger")`) olup,
`@arch_module(...)` içinde derleme zamanlı bir mimari izindir. İkisi farklı katmanlarda yaşar ve
farklı soruları yanıtlar.

### "Cebirsel etkiler tam olarak bu değil mi?" {#aren-t-algebraic-effects-exactly-this}

Verum'da *cebirsel etkiler (algebraic effects)* yoktur. Hesaplama
özellikleri sistemi, hiçbir işleyici (handler) mekanizması olmadan
derleme zamanında `PropertySet` (`Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Divergent`, `Allocates`, `Deallocates`, `ReadsExternal`,
`WritesExternal`, `FFI`, `Spawns` ve ayrıca kaynak etiketli `Reads` /
`Writes` / `SpawnsKind`) kümesini izler. Bağlam sistemi ise cebirsel
etki işleyicileri değil, statik gereksinim denetimli bağımlılık
enjeksiyonudur. Hesaplama özelliklerini «cebirsel efektler» olarak
adlandırmak her iki mekanizmayı da yanlış ifade eder.

### "Yetkinlikler neden `cog`'lar yerine işlevlere konmuyor?" {#why-not-put-capabilities-on-functions-instead-of-cogs}

İşlev başına yetkinlik satırları *çıkarılan* görünüm olarak mevcuttur
(`verum arch query` işlev başına `functions[].atoms` ve `open_over`
satır değişkenleri üretir ve protokol sınırları `@max_shape(...)`
aracılığıyla gerçekleştirimleri sınırlar). Birincil *bildirilen*
yetkinlik sabitleyicisi `cog` düzeyinde yaşar; çünkü mimari inceleme
`cog` taneciklidir — denetçiler her özel yardımcı üzerinde yinelenen ek
açıklamalar sürdürmek yerine modülleri ve birleşim sınırlarını inceler.

## 10. Çapraz başvurular {#10-cross-references}

- [Capability ilkeli](./primitives/capability.md) — mimari izin türü.
- [İşlevler — saflık ve hesaplama özellikleri](../language/functions.md#purity-and-computational-properties) —
  işlev düzeyinde `pure fn` ve `PropertySet` denetimi.
- [Bağlam sistemi](../language/context-system.md) — çalışma zamanı DI
  mekanizması (`context`, `provide`, `using`).
- [ATS-V-2 çıkarım öncelikli mimari](./ats-v2-direction.md) — satır
  tabanlı yetkinlik çıkarımı ve `verum arch query`.
- [Anti-desen AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [Anti-desen AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022)
  — birleşim zincirleri boyunca çok sekmeli yetkinlik yükseltme.
- [Doğrulama → sağlamlık kapıları](../verification/soundness-gates.md)
  — sürümler genelinde denetim düzeyinde doğrulama kapıları.
