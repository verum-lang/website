---
sidebar_position: 5
title: "QUIC aktarım parametreleri (RFC 9000 §18)"
description: "Tel yerleşimi, eksiksiz RFC 9000 aktarım parametresi kataloğu, sınır doğrulaması ve kodlama/çözme API'si."
status: partial
status_detail: "core.net.quic.transport_params içindeki aktarım parametresi kodlama, çözme ve RFC 9000 §18.2 sınır denetimleri core-tests/net/quic/transport_params içinde kısmi yorumlayıcı uyumluluk kapsamına sahiptir; yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "49cce540e516fc05"
slug: "/tr/docs/stdlib/net/quic/transport-params"
---

# QUIC aktarım parametreleri — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Aktarım parametreleri TLS 1.3 `quic_transport_parameters` eklentisi (ID `57`) içinde değiş tokuş edilir. Her parametre bir `(id, length, value)` üçlüsü olarak kodlanır:

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // değerin bayt uzunluğu
    Parameter Value (..),
}
```

Skaler parametreler değer bölgesinin içinde bir QUIC varint taşır; bayrak parametreleri sıfır uzunluklu bir değer taşır; `preferred_address` ise bileşik bir ikili kayıt taşır.

Bir bağlantı yerel alım sınırlarını hemen uygularken uzak gönderim kredisi sıfırdan başlar. Eşin aktarım parametrelerinin kimliğini doğruladıktan sonra, başlangıç bayt ve akış sınırlarını yüklemek için `QuicConnectionSm<Handshake>` üzerinde `install_peer_parameters(params)` çağrısı yapın; yinelenen çağrılar veya geçersiz sınırlar `Result.Err(QuicError)` döndürür.

## Hızlı başlangıç {#quick-start}

RFC 9000 istemci varsayılan aktarım parametrelerini doğrulayın ve bunları tel kodlama ve çözme üzerinden gidiş-dönüş testinden geçirin:

```verum
mount core.net.quic.transport_params.{TransportParams, encode, decode};

fn main() {
    let params = TransportParams.client_defaults();
    assert(params.bounds_ok());
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    let decoded = decode(wire.as_slice()).unwrap();
    assert(decoded.bounds_ok());
    print(f"quic transport_params ok: {wire.len()} bytes\n");
}
```

## Parametre kataloğu {#parameter-catalogue}

| ID | Ad | Tel türü | Varsayılan | Taşıyıcı |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID (≤ 20 B) | yok | Yalnızca sunucu |
| `0x01` | `max_idle_timeout` | varint ms | `0` (devre dışı) | Her ikisi |
| `0x02` | `stateless_reset_token` | 16 bayt | yok | Yalnızca sunucu |
| `0x03` | `max_udp_payload_size` | varint | `65527` | Her ikisi (≥ `1200`) |
| `0x04` | `initial_max_data` | varint | `0` | Her ikisi |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | Her ikisi |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | Her ikisi |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | Her ikisi |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | Her ikisi (≤ `2⁶⁰`) |
| `0x09` | `initial_max_streams_uni` | varint | `0` | Her ikisi (≤ `2⁶⁰`) |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | Her ikisi (≤ `20`) |
| `0x0B` | `max_ack_delay` | varint ms | `25` | Her ikisi (`< 16384`) |
| `0x0C` | `disable_active_migration` | bayrak | yok | Her ikisi |
| `0x0D` | `preferred_address` | bileşik kayıt | yok | Yalnızca sunucu |
| `0x0E` | `active_connection_id_limit` | varint | `2` | Her ikisi (≥ `2`) |
| `0x0F` | `initial_source_connection_id` | CID | zorunlu | Her ikisi |
| `0x10` | `retry_source_connection_id` | CID | yok | Retry sonrası yalnızca sunucu |
| `0x20` | `max_datagram_frame_size` | varint | yok | Her ikisi (RFC 9221) |
| `0x2AB2` | `grease_quic_bit` | bayrak | yok | Her ikisi (RFC 9287) |

```verum
public type TransportParams is {
    pub(in core.net.quic) original_destination_connection_id: Maybe<ConnectionId>,
    pub(in core.net.quic) max_idle_timeout_ms:                 UInt64,
    pub(in core.net.quic) stateless_reset_token:               Maybe<[Byte; 16]>,
    pub(in core.net.quic) max_udp_payload_size:                UInt64,
    pub(in core.net.quic) initial_max_data:                    UInt64,
    pub(in core.net.quic) initial_max_stream_data_bidi_local:  UInt64,
    pub(in core.net.quic) initial_max_stream_data_bidi_remote: UInt64,
    pub(in core.net.quic) initial_max_stream_data_uni:         UInt64,
    pub(in core.net.quic) initial_max_streams_bidi:            UInt64,
    pub(in core.net.quic) initial_max_streams_uni:             UInt64,
    pub(in core.net.quic) ack_delay_exponent:                  UInt8,
    pub(in core.net.quic) max_ack_delay_ms:                    UInt64,
    pub(in core.net.quic) disable_active_migration:            Bool,
    pub(in core.net.quic) preferred_address:                   Maybe<PreferredAddress>,
    pub(in core.net.quic) active_connection_id_limit:          UInt64,
    pub(in core.net.quic) initial_source_connection_id:        Maybe<ConnectionId>,
    pub(in core.net.quic) retry_source_connection_id:          Maybe<ConnectionId>,
    pub(in core.net.quic) max_datagram_frame_size:             Maybe<UInt64>,
    pub(in core.net.quic) grease_quic_bit:                     Bool,
};
```

Alanlar `core.net.quic` kapsamındadır; dış çağırıcılar örnekleri `defaults()`, `client_defaults()`, `server_defaults()` veya `decode(...)` aracılığıyla oluşturur.

## RFC 9000 §18.2 sınır doğrulaması {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` tüm normatif sınırları doğrular:

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (max accepted value: 16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode`, `Result.Ok(params)` döndürmeden önce `bounds_ok()` denetimi yapar ve katı tel hijyeni uygular:

- Yinelenen parametre kimlikleri (bilinmeyen kimlikler dahil) `TpError.InvalidValue` ile reddedilir; bilinmeyen bir kimliğin tekil görünümü RFC 9000 §18.1 uyarınca yoksayılır.
- Arabellek sonunu aşan bildirilen uzunluklar `TpError.Truncated` döndürür.
- Hatalı biçimlendirilmiş varint'ler `TpError.VarintFailure` döndürür; geçersiz sabit/bayrak uzunlukları veya bir varint değeri içindeki artakalan baytlar `TpError.InvalidLength` döndürür.

## Tel kodlaması örnekleri {#wire-encoding-examples}

Skaler parametreler üç varint (`id`, `length`, `value`) olarak kodlanır:

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

Bayrak parametreleri sıfır uzunluk baytıyla kodlanır:

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (2 baytlık varint olarak ID 0x2AB2)
```

### `PreferredAddress` (`0x0D`) {#preferredaddress-0x0d}

```verum
public type PreferredAddress is {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,
    stateless_reset_token: [Byte; 16],
};
```

Tümü sıfır bir IPv4 veya IPv6 adresi o ailenin sunulmadığını gösterir.

## Kodlama / çözme örneği {#encode-decode-example}

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode, decode, TpError};

fn roundtrip_params() -> Result<(), TpError> {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    let parsed = decode(wire.as_slice())?;
    assert(parsed.bounds_ok());
    Result.Ok(())
}
```

## Ayrıca bkz. {#see-also}

- [`core.net.quic` genel bakış](/tr/docs/stdlib/net/quic/) — modül haritası ve durum.
- [TLS 1.3 eklentileri](/tr/docs/stdlib/net/tls/extensions) — kodlanmış aktarım parametrelerini taşıyan eklenti ID `57`.
