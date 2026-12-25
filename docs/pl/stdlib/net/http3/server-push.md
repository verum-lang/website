---
sidebar_position: 5
title: Wypychanie przez serwer HTTP/3 (RFC 9114 §4.6 + §7.2.5)
description: Emisja PUSH_PROMISE, cykl życia push_id, budżet MAX_PUSH_ID oraz CANCEL_PUSH.
locale: "pl"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/pl/docs/stdlib/net/http3/server-push"
---

# Wypychanie przez serwer HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Mechanizm server push pozwala serwerowi źródłowemu zapobiegawczo wysyłać
odpowiedzi, których klient będzie potrzebował, zanim klient o nie poprosi.
HTTP/3 jawnie ogranicza zasięg server push: klienci wyrażają zgodę, ogłaszając
pułap `MAX_PUSH_ID`, serwer zapowiada wypychanie ramką `PUSH_PROMISE` w
istniejącym strumieniu żądania, a wypchniętą odpowiedź dostarcza w dedykowanym
jednokierunkowym strumieniu push.

## Cykl życia {#lifecycle}

```
Klient                    Serwer
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← podnosi budżet
                        ◄──── PUSH_PROMISE(id,H)   ← zapowiedź w strumieniu żądania
                        ◄──── strumień push (id)   ← otwarcie uni (typ 0x01)
                              [push_id][HEADERS][DATA...]
[opcjonalnie]
CANCEL_PUSH(id) ───────►                          ← odrzucenie oczekującego pushu
                        ◄──── CANCEL_PUSH(id)    ← rezygnacja serwera
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

Moduł `core.net.h3.push` (reeksportowany przez `core.net.h3.*`) dostarcza
typy `PushEmitter`, `PushReservation`, `PushError` oraz stałą
`PUSH_STREAM_TYPE`.

`PushEmitter.new()` rozpoczyna bez przyznania budżetu ze strony klienta.
Wywołanie `reserve(headers)` przed jakimkolwiek przyznaniem zwraca
`PushError.BudgetExhausted { requested, limit }`. `grant(0)` pozwala na jedną
rezerwację dla identyfikatora push `0`; wyższe limity obejmują również
ogłoszony identyfikator. Powtórzenie przyznania lub przekazanie niższej
wartości zachowuje najwyższy otrzymany dotąd limit.

Pomyślne wywołanie `reserve(encoded_headers)` zwraca `PushReservation`:

- `id(&self) -> UInt64` zwraca przydzielony identyfikator push.
- `into_frame(self) -> H3Frame` zwraca `H3Frame.PushPromiseFrame` przechowującą
  identyfikator push oraz nagłówki żądania zakodowane w QPACK przekazane do
  `reserve`.

Przekaż wynikową ramkę do `core.net.h3.frame.encode_frame(&frame, &mut out)`,
aby zserializować `PUSH_PROMISE` w źródłowym strumieniu żądania:

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

let mut emitter = PushEmitter.new();
emitter.grant(3_u64);

let headers: List<Byte> = [0xD1_u8]; // indeksowany w QPACK :method GET
let reservation = emitter.reserve(headers)?;
let push_id = reservation.id();

let promise = reservation.into_frame();
let mut wire: List<Byte> = List.new();
encode_frame(&promise, &mut wire);
```

Gdy klient anuluje identyfikator push, zarejestruj to przez
`mark_cancelled(push_id)` i sprawdzaj `is_cancelled(push_id)` przed otwarciem
lub zapisem do strumienia push. `mark_client_goneaway(max_push_id)` zapisuje
próg `GOAWAY` klienta, dzięki czemu kolejne rezerwacje o identyfikatorze
równym lub wyższym niż `max_push_id` kończą się błędem
`PushError.ClientGoneAway`. `PushError` definiuje także wariant
`AlreadyCancelled(UInt64)` dla wywołujących egzekwujących kontrolę anulowania
w warstwie integracyjnej.

`PushEmitter` zarządza lokalnie budżetem identyfikatorów push po stronie
serwera, zbiorem anulowań oraz pułapem `GOAWAY`; `H3Connection` przyjmuje
ramki `CANCEL_PUSH` i `MAX_PUSH_ID` w strumieniu sterującym, natomiast
otwieranie i zapisywanie jednokierunkowych strumieni push od końca do końca
jest sterowane przez wywołującego lub warstwę integracyjną serwera.

## Ramka PUSH_PROMISE (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← sekcja pól QPACK
}
```

Emitowana w *strumieniu żądania* (nie w strumieniu push). Pole `Push ID`
określa, który jednokierunkowy strumień push przenosi odpowiedź.
`Encoded Field Section` to sekcja pól QPACK dla *nagłówków żądania*
symulowanych przez serwer.

## Ciało strumienia jednokierunkowego push (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← typ strumienia = strumień push
[varint push_id]                ← pasuje do PUSH_PROMISE
[ramka HEADERS]                 ← status odpowiedzi + nagłówki odpowiedzi
[ramka DATA × N]                ← ciało odpowiedzi
[opcjonalne TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE` definiuje bajt typu strumienia `0x01_u8`.
Moduł `core.net.h3.frame` udostępnia również `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type` oraz
`decode_stream_type` do ramkowania i parsowania prefiksu strumienia
jednokierunkowego.

## Ramka MAX_PUSH_ID (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

Klient podnosi pułap, wysyłając `H3Frame.MaxPushIdFrame(id)` w swoim
strumieniu sterującym. Serwer może używać identyfikatorów push aż do
ogłoszonego maksimum włącznie.

## Ramka CANCEL_PUSH (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Każdy z partnerów może wysłać `H3Frame.CancelPushFrame(push_id)`: klient,
aby odrzucić oczekującą obietnicę, albo serwer, aby wycofać ją przed
otwarciem strumienia push. Jeśli serwer już otworzył strumień, resetuje go
kodem `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Konfiguracja {#configuration}

Klient pozostawia mechanizm server push wyłączony, pomijając `MAX_PUSH_ID`.
Serwer może zignorować błąd rezerwacji `PushError.BudgetExhausted` lub
`PushError.ClientGoneAway` i kontynuować obsługę pierwotnego żądania bez
wypychania.

## Odnośniki {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — kodery `PUSH_PROMISE` / `CANCEL_PUSH` / `MAX_PUSH_ID`
  oraz `UniStreamType`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — dokładny co do bajtu KAT
  dla `PUSH_PROMISE` + `CANCEL_PUSH` + `MAX_PUSH_ID`
