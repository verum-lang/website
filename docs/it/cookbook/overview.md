---
sidebar_position: 1
title: Ricettario
description: Ricette orientate ai task — codice reale per attività comuni in Verum.
slug: "/it/docs/cookbook"
locale: "it"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# Ricettario {#cookbook}

Ricette brevi e mirate per ciò che fai davvero ogni giorno. Ogni ricetta
è autoconclusiva — copiala nel tuo progetto come punto di partenza.

Cerchi percorsi guidati più lunghi? Vedi **[Tutorial](/it/docs/tutorials)**.

## Avvio rapido {#quick-start}

Ogni ricetta del ricettario è autoconclusiva ed eseguibile con `verum run`:

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## Acquisire dati in ingresso {#getting-data-in}

- **[Leggere un file, riga per riga](/it/docs/cookbook/file-io)** — `BufReader`,
  varianti asincrone, scrittura sicura.
- **[Analizzare e validare JSON](/it/docs/cookbook/json)** — parsing rigoroso a
  runtime in `JsonValue`, decodifica esplicita di record tipizzati, gestione
  degli errori e JSON Lines.
- **[Validare ai confini](/it/docs/cookbook/validation)** — tipi di
  raffinamento ai margini del sistema; risposte di errore tipizzate.
- **[Espressioni regolari](/it/docs/cookbook/regex)** — compilazione di pattern
  con `Regex.new`, estrazione di match e catture, sostituzione e suddivisione.

## Comunicare con l'esterno {#talking-to-the-world}

- **[Client HTTP](/it/docs/cookbook/http-client)** — risposte tipizzate,
  tentativi ripetuti, configurazione TLS.
- **[Server HTTP](/it/docs/cookbook/http-server)** — server tipizzato minimale
  con routing, dependency injection basata su contesti e mock per i test.
- **[Socket TCP](/it/docs/cookbook/tcp)** — server echo, framing, gestione
  della semichiusura.
- **[Risoluzioni DNS](/it/docs/cookbook/dns)** — record A/AAAA, SRV, MX,
  timeout.
- **[Client QUIC](/it/docs/cookbook/quic-client)** — annuncio client QUIC
  e parametri di trasporto.
- **[Server QUIC](/it/docs/cookbook/quic-server)** — parametri di trasporto
  del server QUIC e API del listener.
- **[Client HTTP/3](/it/docs/cookbook/h3-client)** — impostazioni `H3Client`,
  richieste e risposte su QUIC.
- **[Server HTTP/3](/it/docs/cookbook/h3-server)** — endpoint UDP con callback
  o gestore HTTP/3 asincrono.

## Esecuzione del codice {#running-code}

- **[Basi dell'asincronia](/it/docs/cookbook/async-basics)** — `spawn`,
  `.await`, `select`, cancellazione.
- **[Canali](/it/docs/cookbook/channels)** — MPSC, broadcast, one-shot con
  contropressione.
- **[Generatori](/it/docs/cookbook/generators)** — iteratori sincroni `fn*` e
  asincroni `async fn*`.
- **[Concorrenza strutturata con `nursery`](/it/docs/cookbook/nursery)** —
  fetch parallelo, parallelismo limitato, semantica di cancellazione.
- **[Resilienza](/it/docs/cookbook/resilience)** — tentativi ripetuti, circuit
  breaker, politiche di supervisione.
- **[Scheduler](/it/docs/cookbook/scheduler)** — cicli `TimerInterval` e
  `Interval`, timer con jitter, pianificazioni `CronExpr` e heap di scadenze.

## Collezioni e stato {#collections-state}

- **[Idiomi per le collezioni](/it/docs/cookbook/collections)** —
  raggruppamento, conteggio, ordinamento, pattern `Map.entry`.
- **[Mutabilità interna](/it/docs/cookbook/interior-mutability)** — albero
  decisionale `Cell` / `RefCell` / `OnceCell` / `LazyCell`.
- **[Condividere stato tra task](/it/docs/cookbook/shared-state)** —
  `Shared<T>`, atomici, `Mutex<T>`, `RwLock<T>` e attori basati su canali.
- **[Proprietà condivisa](/it/docs/cookbook/shared-ownership)** — semantica
  di `Shared<T>`, interruzione dei cicli con `Weak<T>`.

## Tipi che dimostrano proprietà {#types-that-prove-things}

- **[Pattern di raffinamento](/it/docs/cookbook/refinements)** — positivo /
  non nullo / nell'intervallo, collezioni indicizzate per lunghezza, testo
  validato tramite pattern, raffinamenti tra più parametri.
- **[Array sicuri per forma](/it/docs/cookbook/shape-safe)** —
  `StaticVector` / `StaticMatrix` con controlli dimensionali a compile-time e
  `DynTensor<T>` con forma a runtime.
- **[Dimostrazioni `calc`](/it/docs/cookbook/calc-proofs)** — ragionamento
  equazionale all'interno del corpo di una funzione.
- **[Aggiungere `@verify(formal)`](/it/docs/cookbook/adding-verification)** —
  promuovere controlli a runtime in invarianti dimostrati tramite SMT.
- **[Predicati adatti alla reflection](/it/docs/cookbook/logic-functions)** —
  scrivere funzioni pure che il verificatore espande automaticamente.
- **[Debug dei fallimenti SMT](/it/docs/cookbook/smt-debug)** — diagnostica
  con controesempi, timeout, escalation delle strategie.
- **[Ragionamento OWL 2](/it/docs/cookbook/owl2-reasoning)** —
  classificazione di ontologie, verifiche di coerenza, `count_o` e round-trip
  con Functional-Style Syntax.

## Memoria {#memory}

- **[Riferimenti in pratica](/it/docs/cookbook/references)** — quando usare
  `&T` vs `&checked T` vs `&unsafe T`.
- **[Arene](/it/docs/cookbook/arenas)** — `GenerationalArena`, snapshot e
  reset in blocco, `MemStackAllocator` e contesti di allocazione con ambito.

## Metaprogrammazione {#metaprogramming}

- **[Scrivere un `@derive(...)`](/it/docs/cookbook/write-a-derive)** —
  guida completa a `@derive(DisplayAll)` e `@derive(Getters)`.

## Sistemi {#systems}

- **[Strumento CLI](/it/docs/cookbook/cli-tool)** — app `core.cli` e
  sottocomandi, file di configurazione TOML, catene di errori, codici di
  uscita e spinner.
- **[TUI con il ciclo Elm](/it/docs/cookbook/tui)** — framework per terminale
  a 7 livelli, scene, gestione degli eventi.
- **[FFI](/it/docs/cookbook/ffi)** — invocare librerie C, contratti ai
  confini, trasferimento di proprietà.
- **[Scripting di shell](/it/docs/cookbook/shell-scripting)** — escaping
  type-safe, concorrenza strutturata, DSL tipizzati per comandi.

## Test e linting {#testing-linting}

- **[Ricette per i test](/it/docs/cookbook/testing-recipes)** — test
  `@property`, `@test_case`, contesti simulati, `catch_unwind` e baseline di
  benchmark.
- **[Ricette per il linter](/it/docs/cookbook/linter-recipes)** — baseline,
  hook pre-commit, gate solo per le PR e regole AST personalizzate.

## Vedi anche {#see-also}

- **[Tutorial](/it/docs/tutorials)** — realizzazioni complete end-to-end per
  uno shortener di URL, combinatori di parser, una struttura dati verificata,
  una pipeline ETL e un classificatore MNIST.
- **[Guide](/it/docs/guides/best-practices)** — FAQ, prestazioni, sicurezza,
  risoluzione dei problemi.
