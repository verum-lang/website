---
sidebar_position: 5
title: Wypychanie przez serwer HTTP/3 (RFC 9114 §4.6 + §7.2.5)
description: "Śledzenie budżetu PushEmitter, emisja PUSH_PROMISE, ramkowanie strumieni push, MAX_PUSH_ID oraz CANCEL_PUSH."
status: partial
status_detail: "PushEmitter, PushReservation oraz kodeki ramek push w core.net.h3.{push, frame} mają częściowe pokrycie testami zgodności w interpreterze w core-tests/net/h3/push oraz core-tests/net/h3/frame; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/pl/docs/stdlib/net/http3/server-push"
---

# Wypychanie przez serwer HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Wypychanie przez serwer HTTP/3 wymaga wyraźnej zgody klienta: klient ogłasza
budżet wypychania za pomocą `MAX_PUSH_ID`, serwer rezerwuje i zapowiada
wypychanie przez `PUSH_PROMISE` na istniejącym strumieniu żądania, a następnie
dostarcza wypchniętą odpowiedź na dedykowanym jednokierunkowym strumieniu push (`0x01`).

## Szybki start {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // indeksowany nagłówek QPACK :method GET

    // Przed przydziałem MAX_PUSH_ID od klienta rezerwacje kończą się błędem BudgetExhausted.
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // Przydziel włącznie identyfikatory push 0..=1, zarezerwuj ID 0 i zakoduj jego ramkę PUSH_PROMISE.
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // Śledź CANCEL_PUSH oraz pułapy GOAWAY klienta.
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## Cykl życia {#lifecycle}

```text
Klient                    Serwer
------                    ------
MAX_PUSH_ID(n) --------->                           // podnosi budżet włącznie
                        <----- PUSH_PROMISE(id, H)  // zapowiedź w strumieniu żądania
                        <----- push uni-stream (id) // typ 0x01 + push_id + HEADERS + DATA
[opcjonalnie]
CANCEL_PUSH(id) -------->                           // odrzucenie oczekującego pushu
                        <----- CANCEL_PUSH(id)      // serwer wycofuje push
```

## `PushEmitter` (`core.net.h3.push`) {#pushemitter-core-net-h3-push}

`core.net.h3.push` (reeksportowany przez `core.net.h3`) udostępnia `PushEmitter`,
`PushReservation`, `PushError` oraz `PUSH_STREAM_TYPE` (`0x01_u8`).

### Podsumowanie API {#api-summary}

| Symbol | Sygnatura / Rola | Zachowanie |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | Bajt prefiksu jednokierunkowego strumienia push (RFC 9114 §6.2.2; `Byte` jest aliasem dla `UInt8`). |
| `PushEmitter.new()` | `() -> PushEmitter` | Tworzy emiter bez budżetu push do czasu wywołania `grant(...)`. |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | Podnosi włączny pułap `MAX_PUSH_ID` (nigdy nie obniża istniejącego przydziału). |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | Przydziela kolejny identyfikator push w ramach budżetu lub zwraca `BudgetExhausted` / `ClientGoneAway`. |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | Śledzi ramki `CANCEL_PUSH` przed otwarciem strumieni push. |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | Ogranicza przyszłe rezerwacje do limitu identyfikatorów push z `GOAWAY` partnera. |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | Odczytuje zarezerwowany identyfikator push lub konwertuje go do `H3Frame.PushPromiseFrame`. |

- `PushEmitter.new()` zaczyna bez przydziału od klienta; wywołanie `reserve(headers)`
  przed przydziałem zwraca `PushError.BudgetExhausted { requested, limit }`.
- `grant(max_id)` ustawia włączny pułap (`grant(0_u64)` zezwala na identyfikator
  push `0`). Niższe lub zduplikowane przydziały zachowują najwyższy otrzymany limit.
- `reserve(encoded_headers)` zwraca `Result<PushReservation, PushError>`,
  udostępniając `id(&self) -> UInt64` oraz `into_frame(self) -> H3Frame`
  (wytwarzające `H3Frame.PushPromiseFrame`; zobacz [Szybki start](#quick-start)).
- Rejestruj anulowania klienta za pomocą `mark_cancelled(push_id)` i sprawdzaj
  przez `is_cancelled(push_id)` przed otwarciem strumienia push.
- Rejestruj limity `GOAWAY` klienta za pomocą `mark_client_goneaway(max_push_id)`,
  aby kolejne rezerwacje o identyfikatorze równym lub większym od `max_push_id`
  zwracały `PushError.ClientGoneAway`. `PushError.AlreadyCancelled(UInt64)` jest
  dostępny do egzekwowania anulowania w warstwie integracji.
- `PushEmitter` śledzi lokalnie budżety push, anulowania i pułapy `GOAWAY`;
  `H3Connection.on_control_frame` akceptuje obecnie `MAX_PUSH_ID` oraz
  `CANCEL_PUSH` jako operacje puste (no-op) bez aktualizacji stanu push,
  dlatego podpięcie `PushEmitter` oraz otwieranie i zapisywanie
  jednokierunkowych strumieni push end-to-end obsługuje warstwa integracji serwera.

## Ramkowanie w sieci {#wire-framing}

### `PUSH_PROMISE` (`0x05`, §7.2.5) {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // zasymulowane nagłówki żądania zakodowane w QPACK
}
```

### Jednokierunkowy strumień push (§4.6) {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // odpowiada PUSH_PROMISE
[HEADERS frame]                   // status i nagłówki wypchniętej odpowiedzi
[DATA frame * N]                  // ciało wypchniętej odpowiedzi
[opcjonalne końcowe HEADERS]
```

`core.net.h3.frame` udostępnia `STREAM_TYPE_PUSH`, `UniStreamType.PushStream(UInt64)`,
`encode_stream_type` oraz `decode_stream_type`.

### `MAX_PUSH_ID` (`0x0D`) i `CANCEL_PUSH` (`0x03`) {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**: wysyłana przez klienta na jego strumieniu
  sterującym, aby zezwolić na identyfikatory push do `id` włącznie. Pominięcie
  `MAX_PUSH_ID` pozostawia wypychanie przez serwer wyłączone.
- **`H3Frame.CancelPushFrame(push_id)`**: wysyłana przez dowolną ze stron w
  celu anulowania oczekującego pushu. Jeśli serwer otworzył już strumień push,
  resetuje ten strumień kodem `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Zobacz także {#see-also}

- [Przegląd `core.net.h3`](/pl/docs/stdlib/net/http3/) — mapa modułu i status zgodności.
- [Ramki HTTP/3](/pl/docs/stdlib/net/http3/frames) — typy strumieni sterujących i jednokierunkowych.
- [QPACK](/pl/docs/stdlib/net/http3/qpack) — kodowanie symulowanych nagłówków żądania dla `PUSH_PROMISE`.
