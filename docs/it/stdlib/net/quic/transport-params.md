---
sidebar_position: 5
title: Parametri di trasporto QUIC (RFC 9000 §18)
description: Formato wire, catalogo completo dei parametri, teorema V9 sui limiti e disciplina di codifica/decodifica.
locale: "it"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/it/docs/stdlib/net/quic/transport-params"
---

# Parametri di trasporto QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

I parametri di trasporto vengono scambiati all'interno dell'estensione TLS 1.3
`quic_transport_parameters` (ID 57). Ogni parametro ha la forma:

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← lunghezza in byte del valore
    Parameter Value (..),
}
```

I parametri scalari codificano il proprio valore come varint QUIC all'interno
della regione del valore; i parametri flag hanno un valore di lunghezza zero;
i parametri complessi (`preferred_address`) trasportano una sottostruttura.

Una nuova connessione applica immediatamente i propri limiti locali di
ricezione. Il credito di invio remoto parte da zero. Dopo aver autenticato i
parametri di trasporto del peer, chiamare `install_peer_parameters(params)` su
`QuicConnectionSm<Handshaking>` per installare i limiti iniziali di byte e
stream del peer. Restituisce `Result<(), QuicError>`, rifiutando una chiamata
ripetuta o un insieme di parametri che non supera il controllo dei limiti.

## Catalogo dei parametri {#parameter-catalogue}

| ID | Nome | Tipo | Predefinito | Trasportatore |
|----:|------|------|-------------|---------------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 byte) | assente | solo server |
| 0x01 | `max_idle_timeout` | varint ms | 0 (disabilitato) | entrambi |
| 0x02 | `stateless_reset_token` | 16 byte | assente | solo server |
| 0x03 | `max_udp_payload_size` | varint | 65527 | entrambi (≥ 1200) |
| 0x04 | `initial_max_data` | varint | 0 | entrambi |
| 0x05 | `initial_max_stream_data_bidi_local` | varint | 0 | entrambi |
| 0x06 | `initial_max_stream_data_bidi_remote` | varint | 0 | entrambi |
| 0x07 | `initial_max_stream_data_uni` | varint | 0 | entrambi |
| 0x08 | `initial_max_streams_bidi` | varint | 0 | entrambi (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | varint | 0 | entrambi (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | varint u8 | 3 | entrambi (≤ 20) |
| 0x0B | `max_ack_delay` | varint ms | 25 | entrambi (< 16384) |
| 0x0C | `disable_active_migration` | flag | assente | entrambi |
| 0x0D | `preferred_address` | struct | assente | solo server |
| 0x0E | `active_connection_id_limit` | varint | 2 | entrambi (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | obbligatorio | entrambi |
| 0x10 | `retry_source_connection_id` | CID | assente | solo server dopo Retry |
| 0x20 | `max_datagram_frame_size` | varint | assente | entrambi (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | flag | assente | entrambi (RFC 9287) |

Il tipo è `core.net.quic.transport_params.TransportParams`:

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

`TransportParams.defaults()` restituisce i valori predefiniti della RFC 9000
§18.2. I campi del record hanno visibilità limitata a `core.net.quic`; i
chiamanti esterni costruiscono i valori tramite `defaults()`,
`client_defaults()`, `server_defaults()` o `decode(...)`.

## Teorema dei limiti (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()` impone i
vincoli della §18.2 che DEVONO valere per ogni insieme di parametri valido:

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

Il decodificatore pubblico verifica questi limiti prima di restituire
`TransportParams`. Il massimo ritardo di riscontro accettato è 16383
millisecondi.

La decodifica rifiuta un ID parametro ripetuto, incluso un ID sconosciuto. Un
singolo parametro sconosciuto viene ignorato. Se la lunghezza dichiarata
supera i byte disponibili, la decodifica restituisce `TpError.Truncated`. I
varint malformati restituiscono `TpError.VarintFailure`; lunghezze fisse o di
flag errate (o byte residui all'interno di un valore varint) restituiscono
`TpError.InvalidLength`; valori numerici non validi o ID duplicati
restituiscono `TpError.InvalidValue`.

## Codifica wire {#wire-encoding}

Ogni parametro scalare è formato da tre varint annidati: id, lunghezza,
valore. Esempio esatto al byte per un blocco minimo di parametri del server
con `max_idle_timeout=0 ms`, `max_udp_payload_size=1200 B` e
`initial_max_data=5`:

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

Il valore da 1200 byte di `max_udp_payload_size` trabocca in un varint a
2 byte: i 2 bit superiori `01` (prefisso a 14 bit) + il valore a 14 bit 0x4B0
→ byte wire `0x44 0xB0` (0x4000 | 0x04B0).

I parametri con corpo vuoto (`disable_active_migration`, `grease_quic_bit`)
emettono `[id_varint, 0x00]`:

```
0x0C 0x00                     ← disable_active_migration presente
0x6A 0xB2 0x00                ← grease_quic_bit (id 0x2AB2 → varint a 2 byte)
```

L'ID soggetto a GREASE `grease_quic_bit` (0x2AB2) si codifica come un varint
QUIC a 2 byte: i 2 bit superiori `01` (prefisso a 14 bit) più il valore 0x2AB2
→ byte wire `0x6A 0xB2`. Vedere [`transport_params_encode_kat`](#references)
e [`rfc9000_transport_params_roundtrip`](#references).

## Indirizzo preferito {#preferred-address}

Parametro 0x0D riservato al server che trasporta un suggerimento di
migrazione:

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← byte di lunghezza + byte CID
    stateless_reset_token: [Byte; 16],
}
```

Sia IPv4 sia IPv6 possono essere tutti zeri per indicare «non offerto». La
lunghezza del CID è un singolo byte seguito dai byte del CID. Vedere
[`preferred_address_roundtrip`](#references).

## API {#api}

`TransportParams.defaults()` costruisce i valori predefiniti della RFC per i
parametri assenti. `TransportParams.client_defaults()` e
`TransportParams.server_defaults()` costruiscono gli annunci locali
utilizzati dai builder degli endpoint, incluse le relative finestre di
connessione e per stream. `encode(params: &TransportParams, out: &mut List<Byte>)`
accetta uno dei due profili oppure il prestito restituito dal metodo
`transport_params()` delle opzioni. `decode(buf: &[Byte])` restituisce
`Result<TransportParams, TpError>`.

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

## Riferimenti {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
