---
sidebar_position: 10
title: Zeilenpolymorphie
description: "Offene Record-Typen werden heute geparst; was sie prüfen und was noch nicht implementiert ist."
locale: "de"
canonicalId: "language/row-polymorphism"
canonicalSha256: "d0fee0e172cf0d72"
slug: "/de/docs/language/row-polymorphism"
---

# Zeilenpolymorphie {#row-polymorphism}

> **TL;DR.** Der **Typ** `{ x: Int | r }` — „ein Record mit mindestens
> `x: Int`, wobei `r` für den Rest steht“ — ist Teil der Grammatik und
> wird heute geparst. Er schränkt derzeit jedoch **noch nichts** ein: Ein Record ohne
> `x` wird akzeptiert, wo einer erforderlich ist. Die Ausdrucksebene des
> Entwurfs (anonyme Record-Literale, der Pipe-Splat, Lacks-Prädikate) ist
> überhaupt noch nicht implementiert.

:::warning{title="Status — gemessen, nicht geplant"}
Jede Zeile in der Tabelle am Ende dieser Seite wurde mit
`verum check` gemessen, wobei sich jede Probe von ihrer Kontrolle in einem einzigen
Wert unterschied. Drei Dinge, die diese Seite zuvor als **Stable** bezeichnete, funktionieren nicht.
Lesen Sie die Tabelle, bevor Sie auf diesem Feature aufbauen.
:::

## Die Idee {#the-idea}

Ein geschlossener Record-Typ `{ x: Int, y: Int }` benennt genau zwei Felder. Ein
**offener**, `{ x: Int | r }`, soll ausdrücken: „mindestens `x: Int`; `r`
erfasst alles, was sonst noch vorhanden ist“, sodass eine Funktion jeden Record
bedient, der die Felder trägt, die sie tatsächlich liest:

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

Das ist der Entwurf. Im Folgenden sehen Sie den aktuellen Stand der Implementierung.

## Was geparst wird und funktioniert {#what-parses-and-works}

**Offene Record-Typen in einer Signatur.** `grammar/verum.ebnf:1403` definiert

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

Somit ist `{ x: Float, y: Float | r }` in jeder Typposition grammatikalisch gültig, und
der Parser erzeugt ihn (`TypeKind::Record { fields, row_var }`). Eine so
deklarierte Funktion kompiliert, und ein an sie übergebener `Point` wird akzeptiert.

Beachten Sie, dass die Grammatik **eine** Zeilenvariable zulässt, keine Liste: `{ x: Int | r, s }`
ist nicht Teil der Sprache.

**Record-Aktualisierung in der Komma-Schreibweise.** Eine funktionale Aktualisierung existiert —
`field_inits` endet mit einem optionalen `'..' , expression`:

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // ok: b stammt aus base
```

Sie erfordert den **benannten Typ** davor und ein **Komma** vor `..`.

## Was noch nicht funktioniert {#what-does-not-work-yet}

**Der offene Record-Typ schränkt nichts ein.** Beide der folgenden Aufrufe werden akzeptiert:

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // akzeptiert — korrekt
dist(Only { z: 1.0 });            // EBENFALLS akzeptiert — sollte abgelehnt werden
```

Der zweite Aufruf übergibt einen Record, der weder `x` noch `y` besitzt. Der Zeilentyp
ist derzeit Syntax ohne Prüfung, dokumentiert also eher die Absicht, als sie
durchzusetzen.

**Anonyme Record-Literale existieren nicht.** `record_expr = path , '{' ,
field_inits , '}'` erfordert einen benannten Typ, sodass bei

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

die geschweiften Klammern als **Block** und `a` als Ausdruck geparst werden.

**Der Pipe-Splat ist nicht die Aktualisierungssyntax — und bedeutet stillschweigend
etwas anderes.** Diese Seite zeigte früher `{ c: 3 | ..base }`. Mit einem benannten
Typ davor wird dies zwar geparst, jedoch als *bitweises ODER* von `3` mit dem *Bereich*
`..base`:

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

Verwenden Sie stattdessen die Komma-Schreibweise oben.

**Lacks-Prädikate führen zu einem Parse-Fehler.** `where r # y` — die Einschränkung,
die diese Seite als durch die Typinferenz durchgereicht beschrieb — steht nicht in der Grammatik
und nicht im Parser:

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

Folglich ist die Fehlermeldung, die diese Seite zitierte (``row `r` must lack field
`x` ``), keine, die der Compiler erzeugen kann.

## Status {#status}

| Feature | Status | Gemessen |
|---|---|---|
| Offener Record-Typ wird geparst (`{ x: T \| r }`) | **Funktioniert** | in einer Signatur akzeptiert |
| Offener Record-Typ wird *geprüft* | **Nicht implementiert** | ein Record ohne die benannten Felder wird akzeptiert |
| Record-Aktualisierung `P { a: 5, ..base }` | **Funktioniert** | 0 Fehler |
| Anonymes Record-Literal `{ a: 1 }` | **Nicht implementiert** | E100 — als Block geparst |
| Pipe-Splat `{ a: 5 \| ..base }` | **Nicht implementiert** | als bitweises ODER mit einem Bereich geparst |
| Lacks-Prädikat `where r # y` | **Nicht implementiert** | E032 Parse-Fehler |
| Zwei Zeilenvariablen `{ x: T \| r, s }` | **Nicht in der Grammatik** | nur eine Zeilenvariable |
| Zeilenbasierter Protokoll-Dispatch | **Nicht implementiert** | — |

## Siehe auch {#see-also}

- [Typen](./types.md) — Records und ihre geschlossene Form.
- [Generics](./generics.md) — Typparameter.
- [Grammatikreferenz — Typen](../reference/grammar-ebnf.md#2-7-types) — die
  formale `record_type`-Produktion, die hier maßgeblich ist.
