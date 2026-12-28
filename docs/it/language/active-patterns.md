---
sidebar_position: 33
title: Pattern attivi
description: Pattern definiti dall'utente in stile F# — totali, parziali e parametrizzati.
locale: "it"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/it/docs/language/active-patterns"
---

# Pattern attivi {#active-patterns}

Un **pattern attivo** (*active pattern*) è un ramo di match definito
dall'utente. Ha l'aspetto e il comportamento di un pattern costruttore, ma
la logica di corrispondenza è un normale corpo di funzione — il che
significa che il matcher può calcolare, analizzare o ispezionare l'input
prima di decidere se (e come) corrisponde.

Questa pagina documenta:

- Come **dichiarare** un pattern attivo (`pattern …`).
- Come **usarne** uno nei rami `match`.
- La differenza tra pattern **totali** e **parziali**.
- I combinatori di pattern (`&`, `|`).

## Avvio rapido {#quick-start}

Esegui subito un classificatore totale basato su tipi somma per modellare viste di pattern personalizzate in Verum eseguibile:

```verum
/// Executable classifier helper pairing `match` with custom parity decomposition.
type Parity is Even(Int) | Odd(Int);

fn classify_parity(n: Int) -> Parity {
    if n % 2 == 0 { Parity.Even(n / 2) } else { Parity.Odd(n) }
}

fn main() {
    let half = match classify_parity(14) {
        Parity.Even(k) => k,
        Parity.Odd(_) => -1,
    };
    assert_eq(half, 7);
    print(f"active-patterns parity split: 14 = 2 * {half}");
}
```

## Un primo esempio {#a-first-example}

Il pattern idiomatico in stile F# per i «numeri pari»:

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;

fn describe(n: Int) -> Text {
    match n {
        0 => "zero",
        Even() => f"{n} is even",
        _ => f"{n} is odd",
    }
}
```

La dichiarazione `pattern Even(n: Int) -> Bool = n % 2 == 0;` si legge:
*«`Even` è un pattern che accetta un `Int` e corrisponde quando `n % 2 == 0`».*

Nel ramo di match, `Even()` non contiene argomenti tra parentesi perché
`n` è il soggetto stesso del match. Le parentesi vuote segnalano che si
tratta di un pattern **totale** — raggiunge sempre una decisione sì/no e
non estrae sottovalori.

## Grammatica di dichiarazione {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* parametri per il pattern *)
pattern_params      = [ param , { ',' , param } ] ;  (* soggetto/i del match *)
```

Il **tipo di risultato** del pattern ne determina la categoria:

| Tipo di risultato | Categoria | Significato                                        |
|-------------------|-----------|----------------------------------------------------|
| `Bool`            | Totale   | Il soggetto corrisponde? Nessuna estrazione.       |
| `Maybe<T>`        | Parziale | Se il soggetto corrisponde, estrae un `T`.         |

## Pattern totali {#total-patterns}

Restituiscono `Bool`. Usali per verificare una condizione come pattern:

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

Combinati con l'AND tra pattern `&`, si compongono:

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

`&` corrisponde quando **entrambi** i pattern corrispondono. A differenza
di `|` (pattern OR), `&` non introduce alcuna diramazione; fa passare lo
stesso soggetto attraverso due condizioni.

## Pattern parametrizzati {#parameterised-patterns}

Un pattern può accettare **parametri del pattern** — valori forniti nel
punto del match — oltre al soggetto del match. La grammatica utilizza due
gruppi tra parentesi:

```verum
//                     parametri del pattern   soggetto del match
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

Il **primo** gruppo tra parentesi contiene i parametri del pattern; il
**secondo** è il soggetto del match. I pattern totali parametrizzati
usano sempre le doppie parentesi nei rami di match: `InRange(0, 100)()`.

:::caution{title="I parametri del pattern sono analizzati dal parser ma non ancora collegati al type checking"}

Il parser accetta la sintassi parametrizzata a due gruppi (`pattern Name(p: T)(subject: U)`),
ma attualmente scarta il primo gruppo di parametri durante la costruzione di `PatternDecl`,
e `verum_types` registra soltanto i parametri del soggetto del match. Finché il binding
dei parametri non sarà collegato attraverso la verifica dei tipi e il lowering, utilizza
pattern attivi totali/parziali senza parametri oppure guardie `if` in `match` per predicati
parametrizzati per valore.

:::

## Pattern parziali {#partial-patterns}

Un pattern che restituisce `Maybe<T>` è **parziale**: in caso di
corrispondenza, produce un `T` che il ramo di match può associare a un
nome:

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

Le seconde parentesi `(n)` contengono un **pattern di binding** — un
normale pattern che associa qualsiasi valore estratto dal pattern parziale.

I pattern parziali parametrizzati funzionano allo stesso modo:

```verum
mount core.text.regex.Regex;

pattern RegexMatch(re: Text)(s: &Text) -> Maybe<List<Text>> =
    match Regex.new(re) {
        Result.Ok(compiled) => compiled.captures(s.clone()),
        Result.Err(_) => Maybe.None,
    };

fn describe(email: &Text) {
    match email {
        RegexMatch("^([^@]+)@([^@]+)$")(groups) =>
            print(f"user = {groups[1]}, domain = {groups[2]}"),
        _ => print("invalid email"),
    }
}
```

Oppure nella forma essenziale senza parametri:

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## Uso dei pattern in posizioni annidate {#using-patterns-in-nested-positions}

I pattern attivi compaiono **ovunque possa comparire un pattern** — non
solo al livello più esterno di `match`:

```verum
let [Positive() & Even() & first, ..] = numbers
    else { fallback() };

for (InRange(0, 255)() & byte, offset) in stream.enumerate() {
    write_at(offset, byte);
}

if let ParseInt()(n) = text.trim() && n > 100 {
    print(f"big number: {n}");
}
```

Si compongono con destrutturazione, `let else`, catene if-let e pattern
di stream.

## Interazione con le guardie {#interaction-with-guards}

I pattern attivi sostituiscono gran parte degli usi delle guardie `if` nei
rami di match. Le due forme sono intercambiabili ma esprimono intenzioni
diverse:

```verum
// Forma con guardia: la condizione è ad hoc, locale a questo ramo.
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// Forma con active pattern: la condizione ha un nome, è riutilizzabile e componibile.
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

Preferisci i pattern attivi quando la condizione è riutilizzabile o appare
in più punti; preferisci le guardie per controlli occasionali.

## Visibilità {#visibility}

Un `public pattern` viene esportato come qualsiasi altro elemento di primo
livello. I pattern privati sono locali al modulo. I pattern attivi sono
sempre dichiarazioni di primo livello — i blocchi `implement` ammettono
funzioni, tipi associati, costanti e clausole di prova, non elementi
`pattern` — quindi un pattern legato a un tipo generico dichiara i propri
parametri di tipo:

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## Pattern generici {#generic-patterns}

I pattern possono essere generici rispetto al tipo del loro soggetto:

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

I parametri di tipo si dichiarano con la normale sintassi generica
(parentesi angolari).

## Esaustività {#exhaustiveness}

I pattern attivi sono **opachi** per il verificatore di esaustività — il
compilatore non può, in generale, dimostrare che un insieme di pattern
attivi copra tutti i casi. **Devi** includere un ramo di ripiego `_ =>`
quando i pattern attivi sono le uniche alternative:

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // richiesto anche se Even e Odd coprono logicamente Int
}
```

Il corpo `unreachable()` viene eliminato in fase di ottimizzazione se il
risolutore riesce a dimostrare che i rami sono completi all'interno di una
funzione `@verify(formal)` — vedi
[DSL delle prove](/it/docs/language/proof-dsl).

## Tabella riassuntiva delle dichiarazioni {#declaration-cheatsheet}

| Forma                                | Dichiarazione                                                             | Uso nel punto di match   |
|--------------------------------------|---------------------------------------------------------------------------|--------------------------|
| Totale, senza parametri              | `pattern Even(n: Int) -> Bool = n % 2 == 0;`                              | `Even()`                 |
| Totale, con parametri                | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()`      |
| Parziale, senza parametri            | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();`             | `Parse()(n)`             |
| Parziale, con parametri              | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)`     |
| Parziale generico                    | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();`                | `First()(h)`             |

## Grammatica {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* totale, senza parametri *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* parziale, senza parametri *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* con parametri *)
```

## Vedi anche {#see-also}

- **[Pattern](/it/docs/language/patterns)** — la grammatica completa dei pattern.
- **[Destrutturazione](/it/docs/language/destructuring)** — forme di pattern nei binding.
- **[Letterali taggati](/it/docs/language/tagged-literals)** — `rx#"..."`, l'input
  naturale per `RegexMatch`.
