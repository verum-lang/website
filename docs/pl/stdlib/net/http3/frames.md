---
sidebar_position: 2
title: "Ramki HTTP/3 (RFC 9114 §7)"
description: "Układ przewodowy każdego typu ramki HTTP/3, reguły poprawności strumieni, identyfikatory SETTINGS, prefiksy strumieni jednokierunkowych oraz semantyka GOAWAY."
status: partial
status_detail: "Kodeki ramek HTTP/3 oraz pomocniki typów strumieni są zaimplementowane w core.net.h3.{frame, settings} i mają częściowe pokrycie testami zgodności w interpreterze w core-tests/net/h3/frame, core-tests/net/h3/settings oraz core-tests/net/h3; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/pl/docs/stdlib/net/http3/frames"
---

# Ramki HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Każda ramka HTTP/3 ma wspólny format przewodowy z RFC 9114 §7.1:

```text
HTTP/3 Frame Format {
    Type (i),              // liczba całkowita o zmiennej długości QUIC (varint)
    Length (i),            // varint QUIC: długość ładunku w bajtach
    Frame Payload (..),
}
```

Ramki są przesyłane na trzech kategoriach strumieni QUIC:

- **Strumień sterujący** — strumień jednokierunkowy z prefiksem typu strumienia
  `0x00`, otwierany jednorazowo przez każdego partnera; przenosi `SETTINGS`,
  `CANCEL_PUSH`, `GOAWAY` oraz `MAX_PUSH_ID`.
- **Strumienie żądań / odpowiedzi** — dwukierunkowe strumienie inicjowane przez
  klienta (identyfikatory `4 * N`); przenoszą `DATA`, `HEADERS` oraz (z serwera
  do klienta) `PUSH_PROMISE`.
- **Strumienie wypychania (push)** — jednokierunkowe strumienie inicjowane
  przez serwer z prefiksem typu strumienia `0x01`, po którym następuje
  `push_id`; przenoszą `HEADERS` oraz `DATA`.

Nieznane typy ramek na strumieniach żądań lub sterujących są zachowywane jako
`H3Frame.ReservedFrame` i ignorowane zgodnie z RFC 9114 §7.2.8 (włącznie z
typami GREASE `0x1F * N + 0x21`).

## Szybki start {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // Poprzedź strumień sterujący prefiksem 0x00, a następnie ramką SETTINGS.
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // Zdekoduj prefiks strumienia jednokierunkowego, a następnie ramkę SETTINGS.
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## Katalog ramek {#frame-catalogue}

| Typ | Nazwa | Sterujący | Żądania | Semantyka |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | Tak | Strumień bajtów ciała |
| `0x01` | `HEADERS` | — | Tak | Sekcja pól zakodowana za pomocą QPACK |
| `0x03` | `CANCEL_PUSH` | Tak | — | Odrzucenie wypychania serwera (`push_id` varint) |
| `0x04` | `SETTINGS` | Tak | — | Lista parametrów par `(id, value)` typu varint |
| `0x05` | `PUSH_PROMISE` | — | Tak | Zapowiedź wypychania serwera (`push_id` + nagłówki) |
| `0x07` | `GOAWAY` | Tak | — | Łagodne zamknięcie (`stream_id` lub `push_id`) |
| `0x0D` | `MAX_PUSH_ID` | Tak | — | Podniesienie górnego limitu ID wypychania serwera |
| inne | `ReservedFrame` | Tak | Tak | Ignorowana ramka rozszerzenia lub GREASE (RFC 9114 §7.2.8) |

`core.net.h3.frame` udostępnia `encode_frame(&H3Frame, &mut List<Byte>)` oraz
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` dla
`H3Frame` (`DataFrame`, `HeadersFrame`, `CancelPushFrame`, `SettingsFrame`,
`PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`, `ReservedFrame`).
Błędy dekodowania zgłaszają `H3FrameError` (`Truncated`, `VarintFailure` lub
`InvalidValue(Text)`).

## Ramka `SETTINGS` (`0x04`, §7.2.4) {#settings-frame-0x04-7-2-4}

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Zarejestrowane identyfikatory w `core.net.h3.frame` (pierwsze trzy są reeksportowane z `core.net.h3`):

| ID | Stała | Domyślnie | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | Nieokreślone | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0` (wył.) | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0` (wył.) | RFC 9297 |

`H3Settings.defaults()` pomija `0x06`. Wywołaj `with_field_section_limit(n)`,
aby ogłosić skończony limit rozmiaru nieskompresowanych nagłówków (w tym `0`);
wartości powyżej `2⁶² − 1` zwracają `H3Error.SettingOutOfRange`.
`field_section_limit()` zwraca `Maybe.None`, gdy limit pominięto, oraz
`Maybe.Some(n)`, gdy został podany. Nieznane identyfikatory są zachowywane
wewnątrz `H3Settings` (pole `extras` jest prywatne) i można je przeglądać za
pomocą `H3Settings.to_entries(&self)`.

Przykładowa ramka `SETTINGS` z `qpack_max_table_capacity = 4` oraz
`max_field_section_size = 8`:

```text
[0x04]        // typ SETTINGS
[0x04]        // długość = 4 bajty
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## Poprawność strumieni (§7.2) {#stream-legality-7-2}

| Ramka | Strumień sterujący | Strumień żądań | Strumień wypychania |
| --- | :---: | :---: | :---: |
| `DATA` | Nie | Tak | Tak |
| `HEADERS` | Nie | Tak | Tak |
| `CANCEL_PUSH` | Tak | Nie | Nie |
| `SETTINGS` | Wyłącznie pierwsza ramka | Nie | Nie |
| `PUSH_PROMISE` | Nie | Tak (serwer do klienta) | Nie |
| `GOAWAY` | Tak | Nie | Nie |
| `MAX_PUSH_ID` | Tak | Nie | Nie |
| `ReservedFrame` | Tak | Tak | Tak |

`H3Frame` udostępnia `is_control_stream_legal(&self) -> Bool` oraz
`is_request_stream_legal(&self) -> Bool`. Ramki umieszczone na niewłaściwym
strumieniu dają `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`, a
zduplikowane ramki `SETTINGS` dają `H3Error.SettingsRepeat`; oba błędy mapują
się na kod przewodowy `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Prefiksy strumieni jednokierunkowych (§6.2) {#unidirectional-stream-prefixes-6-2}

Każdy partner otwiera swój strumień sterujący prefiksem varint `0x00`, po
którym natychmiast następuje `SETTINGS`:

```text
[0x00]                                // ControlStream
[0x04] [len] [wpisy ustawień...]      // ramka SETTINGS
[kolejne ramki sterujące...]
```

`UniStreamType` (`encode_stream_type` / `decode_stream_type` w
`core.net.h3.frame`) obejmuje:

- `0x00` — Strumień sterujący (`STREAM_TYPE_CONTROL`)
- `0x01` — Strumień wypychania (`STREAM_TYPE_PUSH`, po którym następuje varint `push_id`)
- `0x02` — Strumień kodera QPACK
- `0x03` — Strumień dekodera QPACK

## `GOAWAY` (`0x07`) {#goaway-0x07}

Sygnał łagodnego zamknięcia na strumieniu sterującym niosący jeden varint:

- **Serwer do klienta**: ostatni zainicjowany przez klienta identyfikator
  `stream_id` żądania, który serwer przetworzy.
- **Klient do serwera**: ostatni identyfikator `push_id`, który klient
  zaakceptuje.

Strumienie wykraczające poza ten próg są odrzucane z kodem
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Zobacz także {#see-also}

- [Przegląd `core.net.h3`](/pl/docs/stdlib/net/http3/) — mapa modułów i status zgodności.
- [QPACK](/pl/docs/stdlib/net/http3/qpack) — kodowanie sekcji pól wewnątrz `HEADERS` i `PUSH_PROMISE`.
- [Server push](/pl/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`, `MAX_PUSH_ID` oraz `CANCEL_PUSH`.
