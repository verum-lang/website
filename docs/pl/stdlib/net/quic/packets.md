---
sidebar_position: 3
title: "Pakiety QUIC (RFC 9000 §17)"
description: "Układy pakietów z długim i krótkim nagłówkiem, Version Negotiation, Retry, kodowanie numeru pakietu oraz chroniony potok budowania i odbioru."
status: partial
status_detail: "Kodeki nagłówków pakietów, łączenie (coalescing) oraz potoki TX/RX/Retry mają częściowe pokrycie testami zgodności w interpreterze w core-tests/net/quic/packet oraz core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry}; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/pl/docs/stdlib/net/quic/packets"
---

# Pakiety QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Kodek pakietów w postaci jawnej znajduje się w `core.net.quic.packet` i
udostępnia typ sumaryczny `Packet` (`Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { .. }`) wraz z funkcjami `parse_long`,
`parse_short`, `encode_packet_number_len` oraz `decode_packet_number` (wszystkie
pola w `LongHeader`, `LongBody`, `LongPacket`, `ShortHeader` i
`Packet.VersionNegotiation` są prywatne dla `core.net.quic.packet`).
Chronione potoki TX, RX, łączenia (coalescing) i obsługi Retry, łączące
pieczętowanie AEAD z ochroną nagłówka, znajdują się w
`core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Szybki start {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // Sprawdź obsługę QUIC v1 oraz wykrywanie wersji GREASE z RFC 8701.
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // Obetnij numer pakietu 0x0001_0005 przy largest_acked = 0x0001_0000.
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // Zdekoduj jawny pakiet Initial (1-bajtowy PN, 4-bajtowy DCID, pusty SCID/token).
    let raw: [Byte; 17] = [
        0xC0_u8,
        0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8,
        0x04_u8, 0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8,
        0x00_u8, 0x00_u8, 0x04_u8, 0x02_u8,
        0x01_u8, 0x02_u8, 0x03_u8,
    ];
    let packet = parse_long(&raw[..]).unwrap();
    assert(packet is Packet.Long(_));
    print(f"quic packet decode ok: pn={recovered}\n");
}
```

## Pakiety z długim nagłówkiem (§17.2) {#long-header-packets-17-2}

```text
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    // form(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+--------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+--------------------+
| [Tylko Initial]    |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // bajty PN + ładunek + 16-bajtowy znacznik AEAD
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

Bity typu długiego `TT` wybierają wariant `LongPacketType`:

| Bity typu | Podtyp | Pierwszy bajt (po zdjęciu HP) |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0` (bez numeru pakietu) |

Zgodnie z RFC 9000 §17.2 bity zarezerwowane `RR` muszą mieć wartość `0` po
usunięciu ochrony nagłówka (`TransportErrorCode.PROTOCOL_VIOLATION` przy
niezerowych bitach; walidacja bitów zarezerwowanych i bitu stałego po zdjęciu
ochrony nagłówka nie jest jeszcze wymuszana automatycznie w `packet.vr` / `rx.vr`).

### Initial, Handshake oraz 0-RTT (§17.2.2–§17.2.4) {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Pakiety Initial przenoszą wczesne ramki `CRYPTO` i `ACK` oraz opcjonalny token
Retry lub `NEW_TOKEN`. Przykładowy układ w postaci jawnej dla pakietu Initial z
pustym tokenem i 4-bajtowym DCID:

```text
0xC0                                       // pierwszy bajt, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // 4-bajtowy DCID
0x00                                       // pusty SCID
0x00                                       // pusta długość tokenu
0x04                                       // Length = 4 (1 PN + 3 ładunek)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // ładunek
```

Pakiety Handshake i 0-RTT używają tego samego układu nagłówka bez pól Token,
różniąc się wyłącznie bitami typu i kluczami szyfrowania.

### Retry (§17.2.5) {#retry-17-2-5}

Pakiet Retry QUIC v1 przenosi wybrany przez serwer źródłowy CID, nieprzejrzysty
token Retry oraz 16-bajtowy znacznik integralności `AEAD_AES_128_GCM` obliczony
przy użyciu stałego klucza i nonce z RFC 9001 §5.8 (`core.net.quic.crypto.retry`):

```text
0xF0..0xFF                                 // pierwszy bajt, typ = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[Długość DCID + DCID]
[Długość SCID + SCID]
[Token Retry (zmienna)]
[Znacznik integralności (16 bajtów)]
```

Użyj `core.net.quic.connection_sm.retry.build_server_retry` po stronie serwera
oraz `accept_retry` po stronie klienta; `accept_retry` weryfikuje znacznik i
wyprowadza świeże klucze Initial z SCID pakietu Retry serwera
([RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)).

### Version Negotiation (§17.2.1) {#version-negotiation-17-2-1}

Gdy `Version == 0x00000000` (`VERSION_NEGOTIATION`), `parse_long` dekoduje
pakiet Version Negotiation zawierający listę 4-bajtowych obsługiwanych wersji.
`core.net.quic.version` definiuje `VERSION_1` (`0x00000001`), `VERSION_2`
(`0x6B3343CF`, RFC 9369) oraz `VERSION_NEGOTIATION` (`0x00000000`).
`is_supported(v)` akceptuje `VERSION_1`; `is_greased(v)` dopasowuje wartości
GREASE z RFC 8701 postaci `0x?A?A?A?A`.

## Pakiety z krótkim nagłówkiem (§17.3) {#short-header-packets-17-3}

Pakiety 1-RTT pomijają długość DCID w strumieniu sieciowym (jest ona znana na
podstawie długości lokalnego CID):

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Docelowy CID (dcid_len bajtów)        |
| Numer pakietu (1..4 bajty)            |
| Ładunek (..)                          |
```

- Bit 7 (`form`) = `0`; Bit 6 (`fixed`) = `1` (wymagane, chyba że wynegocjowano bit GREASE).
- Bit 5 (`spin`) = bit opóźnienia spin bit z RFC 9000 §17.4.
- Bity 4–3 (`reserved`) = muszą wynosić `0` po zdjęciu ochrony nagłówka.
- Bit 2 (`key_phase`) = przełącza się przy każdej rotacji kluczy z RFC 9001 §6.
- Bity 1–0 (`pn_len - 1`) = 1, 2, 3 lub 4 bajty numeru pakietu (PN).

Ochrona nagłówka maskuje 5 młodszych bitów pierwszego bajtu oraz bajty PN,
pozostawiając bity form, fixed oraz spin widocznymi.

## Kodowanie numeru pakietu (§17.1) {#packet-number-encoding-17-1}

Numery pakietów to 62-bitowe liczby całkowite obcinane w sieci do 1–4 bajtów.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
wybiera najkrótsze jednoznaczne kodowanie:

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` odtwarza pełny
numer pakietu zgodnie z RFC 9000 §A.3.

## Chronione potoki TX, łączenia (coalescing) oraz RX {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> encode_frame dla każdej ramki
  -> budowa nagłówka jawnego (pierwszy bajt, wersja, CID-y, [token], długość, PN)
  -> pieczętowanie AEAD(key, nonce = iv XOR pn, aad = nagłówek, ładunek)
  -> nałożenie maski ochrony nagłówka z próbki = wire[pn_offset + 4 .. pn_offset + 20]
  -> datagram sieciowy
```

- **TX (`core.net.quic.connection_sm.tx`)**: `LongPacketInput.new` oraz
  `ShortPacketInput.new` pożyczają identyfikatory CID, ramki i kierunkowe
  klucze `QuicSpaceKeys`, a następnie trafiają do `build_long_packet` lub
  `build_short_packet`. Krótkie ładunki (takie jak 1-bajtowy PN plus 1-bajtowy
  `PING`) są automatycznie dopełniane przez `encode_frames` do co najmniej
  `4 - pn_len` bajtów, dzięki czemu 16-bajtowa próbka dla ochrony nagłówka
  jest dostępna bez ręcznego dodawania `PADDING`. Numery pakietów `>= 2⁶²` kończą się błędem
  `TxError.InvalidPacketNumber`; przekazanie `LongPacketType.Retry` zwraca
  `TxError.InvalidLongPacketType`.
- **Łączenie (`core.net.quic.connection_sm.coalesce`)**: przekaż wpisy
  `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` do
  `CoalescePlan.new(version, dcid, scid, packets, pad_to)` i wywołaj
  `assemble(&plan)`. Może wystąpić co najwyżej jeden pakiet z krótkim
  nagłówkiem i wyłącznie jako ostatni (`CoalesceError.MultipleShortHeaders` /
  `CoalesceError.ShortHeaderNotLast`). `pad_to` wyznacza minimalną długość
  datagramu aż do `MAX_PLPMTU` poprzez dopisanie `PADDING` wewnątrz
  uwierzytelnionego ładunku ostatniego pakietu (pusty plan z niezerowym
  `pad_to` zwraca `CoalesceError.InvalidDatagramSize`).
- **RX (`core.net.quic.connection_sm.rx`)**: `parse_long_packet` oraz
  `parse_short_packet` zwracają `Result<InboundPacket, RxError>`.
  `InboundPacket.consumed()` podaje liczbę bajtów sieciowych skonsumowanych
  we wszystkich wariantach; `InboundLongPacket` i `InboundShortPacket`
  udostępniają `packet_number()` oraz `payload()`. Niepowodzenie weryfikacji
  znacznika zwraca `RxError.AeadFailure`.

## Zobacz także {#see-also}

- [Przegląd `core.net.quic`](/pl/docs/stdlib/net/quic/) — mapa modułów i status zgodności.
- [Ramki QUIC](/pl/docs/stdlib/net/quic/frames) — kodowanie ramek ładunku.
- [Kryptografia QUIC](/pl/docs/stdlib/net/quic/crypto) — klucze AEAD, ochrona nagłówka i znacznik Retry.
