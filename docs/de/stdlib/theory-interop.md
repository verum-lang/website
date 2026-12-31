---
sidebar_position: 3
title: "Theorie-Interop"
description: "Theorie-Registry, Kan-Erweiterungs-Übersetzung, Descent-Kohärenz-Audit, JSON-RPC-Austauschprotokoll, MSFS-Koordinaten, Kongruenzabschluss nach Nieuwenhuis-Oliveras und rahmenübergreifende Morita-Brücken."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen in allen 5 Submodulen unter core-tests/theory_interop: bridges ist complete (wobei oc_dc_bridge eine eigene partial-Suite besitzt), während core, protocol, congruence_closure, coord und coord_ordinal über partial-Abdeckung verfügen; native AOT-Parität sowie die Suiten für MsfsCoord/MsfsTheoremCoord werden gesondert verfolgt."
locale: "de"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/de/docs/stdlib/theory-interop"
---

# `core.theory_interop` — Primitive für den Theorieaustausch {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop` organisiert, übersetzt und auditiert **formal
repräsentierte Theorien** als Objekte in einem ∞-Topos. Es ist für
Beweisinfrastruktur und externe Werkzeuge vorgesehen (Theorembeweiser-Brücken,
IDE-Plugins und LLM-gestützte Übersetzer), die formale Theorien über
Systemgrenzen hinweg austauschen oder vergleichen.

- **Ring-Schicht:** Ring 5 (`domain` in `core/rings.toml`); das
  abhängigkeitsarme Submodul `core.theory_interop.coord` liegt tiefer in
  **Ring 3 (`runtime`)**, sodass `core.math.frameworks.registry` und
  Audit-Werkzeuge Koordinaten auflösen können, ohne die gesamte ∞-Topos- oder
  JSON-RPC-Schicht einzubinden.
- **Mount-Pfad:** `core.theory_interop` (Submodule `core`, `protocol`,
  `coord`, `congruence_closure` und `bridges`).

:::caution{title="Zielgruppe"}
Wenn Sie gewöhnlichen Anwendungscode schreiben, benötigen Sie dieses Modul
nicht. Wenn Sie Verifikationswerkzeuge, Brücken zu Beweisassistenten oder
automatisierte Dienste zum Theorienvergleich auf Verum aufbauen, lesen Sie
weiter.
:::

## Modulaufbau {#module-layout}

| Submodul | Ring | Operationen |
| --- | --- | --- |
| `core.theory_interop.core` | Ring 5 | Theorien laden, Aussagen übersetzen (manuell oder orakelgestützt), Descent-Kohärenz prüfen, Abhängigkeitsgraphen auditieren und Urteile klassifizieren |
| `core.theory_interop.protocol` | Ring 5 | JSON-RPC-2.0-Wire-Typen, typisierte Parameter-Parser, zustandsbehafteter Server und Methoden-Dispatcher |
| `core.theory_interop.coord` | Ring 3 | Klassifikation von Obstruktionsurteilen (`TranslationVerdict`), abzählbare `Ordinal`-Algebra und MSFS-`(framework, ν, τ)`-Koordinaten |
| `core.theory_interop.congruence_closure` | Ring 5 | Kongruenzabschluss nach Nieuwenhuis–Oliveras über endliche Grundterm-DAGs |
| `core.theory_interop.bridges` | Ring 5 | Rahmenübergreifende Morita-Brücken-Registry (`MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`) und gerichtete Übersetzungsmarker |

## Architektur-Stack {#architecture-stack}

`core.theory_interop` ist die **Anwendungsschicht** oberhalb des
mathematischen Fundaments unter [`core.math`](/de/docs/stdlib/math). Andere
Nutzer von `core.math` — Verifikation, Meta-Theoreme zur Kernel-Korrektheit und
Trennungslogik — zahlen nicht die Importkosten eines JSON-RPC-Servers oder einer
Brücken-Registry.

```text
Anwendungsschicht Theory-Interop (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — JSON-RPC-Server (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Ring 3)
 ├── congruence_closure.vr — Grundterm-Kongruenzabschluss nach Nieuwenhuis-Oliveras
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, MoritaBridgePair-Registry
        │
        ▼
Mathematisches Fundament (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, Statuspropagation
 ├── infinity_topos.vr  — ∞-Topos, Descent, Kohärenzverletzungen
 ├── kan_extension.vr   — Lan/Ran, Kommakategorien, Obstruktion
 ├── quantum_logic.vr   — quantenepistemische Zustände, Dichtematrizen
 ├── giry.vr            — Giry-Monade, LlmOracle, sample_above
 ├── cohesive.vr        — kohäsive Modalitäten (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, kognitive Erweiterung
 └── hott.vr            — kubische HoTT, Pfadtypen, Äquivalenzen
```

## Ein Theorie-Interop-Submodul wählen {#choosing-a-theory-interop-submodule}

| Bedarf | Verwenden | Primäre Oberfläche |
| --- | --- | --- |
| Aussagengraphen laden, manuelle oder orakelgestützte Übersetzungen ausführen, Descent-Kohärenz prüfen und Zyklen/hängende Verweise auditieren | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| Theorie-Registry, Übersetzung, Audit und Kohärenzprüfungen über eine strikte JSON-RPC-2.0-Grenze bereitstellen | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| MSFS-`(framework, ν, τ)`-Koordinaten auflösen, abzählbare Ordinalzahlen vergleichen oder Obstruktionsurteile in Ring 3 klassifizieren | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| Grundterm-Gleichheit über endliche DAGs mit garantierter Terminierung entscheiden | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| Bidirektionale Morita-Brücken-Registries (`OC ↔ DC`, `OWL 2 ↔ HTT`) inspizieren oder konstruktive Gauge-Entscheidungen ausführen | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| Die zugrundeliegenden mathematischen Primitive oder eigenständige Kernel-Beweisentlastung ohne JSON-RPC oder Brücken nutzen | [`core.math`](/de/docs/stdlib/math), [`core.proof`](/de/docs/stdlib/proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## Schnellstart {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Kernoperationen (`core.theory_interop.core`) {#core-operations-core-theoryinterop-core}

### Registry und Laden von Theorien {#registry-and-theory-loading}

`new_registry()` liefert eine leere `TheoryRegistry`. `list_theories(&registry)`
gibt registrierte Namen in Ladereihenfolge zurück. `find_theory(&registry, &name)`
gibt `Maybe<&LoadedTheory>` zurück. `load_theory(&mut registry, theory)` liefert
bei leerem oder doppeltem Namen `Maybe.None`, ohne ein Handle zu verbrauchen;
jede aufgenommene Theorie erhält das nächste fortlaufende Ganzzahl-Handle
beginnend bei `1`.

`Theory.new(name)` erzeugt einen leeren benannten Aussagengraphen.
`add_claim(claim)` nimmt jeden nichtleeren Aussagenbezeichner einmalig in
Einfügereihenfolge auf (was die ganzzahligen Indizes für Aussagenabbildungen
festlegt). `add_dependency(source, target)` erfasst eine Voraussetzungskante von
einer bekannten Aussage, lehnt leere Ziele und doppelte Kanten ab und behält
fehlende Ziele bei, damit der Auditor sie als hängende Referenzen melden kann.

| Typ / Funktion | Signatur | Semantik |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | In-Memory-Registry geladener Theorien und erfasster Übersetzungen |
| `new_registry` | `fn() -> TheoryRegistry` | Erzeugt eine leere Registry (`next_handle: 1`) |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | Methoden: `handle(&self) -> Int`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | Registriert einen eindeutigen, nichtleeren Theorienamen |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | Entleiht einen registrierten Theorieeintrag nach Namen |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | Registrierte Namen in Aufnahmereihenfolge |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | Genau dann `true`, wenn ein Übersetzungseintrag für `(source, target)` existiert |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Validiert und speichert (oder ersetzt atomar) eine Aussagenabbildung; ungültige Abbildungen bewahren jeden vorherigen Eintrag |

### Übersetzung und orakelgestützte Abbildung {#translation-and-oracle-assisted-mapping}

Jede Zielaussage erhält einen Slot in `TranslationResult`.
`optimistic_rank(index)` gibt den stärksten auf dieses Ziel abgebildeten
Quellstatus-Rang zurück, und `conservative_rank(index)` den schwächsten (beide
liefern `Maybe.None` für nicht abgebildete Ziele oder Indizes außerhalb des
gültigen Bereichs). `target_count()` zählt alle Zielaussagen einschließlich der
nicht abgebildeten.

Für jedes abgebildete Ziel beträgt die lokale Obstruktion
`min(|conservative - original| / max(original, 1), 1.0)`. Jedes nicht abgebildete
Ziel trägt `1.0` bei. `quality()` entspricht `1.0 - average_obstruction()`, und
eine leere Zieltheorie hat die Qualität `1.0`.

| Typ / Funktion | Signatur | Semantik |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | Gespeicherte Korrespondenz zwischen zwei benannten Theorien |
| `TranslationResult` | Methoden: `target_count(&self) -> Int`, `optimistic_rank(&self, index: Int) -> Maybe<Int>`, `conservative_rank(&self, index: Int) -> Maybe<Int>`, `average_obstruction(&self) -> Float`, `maximum_obstruction(&self) -> Float`, `quality(&self) -> Float` | Statusgrenzen je Ziel und aggregierte Obstruktionsstatistiken |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Wertet eine partielle Funktion von `(source_idx, target_idx)`-Paaren aus; liefert `Maybe.None` bei wiederholten Quellindizes oder Indizes außerhalb des Bereichs |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | Fragt `sample_above(oracle, &ctx, confidence)` für jede Quellaussage mit einem aus der Aussagen-ID abgeleiteten `ContextEmbedding` ab, löst passende Zielaussagen-IDs auf, überspringt Einträge außerhalb des Vokabulars oder unterhalb der Konfidenz und delegiert an `translate` |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | Klassifiziert `result.average_obstruction()` über `verdict_of` |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `true` für jedes Urteil außer `TranslationVerdict.Untranslatable` |

### Kohärenzprüfung {#coherence-checking}

`check_coherence(&registry, &pairs)` untersucht erfasste Übersetzungen für die
übergebenen geordneten Theorienamen-Paare. Fehlende Einträge erzeugen
Verletzungen; für komponierbare Paare prüft es, ob abgebildete Aussagen in die
nächste Theorie weitergeführt werden, und vergleicht direkte Übersetzungen mit
komponierten Übersetzungen sowie deren Abweichungen.

`CoherenceResult` implementiert `Display` und `Debug` (`Eq` entfällt
absichtlich, da `Obstruction` eine `List<CoherenceViolation>` trägt).

| Typ / Funktion | Signatur | Semantik |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | Methoden: `violation_count(&self) -> Int`, `obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | Descent-Kohärenzprüfung über erfasste Übersetzungen |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `true` für `Coherent`, `false` für `Obstruction` (auch wenn `severity == 0.0`) |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | Liefert `global_quality` bei `Coherent` oder `max(0.0, 1.0 - severity)` bei `Obstruction` |

### Abhängigkeits-Auditing (`AuditResult`) {#dependency-auditing-auditresult}

`audit_theory(&mut theory)` propagiert Statuswerte über den Aussagengraphen
(stuft Aussagen herab, deren Voraussetzungen schwächere Statuswerte besitzen)
und durchläuft den Graphen iterativ, um Zyklen und hängende Referenzen zu
erkennen. Die Gesundheit berechnet sich als `1.0 - min(total_issues / claim_count, 1.0)`
(bzw. `1.0` bei `claim_count == 0`). `audit_meta()` auditiert die eingebaute
Drei-Aussagen-Metatheorie `T_meta`.

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

Zugriffsmethoden auf `AuditResult` (dessen Felder modulprivat sind): `name(&self) -> Text`,
`claim_count(&self) -> Int`, `dependency_count(&self) -> Int`,
`status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`,
`dangling_count(&self) -> Int` und `health(&self) -> Float`.

Interne bewiesene formale Theoreme (`@verify(formal)`, `proof by auto`,
modulprivat in `core.theory_interop.core`): `yoneda_fully_faithful`,
`translation_quality_bounded`, `coherent_translations_compose`,
`meta_audit_succeeds` und `zero_obstruction_exact`.

## JSON-RPC-Wire-Protokoll (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### Umschlagtypen und Antwort-Helfer {#envelope-types-and-response-helpers}

| Typ / Funktion | Signatur / Felder | Semantik |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(private Felder)* | Konstruktor `JsonRpcRequest.new(id, method, params)`; `id = -1` kennzeichnet Benachrichtigungen |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(private Felder)* | Zugriffsmethoden `id(&self) -> Int`, `result(&self) -> Maybe<Text>`; genau eines von `result` oder `error` ist befüllt |
| `JsonRpcError` | `{ code: Int, message: Text }` *(private Felder)* | Implementiert `Display`, `Debug`, `PartialEq`, `Eq` |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | Hilfskonstruktor mit `id = 1` |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | Genau dann `true`, wenn `resp.result` `Maybe.Some(_)` ist |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | Genau dann `true`, wenn `resp.error` `Maybe.Some(_)` ist |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | Gibt den numerischen Fehlercode zurück oder `0`, falls kein Fehler vorliegt |

### Typisierte Parameter-Records und Parser {#typed-parameter-records-and-parsers}

Die Parameter-Decoder parsen ein vollständiges JSON-Dokument über striktes
JSON-Parsing (`core.encoding.json.parse_strict`) und lehnen doppelte
Objektschlüssel, unbekannte Felder in Theoriekörpern oder leere Bezeichner ab.
Ein Load-`body` oder ein Paar-Array (`map` / `pairs`) kann entweder direkt als
JSON oder verschachtelt als JSON-kodierter String übergeben werden.

| Record | Felder | Parser-Funktion |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(privates Feld)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — erwartet `name` und `body` (`claims` und/oder `dependencies`) |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(private Felder)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — erwartet `source`, `target` und optionales `map` |
| `AuditParams` | `{ theory_name: Text }` *(privates Feld)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — erwartet `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(private Felder)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — erwartet `pairs` |

Jedes Aussagenobjekt in `body.claims` muss genau vier Felder enthalten: `id`,
`claim_type` (ein Variantenname von `ClaimType`), `content` und `status` (ein
Variantenname von `EpistemicStatus`).

### Server und Methodenkatalog {#server-and-method-catalogue}

`new_server()` liefert einen leeren `TheoryInteropServer`.
`handle_request(&mut server, req)` (umhüllt von `serve_request`, das an der
Dachwurzel `core.theory_interop` re-exportiert wird) verarbeitet eine Anfrage
und gibt deren Antwort zurück.

| Methode | Parameter | Erfolgreiches JSON-Ergebnis |
| --- | --- | --- |
| `theory/list` | JSON-Objekt (`{}`) | Array registrierter Theorienamen in Ladereihenfolge |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`, Zähler (`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`) und `health` (auditiert einen eigenen Snapshot) |
| `claim/translate` | `source`, `target`, optional `map` | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` oder `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | JSON-Objekt (`{}`) | Auditergebnis der eingebauten `T_meta` |

**Vom Dispatcher zurückgegebene Fehlercodes:**

| Code | Bedeutung |
| --- | --- |
| `-32601` | Unbekannte Methode |
| `-32602` | Ungültige oder fehlerhafte Parameter, doppelter Theoriename oder Aussagenabbildung außerhalb des Bereichs |
| `1001` | Benannte Theorie nicht in der Registry gefunden |
| `1002` | Angefordertes Theoriepaar besitzt bei `theory/coherence` keine erfasste Übersetzung |

Beispiel-Parameter-Nutzlast für `theory/load`:

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Rahmenübergreifende Brücken (`core.theory_interop.bridges`) {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges` registriert gerichtete Übersetzungsmarker-Pakete
als einheitliche `MoritaBridgePair`-Einträge, die durch
`verum audit --bridge-discharge` auditiert werden.

| Element | Signatur / Wert | Semantik |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | Metadaten-Record für ein bidirektionales Brückenpaar |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | Genau dann `true`, wenn `pair.verdict` `TranslationVerdict.Morita` ist |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | Delegiert an `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | Genau dann `true`, wenn `pair.forward_markers == pair.inverse_markers` |
| `bridge_round_trip_property` | `@framework(diakrisis, ...)` `axiom` | Generische Korrektheitsaussage, die ausgewogene Paarung und zulässigen Round-Trip zusichert |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, `1` / `1` Marker | Registriertes AC/OC-Morita-Paar |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, `31` / `31` Marker | Registriertes OWL-2-↔-HTT-Morita-Paar für das DL-entscheidbare Fragment |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | Liefert `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` und `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

Die Vorwärtsbrücke (`owl2_to_htt.vr`) bildet Operatoren der direkten OWL-2-Semantik
(`core.math.frameworks.owl2_fs`) auf kategoriale Lurie-HTT-Bilder ab
(Prägarben, Monomorphismen, adjungierte Paare, Limites/Kolimites und
angereicherte Funktoren), und die Rückwärtsbrücke (`htt_to_owl2.vr`) bildet diese
HTT-Bilder für das DL-entscheidbare Fragment zurück auf OWL-2-Urbilder ab. Beide
Brücken deklarieren **31 gepaarte öffentliche Übersetzungsaxiome** passend zu
`MORITA_PAIR_OWL2_HTT` (`forward_markers: 31`, `inverse_markers: 31`) über
sechs Stufen hinweg: 5 Klassen-Axiome, 6 Objekt-Property-Axiome, 8
Charakteristik-Flag-Axiome, 7 Klassenausdrucks-Axiome, 2 Individuen-Axiome und
3 Daten-Property-Axiome (`DataProperty`, `DataSomeValuesFrom` und
`DataAllValuesFrom`).

Jedes Axiom sowohl in `owl2_to_htt.vr` als auch in `htt_to_owl2.vr` ist über
das OWL-2-Protokoll `Interpretation` und Quellausdrücke zeugenparametrisiert
mit nicht-vakuen, durch `Interpretation` geschützten `ensures`-Klauseln.

:::note{title="Fragmentumfang OWL 2 ↔ HTT"}
Die Morita-Äquivalenz ist für das Fragment der direkten OWL-2-DL-Semantik
treu, ohne eine Closed-World-Annahme einzuführen; höhere HTT-Objekte
außerhalb des DL-entscheidbaren Fragments werden nur approximiert.
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

Arbeitet auf `Articulation` und `Enactment` aus `core.action`:

| Element | Art / Signatur | Semantik |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | Linksadjungierte `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | Rechtsadjungierte `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | Identitäts-Normalvertreter auf dem aktuellen Fragment |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | Konstruktiver Äquivalenz-/Trennungszeuge |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | Vergleicht kanonisierte Artikulationen konstruktiv |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | Operationale Entscheidbarkeitsklassifikation |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | Liefert derzeit konservativ `GaugeVerdict.SemiDecidable` für jedes Paar |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | Zeugen-Records | Strukturierte Zeugen für die Diakrisis-Kapitel-16-Axiome (`round_trip_property`, `gauge_decidability_finite`, `gauge_semi_decidability_recursive`, `gauge_undecidable_general`) |

## MSFS-Koordinaten und Ordinalalgebra (`core.theory_interop.coord`) {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal` kodiert abzählbare Ordinalzahlen der Form `ω · n + k` unterhalb von
`ε_0` mittels `{ public omega_coefficient: Int, public finite_offset: Int }`, lexikographisch
geordnet. Beide Komponenten müssen nichtnegativ sein; Konstruktoren
bewahren rohe `Int`-Eingaben für Diagnosen, während ungültige negative
Paare keine Ordinalordnung und kein gültiges Label besitzen.

| Funktion | Signatur | Semantik |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | Endliche Ordinalzahl `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Lexikographische strikte Ordnung (`omega_coefficient`, dann `finite_offset`); `false`, wenn einer der Operanden eine negative Komponente besitzt |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Strukturelle komponentenweise Gleichheit (einschließlich ungültiger Paare) |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | Lexikographisches Maximum; propagiert einen ungültigen Operanden, wenn eine Seite ungültig ist |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | Genau dann `true`, wenn `o` gültig ist und `o.omega_coefficient == 0` gilt |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | Genau dann `true`, wenn `o` gültig ist und `o.omega_coefficient > 0` gilt |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | Formatiert `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"` usw., oder `"invalid"`, wenn eine Komponente negativ ist |

### `MsfsLabel`, `MsfsCoordOrigin`, `MsfsCoord` und `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

Koordinatendeklarationen unterscheiden die Herkunft des `(ν, τ)`-Labels eines Frameworks
(`tau == true` für intensional, `false` für extensional), anstatt für unbekannte
Frameworks ein Fallback-Label zu erfinden:

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — ein gültiges
  `(ν, τ)`-Koordinatenlabel.
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`.
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — paart einen
  Framework-Namen mit seiner Herkunft (`msfs_coord(framework, ordinal, tau)`
  konstruiert einen `MsfsCoordOrigin.Supplied`-Eintrag; `coord_of(articulation)`
  schlägt das Framework der Artikulation im eingebauten Katalog nach).
- Accessoren: `coord_framework(c) -> Text`,
  `coord_origin(c) -> MsfsCoordOrigin`,
  `coord_label(c) -> Maybe<MsfsLabel>` (liefert `Maybe.None` für
  `Unregistered`, `MetaClassifier` oder gelieferte ungültige negative
  Ordinalzahlen), `coord_as_text(c) -> Text` und `coord_eq(a, b) -> Bool`.
- `auto_induced_epsilon_coord(c)` bewahrt dasselbe `MsfsCoord`
  (verifiziert durch `auto_induced_epsilon_coord_preserves(c)`).

| Framework | Herkunft / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier` (Label nicht anwendbar) | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | extensional (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | extensional (`false`) |
| `owl2_fs` | `Catalogue(1)` | intensional (`true`) |
| `petz_classification` | `Catalogue(2)` | extensional (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | intensional (`true`) |
| `lurie_htt` | `Catalogue(ω)` | intensional (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | extensional (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | intensional (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | intensional (`true`) |
| Jeder andere Framework-Name | `Unregistered` (`coord_label` liefert `Maybe.None`) | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }`
aggregiert die framework-übergreifenden Abhängigkeiten eines Theorems mittels
`theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` und stellt sie
mittels `theorem_coord_as_text(t)` dar:

- `dependency_coords(t) -> List<MsfsCoord>` liefert die eingegebenen
  Koordinaten in Reihenfolge (einschließlich Wiederholungen und Herkunft).
- `dependency_label(t) -> Maybe<MsfsLabel>` liefert `Maybe.Some` mit dem
  Ordinalmaximum (`ord_max`) und der `tau`-Konjunktion über alle Eingaben,
  wenn `coords` nicht leer ist und jede Abhängigkeit ein gültiges
  `coord_label` besitzt; leere Eingaben oder jede nicht gelabelte/ungültige
  Abhängigkeit ergeben `Maybe.None`. Diese Faltung berechnet eine obere
  Abhängigkeitsschranke und begründet niemals ein Urteilsminimum (`minimum_status=unproven`).

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict` (`Morita`, `Strong`, `Moderate`, `Weak`,
`Untranslatable`; implementiert `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`,
`Debug`) klassifiziert einen Obstruktionswert über
`verdict_of(obstruction: Float)`. `verdict_as_text` liefert kleingeschriebene
Tags (`"morita"`, `"strong"`, `"moderate"`, `"weak"`, `"untranslatable"`), und
`verdict_admits` gibt für jede Variante außer `Untranslatable` `true` zurück.

| Obstruktion | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## Kongruenzabschluss (`core.theory_interop.congruence_closure`) {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure` implementiert das
Grundterm-Kongruenzabschlussverfahren nach **Nieuwenhuis–Oliveras** auf Basis von
`core.collections.union_find.UnionFindInt`. Auf eine Knuth-Bendix-Vervollständigung
wird bewusst verzichtet, da diese divergieren kann; der Signaturtabellen-Kongruenzabschluss
über einem endlichen Grundterm-DAG terminiert stets in höchstens `O(|terms|)`
Runden (jede Runde hasht Signaturen nicht-konstanter Terme `"symbol|c0,c1,..."`
in `O(|terms| · α(|terms|) · arity_avg · log|terms|)`).

### API-Referenz {#api-reference}

| Typ / Funktion | Signatur / Felder | Semantik |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(private Felder)* | Knoten in einem ganzzahlig indizierten Grundterm-DAG (`0..n`) |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | Konstruiert einen Term und speichert `arity` zwischen |
| `term_is_constant` | `fn(t: Term) -> Bool` | Genau dann `true`, wenn `t.arity == 0` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | Syntaktische Gleichheit vor dem Abschluss über `symbol`, `arity` und `args` |
| `Equation` | `{ lhs: Int, rhs: Int }` *(private Felder)* | Eingabegleichheit `lhs ≡ rhs` über Term-IDs |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | Konstruiert eine Gleichung |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(private Felder)* | Vollständiges endliches Term-Universum und abzuschließende Gleichungen |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | Konstruiert eine Gleichungsmenge |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(private Felder)* | Finale Äquivalenzklassen und Anzahl der Konvergenziterationen |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | Initialisiert `UnionFindInt` mit `eqs.equations` und iteriert Signaturtabellen-Verschmelzungen bis zum Fixpunkt |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | Kanonische Repräsentanten-ID der Äquivalenzklasse von `t_id` |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | Genau dann `true`, wenn `t1_id` und `t2_id` denselben Repräsentanten teilen |

Vertrauensgrenz-`@framework(diakrisis, ...)`-Axiome in
`congruence_closure.vr`: `congruence_close_terminates`,
`congruence_close_sound`, `congruence_close_complete` und
`gauge_decidability_via_congruence_closure`.

### Beispiel: `f(a) ≡ f(b)` aus `a ≡ b` ableiten {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## Status {#status}

| Datei | Status | Hinweise |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) deckt `TheoryRegistry`, `load_theory`, `translate`, `check_coherence`, `audit_theory`, `audit_meta` und Urteils-Hilfsfunktionen ab |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) deckt JSON-RPC-2.0-Parameter-Parser, alle sechs Server-Methoden und die Fehlerpfade `-32601`/`-32602`/`1001`/`1002` ab |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) deckt `Term`-Konstruktoren, syntaktische Gleichheit, Kongruenzpropagation nach Nieuwenhuis–Oliveras und Fixpunktkonvergenz ab |
| `coord.vr` | **partial** | `TranslationVerdict` ([core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)) und `Ordinal` ([core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)) bestehen unter dem Interpreter; Suiten für `MsfsCoord` / `MsfsTheoremCoord` werden gesondert verfolgt |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) deckt `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` und `registered_morita_pairs()` ab, und [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) deckt `translate`, `inverse`, `canonicalize` und `decide_gauge_on_fragment` ab; `htt_to_owl2` ist auf dem DL-entscheidbaren Fragment treu mit 31 zeugenparametrisierten Rückwärtsmarkern in 1-zu-1-Paarung mit `owl2_to_htt` |

## Siehe auch {#see-also}

- **[Stdlib → math](/de/docs/stdlib/math)** — die zugrundeliegenden ∞-Topos-, Kan-Erweiterungs-, epistemischen und Giry-Konstruktionen.
- **[Stdlib → action](/de/docs/stdlib/action)** — `Articulation`- und `Enactment`-Typen, die von `oc_dc_bridge` und `coord` verwendet werden.
- **[Stdlib → proof](/de/docs/stdlib/proof)** — Beweiszertifikate für übersetzte Theoreme.
- **[Verifikation → Beweise](/de/docs/verification/proofs)** — wie übersetzte Theoreme als Verum-`theorem`-Deklarationen erscheinen.
- **[Verifikation → MSFS-Koordinaten](/de/docs/verification/msfs-coord)** — operationale Konsistenzprüfungen für Koordinaten.
- **[Verifikation → OWL 2](/de/docs/verification/owl2)** — die OWL-2-Seite der `owl2_to_htt`-Brücke.
- **[Verifikation → Framework-Axiome](/de/docs/verification/framework-axioms)** — Auditing von `@framework`- und `@framework_translate`-Grenzen.
- **[Verifikation → Actic-Dual](/de/docs/verification/actic-dual)** — die durch `oc_dc_bridge` realisierte AC/OC-Dualität.
- **[Kochbuch → OWL-2-Reasoning](/de/docs/cookbook/owl2-reasoning)** — Ende-zu-Ende-Beispiel für Ontologie-Reasoning.
