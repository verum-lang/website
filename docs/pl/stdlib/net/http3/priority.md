---
sidebar_position: 4
title: "Priorytety HTTP (RFC 9218)"
description: "Wartość Priority ze Structured Headers, ramki PRIORITY_UPDATE oraz integracja z harmonogramem."
locale: "pl"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/pl/docs/stdlib/net/http3/priority"
---

# Priorytety HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 definiuje niewielki, niezależny od wersji schemat priorytetów, który
zastępuje drzewo zależności strumieni HTTP/2. Ten sam schemat ma zastosowanie
do HTTP/2 (RFC 9113 §5.3.2) oraz HTTP/3 (`core.net.h3.priority`).

## Typowany priorytet {#typed-priority}

`DEFAULT_URGENCY` wynosi `3_u8`, a `MAX_URGENCY` wynosi `7_u8`.
`H3Priority.default()` zwraca pilność `3_u8` z wyłączonym dostarczaniem
przyrostowym (`false`). `H3Priority.new(urgency, incremental)` przycina pilność
powyżej `7_u8` do `7_u8`, przy czym `0_u8` oznacza najwyższy priorytet, a `7_u8`
ruch w tle. Użyj `urgency()` oraz `is_incremental()`, aby odczytać wartości,
a `beats(&other)`, aby porównać dwa priorytety (wygrywa niższa pilność; remisy faworyzują
ruch nieprzyrostowy).

## Nagłówek Priority (§4) {#priority-header-4}

Postać przewodowa to słownik Structured Field emitowany w nagłówkach żądań lub
odpowiedzi:

```
priority: u=3, i
priority: u=0               ← najwyższa pilność, nieprzyrostowe
priority: u=6, i=?0         ← jawne „nieprzyrostowe”
```

Parser i koder:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // zakodowane bajty nagłówka
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

Reguły parsowania w `core.net.h3.priority.parse_header`:

- Brakujące klucze `u` lub `i` przyjmują domyślne wartości RFC 9218 (`urgency = 3_u8`,
  `incremental = false`).
- Jednocyfrowe wartości pilności spoza `0..=7` (`u=8`, `u=9`) zwracają
  `PriorityParseError.UrgencyOutOfRange(Int)`.
- Parser implementuje minimalny podzbiór RFC 9218 (`u=<cyfra>`, `i`, `i=?1`,
  `i=?0` oraz przecinki rozdzielone białymi znakami); nieznane klucze słownika lub
  zniekształcone tokeny zwracają `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority.PrioritySlot` z Weft (`extract(&req)` /
  `PrioritySlot.from_header_value(bytes)`) wraca do `PrioritySlot.default()`
  zawsze wtedy, gdy nagłówek jest nieobecny lub `parse_header` zawiedzie. Użyj `is_explicit()`, aby
  sprawdzić, czy użyto sparsowanego nagłówka, `into_h3_priority()`, aby uzyskać
  `H3Priority`, oraz `before(&other)`, aby porównać sloty.

Zobacz [`priority_rfc9218`](#references).

## Ramka PRIORITY_UPDATE (§7) {#priorityupdate-frame-7}

Klienci i serwery mogą w dowolnym momencie zaktualizować priorytet aktywnego strumienia lub
pushu za pomocą ramki na strumieniu sterującym:

```
PRIORITY_UPDATE (strumienie żądań) — typ ramki 0xF0700
PRIORITY_UPDATE (identyfikatory push) — typ ramki 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id lub push_id
    Priority Field Value (..)       ← bajty Structured-Header
}
```

Typy ramek są 4-bajtowym varintem QUIC sygnalizującym
ramkę rozszerzenia, którą partnerzy mogą zignorować, jeśli nie jest obsługiwana (RFC 9114 §7.2.8).

Typy i stałe w `core.net.h3.priority`:

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // surowe bajty wartości pola Priority
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## Interakcja z SETTINGS {#settings-interaction}

RFC 9218 §5.1 definiuje `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`, wartość `1`) dla
partnerów HTTP/2, aby zasygnalizować, że przestarzałe drzewo zależności strumieni RFC 7540 jest
wyłączone na rzecz RFC 9218. HTTP/3 nie posiada drzewa zależności strumieni RFC 7540,
więc `core.net.h3.frame` nie definiuje dedykowanej stałej dla `0x09`; każdy
ogłoszony przez partnera wpis `0x09` przechodzi przez `H3Settings.extras`.

## Integracja z harmonogramem {#scheduler-integration}

`core.net.h3.priority` jest kodekiem przewodowym i modelem priorytetów — sam nie
realizuje szeregowania kolejki wysyłkowej. Kolejność jest wyrażona przez
`H3Priority.beats(&other)` (oraz opakowana dla procedur obsługi Weft przez
`PrioritySlot.before(&other)`):

```
1. Niższa pilność wysyła jako pierwsza.
2. W ramach tej samej pilności ruch nieprzyrostowy wysyła przed przyrostowym.
3. Remisy między równą pilnością i flagą przyrostowości pozostawia się harmonogramowi (np. round-robin).
```

`core.net.h3.server` oraz `core.net.h3.client` emitują obecnie odpowiedzi w
kolejności ukończenia i nie przestawiają automatycznie wychodzących strumieni według `H3Priority`;
harmonogramy i warstwy Weft konsumują `H3Priority` / `PrioritySlot`
jawnie.

## Odnośniki {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
