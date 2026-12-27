---
sidebar_position: 14
title: Cache incrementale di verifica
description: "Documentazione di Verum: Cache incrementale di verifica."
locale: "it"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/it/docs/tooling/incremental-cache"
---

# `verum cache-closure` — Cache incrementale di verifica per teorema {#verum-cache-closure-per-theorem-incremental-verification-cache}

Per corpora con centinaia di teoremi (un tipico corpus di ricerca varia
da 30 a oltre 1000 teoremi), una riverifica completa a ogni salvataggio è
inaccettabile. La **cache incrementale closure-hash** di Verum memorizza su disco
record `(fingerprint → verdict)` per singolo teorema; quando un'esecuzione di
verifica rileva una corrispondenza dell'impronta per un verdetto `Ok`, salta
del tutto il ricontrollo del kernel / SMT.

## Avvio rapido {#quick-start}

Calcola una costante di impronta deterministica a tempo di compilazione tramite
`@const fn` e verifica che i risultati siano identici a runtime:

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## Modello mentale {#mental-model}

Ogni teorema possiede un'impronta tipizzata (**closure fingerprint**):

```text
ClosureFingerprint = blake3(
    kernel_version       // fissata per ogni release del kernel Verum
    +  signature         // payload della firma del teorema
    +  body              // payload del corpo della prova
    +  citations         // citazioni @framework ordinate e deduplicate
)
```

L'impronta cambia quando:

- Cambia la firma del teorema (rinomina, aggiunta di una clausola `requires`,
  modifica del tipo di ritorno).
- Cambia il corpo della prova (aggiunta di una tattica, sostituzione di un target `apply`).
- Cambia l'insieme transitivo delle citazioni `@framework(name, "citation")` (ordinamento
  e deduplicazione vengono applicati prima dell'hashing — l'ordine è irrilevante).
- **Cambia la versione del kernel.** Qualsiasi modifica alle regole del kernel aggiorna
  la versione fissata del kernel, invalidando TUTTE le cache
  incondizionatamente — il confine di fiducia si è spostato.

La ricerca nella cache restituisce una **decisione** tipizzata:

| Decisione | Significato |
|---|---|
| `Skip` | L'impronta corrisponde e il verdetto in cache era Ok — salta del tutto il ricontrollo del kernel. |
| `Recheck (no_cache_entry)` | Prima volta che questo teorema viene incontrato. |
| `Recheck (fingerprint_mismatch)` | Il teorema è cambiato da quando la cache è stata scritta. |
| `Recheck (kernel_version_changed)` | Variazione della versione del kernel — l'intera cache è invalidata. |
| `Recheck (previous_verdict_failed)` | Il verdetto in cache era un fallimento; deve essere riconfermato (il kernel potrebbe aver appreso nuove regole). |

Ogni ricontrollo è **riconducibile a una causa specifica** — non esiste alcun
fall-through silenzioso. Questo è il nucleo del contratto.

## Integrazione in produzione {#production-wiring}

La cache è collegata alla pipeline di dimostrazione dei teoremi di `verum verify`.
Due flag la controllano:

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — abilita esplicitamente la cache. Per impostazione predefinita è disattivata.
- `--closure-cache-root <PATH>` — sostituisce la radice della cache. Implica
  `--closure-cache`. L'uso standard in CI consiste nel farla puntare a un percorso
  NFS condiviso affinché più agenti riutilizzino i verdetti in cache.

Se non impostata, la radice della cache usa il percorso predefinito:

```
<input.parent>/target/.verum_cache/closure-hashes/
```

— rispecchiando la struttura di output di build `target/` di Verum.

Il riepilogo dell'esecuzione di verifica include una riga con il tasso di hit della cache:

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

La cache di chiusura viene configurata tramite flag CLI (`--closure-cache` e
`--closure-cache-root` su `verum verify`, e `--root` su
`verum cache-closure`). La sezione `[verify]` di `verum.toml` **non** definisce
chiavi `closure_cache_*`; le sue chiavi `cache_dir`, `cache_max_size`,
`cache_ttl`, `distributed_cache` e `distributed_cache_trust` configurano il
separato livello della cache generale di verifica (vedi
[Riferimento → verum.toml](/it/docs/reference/verum-toml)).

## Riferimento dei sottocomandi {#subcommand-reference}

Il sottocomando `verum cache-closure` è l'interfaccia di ispezione e controllo
per la cache:

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root` sostituisce la posizione predefinita della cache (lo stesso valore predefinito
del flag lato `verify`). Ogni sottocomando crea automaticamente la directory
radice se mancante.

### `stat` {#stat}

Statistiche riepilogative:

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

`hits` e `misses` sono contatori attivi gestiti dall'istanza in-process
della cache; il sottocomando `stat` riporta lo stato **su disco**
più i contatori memorizzati (che partono da 0 per handle appena aperti — sono
pensati per la telemetria per singola esecuzione della pipeline di verifica).

### `list` {#list}

Ogni nome di teorema attualmente presente in cache, uno per riga.

### `get <theorem>` {#get}

Stampa un singolo record (impronta + verdetto). Testo semplice:

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

Restituisce un codice di uscita diverso da zero se il nome del teorema non è presente.

### `clear` {#clear}

Rimuove tutte le voci. Idempotente (svuotare una cache già vuota termina con
codice zero e `cleared: 0`).

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

Interroga la cache: segnala `Skip` / `Recheck` per l'impronta specificata
senza invocare il kernel. I payload di firma / corpo / citazioni
vengono sottoposti a hash con blake3 per produrre l'impronta. Qualsiasi
serializzazione stabile del teorema elaborato è valida (la pipeline di verifica
lo fa automaticamente); per usi ad hoc da CLI, è sufficiente
passare stringhe canoniche.

`--kernel-version` assume per impostazione predefinita la versione del kernel in esecuzione.

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## Contratto di validazione {#validation-contract}

<!-- Deliberately not attributed to one command: the rules below
     span several subcommands of this family, so the CLI-flag gate
     cannot read them as one command's option table. -->

| Regola | Errore |
|---|---|
| `--format` diverso da `plain`/`json` | `--format must be 'plain' or 'json'` |
| `decide --signature` vuoto | `--signature must be non-empty` |
| `decide --body` vuoto | `--body must be non-empty` |
| `get <theorem>` mancante | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear` sono infallibili (restituiscono codice di uscita 0 anche su una
radice di cache vuota — la creano automaticamente).

## Struttura di archiviazione {#storage-layout}

La cache salva un file JSON per ciascun teorema sotto la radice della cache:

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

Nome del file = `<sanitized_name>-<short_blake3>.json`. I nomi vengono
sanificati (caratteri alfanumerici / `.` / `-` / `_` preservati; tutto
il resto sostituito con `_`); un suffisso blake3 a 32 bit garantisce che nomi distinti
mappino a file distinti anche quando le radici sanificate collidono.

Struttura del file JSON:

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

I file corrotti o illeggibili vengono trattati silenziosamente come «nessuna voce» —
gli errori di parsing degradano in modo controllato a un ricontrollo anziché
compromettere l'esecuzione.

## Cache distribuita (CI) {#distributed-cache-ci}

Per agenti CI che condividono una cache, puntare `--closure-cache-root` a un
percorso NFS montato (oppure sincronizzare tramite `rsync` / object storage):

```bash
# Agente CI A, eseguito alle 09:00:
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# Agente CI B, eseguito alle 09:05 sullo stesso branch:
#   theorem 137 → SKIP (hit dall'esecuzione dell'agente A)
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

Il modello a radice condivisa funziona con qualsiasi backend di archiviazione che
esponga una directory POSIX (disco locale, NFS, ZFS, EFS). Per il caching della
verifica basato su object storage o Redis, utilizza il separato livello di cache
`verum verify --distributed-cache URL` (`[verify].distributed_cache`).

## Politiche di invalidazione della cache {#cache-invalidation-policies}

La cache invalida automaticamente le voci — non esiste alcun passaggio manuale
di rilevamento delle «voci obsolete». I quattro trigger di invalidazione:

1. **Variazione della versione del kernel** — ogni voce la cui
   `kernel_version` memorizzata differisce dal kernel in esecuzione viene trattata come
   `Recheck`. Le modifiche alle regole del kernel incrementano la versione, quindi gli utenti
   riverificano automaticamente all'aggiornamento della toolchain.
2. **Mancata corrispondenza dell'impronta** — qualsiasi modifica alla firma
   del teorema, al corpo della prova o all'insieme delle citazioni produce una nuova
   impronta.
3. **Fallimento precedente** — un verdetto `Failed` in cache viene rieseguito a
   ogni controllo. Questo è intenzionale: il kernel potrebbe aver appreso
   nuove regole che chiudono un obbligo precedentemente aperto; non si vuole
   continuare a credere al fallimento se la toolchain è avanzata.
4. **`clear` manuale** — `verum cache-closure clear` rimuove ogni
   voce; utile prima di eseguire benchmark su una build pulita.

## Riferimenti incrociati {#cross-references}

- **[Verifica → flusso di lavoro CLI](/it/docs/verification/cli-workflow)**
  — la matrice completa dei flag del comando `verum verify`, inclusa
  l'integrazione `--closure-cache`.
- **[Architettura → compilazione incrementale](/it/docs/architecture/incremental-compilation)**
  — pipeline più ampia di compilazione incrementale (cache di build, cache VBC,
  cache delle prove).
- **[Generatore auto-paper](/it/docs/tooling/auto-paper)** — ogni
  teorema renderizzato porta lo stesso hash di chiusura per l'involucro
  di riproducibilità.
