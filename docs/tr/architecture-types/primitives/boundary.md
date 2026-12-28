---
sidebar_position: 3
title: "Boundary — tipli coglar arası trafik"
description: "Boundary ilkeli: bir cog sınırını aşan her mesaj; mesaj türleri, değişmezler, aktarım kodlaması ve fiziksel katmandan oluşan tipli bir disiplinden geçer."
slug: "/tr/docs/architecture-types/primitives/boundary"
locale: "tr"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Boundary — tipli coglar arası trafik {#boundary-typed-cross-cog-traffic}

ATS-V'de bir **sınır (boundary)**, bir `cog`'un kenarıdır: verinin
`cog`'un içinden dışına (veya tersi yöne) geçtiği nokta. `Boundary`
kaydı, kenardan *neyin* geçtiğini ve *hangi disiplin altında* geçtiğini
tanımlar. [Capability ilkeli](./capability.md) "bu `cog` ne *yapabilir*?"
sorusunu yanıtlarken, Boundary ilkeli "`cog`'un *kenarlarından* ne geçer
ve nasıl geçer?" sorusunu yanıtlar.

Sınırlar, ontoloji anti-desen bandı aracılığıyla tiplendirilir ve
denetlenir: [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
(bildirilen `preserves` değişmezi gözetilmemiş),
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
(bildirilmemiş modüller arası mesaj türü) ve
[`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
(`AuthenticatedFirst` olmadan ağ sınırı).

## 1. Boundary kaydı {#1-the-boundary-record}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};
```

`core.architecture.types.Boundary` içinde altı alan
(`verum_kernel::arch::Boundary` yansıması), her biri sınırlar arası
disiplinin farklı bir yönünü taşır.

## 2. `MessageType` — hangi türde mesajlar geçer {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

Dört varyant (çekirdek tarafında `Typed { name, schema_hash }`,
`CapabilityTransfer { capability_tag }`, `Control { kind }` ve `Raw`
olarak yansıtılır):

- **`TypedMessage(name, schema_hash)`** — kararlı bir ada ve şema
  tanımlayıcısına sahip yapılandırılmış bir değer (örneğin `("UserCreated",
  "user_v3.proto")`). Uygulama mesajları için standart durum.
- **`CapabilityTransfer(capability_tag)`** — sınır boyunca devredilen
  bir yetkinlik. Sınırı aşan yetkinlikler verilerden ayrı izlenir ve
  mimari denetimlerde yüzeye çıkarılır.
- **`ControlFrame(kind)`** — protokolde denetim sinyalleri taşıyan
  protokol düzeyinde çerçeveler (`ack`, `ping`, el sıkışma, kalp atışı).
- **`RawMessage`** — opak baytlar; şeması doğrulayıcı tarafından
  bilinmeyen yabancı protokoller için kullanılır.

`messages_in` listesinde `RawMessage` barındıran bir `Boundary`, opak
baytları kabul eder ve bu mesajlarda daha sıkı şema denetiminden
feragat eder. Bir sınır boyunca bildirilmemiş bir mesaj türü göndermek
veya almak [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
hatasını tetikler.

## 3. `BoundaryInvariant` — sınır boyunca ne geçerli kalmalıdır {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

Beş kanonik değişmez:

- **`AllOrNothing`** — atomik: ya mesajın tamamı kenardan geçer ya da
  hiçbiri geçmez. Gelen mesajların kısmi okumaları veya giden mesajların
  kısmi yazmaları bu değişmezi ihlal eder.
- **`DeterministicSerialisation`** — aynı değer her seferinde aynı
  baytlara serileşir. Kanonik olmayan kodlamalar (örneğin serileştirilmiş
  bir yükte sırasız `Map` yineleme sırası) bu değişmezi ihlal eder.
- **`AuthenticatedFirst`** — herhangi bir yük baytı işlenmeden önce
  kimlik doğrulama tamamlanır. Çekirdek anti-desen denetleyicisinde
  (`verum_kernel::arch_anti_pattern`), `AuthenticatedFirst` değişmezini
  atlayan bir ağ sınırı
  [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
  hatasını tetikler ve başarısız olan bir değişmez girdisi
  [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
  hatasını tetikler. (Bugün bu üç sınır denetimi — `AP-012`, `AP-013`,
  `AP-014` — `arch_probe` ve çekirdek birim testleri aracılığıyla
  çalıştırılır; `phase_ats_v` ve `verum audit --arch-corpus` henüz
  `DiagnosticContext` girdilerini işlev gövdesi taramalarından
  doldurmamaktadır.)
- **`BackpressureHonoured`** — giden yazmalar sınırsız kuyruklar olmadan
  akış denetimi sinyallerine saygı duyar; bunu ihlal etmek
  `AP-012 InvariantViolation` hatasını tetikler.
- **`CustomInvariant(name)`** — denetim zamanında çözümlenen projeye
  özgü adlandırılmış değişmez.

## 4. `WireEncoding` — baytların nasıl düzenlendiği {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Beş kodlama (çekirdek tarafında `VerumNative`, `ProtoBuf { schema_path }`,
`Json { schema_url }`, `MsgPack` ve `RawBytes` olarak yansıtılır):

- **`VerumNative`** — Verum'un kanonik ikili kodlaması; Verum içi trafik
  için varsayılan.
- **`ProtoBuf(schema_path)`** — bir `.proto` şema yoluna başvuran
  Protocol Buffers.
- **`JsonEncoding(schema_url)`** — bir JSON Schema URL'sine veya
  belirtimine başvuran JSON.
- **`MsgPack`** — MessagePack kodlaması.
- **`RawBytes`** — opak baytlar; açıkça gerekçelendirilmedikçe
  işaretlenir.

Aktarım kodlaması `BoundaryInvariant` ile etkileşir: `VerumNative`
belirlenimci serileştirmeyi doğrudan desteklerken, `JsonEncoding`
kodlaması `DeterministicSerialisation` değişmezini gözetmek için açık
bir kanonikleştirme adımı (örneğin sıralanmış anahtarlar) gerektirir.

## 5. `BoundaryPhysicalLayer` — sınırın nerede bulunduğu {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Dört fiziksel katman (çekirdek tarafı dördüncü varyantı
`BoundaryPhysicalLayer::Network` olarak adlandırır):

- **`Intracrate`** — tek bir Verum derleme birimi içinde. Sınırı geçmek
  doğrudan bir çağrıdır.
- **`Intracess`** — tek bir işletim sistemi süreci içinde, `cog`'lar veya
  iş parçacıkları arasında (örneğin kanallar aracılığıyla).
- **`Ipc`** — aynı konaktaki iki işletim sistemi süreci arasında (Unix
  alan soketleri, paylaşımlı bellek veya borular).
- **`NetworkLayer`** — bir ağ protokolü (TCP, UDP, TLS, QUIC, HTTP,
  gRPC, WebSocket, MQTT, AMQP) üzerinden konaklar arasında. Ağ sınırları
  `BoundaryInvariant.AuthenticatedFirst` gerektirir (`AP-014`).

Fiziksel katman, hangi `WireEncoding` ve `BoundaryInvariant` değerlerinin
uygun olduğunu kısıtlar. `Intracrate` sınırları tipik olarak `VerumNative`
ve `AllOrNothing` kullanır; `NetworkLayer` sınırları ise açık serileştirme,
kimlik doğrulama ve geri basınç disiplini gerektirir.

## 6. `Shape.preserves` alanı {#6-the-shape-preserves-field}

`@arch_module(...)` içinde bir `cog`, genel yüzeyinin koruduğu sınır
değişmezlerini `preserves` alanı aracılığıyla bildirir:

```verum
@arch_module(
    preserves: [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
)
module my_app.api.handler;
```

`preserves` alanı, `ModuleShape` (çekirdek `Shape.preserves`) üzerinde
taşınan denetlenebilir değişmez iddiasıdır. Tam `Boundary` kayıtları
(`messages_in`, `messages_out`, `capability_handoff`, `wire_encoding`
ve `physical_layer` dahil) `core.architecture.types.Boundary` içinde
yaşar ve çekirdeğin `DiagnosticContext` sınır denetimlerini
(`boundary_invariant_status`, `dangling_message_types` ve
`network_boundaries_without_auth`) besler.

## 7. İş başında sınır denetimi {#7-the-boundary-check-in-action}

`verum_kernel::arch_anti_pattern` tarafından zorlanan `AP-012 InvariantViolation`
sözleşmesinin işlenmiş bir örneği (`phase_ats_v` ve
`verum audit --arch-corpus` araçlarının henüz `boundary_invariant_status`
alanını gövde taramalarından doldurmadığını unutmayın — bugün bu yüklem
`arch_probe` ve çekirdek birim testleri aracılığıyla çalıştırılır). `cog`,
`AuthenticatedFirst` bildirimini yapar:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // kimlik doğrulamadan önce gövdeyi okur
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // kimlik doğrulama okumadan SONRA
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

İşleyiciyi incelemek, kimlik doğrulamadan önce yük erişimini gösterir:

1. `log.info(f"received: {req.body}")` satırı, kimlik doğrulama
   tamamlanmadan önce `req.body` alanını gözlemler.
2. `validate_auth(auth)` yalnızca sonrasında çalışır.

Tanılama biçimi (`AP-012 InvariantViolation`, önerilen düzeltme için
`help:` kullanılır):

```text
error: [ATS-V ATS-V-AP-012] InvariantViolation (in `my_app.api.handler`): 1 boundary invariant(s) declared but not preserved: api.handler::AuthenticatedFirst
  --> src/handler.vr:8:5
   |
 8 |     log.info(f"received: {req.body}");
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ inbound payload read before validate_auth
   |
note: A `@arch_module(preserves: [...])` declaration is a load-bearing claim.
help: Either remove the invariant from `preserves` or move authentication before any access to req.body.
```

Düzeltilmiş kod:

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // artık kimlik doğrulamadan sonra
    process(req)
}
```

## 8. Sınır boyunca yetkinlik aktarımı {#8-capability-transfer-across-the-boundary}

Bir sınırı değer olarak aşan yetkinlik, `Boundary.capability_handoff`
yuvasında kaydedilir ve `MessageType.CapabilityTransfer(tag)` ile
eşleştirilir:

```verum
@arch_module(
    preserves: [BoundaryInvariant.AllOrNothing],
    exposes:   [Capability.Read(ResourceTag.Database("user_data"))],
)
module my_app.session_factory;

public fn create_session(user_id: UserId) -> SessionToken {
    SessionToken {
        owner:      user_id,
        capability: Capability.Read(ResourceTag.Database("user_data")),
    }
}
```

Üç ayrı anti-desen, sınır ve birleşim devirlerini korur:

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
  sınırı aşan bir mesaj `messages_in` / `messages_out` içinde
  bulunmadığında tetiklenir.
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
  birleştirilen bir eş, sağlayıcının `exposes` alanında bulunmayan bir
  yetkinlik gerektirdiğinde tetiklenir.
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
  çok sekmeli bir birleşim zinciri (`chain_length >= 2`), çağıranın
  bildirilen kapsamının ötesinde ayrıcalık yükselttiğinde tetiklenir.

## 9. Biçimler arası sınırlar {#9-cross-format-boundaries}

İki `cog` farklı `WireEncoding` değerleri üzerinden iletişim kurduğunda
(örneğin bir servis içinde `WireEncoding.VerumNative` ve harici bir
kenarda `WireEncoding.ProtoBuf("api_v1.proto")`), her iki taraf da
kendi kenarını tipli bir `Boundary` kaydıyla modeller ve dönüştürmeyi
açık bir sınır-çeviri modülüne yerleştirir:

```verum
mount core.architecture.types.{
    Boundary,
    BoundaryInvariant,
    BoundaryPhysicalLayer,
    MessageType,
    WireEncoding,
};

public fn external_api_boundary() -> Boundary {
    Boundary {
        messages_in:        [MessageType.TypedMessage("Request", "api_v1.proto")],
        messages_out:       [MessageType.TypedMessage("Response", "api_v1.proto")],
        capability_handoff: [],
        invariants:         [
            BoundaryInvariant.AllOrNothing,
            BoundaryInvariant.AuthenticatedFirst,
        ],
        wire_encoding:      WireEncoding.ProtoBuf("api_v1.proto"),
        physical_layer:     BoundaryPhysicalLayer.NetworkLayer,
    }
}
```

Aktarım kodlamasını `Boundary` üzerinde açık tutmak, özel durum
sözdizimi eklemeden şema sürümü sabitlemeyi ve `AuthenticatedFirst`
yükümlülüklerini denetlenebilir kılar.

## 10. Makine tarafından okunabilir sınır gösterimi {#10-machine-readable-boundary-rendering}

Diğer tüm ilkeller gibi, `Boundary` de denetim raporları ve günlükler
için temiz bir şekilde serileşir:

```json
{
  "cog": "my_app.api.handler",
  "boundary": {
    "messages_in":  ["TypedMessage(\"Request\", \"http_v1.proto\")"],
    "messages_out": ["TypedMessage(\"Response\", \"http_v1.proto\")"],
    "capability_handoff": [],
    "invariants": ["AllOrNothing", "AuthenticatedFirst"],
    "wire_encoding": "ProtoBuf(\"http_v1.proto\")",
    "physical_layer": "NetworkLayer"
  }
}
```

Bu, `cog`'un kenarının makine tarafından okunabilir hale getirilmiş
mimari türüdür.

## 11. Çapraz başvurular {#11-cross-references}

- [Capability ilkeli](./capability.md) — sınırın `capability_handoff`
  yuvasından *ne* aktığı.
- [Composition ilkeli](./composition.md) — sınırların `cog`'lar arasında
  nasıl birleştiği.
- [Shape](./shape.md) — toplu taşıyıcı (`preserves`).
- [Anti-desen AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012).
- [Anti-desen AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013).
- [Anti-desen AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014).
- [Anti-desen AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
- [Anti-desen AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Üç ortogonal eksen](../orthogonality.md) — yetkinlik vs hesaplama
  özelliği vs bağlam.
