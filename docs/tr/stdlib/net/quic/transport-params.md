---
sidebar_position: 5
title: "QUIC aktarım parametreleri (RFC 9000 §18)"
description: "Tel yerleşimi, tam parametre kataloğu, V9 sınırlar teoremi ve kodlama/çözme disiplini."
locale: "tr"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/tr/docs/stdlib/net/quic/transport-params"
---

# QUIC aktarım parametreleri — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Aktarım parametreleri TLS 1.3 `quic_transport_parameters` eklentisi (ID 57)
içinde değiş tokuş edilir. Her parametre şu yapıdadır:

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← değerin bayt uzunluğu
    Parameter Value (..),
}
```

Skaler parametreler değerlerini değer bölgesinin içinde bir QUIC varint olarak
kodlar; bayrak parametreleri sıfır uzunluklu bir değere sahiptir; karmaşık
parametreler (`preferred_address`) bir alt yapı taşır.

Yeni bir bağlantı yerel alım sınırlarını hemen uygular. Uzak gönderim kredisi
sıfırdan başlar. Eşin aktarım parametrelerinin kimliğini doğruladıktan sonra,
eşin başlangıç bayt ve akış sınırlarını yüklemek için
`QuicConnectionSm<Handshaking>` üzerinde `install_peer_parameters(params)`
çağrısı yapın. Bu işlev `Result<(), QuicError>` döndürür; yinelenen bir
çağrıyı veya sınır denetiminden geçemeyen bir parametre kümesini reddeder.

## Parametre kataloğu {#parameter-catalogue}

| ID | Ad | Tür | Varsayılan | Taşıyıcı |
|----:|------|------|---------|---------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 bayt) | yok | yalnızca sunucu |
| 0x01 | `max_idle_timeout` | varint ms | 0 (devre dışı) | her ikisi |
| 0x02 | `stateless_reset_token` | 16 bayt | yok | yalnızca sunucu |
| 0x03 | `max_udp_payload_size` | varint | 65527 | her ikisi (≥ 1200) |
| 0x04 | `initial_max_data` | varint | 0 | her ikisi |
| 0x05 | `initial_max_stream_data_bidi_local` | varint | 0 | her ikisi |
| 0x06 | `initial_max_stream_data_bidi_remote` | varint | 0 | her ikisi |
| 0x07 | `initial_max_stream_data_uni` | varint | 0 | her ikisi |
| 0x08 | `initial_max_streams_bidi` | varint | 0 | her ikisi (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | varint | 0 | her ikisi (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | varint u8 | 3 | her ikisi (≤ 20) |
| 0x0B | `max_ack_delay` | varint ms | 25 | her ikisi (< 16384) |
| 0x0C | `disable_active_migration` | bayrak | yok | her ikisi |
| 0x0D | `preferred_address` | yapı | yok | yalnızca sunucu |
| 0x0E | `active_connection_id_limit` | varint | 2 | her ikisi (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | zorunlu | her ikisi |
| 0x10 | `retry_source_connection_id` | CID | yok | Retry sonrası yalnızca sunucu |
| 0x20 | `max_datagram_frame_size` | varint | yok | her ikisi (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | bayrak | yok | her ikisi (RFC 9287) |

Tür `core.net.quic.transport_params.TransportParams` şeklindedir:

```verum
public type TransportParams is {
    original_destination_connection_id: Maybe<ConnectionId>,
    max_idle_timeout_ms:                 UInt64,
    stateless_reset_token:               Maybe<[Byte; 16]>,
    max_udp_payload_size:                UInt64,
    initial_max_data:                    UInt64,
    initial_max_stream_data_bidi_local:  UInt64,
    initial_max_stream_data_bidi_remote: UInt64,
    initial_max_stream_data_uni:         UInt64,
    initial_max_streams_bidi:            UInt64,
    initial_max_streams_uni:             UInt64,
    ack_delay_exponent:                  UInt8,
    max_ack_delay_ms:                    UInt64,
    disable_active_migration:            Bool,
    preferred_address:                   Maybe<PreferredAddress>,
    active_connection_id_limit:          UInt64,
    initial_source_connection_id:        Maybe<ConnectionId>,
    retry_source_connection_id:          Maybe<ConnectionId>,
    max_datagram_frame_size:             Maybe<UInt64>,
    grease_quic_bit:                     Bool,
};
```

`TransportParams.defaults()` işlevi RFC 9000 §18.2 varsayılanlarını döndürür.
Kayıt alanları `core.net.quic` kapsamındadır; dış çağırıcılar değerleri
`defaults()`, `client_defaults()`, `server_defaults()` veya `decode(...)`
aracılığıyla oluşturur.

## Sınırlar teoremi (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()`, her geçerli
parametre kümesi için sağlanması ZORUNLU olan §18.2 kısıtlamalarını uygular:

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

Genel çözücü `TransportParams` döndürmeden önce bu sınırları denetler. Kabul
edilen en büyük onay gecikmesi 16383 milisaniyedir.

Çözme işlemi, bilinmeyen bir ID dahil olmak üzere yinelenen bir parametre
ID’sini reddeder. Tek bir bilinmeyen parametre atlanır. Bildirilen uzunluk
mevcut baytları aşarsa çözme `TpError.Truncated` döndürür. Hatalı biçimlendirilmiş
varint’ler `TpError.VarintFailure` döndürür; yanlış sabit veya bayrak
uzunlukları (ya da bir varint değeri içindeki artakalan baytlar)
`TpError.InvalidLength` döndürür; geçersiz sayısal değerler veya yinelenen
ID’ler `TpError.InvalidValue` döndürür.

## Tel kodlaması {#wire-encoding}

Her skaler parametre iç içe üç varint’ten oluşur: id, uzunluk, değer.
`max_idle_timeout=0 ms`, `max_udp_payload_size=1200 B` ve
`initial_max_data=5` değerlerine sahip en küçük bir sunucu parametre bloğu
için bayt düzeyinde tam örnek:

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

1200 baytlık `max_udp_payload_size` değeri 2 baytlık bir varint içine taşar:
üst 2 bit `01` (14 bitlik ön ek) + 14 bitlik değer 0x4B0 → tel baytları
`0x44 0xB0` (0x4000 | 0x04B0).

Boş gövdeli parametreler (`disable_active_migration`, `grease_quic_bit`),
`[id_varint, 0x00]` yayar:

```
0x0C 0x00                     ← disable_active_migration mevcut
0x6A 0xB2 0x00                ← grease_quic_bit (id 0x2AB2 → 2 baytlık varint)
```

Grease edilmiş `grease_quic_bit` ID’si (0x2AB2) 2 baytlık bir QUIC varint
olarak kodlanır: üst 2 bit `01` (14 bitlik ön ek) artı 0x2AB2 değeri → tel
baytları `0x6A 0xB2`. Bkz. [`transport_params_encode_kat`](#references) ve
[`rfc9000_transport_params_roundtrip`](#references).

## Tercih edilen adres {#preferred-address}

Bir göç ipucu taşıyan yalnızca sunucuya özgü 0x0D parametresi:

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← uzunluk baytı + CID baytları
    stateless_reset_token: [Byte; 16],
}
```

IPv4 veya IPv6 tamamen sıfır olabilir; bu "sunulmuyor" anlamına gelir. CID
uzunluğu tek bir bayttır ve ardından CID baytları gelir. Bkz.
[`preferred_address_roundtrip`](#references).

## API {#api}

`TransportParams.defaults()`, bulunmayan parametreler için RFC varsayılanlarını
oluşturur. `TransportParams.client_defaults()` ve
`TransportParams.server_defaults()`, uç nokta oluşturucuları tarafından
kullanılan yerel bildirimleri — bağlantı ve akış başına pencereleri dahil olmak
üzere — oluşturur. `encode(params: &TransportParams, out: &mut List<Byte>)`,
her iki profili veya seçeneklerin `transport_params()` yönteminin döndürdüğü
ödünç alımı kabul eder. `decode(buf: &[Byte])` işlevi
`Result<TransportParams, TpError>` döndürür.

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode, decode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    let parsed = decode(wire.as_slice()).unwrap();
    assert(parsed.bounds_ok());
}
```

## Başvurular {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
