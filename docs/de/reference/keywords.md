---
sidebar_position: 2
title: Schlüsselwörter
description: Jedes reservierte und kontextuelle Schlüsselwort in Verum, gruppiert nach Verwendungszweck.
locale: "de"
canonicalId: "reference/keywords"
canonicalSha256: "c6b5eaebb8c02abf"
slug: "/de/docs/reference/keywords"
---

# Schlüsselwörter {#keywords}

Verum unterscheidet **reservierte** Schlüsselwörter — die niemals als
Bezeichner verwendet werden dürfen — von **kontextuellen**
Schlüsselwörtern, die nur dort als Schlüsselwort fungieren, wo die
Grammatik sie erwartet, und überall sonst gewöhnliche Bezeichner sind.

## Reserviert — nur 3 {#reserved-only-3}

Diese dürfen **niemals** als Bezeichner auftreten:

| Schlüsselwort | Verwendung                                                        |
|---------------|-------------------------------------------------------------------|
| `let`         | Variablenbindung (`let x = ...`).                                 |
| `fn`          | Funktionsdefinition (`fn foo() { ... }`).                         |
| `is`          | Trennzeichen in Typdefinitionen (`type T is …`); Musterprüfung.   |

Der Parser erkennt diese drei Token bedingungslos.

```verum
let let = 42;               // SYNTAXFEHLER — `let` ist reserviert
let fn = foo;               // SYNTAXFEHLER — `fn` ist reserviert
let is = true;              // SYNTAXFEHLER — `is` ist reserviert

let fn_pointer = foo;       // gültig — ein Name, der mit einem Schlüsselwort BEGINNT
let is_valid = true;        // gültig, aus demselben Grund
```

Ein Schlüsselwort ist ein vollständiges Token. `fn_pointer` und
`is_valid` sind gewöhnliche Bezeichner, und der Compiler akzeptiert sie.

## Kontextuell — 109 {#contextual-109}

Kontextuelle Schlüsselwörter übernehmen die Rolle eines Schlüsselworts
nur dann, wenn die Grammatik sie erwartet. An jeder anderen Position
sind sie gewöhnliche Bezeichner.

Beispielsweise ist `async` nur unmittelbar vor `fn` oder am Beginn eines
Blockausdrucks ein Schlüsselwort:

```verum
async fn fetch() { ... }        // Schlüsselwort
let async = 42;                 // Bezeichner — zulässig
print(async);                   // Bezeichner — zulässig
```

Nachfolgend finden Sie die vollständige Liste kontextueller
Schlüsselwörter, gruppiert nach Verwendungszweck. Maßgeblich ist die
Token-Tabelle des Lexers, die 112 `#[token("…")]`-Schlüsselwörter
enthält — drei davon reserviert, also 109 kontextuell. Diese Seite nennt
jedes einzelne.

### Sichtbarkeit {#visibility}

```
pub    public    internal    protected    private
```

Wird am Anfang von Elementen verwendet. `private` ist explizit
(entspricht dem Fehlen jeglicher Sichtbarkeitsangabe).

### Deklarationen {#declarations}

```
type    module    mount    link        implement   context   protocol
extends const     static   meta        ffi         extern    pattern
using   layer
```

Jedes leitet ein Top-Level- oder eingeschlossenes Element ein; siehe die
entsprechende Element-Produktion in der Grammatik. `link` ist die zweite
Schreibweise für `mount` — die Produktion `mount_stmt` der Grammatik
akzeptiert beide. `using [...]` deklariert die Kontexte, die eine
Funktion anfordert, und ist das Schlüsselwort, auf dem das gesamte
Kontextsystem aufbaut; `layer` gruppiert `provide`-Anweisungen zu einem
benannten Bündel (`layer AppLayer { provide Ctx = expr; }`).

`volatile` ist eher ein Zeigertyp-Modifikator als ein
Element-Schlüsselwort — `*volatile UInt32`, für MMIO — und gehört unten
zum Typsystem.

### Kontrollfluss {#control-flow}

```
if    else    match    return    for    while    loop    break    continue    in
```

`in` erscheint in `for p in iter`, `provide X = v in { ... }` und
Quantorenbindungen (`forall x in S. P`).

### Async und strukturierte Nebenläufigkeit {#async-and-structured-concurrency}

```
async    await    spawn       defer    errdefer    try
yield    throws   select      nursery  recover     finally
biased   on_cancel
```

- `biased` — Markierung an `select` für priorisierte Zweigreihenfolge.
- `on_cancel` — Handler, der an einen `nursery`-Block angehängt wird.

### Funktionsmodifikatoren {#function-modifiers}

```
pure    mut    const    unsafe    move    ref    default    cofix
```

- `cofix` — koinduktiver Fixpunkt; siehe
  [language/copatterns](/de/docs/language/copatterns).
- `default` ist kontextuell: Eine mit `default` markierte Methode
  innerhalb von `implement` kann durch Spezialisierungen überschrieben
  werden. Überall sonst — auch als Variablenname — ist es ein
  gewöhnlicher Bezeichner.

### Metaprogrammierung {#metaprogramming}

```
meta    quote    lift    stage
```

- `quote { ... }` — Quasi-Quotation.
- `lift(expr)` — stufenübergreifendes Lifting (Cross-Stage-Lift).
- `stage` — erscheint nur in `$(stage N){ expr }` und `quote(N){ ... }`.

### Pfade und `self` {#paths-and-self}

```
self    super    crate    Self
```

- `self` — die aktuelle Instanz (kleingeschrieben) oder das aktuelle
  Modul innerhalb von Pfaden.
- `Self` — der implementierende Typ (großgeschrieben), innerhalb von
  Protokollen und `implement`-Blöcken.
- `super` — das übergeordnete Modul.
- `crate` — das Wurzelmodul des Cog.

### Verträge und Verifikation {#contracts-and-verification}

```
where    requires    ensures    invariant    decreases    result
```

- `requires` — Vorbedingung.
- `ensures` — Nachbedingung; `result` verweist auf den Rückgabewert.
- `invariant` / `decreases` — Schleifenverträge.

### Beweis-DSL {#proof-dsl}

```
theorem    lemma       axiom        corollary    proof
calc       have        show         suffices     obtain
by         qed         induction    cases        contradiction
forall     exists      tactic       from         implies
assumption
```

Taktiknamen sind ebenfalls Schlüsselwörter und keine Bezeichner:

```
auto    blast    simp    smt    ring    field    omega    trivial
```

Siehe [language/proof-dsl](/de/docs/language/proof-dsl) und
[reference/tactics](/de/docs/reference/tactics).

### Typsystem {#type-system}

```
some                  (* existenziell: some T: Protocol                              *)
dyn                   (* dynamische Dispatch: dyn Protocol                         *)
unknown               (* Top-Typ — das Dual zu `!`                                 *)
universe              (* Universumspolymorphie: universe u                         *)
Type                  (* Kind / Typ-der-Typen: Type, Type(0), Type(u)              *)
Prop                  (* Universum beweisirrelevanter Propositionen                *)
Level                 (* Universumsebenen-Kind: u: Level                           *)
max                   (* Ebenenarithmetik: max(u, v)                               *)
imax                  (* imprädikatives Maximum für Π in Prop                      *)
view                  (* View-Operator auf Muster-Ebene                            *)
affine                (* affiner Typmodifikator: type affine Foo is …              *)
linear                (* linearer Typmodifikator: type linear Foo is …             *)
stream                (* Stream-Literal / Musterpräfix                             *)
tensor                (* Tensor-Literal + Typpräfix: tensor<3, 4> Float32          *)
checked               (* &checked-Referenz, Capability-Ref-Modifikator             *)
with                  (* Capability-Typ: T with [Read, Write]                      *)
gen                   (* Generatorausdruck-Präfix                                  *)
set                   (* Mengenkomprehensions-Präfix                               *)
typeof                (* Laufzeittyp eines Ausdrucks                               *)
```

Siehe die folgenden Sprachseiten für die Semantik:

- [`affine` / `linear`](/de/docs/language/linearity) — Ressourcenarten-Typen.
- [`Prop` / `Type(n)` / `universe` / `Level` / `max`](/de/docs/language/universes) — Universumshierarchie.
- [Abhängige Funktionen](/de/docs/language/dependent-types) — `Π` ist der
  Name des Kernels für diesen Typ, kein Schlüsselwort: `Pi (x: A) . B`
  ist ein Parse-Fehler. Eine abhängige Funktion wird als gewöhnliches
  `fn` geschrieben.
- [`tensor`](/de/docs/language/tensor-types) — formtypisierte Tensortypen und -literale.
- [Zeilenpolymorphie](/de/docs/language/row-polymorphism) — erweiterbare Records mit `| r`.

### Werte {#values}

```
true    false    null
```

- `null` — das `Maybe.None` roher Zeigertypen; verwenden Sie in sicherem
  Code `Maybe.None`.

### Der Bottom-Typ {#the-bottom-type}

```
!       (* Never-Typ — wird in Typposition verwendet: `fn diverge() -> !` *)
```

`!` ist ein Token sowohl in Ausdrucks- (Negation / bitweises NICHT) als
auch in Typposition (Never). Der Parser unterscheidet anhand des
Kontexts.

## Pseudo-Schlüsselwörter {#pseudo-keywords}

### `default` {#default}

Kontextuelles Schlüsselwort innerhalb von `implement`-Blöcken:

```verum
implement Display for T {
    default fn fmt(&self) -> Text { ... }       // `default` ist hier ein Schlüsselwort
}

let default = 42;                               // `default` ist hier ein Bezeichner
```

### `self` / `Self` {#self-self}

Das kleingeschriebene `self` ist ein Wertparameter; `Self` ist der
implementierende Typ.

```verum
implement Foo for Bar {
    fn method(&self) -> Self { ... }           // Self = Bar
}
```

### `in`, `as` {#in-as}

Beide sind kontextuell. `in` erscheint in Mustern/Quantoren/`provide`;
`as` erscheint in Casts, Aliasen und `mount`-Umbenennungen.

Beide sind überall Schlüsselwörter, nicht nur dort, wo die Grammatik sie
erwartet:

```verum
let as = 5;                    // error<E071>: `as` is a reserved keyword
let in = 5;                    // error<E071>: `in` is a reserved keyword

for x in 0..10 { ... }         // `in` als Schlüsselwort
let y = 3.0 as Int;            // `as` als Cast-Operator
```

Sie werden hier aufgeführt, weil keine Produktion sie benennt — siehe
[Vom Lexer reserviert](#reserved-by-the-lexer) weiter unten.

## Vom Lexer reserviert {#reserved-by-the-lexer}

Zwanzig weitere Wörter werden vom Lexer beansprucht und als Bezeichner
zurückgewiesen, obwohl die obigen Produktionen sie nicht nennen. Die
Grammatik führt sie als `lexer_only_reserved`:

`as` · `checked` · `cofix` · `coinductive` · `extern` · `false` · `in` ·
`inductive` · `inject` · `lift` · `move` · `private` · `quote` · `ref` ·
`throw` · `true` · `typeof` · `unknown` · `view` · `with`

```verum
let move = 5;               // error<E071>: `move` is a reserved keyword
let view = 5;               // error<E071>: `view` is a reserved keyword
let other = 5;              // gültig
```

„Drei reservierte Schlüsselwörter“ ist also eine Aussage über die
Produktion `reserved_keyword` der Grammatik, nicht über die Namen, die
ein Autor binden darf. Dreiundzwanzig Wörter werden an einer
Bindungsposition zurückgewiesen.

## Warum so wenige reserviert? {#why-so-few-reserved}

Nur die drei wesentlichsten Token (`let`, `fn`, `is`) sind vollständig
reserviert. Alles andere kann in einem Kontext, in dem die Grammatik es
nicht erwartet, ein Bezeichner sein. Das ist eine bewusste Entscheidung:
**Schlüsselwörter wachsen mit dem Vokabular der Sprache, aber der
Benennungsspielraum des Autors sollte es nicht.**

Sie können eine Variable `async`, `impl`, `move` oder `pattern` ohne
Anführungszeichen und ohne Escape-Syntax benennen — der Compiler löst
die Mehrdeutigkeit anhand der Position auf.

## Operatoren, die wie Schlüsselwörter aussehen {#operators-that-look-like-keywords}

Diese Token sind **keine** Schlüsselwörter — es sind Operatoren mit
Schreibweisen, die Schlüsselwörtern ähneln:

| Token    | Art                                              |
|----------|--------------------------------------------------|
| `is`     | Reserviertes Schlüsselwort; Musterprüfoperator.  |
| `as`     | Kontextuelles Schlüsselwort; Typ-Cast-Operator.  |
| `.await` | Postfix-Operator (Punkt + Schlüsselwort).        |
| `in`     | Kontextuelles Schlüsselwort; kein Operator.      |

## Grammatikreferenz {#grammar-reference}

Die maßgebliche Schlüsselwortliste ist die Produktion `keyword` in der
[Grammatikreferenz](/de/docs/reference/grammar-ebnf):

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

Dazu kommen die Produktion `token` für schlüsselwortähnliche Literale
(`true`, `false`, `null`) sowie die Produktion `type` für
Typsystem-Schlüsselwörter (`Self`, `Type`, `Level`, `unknown`).

## Siehe auch {#see-also}

- **[Syntax](/de/docs/language/syntax)** — wie Schlüsselwörter im
  Kontext auftreten.
- **[Operatoren](/de/docs/reference/operators)** — operatorähnliche Token.
- **[Grammatik](/de/docs/reference/grammar-ebnf)** — die vollständige Grammatik.
