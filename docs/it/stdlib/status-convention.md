---
sidebar_position: 0
title: Convenzione sullo stato dei moduli
description: Etichette di conformità, copertura delle API e dei backend ed evidenze richieste per aggiornare lo stato dei moduli.
locale: "it"
canonicalId: "stdlib/status-convention"
canonicalSha256: "89b5242854b8e97a"
slug: "/it/docs/stdlib/status-convention"
---

# Convenzione sullo stato dei moduli stdlib {#stdlib-module-status-convention}

Le pagine dei moduli descrivono le API e i backend di esecuzione coperti dalle
suite di conformità in `core-tests/`. Uno stato è significativo solo insieme
a tale ambito e alle limitazioni residue.

L'audit per singolo modulo registra le evidenze, `core-tests/INVENTORY.md`
le riepiloga e il sito web presenta agli utenti il comportamento supportato.
Una modifica alla sola documentazione non stabilisce un nuovo risultato di
conformità.

## Parole chiave di stato {#status-keywords}

Le righe dell'inventario e il frontmatter delle pagine usano queste etichette:

| Stato | Significato |
|---|---|
| `complete` | Il comportamento dell'API pubblica, le leggi algebriche e l'integrazione tra moduli sono coperti, con i rilievi dell'audit risolti o esplicitamente documentati. Il completamento richiede verifiche end-to-end sia sul percorso dell'interprete sia su quello AOT nativo. |
| `stable` | La suite coperta dall'interprete supera i controlli. Una copertura più ampia e la parità nativa richiedono evidenze separate. |
| `partial` | Un sottoinsieme dell'API dispone di copertura di conformità. La pagina e l'audit identificano i percorsi non testati o in errore. |
| `regression-only` | Difetti a monte bloccano la maggior parte dell'uso dell'API pubblica. I test di regressione registrano le forme che falliscono e l'eventuale sottoinsieme funzionante. |
| `undocumented` | Non sono state documentate evidenze di conformità per la superficie API del modulo. Il solo riferimento ai sorgenti non stabilisce il comportamento a runtime. |
| `unverified` | L'inventario non registra alcun risultato di conformità dichiarato. Si tratta di un'assenza di evidenze, non di un risultato positivo o negativo. |

Il pannello di stato visualizza l'etichetta `undocumented` dell'inventario come
**`unaudited`**: nessuna valutazione di conformità è pubblicata per questa
superficie; consultare la documentazione e i test del modulo. Ciò non afferma
che non esistano test. Le altre etichette mantengono il nome e il significato
dell'inventario.

Le pagine aggregate non devono dichiarare una copertura più forte rispetto ai
propri sottomoduli. Una riga `unverified` non può essere trattata come un
risultato positivo nella valutazione di un aggregato. Consultare il gate di
confronto del repository quando si riconciliano i metadati della pagina con
l'inventario:

```sh
python3 scripts/ci/check_doc_status_matches_inventory.py
```

## Lettura del pannello di stato {#reading-the-status-panel}

Lo stato identifica il livello di copertura. Il dettaglio indica le API, il
backend di esecuzione e i limiti residui. Quando un pannello elenca limitazioni
note, ciascuna riga identifica l'area interessata e il comportamento
osservabile. Tali righe restano parte del contratto del modulo anche quando
altri controlli hanno successo.

L'assenza di un pannello non implica una copertura completa o stabile.
Consultare le note API del modulo e l'audit di conformità prima di fare
affidamento su un particolare percorso.

## Convenzione per le pagine aggregate {#aggregate-page-convention}

Le pagine di famiglia come `base`, `collections` e `async` includono una
tabella della copertura dei sottomoduli. Ciascuna riga rimanda alla relativa
suite di conformità e indica il backend e i percorsi aperti coperti da tali
evidenze.

Un costruttore che supera il test non stabilisce la correttezza del ciclo di
vita. Un risultato sull'interprete non stabilisce la parità nativa. Un controllo
nativo mirato non stabilisce ogni API di un modulo.

## Procedura di aggiornamento {#update-procedure}

Quando la copertura verificata cambia:

1. Registrare il comando, l'artefatto o l'ambito sorgente testato, i risultati
   e le limitazioni residue nella suite di conformità del singolo modulo sotto
   `core-tests/`.
2. Aggiornare la riga corrispondente in `core-tests/INVENTORY.md` con tali
   evidenze.
3. Aggiornare la dichiarazione di copertura e le limitazioni API della pagina
   per riflettere il comportamento verificato. Conservare le limitazioni irrisolte
   a meno che le evidenze non le chiudano.
4. Mantenere coerenti il pannello di stato e le tabelle dei sottomoduli con tali
   evidenze.
5. Eseguire il commit della modifica documentale coerente e verificarne i link.

Le evidenze di verifica precedono l'inventario e il riferimento pubblico. La
modifica di una parola chiave di stato richiede l'aggiornamento dei relativi
consumatori e la verifica del riferimento generato; un'etichetta non sostituisce
la validazione.
