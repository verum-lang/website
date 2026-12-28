---
sidebar_position: 2
title: "Capability — birinci sınıf olasılık"
description: "Capability ilkeli: her mimari izin bir değerdir, bileşim boyunca korunur ve bağlam sistemine diktir."
slug: "/tr/docs/architecture-types/primitives/capability"
locale: "tr"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Capability — birinci sınıf olasılık {#capability-first-class-possibility}

Bir **yetenek (capability)** birinci sınıf bir mimari izindir: `Capability`
türünde bir değerdir; açıkça bildirilir, cog bileşimi boyunca korunur ve
derleme zamanında denetlenir. Yetenekler *"bu cog ne yapabilir?"* sorusunu
yanıtlar — *"çalışma zamanında hangi sağlayıcıların bağlanması gerekir?"*
(bu [bağlam sisteminin](../../language/context-system.md) işidir) ya da
*"gövde hangi hesaplama özelliklerini taşır?"* (bu
[hesaplama özelliklerinin](../../language/functions.md#purity-and-computational-properties)
işidir) sorularını değil.

Bu üç eksenin birbirine dikliği
[Birbirine dik üç eksen](../orthogonality.md) sayfasında belgelenmiştir.
Bu sayfa doğrudan `Capability` ilkelinin kendisine odaklanır.

## 1. Capability türü {#1-the-capability-type}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Dokuz varyant tüm mimari izin yüzeyini kapsar. Her varyant, denetçilerin
aynı türden iki yeteneği birbirinden ayırt edebilmesine yetecek kadar yük
taşır — `Read(File("./config"))`, `Read(File("./users"))` değerinden
farklıdır.

Destekleyici varyant türleri her yeteneğin *hedeflerini* tanımlar:

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (kütüphane_adı, sembol)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);        // milisaniye cinsinden son tarih süresi

public type ExpirationPolicy is
    | AtUnixTime(Int)        // Unix-epoch saniyesi
    | AfterDuration(Int)     // milisaniye cinsinden süre
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

12 `NetProtocol` varyantı, ATS-V'nin mimari katmanda izlediği kanonik
kablo protokolü kümesini kapsar. HTTP ailesi `Http` (HTTP/1.x) varyantını
`Http2` ve `Http3` varyantlarından ayırır, çünkü devreye alınmış
yapılandırmaya yönelik denetim kontrolleri farklıdır — `Http2`
Rapid-Reset CVE-2023-44487 yüzeyini taşır, `Http3` QUIC aktarım
hususlarını devreye sokar ve `Http` (1.x) kendi operasyonel profiline
sahiptir. `WebSocket`, `Mqtt` ve `Amqp` varyantları ise yön
anlambiliminin tipik olarak `Bidirectional` olduğu çift yönlü ileti
kuyruğu tarzı protokolleri kapsar.

## 2. İki yuva — `exposes` ve `requires` {#2-the-two-slots-exposes-vs-requires}

Bir cog'un `Shape` yapısı bağımsız olarak yazılan iki kısıt taşır:

- **`requires`**, bileşenin gerektirdiği yetenekleri sınırlar. Derleyici,
  çıkarılan gövde kullanımını bu kısıtla karşılaştırır. Açık bir gereksinim
  dışında kalan tanınmış bir kullanım `AP-001 CapabilityEscalation` hatasıdır.
- **`exposes`**, bileşim için diğer bileşenlere sunulan yetenekleri
  tanımlar. Gövdeye ek izinler vermez ve tek başına gövde kullanım
  çıkarımı bu sunulan yüzeyi doğrulamaz.

Atlanmış bir alan o yüzey üzerinde herhangi bir kısıt getirmez. Açık
bir boş liste ise yüzeyi boş olmaya zorlar. `foundation` veya `lifecycle`
gibi üstveriler `requires: []` anlamına gelmez. Yetenek bildirimleri
çalışma zamanı bağlam sağlayıcıları kurmaz; bu,
[bağlam sistemindeki](../../language/context-system.md) `provide` ve
`using` yapılarının görevidir.

## 3. Bileşim boyunca yetenek korunumu {#3-capability-conservation-across-composition}

Yapısal bileşim denetimi, bir tüketicinin gereksinimlerini bir
sağlayıcının sunduğu yeteneklerle karşılaştırır. Bu, sağlanan mimari
değerleri denetler; tek başına gerçeklenimin bu yetenekleri sunduğunu,
çalışma zamanı sağlayıcısının kurulu olduğunu veya bir bileşeni
değiştirmenin davranışı ve kaynak sahipliğini koruduğunu kanıtlamaz.

Derleyici yetenek çıkarımı, olguları çözümlenmiş çağrılar üzerinden ayrı
olarak yayar. Bir yardımcıyı özel (private) yapmak onun gerektirdiği
yetenekleri kaldırmaz. Çözümlenmemiş çağrılar ve açık satırlar sorguda
görünür kalır ve eksik bir çizgeden bunların yokluğu çıkarılamaz. Sağlam
bir gerçeklenim-karşılık iddiası, seçilen kod, yapılandırma ve sınır
sözleşmesi için de kanıt gerektirir.

## 4. Ergonomik kurucular {#4-ergonomic-constructors}

`Capability`, `Boundary` veya `ModuleShape` değerlerini programatik
olarak oluşturan Verum kodunda (örneğin Verum tarafı denetim yardımcıları,
test düzenekleri veya şekil oluşturucular), tekrar tekrar
`Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` yazmak
uzun ve zahmetlidir. Standart kütüphane, doğrudan kanonik `Capability`
varyantlarını döndüren on üç **ergonomik yetenek oluşturucusunu** ve iki
**`ExpirationPolicy` oluşturucusunu**
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
modülünde sunar.

:::note{title="Öznitelik sözdizimi ve kütüphane oluşturucuları"}
`@arch_module(requires: [...], exposes: [...])` özniteliklerinde çekirdek
ayrıştırıcısı (`verum_kernel::arch_parse::parse_capability`), AST
üzerinden doğrudan **kanonik `Capability.<Variant>(...)` kurucu
biçimlerini** ayrıştırır. `@arch_module(...)` ek açıklamalarının içinde
kanonik kurucuları kullanın; kütüphane düzeyinde `Capability` değerleri
oluşturan Verum kodunda ise `capability_*` işlevlerini kullanın.
:::

### 4.1 Ağ yeteneği oluşturucuları {#4-1-network-capability-builders}

| Oluşturucu | Eşdeğer kanonik biçim | Kullanım |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | Gelen HTTP/1.1 (eski istemciler) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | Gelen HTTP/2 (tarayıcı + modern CLI) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | Gelen HTTP/3 (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | Giden HTTP (herhangi bir sürüm, soyut) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | gRPC sunucusu |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | WebSocket sunucusu |

### 4.2 Kalıcılık yeteneği oluşturucuları {#4-2-persistence-capability-builders}

| Oluşturucu | Eşdeğer kanonik biçim | Kullanım |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | SQL bağlantısı (ör. `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | Dosya sistemi / nesne deposu URI'si (ör. `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Kafka / NATS / Redis-Streams konusu |

### 4.3 Görev başlatma yeteneği oluşturucuları {#4-3-spawn-capability-builders}

| Oluşturucu | Eşdeğer kanonik biçim | Kullanım |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | Yapılandırılmış eşzamanlılık başlatma (kanonik varsayılan) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | Operatör denetimli kapanmaya sahip uzun ömürlü artalan süreci |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | Açık son tarihli çalışan görev |

### 4.4 Süre sınırlı yetenek oluşturucuları {#4-4-time-bound-capability-builders}

| Oluşturucu | Eşdeğer kanonik biçim | Kullanım |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Türlü bir sürenin ardından sona eren yetenek (oturumlar, imzalı URL kiralamaları) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | Doğrudan `Capability.TimeBound(...)` ile kullanılacak temel `ExpirationPolicy` biçimi |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | Mutlak son tarihler için temel `ExpirationPolicy` biçimi |

### 4.5 Öznitelik bildirimi ve kütüphane oluşturumu {#4-5-attribute-declaration-vs-library-construction}

`@arch_module(...)` içinde **kanonik** varyant kurucularını kullanan
bir modül bildirimi (doğrudan `arch_parse` tarafından ayrıştırılır):

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

**Verum kütüphane kodunda** `core.architecture.types` içindeki ergonomik
oluşturucuları kullanarak birebir aynı yetenek listesini oluşturmak:

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

Her ikisi de birebir aynı kanonik `Capability` varyant değerlerini üretir.
Çapraz taraf sabitleme paketi ([cross-side-pin](../cross-side-pin.md),
`pin_capability_variants_aligned` aracılığıyla) dokuz `Capability`
varyantını, `capability_tag`'i ve `CapabilitySchema`'yı
`core/architecture/types.vr` ile `verum_kernel` arasında sabitler;
on üç `capability_*` ve iki `expiration_*` yardımcı oluşturucu ise
doğrudan bu varyantlar üzerine kurulu saf-Verum kolaylık kurucularıdır.

### 4.6 Kanonik varyantların doğrudan kullanılacağı durumlar {#4-6-when-to-use-canonical-variants-directly}

Üç durumda kanonik kurucular gereklidir veya tercih edilir:

1. **`@arch_module(...)` öznitelikleri**: çekirdek öznitelik ayrıştırıcısı
   doğrudan kanonik `Capability.<Variant>(...)` kurucu biçimlerini eşleştirir.
2. **Örüntü eşleme**: `exposes` veya `requires` üzerinde gezinen bir
   denetim tüketicisi `Capability.Read(...)`, `Capability.Network(...)`
   vb. değerlere göre eşleme yapar.
3. **Yaygın olmayan şekiller**: `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` için bir oluşturucu yoktur — kanonik
   kurucular tüm `NetProtocol × NetDirection` uzayını kapsar.

## 5. Satır tabanlı yetenek çıkarımı {#5-row-based-capability-inference}

Derleyici, satır tabanlı geçişli çözümleme
(`verum_kernel::arch_capability_inference` ve `phase_ats_v`) yoluyla
işlev gövdelerinden gerekli yetenekleri çıkarır:

- `canonical_ontology()` içinde kayıtlı yollara yapılan doğrudan çağrılar
  (örneğin `core.io.fs.read_file`, `core.net.tcp.connect`,
  `core.shell.exec`, `core.security.random.bytes`, `core.io.fs.fsync`),
  `computed` yetenek atomları üretir.
- Çağrı kenarları, özetleri yerel yardımcılar (karşılıklı özyinelemeli
  SCC'ler dahil) ve oturumda daha önce derlenmiş modüller boyunca
  geçişli olarak yayar.
- Protokol parametreleri üzerinden yapılan çağrılar, protokolün
  `@max_shape(...)` sınırını bir `cited` olgusu olarak katkılar;
  çözümlenmemiş çağrılanlar ve açık geri çağırım satırları tahmin
  edilmek yerine açıkça yüzeye çıkarılır.

Bir modül `@arch_module(requires: [...])` bildirdiğinde, bu sabitin
dışında kalan çıkarılmış herhangi bir yetenek `ATS-V-AP-001
CapabilityEscalation` tetikler. Çıkarılan yüzeyi, yazılmış sabitleri,
yetki yükseltmelerini, ölü hakları ve çözümlenmemiş çağrıları doğrudan
şu komutla inceleyin:

```bash
verum arch query --at src/avatar_store.vr --json
```

Tam sorgu sözleşmesi için
[ATS-V-2 çıkarım-öncelikli mimari](../ats-v2-direction.md#what-ships-today)
bölümüne bakın.

## 6. `consumes` alanı {#6-the-consumes-field}

`ModuleShape` üzerinde `exposes` ve `requires` alanlarının yanında,
cog tarafından harcanan sınırlı kaynakları (entropi veya hesaplama
bütçeleri gibi) bildiren `consumes: List<Text>` yer alır:

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

`requires`, cog'un gövdesi için izin verilen yetenekleri listelerken,
`consumes` açık harcama girdilerini izler. Aşağı akış muhasebesine
serbest biçimli dize enjeksiyonunu önlemek için (`AT-5` kapanışı
`kernel_arch_consumes_format_check`), her girdi kanonik dilbilgisiyle
eşleşmek ZORUNDADIR:

```text
<resource_kind>/<positive_int> <unit>
```

burada `<unit>`, `{bytes, ops, ms, ns}` kümesinden biridir. Hatalı
biçimlendirilmiş girdiler `Error` şiddetinde
[`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025)
tetikler.

| Örnek girdi | Anlam |
|-------------|-------|
| `"randomness/16384 bytes"` | 16 384 bayt kriptografik rastgelelik |
| `"compute/1000000 ops"` | 1 000 000 sınırlı hesaplama işlemi |
| `"deadline/50 ms"` | 50 milisaniye son tarih bütçesi |
| `"timer/500 ns"` | 500 nanosaniye zamanlayıcı bütçesi |

## 7. Capability — property — context: diklik {#7-capability-property-context-the-orthogonality}

Yaygın bir yanlış okuma: "capability yan etkiyle aynıdır, yalnızca
mimari olarak yazılmıştır". Öyle değildir. Bu üç kavram *birbirine diktir*
ve farklı roller oynar.

| Eksen | Nerede yaşar | Ne zaman denetlenir | Maliyet |
|-------|--------------|---------------------|---------|
| **Capability** | `@arch_module(requires: [...], exposes: [...])` | derleme zamanı mimari | 0 ns |
| **Property** | `fn f(...) -> T {...}` bir `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) taşır | derleme zamanı işlev-türü | 0 ns |
| **Context** | `fn` üzerinde `using [Database, Logger]` yan tümcesi | derleme zamanı DI imzası, çalışma zamanı arama | ~5–30 ns arama |

Bir işlev aynı anda şunları yapabilir:

- `requires` alanı `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`
  izni veren bir cog'a ait olabilir.
- `{Async, Fallible, IO}` hesaplama özelliklerini taşıyabilir (gövdesi
  gerçekten başarısız olabilecek eşzamansız G/Ç gerçekleştirir).
- `using [Logger, MetricsSink]` bağlamını gerektirebilir (çalışma zamanı
  bu sağlayıcıları temin etmelidir).

Üç eksenin her biri farklı bir yönü kapsar:

- Gövdesi, cog'unun yazılmış `requires` sabiti dışında ağ G/Ç'si
  gerçekleştiren bir işlev `ATS-V-AP-001 CapabilityEscalation` hatasıdır.
- Gövdesi G/Ç gerçekleştiren bir `pure fn` bir hesaplama-özelliği
  hatasıdır (`E503`, ATS-V tarafından değil tür denetimi tarafından
  yakalanır).
- Çağrı yeri bir `Logger` için `provide` etmeyen `using [Logger]`
  işlevi bir bağlam-çözümleme hatasıdır (`E600`, ATS-V tarafından değil
  bağlam sistemi tarafından yakalanır).

Tam tartışma için [Birbirine dik üç eksen](../orthogonality.md)
sayfasına bakın.

## 8. Alt yapısal nicelik {#8-substructural-quantity}

Bir yeteneğin çokluğu — bir bağlamanın silinip silinmediği, tam olarak
bir kez mi kullanıldığı yoksa serbestçe mi kullanıldığı — `Capability`
varyantının içinde ifade *edilmez*. Verum, `@quantity(0 | 1 | omega)`
aracılığıyla bağlamalar üzerinde bir Nicel Tür Kuramı (QTT) disiplini
taşır:

| Nicelik | Anlam |
|---------|-------|
| `0` | silinmiş — yalnızca derleme zamanı / kanıt bağlaması, çalışma zamanında sıfır kullanım |
| `1` | doğrusal — bağlama tam olarak bir kez kullanılmalıdır |
| `omega` | kısıtsız — bağlama serbestçe kullanılabilir (varsayılan) |

Bir yetenek *bağlaması*, bağlama yerinin nicelik disiplinini devralır.
Doğrusal bir yetenek — tam olarak bir kez kullanılabilen bir yetenek —
`@quantity(1)` altında bağlanır (ihlaller `verum_kernel::arch_anti_pattern`
içindeki `AP-002 CapabilityLeak` ve `AP-016 CapabilityDuplication`
tanılarına karşılık gelir; bunlar çekirdek testleri/sondaları aracılığıyla
çalıştırılır ve henüz `PhaseInputs` veya `verum audit --arch-corpus`
içine bağlanmamıştır). `Capability` *türünün* kendisi küçük kalır
(dokuz varyant) ve çokluğu mevcut alt yapısal yüzeye devreder.

## 9. Yetenek ve bağlam sistemi — ikisi arasında köprü kurma {#9-capability-and-the-context-system-bridging-the-two}

Bağlam sistemi (`using [Database, Logger]`), Verum'un çalışma zamanı
bağımlılık enjeksiyonu (DI) mekanizmasıdır; yetenek ilkesi ise Verum'un
derleme zamanı mimari mekanizmasıdır. İkisi asimetrik biçimde işbirliği
yapar:

```text
context    →  capability  : using [Database, Logger], bu kaynakların requires içinde sabitlenmesini gerekçelendirir
capability ↛  context     : bir yetenek bildirmek çalışma zamanı sağlayıcısı KURMAZ veya ima ETMEZ
```

İşlevleri `Database` ve `Logger`'a dayanan bir cog, `@arch_module(requires: [...])`
içinde `Capability.Read(ResourceTag.Database("main"))` ve
`Capability.Read(ResourceTag.Logger)` gibi eşleşen mimari sabitleri
kaydederken, çağrı yerleri `provide` ile çalışma zamanı gerçeklenimlerini
sağlar. Yetenek bildirimleri asla çalışma zamanı sağlayıcıları sentezlemez
ve çalışma zamanı `provide` blokları asla bir cog'un yazılmış
`@arch_module(requires: [...])` sabitini genişletmez.

## 10. Özel yetenekler {#10-custom-capabilities}

Sekiz yerleşik varyantın ötesinde yetenek etiketlerine gereksinim duyan
kod tabanları, Verum tarafında `Capability.CustomCapability(Text)`
(ve `@arch_module(...)` içinde `Capability.Custom("tag")`) kullanır.

`AT-1` saldırı vektörünü (`core.architecture.anti_patterns` içindeki
`kernel_arch_capability_ontology_check`) kapatmak için, özel yetenek
etiketleri rastgele doğrulanmamış dizeler **değildir**: bir
`@arch_module(...)` bildiriminde kullanılan her özel etiket, kanonik
yetenek ontolojisinde
(`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`)
veya corpus tarafından genişletilmiş bir kayıt defterinde kayıtlı
olmalıdır. Yedi temel kayıtlı özel etiket şunlardır:

- `"logger"`, `"metrics"`, `"tracing"` (gözlemlenebilirlik)
- `"config_read"`, `"config_admin"` (yapılandırma; `config_admin`,
  `transfers_privilege: true` ayarlar)
- `"supervisor_spawn"` (yapılandırılmış eşzamanlılık gözetimi)
- `"kernel_intrinsic"` (çekirdek boşaltma çağrısı;
  `transfers_privilege: true`)

Kayıtsız özel etiketler, denetlenmemiş ayrıcalıklar olarak sessizce
geçmek yerine ATS-V aşamasında reddedilir.

## 11. Uygulamalı örnek — yetenek akışı {#11-worked-example-capability-flow}

Üç cog'lu bir yığın düşünün:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (HTTP boundary)         (Avatar logic)            (S3 wire calls)
```

Mimari şekiller:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // NOT: Network sunmaz — s3_client'ı kapsüller
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Mimari denetimlerin doğruladıkları:

1. `storage.s3_client`, `requires` içinde giden TCP'yi sabitler ve
   onu `exposes` içinde sunar.
2. `app.avatar_store`, `storage.s3_client` ile bileşir (bunun `exposes`
   alanı giden TCP gereksinimini karşılar) ve `Network`'ü yeniden
   sunmadan yukarı akış çağıranlarına yalnızca veritabanı okuma/yazma
   sunar.
3. `app.web_handler`, `app.avatar_store` ile bileşir (bunun `exposes`
   alanı `web_handler`'ın veritabanı gereksinimlerini karşılar) ve
   gelen HTTP sunar.

Bir denetçi üç `Shape` yapısını okur ve yığın boyunca hedeflenen
yetenek kapsüllemesini görür; `verum arch query` ise her cog'un
gövdesini yazılmış `requires` sabitine göre doğrular.

## 12. Yetenek ve güvenlik sınırları {#12-capability-and-security-boundaries}

ATS-V yetenekleri bir sanal alan (sandbox) değil, *mimari* bir
disiplindir. Denetçilere *programın ne yapabileceğini* söyler; tek
başlarına kötü niyetli bir cog'un sistem çağrısı katmanına ulaşmasını
engellemez. Çalışma zamanı yalıtımı için aynı yetenek sözlüğü altında
çalışma zamanı etiket-akış denetimi gerçekleyen
[security/regions](../../stdlib/security/regions.md) ve
[security/labels](../../stdlib/security/labels.md) sayfalarına bakın.

Mimari yetenekler ve çalışma zamanı bölgeleri işbirliği yapar:
`Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` bildiren
ve çalışma zamanında ağ erişimini kaldıran bir bölge içinde çalışan
bir cog mimari olarak iyi-tiplidir, ancak çalışma zamanı denetimine
*takılacaktır*. İki katman birbirinden bağımsız kalite kapılarıdır.

## 13. Çapraz başvurular {#13-cross-references}

- [Birbirine dik üç eksen](../orthogonality.md) — Capability /
  Property / Context.
- [Boundary](./boundary.md) — cog kenarından neyin geçtiği.
- [Shape](./shape.md) — birleştirici taşıyıcı.
- [ATS-V-2 çıkarım-öncelikli mimari](../ats-v2-direction.md) —
  satır tabanlı yetenek çıkarımı ve `verum arch query`.
- [Anti-örüntü AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Anti-örüntü AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Bağlam sistemi](../../language/context-system.md) — bağımlılıkları
  sağlayıcı olarak sunan çalışma zamanı DI mekanizması.
- [İşlevler — saflık ve hesaplama özellikleri](../../language/functions.md#purity-and-computational-properties) —
  işlev düzeyindeki hesaplama özellikleri sistemi.
- [Güvenlik yetenekleri](../../stdlib/security/capabilities.md) —
  çalışma zamanı etiket-akış zorlaması.
