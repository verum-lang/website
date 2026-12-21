---
sidebar_position: 4
locale: "ru"
title: "Приоритеты HTTP (RFC 9218)"
description: "Значение структурированного заголовка Priority, кадры PRIORITY_UPDATE и интеграция с планировщиком."
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/ru/docs/stdlib/net/http3/priority"
---

# Приоритеты HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 определяет компактную кросс-версионную схему приоритезации, которая
приходит на смену дереву зависимостей потоков HTTP/2. Одна и та же схема
применяется в HTTP/2 (RFC 9113 §5.3.2) и HTTP/3 (`core.net.h3.priority`).

## Типизированный приоритет {#typed-priority}

Константа `DEFAULT_URGENCY` равна `3_u8`, а `MAX_URGENCY` — `7_u8`.
`H3Priority.default()` возвращает срочность `3_u8` с отключённой инкрементальной
доставкой (`false`). `H3Priority.new(urgency, incremental)` ограничивает
срочность сверху значением `7_u8`, где `0_u8` означает наивысший приоритет, а
`7_u8` — фоновый трафик. Методы `urgency()` и `is_incremental()` возвращают эти
значения, а `beats(&other)` сравнивает два приоритета (меньшее значение
срочности побеждает; при равенстве преимущество имеет неинкрементальный трафик).

## Заголовок Priority (§4) {#priority-header-4}

Сетевое представление — словарь Structured Fields, передаваемый в заголовках
запроса или ответа:

```
priority: u=3, i
priority: u=0               ← наивысшая срочность, неинкрементальный
priority: u=6, i=?0         ← явное указание «не инкрементальный»
```

Разбор и кодирование:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // закодированные байты заголовка
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

Правила разбора в `core.net.h3.priority.parse_header`:

- Отсутствующие ключи `u` или `i` принимают значения по умолчанию из RFC 9218
  (`urgency = 3_u8`, `incremental = false`).
- Однозначные значения срочности вне диапазона `0..=7` (`u=8`, `u=9`) возвращают
  `PriorityParseError.UrgencyOutOfRange(Int)`.
- Парсер реализует минимальное подмножество RFC 9218 (`u=<цифра>`, `i`, `i=?1`,
  `i=?0` и запятые с пробелами); неизвестные ключи словаря или некорректные
  лексемы возвращают `PriorityParseError.Malformed`.
- Тип `core.net.weft.h3_priority.PrioritySlot` из Weft (`extract(&req)` /
  `PrioritySlot.from_header_value(bytes)`) откатывается к
  `PrioritySlot.default()`, когда заголовок отсутствует или `parse_header`
  завершается ошибкой. Используйте `is_explicit()` для проверки того, был ли
  использован разобранный заголовок, `into_h3_priority()` для получения
  `H3Priority` и `before(&other)` для сравнения слотов.

См. [`priority_rfc9218`](#references).

## Кадр PRIORITY_UPDATE (§7) {#priorityupdate-frame-7}

Клиенты и серверы могут в любой момент обновить приоритет активного потока или
серверной отправки (push) с помощью кадра в управляющем потоке:

```
PRIORITY_UPDATE (потоки запросов) — тип кадра 0xF0700
PRIORITY_UPDATE (push ID)         — тип кадра 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id или push_id
    Priority Field Value (..)       ← байты Structured Header
}
```

Эти типы кадров представляют собой 4-байтовые целые числа переменной длины QUIC,
обозначающие кадры расширения, которые удалённая сторона вправе игнорировать при
отсутствии поддержки (RFC 9114 §7.2.8).

Типы и константы в `core.net.h3.priority`:

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // сырые байты значения поля Priority
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## Взаимодействие с SETTINGS {#settings-interaction}

RFC 9218 §5.1 определяет параметр `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`,
значение `1`), позволяющий узлам HTTP/2 сообщить об отключении устаревшего
дерева зависимостей потоков RFC 7540 в пользу RFC 9218. В HTTP/3 дерева
зависимостей потоков RFC 7540 нет, поэтому `core.net.h3.frame` не определяет
отдельной константы для `0x09`; любая объявленная удалённой стороной запись
`0x09` проходит насквозь в `H3Settings.extras`.

## Интеграция с планировщиком {#scheduler-integration}

`core.net.h3.priority` является сетевым кодеком и моделью приоритетов — он не
выполняет планирование очереди отправки самостоятельно. Порядок задаётся
методом `H3Priority.beats(&other)` (и его обёрткой `PrioritySlot.before(&other)`
для обработчиков Weft):

```
1. Меньшее значение срочности отправляется первым.
2. При одинаковой срочности неинкрементальный трафик отправляется раньше инкрементального.
3. Равенство по срочности и флагу инкрементальности разрешает планировщик (например, по алгоритму round-robin).
```

В настоящее время `core.net.h3.server` и `core.net.h3.client` выдают ответы в
порядке завершения и не переупорядочивают исходящие потоки по `H3Priority`
автоматически; планировщики и уровни Weft используют `H3Priority` /
`PrioritySlot` явно.

## Ссылки {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
