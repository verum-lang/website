---
sidebar_position: 4
title: "Пріоритет HTTP (RFC 9218)"
description: "Значення Priority у форматі Structured-Header, фрейми PRIORITY_UPDATE та інтеграція з планувальником."
locale: "uk"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "72733f257e60a329"
slug: "/uk/docs/stdlib/net/http3/priority"
---

# Пріоритет HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 визначає компактну міжверсійну схему пріоритетів, яка
замінює дерево залежностей потоків HTTP/2. Та сама схема застосовується
до HTTP/2 (RFC 9113 §5.3.2) та HTTP/3 (цей модуль).

## Типізований пріоритет {#typed-priority}

`H3Priority.default()` повертає терміновість 3 із вимкненим інкрементальним доставлянням.
`H3Priority.new(urgency, incremental)` обмежує терміновість значенням 7, де 0 —
найвищий пріоритет. Використовуйте `urgency()` та `is_incremental()`, щоб зчитати значення.

## Заголовок Priority (§4) {#priority-header-4}

Мережевою формою є словник Structured Field, що передається в заголовках запиту або
відповіді:

```
priority: u=3, i
priority: u=0               ← найвища терміновість, неінкрементальний
priority: u=6, i=?0         ← явно «не інкрементальний»
```

Парсер:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

let p = parse_header("u=0, i".as_bytes()).unwrap();
assert(p.urgency() == 0_u8);
assert(p.is_incremental());

let hdr_value = encode_header(&p);       // закодовані байти заголовка
```

Правила мовчазної толерантності (§4.2):

- Невідомі ключі словника ігноруються.
- `parse_header` відхиляє терміновість поза допустимим діапазоном. `PrioritySlot` у Weft використовує
  значення за замовчуванням, коли розбір завершується невдачею. Використовуйте `is_explicit()`, щоб перевірити, чи було використано розібране
  значення, і `into_h3_priority()`, щоб отримати це значення.
- Відсутні ключі відкочуються до значень за замовчуванням.

Див. [`priority_rfc9218`](#references).

## Фрейм PRIORITY_UPDATE (§7) {#priorityupdate-frame-7}

Клієнти й сервери можуть у будь-який момент оновити пріоритет активного потоку або
проштовхування за допомогою фрейму в потоці керування:

```
PRIORITY_UPDATE (потоки запитів)     — тип фрейму 0xF0700
PRIORITY_UPDATE (ідентифікатори push) — тип фрейму 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id або push_id
    Priority Field Value (..)       ← байти Structured-Header
}
```

Типи фреймів є числами змінної довжини varint розміру GREASE (≥ 4 байти на лінії),
що сигналізують «розширення, може бути відсутнім» .8.

Алгебраїчний тип даних:

```verum
public type PriorityUpdate is {
    target: PriorityUpdateTarget,   // Request(stream_id) | Push(push_id)
    field_value: List<Byte>,        // сире значення поля Priority
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701;
```

## Взаємодія із SETTINGS {#settings-interaction}

Сервери оголошують `SETTINGS_NO_RFC7540_PRIORITIES = 0x09` (значення 1),
щоб показати, що вони вимкнули застаріле дерево залежностей потоків HTTP/2
і покладаються виключно на RFC 9218. Клієнти МОЖУТЬ пропускати надсилання
`HEADERS.stream_dependency`, коли цей параметр установлено.

## Інтеграція з планувальником {#scheduler-integration}

Рівень пріоритетів відповідає *лише за розбір* — він НЕ реалізує
впорядкування надсилання. Самий планувальник розташований у `core.net.h3.server` /
`client`. Цей модуль передає типізовані значення `H3Priority` у
чергу надсилання, яка споживає їх через компаратор:

```
1. Нижча терміновість (менше число) надсилається першою.
2. За однакової терміновості неінкрементальні надсилаються перед інкрементальними.
3. За однакової терміновості та інкрементальності — за циклічним алгоритмом (round-robin).
```

## Посилання {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
