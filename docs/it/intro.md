---
sidebar_position: 1
title: Introduzione
description: Esplora la piattaforma del linguaggio Verum — linguaggio, esecuzione, librerie, strumenti e verifica — e scegli un punto di partenza.
slug: "/it/docs/intro"
locale: "it"
canonicalId: "intro"
canonicalSha256: "a3f5f1c54f15e378"
---

# La piattaforma del linguaggio Verum {#the-verum-language-platform}

**Verum riunisce un linguaggio di sistema, un motore di esecuzione, una
libreria standard, strumenti di sviluppo e un'infrastruttura di verifica
in un'unica piattaforma.** La sua questione progettuale centrale è come
far cooperare tipi, memoria, dipendenze, contratti e architettura lungo
l'intero ciclo di vita di un programma.

Puoi iniziare con funzioni ordinarie, record e pattern matching. I
raffinamenti esprimono vincoli sui valori; i contesti dichiarano le
dipendenze; i contratti e le prove consentono di enunciare e verificare
proprietà più forti. L'ambizione della piattaforma è collegare questi
livelli abbastanza strettamente da permettere di ricondurre ogni
asserzione su un sistema sia alla sua implementazione sia alla sua
validazione.

## Verum in 30 secondi {#verum-in-30-seconds}

```verum
type Positive is Int { self > 0 };
type Order is { id: Positive, amount: Positive };
type Status is Pending | Paid(Positive);

implement Order {
    fn settle(&self) -> Status {
        Status.Paid(self.amount)
    }
}

fn main() {
    let order = Order { id: 1, amount: 42 };
    match order.settle() {
        Status.Paid(total) => print(f"Order {order.id} paid: {total}"),
        Status.Pending     => print(f"Order {order.id} pending"),
    }
}
```

Salva questo codice come `order.vr` ed esegui `verum run --interp order.vr`
(`--interp` è l'abbreviazione di `--tier interpret`, e stampa
`Order 1 paid: 42`) oppure `verum verify order.vr` per
scaricare staticamente i raffinamenti `Positive`. Un'unica forma
unificata `type ... is` copre tipi di raffinamento, record e tipi somma;
`implement` associa i metodi; `match` verifica l'esaustività;
`print(f"...")` formatta e scrive l'output senza sintassi per macro.

## Scegli un punto di partenza {#choose-a-starting-point}

| Il tuo obiettivo | Inizia da qui | Prosegui con |
|------------------|---------------|--------------|
| Provenienza da Rust, TypeScript, Go o C++ | [Modello mentale e stele di Rosetta](/it/docs/getting-started/mental-model) | [Guide alla migrazione](/it/docs/migrating/from-rust) |
| Eseguire un programma | [Installazione](/it/docs/getting-started/installation) | [La tua prima ora](/it/docs/getting-started/first-hour) |
| Imparare la sintassi | [Tour del linguaggio](/it/docs/getting-started/tour) | [Riferimento del linguaggio](/it/docs/language/overview) |
| Costruire un'applicazione | [Struttura del progetto](/it/docs/getting-started/project-structure) | [Libreria standard](/it/docs/stdlib/overview) |
| Aggiungere controlli di correttezza | [Tipi di raffinamento](/it/docs/language/refinement-types) | [Contratti](/it/docs/verification/contracts) |
| Comprendere l'esecuzione | [Livelli di runtime](/it/docs/architecture/runtime-tiers) | [Pipeline di compilazione](/it/docs/architecture/compilation-pipeline) |
| Analizzare una diagnostica | [Diagnostica](/it/docs/reference/diagnostics) | [Riferimento CLI](/it/docs/reference/cli-commands) |

## Come si integrano i diversi livelli {#how-the-layers-fit-together}

### Linguaggio e dati {#language-and-data}

Record, tipi somma e matching esaustivo modellano il tuo dominio.
Protocolli e generici esprimono comportamenti riutilizzabili. `List`,
`Map`, `Set` e `Text` forniscono un vocabolario comune di collezioni,
mentre `Result` e `Maybe` rappresentano operazioni fallibili e valori
opzionali.

Inizia dai [tipi](/it/docs/language/types), poi esplora
[protocolli](/it/docs/language/protocols) e
[generici](/it/docs/language/generics). I nomi di tipo qualificati
identificano il modulo che possiede una dichiarazione; due record con
campi identici possono comunque essere tipi distinti.

### Esecuzione e memoria {#execution-and-memory}

Il compilatore abbassa il sorgente a bytecode Verum. L'interprete
esegue direttamente tale bytecode, mentre LLVM AOT lo compila in un
programma nativo. Usa modalità esplicite quando confronti il
comportamento:

```bash
verum run --tier interpret events.vr   # abbreviazione: verum run --interp events.vr
verum run --tier aot events.vr         # abbreviazione: verum run --aot events.vr
```

`--interp` e `--aot` sono abbreviazioni di `--tier interpret` e `--tier aot`.
Le modalità condividono lo stesso linguaggio e la stessa rappresentazione
intermedia, ma la copertura delle rispettive implementazioni va valutata
per il carico di lavoro che utilizzi. La
[guida al runtime](/it/docs/architecture/runtime-tiers) illustra la
selezione delle modalità e le limitazioni.

I qualificatori di riferimento descrivono la politica di accesso e di
controllo. Sono separati dalla modalità di esecuzione e dalla proprietà
o dal rilascio delle risorse. Leggi la
[guida ai riferimenti](/it/docs/language/references) prima di fare
affidamento su un qualificatore di riferimento per esprimere una
garanzia di tempo di vita.

### Dipendenze, concorrenza e librerie {#dependencies-concurrency-and-libraries}

La clausola `using [...]` di una funzione elenca i contesti di cui ha
bisogno. Questo rende dipendenze come logging e orologi parte integrante
della sua interfaccia. Consulta il
[sistema di contesti](/it/docs/language/context-system).

Anche le API asincrone hanno contratti di esecuzione.
Nell'implementazione attuale, chiamare una funzione asincrona avvia
immediatamente il suo corpo; non dare per scontato che passare un
risultato già calcolato a un wrapper di timeout o cancellazione renda
interrompibile l'operazione originale. La
[guida asincrona e alla concorrenza](/it/docs/language/async-concurrency)
spiega i confini delle operazioni.

La [libreria standard](/it/docs/stdlib/overview) comprende collezioni
fondamentali, I/O, concorrenza e moduli applicativi. Usa il riferimento
e lo stato documentato di ciascun modulo per valutarne l'API e i
percorsi supportati.

### Contratti, prove e architettura {#contracts-proofs-and-architecture}

I raffinamenti pongono predicati sui tipi. I contratti esprimono
requisiti e postcondizioni. Le impostazioni di verifica determinano se
un obbligo viene controllato durante l'esecuzione, scaricato
staticamente o accompagnato da un certificato. I controlli a runtime
hanno un costo a runtime; le garanzie di prova dipendono dalla
proprietà, dai costrutti supportati e dalle assunzioni dichiarate.

Leggi [contratti](/it/docs/verification/contracts) per le proprietà a
livello applicativo, [prove](/it/docs/verification/proofs) per il
lavoro esplicito sulle prove e il
[kernel fidato](/it/docs/architecture/trusted-kernel) per il confine di
controllo. La verifica di una proprietà non certifica di per sé il
compilatore, le librerie o l'ambiente di distribuzione.

[Architettura come tipi](/it/docs/architecture-types) estende la stessa
idea a capability, dipendenze e invarianti di confine. Le asserzioni
architetturali e il loro stato nel ciclo di vita rendono ispezionabile la
struttura prevista.

### Strumenti e ciclo di sviluppo {#tools-and-the-development-loop}

La CLI riunisce compilazione ed esecuzione insieme ai comandi per
formattazione, test e analisi. Per un workspace locale integrato con editor,
vista sull'architettura dei sorgenti e risultati di esecuzione associati ai
sorgenti, avvia **Verum Studio** con `verum studio .` (consulta la
[panoramica di Studio](/it/studio) e il
[manuale di Studio](/it/docs/tooling/studio)). L'integrazione con gli editor
utilizza il language server. Inizia con gli
[strumenti CLI](/it/docs/tooling/cli), il
[supporto per editor](/it/docs/tooling/lsp) o il
[riferimento dei comandi](/it/docs/reference/cli-commands).

## Implementazione attuale {#current-implementation}

**Limitazioni note:** la copertura dell'interprete e quella di AOT
nativo non sono intercambiabili. La distruzione nativa delle risorse e
alcune combinazioni di tipi generici e richiamabili importati presentano
ancora lacune aperte di correttezza. La presenza di un'API, un type
check riuscito o un'esecuzione superata nell'interprete non dimostrano
che lo stesso programma sia pronto per una distribuzione nativa.
Consulta la [guida all'esecuzione](/it/docs/architecture/runtime-tiers)
e i [riferimenti](/it/docs/language/references) per i contratti
interessati.

Per una valutazione concreta, registra la versione della toolchain, il
target, la modalità di esecuzione e le impostazioni; esercita i percorsi
di successo e di fallimento del programma in quella configurazione.
Controlla l'output osservabile e il comportamento delle risorse oltre al
codice di uscita del processo. Conserva questi controlli insieme
all'applicazione in modo che le modifiche alla toolchain possano essere
valutate rispetto agli stessi requisiti.

L'affidabilità industriale è l'obiettivo ingegneristico della
piattaforma. La prontezza è una proprietà di una configurazione
supportata e di un carico di lavoro validato, con limiti espliciti ed
evidenze a supporto delle garanzie su cui fai affidamento.
