---
sidebar_position: 2
title: La tua prima ora
description: Apri un workspace Studio, esegui un programma e uno script e verifica un contratto di funzione limitato.
locale: "it"
canonicalId: "getting-started/first-hour"
canonicalSha256: "9c039ec0d42d5b4d"
slug: "/it/docs/getting-started/first-hour"
---

# La tua prima ora con Verum {#your-first-hour-with-verum}

Usa Studio per modificare e ispezionare il tuo codice sorgente, poi usa la stessa
toolchain Verum per eseguirlo e verificare un contratto di funzione. Ogni esempio
qui sotto è un file completo.

## Apri un workspace {#open-a-workspace}

[Installa Verum](/it/docs/getting-started/installation), crea una directory vuota
e aprila:

```bash
mkdir verum-experiments
cd verum-experiments
verum studio .
```

Apri l'URL stampato dal comando. Mantieni riservate le credenziali della sessione.
Se la tua installazione non include il comando Studio, segui le
[istruzioni di compilazione standalone per Studio](/it/docs/tooling/studio#start-a-workspace).

Studio presenta un esploratore di file, un editor e un pannello dei risultati.
Passa il puntatore su un'icona di azione per vederne l'etichetta e la scorciatoia.
Apri Impostazioni per cambiare la lingua dell'interfaccia o le scorciatoie da
tastiera. Studio viene eseguito localmente ed esegue i programmi con i permessi
del tuo account; usa un workspace di cui consideri affidabile il codice.

## Esegui un programma completo {#run-a-complete-program}

Salva il codice seguente come `main.vr` nel tuo workspace, aggiorna l'Esploratore
e aprilo:

```verum
fn square(value: Int) -> Int {
    value * value
}

fn main() {
    print(square(7));
}
```

Scegli **Check source** (il pulsante **Check**), poi **Run source** (**Run**).
Il programma stampa `49`. Con l'editor attivo, Command/Ctrl + Shift + Enter
esegue **Check source** e Command/Ctrl + Enter esegue **Run source**. Entrambe
le azioni utilizzano il buffer dell'editor inviato, quindi una modifica non
salvata può avere un proprio risultato. Command/Ctrl + S salva il sorgente su
disco.

I comandi equivalenti da terminale usano il file salvato:

```bash
verum check main.vr
verum run --interp main.vr
```

Cambia l'argomento in `8` ed esegui di nuovo: l'output diventa `64`. Verifica
l'identità del sorgente e lo stato dell'esecuzione selezionata in Risultati prima
di usare un risultato precedente per valutare il tuo codice attuale. Un'esecuzione
riuscita stabilisce ciò che è accaduto su quell'input; non dimostra la funzione per
ogni intero.

## Sperimenta con uno script {#experiment-with-a-script}

Salva questo file come `experiment.vr` e aprilo in Studio:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Scegli **Run source** (**Run**) per stampare `42`. La shebang seleziona l'analisi in modalità script,
consentendo istruzioni di livello superiore senza `fn main()`. Lo stesso script
salvato può essere eseguito direttamente:

```bash
verum experiment.vr
```

Gli script condividono il linguaggio e la libreria standard di Verum con le
applicazioni. Consulta la [modalità script](/it/docs/getting-started/script-mode)
per argomenti, permessi e backend di esecuzione.

## Verifica un contratto limitato {#verify-a-bounded-contract}

Salva questo programma completo come `increment.vr`:

```verum
@verify(formal)
fn increment(value: Int) -> Int
    requires value >= 0 && value <= 99
    ensures result > value
{
    value + 1
}

fn main() {
    print(increment(41));
}
```

La precondizione limita l'input accettato ai valori da `0` a `99`, dove aggiungere
uno non può causare overflow di `Int`. La postcondizione richiede che il valore
restituito sia maggiore dell'input. Nel terminale, richiedi la verifica di questa
funzione:

```bash
verum verify increment.vr --function increment --timeout 15
```

La riga di riepilogo segnala separatamente ciascuna categoria di esito — per
questo file:
`Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 1 without obligations`
(dove `1 without obligations` è `main`). Verifica che `proved` sia `1` e che
`failed`, `timeout` e `skipped` siano tutti `0`. Questo è un risultato del motore
di verifica formale per la funzione selezionata e il relativo contratto
dichiarato secondo il modello del verificatore. Non è una prova dell'intera
applicazione, del compilatore o di tutto il comportamento a runtime. Un timeout
o un obbligo saltato non costituisce una prova riuscita.

Sostituisci `value + 1` con `value - 1` ed esegui lo stesso comando di verifica.
La postcondizione fallisce; il report fornisce un controesempio e il comando
termina con un errore. Ripristina l'implementazione originale prima di continuare.

L'azione **Check a declaration** di Studio (Alt + Shift + Enter) controlla le
dichiarazioni **Logical theorem** e le dichiarazioni **Finite function contract**
(funzioni booleane e su varianti prive di campi). Usa il comando CLI `verum verify`
sopra indicato per contratti di funzioni aritmetiche su interi come `increment`;
il controllo del modulo e l'esecuzione riuscita non sostituiscono la verifica
formale.

## Continua a imparare {#continue-learning}

- [Tour del linguaggio](/it/docs/getting-started/tour) — tipi, funzioni e flusso di controllo.
- [Studio](/it/docs/tooling/studio) — navigazione del progetto, diagnostica,
  modifiche revisionate dall'agente e risultati legati al sorgente.
- [REPL](/it/docs/tooling/repl) — una sessione da terminale per brevi esperimenti.
- [Verifica graduale](/it/docs/verification/gradual-verification) — contratti e
  livelli di verifica.
