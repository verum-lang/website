---
id: "page:/it/blog/ai-agents-tests-and-proofs"
slug: "/it/blog/ai-agents-tests-and-proofs"
title: "Revisionare una patch AI che supera ogni caso di input"
description: "Tutte e otto le asserzioni passano dopo una modifica a un ramo. Rompete invece una singola asserzione e la prova continua a passare. Riproducete entrambi i risultati in Verum."
publishedAt: "2026-10-28"
authors: ["Verum Team"]
cover: { src: "/img/blog/ai-agents-tests-and-proofs.svg", width: 960, height: 540 }
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "it"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# Revisionare una patch AI che supera ogni caso di input {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Blog di ingegneria Verum](/it/blog) · 3 / 3 · *Pubblicato il 2026-10-28 · Verum Team*

Provate questo esercizio di revisione con un agente di programmazione. Chiedete se sia sicuro semplificare `if ready && requested` in `if requested`. L'argomento ovvio a favore è che una funzione ausiliaria controlla già `ready` quando calcola il risultato, e i test coprono ogni combinazione dei tre input booleani.

Nell'esempio seguente, il programma modificato supera davvero tutte e otto le asserzioni. Il verificatore individua una chiamata che viola il contratto della funzione ausiliaria per due di quegli input. Possiamo riprodurre entrambi i risultati, quindi invertire l'esperimento rompendo una sola asserzione.

## Una tabella completa dei valori di ritorno {#the-feedback-loop-can-validate-its-own-misunderstanding}

Salvate questo [esempio Verum](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) come `contracted_transition.vr`. Il punto di ingresso esercita una volta ogni input di `publish`. Qui la pubblicazione è solo una decisione booleana. Nessun messaggio lascia il processo.

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

Eseguite i tre comandi separatamente in modo che un fallimento in uno non nasconda il risultato successivo.

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

Il programma stampa `contracted-transition: all input cases passed`. Il [rapporto di verifica](/it/docs/architecture/verification-pipeline) mostra tre funzioni dimostrate e `main: no obligations`. Tenete a mente quest'ultima riga.

## Rimuovere una guardia {#more-execution-is-not-necessarily-more-discrimination}

Apportate solo questa modifica in `publish` e ripetete tutti e tre i comandi.

```diff
-    if ready && requested {
+    if requested {
```

`check` ha successo. L'interprete stampa esattamente lo stesso messaggio. Nel rapporto di verifica, `finish` e `checked_finish` passano ancora. Il fallimento è in `publish`.

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

Perché `accepted` manca da un controesempio per una funzione con tre argomenti? Sostituiamo i due valori che il verificatore ci fornisce.

| `accepted` | Percorso originale | Percorso modificato | Entrambi restituiscono |
|---|---|---|---|
| `false` | Salta la chiamata | `checked_finish(false, false)` | `false` |
| `true` | Salta la chiamata | `checked_finish(false, true)` | `false` |

Entrambe le chiamate violano `requires ready` prima che il valore di `accepted` conti. Nell'esecuzione con l'interprete, la valutazione di `ready && accepted` in `finish` produce comunque `false`. È esattamente ciò che si aspettano la terza e la quarta asserzione. Aggiungere altre righe a questa tabella non può distinguere i percorsi.

E se l'agente elimina `requires ready` da entrambe le funzioni ausiliarie? Questo cambia ciò che ogni chiamante può fare. Crea inoltre un nuovo obbligo. Per `finish(false, true)`, il corpo restituisce `false` mentre `ensures result == accepted` richiede `true`. Una modifica al contratto richiede una revisione dedicata.

## Rompere invece il test {#the-evaluator-itself-can-be-wrong}

Ripristinate il ramo originale. Modificate solo l'ultima asserzione in `main`.

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

Questa volta l'interprete si ferma sull'asserzione. Il verificatore segnala ancora tre funzioni dimostrate e `main: no obligations`. L'asserzione chiede la risposta sbagliata. Nessuno dei contratti sulle tre funzioni è cambiato.

Ecco i risultati affiancati. Ogni modifica parte dal file originale.

| Sorgente | `check` | `run --interp` | `verify` |
|---|---|---|---|
| Originale | Superato | Tutte e otto superate | Tre dimostrate |
| Rimozione di `ready &&` | Superato | Tutte e otto superate | Precondizione della chiamata fallita in `publish` |
| Inversione dell'asserzione finale | Superato | L'asserzione fallisce in `main` | Tre dimostrate |

Queste due piccole modifiche mettono alla prova la procedura di revisione stessa. Se la vostra automazione accetta una delle due, potete capire quale osservazione è andata persa.

## Esaminare le prove per una singola dichiarazione {#the-verum-workflow-we-want-to-make-ordinary}

C'è un secondo modo per esaminare la chiamata. Richiede `jq` e il [worker nativo separato per il replay del sorgente](/it/docs/tooling/native-proof-replay). Eseguite il blocco seguente in una directory separata per ciascuna versione di `contracted_transition.vr` per conservare tutti e tre i rapporti.

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

Per il file originale, il risultato è `verified` con `accepted` impostato a `true`. La funzione selezionata ha otto casi di input. Il rapporto elenca cinque obblighi. Tre sono voci `function_contract`. Le due voci `body_call` descrivono le chiamate da `publish` a `checked_finish` e da `checked_finish` a `finish`. Questi sono due punti di chiamata nel sorgente. Le due righe nella nostra tabella sono input diversi che raggiungono lo stesso punto.

Il ramo modificato produce `rejected`, `accepted` impostato a `false` e il codice diagnostico `type_mismatch`. Il messaggio nomina l'obbligo `BodyCall` in `publish`. Il sorgente aveva già superato `verum check`. La mancata corrispondenza è emersa qui mentre il verificatore nativo stava controllando una prova.

Il file con l'asserzione invertita produce ancora `verified`. Osservate `source.sha256` e `source.span.sha256` nei rapporti completi. L'hash del file è cambiato, mentre l'hash della dichiarazione selezionata è rimasto lo stesso. `main` chiama `publish`. Controllare `publish` e le funzioni ausiliarie che raggiunge non controlla le aspettative del suo chiamante.

## Cosa richiedere a un agente {#what-exists-and-what-remains-to-build}

Tutti e tre i processi worker sono terminati con codice 0, incluso quello che ha respinto la prova. Conservate la richiesta e la risposta completa insieme al sorgente esatto, all'identità dello strumento e allo stato di uscita. Controllate la dichiarazione selezionata e il verdetto. Se un test negativo aveva lo scopo di esporre una chiamata errata, pretendete la diagnostica per quella chiamata. Sintassi non supportata o un limite di risorse lasciano l'esperimento irrisolto.

Per questa patch, chiedete all'agente di mostrare come la guardia stabilisca `ready` al punto di chiamata. La guardia originale lo fa. La sostituzione proposta non può farlo. Una qualsiasi delle righe precedenti è sufficiente per spiegare perché la patch debba essere rifiutata anche se ogni valore di ritorno corrisponde.

[L'esempio della porta](/it/blog/verum-examined) verifica se un contratto cattura l'intero requisito. [L'esempio del ripristino](/it/blog/architecture-as-types) mostra come due tentativi possano produrre lo stesso numero di versione svolgendo lavoro diverso.
