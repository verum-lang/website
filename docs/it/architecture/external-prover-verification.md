---
sidebar_position: 10
title: "Verifica con prover esterni"
description: "Ambito, assunzioni e copertura dei backend degli schemi delle regole esportati dal kernel."
locale: "it"
canonicalId: "architecture/external-prover-verification"
canonicalSha256: "b4573fe347d66857"
slug: "/it/docs/architecture/external-prover-verification"
---

# Verifica con prover esterni {#external-prover-verification}

Verum esporta un giudizio di tipizzazione astratto per la revisione esterna. Lean e Coq
possono verificare che la conclusione di una regola segua dalle premesse dichiarate applicando
il costruttore corrispondente di tale giudizio. Per esempio, la regola di applicazione
prende l'evidenza che la funzione abbia un tipo funzione dipendente e che
il suo argomento abbia il tipo del dominio. Conclude che l'applicazione ha il
codominio con l'argomento sostituito al binder.

Questo risultato riguarda la definizione della tipizzazione nel file esportato. Dimostrare
che Rust verifichi tali premesse richiede una prova di corrispondenza per il
checker eseguibile. Collegare il giudizio al sorgente Verum richiede inoltre una
giustificazione del parsing e dell'elaborazione. [Pipeline di verifica](./verification-pipeline.md)

## Avvio rapido {#quick-start}

Verifica localmente una proposizione di monotonia corretta tramite la pipeline SMT di Verum prima di eseguire la batteria di audit dei prover esterni:

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## Copertura delle regole {#rule-coverage}

Il registro delle regole Rust e l'inventario Verum in
`core/verify/kernel_soundness/` descrivono 38 identificatori di regole.

| Stato nell'inventario | Regole | Significato |
|---|---:|---|
| `Proved` | 21 | I modelli Lean e Coq dispongono di una derivazione locale della regola dichiarata a partire dalle sue premesse. |
| `UnverifiedFrameworkReference` | 7 | Una regola strutturale ha una derivazione locale dello schema e una citazione separata. L'applicabilità del risultato citato rimane non verificata. |
| `Unsupported` | 5 | Il kernel eseguibile rifiuta l'operazione oppure non dispone di alcuna regola che autorizzi l'inferenza dichiarata. L'esportazione omette la regola di inferenza. |
| `ModelUnavailable` | 5 | Il controllo nativo richiede informazioni assenti dal modello. L'esportazione omette la regola di inferenza. |
| `Admitted` | 0 | L'esportatore registra il motivo dell'obbligo irrisolto e omette il relativo teorema. |

I sette riferimenti accompagnano la formazione delle funzioni dipendenti, l'introduzione lambda,
l'applicazione, la formazione dei tipi coppia dipendente, la costruzione di coppie e le due proiezioni.
I lemmi delle regole associati in Lean e Coq utilizzano costruttori locali. Un proof checker
che elenchi le dipendenze di tali lemmi vede le dichiarazioni che essi utilizzano. Gli
identificatori del framework e le citazioni bibliografiche sono disponibili nel report
di fiducia. [Assiomi del framework](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

Le cinque voci `Unsupported` coprono rifiuti distinti.

| Regole | Motivo dell'omissione |
|---|---|
| `K_HComp`, `K_Glue` | Il checker nativo rifiuta la composizione e l'incollamento perché i rispettivi controlli di bordo e coerenza non sono disponibili. |
| `K_Smt` | Un involto opaco del risolutore non fornisce alcuna ricostruzione verificata. Il kernel lo rifiuta anche quando riconosce il tag del risolutore. |
| `K_Eps_Mu`, `K_Round_Trip` | Nessuna regola nativa autorizza il trasferimento di un tipo arbitrario da un'attuazione a un'articolazione né l'assegnazione di un tipo recuperato unicamente sulla base di una dichiarazione di round-trip. |

Per `ModelUnavailable`, la distinzione è visibile al punto di ingresso nativo.
Un riferimento ad assioma ottiene il proprio tipo dal registro degli assiomi. La formazione induttiva
richiede il registro delle dichiarazioni e i controlli sui parametri. La positività richiede un'analisi
degli argomenti dei costruttori, e l'eliminazione controlla i rami rispetto alla dichiarazione
registrata. La formazione del raffinamento omega controlla un limite ordinale sulla profondità modale.
Il modello è privo di tali giudizi per `K_FwAx`, `K_Inductive`, `K_Pos`,
`K_Elim` e `K_Refine_Omega`. L'omissione di una regola di inferenza consente comunque
all'esportazione di descrivere la sintassi dei termini per tale operazione.

## Cosa verifica ciascun backend {#what-each-backend-checks}

| Backend | Ambito |
|---|---|
| Lean 4 | Codifica gli schemi supportati come una relazione induttiva `Typing`. I lemmi per singola regola ne applicano i costruttori. |
| Coq / Rocq | Codifica gli schemi supportati come una relazione induttiva `Typing` e verifica le prove tramite costruttori dei lemmi corrispondenti. |
| Isabelle/HOL | Verifica le nove regole strutturali per variabili, universi, funzioni dipendenti e coppie dipendenti. La copertura delle prove termina a quel frammento. |
| Cubical Agda | Rappresenta l'inventario delle regole e registra citazioni e omissioni. Non fornisce prove di tipizzazione per singola regola. |

Per l'introduzione del raffinamento, le premesse dichiarate includono un testimone del
predicato istanziato al valore proposto. Per l'eliminazione del quoziente,
includono l'evidenza che la funzione dei casi rispetti la relazione. Per la congiunzione
modale, ogni componente ha una premessa di tipizzazione e la conclusione ha
sorta `Prop`. La correttezza della sostituzione, la corrispondenza di tali
premesse con Rust e la consistenza dell'intero calcolo sono obblighi
metateorici separati.

## Esecuzione degli audit {#running-the-audits}

In una copia locale di Verum, eseguire questi comandi dalla directory del progetto
`core/` con la CLI di Verum nel `PATH`. Il primo comando riporta la copertura
dichiarata ed emette i file Lean e Coq in
`target/audit-reports/kernel-soundness/`. Le voci JSON `backend_models` contano le derivazioni
degli schemi di tipizzazione su tutte le 38 regole del catalogo. Lean e Coq ne coprono 28 ciascuno,
Isabelle ne copre nove e Agda zero. I campi di autorità riportano `external_replay: "not_run"` e
`implementation_correspondence: "not_established"`. Il secondo comando
elenca classificazioni, citazioni e motivi di omissione.

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

`--external-prover-replay` rigenera i file Lean (`KernelSoundness.lean`),
Coq (`kernel_soundness.v`) e Isabelle (`KernelSoundness.thy`)
in `target/audit-reports/kernel-soundness/`, quindi invoca Lean tramite
`lake build`, Coq tramite `coqc` e Isabelle tramite `isabelle build`.
`--backend` accetta `lean`, `coq`, `isabelle` o `all`, e per impostazione predefinita esegue il replay
su tutti e tre i backend supportati. Con `--format json`, il driver scrive anche
`target/audit-reports/kernel-soundness/external-prover-replay.json`.
Installare la versione di Lean indicata in `verification/external/lean/lean-toolchain`.
L'inventario Agda in `verification/external/agda/KernelSoundness.agda`
è escluso da questo replay da CLI.

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| Verdetto JSON del replay | Interpretazione |
|---|---|
| `SchemaElaborated` | Lo strumento ha accettato lo schema generato sotto le definizioni e le assunzioni del target. |
| `IouOnly` | Il driver di replay ha segnalato un marcatore esplicito di ammissione. |
| `HardError` | Il replay è fallito. Il report include l'output diagnostico. |
| `NotAvailable` | Non è stato possibile trovare lo strumento selezionato o il relativo progetto. Con `--strict` questo fa fallire il comando. |

Il riepilogo JSON distingue `execution_passes` da
`schema_elaboration_complete`. Per esempio, un prover mancante può avere carattere
informativo lasciando però incompleta l'elaborazione. Leggere i campi di ambito insieme
al risultato del processo. Il driver segnala `axiom_dependencies: "not_inspected"`
e `implementation_correspondence: "not_established"`.

Per confrontare le decisioni eseguibili su un insieme di certificati, utilizzare il checker
differenziale. Esso confronta l'accettazione o il rifiuto di Rust e Lean per ciascun input nella
batteria di test. Il risultato si applica ai certificati esaminati. [Checker differenziale Lean](./differential-lean-checker.md)
