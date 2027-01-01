---
sidebar_position: 4
locale: "ru"
title: "Приоритеты HTTP (RFC 9218)"
description: "Типизированные значения H3Priority, разбор Structured-Header Priority, кадры PRIORITY_UPDATE и упорядочение в планировщике."
status: partial
status_detail: "Разбор и кодирование приоритетов по RFC 9218, а также типы PRIORITY_UPDATE в core.net.h3.priority имеют частичное покрытие тестами соответствия в интерпретаторе в core-tests/net/h3/priority; паритет нативного AOT отслеживается отдельно."
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/ru/docs/stdlib/net/http3/priority"
---

# Приоритеты HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 определяет кросс-версионную схему приоритезации HTTP, пришедшую на
смену устаревшему дереву зависимостей HTTP/2. Модуль `core.net.h3.priority`
предоставляет сетевой парсер, кодер, типизированную модель `H3Priority` и
структуры данных кадра `PRIORITY_UPDATE`.

## Быстрый старт {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // Разбираем заголовок Priority формата Structured Field и сравниваем со значением RFC по умолчанию (u=3, i=false).
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // Каноническое сетевое кодирование проходит круговое преобразование без потерь.
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // Срочность вне диапазона ограничивается до MAX_URGENCY (7); PRIORITY_UPDATE встраивает байты заголовка.
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority` {#h3priority}

Константа `DEFAULT_URGENCY` равна `3_u8`, а `MAX_URGENCY` — `7_u8`.

- `H3Priority.default()` возвращает срочность `3_u8` с отключённой инкрементальной доставкой (`false`).
- `H3Priority.new(urgency: UInt8, incremental: Bool)` ограничивает `urgency > 7_u8` до `7_u8` (`0_u8` — наивысшая срочность; `7_u8` — фоновый трафик).
- `p.urgency() -> UInt8` и `p.is_incremental() -> Bool` считывают приватные поля.
- `p.beats(&other) -> Bool` задаёт порядок предпочтения планировщика: меньшая срочность побеждает; при равной срочности неинкрементальный трафик (`false`) побеждает инкрементальный (`true`).

### Сводка API {#api-summary}

| Символ | Сигнатура / Роль | Поведение |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | Возвращает срочность по умолчанию согласно RFC 9218 `3_u8`, `incremental = false`. |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | Ограничивает срочность выше `7_u8` (`MAX_URGENCY`) до `7_u8`. |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | Методы доступа только для чтения к приватным полям приоритета. |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | Строгое предпочтение планировщика (сначала меньшее `u`, затем неинкрементальный трафик). |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | Разбирает словарь Structured Field по RFC 9218 (`u=0..7`, `i`, `i=?0/?1`). |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | Кодирует канонические байты значения заголовка `Priority` (`u=<d>`, плюс `, i` при инкрементальной доставке). |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | Создаёт полезную нагрузку `PRIORITY_UPDATE`, адресованную потоку запроса или ID push. |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | Декодирует встроенное поле `field_value` обратно в `H3Priority`. |

## Заголовок `Priority` (§4) {#priority-header-4}

Сетевой заголовок представляет собой словарь Structured Field:

```text
priority: u=3, i
priority: u=0               // наивысшая срочность, неинкрементальный
priority: u=6, i=?0         // явно неинкрементальный
```

Используйте `parse_header` и `encode_header` для прямого и обратного преобразования значений заголовка (см. [Быстрый старт](#quick-start)).

### Правила разбора (`parse_header`) {#parsing-rules-parseheader}

- Пропущенные ключи `u` или `i` по умолчанию принимают значения `urgency = 3_u8` и `incremental = false`.
- Однозначные значения срочности вне `0..=7` (`u=8`, `u=9`) возвращают `PriorityParseError.UrgencyOutOfRange(Int)`.
- Поддерживается компактное подмножество RFC 9218 (`u=<digit>`, `i`, `i=?1`, `i=?0`, разделители-запятые и пробелы); неизвестные ключи или некорректные токены возвращают `PriorityParseError.Malformed`.
- Модуль Weft `core.net.weft.h3_priority` предоставляет свободную функцию `extract(&req)` наряду с `PrioritySlot.from_header_value(bytes)`, откатываясь к `PrioritySlot.default()` всякий раз, когда заголовок отсутствует или не проходит разбор, с методами `is_explicit()`, `into_h3_priority()` и `before(&other)`.

## Кадр `PRIORITY_UPDATE` (§7) {#priorityupdate-frame-7}

Клиенты и серверы могут изменять приоритет активного потока или серверного
push в управляющем потоке через типы фреймов расширения RFC 9218 `0xF0700`
(потоки запросов) и `0xF0701` (идентификаторы push):

```verum
public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;

public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}
```

В HTTP/3 нет дерева зависимостей RFC 7540, поэтому `core.net.h3.frame` не
резервирует отдельную константу для `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`)
из HTTP/2; любая переданная удалённой стороной запись `0x09` сохраняется
внутри `H3Settings` (наблюдается через `to_entries(&self)`; базовое поле
`extras` является приватным).

## Интеграция с планировщиком {#scheduler-integration}

`core.net.h3.priority` моделирует и разбирает сигналы приоритета, не
выполняя переупорядочение очереди отправки самостоятельно. `core.net.h3.server`
и `core.net.h3.client` в настоящее время выдают ответы в порядке завершения;
планировщики и промежуточное ПО Weft используют `H3Priority.beats(&other)` или
`PrioritySlot.before(&other)` явно:

1. Меньшее значение срочности передаётся первым.
2. При одинаковой срочности неинкрементальные потоки передаются раньше инкрементальных.
3. Равенство по срочности и флагу инкрементальности разрешается политикой планировщика вызывающей стороны (например, round-robin).

## См. также {#see-also}

- [Обзор `core.net.h3`](/ru/docs/stdlib/net/http3/) — карта модулей и статус соответствия.
- [Фреймы HTTP/3](/ru/docs/stdlib/net/http3/frames) — фреймы расширения управляющего потока.
- [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) — интеграция `core.net.weft.h3_priority.PrioritySlot`.
