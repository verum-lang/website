---
locale: "uk"
sidebar_position: 4
title: "Пріоритетність HTTP (RFC 9218)"
description: "Типізовані значення H3Priority, розбір структурованого заголовка Priority, фрейми PRIORITY_UPDATE та впорядкування в планувальнику."
status: unverified
status_detail: "Розбір пріоритетів RFC 9218, кодування та типи PRIORITY_UPDATE реалізовано в core.net.h3.priority; core-tests/net/h3/priority наразі неперевірено в INVENTORY.md."
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "2a08472b70115273"
slug: "/uk/docs/stdlib/net/http3/priority"
---

# Пріоритетність HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 визначає міжверсійну схему пріоритетності HTTP, яка замінює
застаріле дерево залежностей HTTP/2. `core.net.h3.priority` надає дротовий
парсер, кодувальник, типізовану модель `H3Priority` та структури даних
фрейму `PRIORITY_UPDATE`.

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` дорівнює `3_u8`, а `MAX_URGENCY` — `7_u8`.

- `H3Priority.default()` повертає терміновість `3_u8` із вимкненою
  інкрементальною доставкою (`false`).
- `H3Priority.new(urgency: UInt8, incremental: Bool)` обмежує значення
  `urgency > 7_u8` до `7_u8` (`0_u8` — найвища терміновість; `7_u8` —
  фоновий трафік).
- `p.urgency() -> UInt8` і `p.is_incremental() -> Bool` зчитують приватні
  поля.
- `p.beats(&other) -> Bool` визначає порядок переваги планувальника:
  перемагає менше значення терміновості; за рівної терміновості
  неінкрементальний потік (`false`) має перевагу над інкрементальним (`true`).

## Заголовок `Priority` (§4) {#priority-header-4}

Дротовий заголовок — це словник структурованих полів (Structured Field):

```text
priority: u=3, i
priority: u=0               // найвища терміновість, неінкрементальний
priority: u=6, i=?0         // явно неінкрементальний
```

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header, PriorityParseError};

fn roundtrip_priority() -> Result<(), PriorityParseError> {
    let p = parse_header("u=0, i".as_bytes())?;
    assert_eq(p.urgency(), 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);
    let reparsed = parse_header(hdr_value.as_slice())?;
    assert_eq(reparsed.urgency(), 0_u8);
    Result.Ok(())
}
```

### Правила розбору (`parse_header`) {#parsing-rules-parseheader}

- Пропущені ключі `u` або `i` набувають усталених значень `urgency = 3_u8` та `incremental = false`.
- Одноцифрові значення терміновості поза `0..=7` (`u=8`, `u=9`) повертають `PriorityParseError.UrgencyOutOfRange(Int)`.
- Підтримується компактна підмножина RFC 9218 (`u=<digit>`, `i`, `i=?1`, `i=?0`, розділювачі комами/пробілами); невідомі ключі чи некоректні токени повертають `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority.PrioritySlot` у Weft (`extract(&req)` / `PrioritySlot.from_header_value(bytes)`) повертається до `PrioritySlot.default()`, щойно заголовок відсутній або не розбирається, і надає `is_explicit()`, `into_h3_priority()` та `before(&other)`.

## Фрейм `PRIORITY_UPDATE` (§7) {#priorityupdate-frame-7}

Клієнти та сервери можуть змінювати пріоритет активного потоку або push-потоку на потоці керування через розширені типи фреймів RFC 9218 `0xF0700` (потоки запитів) і `0xF0701` (ідентифікатори push):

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

HTTP/3 не має дерева залежностей RFC 7540, тому `core.net.h3.frame` не
резервує окремої константи для `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`) із
HTTP/2; будь-який отриманий від вузла запис `0x09` проходить крізь
`H3Settings.extras`.

## Інтеграція з планувальником {#scheduler-integration}

`core.net.h3.priority` моделює та розбирає сигнали пріоритетності, не
перевпорядковуючи чергу надсилання самостійно. `core.net.h3.server` і
`core.net.h3.client` наразі видають відповіді в порядку завершення;
планувальники та проміжне ПЗ Weft явно використовують `H3Priority.beats(&other)`
або `PrioritySlot.before(&other)`:

1. Нижча терміновість передається першою.
2. У межах однієї терміновості неінкрементальні потоки передаються перед інкрементальними.
3. Нічиї за однакової терміновості та прапорця інкрементальності розв’язує політика планувальника викликача (наприклад, round-robin).

## Див. також {#see-also}

- [Огляд `core.net.h3`](/uk/docs/stdlib/net/http3/) — мапа модулів і статус відповідності.
- [Фрейми HTTP/3](/uk/docs/stdlib/net/http3/frames) — розширені фрейми потоку керування.
- [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) — інтеграція `core.net.weft.h3_priority.PrioritySlot`.
