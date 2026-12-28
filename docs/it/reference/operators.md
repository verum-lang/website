---
sidebar_position: 3
title: Operatori
description: "Tabella completa degli operatori — precedenza, associatività, protocollo di overload."
locale: "it"
canonicalId: "reference/operators"
canonicalSha256: "aee6969a32f2a1a2"
slug: "/it/docs/reference/operators"
---

# Operatori {#operators}

Ogni operatore in Verum, suddiviso per categoria, con precedenza, associatività
e il protocollo da implementare in overload per modificarne il comportamento.

## Avvio rapido {#quick-start}

Metti alla prova la precedenza aritmetica, le maschere bit a bit, la
coalescenza nulla (`??`) e gli intervalli inclusivi (`..=`) in un unico
esempio eseguibile:

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## Tabella delle precedenze {#precedence-table}

Dal legame più **stretto** (valutato per primo) al più **largo**.

| Prec | Operatori                                                        | Associatività | Protocollo di overload    |
|-----:|------------------------------------------------------------------|---------------|---------------------------|
| 1    | `.field`, `.method()`, `?.`, `[idx]`, `()`, `?`, `.await`        | sinistra      | `Index`, `IndexMut`       |
| 2    | `-x`, `!x`, `~x`, `&x`, `&mut x`, `&checked x`, `&checked mut x`, `&unsafe x`, `&unsafe mut x`, `*x` | prefisso | `Neg`, `Not`, `Deref` |
| 3    | `as` (cast)                                                      | sinistra      | — (cast verificato dal compilatore) |
| 4    | `**` (esponente)                                                 | destra        | — (numerico integrato)    |
| 5    | `*`, `/`, `%`                                                    | sinistra      | `Mul`, `Div`, `Rem`       |
| 6    | `+`, `-`                                                         | sinistra      | `Add`, `Sub`              |
| 7    | `<<`, `>>`                                                       | sinistra      | `Shl`, `Shr`              |
| 8    | `&` (AND bit a bit)                                              | sinistra      | `BitAnd`                  |
| 9    | `^` (XOR bit a bit)                                              | sinistra      | `BitXor`                  |
| 10   | `\|` (OR bit a bit)                                              | sinistra      | `BitOr`                   |
| 11   | `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `is` / `is not`          | sinistra      | `Eq` / `PartialEq`, `Ord` / `PartialOrd` |
| 12   | `&&` (AND logico)                                                | sinistra      | cortocircuito             |
| 13   | `\|\|` (OR logico)                                               | sinistra      | cortocircuito             |
| 14   | `..`, `..=` (intervallo)                                         | sinistra      | —                         |
| 15   | `??` (coalescenza nulla), `->` / `implies`, `=>`, `<->` (implicazione / bicondizionale) | destra | —               |
| 16   | `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` | destra      | `AddAssign`, `SubAssign`, … |
| 17   | `\|>` (pipe)                                                     | sinistra      | —                         |

**Numero più basso = legame più stretto.** `a + b * c` viene analizzato come
`a + (b * c)` perché `*` (5) lega più strettamente di `+` (6).

**Gli intervalli legano più strettamente di `??` e dell'implicazione, mentre `??`
e gli operatori di implicazione condividono il livello 15**: `..` / `..=` è
associativo a sinistra al livello 14, mentre `??`, `->` / `implies`, `=>` e `<->`
condividono tutti il livello 15 associativo a destra (`a ?? b implies c` si
raggruppa come `a ?? (b implies c)`, `a ?? b ?? c` si raggruppa come
`a ?? (b ?? c)` e `P implies Q implies R` si raggruppa come
`P implies (Q implies R)`). La parola `iff` è accettata solo come relazione di
passo all'interno delle catene di dimostrazione `calc { ... }`, non come
operatore generico nelle espressioni.

**I tre operatori bit a bit occupano tre livelli distinti, non uno** — `&`
lega più strettamente di `^`, che lega più strettamente di `|`, come in C. Quindi `a | b & c` è
`a | (b & c)` e `diff | a ^ b` combina `a ^ b` con `diff`
anziché eseguire lo XOR su `diff | a`.

**Il confronto è un unico livello associativo a sinistra**, quindi `a == b < c`
si raggruppa come `(a == b) < c`. I confronti concatenati vengono analizzati sintatticamente e poi
rifiutati dal type checker (un `Bool` confrontato con un numero); scrivere
invece `a < b && b < c`. Anche `is` e `in` si trovano a questo livello.

**L'assegnamento prende l'intero lato destro**: `x = a ?? b` è
`x = (a ?? b)`. Solo la pipeline `|>` (livello 17) ha un legame più largo,
quindi `x = a |> f` si raggruppa come `(x = a) |> f` — usare le parentesi se
si intende passare il valore alla pipe: `x = (a |> f)`.

**Un operatore prefisso lega più strettamente di `as`**: `-a as Int` è
`(-a) as Int`, e `-2 ** 2` è `(-2) ** 2`.

## Operatori sottoponibili a overload {#overloadable-operators}

Implementare il protocollo elencato per rendere un operatore utilizzabile sul proprio tipo.

| Operatore      | Protocollo               | Firma del metodo                                      |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`, `~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| (analogamente per `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=`) |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

Per `T: Neg<Output = Int>`, `-value` restituisce un `Int` anche quando `value`
è un record di tipo `T`. Un vincolo `Neg` ereditato fornisce lo stesso tipo di
risultato. Un protocollo separato su `T` può dichiarare il proprio `Output`.

Gli operatori binari nominali importati (`==`, `!=`, `<`, `<=`, `>`, `>=`, `-` e
`Ord.cmp` — inclusi costruttori somma nudi e applicati come
`Device.CPU == Device.CPU`, `GPUBackend.Metal` e wrapper di varianti generici)
vengono risolti attraverso il proprietario nominale dichiarante canonico sia nel
Livello 0 sia nel Livello 1 AOT. Un tipo con lo stesso nome in un altro modulo non può
dirottare l'implementazione dell'operatore di un modulo fratello.

## Vincoli per tipi chiamabili {#closure-protocols}

Verum **non** definisce protocolli in stile Rust come `Fn` / `FnMut` / `FnOnce`.
Le funzioni di ordine superiore vincolano invece i tipi chiamabili direttamente
mediante la sintassi dei tipi funzione:

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

I tipi funzione si compongono inoltre con `async fn(...) -> ...`, le clausole di
contesto `using [...]` e i legami polimorfici di rango 2 (`fn<R>(...) -> ...`).

## Operatori non sottoponibili a overload {#non-overloadable-operators}

Questi operatori hanno semantica fissa:

| Operatore | Significato                                                     |
|-----------|-----------------------------------------------------------------|
| `&&`      | AND logico, a cortocircuito (il lato destro è saltato se il sinistro è falso). |
| `\|\|`    | OR logico, a cortocircuito.                                     |
| `**`      | Esponenziazione (operazione numerica integrata; associativa a destra). |
| `=`       | Assegnamento.                                                   |
| `..`      | Intervallo esclusivo.                                           |
| `..=`     | Intervallo inclusivo.                                           |
| `?`       | Propaga `Result.Err` / `Maybe.None`.                            |
| `.await`  | Sospensione di un future.                                       |
| `is`      | Test di pattern (`value is Pattern`, `x is Type`).              |
| `as`      | Conversione di tipo (`x as Int`, `&x as *mut T`).               |
| `\|>`     | Pipe — `a \|> f(args)` si desugara in `f(a, args)`.             |
| `??`      | Coalescenza nulla — `a ?? b` = `a.unwrap_or(b)`.                |
| `.`       | Accesso a campo / metodo.                                       |
| `?.`      | Concatenamento opzionale — `a?.b` = `a.and_then(\|x\| x.b)`.    |
| `..`      | Resto / aggiornamento di record (nei pattern e nelle espressioni record). |
| `@`       | Legame alias di pattern; `x @ Pattern` lega `x` *e* verifica.   |
| `->`      | Freccia di tipo funzione / tipo di ritorno.                     |
| `=>`      | Freccia di ramo `match` / closure / lambda.                     |

## Operatori di intervallo {#range-operators}

Entrambi gli operatori limitati costruiscono un `core.base.iterator.Range<T>`. Il valore
registra se l'iterazione include il limite superiore. Una funzione che accetta
`Range<Int>` può ricevere entrambe le forme.

| Espressione | Valori prodotti |
|-------------|-----------------|
| `1..4`      | 1, 2, 3         |
| `1..=4`     | 1, 2, 3, 4      |
| `2..2`      | Vuoto           |

Nell'indice di una slice è possibile omettere uno qualsiasi dei limiti. Per esempio, `&bytes[1..]`
prende in prestito il suffisso a partire dall'offset 1 e `&bytes[0..=1]` prende in prestito i
primi due byte. Iterare un intervallo richiede un'implementazione di iteratore per
il suo tipo di elemento.

## Operatori unari di riferimento {#unary-reference-operators}

```verum
&x              // gestito di Livello 0 (obiettivo CBGR < 15 ns)
&checked x      // verificato dal compilatore di Livello 1 (0 ns)
&unsafe x       // verificato dal programmatore di Livello 2 (0 ns), richiede blocco `unsafe`
&mut x          // riferimento mutabile
&checked mut x
&unsafe mut x
*x              // dereferenziazione — sicura per &T/&checked T; unsafe per &unsafe T e puntatori grezzi
```

Vedere [language/references](/it/docs/language/references).

## Assegnamento composto {#compound-assignment}

`a += b` è zucchero sintattico per `a = a + b`, ma il compilatore invoca il
protocollo `AddAssign` quando implementato, evitando una copia temporanea:

```verum
let mut total = 10;
total += 4;                     // si desugara in total.add_assign(4)

let mut label = "hello";
label += " world";              // Text implementa AddAssign<Text>
```

Ogni operatore binario aritmetico o bit a bit ha una controparte `*Assign`.

## L'operatore `is` {#the-is-operator}

```verum
if value is Maybe.Some(x)    { ... }                 // test di pattern, lega x
while result is Pending()    { poll(); }             // condizione di ciclo
if x is not None             { use(x); }             // negazione
```

`is` ha la stessa precedenza di `==`/`<`/`>` (livello 11). È un
**test** di pattern; i legami introdotti dal pattern hanno visibilità al di fuori
dell'espressione di test dove accessibili.

:::note{title="is non accetta guardie e il test di tipo è un pattern"}

**Una guardia dopo il pattern è un errore di parsing.** Non esiste `is P if cond`;
un test di pattern con guardia deve essere scritto come un `match` con un ramo dotato di guardia.

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**Il test di tipo è un PATTERN, non un'espressione.** `let flag = value is Int;`
viene rifiutato — "Pattern 'Int' is not a defined constant" — perché la grammatica
colloca `x is Type` tra i pattern. In posizione di pattern funziona:

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

Il test di tipo confronta il tipo a runtime del valore con il tipo dichiarato.
Non confronta un indice di stringa del nome del tipo con un tag di variante.

Vedere [language/patterns](/it/docs/language/patterns) e
[language/active-patterns](/it/docs/language/active-patterns).

:::

## L'operatore `as` {#the-as-operator}

`as` esegue una **conversione verificata dal compilatore** tra tipi primitivi,
numerici, caratteri, booleani, puntatori, riferimenti e oggetti-protocollo
compatibili:

```verum
let n: Int = 3.7 as Int;        // tronca verso zero a 3 (con avviso di troncamento)
let code: Int = 'A' as Int;     // valore scalare Unicode (65)
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as` **non** effettua il dispatch sui protocolli `From` / `Into` e non può
analizzare `Text` (scrivere `"42" as Int` è un errore di tipo). Per il parsing
del testo, usare `Text.parse_int()` oppure `FromStr.from_str` (ad esempio
`"42".parse_int()` oppure `Int.from_str(&"42")`). Per le conversioni tra tipi
definiti dall'utente, chiamare `From.from(...)`, `.into()`,
`TryFrom.try_from(...)` oppure `.try_into()`.

## Pipe `|>` e pipe di metodo `|> .method()` {#pipe-and-method-pipe-method}

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// equivalente a:
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

Per le funzioni ordinarie:

```verum
value |> transform(extra_arg)
// si desugara in:
transform(value, extra_arg)
```

La forma di pipe di metodo (`|> .method(args)`) è zucchero sintattico a livello di grammatica
per pipeline concatenabili; vedere
[language/syntax](/it/docs/language/syntax).

## Concatenamento opzionale `?.` {#optional-chaining}

*Equivalente a:*

| | |
|---|---|
| `user?.address?.city?.name` | restituisce `Maybe.None` se un passo qualsiasi è None |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

Ogni `?.method()` esegue il cortocircuito su `Maybe.None`; il tipo di risultato è
`Maybe<Final>`.

## Coalescenza nulla `??` {#null-coalesce}

```verum
let name = preferred ?? default ?? "anonymous";
// preferred e default sono Maybe<Text>; "anonymous" è il fallback finale
```

`a ?? b` restituisce `a.unwrap()` se `a.is_some()`, altrimenti `b`. Si concatena
con associatività a destra (`a ?? b ?? c` si raggruppa come `a ?? (b ?? c)`).

## Propagazione degli errori `?` {#error-propagation}

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // propaga IoError → Error
    let cfg  = parse(&text)?;                        // propaga ParseError → Error
    Result.Ok(cfg)
}
```

`?` è postfisso. Su `Result.Ok(v)` valuta a `v`; su
`Result.Err(e)` ritorna anticipatamente con `Result.Err(From.from(e))`,
che converte il tipo di errore interno tramite `From`.

Funziona anche su `Maybe`:

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // None si propaga
    Maybe.Some(*head * 2)
}
```

## Esempi di precedenza {#precedence-examples}

```verum
a + b * c == b * c + a          // analizzato come:  ((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // analizzato come:  let v = (x ?? y) |> .foo();
a && b || c                     // analizzato come:  ((a && b) || c)
match x is Some(v) && v > 0 { ... }   // analizzato come: match (x is Some(v) && v > 0)
-x.y                             // analizzato come:  -(x.y)
```

Per codice dall'aspetto ambiguo, usare le parentesi.

## Vedi anche {#see-also}

- **[Sintassi](/it/docs/language/syntax)** — come gli operatori si inseriscono nella
  grammatica.
- **[Protocolli](/it/docs/language/protocols)** — `Add`, `Ord`,
  `Display`, …
- **[Pattern](/it/docs/language/patterns)** — il test di pattern `is`.
- **[Gestione degli errori](/it/docs/language/error-handling)** — `?` nel
  contesto.
- **[Riferimenti](/it/docs/language/references)** — `&T` / `&checked T`
  / `&unsafe T`.
