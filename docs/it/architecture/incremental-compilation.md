---
sidebar_position: 10
title: "Compilazione incrementale"
description: "Cache di compilazione, confini di invalidazione, controlli paralleli della libreria standard e profilazione."
locale: "it"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "8eb5fcf6603c4d82"
slug: "/it/docs/architecture/incremental-compilation"
---

# Compilazione incrementale {#incremental-compilation}

Verum utilizza diverse cache nelle varie fasi della compilazione. Un modulo analizzato,
uno script compilato e un oggetto nativo hanno input e condizioni di validità
differenti. Un riscontro positivo in una cache non dimostra che il resto della build possa
essere saltato.

## Avvio rapido {#quick-start}

Esegui un modulo puro deterministico la cui impronta digitale del contenuto rimane stabile tra esecuzioni incrementali ripetute di `verum check` / `verum build`:

```verum
/// Deterministic pure function whose module fingerprint stays stable across incremental builds.
fn fnv_step(hash: Int, byte_val: Int) -> Int {
    (hash * 31 + byte_val) % 1_000_000_007
}

fn main() {
    let mut h = 7;
    h = fnv_step(h, 118);
    h = fnv_step(h, 114);
    assert(h > 0);
    print(f"incremental-compilation fingerprint step = {h}");
}
```

## Confini delle cache {#cache-boundaries}

| Cache | Lavoro riutilizzato | Ambito |
|---|---|---|
| Moduli analizzati | Parsing dei sorgenti | Stato del loader dei moduli, con hash dei sorgenti e metadati dei file |
| Analisi incrementale | Impronte digitali delle interfacce insensibili agli span e hash degli elementi | Analisi del compilatore e dell'LSP; le modifiche al solo corpo riutilizzano i controlli dei consumatori memorizzati nella cache e aggiornano gli span delle definizioni senza ripetere il typechecking dei consumatori invariati |
| `CheckCache` persistente della CLI | Verdetti puliti dell'intero progetto di `verum check` e diagnostiche di avviso | `target/.verum-check-cache/v1.bin`, indicizzata tramite impronta digitale BLAKE3 del progetto (disabilitabile con `VERUM_NO_CHECK_CACHE=1`) |
| Archivio della libreria standard e metadati `VRMETA2` | Corpi della libreria compilati e metadati di tipo partizionati `CoreMetadataIndex` | Archivio `.vbca` convalidato più metadati `VRMETA2` partizionati zero-copy decodificati su richiesta per ciascun modulo della stdlib referenziato |
| Bytecode degli script | Compilazione dell'intero script | `verum run` e la chiusura delle dipendenze registrate |
| Oggetti nativi | Lowering LLVM ed emissione degli oggetti | Compilazioni AOT ripetute idonee con gli stessi input |

Questi meccanismi non costituiscono una cache uniforme per singola funzione di VBC, LLVM IR,
file oggetto e certificati di prova. L'infrastruttura di analisi incrementale
non garantisce che ogni comando salti ogni funzione invariata.

## Identità della cache {#cache-identity}

Le cache del bytecode degli script, `CheckCache` persistente e degli oggetti nativi includono il
digest del contenuto dell'eseguibile del compilatore. Un compilatore modificato non può riutilizzare
una voce solo perché la sua versione, la lunghezza del file e il timestamp corrispondono. Un eseguibile
identico copiato in un altro percorso mantiene la stessa identità di contenuto.
Gli eseguibili devono rimanere immutabili durante l'esecuzione.

### `CheckCache` persistente della CLI {#persistent-cli-checkcache}

`verum check` memorizza in modo persistente i verdetti puliti (`0` errori) del controllo del progetto in
`target/.verum-check-cache/v1.bin`. La chiave di cache BLAKE3 copre:

- l'identità del contenuto dell'eseguibile del compilatore,
- l'identità risolta della libreria standard e le sovrascritture d'ambiente (`VERUM_STDLIB_ARCHIVE`, `VERUM_CORE_DIR`, `VERUM_STDLIB_PATH`, `VERUM_FULL_STDLIB`, `VERUM_NO_STDLIB_SCOPE`, `VERUM_VERIFY_MODE`),
- modalità di build, modalità di verifica, tripla/CPU/funzionalità target, flag `cfg` e funzionalità del linguaggio,
- i byte del manifesto `Verum.toml` e
- ogni voce ordinata `(module_path, physical_path, content_blake3)` tra i moduli del progetto e i `cog` di dipendenza su percorso locale.

Le esecuzioni fallite non vengono mai memorizzate nella cache. Le esecuzioni pulite che hanno prodotto avvisi
serializzano tali record `Diagnostic` e li riproducono fedelmente in caso di hit della cache. Gli errori di I/O su disco
degradano silenziosamente e l'impostazione di `VERUM_NO_CHECK_CACHE=1` aggira completamente
la cache.

### Impronte digitali delle interfacce insensibili agli span e metadati `VRMETA2` partizionati {#interface-fingerprinting-and-vrmeta2}

Durante l'analisi incrementale nell'IDE e nel compilatore, le interfacce dei moduli esportate sono
identificate da impronte digitali indipendentemente dagli offset in byte nel sorgente e dai corpi delle funzioni. Quando
una modifica al solo corpo interessa una dipendenza, i consumatori la cui impronta digitale d'interfaccia
osservata rimane invariata riutilizzano i risultati di typechecking memorizzati nella cache mentre gli span
delle definizioni vengono aggiornati sul posto. Modifiche alle firme esportate, alle definizioni di tipi
o alle riesportazioni invalidano l'impronta digitale dell'interfaccia e rieseguono il controllo dei consumatori dipendenti.

I metadati dei tipi della libreria standard vengono distribuiti nel formato binario partizionato `VRMETA2`
aperto tramite `CoreMetadataIndex`. L'apertura di un indice `VRMETA2` incorporato o sidecar
decodifica inizialmente solo la directory compatta dei moduli di primo livello (zero-copy
per il sidecar incorporato di rilascio) e carica i singoli shard dei moduli in modo pigro alla
prima importazione, evitando la deserializzazione completa della stdlib in un controllo a freddo o all'avvio
dell'LSP.

Le chiavi degli script includono anche i byte del sorgente, i flag di compilazione e lo schema del
bytecode. La ricerca verifica i metadati registrati del sorgente e delle dipendenze. Se l'identità
del compilatore non può essere letta, la chiave dello script non può essere creata.

La chiave degli oggetti nativi include i byte del sorgente di input, il digest dell'eseguibile
del compilatore, il digest dell'archivio della libreria standard incorporato selezionato e i metadati
di dichiarazione corrispondenti, nonché la configurazione del target e del lowering — consentendo ai binari
SDK autonomi di riutilizzare gli oggetti AOT memorizzati nella cache senza richiedere un albero dei sorgenti
`core/` adiacente. Un'identità del compilatore non disponibile disabilita il riutilizzo degli oggetti per quella
compilazione. La cache nativa viene aggirata quando la sua chiave non può coprire la
compilazione, inclusi gli override espliciti dei sorgenti della stdlib, le dichiarazioni iniettate,
i moduli di progetto uniti o `cog` esterni, le build prive di un archivio di libreria
incorporato e le modalità che richiedono output LLVM live come LTO o emissione di IR.

L'accettazione della cache non sostituisce gli obblighi di verifica del programma.
Consultare [caching della verifica](/it/docs/architecture/verification-pipeline#5-6-caching)
per il percorso di verifica separato.

## Compilazione della libreria standard {#standard-library-compilation}

Il precompilatore della libreria standard acquisisce un'istantanea dei propri input sorgente prima di controllare
ed emettere un archivio. La sua identità di produttore copre la chiusura delle dipendenze Cargo
locali e gli input di build supportati. I manifesti Cargo, il lockfile,
i sorgenti delle dipendenze locali e la configurazione del compilatore partecipano all'invalidazione.
Ciò non costituisce una dichiarazione di esecuzione ermetica per variabili d'ambiente arbitrarie degli script di build
o strumenti nativi esterni.

I controlli indipendenti sui sorgenti originali utilizzano uno stato di typechecking isolato e un
pool di worker limitato. Tutti i moduli selezionati devono superare i controlli prima che proceda il lowering.
I fallimenti indipendenti vengono raccolti insieme; le diagnostiche finali mantengono l'ordine del sorgente.
Un'esecuzione fallita non pubblica il proprio archivio di staging come risultato riuscito.

Da un checkout dei sorgenti di Verum, il budget di worker può essere selezionato esplicitamente:

```bash
verum stdlib precompile --stdlib-path ./core --out ./target/precompiled-stdlib/runtime.vbca --threads 4
```

`--threads 1` seleziona l'ammissione seriale. Omettendo l'opzione viene utilizzato il valore predefinito di
parallelismo disponibile del compilatore. Il budget di worker controlla i controlli indipendenti sui
sorgenti; non rende parallela ogni fase di generazione di codice o di linking.
Le build automatiche del compilatore accettano lo stesso budget tramite
`VERUM_PRECOMPILE_THREADS`.

L'archivio viene pubblicato con metadati corrispondenti e una ricevuta del produttore. Un
archivio memorizzato nella cache deve corrispondere a tali input; una build riuscita obsoleta non
qualifica un diverso albero dei sorgenti o compilatore. Consultare
[il riferimento della CLI](/it/docs/tooling/cli) per la produzione e l'installazione degli archivi.

## Strumenti di ispezione {#inspection-tools}

```bash
verum build --timings
verum cache path
verum cache list --limit 20
verum cache gc --max-size 256M --dry-run
```

`verum cache` gestisce la cache del bytecode degli script, normalmente in
`~/.verum/script-cache`. Non riporta i tassi di hit per singola funzione del compilatore né
gestisce la cache degli oggetti nativi. Gli oggetti nativi utilizzano la directory
`target/aot-object-cache` del progetto.

Per indagini sul compilatore, `RUST_LOG=verum_compiler::profile=info` espone
gli intervalli registrati delle fasi di compilazione. L'aggiunta di
`verum_compiler::phases::semantic_analysis=debug` identifica i controlli sui sorgenti della libreria
standard e i rispettivi worker. Conservare l'esatto produttore, l'istantanea dei sorgenti,
il target, il numero di worker e l'esito del processo insieme a una misurazione.

## Interpretazione delle prestazioni {#interpreting-performance}

Misurare separatamente le build pulite, le ricompilazioni a cache calda e i passaggi diagnostici
falliti. Un passaggio di ammissione fallito non corrisponde al tempo di una compilazione completa. Una
build non ottimizzata del compilatore è inoltre una misurazione diversa rispetto a un eseguibile
distribuito ottimizzato.

Il numero di worker può migliorare il throughput dove i controlli sono indipendenti, aumentando
al contempo l'uso concorrente della memoria. Confrontare carichi di lavoro completi nelle stesse
condizioni; né un hit della cache né un piccolo caso di prova parallelo dimostra una
accelerazione universale o un determinismo byte-per-byte per ogni build nativa.

## Vedi anche {#see-also}

- [Pipeline di compilazione](/it/docs/architecture/compilation-pipeline)
- [Prestazioni](/it/docs/guides/performance)
- [Moduli e importazioni](/it/docs/language/modules)
