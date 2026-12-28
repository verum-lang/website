---
title: "Operative Kohärenz (VVA-6-Stdlib-Schnittstelle)"
sidebar_position: 20
description: "Standardbibliotheks-Träger, dreiwertige Entscheidbarkeitsverdikte und Verifikationsstufen für operative α-cert-/ε-cert-Kohärenz."
locale: "de"
canonicalId: "verification/coherence"
canonicalSha256: "907b665d379d99b5"
slug: "/de/docs/verification/coherence"
---

# Operative Kohärenz (VVA-6-Stdlib-Schnittstelle) {#operational-coherence-vva-6-stdlib-surface}

Das Kapitel **VVA-6** von VVA Teil B spezifiziert eine Disziplin der
operativen Kohärenz, die α-Zertifikate und ε-Zertifikate in Beziehung setzt
(die AC/OC-Dualität aus MSFS §10 und Diakrisis 18.T₁ / 18.T₂ / 18.T₃). Solange
die vollständige Entscheidungsregel auf Kernel-Ebene noch aussteht, stellt die
Standardbibliothek das typisierte Trägerprotokoll, die Darstellung für
Round-Trip-Zeugen, das dreiwertige Entscheidbarkeitsverdikt sowie die
Schnittstelle der Verifikationsstufen bereit, die sowohl Benutzercode als auch
der Audit-Walker nutzen.

## Schnellstart {#quick-start}

Beweisen Sie eine mehrteilige Nachbedingung (`result >= a`, `result >= b`, `result >= 0`)
unter `@verify(formal)`, sodass derselbe Vertrag kohärent über Verifikationsstrategien
hinweg entladen wird:

```verum
@verify(formal)
fn max_non_neg(a: Int, b: Int) -> Int
    where ensures result >= a,
          ensures result >= b,
          ensures result >= 0
{
    let m = if a >= b { a } else { b };
    if m < 0 { 0 } else { m }
}

fn main() {
    assert_eq(max_non_neg(-5, -2), 0);
    assert_eq(max_non_neg(3, 9), 9);
    print(f"coherence ok: {max_non_neg(3, 9)}");
}
```

## Kohärente Strategien auf der Verifikationsleiter {#coherent-strategies-on-the-verification-ladder}

Die drei Strategien für operative Kohärenz werden gemeinsam vom Compiler-AST
(`verum_ast::attr::VerificationMode`) und der Standardbibliothek
(`core.verify.level.VerificationLevel`) genutzt:

| Strategie | ν | Verhalten |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + symbolische ε-Behauptung. Polynomialzeit; CI-Budget ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + Laufzeit-ε-Monitor. Trace-beschränkt; ≤ 5 Min |
| `@verify(coherent)` | ω·2+5 | Bidirektionale α/ε-Prüfung (strikt). Einfach-exponentiell; ≤ 30 Min |

`core.verify.level.VerificationLevel` stellt 12 Varianten bereit (`Runtime`,
`Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
`CoherentStatic`, `CoherentRuntime`, `Coherent`, `Synthesize`), während der
Compiler-AST `verum_ast::attr::VerificationMode` 14 Varianten definiert
(dieselben 12 plus `ComplexityTyped` für `@verify(complexity_typed)` und
`Assume` für `@verify(assume)`).

Das Prädikat `requires_coherence_checker(level)` gibt genau dann `true` zurück,
wenn `level` eine der drei Coherent-Varianten ist, wodurch der
Verifikations-Dispatch Verpflichtungen zur operativen Kohärenz vom
Standard-SMT-Portfolio unterscheiden kann.

## `core/verify/coherence.vr` — Stdlib-Schnittstelle {#core-verify-coherence-vr-stdlib-surface}

Das Modul `core.verify.coherence` exportiert den Round-Trip-Zeugen, den
Verdikt-Klassifikator, das bidirektionale Trägerprotokoll, Hilfsprojektionen
sowie die Identitäts-Referenzinstanz:

```verum
mount core.verify.coherence;

// Konstruktiver Zeuge für die Diakrisis-108.T-Round-Trip-Identität
// α → ε(α) → α(ε(α)) ≃ α und dual ε → α(ε) → ε(α(ε)) ≃ ε.
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// Dreiwertiger Klassifikator für die Korrespondenz α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public pure fn coherence_verdict_is_decidable(v: CoherenceVerdict) -> Bool;
public pure fn coherence_verdict_tag(v: CoherenceVerdict) -> Text;

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

`CoherenceVerdict` implementiert außerdem `PartialEq`, `Eq`, `Display` und
`Debug`.

### Varianten von `RoundTripWitness` {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** — trivialer konstruktiver Identitätszeuge,
  wenn α-cert und ε-cert konstruktionsbedingt übereinstimmen (z. B. automatisch
  induzierte `epsilon(α)`-Enactments).
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — expliziter Zeuge,
  der die gepaarten Artikulations- und Enactment-Tags trägt, die die
  Round-Trip-Äquivalenz belegen.

### Varianten von `CoherenceVerdict` {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** — endlich axiomatisiertes Theorem; α/ε
  terminieren beide in einfach-exponentieller Zeit gemäß Diakrisis 18.T₂. Dies
  ist das Verdikt, das für eine produktionsbereite Kohärenz-Zeile erwartet wird.
* **`CoherenceVerdict.SemiDecidable { bound }`** — es existiert ein
  Semi-Entscheidungsverfahren ohne einheitliche Terminierungsschranke (z. B.
  Framework-Axiomatisierungen über eine unerreichbare Kardinalzahl hinweg wie
  Lurie HTT oder Schreiber DCCT). `bound` enthält einen Zitattext, der die Form
  des Semi-Entscheidungsverfahrens beschreibt.
* **`CoherenceVerdict.Undecidable { reason }`** — die α-cert/ε-cert-Korrespondenz
  ist im Allgemeinen unentscheidbar (z. B. klassifizierungsstackbewusste
  MSFS-Theoreme, bei denen die Eichäquivalenzprüfung co-RE ist).

`coherence_verdict_is_decidable` gibt nur für `CoherenceVerdict.Decidable`
`true` zurück. `coherence_verdict_tag` rendert `"Decidable"`,
`"SemiDecidable"` oder `"Undecidable"` für strukturierte Audit-Ausgaben.

### Accessoren von `CoherenceCert` {#coherencecert-accessors}

Jeder Accessor leiht das Zertifikat aus; Referenzen auf dessen Artikulation und
Enactment bleiben an diesen Borrow gebunden. Sowohl konkrete Zertifikate als
auch geliehene `dyn CoherenceCert`-Werte unterstützen die Klassifizierung.
Implementierungen müssen `round_trip_witness`, `is_round_trip_id` und
`verdict` rein (`pure`) halten.

`verify_alpha_epsilon_correspondence` gibt das deklarierte Verdikt des
Zertifikats zurück, und `cert_is_production_ready` erfordert sowohl einen
vorhandenen Round-Trip-Zeugen (`is_round_trip_id()`) als auch ein Verdikt
`CoherenceVerdict.Decidable`.

| Accessor | Rückgabetyp | Was zertifiziert wird |
|---|---|---|
| `theorem_identifier()` | `Text` | Stabiler Bezeichner für das zertifizierte Theorem (wird von Audit-Walkern zur Querverweisung genutzt) |
| `articulation_witness()` | `&Articulation` | AC-seitige α-cert-Projektion (Framework + Zitat) |
| `enactment_witness()` | `&Enactment` | DC-seitige ε-cert-Projektion (inferiertes α + ε) |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | Konstruktiver Zeuge für `α(ε(α)) ≃ α` und `ε(α(ε)) ≃ ε`; `Maybe.None`, wenn kein Round-Trip-Zeuge etabliert ist |
| `is_round_trip_id()` | `Bool` | Abgeleitete Abfrage: `true` genau dann, wenn `round_trip_witness()` gleich `Maybe.Some(_)` ist |
| `verdict()` | `CoherenceVerdict` | Dreiwertige Entscheidbarkeitsklassifikation |

## Konkrete Referenzinstanz {#concrete-reference-instance}

`IdentityCoherenceCert` ist die sofort einsetzbare Instanz für den
trivial-kohärenten Identitätsfall — Theoreme, deren α-cert und ε-cert
übereinstimmen (z. B. Theoreme, deren ε das automatisch induzierte `epsilon(α)`
gemäß VVA §11.3 ist, wobei `α(epsilon(α)) = α` dem automatisch induzierten
Round-Trip nach Diakrisis 108.T entspricht):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` gibt `Maybe.Some(RoundTripWitness.Identity)` aus
`round_trip_witness()`, `true` aus `is_round_trip_id()` und
`CoherenceVerdict.Decidable` aus `verdict()` zurück.

## Audit-Walker und Grenze der Kernel-Regel {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent` (und `--format json`) durchsucht Projektdeklarationen
nach den Annotationen `@verify(coherent)`, `@verify(coherent_static)` und
`@verify(coherent_runtime)`. Solange die bidirektionale Korrespondenzregel auf
Kernel-Ebene noch aussteht, listet der Audit-Walker jede passende Deklaration
mit `"status": "Pending"`:

```bash
verum audit --coherent
verum audit --coherent --format json
```

Benutzercode kann heute konkrete `CoherenceCert`-Instanzen über
`core.verify.coherence` konstruieren, und `verify_alpha_epsilon_correspondence`
stellt die stabile Aufrufstellensignatur bereit, an die eine vom Kernel
nachgeprüfte Korrespondenzprüfung andockt.

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel` stellt alle 12 Verifikationsstrategien
in monotoner ν-Ordinalordnung bereit:

```verum
public type VerificationLevel is
    | Runtime          // ν = 0
    | Static           // ν = 1
    | Fast             // ν = 2
    | Formal           // ν = ω
    | Proof            // ν = ω+1
    | Thorough         // ν = ω·2
    | Reliable         // ν = ω·2+1
    | Certified        // ν = ω·2+2
    | CoherentStatic   // ν = ω·2+3
    | CoherentRuntime  // ν = ω·2+4
    | Coherent         // ν = ω·2+5
    | Synthesize;      // ν ≤ ω·3+1
```

Alle Projektionshelfer in `core/verify/level.vr` (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`, `nu_render`,
`requires_smt`, `allows_runtime_fallback`, `emits_certificate`,
`requires_coherence_checker` und `is_stricter_than`) behandeln alle 12
Varianten:

```verum
public fn requires_coherence_checker(level: VerificationLevel) -> Bool {
    match level {
        VerificationLevel.CoherentStatic  => true,
        VerificationLevel.CoherentRuntime => true,
        VerificationLevel.Coherent        => true,
        _                                 => false,
    }
}
```

In `emits_certificate`:

* `VerificationLevel.Coherent` gibt `true` zurück (emittiert einen
  bidirektionalen `CoherenceCert`-Zeugen).
* `VerificationLevel.CoherentStatic` und `VerificationLevel.CoherentRuntime`
  geben `false` zurück (nur symbolisches SMT-Verdikt bzw. laufzeitseitige
  trace-beschränkte Überwachung).

## Verwandte Schnittstellen {#related-surfaces}

* **[Graduelle Verifikation](./gradual-verification.md)** — vollständige
  Verifikationsstrategie-Leiter einschließlich der Coherent-Varianten.
* **[Audit-Protokoll](../architecture-types/audit-protocol.md)** — Katalog
  der `verum audit`-Gates einschließlich `verum audit --coherent`.
* **[AC/OC-Duale-Ebene](./actic-dual.md)** — die `core.action.*`-Träger
  Articulation / Enactment als Grundlage des bidirektionalen Zeugen.
* **[MSFS-Koordinate](./msfs-coord.md)** — `(Framework, ν, τ)`-Projektion für
  Theoreme mit Coherent-Verifikationsstufen.
