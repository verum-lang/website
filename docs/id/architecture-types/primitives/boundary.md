---
sidebar_position: 3
title: "Boundary — lalu lintas lintas-cog bertipe"
description: "Primitif Boundary: setiap pesan yang melintasi tepi cog melewati disiplin bertipe yang terdiri atas jenis pesan, invarian, pengodean wire, dan lapisan fisik."
slug: "/id/docs/architecture-types/primitives/boundary"
locale: "id"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Boundary — lalu lintas lintas-cog bertipe {#boundary-typed-cross-cog-traffic}

**Batas (boundary)** dalam ATS-V adalah tepi dari sebuah cog: titik tempat
data melintas dari dalam cog ke luar (atau sebaliknya). Rekaman
`Boundary` mendeskripsikan *apa* yang melintasi tepi dan *di bawah
disiplin mana*. Jika [primitif Capability](./capability.md)
menjawab "apa yang boleh *dilakukan* cog ini?", primitif Boundary menjawab
"apa yang melintasi *tepi* cog, dan bagaimana?"

Batas bertipe dan diperiksa melalui pita anti-pola ontologi:
[`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
(invarian `preserves` yang dideklarasikan tidak dipenuhi),
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
(jenis pesan lintas-modul yang tidak dideklarasikan), dan
[`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
(batas jaringan tanpa `AuthenticatedFirst`).

## 1. Rekaman Boundary {#1-the-boundary-record}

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

Enam bidang di dalam `core.architecture.types.Boundary` (mencerminkan
`verum_kernel::arch::Boundary`), masing-masing membawa faset berbeda
dari disiplin lintas-tepi.

## 2. `MessageType` — jenis pesan apa yang melintas {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

Empat varian (dicerminkan di sisi kernel sebagai `Typed { name,
schema_hash }`, `CapabilityTransfer { capability_tag }`,
`Control { kind }`, dan `Raw`):

- **`TypedMessage(name, schema_hash)`** — nilai terstruktur dengan
  nama stabil dan pengidentifikasi skema (misalnya `("UserCreated",
  "user_v3.proto")`). Kasus standar untuk pesan aplikasi.
- **`CapabilityTransfer(capability_tag)`** — kapabilitas yang diserahkan
  melintasi batas. Kapabilitas yang melintasi batas dilacak
  secara terpisah dari data dan dimunculkan dalam audit arsitektural.
- **`ControlFrame(kind)`** — bingkai tingkat-protokol (`ack`, `ping`,
  jabat tangan, detak jantung) yang membawa sinyal kendali dalam protokol.
- **`RawMessage`** — byte buram (opaque); digunakan untuk protokol asing
  yang skemanya tidak diketahui oleh pemverifikasi.

`Boundary` yang mencantumkan `RawMessage` dalam `messages_in`-nya menerima
byte buram dan melepaskan pemeriksaan skema yang lebih ketat atas
pesan-pesan tersebut. Mengirim atau menerima jenis pesan yang tidak dideklarasikan melintasi
batas memicu [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013).

## 3. `BoundaryInvariant` — apa yang harus berlaku di sepanjang tepi {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

Lima invarian kanonik:

- **`AllOrNothing`** — atomik: baik seluruh pesan melintasi
  tepi maupun tidak sama sekali. Pembacaan parsial atas pesan masuk atau
  penulisan parsial atas pesan keluar melanggar invarian ini.
- **`DeterministicSerialisation`** — nilai yang sama diserialisasi menjadi
  byte yang sama setiap kali. Pengodean non-kanonik (misalnya,
  urutan iterasi `Map` yang tidak terurut dalam muatan terserialisasi) melanggar
  invarian ini.
- **`AuthenticatedFirst`** — autentikasi selesai sebelum byte muatan
  apa pun diproses. Dalam pemeriksa anti-pola kernel
  (`verum_kernel::arch_anti_pattern`), batas jaringan yang menghilangkan
  `AuthenticatedFirst` memicu
  [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014),
  dan entri invarian yang gagal memicu
  [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012).
  (Saat ini ketiga pemeriksaan batas tersebut — `AP-012`, `AP-013`, `AP-014` —
  dijalankan melalui `arch_probe` dan pengujian unit kernel; `phase_ats_v`
  dan `verum audit --arch-corpus` belum mengisi input
  `DiagnosticContext`-nya dari penelusuran bodi fungsi.)
- **`BackpressureHonoured`** — penulisan keluar mematuhi sinyal kendali
  aliran (flow-control) tanpa antrean tak-terbatas; melanggarnya memicu
  `AP-012 InvariantViolation`.
- **`CustomInvariant(name)`** — invarian bernama khusus-proyek
  yang diselesaikan pada waktu audit.

## 4. `WireEncoding` — bagaimana byte disusun {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Lima pengodean (dicerminkan di sisi kernel sebagai `VerumNative`,
`ProtoBuf { schema_path }`, `Json { schema_url }`, `MsgPack`, dan
`RawBytes`):

- **`VerumNative`** — pengodean biner kanonik Verum;
  nilai bawaan untuk lalu lintas intra-Verum.
- **`ProtoBuf(schema_path)`** — Protocol Buffers yang merujuk jalur
  skema `.proto`.
- **`JsonEncoding(schema_url)`** — JSON yang merujuk URL atau
  spesifikasi JSON Schema.
- **`MsgPack`** — pengodean MessagePack.
- **`RawBytes`** — byte buram; ditandai kecuali dijustifikasi secara
  eksplisit.

Pengodean wire berinteraksi dengan `BoundaryInvariant`:
`VerumNative` mendukung serialisasi deterministik secara langsung,
sedangkan `JsonEncoding` memerlukan langkah kanonikalisasi eksplisit
(seperti kunci terurut) untuk memenuhi `DeterministicSerialisation`.

## 5. `BoundaryPhysicalLayer` — di mana batas berada {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Empat lapisan fisik (sisi kernel menamai varian keempat
`BoundaryPhysicalLayer::Network`):

- **`Intracrate`** — di dalam satu unit kompilasi Verum tunggal.
  Melintasi batas merupakan pemanggilan langsung.
- **`Intracess`** — di dalam satu proses OS tunggal, antar cog atau
  utas (misalnya melalui kanal).
- **`Ipc`** — melintasi dua proses OS pada host yang sama (soket
  domain Unix, memori bersama, atau pipa).
- **`NetworkLayer`** — melintasi host melalui protokol jaringan (TCP,
  UDP, TLS, QUIC, HTTP, gRPC, WebSocket, MQTT, AMQP). Batas jaringan
  mensyaratkan `BoundaryInvariant.AuthenticatedFirst`
  (`AP-014`).

Lapisan fisik membatasi `WireEncoding` dan `BoundaryInvariant` mana
yang sesuai. Batas `Intracrate` umumnya menggunakan `VerumNative` dan
`AllOrNothing`; batas `NetworkLayer` mensyaratkan serialisasi, autentikasi,
dan disiplin tekanan-balik (backpressure) yang eksplisit.

## 6. Bidang `Shape.preserves` {#6-the-shape-preserves-field}

Dalam `@arch_module(...)`, sebuah cog mendeklarasikan invarian batas yang
dipelihara oleh permukaan publiknya melalui bidang `preserves`:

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

Bidang `preserves` adalah klaim invarian yang dapat diperiksa yang dibawa pada
`ModuleShape` (`Shape.preserves` di kernel). Rekaman `Boundary` lengkap
(termasuk `messages_in`, `messages_out`, `capability_handoff`,
`wire_encoding`, dan `physical_layer`) berada di
`core.architecture.types.Boundary` dan memasok pemeriksaan batas
`DiagnosticContext` milik kernel (`boundary_invariant_status`,
`dangling_message_types`, dan `network_boundaries_without_auth`).

## 7. Pemeriksaan batas dalam praktik {#7-the-boundary-check-in-action}

Sebuah contoh terperinci dari kontrak `AP-012 InvariantViolation` yang ditegakkan oleh
`verum_kernel::arch_anti_pattern` (perhatikan bahwa `phase_ats_v` dan
`verum audit --arch-corpus` belum mengisi
`boundary_invariant_status` dari penelusuran bodi — saat ini predikat tersebut
dijalankan melalui `arch_probe` dan pengujian unit kernel). Cog mendeklarasikan
`AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // membaca body sebelum autentikasi
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // pemeriksaan autentikasi SETELAH pembacaan
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

Pemeriksaan penangan menunjukkan akses muatan sebelum autentikasi:

1. `log.info(f"received: {req.body}")` mengamati `req.body` sebelum
   autentikasi selesai.
2. `validate_auth(auth)` baru berjalan setelahnya.

Bentuk diagnostik (`AP-012 InvariantViolation`, menggunakan `help:` untuk
remediasi yang disarankan):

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

Kode yang diperbaiki:

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // sekarang setelah autentikasi
    process(req)
}
```

## 8. Transfer kapabilitas melintasi batas {#8-capability-transfer-across-the-boundary}

Kapabilitas yang melintasi batas sebagai sebuah nilai dicatat dalam
slot `Boundary.capability_handoff` dan dipasangkan dengan
`MessageType.CapabilityTransfer(tag)`:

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

Tiga anti-pola berbeda menjaga serah-terima batas dan komposisi:

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
  terpicu ketika pesan yang melintasi batas tidak ada dalam
  `messages_in` / `messages_out`.
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
  terpicu ketika sejawat yang dikomposisikan memerlukan kapabilitas yang tidak ada dalam
  `exposes` milik penyedia.
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
  terpicu ketika rantai komposisi multi-lompatan (`chain_length >= 2`)
  mengeskalasi hak istimewa melampaui cakupan pemanggil yang dideklarasikan.

## 9. Batas lintas-format {#9-cross-format-boundaries}

Ketika dua cog berkomunikasi melintasi nilai `WireEncoding` yang berbeda
(misalnya `WireEncoding.VerumNative` di dalam suatu layanan dan
`WireEncoding.ProtoBuf("api_v1.proto")` di tepi eksternal), masing-masing
sisi memodelkan tepinya dengan rekaman `Boundary` bertipe dan menempatkan
konversinya dalam modul translasi-batas yang eksplisit:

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

Menjaga pengodean wire tetap eksplisit pada `Boundary` menjadikan peminan
versi-skema dan kewajiban `AuthenticatedFirst` dapat diaudit tanpa
memperkenalkan sintaksis kasus khusus.

## 10. Representasi batas yang dapat dibaca mesin {#10-machine-readable-boundary-rendering}

Seperti setiap primitif lainnya, `Boundary` diserialisasi dengan bersih untuk laporan
audit dan kronik:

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

Inilah tipe arsitektural dari tepi cog, dibuat agar dapat dibaca mesin.

## 11. Referensi silang {#11-cross-references}

- [Primitif Capability](./capability.md) — apa yang mengalir *melalui*
  slot `capability_handoff` pada batas.
- [Primitif Composition](./composition.md) — bagaimana batas-batas
  berkomposisi lintas cog.
- [Shape](./shape.md) — pembawa agregat (`preserves`).
- [Anti-pola AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012).
- [Anti-pola AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013).
- [Anti-pola AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014).
- [Anti-pola AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
- [Anti-pola AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Tiga sumbu ortogonal](../orthogonality.md) — kapabilitas vs
  properti vs konteks.
