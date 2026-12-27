---
sidebar_position: 2
title: Schlüsselwörter
description: Vollständige dreistufige Referenz der reservierten, nicht bindbaren und kontextuellen Schlüsselwörter von Verum.
locale: "de"
canonicalId: "reference/keywords"
canonicalSha256: "d34372ffb1a2f2de"
slug: "/de/docs/reference/keywords"
---

# Schlüsselwörter {#keywords}

Verum hält seine Kerngrammatik kompakt und lässt alltäglichen Bezeichnern
viel Spielraum. Welche Wörter Sie als Variablennamen verwenden können,
gliedert sich in **drei Stufen**:

1. **Kern-reservierte Schlüsselwörter (3)** — `let`, `fn`, `is`. Überall reserviert.
2. **In Bindungsposition abgelehnt (51 weitere; insgesamt 54 nicht bindbar)** —
   Tokens, die in `let <name> = ...`, Funktionsparametern oder Musterbindungen
   nicht als einfache Variable gebunden werden können (`45` weitere
   `E071`-Schlüsselwörter plus `mut`, `ref`, `true`, `false`, `self`, `Self`).
3. **Kontextuelle Schlüsselwörter** — Wörter, die nur in bestimmten
   Grammatikpositionen eine besondere Bedeutung tragen und an allen anderen
   Stellen gültige Bezeichner bleiben.

```verum
// Stufe 1 & Stufe 2 — in Bindungsposition abgelehnt
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// Stufe 3 — kontextuelle Schlüsselwörter als gewöhnliche Variablen verwendbar
let protocol = 6;        // zulässig
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="Abgleich ganzer Tokens"}
Schlüsselwörter werden als ganze Tokens abgeglichen. Jeder längere Bezeichner,
der mit einem Schlüsselwort beginnt — wie `fn_pointer`, `is_valid`, `view_id`
oder `match_count` — ist überall ein gewöhnlicher Bezeichner.
:::

---

## Schnellstart {#quick-start}

Sehen Sie Verums drei kern-reservierte Schlüsselwörter (`let`, `fn`, `is`)
zusammen mit Summen-Typ-Matching und kontextuellen Bezeichnern (`status`,
`ready`):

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

## Stufe 1 — Kern-reservierte Schlüsselwörter (3) {#tier-1-core-reserved-keywords-3}

Diese drei Tokens bilden das strukturelle Rückgrat der Verum-Syntax und dürfen
**niemals** an irgendeiner Position als Bezeichner erscheinen:

| Schlüsselwort | Rolle |
|---|---|
| `let` | Variablen- und Musterbindung (`let x = ...;`). |
| `fn` | Funktions- und Generatordefinition (`fn foo() { ... }`, `fn* gen() { ... }`). |
| `is` | Einheitlicher Typdefinitionstrenner (`type T is ...;`) und Mustertest-Operator (`x is Some(v)`). |

```verum
let fn_pointer = compute;   // gültig — nur Ganzwort-Token-Abgleich
let is_ready = true;        // gültig
```

---

## Stufe 2 — In Bindungsposition abgelehnt (51 weitere; insgesamt 54 nicht bindbar) {#tier-2-refused-in-binding-position-51-additional-54-total-unbindable}

Neben `let`, `fn` und `is` lehnt der aktive Parser
(`crates/verum_fast_parser/src/pattern.rs`) **51 weitere Tokens** in
Variablenbindungsposition (`let <name> = ...`, Funktionsparameter und
destrukturierte Musterbindungen) ab — damit sind **insgesamt 54 Bezeichner
nicht bindbar**.

### 45 weitere `E071`-Schlüsselwörter {#45-additional-e071-keywords}

Der Versuch, eines der folgenden 45 Wörter (oder eines der 3
Stufe-1-Schlüsselwörter oben — **insgesamt 48 `E071`-Wörter**) zu binden,
schlägt mit
`error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here`
fehl:

| Kategorie | Schlüsselwörter |
|---|---|
| **Kontrollfluss (9)** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Bindungen, Casts & Muster (6)** | `as`, `in`, `move`, `checked`, `view`, `with` |
| **Deklarationen & Sichtbarkeit (8)** | `type`, `where`, `mount`, `const`, `static`, `pub`, `public`, `private` |
| **Asynchronität, Fehler & Bereinigung (7)** | `async`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally` |
| **Sicherheit, FFI & Injektion (4)** | `unsafe`, `ffi`, `extern`, `inject` |
| **Typen, Linearität & Rekursion (8)** | `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `unknown`, `typeof` |
| **Verifikation & Staging (3)** | `decreases`, `quote`, `lift` |

:::warning{title="Alltägliche englische Wörter, die E071 auslösen"}
Achten Sie bei der Benennung von Variablen oder Schleifenbindungen auf kurze
englische Substantive und Adjektive in der obigen Tabelle: `view`, `checked`,
`match`, `in`, `as`, `async`, `move`, `type`, `where`, `with`, `try`, `mount`,
`lift`, `quote`, `linear`, `unknown` sowie alle Kontrollfluss-Schlüsselwörter
(`if`, `else`, `for`, `while`, `loop`, `break`, `continue`, `return`) schlagen
in Bindungsposition mit `E071` fehl. Benennen Sie sie mit einem aussagekräftigen
Substantiv oder Suffix um (zum Beispiel `view_slice`, `is_checked`, `entry`,
`kind`).
:::

### 6 spezielle Bindungs-, Literal- und Empfänger-Tokens {#6-special-binding-literal-and-receiver-tokens}

Sechs weitere Lexer-Tokens können nicht als einfache Variablen gebunden werden,
da sie dedizierte Muster-, Literal- oder Empfängerbedeutungen haben:

| Token | Warum es keine einfache Variable binden kann |
|---|---|
| `mut` | Modifikator für veränderliche Bindung (`let mut x = 1;`); erfordert einen Bezeichner danach. |
| `ref` | Modifikator für Referenzbindung (`let ref x = v;`); erfordert einen Bezeichner danach. |
| `true` | Boolesches Literal; wird als Literalmuster statt als Variablenbindung geparst. |
| `false` | Boolesches Literal; wird als Literalmuster statt als Variablenbindung geparst. |
| `self` | Methodenempfängerwert und Pfadsegment für das aktuelle Modul; kein `let`-Bindungsmuster. |
| `Self` | Implementierender Typ innerhalb von `protocol`- und `implement`-Blöcken; kein `let`-Bindungsmuster. |

```verum
// Alle 6 schlagen in einer einfachen `let`-Bindungsposition fehl:
// let mut = 1;     // erwartet Bindungsnamen nach `mut`
// let ref = 1;     // erwartet Bindungsnamen nach `ref`
// let true = 1;    // widerlegbares Literalmuster (E429)
// let self = 1;    // unerwartetes `self` im Muster
// let Self = 1;    // unerwartetes `Self` im Muster
```

---

## Stufe 3 — Kontextuelle Schlüsselwörter {#tier-3-contextual-keywords}

Kontextuelle Schlüsselwörter erhalten ihre Schlüsselwortbedeutung nur in den
Grammatikpositionen, die sie erwarten. Sie zerfallen in zwei Gruppen:
dedizierte Lexer-Tokens, die der Muster-Parser als Bindungsnamen zulässt, sowie
nur vom Parser erkannte kontextuelle Bezeichner, die für den Lexer gewöhnliche
`Ident`-Tokens sind.

### Kontextuelle Lexer-Schlüsselwörter (58 Tokens) {#contextual-lexer-keywords-58-tokens}

Diese 58 Tokens sind in `crates/verum_lexer/src/token.rs` deklariert und
werden von `crates/verum_fast_parser/src/pattern.rs` in Bindungsposition
zugelassen:

| Gruppe | Schlüsselwörter |
|---|---|
| **Sichtbarkeit (2)** | `internal`, `protected` |
| **Module & Deklarationen (12)** | `module`, `link`, `implement`, `protocol`, `extends`, `context`, `using`, `provide`, `layer`, `pattern`, `cog`, `super` |
| **Modifikatoren & Staging (4)** | `pure`, `volatile`, `meta`, `stage` |
| **Asynchronität, Streams & Comprehensions (9)** | `await`, `spawn`, `select`, `nursery`, `recover`, `yield`, `stream`, `set`, `gen` |
| **Verträge & Verifikation (4)** | `requires`, `ensures`, `invariant`, `result` |
| **Beweis-DSL & Quantoren (18)** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies` |
| **Eingebaute Beweistaktiken (9)** | `auto`, `blast`, `simp`, `smt`, `ring`, `field`, `omega`, `trivial`, `assumption` |

:::note{title="Einschränkung in Ausdrucksposition für Anweisungs- und Klauselanfänge"}
Obwohl alle 58 obigen Tokens das Muster-Parsing in `pattern.rs` passieren,
werden einige Deklarations- und Klauselanfänge — `await`, `axiom`, `corollary`,
`implement`, `lemma`, `module`, `provide`, `pure`, `theorem` und `using` —
**nicht** als bloße primäre Ausdrücke geparst, und `spawn`, `yield`, `forall`
sowie `exists` leiten ihre Ausdrucksformen ein, wenn sie am Anfang eines
Ausdrucks stehen. Vermeiden Sie diese 14 Wörter als lokale Variablennamen;
alltägliche kontextuelle Namen wie `protocol`, `context`, `meta`, `result`,
`layer`, `pattern`, `field`, `stage`, `link`, `set`, `gen`, `stream`, `select`,
`nursery`, `recover`, `internal`, `protected`, `volatile`, `cases`, `proof`,
`ring`, `auto` und `requires` funktionieren sowohl als Bindungen als auch als
Ausdrücke einwandfrei.
:::

Hinweise zu wichtigen kontextuellen Tokens:

- **`cog`**: kanonisches Wurzelmodul-Schlüsselwort (`cog.math.Vector`,
  `public(cog)`). Der Lexer akzeptiert auch `crate` als Kompatibilitätsalias,
  das dasselbe `TokenKind::Cog`-Token erzeugt, wobei `cog` die kanonische
  Verum-Schreibweise ist.
- **`link`**: akzeptiertes Synonym für `mount` in `mount_stmt`; bevorzugen Sie
  in neuem Code `mount`.
- **`layer`**: gruppiert `provide`-Anweisungen zu komponierbaren Kontextschichten
  (`layer AppLayer { provide Db = db; }`, `layer Full = DbLayer + LogLayer;`).
- **`volatile`**: Zeigertyp-Modifikator für Memory-Mapped I/O (`*volatile UInt32`,
  `*volatile mut UInt32`).
- **`set`, `gen`, `stream`**: Comprehension- und Stream-Präfixe
  (`set{x for x in xs}`, `gen{x for x in xs}`, `stream[0..100]`); als
  gewöhnliche Bezeichner verwendbar, wann immer nicht `{` oder `[` folgt.
- **`select`, `nursery`, `calc`**: Ausdrucksformen, wenn `{` (oder Optionen und
  `{`) folgt, und ansonsten gewöhnliche Bezeichner (z. B. `select(fd)`).
- **`result`**: bezieht sich innerhalb von `ensures`-Nachbedingungen auf den
  Rückgabewert und bleibt anderswo ein gültiger lokaler Variablenname.

### Nur vom Parser erkannte kontextuelle Bezeichner {#parser-only-contextual-identifiers}

Diese Wörter sind für den Lexer **gewöhnliche Bezeichner** (`TokenKind::Ident`).
Der Parser prüft ihre Schreibweise nur an einer bestimmten syntaktischen
Position, sodass sie überall sonst völlig uneingeschränkt als Variablen-,
Parameter- und Funktionsnamen verwendbar sind:

| Wort | Grammatikposition, in der es als Schlüsselwort wirkt |
|---|---|
| `default` | Überschreibbarer Elementmodifikator innerhalb von `implement`-Blöcken (`default fn fmt(&self) -> Text`). |
| `codata` | Koinduktive Typdefinition im Record-Stil (`type Str<A> is codata { head: A, tail: Str<A> };`). |
| `impl` | Kontextueller Alias für `implement` in statischen Protokolltypen (`fn f(x: impl Display)`). |
| `biased` | Prioritätsgeordneter `select`-Ausdruck (`select biased { ... }`). |
| `on_cancel` | Abbruch-Handler an einem `nursery`-Block (`nursery { ... } on_cancel { ... }`). |
| `tactic` | Deklaration einer benutzerdefinierten Beweistaktik (`tactic my_tactic(...) { ... }`). |
| `from` | Prämissen- oder Zeugenquelle in `obtain`-, `corollary`- und Theoremverträgen. |
| `given` | Hypothesenklausel in `theorem`- und `lemma`-Deklarationen. |
| `ghost` | Nur für Beweise verwendetes, zur Laufzeit gelöschtes Vertragsklauselpräfix in `theorem`- und `lemma`-Deklarationen. |
| `some` | Präfix für Existenztypen (`some I: Iterator<Item = Int>`). |
| `dyn` | Präfix für dynamische Protokollobjekttypen (`dyn Display`). |
| `universe` | Universumsstufen-Parameter in Generics (`fn retain_at<universe u>(value: Type(u)) -> Type(u)`). |
| `Type` | Typuniversum (`Type`, `Type(0)`, `Type(u)`) und Kind-Annotation (`F: Type -> Type`). |
| `Prop` | Universum beweisirrelevanter Propositionen (`Prop : Type(1)`). |
| `Level` | Kind-Annotation der Universumsstufe (`u: Level`). |
| `max` | Maximum von Universumsstufen (`Type(max(u, v))`). |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // gewöhnlicher Bezeichner außerhalb von `implement`
let tactic = "greedy";  // gewöhnlicher Bezeichner außerhalb von Taktikdeklarationen
let from = 0;           // gewöhnlicher Bezeichner außerhalb von Beweisklauseln
```

---

## Eingebaute Prelude-Varianten-Tokens (4) {#built-in-prelude-variant-tokens-4}

Vier großgeschriebene Varianten-Namen aus der Prelude werden in
`crates/verum_lexer/src/token.rs` ebenfalls als dedizierte Tokens gelext, sodass
`Maybe<T>`- und `Result<T, E>`-Muster und -Ausdrücke direkt und eindeutig
geparst werden:

```
Some    None    Ok    Err
```

Insgesamt definiert das `TokenKind`-Enum des Lexers **116** Schlüsselwort- und
Varianten-Tokens: **3** kern-reservierte + **51** weitere nicht bindbare +
**58** kontextuelle Lexer-Schlüsselwörter + **4** Prelude-Varianten-Tokens.

---

## Tokens, die keine Schlüsselwörter sind {#tokens-that-are-not-keywords}

Mehrere aus anderen Sprachen bekannte Symbole und Wörter sind in Verum **keine**
Schlüsselwörter:

- **`!`**: Operator-Token (logisches NICHT in Ausdrücken) sowie Never-/Bottom-Typ
  in Typposition (`fn diverge() -> !`). Verum hat keine Makros mit `!`-Suffix.
- **`null`**: kein Schlüsselwort. Verwenden Sie `Maybe.None` in sicherem Code
  oder `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` für rohe
  Zeiger.
- **`Pi`**: kein Schlüsselwort. Abhängige Funktionen werden als gewöhnliche
  `fn`-Deklarationen geschrieben
  (`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`).
- **`imax`**: in Universumsstufen-Ausdrücken nicht unterstützt (verwenden Sie
  `max(u, v)`).
- **`struct`, `enum`, `trait`**: keine Verum-Schlüsselwörter — Verum verwendet
  vereinheitlichte `type Name is ...;`-Definitionen (`type Point is { ... };`,
  `type Option<T> is None | Some(T);`, `type Display is protocol { ... };`).

---

## Grammatikreferenz {#grammar-reference}

Die autoritativen Schlüsselwort-Produktionen finden sich in der Spezifikation
[Grammatik (EBNF)](/de/docs/reference/grammar-ebnf):

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## Siehe auch {#see-also}

- **[Grammatik (EBNF)](/de/docs/reference/grammar-ebnf)** — vollständige lexikalische und syntaktische Produktionen.
- **[Syntax](/de/docs/language/syntax)** — geführter Überblick über die Verum-Syntax.
- **[Operatoren](/de/docs/reference/operators)** — Operatorrangfolge und Assoziativität.
- **[Eingebaute Funktionen](/de/docs/reference/builtins)** — vom Compiler bereitgestellte Funktionen ohne `!`.
