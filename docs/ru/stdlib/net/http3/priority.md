---
sidebar_position: 4
title: "Приоритеты HTTP (RFC 9218)"
description: "Значение Priority в формате структурированных заголовков, фреймы PRIORITY_UPDATE и интеграция с планировщиком."
locale: "ru"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "72733f257e60a329"
slug: "/ru/docs/stdlib/net/http3/priority"
---

# Приоритеты HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 определяет компактную межверсионную схему приоритетов, которая
заменяет дерево зависимостей потоков HTTP/2. Та же схема применяется
в HTTP/2 (RFC 9113 §5.3.2) и HTTP/3 (данный модуль).

## Типизированный приоритет {#typed-priority}

`H3Priority.default()` возвращает срочность 3 с отключённой инкрементальной доставкой.
`H3Priority.new(urgency, incremental)` ограничивает срочность значением 7, где 0 —
наивысший приоритет. Используйте `urgency()` и `is_incremental()` для чтения значений.

## Заголовок Priority (§4) {#priority-header-4}

Сетевой формат представляет собой словарь структурированных полей (Structured Field), передаваемый в заголовках
запроса или ответа:

```
priority: u=3, i
priority: u=0               ← наивысшая срочность, неинкрементальный
priority: u=6, i=?0         ← явное указание «не инкрементальный»
```

Парсер:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

let p = parse_header("u=0, i".as_bytes()).unwrap();
assert(p.urgency() == 0_u8);
assert(p.is_incremental());

let hdr_value = encode_header(&p);       // закодированные байты заголовка
```

Правила молчаливой терпимости (§4.2):

- Неизвестные ключи словаря игнорируются.
- `parse_header` отклоняет срочность вне диапазона. `PrioritySlot` в Weft использует значение
  по умолчанию при сбое разбора. Вызовите `is_explicit()`, чтобы проверить, использовалось ли
  разобранное значение, и `into_h3_priority()`, чтобы получить это значение.
- Отсутствующие ключи заменяются значениями по умолчанию.

См. [`priority_rfc9218`](#references).

## Фрейм PRIORITY_UPDATE (§7) {#priorityupdate-frame-7}

Клиенты и серверы могут обновить приоритет активного потока или
отправки в любой момент с помощью фрейма на потоке управления:

```
PRIORITY_UPDATE (потоки запросов)   — тип фрейма 0xF0700
PRIORITY_UPDATE (идентификаторы push) — тип фрейма 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id или push_id
    Priority Field Value (..)       ← байты структурированного заголовка
}
```

Эти типы фреймов представляют собой varint-значения формата GREASE (≥ 4 байт в сети),
сигнализирующие «расширение, может отсутствовать» .8.

Алгебраический тип (ADT):

```verum
public type PriorityUpdate is {
    target: PriorityUpdateTarget,   // Request(stream_id) | Push(push_id)
    field_value: List<Byte>,        // сырое значение поля Priority
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701;
```

## Взаимодействие с SETTINGS {#settings-interaction}

Серверы объявляют `SETTINGS_NO_RFC7540_PRIORITIES = 0x09` (значение 1),
чтобы показать, что они отключили устаревшее дерево зависимостей потоков HTTP/2
и опираются исключительно на RFC 9218. Клиенты МОГУТ не передавать
`HEADERS.stream_dependency`, если этот параметр установлен.

## Интеграция с планировщиком {#scheduler-integration}

Слой приоритетов выполняет *только разбор* — он НЕ реализует
упорядочивание отправки. Сам планировщик находится в `core.net.h3.server` /
`client`. Данный модуль передаёт типизированные значения `H3Priority` в
очередь отправки, которая потребляет их с помощью компаратора:

```
1. Сначала отправляется меньшее значение срочности (urgency).
2. При одинаковой срочности неинкрементальный поток отправляется раньше инкрементального.
3. При одинаковой срочности и инкрементальности — по круговому алгоритму (round-robin).
```

## Источники {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
