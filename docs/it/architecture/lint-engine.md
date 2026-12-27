---
sidebar_position: 19
title: "Motore di lint"
description: "Come verum lint combina un motore di scansione testuale tollerante agli errori di parsing e un motore di passaggi AST basato su verum_fast_parser con regole dichiarative personalizzate e caching basato su digest per singolo file."
locale: "it"
canonicalId: "architecture/lint-engine"
canonicalSha256: "fee8d297b37b46e9"
slug: "/it/docs/architecture/lint-engine"
---

# Architettura del motore di lint {#lint-engine-architecture}

`verum lint` integra **due motori cooperanti** nello stesso binario,
entrambi invocati da `commands::lint::lint_file`:

1. **Motore di scansione testuale** — veloce, basato su righe, economico. Intercetta
   la classe dei «rust-ismi» (`Box::new`, `Vec`, `String`, …) e qualsiasi regola
   la cui evidenza abbia la forma di un'espressione regolare. Implementato inline nel
   modulo `lint`.
2. **Motore AST** — esegue il parsing del file direttamente nell'AST del compilatore
   (`verum_ast::Module`) tramite `verum_lexer` + `verum_fast_parser`
   (`verum_fast_parser::VerumParser`), quindi attraversa il `Module` risultante
   con il trait di produzione `verum_ast::Visitor`. Utilizzato da
   ogni regola che richiede conoscenza strutturale: predicati di raffinamento,
   liste di attributi, clausole `using [...]`, percorsi `mount` e firme dei
   tipi. Implementato nel modulo `lint_engine`.

   Gli alberi sintattici lossless red-green (`verum_parser` / `verum_syntax`)
   sono riservati esclusivamente a IDE/LSP (`verum_lsp`) e non vengono usati da `verum lint` né
   dalla pipeline del compilatore.

I motori sono ortogonali — le regole di scansione testuale non hanno un AST, le regole AST
non hanno una vista testuale. Ciascuno viene eseguito indipendentemente per ogni file e unisce
le diagnostiche in un'unica lista di segnalazioni filtrata da
`LintConfig::effective_level`.

## Avvio rapido {#quick-start}

Esegui una funzione compatta con raffinamento che supera sia il passaggio rapido di lint sintattico sia il passaggio semantico di lint sui raffinamenti e su CBGR:

```verum
/// Clean code obeying refinement clarity and explicit borrow discipline checked by the lint engine.
type Limit is Int{>= 1 && <= 1000};

fn take_prefix_len(total: Int, cap: Limit) -> Int {
    if total < cap { total } else { cap }
}

fn main() {
    let n = take_prefix_len(250, 100);
    assert_eq(n, 100);
    print(f"lint-engine prefix_len = {n}");
}
```

## Perché due motori {#why-two-engines}

La scansione testuale è efficace per:

- corrispondenza di pattern rispetto a una regex (`\.unwrap\(\)`),
- velocità (nessun parsing — singolo passaggio, basato su righe),
- funzionamento su file che non superano ancora il parsing (stato dell'IDE durante la modifica).

L'AST è efficace per:

- introspezione degli attributi (è presente `@verify`? è presente `@hot`?),
- ispezione della forma dei tipi (`TypeKind::Refined { predicate, .. }`),
- conoscenza dell'*ambito di binding* di un nome (importazioni usate vs inutilizzate,
  rilevamento dello shadowing, risoluzione di `it` nei predicati di raffinamento),
- immunità ai falsi positivi (un `TODO` in un letterale stringa *non* è un
  commento TODO nell'AST).

Un motore unificato che svolgesse entrambi i compiti a piena potenza dovrebbe o ricostruire uno
scanner testuale tollerante al parser (la scelta di clippy — e clippy vive
dentro rustc) oppure perdere la resilienza della scansione testuale. La suddivisione in due motori di Verum
mantiene ciascuno al meglio delle proprie capacità.

## L'interfaccia dei passaggi di lint {#the-lint-pass-interface}

Ogni regola AST è un *passaggio*. Un passaggio è una piccola unità che espone
cinque informazioni su sé stessa più un singolo punto di ingresso che la esegue:

| Elemento        | Ruolo |
|-----------------|------|
| `name`          | Identificatore stabile referenziato dalla configurazione `[lint]`. |
| `description`   | Riepilogo su una riga rivolto all'utente mostrato da `verum lint --explain`. |
| `default_level` | La severità emessa dal passaggio quando l'utente non l'ha sovrascritta. |
| `category`      | Raggruppamento usato dai preset (`naming`, `architecture`, `refinement-policy`, `cbgr-budget`, `capability`, `style`, …). |
| `check(ctx)`    | Esegue il passaggio su un contesto per singolo file e restituisce i risultati grezzi. |

L'insieme dei passaggi è un **registro statico**: il motore include
ogni passaggio disponibile a tempo di compilazione e non esiste alcun caricatore
di plugin. Aggiungere una regola significa accodare una voce al registro
e un descrittore alla tabella delle regole — nessuno script di build e nessuna
macro di registrazione.

I passaggi sono tipicamente privi di stato — lo stato per singola chiamata risiede dentro un
nuovo visitor che il passaggio costruisce all'interno di `check`. Il
visitor è il visitor AST di produzione esportato da `verum_ast`;
il motore di lint non mantiene un attraversatore parallelo. I nuovi passaggi
sovrascrivono soltanto i metodi di visita pertinenti al proprio scopo; ogni
altro nodo si attraversa per impostazione predefinita.

## Il contesto di lint {#the-lint-context}

Ogni passaggio riceve un contesto per singolo file con tre campi:

| Campo    | Ruolo |
|----------|------|
| `file`   | Il percorso sottoposto a verifica, utilizzato per la posizione diagnostica. |
| `source` | Il testo sorgente originale, utilizzato dai passaggi che necessitano di ricerche a livello di byte. |
| `module` | L'AST già analizzato. |

I passaggi vedono sempre il modulo **già analizzato** — I/O sui file e
parsing avvengono una sola volta per file, non una volta per passaggio. Aggiungere nuovi
passaggi è essenzialmente a costo zero.

## Span → (riga, colonna) {#span-line-column}

Gli span di Verum sono intervalli di byte. Le diagnostiche di lint richiedono `(riga,
colonna)` per gli editor, quindi il motore fornisce un helper che attraversa
il sorgente una sola volta per chiamata (lineare rispetto alla dimensione del file). Per la tipica
cardinalità del lint — decine di segnalazioni per file — questo costo è
trascurabile.

## Integrazione dei motori {#engine-integration}

`lint_file` esegue i due motori in sequenza:

1. **Legge** il file una volta sola.
2. **Le regole di scansione testuale** vengono eseguite sul testo grezzo, usando un descrittore
   leggero basato su righe prodotto da un singolo passaggio sul sorgente. Questa
   fase è tollerante agli errori di parsing e si attiva sempre.
3. **I passaggi AST** vengono eseguiti solo se il file supera correttamente il parsing. Il
   modulo analizzato è condiviso con ogni passaggio tramite il contesto di
   lint.
4. **Aggrega** la lista di segnalazioni risultante e la restituisce al
   chiamante.

Se il parsing fallisce, i passaggi AST semplicemente non si attivano — i risultati della
scansione testuale vengono comunque segnalati. Questo conferisce al linter la stessa
robustezza che un IDE si aspetta da un file scritto a metà.

## Risoluzione della severità {#severity-resolution}

Entrambi i motori emettono segnalazioni al livello *predefinito* di ciascuna regola.
Il filtraggio avviene **dopo** la raccolta: per ogni segnalazione grezza, il
livello effettivo viene calcolato percorrendo la pila di precedenza ed
emettendo la segnalazione al livello risolto oppure scartandola
quando la regola è configurata come disattivata.

La pila di precedenza è documentata in
[configurazione di lint → pila di precedenza](/it/docs/reference/lint-configuration#precedence-stack):
`severity_map` → preset → disabled / denied / allowed /
warned → default.

## Lezioni adottate {#lessons-borrowed}

| Fonte | Cosa abbiamo adottato |
|--------|--------------|
| **rustc / clippy** (LateLintPass) | L'idioma «il passaggio attraversa l'AST» e il pattern visitor-default-walks. Ci differenziamo non avendo alcun equivalente MIR — ogni passaggio è AST a singolo stadio. |
| **scalafix** (rilevamento regole) | Modello a registro statico invece di un caricatore di plugin. Aggiungere una regola = accodarla allo slice; nessuno script di build, nessuna macro di registrazione. |
| **biome / oxc** (JS/TS) | Aggregazione dei risultati — i passaggi emettono segnalazioni grezze, il motore filtra per severità a valle. Coerente con il nostro corto-circuito `LintLevel::Off`. |
| **golangci-lint** | Il concetto di *eseguire più linter condividendo lo stato del file*. La nostra suddivisione in due motori riprende questo modello; ciascun passaggio condivide il `Module` analizzato invece di ripetere il parsing per singola regola. |

## Aggiungere una nuova regola {#adding-a-new-rule}

1. Aggiungere una struct con un'implementazione di `LintPass` nel
   modulo `lint_engine`.
2. Aggiungere una voce `LintRule { name, level, description, category }` nella
   costante `LINT_RULES` in `lint.rs` affinché `--list-rules`,
   `--explain` e `--validate-config` la vedano.
3. Aggiungere la struct allo slice `PASSES` in `lint_engine::passes()`.
4. Documentarla sotto [regole di lint → categoria](/it/docs/reference/lint-rules).

Questo è tutto — nessun altro file viene toccato. La CLI, i formattatori JSON / GitHub Actions,
la mappa di severità / i preset / l'infrastruttura di `--validate-config`
si attivano tutti automaticamente.

## Regole AST scritte dall'utente {#user-authored-ast-rules}

I passaggi integrati non sono l'unico modo per aggiungere lint strutturali —
`[[lint.custom]]` accetta un blocco `[lint.custom.ast_match]` che
descrive in modo dichiarativo una forma AST. Il passaggio `CustomAstRulesPass` legge
ciascuna regola utente dalla `LintConfig` caricata ed esegue un piccolo `Visitor`
sul modulo analizzato per ogni file.

Perché un singolo passaggio per *tutte* le regole AST dell'utente invece di un passaggio per
regola:

- I nomi delle regole utente risiedono in `LintConfig`, non nel registro statico
  `PASSES` — vengono scoperti a runtime, non a tempo di compilazione.
- Il matcher di ciascuna regola utente è una di quattro forme fisse — non c'è
  logica fornita dall'utente, solo dati. Pertanto un passaggio + un match su
  `spec.kind` le copre tutte.
- Un solo visitor per file, con tutte le regole integrate, fa sì che l'AST venga attraversato
  esattamente una volta indipendentemente da quante regole utente siano definite.

Le regole AST utente supportano esattamente quattro valori di `kind`, ciascuno
corrispondente a una forma AST ben definita:

| `kind`         | Corrisponde a |
|----------------|-----------------|
| `method_call`  | Espressioni di chiamata a metodo (`receiver.name(args)`). |
| `call`         | Espressioni di chiamata a funzione. |
| `attribute`    | Attributi associati ad elementi a livello di modulo. |
| `unsafe_block` | Blocchi di espressione `unsafe { ... }`. |

Le regole utente sono dati, non codice: il matcher è una delle quattro
forme sopra indicate e il motore effettua il dispatch unicamente sul campo `kind`.
La diagnostica di ciascuna regola utente è etichettata con il `name` configurato
della regola, recepito automaticamente da ogni formattatore a valle.

Le regole utente partecipano gratuitamente a ogni funzionalità a valle:
`[lint.severity]`, sovrascritture per singolo file, attributi `@allow(...)`,
filtraggio `--severity`, `--format sarif|tap|json|github-actions`.

## Cache basata su digest per singolo file {#per-file-digest-cache}

Poiché le diagnostiche di lint sono deterministiche per una data tupla `(source, LintConfig,
verum_cli version)`, il linter memorizza in modo persistente i risultati per singolo file in
`target/lint-cache/<config-hash>/<source-hash>.json` insieme a un `index.json`
di primo livello (implementato in `commands::lint_cache`). Qualsiasi modifica alle
impostazioni `[lint]`, ai preset, alle regole personalizzate o alla versione di `verum_cli`
produce una nuova directory `<config-hash>`; le chiavi per singolo file combinano sia il
percorso del file sia i byte del sorgente, così che le regole sensibili al percorso si invalidino con precisione.

Consultare **[compilazione incrementale](/it/docs/architecture/incremental-compilation)**
per le directory separate delle cache di compilazione e di verifica.

## Contratto sulle prestazioni {#performance-contract}

Il linter è progettato attorno a budget di latenza prevedibili sia per le
esecuzioni interattive su singolo file sia per le scansioni parallele di
repository:

| Scenario | Obiettivo | Profilo di costo |
|----------|-----------|------------------|
| Singolo file (~1.000 righe, tutte le regole abilitate) | `< 5 ms` | Una sola lettura del sorgente, un passaggio sulle righe e un attraversamento AST condiviso tra tutti i passaggi registrati |
| Scansione a freddo di un repository da 100 file (8 thread) | `< 500 ms` | Lavoro per singolo file distribuito sui thread worker senza stato AST mutabile condiviso |
| Scansione a cache calda di un repository da 100 file (8 thread) | `< 50 ms` | Servita da `target/lint-cache/` dopo i controlli dei digest di configurazione e sorgente |
| Scalabilità parallela multi-file (200 file) | accelerazione `>= 1.5x` rispetto al sequenziale | Scalabilità lineare con il numero di file, a protezione contro scansioni quadratiche accidentali |

La CI esegue continuamente test di regressione su questi budget tra carichi di
lavoro su singolo file e multi-file in modo che regressioni `O(n²)` accidentali
falliscano prima del rilascio.

## Vedi anche {#see-also}

- **[Riferimento → Regole di lint](/it/docs/reference/lint-rules)** — ogni regola attualmente verificata dal linter.
- **[Riferimento → Configurazione di lint](/it/docs/reference/lint-configuration)** — lo schema `[lint]`.
- modulo `lint_engine` — il sorgente del motore AST.
- modulo `lint` — motore di scansione testuale + `LintConfig` + preset.
