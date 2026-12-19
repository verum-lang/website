---
sidebar_position: 1
title: meta
description: "Programmierung zur Kompilierzeit — Token, AST, Reflektion, Quote, Capability-Kontexte."
status: partial
locale: "de"
canonicalId: "stdlib/meta"
canonicalSha256: "e5c1cce121c30c1b"
slug: "/de/docs/stdlib/meta"
---

## Ein Konfigurationsprädikat lesen {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` akzeptiert ein `cfg`-Attribut
mit einem Argument. Ein positionaler Bezeichner stellt ein Flag dar. Eine benannte Zeichenkette
stellt einen Schlüssel und seinen Wert dar. Für `@cfg(target_os = "linux")` liefert der Aufruf von
`as_key_value()` auf dem geparsten Prädikat `Maybe.Some` mit dem Paar
`("target_os", "linux")`. Die Felder bleiben privat. Flags und
zusammengesetzte Prädikate liefern bei diesem Zugriff `Maybe.None` zurück.

Verwenden Sie beim Konstruieren von Metadaten `AttributeArg.named` mit einem
`MetaAttributeValue.string` für eine benannte Bedingung. Ein benannter Bezeichner
kann nicht für eine Zeichenkette einspringen. Ein fehlerhaftes Kindelement macht den gesamten
`all`-, `any`- oder `not`-Ausdruck ungültig. Der Metadaten-Leser akzeptiert entlang jedes Pfads
höchstens 128 Prädikatknoten, einschließlich der Wurzel.

## Siehe auch {#see-also}

- **[Sprache → Metaprogrammierung](/de/docs/language/meta/overview)** — Benutzerschnittstelle.
- **[Sprache → Attribute](/de/docs/language/attributes)** — die `@`-Formen, die dieses Modul unterstützt.
- **[proof](/de/docs/stdlib/proof)** — Beweisreflektion nutzt `TypeInfo` / `FunctionInfo`.
- **[Referenz → Taktiken](/de/docs/reference/tactics)** — Namen der registrierten Taktiken, zu denen `Custom` aufgelöst wird.
