---
id: "page:/it/blog/architecture-as-types"
slug: "/it/blog/architecture-as-types"
title: "La cache dice 42. Cosa sopravvive a un riavvio?"
description: "Sposta una riga in un test Verum per confermare una scrittura troppo presto. Poi perdi solo la chiave della richiesta e osserva perché un nuovo tentativo creerebbe la versione 43."
publishedAt: "2026-04-25"
authors: ["Verum Team"]
cover: { src: "/img/blog/architecture-as-types.svg", width: 960, height: 540 }
tags: ["architecture", "ats-v", "testing", "recovery"]
locale: "it"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "067be108e9dd1c08"
---

# La cache dice 42. Cosa sopravvive a un riavvio? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Blog di ingegneria Verum](/it/blog) · 2 / 3 · *Pubblicato il 2026-04-25 · Verum Team*

```text
queued cache=42 recovered=41 ack=true
```

Quella riga proviene da un test Verum non superato. Un client ha ricevuto la conferma per la versione 42. Una lettura attraverso la cache restituirebbe 42. Un lettore con accesso alla sola riga consolidata otterrebbe 41.

Basta una sola riga di codice per produrre questa discrepanza. Sposteremo la conferma oltre il commit, poi proveremo una seconda modifica che preserva il documento ma perde le informazioni necessarie per gestire un nuovo tentativo. L'esperimento viene eseguito interamente in memoria. Scegliamo esattamente quale stato sopravvive a ciascuna interruzione.

## Che cosa è stato promesso al client? {#start-with-questions-the-system-must-answer}

Consideriamo un documento e uno scrittore. La versione 41 contiene `"red"`. Una richiesta con chiave 7 chiede di sostituirlo con `"blue"`. Non ci sono modifiche successive. Vogliamo tre cose.

- Una volta che il client riceve conferma di successo, il ripristino deve restituire la versione 42 con corpo `"blue"`.
- Se il client perde la risposta, ripetere una richiesta già consolidata con la stessa chiave e lo stesso corpo deve riutilizzare la versione 42. La stessa chiave con contenuto diverso deve produrre un conflitto.
- Nel percorso senza interruzioni, il client deve effettivamente ricevere una risposta. Il silenzio renderebbe la prima condizione troppo facile da soddisfare.

Modelleremo un singolo commit atomico di versione, chiave e corpo. La cache contiene la riga proposta. Solo `saved` sopravvive a un'interruzione simulata. Il client conserva la propria osservazione, `ack`, così un guasto dello scrittore non può cancellare una promessa che il client ha già ricevuto.

## Fermarsi in tre punti della scrittura {#architectural-analysis-has-a-model-boundary}

In una directory vuota, crea `tests/recovery.vr`. Ogni chiamata a `probe` chiede che cosa vedrebbero due lettori se la scrittura si fermasse lì. L'esecuzione poi prosegue, così la stessa esecuzione copre il punto di interruzione successivo. La funzione di nuovo tentativo riceve solo la riga sopravvissuta e la richiesta in ingresso. Il suo risultato descrive che cosa fare dopo.

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

L'interprete stampa tre righe e termina con successo.

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

Osserva le prime due righe. Un client in attesa di risposta vede la stessa cosa in entrambi i casi. Lo stesso vale per un lettore che usa la cache. Eppure un nuovo tentativo deve svolgere un lavoro diverso. Prima del commit deve aggiungere la versione 42. Dopo il commit deve riutilizzare la 42. Un test che controllasse solo il numero restituito dal nuovo tentativo potrebbe non cogliere questa distinzione. Ecco perché le asserzioni verificano sia la variante sia il suo payload, `Append(42)` o `Reuse(42)`.

## Far sì che una lettura dalla cache dia una falsa rassicurazione {#three-axes-three-different-obligations}

Sposta `ack = true;` dalla fine di `main` subito prima di `probe("queued", cache, saved, ack);`. Mantieni entrambe le chiamate a `probe` successive ed esegui nuovamente i comandi.

Il sorgente supera comunque `check`. L'interprete stampa la riga all'inizio di questo articolo ed esce con codice 1. L'asserzione su `warm` ha successo. La prima asserzione all'interno di `if ack` fallisce perché `cold` vale ancora 41. Questo è l'intervallo preciso in cui una risposta di successo potrebbe sopravvivere ai dati che descrive.

Per mantenerlo come [test di progetto](/it/docs/tooling/testing), aggiungi un file chiamato `Verum.toml` accanto alla directory `tests`.

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

Il runner trova un test a livello di intero file. Con la risposta anticipata segnala un fallimento in `probe`. Riporta la riga nella posizione originale ed esegui di nuovo il test. Dovrebbe segnalare un test superato. Un manifest mancante interrompe il rilevamento prima che il programma venga eseguito.

## Perdere soltanto la chiave {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Partendo dalla versione che supera il test, sostituisci `saved = cache;` con `saved = Row { version: 42, key: 6, body: "blue" };`. Esegui di nuovo l'interprete. Le prime due righe stampate appaiono esattamente come nell'esecuzione riuscita. L'asserzione che si aspetta `Reuse(42)` ora fallisce.

La riga sopravvissuta porta la chiave della richiesta precedente. Quando la chiave 7 arriva di nuovo, `retry` prende il primo ramo e propone `Append(43)`. Perfino un lettore nuovo che controllasse versione e corpo non si accorgerebbe della chiave persa. Questo è un motivo per consolidare la registrazione della richiesta insieme al suo risultato.

Ripristina l'assegnazione e prova a rimuovere del tutto `ack = true;`. Tutte e tre le chiamate a `probe` terminano. L'`assert(ack)` finale fallisce. Quest'ultima asserzione verifica lo specifico percorso riuscito in questo programma. Un limite al tempo di attesa di un client reale richiederebbe un test separato.

## Che cosa stabilisce una dichiarazione architetturale? {#what-the-compiler-actually-checks}

Le due modifiche precedenti riguardano l'ordine delle operazioni e il contenuto di una riga. Puoi apportarle entrambe mantenendo esattamente lo stesso permesso di scrittura. Per vedere l'ambito di un [tipo architetturale](/it/docs/architecture-types/primitives), salva separatamente la seguente dichiarazione come `publisher.vr`.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

Nell'array `modules`, trova `example.publisher`. Il suo flag `annotated` è true e `shape.requires` registra l'accesso in scrittura al database chiamato `versions`. Questo file supera il controllo senza alcuna implementazione dello scrittore.

Modifica `Lifecycle.Definition` in `Lifecycle.Theorem("1.0")` ed esegui nuovamente il comando. Il verificatore segnala `CveIncomplete`. Quel ciclo di vita richiede un testimone costruttivo, una strategia di verifica e un artefatto eseguibile. Modificare la sola etichetta non fornisce nessuno di questi elementi. Devi comunque specificare quale proprietà dello scrittore debba essere dimostrata dall'evidenza.

## Dove interrompere uno scrittore reale {#the-direction-less-annotation-stronger-correspondence}

Nel modello, una singola assegnazione rende recuperabile l'intera riga. In un test di archiviazione reale, identifica l'operazione il cui contratto promette quel risultato per il guasto che ti interessa. Metti in pausa lo scrittore su entrambi i lati di quell'operazione. Registra ogni eventuale risposta all'esterno dello scrittore, interrompilo, poi apri un lettore nuovo e verifica versione, contenuto e decisione di nuovo tentativo. Includi un'esecuzione che perda la risposta dopo il commit.

L'esempio non chiama mai `fsync` né scrive su file. Il riavvio di un processo può lasciare intatte le scritture nella cache del sistema operativo. Una garanzia relativa alla perdita di alimentazione richiede un ambiente di test in grado di scartare le scritture non ancora scaricate su disco. E una volta consentite modifiche successive, conservare solo la chiave della richiesta più recente non basta più a riconoscere i nuovi tentativi più vecchi.

[L'esempio della porta](/it/blog/verum-examined) mostra come un contratto apparentemente ragionevole possa accettare una funzione inutile. [L'articolo successivo](/it/blog/ai-agents-tests-and-proofs) si chiede che cosa possa sfuggire a un revisore perfino dopo aver verificato ogni valore di ritorno.
