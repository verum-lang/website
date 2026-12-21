---
sidebar_position: 5
title: "Серверная отправка HTTP/3 (RFC 9114 §4.6 + §7.2.5)"
description: "Генерация PUSH_PROMISE, жизненный цикл push_id, бюджет MAX_PUSH_ID и CANCEL_PUSH."
locale: "ru"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/ru/docs/stdlib/net/http3/server-push"
---

# Серверная отправка HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Серверная отправка позволяет серверу-источнику упреждающе передавать ответы,
которые понадобятся клиенту ещё до его запроса. HTTP/3 явно ограничивает
область действия серверной отправки: клиент разрешает её, объявляя потолок
`MAX_PUSH_ID`, сервер анонсирует отправку фреймом `PUSH_PROMISE` в
существующем потоке запроса, а сам ответ доставляет в выделенном
однонаправленном потоке отправки.

## Жизненный цикл {#lifecycle}

```
Клиент                    Сервер
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← повышает бюджет
                        ◄──── PUSH_PROMISE(id,H)   ← анонс в потоке запроса
                        ◄──── поток отправки (id) ← открывает uni (тип 0x01)
                              [push_id][HEADERS][DATA...]
[опционально]
CANCEL_PUSH(id) ───────►                          ← отклоняет ожидающую отправку
                        ◄──── CANCEL_PUSH(id)    ← сервер отзывает обещание
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`core.net.h3.push` (повторно экспортируется из `core.net.h3.*`) предоставляет
`PushEmitter`, `PushReservation`, `PushError` и `PUSH_STREAM_TYPE`.

`PushEmitter.new()` запускается без разрешения клиента. Вызов `reserve(headers)`
до получения разрешения возвращает `PushError.BudgetExhausted { requested, limit }`.
Вызов `grant(0)` разрешает единственное резервирование для push ID `0`; более
высокие пределы включают объявленный идентификатор. Повторный вызов `grant` или
передача меньшего значения сохраняют наибольший уже полученный предел.

Успешный вызов `reserve(encoded_headers)` возвращает `PushReservation`:

- `id(&self) -> UInt64` возвращает выделенный push ID.
- `into_frame(self) -> H3Frame` возвращает `H3Frame.PushPromiseFrame`,
  содержащий push ID и закодированные в QPACK заголовки запроса, переданные в
  `reserve`.

Передайте полученный фрейм в `core.net.h3.frame.encode_frame(&frame, &mut out)`,
чтобы сериализовать `PUSH_PROMISE` в исходном потоке запроса:

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

let mut emitter = PushEmitter.new();
emitter.grant(3_u64);

let headers: List<Byte> = [0xD1_u8]; // QPACK indexed :method GET
let reservation = emitter.reserve(headers)?;
let push_id = reservation.id();

let promise = reservation.into_frame();
let mut wire: List<Byte> = List.new();
encode_frame(&promise, &mut wire);
```

Когда клиент отменяет push ID, зафиксируйте это с помощью
`mark_cancelled(push_id)` и проверьте `is_cancelled(push_id)` перед открытием
или записью в поток отправки. Метод `mark_client_goneaway(max_push_id)`
регистрирует клиентский порог `GOAWAY`, чтобы последующие резервирования с
идентификаторами не ниже `max_push_id` завершались с `PushError.ClientGoneAway`.
Тип `PushError` также определяет `AlreadyCancelled(UInt64)` для вызывающей
стороны, выполняющей проверки отмены на уровне интеграции.

`PushEmitter` локально управляет серверным бюджетом push ID, множеством отмен и
потолком `GOAWAY`; `H3Connection` принимает фреймы `CANCEL_PUSH` и
`MAX_PUSH_ID` в управляющем потоке, тогда как сквозное открытие и запись
однонаправленных потоков отправки управляются вызывающим кодом или слоем
интеграции сервера.

## Фрейм PUSH_PROMISE (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← секция полей QPACK
}
```

Отправляется в *потоке запроса* (не в потоке отправки). Поле `Push ID`
указывает, какой однонаправленный поток отправки переносит ответ.
`Encoded Field Section` — это секция полей QPACK для заголовков *запроса*,
который имитирует сервер.

## Тело однонаправленного потока отправки (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← тип потока = Push Stream
[varint push_id]                ← соответствует PUSH_PROMISE
[HEADERS frame]                 ← статус ответа + заголовки ответа
[DATA frame × N]                ← тело ответа
[optional TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE` определяет байт типа потока `0x01_u8`.
Модуль `core.net.h3.frame` также предоставляет `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type` и `decode_stream_type`
для формирования и разбора префикса однонаправленного потока.

## Фрейм MAX_PUSH_ID (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

Клиент повышает потолок, отправляя `H3Frame.MaxPushIdFrame(id)` в своём
управляющем потоке. Сервер вправе использовать идентификаторы отправки вплоть
до объявленного максимума включительно.

## Фрейм CANCEL_PUSH (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Любая сторона может отправить `H3Frame.CancelPushFrame(push_id)`: клиент — чтобы
отклонить ожидающее обещание, сервер — чтобы отозвать его до открытия потока
отправки. Если сервер уже открыл поток, он сбрасывает его с кодом ошибки
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Конфигурация {#configuration}

Клиент оставляет серверную отправку отключённой, не посылая `MAX_PUSH_ID`.
Сервер может проигнорировать ошибку резервирования `PushError.BudgetExhausted`
или `PushError.ClientGoneAway` и продолжить обслуживание исходного запроса без
отправки дополнительных ресурсов.

## Ссылки {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — кодировщики `PUSH_PROMISE` / `CANCEL_PUSH` / `MAX_PUSH_ID`
  и `UniStreamType`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — побайтово точный KAT для
  `PUSH_PROMISE` + `CANCEL_PUSH` + `MAX_PUSH_ID`
