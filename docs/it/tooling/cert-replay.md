---
sidebar_position: 20
title: Ispezione dei certificati SMT
description: "Documentazione di Verum: Ispezione dei certificati SMT."
locale: "it"
canonicalId: "tooling/cert-replay"
canonicalSha256: "5fda9d1c9065a9b1"
slug: "/it/docs/tooling/cert-replay"
---

# Ispezione dei certificati SMT {#smt-certificate-inspection}

`verum cert-replay` ispeziona i formati dei certificati SMT e raccoglie i risultati degli adattatori. L'adattatore `kernel_only` controlla l'hash del corpo, la teoria riconosciuta, la sintassi e i nomi delle regole registrate. Esso **non** verifica la validità logica di ciascuna inferenza dalle sue premesse alla sua conclusione. Il suo risultato positivo è `StructuralOnly`, non `Accepted`.

Un certificato può contenere una conclusione falsa e un hash calcolato ex novo che corrisponde perfettamente. Allo stesso modo, riconoscere il nome `refl` non stabilisce che i due termini nella sua conclusione siano uguali. I controlli di integrità e di copertura dei nomi delle regole sono strumenti diagnostici utili, ma nessuno dei due rimuove un risolutore SMT dalla trusted computing base.

Per i termini di prova nativi utilizza [il replay dei giudizi nativi](./native-proof-replay.md), che verifica un enunciato esatto mediante entrambi i checker nativi di Verum.

## Comandi {#commands}

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay` e `cross-check` conservano sempre il risultato dell'ispezione del kernel. Entrambi restituiscono uno stato di uscita diverso da zero quando è disponibile solo evidenza strutturale, incluso `cross-check` senza `--require-consensus`. I report restano disponibili in testo semplice, JSON e Markdown in caso di fallimento. Anche l'assenza degli adattatori o degli strumenti richiesti impedisce il successo; rimuovere `--require-consensus` non aggira tali requisiti.

Gli adattatori esterni per il replay delle inferenze non sono implementati. La selezione di qualsiasi adattatore esterno per il replay tramite risolutore produce un `Error` che indica l'adattatore assente. L'installazione di un eseguibile del risolutore non implementa l'adattatore. I test double esistono solo nelle build di unit-test e non possono essere selezionati dalla CLI. L'inclusione di un backend o di un formato nell'elenco non implica il supporto al replay semantico.

## Autorità del risultato {#result-authority}

| Esito | Significato |
| --- | --- |
| `StructuralOnly` | Integrità e sintassi ispezionate; validità dell'inferenza non stabilita. |
| `Accepted` | L'adattatore selezionato segnala il successo del replay. La sua implementazione e il relativo confine di fiducia devono essere identificati. |
| `Rejected` | L'ispezione o il replay ha respinto l'artefatto; esamina la fase diagnostica. |
| `ToolMissing` | Impossibile eseguire l'adattatore richiesto. |
| `Error` | Il replay non ha prodotto un risultato utilizzabile. |

La certificazione nativa dei teoremi richiede un enunciato ben formato, un termine di prova verificato rispetto a esso, assunzioni esplicite e un'elaborazione fedele dal sorgente. La certificazione cross-format richiede inoltre una traduzione che preservi l'enunciato e una verifica effettiva da parte del sistema di destinazione. Né il nome di file di un certificato né un comando di esportazione riuscito soddisfano questi obblighi.
