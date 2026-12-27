---
sidebar_position: 7
title: Diakrisis-Brückenregister
description: "Vertrauensgrenz-Schnittstelle — explizite, benannte Admits, die durch Preprints blockierte typentheoretische Resultate im Verum-Kernel sichtbar machen."
locale: "de"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/de/docs/verification/diakrisis-bridge-roster"
---

# Diakrisis-Brückenregister {#diakrisis-bridge-roster}

Der Mechanismus der **Diakrisis-Brücke** macht Preprint-Abhängigkeiten im
Verum-Kernel **an der Kernel-Schnittstelle explizit**, statt sie stillschweigend
in Beweisrümpfen zu verbergen. Jedes Brücken-Admit benennt ein konkretes
Diakrisis-Resultat (Absatz + Theoremnummer) und wird über das Audit-Protokoll
[`BridgeAudit`](#bridgeaudit-api) sichtbar gemacht.

## Schnellstart {#quick-start}

Modellieren Sie einen Eintrag im Brückenregister, der jeden Brücken-Bezeichner mit seinem Entlastungsurteil verknüpft:

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## Warum Brücken? {#why-bridges}

Stößt ein Beweiskernel auf eine typentheoretische Beweisverpflichtung außerhalb
seines entscheidbaren Fragments, ist eine binäre Wahl zwischen **Ablehnen**
(der Beweis schlägt fehl) und **stillschweigendem Zulassen** (eine implizite
Annahme schließt das Ziel) für einen auditierbaren Beweisassistenten
unzureichend.

Benannte Brücken-Admits bieten eine dritte Option: Der Kernel protokolliert,
WELCHES Diakrisis-Resultat zugelassen wird, ordnet sein algorithmisches
Entscheidbarkeitsregime ein, erzeugt eine strukturierte Audit-Spur und meldet
die Abhängigkeit an nachgelagerte Auditoren über
`verum audit --bridge-admits`.

## Register {#roster}

Das vollständige Verzeichnis der Brücken-Admits in
`verum_kernel::diakrisis_bridge::BridgeId` folgt der Entscheidbarkeits-Trichotomie
aus Diakrisis §16 (`DecidableOnDConv`, `UndecidableRequiresWitness` und
`ConditionalAxiom`):

| `BridgeId` | Audit-String | Entscheidbarkeitsregime | Diakrisis-Resultat | Kernel-Verbraucher |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | Theoreme 16.5 & 16.10 (Konfluenz der modalen Umschreibung auf `D_conv`) | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | Theoreme 16.5 & 16.10 (kanonischer Quotienten-Repräsentant, auf `D_conv` beschränkt) | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | Theorem 16.7 (Unentscheidbarkeit allgemeiner `~_gauge`) + Theorem 16.6 (`Σ₁`-Zeugenprüfung) | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | Theorem 14.3 (kohäsive Dreifach-Adjunktion `(∫ ⊣ ♭ ⊣ ♯)`) | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | Proposition 5.1 [C] / MSFS `(O-AC2)` / Axiom A-3 (`σ_α / π_α` `τ`-Zeuge) | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | Lemma 131.L4 (erweiterte Drake-Reflexion jenseits von `κ_2`) | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — Konfluenz der modalen Umschreibung {#diakrisis-16-10-confluence-of-modal-rewrite}

**Aussage** (Preprint, paraphrasiert): Das Umschreibsystem über die modalen
Operatoren `Box`, `Diamond`, `Shape`, `Flat`, `Sharp` (kohäsive Modalitäten)
ist auf dem konvergenten Fragment `D_conv` (Definition 16.3a, Theoreme 16.5 &
16.10) konfluent und kanonisierbar. Zwei verschiedene Reduktionen eines
modalen Terms in `D_conv` treffen sich in einem gemeinsamen weiteren Redukt.

**Warum durch Preprint blockiert**: Der Beweis stützt sich auf das Zusammenspiel
der kohäsiven Dreifach-Adjunktion `(∫ ⊣ ♭ ⊣ ♯)` mit der `Box`/`Diamond`-
Notwendigkeitsregel, für das im Kernel ein struktureller Algorithmus zur
Berechnung eines gemeinsamen Redukts fehlt. Das Diakrisis-Preprint enthält den
Beweis; solange der strukturelle Algorithmus extern bleibt, protokolliert der
Kernel ein explizites Brücken-Admit.

**Aufrufort**: `verum_kernel::round_trip::canonical_form` — wenn das
Iterationsbudget (`CANONICALIZE_ITERATION_BUDGET = 64`) erschöpft ist,
zeichnet `admit_confluence_of_modal_rewrite` den Eintrag
`BridgeId::ConfluenceOfModalRewrite` (`diakrisis-16.10`) auf.

**Promotionspfad**: Das Ersetzen des Rumpfs von
`admit_confluence_of_modal_rewrite` durch die strukturelle Berechnung des
gemeinsamen Redukts überführt vormals zugelassene Aufrufstellen von
`audit = {diakrisis-16.10}` zu `audit = {}` und verkleinert die
Vertrauensgrenze monoton.

### Diakrisis 16.10 (`D_conv`) — Kanonischer Quotienten-Repräsentant {#diakrisis-16-10-dconv-quotient-canonical-representative}

**Aussage**: Entscheidbare Auswahl kanonischer Repräsentanten für
`Quotient(base, equiv)`, **strikt beschränkt auf das konvergente Fragment
`D_conv`** (Definition 16.3a, Theoreme 16.5 & 16.10).

**Wichtige Grenze**: Diese Brücke DARF NICHT Theorem 16.7 zitieren. Theorem
16.7 beweist das Gegenteil — dass allgemeine `~_gauge`-Äquivalenz selbst für
endlich axiomatisierte Theorien algorithmisch unentscheidbar ist (über
Novikov–Boone / Adian–Rabin). Allgemeine endlich axiomatisierte sowie rekursiv
aufzählbare Präsentationen werden mit
`QuotientSelectionError::UndecidableOutsideDConv` abgewiesen, ohne
`BridgeAudit` zu verändern.

**Vorbedingungen (`ConvergentFragmentCert`)**: `check_d_conv_membership` und
`admit_quotient_canonical_representative` prüfen alle drei Anforderungen aus
Definition 16.3a, bevor `diakrisis-16.10-dconv` protokolliert wird:

1. `presentation` ist `EquationalPresentation::GroundCongruenceClosure` oder
   ein zertifiziertes `EquationalPresentation::ConvergentTrs` (orientierte
   Regeln, nicht-leeres Konfluenzzertifikat und fundiertes Terminierungsmaß) —
   niemals `GeneralFinitelyAxiomatized` oder `RecursivelyEnumerable`.
2. `finite_skeleton_objects` ist ein nicht-leeres endliches Objektskelett für
   `Syn_fin(α)`.
3. `gauge_orbit_bound` ist eine positive endliche obere Schranke für
   `|Orb_D(α)|`.

**Aufrufort**: `admit_quotient_canonical_representative` sowie der einheitliche
Einstiegspunkt `select_quotient_representative` unter
`QuotientSelectionGate::ConvergentDConv`.

### Diakrisis 16.7 / 16.6 — Zeuge allgemeiner Gauge-Äquivalenz {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**Aussage**: Außerhalb von `D_conv` ist allgemeine `~_gauge`-Äquivalenz
algorithmisch unentscheidbar (Theorem 16.7) und höchstens `Σ₁`-halbentscheidbar
durch Überprüfung eines expliziten endlichen Äquivalenzzertifikats
(Theorem 16.6).

**Validierung (`GaugeEquivalenceWitness`)**: Aufrufer außerhalb von `D_conv`
übergeben einen `GaugeEquivalenceWitness` mit Endpunkten `(lhs, rhs)`,
nicht-leerem `forward_morphism` / `inverse_morphism` sowie invertierbaren
2-Zellen-Zeugen `left_round_trip_cell` / `right_round_trip_cell` (unbewiesene
`CoreTerm::PathTy`-Bildungen und unpassende `Refl(_)`-Endpunkte werden mit
`QuotientSelectionError::InvalidGaugeWitness` abgewiesen, ohne `BridgeAudit`
zu verändern).

**Aufrufort**: `admit_general_gauge_equivalence_with_witness` und
`select_quotient_representative` unter
`QuotientSelectionGate::ExplicitGaugeWitness`, mit Protokollierung von
`BridgeId::GeneralGaugeEquivalenceWitness` (`diakrisis-16.7-witness`).

### Diakrisis 14.3 — Einheit/Koeinheit der kohäsiven Adjunktion {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**Aussage**: Natürlichkeit von Einheit und Koeinheit für die kohäsive
Dreifach-Adjunktion `(∫ ⊣ ♭ ⊣ ♯)`.

**Warum durch Preprint blockiert**: Erforderlich für das Zusammenziehen von
`Flat(Sharp(x))` und `Sharp(Flat(x))` auf der passenden Adjunktionsseite.
Diakrisis 14.3 enthält den Beweis.

**Aufrufort**: `admit_cohesive_adjunction_unit_counit` (in `canonical_form`
nicht eingebunden; für kohäsiv-adjungierte Umschreibungen vorgesehen).

### Diakrisis A-3 — K-Eps-Mu τ-Zeuge {#diakrisis-a-3-k-eps-mu-τ-witness}

**Aussage**: Konstruktion des `σ_α / π_α` `τ`-Zeugen für die Natürlichkeitsregel
`K-Eps-Mu` (Proposition 5.1 [C] / MSFS `(O-AC2)` / Axiom A-3). Konkret: Gegeben
ein 2-Funktor `M` und eine Artikulation `α`, konstruiere die natürliche
Äquivalenz `τ : ε ∘ M ≃ A ∘ ε`.

**Warum durch Preprint blockiert**: Der Zeuge besteht aus dem `Code_S`-Morphismus
kombiniert mit der `Perform_{ε_math}`-Natürlichkeit über Axiom A-3. Das Preprint
enthält die vollständige Konstruktion; die Mechanisierung im Kernel steht aus.

**Aufrufort**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
zeichnet `EpsMuTauWitness` (`diakrisis-A-3`) für nicht-identische kanonische
Natürlichkeitsquadrate auf, nachdem die entscheidbaren Struktur-Gates
akzeptieren.

**Abdeckung entscheidbarer Gates**: Tiefenerhaltung, Erhaltung freier Variablen
und Invarianz unter β-Normalisierung sind entscheidbar und rufen die Brücke
nicht auf — sie decken das zentrale entscheidbare Fragment sowie die
Identitäts-Unterfälle von `K-Adj-Unit/Counit` ab.

### Diakrisis 131.L4 — Erweiterte Drake-Reflexion {#diakrisis-131-l4-extended-drake-reflection}

**Aussage**: `κ_n → κ_n` Drake-Reflexion auf beliebigen unerreichbaren Stufen
`n ≥ 3`, jenseits der engen `κ_2`-Grenze aus Theorem 134.T.

**Warum durch Preprint blockiert**: Theorem 134.T zeigt, dass das `κ_2`-Universum
für das `(∞,2)`-Stack-Modell ausreicht; Lemma 131.L4 erweitert den Abschluss
unter Drake-Reflexion auf höhere `κ`-Turmstufen über ein mehrstufiges
Aufstiegsargument, das im Kernel unmechanisiert bleibt.

**Aufrufort**: `verum_kernel::universe_ascent::check_universe_ascent_v2`
lässt dies für jeden Aufstieg mit `KappaN(n)` für `n ≥ 3` sowie für
Mehrschritt-Sprünge `κ_s → κ_t` mit `t > s + 1` zu.

## BridgeAudit-API {#bridgeaudit-api}

Die Audit-Spur ist `verum_kernel::diakrisis_bridge::BridgeAudit`.
Ihre Schnittstelle:

`BridgeAudit` ist ein opaker Audit-Sammler mit folgenden Operationen:

| Operation | Wirkung |
|---|---|
| `new()` | Konstruiert ein leeres Audit. |
| `record(bridge, context)` | Protokolliert, dass `bridge` an `context` zugelassen wurde. Idempotent auf `(bridge, context)`-Paaren. |
| `admits()` | Liefert die aufgezeichneten `BridgeAdmit`-Einträge in Einfügereihenfolge. |
| `is_decidable()` | Liefert genau dann `true`, wenn die Audit-Spur leer ist (keine Brücken-Admits aufgezeichnet). |
| `bridges()` | Liefert die sortierte, deduplizierte Liste der in dieser Spur aufgezeichneten `as_audit_str()`-Bezeichner. |

**Idempotenz-Invariante**: `record(bridge, ctx)` ist idempotent auf
`(bridge, context)`-Paaren. Dieselbe Brücke an derselben Aufrufstelle wird
einmal protokolliert.

**Entscheidbarkeits-Invariante**: `audit.is_decidable() == audit.admits().is_empty()`.
Ein Lauf innerhalb des entscheidbaren Fragments lässt das Audit leer.

## Strikt-stärkere Invariante {#strict-stronger-invariant}

Jeder um Brücken erweiterte Prüfer ist **strikt stärker** als das zentrale
entscheidbare Fragment:

> ∀ Paar `p`, das vom zentralen entscheidbaren Prüfer akzeptiert wird, wird `p`
> auch vom brückenerweiterten Prüfer mit leerem Audit
> (`audit.is_decidable() == true`) akzeptiert.

Paare, die ein Brücken-Admit erfordern, erzeugen **nicht-leere Audit-Spuren**.
Die Vertrauensgrenze schrumpft monoton, sobald Brücken durch strukturelle
Kernel-Algorithmen ersetzt werden.

## Auditoren-Arbeitsablauf {#auditor-workflow}

Externe Auditoren verwenden `verum audit --bridge-admits` (JSON-Schema
Version 1), um jedes Theorem in einem Korpus aufzulisten, das auf einem
Brücken-Admit beruht. Ein sauberer Lauf meldet:

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

Ein nicht-leerer Fußabdruck:

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## Grenze für fremdsprachigen Beweisexport {#foreign-proof-export-boundary}

`verum export` **lehnt** fremde Beweisziele (`lean`, `coq`, `agda`, `dedukti`
und `metamath`) derzeit **ab**, bevor Ausgabedateien erstellt oder geändert
werden (Exit-Code `106`), da eine exakte, aussageerhaltende Projektübersetzung
noch nicht freigeschaltet ist. Siehe [Beweisexport](proof-export.md) für die
Zulassungsanforderungen und die aktuell freigeschalteten Ziele (`typed-ir` und
`owl2-fs`).

Innerhalb der internen Rendering-Komponenten von `verum_codegen::proof_export`
werden Brücken-Admits als explizite Annahmen auf Zielebene statt als
versteckte Ableitungen dargestellt:

| Ziel-Renderer | Darstellung eines Brücken-Admits |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (Symbol ohne Rumpf) |
| Metamath | `$a`-Axiomanweisung am entsprechenden Label |

Bis der fremdsprachige Beweisexport vollständige Aussageerhaltung und das Replay
durch den Ziel-Prüfer erfüllt, bleibt `verum audit --bridge-admits` der
maßgebliche Audit-Pfad für Brückenannahmen.

## Eine Brücke zu einem strukturellen Algorithmus befördern {#v3-promotion-roadmap}

Sobald eine Diakrisis-Brücke mechanisierbar wird, ist ihre Überführung in einen
Kernel-Algorithmus eine lokal begrenzte Änderung:

1. Den Rumpf von `admit_<bridge>` durch den strukturellen Algorithmus ersetzen.
2. Die `BridgeAudit`-Maschinerie bleibt unverändert — jede Aufrufstelle, die
   zuvor ein Admit protokollierte, schließt ohne Aufruf von `audit.record` ab.
3. Der Durchlauf `verum audit --bridge-admits` meldet `0` für die abgelöste
   Brücke.
4. Nachgelagerte Audit-Pfade sowie künftige fremdsprachige Beweisexporter
   führen für diese Regel keine Brückenannahme mehr mit.

Die Vertrauensgrenze schrumpft monoton.

## Audit-Berichte {#audit-reports}

Das Bridge-Admits-Audit gibt maschinenlesbares JSON (`schema_version: 1`) auf
der Standardausgabe aus, wenn es mit `--format json` aufgerufen wird (etwa
umleitbar in eine Datei wie `audit-reports/bridge-admits.json`). Beispiel:

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

In der CI konsumieren:

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Mit Baseline vergleichen; fehlschlagen, falls ein Brückenzähler gestiegen ist.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## Siehe auch {#see-also}

- [Vertrauenswürdiger Kernel](trusted-kernel.md) — Referenz der zentralen K-Regeln
- [Beweisehrlichkeit](proof-honesty.md) — korpusweites Audit der Beweisrümpfe
- [Beweisexport](proof-export.md) — freigeschaltete Exportziele, Ablehnung fremdsprachiger Beweisziele und Zertifikatsgrenzen
- [Framework-Axiome](framework-axioms.md) — Zurechnung über
  `@framework(name, "citation")`
