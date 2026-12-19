---
title: "Operative Kohärenz (VVA-6-Stdlib-Vorschau)"
sidebar_position: 20
description: "Verum-Dokumentation: Operative Kohärenz (VVA-6-Stdlib-Vorschau)."
locale: "de"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/de/docs/verification/coherence"
---

# Operative Kohärenz (VVA-6-Stdlib-Vorschau, M4.E) {#operational-coherence-vva-6-stdlib-preview-m4-e}

Das Kapitel **VVA-6** von VVA Teil B erfordert eine Kernel-Regel, welche die
Korrespondenz α-cert ⟺ ε-cert entscheidet (die AC/OC-Dualität aus MSFS §10 +
Diakrisis 18.T₁ / 18.T₂ / 18.T₃). Die vollständige Kernel-Regel ist auf
Kernel-Ebene noch durch ein Preprint blockiert; **M4.E** liefert die
Stdlib-seitige Schnittstelle, an die die Kernel-Regel andocken wird, sobald sie
vorliegt.

## Dreistufige Verifikationsleiter {#three-strategy-verify-ladder}

Die entsprechenden `@verify(...)`-Strategien sind auf der Rust-Seite bereits
vorhanden (`verum_ast::attr::VerificationMode`) und werden nun in der
Verum-Stdlib gespiegelt (`core/verify/level.vr::VerificationLevel`):

| Strategie | ν | Verhalten |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + symbolische ε-Behauptung. Polynomialzeit; CI-Budget ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + Laufzeit-ε-Monitor. Trace-beschränkt; ≤ 5 Min |
| `@verify(coherent)` | ω·2+5 | Bidirektionale α/ε-Prüfung (strikt). Einfach-exponentiell; ≤ 30 Min |

Vor M4.E umfasste `VerificationLevel` in der Stdlib nur die 9 Basisstrategien;
das Coherent-Tripel existierte ausschließlich auf der Rust-Seite, was zu einer
Abweichung zwischen Stdlib und Rust führte. Nach M4.E stimmen beide Seiten bei
12 Varianten überein (Runtime / Static / Fast / Formal / Proof / Thorough /
Reliable / Certified / **CoherentStatic / CoherentRuntime / Coherent** /
Synthesize).

Das neue Prädikat `requires_coherence_checker(level)` gibt genau dann `true`
zurück, wenn die Stufe eine der drei Coherent-Varianten ist — dies wird von der
SMT-Dispatch-Verzweigung `verum_smt::coherence` verwendet, um an den Prüfer für
operative Kohärenz statt an das Standard-Portfolio weiterzuleiten.

## `core/verify/coherence.vr` — Stdlib-Schnittstelle {#core-verify-coherence-vr-stdlib-surface}

Das Modul stellt bereit:

```verum
mount core.verify.coherence;

// Dreiwertiger Klassifikator für die Korrespondenz α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn is_round_trip_id(&self) -> Bool;
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

### Varianten von `CoherenceVerdict` {#coherenceverdict-variants}

* **`Decidable`** — endlich axiomatisiertes Theorem; α/ε terminieren beide in
  einfach-exponentieller Zeit gemäß Diakrisis 18.T₂. Dies ist das Verdikt, das
  der Korpus `audit-reports/round-trip.json` für eine als „ready for
  production“ eingestufte Zeile erwartet.
* **`SemiDecidable { bound }`** — es existiert ein Semi-Entscheidungsverfahren,
  aber keine einheitliche Terminierungsschranke. Häufiger Fall: Die
  Framework-Axiomatisierung erstreckt sich über eine unerreichbare Kardinalzahl
  (Lurie HTT, Schreiber DCCT). `bound` ist ein Zitattext, der die Form des
  Semi-Entscheidungsverfahrens beschreibt.
* **`Undecidable { reason }`** — die α-cert/ε-cert-Korrespondenz ist im
  Allgemeinen unentscheidbar. Häufiger Fall: klassifizierungsstackbewusste
  MSFS-Theoreme, bei denen der Eichäquivalenz-Prüfer co-RE ist.

### Accessoren von `CoherenceCert` {#coherencecert-accessors}

Jeder Accessor leiht das Zertifikat aus. Referenzen auf dessen Artikulation und
Enactment bleiben an diesen Borrow gebunden. Sowohl ein konkretes Zertifikat
als auch ein geliehenes `dyn CoherenceCert` unterstützen die Klassifizierung.
Implementierungen müssen `is_round_trip_id` und `verdict` rein (`pure`)
halten. Die erste Verifikationsfunktion gibt das deklarierte Verdikt des
Zertifikats zurück. Die Bereitschaftsprüfung erfordert sowohl eine
Round-Trip-Identität als auch ein entscheidbares Verdikt.

| Accessor | Rückgabetyp | Was zertifiziert wird |
|---|---|---|
| `theorem_identifier()` | `Text` | Stabiler Bezeichner für das zertifizierte Theorem (wird von Audit-Walkern zur Querverweisung genutzt) |
| `articulation_witness()` | `&Articulation` | AC-seitige α-cert-Projektion (Framework + Zitat) |
| `enactment_witness()` | `&Enactment` | DC-seitige ε-cert-Projektion (inferiertes α + ε) |
| `is_round_trip_id()` | `Bool` | `true` genau dann, wenn `α(ε(α)) ≃ α` UND `ε(α(ε)) ≃ ε` (Diakrisis 16.T₁₀ + 108.T) |
| `verdict()` | `CoherenceVerdict` | Dreiwertige Entscheidbarkeitsklassifikation |

## Konkrete Referenzinstanz {#concrete-reference-instance}

`IdentityCoherenceCert` ist die sofort einsetzbare Instanz für den
trivial-kohärenten Identitätsfall — Theoreme, deren α-cert und ε-cert identisch
sind (z. B. Theoreme, deren ε das automatisch induzierte `epsilon(α)` gemäß
VVA §11.3 ist, wobei `α(epsilon(α)) = α` dem automatisch induzierten Round-Trip
nach Diakrisis 108.T entspricht):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

Die Instanz meldet stets `is_round_trip_id() == true` und
`verdict() == Decidable` — automatisch induzierte Enactments sind nach
Diakrisis 18.T₂ endlich axiomatisiert.

## Architekturhinweis — Andocken der Kernel-Regel {#architectural-note-kernel-rule-docking}

Vor M4.E wurden die entsprechenden `@verify(coherent)`-Marker im
MSFS-/Diakrisis-Korpus über `verum audit --coherent` geleitet, was für jede
Zeile `Status::Pending` meldete — die Audit-Schnittstelle wurde vor dem
Stdlib-Träger ausgeliefert. Nach M4.E gilt:

1. Das Trägerprotokoll ist vorhanden.
2. Konkrete Instanzen können durch Benutzercode konstruiert werden.
3. Der Audit-Walker kann die Entscheidbarkeit korrekt klassifizieren, sobald die
   Kernel-Regel vorliegt.

Sobald die vollständige Kernel-Regel von VVA-6 vorliegt (Preprint-Abhängigkeit),
wird die reine Funktion `verify_alpha_epsilon_correspondence` zu einem vom
Kernel nachgeprüften Urteil. Vor der Regel bildet sie die Stdlib-Schnittstelle,
gegen die der Audit-Walker dispatcht; nach der Regel bleibt sie dieselbe
Funktion, jedoch mit Kernel-Nachprüfung an jeder Aufrufstelle.

## `core/verify/level.vr` — erweitertes VerificationLevel {#core-verify-level-vr-extended-verificationlevel}

Der Enum `VerificationLevel` der Verum-Stdlib wurde in M4.E von 9 auf 12
Varianten erweitert:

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
    | CoherentStatic   // ν = ω·2+3  (NEU M4.E)
    | CoherentRuntime  // ν = ω·2+4  (NEU M4.E)
    | Coherent         // ν = ω·2+5  (NEU M4.E)
    | Synthesize;      // ν ≤ ω·3+1
```

Alle `match`-Blöcke in `level.vr` wurden neu auf Vollständigkeit geprüft
(`parse_level`, `to_annotation`, `nu_omega_coeff`, `nu_finite_offset`,
`emits_certificate`). Das neue Prädikat `requires_coherence_checker` gibt für
die drei Coherent-Varianten `true` zurück:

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

`emits_certificate` wurde ebenfalls aktualisiert — `Coherent` meldet nun `true`
(es emittiert ein `CoherenceCert`); `CoherentStatic` / `CoherentRuntime` melden
`false` (nur SMT-Verdikt bzw. trace-beschränkt).

## Verwandte Schnittstellen {#related-surfaces}

* **[Graduelle Verifikation](./gradual-verification.md)** — vollständige
  Referenz der 9-Strategien-Leiter (mit den Coherent-Varianten nun auf 12
  erweitert).
* **[`verum audit --coherent`](./actic-dual)** — Audit-Walker für operative
  Kohärenz (der Konsument von `CoherenceCert`).
* **[AC/OC-Duale-Ebene](./actic-dual)** — die `core.action.*`-Träger
  Articulation / Enactment als Grundlage des bidirektionalen Zeugen.
* **[MSFS-Koordinate](./msfs-coord)** — `(Framework, ν, τ)`-Projektion für
  Theoreme mit Coherent-Verifikationsstufen.
