---
sidebar_position: 5
title: CBGR-Interna
description: "Verum-Dokumentation: CBGR-Interna."
locale: "de"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "5e62cc1a4033cb89"
slug: "/de/docs/architecture/cbgr-internals"
---

# CBGR-Interna {#cbgr-internals}

Diese Seite richtet sich an Compiler-Entwickler und alle, die sich für die
internen Mechanismen von CBGR (Capability-basierte Generationenreferenzen) interessieren. Die benutzerseitige Sicht finden Sie unter
[Sprache → CBGR](/de/docs/language/cbgr).

## Datenstrukturen {#data-structures}

### AllocationHeader {#allocationheader}

32 Bytes, jeder CBGR-verfolgten Allokation vorangestellt, auf 32 Bytes ausgerichtet
(eine vollständige Cache-Line auf x86_64 / aarch64).

```c
// stdlib/mem/header.vr, @repr(C, align(32))
type AllocationHeader is {
    uint32_t size;          //  4 B — Nutzdatengröße
    uint32_t alignment;     //  4 B — Ausrichtung der Nutzdaten
    uint32_t generation;    //  4 B — CBGR-Zähler, bei Freigabe erhöht
    uint16_t epoch;         //  2 B — Zähler für Überlaufsicherheit
    uint16_t capabilities;  //  2 B — 8 Capability-Flags
    uint32_t type_id;       //  4 B — Laufzeit-Typinformation
    uint32_t flags;         //  4 B — Drop-Implementierung, gepinnt usw.
    uint32_t reserved[2];   //  8 B — für zukünftige Verwendung reserviert
};
```

`generation` + `epoch` sind so angeordnet, dass sie mit einem einzigen
64-Bit-Atomzugriff geladen werden können — `load_generation_epoch_combined()` erledigt genau das
auf dem Fast-Path mit `Acquire`-Ordering. `free` verwendet `Release` auf demselben
Wort, sodass die Sichtbarkeit für Leser ohne vollständige Speicherbarriere garantiert ist.

### ThinRef\<T\> {#thinref}

16 Bytes. Wird für `T` mit bekannter Größe (`sized`) verwendet.

```c
type ThinRef is<T> {
    T*        ptr;
    uint32_t  generation;
    uint32_t  epoch_caps;  // 16 Bits Epoche + 16 Bits Capabilities
};
```

### FatRef\<T\> {#fatref}

32 Bytes. Wird verwendet, wenn `T` unsized ist (Slices, `dyn`), oder für innere
Referenzen, die einen Offset in eine größere Allokation benötigen.

```c
type FatRef is<T> {
    T*        ptr;                  // 8 B
    uint32_t  generation;           // 4 B
    uint32_t  epoch_caps;           // 4 B — Epoche:16 | Caps:16
    uint64_t  metadata;             // 8 B — Slice-Länge, dyn-Vtable, …
    uint32_t  offset;               // 4 B — ungleich null bei inneren Referenzen
    uint32_t  reserved;             // 4 B — Ausrichtung + Reserve für Erweiterungen
};
```

## Prüfsequenz {#check-sequence}

```c
T* deref(ThinRef<T> r) {
    Header* h = (Header*)((uint8_t*)r.ptr - sizeof(Header));
    if (__builtin_expect(h->generation != r.generation, 0)) {
        handle_use_after_free(&r, h);
    }
    return r.ptr;
}
```

Auf x86_64 kompiliert dies zu:

```
    mov    rax, [rdi]                 ; Zeiger laden
    mov    ecx, [rax - 16]            ; header.generation laden
    cmp    ecx, [rdi + 8]             ; mit ref.generation vergleichen
    jne    .uaf_handler
    ret
```

Gemessen: 55 Takte, ~13,8 ns auf einem M3 Max.

## Allokator {#allocator}

Basierend auf der Segment-Architektur von Mimalloc:

- **Segment**: 32 MiB virtueller Bereich, verzögert (lazy) committet.
- **Page**: Unterteilung eines Segments; jede Page enthält eine Größenklasse.
- **Größenklasse**: 73 Klassen in 12,5-%-Abständen, von 8 Bytes
  bis 4 MiB.
- **LocalHeap**: thread-lokaler Cache; sperrfreier (lock-free) Fast-Path.
- **Free-List**: pro Page, bei voller Page umgekehrt, um LIFO für
  Cache-Lokalität beizubehalten.

Freigeben eines Objekts:
1. Erhöht `header.generation` atomar.
2. Schiebt den Slot auf die Free-List der Page.

Ein Leser kann eine CBGR-Allokation explizit über `acquire_hazard` veröffentlichen, ihre Quelle erneut prüfen und den Guard bis zum letzten Zugriff behalten. Ein Eigentümer, der die Allokation aus der Veröffentlichung entfernt, übergibt sie an `retire_hazard`. Der prozessweite Scan behält eine zurückgezogene Allokation, solange irgendein Guard ihre Adresse schützt. Geschützte Leser und der zurückziehende Eigentümer müssen an diesem Protokoll teilnehmen.

Der auf `ThinRef.try_deref` lokale Guard endet, wenn die Methode zurückkehrt. Ein Eigentümer oder ein separat gehaltener Guard muss nachfolgende nebenläufige Verwendungen des zurückgegebenen Borrow abdecken.

## Generationsüberlauf {#generation-wraparound}

Generationen sind 32-Bit → Überlauf bei 4,29 Milliarden Allokationen pro
Objekt. Bei 1 ns pro Allokation sind das ~4,3 Sekunden pro Objekt — ein reales
Problem für enge Schleifen, die schnell allokieren und freigeben.

**Lösung**: Epochen. Jeder Thread erhöht periodisch einen 32-Bit-Epochenzähler
(alle 1 ms oder bei Signal). Referenzen tragen die Epoche bei ihrer
Erstellung. Wenn der Allokator eine Generation überlaufen lässt, erhöht er auch die
Epoche der Page; jede Referenz mit einer älteren Epoche schlägt bei der Prüfung fehl.

Bei 32-Bit-Epochen, die pro Thread mit 1 kHz weitergeschaltet werden, ist ein Überlauf für jede praktische Arbeitslast effektiv unmöglich.

## Capability-Bits {#capability-bits}

Die unteren 8 Bits des Felds `capabilities` (und die gespiegelten 8 Bits in
`ThinRef.epoch_caps`) kodieren eine monoton abschwächbare Capability-Menge:

| Bit | Name | Bedeutung |
|-----|------|-----------|
| 0 | `CAP_READ` | Lesen erlaubt (für eine lebende Referenz immer gesetzt) |
| 1 | `CAP_WRITE` | Schreiben erlaubt |
| 2 | `CAP_EXECUTE` | das Ziel ist aufrufbar (Funktionszeiger) |
| 3 | `CAP_DELEGATE` | die Referenz kann an einen anderen Kontext weitergegeben werden |
| 4 | `CAP_REVOKE` | der Inhaber kann ausstehende Kopien widerrufen |
| 5 | `CAP_BORROWED` | dies ist ein Borrow, kein Eigentümer |
| 6 | `CAP_MUTABLE` | `&mut`-Semantik (exklusiver Zugriff) |
| 7 | `CAP_NO_ESCAPE` | Optimierungshinweis: kann die Funktion nicht verlassen |

**Monotone Abschwächung**: Capabilities können nur *entfernt* werden, wenn eine
Referenz weitergereicht wird — eine Transformation `Database.readonly()`
löscht `CAP_WRITE` einmalig, und das Ergebnis kann sie niemals zurückerlangen. Der
Compiler erzwingt dies an jedem Konvertierungspunkt.

Ein Methodenaufruf für `Database.write(...)` emittiert eine Capability-Prüfung:

```c
assert((r.capabilities & CAP_WRITE) != 0);
```

Die Prüfung besteht aus einem AND und einem Sprung — ~1 ns, dominiert durch den Branch-Predictor.

## Statische Analysesuite zur Kompilierzeit {#compile-time-analysis-suite}

Die Stufenentscheidungen, die es dem Compiler erlauben, `&checked T` oder
`&unsafe T` anstelle von `&T` (Stufe 0) zu emittieren, stammen aus einer Reihe von
Analysen in `verum_cbgr`:

| Modul | Aufgabe |
|-------|---------|
| `tier_analysis.rs`          | einheitliche API — fasst die folgenden Ergebnisse zu Stufenentscheidungen pro Referenz zusammen |
| `escape_analysis.rs`        | Vorwärts-Datenfluss; vier Zustände: `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | verfeinert `Escapes` mit Herkunftsdaten für SBGL-Entscheidungen |
| `ownership_analysis.rs`     | verfolgt Move/Borrow/Consume pro Referenz |
| `concurrency_analysis.rs`   | Data-Race-Erkennung gesteuert durch `Send`/`Sync` |
| `lifetime_analysis.rs`      | klassisches Borrow-Checking |
| `nll_analysis.rs`           | nicht-lexikalische Lebensdauern (feingranulare Regionsinferenz) |
| `polonius_analysis.rs`      | Origin-Tracking im Polonius-Stil für schwierige Fälle |
| `dominance_analysis.rs`     | dominatorbasierte Promotion |
| `points_to_analysis.rs`     | Points-to-Graph im Andersen-Stil |
| `smt_alias_verification.rs` | SMT-gestützte Alias-Beweise, wenn die übrigen Analysen nicht eindeutig sind |

Die Pipeline führt Referenzen durch jede Analyse und erzeugt ein
`TierAnalysisResult`, das Entscheidungen pro `RefId` zusammen mit
Statistiken für den Stufenverteilungsbericht des Optimierers aufzeichnet.

### Promotionsregel {#promotion-rule}

Nur als `NoEscape` klassifizierte Referenzen kommen für eine SBGL-Promotion
(Stack-backed Generation-less) infrage. `MayEscape` und `Escapes`
bleiben auf Stufe 0. Wenn die rein syntaktischen Analysen nicht eindeutig sind,
fragt `smt_alias_verification.rs` den SMT-Solver, ob zwei Referenzen aliasen können
— Beweise jenseits von „nein“ fallen ebenfalls auf Stufe 0 zurück.

Typische Promotionsrate bei idiomatischem Code: 60–95 % der `&T`-Vorkommen
landen auf Stufe 1.

## Leistungswerte (M3 Max) {#performance-numbers-m3-max}

| Operation | Takte | Nanosekunden |
|-----------|-------|--------------|
| Ungeprüfte Dereferenzierung | 2 | 0,5 |
| `&checked T`-Dereferenzierung | 2 | 0,5 |
| `&T`-Dereferenzierung (heißer Header) | 55 | 13,8 |
| `&T`-Dereferenzierung (kalter Header) | 220 | 55 |
| Allokation (gecachte Größenklasse) | 40 | 10 |
| Freigabe + gen++ | 80 | 20 |
| Realloc (in place) | 60 | 15 |
| Realloc (verschiebend) | hängt ab | – |

## VBC-Stufen-Opcodes {#vbc-tier-opcodes}

Jede Stufe ist eine eigene VBC-Instruktion, sodass die Stufenentscheidung
bis hinunter zum Bytecode sichtbar ist — der Interpreter und die
AOT-Lowering-Pipeline lesen denselben Opcode.

| Opcode | Mnemonic | Bedeutung |
|--------|----------|-----------|
| 0x70 | `Ref`         | Unveränderlicher Borrow auf Stufe 0 |
| 0x71 | `RefMut`      | Veränderlicher Borrow auf Stufe 0 |
| 0x72 | `Deref`       | Dereferenzierung mit CBGR-Validierung |
| 0x73 | `DerefMut`    | Veränderliche Dereferenzierung mit Validierung |
| 0x74 | `ChkRef`      | Explizite Validierungsprüfung (Guard) |
| 0x75 | `RefChecked`  | Stufe 1 — vom Compiler als sicher bewiesen, 0 ns Dereferenzierung |
| 0x76 | `RefUnsafe`   | Stufe 2 — unsicher, 0 ns Dereferenzierung |
| 0x77 | `DropRef`     | Referenz fallen lassen (nur Buchführung) |

### Stufenverhalten über Ausführungsmodi hinweg {#tier-behaviour-across-execution-modes}

| Modus               | Stufe-0-Deref | Stufe-1-Deref | Stufe-2-Deref |
|---------------------|---------------|---------------|---------------|
| Interpreter         | vollständige Prüfung | vollständige Prüfung (Sicherheit zuerst) | vollständige Prüfung (Sicherheit zuerst) |
| AOT (LLVM, Debug)   | vollständige Prüfung | direktes Laden | direktes Laden |
| AOT (LLVM, Release) | vollständige Prüfung, eliminiert, wo die Escape-Analyse Sicherheit beweist | direktes Laden | direktes Laden |

Der Interpreter validiert absichtlich *jede* Dereferenzierung unabhängig von der
Stufe — er ist die standardmäßig sichere Ausführungsinstanz. Stufe 1 und Stufe 2 bieten
ihren 0-ns-Vorteil unter AOT, wo die Prüfung statisch weg-bewiesen wird.
Verum liefert keine JIT-Stufe aus: die AOT-Pipeline senkt
VBC über LLVM (für CPU) und MLIR (für GPU) ab, und der Interpreter
übernimmt jeden Nicht-AOT-Ausführungspfad. Eine spekulative Baseline-/JIT-Stufe
wurde evaluiert und entfernt, da sie angesichts dessen, wie
schnell der Interpreter bereits ist und wie effektiv die AOT-Pipeline
gestufte Prüfungen eliminiert, keinen ausreichenden Mehrwert bot.

### MLIR-Lowering {#mlir-lowering}

Der Dialekt `verum.cbgr` spiegelt die VBC-Opcodes wider:

```
verum.cbgr.borrow        / verum.cbgr.borrow_mut
verum.cbgr.deref         / verum.cbgr.deref_mut
verum.cbgr.store
verum.cbgr.drop
```

Die Lowering-Strategie ist eine der folgenden:

- `CbgrValidated` — Stufe 0, emittiert einen Aufruf in die Validierungsfunktion von `stdlib/mem`.
- `DirectLoad` — Stufe 1, senkt direkt zu `llvm.load` ab.
- `UncheckedLoad` — Stufe 2, senkt zu `llvm.load` ohne Metadaten-Dekorationen ab.

## Threads und Nebenläufigkeit {#threads-and-concurrency}

CBGR ist auf dem Fast-Path sperrfrei ausgelegt:

- Thread-lokale Heaps vermeiden Konkurrenz.
- Generationen sind atomare Lesezugriffe (keine Fences auf x86_64-TSO nötig).
- Hazard-Pointer ersetzen epochenbasierte Rückgewinnung für feingranularere Sicherheit.

Auf schwach geordneten Architekturen (aarch64) sorgen ein Acquire-Fence bei Dereferenzierung
und ein Release-Fence bei Freigabe für das notwendige Memory-Ordering.

## Konfigurationsparameter der Analyse {#analysis-configuration-knobs}

CBGR stellt über jeden statischen Analyse-Pass hinweg eine einheitliche Konfigurationsoberfläche bereit. **Jeder unten aufgeführte Schalter wird vom verarbeitenden Code respektiert** und durch einen Unit-Test im entsprechenden Analysemodul abgesichert — der benutzerseitige Vertrag lautet: „Feld setzen, Unterschied beobachten“.

Die Konfigurationen teilen eine einheitliche Struktur:

* Jede `*Config` trägt produktionstaugliche Standardwerte.
* Wo dieselbe Konfiguration mehrere Haltungen besitzt (aggressiv vs. konservativ vs. deaktiviert), stellen Factory-Konstruktoren sie bereit.
* Wo ein Ergebnis-Struct existiert, spiegelt es die Konfigurations-Booleschen-Werte über `*()`-Zugriffsmethoden wider, sodass Diagnose-Builder niemals den internen Zustand des Analysators erneut auslesen müssen.
* Schwellenwertfelder im Stil von `min_confidence` filtern jede Warnungsklasse identisch (ein Filter-Pass pro Detektor, zentral angewendet).
* Begrenzungsfelder `max_*` mit Standardwert `0` bedeuten „unbegrenzt“; jeder positive Wert begrenzt den Analyseaufwand auf Kosten möglicherweise übersehener Einträge im abgeschnittenen Rest (inline im Quellcode des Analysators dokumentiert).

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| Feld                   | Standard | Was es steuert                                         |
|------------------------|----------|--------------------------------------------------------|
| `infer_lifetimes`      | `true`   | Phase 1 (Erzeugung von Lebensdauern pro Referenz). Bei `false` überspringt der Analysator Phase 1 vollständig; nachgelagerte Phasen sehen eine leere `ref_lifetimes`-Map. Wird von Einbettern verwendet, die Lebensdauer-IDs aus einer vorgelagerten IR importieren. |
| `check_outlives`       | `true`   | Phase 4 (Constraint-Lösung). Bei `false` wird der Constraint-Vektor weiterhin bereitgestellt (Aufrufer mit eigenem Solver verarbeiten ihn), aber `violations` bleibt leer und `stats.constraints_solved == 0`. |
| `detailed_diagnostics` | `true`   | Bereitgestellt über `LifetimeAnalysisResult.detailed_diagnostics()`. Diagnose-Builder fragen dies ab, um zwischen ausführlicher (Span- / Regions- / Kettendetails) und kompakter (einzeilige Zusammenfassung) Darstellung zu wählen. |
| `max_iterations`       | `1000`   | Obergrenze für die Liveness-Fixpunktschleife. Verhindert, dass pathologische CFGs unbegrenzte Analysezeit beanspruchen. |

### `NllConfig` {#nllconfig}

| Feld                   | Standard | Was es steuert                                         |
|------------------------|----------|--------------------------------------------------------|
| `two_phase_borrows`    | `true`   | Bereitgestellt über `NllAnalysisResult.two_phase_borrows_enabled()`. Diagnose-Builder prüfen dies bei der Erklärung einer Ablehnung eines einphasigen Borrow — bei `false` kann die Meldung vorschlagen, Two-Phase-Borrows als Korrektur zu aktivieren; bei `true` ist die Ablehnung strukturell. |
| `polonius_mode`        | `false`  | Bereitgestellt über `NllAnalysisResult.polonius_mode()`. Markiert das Ergebnis für die nachgelagerte Polonius-Origin-Tracking-Verarbeitung. |
| `max_iterations`       | `1000`   | Obergrenze sowohl für die Liveness- als auch für die Constraint-Solver-Fixpunktschleife. |
| `detailed_diagnostics` | `true`   | Bereitgestellt über `NllAnalysisResult.detailed_diagnostics()` für ausführliche vs. kompakte Darstellung. |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| Feld                 | Standard         | Was es steuert                                      |
|----------------------|------------------|-----------------------------------------------------|
| `track_stack`        | `false`          | Bei `false` werden `AllocationKind::Stack`-Allokationen aus der Analyse ausgeschlossen (Stack-Lebensdauer ist strukturell, nicht Heap-artig). |
| `track_temporaries`  | `false`          | Gleiche Funktion wie `track_stack` für `AllocationKind::Temporary` (Allokationen für Ausdrucksergebnisse). Einbetter, die sie verfolgen müssen, aktivieren dies explizit. |
| `detect_leaks`       | `true`           | Pass zur Speicherleck-Erkennung. Bei `false` ist die Liste der Leak-Warnungen unabhängig vom Analysezustand leer. |
| `min_confidence`     | `0.5`            | Filtert jede Warnungsklasse (Double-Free, Use-after-Free, Leak), deren `confidence` unter dem Schwellenwert liegt. |
| `max_blocks`         | `0` (unbegrenzt) | Begrenzt den CFG-Block-Durchlauf in `extract_allocation_sites`. Kompromiss: begrenzter Analyseaufwand auf Kosten möglicherweise übersehener Allokationen im abgeschnittenen Rest. |

### `PoloniusConfig` {#poloniusconfig}

| Feld                   | Standard | Was es steuert                                         |
|------------------------|----------|--------------------------------------------------------|
| `max_iterations`       | `1000`   | Obergrenze für die Datalog-artige Fixpunktschleife in `compute_output_facts`. |
| `location_sensitive`   | `true`   | Bereitgestellt über `PoloniusAnalysisResult.is_location_sensitive()`. Diagnose-Builder prüfen dies bei der Erklärung einer Loan-Ablehnung — bei `false` kann die Meldung vorschlagen, die ortsabhängige Analyse als Korrektur zu aktivieren; bei `true` ist die Ablehnung strukturell. |
| `check_moves`          | `true`   | Bereitgestellt über `PoloniusAnalysisResult.check_moves_enabled()`. Nachgelagerte Konsumenten, die den Analysator mit `MoveTracker`-Integration umhüllen, prüfen dieses Flag, bevor sie den Tracker abfragen — `false` unterdrückt die Move-Fehlerklasse von der Diagnoseoberfläche. |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| Feld                     | Standard | Was es steuert                                         |
|--------------------------|----------|--------------------------------------------------------|
| `enable_interprocedural` | `true`   | Funktionsübergreifende Escape-Analyse. Deaktivierung fällt auf konservative Ergebnisse pro Funktion zurück. |
| `max_iterations`         | `100`    | Obergrenze für die interprozedurale Fixpunktschleife. |

### `AbstractionConfig` (pfadsensitive Prädikatabstraktion) {#abstractionconfig-path-sensitive-predicate-abstraction}

| Feld                   | Standard | Was es steuert                                         |
|------------------------|----------|--------------------------------------------------------|
| `max_abstraction_level`| `4`      | Begrenzt das von `abstract_predicate` angeforderte Abstraktionsniveau. Höher → aggressiver (weniger präzise). |
| `path_threshold`       | `50`     | `merge_similar_paths` überspringt die Arbeit, wenn die Pfadanzahl darunter liegt. |
| `use_smt_equivalence`  | `true`   | Steuert `check_equivalence_smt`. Bei `false` liefert die Methode die konservative Antwort „nicht beweisbar äquivalent“, ohne die SMT-Schicht aufzurufen (Statistikzähler wird weiterhin erhöht). Bereitgestellt über `smt_equivalence_enabled()`. |
| `use_subsumption`      | `true`   | Steuert `check_subsumption_smt` symmetrisch. Bereitgestellt über `subsumption_enabled()`. |
| `use_widening`         | `true`   | Hauptschalter über `abstract_level3`. Bei `false` fällt Stufe 3 auf Stufe 2 zurück (kein Widening) — bewahrt Präzision auf Kosten langsamerer Konvergenz bei tief verschachtelten Schleifen. Bereitgestellt über `widening_enabled()`. |
| `widening_threshold`   | `3`      | Bei aktiviertem Widening: führt Widening nach so vielen Iterationen auf demselben Prädikat-Hash durch. |
| `max_cache_size`       | `10000`  | Begrenzt die Abstraktions- / Äquivalenz- / Subsumptions-Caches, um das Speicherwachstum bei langen Läufen zu beschränken. |
| `incremental_merging`  | `true`   | Bereitgestellt über `incremental_merging_enabled()`. Externe Enumeratoren, die Pfadlisten erzeugen, fragen dies ab, um zu entscheiden, ob Pfade während ihrer Erzeugung in den Merger gefaltet werden (inkrementell) oder die vollständige Liste gesammelt und am Ende einmalig zusammengeführt wird. |

### `PromotionConfig` {#promotionconfig}

| Feld                   | Standard | Was es steuert                                         |
|------------------------|----------|--------------------------------------------------------|
| `enable_promotion`     | `true`   | Hauptschalter. Bei `false` fällt jede Referenz unabhängig von der Analyse auf `KeepManagedConservative` zurück. |
| `extra_conservative`   | `false`  | Fügt dem Promotionsurteil Sicherheitsprüfungen für Async/Await-Übergänge und Ausnahmepfade hinzu. `aggressive()` löscht es; `conservative()` setzt es. |
| `allow_heap_promotion` | `false`  | Bei `false` (Standard) fällt eine Referenz mit `is_stack_allocated == false` auf `KeepManagedConservative` zurück, selbst wenn Dominanz- und Escape-Analyse zustimmen. Der sichere Standard — Heap-verwurzelte Promotionen erfordern eine zusätzliche Liveness-Analyse, die der Analysator für diese Referenz nicht erzeugt hat. `PromotionConfig::aggressive()` setzt dies auf `true`. |
| `confidence_threshold` | `0.95`   | Reserviert für den zukünftigen konfidenzmarkierten Entscheidungspfad. Derzeit informativ. |

Komfortkonstruktoren:

| Konstruktor      | Wirkung |
|------------------|---------|
| `default()`      | Aktiviert mit dem sicheren Heap-Standard (keine Heap-Promotion). |
| `aggressive()`   | Aktiviert, erlaubt Heap-Promotion, niedrigerer Konfidenz-Schwellenwert (0.80). |
| `conservative()` | Aktiviert mit gesetztem `extra_conservative` und einem strengen Konfidenz-Schwellenwert (0.99). |
| `disabled()`     | Hauptschalter aus — jede Referenz bleibt verwaltet. |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| Feld                 | Standard         | Was es steuert                                        |
|----------------------|------------------|-------------------------------------------------------|
| `detect_data_races`  | `true`           | Pass zur Data-Race-Erkennung. `false` liefert eine leere Liste von Data-Race-Warnungen. |
| `detect_deadlocks`   | `true`           | Erkennung von Lock-Zyklen. `false` liefert eine leere Liste von Deadlock-Warnungen. |
| `check_thread_safety`| `true`           | Scan der Send/Sync-Oberfläche. |
| `min_confidence`     | `0.5`            | Filtert jede Warnung, deren `confidence` unter dem Schwellenwert liegt. |
| `max_accesses`       | `0` (unbegrenzt) | Begrenzt die Speicherzugriffsliste des Analysators. Sobald das Limit erreicht ist, kehrt `extract_accesses` vorzeitig zurück. |

### `EnhancedContextConfig` (kontextsensitive Analyse) {#enhancedcontextconfig-context-sensitive-analysis}

| Feld              | Standard | Was es steuert                                      |
|-------------------|----------|-----------------------------------------------------|
| `flow_sensitive`  | `false`  | Bereitgestellt über `ContextSensitiveAnalyzer.flow_sensitive_enabled()`. Nachgelagerte Analysen, die einen Zustand pro Fluss pflegen, fragen dies ab, um zu entscheiden, ob die Flow-State-Map installiert oder übersprungen wird. |
| `adaptive_depth`  | `false`  | Bei `true` installiert `with_config` eine `AdaptiveDepthPolicy::new(default_depth, max_depth)`, sodass der abhängige Slot aktiv wird. Bereitgestellt über `adaptive_depth_enabled()`. |
| `compression`     | `false`  | Bei `true` installiert `with_config` einen frischen `ContextCompressor`, falls keiner gesetzt ist; bereits vorhandene benutzerdefinierte Kompressoren bleiben erhalten. Bereitgestellt über `compression_enabled()`. |
| `default_depth`   | `3`      | Standard-Analysetiefe, die bei `adaptive_depth == false` verwendet wird. Bereitgestellt über `default_depth()`. |
| `max_depth`       | `10`     | Harte Obergrenze für die Kontexttiefe (Sicherheitsprüfung). Bereitgestellt über `max_depth()`. |

Der Komfortkonstruktor `EnhancedContextConfig::all_enabled()`
setzt die drei Booleschen Werte auf `true` und behält die Tiefen-Standards
(`3` / `10`) bei. Der Aufruf von `with_config(EnhancedContextConfig::all_enabled())`
auf einem frischen `ContextSensitiveAnalyzer::new()` erzeugt nun dieselbe
effektive Struktur wie der spezielle Konstruktor `with_all_enhancements()`
— `depth_policy` + `compressor` werden automatisch installiert.

### `ParallelConfig` (kontextsensitive parallele Analyse) {#parallelconfig-context-sensitive-parallel-analysis}

| Feld             | Standard | Was es steuert                                         |
|------------------|----------|--------------------------------------------------------|
| `threshold`      | `10`     | `should_parallelize` gibt `true` nur zurück, wenn die Eingabegröße diesen Wert erreicht. Unterhalb des Schwellenwerts läuft `analyze_parallel` sequenziell. |
| `max_threads`    | `0` (Rayon-Standard) | Bei `> 0` installiert `analyze_parallel` für die Dauer des Aufrufs einen eigenen `rayon::ThreadPool`, der auf diese Anzahl Worker begrenzt ist. Fehler beim Erstellen des Pools fallen auf den globalen Pool zurück. |
| `work_stealing`  | `true`   | Dokumentierte Haltung. Der zugrundeliegende Scheduler von Rayon arbeitet immer mit Work-Stealing; die Zugriffsmethode `work_stealing_enabled()` existiert für Diagnosen, die die deklarierte Haltung ausgeben. |

### `ValueTrackingConfig` (Tracking konkreter Werte zur Escape-Verfeinerung) {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| Feld                           | Standard | Was es steuert                                     |
|--------------------------------|----------|----------------------------------------------------|
| `enable_constant_propagation`  | `true`   | Konkrete Wert-Schreibvorgänge in `propagate_constant`, der Konstanten-Fast-Path in `propagate_binop` und der Merge-into-Concrete-Pfad in `propagate_phi`. Bei `false` wird kein konkreter Zustand aufgezeichnet; das nachgelagerte Constant-Folding sieht nichts. |
| `enable_range_analysis`        | `true`   | Zweig zur Bereichsverfeinerung in `propagate_binop`. Bei `false` wird die Bereichsberechnung vollständig übersprungen. |
| `enable_symbolic_execution`    | `true`   | Symbolische Spiegel-Schreibvorgänge in `propagate_constant`, `propagate_binop` und `propagate_phi`. Bei `false` wird kein `SymbolicValue` konstruiert. |
| `max_iterations`               | `100`    | Iterationslimit der Worklist in `track_concrete_values_with_config`. Begrenzt den Analyseaufwand bei pathologischen CFGs; nach Überschreitung stoppt die Propagation mit den bis dahin aufgezeichneten Blockzuständen (Best-Effort-Teilergebnis). |

Die drei Domänen-Schalter sind unabhängig — ein Verzicht auf Konstanten-Tracking
lässt symbolisches Tracking und Bereichs-Tracking aktiv (und umgekehrt),
sodass Aufrufer ein präzises Kosten-/Präzisionsprofil pro Analyse erstellen
können. Die Konfiguration wird bei der Konstruktion eines
`ValuePropagator` oder beim Ausführen des erweiterten Escape-Analysators übergeben; beide
respektieren dieselbe `ValueTrackingConfig`-Struktur und propagieren die
Schalter einheitlich durch ihre Worklist.

### `DiagnosticsConfig` {#diagnosticsconfig}

| Feld                   | Standard    | Was es steuert                                      |
|------------------------|-------------|-----------------------------------------------------|
| `file_name`            | `<source>`  | Span-Quelldateiname, der in gerenderten Diagnosen verwendet wird. |
| `include_tier_reasons` | `true`      | Hängt den Grund für Stufe 0 (Escape-Art, Dominanzstatus usw.) als Hinweis an. |
| `confidence_threshold` | `0.7`       | Unterdrückt Warnungen, deren Konfidenz unter dem Schwellenwert liegt. |
| `include_help`         | `true`      | Hängt den kanonischen Korrekturvorschlag (Fix-it) an. |
| `include_doc_urls`     | `true`      | Hängt die URL `verum-lang.org/errors/<code>` an. |

### Verdrahtungstests (Wirkungsnachweis) {#wire-up-tests-proof-of-effect}

Jeder oben aufgeführte Schalter besitzt einen entsprechenden Unit-Test in
seinem Analysemodul, der die dokumentierte Wirkung des Felds zusichert:

| Modul                  | Verdrahtungstests                                                |
|------------------------|------------------------------------------------------------------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result` (8-Zellen-Wahrheitstabelle über die drei Booleschen Werte) |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result` (4-Zellen-Wahrheitstabelle über die zwei Booleschen Werte) |
| `predicate_abstraction`| `config_accessors_mirror_construction_values` (16-Zellen-Wahrheitstabelle über die vier Booleschen Werte, in `tests/predicate_abstraction_integration_tests.rs`) |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive`                     |

Führen Sie das Inventar lokal aus mit:

```bash
cargo test -p verum_cbgr --lib analysis
```

## Siehe auch {#see-also}

- **[Stdlib → mem](/de/docs/stdlib/mem)** — benutzerseitige API.
- **[Sprache → CBGR](/de/docs/language/cbgr)** — Programmiermodell.
- **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)** — CBGR über
  Interpreter / AOT hinweg.
