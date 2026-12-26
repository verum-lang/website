---
sidebar_position: 1
title: Sprachübersicht
description: Die Übersicht über die Sprachoberfläche von Verum — lexikalische Struktur, Typen, Speicher, Kontexte, Berechnungseigenschaften, Metaprogrammierung und Beweise.
locale: "de"
canonicalId: "language/overview"
canonicalSha256: "3a5cc3262e843e16"
slug: "/de/docs/language/overview"
---

# Sprachreferenz — Übersicht {#language-reference-overview}

Dieser Abschnitt ist die **normative Beschreibung** der Sprachoberfläche von
Verum. Wo sich dieser Abschnitt und die [Grammatikreferenz](/de/docs/reference/grammar-ebnf)
widersprechen, hat die Grammatik Vorrang — alles hier Dokumentierte entspricht einer
Produktion in der Grammatik.

Wenn Sie neu bei Verum sind, lesen Sie
**[Mental Model & Rosetta Stone](/de/docs/getting-started/mental-model)**
für eine 5-minütige Gegenüberstellung der zentralen Paradigmenwechsel oder machen Sie
die praxisnahe **[Einführung → Tour](/de/docs/getting-started/tour)**. Kehren Sie
jederzeit hierher zurück, wenn Sie die genauen Regeln hinter einem Sprachmerkmal
nachschlagen möchten.

## Die sieben konzentrischen Schichten der Sprache {#the-seven-concentric-layers-of-the-language}

Die konkrete Syntax von Verum baut sich in **sieben** konzeptionellen Schichten
auf (Schicht 0 bis Schicht 6). Jede Schicht ist orthogonal, und jede Schicht fügt
eine präzise Art von Bedeutung hinzu.

| Schicht | Name                                     | Repräsentative Formen                                                |
|---------|------------------------------------------|----------------------------------------------------------------------|
| **6**   | Beweis-DSL                               | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists`             |
| **5**   | Meta                                     | `meta fn`, `quote { … }`, `@`-Makros, `@cfg`, Splices                |
| **4**   | Kontexte, Eigenschaften & Capabilities   | `using [...]`, `provide`, `with [...]`, `throws(...)`, `pure fn`, `@verify` |
| **3**   | Speicher                                 | Value-Copy-Standard, `affine` / `linear`, `&T`, `&checked T`, `&unsafe T`, CBGR |
| **2**   | Typen                                    | Verfeinerung, abhängig, Protokoll, HKT, Generics                     |
| **1**   | Ausdrücke                                | Kontrollfluss, Pattern Matching, Closures, Comprehensions            |
| **0**   | Lexikalisch                              | Literale, Bezeichner, Operatoren, 3 fest reservierte Schlüsselwörter |

```mermaid
flowchart BT
    L0["Schicht 0 — Lexikalisch<br/><i>Literale · Bezeichner · 3 fest reservierte Schlüsselwörter</i>"]
    L1["Schicht 1 — Ausdrücke<br/><i>Kontrollfluss · Pattern Match · Closures</i>"]
    L2["Schicht 2 — Typen<br/><i>Verfeinerung · abhängig · Protokoll · HKT</i>"]
    L3["Schicht 3 — Speicher<br/><i>Copy-by-Value · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["Schicht 4 — Kontexte, Eigenschaften & Capabilities<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["Schicht 5 — Meta<br/><i>meta fn · quote · @-Makros · @cfg</i>"]
    L6["Schicht 6 — Beweis-DSL<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

Sie können in jeder Schicht produktiven Verum-Code schreiben. Die Schichten 0–1
bieten Ihnen eine saubere, ausdrucksorientierte Systemsprache mit
Copy-by-Value-Standards und ohne Borrow-Checker-Kämpfe am ersten Tag. Fügen Sie
Schicht 2 für stärkere Invarianten hinzu, Schicht 3 für Zero-Cost-Referenzkontrolle
und `affine`/`linear`-Ressourcen sowie Schicht 4 für explizite
Laufzeit-Dependency-Injection (`using [...]`) und Capability-Abschwächung
(`with [...]`). Die Schichten 5–6 sind optional — Sie zahlen nur für das, was Sie nutzen.

## Die richtige Abstraktion wählen {#choosing-the-right-abstraction}

| Bedarf | Konstrukt | Syntaxbeispiel |
|---|---|---|
| Benannte Datenfelder (`struct`) | Record-Typ | `type User is { id: Int, name: Text };` |
| Abgeschlossene Menge von Alternativen (`enum` / ADT) | Summentyp | `type State is Idle \| Running(Int);` |
| Kostenfreier eigenständiger Domänen-Wrapper | Newtype | `type UserId is (Int);` |
| Durch ein Prädikat eingeschränkter Wert | Verfeinerungstyp | `type Port is Int { self >= 1 && self <= 65535 };` |
| Ressource, die nicht stillschweigend dupliziert oder verworfen werden darf | `affine`- / `linear`-Typ | `type affine FileHandle is { fd: Int };` |
| Polymorpher Verhaltensvertrag | Protokoll | `type Hash is protocol { fn hash(&self) -> Int; };` |
| Laufzeit-Dependency-Injection (mockbar, bereichsgebunden) | Kontext + `using` / `provide` | `fn load() using [Database, Logger]` |
| Methoden-/Autoritätsabschwächung zur Kompilierzeit | Capability-Einschränkung | `conn: Connection with [Read]` |

:::info{title="Kontexte vs. Berechnungseigenschaften (keine algebraischen Effekte)"}
Verum trennt bewusst **Laufzeit-Dependency-Injection** von
**Kompilierzeit-Seiteneffekt-Tracking** und verwendet **keine** algebraischen
Effekte:

| Mechanismus | Syntax | Was er modelliert | Phase |
|-------------|--------|-------------------|-------|
| **Kontextsystem** | `context`, `provide`, `using [...]` | Austauschbare Laufzeitabhängigkeiten (`Database`, `Logger`, `FileSystem`, `Clock`) | Laufzeit (explizite DI) |
| **Berechnungseigenschaften** | Automatisch inferiert (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, …); geprüft durch `pure fn` | Seiteneffekte, die in einem Funktionsrumpf und seinen Aufrufzielen beobachtet werden | Kompilierzeit (`0 ns`) |

Vermischen Sie niemals beides: `using [...]` listet auf, *welche Dienste zur
Laufzeit bereitgestellt werden müssen*, während Berechnungseigenschaften beschreiben,
*welche Operationen eine Funktion nach Compiler-Inferenz ausführt*.
:::

## Seiten in diesem Abschnitt {#pages-in-this-section}

### Lexikalische und syntaktische Struktur {#lexical-syntactic-structure}

- **[Syntax](/de/docs/language/syntax)** — die lexikalische und syntaktische Gestalt
  eines Verum-Programms: Schlüsselwörter, Literale, Operatoren, Pfade, Verträge
  und Top-Level-Elemente.
- **[Getaggte Literale](/de/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#` und andere Tags mit Grammatikvalidierung zur Kompilierzeit.

### Das Typsystem {#the-type-system}

- **[Typen](/de/docs/language/types)** — vereinheitlichte `type ... is`-Grammatik:
  Primitive, Records, Varianten, Tupel, Arrays, Slices, Funktionen,
  Generics und Capability-Typen.
- **[Verfeinerungstypen](/de/docs/language/refinement-types)** — prädikatives
  Subtyping, geprüft durch SMT zur Kompilierzeit.
- **[Abhängige Typen](/de/docs/language/dependent-types)** — Σ-Typen,
  abhängige Funktionsparameter, kubische Pfadtypen und wertindizierte
  Typfamilien.
- **[Linearität](/de/docs/language/linearity)** — `linear`- und `affine`-Typen
  für Genau-einmal- und Höchstens-einmal-Ressourcen, zur Kompilierzeit ohne
  Laufzeitkosten durchgesetzt.
- **[Universen](/de/docs/language/universes)** — die `Type(n)` / `Prop`-Hierarchie,
  Beweisirrelevanz, Universumspolymorphie und Level-Arithmetik (`max`).
- **[Row-Polymorphie](/de/docs/language/row-polymorphism)** — offene Record-Typen
  `{ x: Int | r }` und aktuelle Implementierungsgrenzen.
- **[Tensortypen](/de/docs/language/tensor-types)** — formtypisierte
  CPU-Tensoren (`tensor<3, 224, 224> Float32`) mit Shape- und
  Broadcast-Prüfung zur Kompilierzeit sowie dynamisch zur Laufzeit geformte
  `Tensor<Float32>` in `core.math.tensor`.
- **[Protokolle](/de/docs/language/protocols)** — die Schnittstellen von Verum:
  Methoden, assoziierte Typen, GATs, Spezialisierung und negative Bounds.
- **[Generics](/de/docs/language/generics)** — Typparameter, Bounds,
  Kind-Annotationen, Rang-2-Funktionen, HKT und Universumspolymorphie.
- **[Typeigenschaften](/de/docs/language/type-properties)** — Typ-Metadaten zur
  Kompilierzeit: `T.size`, `T.alignment`, `T.stride`, `T.name`.
- **[Capability-Typen](/de/docs/language/capability-types)** —
  `Database with [Read]`, Abschwächung von Zugriffskontrollen auf Typebene.

### Codeorganisation {#code-organisation}

- **[Funktionen](/de/docs/language/functions)** — Definitionen, Modifikatoren
  (`pure`, `meta`, `async`, `cofix`, `unsafe`), Berechnungseigenschaften,
  Generatoren (`fn*`), `throws(...)`, `using [...]` und Vertragsklauseln
  (`requires`, `ensures`, `where ensures`).
- **[Patterns](/de/docs/language/patterns)** — die vollständige Pattern-Grammatik:
  Literale, Wildcards, Varianten, Records, Slices, Bereiche, `is`-Typtests,
  Or/And-Patterns und Guard-Patterns.
- **[Aktive Patterns](/de/docs/language/active-patterns)** — benutzerdefinierte
  Pattern-Matcher: total `Even()`, parametrisiert `InRange(0, 100)()`,
  partiell `ParseInt()(n)`.
- **[Destrukturierung](/de/docs/language/destructuring)** — Patterns links von
  `let`, Zuweisungen und Parametern; `let else`- und `if let`-Ketten.
- **[Comprehensions](/de/docs/language/comprehensions)** — Listen-, Stream-,
  Map-, Set- und Generator-Comprehensions mit einheitlicher Klauselsyntax.
- **[Quantoren](/de/docs/language/quantifiers)** — `forall`- und `exists`-Ausdrücke
  für Spezifikationen und Beweise.
- **[Copatterns & Koinduktion](/de/docs/language/copatterns)** — `cofix`-Funktionen,
  unendliche Daten über Beobachtungen und Produktivität.

### Speicher {#memory}

- **[Speichermodell](/de/docs/language/memory-model)** — Copy-by-Value-Standards,
  `Heap<T>` / `Shared<T>`, `affine` / `linear` Eigentümerschaft,
  Value-Copy-Tiefe und Allokator-Architektur.
- **[Referenzen](/de/docs/language/references)** — das dreistufige
  Referenzsystem `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/de/docs/language/cbgr)** — Capability-basierte Generationenreferenzen:
  die Laufzeitmaschinerie hinter Stufe 0.

### Module und Kontexte {#modules-contexts}

- **[Module](/de/docs/language/modules)** — `mount`, Sichtbarkeitsstufen,
  Kohärenz und Cogs.
- **[Kontextsystem](/de/docs/language/context-system)** — `context`,
  `provide`, `layer` und `using [...]`-Dependency-Injection: negative,
  bedingte, transformierte und aliaste Kontexte; Kontextgruppen.

### Berechnung {#computation}

- **[Async & Nebenläufigkeit](/de/docs/language/async-concurrency)** —
  `async` / `.await`, `select`, `nursery`, `spawn`, `yield`,
  `for await`, Stream-Kombinatoren und strukturierte Nebenläufigkeit.
- **[Fehlerbehandlung](/de/docs/language/error-handling)** — `Result<T, E>`,
  typisiertes `throws(...)`, `try` / `recover` / `finally`, `defer` /
  `errdefer` und `let else`.
- **[Metaprogrammierung](/de/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, N-stufiges Splicing, Token-Bäume und benutzerdefinierte
  Makros über das `@`-Präfix.
- **[Beweis-DSL](/de/docs/language/proof-dsl)** — Theoreme, Lemmata,
  Taktiken, Kalkulationsbeweise sowie `by auto` / `by smt`.

### Grenzen {#boundaries}

- **[Attribute](/de/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, `@specialize` und das vollständige Attribut-Vokabular.
- **[FFI](/de/docs/language/ffi)** — `extern "C"`-Blöcke und `ffi { ... }`-Grenzen
  mit Speicherzugriffsverträgen (`memory_effects`), Thread-Sicherheit,
  Fehlerprotokollen und Eigentümerschaft.

## Zuordnung von Seiten zur Grammatik {#relating-pages-to-grammar}

Jede Seite in diesem Abschnitt entspricht Produktionen in der
[Grammatikreferenz](/de/docs/reference/grammar-ebnf):

| Sprachmerkmal                          | Seite                       | Grammatikabschnitt und Produktionen |
|----------------------------------------|-----------------------------|-------------------------------------|
| Lexikalische Schicht                   | Syntax, Getaggte Literale   | §1 (lexikalische Grammatik) |
| Kerntypen                              | Typen                       | §2.3 (`type_def`), §2.8 (`type_expr`) |
| Verfeinerungsprädikate                 | Verfeinerungstypen          | §2.3 (`type_refinement`) |
| Σ-Typen, abhängige Parameter, Pfade    | Abhängige Typen             | §2.3 (`sigma_bindings`), §2.8 (`callable_input`, `path_type_expr`, `dependent_app_type`) |
| Linearität (`linear`, `affine`)        | Linearität                  | §2.3 (`linearity_qualifier`) |
| Universumshierarchie                   | Universen                   | §2.4.1 (`universe_type`, `universe_level_expr`) |
| Row-Polymorphie                        | Row-Polymorphie             | §2.8 (`record_type`) |
| Tensortypen & -literale                | Tensortypen                 | §2.8 (`generic_type`), §2.12 (`tensor_literal_expr`) |
| Protokolle                             | Protokolle                  | §2.3 (`protocol_def`), §2.5, §2.18 |
| Generics, Bounds                       | Generics                    | §2.4, §2.4.1–2.4.8 |
| `T with [Read]`                        | Capability-Typen            | §2.8 (`capability_type`) |
| Funktionen                             | Funktionen                  | §2.4 (`function_def`, `throws_clause`, `function_contract_clause`) |
| Pattern-Grammatik                      | Patterns                    | §2.14 |
| Aktive Patterns                        | Aktive Patterns             | §2.14 (`active_pattern`), §2.14.1 (`pattern_def`) |
| `forall` / `exists`                    | Quantoren                   | §2.19.9 |
| Comprehensions & Streams               | Comprehensions              | §2.11 (`stream_expr`), §2.12 (`comprehension_expr`) |
| Copatterns                             | Copatterns                  | §2.4 (`copattern_body`) |
| Dreistufige Referenzen                 | Referenzen, CBGR            | §2.8 (`managed_reference_type`, `checked_reference_type`, `unsafe_reference_type`) |
| Module und Sichtbarkeit                | Module                      | §2.1, §2.2 |
| Kontextsystem                          | Kontextsystem               | §2.1 (`layer_def`), §2.4 (`context_clause`), §2.6 |
| Async, nursery, select                 | Async & Nebenläufigkeit     | §2.12.1.1, §2.12.2, §2.12.3 |
| `try` / `recover` / `finally`          | Fehlerbehandlung            | §2.12.1, §2.13 |
| `meta fn`, `quote`, Splices            | Metaprogrammierung          | §2.4, §2.12.0.1, §2.16 |
| Theoreme, Taktiken, Calc               | Beweis-DSL                  | §2.19 |
| `@derive`, `@verify`, usw.             | Attribute                   | §2.1 (`attribute_item`) |
| FFI                                    | FFI                         | §2.7 (`ffi_declaration`, `extern_block`) |

## Kernvokabular {#core-vocabulary}

| Begriff                    | Bedeutung |
|----------------------------|-----------|
| **Element (Item)**         | Top-Level-Deklaration: Funktion, Typ, `implement`, `const`, `static`, `module`, `context`, `layer`, `ffi`, `pattern`, `theorem`, `axiom` oder attributiertes Element. |
| **Verfeinerung**           | Ein an einen Typ angehängtes Prädikat (`Int { self >= 0 }`). Jeder Wert des Typs muss es erfüllen; wird bei Verifikation statisch durch SMT geprüft. |
| **Protokoll**              | Eine Schnittstelle: eine Menge von Methoden-, assoziierten Typ-, Konstanten- und Axiom-Signaturen. Implementiert mit `implement ... for ...`. |
| **Kontext**                | Eine typisierte Laufzeitabhängigkeit, deklariert über `context` und injiziert über `provide` / `using [...]`. Explizit; keine versteckten globalen Zustände. |
| **Berechnungseigenschaft** | Eine zur Kompilierzeit inferierte Seiteneffekt-Klassifikation (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`, …), verfolgt mit `0 ns` Laufzeitkosten. Getrennt vom Kontextsystem. |
| **Capability**             | Eine Berechtigung auf Typebene (`Database with [Read, Write]`), die durch monotone Abschwächung einschränkt, welche Methoden auf einem Wert aufgerufen werden dürfen. |
| **Cog**                    | Ein Paket — eine verteilbare Einheit von Verum-Code mit einem `verum.toml`-Manifest. |
| **Stufe (Tier)**           | Eine Stufe im dreistufigen Referenzmodell: `&T` (Stufe 0), `&checked T` (Stufe 1), `&unsafe T` (Stufe 2). |
| **CBGR**                   | Capability-basierte Generationenreferenzen — der Standardmechanismus für Speichersicherheit in Verum (`< 15 ns` Ziel-Prüfbudget; entfällt auf `0 ns`, wenn die Escape-Analyse zu `&checked T` heraufstuft). |
| **VBC**                    | Verum Bytecode — die vereinheitlichte IR der Sprache, direkt interpretiert oder über LLVM in nativen Maschinencode abgesenkt. |
| **Stage (Stufe)**          | Metaprogrammierungsstufe: `0` = Laufzeit, `1` = `meta fn`, `N` = `meta(N) fn`. Jedes `quote` zielt auf Stufe `N − 1`. |
| **Framework-Axiom**        | Ein externes Resultat, das über `@framework(identifier, "citation")` postuliert wird. Jede Verwendung erscheint in `verum audit --framework-axioms` — keine versteckten Axiome. |
| **Kernel**                 | `verum_kernel` — der vertrauenswürdige Beweisprüfer im LCF-Stil. Jede Taktik, jedes SMT-Backend und jeder Elaborationsschritt erzeugt einen Beweisterm, den der Kernel erneut prüft. **Der einzige Verifizierer in Verums Trusted Computing Base** neben der Host-Toolchain und registrierten Framework-Axiomen. |
| **TCB**                    | Trusted Computing Base — die Menge der Komponenten, deren Fehler falsche Theoreme akzeptieren könnten: Host-Toolchain + `verum_kernel` + registrierte Framework-Axiome (auflistbar über `verum audit --framework-axioms`). |

## Lesekonventionen {#reading-conventions}

- `verum`-Codeblöcke dienen der Veranschaulichung — manche lassen umgebende
  Deklarationen oder Kontextklauseln der Kürze halber weg. Vollständige Beispiele
  sind mit `// complete` markiert.
- Grammatik-Ausschnitte (in EBNF) sind Fragmente der
  [Grammatikreferenz](/de/docs/reference/grammar-ebnf).
- `→` bezeichnet die Kompilierungs- oder Auswertungsrichtung.
- `⊢` bezeichnet ein Typprüfungsurteil.
- Schicht-Annotationen `(Schicht 2)` geben an, wo im siebenschichtigen Stapel
  ein Merkmal angesiedelt ist.

## Drei Einstiegswege in diesen Abschnitt {#three-ways-to-enter-the-section}

- **Systemorientierte Leser**: Beginnen Sie mit
  **[Mental Model & Rosetta Stone](/de/docs/getting-started/mental-model)**
  → **[Syntax](/de/docs/language/syntax)** → **[Typen](/de/docs/language/types)**
  → **[Speichermodell](/de/docs/language/memory-model)** → **[Referenzen](/de/docs/language/references)**.
- **Typtheorie-orientierte Leser**: Beginnen Sie mit
  **[Typen](/de/docs/language/types)** → **[Verfeinerungstypen](/de/docs/language/refinement-types)**
  → **[Abhängige Typen](/de/docs/language/dependent-types)** → **[Beweis-DSL](/de/docs/language/proof-dsl)**.
- **Nebenläufigkeitsorientierte Leser**: Beginnen Sie mit
  **[Async & Nebenläufigkeit](/de/docs/language/async-concurrency)** →
  **[Kontextsystem](/de/docs/language/context-system)** →
  **[Copatterns & Koinduktion](/de/docs/language/copatterns)**.

Die Seiten verweisen wechselseitig aufeinander; es gibt keine strikte lineare Reihenfolge.

## Ein kleinstes wohlgeformtes Programm pro Schicht {#a-smallest-well-formed-program-per-layer}

### Schichten 0–1 — Ausdrücke und eingebaute Funktionen {#layers-0-1-expressions-and-built-ins}

```verum
fn main() {
    print("hello, world");
}
```

`print` ist eine eingebaute Funktion, die keinen Kontext benötigt; Laufzeitabhängigkeiten
(`Database`, `Logger`, `Clock`, …) werden explizit in `using [...]`-Klauseln
deklariert — siehe Schicht 4 unten.

### Schicht 2 hinzufügen — Verfeinerungstypen {#add-layer-2-refined-types}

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

### Schicht 4 hinzufügen — Kontexte und Capabilities {#add-layer-4-contexts-and-capabilities}

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

Hier deklariert `using [FileSystem]` die Laufzeitabhängigkeit (Kontextsystem),
`throws(IoError)` deklariert die typisierte Fehlergrenze, und der Compiler inferiert
separat Berechnungseigenschaften zur Kompilierzeit (`IO`, `Fallible`) ohne
Laufzeit-Overhead.

### Schicht 5 hinzufügen — Meta {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
            }
        }
    }
}
```

### Schicht 6 hinzufügen — Beweise {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

Jedes Programm — von `print("hi")` bis hin zu einem formal verifizierten System —
ist die Komposition einer Teilmenge dieser sieben Schichten. Lernen Sie sie in der
Reihenfolge, die Ihr Projekt benötigt.

## Bereit? {#ready}

Sehen Sie sich die schnelle Syntax-Übersicht in
**[Mental Model & Rosetta Stone](/de/docs/getting-started/mental-model)** an
oder steigen Sie direkt in **[Syntax](/de/docs/language/syntax)** ein.
