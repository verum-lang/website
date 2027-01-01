---
sidebar_position: 5
title: "Серверне проштовхування HTTP/3 (RFC 9114 §4.6 + §7.2.5)"
description: "Відстеження бюджету PushEmitter, випуск PUSH_PROMISE, фреймування потоку проштовхування, MAX_PUSH_ID та CANCEL_PUSH."
status: partial
status_detail: "PushEmitter, PushReservation і кодеки кадрів проштовхування в core.net.h3.{push, frame} мають часткове покриття тестами відповідності в інтерпретаторі у core-tests/net/h3/push і core-tests/net/h3/frame; паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/uk/docs/stdlib/net/http3/server-push"
---

# Серверне проштовхування HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Серверне проштовхування HTTP/3 вмикається лише за явною згодою: клієнт оголошує бюджет проштовхування через `MAX_PUSH_ID`, сервер резервує й анонсує проштовхування кадром `PUSH_PROMISE` у наявному потоці запиту, а саму відповідь доставляє в окремому односпрямованому потоці проштовхування (`0x01`).

## Швидкий старт {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // індексований у QPACK :method GET

    // До отримання дозволу MAX_PUSH_ID від клієнта резервування завершуються помилкою BudgetExhausted.
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // Надаємо включні ідентифікатори проштовхування 0..=1, резервуємо ID 0 і кодуємо його кадр PUSH_PROMISE.
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // Відстежуємо CANCEL_PUSH та стелі GOAWAY клієнта.
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## Життєвий цикл {#lifecycle}

```text
Client                    Server
------                    ------
MAX_PUSH_ID(n) --------->                           // підвищує включний бюджет
                        <----- PUSH_PROMISE(id, H)  // анонс у потоці запиту
                        <----- push uni-stream (id) // тип 0x01 + push_id + HEADERS + DATA
[опційно]
CANCEL_PUSH(id) -------->                           // відхиляє очікуване проштовхування
                        <----- CANCEL_PUSH(id)      // сервер відкликає проштовхування
```

## `PushEmitter` (`core.net.h3.push`) {#pushemitter-core-net-h3-push}

`core.net.h3.push` (реекспортований через `core.net.h3`) надає `PushEmitter`, `PushReservation`, `PushError` та `PUSH_STREAM_TYPE` (`0x01_u8`).

### Короткий довідник API {#api-summary}

| Символ | Сигнатура / Роль | Поведінка |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | Байт префікса односпрямованого потоку проштовхування (RFC 9114 §6.2.2; `Byte` є псевдонімом `UInt8`). |
| `PushEmitter.new()` | `() -> PushEmitter` | Створює емітер без бюджету проштовхування до виклику `grant(...)`. |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | Підвищує включну стелю `MAX_PUSH_ID` (ніколи не знижує наявний дозвіл). |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | Виділяє наступний ідентифікатор проштовхування в межах бюджету або повертає `BudgetExhausted` / `ClientGoneAway`. |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | Відстежує кадри `CANCEL_PUSH` перед відкриттям потоків проштовхування. |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | Обмежує майбутні резервування лімітом `GOAWAY` для ідентифікаторів проштовхування вузла. |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | Зчитує зарезервований ідентифікатор проштовхування або перетворює на `H3Frame.PushPromiseFrame`. |

- `PushEmitter.new()` починає без дозволу клієнта; виклик `reserve(headers)` до отримання дозволу повертає `PushError.BudgetExhausted { requested, limit }`.
- `grant(max_id)` встановлює включну стелю (`grant(0_u64)` дозволяє ідентифікатор `0`). Нижчі або дубльовані дозволи зберігають найбільший отриманий ліміт.
- `reserve(encoded_headers)` повертає `Result<PushReservation, PushError>`, відкриваючи `id(&self) -> UInt64` та `into_frame(self) -> H3Frame` (що породжує `H3Frame.PushPromiseFrame`; див. [Швидкий старт](#quick-start)).
- Фіксуйте скасування клієнтом через `mark_cancelled(push_id)` і перевіряйте через `is_cancelled(push_id)` перед відкриттям потоку проштовхування.
- Фіксуйте межі `GOAWAY` клієнта через `mark_client_goneaway(max_push_id)`, щоб подальші резервування з ідентифікатором `>= max_push_id` повертали `PushError.ClientGoneAway`. `PushError.AlreadyCancelled(UInt64)` доступний для забезпечення скасування на інтеграційному рівні.
- `PushEmitter` локально відстежує бюджети проштовхування, скасування та стелі `GOAWAY`; `H3Connection.on_control_frame` наразі приймає `MAX_PUSH_ID` і `CANCEL_PUSH` як порожні операції без оновлення стану проштовхування, тому підключення `PushEmitter` і наскрізне відкриття та запис односпрямованих потоків проштовхування виконуються інтеграційним шаром сервера.

## Дротове фреймування {#wire-framing}

### `PUSH_PROMISE` (`0x05`, §7.2.5) {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // закодовані в QPACK імітовані заголовки запиту
}
```

### Односпрямований потік проштовхування (§4.6) {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // збігається з PUSH_PROMISE
[HEADERS frame]                   // статус і заголовки проштовхнутої відповіді
[DATA frame * N]                  // тіло проштовхнутої відповіді
[optional trailing HEADERS]
```

`core.net.h3.frame` надає `STREAM_TYPE_PUSH`, `UniStreamType.PushStream(UInt64)`, `encode_stream_type` і `decode_stream_type`.

### `MAX_PUSH_ID` (`0x0D`) і `CANCEL_PUSH` (`0x03`) {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**: надсилається клієнтом у своєму керівному потоці, щоб дозволити ідентифікатори проштовхування до `id` включно. Відсутність `MAX_PUSH_ID` залишає серверне проштовхування вимкненим.
- **`H3Frame.CancelPushFrame(push_id)`**: надсилається будь-якою стороною для скасування очікуваного проштовхування. Якщо сервер уже відкрив потік проштовхування, він скидає цей потік із кодом `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Див. також {#see-also}

- [Огляд `core.net.h3`](/uk/docs/stdlib/net/http3/) — карта модулів і статус відповідності.
- [Кадри HTTP/3](/uk/docs/stdlib/net/http3/frames) — типи керівних та односпрямованих потоків.
- [QPACK](/uk/docs/stdlib/net/http3/qpack) — кодування імітованих заголовків запиту для `PUSH_PROMISE`.
