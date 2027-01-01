---
locale: "uk"
sidebar_position: 4
title: "Пріоритетність HTTP (RFC 9218)"
description: "Типізовані значення H3Priority, розбір структурованого заголовка Priority, фрейми PRIORITY_UPDATE та впорядкування в планувальнику."
status: partial
status_detail: "Розбір пріоритетів RFC 9218, кодування та типи PRIORITY_UPDATE у core.net.h3.priority мають часткове покриття тестами відповідності в інтерпретаторі у core-tests/net/h3/priority; паритет нативного AOT відстежується окремо."
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/uk/docs/stdlib/net/http3/priority"
---

# Пріоритетність HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 визначає міжверсійну схему пріоритетності HTTP, яка замінює
застаріле дерево залежностей HTTP/2. `core.net.h3.priority` надає дротовий
парсер, кодувальник, типізовану модель `H3Priority` та структури даних
фрейму `PRIORITY_UPDATE`.

## Швидкий старт {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // Розбираємо заголовок Priority формату Structured Field і порівнюємо з типовим значенням RFC (u=3, i=false).
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // Канонічне дротове кодування коректно проходить пряме й зворотне перетворення.
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // Терміновість поза діапазоном обмежується до MAX_URGENCY (7); PRIORITY_UPDATE вбудовує байти заголовка.
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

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

### Короткий довідник API {#api-summary}

| Символ | Сигнатура / Роль | Поведінка |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | Повертає типову терміновість RFC 9218 `3_u8`, `incremental = false`. |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | Обмежує терміновість понад `7_u8` (`MAX_URGENCY`) до `7_u8`. |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | Методи доступу лише для читання до приватних полів пріоритету. |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | Строга перевага планувальника (спершу менше `u`, потім неінкрементальний). |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | Розбирає словник структурованих полів RFC 9218 (`u=0..7`, `i`, `i=?0/?1`). |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | Кодує канонічні байти значення заголовка `Priority` (`u=<d>`, а також `, i`, коли інкрементальний). |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | Формує корисне навантаження `PRIORITY_UPDATE` для потоку запиту або ідентифікатора push. |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | Декодує вбудоване `field_value` назад у `H3Priority`. |

## Заголовок `Priority` (§4) {#priority-header-4}

Дротовий заголовок — це словник структурованих полів (Structured Field):

```text
priority: u=3, i
priority: u=0               // найвища терміновість, неінкрементальний
priority: u=6, i=?0         // явно неінкрементальний
```

Використовуйте `parse_header` та `encode_header` для прямого й зворотного перетворення значень заголовка (див. [Швидкий старт](#quick-start)).

### Правила розбору (`parse_header`) {#parsing-rules-parseheader}

- Пропущені ключі `u` або `i` набувають усталених значень `urgency = 3_u8` та `incremental = false`.
- Одноцифрові значення терміновості поза `0..=7` (`u=8`, `u=9`) повертають `PriorityParseError.UrgencyOutOfRange(Int)`.
- Підтримується компактна підмножина RFC 9218 (`u=<digit>`, `i`, `i=?1`, `i=?0`, розділювачі комами/пробілами); невідомі ключі чи некоректні токени повертають `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority` у Weft надає вільну функцію `extract(&req)` поряд із `PrioritySlot.from_header_value(bytes)`, повертаючись до `PrioritySlot.default()`, щойно заголовок відсутній або не розбирається, із методами `is_explicit()`, `into_h3_priority()` та `before(&other)`.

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
HTTP/2; будь-який отриманий від вузла запис `0x09` зберігається всередині
`H3Settings` (доступний через `to_entries(&self)`; базове поле `extras` є приватним).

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
