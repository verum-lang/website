---
sidebar_position: 9
title: "Torre di riflessione — diagnostica strutturale"
description: "Ispeziona i footprint dichiarati degli universi e i campioni finiti di riflessione senza scambiarli per prove matematiche verificate."
slug: "/it/docs/verification/reflection-tower"
locale: "it"
canonicalId: "verification/reflection-tower"
canonicalSha256: "c97b008469f34a5c"
---

# Torre di riflessione {#reflection-tower}

`verum audit --reflection-tower` ispeziona i footprint dichiarati delle
regole e i campioni finiti di riflessione. Non esegue il replay di una
prova di consistenza, della stabilizzazione della meta-classificazione,
di un limite cardinale o di uno strato assoluto vuoto. Il suo stato di
prova è `structural_only`, anche quando ogni condizione strutturale
osservata è soddisfatta.

Questa distinzione stabilisce come utilizzare il rapporto. Esso può
evidenziare derive nei metadati e nei calcoli campionati. Non può
stabilire un teorema universale a partire da un insieme finito di indici,
trasformare una citazione in una prova né aggirare i teoremi di
incompletezza di Gödel.

## Cosa descrivono gli stadi {#what-the-stages-describe}

Il rapporto conserva quattro stadi con nome provenienti dal modello di
riflessione:

| Costruttore | Dati ispezionati | Ciò che non è stabilito |
|---|---|---|
| `Base` | Assiomi dichiarati per singola regola e footprint dei cardinali inaccessibili. | Che la regola sia derivabile da tali assunzioni. |
| `StableUnderUniverseAscent` | Flag testimoni campionati agli indici di universo selezionati. | Stabilizzazione a ogni indice o equivalenza delle teorie sottostanti. |
| `BoundedByOneInaccessible` | Confronto degli indici cardinali dichiarati con il limite superiore configurato. | Un teorema di consistenza relativa per un'intera torre riflessiva. |
| `AbsoluteBoundaryEmpty` | La condizione al contorno registrata dal modello e la citazione. | Inesistenza di un oggetto matematico che soddisfi l'enunciato sorgente. |

Nomi come `ConstructiveMetaStabilisationWitness` e i campi legacy
contenenti `discharge` appartengono all'API del modello. I loro valori
booleani sono osservazioni, non abitanti delle proposizioni nominate dal
modello. Lo stato autorevole della prova li accompagna esplicitamente.

## Eseguire la diagnostica {#run-the-diagnostic}

```bash
verum audit --reflection-tower --format json
```

Il comando scrive `target/audit-reports/reflection-tower.json`. Esce
con codice diverso da zero perché il rapporto contiene obbligazioni di
prova non verificate. Un'osservazione strutturale positiva non fa
superare quel gate di prova.

Il rapporto usa `schema_version: 4` e separa questi campi:

| Campo | Significato |
|---|---|
| `proof_status` | `structural_only`: nessuna prova matematica è stata sottoposta a replay da questo audit. |
| `load_bearing` | `false`: la diagnostica strutturale non chiude le obbligazioni dichiarate. |
| `structurally_consistent` | Se le condizioni strutturali ispezionate concordano. |
| `structurally_positive_stage_count` | Numero di stadi con diagnostica positiva. |
| `structurally_positive_sample_count` | Numero di indici campionati con diagnostica positiva. |
| `discharged_stage_count` | Zero; non è un alias per il conteggio degli stadi positivi. |
| `constructive_discharged_count` | Zero; non è un alias per il conteggio dei campioni positivi. |
| `base_footprint.declared_footprint_within_ceiling` | Se il footprint dichiarato rientra nel limite superiore configurato. |

Ogni voce in `stages` contiene `diagnostic_holds`,
`proof_status: "structural_only"` e `discharges: false`. Le voci
nell'array legacy `constructive_discharges_at_sampled_indices` presentano
la stessa separazione. I riferimenti bibliografici e i percorsi nei
sorgenti identificano la matematica intesa; non ne certificano la
traduzione né la prova.

## Confine di fiducia {#trust-boundary}

`VerificationVerdict::StructuralOnly` impedisce all'aggregazione di
trattare una diagnostica positiva come una prova. Un certificato
accettato per un altro enunciato non può chiudere queste obbligazioni
rimanenti.

Per stabilire una delle affermazioni matematiche, occorre fornire il suo
enunciato formale esatto, tutte le assunzioni e un termine di prova
verificato rispetto a tale enunciato. Il percorso nativo di prova esegue
il replay dei giudizi usando i verificatori di sostituzione e
normalizzazione in `verum_proof`. La certificazione a livello di sorgente
richiede inoltre l'elaborazione fedele della dichiarazione sorgente
selezionata. Nessuno dei due percorsi deriva un teorema esterno dai flag
del modello di riflessione.

L'implementazione si trova in `crates/verum_kernel/src/reflection_tower.rs`;
la serializzazione CLI e il comportamento di uscita sono in
`crates/verum_cli/src/commands/audit.rs`.

## Documentazione correlata {#related-documentation}

- [Audit sull'onestà delle prove](./proof-honesty.md): forma dei corpi di prova e inventari delle evidenze.
- [Esportazione delle prove](./proof-export.md): corrispondenza con il sorgente e confini dei certificati.
- [Mappa dei moduli del kernel](./kernel-module-map.md): superfici distinte di verifica e di audit.
- [Protocollo di audit](../architecture-types/audit-protocol.md): interpretazione dei rapporti per singolo gate.
