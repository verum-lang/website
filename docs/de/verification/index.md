---
sidebar_position: 0
title: Verifikation
slug: "/de/docs/category/verification"
description: "Verum-Dokumentation: Verifikation."
locale: "de"
canonicalId: "verification/index"
canonicalSha256: "ce334e871e4131d7"
---

# Verifikation in Verum {#verification-in-verum}

Verum verbindet ausführbare Programme, Verträge und explizite Beweise. Die
Verifikationsschnittstelle muss jedes Ergebnis inspizierbar machen: die geprüfte
Aussage, ihre Annahmen, den entscheidenden Mechanismus und jede noch offene
Arbeit. Verschiedene Pfade liefern unterschiedliche Arten von Evidenz.
Beginnen Sie mit [den Kernel-Grenzen](../architecture/trusted-kernel.md), wenn
ein Ergebnis Entscheidungen eines anderen Systems autorisieren soll.

Diese Seite ist der **tiefe architektonische Einstiegspunkt**. Sie erklärt,
*welches Problem Verifikation in Verum löst*, *wie der Compiler dieses Problem
kodiert* und *wo jedes Feature in der Pipeline liegt*. Die nachfolgenden
Unterabschnitte beleuchten jeweils eine einzelne Schicht im Detail; lesen Sie
zuerst diese Seite und navigieren Sie dann in die benötigte Schicht.

:::note{title="Wer diese Seite lesen sollte"}
Jeder, der Beweise entwirft, den Solver erweitert, ein Framework-Axiom
schreibt oder die Trusted Computing Base auditiert. Wenn Sie lediglich eine
`requires`-/`ensures`-Klausel hinzufügen und weiterarbeiten möchten, beginnen Sie
stattdessen bei [Verträge](./contracts.md).
:::

---

## Schnellstart {#quick-start}

Führen Sie ein einzelnes Verum-Modul aus, das einen Verfeinerungstyp, einen Funktionsvertrag, ein über SMT bewiesenes Theorem und eine ausführbare `main`-Funktion vereint:

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

## 1. Die Kernthese {#1-the-core-thesis}

Das Entwurfsziel ist eine Sprache, in der die Verträge, die Implementierung und
die Beweisverpflichtungen eines Programms über die Kompilierung hinweg
verbunden bleiben. Verfeinerungen drücken zulässige Werte aus,
Theorem-Deklarationen formulieren formale Behauptungen, und Verifikationsstrategien
bestimmen, wie diese Behauptungen untersucht werden.

Diese Verbindung umfasst mehrere unabhängige Verpflichtungen: die getreue
Übersetzung der Quellaussage, die Gewinnung einer gültigen Herleitung, die
Prüfung ihrer Annahmen und die Bewahrung des Laufzeitverhaltens während der
Kompilierung. Das Teilen eines AST oder eines Verpflichtungs-Hashs hilft beim
Nachverfolgen dieser Verpflichtungen; es beweist nicht alle von ihnen.

Verum stellt für diese Arbeit konkrete Mechanismen bereit: einen minimalen
Beweisterm-Checker, Solver-Integration, Framework-Zitationsinventare,
Vergleichs-Checker und Compiler-Testierungsnachweise. Ihre Evidenz sollte
komponierbar sein, ohne miteinander vermengt zu werden. Das
[Wissenssystem-Profil](./knowledge-systems.md) macht diese Disziplin für
Noesis und andere Theorieverwaltungssysteme explizit.

---

## 2. Das zweischichtige Dispatch-Modell {#2-the-two-layer-dispatch-model}

Jede Beweisverpflichtung durchläuft **zwei unabhängige Schichten**. Die erste
wählt, *welche Art von Garantie Sie wünschen*; die zweite wählt, *welche Engine
sie liefert*. Die Verwechslung dieser beiden Schichten ist die häufigste Ursache
fehlgeleiteter Fehlerberichte — die meisten Probleme nach dem Muster „mein Beweis
ist langsam“ oder „mein Beweis läuft nicht“ beruhen auf einer Diskrepanz
zwischen Intention und Engine.

### Schicht 1 — `VerificationLevel` {#layer-1-verificationlevel}

Dreiwertiges Enum, definiert in `verum_verification::level`:

| Stufe      | Intention                                                     | Auswirkung auf die Pipeline                                                               |
|------------|---------------------------------------------------------------|-------------------------------------------------------------------------------------------|
| `Runtime`  | Prüfung bei Ausführung; kein Beweis erforderlich.             | Kompiliert Verfeinerungsprüfungen in Bytecode-Wächter. Kein SMT-Aufruf.                   |
| `Static`   | Zur Kompilierzeit beweisen; Build bei Fehlschlag abbrechen.   | Ruft SMT auf; meldet Fehlschläge über die Diagnose-Pipeline.                              |
| `Proof`    | Zur Kompilierzeit beweisen UND ein Zertifikat ausgeben.       | Ruft SMT- oder Taktikbeweise auf; geschlossene native Beweisterme (`.vproof` / `verum-native/1`) werden vom Kernel geprüft, während opake SMT-Solver-Spuren von `replay_smt_cert` mit `KernelError::UnsupportedSmtCertificate` abgelehnt werden. |

Die Stufenauswahl gilt pro Deklaration, pro Datei oder pro Projekt. Der Compiler
wählt standardmäßig `Static` für Code mit Verfeinerungen und sonst `Runtime`;
Überschreibungen stehen in `verum.toml` (Projekt), `@verify(<strategy>)`
(Deklaration) oder `--mode` (CLI).

### Schicht 2 — `VerifyStrategy` {#layer-2-verifystrategy}

Enum mit dreizehn Strategien, definiert in `verum_smt::verify_strategy`,
geordnet entlang einer monotonen Leiter (mit orthogonalem `Synthesize`):

| Strategie         | Operationale Bedeutung                                                                                    |
|-------------------|-----------------------------------------------------------------------------------------------------------|
| `Runtime`         | Laufzeit-Zusicherungen emittieren; keine Solver-Entlastung zur Kompilierzeit.                             |
| `Static`          | Konservative statische Analyse (CBGR, Datenfluss, Konstantenfaltung, Bereichsvereinfachung); kein SMT.   |
| `Fast`            | Einzel-Solver-SMT mit kurzem begrenztem Timeout (Standard 100 ms).                                        |
| `ComplexityTyped` | Verifikation in beschränkter Arithmetik über Polynomialzeit-Schichten.                                    |
| `Formal`          | Portfolio-SMT mit ausgewogenem Standard-Timeout (Standard 5 s).                                           |
| `Proof`           | Expliziter Taktikblock `proof { … }`, vom Kernel erneut geprüft (unterstützt Induktion).                  |
| `Thorough`        | `Formal` plus verpflichtende Klauseln `decreases`, `invariant` und `frame`.                               |
| `Reliable`        | `Thorough` plus Dual-Solver-Kreuzvalidierung, die Einigkeit über `unsat` verlangt.                        |
| `Certified`       | `Reliable` plus Kreuzvalidierung und Kernel-Prüfungen (native Beweisterme nutzen `.vproof` / `verum-native/1`; `verum export` unterstützt `typed-ir` und `owl2-fs` und lehnt externe Beweisassistenten-Formate mit Exit-Code `106` ab). |
| `CoherentStatic`  | Zertifizierte Artikulationsprüfung gekoppelt mit symbolischer Aktionskohärenz-Aussage.                    |
| `CoherentRuntime` | Zertifizierte Artikulationsprüfung gekoppelt mit einem Laufzeit-Kohärenzmonitor.                          |
| `Coherent`        | Bidirektionale Artikulations- und Aktionskohärenz-Verifikation zur Kompilierzeit.                         |
| `Synthesize`      | Inverse Suche / SyGuS-Synthese aus der `ensures`-Spezifikation (orthogonal zur Leiter).                   |

### Projektion auf `VerificationLevel` {#projection-to-verificationlevel}

Auf der groben Pipeline-Schicht (`VerificationLevel::from_annotation`) bildet
`runtime` auf `Runtime` ab, `static` auf `Static`, und sämtliche Beweis- und
SMT-Strategien (`fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
`reliable`, `certified`, `coherent_static`, `coherent_runtime`, `coherent`,
`synthesize`) projizieren auf `Proof`, während feinkörniges Routing sowie
Timeout- und Kreuzvalidierungsrichtlinien über `VerifyStrategy` gesteuert
werden. Nachgelagerte typisierte Konverter
(`VerifyStrategy::from_attribute_value`, `VerificationLevel::from_annotation`,
`VerifyAttr::from_attribute`) sowie die CLI-Flags `--mode` / `--ladder` /
`--coord` lehnen unbekannte Strategienamen ab, statt sie stillschweigend zu
ignorieren (der Oberflächenparser und das rohe `Manifest::validate()`
akzeptieren beliebige Attribut-/Zeichenkettenformen).

---

## 3. Die Verifikationspipeline Ende-zu-Ende {#3-the-verification-pipeline-end-to-end}

Der compilerseitige SMT-Pfad organisiert IR-Verpflichtungen in den unten
dargestellten Phasen. Er ist von der minimalen `.vproof`-Quellbrücke getrennt.
Ein gemeinsamer Ziel-Datentyp bedeutet noch nicht, dass jede Quellform über eine
getreue Übersetzung verfügt; siehe die
[Quell-zu-Ziel-Grenze](./knowledge-systems.md#source-to-goal-boundary).

```mermaid
flowchart LR
    A[Typisierter AST] --> B[Erzeugung von Verpflichtungen]
    B --> C[Übersetzung]
    C --> D[Strategie-Dispatch]
    D --> E[Lösen / Beweisen]
    E --> F[Evidenzprüfungen<br/>gewählter Pfad]
    F --> G[Zertifikat]
    B -.-> H[Hypothesen<br/>Axiome<br/>Lemmata]
    H -.-> C
    D -.-> I[Cache]
    I -.-> D
```

### 3.1 Erzeugung von Verpflichtungen {#3-1-obligation-generation}

Der Typ-AST-Pass in `verum_types` emittiert **Beweisverpflichtungen auf IR-Ebene**,
während er jede Deklaration prüft. Quellen:

- **Verfeinerungstypen.** Jedes `Int { p }`, `List<T> { p }` oder ein benannter
  Verfeinerungs-Alias erzeugt an jeder Bindungsstelle eine Verpflichtung:
  `p` muss für jede Eingabe, jede Zuweisung und bei jedem Return gelten.
- **Funktionsverträge.** `requires p` wird zur Hypothese am Rumpfeintritt;
  `ensures q` wird zum Ziel am Rumpfende. Quantifizierte Klauseln
  (`forall i in 0..len(xs)`) expandieren in eine allquantifizierte Formel.
- **Schleifenspezifikationen.** `invariant p` muss bei jedem Eintritt in den
  Schleifenrumpf und bei jedem Austritt gelten; `decreases m` muss in jeder
  Iteration abnehmen (eine Wohlfundiertheitsprüfung).
- **Theorem-Deklarationen.** Der IR-Pfad repräsentiert die formulierte Aussage
  und ihre Prämissen als Verpflichtungen. Dies impliziert keine Unterstützung in
  der minimalen Quellbrücke: `from_theorem_decl` lehnt generische Parameter,
  Wertparameter und `requires`-Klauseln ab, statt das formale Ziel zu verändern.
- **Kodierung algebraischer Datentypen.** Nullstellige Typen und Variantentypen
  emittieren strukturelle Axiome (Disjunktheit, Vollständigkeit) — siehe
  [ADT-Kodierung](./adt-encoding.md).

Jede Verpflichtung trägt ihren **Quellbereich (Source Span)**, ihre **Herkunft**
(`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`) und ihren
**Hypothesenkontext** in die nächste Phase. Keine Verpflichtung wird jemals ohne
echten Quellbereich emittiert — Diagnosen zeigen immer auf etwas, das der
Benutzer geschrieben hat.

### 3.2 Übersetzung {#3-2-translation}

Das Modul `verum_smt::translate` überführt eine IR-Verpflichtung in eine
SMT-LIB-Formel. Zentrale Aufgaben:

- **Theorieauswahl.** Int / Real / Bool / Bitvector / Array / String / Sequence —
  jeder Term wählt seine native SMT-Sorte.
- **Uninterpretierte Symbole.** Eine benutzerdefinierte Funktion, die sich nicht
  für Reflektion qualifiziert, wird zu einem uninterpretierten Funktionssymbol;
  die Formen ihrer Argumente bleiben erhalten, ihr Rumpf bleibt vor dem Solver
  verborgen.
- **Verfeinerungsreflektion.** Eine reine, als einzelner Ausdruck formulierte,
  parametrisierte Funktion, deren Rumpf im übersetzten Fragment liegt, erhält ein
  definierendes Axiom, das ihr Symbol einschränkt, sodass Solver über ihr
  Verhalten schließen können. Siehe
  [Verfeinerungsreflektion](./refinement-reflection.md).
- **Variantenkodierung.** ADTs verwenden das in [ADT-Kodierung](./adt-encoding.md)
  beschriebene Disjunktheits-/Vollständigkeitsschema. Der Übersetzer pflegt ein
  Register der Varianten-Tags pro Typ, sodass Muster wie `x is Cons(_, _)` zu
  korrekten Axiomen werden.
- **Auswahl von Quantor-Triggern.** `forall`- / `exists`-Klauseln erhalten
  Trigger, die automatisch aus Termformen durch
  `verum_smt::translate::PatternExtractor` extrahiert und strukturell gegen die
  Diagnosen `W502` / `W503` / `W504` validiert werden (Trigger werden automatisch
  inferiert; es gibt kein manuelles Trigger-Attribut).
- **Kanal für verzögerte Axiome.** Längenadditivität bei Konkatenation,
  Identität für leere Sammlungen, Array-Read-Through (`arr.update(i, v).at(i) == v`)
  und ähnliche generische algebraische Gesetze werden erst dann verzögert
  emittiert, wenn die Verpflichtung sie referenziert.

### 3.3 Strategie-Dispatch {#3-3-strategy-dispatch}

Der Capability-Router in `verum_smt::capability_router` klassifiziert die
SMT-Formel danach, **welche Theorien und Quantormuster sie berührt**, und
konsultiert dann die `VerifyStrategy`, um ein Backend zu wählen:

```text
Classification        → Preferred backend    → Fallback
--------------------    --------------------   --------------
LIA-only                primary adapter
Nonlinear arith         primary adapter (NLA tactic)       fallback adapter (farkas)
Strings                 primary adapter (seq theory)
FMF/quantifiers         primary adapter (fmf_enum)       fallback adapter (mbqi)
Arrays only             primary adapter
Bitvector-heavy         primary adapter                    (no symmetric BV on the fallback)
Nonlinear + quantifier  primary adapter (portfolio)      fallback adapter (rlimit pass)
```

Siehe [SMT-Routing](./smt-routing.md) für die vollständige Tabelle. Der Router
ist **für den Benutzer transparent** — Sie fordern eine Strategie an, keinen
Solver. Das Austauschen oder Erweitern von Solver-Backends erfordert keine
Änderungen am Benutzercode.

### 3.4 Lösen / Beweisen {#3-4-solve-prove}

Jede Strategie übersetzt sich in einen konkreten Solver-Aufruf:

- `Static` / `Formal`: einzelner `(check-sat)`-Aufruf mit Timeout.
- `Thorough`: ein **Portfolio-Rennen** — mehrere Solver-Worker werden parallel
  gestartet, der erste mit `unsat` gewinnt; bei Abweichungen wird das Ergebnis
  als `Split` protokolliert und eskaliert.
- `Certified`: kreuzvalidierte Portfolio-Verifikation plus
  Kernel-Formationsprüfungen auf unterstützten Beweisverpflichtungen.
- `Synthesize`: Funktionssynthese im SyGuS-Stil aus der `ensures`-Klausel;
  liefert einen Kandidaten-Rumpf + ein Korrektheitszertifikat.

Jeder Aufruf schreibt Telemetrie (Theorie-Taxonomie, Backend, Ergebnis, Zeit)
in den Sitzungs-Statistikcache; siehe `verum smt-stats`.

### 3.5 Kernel-Prüfung und SMT-Zertifikate {#3-5-kernel-checking-and-smt-certificates}

Es gibt zwei unterschiedliche Verifikationsartefakt-Pfade:

- Ein geschlossenes `.vproof`-Zertifikat (oder portables `verum-native/1`-Urteil)
  trägt einen expliziten Beweisterm und den beanspruchten Typ für den
  minimalen Π/Σ/Identitätstyp-Checker. `verum check-proof` prüft dieses Urteil
  direkt innerhalb von `verum_kernel` erneut.
- `SmtCertificate` trägt einen opaken Solver-Trace, einen Backend-Namen, ein
  Regel-Tag und einen Verpflichtungs-Hash. `replay_smt_cert` validiert die
  Schemaversion, das bekannte Backend, den nichtleeren Trace, das Regel-Tag und
  den Verpflichtungs-Hash und gibt anschließend
  `Err(KernelError.UnsupportedSmtCertificate)` zurück — SMT-Zertifikate
  werden im Kernel **nicht** als Herleitungen vertraut oder wiedergegeben
  (replayed). Der Wrapper `replay_smt_cert_with_obligation` prüft zusätzlich,
  ob der Verpflichtungs-Hash des Zertifikats mit dem erwarteten Hash des
  Aufrufers übereinstimmt, bevor er an `replay_smt_cert` delegiert.

Die Hash-Zuordnung verhindert das Vertauschen von Artefakten zwischen benannten
Verpflichtungen, beweist jedoch nicht die Korrektheit eines Solver-Traces.
Durch SMT entlastete Verpflichtungen behalten das Vertrauen in den Solver und
die Übersetzungsschicht bei, da Inferenzschritte des Solvers nicht unabhängig
in `verum_kernel` rekonstruiert und geprüft werden. Weder eine Strategie
namens `Certified` noch ein erfolgreiches Audit verwandelt ein opakes
SMT-Ergebnis in eine minimale Beweisterm-Herleitung.

Siehe [Kernel-Vertrauensgrenzen](../architecture/trusted-kernel.md) für die
implementierten Prüfungen und [Beweisterm-Regeln](./trusted-kernel.md) für den
separaten minimalen Kalkül.


---

## 4. Wo welche Funktion im Stack liegt {#4-where-each-feature-lives-in-the-stack}

```mermaid
flowchart TB
    User[Benutzercode<br/>Verträge + Beweise] --> Types[verum_types<br/>Emission von Verpflichtungen]
    Types --> Translate[verum_smt::translate<br/>IR → SMT-LIB]
    Translate --> Router[capability_router<br/>Theorie-Taxonomie]
    Router --> Adapter1[Primärer Adapter]
    Router --> Adapter2[Fallback-Adapter]
    Router --> Portfolio[Portfolio-Rennen]
    Adapter1 --> Certificate[SmtCertificate]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>validiert Envelope, liefert Err(UnsupportedSmtCertificate)"]

    TacticDSL[Taktik-DSL<br/>verum_smt::proof_search] --> NativeProof[Nativer Beweisterm<br/>verum_kernel::verify_full]
    NativeProof --> Module[geprüftes Urteil]
    Logic[reine Prädikate<br/>Verfeinerungsreflektion] --> Translate
    Framework[Framework-Axiome] --> Registry[Erweiterte CoreTerm-Registry]
    Cubical[kubische/HoTT-Terme] --> Registry
```

- **Verfeinerungstypen & reflektierte Prädikate** → als Axiome im Übersetzer
  kodiert; für den Kernel unsichtbar (sie schränken uninterpretierte Symbole ein,
  keine Kernterme).
- **`theorem`/`lemma`-Deklarationen** → Elaboration und Erzeugung von
  Verpflichtungen. Unterstützte native Beweisterme werden gegen ihren formal
  beanspruchten Typ geprüft; nicht unterstützte Exporte und die
  Quell-zu-Ziel-Korrespondenz bleiben explizit. Die minimalen AST-Konverter
  lehnen parametrisierte oder prämissenbehaftete Theoreme, Funktionsverträge und
  Verfeinerungstypen ab; explizite formale Ziele und die SMT-Verpflichtungen des
  Compilers bleiben getrennte Schnittstellen.
- **`@framework(id, "citation")`** → Framework-Zuordnung in der erweiterten
  Registry. Das Framework-Audit inventarisiert diese Deklarationen, nicht jede
  Komponente der Ausführungs- oder Übersetzungsvertrauensgrenze.
- **Kubisch / HoTT** → Konstruktoren und Prüfregeln in der erweiterten
  `CoreTerm`-Infrastruktur. Sie liegen außerhalb des minimalen `.vproof`-Kalküls;
  die Bewahrung bei der Codegenerierung ist eine separate Verpflichtung.
- **SMT-Zertifikate** → `SmtCertificate`-Envelopes werden durch
  `replay_smt_cert` auf Schema, Backend, Regel-Tag und
  Verpflichtungs-Hash-Integrität validiert, das dann
  `Err(KernelError.UnsupportedSmtCertificate)` zurückgibt, statt einen
  ungeprüften Solver-Trace in den Kernel aufzunehmen.

---

## 5. Arten von Verpflichtungen, Arten von Beweisen {#5-kinds-of-obligation-kinds-of-proof}

Nicht jede Garantie sieht gleich aus. Verum unterstützt **vier verschiedene
Verpflichtungsfamilien**, jede mit ihrer eigenen natürlichen Beweistechnik:

### 5.1 Aussagenlogisch erster Stufe {#5-1-first-order-propositional}

`n > 0 && n < 100`, `xs.len() > 0`, `!(a && !a)`. Reine Boolesche Logik / LIA /
Arithmetik. Jeder Solver bewältigt dies; meist im Sub-Millisekundenbereich.

### 5.2 Verfeinerung + Reflektion {#5-2-refinement-reflection}

`safe_index(xs, i) requires i < len(xs)`. Das Prädikat verweist auf
Benutzerfunktionen (z. B. `len`). Reflektiert die Funktion, schließt der Solver
symbolisch; andernfalls wird sie zu einer opaken uninterpretierten Funktion (UF).

### 5.3 Induktiv / strukturell {#5-3-inductive-structural}

`length(append(xs, ys)) == length(xs) + length(ys)`. Erfordert Induktion über
`xs`. Verum bietet drei Mechanismen:
- `proof by induction(xs)` — die Taktik erzeugt die Fälle und den Basisfall.
- Quantor-Axiome aus reflektierten Prädikaten — funktioniert für einfache
  Gesetze, wenn die Quantorbehandlung des Solvers mitspielt.
  Verfeinerungsreflektion ist nicht-rekursiv, sodass ein sich selbst aufrufendes
  Prädikat nicht zu einem Axiom wird.
- Manueller strukturierter Beweis (`have`-Kette + `ind`-Taktik) für Fälle, die
  der Solver nicht direkt schließen kann.

### 5.4 Gleichungsbasiert / kubisch {#5-4-equational-cubical}

`transport(ua(e), x) == e.forward(x)`, `Path<A>(a, a) = a = a`. HoTT-Pfade,
Univalenz, Glue-Typen. Werden nicht durch SMT entladen; der Kernel verfügt über
native Regeln (`Refl`, `HComp`, `Transp`, `Glue`). Siehe
[Kubisch & HoTT](./cubical-hott.md).

### 5.5 Framework-Axiom-bedingt {#5-5-framework-axiom-conditional}

`Arnold stability proof depends on Lurie higher-topos foundations`.
Das Axiom wird nicht geprüft — es ist **explizit vertrauenswürdig** mit einer
Quellenangabe. `verum audit` listet jedes Framework-Axiom im Abhängigkeitskegel
auf, sodass die Vertrauensgrenze aufzählbar und auditierbar ist.

---

## 6. Die Taktik-DSL {#6-the-tactic-dsl}

Ein `proof { … }`-Block ist ein kleines Programm, das inkrementell einen
Kernel-Term erzeugt. Von `grammar/verum.ebnf` und `verum_fast_parser`
erkannte eingebaute Taktikformen (vollständige Referenz unter
[Beweise](./proofs.md)):

**Entscheidungsverfahren**: `auto`, `smt`, `omega`, `ring`, `field`,
`simp`, `blast`, `trivial`, `contradiction`, `unfold`, `exact`.

**Strukturell**: `assumption`, `intro` / `intros`, `split`, `left`,
`right`, `exists`, `witness`, `cases`, `induction`.

**Kubisch / HoTT**: `cubical`, `category_simp`, `category_law`,
`descent_check` (sowie `refl` für Reflexivität).

**Kombinatoren**: `try` / `try ... else`, `first`, `repeat`, `all_goals`,
`focus`, `fail`, `;`, `|`.

**Gerüste**: `have`, `show`, `suffices`, `let`, `obtain`,
`calc`, `apply`, `rewrite` (`using`-Modifikatoren werden bei Beweistaktiken abgelehnt).

**Fluchtwege**: `admit` (Ziel annehmen, im Zertifikat markiert),
`sorry` (Ziel annehmen). Verwenden Sie `verum audit --proof-honesty` und
`verum audit --framework-axioms`, um zugelassene Verpflichtungen und
vertrauenswürdige Framework-Abhängigkeiten aufzuzählen.

Die Taktik-DSL ist erweiterbar — benutzerdefinierte Taktiken werden mit dem
Schlüsselwort `tactic` deklariert (`tactic name(...) { ... }`), komponieren
eingebaute und Bibliotheks-Taktiken über algebraische Kombinatoren und bleiben
außerhalb des vertrauenswürdigen Kernels, weil erzeugte Beweisterme erneut
geprüft werden. Siehe [Taktik-DSL](./tactic-dsl.md) für das Verfassen
benutzerdefinierter Taktiken.

---

## 7. Stratifizierung von Framework-Axiomen {#7-framework-axiom-stratification}

Reale Theoreme hängen von externen mathematischen Frameworks ab: Ein Beweis in
der Quantenfeldtheorie stützt sich auf Maßtheorie; ein statistischer Beweis
stützt sich auf Kolmogorows Axiome; ein kategorientheoretisches Resultat
zitiert vielleicht Luries HTT. Verum macht diese Abhängigkeit **explizit und
aufzählbar**:

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

Der Aufruf von `verum audit --framework-axioms` listet jedes Framework-Axiom
auf, das von der öffentlichen API eines Moduls aus erreichbar ist, samt
Quellenangaben. Die Ausgabe unter `--format json` ist maschinenlesbar für die
CI-Durchsetzung (z. B. „PR ist unzulässig, wenn ein neues Framework-Axiom
hinzugefügt wird“).

Die Standardbibliothek liefert Framework-Axiom-Module unter
`core/math/frameworks/` aus, darunter `lurie_htt`, `schreiber_dcct`,
`connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
`baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_acts`,
`diakrisis_biadjunction`, `diakrisis_extensions`,
`diakrisis_stack_model`, `bounded_arithmetic` und `msfs`. Siehe
[Framework-Axiome](./framework-axioms.md) für das vollständige Inventar und
zum Verfassen neuer Axiome.

---

## 8. Graduelle Migrationsstrategie {#8-gradual-migration-strategy}

Ein realistisches Projekt startet nicht vollständig verifiziert. Verums Gradient
lässt Sie schrittweise aufsteigen:

1. **Prototyp** — keine Annotationen. Alles liegt auf Stufe `Runtime`; `check`
   und `run` funktionieren ohne einen einzigen SMT-Aufruf.
2. **Verfeinerungen hinzufügen** — `Int { > 0 }` an einem zentralen Parameter.
   Der Standard eskaliert auf Stufe `Static` mit Strategie `Formal`;
   fehlschlagende Beweise erscheinen als Build-Fehler. Das Markieren einzelner
   Deklarationen mit `@verify(runtime)` ermöglicht es, Fehlschläge während der
   Iteration zurückzustellen.
3. **Verträge hinzufügen** — `requires` / `ensures` an Funktionssignaturen.
   Beweisverpflichtungen wachsen an; ein Hilfsprädikat reflektiert automatisch,
   sofern es rein und als einzelner Ausdruck formuliert ist. Reflektion ist
   kostengünstig.
4. **Theoreme schreiben** — `theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`.
   Nun schreiben Sie echte Beweise, nicht mehr nur Annotationen.
5. **Zertifizieren** — `@verify(certified)` an den Theoremen und Funktionen,
   die eine kreuzvalidierte Prüfung und eine Verifikation der Kernel-Formation
   erfordern.
6. **Replay & Audit** — `verum check-proof <file.vproof>`, um native
   Zertifikate erneut über den vertrauenswürdigen Kernel zu verifizieren, sowie
   `verum audit --external-prover-replay` für unterstützte Schemaprüfungen in
   externen Beweisern. Beachten Sie, dass `verum export` `typed-ir` und
   `owl2-fs` unterstützt und externe Beweisassistenten-Formate (`lean`, `coq`,
   `agda`, `dedukti`, `metamath`) mit Exit-Code `106` ablehnt, bevor Dateien
   geschrieben werden.

Siehe [CLI-Arbeitsablauf](./cli-workflow.md) für den vollständigen Befehlssatz;
siehe [Beweiskorpora](./proof-corpora.md) dazu, wie groß angelegte Korpora in
Verum strukturiert werden.

---

## 9. Was Verifikation NICHT leistet {#9-what-verification-does-not-do}

Ehrlichkeit ist Teil des Designs. Der Compiler **leistet Folgendes nicht**:

- **Jeden Fehler beseitigen.** Verifikation beweist die *Eigenschaften, die Sie
  niederschreiben*. Die Korrektheit der Spezifikation selbst liegt außerhalb des
  Systems.
- **Den Solver für SMT-Verpflichtungen aus der TCB entfernen.** `Fast`,
  `Formal`, `Thorough`, `Reliable` und `Certified` verlassen sich bei
  SMT-entlasteten Verpflichtungen auf den SMT-Solver und die
  Übersetzungsschicht, weil `replay_smt_cert`
  `Err(KernelError.UnsupportedSmtCertificate)` zurückgibt, statt opake
  Solver-Traces als Kernel-Herleitungen zu akzeptieren. Unabhängige
  Kernel-Prüfung gilt für geschlossene native Beweisterme (`.vproof` /
  `verum-native/1`).
- **Unbeschränkten nebenläufigen Nichtdeterminismus behandeln.** Asynchrones
  Schließen ist sequenziell (Happens-Before + wohlfundiertes Scheduling);
  beliebige Präemption ist kein erstklassiges Verifikationsziel. Verwenden Sie
  `@lock_level(level: N)` und `@lock_order`, um die Sperren-Erwerbsreihenfolge
  für Deadlock-Freiheit zu prüfen.
- **Tests ersetzen.** Beweise decken die abstrakte Maschine ab; Tests decken die
  konkrete ab (Gleitkomma-Präzision, OS-Eigenheiten, ABI-Randfälle). Führen Sie
  beides aus.
- **Reviews ersetzen.** Ein `@framework`-Axiom ist nur so vertrauenswürdig wie
  seine Quellenangabe. Ist die Quellenangabe falsch, ist der Beweis inhaltsleer.
  Framework-Axiome müssen durch den Maintainer geprüft werden.

---

## 10. Lesereihenfolge {#10-reading-sequence}

Wenn Sie neu in der Verum-Verifikation sind und das Gesamtbild erfassen
möchten, lesen Sie die Unterabschnitte in dieser Reihenfolge:

1. [Verträge](./contracts.md) — die Annotationssprache.
2. [Verfeinerungsreflektion](./refinement-reflection.md) — wie
   Verfeinerungstypen um benutzerdefinierte Logik erweitert werden.
3. [ADT-Kodierung](./adt-encoding.md) — wie Summentypen axiomatisiert werden.
4. [SMT-Routing](./smt-routing.md) — wie Verpflichtungen einen Solver
   erreichen.
5. [Solver-Abstimmung](./solver-tuning.md) — jeder Konfigurationsparameter, den
   das Solver-Subsystem bereitstellt, mit direkt kopierbaren Rezepten für
   typische Arbeitsabläufe (latenzempfindlich, CI, Debugging, Forschung).
6. [Beweise](./proofs.md) — die Taktik-DSL.
7. [Taktik-DSL](./tactic-dsl.md) — eigene Taktiken schreiben.
8. [Vertrauenswürdiger Kernel](./trusted-kernel.md) — der LCF-Kern.
9. [Gegenbeispiele](./counterexamples.md) — was der Solver zurückgibt, wenn ein
   Beweis fehlschlägt.
10. [Beweisexport](./proof-export.md) — Envelope-Format, werkzeugübergreifender
    Import.
11. [Kubisch & HoTT](./cubical-hott.md) — Gleichungsargumentation jenseits von
    SMT.
12. [Framework-Axiome](./framework-axioms.md) — stratifiziertes Vertrauen.
13. [Graduelle Verifikation](./gradual-verification.md) — das
    Strategienspektrum (vollständige Referenz).
14. [CLI-Arbeitsablauf](./cli-workflow.md) — End-to-End-Verwendung der Befehle.
15. [Beweiskorpora](./proof-corpora.md) — wie groß angelegte Beweiskorpora in
    Verum strukturiert werden.
16. [Beweis-Ehrlichkeit-Audit](./proof-honesty.md) — Beweisrumpf-Klassifikation,
    Quelldiagnosen und die JSON-Ausgabe von `verum audit --proof-honesty`.
17. [Koordinatenkonsistenz- + Framework-Korrektheits-Audits](./coord-consistency-audit.md)
    — `verum audit --coord-consistency` (Gate für das Supremum zitierter
    Koordinaten) und `verum audit --framework-soundness` (korpusseitiger
    K-FwAx-Klassifikator), die die Brücke zwischen Kernelzeit- und
    Auditzeit-Korrektheitsprüfungen schlagen.
18. [Operationale Kohärenz](./coherence.md) —
    `core/verify/coherence.vr`: Träger-Protokoll `CoherenceCert`, dreiwertige
    Summe `CoherenceVerdict`, konkrete Instanz `IdentityCoherenceCert` sowie
    die `VerifyStrategy`-Stufen `coherent_static` / `coherent_runtime` /
    `coherent` (ν = ω·2+3 / ω·2+4 / ω·2+5).

Wenn Sie nur zehn Minuten Zeit haben, lesen Sie
[Graduelle Verifikation](./gradual-verification.md) und
[Vertrauenswürdiger Kernel](./trusted-kernel.md). Zusammen decken sie 80 % des
Designs ab.

---

## 11. Die Multi-Kernel-Disziplin {#11-the-multi-kernel-discipline}

Verum vergleicht die direkte Prüfung von Beweistermen mit einer
Normalisation-by-Evaluation-Implementierung. Beide konsumieren dieselbe
Zertifikatssprache und teilen Syntax- sowie Universumsebenen-Repräsentationen.
Ein dritter Registry-Slot, `KernelV0Kernel`, ruft vor der Prüfung der
Bootstrap-Manifest-Richtlinie den direkten Checker auf; er ist kein unabhängiger
dritter Term-Prüfalgorithmus.

Das prozessinterne differenzielle Audit, das Mutations-Audit und das
Lean-Referenzchecker-Audit decken komplementäre Fehlermodi ab. Positive
Kontrollen belegen unterstützte Fälle; ablehnende Kontrollen und ein
Immer-Akzeptieren-Test verifizieren zusätzlich, dass Fehlschläge beobachtbar
sind. Übereinstimmung bei diesen Eingaben ist Regressions-Evidenz, kein
allgemeiner Korrektheitsbeweis und kein Anspruch auf einzigartige Technologie.

Siehe [Differenzielle Verifikation](./two-kernel-architecture.md) für die
Mechanismen und [das Noesis-Profil](./knowledge-systems.md) dafür, wie deren
getrennte Ergebnisse protokolliert werden.

---

## 12. Jenseits des Kernels — Meta-Korrektheitsschichten {#12-beyond-the-kernel-meta-soundness-layers}

Zusätzliche Module beschreiben Reflektion, Theorieabhängigkeiten,
Separationslogik und Verpflichtungen zur Bewahrung durch den Compiler. Ihr
Beitrag muss auf der Ebene gelesen werden, die sie implementieren:

- **Reflektions- und Grundlageninventare** erfassen deklarierte
  Metatheorie-Anforderungen. Ein Universumslifting oder eine
  Teilmengenprüfung auf Anforderungs-Labels ist kein Beweis für die Konsistenz
  einer Theorie selbst.
- **Separationslogische Argumentation** verfügt über explizite Heap-Zusicherungen
  und Brückentreue-Klassifikationen. Die Bewahrung über die gewählte Brücke ist
  Teil der Behauptung, keine Implikation ihres Namens.
- **Codegen-Testierung** erfasst vorgeschlagene Simulationsinvarianten und deren
  Evidenzstatus. Ein zitiertes Compiler-Theorem verifiziert die Lowering-Passes
  von Verum nicht automatisch.
- **Der `kernel_v0`-Korpus** beschreibt Bootstrap-Urteile und Manifeste. Der
  Rust-Wrapper der Registry prüft diese Deklarationen; er führt keinen
  selbstgehosteten Verum-Checker aus.

Diese Oberflächen unterstützen ein ehrgeiziges Ziel: inspizierbare
Abhängigkeiten von den Grundlagen über Programme bis hin zum operationalen
Verhalten. Jeder hinzugefügte Mechanismus benötigt seinen eigenen ausführbaren
Vertrag und seine eigene Evidenz, bevor nachgelagerte Resultate darauf bauen
können.

---

## 13. Der vollständige Katalog der Audit-Gates {#13-the-full-audit-gate-catalog}

Jede Verifikationsbehauptung ist mechanisch inspizierbar. `verum audit`
stellt **51 einzelne Audit-Gates** über acht Inspektionsbänder hinweg sowie
den Aggregator `--bundle` bereit (insgesamt 52 Gate-Flags), zusammen mit
sieben befehlsspezifischen Ausgabe- und Auswahlmodifikatoren: `--backend`,
`--details`, `--direct-only`, `--docker` (Container-Backend-Modifikator für
`--cross-format-roundtrip`), `--format`, `--no-coord` (überspringt das
standardmäßig aktive Koordinaten-Audit pro Theorem beim einfachen
`verum audit`) und `--strict`.

**Band Kernel-Korrektheit** (12 Gates): `--kernel-rules` ·
`--kernel-recheck` · `--kernel-soundness` ·
`--external-prover-replay` · `--differential-lean-checker` ·
`--kernel-v0-roster` · `--kernel-intrinsics` ·
`--kernel-discharged-axioms` · `--differential-kernel` ·
`--differential-kernel-fuzz` · `--reflection-tower` ·
`--codegen-attestation`.

**ATS-V-Band** (6 Gates): `--arch-discharges` · `--arch-coverage` ·
`--arch-corpus` · `--counterfactual` · `--adjunctions` ·
`--yoneda`.

**Band Framework + Zitation** (10 Gates): `--framework-axioms` ·
`--framework-conflicts` · `--framework-soundness` ·
`--foundation-profiles` · `--accessibility` · `--soundness-iou` ·
`--dependent-theorems <axiom>` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`.

**Band Hygiene + Kohärenz** (7 Gates): `--hygiene` ·
`--hygiene-strict` · `--coord` · `--coord-consistency` ·
`--coherent` · `--epsilon` · `--proof-honesty`.

**Band Cross-Format + Export** (3 Gates): `--round-trip` ·
`--cross-format` · `--owl2-classify`.

**Band Mechanisierung + Abdeckung** (6 Gates): `--htt-roadmap` ·
`--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` ·
`--verify-ladder` · `--ladder-monotonicity`.

**Band Tooling** (2 Gates): `--proof-term-library` ·
`--signatures`.

**Band Vorkompilierte Stdlib + Registry** (5 Gates):
`--stdlib-layers` (Schichtenklassifikation über dem eingebetteten Archiv) ·
`--proof-archive` (dekodiert die `theorems`-Tabelle des Archivs und löst jedes
erneut auf) · `--cross-format-roundtrip` (Theorem-für-Theorem-Roundtrip über
jedes `theorem` / `lemma` / `corollary`) ·
`--trust-extension-report` (Snapshot pro Regel mit proved/admitted) ·
`--attribute-registry` (exportiert jedes dem Compiler bekannte Attribut mit
Zielen und Stelligkeit).

**Aggregator**: `--bundle` führt konfigurierte Audit-Gates aus und
veröffentlicht aktuelle Ausführungsbelege in `target/audit-reports/bundle.json`
mit einer frischen Run-ID und dem Hash der ausführbaren Datei. `checks_passed`
protokolliert den Ausführungsstatus; `l4_load_bearing` ist `false`. Das Bundle
lädt keine älteren Einzel-Gate-Berichte als Evidenz und zertifiziert nicht jedes
Theorem oder jede Verifikationsschicht. Verwenden Sie
[natives Beweis-Replay](../tooling/native-proof-replay.md) für die Zulassung von
Zertifikaten für exakte Läufe.

Siehe [Korrektheits-Gates](./soundness-gates.md) für die Formalisierung auf
Prädikatebene und
[ATS-V → Audit-Protokoll](../architecture-types/audit-protocol.md) für die
Detailangaben je Band und die JSON-Schemata.

---

## Funktionsinventar {#feature-inventory}

Zusammenfassung der Verifikationskomponenten dieses Abschnitts:

**Verifikationskern**

- **Zweischichtiger Dispatch** — `VerificationLevel` × `VerifyStrategy` mit
  maschinengeprüfter Richtlinientabelle (`evaluate_attempt`). Dreizehn
  Strategien auf der graduellen Leiter.
- **Verfeinerungstypen + Reflektion** — reine Benutzerprädikate, die in
  Solver-Axiome gehoben werden, einschließlich Projektionen über Record-Felder
  und Protokollmethoden.
- **ADT-Kodierung** — native SMT-Datentypen pro Variante mit
  zwischengespeicherter Sorten-Wiederverwendung.
- **Kubische / HoTT-Primitive** — `PathTy`, `HComp`, `Transp`, `Glue` als
  erstklassige Kernel-Regeln mit Teilterm-Validierung.
- **Taktik-DSL** — Kombinatoren in Blockform,
  Quote/Unquote/GoalIntro-Metaprogrammierung, Cog-weite Taktikpaket-Registry
  (Project &gt; ImportedCog &gt; Stdlib-Überschattung) sowie
  Taktikmodule der Standardbibliothek.
- **Lebenszyklus von Gegenbeispielen** — Extraktion → syntaktische Minimierung
  (rein, immer aktiv) → semantische Minimierung (Delta-Debugging,
  Thorough/Certified) → Korrekturvorschläge.
- **Trigger-Diagnosen** — strukturelle Validierung W502 / W503 / W504 jedes
  Quantor-Triggers.

**Vertrauensgrenze**

- **Minimaler Zertifikats-Checker** — geschlossene Π/Σ/Identitätstyp-Terme;
  seine Autorität ist von den erweiterten `CoreTerm`-Mechanismen getrennt.
- **NbE-Vergleich** — ein alternativer Algorithmus mit geteilter Syntax und
  Hilfsfunktionen auf Universumsebene.
- **SMT-Zertifikats-Envelopes** — `replay_smt_cert` validiert das
  Envelope-Schema, Backend, Regel-Tag und Verpflichtungs-Hash, bevor
  `Err(KernelError.UnsupportedSmtCertificate)` zurückgegeben wird;
  Solver-Traces werden nicht erneut ausgeführt oder als
  Kernel-Beweisherleitungen vertraut.
- **Grundlagen- und Reflektionsinventare** — deklarierte Anforderungen und
  Richtlinienprüfungen, getrennt von Konsistenzbeweisen.
- **Separationslogik und Compiler-Testierung** — explizite Brücken- und
  Bewahrungsverpflichtungen mit ihrem jeweiligen individuellen Evidenzstatus.
- **`kernel_v0`-Bootstrap-Korpus** — Verum-seitige Regelbeschreibungen und ein
  manifestgestützter Wrapper um den direkten Checker.

**Ausgaben**

- **Export (`verum export`)** — unterstützt `typed-ir` (einzeldateibasiertes
  versioniertes typisiertes AST) und `owl2-fs` (OWL-2-Ontologie); lehnt
  externe Beweisassistenten-Formate (`lean`, `coq`, `agda`, `dedukti`,
  `metamath`) mit Exit-Code `106` ab, bevor eine Ausgabe geschrieben wird;
  siehe [Beweisexport](./proof-export.md).
- **Programmextraktion** — Curry-Howard-Lifting konstruktiver Beweise in
  ausführbaren Code (Verum / OCaml / Lean / Coq) über `@extract` /
  `@extract_witness` / `@extract_contract` sowie die Direktive
  `realize="<fn>"` für native Binding-Wrapper.

**Beobachtbarkeit**

- **Profiling auf Verpflichtungsebene** — Aufschlüsselung über
  `--profile-obligation` mit Laufzeiten pro Verpflichtung.
- **Diagnostische Solver-Seitenkanäle** — `--dump-smt` / `--solver-protocol` /
  `--lsp-mode`, durch jeden Solver-Adapter durchgereicht.
- **`core.verify`-Stdlib** — benutzerseitige Oberfläche als Spiegelbild der
  Compiler-Typen für `VerificationLevel` / `ProofAttempt` /
  `VerificationOutcome` / `CoherenceCert` / Zertifikats-Envelope.
- **SmtCertificate-Envelope (Schema v1)** — `schema_version`-Gate,
  `verum_version` + `created_at` + frei formbare `metadata`, maschinengeprüfte
  Schemavalidierung vor der Ablehnung mit `UnsupportedSmtCertificate` beim
  Replay.
- **Audit-Gate-Katalog** — 51 einzelne Inspektions-Gates über acht Bänder
  hinweg sowie der Aggregator `--bundle`, der Ausführungsbelege pro Lauf
  erfasst (`l4_load_bearing: false`), und sieben befehlsspezifische
  Modifikatoren.

## Siehe auch {#see-also}

- [Architektur → Vertrauenswürdiger Kernel](../architecture/trusted-kernel.md)
  (Hardware-/ABI-Perspektive auf denselben Kernel)
- [Architektur → SMT-Integration](../architecture/smt-integration.md)
  (Integrationspunkte zum Ersetzen von Backends)
- [Sprache → Verfeinerungstypen](../language/refinement-types.md)
  (Oberflächensyntax)
- [Werkzeuge → CLI](../tooling/cli.md) (`verum verify`, `verum audit`,
  `verum smt-stats`, `verum smt-info`)
