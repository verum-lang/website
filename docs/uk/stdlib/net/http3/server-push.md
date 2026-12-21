---
sidebar_position: 5
title: "Серверне проштовхування HTTP/3 (RFC 9114 §4.6 + §7.2.5)"
description: "Випуск PUSH_PROMISE, життєвий цикл push_id, бюджет MAX_PUSH_ID та CANCEL_PUSH."
locale: "uk"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/uk/docs/stdlib/net/http3/server-push"
---

# Серверне проштовхування HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Серверне проштовхування дає змогу серверу-джерелу превентивно надсилати
відповіді, які знадобляться клієнту, ще до його запиту. HTTP/3 явно обмежує
дію серверного проштовхування: клієнти дають згоду, оголошуючи стелю
`MAX_PUSH_ID`, сервер анонсує проштовхування кадром `PUSH_PROMISE` у наявному
потоці запиту, а саму відповідь доставляє в окремому односпрямованому потоці
проштовхування.

## Життєвий цикл {#lifecycle}

```
Клієнт                    Сервер
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← підвищує бюджет
                        ◄──── PUSH_PROMISE(id,H)   ← анонс у потоці запиту
                        ◄──── потік push (id)    ← відкриває uni (тип 0x01)
                              [push_id][HEADERS][DATA...]
[опційно]
CANCEL_PUSH(id) ───────►                          ← відхиляє очікуване проштовхування
                        ◄──── CANCEL_PUSH(id)    ← сервер відкликає обіцянку
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`core.net.h3.push` (повторно експортується з `core.net.h3.*`) надає
`PushEmitter`, `PushReservation`, `PushError` та `PUSH_STREAM_TYPE`.

`PushEmitter.new()` запускається без дозволу клієнта. Виклик `reserve(headers)`
до отримання дозволу повертає `PushError.BudgetExhausted { requested, limit }`.
Виклик `grant(0)` дозволяє єдине резервування для push ID `0`; вищі ліміти
включають оголошений ідентифікатор. Повторний виклик `grant` або передавання
меншого значення зберігають найбільший уже отриманий ліміт.

Успішний виклик `reserve(encoded_headers)` повертає `PushReservation`:

- `id(&self) -> UInt64` повертає виділений push ID.
- `into_frame(self) -> H3Frame` повертає `H3Frame.PushPromiseFrame`, що містить
  push ID і закодовані в QPACK заголовки запиту, передані до `reserve`.

Передайте отриманий кадр до `core.net.h3.frame.encode_frame(&frame, &mut out)`,
щоб серіалізувати `PUSH_PROMISE` у вихідному потоці запиту:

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

Коли клієнт скасовує push ID, зафіксуйте це за допомогою
`mark_cancelled(push_id)` і перевіряйте `is_cancelled(push_id)` перед відкриттям
чи записом у потік проштовхування. Метод `mark_client_goneaway(max_push_id)`
реєструє клієнтський поріг `GOAWAY`, щоб наступні резервування з ідентифікаторами
не нижчими за `max_push_id` завершувалися з `PushError.ClientGoneAway`. Тип
`PushError` також визначає `AlreadyCancelled(UInt64)` для викликачів, що
забезпечують перевірки скасування на рівні інтеграції.

`PushEmitter` локально керує серверним бюджетом push ID, множиною скасувань і
стелею `GOAWAY`; `H3Connection` приймає кадри `CANCEL_PUSH` і `MAX_PUSH_ID` на
керівному потоці, тоді як наскрізним відкриттям і записом односпрямованих
потоків проштовхування керує викликач або шар інтеграції сервера.

## Кадр PUSH_PROMISE (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← секція полів QPACK
}
```

Надсилається в *потоці запиту* (не в потоці проштовхування). Поле `Push ID`
вказує, який односпрямований потік проштовхування переносить відповідь.
`Encoded Field Section` — це секція полів QPACK для заголовків *запиту*, який
імітує сервер.

## Тіло односпрямованого потоку проштовхування (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← тип потоку = Push Stream
[varint push_id]                ← відповідає PUSH_PROMISE
[HEADERS frame]                 ← статус відповіді + заголовки відповіді
[DATA frame × N]                ← тіло відповіді
[optional TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE` визначає байт типу потоку `0x01_u8`.
Модуль `core.net.h3.frame` також надає `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type` та
`decode_stream_type` для формування й розбору префікса односпрямованого потоку.

## Кадр MAX_PUSH_ID (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

Клієнт підвищує стелю, надсилаючи `H3Frame.MaxPushIdFrame(id)` у своєму
керівному потоці. Сервер може використовувати ідентифікатори проштовхування
аж до оголошеного максимуму включно.

## Кадр CANCEL_PUSH (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Будь-яка сторона може надіслати `H3Frame.CancelPushFrame(push_id)`: клієнт — щоб
відхилити очікувану обіцянку, або сервер — щоб відкликати її до відкриття потоку
проштовхування. Якщо сервер уже відкрив потік, він скидає його з кодом помилки
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Конфігурація {#configuration}

Клієнт залишає серверне проштовхування вимкненим, не надсилаючи `MAX_PUSH_ID`.
Сервер може проігнорувати помилку резервування `PushError.BudgetExhausted` або
`PushError.ClientGoneAway` і продовжити обслуговування початкового запиту без
проштовхування.

## Посилання {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — кодувальники `PUSH_PROMISE` / `CANCEL_PUSH` /
  `MAX_PUSH_ID` та `UniStreamType`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — побайтово точний KAT для
  `PUSH_PROMISE` + `CANCEL_PUSH` + `MAX_PUSH_ID`
