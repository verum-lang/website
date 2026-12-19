---
sidebar_position: 1
title: Sprachübersicht
description: "Die Übersicht über Verums Sprachoberfläche — Lexik, Typen, Effekte, Speicher und mehr."
locale: "de"
canonicalId: "language/overview"
canonicalSha256: "b7fe269e657952b3"
slug: "/de/docs/language/overview"
---

# Sprachreferenz — Übersicht {#language-reference-overview}

Dieser Abschnitt ist die **normative Beschreibung** von Verums
Sprachoberfläche. Wo dieser Abschnitt und die [Grammatikreferenz](/de/docs/reference/grammar-ebnf)
voneinander abweichen, hat die Grammatik Vorrang — sie sollten sich jedoch nicht widersprechen. Alles, was hier dokumentiert ist, besitzt eine Produktion in der Grammatik.

Wenn Sie einen schnellen Überblick möchten, lesen Sie [Erste Schritte → Tour](/de/docs/getting-started/tour).
Wenn Sie die Mechanismen hinter einer Funktion verstehen möchten, sind Sie hier richtig.

## Die konzentrischen Schichten der Sprache {#the-concentric-layers-of-the-language}

Verums konkrete Syntax baut in sechs konzeptionellen Schichten aufeinander auf. Jede Schicht
ist unabhängig und fügt eine präzise Art von Bedeutung hinzu.

| Schicht | Name                         | Typische Formen                                            |
|---------|------------------------------|------------------------------------------------------------|
| **6**   | Beweis-DSL                   | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists`   |
| **5**   | Meta                         | `meta fn`, `quote { … }`, `@`-Makros, `@cfg`, Splices      |
| **4**   | Kontexte & Fähigkeiten       | `using [...]`, `with [...]`, `throws`, `@verify`           |
| **3**   | Speicher                     | `&T`, `&checked T`, `&unsafe T`, CBGR                      |
| **2**   | Typen                        | Verfeinerung, abhängig, Protokoll, HKT, Generics           |
| **1**   | Ausdrücke                    | Kontrollfluss, Pattern Matching, Closures, Comprehensions  |
| **0**   | Lexikalisch                  | Literale, Bezeichner, Operatoren, 3 reservierte Schlüsselwörter |

```mermaid
flowchart BT
    L0["Schicht 0 — Lexikalisch<br/><i>Literale · Bezeichner · 3 reservierte Schlüsselwörter</i>"]
    L1["Schicht 1 — Ausdrücke<br/><i>Kontrollfluss · Pattern Matching · Closures</i>"]
    L2["Schicht 2 — Typen<br/><i>Verfeinerung · abhängig · Protokoll · HKT</i>"]
    L3["Schicht 3 — Speicher<br/><i>&T · &checked T · &unsafe T · CBGR</i>"]
    L4["Schicht 4 — Kontexte & Fähigkeiten<br/><i>using · with · throws · @verify</i>"]
    L5["Schicht 5 — Meta<br/><i>meta fn · quote · @-Makros · @cfg</i>"]
    L6["Schicht 6 — Beweis-DSL<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

Sie können Verum auf jeder Schicht schreiben. Schicht 0–1 allein bietet Ihnen eine saubere,
ausdrucksorientierte Systemsprache. Fügen Sie Schicht 2 für stärkere Typen hinzu.
Fügen Sie Schicht 4 für explizite Kontextanforderungen und Fähigkeiten hinzu. Die
obersten beiden Schichten sind
opt-in — Sie zahlen nur für das, was Sie nutzen.

## Seiten in diesem Abschnitt {#pages-in-this-section}

### Lexikalische & syntaktische Struktur {#lexical-syntactic-structure}

- **[Syntax](/de/docs/language/syntax)** — die lexikalische und syntaktische
  Form eines Verum-Programms. Schlüsselwörter, Literale, Operatoren,
  Top-Level-Elemente.
- **[Getaggte Literale](/de/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#` und ~40 weitere Tags mit Validierung zur Kompilierzeit.

### Das Typsystem {#the-type-system}

- **[Typen](/de/docs/language/types)** — die Typgrammatik: Primitive,
  Records, Varianten, Tupel, Funktionen, Generics.
- **[Verfeinerungstypen](/de/docs/language/refinement-types)** — Prädikat-Subtypisierung,
  zur Kompilierzeit per SMT geprüft.
- **[Abhängige Typen](/de/docs/language/dependent-types)** — Σ, Π, Pfadtypen,
  Index-Verfeinerungen, wertabhängige Generics.
- **[Linearität](/de/docs/language/linearity)** — `linear`- und `affine`-Typen
  für genau-einmal- bzw. höchstens-einmal-Ressourcen, zur Kompilierzeit
  ohne Laufzeitkosten durchgesetzt.
- **[Universen](/de/docs/language/universes)** — die Hierarchie `Type(n)` / `Prop`,
  Beweisirrelevanz, Universumspolymorphie, Stufenarithmetik (`max`, `imax`).
- **[Row-Polymorphie](/de/docs/language/row-polymorphism)** —
  offene Record-Typen `{ x: Int | r }` werden heute geparst, schränken aber noch
  nicht ein; das Lacks-Prädikat und der Pipe-Splat sind nicht
  implementiert. Lesen Sie die Statustabelle, bevor Sie darauf aufbauen.
- **[Tensortypen](/de/docs/language/tensor-types)** — formtypisierte
  mehrdimensionale Arrays (`Tensor<Float32, [3, H, W]>`) mit
  Formprüfung zur Kompilierzeit und ohne Laufzeit-Overhead für die Form.
- **[Protokolle](/de/docs/language/protocols)** — Verums Schnittstellen.
  Methoden, assoziierte Typen, GATs, Spezialisierung, negative Constraints.
- **[Generics](/de/docs/language/generics)** — Typparameter, Bounds,
  Kind-Annotationen, Rang-2-Funktionen, HKT, Universumspolymorphie.
- **[Typeigenschaften](/de/docs/language/type-properties)** — Typ-Metadaten
  zur Kompilierzeit: `T.size`, `T.alignment`, `T.name`.
- **[Capability-Typen](/de/docs/language/capability-types)** —
  `Database with [Read]`, Zugriffskontroll-Abschwächung auf Typebene.

### Code-Organisation {#code-organisation}

- **[Funktionen](/de/docs/language/functions)** — Definitionen, Modifikatoren
  (`pure`, `meta`, `async`, `cofix`, `unsafe`), Generatoren (`fn*`),
  `throws`, `using`, `where ensures`.
- **[Muster](/de/docs/language/patterns)** — die vollständige Muster-Grammatik.
  Literale, Wildcards, Varianten, Records, Slices, Bereiche, `is`-Typtests,
  Oder-/Und-Muster, bewachte Muster (Guards).
- **[Aktive Muster](/de/docs/language/active-patterns)** — benutzerdefinierte
  Matcher: totale `Even()`, parametrisierte `InRange(0, 100)()`,
  partielle `ParseInt()(n)`.
- **[Destrukturierung](/de/docs/language/destructuring)** — Muster links
  von `let`, Zuweisungen, Parametern; `let else`, `if-let`-Ketten.
- **[Comprehensions](/de/docs/language/comprehensions)** — Listen, Streams,
  Maps, Sets, Generatoren. Einheitliche Klauselsyntax.
- **[Quantoren](/de/docs/language/quantifiers)** — `forall`- und `exists`-Ausdrücke
  für Spezifikationen und Beweise.
- **[Komuster & Koinduktion](/de/docs/language/copatterns)** — `cofix`-Funktionen,
  unendliche Daten über Beobachtungen, Produktivität.

### Speicher {#memory}

- **[Speichermodell](/de/docs/language/memory-model)** — Eigentümerschaft (Ownership),
  Moves, Ausleihe (Borrowing), Lebensdauern, Generations-Tags.
- **[Referenzen](/de/docs/language/references)** — das dreistufige
  Referenzsystem `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/de/docs/language/cbgr)** — Capability-basierte Generationenreferenzen:
  die Laufzeitmechanik hinter Stufe 0.

### Module & Kontexte {#modules-contexts}

- **[Module](/de/docs/language/modules)** — `mount`, Sichtbarkeitsstufen,
  Kohärenz, Cogs.
- **[Kontextsystem](/de/docs/language/context-system)** — Dependency Injection
  über `using [...]`; negative, bedingte, transformierte, benannte
  Kontexte; Kontextgruppen.

### Berechnung {#computation}

- **[Async & Nebenläufigkeit](/de/docs/language/async-concurrency)** —
  `async` / `await`, `select`, `nursery`, `spawn`, `yield`,
  `for await`, Stream-Kombinatoren, strukturierte Nebenläufigkeit.
- **[Fehlerbehandlung](/de/docs/language/error-handling)** — `Result`,
  typisiertes `throws`, `try`/`recover`/`finally`, `defer` / `errdefer`,
  `let else`.
- **[Metaprogrammierung](/de/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, N-stufiges Splicing, Token-Bäume, benutzerdefinierte
  Makros mit `@`-Präfix.
- **[Beweis-DSL](/de/docs/language/proof-dsl)** — Theoreme, Lemmata,
  Taktiken, Kalkulationsbeweise, `by auto` / `by smt`.

### Grenzen {#boundaries}

- **[Attribute](/de/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, `@specialize` und das vollständige Attribut-Vokabular.
- **[FFI](/de/docs/language/ffi)** — `extern "C"`-Blöcke, `ffi { ... }`
  mit Speichereffekten, Thread-Sicherheit, Fehlerprotokollen, Eigentümerschaft.

## Zuordnung der Seiten zur Grammatik {#relating-pages-to-grammar}

Jede Seite in diesem Abschnitt gehört zu einer oder mehreren
Grammatikproduktionen. Für den schnellen Sprung:

| Funktion                              | Seite                       | Grammatikabschnitt               |
|---------------------------------------|-----------------------------|----------------------------------|
| Lexikalische Schicht                  | Syntax, Getaggte Literale   | §1 (lexikalische Grammatik)      |
| Kerntypen                             | Typen                       | §2.3, 2.8                        |
| Verfeinerungsprädikate                | Verfeinerungstypen          | §2.3 (type_refinement)           |
| Σ / Π / Pfadtypen                     | Abhängige Typen             | §2.3 (sigma_bindings, path_type, pi_type) |
| Linearität (`linear`, `affine`)       | Linearität                  | §2.4 (linearity_qualifier)       |
| Universumshierarchie                  | Universen                   | §2.7 (universe_type, universe_level_expr) |
| Row-Polymorphie                       | Row-Polymorphie             | §2.5 (record_type, row_extension) |
| Tensortypen                           | Tensortypen                 | §2.7 (tensor_type_expr)          |
| Protokolle                            | Protokolle                  | §2.5 + 2.18                      |
| Generics, Bounds                      | Generics                    | §2.4 + 2.4.x                     |
| `T with [Read]`                       | Capability-Typen            | §2.8 (capability_type)           |
| Funktionen                            | Funktionen                  | §2.4                             |
| Muster-Grammatik                      | Muster                      | §2.14                            |
| Aktive Muster                         | Aktive Muster               | §2.14 + 2.14.1                   |
| `forall` / `exists`                   | Quantoren                   | §2.19.9                          |
| Comprehensions & Streams              | Comprehensions              | §2.10, 2.11                      |
| Komuster                              | Komuster                    | §2.4 (copattern_body)            |
| Dreistufige Referenzen                | Referenzen, CBGR            | §2.8 (managed/checked/unsafe ref)|
| Module und Sichtbarkeit               | Module                      | §2.1, 2.2                        |
| Kontextsystem                         | Kontextsystem               | §2.4, 2.6                        |
| Async, Nursery, Select                | Async & Nebenläufigkeit     | §2.12.1, 2.12.2, 2.12.3          |
| `try` / `recover` / `finally`         | Fehlerbehandlung            | §2.12.1, 2.13                    |
| `meta fn`, `quote`, Splices           | Metaprogrammierung          | §2.4, 2.12.0.1, 2.16             |
| Theoreme, Taktiken, Calc              | Beweis-DSL                  | §2.19                            |
| `@derive`, `@verify`, usw.            | Attribute                   | §2.1 (attribute_item)            |
| FFI                                   | FFI                         | §2.7                             |

## Kernvokabular {#core-vocabulary}

| Begriff       | Bedeutung                                                                                                   |
|---------------|-------------------------------------------------------------------------------------------------------------|
| **Element (Item)** | Top-Level-Deklaration: Funktion, Typ, Implementierung, Konstante, Modul, Kontext, Protokoll, FFI, Implementierung eines Attributs. |
| **Verfeinerung** | Ein Prädikat, das an einen Typ geknüpft ist. Jeder Wert des Typs muss es erfüllen; zur Kompilierzeit per SMT verifiziert. |
| **Protokoll** | Eine Schnittstelle: eine Menge von Methoden- und assoziierten Typ-Signaturen. Implementiert mit `implement ... for ...`. |
| **Kontext**   | Eine typisierte Fähigkeit, die über `using [...]` in eine Funktion injiziert wird. Explizit; keine versteckten globalen Variablen. |
| **Capability** | Eine Berechtigung auf Typebene: `T with [Read, Write]` schränkt ein, was mit `T` getan werden darf.         |
| **Cog**       | Ein Paket — eine verteilbare Einheit von Verum-Code mit einem `verum.toml`-Manifest.                        |
| **Stufe (Tier)** | Eine Ebene im dreistufigen Referenzmodell: `&T` (Stufe 0), `&checked T` (Stufe 1), `&unsafe T` (Stufe 2).   |
| **CBGR**      | Capability-basierte Generationenreferenzen — der standardmäßige Speichersicherheitsmechanismus. 1,2–1,7 ns pro Prüfung (auf einer ausgelasteten Maschine gemessen, also eine Untergrenze; Ziel ≤ 15 ns). |
| **VBC**       | Verum Bytecode — die einheitliche IR der Sprache, interpretiert oder über LLVM nativ kompiliert.            |
| **Stufe (Stage)** | Metaprogrammierungsebene: 0 = Laufzeit, 1 = erste Meta-Ebene, N = Meta-Meta-… Jedes `quote` zielt auf Stufe N − 1. |
| **Framework-Axiom** | Ein externes Ergebnis, das über `@framework(identifier, "citation")` postuliert wird. Jede Verwendung erscheint in `verum audit --framework-axioms` — keine versteckten Axiome. |
| **Kernel**    | `verum_kernel` — der vertrauenswürdige Prüfer im LCF-Stil. Jede Taktik, jedes SMT-Backend und jeder Elaborationsschritt erzeugt einen Beweisterm, den der Kernel erneut prüft. **Der einzige Bestandteil von Verums Trusted Computing Base** neben der Rust-Toolchain und registrierten Axiomen. |
| **TCB**       | Trusted Computing Base — die Menge der Komponenten, deren Fehler falsche Theoreme akzeptieren könnten. Für Verum: Rust-Toolchain + `verum_kernel` + registrierte Framework-Axiome. Aufzählbar via `verum audit --framework-axioms`. |

## Lesekonventionen {#reading-conventions}

- Eingezäunte `verum`-Blöcke dienen der Veranschaulichung — manche lassen
  Kontextklauseln oder Verfeinerungen der Übersichtlichkeit halber weg. Vollständige Beispiele sind im Codekommentar mit
  `// complete` markiert.
- Grammatikschnipsel (in EBNF) sind wörtliche Fragmente der [Grammatikreferenz](/de/docs/reference/grammar-ebnf).
- `→` bezeichnet die Kompilier- oder Auswertungsrichtung.
- `⊢` bezeichnet ein Typprüfungsurteil.
- Schichtenannotationen `(layer 2)` an einer Funktion zeigen an, wo im
  sechsschichtigen Stack sie angesiedelt ist.

## Drei Einstiegspunkte in diesen Abschnitt {#three-ways-to-enter-the-section}

- **Systemorientierte Lesende**: beginnen mit
  **[Syntax](/de/docs/language/syntax)** → **[Typen](/de/docs/language/types)**
  → **[Speichermodell](/de/docs/language/memory-model)** → **[Referenzen](/de/docs/language/references)**.
- **Typtheorieorientierte Lesende**: beginnen mit
  **[Typen](/de/docs/language/types)** → **[Verfeinerungstypen](/de/docs/language/refinement-types)**
  → **[Abhängige Typen](/de/docs/language/dependent-types)** → **[Beweis-DSL](/de/docs/language/proof-dsl)**.
- **Nebenläufigkeitsorientierte Lesende**: beginnen mit
  **[Async & Nebenläufigkeit](/de/docs/language/async-concurrency)** →
  **[Kontextsystem](/de/docs/language/context-system)** →
  **[Komuster & Koinduktion](/de/docs/language/copatterns)**.

Die Seiten verweisen aufeinander; es gibt keine strikte lineare Reihenfolge.

## Ein kleinstes wohlgeformtes Programm pro Schicht {#a-smallest-well-formed-program-per-layer}

### Nur Schicht 0–1 — ein Ausdruck {#layer-0-1-only-an-expression}

```verum
fn main() {
    print("hello, world");
}
```

`print` ist eine eingebaute Funktion, die keinen Kontext erfordert; benutzerdefinierte
Effekte (Database, Logger, Clock, …) würden in `using [...]`-Klauseln
erscheinen — siehe Schicht 4 unten.

### Schicht 2 hinzufügen — verfeinerte Typen {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### Schicht 3 hinzufügen — Referenzen {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### Schicht 4 hinzufügen — Effekte {#add-layer-4-effects}

```verum
fn read_config(path: &Path) -> IoResult<Config>
    using [FileSystem]
    where throws(IoError)
{
    let text = fs.read_to_string(path)?;
    Config.parse(&text)
}
```

### Schicht 5 hinzufügen — Meta {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream {
    let fields = @type_fields<T>();
    quote {
        implement Serialize for $T {
            fn write(&self, out: &mut Writer) {
                $[for f in fields { out.write(self.${f.name}); }]
            }
        }
    }
}
```

### Schicht 6 hinzufügen — Beweis {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

Jedes Programm — von `print("hi")` bis zu einem zertifizierten Ledger — ist die
Komposition einer Teilmenge dieser sechs Schichten. Meistern Sie sie in beliebiger Reihenfolge;
kehren Sie zu den anderen zurück, wenn das Problem es erfordert.

## Bereit? {#ready}

Beginnen Sie mit **[Syntax](/de/docs/language/syntax)**.
