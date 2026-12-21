---
sidebar_position: 4
locale: "de"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/de/docs/stdlib/net/http3/priority"
title: "HTTP-Priorität (RFC 9218)"
description: "Strukturierter Priority-Header-Wert, PRIORITY_UPDATE-Frames und Scheduler-Integration."
---

# HTTP-Priorität — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 definiert ein kompaktes, versionsübergreifendes Prioritätsschema, das
den HTTP/2-Stream-Abhängigkeitsbaum ablöst. Dasselbe Schema gilt für HTTP/2
(RFC 9113 §5.3.2) und HTTP/3 (`core.net.h3.priority`).

## Typisierte Priorität {#typed-priority}

`DEFAULT_URGENCY` ist `3_u8` und `MAX_URGENCY` ist `7_u8`.
`H3Priority.default()` liefert Dringlichkeit `3_u8` mit deaktivierter
inkrementeller Auslieferung (`false`). `H3Priority.new(urgency, incremental)`
begrenzt Dringlichkeiten oberhalb von `7_u8` auf `7_u8`, wobei `0_u8` die
höchste Priorität bezeichnet und `7_u8` für Hintergrundverkehr steht. Mit
`urgency()` und `is_incremental()` lesen Sie die Werte aus, und mit
`beats(&other)` vergleichen Sie zwei Prioritäten (niedrigere Dringlichkeit
gewinnt; bei Gleichstand hat nicht-inkrementeller Verkehr Vorrang).

## Priority-Header (§4) {#priority-header-4}

Die Wire-Form ist ein Structured-Field-Dictionary in Anfrage- oder
Antwort-Headern:

```
priority: u=3, i
priority: u=0               ← höchste Dringlichkeit, nicht-inkrementell
priority: u=6, i=?0         ← explizit „nicht inkrementell“
```

Parser und Encoder:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // kodierte Header-Bytes
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

Parsing-Regeln in `core.net.h3.priority.parse_header`:

- Fehlende Schlüssel `u` oder `i` fallen auf die RFC-9218-Standardwerte zurück
  (`urgency = 3_u8`, `incremental = false`).
- Einstellige Dringlichkeitswerte außerhalb von `0..=7` (`u=8`, `u=9`) geben
  `PriorityParseError.UrgencyOutOfRange(Int)` zurück.
- Der Parser implementiert die minimale RFC-9218-Teilmenge (`u=<Ziffer>`, `i`,
  `i=?1`, `i=?0` sowie durch Leerzeichen getrennte Kommas); unbekannte
  Dictionary-Schlüssel oder fehlerhafte Tokens liefern
  `PriorityParseError.Malformed`.
- Wefts `core.net.weft.h3_priority.PrioritySlot` (`extract(&req)` /
  `PrioritySlot.from_header_value(bytes)`) fällt auf `PrioritySlot.default()`
  zurück, sobald der Header fehlt oder `parse_header` fehlschlägt. Verwenden
  Sie `is_explicit()`, um zu prüfen, ob ein geparster Header genutzt wurde,
  `into_h3_priority()`, um `H3Priority` zu erhalten, und `before(&other)`, um
  Slots zu vergleichen.

Siehe [`priority_rfc9218`](#references).

## PRIORITY_UPDATE-Frame (§7) {#priorityupdate-frame-7}

Clients und Server können die Priorität eines laufenden Streams oder Pushs
jederzeit über einen Frame auf dem Steuer-Stream aktualisieren:

```
PRIORITY_UPDATE (request streams) — frame type 0xF0700
PRIORITY_UPDATE (push IDs)        — frame type 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id or push_id
    Priority Field Value (..)       ← Structured-Header bytes
}
```

Die Frame-Typen sind 4-Byte-QUIC-Ganzzahlen variabler Länge, die einen
Erweiterungs-Frame kennzeichnen, den Gegenstellen bei fehlender Unterstützung
ignorieren dürfen (RFC 9114 §7.2.8).

Typen und Konstanten in `core.net.h3.priority`:

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // rohe Priority-Feldwert-Bytes
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## Zusammenspiel mit SETTINGS {#settings-interaction}

RFC 9218 §5.1 definiert `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`, Wert `1`),
damit HTTP/2-Gegenstellen signalisieren können, dass der veraltete
RFC-7540-Stream-Abhängigkeitsbaum zugunsten von RFC 9218 deaktiviert ist.
HTTP/3 besitzt keinen RFC-7540-Stream-Abhängigkeitsbaum, weshalb
`core.net.h3.frame` keine eigene Konstante für `0x09` definiert; jeder von der
Gegenseite angekündigte Eintrag `0x09` wird in `H3Settings.extras`
durchgereicht.

## Scheduler-Integration {#scheduler-integration}

`core.net.h3.priority` ist ein Wire-Codec und Prioritätsmodell — es führt selbst
kein Send-Queue-Scheduling durch. Die Reihenfolge wird durch
`H3Priority.beats(&other)` ausgedrückt (und für Weft-Handler durch
`PrioritySlot.before(&other)` gekapselt):

```
1. Niedrigere Dringlichkeit sendet zuerst.
2. Innerhalb derselben Dringlichkeit sendet nicht-inkrementell vor inkrementell.
3. Gleichstände bei gleicher Dringlichkeit und gleichem Inkrementell-Flag überlässt das Modell dem Scheduler (z. B. Round-Robin).
```

`core.net.h3.server` und `core.net.h3.client` geben Antworten derzeit in
Abschlussreihenfolge aus und sortieren ausgehende Streams nicht automatisch
nach `H3Priority`; Scheduler und Weft-Schichten werten `H3Priority` /
`PrioritySlot` explizit aus.

## Referenzen {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
