---
sidebar_position: 5
title: "Серверная отправка HTTP/3 (RFC 9114 §4.6 + §7.2.5)"
description: "Отслеживание бюджета PushEmitter, генерация PUSH_PROMISE, фрейминг потока отправки, MAX_PUSH_ID и CANCEL_PUSH."
status: partial
status_detail: "PushEmitter, PushReservation и кодеки фреймов отправки в core.net.h3.{push, frame} имеют частичное покрытие тестами соответствия в интерпретаторе в core-tests/net/h3/push и core-tests/net/h3/frame; паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/ru/docs/stdlib/net/http3/server-push"
---

# Серверная отправка HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Серверная отправка в HTTP/3 включается строго по явному согласию: клиент
объявляет бюджет отправки через `MAX_PUSH_ID`, сервер резервирует и анонсирует
отправку через `PUSH_PROMISE` в существующем потоке запроса, а сам ответ
доставляет в выделенном однонаправленном потоке отправки (`0x01`).

## Быстрый старт {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // индекс QPACK :method GET

    // До получения разрешения MAX_PUSH_ID от клиента резервирования завершаются ошибкой BudgetExhausted.
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // Разрешаем включительные ID отправки 0..=1, резервируем ID 0 и кодируем его кадр PUSH_PROMISE.
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // Отслеживаем CANCEL_PUSH и потолки GOAWAY клиента.
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## Жизненный цикл {#lifecycle}

```text
Клиент                    Сервер
------                    ------
MAX_PUSH_ID(n) --------->                           // повышает включительный бюджет
                        <----- PUSH_PROMISE(id, H)  // анонс в потоке запроса
                        <----- push uni-stream (id) // тип 0x01 + push_id + HEADERS + DATA
[опционально]
CANCEL_PUSH(id) -------->                           // отклоняет ожидающую отправку
                        <----- CANCEL_PUSH(id)      // сервер отзывает отправку
```

## `PushEmitter` (`core.net.h3.push`) {#pushemitter-core-net-h3-push}

Модуль `core.net.h3.push` (реэкспортируемый из `core.net.h3`) предоставляет
`PushEmitter`, `PushReservation`, `PushError` и `PUSH_STREAM_TYPE` (`0x01_u8`).

### Сводка API {#api-summary}

| Символ | Сигнатура / Роль | Поведение |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | Байтовый префикс однонаправленного потока отправки (RFC 9114 §6.2.2; `Byte` является псевдонимом `UInt8`). |
| `PushEmitter.new()` | `() -> PushEmitter` | Создаёт эмиттер без бюджета отправки до вызова `grant(...)`. |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | Повышает включительный потолок `MAX_PUSH_ID` (никогда не снижает существующее разрешение). |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | Выделяет следующий ID отправки в пределах бюджета или возвращает `BudgetExhausted` / `ClientGoneAway`. |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | Отслеживает кадры `CANCEL_PUSH` до открытия потоков отправки. |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | Ограничивает будущие резервирования пределом push-ID из `GOAWAY` пира. |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | Считывает зарезервированный ID отправки или преобразует в `H3Frame.PushPromiseFrame`. |

- `PushEmitter.new()` начинает без разрешения клиента; вызов `reserve(headers)`
  до получения разрешения возвращает `PushError.BudgetExhausted { requested, limit }`.
- `grant(max_id)` устанавливает включительный потолок (`grant(0_u64)` разрешает
  ID отправки `0`). Меньшие или повторяющиеся разрешения сохраняют наибольший
  полученный предел.
- `reserve(encoded_headers)` возвращает `Result<PushReservation, PushError>`,
  предоставляя `id(&self) -> UInt64` и `into_frame(self) -> H3Frame`
  (формирует `H3Frame.PushPromiseFrame`; см. [Быстрый старт](#quick-start)).
- Фиксируйте отмены со стороны клиента через `mark_cancelled(push_id)` и
  проверяйте через `is_cancelled(push_id)` перед открытием потока отправки.
- Фиксируйте ограничения `GOAWAY` клиента через `mark_client_goneaway(max_push_id)`,
  чтобы последующие резервирования с ID не ниже `max_push_id` возвращали
  `PushError.ClientGoneAway`. Вариант `PushError.AlreadyCancelled(UInt64)`
  доступен для контроля отмен на уровне интеграции.
- `PushEmitter` отслеживает бюджеты отправки, отмены и потолки `GOAWAY`
  локально; `H3Connection.on_control_frame` в настоящее время принимает
  `MAX_PUSH_ID` и `CANCEL_PUSH` без выполнения действий (no-op) и без обновления
  состояния отправки, поэтому связывание `PushEmitter` и сквозное открытие/запись
  однонаправленных потоков отправки выполняются слоем интеграции сервера.

## Сетевой фрейминг {#wire-framing}

### `PUSH_PROMISE` (`0x05`, §7.2.5) {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // имитируемые заголовки запроса в кодировке QPACK
}
```

### Однонаправленный поток отправки (§4.6) {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // совпадает с PUSH_PROMISE
[HEADERS frame]                   // статус и заголовки отправляемого ответа
[DATA frame * N]                  // тело отправляемого ответа
[необязательные завершающие HEADERS]
```

`core.net.h3.frame` предоставляет `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type` и `decode_stream_type`.

### `MAX_PUSH_ID` (`0x0D`) и `CANCEL_PUSH` (`0x03`) {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**: отправляется клиентом в его управляющем
  потоке для разрешения ID отправки вплоть до `id` включительно. Отсутствие
  `MAX_PUSH_ID` оставляет серверную отправку отключённой.
- **`H3Frame.CancelPushFrame(push_id)`**: отправляется любой стороной для
  отмены ожидающей отправки. Если сервер уже открыл поток отправки, он
  сбрасывает этот поток с кодом `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## См. также {#see-also}

- [Обзор `core.net.h3`](/ru/docs/stdlib/net/http3/) — карта модулей и статус соответствия.
- [Фреймы HTTP/3](/ru/docs/stdlib/net/http3/frames) — типы управляющих и однонаправленных потоков.
- [QPACK](/ru/docs/stdlib/net/http3/qpack) — кодирование имитируемых заголовков запроса для `PUSH_PROMISE`.
