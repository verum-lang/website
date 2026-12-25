---
sidebar_position: 3
title: Pakiety QUIC (RFC 9000 §17)
description: Układy pakietów z długim i krótkim nagłówkiem, Version Negotiation, Retry oraz potok parsowania i budowania.
locale: "pl"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/pl/docs/stdlib/net/quic/packets"
---

# Pakiety QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Warstwa pakietów w postaci jawnej to `core.net.quic.packet`. Udostępnia ona
sumę `Packet` z trzema wariantami — `Long(LongPacket)`,
`Short(ShortHeader)`, `VersionNegotiation { dcid, scid, versions }` — oraz
kodeki nagłówka jawnego i numeru pakietu (`parse_long`, `parse_short`,
`encode_packet_number_len`, `decode_packet_number`). Potoki chronionego
budowania, odbioru, łączenia (coalescing) oraz obsługi Retry, które łączą
pieczętowanie AEAD z ochroną nagłówka, znajdują się w
`core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Pakiety z długim nagłówkiem (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← pierwszy bajt: long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [tylko Initial]    |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← obejmuje bajty PN + ładunek + 16-bajtowy znacznik AEAD
| Packet Number (1..4) |
| Payload (..)       |
+-------------------+
```

Bity długiego typu `TT` wybierają podtyp (`LongPacketType`):

| Bity typu | Podtyp | Pierwszy bajt (po ochronie nagłówka) |
|:---------:|---------|----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (bez PN) |

Zarezerwowane bity `RR` MUSZĄ mieć wartość 0 po usunięciu ochrony nagłówka;
jeśli są ustawione, odbiorca MUSI zamknąć połączenie kodem
`TransportErrorCode.PROTOCOL_VIOLATION`.

### Pakiet Initial (§17.2.2) {#initial-packet-17-2-2}

Pakiety Initial przenoszą pierwszą ramkę `CRYPTO` uzgadniania
(`ClientHello` / `ServerHello`) oraz potwierdzenia ACK. Pole Token powtarza
token Retry serwera (po pakiecie Retry) albo token `NEW_TOKEN` (przy
wznowionych połączeniach); w przeciwnym razie jest puste.

Układ przewodowy dla pakietu Initial z pustym tokenem i minimalnym DCID:

```
0xC0                                       ← pierwszy bajt, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← 4-bajtowy DCID
0x00                                       ← pusty SCID
0x00                                       ← pusta długość tokenu
0x04                                       ← Length = 4 (1 pn + 3 ładunku)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← ładunek
```

[`initial_handshake_parse_kat`](#references) sprawdza dokładnie ten układ
oraz wariant z 4-bajtowym tokenem (`"tokn"`) i odrzucenie obciętego tokenu.

### Handshake i 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Identyczne z pakietem Initial z pominięciem pól Token; zmieniają się tylko
bity typu. Pakiety Handshake są szyfrowane kluczami AEAD etapu uzgadniania
wyprowadzonymi z `handshake_secret`; 0-RTT korzysta z kluczy wczesnych danych
wyprowadzonych podczas wznawiania sesji.

### Retry (§17.2.5) {#retry-17-2-5}

Pakiet Retry w QUIC v1 przenosi wybrany przez serwer źródłowy identyfikator
połączenia, token oraz 16-bajtowy znacznik integralności. Identyfikator
docelowy powtarza źródłowy identyfikator klienta z jego pakietu Initial.

```
0xF0–0xFF                                  ← pierwszy bajt, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (zmiennej długości)]
[Integrity Tag (16 bajtów stałej długości)]
```

Znacznik to `AEAD_AES_128_GCM` ze stałym kluczem i wektorem nonce z RFC 9001
§5.8 (`core.net.quic.crypto.retry`):

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

AAD to oryginalny docelowy identyfikator poprzedzony długością, po którym
następuje każdy odebrany bajt pakietu Retry poprzedzający znacznik. Aby
zbudować pakiet Retry serwera, przekaż wersję, oryginalny identyfikator
docelowy, identyfikator źródłowy klienta, identyfikator źródłowy Retry
serwera oraz token do `build_server_retry` w
`core.net.quic.connection_sm.retry`. Po stronie klienta `accept_retry`
weryfikuje znacznik integralności i wyprowadza kolejne klucze ochrony
pakietów Initial, używając identyfikatora źródłowego Retry serwera jako
wejściowego materiału kluczowego HKDF.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Negocjacja wersji (§17.2.1) {#version-negotiation-17-2-1}

Specjalna forma pierwszego bajtu — pole Version = `0x00000000`
(`VERSION_NEGOTIATION`) wybiera gałąź VN niezależnie od bitów typu. Ciało
stanowi lista 4-bajtowych obsługiwanych wersji:

```
[pierwszy bajt: dowolny]
0x00 0x00 0x00 0x00                        ← version = 0 → znacznik VN
[DCID length + DCID]
[SCID length + SCID]
[Supported Versions: po 4 bajty każda, N ≥ 1]
```

`parse_long` przekierowuje do parsowania VN, gdy zaobserwuje `version == 0`.
`core.net.quic.version` definiuje `VERSION_1` (`0x00000001`), `VERSION_2`
(`0x6B3343CF`, RFC 9369) oraz `VERSION_NEGOTIATION` (`0x00000000`).
`is_supported(v)` akceptuje obecnie `VERSION_1`; `VERSION_2` zdefiniowano na
potrzeby parsowania Version Negotiation. `is_greased(v)` rozpoznaje wersje
typu grease z RFC 8701 pasujące do `0x?A?A?A?A` (każdy bajt ma młodszy
półbajt `0xA` — np. `0xAABAAAAA`). Zobacz
[`version_greased_predicate`](#references) oraz
[`retry_vn_parse_kat`](#references).

## Pakiety z krótkim nagłówkiem (§17.3) {#short-header-packets-17-3}

Pakiety 1-RTT używają zwartego nagłówka, w którym długość DCID *nie występuje
w strumieniu przewodowym* — odbiorca zna ją z kontekstu wydania CID.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bajtów)     |
| Packet Number (1..4 bajty)            |
| Payload (..)                          |
```

Znaczenie bitów:

- **Bit 7 (form)** = 0 dla krótkiego nagłówka.
- **Bit 6 (fixed)** = 1; jeśli odebrano 0 bez negocjacji GREASE, odbiorca
  MUSI zamknąć połączenie kodem `TransportErrorCode.PROTOCOL_VIOLATION`.
- **Bit 5 (spin)** — bit latency-spin z RFC 9000 §17.4; opcjonalny pasywny
  sygnał RTT.
- **Bity 4-3 (reserved)** — MUSZĄ wynosić 0 po zdjęciu ochrony nagłówka.
- **Bit 2 (key phase)** — sygnał aktualizacji klucza z RFC 9001 §6
  (przełączany przy każdej rotacji).
- **Bity 1-0 (pn_len-1)** — `00`→1B, `01`→2B, `10`→3B, `11`→4B.

Ochrona nagłówka maskuje bity 0–4 (młodsze 5 bitów) oraz bajty PN; bity 5–7
(spin / fixed / form) pozostają widoczne. Zobacz
[`short_header_fields`](#references) oraz
[`short_header_parse_roundtrip`](#references).

## Kodowanie numeru pakietu (§17.1) {#packet-number-encoding-17-1}

Numery pakietów to pełne 62-bitowe wartości, jednak forma przewodowa jest
obcinana do 1–4 bajtów zgodnie z bitami flag.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
wybiera minimalną szerokość, przy której obcięta forma pozostaje jednoznaczna:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

Dekoder odwraca ten proces poprzez `decode_packet_number(largest_pn,
truncated_pn, pn_nbits)` z użyciem standardowego algorytmu odzyskiwania okna
(RFC 9000 §A.3). Zobacz [`pn_encoding_kat`](#references).

## Potok budowania {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame dla każdej (→ bajty ładunku)
  → budowa nagłówka (pierwszy bajt | version | CIDs | [token] | length | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → nałożenie maski HP z sample = wire[pn_offset+4..pn_offset+20]
  → datagram przewodowy
```

Konstruktory pakietów w `core.net.quic.connection_sm.tx` przyjmują
pożyczone dane wejściowe. `LongPacketInput.new` pobiera typ długiego pakietu,
wersję, docelowy i źródłowy identyfikator połączenia, token, numer pakietu,
największy potwierdzony numer, ramki oraz kierunkowe klucze
(`QuicSpaceKeys`). `ShortPacketInput.new` pobiera identyfikator docelowy,
bit spin, fazę klucza (key phase), numer pakietu, największy potwierdzony
numer, ramki oraz klucze kierunkowe. Dane wejściowe przekazuje się do
`build_long_packet` lub `build_short_packet`. Przykładowo jednobajtowy numer
pakietu i jednobajtowa ramka `PING` wymagają dwóch bajtów `PADDING`, aby
dostępna była 16-bajtowa próbka ochrony nagłówka rozpoczynająca się 4 bajty
po przesunięciu pola PN. Numery pakietów muszą być mniejsze niż 2⁶²
(`TxError.InvalidPacketNumber`), a `LongPacketType.Retry` jest odrzucany
błędem `TxError.InvalidLongPacketType`, ponieważ pakiety Retry używają
własnego formatu znacznika integralności.

[`build_long_packet_integration_kat`](#references) przeprowadza cały potok
z kluczami początkowymi z RFC 9001 §A.1 i sprawdza niezmienniki strukturalne
po ochronie nagłówka (bity form/fixed, wersja big-endian, zachowany DCID,
ograniczone rozszerzenie AEAD).
[`build_short_packet_integration_kat`](#references) stanowi odpowiednik 1-RTT.

Aby łączyć pakiety (coalescing), użyj `core.net.quic.connection_sm.coalesce`:
przekaż listę wartości `CoalescedPacket.initial`, `.zero_rtt`, `.handshake`
lub `.one_rtt` do `CoalescePlan.new(version, dcid, scid, packets, pad_to)`
i wywołaj `assemble(&plan)`. Podaj numer pakietu, największy potwierdzony
numer oraz klucze kierunkowe dla przestrzeni numerów każdego pakietu. Pakiet
z krótkim nagłówkiem może wystąpić co najwyżej raz i wyłącznie na końcu
datagramu (`CoalesceError.MultipleShortHeaders` /
`CoalesceError.ShortHeaderNotLast`).

`pad_to` określa minimalny rozmiar datagramu w bajtach (ograniczony przez
`MAX_PLPMTU`). Ostatni pakiet przenosi wszelkie dodatkowe ramki `PADDING`
wewnątrz swojego uwierzytelnionego ładunku. Pole Length długiego pakietu
obejmuje to dopełnienie, a przekroczenie granicy kodowania pola Length może
sprawić, że datagram będzie nieco większy niż żądane minimum. Pusty plan daje
pusty datagram, gdy `pad_to` wynosi zero, i zwraca
`CoalesceError.InvalidDatagramSize`, gdy `pad_to` jest niezerowe.

W `core.net.quic.connection_sm.rx` funkcje `parse_long_packet` i
`parse_short_packet` zwracają `Result<InboundPacket, RxError>`.
`InboundPacket.consumed()` zwraca liczbę bajtów przewodowych pakietu dla
wszystkich wariantów (w tym `VersionNegotiation`). Dopasowanie
`InboundPacket.Long(packet)` lub `InboundPacket.Short(packet)` daje
`InboundLongPacket` lub `InboundShortPacket`, których `packet_number()`
zwraca odtworzony numer, a `payload()` pożycza uwierzytelnione bajty ramek.
Błąd znacznika AEAD zwraca `RxError.AeadFailure`.

## Odnośniki {#references}

- `vcs/specs/L2-standard/net/quic/initial_handshake_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/retry_vn_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/short_header_fields.vr`
- `vcs/specs/L2-standard/net/quic/short_header_parse_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/long_packet_type_bits.vr`
- `vcs/specs/L2-standard/net/quic/pn_encoding_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_long_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_short_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/version_greased_predicate.vr`
- `vcs/specs/L2-standard/net/quic/version_negotiation_parse.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
