---
sidebar_position: 2
title: "Sintassi"
description: "La superficie lessicale e sintattica completa di Verum."
locale: "it"
canonicalId: "language/syntax"
canonicalSha256: "4a486258e0f74b73"
slug: "/it/docs/language/syntax"
---

# Sintassi {#syntax}

La sintassi concreta di Verum è definita dal
[riferimento grammaticale](/it/docs/reference/grammar-ebnf). Questa pagina offre un
percorso introduttivo leggibile, un livello al di sotto della grammatica EBNF e un livello
al di sopra delle pagine di riferimento per singola funzionalità.

Se provieni da Rust, TypeScript, Go o C++, inizia con
**[Modello mentale e Stele di Rosetta](/it/docs/getting-started/mental-model)**
per una mappa affiancata delle principali convenzioni superficiali:

- **Una sola forma per i tipi**: `type Name is ...;` definisce record, tipi somma, newtype, alias, raffinamenti e protocolli.
- **Punti ovunque**: `.` separa moduli, tipi, varianti ed elementi associati — Verum non usa mai `::`.
- **`@` per il tempo di compilazione, mai `!`**: attributi (`@derive(...)`), meta-funzioni (`@cfg(...)`) e macro (`@sql_query(...)`) usano `@`; le funzioni built-in (`print(...)`, `assert(...)`, `panic(...)`) sono chiamate ordinarie.
- **Blocchi orientati alle espressioni**: `if`, `match`, `loop` e `{ ... }` producono valori; un `;` finale scarta il valore del blocco riducendolo a `()`.

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## Tabella di riferimento rapido della sintassi {#syntax-quick-reference}

| Costrutto | Sintassi Verum | Nota |
|---|---|---|
| Record (struct) | `type Point is { x: Float, y: Float };` | Il punto e virgola termina le dichiarazioni `type` |
| Tipo somma (enum) | `type Result<T, E> is Ok(T) \| Err(E);` | Qualificato con `.` (`Result.Ok(v)`) |
| Protocollo (trait) | `type Show is protocol { fn show(&self) -> Text; };` | Implementato tramite `implement Show for T { ... }` |
| Newtype e raffinamento | `type Port is Int { 1 <= self && self <= 65535 };` | Verificato staticamente o tramite SMT |
| Importazione | `mount core.collections.{List, Map};` | Punti ovunque — mai `::` |
| Stringa di formato | `f"x={x}, y={y:.2}"` | Nessuna macro `format!` |
| Built-in e macro | `print("hi")`, `assert(ok)`, `@derive(Clone)` | `@` per il tempo di compilazione; mai `!` |
| Test di pattern | `val is Maybe.Some(x)` | Sostituisce `matches!` |

## Struttura lessicale {#lexical-structure}

### Parole chiave {#keywords}

Verum mantiene ridotto il proprio vocabolario riservato di base: solo **3 parole chiave principali**
sono riservate in modo incondizionato lungo l'intera grammatica:

```
let   fn   is
```

Inoltre, **altre 51 parole chiave** sono rifiutate in posizione di binding
(`let <name> = ...`, parametri di funzione e binding di pattern) —
comprendendo parole di controllo del flusso (`if`, `else`, `match`, `for`, `while`,
`loop`, `return`, `break`, `continue`), parole di dichiarazione e modificatori
(`type`, `mount`, `async`, `mut`, `ref`, `const`, `static`, `unsafe`,
`public`, `pub`, `private`, `where`, `move`, `with`, `checked`, `view`),
e letterali booleani (`true`, `false`).

Le restanti parole chiave sono **contestuali** — agiscono come parole chiave solo
dove la grammatica le attende e come ordinari identificatori altrove.
Ad esempio, `protocol` introduce un protocollo in
`type Show is protocol { ... };` ed è un ordinario nome di variabile in
`let protocol = "https";`.

Categorie di parole chiave (vedi **[Parole chiave](/it/docs/reference/keywords)** per
la suddivisione normativa completa delle 3 parole chiave riservate di base, delle 51
parole chiave rifiutate in posizione di binding e di tutte le parole chiave contestuali):

| Categoria            | Membri rappresentativi                                               |
|----------------------|----------------------------------------------------------------------|
| **Riservate di base**| `let`, `fn`, `is`                                                    |
| **Primarie**         | `type`, `where`, `using`                                             |
| **Controllo**        | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **Async ed errori**  | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throw`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Modificatori**     | `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `volatile`, `default` |
| **Visibilità**       | `public`, `pub`, `internal`, `protected`, `private`                  |
| **Moduli e contesti**| `module`, `mount`, `link`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `cog`, `as`, `provide`, `inject`, `layer`, `ffi` |
| **Contratti**        | `requires`, `ensures`, `invariant`, `decreases`, `result`, `some`    |
| **Dimostrazioni**    | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies`, `tactic` |
| **Tipi**             | `affine`, `linear`, `inductive`, `coinductive`, `stream`, `tensor`, `dyn`, `checked`, `view`, `with`, `unknown`, `typeof`, `Self`, `Type`, `Prop`, `Level`, `universe` |
| **Valori**           | `true`, `false`                                                      |

Verum non ha alcuna parola chiave o letterale `null`; l'assenza è
rappresentata da `Maybe.None`. L'enumerazione completa è normativa e si trova
in **[Parole chiave](/it/docs/reference/keywords)**.

### Identificatori {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

Gli identificatori sono sequenze di lettere Unicode, cifre e trattini bassi,
che iniziano con una lettera o un trattino basso. I nomi dei tipi e i costruttori
usano convenzionalmente `UpperCamelCase`; funzioni e variabili usano
`snake_case`; le costanti usano `SCREAMING_SNAKE_CASE`. Queste convenzioni
non sono imposte dal compilatore.

### Letterali numerici {#numeric-literals}

I letterali interi e in virgola mobile possono includere trattini bassi come separatori di cifre
e suffissi di tipo opzionali.

```verum
42             // Int (predefinito, con segno a 64 bit)
42i32          // Int32
42u64          // UInt64
1_000_000      // separatore con trattino basso
0xFF           // esadecimale
0o77           // ottale
0b1010         // binario
0xDEAD_BEEF    // esadecimale con separatore
0xFF_u8        // esadecimale con suffisso (il trattino basso separa le cifre esadecimali dal suffisso)

3.14           // Float (predefinito, Float64)
3.14f32        // Float32
2.7e-3         // notazione scientifica
1.5e10f64      // Float64 esplicito
```

I letterali interi decimali, binari e ottali accettano suffissi diretti
(`42u64`, `0b1010u8`) o suffissi separati da trattino basso (`42_u64`).
I letterali esadecimali richiedono un trattino basso prima del suffisso (`0xFF_u8`)
affinché le cifre esadecimali `a–f` risultino non ambigue.

Suffissi interi:

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

Suffissi in virgola mobile:

```
f32  f64
```

### Letterali stringa {#string-literals}

Quattro forme:

```verum
"hello"                           // stringa semplice, sequenze di escape elaborate
"""raw
multiline
no \n escapes"""                  // stringa grezza multiriga

b"bytes only, ASCII"              // stringa di byte — produce &[Byte]
f"interpolated {expr}"            // letterale di formato — produce Text
```

I letterali stringa di byte producono valori immutabili `&[Byte]`. La loro lunghezza
include gli eventuali byte zero incorporati. Una sequenza `\xNN` codifica un byte. Rendere
il binding mutabile consente di sostituire il riferimento preservando al contempo
la memoria di sola lettura del letterale.

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` è una **riscrittura sintattica a tempo di compilazione** che si trasforma in un
letterale stringa interpolato e condivide la stessa pipeline di abbassamento di
`f"…"`. Entrambe le forme producono un valore `Text`.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (lo specificatore viene rimosso)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

Forme di segnaposto supportate in `format`:

| Forma        | Significato                                        |
|--------------|----------------------------------------------------|
| `{}`         | inserimento posizionale anonimo                    |
| `{:spec}`    | anonimo con specificatore (specificatore scartato) |
| `{{` / `}}`  | parentesi graffa letterale `{` / `}` con escape    |

I segnaposto posizionali (`{0}`) e nominali (`{x}`) **non** sono supportati
dalla riscrittura `format(...)`. Usa direttamente `f"{x}"` per gli inserimenti nominali.

Regola di arità: il numero di segnaposto `{…}` deve eguagliare il numero di
argomenti forniti dopo `fmt`. Una discordanza lascia la chiamata invariata,
e il type checking segnala `undefined function: format`.

### Specificatori di formato in `f"…"` {#format-specifiers-in-f}

A differenza della riscrittura `format(...)` vista sopra — che scarta gli specificatori — un
**letterale f-string li interpreta e formatta**. Le seguenti forme vengono applicate al
valore interpolato:

| Specificatore     | Effetto                                   | Esempio → output          |
|-------------------|-------------------------------------------|---------------------------|
| `{:?}`            | Rappresentazione di debug                 | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}`   | Esadecimale, minuscolo / maiuscolo        | `f"{255:x}"` → `ff`       |
| `{:b}`            | Binario                                   | `f"{5:b}"` → `101`        |
| `{:o}`            | Ottale                                    | `f"{8:o}"` → `10`         |
| `{:N}`            | Larghezza minima `N`                      | `f"[{42:6}]"` → `[    42]` |
| `{:0N}`           | Larghezza con riempimento di zeri         | `f"{42:06}"` → `000042`   |
| `{:<N}` / `{:>N}` | Allineamento a sinistra / destra          | `f"[{42:<6}]"` → `[42    ]` |
| `{:^N}`           | Allineamento centrato                     | `f"[{42:^6}]"` → `[  42  ]` |
| `{:.N}`           | Precisione float (`N` cifre frazionarie)  | `f"{3.14159:.2}"` → `3.14` |
| `{:+}`            | Segno esplicito                           | `f"{42:+}"` → `+42`       |

I numeri si allineano a destra per impostazione predefinita; `<`, `>` e `^` sovrascrivono l'allineamento.
Precisione e larghezza si compongono (`f"{3.14159:8.2}"` → `    3.14`).

:::note{title="`{:e}` viene accettato e ignorato"}
`f"{31415.9:e}"` stampa `31415.9`, non `3.14159e4` — lo specificatore viene
analizzato e scartato anziché rifiutato, perciò un programma che richiede
la notazione scientifica riceve un output decimale semplice senza alcuna diagnostica.
I protocolli `LowerExp` e `UpperExp` esistono in `core/text/format.vr`
ma l'abbassamento degli specificatori di formato non effettua ancora il dispatch verso di essi.
:::

Le stringhe grezze multiriga (`"""..."""`) non elaborano sequenze di escape e
non interpolano. Le virgolette incorporate `"` e `""` non richiedono escape; una
sequenza di tre o più `"` consecutivi chiude il letterale, e ogni virgoletta in
eccesso oltre la sequenza di chiusura `"""` viene conservata come virgoletta
finale letterale:

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value" (4 virgolette finali -> 1 " letterale + """)
let r3 = """""double-quoted""""";            // ""double-quoted"" (5 virgolette finali -> 2 "" letterali + """)
```

Per stringhe multiriga con interpolazione, usa `f"""..."""` (con
inserimenti `{expr}` e segmenti letterali grezzi) oppure letterali etichettati multiriga
come `sql#"""..."""` (che supportano l'interpolazione `${expr}`).

### Letterali etichettati {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

I letterali etichettati portano un tag di dominio che assegna un tipo nominale
(`Json`, `SqlQuery`, `Regex`, `Uri`, `DateTime`, `IpAddr`, `ShellCommand`, …)
anziché un semplice `Text`. Nella pipeline CLI predefinita, `json#` e `sh#`
ricevono controlli strutturali al momento del parsing e `sh#` si abbassa
direttamente a `ShellCommand`; il parsing completo del contenuto a tempo di
compilazione tramite `LiteralRegistry` viene eseguito in `MacroExpansionPhase`
(`verum_compiler::api::compile_with_config`). Vedi
**[Letterali etichettati](/it/docs/language/tagged-literals)** per il
registro completo e gli attuali confini di validazione.

### Letterali carattere {#character-literals}

```verum
'a'          // semplice scalare Unicode
'\n'         // sequenza di escape
'\\'         // barra rovesciata
'\''         // apostrofo
'\x7F'       // byte esadecimale
'\u{1F600}'  // scalare Unicode per punto di codice esadecimale
```

I letterali singolo byte-carattere usano il prefisso `b` (`b'a'`, `b'\n'`,
`b'\x41'`) e hanno tipo `Byte`.

### Sequenze di escape {#escape-sequences}

| Escape        | Significato                 |
|---------------|-----------------------------|
| `\n`          | nuova riga                  |
| `\r`          | ritorno carrello            |
| `\t`          | tabulazione                 |
| `\0`          | byte nullo                  |
| `\a`          | segnale acustico            |
| `\b`          | backspace                   |
| `\f`          | avanzamento modulo          |
| `\v`          | tabulazione verticale       |
| `\\`          | barra rovesciata            |
| `\'`          | apostrofo                   |
| `\"`          | virgolette doppie           |
| `\xNN`        | byte esadecimale            |
| `\u{NN..NN}`  | punto di codice Unicode     |

Le sequenze di escape sono elaborate in `"..."` e `f"..."` ma **non** in `"""..."""`,
`f"""..."""` o nei letterali etichettati grezzi (`tag#"""..."""`).

### Letterali booleani {#boolean-literals}

```verum
true   false
```

### Letterali adattivi al contesto {#context-adaptive-literals}

I letterali colore esadecimali dispongono di una sintassi letterale autonoma dedicata:

```verum
#FF0000             // colore esadecimale (RGB — 6 cifre esadecimali)
#FF0000FF           // colore esadecimale (RGBA — 8 cifre esadecimali)
```

I letterali colore esadecimali accettano 6 (RGB) o 8 (RGBA) cifre esadecimali senza suffisso
di tipo. Altre forme con sigillo appartengono a contesti sintattici specifici
anziché essere letterali autonomi: `@name(...)` invoca una meta-funzione a tempo
di compilazione (i nomi sconosciuti generano `E0410`), e `$ident` / `${expr}`
sono splice di staging validi soltanto all'interno di corpi `quote { ... }` /
`meta` (`M401` al di fuori).

### Commenti {#comments}

```verum
// commento di riga
/* commento a blocco /* i commenti a blocco annidati sono supportati */ */
/// commento di documentazione — si associa all'elemento successivo
//! commento di documentazione interno — si associa all'elemento che lo racchiude
```

I commenti a blocco (`/* ... */`) **si annidano in modo pulito** a profondità arbitraria, così
puoi commentare regioni che contengono già commenti a blocco.

### Operatori {#operators}

Tabella completa delle precedenze e dell'overloading tramite protocolli in
**[Operatori](/it/docs/reference/operators)**. Le famiglie ad alto livello:

| Famiglia            | Operatori                                        |
|---------------------|--------------------------------------------------|
| Aritmetici          | `+` `-` `*` `/` `%` `**`                         |
| Confronto           | `==` `!=` `<` `>` `<=` `>=`                      |
| Logici              | `&&` `\|\|` `!`                                  |
| Bit a bit           | `&` `\|` `^` `<<` `>>` `~`                       |
| Assegnamento        | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| Intervallo          | `..` `..=`                                       |
| Pipe                | `\|>`                                            |
| Freccia             | `->` `=>`                                        |
| Specifica           | `implies` `<->`                                  |
| Opzionali           | `?.` `??` `?`                                    |
| Percorso / membro   | `.`                                              |

Verum usa `.` uniformemente per percorsi di modulo, elementi associati, costruttori di
variante, accesso ai campi e chiamate a metodo — mai `::`.

Operatori speciali con comportamento simile alle parole chiave:

- `is` — test di pattern e tipo (`value is Some(x)`, `x is Int`, `value is not None`).
- `as` — conversione di tipo / cast (`x as Int`, `x as &T`).
- `in` — test di appartenenza (`k in keys`) e iterazione su cicli/quantificatori.
- `.await` — attesa di un future (`fut.await`).

## Elementi di livello superiore {#top-level-items}

Un file (modulo) è una sequenza di elementi. Un **elemento** è uno qualsiasi tra:

```verum
mount core.io;                                           // importazione (modulo stdlib)
public type Color is Red | Green | Blue;                 // definizione di tipo
public const MAX: Int = 1024;                            // costante
public static mut LOG_LEVEL: Int = 0;                    // static mutabile
module net { /* modulo annidato */ }                     // sottomodulo
fn main() { /* … */ }                                    // funzione
implement Display for Color { /* … */ }                  // implementazione di protocollo
context Database { /* … */ }                             // definizione di contesto
layer AppLayer { provide Database = Pool.new(); }        // layer di contesto
type Serializable is protocol { /* … */ };               // protocollo (come kind di tipo)
extern "C" { fn c_fn(x: Int) -> Int; }                   // blocco FFI extern
ffi OpenSSL extends Crypto { /* … */ }                   // confine FFI
pattern Even(n: Int) -> Bool = n % 2 == 0;               // pattern attivo
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // meta-funzione
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // teorema
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // assioma di framework
@verify(formal) fn critical() { /* … */ }                // elemento con attributo
```

### Visibilità {#visibility}

`public` è il modificatore di visibilità canonico (anche `pub` è accettato come
abbreviazione equivalente). Il verificatore di accesso ai moduli distingue queste
forme quando una dichiarazione lo raggiunge:

- `public` — visibile a qualsiasi modulo.
- `public(cog)` — visibile all'interno dello stesso cog.
- `public(super)` — visibile solo al modulo padre immediato.
- `public(in path)` — visibile all'interno del modulo nominato e del suo sottoalbero.
- *(nessuno)* o `private` — privato al modulo di definizione.
- `internal` e `protected` — limitati al modulo di definizione dal
  verificatore attuale. `internal` non è un alias di `public(cog)`;
  `protected` non concede l'accesso ai tipi che implementano o ai sottomoduli.

Le importazioni dai sorgenti possono rifiutare le dichiarazioni con restrizioni prima che queste regole
vengano applicate, e alcuni percorsi di caricamento del progetto non preservano tali
restrizioni. Vedi **[Moduli → Visibilità](/it/docs/language/modules#visibility)**
per le limitazioni relative alle importazioni e all'accesso qualificato.

### Attributi sugli elementi {#attributes-on-items}

Gli elementi possono essere preceduti da uno o più attributi `@`:

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Vedi **[Attributi](/it/docs/language/attributes)** e
**[Registro degli attributi](/it/docs/reference/attribute-registry)**.

## Orientato alle espressioni {#expression-oriented}

Quasi tutto è un'espressione. `if`, `match`, `{}`, `loop` e i
costrutti di controllo del flusso producono tutti valori.

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

Un blocco `{ s1; s2; expr }` restituisce `expr`. Un `;` finale converte
`expr` in un'istruzione il cui valore è `()`.

```verum
fn two() -> Int { 1 + 1 }       // restituisce 2
fn unit() -> ()  { 1 + 1; }     // restituisce ()
```

### Espressioni divergenti {#divergent-expressions}

Le espressioni che non ritornano mai hanno tipo `!` (never). Il compilatore
considera irraggiungibile qualsiasi espressione successiva.

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`, `unreachable`, `unimplemented`, `todo`, `return`, `break`,
`continue` e `throw` sono divergenti.

## Istruzioni {#statements}

```verum
let x = 42;                        // binding
let (a, b) = pair;                 // binding con destrutturazione
let mut counter = 0;               // binding mutabile
let Some(user) = find(id) else {   // `let else` — diverge se il pattern fallisce
    return not_found();
};
counter += 1;                      // assegnamento
(a, b) = (b, a);                   // assegnamento con destrutturazione
defer cleanup();                   // eseguito sempre all'uscita dallo scope
errdefer log_error();              // eseguito solo in caso di uscita con errore
provide Clock = SystemClock.new(); // fornitura di contesto
foo();                             // istruzione espressione
```

Le istruzioni terminano con `;`, ad eccezione delle espressioni a blocco in posizione
di istruzione (`if`, `match`, `loop`, `{}`), che terminano automaticamente.

### Posizioni di pattern {#pattern-positions}

I pattern compaiono in:

- rami di `match`
- binding `let`
- parametri di funzione
- guardie `if let` / `while let`
- binding di cicli `for`
- `let else` (refutable)
- target di assegnamento con destrutturazione

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

Vedi **[Pattern](/it/docs/language/patterns)** per la grammatica completa.

## A capo e punti e virgola {#line-endings-and-semicolons}

I punti e virgola separano le istruzioni. L'ultima espressione in un blocco ne costituisce il
valore e **non** è seguita da `;`. Aggiungere un `;` la trasforma in una
istruzione che valuta a `()`.

```verum
fn two() -> Int { 1 + 1 }          // restituisce 2
fn unit() -> ()  { 1 + 1; }        // restituisce ()
```

Le interruzioni di riga non sono significative — un programma Verum è insensibile al fatto che
le istruzioni occupino una sola riga o più righe.

## Percorsi {#paths}

Un **percorso** è una sequenza di identificatori separati da punti che nomina un elemento:

| Percorso | Ruolo |
|----------|-------|
| `core.io.print` | Funzione della libreria standard |
| `core.collections.Map` | Tipo della libreria standard |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | Assioma di framework |
| `self.field` | Istanza corrente o modulo corrente |
| `super.function` | Elemento del modulo padre |
| `cog.types.User` | Elemento alla radice del cog corrente |

Radici:

- `core` — la radice della libreria standard inclusa in ogni installazione Verum
  (`core.io`, `core.collections`, `core.math`, `core.async`, `core.net`,
  `core.security`, …).
- `cog` — la radice del cog (pacchetto) corrente.
- `self` — il modulo corrente.
- `super` — il modulo padre.

## Generici e argomenti di tipo {#generics-and-type-arguments}

I parametri di tipo sono scritti tra parentesi angolari dopo il nome dell'elemento:

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

L'invocazione con tipi espliciti utilizza le stesse parentesi angolari — sia in
posizione di tipo sia come argomenti di tipo al sito di chiamata:

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum **non ha il turbofish in stile Rust**: `::<T>` non è sintassi Verum
valida nel [riferimento grammaticale](/it/docs/reference/grammar-ebnf). Il
parser disambigua `foo<T>(args)` da `foo < T` tramite solo lookahead.

## Clausole di contesto `using` {#using-context-clauses}

La clausola `using [...]` dichiara le dipendenze a runtime (contesti) e
appare canonicamente dopo il tipo di ritorno di una funzione o di un tipo funzione:

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

Un singolo contesto può omettere le parentesi quadre:

```verum
fn read(path: &Path) -> Text using FileSystem;
```

La sintassi completa supporta specifiche di contesto **negative**, **condizionali**, **trasformate**
e **con alias**:

```verum
fn pure_calc() using [!IO, !Random, !State<_>]       // negativo — non deve usarlo
fn maybe_track() using [Analytics if cfg.prod]       // condizionale
fn tx() using [Database.transactional()]             // trasformato
fn dual() using [Database as primary,                // con alias
                 Database as replica]
```

:::note{title="Grammatica di trasformazione dei contesti vs trasformatori distribuiti"}
La forma di contesto trasformata viene analizzata tramite
`transformed_context = context_path, context_transform, { ... }` con
`context_transform = '.', identifier, ['(', [transform_args], ')']` nella
grammatica. La posizione della trasformazione accetta qualsiasi identificatore; nomi come
`transactional()` e `scoped()` illustrano la forma grammaticale e
non sono trasformatori predefiniti distribuiti in `core/`.
:::

Vedi **[Sistema di contesti](/it/docs/language/context-system)** per i dettagli.

## Clausole where e contratti {#where-clauses-and-contracts}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

I vincoli della firma e le clausole contrattuali seguono quattro forme distinte:

- **`where T: Bound`** / **`where type U.Item: Bound`** — vincoli sui generici e
  sui tipi associati.
- **`where meta ...`** — invarianti a tempo di compilazione su meta-parametri
  generici.
- **`requires` / `ensures` / `decreases` nudi** — clausole contrattuali sulle
  firme di funzioni e teoremi. Sia espressioni separate da virgola
  (`requires a > 0, b > 0` / `ensures result >= a, result >= b`) sia
  clausole ripetute su righe separate vengono analizzate e ne viene fatta la congiunzione dei predicati.
  `decreases m, n` dichiara una misura lessicografica di terminazione.
- **`where ensures ...`** — forma abbreviata compatta per le postcondizioni
  (`where ensures result >= 0`, oppure unite da virgole
  `where ensures p1, ensures p2`), comoda nelle firme su una sola riga.
  Le precondizioni usano sempre `requires` nudo (`where requires` non è
  sintatticamente valido).

Qualsiasi clausola contrattuale può essere preceduta da `@ghost` per specifiche
solo di dimostrazione cancellate a runtime, e sono accettati anche i letterali contrattuali
`contract#"..."` / `contract#"""..."""`. Vedi
**[Verifica → Contratti](/it/docs/verification/contracts)** per la semantica
completa dei contratti.

## Annotazioni e raffinamenti {#annotations-and-refinements}

Tipi e funzioni possono portare raffinamenti (predicati che devono valere):

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Vedi **[Tipi di raffinamento](/it/docs/language/refinement-types)**.

## Assegnamenti {#assignments}

L'assegnamento con destrutturazione riutilizza la grammatica dei pattern. Vedi
**[Destrutturazione](/it/docs/language/destructuring)** per la matrice completa
delle forme.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## Cosa omette questa pagina {#what-this-page-omits}

Molte funzionalità hanno le proprie pagine dedicate. Questa pagina copre la
superficie **strutturale** — la forma della grammatica e le regole per i
terminali. Semantica e dettagli:

- Tipi: **[Tipi](/it/docs/language/types)**
- Funzioni: **[Funzioni](/it/docs/language/functions)**
- Pattern: **[Pattern](/it/docs/language/patterns)**
- Memoria: **[Modello di memoria](/it/docs/language/memory-model)** e **[Riferimenti](/it/docs/language/references)**
- Async: **[Async e concorrenza](/it/docs/language/async-concurrency)**
- Contesti: **[Sistema di contesti](/it/docs/language/context-system)**
- Dimostrazioni: **[Proof DSL](/it/docs/language/proof-dsl)**

## Vedi anche {#see-also}

- **[Modello mentale e Stele di Rosetta](/it/docs/getting-started/mental-model)** — mappa rapida della sintassi rispetto a Rust, TypeScript, Go e C++.
- **[Grammatica (EBNF)](/it/docs/reference/grammar-ebnf)** — grammatica normativa.
- **[Parole chiave](/it/docs/reference/keywords)** — elenco completo delle parole chiave.
- **[Operatori](/it/docs/reference/operators)** — tabella delle precedenze.
- **[Letterali etichettati](/it/docs/language/tagged-literals)** — registro dei tag.
