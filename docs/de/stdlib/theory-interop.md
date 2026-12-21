---
sidebar_position: 3
title: "Theorie-Interop"
description: "Theorie-Registry, Übersetzung, Kohärenzprüfung, JSON-RPC-Austauschprotokoll."
status: partial
locale: "de"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "dcfb0928aae1bc68"
slug: "/de/docs/stdlib/theory-interop"
---

# `core.theory_interop` – Primitive für den Theorieaustausch {#core-theoryinterop-theory-interchange-primitives}

Ein forschungsorientiertes Stdlib-Modul, das **formal repräsentierte Theorien**
als Objekte in einem ∞-Topos organisiert, übersetzt und auditiert. Vorgesehen
für Beweisinfrastruktur und externe Werkzeuge, die Theorien über Werkzeuggrenzen
hinweg austauschen oder vergleichen müssen (Theorembeweiser-Brücken,
IDE-Plugins, LLM-gestützte Übersetzer).

:::note{title="Kanonischer Modulpfad"}
Importieren Sie Theorie-Interoperabilitäts-APIs aus `core.theory_interop` (oder
seinen Untermodulen `core.theory_interop.core`, `protocol`, `coord`,
`congruence_closure` und `bridges`).
:::

:::caution{title="Zielgruppe"}
Wenn Sie Anwendungscode schreiben, benötigen Sie dieses Modul nicht.
Wenn Sie einen Theorembeweiser auf Verum aufbauen oder externe automatische
Beweiser integrieren, lesen Sie weiter.
:::

## Modulaufbau {#module-layout}

| Modul | Operationen |
|---|---|
| `core` | Theorien laden, Aussagen übersetzen, Kohärenz prüfen und Abhängigkeiten auditieren |
| `protocol` | Anfragen verteilen und JSON-Ergebnisse kodieren |
| `coord` | Veröffentlichte Frameworks in Koordinaten auflösen |
| `congruence_closure` | Gleichheit zwischen Termen mit uniterpretierten Funktionssymbolen entscheiden |
| `bridges` | Zwischen unterstützten Theorierepräsentationen übersetzen |

## Architektur-Stack {#architecture-stack}

`core.theory_interop` ist die **Anwendungsschicht** eines wesentlich größeren
mathematischen Stacks unter [`math`](/de/docs/stdlib/math). Ein Aufrufer erhält
eine Einzeiler-API; die Kategorientheorie bleibt außerhalb der Aufrufstelle.

Diese Aufteilung ist bewusst gewählt. `core/math/` ist der kanonische Ort der
mathematischen Primitive und überall wiederverwendbar; dieses Modul bildet die
schmale benutzerseitige Oberfläche für die Theorie-Interoperabilität. Andere
Komponenten auf Basis von `core/math/` – Verifikation,
Kernel-Korrektheits-Metatheoreme, Separationslogik – zahlen nicht die
Importkosten eines JSON-RPC-Servers oder einer Brücken-Registry.

```
Anwendungsschicht für Theorie-Interop (dieses Modul)
 ├── core.vr      — load_theory, translate, check_coherence, audit
 └── protocol.vr  — JSON-RPC-Server (theory/list, claim/translate, …)
        │
        ▼
Mathematisches Fundament (core/math/)
 ├── epistemic.vr       — EpistemicStatus, Theory und endliche Aussagenabdeckung
 ├── infinity_topos.vr  — ∞-Topos, Abstieg, Kohärenzverletzungen
 ├── kan_extension.vr   — Lan/Ran, Kommakategorien, Obstruktion
 ├── quantum_logic.vr   — quantenepistemische Zustände, Dichtematrizen
 ├── giry.vr            — Giry-Monade, LLM-Orakel
 ├── cohesive.vr        — kohäsive Modalitäten (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, kognitive Erweiterung
 └── hott.vr            — kubische HoTT, Pfadtypen, Äquivalenzen
```

## Schnellstart {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Kerntypen {#core-types}

### Registry {#registry}

`new_registry()` gibt eine leere Registry zurück. `list_theories(&registry)`
gibt die Namen in Ladereihenfolge zurück. `find_theory(&registry, &name)` gibt
einen ausgeliehenen Eintrag zurück, sofern dieser Name vorhanden ist.
`load_theory` gibt `None` zurück bei einem leeren oder bereits registrierten
Namen. Der nächste erfolgreiche Ladevorgang erhält das nächste Handle.

### `LoadedTheory` {#loadedtheory}

`handle()` identifiziert den Eintrag. `claim_count()` zählt Aussagen und
`dependency_count()` zählt einzelne gerichtete Kanten. `snapshot()` gibt einen
eigenständigen Graphen für Operationen wie Statuspropagation zurück.

### Laden {#loading}

`Theory.new(name)` erzeugt einen leeren benannten Aussagengraphen.
`add_claim(claim)` akzeptiert jeden nicht-leeren Aussagenbezeichner genau
einmal. Bezeichner behalten ihre Einfügereihenfolge, welche die in einer
Aussagenzuordnung verwendeten Indizes festlegt. `add_dependency(source, target)`
erfasst eine Kante von einer bekannten Aussage zu einer Voraussetzung. Leere
Ziele und doppelte Kanten werden abgewiesen. Ein fehlendes Ziel wird für den
Auditor beibehalten.

## Übersetzung {#translation}

### `TranslationResult` {#translationresult}

Jedes Ziel besitzt einen Platz im Ergebnis. `optimistic_rank(index)` gibt den
stärksten Status unter den dorthin abgebildeten Aussagen zurück.
`conservative_rank(index)` gibt den schwächsten zurück. Beide geben `None`
zurück, wenn das Ziel keinen Beitrag hat oder der Index außerhalb des Bereichs
liegt. `target_count()` schließt nicht abgebildete Ziele ein.

Für ein abgebildetes Ziel ist die Obstruktion der absolute Abstand zwischen
dem konservativen und dem ursprünglichen Statusrang, geteilt durch das Maximum
aus eins und dem ursprünglichen Rang, gedeckelt bei eins. Ein nicht
abgebildetes Ziel trägt eins bei. `quality()` entspricht eins minus der
mittleren Obstruktion. Ein leeres Ziel hat die Qualität eins.

### Operationen {#operations}

`translate(&source, &target, &mapping)` gibt `Some(result)` für eine gültige
partielle Funktion zurück. Jedes Paar verbindet einen Quellindex mit einem
Zielindex. Mehrere Quellen können auf ein Ziel abbilden. Eine wiederholte Quelle
oder ein Index außerhalb des Bereichs gibt `None` zurück.

`registry.translate_claims(&source_name, &target_name, &mapping)` zeichnet
zudem die Korrespondenz für Kohärenzprüfungen auf. Ein erfolgreicher Aufruf
ersetzt die vorherige Korrespondenz für dieses geordnete Paar. Eine ungültige
Zuordnung lässt den vorherigen Eintrag bestehen.

## Kohärenz {#coherence}

### `CoherenceResult` {#coherenceresult}

`is_coherent(&result)` meldet das Urteil. `coherence_quality(&result)` meldet
die globale Qualität. Ein obstruiertes Ergebnis stellt außerdem
`violation_count()` und `obstruction_severity()` bereit.

### Operationen {#operations-1}

`check_coherence(&registry, &pairs)` untersucht aufgezeichnete Übersetzungen für
die angegebenen geordneten Theorienamen-Paare. Fehlende Einträge erzeugen
Verletzungen. Für ein komponierbares Paar wird geprüft, ob abgebildete Aussagen
in die nächste Theorie weitergeführt werden können. Wo eine direkte Übersetzung
existiert, vergleicht es die tatsächlichen Aussagenziele sowie die Abweichung
zwischen der direkten und der komponierten Übersetzung.

## Auditierung {#auditing}

`audit_theory(&mut theory)` propagiert Statuswerte durch den Aussagengraphen.
Eine Aussage mit einer schwächeren Voraussetzung kann herabgestuft werden. Das
Ergebnis meldet die Anzahl der Statusänderungen, erkannte Abhängigkeitszyklen
und hängende Referenzen sowie Aussagen- und Kantenanzahlen. Die RPC-Operation
auditiert einen eigenen Snapshot. `audit_meta()` auditiert den integrierten
Drei-Aussagen-Graphen.

## JSON-RPC-Protokoll (`protocol.vr`) {#json-rpc-protocol-protocol-vr}

### Envelope-Typen {#envelope-types}

Erstellen Sie eine Anfrage mit `JsonRpcRequest.new(id, method, params)`. Die ID
ist eine Ganzzahl und die Parameter sind ein JSON-Objekttext. Die Antwort
behält die ID bei. Erfolgreiche Antworten tragen JSON-Text in `result()`. Bei
einem Fehler gibt `error_code(&response)` den numerischen Code zurück.

### Typisierte Parameter-Records {#typed-parameter-records}

Der Decoder liest ein vollständiges JSON-Dokument und weist doppelte dekodierte
Objektschlüssel zurück. Ein Lade-Body enthält optionale Arrays `claims` und
`dependencies`. Eine Aussage liefert ihre eindeutige `id`, `claim_type`, Text
`content` und `status` unter Verwendung der Variantennamen aus
`core.math.epistemic`. Jede Abhängigkeit ist ein Paar von Aussagenbezeichnern.
Eine Übersetzungstabelle enthält Paare ganzzahliger Indizes. Eine
Kohärenzanfrage enthält Paare von Theorienamen. Ein Body oder Paar-Array kann
auch als JSON-kodierte Zeichenkette übergeben werden.

### Server {#server}

`new_server()` gibt einen leeren Server zurück. `handle_request(&mut server,
request)` (auf der Dachmodulebene auch als `serve_request` re-exportiert)
konsumiert eine Anfrage und gibt deren Antwort zurück. Eine
fehlerhafte Aussage, Zuordnung oder Abhängigkeit liefert den Fehler `-32602`,
bevor der Server den neuen Zustand veröffentlicht. Das Laden eines bereits
vorhandenen Namens ist ebenfalls ein Fehler. Eine unbekannte Theorie erzeugt
`1001`. Eine Kohärenzanfrage ohne aufgezeichnete Übersetzung erzeugt `1002`.
Unbekannte Methoden erzeugen `-32601`.

### Methodenkatalog {#method-catalogue}

| Methode | Parameter | Ergebnis |
|---|---|---|
| `theory/list` | Objekt | Registrierte Theorienamen in Ladereihenfolge |
| `theory/load` | `name`, `body` | Registrierter Name und Handle |
| `theory/audit` | `theory` | Anzahlen, Statusänderungen, Zyklen- und hängende Referenzanzahlen, Zustand |
| `claim/translate` | `source`, `target`, optional `map` | Erweiterungsanzahlen, mittlere und maximale Obstruktion, Qualität |
| `theory/coherence` | `pairs` | Kohärenzurteil und globale Qualität oder Schweregrad |
| `meta/audit` | Objekt | Integriertes Auditergebnis |

## Beispiel {#example}

Eine Ladeanfrage kann ein gewöhnliches JSON-Objekt als Body tragen.

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Rahmenübergreifende Brücken (`bridges/`) {#cross-framework-bridges-bridges}

Konkrete Übersetzungen zwischen benannten externen Frameworks. Jede Brücke ist
ein tragendes Artefakt, registriert mit `@framework(...)`-Markern und auditiert
durch `verum audit --bridge-discharge`.

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` — Morita-Paar {#bridges-owl2tohtt-vr-bridges-htttoowl2-vr-morita-pair}

Das **Morita-äquivalente Paar** für OWL 2 Direct Semantics ↔ Higher Topos
Theory. Die Vorwärtsbrücke (`owl2_to_htt.vr`) bildet jeden OWL-2-Operator auf
sein kategoriales Bild in HTT ab (Prägarben / Monomorphismen / adjungierte Paare /
Funktorkategorien); die Rückwärtsbrücke (`htt_to_owl2.vr`) bildet jedes
HTT-Bild zurück auf sein OWL-2-Urbild ab. **31 Marker in jede Richtung**,
1-zu-1 gepaart.

**Einzelner Registry-Eintrag.** Das Paar ist in `bridges/mod.vr` als
`MORITA_PAIR_OWL2_HTT` registriert und nutzt den einheitlichen Record
`MoritaBridgePair`, der jedes von Verum ausgelieferte Brückenpaar abbildet. Es
gibt keinen brückenspezifischen `Fidelity`-Klassifikator und kein
brückenspezifisches Round-Trip-Modul: Die kanonische Enumeration
`TranslationVerdict` aus `core.theory_interop.coord` klassifiziert jedes Paar
einheitlich, und ein einziges Axiom `bridge_round_trip_property` stützt die
Korrektheitsbehauptung jedes Paars.

**Korrektheitsbehauptung.** Treue Übersetzung gemäß W3C OWL 2 Direct Semantics
§5.6 – keine Closed-World-Annahme wird stillschweigend injiziert.
Morita-Äquivalenz wird strukturell durch die einheitliche Marker-Paarung und das
einzelne Axiom `bridge_round_trip_property` zugesichert, das jedes registrierte
Paar stützt.

**Querverweise:**

- [Verifikation → OWL-2-Integration](/de/docs/verification/owl2)
  – der vollständige OWL-2-Stack.
- [Kochbuch → OWL-2-Schlussfolgern](/de/docs/cookbook/owl2-reasoning)
  – Durchgängiges Pizza-Demo-Beispiel.
- [`owl2_fs`-Framework-Paket](/de/docs/verification/framework-axioms)
  – das Framework-Axiom-Inventar.

### `bridges/oc_dc_bridge.vr` {#bridges-ocdcbridge-vr}

Die Brücke arbeitet auf den Records `Articulation` und `Enactment` aus
`core.action`. `translate(articulation)` erzeugt ein Enactment, das die
übergebene Articulation enthält. `inverse(enactment)` gibt diese gespeicherte
Articulation zurück und bewahrt ihr Framework, ihr Zitat und ihre Herkunft.

`canonicalize(articulation)` gibt seine Eingabe zurück. `decide_gauge_on_fragment`
vergleicht kanonisierte Articulations und liefert eine konstruktive
`GaugeDecision` (`Equivalent { canonical_rep }` oder
`Distinct { left_normal, right_normal }`). Das Eichprädikat
`gauge_verdict_for(&left, &right)` akzeptiert zwei Articulations und gibt für
jedes Paar `GaugeVerdict.SemiDecidable` zurück. Das Modul definiert außerdem
die Zeugen-Records `RoundTripCertificate`, `Sigma1Certificate` und
`UndecidabilityReduction` sowie die Diakrisis-Framework-Axiome über diese
Typen. `bridges/mod.vr` registriert sowohl `MORITA_PAIR_OC_DC` als auch
`MORITA_PAIR_OWL2_HTT` in `registered_morita_pairs()`.

---

## MSFS-Koordinate (`coord.vr`) {#msfs-coordinate-coord-vr}

`coord_of(articulation)` gibt ein `MsfsCoord` zurück, das seinen
Framework-Namen, eine Ordinalzahl ν und den Booleschen Wert τ enthält. Ein
wahres τ wird als intensional und ein falsches τ als extensional dargestellt.
Der Framework-Name bestimmt die Koordinate. Zwei Articulations mit demselben
Framework und unterschiedlichen Zitaten haben dieselbe Koordinate.

| Framework | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | extensional |
| `petz_classification` | 2 | extensional |
| `arnold_catastrophe` | 2 | intensional |
| `owl2_fs` | 1 | intensional |
| `lurie_htt` | ω | intensional |
| `connes_reconstruction` | ω | extensional |
| `baez_dolan` | ω + 1 | intensional |
| `schreiber_dcct` | ω + 2 | intensional |
| Jeder andere Framework-Name | 0 | intensional |

`Ordinal` speichert einen ganzzahligen Koeffizienten von ω und einen endlichen
Versatz. `ord_omega_times_plus(n, k)` konstruiert ω·n + k. `ord_lt` vergleicht
zuerst den Koeffizienten und dann den Versatz. `theorem_coord` behält die
Framework-Namen in Eingabereihenfolge bei und nimmt die größte Ordinalzahl.
Sein τ ist intensional, wenn jede Eingabe intensional ist. Eine leere Eingabe
hat die Ordinalzahl null und ein intensionales τ.

`verdict_of(obstruction)` klassifiziert die Übersetzung anhand ihres
Obstruktionswerts. `verdict_admits` akzeptiert die ersten vier Urteile in der
Tabelle.

| Obstruktion | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| Über 0 bis einschließlich 0.05 | `Strong` |
| Über 0.05 bis einschließlich 0.20 | `Moderate` |
| Über 0.20 bis einschließlich 0.50 | `Weak` |
| Über 0.50 | `Untranslatable` |

---

## Kongruenzabschluss (`congruence_closure.vr`) {#congruence-closure-congruenceclosure-vr}

Eine Union-Find-basierte Kongruenzabschluss-Maschinerie für das
Gleichheitsfragment importierter Theorien. Wird vom SMT-Replay-Pfad verwendet,
wenn die vertrauenswürdige Basis strukturelle Gleichheiten erkennen muss, die
aus dem Beweisobjekt des externen Beweisers gehoben wurden. Die Implementierung
ist der standardmäßige E-Graph im Nelson-Oppen-Stil plus
Quotienten-Repräsentanten.

---

## Status {#status}

| Datei | Status | Hinweise |
|---|---|---|
| `core.vr` | **undokumentiert** | vollständiges load / translate / check_coherence / audit – keine Konformitäts-Suite in `core-tests/` |
| `protocol.vr` | **undokumentiert** | sechs JSON-RPC-Methoden (`theory/list`, `theory/load`, `theory/audit`, `claim/translate`, `theory/coherence`, `meta/audit`) – keine Konformitäts-Suite in `core-tests/` |
| `congruence_closure.vr` | **undokumentiert** | Union-Find + Kongruenzregel + Sättigung – keine Konformitäts-Suite in `core-tests/` |
| `coord.vr` | **ungeprüft** | vollständige Registry + Ordinalkoordinaten-Resolver – [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **vollständig** / gemischt | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) deckt `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` und `registered_morita_pairs()` ab; `htt_to_owl2` deckt das DL-entscheidbare Fragment ohne ∞-Gruppoide ab |

## Siehe auch {#see-also}

- **[math → infinity_topos](/de/docs/stdlib/math)** – die zugrunde liegenden
  ∞-Topos-Konstruktionen.
- **[math → kan_extension](/de/docs/stdlib/math)** – theoremerhaltende
  funktorielle Übersetzung.
- **[proof](/de/docs/stdlib/proof)** – Beweiszertifikate für übersetzte
  Theoreme.
- **[Verifikation → Beweise](/de/docs/verification/proofs)** – wie
  durch Interop übersetzte Theoreme zu Verum-`theorem`-Deklarationen werden.
- **[Verifikation → MSFS-Koordinate](/de/docs/verification/msfs-coord)** –
  die operationale Koordinatenkonsistenz-Maschinerie.
- **[Verifikation → OWL 2](/de/docs/verification/owl2)** – die OWL-2-Seite
  der `owl2_to_htt`-Brücke.
- **[Verifikation → actic-dual](/de/docs/verification/actic-dual)** –
  die AC/OC-Dualität, die `oc_dc_bridge` realisiert.
