---
sidebar_position: 4
title: "Priorytety HTTP (RFC 9218)"
description: "Typowane wartości H3Priority, parsowanie nagłówka Structured-Header Priority, ramki PRIORITY_UPDATE oraz kolejność w harmonogramie."
status: partial
status_detail: "Parsowanie i kodowanie priorytetów RFC 9218 oraz typy PRIORITY_UPDATE w core.net.h3.priority mają częściowe pokrycie testami zgodności w interpreterze w core-tests/net/h3/priority; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/pl/docs/stdlib/net/http3/priority"
---

# Priorytety HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 definiuje międzywersyjny schemat priorytetyzacji HTTP zastępujący
przestarzałe drzewo zależności HTTP/2. `core.net.h3.priority` dostarcza
przewodowy parser, koder, typowany model `H3Priority` oraz struktury danych
ramek `PRIORITY_UPDATE`.

## Szybki start {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // Sparsuj nagłówek Priority w formacie Structured Field i porównaj z wartością domyślną RFC (u=3, i=false).
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // Kanoniczne kodowanie przewodowe przechodzi w obie strony bez zmian.
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // Pilność spoza zakresu jest przycinana do MAX_URGENCY (7); PRIORITY_UPDATE osadza bajty nagłówka.
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` wynosi `3_u8`, a `MAX_URGENCY` wynosi `7_u8`.

- `H3Priority.default()` zwraca pilność `3_u8` z dostarczaniem przyrostowym `false`.
- `H3Priority.new(urgency: UInt8, incremental: Bool)` przycina `urgency > 7_u8` do `7_u8` (`0_u8` oznacza najwyższą pilność; `7_u8` to ruch w tle).
- `p.urgency() -> UInt8` oraz `p.is_incremental() -> Bool` odczytują pola prywatne.
- `p.beats(&other) -> Bool` określa kolejność preferencji harmonogramu: wygrywa niższa pilność; przy równej pilności ruch nieprzyrostowy (`false`) wygrywa z przyrostowym (`true`).

### Podsumowanie API {#api-summary}

| Symbol | Sygnatura / Rola | Zachowanie |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | Zwraca domyślną pilność RFC 9218 `3_u8`, `incremental = false`. |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | Przycina pilność powyżej `7_u8` (`MAX_URGENCY`) w dół do `7_u8`. |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | Metody dostępu tylko do odczytu dla prywatnych pól priorytetu. |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | Ścisła preferencja harmonogramu (najpierw niższe `u`, potem ruch nieprzyrostowy). |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | Parsuje słownik Structured Field RFC 9218 (`u=0..7`, `i`, `i=?0/?1`). |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | Koduje kanoniczne bajty wartości nagłówka `Priority` (`u=<d>`, plus `, i`, gdy jest przyrostowe). |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | Buduje ładunek `PRIORITY_UPDATE` wskazujący strumień żądania lub identyfikator push. |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | Dekoduje osadzone `field_value` z powrotem do `H3Priority`. |

## Nagłówek `Priority` (§4) {#priority-header-4}

Przewodowy nagłówek ma postać słownika Structured Field:

```text
priority: u=3, i
priority: u=0               // najwyższa pilność, nieprzyrostowe
priority: u=6, i=?0         // jawne nieprzyrostowe
```

Użyj `parse_header` oraz `encode_header` do kodowania i dekodowania wartości nagłówków w obie strony (zobacz [Szybki start](#quick-start)).

### Reguły parsowania (`parse_header`) {#parsing-rules-parseheader}

- Pominięte klucze `u` lub `i` przyjmują domyślnie `urgency = 3_u8` oraz `incremental = false`.
- Jednocyfrowe wartości pilności spoza `0..=7` (`u=8`, `u=9`) zwracają `PriorityParseError.UrgencyOutOfRange(Int)`.
- Obsługuje zwarty podzbiór RFC 9218 (`u=<digit>`, `i`, `i=?1`, `i=?0`, separatory przecinkowe/białe znaki); nieznane klucze lub zniekształcone tokeny zwracają `PriorityParseError.Malformed`.
- Moduł `core.net.weft.h3_priority` z Weft udostępnia wolną funkcję `extract(&req)` obok `PrioritySlot.from_header_value(bytes)`, przechodząc awaryjnie do `PrioritySlot.default()`, gdy nagłówek jest nieobecny lub nie przejdzie parsowania, z metodami `is_explicit()`, `into_h3_priority()` oraz `before(&other)`.

## Ramka `PRIORITY_UPDATE` (§7) {#priorityupdate-frame-7}

Klienci i serwery mogą zmieniać priorytet aktywnego strumienia lub operacji
push na strumieniu sterującym za pomocą typów ramek rozszerzenia RFC 9218
`0xF0700` (strumienie żądań) oraz `0xF0701` (identyfikatory push):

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

HTTP/3 nie posiada drzewa zależności RFC 7540, więc `core.net.h3.frame` nie
rezerwuje dedykowanej stałej dla `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`) z
HTTP/2; każdy dostarczony przez partnera wpis `0x09` jest zachowywany
wewnątrz `H3Settings` (widoczny przez `to_entries(&self)`; bazowe pole
`extras` jest prywatne).

## Integracja z harmonogramem {#scheduler-integration}

`core.net.h3.priority` modeluje i parsuje sygnały priorytetów bez samodzielnego
przestawiania kolejki wysyłania. `core.net.h3.server` i `core.net.h3.client`
emitują obecnie odpowiedzi w kolejności ukończenia; harmonogramy oraz warstwy
pośredniczące Weft konsumują jawnie `H3Priority.beats(&other)` lub
`PrioritySlot.before(&other)`:

1. Niższa pilność przesyłana jest jako pierwsza.
2. W ramach tej samej pilności strumienie nieprzyrostowe przesyłane są przed strumieniami przyrostowymi.
3. Remisy przy równej pilności i fladze przyrostowości są rozstrzygane według polityki harmonogramu wywołującego (na przykład karuzelowej — round-robin).

## Zobacz także {#see-also}

- [Przegląd `core.net.h3`](/pl/docs/stdlib/net/http3/) — mapa modułów i status zgodności.
- [Ramki HTTP/3](/pl/docs/stdlib/net/http3/frames) — ramki rozszerzeń strumienia sterującego.
- [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) — integracja `core.net.weft.h3_priority.PrioritySlot`.
