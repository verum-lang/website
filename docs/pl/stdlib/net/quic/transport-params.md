---
sidebar_position: 5
title: Parametry transportowe QUIC (RFC 9000 §18)
description: Układ binarny, pełny katalog parametrów, twierdzenie V9 o ograniczeniach oraz zasady kodowania i dekodowania.
locale: "pl"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/pl/docs/stdlib/net/quic/transport-params"
---

# Parametry transportowe QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Parametry transportowe są wymieniane wewnątrz rozszerzenia TLS 1.3
`quic_transport_parameters` (ID 57). Każdy parametr ma postać:

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← długość wartości w bajtach
    Parameter Value (..),
}
```

Parametry skalarne kodują swoją wartość jako liczbę zmiennej długości (varint)
QUIC wewnątrz regionu wartości; parametry flagowe mają wartość o zerowej
długości; parametry złożone (`preferred_address`) przenoszą podstrukturę.

Nowe połączenie natychmiast wymusza swoje lokalne limity odbioru. Zdalny kredyt
wysyłania zaczyna się od zera. Po uwierzytelnieniu parametrów transportowych
drugiej strony wywołaj `install_peer_parameters(params)` na
`QuicConnectionSm<Handshaking>`, aby zainstalować początkowe limity bajtów
i strumieni partnera. Metoda zwraca `Result<(), QuicError>`, odrzucając ponowne
wywołanie lub zestaw parametrów niespełniający sprawdzenia ograniczeń.

## Katalog parametrów {#parameter-catalogue}

| ID | Nazwa | Typ | Wartość domyślna | Nośnik |
|----:|------|-----|------------------|--------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 bajtów) | brak | tylko serwer |
| 0x01 | `max_idle_timeout` | varint ms | 0 (wyłączone) | obie strony |
| 0x02 | `stateless_reset_token` | 16 bajtów | brak | tylko serwer |
| 0x03 | `max_udp_payload_size` | varint | 65527 | obie strony (≥ 1200) |
| 0x04 | `initial_max_data` | varint | 0 | obie strony |
| 0x05 | `initial_max_stream_data_bidi_local` | varint | 0 | obie strony |
| 0x06 | `initial_max_stream_data_bidi_remote` | varint | 0 | obie strony |
| 0x07 | `initial_max_stream_data_uni` | varint | 0 | obie strony |
| 0x08 | `initial_max_streams_bidi` | varint | 0 | obie strony (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | varint | 0 | obie strony (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | varint u8 | 3 | obie strony (≤ 20) |
| 0x0B | `max_ack_delay` | varint ms | 25 | obie strony (< 16384) |
| 0x0C | `disable_active_migration` | flaga | brak | obie strony |
| 0x0D | `preferred_address` | struktura | brak | tylko serwer |
| 0x0E | `active_connection_id_limit` | varint | 2 | obie strony (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | wymagany | obie strony |
| 0x10 | `retry_source_connection_id` | CID | brak | tylko serwer po Retry |
| 0x20 | `max_datagram_frame_size` | varint | brak | obie strony (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | flaga | brak | obie strony (RFC 9287) |

Typ to `core.net.quic.transport_params.TransportParams`:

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

`TransportParams.defaults()` zwraca wartości domyślne z RFC 9000 §18.2. Pola
rekordu są ograniczone widocznością do `core.net.quic`; zewnętrzni wywołujący
konstruują wartości za pomocą `defaults()`, `client_defaults()`,
`server_defaults()` lub `decode(...)`.

## Twierdzenie o ograniczeniach (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()` wymusza
ograniczenia z §18.2, które MUSZĄ zachodzić dla każdego poprawnego zestawu
parametrów:

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

Publiczny dekoder sprawdza te ograniczenia przed zwróceniem `TransportParams`.
Największe akceptowane opóźnienie potwierdzenia wynosi 16383 milisekundy.

Dekodowanie odrzuca powtórzone ID parametru, w tym nieznane ID. Pojedynczy
nieznany parametr jest pomijany. Jeśli zadeklarowana długość przekracza liczbę
dostępnych bajtów, dekodowanie zwraca `TpError.Truncated`. Zniekształcone
liczby varint zwracają `TpError.VarintFailure`; błędne stałe lub flagowe
długości (bądź nadmiarowe bajty wewnątrz wartości varint) zwracają
`TpError.InvalidLength`; nieprawidłowe wartości liczbowe lub zduplikowane ID
zwracają `TpError.InvalidValue`.

## Kodowanie binarne {#wire-encoding}

Każdy parametr skalarny składa się z trzech zagnieżdżonych wartości varint:
identyfikatora, długości i wartości. Przykład dokładny co do bajtu dla
minimalnego bloku parametrów serwera z `max_idle_timeout=0 ms`,
`max_udp_payload_size=1200 B` oraz `initial_max_data=5`:

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

1200-bajtowy parametr `max_udp_payload_size` przelewa się do 2-bajtowego
varintu: 2 najstarsze bity `01` (prefiks 14-bitowy) + 14-bitowa wartość 0x4B0
→ bajty w sieci `0x44 0xB0` (0x4000 | 0x04B0).

Parametry o pustym ciele (`disable_active_migration`, `grease_quic_bit`)
emitują `[id_varint, 0x00]`:

```
0x0C 0x00                     ← obecny disable_active_migration
0x6A 0xB2 0x00                ← grease_quic_bit (id 0x2AB2 → varint 2-bajtowy)
```

Wartość GREASE dla ID `grease_quic_bit` (0x2AB2) koduje się jako 2-bajtowy
varint QUIC: 2 najstarsze bity `01` (prefiks 14-bitowy) plus wartość 0x2AB2
→ bajty w sieci `0x6A 0xB2`. Zobacz [`transport_params_encode_kat`](#references)
oraz [`rfc9000_transport_params_roundtrip`](#references).

## Preferowany adres {#preferred-address}

Parametr 0x0D przeznaczony wyłącznie dla serwera, przenoszący wskazówkę
migracji:

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← bajt długości + bajty CID
    stateless_reset_token: [Byte; 16],
}
```

Adres IPv4 lub IPv6 może składać się z samych zer, co oznacza „nieoferowany”.
Długość CID jest pojedynczym bajtem, po którym następują bajty CID. Zobacz
[`preferred_address_roundtrip`](#references).

## API {#api}

`TransportParams.defaults()` konstruuje wartości domyślne RFC dla nieobecnych
parametrów. `TransportParams.client_defaults()` oraz
`TransportParams.server_defaults()` tworzą lokalne ogłoszenia używane przez
konstruktory punktów końcowych, wliczając ich okna połączenia i poszczególnych
strumieni. `encode(params: &TransportParams, out: &mut List<Byte>)` akceptuje
każdy z tych profili lub pożyczenie zwrócone przez metodę `transport_params()`
opcji. `decode(buf: &[Byte])` zwraca `Result<TransportParams, TpError>`.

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

## Odnośniki {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
