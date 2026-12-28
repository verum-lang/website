---
sidebar_position: 4
title: Vergleiche
description: Wie sich Verum gegenüber Rust, OCaml, Swift, Idris, Dafny und F* positioniert.
locale: "de"
canonicalId: "foundations/comparisons"
canonicalSha256: "bbc4b8098ac2a3b4"
slug: "/de/docs/foundations/comparisons"
---

# Wie Verum im Vergleich abschneidet {#how-verum-compares}

Eine Einordnung gegenüber den Sprachen, deren Ideen Verum aufgreift und
deren Nutzerinnen und Nutzer Verum am ehesten ansprechen dürfte. Die
Positionierungen sind ehrlich: Wenn eine konkurrierende Sprache für eine
Aufgabe die richtige Wahl ist, spricht diese Seite das offen aus.

## Schnellstart {#quick-start}

Erleben Sie Verums charakteristische Kombination — semantische Typen, Verfeinerungsbedingungen und explizite Dependency Injection über `using [...]` — in einem einzigen kurzen Programm:

```verum
/// Verum's distinct combination in one compact program: semantic types, refinement, and explicit context DI.
context Ticker {
    fn now_ms(&self) -> Int;
}

type FixedTicker is { ms: Int };

implement FixedTicker {
    fn now_ms(&self) -> Int { self.ms }
}

type PositiveBudget is Int{> 0};

fn remaining_ms(deadline: Int, budget: PositiveBudget) -> Int using [Ticker] {
    let elapsed = Ticker.now_ms();
    if deadline > elapsed { deadline - elapsed } else { budget }
}

fn main() {
    provide Ticker = FixedTicker { ms: 100 };
    let rem = remaining_ms(250, 50);
    assert_eq(rem, 150);
    print(f"remaining_ms={rem}");
}
```

## Schnellauswahl: Welche Sprache für welchen Anwendungsfall {#which-language-for-which-workload}

| Anwendungsfall | Passendste Wahl | Begründung |
|---|---|---|
| Verifizierte Systemdienste, APIs, Parser, DB-/Krypto-Engines ohne Lebensdauer-Annotationen | **Verum** | Natives LLVM-AOT + CBGR-Sicherheit + First-Class-Verfeinerungen, Kontexte und graduelle SMT-Verifikation |
| Harte Echtzeit / Kernel-Code, der heute ein ausgereiftes Borrow-Checker-Ökosystem erfordert | **Rust** | Ausgereiftes `crates.io`-Ökosystem und praxiserprobte Borrow-Checker-Toolchain |
| Apple-Plattform-Apps und UI-Frameworks | **Swift** | Native Cocoa-/SwiftUI-Integration und Apple-SDK-Werkzeuge |
| Maschinengeprüfte reine Mathematik & interaktives Theorembeweisen im Fokus | **Lean 4 / Idris 2 / F\*** | Spezialisierte Beweisassistenten-Ökosysteme und Taktik-Bibliotheken |
| Lehre oder eigenständige Algorithmenverifikation ohne native System-I/O | **Dafny** | Leichtgewichtige, verifikationsorientierte Sprache für verwaltete Laufzeitumgebungen |

## Kurzübersicht {#tl-dr-table}

| Merkmal / Aspekt                     | Verum                | Rust          | Swift             | OCaml             | Haskell      | Idris 2      | Dafny        | F\*         |
|--------------------------------------|----------------------|---------------|-------------------|-------------------|--------------|--------------|--------------|-------------|
| Verfeinerungstypen                   | First-Class          | nein          | nein              | nein              | über TH/LH   | nein         | ja           | ja          |
| Abhängige Typen                      | Σ/Π; Pfade†          | Const-Generics| nein              | GADTs             | Promoted Kinds / Typfamilien | ja | eingeschränkt | ja       |
| SMT-gestützt                         | ja (geroutet)        | über kani     | nein              | nein              | LH (extern)  | nein         | ja           | ja          |
| Ownership / Borrowing                | dreistufig + CBGR    | Borrow-Checker| ARC               | nein              | nein         | linear opt.  | GC           | F\*→C       |
| Lebensdauern in Signaturen           | nein                 | ja            | nein              | nein              | nein         | nein         | nein         | nein        |
| Seiteneffekte / Abhängigkeiten in Signatur | Kontexte (`using`) + `throws` + inferierte Berechnungseigenschaften (keine algebraischen Effekte) | nein* | throws | Effekte (OCaml 5) | IO / Effekttypen | Effekte | Spezifikationen | Effekte |
| First-Class Async                    | ja                   | ja            | ja                | ja (OCaml 5)      | IO           | nein         | nein         | nein        |
| Strukturierte Nebenläufigkeit (`nursery`) | eingebaut       | tokio-Crate   | Task Groups       | lwt / eio         | stm          | nein         | nein         | nein        |
| Capability-basierte Abschwächung     | eingebaut            | nein          | nein              | nein              | nein         | nein         | nein         | nein        |
| Semantisch ehrliche Stdlib-Namen     | ja                   | `Vec` usw.    | `Array` usw.      | `list` / `array`  | `[]`         | `List`       | `seq` usw.   | `list`      |
| Reservierte Schlüsselwörter          | 3 Kernschlüsselwörter (54 in Bindungsposition nicht bindbar)‡ | 52 | 70+ | 42 | ~50 | ~40 | ~50 | ~40 |
| Getaggte Literale (`sql#`, `rx#`)    | 40+ eingebaut§       | nein          | nein              | nein              | TH           | nein         | nein         | nein        |
| Zero-Cost-Standard für Sicherheit    | Stufe 1 automatisch  | debug_assert  | ARC-Elision       | —                 | —            | linear opt.  | —            | —           |
| Nativ-Binärdatei über LLVM           | ja                   | ja            | ja                | ja (flambda)      | GHC→LLVM     | LLVM-Backend | —            | Extract→C   |
| Beweiszertifikate                    | ja (cert-Strategie)  | nein          | nein              | nein              | LH (extern)  | ja           | nein         | ja          |
| Kubische HoTT / Pfade                | CoreTerm-Fragment†   | nein          | nein              | nein              | nein         | nein         | nein         | nein        |

\* Rust signalisiert Asynchronität über `async fn` und Reinheit über
`const fn`, besitzt aber keine First-Class-*Effekt*-Annotation, die IO,
Zustand usw. abdeckt.

† Verums umfassenderes `CoreTerm` repräsentiert kubische und
Pfad-Operationen. Der minimale `.vproof`-Kalkül unterstützt Π/Σ und deren
Identitätstyp-Fragment; er prüft keine beliebigen kubischen Herleitungen.
Quell-Elaboration, Beweisexport und Ausführungsabdeckung müssen getrennt
bewertet werden. Siehe die
[Referenz zur Kernel-Grenze](../architecture/trusted-kernel.md).

‡ Nur 3 Schlüsselwörter (`let`, `fn`, `is`) sind überall als Kernschlüsselwörter
reserviert, aber der Parser weist in Variablenbindungspositionen 54
Schlüsselwort-Tokens zurück. Siehe
[Schlüsselwort-Referenz](/de/docs/reference/keywords).

§ Die aktive Tabelle für zusammengesetzte Literale (`LiteralKind::Composite`)
bildet 70 Tag-Schreibweisen auf 43 verschiedene Zieltypen ab, von denen 16
derzeit Deklarationen in `core/` besitzen; siehe die Warnung unter
[Verum vs. Rust](#verum-vs-rust).

---

## Verum vs. Rust {#verum-vs-rust}

**Gemeinsame DNA**: Systemfokus, starke Typen, keine GC-Pausen, Ownership,
Zero-Cost-Abstraktionen, LLVM-Codegenerierung.

### Worin sich Verum unterscheidet {#where-verum-differs}

**Verfeinerungstypen sind First-Class.** `Int { self > 0 }` ist ein Typ,
kein zur Laufzeit geprüfter Newtype. Rusts nächste Entsprechungen sind
`typed-builder`, Laufzeit-`assert!` oder externe Werkzeuge wie
[`kani`](https://model-checking.github.io/kani/) und
[`creusot`](https://github.com/creusot-rs/creusot).

**Abhängige Typen.** `type SizedVec is n: Int, data: [Int; n];` drückt
„Länge `n`, Nutzlast aus genau `n` `Int`-Werten“ aus — der Compiler kann
Indexzugriffe als sicher beweisen. Rust bietet Const-Generics mit
deutlichen Einschränkungen (keine abhängigen Rückgabetypen, keine
Interaktion mit Verfeinerungen).

**SMT-gestützte Verifikation als Compiler-Phase.** Verum integriert ein
SMT-Backend als First-Class-Kompilierungsphase; `@verify(formal)` ist Teil
der Grammatik, kein Hook für externe Werkzeuge. (Die Implementierung leitet
Verifikationspflichten an Solver-Adapter hinter einem Capability-Router weiter.)
In Rust leben SMT-basierte Prüfungen in externen Tools, die den Quellcode neu
parsen.

**Dreistufige Referenzen.** Verum kennt `&T` (verwaltet, CBGR-geprüft,
`< 15 ns` Entwurfsbudget), `&checked T` (vom Compiler bewiesen, 0 ns) und
`&unsafe T` (von der Entwicklerin bzw. vom Entwickler bewiesen, 0 ns).
Rust hat `&T` (Borrow-Checker-geprüft, 0 ns) und `unsafe` (manuell
bewiesen). Rusts einzelne Stufe ist auf Quellebene restriktiver — CBGR
lässt Muster zu, die Rusts Borrow-Checker ablehnt. Rusts einzelne Stufe
ist dafür auch einfacher.

**Keine Lebensdauern in Signaturen.** Der Generationszähler von CBGR
(Capability-basierte Generationenreferenzen) absorbiert den Großteil
dessen, was Lebensdauern kodieren. `fn head<T>(xs: &List<T>) -> &T` — ganz
ohne `'a`. Das vereinfacht Signaturen und macht generischen Code höherer
Ordnung deutlich leichter zu schreiben. Der Preis dafür ist die
CBGR-Laufzeitprüfung (Stufe 0).

**Semantisch ehrliche Standardbibliotheksnamen.** `List`, `Text`, `Map` —
nicht `Vec`, `String`, `HashMap`. Siehe
[Semantische Ehrlichkeit](/de/docs/foundations/semantic-honesty).

**`@`-Präfix-Makros, kein `!`-Suffix.** `@derive(Clone)` ersetzt
`#[derive(Clone)]`. `print("x")` ist eine gewöhnliche Funktion. `f"{x}"`
ist ein Literal, kein Makro. Siehe
[Metaprogrammierung](/de/docs/language/meta/overview).

**Explizite Kontexte.** `using [Database, Logger]` ersetzt impliziten
Umgebungszustand, Thread-Locals und `once_cell`-Globals. Siehe
[Kontextsystem](/de/docs/language/context-system).

**Capability-Typen.** `Database with [Read]` ist ein Subtyp von
`Database` — eine Funktion, die nur Lesezugriff benötigt, kann keine
Schreibvorgänge ausführen, nachgewiesen auf Typebene. In Rust gibt es kein
Äquivalent.

**Getaggte Literale sind in die Sprache eingebaut, nicht angeflanscht.**
`sql#"..."`, `json#"..."`, `rx#"..."`, `url#"..."`, `d#"2026-04-17"`
werden vom Compiler selbst lexikalisch analysiert und typisiert; Rusts
nächste Entsprechungen sind externe Makros und `proc-macro`-gestützte
Validierung pro Crate.

:::warning{title="Die meisten davon liefern noch keinen nutzbaren Wert"}

Auf dem aktiven `LiteralKind::Composite`-Pfad erkennt der Compiler 70
Tag-Schreibweisen, die auf 43 verschiedene Typen abgebildet werden, und
**16 dieser Typen existieren in `core/` — 27 nicht**. `d#"2026-04-17"` hat
den Typ `DateTime` und `url#"..."` hat den Typ `Uri`, von denen `core/`
keinen deklariert, sodass sich darauf nichts aufrufen lässt; `sql#"..."`
hat den Typ `SqlQuery`, der ebenfalls fehlt. Bei Tags mit vorhandenen
Trägertypen wird `sh#"..."` (`sh`/`shell`/`bash`) direkt mit
Argument-Escaping zu `ShellCommand.new(...)` abgesenkt, während die
meisten anderen Tags zur Laufzeit weiterhin einfachen Text speichern —
mit dokumentierten Konsequenzen unter
[cookbook/regex](/de/docs/cookbook/regex).

Drei der fünf in diesem Absatz genannten Formen gehören zu dieser Gruppe
ohne Typdeklaration. Jede davon lässt sich auf dieselbe Weise überprüfen
— die Antwort ist der vollständige Test:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b'  core/ --include='*.vr'
grep -rnE '^ *(public |pub )?type +JsonValue\b' core/ --include='*.vr'
```

Der erste Aufruf gibt nichts aus, der zweite gibt eine Deklaration aus.
Die obige Anzahl ist real und das Lexing ist real; der typisierte Wert am
Ende existiert meistens noch nicht.
:::

### Wann Rust die richtige Wahl ist {#when-rust-is-the-right-call}

- Sie benötigen heute das crates.io-Ökosystem.
- Sie entwickeln `no_std`-Embedded-Software, wo Rust bereits ausgereift
  ist.
- Ihr Team ist bereits tief in Rust eingearbeitet und das Projekt wird
  nicht wesentlich von Verfeinerungstypen profitieren.
- Sie wünschen sich ein einfacheres Typsystem, das dennoch Ownership-Fehler
  abfängt.

---

## Verum vs. Swift {#verum-vs-swift}

**Gemeinsame DNA**: ARC-artige Referenzzählung verfügbar (`Shared<T>`),
`throws`-Klauseln an Funktionen, Pattern Matching, Protokolle.

### Worin sich Verum unterscheidet {#where-verum-differs-1}

- **Dreistufige Referenzen vs. einheitliches ARC.** Verums Stufe 0 ist
  CBGR (nicht ARC); `Shared<T>` existiert, ist aber opt-in.
- **Verfeinerungstypen.** Swift besitzt keine.
- **Typabstraktion und Abhängigkeit.** Swifts `some P` verbirgt einen
  konkreten Typ, bewahrt aber dessen Identität; `any P` ist ein
  existentieller Container, dessen zugrunde liegender Typ variieren kann.
  Keines von beiden darf mit Verums wert-indizierten Π/Σ-Konstrukten
  gleichgesetzt werden. Es sind unterschiedliche Mechanismen, keine
  Stärke-Hierarchie. Siehe
  [Swifts opake und geboxte Protokolltypen](https://docs.swift.org/latest/documentation/the-swift-programming-language/opaquetypes/).
- **SMT-Verifikation.** Swift besitzt keine.
- **Semantisch ehrliche Stdlib.** Swifts `Array`, `String`, `Dictionary`
  sind eher operational-ehrlich.
- **3 reservierte Kernschlüsselwörter.** Swift hat 70+; Verum reserviert 3
  Kernschlüsselwörter (`let`, `fn`, `is`), während 54 Schlüsselwort-Tokens in
  Variablenbindungsposition nicht bindbar sind (siehe
  [Schlüsselwort-Referenz](/de/docs/reference/keywords)).

### Wann Swift die richtige Wahl ist {#when-swift-is-the-right-call}

- iOS- / macOS-Entwicklung.
- Sie möchten die Vorhersagbarkeit von ARC und das Apple-Ökosystem.

---

## Verum vs. OCaml {#verum-vs-ocaml}

**Gemeinsame DNA**: Syntaktische Wurzeln in der ML-Familie, Varianten mit
Pattern Matching, Typinferenz, schnelle Kompilierung,
funktional-orientierte Ausdruckskraft.

### Worin sich Verum unterscheidet {#where-verum-differs-2}

- **Ownership und Referenzen.** OCaml verwendet einen einheitlichen GC;
  Verum nutzt drei Referenzstufen ohne GC.
- **Verfeinerungstypen.** OCaml besitzt keine.
- **Abhängige Typen.** OCaml hat GADTs, aber keine Σ/Π/Pfad-Typen.
- **Algebraische Effekte vs. Kontexte.** OCaml 5 besitzt Algebraic Effects mit fortsetzbaren
  Handlern und faserbasiertem Stack-Switching. Verum bietet
  **Capability-basierte Kontexte** (`using [...]`) plus explizites
  `throws` — eine bewusst leichtgewichtigere Alternative. Kontexte sind
  Vtable-Dispatch auf Task-lokalem Speicher (~5–30 ns); sie unterstützen
  kein `resume`, zahlen aber auch nicht bei jedem Aufruf die Kosten einer
  Effektoperation. Der Zielkonflikt wird ausführlich erklärt unter
  [Sprache → Kontextsystem → Was Kontexte *nicht* sind](/de/docs/language/context-system#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects).
- **Nebenläufigkeit.** Verum liefert strukturierte Nebenläufigkeit
  (`nursery`) und `select` nativ mit; OCaml stützt sich auf Bibliotheken
  wie `eio` / `lwt`.
- **Beweis-DSL.** OCaml besitzt keine; Verum integriert Theoreme und
  Taktiken.

### Wann OCaml die richtige Wahl ist {#when-ocaml-is-the-right-call}

- Sie benötigen die enge Native-Code-Compile-Schleife, für die OCaml
  berühmt ist.
- Sie möchten Algebraic Effects als Bibliotheksprimitive.
- Ihr Problem lässt sich sauber über einen GC zerlegen; Sie brauchen
  keine feingranulare Speicherkontrolle.

---

## Verum vs. Haskell {#verum-vs-haskell}

**Gemeinsame DNA**: starkes, ausdrucksstarkes Typsystem; von Grund auf
auf Reinheit ausgelegt; Typklassen (*Protokolle* in Verum).

### Worin sich Verum unterscheidet {#where-verum-differs-3}

- **Effekte und Abhängigkeiten.** Haskells `IO` repräsentiert Aktionen mit
  expliziter Sequenzierung; Verums `using [...]` legt benötigte
  Kontext-Capabilities offen. Abhängigkeitszugriff und Effektkomposition
  sind unterschiedliche Verträge. Eine Behauptung gleicher
  Ausdrucksmächtigkeit würde eine definierte Übersetzung erfordern, die
  Verhalten, Effekte und Handler bewahrt; hier ist keine solche etabliert.
  Siehe die
  [Haskell-I/O-Semantik](https://www.haskell.org/onlinereport/haskell2010/haskellch7.html)
  und [Verums Kontextsystem](/de/docs/language/context-system).
- **Laziness.** Haskell ist standardmäßig lazy. Verum ist strikt;
  Lazy-Datenstrukturen sind opt-in.
- **Speichermodell.** Haskell besitzt einen GC. Verum hat drei
  Referenzstufen.
- **SMT / Verifikation.** Haskell stützt sich auf LiquidHaskell (eine
  Erweiterung); Verum integriert SMT als First-Class-Phase.
- **Beweis-DSL.** Haskell hat keine integrierte Beweissprache; Verum
  bietet Theoreme und Taktiken.
- **Programmierung auf Typebene.** GHCs `DataKinds` hebt geeignete
  Datentypen zu Kinds an, und Typfamilien unterstützen Funktionen auf
  Typebene. Verum stellt Konstrukte für abhängige Funktionen und abhängige
  Paare bereit; seine umfassendere kubische Repräsentation hat die oben
  beschriebenen Fragmentgrenzen. Diese Fakten allein begründen keine
  Inklusionsbeziehung zwischen den vollständigen Sprachen. Siehe
  [GHC Datatype Promotion](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/data_kinds.html).

### Wann Haskell die richtige Wahl ist {#when-haskell-is-the-right-call}

- Ihr Team fühlt sich in einer lazy-funktionalen Welt wohl.
- Sie möchten das bestehende Hackage-Ökosystem nutzen.

---

## Verum vs. Idris 2 / Agda / Coq / Lean {#verum-vs-idris-2-agda-coq-lean}

Diese Systeme teilen abhängige Typen sowie die Trennung zwischen
Beweiskonstruktion und Beweisprüfung. Ihre Kalküle, Laufzeitmodelle und
unterstützten Bibliotheken unterscheiden sich; eine Feature-Checkliste ist
keine Rangliste mathematischer Ausdruckskraft.

### Leans tatsächliche Ausgangsbasis {#lean-s-actual-baseline}

Lean verbindet eine Programmiersprache mit formalem Schließen. Sein
Kernel prüft explizite Terme, und unabhängige Checker-Implementierungen
existieren in Rust und Lean. Mehrere Checker sind daher eine geteilte
Ingenieurtechnik, kein exklusiver Vorteil von Verum.
[Leans Kernel-Referenz](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

Lean unterstützt außerdem ausführbare `partial`- und
`unsafe`-Definitionen mit expliziten Einschränkungen für deren
Verwendung in Beweisen. Allgemeine Rekursion in Anwendungscode erfordert
nicht, dass jedes Programm als total bewiesen wird.
[Leans Rekursionsreferenz](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/).

Für beide Systeme gilt: Einen Beweis zu akzeptieren und festzustellen, ob
seine Aussage das meint, was die Autorin oder der Autor beabsichtigt hat,
sind getrennte Prüfungen. Importierte Axiome und Vertrauen in native
Auswertung gehören ebenfalls zum gewählten Profil.
[Einen Lean-Beweis validieren](https://lean-lang.org/doc/reference/latest/ValidatingProofs/).

### Verums konkrete Richtung {#verum-s-concrete-direction}

Verum zielt darauf ab, Systemprogrammierung, Speicher-/Referenzdisziplin,
Verträge und Beweisartefakte in einer einzigen Sprachplattform zu
verbinden. Seine nützlichen Erweiterungspunkte sind spezifisch:

| Mechanismus | Aktuelle Oberfläche | Erforderliche Grenze |
|---|---|---|
| Beweis-Term-Replay | Geschlossene Π/Σ/Identitätstyp-Zertifikate | Exakten Kalkül, geprüfte Aussage und unterstützte Quellbrücke angeben |
| Mehrere Prüfstrategien | Direkte Prüfung und NbE-Prüfung sowie Manifest-Richtlinie | Gemeinsame Abhängigkeiten und unvollständige Ergebnisse beibehalten |
| Grundlagen-Inventare | Zitationsklassifikation und Prüfungen auf bekannte Konflikte | Klassifikation konstruiert keine Interpretation und beweist keine Konsistenz |
| Theorie-Interoperabilität | Export und Framework-Zuordnung | Aussagengerüste von übersetzten Herleitungen trennen |
| Anwendungsverifikation | Verträge, Solver-Routing und Ausführungswerkzeuge | Solver-Vertrauen und Pflichten zur Laufzeiterhaltung benennen |

Die [Referenz zur Kernel-Grenze](../architecture/trusted-kernel.md) legt
fest, was diese Schnittstellen garantieren. Die
[Quellbrücke](../verification/knowledge-systems.md#source-to-goal-boundary)
weist AST-Formen explizit zurück, deren Typen und Gültigkeitsbereiche sie
nicht originalgetreu übersetzen kann; dies ist getrennt von der Annahme
manuell bereitgestellter formaler Terme. Ihre Kombination ist wertvoll für
die
[Integration von Wissenssystemen](../verification/knowledge-systems.md):
Annahmen, Nachweise und ausführbares Verhalten lassen sich gemeinsam
sichtbar halten. Sie begründet jedoch weder größere Korrektheit, stärkere
Grundlagen, überlegene Leistung noch vollständige Feature-Parität mit
einem anderen Beweiser.

### Wahl eines Werkzeugs {#choosing-a-tool}

Verwenden Sie den Beweiser und die Bibliotheken, die die Mathematik, auf
die Ihr Projekt angewiesen ist, bereits formalisieren. Evaluieren Sie
Verum, wenn seine Integration als Anwendungssprache und die expliziten
Verifikationsschnittstellen ein konkretes technisches Problem lösen;
prüfen Sie das jeweilige Backend und Beweisfragment an Ihrer eigenen
Arbeitslast. Keine der beiden Entscheidungen setzt voraus, das andere
System als theoretische Grenze zu betrachten.

---

## Verum vs. F\* {#verum-vs-f}

**Gemeinsame DNA**: Verfeinerungstypen, SMT-gestützte Verifikation,
Fokus auf praxisnahe Verifikation.

### Worin sich Verum unterscheidet {#where-verum-differs-4}

- **Automatisierungsschnittstellen.** Verum stellt Solver-Routing und
  Verifikationsmodi bereit. F\* kombiniert SMT-Automatisierung mit
  programmierbaren Meta-F\*-Taktiken; die Solver-Auswahl allein ordnet ihre
  Beweiskraft nicht in eine Rangfolge. Vergleichen Sie die unterstützten
  Ziele, aufbewahrten Nachweise und Vertrauensgrenzen. Siehe
  [F\*-Taktiken](https://fstar-lang.org/tutorial/book/part5/part5_meta.html).
- **Systemintegration.** Verum entwickelt sein dreistufiges Referenzmodell
  innerhalb der Sprachplattform. F\* verfügt über mehrere
  Extraktionspfade und Möglichkeiten zur verifizierten imperativen
  Programmierung, einschließlich Pulse für nebenläufigen Code. Ihre
  Speicher- und Nebenläufigkeitsgarantien hängen vom gewählten
  Quellfragment und Extraktionspfad ab, nicht einfach von der
  Ausgabesprache.
- **Kubische Repräsentation.** Verums umfassenderes `CoreTerm` enthält
  kubische Operationen. Dies ist eine konkrete Erweiterungsfläche; es ist
  kein Anspruch darauf, dass beliebige kubische HoTT-Beweise von seinem
  minimalen Checker akzeptiert oder durch jedes Backend übersetzt werden.
- **Tooling.** Verum bietet einen LSP und interaktive Werkzeuge. F\*
  unterstützt sowohl Emacs als auch VS Code einschließlich inkrementeller
  interaktiver Entwicklung. Evaluieren Sie den jeweiligen Editor und
  Workflow direkt. Die
  [offizielle F\*-Übersicht](https://github.com/FStarLang/FStar/blob/master/README.md)
  beschreibt Editor-Unterstützung, Extraktion und Pulse.

### Wann F\* die richtige Wahl ist {#when-f-is-the-right-call}

- Sie schreiben auf Low\* ausgerichteten Systemcode (Kryptographie,
  Netzwerk-Stacks) und die bestehende F\*-Stdlib sowie deren Beweise sind
  tragend.
- Sie sind bereits tief im F\*-Ökosystem verwurzelt.

---

## Verum vs. Dafny {#verum-vs-dafny}

**Gemeinsame DNA**: Verfeinerungstypen, SMT-gestützte Verifikation,
entwicklerorientierte Verifikation.

### Worin sich Verum unterscheidet {#where-verum-differs-5}

- **Laufzeitintegration.** Dafny nutzt sein ausgewähltes
  Kompilierungs-Backend; Verum entwickelt eine Laufzeit mit dreistufigen
  Referenzen. Vergleichen Sie konkrete Allokations- und
  Verifikationsverträge für die Ziel-Arbeitslast.
- **Kollektionen.** Dafnys Sequenzen, Mengen und Abbildungen sind
  mathematische Werttypen mit sprachdefinierter Semantik. Ihre
  kompilierten Repräsentationen reduzieren sie nicht auf dünne Wrapper um
  Host-Kollektionen. Verums Namensentscheidungen sind eine API-Präferenz,
  keine stärkere mathematische Garantie.
- **Koinduktion.** Dafny unterstützt koinduktive Datentypen und Greatest
  Lemmas. Diese Mechanismen unterscheiden sich von den kubischen bzw.
  Pfad-Konstruktoren in Verums umfassenderer Repräsentation; keiner
  ersetzt den anderen.
- **Beweisentwicklung.** Dafny kombiniert SMT-Entladung mit expliziten
  Lemmata, Induktion, Zusicherungen, `assert ... by`-Blöcken und
  `calc`-Beweisen. Verums Verifikationsmodi konfigurieren Prüfrichtlinie
  und Automatisierung; das Zählen von Modusnamen misst keine
  Beweisausdruckskraft. Ein sinnvoller Vergleich verfolgt
  Beweisstruktur, Annahmen und reproduzierbare Nachweise für dieselben
  Verpflichtungen.

Diese Dafny-Mechanismen sind im
[Referenzhandbuch](https://dafny.org/dafny/DafnyRef/DafnyRef) spezifiziert.

### Wann Dafny die richtige Wahl ist {#when-dafny-is-the-right-call}

- Sie benötigen eine enge Integration mit .NET oder der JVM.
- Sie möchten das praxiserprobte Lehr-Toolkit der Sprache nutzen — der
  Online-Playground eignet sich hervorragend für den Einstieg in die
  Verifikation.

---

## Verum vs. Zig {#verum-vs-zig}

**Gemeinsame DNA**: Systemfokus, explizite Kontrolle, Comptime (Verums
`meta`), keine versteckten Allokationen.

### Worin sich Verum unterscheidet {#where-verum-differs-6}

- **Typen.** Verum besitzt Verfeinerungstypen und abhängige Typen; Zig
  nicht.
- **Verifikation.** Verum hat SMT-Verifikation als Compiler-Phase; Zig
  verlässt sich auf Laufzeittests und `unreachable`.
- **Ownership.** Zig besitzt kein Ownership; die Entwicklerin oder der
  Entwickler verwaltet Allokatoren explizit. Verum hat CBGR + drei
  Stufen.
- **Async.** Zig hat Async in 0.11 entfernt; Verums Async setzt von Grund
  auf auf strukturierte Nebenläufigkeit.
- **Reservierte Schlüsselwörter.** Verum reserviert 3 Kernschlüsselwörter (54 in
  Bindungsposition nicht bindbar; siehe
  [Schlüsselwort-Referenz](/de/docs/reference/keywords)); Zig ~40.

### Wann Zig die richtige Wahl ist {#when-zig-is-the-right-call}

- Sie wollen manuelle Allokatorkontrolle an jeder Grenze.
- Sie wünschen sich eine kleinere Sprache als Verum.
- Sie benötigen Zigs C-Kompatibilitätsmodell.

---

## Verum vs. Go / Java / Kotlin / Swift für Server / C# {#verum-vs-go-java-kotlin-swift-for-servers-c}

Verum steht hier nicht im direkten Wettbewerb. Diese Sprachen zielen auf
andere Prioritäten — schnelle Iteration, verwaltete Laufzeiten, breite
Ökosysteme, industrielles Tooling. Verum ist schwerer zu erlernen und
anfangs langsamer zu schreiben.

Die Frage lautet, ob die Invarianten, mit denen Sie ausliefern, den
Lernaufwand wert sind. Ein CRUD-Dienst, der nicht verifiziert ist, ist
nicht katastrophal schlechter als ein verifizierter CRUD-Dienst. Ein
Konsens-Algorithmus, der nicht verifiziert ist, hingegen mitunter
*schon*. Entscheiden Sie entsprechend.

---

## Wann Verum die richtige Wahl ist {#when-verum-is-the-right-call}

- **Sicherheitskritische Systeme**: Kernel, Hypervisoren, Kryptographie,
  Konsens, Transaktionsprozessoren.
- **Protokollimplementierungen**, bei denen ein Off-by-One-Fehler eine CVE
  bedeutet.
- **Finanzsysteme**, bei denen Korrektheit vor Time-to-Market geht.
- **Forschungsprojekte**, die echte Kompilierungsgeschwindigkeit *und*
  echte Beweise benötigen.
- **Datenpipelines und ETLs**, bei denen Form-Invarianten tragend sind
  (siehe [cookbook/shape-safe](/de/docs/cookbook/shape-safe)).
- **Überall dort, wo Sie derzeit** `// SAFETY: ...` **schreiben und sich
  wünschen, ein Solver würde es prüfen.**

## Wann Verum die falsche Wahl ist {#when-verum-is-the-wrong-call}

- Sie benötigen ein Crate / Paket, das im Verum-Ökosystem noch nicht
  existiert, und die Portierungskosten sind unvertretbar.
- Das Team ist nicht bereit, über Verfeinerungstypen nachzudenken (sie
  lassen sich überspringen, doch damit entfällt die Hälfte des Nutzens).
- Das Korrektheitsbudget der Domäne rechtfertigt die Lerninvestition
  nicht (schnelle Prototypen, Skripte, Einmal-Tooling).
- Sie benötigen Features einer verwalteten Laufzeit, die spezifisch für
  .NET- / JVM- / JS-Plattformen sind.

---

## Siehe auch {#see-also}

- **[Konstruktionsprinzipien](/de/docs/foundations/principles)** — die zehn
  Konstruktionsprinzipien, die Verum durchsetzt.
- **[Semantische Ehrlichkeit](/de/docs/foundations/semantic-honesty)** —
  die Benennungsphilosophie, die die Stdlib prägt.
- **[Graduelle Verifikation](/de/docs/foundations/gradual-verification)**
  — die dreizehnstufige Leiter, die Verum sowohl von Rust als auch von Coq
  unterscheidet.
- **[Migration von Rust / TypeScript / Go](/de/docs/migrating/from-rust)**
  — konkrete Übersetzungsleitfäden.
