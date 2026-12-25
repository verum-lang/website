---
sidebar_position: 2
title: "Ramki HTTP/3 (RFC 9114 §7)"
description: "Dokładny co do bajtu układ przewodowy każdego typu ramki HTTP/3 na strumieniach żądań, odpowiedzi i sterujących."
locale: "pl"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/pl/docs/stdlib/net/http3/frames"
---

# Ramki HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Każda ramka HTTP/3 ma wspólną postać:

```
HTTP/3 Frame Format {
    Type (i),              ← varint QUIC
    Length (i),            ← varint QUIC: liczba bajtów ładunku
    Frame Payload (..),
}
```

Ramki są przenoszone na:

- **Strumieniu sterującym** — strumień jednokierunkowy z prefiksem typu strumienia `0x00`
  otwierany jednorazowo przez każdego partnera; przenosi `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` oraz
  `MAX_PUSH_ID`.
- **Strumieniach żądań / odpowiedzi** — dwukierunkowe strumienie QUIC inicjowane przez klienta
  (identyfikatory strumieni `4 × N`, aż do `2⁶² − 4`); przenoszą `DATA`, `HEADERS` oraz
  (serwer → klient) `PUSH_PROMISE`.
- **Strumieniu push** — jednokierunkowy strumień inicjowany przez serwer z prefiksem typu
  strumienia `0x01`, po którym następuje varint `push_id`; przenosi `HEADERS` i `DATA`.

Zarówno Type, jak i Length są liczbami całkowitymi o zmiennej długości QUIC (RFC 9000 §16). Nieznane
typy ramek na strumieniach żądań lub sterujących MUSZĄ być ignorowane (RFC 9114 §7.2.8).
Typy ramek GREASE `0x1F × N + 0x21` z RFC 8701 ćwiczą tę dyscyplinę.

## Katalog ramek {#frame-catalogue}

| Typ | Nazwa | Sterujący | Żądania | Semantyka |
|-----:|------|:-------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | Strumień bajtów ciała |
| 0x01 | `HEADERS` | — | ✓ | Sekcja pól zakodowana w QPACK |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Odrzucenie pushu serwera (varint `push_id`) |
| 0x04 | `SETTINGS` | ✓ | — | Lista parametrów: pary varint `(id, value)` |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Zapowiedź pushu serwera (`push_id` + nagłówki) |
| 0x07 | `GOAWAY` | ✓ | — | Łagodne zamknięcie (`stream_id` lub `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Podniesienie budżetu push (`max_push_id`) |
| dowolny | `ReservedFrame` | oba | oba | Przekazanie dalej; ignorowane wg RFC 9114 §7.2.8 |

W `core.net.h3.frame` funkcje `encode_frame(&H3Frame, &mut List<Byte>)` oraz
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` serializują
i parsują typ sumaryczny `H3Frame` (`DataFrame`, `HeadersFrame`,
`CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`,
`MaxPushIdFrame`, `ReservedFrame`). Błędy dekodowania są zwracane jako `H3FrameError`
(`Truncated`, `VarintFailure` lub `InvalidValue(Text)`).

## Ciało ramki SETTINGS (§7.2.4) {#settings-frame-body-7-2-4}

```
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Zarejestrowane identyfikatory (`core.net.h3.frame` i `core.net.h3.settings`):

| ID | Nazwa | Domyślnie | RFC |
|---:|------|--------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Nieokreślone | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (wył.) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (wył.) | RFC 9297 |

`H3Settings.defaults()` pomija identyfikator `0x06`. Aby ogłosić skończony
maksymalny rozmiar nieskompresowanej sekcji pól, wywołaj `with_field_section_limit(n)`.
Zero jest kodowane jawnie. Wartości powyżej `2⁶² − 1` (`QUIC_VARINT_MAX`) zwracają
`H3Error.SettingOutOfRange`, ponieważ nie mieszczą się w liczbie całkowitej o zmiennej długości QUIC.
`field_section_limit()` zwraca `Maybe.None`, gdy partner pominął to
ustawienie, oraz `Maybe.Some(n)`, gdy dostarczył wartość. Nieznane identyfikatory
są zachowywane w `H3Settings.extras`.
Zobacz [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2).

Dokładna co do bajtu ramka `SETTINGS` dla `qpack_max_table_capacity=4`,
`max_field_section_size=8`:

```
[0x04]        ← typ SETTINGS
[0x04]        ← długość = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

Zobacz [`frame_encode_kat`](#references) oraz
[`settings_codepoints`](#references).

## Legalność ramek (§7.2) {#frame-legality-7-2}

| Ramka | Na sterującym | Na żądaniu | Na push |
|-------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | tylko jako pierwsza | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (serwer → klient) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

Typ `H3Frame` udostępnia dwie metody predykatowe:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Nielegalna ramka na niewłaściwym strumieniu powoduje
`H3Error.UnexpectedFrame { on_stream_kind, frame_type }` (a zduplikowana ramka
`SETTINGS` powoduje `H3Error.SettingsRepeat`); oba błędy mapują się na przewodowy
kod aplikacji `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Zestawienie połączenia {#connection-establishment}

Każdy partner otwiera swój strumień sterujący, zapisując prefiks typu strumienia (varint
`0x00` dla strumienia sterującego), po którym natychmiast następuje ramka `SETTINGS`:

```
[0x00]                                ← typ strumienia sterującego (varint)
[0x04] [len] [wpisy ustawień...]      ← ramka SETTINGS
[kolejne ramki sterujące...]
```

Pozostałe jednokierunkowe typy strumieni (`UniStreamType`, kodowane/dekodowane przez
`encode_stream_type` oraz `decode_stream_type`):

- **Strumień push** — typ `0x01` (po którym następuje varint `push_id`, inicjowany przez serwer)
- **Strumień kodera QPACK** — typ `0x02`
- **Strumień dekodera QPACK** — typ `0x03`

Każdy punkt końcowy emituje własne jednokierunkowe strumienie sterujący, kodera oraz dekodera.
Zobacz [QPACK](./qpack).

## Przepływ server push {#server-push-flow}

Klient zezwala na push, ogłaszając `MAX_PUSH_ID`; serwer wysyła
`PUSH_PROMISE` na strumieniu żądania, odwołując się do `push_id` wypychanego zasobu,
a następnie otwiera jednokierunkowy strumień push niosący nagłówki i ciało odpowiedzi.

Układ przewodowy `PUSH_PROMISE`:

```
[0x05]                          ← typ
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← sekcja pól QPACK
```

Sterowanie przepływem:

- `CANCEL_PUSH(push_id)` — dowolna ze stron odrzuca oczekujący push.
- `MAX_PUSH_ID(id)` — klient podnosi limit push dla serwera.

Zobacz [server push](./server-push).

## GOAWAY {#goaway}

Sygnał łagodnego zamknięcia na strumieniu sterującym. Ładunek to pojedynczy
varint:

- **Od serwera:** ostatni zainicjowany przez klienta `stream_id` żądania, który serwer
  przetworzy.
- **Od klienta:** ostatni `push_id`, jaki klient zaakceptuje.

Kolejne strumienie powyżej tego identyfikatora są odrzucane z kodem
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Odnośniki {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
