---
sidebar_position: 5
title: "Parametri di trasporto QUIC (RFC 9000 §18)"
description: "Layout wire, catalogo completo dei parametri di trasporto RFC 9000, validazione dei limiti e API di codifica/decodifica."
status: partial
status_detail: "Codifica, decodifica e controlli dei limiti RFC 9000 §18.2 dei parametri di trasporto in core.net.quic.transport_params dispongono di copertura parziale di conformità nell'interprete in core-tests/net/quic/transport_params; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "49cce540e516fc05"
slug: "/it/docs/stdlib/net/quic/transport-params"
---

# Parametri di trasporto QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

I parametri di trasporto vengono scambiati all'interno dell'estensione TLS 1.3 `quic_transport_parameters` (ID `57`). Ogni parametro è codificato come tripla `(id, length, value)`:

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // lunghezza in byte del valore
    Parameter Value (..),
}
```

I parametri scalari trasportano un varint QUIC nella regione del valore; i parametri flag trasportano un valore di lunghezza zero; `preferred_address` trasporta un record binario composto.

Una connessione impone immediatamente i propri limiti locali di ricezione, mentre il credito di invio remoto parte da zero. Dopo aver autenticato i parametri di trasporto del peer, chiama `install_peer_parameters(params)` su `QuicConnectionSm<Handshake>` per installare i limiti iniziali di byte e stream; chiamate ripetute o limiti non validi restituiscono `Result.Err(QuicError)`.

## Avvio rapido {#quick-start}

Valida i parametri di trasporto predefiniti del client RFC 9000 ed esegui un round-trip attraverso la codifica e la decodifica wire:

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

## Catalogo dei parametri {#parameter-catalogue}

| ID | Nome | Tipo wire | Predefinito | Portatore |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID (≤ 20 B) | assente | Solo server |
| `0x01` | `max_idle_timeout` | varint ms | `0` (disabilitato) | Entrambi |
| `0x02` | `stateless_reset_token` | 16 byte | assente | Solo server |
| `0x03` | `max_udp_payload_size` | varint | `65527` | Entrambi (≥ `1200`) |
| `0x04` | `initial_max_data` | varint | `0` | Entrambi |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | Entrambi |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | Entrambi |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | Entrambi |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | Entrambi (≤ `2⁶⁰`) |
| `0x09` | `initial_max_streams_uni` | varint | `0` | Entrambi (≤ `2⁶⁰`) |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | Entrambi (≤ `20`) |
| `0x0B` | `max_ack_delay` | varint ms | `25` | Entrambi (`< 16384`) |
| `0x0C` | `disable_active_migration` | flag | assente | Entrambi |
| `0x0D` | `preferred_address` | record composto | assente | Solo server |
| `0x0E` | `active_connection_id_limit` | varint | `2` | Entrambi (≥ `2`) |
| `0x0F` | `initial_source_connection_id` | CID | obbligatorio | Entrambi |
| `0x10` | `retry_source_connection_id` | CID | assente | Solo server dopo Retry |
| `0x20` | `max_datagram_frame_size` | varint | assente | Entrambi (RFC 9221) |
| `0x2AB2` | `grease_quic_bit` | flag | assente | Entrambi (RFC 9287) |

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

I campi sono limitati a `core.net.quic`; i chiamanti esterni costruiscono le istanze tramite `defaults()`, `client_defaults()`, `server_defaults()` oppure `decode(...)`.

## Validazione dei limiti RFC 9000 §18.2 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` verifica tutti i limiti normativi:

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (valore massimo accettato: 16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` verifica `bounds_ok()` prima di restituire `Result.Ok(params)` e impone una rigorosa igiene del formato wire:

- Gli ID parametro duplicati (inclusi gli ID sconosciuti) vengono rifiutati con `TpError.InvalidValue`; una singola occorrenza di un ID sconosciuto viene ignorata secondo RFC 9000 §18.1.
- Lunghezze dichiarate oltre la fine del buffer restituiscono `TpError.Truncated`.
- I varint malformati restituiscono `TpError.VarintFailure`; lunghezze fisse/flag non valide o byte finali residui dentro un valore varint restituiscono `TpError.InvalidLength`.

## Esempi di codifica wire {#wire-encoding-examples}

I parametri scalari si codificano come tre varint (`id`, `length`, `value`):

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

I parametri flag si codificano con un byte di lunghezza pari a zero:

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (ID 0x2AB2 come varint a 2 byte)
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

Un indirizzo IPv4 o IPv6 tutto a zero indica che tale famiglia non è offerta.

## Esempio di codifica e decodifica {#encode-decode-example}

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

## Vedi anche {#see-also}

- [`core.net.quic` panoramica](/it/docs/stdlib/net/quic/) — mappa dei moduli e stato.
- [Estensioni TLS 1.3](/it/docs/stdlib/net/tls/extensions) — estensione ID `57` che trasporta i parametri di trasporto codificati.
