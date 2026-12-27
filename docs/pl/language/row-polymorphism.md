---
sidebar_position: 10
title: Polimorfizm wierszowy
description: "Składnia otwartych typów rekordowych, funkcyjne aktualizacje rekordów oraz obecne ograniczenia sprawdzania typów."
locale: "pl"
canonicalId: "language/row-polymorphism"
canonicalSha256: "09150d52da09b373"
slug: "/pl/docs/language/row-polymorphism"
---

# Polimorfizm wierszowy {#row-polymorphism}

> **Podsumowanie.** Otwarty **typ** rekordowy `{ x: Int | r }` — „rekord
> zawierający co najmniej `x: Int`, gdzie `r` oznacza resztę pól” — jest
> częścią gramatyki i parsuje się w pozycjach typów. Kontroler typów nie
> wymusza jednak jeszcze ograniczeń wierszowych: rekord bez pola `x` jest
> akceptowany tam, gdzie takie pole jest wymagane. Połowa dotycząca wyrażeń
> (anonimowe literały rekordów, aktualizacje ze splatem przez kreskę pionową
> oraz predykaty braku) nie jest zaimplementowana.

:::warning{title="Obecne ograniczenia sprawdzania typów"}
Każde ograniczenie z poniższej tabeli można odtworzyć bezpośrednio,
uruchamiając `verum check` na odpowiadającym mu fragmencie kodu na tej
stronie. Przed poleganiem na otwartych typach rekordowych w celu zapewnienia
bezpieczeństwa strukturalnego zapoznaj się z tabelą statusu.
:::

## Szybki start {#quick-start}

Użyj już dziś wąskiej projekcji protokołowej, aby akceptować dowolny rekord udostępniający wspólne pole, podczas gdy otwarte rekordy z polimorfizmem wierszowym dojrzewają:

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

## Idea {#the-idea}

Zamknięty typ rekordowy `{ x: Int, y: Int }` wymienia dokładnie dwa pola.
**Otwarty** typ rekordowy, `{ x: Int | r }`, ma oznaczać „co najmniej
`x: Int`; `r` przechwytuje wszystko inne, co się w nim znajduje”, dzięki
czemu jedna funkcja obsługuje każdy rekord posiadający pola, które ona
faktycznie odczytuje:

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

Taki jest projekt. Poniżej opisano obecny stan implementacji.

## Co parsuje się i działa {#what-parses-and-works}

**Otwarte typy rekordowe w sygnaturze.** Produkcja `record_type` w pliku
`grammar/verum.ebnf` ma postać

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

zatem zapis `{ x: Float, y: Float | r }` jest poprawny gramatycznie w każdej
pozycji typu, a parser buduje dla niego reprezentację
(`TypeKind::Record { fields, row_var }`). Funkcja zadeklarowana w ten sposób
kompiluje się, a przekazany do niej obiekt `Point` jest akceptowany.

Zauważ, że gramatyka dopuszcza **jedną** zmienną wierszową, a nie ich listę:
`{ x: Int | r, s }` nie należy do języka.

**Aktualizacja rekordu z zapisem z przecinkiem.** Funkcyjna aktualizacja
istnieje — `field_inits` kończy się opcjonalnym `'..' , expression`:

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // ok: b pochodzi z base
```

Wymaga to podania **nazwanego typu** na początku oraz **przecinka** przed
`..`.

## Obecne ograniczenia {#current-limitations}

**Otwarty typ rekordowy niczego nie ogranicza.** Oba poniższe wywołania są
akceptowane:

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // zaakceptowane — poprawnie
dist(Only { z: 1.0 });            // RÓWNIEŻ zaakceptowane — jeszcze nieodrzucane
```

Drugie wywołanie przekazuje rekord, który nie ma ani `x`, ani `y`. Typ
wierszowy jest obecnie samą składnią bez sprawdzania, więc dokumentuje
intencję zamiast ją wymuszać.

**Anonimowe literały rekordów nie istnieją.** Produkcja
`record_expr = path , '{' , field_inits , '}'` wymaga nazwanego typu, więc

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

nawiasy klamrowe są parsowane jako **blok**, a `a` jako wyrażenie.

**Składnia ze splatem przez kreskę pionową nie jest aktualizacją rekordu.**
Zapis `{ a: 5 | ..base }` z nazwanym typem na początku parsuje się jako
*bitowe LUB* wartości `5` z *zakresem* `..base`:

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

Zamiast tego używaj zapisu z przecinkiem (`P { a: 5, ..base }`), pokazanego
powyżej.

**Predykaty braku są błędem parsowania.** Konstrukcja `where r # y` nie
występuje w gramatyce ani w parserze:

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

## Status {#status}

| Cecha | Status | Zachowanie |
|---|---|---|
| Parsowanie otwartego typu rekordowego (`{ x: T \| r }`) | **Działa** | akceptowany w sygnaturach typów |
| *Sprawdzanie* otwartego typu rekordowego | **Niezaimplementowane** | rekord pozbawiony nazwanych pól jest akceptowany |
| Aktualizacja rekordu `P { a: 5, ..base }` | **Działa** | kompiluje się z 0 błędami |
| Anonimowy literał rekordu `{ a: 1 }` | **Niezaimplementowane** | `E100` — parsowany jako blok |
| Splat przez kreskę pionową `{ a: 5 \| ..base }` | **Niezaimplementowane** | parsuje się jako bitowe LUB z zakresem |
| Predykat braku `where r # y` | **Niezaimplementowane** | błąd parsowania `E032` |
| Dwie zmienne wierszowe `{ x: T \| r, s }` | **Poza gramatyką** | dozwolona tylko jedna zmienna wierszowa |
| Dyspozycja protokołów oparta na wierszach | **Niezaimplementowane** | — |

## Zobacz także {#see-also}

- [Typy](./types.md) — rekordy i ich forma zamknięta.
- [Typy generyczne](./generics.md) — parametry typów.
- [Referencja gramatyki — Typy](../reference/grammar-ebnf.md#2-7-types) —
  formalna produkcja `record_type`, która stanowi tu źródło autorytatywne.
