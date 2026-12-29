---
sidebar_position: 14
title: "capabilities — controllo dei permessi e confini"
description: "Controllo dei permessi a runtime tramite core.security.permission, restrizioni di capability a livello di valore, limiti delle annotazioni di classificazione del compilatore e separazione dalle etichette a runtime."
status: partial
status_detail: "Anello 5 (domain). core-tests/security/permission passa sotto l'interprete; le restrizioni di capability a livello di valore e le annotazioni di classificazione del compilatore operano come meccanismi distinti, e la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/it/docs/stdlib/security/capabilities"
---

# Capability, controllo dei permessi e confini di classificazione {#capabilities-permission-gating-and-classification-boundaries}

**Anello 5 (`domain`) — Controllo a runtime di `core.security.permission` e confini delle capability a livello di linguaggio**

Verum separa quattro meccanismi che vengono spesso confusi nelle analisi di
sicurezza. Sapere quale meccanismo impone cosa evita di fare falso affidamento su
annotazioni non supportate:

| Meccanismo | Modulo / Sintassi | Cosa fa effettivamente |
|---|---|---|
| **Router dei permessi a runtime** | `core.security.permission` | Instrada controlli espliciti dei permessi a runtime `(PermissionScope, target_id)` attraverso il `PermissionRouter` dell'host/interprete con decisioni in cache e contatori di telemetria |
| **Restrizioni di capability a livello di valore** | `T with [Read, Write]` | Attenua le operazioni consentite su un valore a livello di tipo (non concede mai nuova autorità) |
| **Tag di classificazione a runtime** | `core.security.labels` | Trasporta valori `Label` a runtime e confronti espliciti `flows_to` / `join` |
| **Annotazioni di classificazione del compilatore** | `@classification`, `@declassify` | Controlli statici sulle dichiarazioni e sui confini di contesto con `mls_level` elevato; distinti dalle etichette a runtime |

:::warning{title="Nessun modulo core.security.capabilities né contratto @cap(...)"}
`core.security.capabilities` **non** è un modulo della libreria standard e
`@cap(...)` **non** è un attributo di autorizzazione integrato. Un attributo
non riconosciuto può compilare con un avviso senza applicare alcuna politica.
Consulta il [registro degli attributi](/it/docs/reference/attribute-registry)
per gli attributi riconosciuti e usa `core.security.permission` per i controlli
dei permessi a runtime.
:::

---

## `core.security.permission` — router dei permessi a runtime {#core-security-permission-runtime-permission-router}

`core.security.permission` espone il bridge della libreria standard verso il
`PermissionRouter` a runtime. Le operazioni di sistema controllate — syscall
raw, accessi al filesystem, bind/connect di rete, controllo dei processi,
operazioni raw sulla memoria, chiamate crittografiche host-RNG/HSM e clock
privilegiati — instradano le coppie `(scope, target_id)` attraverso questo
router prima di essere eseguite. Una decisione `Deny` interrompe l'operazione
producendo un errore strutturato `PermissionDenied`.

### Avvio rapido — controllo di operazioni su filesystem e rete {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

Incapsulare un'operazione concreta dietro un helper che restituisce `Result`:

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

Gli scope partizionano gli spazi dei nomi degli identificatori target affinché
una decisione in uno spazio dei nomi non possa creare alias né avvelenarli in un
altro (ad esempio, `(PermissionScope.Syscall, 99)` e `(PermissionScope.FileSystem, 99)`
occupano chiavi di cache distinte).

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| Variante | Tag wire | Convenzione tipica per `target_id` |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | Numero di syscall della piattaforma |
| `PermissionScope.FileSystem` | `1_u32` | Hash stabile del percorso risolto (`stable_path_id`) |
| `PermissionScope.Network` | `2_u32` | Hash stabile di `"host:port"` (`stable_address_id`) |
| `PermissionScope.Process` | `3_u32` | Tipo di operazione su processo / segnale |
| `PermissionScope.Memory` | `4_u32` | Tipo di regione di memoria raw o classe di dimensione |
| `PermissionScope.Cryptography` | `5_u32` | Algoritmo crittografico o tag host-RNG / HSM |
| `PermissionScope.Time` | `6_u32` | Identificatore di clock privilegiato (es. `clock_settime`) |

Metodi su `PermissionScope`:

- `name(self) -> Text` — restituisce il nome stabile della variante (`"Syscall"`, `"FileSystem"`, …).
- `to_wire_tag(self) -> UInt32` — mappa lo scope al rispettivo tag wire `0..=6`.
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — mappatura inversa; restituisce `Maybe.None` per tag non riconosciuti.

### `PermissionDecision` e `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied` mantiene privati i propri campi `scope`, `target_id` e `policy`; i chiamanti formattano i rifiuti tramite `.message(self) -> Text`.

| Tipo | Metodo | Firma | Comportamento |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `true` per `Allow`, `false` per `Deny` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `true` per `Deny`, `false` per `Allow` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | Costruisce un rifiuto con `policy: Maybe.None` |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | Costruisce un rifiuto attribuendo una regola di policy con nome |
| `PermissionDenied` | `message` | `fn(self) -> Text` | Formatta `"permission denied: <Scope>(<target_id>)"` più l'attribuzione della regola se presente |

### Controlli di instradamento ed helper per target-ID {#routing-checks-and-target-id-helpers}

| Funzione | Firma | Scopo |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | Gate dei permessi idiomatico compatibile con `?` |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | Risultato tipizzato `Allow` / `Deny` senza costruire `PermissionDenied` |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | Controllo booleano rapido quando non serve contesto d'errore |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | `@intrinsic("permission_check_wire")` a basso livello che restituisce `0_u32` (Allow) o `1_u32` (Deny) |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | Hash FNV-1a a 64 bit non crittografico e deterministico di una stringa di percorso |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | Hash FNV-1a a 64 bit senza allocazioni di `"host:port"` |

### Osservabilità del router — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats` legge cinque contatori a runtime dal router senza allocare,
consentendo a test e audit di produzione di verificare il comportamento della
cache e confermare l'esercizio di una policy host.

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 punti base
    stats.observed_active_policy()
}
```

`PermissionStats` mantiene privati i propri cinque campi contatore; i chiamanti esterni li ispezionano tramite `cache_hits()`, `cache_hit_rate_bps()`, `observed_active_policy()` oppure tramite `permission_stats_read_wire(0..=4)`:

| Elemento | Firma | Note |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | Acquisisce uno snapshot dei cinque contatori del router (`total`, `last_entry_hits`, `map_hits`, `policy_invocations`, `denials`) in un `PermissionStats` opaco |
| `permission_clear_stats` | `fn()` | Azzera tutti e cinque i contatori preservando la cache delle decisioni `(scope, target_id)` |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | Restituisce `last_entry_hits + map_hits` |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | Tasso di hit della cache in punti base (`0..=10000`; restituisce `0` quando `total == 0`) |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `true` quando `policy_invocations > 0` o `denials > 0` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | Selettore del contatore `@intrinsic` a basso livello (`0..=4`; fuori intervallo restituisce `0`) e azzeramento |

### Semantica e insidie {#semantics-and-pitfalls}

- **Il router predefinito è allow-all.** Salvo che l'embedder o il runtime host
  installi una policy esplicita, `check_permission` restituisce `Result.Ok(())`.
  Non dare per scontato che `check_permission` rifiuti operazioni senza
  configurare una policy host.
- **Caching sul percorso caldo.** Controlli ripetuti per la stessa coppia
  `(scope, target_id)` colpiscono la cache rapida a singola voce o la mappa di
  supporto. `permission_clear_stats()` azzera solo i contatori; le decisioni in
  cache restano attive.
- **Hash dei target non crittografici.** `stable_path_id` e `stable_address_id`
  usano FNV-1a a 64 bit per chiavi di cache rapide e deterministiche. Normalizza
  i percorsi (risolvendo `.`, `..` e symlink) prima dell'hashing affinché
  percorsi equivalenti corrispondano allo stesso `target_id`.

---

## Restrizioni di capability sui valori {#capability-restrictions-on-values}

Il linguaggio fornisce una forma di tipo separata con restrizione di capability,
`T with [Read, Write]`, che descrive restrizioni su un valore esistente anziché
concedere autorità a una funzione. Vedi
[attenuazione delle capability](/it/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
e [tipi con restrizione di capability](/it/docs/language/types#capability-restricted-types).

Le restrizioni di capability a livello di valore non autenticano gli utenti né
derivano permessi dalle etichette di sicurezza a runtime. Il codice applicativo
deve convalidare le credenziali e applicare esplicitamente le politiche di
autorizzazione prima di eseguire operazioni privilegiate.

## Etichette a runtime e declassificazione {#runtime-labels-and-declassification}

[`core.security.labels`](/it/docs/stdlib/security/labels) fornisce tag di
classificazione a runtime. Un `Labeled<T>` contiene un campo `Label` a runtime
anziché un parametro di etichetta a livello di tipo, e non esporta alcun
estrattore `declassify` né alcun hook di audit automatico. Il suo callback
`combine` riceve valori grezzi e non è vincolato dall'eseguirne il logging o
l'esportazione; esamina direttamente gli effetti collaterali dei callback.

## Annotazioni di classificazione del compilatore {#compiler-classification-annotations}

La gestione nel compilatore di `@classification` e `@declassify` è separata sia
da `core.security.permission` sia dai tag `Labeled<T>` a runtime. Nel
classification down-flow walker, `@declassify` su una funzione fa sì che il
corpo di quella funzione venga saltato; non estrae un `Labeled<T>`, non
richiede un controllo dei permessi a runtime né dimostra che il rilascio dei
dati sia sicuro.

La pipeline di compilazione ordinaria applica controlli sulle dichiarazioni e
sui confini di contesto con un `mls_level` elevato. Il call-classification
walker non è integrato in tale pipeline e il relativo sidecar di
classificazione non fornisce tracciamento lessicale né delle firme importate.
Superare i controlli sulle dichiarazioni non stabilisce pertanto la
non-interferenza né impedisce ogni divulgazione interprocedurale.

Il lettore delle annotazioni e il walker risiedono in
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
e
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Tratta il routing dei permessi a runtime (`core.security.permission`), i tipi con
capability a livello di valore, i confronti `Label` a runtime e le annotazioni di
classificazione del compilatore come meccanismi distinti durante le verifiche di
sicurezza.

## Vedi anche {#see-also}

- [`core.security.labels`](/it/docs/stdlib/security/labels) — tag di classificazione a runtime, `flows_to` e `join`
- [`core.security.regions`](/it/docs/stdlib/security/regions) — modello del calcolo delle regioni di Tofte-Talpin
- [Guida alla sicurezza](/it/docs/guides/security) — pratiche di sicurezza applicativa
- [Tipi con restrizione di capability](/it/docs/language/types#capability-restricted-types) — sintassi di tipo a livello di valore `T with [...]`
- [Registro degli attributi](/it/docs/reference/attribute-registry) — attributi riconosciuti dal compilatore
