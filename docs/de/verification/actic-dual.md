---
sidebar_position: 19
title: "OC / DC Duale Stdlib (Actic)"
description: "Verum-Dokumentation: OC / DC Duale Stdlib (Actic)."
locale: "de"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/de/docs/verification/actic-dual"
---

# Objektzentriert vs. Abhängigkeitszentriert — die duale Stdlib {#object-centric-vs-dependency-centric-the-dual-stdlib}

> Gemäß Diakrisis 108.T (AC/OC-Morita-Dualität) besitzt jede
> Artikulation α ein kanonisches Enactment ε(α). Verum liefert das
> Dual als erstklassige Stdlib-Schicht mit: `core.math.*` (OC,
> Artikulationen) und `core.action.*` (DC, Enactments). Die Adjunktion
> α ⊣ ε wird durch das Paar `epsilon` / `alpha_of` realisiert, wobei
> die Einheitsidentität vom Kernel durchgesetzt und die Koeinheitsidentität
> bis auf Gauge-Kanonisierung bezeugt wird.

---

## 1. Die Dualität in Kürze {#1-the-duality-briefly}

Eine **mathematische Theorie** lässt sich auf zwei komplementäre Arten
darstellen:

- **Objektzentriert (OC)** — was *existiert*: die Objekte, Morphismen,
  Axiome, das Diskursuniversum.
- **Abhängigkeitszentriert (DC)** — was *getan wird*: die Praktiken,
  die Schritte, die ein Akteur ausführt, das operationale Protokoll
  einer Herleitung.

Klassische Beweisassistenten (Coq, Lean, Agda, F\*, …) liefern die
OC-Seite aus: Theoreme, Typen, Taktiken. Die DC-Seite — die Spur,
welches ε-Primitiv (`math`, `compute`, `observe`, `prove`, `decide`,
`translate`, `construct`) für welche Artikulation aktiviert wurde —
bleibt dem Benutzer / der IDE / den Werkzeugen überlassen. Diakrisis
108.T (das AC/OC-Morita-Dualitätstheorem) zeigt, dass beide Seiten
kategoriell äquivalent sind: Jede Artikulation induziert automatisch ein
kanonisches Enactment, und jedes Enactment trägt eine eindeutige
Artikulation.

Verum ist der erste Beweisassistent, der **beide** Hälften der
Dualität als Stdlib ausliefert. Die DC-Seite ermöglicht:

- Funktionsweises ε-Koordinaten-Audit (`verum audit --epsilon`).
- Theoremweise MSFS-Koordinatenprojektion `(Framework, ν, τ)`.
- Kompositionales Schließen darüber, *welches* ε-Primitiv in welchem
  Schritt einer Kette aktiviert wurde — eine Granularität, die in
  reinen OC-Systemen nicht verfügbar ist.

---

## 2. Die acht ε-Primitive {#2-the-eight-ε-primitives}

`core.action.primitives` liefert sieben kanonische
Diakrisis-Primitivakte sowie die Katalogerweiterung `ε_classify` für
Ontologie-Klassifikation und Subsumptionsprüfungen. Alle acht sind
Blätter des Actic-Duals:

| Primitiv | Oberflächenname | Diakrisis-Intention |
|---|---|---|
| `EpsilonMath` | `ε_math` | Reines mathematisches Schließen (intuitionistisch, Propositionen als Typen). |
| `EpsilonCompute` | `ε_compute` | Auswertung total berechenbarer Funktionen. |
| `EpsilonObserve` | `ε_observe` | Nur-lesende Beobachtung eines externen Zustands. |
| `EpsilonProve` | `ε_prove` | Erzeugung eines Beweiszeugen per Taktik / erneuter Kernel-Prüfung. |
| `EpsilonDecide` | `ε_decide` | Verzweigung anhand eines entscheidbaren Prädikats. |
| `EpsilonTranslate` | `ε_translate` | Framework-übergreifende Übersetzung von Artikulationen (Kan-Erweiterung). |
| `EpsilonConstruct` | `ε_construct` | Konstruktiver Existenzbeweis, der einen Zeugen liefert. |
| `EpsilonClassify` | `ε_classify` | Ontologie-Klassifikation / Subsumption / Instanzprüfung (die Erweiterung der Verifikationsoberfläche). |

Klassifizierungsprädikate (`is_observational`, `is_constructive`,
`is_proof_producing`, `is_decision_point`, `is_translation`,
`is_classification`) heben jedes Primitiv auf ein `Bool`, sodass
Benutzercode ein Pattern-Matching auf die *Art* von ε vornehmen kann,
ohne alle acht Fälle aufzuzählen.

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. Der Typ `Articulation` {#3-the-articulation-type}

`core.action.articulation` liefert die syntaktische Projektion einer
Artikulation — einen flachen Record, der Framework-Name, Zitation und
Abstammungslinie (Lineage) trägt:

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

Das neutrale Element `raw_actic_articulation()` wird von Enactments
verwendet, die direkt aus einem bloßen ε-Primitiv gehoben werden — es
drückt aus: „dies ist Diakrisis Actic §1 (kanonisches Primitiv), noch
kein spezifisches Fundament gewählt“. `primitive_articulation(p)`
erzeugt die Actic-Artikulation pro Primitiv; `articulation_eq(a, b)`
ist die strukturelle Gleichheit.

Dies ist eine *syntaktische* Projektion des 2-kategoriellen
Diakrisis-Begriffs: Eine echte Artikulation ist ein Objekt von
`⟨⟨·⟩⟩` (dem klassifizierenden 2-Stack `𝔐` der Rich Foundations,
MSFS). Der flache Record genügt für Arithmetik auf Stdlib-Ebene; die
vollständige 2-kategorielle Struktur lebt in
[`core.theory_interop`](msfs-coord.md).

---

## 4. Enactments {#4-enactments}

`core.action.enactments` liefert den Typ `Enactment` — eine Folge von
ε-Primitiven zuzüglich eines A-Modalitäts-Aktivierungsrangs, angeheftet
an die Artikulation, die es ausführt (enacted):

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 Konstruktoren und elementare Operationen {#4-1-constructors-and-elementary-operations}

| Operation | Diakrisis-kanonischer Alias | Semantik |
|---|---|---|
| `primitive_enact(p)` | — | Hebt ein ε-Primitiv in ein Enactment mit `articulation = primitive_articulation(p)`. |
| `identity_enact()` | — | Leeres Enactment; Aktivierungsrang 0; `articulation = raw_actic_articulation()`. |
| `compose(a, b)` | `enact_then(a, b)` | Sequentielle Komposition `a then b`. Schrittlisten werden konkateniert; Aktivierungsrang = max; Artikulation absorbiert (raw absorbiert in non-raw; Nichtübereinstimmung zweier non-raw-Werte fällt auf raw zurück, um einen Gauge-Konflikt zu signalisieren). |
| `enact_par(a, b)` | — | Parallele Komposition `a ‖ b`. Auf Stdlib-Ebene beobachtungsmäßig identisch zu `compose`; als eigene öffentliche Oberfläche beibehalten, damit künftige CCS-artige Parallelität spezialisieren kann, ohne Aufrufstellen zu brechen. |
| `activation(e)` | `activate(e)` | Einmalige Anwendung der A-Modalität; erhöht `activation_rank` um 1. |
| `activation_iterate(e, n)` | `activate_n(e, n)` | Beschränkte Iteration der A-Modalität um endliches n. |
| `is_autopoietic(e)` | — | Prädikat: `activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`. |
| `autopoiesis(e)` | — | Abschlussoperation: `canonicalise(e)`, falls autopoietisch, sonst `e` unverändert. |

Sowohl die Diakrisis-kanonischen Namen (`enact_then`, `enact_par`,
`activate`, `activate_n`, `autopoiesis`) als auch die historischen
Verum-Namen (`compose`, `activation`, `activation_iterate`,
`is_autopoietic`) sind öffentlich und stabil; Benutzercode kann
beliebig eine der beiden Formen wählen.

### 4.2 Die Adjunktion α ⊣ ε {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

Die Adjunktion `α ⊣ ε` ist auf Ebene der *Kerndaten* realisiert:

- **Einheitsidentität** `η_α : α ≡ alpha_of(epsilon(α))` ist
  **definitional** — der Kernel gibt nach Kanonisierung eine Gleichheit
  aus. Die Typregel `K-Adj-Unit` verleiht diesen Status:

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **Koeinheitsidentität** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)`
  ist für allgemeines `e` eine **echte laxe 2-Zelle** —
  `epsilon(alpha_of(e))` ist die syntaktische Selbstausführung der
  Artikulation von `e` und hat keine Schritte; ein allgemeines `e`
  besitzt eigene Schritte. Beide sind *gauge-äquivalent* genau dann,
  wenn `e` gauge-äquivalent zu seinem syntaktischen Selbst ist
  (entschieden durch `gauge_equivalent`). Wenn sie übereinstimmen:

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T formuliert die Dualität als strikte
(∞, ∞)-kategorielle Äquivalenz; Verums Stdlib-Realisierung ist treu in
der Einheitsrichtung (strikte Gleichheit) und lax in der
Koeinheitsrichtung (Gauge-Äquivalenz). Die laxe Koeinheit ist genau das,
was eine Stdlib-Datenschicht bezeugen kann, ohne Typen erster Stufe zu
verlassen — eine Verschärfung zur strikten Form würde
2-Funktor-Maschinerie auf Kernel-Ebene erfordern, aus der sich diese
Schicht bewusst heraushält.

### 4.3 Gauge-Kanonisierung {#4-3-gauge-canonicalisation}

`core.action.gauge` liefert die Kanonisierung, die entscheidet, welche
Enactments „bis auf Gauge gleich“ sind:

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise` zieht benachbarte Beobachtungsläufe zusammen
(Idempotenz von `ε_observe ∘ ε_observe = ε_observe`), bewahrt
`activation_rank`, wenn `steps` nicht leer ist (und setzt
`activation_rank = 0`, wenn `steps` leer ist), und bewahrt die
Artikulation. `gauge_equivalent` entscheidet Äquivalenz durch Reduktion
beider Seiten auf die Kanonform.

### 4.4 ε-Audit {#4-4-ε-audit}

`core.action.verify` liefert das operationale ε-Audit:

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon` prüft, ob die *deklarierte* ε-Koordinate (was der
Benutzer mit `@enact(epsilon = "ε_prove")` markiert hat) mit dem
*beobachteten* Enactment (der tatsächlich ausgeführten Kette von
Primitiven) konsistent ist. Zum Beispiel liefert die Deklaration von
`ε_prove`, ohne jemals einen Beweiszeugen zu erzeugen, `TooStrong`;
die Deklaration von `ε_observe` bei gleichzeitiger Ausführung eines
konstruktiven Primitivs liefert `TooWeak`. Das Audit ist über
`verum audit --epsilon` in die CLI eingebunden.

---

## 5. Die Annotation `@enact` {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon = "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

Drei äquivalente Oberflächenformen:

| Form | Absenkung (Lowering) |
|---|---|
| `@enact(epsilon: "...")` | Benanntes Argument mit Doppelpunkt ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon = "...")` | Benanntes Argument mit Gleichheitszeichen ⇒ dieselbe Binary-Assign-Form |
| `@enact("...")` | Positionell ⇒ bloßes String-Literal |

Der Parser `EnactAttr::from_attribute` akzeptiert alle drei. Die
Kanonisierung akzeptiert sowohl die acht Primitivnamen (wobei
ASCII-Ausweichnamen wie `epsilon_prove` und `epsilon_decide` auf
`ε_prove`, `ε_decide`, … abgebildet werden) als auch
Ordinalkoordinaten in Cantor-Normalform (`"0"`, `"ω"`, `"ω+k"`,
`"ω·n+k"`, `"ω²"`, `"Ω"` sowie ASCII-Schreibweisen wie `"omega"`
und `"omega^2"`).

`verum audit --epsilon` (optional mit `--format json`) durchwandert
das bei `verum.toml` verwurzelte Projekt und gibt die ε-Verteilung
aus: wie viele Deklarationen in jedem ε-Bucket leben. Fehlerhafte
Marker (unbekanntes Primitiv oder unbekannte Ordinalzahl, fehlendes
Argument) werden mit der kanonischen Primitivliste als
Korrekturvorschlag markiert.

---

## 6. Abgleich mit der Diakrisis-Spezifikation {#6-cross-checking-against-the-diakrisis-specification}

Die Diakrisis-Spezifikation der DC-Schicht gliedert sich in sechs
Kapitel: grundlegendes duales Primitiv (Kap. 02), die sieben
kanonischen Operationen (Kap. 03–05), die Theoreme der Actic-Seite
(Kap. 06), das Korrektheitsargument (Kap. 07–08) und eine
Verum-Stdlib-Abbildung (Kap. 09). Verums Implementierung entspricht
der Abbildung aus Kap. 09 wortgetreu für die sieben Primitive und die
kanonischen Operationsnamen; sie weicht an drei Stellen ab:

| Aspekt | Diakrisis-Skizze | Verum-Implementierung |
|---|---|---|
| `activate_n(e, n: Ordinal)` | n ist eine transfinite Ordinalzahl | n ist ein endlicher `Int` |
| `enact_par`-Semantik | „echte parallele Komposition“ (CCS-artig) | beobachtungsmäßig identisch zu `compose` (sequentiell) — dieselbe beobachtbare Spur, keine CCS-Scheduling-Schicht |
| α ⊣ ε Koeinheitsidentität | strikte (∞, ∞)-kategorielle Äquivalenz gemäß 108.T | laxe 2-Zelle bis auf Gauge-Kanonisierung |

Diese Abweichungen sind eine bewusste Stratifizierung: Die
Stdlib-Schicht liefert so viel der Dualität aus, wie sich in Typen
erster Stufe und endlicher Arithmetik bezeugen lässt, und die
Kernel-Schicht trägt die Maschinerie für die strikten bzw.
transfiniten Formen.

---

## 7. Ausgearbeitetes Beispiel — das Enactment `prove_yoneda` {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // Ein beweiserzeugendes Enactment über der Lurie-HTT-Artikulation aufbauen.
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // das Diagramm beobachten
        compose(
            primitive_enact(EpsilonMath),   // mathematischer Schlussfolgerungsschritt
            primitive_enact(EpsilonProve),  // den Zeugen erzeugen
        ),
    );

    // alpha_of liefert "actic.raw", weil die Kette aus rohen Primitiven gebaut
    // wurde — um die Lurie-HTT-Artikulation anzuheften, mit epsilon(alpha)
    // komponieren:
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // Adjunktionseinheit: alpha_of durchläuft die Artikulation verlustfrei hin und zurück.
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // ε-Audit: deklariertes ε_prove muss zur beobachteten Kette passen.
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

Das Beispiel veranschaulicht die drei operationalen Schichten:

1. **Primitivkomposition** — sequentielle `then`-Verkettung der
   ε-Primitive.
2. **Artikulationsanheftung** — `compose(epsilon(α), e)` hebt eine
   rohe Kette in eine Kette, die an ein konkretes Rich-Fundament
   angeheftet ist.
3. **Audit** — `verify_epsilon` entscheidet, ob die deklarierte
   Intention (`ε_prove`) mit der beobachteten Kette konsistent ist.

---

## 8. Fundstellen in der Standardbibliothek {#8-where-to-look-in-the-standard-library}

| Oberfläche | Quelle |
|---------|--------|
| `core.action.*`-Grundgerüst — Typen, Konstruktoren, Traversierung | `core/action/` |
| Artikulation + α ⊣ ε-Paar (`epsilon`, `alpha_of`) | `core/action/articulation.vr`, `core/action/enactments.vr` |
| `@enact`-Attribut und `verum audit --epsilon` | `audit`-Modul |
| `core.theory_interop` Yoneda / Kan / Descent — siehe auch [MSFS-Koordinate](msfs-coord.md) | `core/theory_interop/` |
| Diakrisis-kanonische Aliase (`enact_then`, `enact_par`, `activate`, `activate_n`, `autopoiesis`) | `core/action/enactments.vr` |

---

## 9. Weiterführende Literatur {#9-further-reading}

- [Operationale Kohärenz](coherence.md) — `core/verify/coherence.vr`:
  das Trägerprotokoll `CoherenceCert`, das die AC/OC-Dualität auf der
  Strategieschicht `@verify(coherent)` operationalisiert. Liefert den
  bidirektionalen Zeugen α-Cert ⟺ ε-Cert, der von `verum audit --coherent`
  ausgewertet wird.
- [Koordinatenkonsistenz- + Framework-Korrektheits-Audits](coord-consistency-audit.md)
  — Audit-Walker, die Articulation-Zitationen zur Korpus-Audit-Zeit
  gegenprüfen.
- [MSFS-Koordinate](msfs-coord.md) — `core.theory_interop` und die
  Verbandsprojektion `(Framework, ν, τ)`, die Artikulationen konsumiert.
- [Artikulationshygiene](articulation-hygiene.md) — die Oberflächen-Hygieneprüfung,
  die auf Typebene mit der OC/DC-Stdlib zusammenspielt.
- [Framework-Axiome](framework-axioms.md) — wie
  `@framework(name, citation)`-Axiome Artikulationen im Kernel installieren.

## Implementierungsoberfläche — Kernel-Module {#implementation-surface-kernel-modules}

Das bidirektionale α/ε-System lebt in drei Kernel-Modulen
(siehe [kernel-module-map](./kernel-module-map.md) für die vollständige
Vertrauensarchitektur):

| Modul | Rolle |
|--------|-------|
| `verum_kernel::eps_mu` | ε-μ-artige Kohärenzmaschinerie; liefert die Prädikate `check_eps_mu_coherence` (strikt fail-closed), `check_eps_mu_coherence_with_witness` und `check_eps_mu_coherence_v3_final` (audit-protokollierend), die von den `@verify(coherent_*)`-Strategien aufgerufen werden. |
| `verum_kernel::diakrisis_bridge` | Vertrauenswürdige Grenze für das universelle `canonicalize` von K-Round-Trip. Jeder `BridgeId`-Admit benennt ein konkretes Preprint-Ergebnis aus Diakrisis (Absatz + Theoremnummer) — z. B. zitiert `BridgeId::ConfluenceOfModalRewrite` Diakrisis Theorem 16.10. Sobald das Preprint aufgelöst ist und das Ergebnis als struktureller Algorithmus vorliegt, wird der jeweilige Admit entfernt und Aufrufstellen werden gegen das nun ableitbare Lemma neu geprüft. |
| `verum_kernel::adjoint_functor` | Adjungierte Paare L ⊣ R — die kategorielle Infrastruktur, die das Paar α ⊣ ε instanziiert. |

Das Gate `verum audit --bridge-admits` zählt jeden aktiven
`BridgeId`-Admit auf (`verum_kernel::round_trip::enumerate_bridge_admits`)
und legt pro Release das IOU-Manifest offen, sodass Benutzer verfolgen
können, welche Diakrisis-Preprint-Ergebnisse noch zugelassen bzw.
bereits entlastet sind. Unabhängig davon durchläuft
`verum audit --bridge-discharge` Aufrufstellen von
`apply kernel_*_strict(args)` und spielt Aufrufe mit Literalargumenten
über `verum_kernel::dispatch_intrinsic` erneut ab. Siehe
[Audit-Protokoll](../architecture-types/audit-protocol.md).

- Diakrisis Kap. 12-actic — die vorgelagerte Spezifikation, die diese
  Schicht implementiert. Wichtige Kapitel: Kap. 02 (das AC-Primitiv und
  die Liste der ε-Primitive), Kap. 04 (das Dualitätstheorem 108.T),
  Kap. 09 (die Verum-Stdlib-Abbildungsvorschrift, der dieses Modul
  wortgetreu folgt).
