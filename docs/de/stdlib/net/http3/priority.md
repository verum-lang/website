---
sidebar_position: 4
title: "HTTP-Priorität (RFC 9218)"
description: "Structured-Header-Wert Priority, PRIORITY_UPDATE-Frames und Scheduler-Integration."
locale: "de"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "72733f257e60a329"
slug: "/de/docs/stdlib/net/http3/priority"
---

# HTTP-Priorität — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 definiert ein kompaktes, versionsübergreifendes Prioritätsschema, das
den HTTP/2-Stream-Abhängigkeitsbaum ablöst. Dasselbe Schema gilt
für HTTP/2 (RFC 9113 §5.3.2) und HTTP/3 (dieses Modul).

## Typisierte Priorität {#typed-priority}

`H3Priority.default()` gibt Dringlichkeit 3 mit deaktivierter inkrementeller Auslieferung zurück.
`H3Priority.new(urgency, incremental)` begrenzt Dringlichkeit auf 7, wobei 0 die
höchste Priorität ist. Verwenden Sie `urgency()` und `is_incremental()`, um die Werte auszulesen.

## Priority-Header (§4) {#priority-header-4}

Die Wire-Form ist ein Structured-Field-Dictionary, das in den Anfrage- oder
Antwort-Headern ausgegeben wird:

```
priority: u=3, i
priority: u=0               ← höchste Dringlichkeit, nicht inkrementell
priority: u=6, i=?0         ← explizit „nicht inkrementell“
```

Parser:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

let p = parse_header("u=0, i".as_bytes()).unwrap();
assert(p.urgency() == 0_u8);
assert(p.is_incremental());

let hdr_value = encode_header(&p);       // kodierte Header-Bytes
```

Regeln zur stillschweigenden Toleranz (§4.2):

- Unbekannte Dictionary-Schlüssel werden ignoriert.
- `parse_header` lehnt eine Dringlichkeit außerhalb des gültigen Bereichs ab. Wefts `PrioritySlot` verwendet seinen
  Standardwert, wenn das Parsen fehlschlägt. Verwenden Sie `is_explicit()`, um zu prüfen, ob ein geparster
  Wert verwendet wurde, und `into_h3_priority()`, um diesen Wert zu erhalten.
- Fehlende Schlüssel fallen auf Standardwerte zurück.

Siehe [`priority_rfc9218`](#references).

## PRIORITY_UPDATE-Frame (§7) {#priorityupdate-frame-7}

Clients und Server können die Priorität eines ausstehenden Streams oder
Pushs jederzeit über einen Control-Stream-Frame aktualisieren:

```
PRIORITY_UPDATE (Request-Streams) — Frame-Typ 0xF0700
PRIORITY_UPDATE (Push-IDs)        — Frame-Typ 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id oder push_id
    Priority Field Value (..)       ← Structured-Header-Bytes
}
```

Die Frame-Typen sind Varints in GREASE-Größe (≥ 4 Bytes auf der Leitung),
die „Erweiterung, darf fehlen“ .8 signalisieren.

ADT:

```verum
public type PriorityUpdate is {
    target: PriorityUpdateTarget,   // Request(stream_id) | Push(push_id)
    field_value: List<Byte>,        // der rohe Priority-Feldwert
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701;
```

## Interaktion mit SETTINGS {#settings-interaction}

Server kündigen `SETTINGS_NO_RFC7540_PRIORITIES = 0x09` (Wert 1) an,
um anzuzeigen, dass sie den veralteten HTTP/2-Stream-Abhängigkeitsbaum deaktiviert haben
und sich ausschließlich auf RFC 9218 stützen. Clients DÜRFEN das Senden von
`HEADERS.stream_dependency` weglassen, wenn diese Einstellung gesetzt ist.

## Scheduler-Integration {#scheduler-integration}

Die Prioritätsschicht übernimmt *nur das Parsen* — sie implementiert KEINE
Sendereihenfolge. Der eigentliche Scheduler befindet sich in `core.net.h3.server` /
`client`. Dieses Modul übergibt typisierte `H3Priority`-Werte an die
Sendewarteschlange, die sie über einen Komparator auswertet:

```
1. Niedrigere Dringlichkeit sendet zuerst.
2. Innerhalb derselben Dringlichkeit sendet nicht-inkrementell vor inkrementell.
3. Innerhalb derselben Dringlichkeit + inkrementell gilt Round-Robin.
```

## Referenzen {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
