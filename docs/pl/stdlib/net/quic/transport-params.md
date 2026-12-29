---
sidebar_position: 5
title: Parametry transportowe QUIC (RFC 9000 §18)
description: "Układ sieciowy, pełny katalog parametrów transportowych RFC 9000, walidacja granic oraz API kodowania i dekodowania."
status: partial
status_detail: "Kodowanie, dekodowanie oraz sprawdzanie granic RFC 9000 §18.2 dla parametrów transportowych w core.net.quic.transport_params mają częściowe pokrycie testami zgodności w interpreterze w core-tests/net/quic/transport_params; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "49cce540e516fc05"
slug: "/pl/docs/stdlib/net/quic/transport-params"
---

# Parametry transportowe QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Parametry transportowe są wymieniane wewnątrz rozszerzenia TLS 1.3
`quic_transport_parameters` (ID `57`). Każdy parametr jest kodowany jako
trójka `(id, length, value)`:

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // długość wartości w bajtach
    Parameter Value (..),
}
```

Parametry skalarne przenoszą liczbę zmiennej długości (varint) QUIC wewnątrz
obszaru wartości; parametry flagowe przenoszą wartość o zerowej długości;
`preferred_address` przenosi złożony rekord binarny.

Połączenie natychmiast wymusza swoje lokalne limity odbioru, podczas gdy zdalny
kredyt wysyłania zaczyna się od zera. Po uwierzytelnieniu parametrów
transportowych partnera wywołaj `install_peer_parameters(params)` na
`QuicConnectionSm<Handshake>`, aby zainstalować początkowe limity bajtów i
strumieni; powtórne wywołania lub nieprawidłowe granice zwracają
`Result.Err(QuicError)`.

## Szybki start {#quick-start}

Zweryfikuj domyślne parametry transportowe klienta RFC 9000 i wykonaj ich kodowanie oraz dekodowanie sieciowe w obie strony:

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

## Katalog parametrów {#parameter-catalogue}

| ID | Nazwa | Typ w sieci | Wartość domyślna | Nośnik |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID (≤ 20 B) | brak | Tylko serwer |
| `0x01` | `max_idle_timeout` | varint ms | `0` (wyłączony) | Obie strony |
| `0x02` | `stateless_reset_token` | 16 bajtów | brak | Tylko serwer |
| `0x03` | `max_udp_payload_size` | varint | `65527` | Obie strony (≥ `1200`) |
| `0x04` | `initial_max_data` | varint | `0` | Obie strony |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | Obie strony |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | Obie strony |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | Obie strony |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | Obie strony (≤ `2⁶⁰`) |
| `0x09` | `initial_max_streams_uni` | varint | `0` | Obie strony (≤ `2⁶⁰`) |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | Obie strony (≤ `20`) |
| `0x0B` | `max_ack_delay` | varint ms | `25` | Obie strony (`< 16384`) |
| `0x0C` | `disable_active_migration` | flaga | brak | Obie strony |
| `0x0D` | `preferred_address` | rekord złożony | brak | Tylko serwer |
| `0x0E` | `active_connection_id_limit` | varint | `2` | Obie strony (≥ `2`) |
| `0x0F` | `initial_source_connection_id` | CID | wymagany | Obie strony |
| `0x10` | `retry_source_connection_id` | CID | brak | Tylko serwer po Retry |
| `0x20` | `max_datagram_frame_size` | varint | brak | Obie strony (RFC 9221) |
| `0x2AB2` | `grease_quic_bit` | flaga | brak | Obie strony (RFC 9287) |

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

Pola są ograniczone zakresem do `core.net.quic`; zewnętrzni wywołujący
konstruują instancje poprzez `defaults()`, `client_defaults()`,
`server_defaults()` lub `decode(...)`.

## Walidacja granic RFC 9000 §18.2 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` weryfikuje wszystkie limity normatywne:

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (maks. akceptowana wartość: 16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` sprawdza `bounds_ok()` przed zwróceniem `Result.Ok(params)` i wymusza
ścisłą higienę formatu sieciowego:

- Zduplikowane identyfikatory parametrów (włącznie z nieznanymi ID) są
  odrzucane błędem `TpError.InvalidValue`; pojedyncze wystąpienie nieznanego ID
  jest ignorowane zgodnie z RFC 9000 §18.1.
- Zadeklarowane długości wykraczające poza koniec bufora zwracają `TpError.Truncated`.
- Zniekształcone liczby varint zwracają `TpError.VarintFailure`; nieprawidłowe
  długości stałe/flagowe lub nadmiarowe bajty wewnątrz wartości varint zwracają
  `TpError.InvalidLength`.

## Przykłady kodowania w sieci {#wire-encoding-examples}

Parametry skalarne kodują się jako trzy liczby varint (`id`, `length`, `value`):

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

Parametry flagowe kodują się z bajtem długości równym zero:

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (ID 0x2AB2 jako 2-bajtowy varint)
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

Całkowicie zerowy adres IPv4 lub IPv6 oznacza, że dana rodzina nie jest oferowana.

## Przykład kodowania i dekodowania {#encode-decode-example}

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

## Zobacz także {#see-also}

- [Przegląd `core.net.quic`](/pl/docs/stdlib/net/quic/) — mapa modułu i status.
- [Rozszerzenia TLS 1.3](/pl/docs/stdlib/net/tls/extensions) — rozszerzenie ID `57` przenoszące zakodowane parametry transportowe.
