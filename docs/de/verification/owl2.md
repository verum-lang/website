---
sidebar_position: 21
title: OWL-2-Integration
description: "Verum-Dokumentation: OWL-2-Integration."
locale: "de"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/de/docs/verification/owl2"
---

# OWL 2 — Direkte Semantik + Functional-Style-Syntax {#owl-2-direct-semantics-functional-style-syntax}

> Verum liefert OWL 2 Direct Semantics als erstklassiges
> Framework-Axiompaket aus. Die OWL-2-DL-Oberfläche, die
> Protégé / HermiT / Pellet / FaCT++ / ELK / Konclude bereitstellen,
> ist ein erstklassiger Bürger der Verum-Stdlib — jeder Operator der
> W3C-Empfehlung zu OWL 2 Functional Style existiert als benanntes
> `@framework(owl2_fs, "Shkotin 2019. ...")`-Axiom, das
> `verum audit --framework-axioms` unter der Framework-Gruppe
> `owl2_fs` aufzählt.

Diese Seite ist die umfassende Übersicht über den OWL-2-Stack. Sie
verbindet das [Framework-Axiomsystem](framework-axioms.md) (das die
Disziplin der vertrauenswürdigen Grenze bereitstellt) mit der
[MSFS-Koordinatenprojektion](msfs-coord.md) (die OWL 2 im
Diakrisis-Verband bei `ν=1, τ=intensional` verortet).

---

## Schnellstart {#quick-start}

Modellieren Sie eine explizite TBox-Subsumtionsaxiom-Liste und prüfen Sie die direkte Zugehörigkeit zur Klassenhierarchie in ausführbarem Verum:

```verum
/// Open-world concept subsumption check: every verified subclass relation preserves hierarchy depth.
type Subsumption is { sub_class: Text, super_class: Text };

fn is_direct_parent(axioms: &List<Subsumption>, child: &Text, parent: &Text) -> Bool {
    let mut i = 0;
    while i < axioms.len() {
        if axioms[i].sub_class == *child && axioms[i].super_class == *parent {
            return true;
        }
        i = i + 1;
    }
    false
}

fn main() {
    let tbox: List<Subsumption> = [
        Subsumption { sub_class: "Square", super_class: "Rectangle" },
        Subsumption { sub_class: "Rectangle", super_class: "Polygon" },
    ];
    let c = "Square";
    let p = "Rectangle";
    assert(is_direct_parent(&tbox, &c, &p));
    print("verification-owl2 TBox subsumption Square <= Rectangle verified");
}
```

## 1. Warum OWL 2 in Verum? {#1-why-owl-2-in-verum}

OWL 2 ist der W3C-Standard für Ontologie-Engineering — das formale
Rückgrat von SNOMED-CT (Medizin), der Gene Ontology (Biologie),
DBpedia (Enzyklopädie-Wissen), SUMO / Cyc (allgemeines
Alltagswissen-Schließen), DOLCE / BFO (Ontologie des Seins) und FIBO
(Finanzregulierung). Jeder gängige Wissensgraph ist entweder nativ
OWL 2 oder besitzt einen OWL-2-Export.

Der Import eines OWL-2-Korpus in einen typisierten Verifier ohne
Verum erzwingt die Wahl zwischen *einer handgeschriebenen Übersetzung*
(verlustbehaftet) und *einem Black-Box-DL-Reasoner ohne formale
Verbindung zum typisierten Kern* (unverifizierbar). Verums Stack
schließt beide Lücken:

- **Treue Übersetzung** — jede W3C-OWL-2-DS-Ableitung ist eine
  Verum-Ableitung, durch direkte zeilenweise Kodierung von
  [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol)
  Tabellen 1–10.
- **Vertrauenswürdige Grenze** — der OWL-2-Abhängigkeitsfußabdruck
  jedes Korpus wird durch `verum audit --framework-axioms` unter
  `owl2_fs` aufgezählt, genau wie bei jedem anderen Verum-Framework.
- **MSFS-Koordinate** — OWL-2-Theoreme landen bei
  `(owl2_fs, ν=1, τ=intensional)` im Diakrisis-Verband;
  frameworkübergreifende Komposition (z. B. medizinische
  SNOMED-CT-Subsumtionsbeweise, die ∞-kategoriale Infrastruktur
  aus Lurie HTT aufrufen) ist nur einen
  `core.theory_interop.translate`-Aufruf entfernt.

Zwei komplementäre Korrespondenzaussagen gelten gleichzeitig:

| Aussage | Richtung | Wie sie etabliert wird |
|---|---|---|
| **Treue Übersetzung** | jede OWL-2-DS-Ableitung ⇒ Verum-Ableitung | die Shkotin-wörtliche Kodierung (beachten Sie, dass `bridge_round_trip_property` in `core/theory_interop/bridges/mod.vr` ein postuliertes `public axiom` ist, kein bewiesenes Theorem) |
| **Morita-Äquivalenz** | OWL 2 DS ↔ in Verum kodiertes OWL 2 in *beiden* Richtungen | einheitliches Morita-Brückenpaar `(owl2_to_htt, htt_to_owl2)` |

Treue Übersetzung ist das, was die meisten Konsumenten benötigen —
jeder in Verum bewiesene OWL-2-Fakt ist ein Fakt in OWL 2.
Morita-Äquivalenz hebt die Aussage auf *„Verums OWL 2 **ist** OWL 2
bis auf kategoriale Äquivalenz“* durch die einheitliche
Morita-Paar-Infrastruktur in `core.theory_interop.bridges`: Die
Vorwärtsbrücke (`owl2_to_htt.vr`) ist mit der Rückwärtsbrücke
(`htt_to_owl2.vr`) gepaart, 31 Marker in jeder Richtung, registriert
als `MORITA_PAIR_OWL2_HTT` und auditiert über das einzelne generische
Axiom `bridge_round_trip_property`, das sich jedes Morita-Paar teilt.

---

## 2. Geltungsbereich — Direkte Semantik, nicht RDF-basierte Semantik {#2-scope-direct-semantics-not-rdf-based-semantics}

Das W3C liefert zwei OWL-2-Semantiken aus:

- **OWL 2 Direct Semantics (DS)** — die modelltheoretische Semantik,
  die jeder gängige Reasoner verwendet (HermiT, Pellet, FaCT++, ELK,
  Konclude). DS ist ein entscheidbares Fragment der
  SROIQ-Beschreibungslogik mit bekannten Komplexitätsprofilen je
  W3C-Profil (EL: P, QL: NL, RL: P, volles DL: 2NEXPTIME).
- **OWL 2 RDF-Based Semantics (RBS)** — graphbasierte Semantik über
  RDF-Tripeln. Unentscheidbar; vor allem für SPARQL-Interoperabilität
  genutzt.

Verum zielt **ausschließlich auf DS**. Drei Gründe:

- DS bietet Entscheidbarkeit und passt damit zu Verums
  Verifikationsleiter, die eine vorhersagbare Komplexität pro
  Strategie erwartet.
- RBS-Tripel lassen sich ohne eine Graphmodellierungsschicht, die
  `core.collections.Map<Text, Set<Text>>` duplizieren würde, nicht
  sauber auf Verums typisierte Verfeinerungsstruktur abbilden.
- Shkotin 2019 — die formale Brücke, die Verum importiert —
  formalisiert ausschließlich DS; für RBS existiert keine
  gleichwertige Formalisierung im Kernel.

Ein Konsument, der RBS benötigt (z. B. SPARQL-Interoperabilität),
würde ein separates Paket `core.math.frameworks.owl2_rbs` auf DS
aufschichten; die hier gewählte Kodierung schließt das nicht aus,
sondern hält lediglich die beiden Semantiken hinter getrennten
Moduleinstiegspunkten.

---

## 3. Dreischichtige Architektur {#3-three-layer-architecture}

Die OWL-2-Integration zerfällt in drei saubere Schichten, die jeweils
auf einen bestehenden Architekturplatz in Verum abbilden. OWL 2 wird
**in bestehende Oberflächen gehoben**, statt neue Infrastruktur
einzuführen.

| Schicht | Modul | Rolle |
|---|---|---|
| **L1 — Semantisches Framework** | `core.math.frameworks.owl2_fs` | 65 vertrauenswürdige `@framework(owl2_fs, ...)`-Axiome (64 Operatoren von W3C OWL 2 FS für Shkotin Tabellen 1–10 plus `count_o_spec`) und das Mengenquantor-Primitiv `count_o` |
| **L2 — Vokabularattribute** | sieben typisierte `Owl2*Attr`-Attribute | bewahren OWL-2-Vokabular im Quelltext für byte-identischen Roundtrip mit externen Reasonern |
| **L3 — Verifikationsverpflichtungen** | `theorem`-Deklarationen + `@verify(...)`-Leiter | Subsumtion, Klassifikation, Konsistenz werden gemäß der kanonischen Routing-Tabelle verteilt |

### 3.1 Schicht 1 — semantisches Framework-Paket {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs` liefert jeden Operator der
W3C-OWL-2-FS-Empfehlung als benanntes Axiom aus:

| Untermodul | Shkotin §X.Y / Tabelle | Operatoren |
|---|---|---|
| `types` | §Notation | Individual (Sorte `o`), Literal (Sorte `d`), `count_o_spec`-Axiom (1) |
| `count` | §21.5 | `count_o`-Funktion + Diagnose `E_OWL2_UNBOUNDED_COUNT` |
| `object_property` | §2.2.1 Tabelle 1 | `ObjectInverseOf` (1) |
| `data_range` | §2.2.2 Tabelle 3 | `DataIntersectionOf`, `DataUnionOf`, `DataComplementOf`, `DataOneOf`, `DatatypeRestriction` (5) |
| `class_expr` | §2.2.3 Tabelle 4 | `ObjectIntersectionOf`, `ObjectUnionOf`, `ObjectComplementOf`, `ObjectOneOf`; 8 Objekt-Property-Restriktionen; 9 Daten-Property-Restriktionen; 4 negative Bereichsbedingungen (25) |
| `class_axiom` | §2.3.1 Tabelle 5 | `SubClassOf`, `EquivalentClasses`, `DisjointClasses`, `DisjointUnion` (4) |
| `object_property_axiom` | §2.3.2 Tabelle 6 | Hierarchie + Kette (3) + Äquivalenz/Disjunktheit (2) + Domäne/Wertebereich (2) + 7 Charakteristik-Flags = 14 |
| `data_property_axiom` | §2.3.3 Tabelle 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional (6) |
| `datatype_definition` | §2.3.4 Tabelle 8 | `DatatypeDefinition` (1) |
| `key` | §2.3.5 Tabelle 9 | `HasKey` mit NAMED-Restriktion (1) |
| `assertion` | §2.3.6 Tabelle 10 | Same / Different + 4 ABox + 2 negative ABox (7) |

Jedes Axiom ist ein **Marker für die vertrauenswürdige Grenze**:

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

Der Axiomkörper ist eine Zitationsdisziplin: `verum audit --framework-axioms`
zählt den `owl2_fs`-Fußabdruck jedes Korpus zusammen mit der
Shkotin-Tabellen-Zitation jedes Axioms auf (und `--format json` gibt den
strukturierten JSON-Bericht zum Filtern nach Framework-Name aus). Die
Audit-Chronik zeichnet exakt auf, von welchen OWL-2-Operatoren ein Korpus
abhängt — es gibt keine versteckten Abhängigkeiten.

### 3.2 Schicht 2 — typisierte Attributfamilie (`Owl2*Attr`) {#3-2-layer-2-typed-attribute-family-owl2attr}

Sieben typisierte Attribute bewahren OWL-2-Vokabular im Quelltext,
sodass `verum export --to owl2-fs` sauber über Protégé / HermiT /
Pellet rundläuft:

```verum
@owl2_class
public type Person is { name: Text };

@owl2_subclass_of(Animal)
public type Mammal is { ... };

@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ... };

@owl2_property(domain = Person, range = Person,
               characteristic = [Symmetric, Transitive],
               inverse_of = knownBy)
public fn knows(a: Person, b: Person) -> Bool { ... }

@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

@owl2_has_key(ssn, birth_date)
public type Citizen is { ... };

@owl2_characteristic("Transitive")
public fn ancestor_of(a: Person, b: Person) -> Bool { ... }
```

| Attribut | Zweck | Ablehnungsbedingungen |
|---|---|---|
| `@owl2_class` | Typ als OWL-2-Klasse markieren (OWA nach W3C §5.6 — kein `semantics`-Argument zulässig) | jedes Argument wird abgelehnt |
| `@owl2_subclass_of(C)` | Unterklassenbeziehung | falsche Argumentanzahl |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | Disjunktheit | leere Liste |
| `@owl2_characteristic(F)` | Eines von sieben Flags | unbekanntes Flag (z. B. `Idempotent`) |
| `@owl2_property(domain, range, …)` | Objekt-/Daten-Property | fehlende `domain` oder `range`; unbekannter benannter Argumentschlüssel |
| `@owl2_equivalent_class(C)` | Äquivalenz | falsche Argumentanzahl |
| `@owl2_has_key(p, …)` | Schlüsselbedingung (NAMED) | leere Liste |

Jeder Attribut-Parser **lehnt** Tippfehler ab, statt sie stillschweigend
zu verwerfen — `@owl2_property(domian = Person, ...)` (Tippfehler bei
`domain`) liefert vom Attribut-Parser `Maybe.None` zurück. Der
Elaborationspass meldet das `None` als Parse-Zeit-Diagnose. Dies ist
nicht verhandelbar: Stilles Akzeptieren eines Tippfehlers würde eine
fehlerhafte Ontologie kompilieren lassen.

### 3.3 Schicht 3 — Verifikationsverpflichtungen {#3-3-layer-3-verification-obligations}

Die `@verify`-Leiter bildet OWL-2-Schlussfolgerungsaufgaben auf die
passende Strategie ab:

| OWL-2-Aufgabe | Strategie | ν-Ordinal | Begründung |
|---|---|---|---|
| Konsistenz einer Ontologie | `@verify(formal)` | ω | SMT-Erfüllbarkeit auf der gemeinsamen Verfeinerung |
| Klassifikation (EL/QL/RL) | `@verify(fast)` | 2 | Polynomialzeit-Profil; begrenztes SMT-Timeout |
| Klassifikation (volles DL) | `@verify(thorough)` | ω·2 | 2NEXPTIME; Portfolio-Dispatch |
| Subsumtion `C ⊑ D` | `@verify(formal)` | ω | Geschlossenes SMT-Ziel |
| Instanzprüfung `a : C` | `@verify(fast)` Laufzeit / `@verify(formal)` Kompilierzeit | variiert | Gewöhnliche Verfeinerungsprüfung |
| HasKey mit NAMED-Restriktion | `@verify(proof)` | ω + 1 | DL-Reasoner-Fall nach Shkotin §2.3.5 |
| Ontologie-Alignment | `@verify(reliable)` | ω·2 + 1 | Übereinstimmung mehrerer Backends erforderlich |
| Föderationskohärenz (Noesis) | `@verify(certified)` | ω·2 + 2 | Zertifikatsmaterialisierung + Export |

Dies legt die Dispatch-Semantik fest, sodass Benutzercode ein festes
Ziel hat.

---

## 4. Open World Assumption — die einzige Semantik {#4-open-world-assumption-the-only-semantics}

OWL 2 Direct Semantics arbeitet per Definition unter der **Open World
Assumption** (W3C OWL 2 Direct Semantics §5.6): Eine Interpretation `I`
ist genau dann ein Modell, wenn sie jedes angegebene Axiom erfüllt;
sie muss *keine* Vollständigkeit über nicht angegebene Fakten
erzwingen.

Das `owl2_fs`-Framework ist **ausschließlich OWA**:

- `@owl2_class` akzeptiert **kein** `semantics`-Argument. Das Attribut
  trägt nur den Marker; jedes `semantics = ...`-Argument ist ein
  Parse-Fehler.
- `@owl2_property` trägt ebenfalls kein Semantik-Flag.
- Das Audit-JSON (`verum audit --owl2-classify --format json`) gibt
  **kein** `"semantics"`-Feld pro Klasse aus.

### 4.1 Wo stattdessen Closed-World-Schließen lebt {#4-1-where-closed-world-reasoning-lives-instead}

Closed-World-Schließen über einer endlichen, benannten Domäne ist eine
normale Verum-Fähigkeit — aber sie lebt auf der **Verfeinerungstyp-
/ Wertebene**, nicht auf der OWL-2-Attribute-Ebene:

- **Verfeinerungstyp mit endlichem Zeugen.** Benutzer können
  `type FinitePerson is List<Person> { is_canonical_universe(self) }`
  deklarieren und OWA-Anfragen durch die Verfeinerung dieses Typs
  leiten. Der Abschluss ist explizit, bezeugt und im Audit prüfbar.
- **`count_o` + `assert_finite_domain`.** Das Modul
  `core.math.frameworks.owl2_fs.count` führt für jede
  Kardinalitätsanfrage einen expliziten Zeugen einer endlichen Domäne
  (`List<Individual>`) mit. Die HOL-Komprehension `|{y : I | P(y)}|`
  ist genau dann wohldefiniert, wenn der Zeuge geliefert wird; ein
  fehlender Zeuge löst `E_OWL2_UNBOUNDED_COUNT` aus, statt die Welt
  stillschweigend zu schließen.

Beide Oberflächen bewahren die OWA-Haltung von OWL 2 auf der
Attribute-Ebene und erlauben zugleich Closed-Domain-Schließen dort,
wo der Benutzer ausdrücklich ein endliches Universum beansprucht.

### 4.2 Warum diese Haltung tragend ist {#4-2-why-this-stance-is-load-bearing}

Drei unabhängige Gründe verankern gemeinsam die strikte OWA-Haltung:

1. **Spezifikationskonformität.** Eine `@verify(certified)`-Aussage
   erfordert, dass die Interpretation des Theorems dem zitierten
   semantischen Rahmen entspricht. Jeder CWA-Standard würde dies
   brechen: Ein auf Verum-Seite unter CWA zugelassener Beweis von
   `subClassOf(C, D)` überträgt sich nicht auf ein
   Pellet-/HermiT-Urteil, weil Pellet/HermiT unter OWA arbeiten.
   Roundtrip-Identität schlägt fehl.
2. **Korrektheitschronik.** `verum audit --owl2-classify` meldet
   Inferenzen. Eine Darstellung mit CWA-Vorgabe würde Inferenzen als
   korrekt kennzeichnen, die auf keinen externen OWL-2-Reasoner
   übertragbar sind — eine mechanische Unwahrheit, die durch die
   Audit-Chronik sichtbar würde.
3. **Architektonische Trennung.** Ein Semantik-Flag pro Attribut würde
   mit Verums bestehender Verfeinerungstyp-Maschinerie um dasselbe
   Closed-Domain-Schließen konkurrieren. Die Trennung richtet die
   Schicht auf ihre einzige Rolle aus: ein treues OWL-2-DS-Frontend.

---

## 5. Der Mengenquantor `count_o` {#5-the-counto-quantifier-of-quantity}

Shkotin 2019 führt einen Mengenquantor `#y:o P(y)` ein — die Anzahl
der OWL-2-Individuen, die P erfüllen. Verum liefert ihn unter
`core.math.frameworks.owl2_fs.count` aus:

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

Das Framework wählt konstruktive Korrektheit (der Benutzer liefert die
abgeschlossene Domäne) gegenüber Black-Box-Entscheidbarkeit:

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count ist total — Domäne ist durch Konstruktion endlich.
```

Für unbeschränkte Anfragen (ohne expliziten Domänenzeugen) liefert
die Begleitfunktion `count_o_unbounded` ein `Maybe<Int>`:

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

Der `Maybe.None`-Zweig kann automatisch hochgestuft werden: Erscheint
ein `count_o_unbounded`-Aufruf innerhalb eines Verfeinerungstyps mit
expliziter Kardinalitätsschranke, delegiert der Verifier an
Finite-Model-Finding, statt `Maybe.None` zurückzugeben.

### 5.1 Finite-Model-Finding-Dispatch — `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

Wird `count_o_unbounded` mit `Maybe.None` *innerhalb eines
Verfeinerungstyps mit expliziter Kardinalitätsschranke* aufgerufen —
die kanonische Form ist `{ x : Int | x ≤ K ∧ x = count_o(_, P) }` —,
so delegiert der Verifier über einen gezielten Dispatcher in der
SMT-Schicht an Finite-Model-Finding.

Der Dispatcher konstruiert eine `CountOQuery` mit:

| Feld | Bedeutung |
|---|---|
| `individual_sort` | Name der uninterpretieren Sorte (typischerweise `Individual`) |
| `predicate_body` | SMT-LIB-Körper des Prädikats `pred(y)` |
| `predicate_var` | Name der Parametervariablen (typischerweise `y`) |
| `bound` | Kardinalitätsschranke — eines von `LessEq` / `Equal` / `GreaterEq` / `Range` |
| `timeout_ms` | Solver-Timeout |

Er übersetzt die Anfrage in eine Finite-Model-Finding-Anfrage über
einer uninterpretierten Sorte `Individual` mit Kardinalität ≤ K:

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

Das SMT-Backend zählt erfüllende Interpretationen auf; der Dispatcher
extrahiert die Anzahl aus der `pred_o`-Definition des Modells (zählt
`(= y @Individual_<n>)`-Disjunkte; behandelt `true`-/ `false`-Kurzformen;
begrenzt auf die gefundene Domänengröße).

Das Ergebnis klassifiziert sich in vier orthogonale Ausgänge:

| Ergebnis | Bedeutung |
|---------|---------|
| `Decided { count, model_smtlib, elapsed_ms }` | Eine endliche Interpretation wurde gefunden; `count` ist tragend. |
| `BoundExceeded { bound, elapsed_ms }` | Kein Modell erfüllt die Kardinalitätsschranke — die Behauptung des Verfeinerungstyps ist strukturell falsch; wird zu einem harten Fehler hochgestuft. |
| `Unsupported { reason }` | Das FMF-Backend ist nicht verfügbar oder das Prädikat liegt außerhalb der FMF-Kodierung. Der Aufrufer fällt auf die `Maybe.None`-Semantik zurück. |
| `Timeout { elapsed_ms }` | Der FMF-Aufruf hat sein Zeitbudget ausgeschöpft. |

Integration des Fähigkeitsrouters: Ein Flag auf den Eigenschaften
des Ziels signalisiert „Finite-Model-Finding erforderlich“ und leitet
die Anfrage an ein Backend weiter, dessen Fähigkeitsprofil FMF
abdeckt. Der Dispatcher nutzt jedes bestehende Stück der
SMT-Infrastruktur wieder — den FMF-Anfragetyp und `find_finite_model`
für den eigentlichen Solver-Aufruf, den Standardfehler „backend not
linked“ für den Stub-Modus-Fallback und den bestehenden
Fähigkeitsrouter für das Routing.

### 5.2 Erkenner + Verifier-Vorpass {#5-2-recognizer-verifier-pre-pass}

Der Dispatcher ist über einen reinen AST-durchlaufenden Erkenner in
den Verfeinerungstyp-Verifier eingebunden. Jedes Verfeinerungsprädikat,
das durch den Verifier fließt, wird zunächst auf die kanonische
konjunktive Form untersucht (ein Kardinalitätsvergleich auf der
Verfeinerungsvariablen + ein `count_o_unbounded(_, |y| pred(y))`-Aufruf).
Bei einem Treffer übersetzt der Erkenner den Closure-Körper über den
bestehenden Ausdruck-zu-SMT-LIB-Übersetzer und konstruiert eine
`CountOQuery`; das Urteil des Dispatchers bildet auf das
Verifikationsergebnis ab:

| Erkenner- / Dispatcher-Ergebnis | Aktion von `verify_refinement` |
|---|---|
| Muster passt → `Decided { count, … }` | Liefert `Ok(ProofResult)` mit Beweisnotiz `count_o_fmf: count=N`. |
| Muster passt → `BoundExceeded` | Liefert `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))`. |
| Muster passt → `Unsupported` / `Timeout` | Fällt auf den Standard-SMT-Pfad zurück (rein additiv — blockiert nie den bestehenden Ablauf). |
| Muster passt nicht | Fällt auf den Standard-SMT-Pfad zurück. |

`@verify(runtime)` überspringt den Vorpass vollständig (und bewahrt
damit die Semantik „kein SMT, nur Laufzeitprüfungen“).

Die Mustermatrix des Erkenners unterstützt:

- Schrankenklauseln auf der Verfeinerungsvariablen in jeder der
  Vergleichsformen `it ≤ K`, `it < K`, `it ≥ K`, `it > K`, `it = K`.
  `Lt`- / `Gt`-Schranken normalisieren zu `LessEq(K-1)` /
  `GreaterEq(K+1)`.
- Beide Argumentreihenfolgen: `it ≤ K` und `K ≥ it` werden beide
  erkannt.
- Sowohl unqualifizierte (`count_o_unbounded(...)` nach `mount
  core.math.frameworks.owl2_fs.count`) als auch vollqualifizierte
  (`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`)
  Aufrufpfade.
- Verschachtelte Konjunktionen — `(it ≤ K ∧ B) ∧ count_call`.

Ablehnungen werden für Telemetrie klassifiziert: `NotCountOPredicate`
(kein `count_o_unbounded`-Aufruf), `NoBoundClause` (kein Vergleich,
der die Verfeinerungsvariable bindet), `UnsupportedClosure` (das
zweite Argument ist keine Closure mit einzelnem Bezeichner) oder
`UnsupportedPredicateBody` (der Körper lässt sich nicht nach SMT-LIB
übersetzen).

Die Kardinalitätsschranke ist eine Aussage auf Ebene des
Verum-Verfeinerungstyps und unterscheidet sich von jedem CWA-Flag auf
OWL-Ebene (das das Framework gemäß [§4](#4-open-world-assumption-the-only-semantics)
nicht zulässt). OWL 2 Direct Semantics bleibt unter Open World.

---

## 6. Praxisbeispiel — eine kleine Ontologie {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// Klassenhierarchie: Animal > Mammal > Person.
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// Disjunktheit: ein Salad ist weder Pizza noch IceCream.
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// Symmetrische + transitive Objekt-Property.
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// Funktionale Daten-Property.
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey: ein Citizen wird durch (ssn, birth_date) identifiziert.
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// Äquivalenz.
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// Eine Subsumtionsprüfung.
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

Der Compiler:

1. Installiert jedes `@framework(owl2_fs, ...)`-Axiom, das von den
   typisierten Attributen referenziert wird.
2. Emittiert Subsumtions- / Disjunktheits- /
   Charakteristik-Flag-Verpflichtungen gemäß der Verifikationsleiter.
3. Leitet jede Verpflichtung an das passende SMT-Backend weiter.
4. Zeichnet die Menge der Framework-Axiome im Build-Beleg für
   `verum audit --framework-axioms` und `verum audit --coord` auf.

---

## 7. Graph-Audit-Semantik — `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify` ist ein **graphbewusstes** Audit und
keine flache Marker-Aufzählung. Es durchläuft jedes `Owl2*Attr` im
Projekt, konstruiert den kanonischen OWL-2-Klassifikationsgraphen,
führt vier graphentheoretische Algorithmen darauf aus und beendet bei
jeder DL-Unerfüllbarkeitsbedingung mit einem Exit-Code ungleich null.

Der Graphtyp ist das kanonische `Owl2Graph` — eine einzige
Wahrheitsquelle, die mit dem OWL-2-Functional-Syntax-Exporter geteilt
wird ([§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)).
Beide Konsumenten parsen das Projekt genau einmal und lesen denselben
kanonischen Graphen.

### 7.1 Graphkonstruktion {#7-1-graph-construction}

`Owl2Graph` ist ein flacher Record mit vier Komponenten:

| Feld | Enthält |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — jede deklarierte Klasse / Property |
| `subclass_edges` | `Set<(Text, Text)>` — direkte Unterklassenbeziehungen |
| `equivalence_pairs` | `Set<(Text, Text)>` — symmetrisierte Äquivalenzpaare |
| `disjoint_pairs` | `Set<(Text, Text)>` — symmetrisierte Disjunktheitspaare |

Äquivalenzpaare und Disjunktheitspaare werden **symmetrisiert**
gespeichert: Schreibt der Benutzer `@owl2_disjoint_with([Pizza, IceCream])`
an `Salad`, speichert der Graph sowohl `(Salad, Pizza)` als auch
`(Pizza, Salad)`. Dies hält die Abschluss-Walker richtungsblind.

Jede Entität ist entweder eine Klasse oder eine Property.
Mehrfachattribut-Zusammenführung ist eingebaut: Trägt eine einzelne
Deklaration `@owl2_class` *und* `@owl2_subclass_of` *und*
`@owl2_disjoint_with` *und* `@owl2_has_key`, fließen alle vier in
denselben `Owl2Entity`-Record ein, ohne frühere Metadaten zu
überschreiben. Property-Attribute führen in gleicher Weise
Charakteristik-Flags aus einem reinen `@owl2_characteristic`-Block
in einen reichhaltigeren `@owl2_property`-Block derselben `fn`
zusammen.

### 7.2 Unterklassen-Abschluss {#7-2-subclass-closure}

`subclass_closure()` berechnet die **reflexiv-transitive**
Vorfahrenmenge jeder Klasse über iterative Fixpunktbildung — der
Verband möglicher Vorfahrenmengen ist endlich (nach oben beschränkt
durch das Quadrat der Entitätsanzahl), sodass Terminierung garantiert
ist.

Jeder Durchgang propagiert eine Ebene tiefer; der Fixpunkt wird nach
höchstens `depth(graph)` Iterationen erreicht. Für die kanonische
Pizza-Ontologie (~200 Klassen, Tiefe ~5) konvergiert der Abschluss in
Mikrosekunden.

### 7.3 Zykluserkennung {#7-3-cycle-detection}

Jede Klasse C mit `C ⊑* C` (transitiv) ist in DL unerfüllbar.
`detect_cycles` durchläuft Unterklassenkanten und markiert beide
Hälften jedes Zyklus:

- Direkte Selbstschleifen (`@owl2_subclass_of(self)`) werden über
  einfache Gleichheit auf den Kantenendpunkten erkannt.
- Transitive Zyklen werden über den Abschluss erkannt: Liegt `parent`
  im Vorfahrenabschluss von `child` und `child` in dem von `parent`,
  werden beide in die zyklische Menge aufgenommen.

Sowohl `child` als auch `parent` werden bei Erkennung eines
transitiven Zyklus hinzugefügt, sodass der Benutzer den gesamten Ring
statt nur einer Kante sieht. Die Ringlänge ist implizit im Abschluss
enthalten — jedes Mitglied des Zyklus erhält dieselbe Abschlussmenge.

### 7.4 Äquivalenzpartition {#7-4-equivalence-partition}

OWL-2-Äquivalenzen sind paarweise; das kanonische mathematische Objekt
ist die *Äquivalenzklassen-Partition*. `equivalence_partition`
berechnet sie über Union-Find:

1. Initialisiere `parent[c] = c` für jede in einem Äquivalenzpaar
   genannte Klasse.
2. Vereinige für jedes `(a, b)` in `equivalence_pairs` die beiden
   Wurzeln.
3. Gruppiere nach endgültiger Wurzel; gib Gruppen der Größe ≥ 2 aus.

Die Ausgabe ist `List<Set<Text>>` — jede Menge ist eine
Äquivalenzklasse. Der nachgelagerte OWL-2-FS-Exporter nutzt diese
Projektion, um genau ein `EquivalentClasses(...)`-Axiom pro Partition
auszugeben statt einer redundanten paarweisen Kante pro Deklaration.

### 7.5 Erkennung von Disjunktheits-/Unterklassenkonflikten {#7-5-disjoint-subclass-conflict-detection}

Die kanonische DL-Inkonsistenz: Eine Klasse C ist als *disjunkt von*
D deklariert UND C ist zugleich eine *Unterklasse von* D (direkt oder
transitiv). Eine solche Ontologie hat kein Modell.

`detect_disjoint_violations` liefert jedes verstoßende Paar — sowohl
„disjunkt zu sich selbst“ als auch Unterklassenkonflikte werden
aufgedeckt. Beide Richtungen werden geprüft (Disjunktheit ist
symmetrisch); jeder Verstoß erscheint genau einmal.

### 7.6 Inkonsistenzrichtlinie {#7-6-inconsistency-policy}

`audit --owl2-classify` propagiert Zyklen und Disjunktheitsverstöße
als **Exit-Code ungleich null**. Die CLI ist strikt: Jede
Inkonsistenz lässt den Build fehlschlagen. CI-Dashboards, die die
JSON-Ausgabe verarbeiten, sehen dieselben Arrays `cycles[]` und
`disjoint_violations[]`, sodass Dashboards PRs ablehnen können, die
Ontologiedefekte einführen, ohne das Audit selbst erneut ausführen
zu müssen.

---

## 8. OWL-2-Functional-Syntax-Export — `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs` durchläuft denselben `Owl2Graph`, der mit
dem Audit geteilt wird ([§7](#7-graph-audit-semantics-verum-audit-owl2-classify)),
und gibt eine zu Pellet / HermiT / Protégé / FaCT++ / ELK / Konclude
kompatible `.ofn`-Datei gemäß der W3C-Empfehlung zu OWL 2
Functional-Style Syntax (Second Edition, 11. Dezember 2012) aus.

### 8.1 Ausgabestruktur {#8-1-output-structure}

```text
# Exported by `verum export --to owl2-fs`.
# OWL 2 Functional-Style Syntax — round-trips through Pellet, HermiT,
# Protégé, FaCT++, ELK, Konclude. Sorted output for byte-deterministic
# CI diffs.

Prefix(:=<http://verum-lang.org/ontology/<package-name>#>)
Prefix(owl:=<http://www.w3.org/2002/07/owl#>)
Prefix(rdf:=<http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
Prefix(rdfs:=<http://www.w3.org/2000/01/rdf-schema#>)
Prefix(xsd:=<http://www.w3.org/2001/XMLSchema#>)

Ontology(<http://verum-lang.org/ontology/<package-name>>
  Declaration(Class(:Animal))
  Declaration(Class(:Mammal))
  Declaration(ObjectProperty(:knows))
  …
  SubClassOf(:Mammal :Animal)
  EquivalentClasses(:HumanBeing :Person2)
  DisjointClasses(:Mammal :Mineral)
  HasKey(:Citizen (:ssn :dob) ())
  ObjectPropertyDomain(:knows :Person)
  ObjectPropertyRange(:knows :Person)
  TransitiveObjectProperty(:knows)
  SymmetricObjectProperty(:knows)
  InverseObjectProperties(:knows :knownBy)
  …
)
```

Die Basis-IRI wird aus dem Feld `name = "..."` in `Verum.toml` abgeleitet
(typischerweise unter `[cog]`, mit Fallback auf `"verum-export"`) —
`http://verum-lang.org/ontology/<cog-name>`. Eine `:`-Präfixdeklaration
bildet den lokalen Namensraum auf diese IRI-Basis ab, sodass alle
lokalen Namensreferenzen im Körper (`:Animal`, `:knows`) ohne
Wiederholung der IRI pro Axiom korrekt aufgelöst werden.

### 8.2 Byte-Determinismus {#8-2-byte-determinism}

Jede Sammlung, die zum Körper beiträgt, wird alphabetisch sortiert.
Dasselbe Projekt erzeugt über Läufe, Dateisysteme und Plattformen
hinweg exakt dieselben Bytes — was den Export zu einem
CI-freundlichen Artefakt. Standardmäßig schreibt `verum export --to owl2-fs`
nach `certificates/owl2-fs/export.ofn`; übergeben Sie `-o <PATH>`, um einen
expliziten Dateipfad festzulegen:

```bash
verum export --to owl2-fs -o old.ofn
# ... Ontologie-Deklarationen bearbeiten ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

Dies erzeugt ein minimales Diff, das exakt die Änderung des Benutzers
hervorhebt.

Der De-Symmetrisierungsschritt bei der `DisjointClasses`-Ausgabe
verdient einen Hinweis: Der Graph speichert sowohl `(Pizza, IceCream)`
als auch `(IceCream, Pizza)` symmetrisiert; der Exporter behält nur
die lexikographisch kleinste Sortierung (`(IceCream, Pizza)`, da
`IceCream < Pizza`), sodass die Ausgabe genau ein
`DisjointClasses(...)`-Axiom pro deklariertem Paar enthält, nicht zwei.

### 8.3 Abbildung pro Attribut {#8-3-per-attribute-mapping}

| Verum-Attribut | OWL-2-FS-Axiom |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + Axiom pro Flag |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | `EquivalentClasses(...)` pro Partition |
| `@owl2_disjoint_with([...])` | `DisjointClasses(...)` pro Paar, lexikographisch sortiert |
| `@owl2_characteristic(F)` | `<F>ObjectProperty(:Name)` pro Flag |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

Charakteristik-Flags bilden direkt auf ihre kanonischen
W3C-Axiomnamen ab: `Symmetric` → `SymmetricObjectProperty`,
`Transitive` → `TransitiveObjectProperty`, `Functional` →
`FunctionalObjectProperty` usw. (insgesamt sieben gemäß Shkotin
Tabelle 6).

### 8.4 Roundtrip mit externen Werkzeugen {#8-4-round-trip-with-external-tools}

Das Paar `verum export --to owl2-fs` / `verum import --from owl2-fs <file.ofn>`
durchläuft einen Roundtrip mit jedem gängigen OWL-2-Reasoner. Der
Vertrag für Roundtrip-Identität: Eine Pellet-kompatible `foaf.owl`,
eingelesen über `verum import` und erneut exportiert über
`verum export`, erzeugt eine zur Eingabe byte-identische Ausgabe.
`verum audit --round-trip` auditiert Roundtrip-Marker auf Korpusebene
zusammen mit den OWL-2-Export-/-Import-Prüfungen des Projekts.

---

## 9. CLI-Workflow {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # OWL-2-Fußabdruck (unter owl2_fs)
verum audit --coord                                    # MSFS-Koordinatenprojektion
verum audit --owl2-classify                            # graphbewusste Klassifikation (§7)
verum audit --hygiene                                  # Artikulationshygiene
verum audit --epsilon                                  # Actic-ε-Verteilung (inkl. ε_classify)
verum audit --hygiene-strict                           # Bindungshygiene (CI)
verum verify --mode proof                              # Subsumtion / Klassifikation
verum export --to owl2-fs                              # OWL-2-FS-Emitter (§8)
verum import --from owl2-fs ontology.ofn               # OWL-2-FS-Importer
```

`verum audit --epsilon` erkennt `ε_classify` als das achte
Actic-Primitiv — eine mit `@enact(epsilon: "ε_classify")` dekorierte
Funktion wird als Ontologie-Klassifikationsarbeit eingestuft und
erscheint in einem eigenen Bucket der ε-Verteilung. Siehe
[OC/DC-duale Stdlib](actic-dual.md#2-the-eight-ε-primitives) für die
vollständige Primitivtabelle.

`verum audit --coord` projiziert jedes `owl2_fs`-Theorem auf seine
MSFS-Koordinate `(owl2_fs, ν=1, τ=intensional)` — das
SROIQ-DL-entscheidbare Fragment. Siehe [MSFS-Koordinate](msfs-coord.md)
für die vollständige Verbandsarithmetik.

---

## 10. Frameworkübergreifende Komposition {#10-cross-framework-composition}

Eine kanonische Brücke `owl2_fs → lurie_htt` überträgt OWL-2-Fakten
über die Axiomfamilie `@framework_translate` in die ∞-Topos- /
kategoriale Welt:

| OWL-2-Operator | HTT-Bild |
|---|---|
| Class | Prägarbe auf der diskreten Kategorie der Individuen (HTT 1.2.1) |
| ObjectProperty | Funktor zwischen Klassen-Prägarben |
| SubClassOf | Monomorphismus im Prägarben-Topos |
| EquivalentClasses | Isomorphismus |
| ObjectPropertyChain | Funktor-Komposition |
| HasKey | Bedingung darstellbarer Prägarben (HTT 5.1) |

Dasselbe Brückenmuster erweitert sich auf den Rest des
grundlegenden Sechserpacks (`baez_dolan`, `schreiber_dcct`,
`connes_reconstruction`, `petz_classification`) — jede neue Brücke
steuert ihre `@framework_translate`-Axiome bei, und ein OWL-2-Korpus
wird im Zielframework interpretierbar.

### Morita-Paarung — `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

Die Vorwärtsbrücke `owl2_to_htt.vr` ist mit `htt_to_owl2.vr` gepaart
(31 Marker in jeder Richtung). Das Paar ist als `MORITA_PAIR_OWL2_HTT`
in `core/theory_interop/bridges/mod.vr` registriert und wird von dem
**einzigen, vereinheitlichten** `bridge_round_trip_property`-Axiom
konsumiert, das jedes von Verum ausgelieferte Morita-Paar trägt. Es
gibt keinen Brücken-spezifischen Treueklassifikator und kein
Brücken-spezifisches Roundtrip-Modul — das kanonische Enum
`TranslationVerdict` aus `core.theory_interop.coord` (`Morita | Strong
| Moderate | Weak | Untranslatable`) klassifiziert jedes Brückenpaar
einheitlich. Das Hinzufügen eines neuen Morita-Paares ist ein Eintrag
in `registered_morita_pairs()` plus die beiden gerichteten
Übersetzungsmarker-Dateien — ohne Boilerplate.

---

## 11. Betriebliche Garantien {#11-operational-guarantees}

Der OWL-2-Stack liefert folgende beobachtbare Verträge:

1. **Kanonischer deterministischer Export.** `verum export --to owl2-fs`
   gibt sortierte, byte-deterministische OWL 2 Functional-Style Syntax mit
   Verum-Kopfkommentaren, `Prefix(:=<http://verum-lang.org/ontology/<name>#>)`,
   `ObjectProperty`-Deklarationen und normalisierten `HasKey(:C (:p) ())`-Axiomen
   aus (wobei externe OWL-Dateien normalisiert werden, statt beliebige
   Eingabedateien Byte für Byte zu reproduzieren).
2. **Klassifikationsprüfungen auf Graphebene.** `verum audit --owl2-classify`
   berechnet den reflexiv-transitiven `SubClassOf`-Abschluss,
   Äquivalenzpartitionen (Union-Find), die Erkennung von Unterklassenzyklen
   sowie die Erkennung von Disjunktheits-/Unterklasseninkonsistenzen direkt
   über `Owl2Graph` (es ist ein schneller Graph-Klassifikator und kein
   vollständiger DL-/EL-Reasoner wie HermiT für komplexe Klassenausdrücke
   oder Rollenketten).
3. **Vollständigkeit der Audit-Chronik.**
   `verum audit --framework-axioms` (mit `--format json` zum
   maschinellen Filtern nach `owl2_fs`) zählt jeden verwendeten
   OWL-2-Operator mit Shkotin-2019-Tabellen-/Zeilenzitat auf.
   (`verum audit --round-trip` auditiert separat Diakrisis-AC/OC-Dualitätszitate
   statt OWL-2-Export/-Import.)
4. **Frameworkübergreifende Nicht-Interferenz.** Ein Verum-Korpus,
   das `@framework(lurie_htt, …)`-Theoreme mit
   `@framework(owl2_fs, …)`-Ontologien mischt, kompiliert und
   verifiziert sauber.
5. **Theorieübergreifende Übersetzung.**
   `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`
   (3 Argumente: Quelle, Ziel und explizite partielle Abbildung
   `List<(Int, Int)>`) liefert `Maybe<TranslationResult>`.

---

## 12. Weiterführende Literatur {#12-further-reading}

- [Framework-Axiome](framework-axioms.md) — das
  `@framework(name, citation)`-System, das die vertrauenswürdige
  Grenze erzeugt, in der OWL 2 lebt.
- [MSFS-Koordinate](msfs-coord.md) — die Verbandsprojektion, die
  OWL 2 bei `ν=1, τ=intensional` verortet.
- [Artikulationshygiene](articulation-hygiene.md) — die
  Oberflächenhygiene, die mit selbstreferentiellen
  OWL-2-Klassenausdrücken interagiert.
- [Vertrauenswürdiger Kernel](trusted-kernel.md) — die Kernelregeln
  (`K-FwAx`, `K-Refine`), die OWL-2-Axiome verbrauchen.
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators
  from HOL point of view* — die formale Brücke zwischen OWL 2
  Direct Semantics und Higher-Order Logic, der die Kodierung dieses
  Moduls folgt.
- W3C OWL 2 Direct Semantics (Second Edition) Recommendation,
  11 December 2012. <https://www.w3.org/TR/owl2-semantics/>
- W3C OWL 2 Functional-Style Syntax (Second Edition)
  Recommendation. <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Second Edition).
  <https://www.w3.org/TR/owl2-primer/>
