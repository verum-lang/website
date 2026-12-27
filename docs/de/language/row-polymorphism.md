---
sidebar_position: 10
title: Zeilenpolymorphie
description: "Syntax offener Record-Typen, funktionale Record-Aktualisierungen und aktuelle Einschränkungen der Typprüfung."
locale: "de"
canonicalId: "language/row-polymorphism"
canonicalSha256: "09150d52da09b373"
slug: "/de/docs/language/row-polymorphism"
---

# Zeilenpolymorphie {#row-polymorphism}

> **Zusammenfassung.** Der offene **Record-Typ** `{ x: Int | r }` — „ein Record mit mindestens
> `x: Int`, wobei `r` für den Rest steht“ — ist Teil der Grammatik und
> wird in Typpositionen geparst. Der Typprüfer setzt Zeilenbeschränkungen derzeit
> **noch nicht** durch: Ein Record ohne `x` wird akzeptiert, wo einer erforderlich ist.
> Die Ausdrucksebene (anonyme Record-Literale, Pipe-Splat-Aktualisierungen und
> Lacks-Prädikate) ist nicht implementiert.

:::warning{title="Aktuelle Einschränkungen der Typprüfung"}
Jede Einschränkung in der folgenden Tabelle lässt sich direkt reproduzieren,
indem Sie `verum check` auf dem entsprechenden Ausschnitt dieser Seite ausführen.
Prüfen Sie die Statustabelle, bevor Sie sich für strukturelle Sicherheit auf
offene Record-Typen verlassen.
:::

## Schnellstart {#quick-start}

Nutzen Sie bereits heute eine schlanke Protokoll-Projektion, um jeden Record mit einem gemeinsamen Feld zu akzeptieren, während zeilenpolymorphe offene Records weiter reifen:

```verum
/// Protocol-based structural projection today alongside Verum's row-polymorphism roadmap.
type HasId is protocol {
    fn id(&self) -> Int;
};

type UserRow is { id: Int, name: Text };
type SessionRow is { id: Int, token: Text };

implement HasId for UserRow {
    fn id(&self) -> Int { self.id }
}

implement HasId for SessionRow {
    fn id(&self) -> Int { self.id }
}

fn read_id<R: HasId>(row: &R) -> Int {
    row.id()
}

fn main() {
    let u = UserRow { id: 101, name: "ada" };
    let s = SessionRow { id: 202, token: "tok" };
    assert_eq(read_id(&u), 101);
    assert_eq(read_id(&s), 202);
    print(f"row-polymorphism projection ok: user={read_id(&u)}, session={read_id(&s)}");
}
```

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

**Offene Record-Typen in einer Signatur.** `grammar/verum.ebnf` (`record_type`-Produktion) definiert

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

## Aktuelle Einschränkungen {#current-limitations}

**Der offene Record-Typ schränkt nichts ein.** Beide der folgenden Aufrufe werden akzeptiert:

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // akzeptiert — korrekt
dist(Only { z: 1.0 });            // EBENFALLS akzeptiert — noch nicht abgelehnt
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

**Die Pipe-Splat-Syntax ist keine Record-Aktualisierung.** `{ a: 5 | ..base }`
mit einem benannten Typ davor wird als *bitweises ODER* von `5` mit dem *Bereich*
`..base` geparst:

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

Verwenden Sie die oben gezeigte Komma-Schreibweise (`P { a: 5, ..base }`).

**Lacks-Prädikate führen zu einem Parse-Fehler.** `where r # y` steht nicht
in der Grammatik und nicht im Parser:

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

## Status {#status}

| Feature | Status | Verhalten |
|---|---|---|
| Offener Record-Typ wird geparst (`{ x: T \| r }`) | **Funktioniert** | in Typsignaturen akzeptiert |
| Offener Record-Typ wird *geprüft* | **Nicht implementiert** | ein Record ohne die benannten Felder wird akzeptiert |
| Record-Aktualisierung `P { a: 5, ..base }` | **Funktioniert** | kompiliert mit 0 Fehlern |
| Anonymes Record-Literal `{ a: 1 }` | **Nicht implementiert** | `E100` — als Block geparst |
| Pipe-Splat `{ a: 5 \| ..base }` | **Nicht implementiert** | als bitweises ODER mit einem Bereich geparst |
| Lacks-Prädikat `where r # y` | **Nicht implementiert** | `E032` Parse-Fehler |
| Zwei Zeilenvariablen `{ x: T \| r, s }` | **Nicht in der Grammatik** | nur eine Zeilenvariable |
| Zeilenbasierter Protokoll-Dispatch | **Nicht implementiert** | — |

## Siehe auch {#see-also}

- [Typen](./types.md) — Records und ihre geschlossene Form.
- [Generics](./generics.md) — Typparameter.
- [Grammatikreferenz — Typen](../reference/grammar-ebnf.md#2-7-types) — die
  formale `record_type`-Produktion, die hier maßgeblich ist.
