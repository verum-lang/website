---
locale: "uk"
sidebar_position: 4
title: "Пріоритетність HTTP (RFC 9218)"
description: "Значення структурованого заголовка Priority, фрейми PRIORITY_UPDATE та інтеграція з планувальником."
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/uk/docs/stdlib/net/http3/priority"
---

# Пріоритетність HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 визначає компактну міжверсійну схему пріоритетності, яка замінює
дерево залежностей потоків HTTP/2. Та сама схема застосовується в HTTP/2
(RFC 9113 §5.3.2) і HTTP/3 (`core.net.h3.priority`).

## Типізований пріоритет {#typed-priority}

`DEFAULT_URGENCY` дорівнює `3_u8`, а `MAX_URGENCY` — `7_u8`.
`H3Priority.default()` повертає терміновість `3_u8` із вимкненою інкрементальною
доставкою (`false`). `H3Priority.new(urgency, incremental)` обмежує значення
терміновості, більші за `7_u8`, до `7_u8`, де `0_u8` — найвищий пріоритет, а
`7_u8` призначено для фонового трафіку. Використовуйте `urgency()` та
`is_incremental()` для читання значень і `beats(&other)` для порівняння двох
пріоритетів (перемагає менше значення терміновості; за рівності перевагу має
неінкрементальний трафік).

## Заголовок Priority (§4) {#priority-header-4}

Дротова форма — це словник структурованих полів (Structured Field), що
передається в заголовках запиту або відповіді:

```
priority: u=3, i
priority: u=0               ← найвища терміновість, неінкрементальний
priority: u=6, i=?0         ← явне «неінкрементальний»
```

Парсер і кодувальник:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // закодовані байти заголовка
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

Правила розбору в `core.net.h3.priority.parse_header`:

- Відсутні ключі `u` або `i` набувають типових значень RFC 9218
  (`urgency = 3_u8`, `incremental = false`).
- Одноцифрові значення терміновості поза `0..=7` (`u=8`, `u=9`) повертають
  `PriorityParseError.UrgencyOutOfRange(Int)`.
- Парсер реалізує мінімальну підмножину RFC 9218 (`u=<цифра>`, `i`, `i=?1`,
  `i=?0` і коми, розділені пробілами); невідомі ключі словника або некоректні
  токени повертають `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority.PrioritySlot` у Weft (`extract(&req)` /
  `PrioritySlot.from_header_value(bytes)`) переходить на `PrioritySlot.default()`
  щоразу, коли заголовок відсутній або `parse_header` завершується помилкою.
  Використовуйте `is_explicit()`, щоб перевірити, чи застосовано розібраний
  заголовок, `into_h3_priority()`, щоб отримати `H3Priority`, і `before(&other)`
  для порівняння слотів.

Див. [`priority_rfc9218`](#references).

## Фрейм PRIORITY_UPDATE (§7) {#priorityupdate-frame-7}

Клієнти й сервери можуть у будь-який момент оновити пріоритет активного потоку
або серверного надсилання через фрейм у потоці керування:

```
PRIORITY_UPDATE (потоки запитів) — тип фрейму 0xF0700
PRIORITY_UPDATE (push ID)        — тип фрейму 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id або push_id
    Priority Field Value (..)       ← байти структурованого заголовка
}
```

Ці типи фреймів є 4-байтовими цілими змінної довжини QUIC, що позначають
фрейм розширення, який співрозмовники можуть ігнорувати за відсутності
підтримки (RFC 9114 §7.2.8).

Типи та константи в `core.net.h3.priority`:

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // сирі байти значення поля Priority
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## Взаємодія із SETTINGS {#settings-interaction}

RFC 9218 §5.1 визначає `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`, значення `1`)
для вузлів HTTP/2, щоб повідомити про вимкнення застарілого дерева залежностей
потоків RFC 7540 на користь RFC 9218. В HTTP/3 немає дерева залежностей потоків
RFC 7540, тому `core.net.h3.frame` не визначає окремої константи для `0x09`;
будь-який оголошений співрозмовником запис `0x09` проходить наскрізно у
`H3Settings.extras`.

## Інтеграція з планувальником {#scheduler-integration}

`core.net.h3.priority` є дротовим кодеком і моделлю пріоритетів — він не
виконує планування черги відправлення самостійно. Порядок виражається через
`H3Priority.beats(&other)` (і обгорнутий для обробників Weft через
`PrioritySlot.before(&other)`):

```
1. Менша терміновість надсилається першою.
2. У межах однієї терміновості неінкрементальний трафік надсилається перед інкрементальним.
3. Випадки рівності за терміновістю та прапорцем інкрементальності залишаються на розсуд планувальника (наприклад, round-robin).
```

`core.net.h3.server` і `core.net.h3.client` наразі видають відповіді в порядку
завершення й не перевпорядковують вихідні потоки за `H3Priority` автоматично;
планувальники та шари Weft споживають `H3Priority` / `PrioritySlot` явно.

## Джерела {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
