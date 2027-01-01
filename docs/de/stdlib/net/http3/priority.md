---
sidebar_position: 4
title: "HTTP-Priorität (RFC 9218)"
description: "Typisierte H3Priority-Werte, Structured-Header-Priority-Parsing, PRIORITY_UPDATE-Frames und Scheduler-Sortierung."
status: partial
status_detail: "RFC-9218-Prioritäts-Parsing, -Kodierung und PRIORITY_UPDATE-Typen in core.net.h3.priority verfügen über partielle Interpreter-Konformitätsabdeckung in core-tests/net/h3/priority; native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/de/docs/stdlib/net/http3/priority"
---

# HTTP-Priorität — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 definiert ein versionsübergreifendes HTTP-Priorisierungsschema, das
den veralteten HTTP/2-Abhängigkeitsbaum ablöst. `core.net.h3.priority` stellt
den Wire-Parser, Encoder, das typisierte `H3Priority`-Modell sowie die
Datenstrukturen für `PRIORITY_UPDATE`-Frames bereit.

## Schnellstart {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // Einen Structured-Field-Priority-Header parsen und mit dem RFC-Standard (u=3, i=false) vergleichen.
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // Die kanonische Wire-Kodierung lässt sich verlustfrei im Roundtrip verarbeiten.
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // Dringlichkeiten außerhalb des gültigen Bereichs werden auf MAX_URGENCY (7) begrenzt; PRIORITY_UPDATE bettet die Header-Bytes ein.
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` ist `3_u8` und `MAX_URGENCY` ist `7_u8`.

- `H3Priority.default()` liefert Dringlichkeit `3_u8` mit inkrementeller
  Auslieferung `false`.
- `H3Priority.new(urgency: UInt8, incremental: Bool)` begrenzt `urgency > 7_u8`
  auf `7_u8` (`0_u8` ist die höchste Dringlichkeit; `7_u8` ist Hintergrundverkehr).
- `p.urgency() -> UInt8` und `p.is_incremental() -> Bool` lesen die privaten Felder.
- `p.beats(&other) -> Bool` definiert die Präferenzordnung des Schedulers:
  niedrigere Dringlichkeit gewinnt; bei gleicher Dringlichkeit schlägt
  nicht-inkrementell (`false`) inkrementell (`true`).

### API-Übersicht {#api-summary}

| Symbol | Signatur / Rolle | Verhalten |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | Liefert die RFC-9218-Standarddringlichkeit `3_u8`, `incremental = false`. |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | Begrenzt Dringlichkeiten über `7_u8` (`MAX_URGENCY`) auf `7_u8`. |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | Schreibgeschützte Zugriffe auf die privaten Prioritätsfelder. |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | Strikte Scheduler-Präferenz (kleineres `u` zuerst, dann nicht-inkrementell). |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | Parst ein RFC-9218-Structured-Field-Dictionary (`u=0..7`, `i`, `i=?0/?1`). |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | Kodiert kanonische `Priority`-Header-Wertbytes (`u=<d>`, plus `, i` bei inkrementeller Auslieferung). |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | Erzeugt eine `PRIORITY_UPDATE`-Nutzlast für einen Anfragestream oder eine Push-ID. |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | Dekodiert den eingebetteten `field_value` zurück in `H3Priority`. |

## `Priority`-Header (§4) {#priority-header-4}

Der Wire-Header ist ein Structured-Field-Dictionary:

```text
priority: u=3, i
priority: u=0               // höchste Dringlichkeit, nicht-inkrementell
priority: u=6, i=?0         // explizit nicht-inkrementell
```

Verwenden Sie `parse_header` und `encode_header`, um Header-Werte im Roundtrip zu verarbeiten (siehe [Schnellstart](#quick-start)).

### Parsing-Regeln (`parse_header`) {#parsing-rules-parseheader}

- Ausgelassene `u`- oder `i`-Schlüssel fallen auf `urgency = 3_u8` und
  `incremental = false` zurück.
- Einstellige Dringlichkeitswerte außerhalb von `0..=7` (`u=8`, `u=9`) liefern
  `PriorityParseError.UrgencyOutOfRange(Int)`.
- Unterstützt die kompakte RFC-9218-Teilmenge (`u=<digit>`, `i`, `i=?1`,
  `i=?0`, Komma-/Whitespace-Trenner); unbekannte Schlüssel oder fehlerhafte
  Tokens liefern `PriorityParseError.Malformed`.
- Wefts `core.net.weft.h3_priority` stellt die freie Funktion `extract(&req)`
  neben `PrioritySlot.from_header_value(bytes)` bereit und fällt auf
  `PrioritySlot.default()` zurück, wann immer der Header fehlt oder das Parsing
  fehlschlägt, mit `is_explicit()`, `into_h3_priority()` und
  `before(&other)`.

## `PRIORITY_UPDATE`-Frame (§7) {#priorityupdate-frame-7}

Clients und Server können einen aktiven Stream oder Push auf dem Kontrollstream
über die RFC-9218-Erweiterungs-Frametypen `0xF0700` (Anfrage-Streams) und
`0xF0701` (Push-IDs) neu priorisieren:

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

HTTP/3 besitzt keinen RFC-7540-Abhängigkeitsbaum, daher reserviert
`core.net.h3.frame` keine eigene Konstante für HTTP/2s
`SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`); ein von der Gegenstelle gesendeter
`0x09`-Eintrag bleibt in `H3Settings` erhalten (beobachtbar über
`to_entries(&self)`; das zugrunde liegende Feld `extras` ist privat).

## Scheduler-Integration {#scheduler-integration}

`core.net.h3.priority` modelliert und parst Prioritätssignale, ohne selbst eine
Umsortierung der Sendewarteschlange vorzunehmen. `core.net.h3.server` und
`core.net.h3.client` geben Antworten derzeit in Abschlussreihenfolge aus;
Scheduler und Weft-Middleware werten `H3Priority.beats(&other)` oder
`PrioritySlot.before(&other)` explizit aus:

1. Niedrigere Dringlichkeit sendet zuerst.
2. Innerhalb derselben Dringlichkeit senden nicht-inkrementelle Streams vor
   inkrementellen Streams.
3. Gleichstände bei Dringlichkeit und inkrementellem Flag werden durch die
   Scheduler-Richtlinie des Aufrufers aufgelöst (beispielsweise Round-Robin).

## Siehe auch {#see-also}

- [`core.net.h3`-Überblick](/de/docs/stdlib/net/http3/) — Modulkarte und Konformitätsstatus.
- [HTTP/3-Frames](/de/docs/stdlib/net/http3/frames) — Erweiterungs-Frames des Kontrollstreams.
- [`core.net.weft`](/de/docs/stdlib/net/weft/overview) — Integration von `core.net.weft.h3_priority.PrioritySlot`.
