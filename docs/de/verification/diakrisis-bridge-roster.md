---
sidebar_position: 7
title: Diakrisis-Brückenregister
description: "Vertrauensgrenz-Schnittstelle — explizite, benannte Admits, die durch Preprints blockierte typentheoretische Resultate im Verum-Kernel sichtbar machen."
locale: "de"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "fea6b06226f67b20"
slug: "/de/docs/verification/diakrisis-bridge-roster"
---

# Diakrisis-Brückenregister {#diakrisis-bridge-roster}

Der Mechanismus der **Diakrisis-Brücke** macht Preprint-Abhängigkeiten im
Verum-Kernel **an der Kernel-Schnittstelle explizit**, statt sie stillschweigend
in Beweisrümpfen zu verbergen. Jedes Brücken-Admit benennt ein konkretes
Diakrisis-Resultat (Absatz + Theoremnummer) und wird über das Audit-Protokoll
[`BridgeAudit`](#bridgeaudit-api) sichtbar gemacht.

## Warum Brücken? {#why-bridges}

Vor V2 hatte der Kernel bei einer typentheoretischen Verpflichtung außerhalb
seines entscheidbaren Fragments eine binäre Wahl: **ablehnen** (der Beweis
schlägt fehl) oder **stillschweigend zulassen** (jedes Benutzer-`axiom` entlädt
implizit). Keines von beiden ist für einen industriellen Beweisassistenten
akzeptabel.

Die Unterstützung benannter Brücken führt eine dritte Option ein: **benannte
Brücken-Admits** — der Kernel protokolliert, WELCHES Preprint-Resultat
zugelassen wird, erzeugt ein strukturiertes Audit-Protokoll und macht die
Abhängigkeit für nachgelagerte Auditoren über `verum audit --bridge-admits`
sichtbar.

## Register {#roster}

Das vollständige Verzeichnis der Brücken-Admits:

| `BridgeId` | Audit-String | Diakrisis-Resultat | K-Regel-Konsument |
|------------|--------------|--------------------|-------------------|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | Theorem 16.10 (Konfluenz der modalen Umschreibung) | K-Round-Trip V2 |
| `QuotientCanonicalRepresentative` | `diakrisis-16.7` | Theorem 16.7 (kanonischer Quotienten-Repräsentant) | K-Round-Trip V2 |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | Theorem 14.3 (kohäsive Dreifach-Adjunktion) | K-Round-Trip V2 |
| `EpsMuTauWitness` | `diakrisis-A-3` | Axiom A-3 (σ_α / π_α τ-Zeuge) | K-Eps-Mu V3-final |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | Lemma 131.L4 (erweiterte Drake-Reflexion) | K-Universe-Ascent V2 |

### Diakrisis 16.10 — Konfluenz der modalen Umschreibung {#diakrisis-16-10-confluence-of-modal-rewrite}

**Aussage** (Preprint, paraphrasiert): Das Umschreibesystem über den modalen
Operatoren `Box`, `Diamond`, `Shape`, `Flat`, `Sharp` (kohäsive Modalitäten) ist
konfluent. Zwei verschiedene Reduktionen eines modaltragenden Terms treffen
sich bei einem gemeinsamen weiteren Redukt.

**Warum durch Preprint blockiert**: Der Beweis stützt sich auf das
Zusammenspiel der kohäsiven Dreifach-Adjunktion `(∫ ⊣ ♭ ⊣ ♯)` mit
`Box`/`Diamond`-Nezessitation, das im Verum-Kernel noch nicht als struktureller
Algorithmus vorliegt. Das Diakrisis-Preprint enthält den vollständigen Beweis;
bis das Resultat mechanisiert ist, lässt V2 dies zu.

**Wo aufgerufen**: `verum_kernel::round_trip::canonical_form` — wenn das
Iterationsbudget (`CANONICALIZE_ITERATION_BUDGET = 64`) erschöpft ist, wird
`admit_confluence_of_modal_rewrite` protokolliert.

**V3-Promotionspfad**: Den Rumpf von `admit_confluence_of_modal_rewrite` durch
die strukturelle Berechnung des gemeinsamen Redukts ersetzen. Jede zuvor
zugelassene Aufrufstelle wechselt von `audit = {16.10}` zu `audit = {}`, wodurch
sich die Vertrauensgrenze monoton verkleinert.

### Diakrisis 16.7 — Kanonischer Quotienten-Repräsentant {#diakrisis-16-7-quotient-canonical-representative}

**Aussage**: Entscheidbare Gleichheit von Quotienten-Repräsentanten modulo der
Äquivalenzrelation für `Quotient(base, equiv)`.

**Warum durch Preprint blockiert**: Der Selektor für kanonische Repräsentanten
stützt sich auf die Wahl eines Schnitts der Projektionsabbildung, was für
nicht-endliche Quotienten nicht-trivial ist. Diakrisis 16.7 zeigt die Existenz
unter einer Definierbarkeitshypothese; der algorithmische Gehalt ist noch nicht
mechanisiert.

**Wo aufgerufen**: Noch nicht in `canonical_form` verdrahtet; reserviert für die
Quotienten-Umschreibungs-Erweiterung in V2.5.

### Diakrisis 14.3 — Einheit/Koeinheit der kohäsiven Adjunktion {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**Aussage**: Natürlichkeit von Einheit/Koeinheit für das kohäsive
Adjunktionstripel `(∫ ⊣ ♭ ⊣ ♯)`.

**Warum durch Preprint blockiert**: Erforderlich für den Kollaps von
`Flat(Sharp(x))` und `Sharp(Flat(x))` auf der jeweiligen Adjunktionsseite.
Diakrisis 14.3 enthält den Beweis.

**Wo aufgerufen**: Noch nicht in `canonical_form` verdrahtet — reserviert für
die kohäsionsadjazente Umschreibungs-Erweiterung.

### Diakrisis A-3 — K-Eps-Mu τ-Zeuge {#diakrisis-a-3-k-eps-mu-τ-witness}

**Aussage**: Konstruktion des σ_α / π_α τ-Zeugen für die Natürlichkeitsregel
K-Eps-Mu. Konkret: Gegeben ein 2-Funktor `M` und eine Artikulation `α`,
konstruiere die natürliche Äquivalenz `τ : ε ∘ M ≃ A ∘ ε`.

**Warum durch Preprint blockiert**: Der Zeuge ist der Code_S-Morphismus
kombiniert mit der Natürlichkeit von Perform_{ε_math} über Axiom A-3. Das
Preprint enthält die vollständige Konstruktion; Mechanisierung steht aus.

**Wo aufgerufen**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
protokolliert `EpsMuTauWitness` für nicht-identische kanonische
Natürlichkeitsquadrate (nachdem V3-inkrementelle Gates akzeptiert haben).

**V3-inkrementelle Abdeckung**: Die Gates für Tiefenerhalt, Erhalt freier
Variablen und β-Normalisierungsinvarianz sind entscheidbar und rufen die Brücke
nicht auf — sie decken die V0/V1-Admit-Menge sowie die Identitäts-Unterfälle
von K-Adj-Unit/Counit vollständig ab.

### Diakrisis 131.L4 — Erweiterte Drake-Reflexion {#diakrisis-131-l4-extended-drake-reflection}

**Aussage**: `κ_n → κ_n`-Drake-Reflexion auf beliebigen unerreichbaren Stufen
`n ≥ 3`, über die enge `κ_2`-Schranke von Theorem 134.T hinaus.

**Warum durch Preprint blockiert**: Theorem 134.T zeigt, dass das Universum
κ_2 für das (∞,2)-Stack-Modell ausreicht; Lemma 131.L4 erweitert die
Abgeschlossenheit unter Drake-Reflexion auf höhere κ-Turmstufen, erfordert
jedoch ein mehrstufiges Aufstiegsargument, das noch nicht mechanisiert wurde.

**Wo aufgerufen**: `verum_kernel::universe_ascent::check_universe_ascent_v2`
lässt dies für jeden Aufstieg mit `KappaN(n)` bei `n ≥ 3` oder mehrstufige
Sprünge `κ_s → κ_t` mit `t > s + 1` zu.

## BridgeAudit-API {#bridgeaudit-api}

Das Audit-Protokoll ist `verum_kernel::diakrisis_bridge::BridgeAudit`. Seine
Schnittstelle:

`BridgeAudit` ist ein opaker Audit-Sammler mit folgenden Operationen:

| Operation       | Wirkung |
|-----------------|---------|
| `new()`         | Konstruiert ein leeres Audit. |
| `record(bridge, context)` | Protokolliert, dass `bridge` bei `context` zugelassen wurde. Idempotent auf `(bridge, context)`-Paaren. |
| `admits()`      | Gibt die protokollierten Zulassungen in Einfügereihenfolge zurück. |
| `is_decidable()`| `true` genau dann, wenn jede Zulassung in den entscheidbaren Brückenkorpus fällt. |
| `bridges()`     | Zählt die statischen Brückenbezeichner auf, die dem Korpus bekannt sind. |

**Idempotenz-Invariante**: `record(bridge, ctx)` ist idempotent auf
`(bridge, context)`-Paaren. Dieselbe Brücke, die von derselben Aufrufstelle
aufgerufen wird, wird einmalig protokolliert.

**Entscheidbarkeits-Invariante**: `audit.is_decidable() ==
audit.admits().is_empty()`. Ein Durchlauf, der innerhalb des entscheidbaren
V0/V1-Fragments abschließt, hinterlässt ein leeres Audit.

## Strikt-stärkere Invariante {#strict-stronger-invariant}

Jede V2/V3-Promotion ist **strikt stärker** als ihr V0/V1-Vorgänger:

> ∀ Paar `p`, das von V0/V1 zugelassen wird, wird `p` auch von V2/V3 mit
> leerem Audit (`audit.is_decidable() == true`) zugelassen.

Paare, die V2/V3 zulässt, V0/V1 jedoch ablehnt, erzeugen **nicht-leere
Audit-Protokolle**. Die Vertrauensgrenze schrumpft monoton, je mehr Brücken zu
strukturellen Algorithmen befördert werden.

## Auditoren-Arbeitsablauf {#auditor-workflow}

Externe Auditoren verwenden `verum audit --bridge-admits` (ausgeliefert mit
schema_v=1 JSON), um jedes Theorem in einem Korpus aufzulisten, das auf ein
Brücken-Admit angewiesen ist. Ein sauberer Durchlauf meldet:

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within V0/V1 fragment)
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

## Formatübergreifende Auswirkungen {#cross-format-implications}

Die Fünf-Format-Beweisexport-Pipeline (`verum_codegen::proof_export`) emittiert
**Lean 4 / Coq / Agda / Dedukti / Metamath**-Terme für jedes exportierbare
Theorem. Brücken-Admits erscheinen im exportierten Term als:

| Format | Brücken-Admit gesenkt zu |
|--------|--------------------------|
| Lean 4 | `axiom diakrisis_16_10 : ...` (mit `@axiom`-Attribut) |
| Coq | `Axiom diakrisis_16_10 : ...` (`Admitted.` auf Modulebene) |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (ohne Rumpf — Deduktis Symbol) |
| Metamath | `$a` (Axiom-Schritt) beim entsprechenden Label |

Nachgelagerte Verifizierer sehen dieselbe Vertrauensgrenz-Schnittstelle wie der
Verum-Auditor — jede externe Verifikation validiert den Beweis modulo
derselben Brücken-Admits erneut.

## V3-Promotions-Roadmap {#v3-promotion-roadmap}

Wenn eine Diakrisis-Brücke mechanisierbar wird, ist die V3-Promotion eine
Änderung in **einem einzigen Commit**:

1. Den Rumpf von `admit_<bridge>` durch den strukturellen Algorithmus ersetzen.
2. Die `BridgeAudit`-Maschinerie bleibt unverändert — jede Aufrufstelle, die
   zuvor ein Admit protokolliert hat, schließt nun stillschweigend ab (weil der
   strukturelle Algorithmus erfolgreich ist, ohne `audit.record` aufzurufen).
3. Der `verum audit --bridge-admits`-Walker meldet `0` für die neu entladene
   Brücke.
4. Über `proof_export` ausgegebene Dateien externer Verifizierer referenzieren
   das entsprechende Axiom nicht mehr — Leans `axiom` wird zu einem `theorem`,
   Coqs `Admitted` wird zu `Qed`, Agdas `postulate` wird zu einer Definition.

Die Vertrauensgrenze schrumpft monoton.

## Audit-Berichte {#audit-reports}

Das Bridge-Admits-Audit erzeugt maschinenlesbares JSON unter
`audit-reports/bridge-admits.json` (schema_v=1), wenn es mit `--format json`
aufgerufen wird. Beispiel:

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

- [Vertrauenswürdiger Kernel](trusted-kernel.md) — Referenz der V0/V1-K-Regeln
- [Beweisehrlichkeit](proof-honesty.md) — korpusweites Audit der Beweisrümpfe
- [Beweisexport](proof-export.md) — formatübergreifende Ausgabe in fünf Formaten
- [Framework-Axiome](framework-axioms.md) — Zurechnung über
  `@framework(name, "citation")`
