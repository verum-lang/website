---
sidebar_position: 10
title: Polimorfismo di riga
description: "Sintassi dei tipi record aperti, aggiornamenti funzionali di record e attuali limitazioni del type checking."
locale: "it"
canonicalId: "language/row-polymorphism"
canonicalSha256: "09150d52da09b373"
slug: "/it/docs/language/row-polymorphism"
---

# Polimorfismo di riga {#row-polymorphism}

> **Riepilogo.** Il **tipo** record aperto `{ x: Int | r }` — «un record con
> almeno `x: Int`, dove `r` rappresenta il resto» — fa parte della
> grammatica e viene analizzato sintatticamente nelle posizioni di tipo.
> Il type checker non applica ancora **alcun** vincolo di riga: un record
> privo di `x` viene accettato dove ne è richiesto uno. La metà a livello di
> espressione (letterali di record anonimi, aggiornamenti con pipe-splat e
> predicati *lacks*) non è implementata.

:::warning{title="Limitazioni attuali del type checking"}
Ogni limitazione nella tabella seguente può essere riprodotta direttamente
eseguendo `verum check` sul frammento corrispondente in questa pagina. Leggi
la tabella di stato prima di fare affidamento sui tipi record aperti per la
sicurezza strutturale.
:::

## Avvio rapido {#quick-start}

Usa subito una proiezione di protocollo mirata per accettare qualsiasi record che espone un campo condiviso mentre i record aperti con polimorfismo di riga maturano:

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

## L'idea {#the-idea}

Un tipo record chiuso `{ x: Int, y: Int }` nomina esattamente due campi. Un
tipo **aperto**, `{ x: Int | r }`, è pensato per esprimere «almeno `x: Int`;
`r` cattura qualsiasi altra cosa sia presente», così che una sola funzione
possa servire ogni record che possiede i campi che essa legge effettivamente:

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

Questo è il progetto. Ciò che segue mostra a che punto è l'implementazione.

## Cosa viene analizzato e funziona {#what-parses-and-works}

**Tipi record aperti in una firma.** `grammar/verum.ebnf` (produzione `record_type`) stabilisce

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

quindi `{ x: Float, y: Float | r }` è grammaticalmente valido in qualsiasi
posizione di tipo e il parser lo costruisce (`TypeKind::Record { fields, row_var }`).
Una funzione dichiarata in questo modo compila e un `Point` passato ad essa
viene accettato.

Nota che la grammatica ammette **una** variabile di riga, non un elenco:
`{ x: Int | r, s }` non appartiene al linguaggio.

**Aggiornamento di record, con la forma con virgola.** Esiste un aggiornamento
funzionale — `field_inits` termina con un elemento opzionale `'..' , expression`:

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // ok: b proviene da base
```

Richiede il **tipo con nome** davanti e una **virgola** prima di `..`.

## Limitazioni attuali {#current-limitations}

**Il tipo record aperto non vincola nulla.** Entrambe queste chiamate sono accettate:

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // accettato — corretto
dist(Only { z: 1.0 });            // ANCORA accettato — non ancora rifiutato
```

La seconda chiamata passa un record che non ha né `x` né `y`. Il tipo di riga
è attualmente sintassi senza controllo, quindi documenta l'intento invece di
imporlo.

**I letterali di record anonimi non esistono.** `record_expr = path , '{' ,
field_inits , '}'` richiede un tipo con nome, quindi

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

le parentesi graffe vengono analizzate come un **blocco** e `a` come un'espressione.

**La sintassi pipe-splat non è un aggiornamento di record.** Scrivere
`{ a: 5 | ..base }` con un tipo con nome davanti viene analizzato come un
*OR bit a bit* di `5` con l'*intervallo* `..base`:

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

Usa la forma con virgola (`P { a: 5, ..base }`) mostrata sopra.

**I predicati *lacks* generano un errore di parsing.** `where r # y` non è
presente nella grammatica né nel parser:

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

## Stato {#status}

| Funzionalità | Stato | Comportamento |
|---|---|---|
| Parsing del tipo record aperto (`{ x: T \| r }`) | **Funziona** | accettato nelle firme di tipo |
| *Controllo* del tipo record aperto | **Non implementato** | un record privo dei campi nominati viene accettato |
| Aggiornamento di record `P { a: 5, ..base }` | **Funziona** | compila con 0 errori |
| Letterale di record anonimo `{ a: 1 }` | **Non implementato** | `E100` — analizzato come blocco |
| Pipe-splat `{ a: 5 \| ..base }` | **Non implementato** | analizzato come OR bit a bit con un intervallo |
| Predicato *lacks* `where r # y` | **Non implementato** | errore di parsing `E032` |
| Due variabili di riga `{ x: T \| r, s }` | **Non nella grammatica** | una sola variabile di riga |
| Dispatch di protocolli basato su righe | **Non implementato** | — |

## Vedi anche {#see-also}

- [Tipi](./types.md) — i record e la loro forma chiusa.
- [Generics](./generics.md) — parametri di tipo.
- [Riferimento grammaticale — Tipi](../reference/grammar-ebnf.md#2-7-types) —
  la produzione formale `record_type`, che è l'autorità di riferimento qui.
