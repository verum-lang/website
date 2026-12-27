---
sidebar_position: 2
title: Parole chiave
description: "Riferimento completo su tre livelli delle parole chiave riservate, non associabili e contestuali di Verum."
locale: "it"
canonicalId: "reference/keywords"
canonicalSha256: "d34372ffb1a2f2de"
slug: "/it/docs/reference/keywords"
---

# Parole chiave {#keywords}

Verum mantiene compatta la propria grammatica di base lasciando ampio respiro
agli identificatori d'uso quotidiano. Capire quali parole possono essere usate
come nomi di variabili si riduce a **tre livelli**:

1. **Parole chiave riservate fondamentali (3)** — `let`, `fn`, `is`. Riservate
   ovunque.
2. **Rifiutate in posizione di binding (51 aggiuntive; 54 non associabili in
   totale)** — token che non possono essere associati come semplici variabili
   in `let <name> = ...`, nei parametri di funzione o nei binding di pattern
   (altre `45` parole chiave `E071` più `mut`, `ref`, `true`, `false`, `self`,
   `Self`).
3. **Parole chiave contestuali** — parole che assumono un significato speciale
   solo in specifici slot grammaticali e restano identificatori validi
   altrove.

```verum
// Livello 1 e Livello 2 — rifiutate in posizione di binding
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// Livello 3 — parole chiave contestuali utilizzabili come variabili ordinarie
let protocol = 6;        // valido
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="Corrispondenza su token interi"}
Le parole chiave vengono riconosciute come token interi. Qualsiasi identificatore
più lungo che inizi con una parola chiave — come `fn_pointer`, `is_valid`,
`view_id` o `match_count` — è un identificatore ordinario ovunque.
:::

---

## Avvio rapido {#quick-start}

Osserva le tre parole chiave riservate fondamentali di Verum (`let`, `fn`, `is`)
insieme al pattern matching su tipi somma e agli identificatori contestuali
(`status`, `ready`):

```verum
type Status is Ready | Busy(Int);

fn describe(s: &Status) -> Text {
    match s {
        Status.Ready => "ready",
        Status.Busy(n) => f"busy:{n}",
    }
}

fn main() {
    // Only let, fn, and is are core vocabulary; contextual names remain usable
    let status = Status.Busy(3);
    let ready = status is Status.Ready;
    assert(!ready);
    assert_eq(describe(&status), "busy:3");
    print(f"keywords ok: {describe(&status)}");
}
```

## Livello 1 — Parole chiave riservate fondamentali (3) {#tier-1-core-reserved-keywords-3}

Questi tre token costituiscono l'ossatura strutturale della sintassi di Verum e
non possono **mai** apparire come identificatori in alcuna posizione:

| Parola chiave | Ruolo |
|---|---|
| `let` | Binding di variabili e pattern (`let x = ...;`). |
| `fn` | Definizione di funzioni e generatori (`fn foo() { ... }`, `fn* gen() { ... }`). |
| `is` | Separatore unificato delle definizioni di tipo (`type T is ...;`) e operatore di test di pattern (`x is Some(v)`). |

```verum
let fn_pointer = compute;   // valido — corrispondenza solo su token interi
let is_ready = true;        // valido
```

---

## Livello 2 — Rifiutate in posizione di binding (51 aggiuntive; 54 non associabili in totale) {#tier-2-refused-in-binding-position-51-additional-54-total-unbindable}

Oltre a `let`, `fn` e `is`, il parser attivo
(`crates/verum_fast_parser/src/pattern.rs`) rifiuta **51 token aggiuntivi**
in posizione di binding di variabile (`let <name> = ...`, parametri di funzione
e binding di pattern destrutturati), per un totale di **54 identificatori non
associabili**.

### 45 parole chiave `E071` aggiuntive {#45-additional-e071-keywords}

Il tentativo di associare una qualsiasi delle seguenti 45 parole (o delle 3
parole chiave di Livello 1 sopra — **48 parole `E071` in totale**) fallisce con
`error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here`:

| Categoria | Parole chiave |
|---|---|
| **Flusso di controllo (9)** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Binding, cast e pattern (6)** | `as`, `in`, `move`, `checked`, `view`, `with` |
| **Dichiarazioni e visibilità (8)** | `type`, `where`, `mount`, `const`, `static`, `pub`, `public`, `private` |
| **Asincronia, errori e cleanup (7)** | `async`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally` |
| **Sicurezza, FFI e injection (4)** | `unsafe`, `ffi`, `extern`, `inject` |
| **Tipi, linearità e ricorsione (8)** | `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `unknown`, `typeof` |
| **Verifica e staging (3)** | `decreases`, `quote`, `lift` |

:::warning{title="Parole inglesi comuni che attivano E071"}
Fai attenzione ai sostantivi e aggettivi inglesi brevi nella tabella precedente
quando scegli nomi di variabili o binding di ciclo: `view`, `checked`, `match`,
`in`, `as`, `async`, `move`, `type`, `where`, `with`, `try`, `mount`, `lift`,
`quote`, `linear`, `unknown` e tutte le parole chiave del flusso di controllo
(`if`, `else`, `for`, `while`, `loop`, `break`, `continue`, `return`) falliscono
con `E071` in posizione di binding. Rinominali con un sostantivo descrittivo o
un suffisso (ad esempio `view_slice`, `is_checked`, `entry`, `kind`).
:::

### 6 token speciali per binding, letterali e ricevitore {#6-special-binding-literal-and-receiver-tokens}

Altri sei token del lexer non possono essere associati come semplici variabili
perché possiedono significati dedicati per pattern, letterali o ricevitore:

| Token | Perché non può associare una variabile semplice |
|---|---|
| `mut` | Modificatore di binding mutabile (`let mut x = 1;`); richiede un identificatore dopo di sé. |
| `ref` | Modificatore di binding per riferimento (`let ref x = v;`); richiede un identificatore dopo di sé. |
| `true` | Letterale booleano; viene analizzato come pattern letterale anziché come binding di variabile. |
| `false` | Letterale booleano; viene analizzato come pattern letterale anziché come binding di variabile. |
| `self` | Valore del ricevitore di metodo e segmento di percorso del modulo corrente; non è un pattern di binding `let`. |
| `Self` | Tipo implementante all'interno dei blocchi `protocol` e `implement`; non è un pattern di binding `let`. |

```verum
// Tutti e 6 falliscono in posizione di binding `let` semplice:
// let mut = 1;     // atteso un nome di binding dopo `mut`
// let ref = 1;     // atteso un nome di binding dopo `ref`
// let true = 1;    // pattern letterale confutabile (E429)
// let self = 1;    // `self` inatteso nel pattern
// let Self = 1;    // `Self` inatteso nel pattern
```

---

## Livello 3 — Parole chiave contestuali {#tier-3-contextual-keywords}

Le parole chiave contestuali assumono il loro significato di parola chiave solo
negli slot grammaticali che le attendono. Si dividono in due gruppi: token
dedicati del lexer ammessi dal parser dei pattern come nomi di binding, e
identificatori contestuali solo per il parser che per il lexer sono ordinari
token `Ident`.

### Parole chiave contestuali del lexer (58 token) {#contextual-lexer-keywords-58-tokens}

Questi 58 token sono dichiarati in `crates/verum_lexer/src/token.rs` e ammessi
in posizione di binding da `crates/verum_fast_parser/src/pattern.rs`:

| Gruppo | Parole chiave |
|---|---|
| **Visibilità (2)** | `internal`, `protected` |
| **Moduli e dichiarazioni (12)** | `module`, `link`, `implement`, `protocol`, `extends`, `context`, `using`, `provide`, `layer`, `pattern`, `cog`, `super` |
| **Modificatori e staging (4)** | `pure`, `volatile`, `meta`, `stage` |
| **Asincronia, stream e comprehension (9)** | `await`, `spawn`, `select`, `nursery`, `recover`, `yield`, `stream`, `set`, `gen` |
| **Contratti e verifica (4)** | `requires`, `ensures`, `invariant`, `result` |
| **DSL di prova e quantificatori (18)** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies` |
| **Tattiche di prova integrate (9)** | `auto`, `blast`, `simp`, `smt`, `ring`, `field`, `omega`, `trivial`, `assumption` |

:::note{title="Avvertenza in posizione di espressione per gli iniziatori di istruzione e clausola"}
Sebbene tutti i 58 token sopra elencati superino il parsing dei pattern in
`pattern.rs`, un sottoinsieme di iniziatori di dichiarazione e clausola —
`await`, `axiom`, `corollary`, `implement`, `lemma`, `module`, `provide`,
`pure`, `theorem` e `using` — **non** viene analizzato come semplice
espressione primaria, mentre `spawn`, `yield`, `forall` ed `exists` avviano le
rispettive forme di espressione quando compaiono all'inizio di un'espressione.
Evita di usare queste 14 parole come nomi di variabili locali; nomi contestuali
d'uso comune come `protocol`, `context`, `meta`, `result`, `layer`, `pattern`,
`field`, `stage`, `link`, `set`, `gen`, `stream`, `select`, `nursery`,
`recover`, `internal`, `protected`, `volatile`, `cases`, `proof`, `ring`, `auto`
e `requires` funzionano senza problemi sia come binding sia come espressioni.
:::

Note sui token contestuali principali:

- **`cog`**: parola chiave canonica del modulo radice (`cog.math.Vector`,
  `public(cog)`). Il lexer accetta anche `crate` come alias di compatibilità
  che produce lo stesso token `TokenKind::Cog`, sebbene `cog` sia la forma
  canonica di Verum.
- **`link`**: sinonimo accettato di `mount` in `mount_stmt`; preferisci `mount`
  nel nuovo codice.
- **`layer`**: raggruppa istruzioni `provide` in layer di contesto componibili
  (`layer AppLayer { provide Db = db; }`, `layer Full = DbLayer + LogLayer;`).
- **`volatile`**: modificatore di tipo puntatore per I/O mappato in memoria
  (`*volatile UInt32`, `*volatile mut UInt32`).
- **`set`, `gen`, `stream`**: prefissi di comprehension e stream
  (`set{x for x in xs}`, `gen{x for x in xs}`, `stream[0..100]`); utilizzabili
  come identificatori ordinari ogniqualvolta non siano seguiti da `{` o `[`.
- **`select`, `nursery`, `calc`**: forme di espressione quando seguite da `{`
  (o opzioni e `{`), altrimenti identificatori ordinari (es. `select(fd)`).
- **`result`**: si riferisce al valore di ritorno all'interno delle
  postcondizioni `ensures`, e resta un nome legale di variabile locale altrove.

### Identificatori contestuali solo per il parser {#parser-only-contextual-identifiers}

Queste parole sono **identificatori ordinari** (`TokenKind::Ident`) per il
lexer. Il parser le controlla testualmente solo in una specifica posizione
sintattica, quindi sono nomi completamente liberi per variabili, parametri e
funzioni ovunque altrove:

| Parola | Slot grammaticale in cui agisce come parola chiave |
|---|---|
| `default` | Modificatore di elemento sovrascrivibile nei blocchi `implement` (`default fn fmt(&self) -> Text`). |
| `codata` | Definizione di tipo coinduttivo in stile record (`type Str<A> is codata { head: A, tail: Str<A> };`). |
| `impl` | Alias contestuale di `implement` nei tipi di protocollo statici (`fn f(x: impl Display)`). |
| `biased` | Espressione `select` ordinata per priorità (`select biased { ... }`). |
| `on_cancel` | Gestore di annullamento associato a un blocco `nursery` (`nursery { ... } on_cancel { ... }`). |
| `tactic` | Dichiarazione di tattica di prova personalizzata (`tactic my_tactic(...) { ... }`). |
| `from` | Origine di premessa o testimone in `obtain`, `corollary` e contratti di teoremi. |
| `given` | Clausola di ipotesi nelle dichiarazioni `theorem` e `lemma`. |
| `ghost` | Prefisso di clausola di contratto cancellata per la sola prova nelle dichiarazioni `theorem` e `lemma`. |
| `some` | Prefisso di tipo esistenziale (`some I: Iterator<Item = Int>`). |
| `dyn` | Prefisso di tipo oggetto di protocollo dinamico (`dyn Display`). |
| `universe` | Parametro di livello d'universo nei generici (`fn retain_at<universe u>(value: Type(u)) -> Type(u)`). |
| `Type` | Universo dei tipi (`Type`, `Type(0)`, `Type(u)`) e annotazione di kind (`F: Type -> Type`). |
| `Prop` | Universo delle proposizioni irrilevanti per la prova (`Prop : Type(1)`). |
| `Level` | Annotazione di kind di livello d'universo (`u: Level`). |
| `max` | Massimo di livelli d'universo (`Type(max(u, v))`). |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // identificatore ordinario fuori da `implement`
let tactic = "greedy";  // identificatore ordinario fuori dalle dichiarazioni di tattiche
let from = 0;           // identificatore ordinario fuori dalle clausole di prova
```

---

## Token delle varianti predefinite del prelude (4) {#built-in-prelude-variant-tokens-4}

Quattro nomi di varianti in maiuscolo del prelude sono inoltre analizzati come
token dedicati in `crates/verum_lexer/src/token.rs` affinché i pattern e le
espressioni `Maybe<T>` e `Result<T, E>` vengano analizzati direttamente senza
ambiguità:

```
Some    None    Ok    Err
```

Complessivamente, l'enum `TokenKind` del lexer definisce **116** token tra
parole chiave e varianti: **3** riservate fondamentali + **51** non associabili
aggiuntive + **58** parole chiave contestuali del lexer + **4** token di
varianti del prelude.

---

## Token che non sono parole chiave {#tokens-that-are-not-keywords}

Diversi simboli e parole familiari da altri linguaggi **non** sono parole
chiave in Verum:

- **`!`**: token operatore (NOT logico nelle espressioni) e tipo never/bottom in
  posizione di tipo (`fn diverge() -> !`). Verum non ha macro con suffisso `!`.
- **`null`**: non è una parola chiave. Usa `Maybe.None` nel codice sicuro,
  oppure `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` per i
  puntatori grezzi.
- **`Pi`**: non è una parola chiave. Le funzioni dipendenti si scrivono come
  ordinarie dichiarazioni `fn`
  (`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`).
- **`imax`**: non supportato nelle espressioni di livello d'universo (usa
  `max(u, v)`).
- **`struct`, `enum`, `trait`**: non sono parole chiave di Verum — Verum usa
  definizioni unificate `type Name is ...;` (`type Point is { ... };`,
  `type Option<T> is None | Some(T);`, `type Display is protocol { ... };`).

---

## Riferimento alla grammatica {#grammar-reference}

Le produzioni autorevoli delle parole chiave risiedono nella specifica
[Grammatica (EBNF)](/it/docs/reference/grammar-ebnf):

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## Vedi anche {#see-also}

- **[Grammatica (EBNF)](/it/docs/reference/grammar-ebnf)** — produzioni lessicali e sintattiche complete.
- **[Sintassi](/it/docs/language/syntax)** — percorso guidato alla sintassi di Verum.
- **[Operatori](/it/docs/reference/operators)** — precedenza e associatività degli operatori.
- **[Funzioni integrate](/it/docs/reference/builtins)** — funzioni fornite dal compilatore senza `!`.
