---
sidebar_position: 9
title: "Reflexionsturm — strukturelle Diagnosen"
description: "Deklarierte Universen-Footprints und endliche Reflexionsstichproben inspizieren, ohne sie mit geprüften mathematischen Beweisen zu verwechseln."
slug: "/de/docs/verification/reflection-tower"
locale: "de"
canonicalId: "verification/reflection-tower"
canonicalSha256: "c97b008469f34a5c"
---

# Reflexionsturm {#reflection-tower}

`verum audit --reflection-tower` inspiziert deklarierte Regel-Footprints und endliche
Reflexionsstichproben. Es führt kein Beweis-Replay für Konsistenz, Stabilisierung der
Metaklassifikation, eine Kardinalschranke oder eine leere absolute Schicht durch. Sein
Beweisstatus ist `structural_only`, selbst wenn jede beobachtete strukturelle
Bedingung erfüllt ist.

Diese Unterscheidung bestimmt, wie der Bericht zu verwenden ist. Er kann Drift in
Metadaten und stichprobenartigen Berechnungen aufdecken. Er kann aus einer endlichen
Indexmenge kein universelles Theorem beweisen, ein Zitat nicht in einen Beweis
verwandeln und Gödels Unvollständigkeitssätze nicht umgehen.

## Was die Stufen beschreiben {#what-the-stages-describe}

Der Bericht behält vier benannte Stufen aus dem Reflexionsmodell bei:

| Konstruktor | Inspizierte Daten | Was nicht belegt ist |
|---|---|---|
| `Base` | Deklarierte Axiome pro Regel und Footprint unerreichbarer Kardinalzahlen. | Dass die Regel aus diesen Annahmen ableitbar ist. |
| `StableUnderUniverseAscent` | Abgetastete Zeugen-Flags an ausgewählten Universenindizes. | Stabilisierung an jedem Index oder Äquivalenz der zugrunde liegenden Theorien. |
| `BoundedByOneInaccessible` | Vergleich deklarierter Kardinalindizes mit der konfigurierten Obergrenze. | Ein relatives Konsistenztheorem für einen gesamten Reflexionsturm. |
| `AbsoluteBoundaryEmpty` | Die im Modell erfasste Randbedingung und das Zitat. | Nichtexistenz eines mathematischen Objekts, das die Quellaussage erfüllt. |

Namen wie `ConstructiveMetaStabilisationWitness` und Legacy-Felder mit `discharge`
gehören zur API des Modells. Ihre booleschen Werte sind Beobachtungen, keine Bewohner
der vom Modell benannten Propositionen. Der maßgebliche Beweisstatus begleitet sie
explizit.

## Diagnose ausführen {#run-the-diagnostic}

```bash
verum audit --reflection-tower --format json
```

Der Befehl schreibt `target/audit-reports/reflection-tower.json`. Er beendet sich mit
einem Exit-Code ungleich null, weil der Bericht unverifizierte Beweisverpflichtungen
enthält. Eine positive strukturelle Beobachtung lässt dieses Beweis-Gate nicht
bestehen.

Der Bericht verwendet `schema_version: 4` und trennt diese Felder:

| Feld | Bedeutung |
|---|---|
| `proof_status` | `structural_only`: Durch dieses Audit wurde kein mathematischer Beweis wiedergegeben. |
| `load_bearing` | `false`: Strukturelle Diagnosen entlasten die angegebenen Verpflichtungen nicht. |
| `structurally_consistent` | Ob die inspizierten strukturellen Bedingungen übereinstimmen. |
| `structurally_positive_stage_count` | Anzahl der Stufen mit positiven Diagnosen. |
| `structurally_positive_sample_count` | Anzahl der abgetasteten Indizes mit positiven Diagnosen. |
| `discharged_stage_count` | Null; kein Alias für die Anzahl positiver Stufen. |
| `constructive_discharged_count` | Null; kein Alias für die Anzahl positiver Stichproben. |
| `base_footprint.declared_footprint_within_ceiling` | Ob der deklarierte Footprint in die konfigurierte Obergrenze passt. |

Jeder Eintrag in `stages` enthält `diagnostic_holds`,
`proof_status: "structural_only"` und `discharges: false`. Einträge im Legacy-Array
`constructive_discharges_at_sampled_indices` weisen dieselbe Trennung auf.
Bibliographische Verweise und Quellpfade identifizieren die beabsichtigte Mathematik;
sie zertifizieren weder deren Übersetzung noch ihren Beweis.

## Vertrauensgrenze {#trust-boundary}

`VerificationVerdict::StructuralOnly` verhindert, dass die Aggregation eine positive
Diagnose als Beweis behandelt. Ein akzeptiertes Zertifikat für eine andere Aussage kann
diese verbleibenden Verpflichtungen nicht entlasten.

Um eine der mathematischen Behauptungen zu belegen, liefern Sie ihre exakte formale
Aussage, alle Annahmen und einen gegen diese Aussage geprüften Beweisterm. Der native
Beweispfad gibt Urteile mithilfe der Substitutions- und Normalisierungsprüfer in
`verum_proof` wieder. Eine Zertifizierung auf Quellebene erfordert zudem eine
originalgetreue Elaboration der ausgewählten Quelldeklaration. Keiner der beiden Pfade
leitet ein externes Theorem aus den Flags des Reflexionsmodells ab.

Die Implementierung befindet sich in `crates/verum_kernel/src/reflection_tower.rs`;
CLI-Serialisierung und Exit-Verhalten befinden sich in
`crates/verum_cli/src/commands/audit.rs`.

## Verwandte Dokumentation {#related-documentation}

- [Beweisaufrichtigkeits-Audit](./proof-honesty.md): Form des Beweiskörpers und Evidenzinventare.
- [Beweisexport](./proof-export.md): Quellentsprechung und Zertifikatsgrenzen.
- [Kernel-Modulkarte](./kernel-module-map.md): getrennte Verifikations- und Audit-Bereiche.
- [Audit-Protokoll](../architecture-types/audit-protocol.md): Interpretation von Berichten pro Gate.
