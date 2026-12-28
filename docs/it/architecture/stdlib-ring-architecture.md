---
sidebar_position: 21
title: "Architettura ad anelli della libreria standard"
description: "L'architettura aciclica delle dipendenze a nove anelli di core/ in Verum, gli anelli coesivi, i profili di runtime e l'archivio precompilato .vbca."
locale: "it"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/it/docs/architecture/stdlib-ring-architecture"
---

# Architettura ad anelli della libreria standard {#standard-library-ring-architecture}

La libreria standard di Verum risiede in un unico albero stratificato — `core/` — governato da una legge delle dipendenze verificata automaticamente in `core/rings.toml` e precompilata in un archivio bytecode incorporato (`runtime.vbca`) con un file laterale di metadati caricato su richiesta (`runtime.core_metadata`).

Ogni modulo in `core/` appartiene a uno di **nove anelli ordinati**, dal vocabolario primitivo del linguaggio nell'Anello `0` fino ai client di integrazione con servizi remoti nell'Anello `5.5`. La legge fondamentale è semplice:

> **Un modulo nell'anello `N` può dipendere solo da anelli `< N`, oppure in modo aciclico all'interno dell'anello `N`. Gli archi verso l'alto non esistono mai e i cicli intra-anello sono vietati al di fuori degli anelli coesivi esplicitamente dichiarati.**

```verum
// I mount selettivi espliciti mantengono oneste le dipendenze negli anelli bassi:
// montare il sottomodulo che definisce il tipo punta all'Anello 0 anziché all'ombrello dell'Anello 2.
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## Avvio rapido {#quick-start}

Combina le primitive dell'Anello 0 (`core.base`, `core.collections.list`,
`core.text.text`) dall'archivio precompilato `core/` in un unico script
eseguibile (l'Anello 1 ospita il livello `platform` — `sys`, `mem`, `target`,
`sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` — mentre
l'Anello 2 fornisce gli ombrelli `core.collections` e `core.text`):

```verum
/// L'Anello 0 (`core.base`, `core.collections.list`, `core.text.text`) all'opera insieme in un unico script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. Perché una singola libreria stratificata `core/` {#single-layered-core}

### Modello mentale {#mental-model}

Invece di suddividere la libreria standard in crate separati `core`, `alloc` e `std` — dove protocolli e adattatori identici devono essere duplicati attraverso i confini dei crate — Verum organizza l'intera libreria come **un unico cog `core/` unificato** compilato in `runtime.vbca`. I sottoinsiemi di capacità specifici per il target vengono selezionati a tempo di compilazione tramite profili `@cfg(runtime = ...)` anziché cambiando crate di libreria.

### Profili di runtime (`@cfg(runtime = ...)`) {#runtime-profiles-cfg-runtime}

| Profilo | Selettore `@cfg` | Configurazione di runtime (`core.runtime`) | Capacità e caso d'uso target |
|---|---|---|---|
| Full | `@cfg(runtime = "full")` | `FullRuntime` | Esecutore asincrono work-stealing, allocatore heap CBGR, thread OS, driver I/O nativo (`io_uring` / `kqueue` / `IOCP`) |
| Single-thread | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | Event loop asincrono a singolo thread per WASM e ambienti vincolati |
| No-async | `@cfg(runtime = "no_async")` | `SyncRuntime` | I/O sincrono bloccante e thread senza scheduler asincrono |
| No-heap | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | Allocatori su stack, arena e a pool fisso (`core.runtime.stack_alloc`) senza heap dinamico |
| Embedded | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | Intrinsics minimi del core, buffer circolari statici e gestore di panic bare-metal per microcontrollori |
| No-runtime | `@cfg(runtime = "none")` (anche modalità `no_runtime`) | `core.sys.no_runtime` | Stub sincroni (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) con bootstrap di runtime nullo |

Durante la precompilazione predefinita dell'archivio, `crates/verum_compiler/src/module_utils.rs` esclude i sottomoduli di file vincolati a runtime ridotti (`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — nello specifico `core/sys/embedded.vr` e `core/sys/no_runtime.vr`) affinché gli stub dei runtime ridotti non entrino mai in collisione con i tipi del runtime completo in `runtime.vbca`. I gate basati su sistema operativo e architettura target (`@cfg(target_os = ...)`, `@cfg(target_arch = ...)`) rimangono nel grafo dei moduli in modo che la compilazione cross-target veda sempre ogni dichiarazione di piattaforma.

### Disciplina del preludio curato {#curated-prelude-discipline}

`core/mod.vr` impone una legge di inclusione rigorosa per `core.prelude`: **un nome entra nel preludio solo se la grammatica del linguaggio, il type checker o `@derive` richiedono che sia visibile ovunque**.

- Il preludio riesporta esplicitamente sottomoduli curati di `base` (`maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, i protocolli fondamentali di `iterator` e i costruttori di intervalli, `panic`, `memory`, `cell`, `primitives`, `coercion`), `Text`, i formattatori di debug destinati al compilatore (`text.format.{format_debug, format_debug_text}`) e `List`, `Map`, `Set` montati direttamente dai rispettivi sottomoduli definitori dell'Anello `0` (`collections.{list,map,set}`).
- Le utilità di dominio, le primitive di sincronizzazione, le funzioni matematiche e i servizi standard del sistema di contesti (`Database`, `Logger`, `Clock`, `FileSystem`) non vengono mai esportati implicitamente nell'ambiente — il codice li monta in modo esplicito, rispettando il principio delle dipendenze esplicite di Verum.

---

## 2. La legge delle dipendenze a nove anelli (`core/rings.toml`) {#nine-ring-dependency-law}

La stratificazione di `core/` è dichiarata come dato in `core/rings.toml`. Gli anelli usano indici numerici — inclusi indici frazionari (`0.5`, `1.5`, `5.5`) — poiché la legge delle dipendenze confronta esclusivamente l'ordine numerico (`ring(src) < ring(dst)`). L'inserimento di un confine semantico intermedio richiede una sola sezione TOML senza rinumerare gli anelli esistenti.

```mermaid
flowchart BT
    R0["Anello 0 · primitive (coesivo)<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Anello 0.5 · contract<br/>context.random, base.serde"]
    R1["Anello 1 · platform (coesivo)<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Anello 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Anello 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Anello 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Anello 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Anello 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Anello 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### Elenco completo degli anelli {#complete-ring-roster}

Ogni modulo della libreria standard e ogni override di sottomodulo dichiarati in `core/rings.toml`:

| Anello | Nome | Coesivo | Moduli dichiarati (`core/rings.toml`) | Ruolo architetturale |
|---|---|---|---|---|
| `0` | `primitive` | Sì (`inherited_budget = 40`) | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | Vocabolario del linguaggio nominato dalla grammatica, dal type checker, da `@derive` e dal preludio |
| `0.5` | `contract` | No | `context.random`, `base.serde` | Contratti puri di protocolli e `context` che dipendono solo dall'Anello `0`, senza implementazione di piattaforma o I/O |
| `1` | `platform` | Sì | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | Confine con hardware, metadati del target, primitive SIMD, syscall, allocatore CBGR, ordinamento della memoria, ambiente di processo e valori di indirizzo |
| `1.5` | `byte-primitive` | No | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | Calcolo puro su byte: digest, MAC con chiave, entropia, operazioni a tempo costante, curve ellittiche, KDF, cifrari e AEAD |
| `2` | `data` | No | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | Contenitori, formattazione, serializzazione, matematica algebrica, helper SIMD a livello di byte, parsing di URL, helper per interrupt, I/O sincrono, clock wall/monotonici, lock e algoritmi su valori |
| `3` | `runtime` | No | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | Servizi di esecuzione: esecutori asincroni, task, canali, supervisione strutturata, scope di `context` per DI, monitoraggio dei segnali, osservabilità e matematica supportata dal runtime |
| `4` | `language-services` | No | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | Metaprogrammazione a tempo di compilazione, manifest e firma dei pacchetti, ponti verso il kernel di prova, API di verifica, scripting incorporato e diagnostica |
| `5` | `domain` | No | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | Sottosistemi applicativi completi: client SQLite/Postgres/MySQL, rete HTTP/TLS/QUIC, sicurezza X.509/policy, TUI, DSL per CLI/shell, adattatori |
| `5.5` | `integration-client` | No | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | Client di integrazione che effettuano chiamate di rete e si collocano strettamente sopra `net` (Anello `5`) |

:::tip{title="Il posizionamento segue la garanzia, non l'argomento"}
I nomi delle directory riflettono gli argomenti rivolti all'utente, mentre il posizionamento negli anelli riflette le **garanzie di dipendenza**. Ad esempio, `security.cipher`, `security.aead`, `security.ecc` e `security.kdf.{hkdf,pbkdf2}` risiedono sotto `core/security/` perché sono algoritmi crittografici, ma si trovano nell'Anello `1.5` in modo che TLS e QUIC in `net` (Anello `5`) possano cifrare pacchetti senza creare un ciclo `net <-> security`. Al contrario, `security.x509.crl_client` e `ocsp_client` eseguono round-trip HTTP e risiedono nell'Anello `5.5` sopra `net`, mentre il parsing offline dei certificati rimane nell'Anello `5`.
:::

---

## 3. Anelli coesivi, `inherited_budget` ed eccezioni dichiarate {#cohesive-rings-and-enforcement}

### Applicazione meccanica in CI {#mechanical-enforcement-in-ci}

`scripts/ci/check_core_rings.py` (invocato tramite `make check-rings`) analizza ogni istruzione `mount` in `core/**/*.vr` e impone quattro invarianti:

```bash
# Applica la legge degli anelli (uscita diversa da zero per qualsiasi modulo non collocato, arco verso l'alto, ciclo o violazione del budget)
python3 scripts/ci/check_core_rings.py

# Stampa il censimento completo delle dipendenze inter-modulo
python3 scripts/ci/check_core_rings.py --census
```

1. **Completezza**: ogni file `.vr` sotto `core/` deve risolversi in un anello tramite il prefisso dichiarato più lungo in `core/rings.toml`. L'aggiunta di un nuovo modulo di primo livello senza assegnarne l'anello fa fallire il controllo.
2. **Divieto di archi verso l'alto**: qualsiasi `mount` dall'anello `rs` all'anello `rd` con `rd > rs` fallisce, salvo che sia elencato esplicitamente sotto `[exceptions]`.
3. **Aciclicità intra-anello**: gli archi tra due moduli diversi nello *stesso* anello (`text -> collections`, `io -> time`) costituiscono una struttura laterale lecita, ma qualsiasi ciclo tra due unità collocate separatamente in un anello non coesivo fa fallire il controllo.
4. **Visibilità completa dei mount**:
   - **I mount alla radice (`mount core.*;` / `mount core.{...};`)** vengono espansi esattamente nei sottomoduli definitori riesportati da `core/mod.vr`, impedendo che una riesportazione alla radice introduca di nascosto un arco verso l'alto in centinaia di file.
   - **I mount relativi `super.`** vengono risolti rispetto al filesystem in modo che le risalite tra moduli (come `mount super.super.mem.allocator.{...};`) siano verificate in modo identico ai mount assoluti.
   - **La corrispondenza dei percorsi sensibile alle maiuscole** garantisce che macOS e Linux calcolino archi di modulo identici quando il nome di un simbolo differisce solo per maiuscole/minuscole dal nome di un file (ad es., `collections.List` rispetto a `collections/list.vr`).

### Perché l'Anello `0` e l'Anello `1` sono coesivi {#why-ring-0-and-ring-1-are-cohesive}

Un anello imposta `cohesive = true` solo quando i suoi membri dipendono reciprocamente per necessità matematica o sistemistica, al punto che spezzare il ciclo imporrebbe una duplicazione artificiale del codice:

- **Anello `0` (`primitive`)**: `Maybe.ok_or` converte in `Result` mentre `Result.ok` riconverte in `Maybe`; `base` e `intrinsics` dipendono reciprocamente l'uno dall'altro; `base` utilizza `List`, `Map`, `Set` e `Text` nelle firme fondamentali mentre `collections.list` si appoggia a `base.{coercion,memory,ordering}`.
- **Anello `1` (`platform`)**: le operazioni atomiche bloccanti in `sync.atomic` invocano le syscall futex del sistema operativo in `sys.{linux,darwin,windows}.thread`, mentre `sys.windows.winsock2` richiede `AtomicInt` per proteggere l'inizializzazione di Winsock; `intrinsics.lowlevel` legge `sys.linux.auxv` per rilevare le capacità della CPU mentre `sys` si costruisce sugli intrinsics di basso livello; `mem` invoca direttamente le syscall di memoria virtuale in `sys`.

Il controllo dei cicli salta *esclusivamente* gli anelli contrassegnati in modo esplicito con `cohesive = true`. Ogni altro anello (`0.5`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) impone un ordinamento DAG rigoroso tra le sue unità collocate.

### Risoluzione per prefisso più lungo e override ristretti per sottomoduli {#longest-prefix-resolution-narrow-submodule-overrides}

L'anello di un file viene risolto tramite il **prefisso dichiarato più lungo** in `core/rings.toml`. Ciò consente a una singola directory rivolta all'utente di estendersi in modo pulito su più anelli:

- **Override ribassati**: `collections.{list,map,set,slice}` e `text.{text,char,binary64}` scendono all'Anello `0` mentre contenitori specializzati (`deque`, `btree`, `bloom`), espressioni regolari e formattazione rimangono nell'Anello `2`; `sync.atomic` e `net.addr` scendono all'Anello `1` mentre i mutex restano nell'Anello `2` e la risoluzione DNS (`net.resolve`) resta nell'Anello `5`; `net.url` scende all'Anello `2`.
- **Override innalzati**: `base.serde` sale all'Anello `0.5` (protocolli di serializzazione non usati dall'Anello `0`), `base.env` sale all'Anello `1` (interrogazioni sull'ambiente OS), `simd.bytes`, `sys.interrupt` e gli algoritmi sui valori (`base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) salgono all'Anello `2`, e `sys.signal` sale all'Anello `3` accanto a `signal`.

Poiché la risoluzione per prefisso vede i moduli ombrello nel loro stesso anello, i file dell'Anello `0` devono importare i sottomoduli definitori (`mount core.collections.list.List;`) anziché l'ombrello dell'Anello `2` (`mount core.collections.List;`), che introdurrebbe una dipendenza verso l'alto.

### Il meccanismo a cricchetto `inherited_budget` dell'Anello `0` {#the-ring-0-inheritedbudget-ratchet}

L'ereditarietà per prefisso più lungo fa sì che un nuovo file creato dentro `core/base/` o `core/intrinsics/` entri silenziosamente nell'Anello `0`, a meno che non riceva un override esplicito. Per prevenire il rigonfiamento delle fondamenta senza richiedere voci ripetitive per ogni file primitivo, `[ring.0]` dichiara:

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py` conta ogni modulo che ricade nell'Anello `0` unicamente per ereditarietà da un prefisso padre (escludendo le voci elencate esplicitamente in `ring.0.modules`). Il conteggio può diminuire liberamente (e il verificatore suggerisce di abbassare il budget per consolidare le riduzioni); superare `inherited_budget` fa fallire la CI e richiede di collocare il nuovo file nel suo vero anello oppure di giustificare un aumento del budget in `core/rings.toml`.

### Eccezioni dichiarate (`[exceptions]`) {#declared-exceptions-exceptions}

Quando spostare un arco in una qualsiasi delle due direzioni degraderebbe l'architettura, `core/rings.toml` consente una voce strettamente delimitata sotto `[exceptions]`. Ogni eccezione viene **stampata in evidenza a ogni esecuzione del verificatore** (mai nascosta) e deve documentare sia perché le alternative sono peggiori sia quale modifica architetturale la eliminerà:

| Eccezione dichiarata | Motivazione | Percorso di rimozione |
|---|---|---|
| `base.memory -> mem` | I controlli sui riferimenti CBGR nell'Anello `0` necessitano di `AllocationHeader`, `HEADER_SIZE` e `cbgr_alloc`/`cbgr_dealloc`, mentre `mem` dipende dalle syscall OS `mmap` nell'Anello `1`. | Separare `mem/header.vr` privo di syscall nell'Anello `0` e associare l'allocazione direttamente tramite intrinsics CBGR (oppure separare la validazione pura dei riferimenti dagli helper di allocazione). |
| `random.deterministic -> math.constants` | Il campionamento normale Box-Muller nell'Anello `1.5` richiede `PI`; innalzare `random.deterministic` rompe `math.{tensor,simple}` dell'Anello `2`, mentre abbassare `math.constants` allarga l'Anello `1` per un solo consumatore. | Estrarre i campionatori trascendenti o fornire una costante autonoma se l'Anello `1.5` verrà mai ristretto ai soli PRNG uniformi. |
| `random.deterministic -> math.elementary` | Le distribuzioni trascendenti (`normal_01`, `exponential`, `gamma`) richiedono le funzioni scalari `sqrt`, `log`, `cos`, `sin`, `exp`, `abs` e `floor`. | Abbinato a `math.constants` sopra. |

---

## 4. Archivio precompilato (`.vbca` v1.2) e metadati (`VRMETA2` v51) {#precompiled-archive-and-metadata}

Compilare tutti i 53 moduli di primo livello di `core/` dai sorgenti a ogni `verum check` o `verum build` introdurrebbe una latenza di avvio a freddo proibitiva. Verum precompila invece `core/` una sola volta al momento della build della toolchain tramite il binario autonomo `verum_stdlib_precompiler` (`crates/verum_stdlib_precompiler/src/main.rs`) e incorpora gli output verificati direttamente nel binario del compilatore.

### Pipeline di build e politica rigorosa di pubblicazione {#build-pipeline-strict-publication-policy}

`verum_stdlib_precompiler` non trasporta deliberatamente alcun archivio incorporato (spezzando il circolo vizioso del bootstrap). Eseguito su uno stack di worker OS ordinario sotto `verum_common::memory_budget::BudgetedAllocator`, `precompile_stdlib` (`crates/verum_compiler/src/precompile.rs`) esegue cinque fasi atomiche:

1. **Snapshot dei sorgenti e verifica della richiesta**: crea uno snapshot di `core/` in una directory di staging isolata affinché modifiche concorrenti nel workspace non possano corrompere la precompilazione.
2. **Compilazione VBC di bootstrap**: esegue `CompilationPipeline::compile_core` su tutti i 53 moduli di primo livello (più il `prelude` inline), usando una cache persistente opzionale `.vbcm` per modulo indicizzata per digest del compilatore, target, modalità di validazione e AST del modulo. Qualsiasi errore di compilazione interrompe la pubblicazione (`!result.errors.is_empty()` fa fallire la precompilazione).
3. **Rilettura dell'archivio e generazione dei file laterali**: rilegge e valida il file `runtime.vbca` nello staging, quindi emette `runtime.core_metadata` (`VRMETA2\0` v51) e `runtime.symbol_graph` (indice pre-scansionato di funzioni e simboli per ricerche rapide e lazy nell'archivio).
4. **Firma della ricevuta e pubblicazione atomica**: registra un digest di contenuto BLAKE3 nella ricevuta di precompilazione, rinomina atomicamente in posizione tutti gli output nello staging e verifica l'archivio pubblicato rispetto alla ricevuta.
5. **Incorporamento nel compilatore**: `crates/verum_compiler/build.rs` incorpora `runtime.vbca`, `runtime.core_metadata` e `runtime.symbol_graph` nel segmento dati di sola lettura (`.rodata`) dell'eseguibile `verum`.

### Layout binario: `runtime.vbca` (VBCA v1.2) e `runtime.core_metadata` (`VRMETA2\0` v51) {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — Archivio VBC v1.2 (crates/verum_vbc/src/archive.rs)      │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (32 byte)                                                        │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ FRAME DI MODULO E PAGINE CONDIVISE COMPATTE (ArchiveFlags::SHARED_BASE) │
│   FRAME    (tag 0): VbcModule base indipendente compresso con zstd      │
│   PAGE     (tag 1): anchor_id + tabella righe + patch zstd + BLAKE3(32B)│
│                     (VBCA 1.2 aggiunge predittore delta reversibile 8B) │
│   FOLLOWER (tag 2): indice pagina proprietaria a 4 byte (non ricorsivo) │
├─────────────────────────────────────────────────────────────────────────┤
│ INDICE (a index_offset)                                                 │
│   Per modulo: name, data_offset, data_size, content_hash, dep indices   │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (64 byte, zero-copy in .rodata)                                  │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (leggibile in O(1) senza decodifica)           │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ DIRECTORY COMPATTA (MetadataDirectory zstd, decodificata < 2 ms)        │
│   Shard TOC (offset, lunghezze, digest BLAKE3) + indici tipi/prot./fn   │
│   + marcatori di coercizione + costr. varianti + const pub. + context   │
├─────────────────────────────────────────────────────────────────────────┤
│ SHARD PER MODULO (frame zstd contigui ModuleMetadataShard)              │
│   Verificati con BLAKE3, decompressi con limite, cache lock-free        │
│   (OnceLock)                                                            │
└─────────────────────────────────────────────────────────────────────────┘
```

Proprietà chiave di efficienza di entrambi i formati:

- **Pagine condivise VBCA v1.2 (`crates/verum_vbc/src/archive/compact.rs`)**: più moduli serializzati della stdlib condividono ampi tratti di pool di costanti, descrittori di tipo e tabelle correlate `(FunctionId, StringId)`. Un frame `PAGE` prende in prestito intervalli di byte invariati da un singolo ancoraggio `FRAME` normale (i riferimenti non sono mai ricorsivi), verifica l'integrità con un'impronta di pagina BLAKE3 finale da 32 byte e applica un predittore delta reversibile con passo da 8 byte sulle lunghe sequenze di letterali correlati senza dover analizzare le tabelle VBC. Una `PageCache` thread-safe per archivio memorizza basi e pagine decodificate in modo che l'attraversamento dell'archivio non decomprima mai due volte la stessa pagina.
- **Schema `VRMETA2\0` v51 caricato su richiesta (`crates/verum_types/src/core_metadata_index.rs`, `crates/verum_compiler/src/embedded_stdlib_metadata.rs`)**: all'avvio apre il file laterale incorporato in modalità zero-copy da `.rodata`, legge il `content_hash` a 32 byte in tempo costante e decodifica **soltanto** `MetadataDirectory` (budget inferiore a 2 ms, zero shard di modulo materializzati). Il type checking decodifica i singoli frame `ModuleMetadataShard` su richiesta — verificando il digest BLAKE3 di ogni shard e limitando l'output zstd (tetto di 32 MiB per shard, tetto di 16 MiB per directory) — eliminando il parsing ridondante di `core/` a ogni invocazione del compilatore.

---

## 5. Confini dei sottoalberi di piattaforma e runtime {#platform-and-runtime-boundaries}

Le interfacce OS specifiche della piattaforma, gli intrinsics `@llvm_only` specifici dell'architettura e gli stub dei runtime ridotti sono isolati dietro gate di modulo `@cfg` espliciti, in modo che gli anelli superiori portabili non facciano mai trapelare dipendenze specifiche del sistema operativo:

| Sottoalbero | Gate `@cfg` | Responsabilità del confine |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Osservazione asincrona dei segnali di proprietà del processo supportata da `core.sys.{linux,darwin}.signal_watch` |
| `core.sys.linux` | `@cfg(target_os = "linux")` | ABI del kernel diretta `syscall` / `svc #0`, `io_uring`, `epoll`, `inotify`, `auxv`, futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | ABI supportata `libSystem.B.dylib`, `kqueue`, `errno` di Darwin, threading Mach / `ulock` |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2, IOCP, primitive di sincronizzazione di Windows |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | Allocatore su stack bare-metal, buffer circolare statico, gestore di panic abort/halt |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` e `@cfg(runtime = "embedded")` | Stub sincroni a zero runtime (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512, CPUID, MSR, I/O su porte, registri privilegiati (`@llvm_only`) |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE, registri di sistema, barriere di memoria, operazioni sulla cache (`@llvm_only`) |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Modalità terminale raw POSIX `termios` (`[Byte; 72]` Darwin LP64 / `[Byte; 36]` Linux `TCGETS`) |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Modalità input/output della Windows Console API e attese sugli handle |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | Code di task condivise work-stealing / locali per esecutori asincroni |

Facciate portabili siedono direttamente sopra questi sottoalberi vincolati affinché i chiamanti selezionino le capacità hardware o OS attraverso un'unica API uniforme:

```verum
// Pattern usato in core/intrinsics/lowlevel/mod.vr e core/term/raw/mod.vr:
// i sottoalberi di piattaforma sono vincolati con @cfg, mentre i punti di ingresso portabili eseguono il dispatch in modo pulito.
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

Si noti che `core.runtime.stack_alloc` (allocatori su stack, arena e a pool fisso) è deliberatamente **non** vincolato con `@cfg`: i suoi allocatori a buffer fisso hanno zero dipendenze dal sistema operativo e restano egualmente utilizzabili negli scope a latenza deterministica sotto il profilo di runtime `full`, oltre che sui target `no_heap` ed `embedded`.

---

## Vedi anche {#see-also}

- [Panoramica della libreria standard](/it/docs/stdlib/overview) — elenco dei moduli rivolti all'utente, foglio riassuntivo dei tipi semantici e convenzioni di denominazione.
- [Convenzione sullo stato dei moduli Stdlib](/it/docs/stdlib/status-convention) — etichette di conformità (`complete`, `stable`, `partial`, `regression-only`, `undocumented`, `unverified`) e regole per le evidenze di audit.
- [Contratti per intrinsics, copia di valori e ABI](/it/docs/architecture/intrinsic-and-abi-contracts) — dispatch degli intrinsics VBC (bytecode Verum), riferimenti restituiti, copia di valori, buffer di byte FFI e lowering per target triple.
- [Architettura senza libc](/it/docs/architecture/no-libc-architecture) — confini rigorosi di piattaforma per il codice AOT generato e ispezione degli artefatti.
- [Bytecode VBC](/it/docs/architecture/vbc-bytecode) — famiglie di opcode VBC e codifica delle istruzioni.
- [Sistema dei moduli](/it/docs/architecture/module-system) — risoluzione di `mount`, modificatori di visibilità e struttura dei cog.
