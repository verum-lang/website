---
sidebar_position: 3
title: sys
description: Amorçage noyau V-LLSI — appels système directs, moteur d'E/S, abstractions plateforme.
status: partial
locale: "fr"
canonicalId: "stdlib/sys"
canonicalSha256: "5b2d6a541326baec"
slug: "/fr/docs/stdlib/sys"
---

# `core.sys` — Amorçage noyau V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` est l'interface OS de plus bas niveau utilisée par les modules de plus haut niveau
tels que `io`, `net`, `async` et `mem`.

**V-LLSI** = Verum Low-Level System Interface (interface système bas niveau de Verum). Ses frontières
d'exécution AOT générées sont :

- **Linux** : instructions `syscall` directes via `syscall6`.
- **macOS** : ABI stable d'Apple via `libSystem.B.dylib` (Mach + Darwin).
- **Windows** : `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime** : allocateur sur pile, sans appels système, bouchons (*stubs*) pour l'asynchrone.

Ce sont des exigences pour le code généré, et non l'affirmation que chaque chemin AOT
actuel est conforme. L'interpréteur hôte peut utiliser la libc ou des bibliothèques système,
sous réserve de la portabilité de la CLI et d'une sémantique d'API cohérente. Voir
[l'état AOT sans libc et la frontière de compatibilité hôte](/fr/docs/architecture/no-libc-architecture).

La plupart du code utilisateur n'importe jamais `sys` directement. Cette page s'adresse aux
auteurs de runtime, aux développeurs de pilotes et aux ingénieurs noyau.

| Domaine | Fichiers |
|---|---|
| Types communs | `common.vr` |
| Liaisons d'appels système brutes | `core/intrinsics/runtime/os.vr` (emplacement canonique après migration ; `core/sys/raw.vr` n'existe plus). |
| Opérations encapsulées | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (chacun monte les intrinsèques bruts depuis `core.intrinsics.runtime.os.{...}`). |
| Abstraction d'E/S | `io_engine.vr` |
| Initialisation | `init.vr` |
| Signaux | `signal.vr` |
| Contrôle matériel | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Verrouillage d'octets sur fichiers | `locking/mod.vr` (`LockHandle` RAII affine) |
| Persistance sûre en cas de panne | `durability.vr` (`full_fsync`, `sync_directory`) |
| Exécutions alternatives | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (chargeur de cartes et programmes eBPF). Prend en charge x86_64 et aarch64 — les numéros d'appels système spécifiques à l'architecture résident dans `arch.vr` et sont réexportés par `syscall.vr` ; les appels système hérités propres à x86_64 (`open`, `stat`, `mkdir`, …) sont protégés par `@cfg(target_arch="x86_64")`, les variantes portables `*at` (`openat`, `newfstatat`, `mkdirat`, …) étant disponibles sur les deux architectures. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Couverture des plateformes {#platform-coverage}

`core.sys` est la couche la plus basse de la bibliothèque : de minces encapsulations
au-dessus du système d'exploitation, conditionnées par plateforme. Ce dont vous disposez
dépend de la plateforme cible de compilation, et l'écart entre plateformes est suffisamment
important pour qu'il faille le prévoir.

:::caution{title="La couverture est spécifique au module et à la cible"}

Le tableau ci-dessous résume les audits de modules enregistrés ; il ne constitue pas
une nouvelle revalidation multiplateforme. Lisez chaque ligne conjointement avec la page
du module correspondant et l'audit associé. Une suite d'interpréteur qui réussit n'établit
ni la prise en charge native ni celle de Windows. En particulier :

* La couche fichiers de Windows est incomplète. Par exemple, `core.io.file`
  sélectionne les constantes de position de fichier Windows mais dépend encore
  d'opérations sur fichiers dépourvues d'implémentations Windows. Windows dispose
  d'un itérateur de répertoires et de liaisons de chemins larges. Leur comportement
  à l'exécution sous Windows reste non vérifié. Voir [les E/S sur fichiers](./io.md) pour les détails.
* Plusieurs surfaces de `core.sys` ne sont accessibles qu'à travers l'interpréteur ;
  le chemin ahead-of-time (AOT) pour les programmes qui montent un sous-module de la
  bibliothèque standard est une question distincte à laquelle cette page ne répond pas.

:::

## Types communs {#common-types}

`OSError` expose les données d'échec brutes de la plateforme via ses champs publics
`code` et `message`. `OSError.from_code(code)` construit une erreur à partir d'un code
natif ; `OSError.new(code, message)` conserve un message de diagnostic fourni.
`kind()` renvoie une catégorie `OSErrorKind` pour la cible de compilation. Le type
catégorie est disponible depuis `core.sys.error` et `core.sys.common`.

La classification utilise les constantes errno Linux, errno macOS ou WinError Windows,
y compris les erreurs Winsock dans le domaine Windows. Des entiers égaux provenant de
systèmes différents ne signifient pas nécessairement le même échec. `would_block()` et
`interrupted()` utilisent cette classification spécifique à la cible. Les codes non reconnus,
ainsi que les cibles sans table de classification déclarée, produisent `OSErrorKind.Unknown` ;
le code `Int` d'origine et le message restent disponibles. Le texte de diagnostic ne
détermine pas la catégorie.

| Type | Signification |
|------|---------------|
| `OSError` | `code: Int` natif et `message: Text`, avec classification portable via `kind()`. |
| `FileDesc` | Type distinct encapsulant un descripteur de fichier `Int`. |
| `IOVec` | Adresse et longueur d'un tampon d'octets pour les E/S vectorisées. |
| `PageSize` | Alias de `USize`. |
| `MemProt` | Permissions de lecture, d'écriture et d'exécution. Utilisez `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` ou `READ_WRITE_EXEC` sur `MemProt`. |
| `MapFlags` | Drapeaux de partage et de placement. `MapFlags.PRIVATE_ANON` crée un mappage anonyme privé. `MapFlags.SHARED` partage un mappage adossé à un fichier. |

### Constantes {#constants}

```verum
const PAGE_SIZE: Int = 4096;                 // ou 16384 sur aarch64
const PAGE_SHIFT: Int = 12;
const MAX_CONTEXT_SLOTS: Int = 32;
const CONTEXT_STACK_DEPTH: Int = 256;
```

---

## Utilitaires multiplateformes de fichiers et d'aléa — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Encapsulations d'appels système agnostiques vis-à-vis de la plateforme qui répartissent
vers `sys.linux` / `sys.darwin` / `sys.windows` sous une signature unique. C'est la
forme que les modules de la stdlib en pur Verum (`core.database.sqlite`,
`core.security.aead`, `core.io.file`) appellent réellement.

```verum
// E/S sur fichiers — toutes positionnelles, ne perturbent pas le décalage du fd
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Métadonnées de fichier
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Durabilité
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC sur macOS, fdatasync sur Linux
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Verrous consultatifs d'octets sur fichiers (fcntl POSIX / LockFileEx Windows)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Aléa cryptographique — getrandom / SecRandomCopyBytes / BCryptGenRandom
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Toutes les encapsulations portent `IntrinsicHint.RequiresPermission` ; la vérification
des capacités incombe à l'appelant (généralement via `sys.permissions`). Les erreurs sont
des **`OSError` typées** avec l'errno brut et un message localisé.

## Alignement sur page {#page-alignment}

```verum
fn page_align_up(x: Int) -> Int
fn page_align_down(x: Int) -> Int
fn is_page_aligned(x: Int) -> Bool
```

---

## Mémoire OS {#os-memory}

`mmap` / `VirtualAlloc` directs (contournant CBGR) :

```verum
unsafe fn os_alloc(size: Int) -> Int                           // renvoie l'adresse virtuelle
unsafe fn os_free(addr: Int, size: Int)
unsafe fn os_alloc_aligned(size: Int, align: Int) -> Int
unsafe fn os_alloc_huge(size: Int, huge_page_size: Int) -> Int
unsafe fn os_protect(addr: Int, size: Int, prot: MemProt)
unsafe fn os_advise(addr: Int, size: Int, advice: MemAdvice)   // madvise
```

```verum
type MemAdvice is
    | Normal | Random | Sequential
    | WillNeed | DontNeed
    | Free | Remove | DontFork
    | HugePage | NoHugePage;
```

Ces primitives alimentent l'allocateur de segments dans `mem`.

---

## Threads {#threads}

```verum
fn get_thread_id() -> Int                          // TID natif de l'OS
fn thread_self() -> ThreadHandle
fn thread_yield()                                   // sched_yield / Sleep(0)
fn thread_spawn(entry: fn(*mut Byte), arg: *mut Byte, stack_size: Int) -> Result<ThreadHandle, OSError>
fn thread_join(handle: ThreadHandle) -> Result<(), OSError>
fn thread_detach(handle: ThreadHandle) -> Result<(), OSError>
fn num_online_cpus() -> Int
```

### TLS (stockage local de thread) {#tls-thread-local-storage}

```verum
unsafe fn tls_get_base() -> *mut Byte              // base du TCB
unsafe fn tls_slot_get(slot: Int) -> Maybe<Int>
unsafe fn tls_slot_set(slot: Int, value: Int)
unsafe fn tls_slot_clear(slot: Int)
unsafe fn tls_slot_has(slot: Int) -> Bool

unsafe fn tls_frame_push() -> Result<(), ContextError>
unsafe fn tls_frame_pop() -> Result<(), ContextError>

unsafe fn tls_read_ptr<T>(slot: Int) -> *const T
unsafe fn tls_write_ptr<T>(slot: Int, value: *const T)
unsafe fn tls_read_i32(slot: Int) -> Int32
unsafe fn tls_write_i32(slot: Int, value: Int32)
unsafe fn tls_read_usize(slot: Int) -> USize
unsafe fn tls_write_usize(slot: Int, value: USize)
```

---

## Système de contextes (stockage V-LLSI) {#context-system-v-llsi-storage}

Le système dynamique `using` / `provide` stocke sa pile dans des emplacements TLS.

```verum
type ContextError is
    | StackOverflow
    | StackUnderflow
    | SlotOccupied
    | SlotEmpty
    | InvalidSlot;

fn ctx_get(slot: Int) -> Maybe<Int>;
fn ctx_get_mut(slot: Int) -> Maybe<&mut Int>;
fn ctx_set(slot: Int, value: Int);
fn ctx_has(slot: Int) -> Bool;
fn ctx_clear(slot: Int);
fn ctx_push_frame() -> Result<(), ContextError>;
fn ctx_pop_frame() -> Result<(), ContextError>;
```

Le code utilisateur interagit avec ce mécanisme via `provide` / `using` — voir
[Langage → système de contextes](/fr/docs/language/context-system).

### `core.sys.context_ops` — surface brute V-LLSI TLS + DI {#core-sys-contextops-raw-v-llsi-tls-di-surface}

Les minces encapsulations dans `core.sys.context_ops` se situent une couche sous l'API
typée `ctx_*` ci-dessus. Elles prennent un emplacement brut indexé par `Int` ou un `type_id`
et le transmettent directement à l'intrinsèque sous-jacent de l'interpréteur ou AOT.
N'utilisez cette surface que depuis du code d'implémentation du runtime ; le code utilisateur
doit plutôt utiliser la famille typée `ctx_*`.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // plafond de l'arène par thread V-LLSI

public fn tls_get(slot: Int) -> Int                    // lire un emplacement TLS
public fn tls_set(slot: Int, value: Int)               // écrire un emplacement TLS

public fn context_provide(type_id: Int, value: Int)    // empiler une valeur DI
public fn context_get(type_id: Int) -> Int             // provide le plus récent pour type_id
public fn context_end(type_id: Int)                    // dépiler le provide le plus récent

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // dépiler le sommet (le Niveau 1 invoque le rappel)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // tronquer la pile jusqu'à depth
```

#### Contrat Niveau 0 vs Niveau 1 {#tier-0-vs-tier-1-contract}

| Opération | Niveau 0 (interpréteur) | Niveau 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | aller-retour via `state.context_stack` | aller-retour via le TCB par thread |
| `context_provide` / `context_get` / `context_end` | aller-retour via `state.context_stack` | aller-retour via le TCB par thread |
| `defer_register` / `defer_run_to` / `defer_depth` | maintient la pile `(fn_id, arg)` — le suivi de profondeur est exact | maintient la pile + répartition des rappels de nettoyage |
| `defer_execute` (invocation du rappel) | **non invoqué** — l'interpréteur ne peut pas synthétiser de répartition indirecte `fn(Int) -> Int` | invoqué via la machinerie de cadre d'appel |

Le câblage de l'interpréteur a été finalisé dans cette branche — avant ce correctif,
chaque intrinsèque brut ci-dessus renvoyait une constante 0/nil, laissant l'arène de
contexte V-LLSI totalement inerte sous le Niveau 0. Voir
`core-tests/sys/context_ops/audit.md` pour le rapport de conformité.

---

## Types de valeurs — `sys.io_engine` {#value-types-sys-ioengine}

Types de valeurs à types de raffinement utilisés par le protocole de moteur d'E/S ci-dessous.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // toujours positif ou nul
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### Constructeurs et accesseurs de `EngineDuration` {#engineduration-constructors-and-accessors}

| Constructeur | Renvoie |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns (≈ 584 ans) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (plafond de 1 an) |

| Accesseur | Renvoie |
|---|---|
| `d.as_nanos()` | `d.0` (identité) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | plafonne à `EngineDuration.MAX` |
| `d.saturating_sub(other)` | plancher à `EngineDuration.ZERO` |
| `d.to_timespec()` | projection `timespec` POSIX |

### Prédicats de `Fd` {#fd-predicates}

| Méthode | Sémantique |
|---|---|
| `Fd.INVALID` | sentinelle `Fd(-1)` |
| `f.as_raw()` | accesseur `Int32` |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (panique si invalide) |

### Descripteurs standard {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## Moteur d'E/S {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // implémentation par défaut au-dessus de `wait`
    fn wait(&mut self, results: &mut [CompletionResult],
            min_complete: UInt32, timeout: Maybe<EngineDuration>)
        -> Result<Int{>= 0}, EngineIoError>;
    fn wake(&self) -> Result<(), EngineIoError>;
    fn flush(&mut self) -> Result<(), EngineIoError>;
    fn shutdown(&mut self) -> Result<(), EngineIoError>;
}

type CompletionOp is
    | Read  { fd: ValidFd, buf: &mut [Byte], offset: Int64{>= -1} }
    | Write { fd: ValidFd, buf: &[Byte], offset: Int64{>= -1} }
    | ReadV { fd: ValidFd, iovecs: &[IOVec] }
    | WriteV { fd: ValidFd, iovecs: &[IOVec] }
    | Accept { fd: ValidFd, addr: &mut RawSocketAddr }
    | Connect { fd: ValidFd, addr: &RawSocketAddr }
    | Recv { fd: ValidFd, buf: &mut [Byte], flags: Int32 }
    | Send { fd: ValidFd, buf: &[Byte], flags: Int32 }
    | RecvMsg { fd: ValidFd, msg: &mut MsgHdr, flags: Int32 }
    | SendMsg { fd: ValidFd, msg: &MsgHdr, flags: Int32 }
    | Close { fd: Fd }              // Fd, pas ValidFd — peut déjà être fermé
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 };

type CompletionResult is {
    user_data: UInt64,              // le jeton propre de l'appelant, renvoyé en écho
    result: Int32,                  // négatif = errno
    flags: UInt32,
};

implement CompletionResult {
    pure fn success(user_data: UInt64, bytes: BytesTransferred) -> CompletionResult;
    pure fn error(user_data: UInt64, errno: ErrnoCode) -> CompletionResult;
    pure fn is_success(&self) -> Bool;
    pure fn is_error(&self) -> Bool;
    pure fn user_data(&self) -> UInt64;
}

type BytesTransferred is UInt32;
type ErrnoCode is Int32 { > 0 };    // raffiné : un errno n'est jamais <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

Utilisez `submit_one(op, user_data)` pour transférer une opération vers un pilote.
Pour un lot, `submit(ops)` emprunte une tranche mutable d'opérations et de leurs
étiquettes de complétion. `OpBatch.submit_to` nécessite un lot mutable. Sa méthode
`as_slice()` fournit un accès en lecture seule pour inspection.

Le pilote traite le lot dans l'ordre. Un décompte positif identifie le préfixe
accepté. Si la première opération échoue, le pilote renvoie une erreur. Gardez chaque
tampon accepté en vie jusqu'à ce que son opération se termine ou que son annulation soit
confirmée. Gardez les tampons inscriptibles exclusifs pendant tout cet intervalle.
L'emprunt mutable lors de la soumission ne suffit pas à lui seul à garantir la durée
de vie d'une opération en cours.

`op_timeout(ts)` prend son `TimeSpec` à deux champs par valeur.

Sous Darwin, deux opérations sans effet (*no-op*) peuvent porter la même étiquette
64 bits. Chacune produit une complétion distincte de zéro octet, et `user_data()`
renvoie l'étiquette d'origine. Une même attente peut recueillir un résultat immédiat et
un événement de temporisateur du noyau. La complétion générique de lecture et d'écriture
sous Darwin utilise encore des notifications de disponibilité (*readiness*). Utilisez
les API de lecture et d'écriture de descripteur lorsque vous avez besoin des octets
transférés.

`create_io_engine` prend une profondeur de file et renvoie `some E: IOEngine`.

Sélections par plateforme :

- **Linux** : `IoUringDriver` (repli : `EpollDriver`)
- **macOS** : `KqueueDriver`
- **Windows** : `IocpDriver`

`op_read(fd, buffer, offset)` et `op_write(fd, buffer, offset)` préservent le
décalage d'octet signé. Passez `-1` pour avancer à partir de la position courante
du fichier, `0` pour commencer au début, ou un décalage positif pour une E/S
positionnelle. Les deux constructeurs rejettent les décalages inférieurs à `-1`.

Sous macOS, `KqueueDriver.add_read_oneshot(fd, token)` enregistre une notification
de disponibilité ponctuelle. `add_timer(id, milliseconds, token, oneshot)` enregistre
un temporisateur. `poll(0)` renvoie immédiatement, un délai positif est mesuré en
millisecondes et un délai négatif attend indéfiniment. Lisez `get_event(i)` pour les
indices inférieurs au décompte renvoyé. La complétion porte le jeton 64 bits d'origine.
`close()` libère le descripteur et la destruction d'un pilote actif le ferme également.
Un descripteur prêt en lecture nécessite tout de même une lecture pour transférer ses octets.

`create_io_engine` convertit les échecs d'initialisation du backend en `EngineIoError`.
Utilisez `EngineIoError.from_os(error)` pour une `OSError`, ou
`EngineIoError.from_os_code(code)` pour un code `Int` natif issu de la cible de
compilation. Aucune des deux conversions ne rétrécit le code en `Int32`.

Les catégories connues restent structurées ; les erreurs sans catégorie portable
conservent leur code OS et leur message de diagnostic dans `Other`. Linux tente `epoll`
lorsque l'initialisation d'`io_uring` échoue et renvoie l'erreur d'`epoll` si ce repli
échoue également. La fabrique ne conserve pas les deux échecs.

Ces convertisseurs interprètent des codes errno ou WinError, et non des valeurs NTSTATUS.
Le chemin de complétion IOCP Windows nécessite encore une traduction NTSTATUS correcte
et des décomptes d'octets de complétion sur toute la largeur ; la prise en charge portable
de la classification d'erreurs n'établit pas la correction de ce backend de complétion.

---

## Observateur de système de fichiers — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Surveillance native et événementielle du système de fichiers au-dessus de la fonctionnalité
noyau propre à chaque plateforme :

| Plateforme | Backend |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (`inotify_init1` + `inotify_add_watch` appels système directs) |
| Windows | `ReadDirectoryChangesW` (en chevauchement + WaitForMultipleObjects) |

Latence inférieure à la milliseconde, pilotée par le noyau ; aucun surcoût de scrutation.

```verum
public type FsEventKind is
    | Created
    | Modified
    | Deleted
    | Renamed
    | AttribChanged;

public type FsEvent is {
    path: Text,
    kind: FsEventKind,
}

@must_consume
public type FsWatcher is { inner: FsWatcherImpl };

implement FsWatcher {
    /// Ouvre un nouvel observateur. `Err` lorsque le backend natif est
    /// indisponible ou n'a pas pu être initialisé.
    public fn new() -> Result<FsWatcher, Text>;

    /// Ajoute un chemin à l'ensemble surveillé. Le même chemin peut être ajouté
    /// plusieurs fois ; les événements se déclenchent une fois par enregistrement.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Supprime une surveillance ajoutée précédemment. Supprimer un chemin qui n'a
    /// jamais été ajouté renvoie `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Attend le ou les prochains événements. Une LISTE VIDE signifie que le délai
    /// a expiré, et non une erreur. Délai en millisecondes ; `-1` bloque indéfiniment.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

Il n'y a ni `.watch()`, ni `.recv()`, ni `.recv_with_timeout()` — l'ensemble surveillé
est géré via `add`/`remove` et les événements sont drainés par `wait`, qui renvoie une
LISTE car un seul réveil du noyau peut en transporter plusieurs. Une attente bornée est
`wait(ms)` ; une attente bloquante est `wait(-1)`.

:::caution{title="Ne s'exécute pas encore au Niveau 0"}
`FsWatcher.new()` panique sous l'interpréteur avant même toute activité sur le
système de fichiers :

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Les types fonctionnent correctement — `FsEventKind` et `FsEvent` se construisent,
s'apparient et effectuent des allers-retours — tout comme le reste de la couche `sys`
qui les entoure, ce qui rend la défaillance facile à manquer : lire et écrire des
fichiers via `io.file` fonctionne dans le même programme. La signature ci-dessus est
celle que `core/` déclare, et c'est celle contre laquelle une compilation AOT compile ;
considérez le comportement à l'exécution comme non vérifié tant que cet encadré reste
présent.
:::

---

## Verrous d'octets sur fichiers — `sys.locking` {#byte-range-file-locks-sys-locking}

Encapsulation typée et de haut niveau au-dessus des primitives `fcntl` / `LockFileEx`
par plateforme dans `sys.common`. La surface exposée à l'utilisateur exprime le cycle
de vie via un `LockHandle` affine qui consomme son récepteur lors de `.unlock()` — la
libération sans déverrouillage explicite est également sûre (gérée par `Drop`).

```verum
public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = « du début jusqu'à EOF »
};

public type LockError is
    | Conflict(owner_pid: Maybe<Int>)
    | IoFailure(err: OSError);
```

Le protocole de verrouillage SQLite à 5 états (SHARED / RESERVED / PENDING / EXCLUSIVE)
est construit au-dessus de ces primitives dans
`core.database.sqlite.native.l0_vfs.locking`. Consultatif uniquement sous POSIX ;
obligatoire sous Windows ; NFS non pris en charge.

---

## Persistance sûre en cas de panne — `sys.durability` {#crash-safe-persistence-sys-durability}

Surface de réexport nommée par l'intention au-dessus des primitives de durabilité dans
`sys.common`. Les appelants préfèrent `mount core.sys.durability.{full_fsync,
sync_directory}` plutôt que d'aller puiser dans l'espace de noms commun générique, afin
que l'intention soit visible à l'endroit de l'importation.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

Backends par plateforme :

| Plateforme | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | appel système direct `fsync(fd)` | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)` (plus fort que `fsync`) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | sans effet (NTFS journalise les mises à jour de répertoires) |

---

## Initialisation {#initialization}

```verum
fn verum_init(cfg: InitConfig) -> Result<(), InitError>;
fn verum_shutdown();
fn is_initialized() -> Bool;

fn init_thread() -> Result<(), InitError>;
fn cleanup_thread();

type InitError is
    | TlsFailed { reason: Text }
    | ContextFailed { reason: Text }
    | AllocatorFailed { reason: Text }
    | PanicHandlerFailed { reason: Text }
    | AlreadyInitialized
    | NotInitialized
    ;

implement InitError { fn message(&self) -> Text; }

// `SysInitPanicInfo` transporte la localisation sous forme de trois champs
// simples plutôt qu'un `SourceLocation`. Il n'y a pas d'identifiant de thread.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

Les branches d'erreur nomment le sous-système dont le démarrage a échoué, chacune avec
une `reason` — il n'y a ni `InvalidConfig` ni `PlatformError`. La fonction `panic_impl`
ne revient jamais.

La fonction non sûre `core.sys.init.set_panic_handler` prend un rappel. Le rappel reçoit
`&SysInitPanicInfo`, renvoie `()` et ne doit jamais paniquer. Le compilateur vérifie que
le rappel s'exécute de manière synchrone et que la destruction de chaque valeur capturée
peut se terminer sans suspension.

Une encapsulation qui accepte un `fn(&SysInitPanicInfo)` arbitraire perd la garantie
sur les valeurs capturées. Transmettre ce paramètre à `set_panic_handler` échoue même à
l'intérieur d'un bloc `unsafe`. Passez directement une fonction synchrone nommée ou
enregistrez une fermeture là où le compilateur peut vérifier ses captures.

---

## Opérations temporelles — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` est la couche au niveau des appels système sur laquelle repose
[`core.time`](/fr/docs/stdlib/time). Deux types enregistrement et une petite surface de
fonctions libres acheminent vers trois fonctions brutes décorées par `@intrinsic`
(`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`) dont
l'exécution est implémentée dans
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs:1492-1514`
(interpréteur / Niveau 0) et `crates/verum_codegen/src/llvm/platform_ir.rs:15605-15732`
(AOT / Niveau 1).

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Méthode | Renvoie | Sémantique |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Lecture d'horloge monotone — positive ou nulle, non décroissante entre appels séquentiels. POSIX `clock_gettime(CLOCK_MONOTONIC)` / équivalent. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, exprimé en Duration. |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`. |

### `SysTimeOpsDuration` {#systimeopsduration}

| Constructeur | Renvoie |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| Accesseur | Renvoie |
|---|---|
| `d.as_nanos()` | `d.nanos` (identité) |
| `d.as_micros()` | `d.nanos / 1_000` (troncature entière vers zéro) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

La chaîne d'accesseurs forme un raffinement : `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Fonctions libres {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // dort pendant d.nanos
public fn sleep_ms(ms: Int)              // dort pendant ms millisecondes
public fn sleep_secs(s: Int)             // dort pendant s secondes
public fn wall_clock_ms() -> Int         // millisecondes depuis l'époque Unix (horloge murale)
```

### Conformité et défauts ouverts {#conformance-open-defects}

Voir [le tableau de statut des modules ci-dessous](#module-status) pour le nombre actuel
de tests verts et les défauts bloquants. La surface d'API arithmétique
(`SysTimeOpsDuration.from_*` / `as_*` / `zero`) est stable à la fois dans l'interpréteur
et en AOT. Chaque API touchant à l'horloge (`SysTimeOpsInstant.now`, `sleep_*`,
`wall_clock_ms`) est actuellement bloquée par le défaut de propagation d'intrinsèques-mount
mis en évidence par la suite de ce module, audité dans `core-tests/sys/time_ops/audit.md`.

---

## Opérations sur les fichiers — `sys.file_ops` {#file-operations-sys-fileops}

Mince interface côté Verum au-dessus des appels système POSIX canoniques sur fichiers.
Le newtype `OpenMode` compacte les motifs de bits canoniques des drapeaux `O_*` afin que
les appelants n'aient pas à importer directement les constantes spécifiques à la plateforme.

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // None sur ENOENT
public fn write_file(path: Text, content: Text) -> Bool  // true en cas de succès
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // false si absent
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // sentinelle -1
```

Le contrat d'erreur est volontairement avec perte à cette couche — l'appelant obtient
un `Maybe` ou un `Bool` et est censé consulter `errno` séparément si une propagation
d'erreur structurée est requise. `core.io.fs` est l'interface de plus haut niveau qui
passe par `Result<T, OSError>`.

---

## Opérations sur les processus — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type Child is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement Child {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" quand stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<Child>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` et `arg_count()` exposent la même invocation que `core.base.env`. Utilisez
`core.base.env.arg(i)` pour un accès indexé optionnel. Utilisez `arg_unchecked(i)`
lorsque l'appelant a établi `0 <= i < arg_count()`. Un indice hors bornes arrête
l'exécution.

Le point d'entrée bas niveau `init_process_args(argc, argv)` dans `core.sys.common` et
son API de transfert dans `core.base.env` sont non sûrs (`unsafe`). Il accepte la table
d'arguments `*const *const Byte` détenue par l'OS, et non une référence gérée. L'appelant
doit l'initialiser une fois avant de démarrer d'autres threads et conserver la table ainsi
que ses chaînes terminées par NUL en vie pendant toute la durée de vie du processus. Les
accesseurs bruts d'arguments et d'environnement préservent ce contrat de propriété ; ils
n'étendent pas la durée de vie d'un tampon local. Sous macOS,
`core.sys.darwin.libsystem.process_environment()` lit la table d'environnement du
processus ; les appelants doivent synchroniser l'accès avec les modifications de cet
environnement.

---

## TCP / UDP brut — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Types de sockets de repli réservés à la FFI. L'API riche destinée à l'utilisateur réside
dans [`core.net.tcp` / `core.net.udp`](/fr/docs/stdlib/net) — `RawTcpStream`,
`RawTcpListener` et `RawUdpSocket` sont ici les formes brutes que le code utilisateur ne
doit PAS utiliser, sauf pour contourner explicitement la frontière asynchrone d'`IoEngine`
(par exemple dans des harnais de test bas niveau).

```verum
public type RawTcpStream is { fd: Int };
implement RawTcpStream {
    public fn connect(host: Text, port: Int) -> Maybe<RawTcpStream>;
    public fn send(&self, data: Text) -> Int;
    public fn recv(&self, max_len: Int) -> Text;
    public fn close(&self);
    public fn raw_fd(&self) -> Int;
}

public type RawTcpListener is { fd: Int };
implement RawTcpListener {
    public fn bind(port: Int) -> Maybe<RawTcpListener>;
    public fn accept(&self) -> Maybe<RawTcpStream>;
    public fn close(&self);
    public fn raw_fd(&self) -> Int;
}

public type RawUdpSocket is { fd: Int };
implement RawUdpSocket {
    public fn bind(port: Int) -> Maybe<RawUdpSocket>;
    public fn send_to(&self, data: Text, host: Text, port: Int) -> Int;
    public fn recv(&self, max_len: Int) -> Text;
    public fn close(&self);
}
```

Le préfixe de nom `Raw*` est obligatoire — avant le renommage, les noms nus
`TcpStream` / `TcpListener` / `UdpSocket` masquaient silencieusement la riche API
`core.net.*` et cassaient la résolution de la méthode `addr.port()`.

---

## Statut des modules {#module-status}

Chaque module `core.sys.*` porte un statut de conformité explicite afin que vous sachiez
ce sur quoi vous pouvez compter aujourd'hui par rapport à ce qui est encore en cours. Le
statut constitue la table de vérité sur la surface d'API du module telle qu'elle est
exercée par `core-tests/sys/<module>/` sous `verum test --interp` (interpréteur VBC
Niveau 0) et `verum test --aot` (LLVM AOT Niveau 2).

| Statut | Signification |
|---|---|
| **complet** | Tout ce qu'exige **stable**, plus le seuil de couverture fixé par l'inventaire de conformité pour sa note maximale : lois algébriques figées par des tests de propriétés, intégration inter-stdlib vérifiée, et conclusions d'audit du module intégrées ou aiguillées. Un module **stable** passe à **complet** lorsque ces éléments aboutissent — les deux ne sont pas synonymes. |
| **stable** | Chaque méthode publique est testée en conformité. Lois algébriques figées par des tests de propriétés exhaustifs ou sur de grands domaines. Intégration inter-stdlib vérifiée. L'interpréteur et l'AOT concordent sur chaque test. Sûr pour en dépendre en production. |
| **partiel** | Un sous-ensemble de l'API publique est testé en conformité. Le reste est exercé dans `regression_test.vr` via des tests marqués `@ignore` (ou sous forme de contournements) figeant les défauts spécifiques qui bloquent la couverture. La surface d'API non ignorée est sûre ; tout le reste est documenté par module sous « Défauts ouverts ». |
| **régression uniquement** | Le module est bloqué par des défauts en amont dans la stdlib ou le langage. Les tests d'API publique ne passent pas encore — seules des régressions `@ignore` existent pour verrouiller la forme des bogues. À éviter en production jusqu'à promotion. |
| **non documenté** | La documentation dans cette référence fait autorité, mais le module n'a pas encore été acheminé dans la suite de conformité `core-tests/`. La page actuelle est un instantané au mieux des sources ; elle peut diverger du comportement à l'exécution. |
| **non vérifié** | La suite de conformité n'a pas été exécutée sur ce module, donc rien sur sa ligne n'est une mesure. Distinct de **non documenté** : le module EST acheminé dans `core-tests/`, mais aucun résultat n'a été enregistré depuis la vérification de vivacité qui a commencé à en exiger un. |

| Module | Statut | Suite de conformité |
|---|---|---|
| `common.vr`        | **partiel** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — la surface de niveau type est couverte : `PAGE_SIZE`, les utilitaires d'alignement sur page, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysContextError`, `FcntlLockKind` et les familles de constantes `ACCESS_*` / `SEEK_*` / `F_*LCK`, ainsi que les limites d'emplacements de contexte. |
| `cabi.vr`          | **complet** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — 22 tests unitaires + 9 de propriétés + 5 de régression, tous verts. Chaque alias (CInt / CUInt / CLong / CULong / CSize / CSSize / COff / CMode / CPid / CUid / CGid / CClockId / CSockLen / CFd) effectue un aller-retour via la construction de tuple-newtype ; le triplet sentinelle CFD_STDIN / CFD_STDOUT / CFD_STDERR est figé. Le correctif d'enregistrement des constructeurs de newtype transparent-wrapper dans `archive_ctx_loader.rs` Passe 5 a fermé tous les tests CFD_* / de construction directe de CFd. |
| `bitfield.vr`      | **partiel** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — les suites unitaires, de propriétés, d'intégration et de régression sont toutes couvertes. La suite de propriétés balaie le bit unique, le masque, le masque de champ et les allers-retours extraction-insertion. L'appel d'une fonction libre à travers une frontière de module renvoie ici une vraie valeur, ce qui n'était pas le cas auparavant. |
| `mmio.vr`          | **partiel** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — les cinq variantes de `BarrierKind` et leur répartition, `compiler_barrier`/`dmb`, les lois de champ de bits de `MemoryFlags` (puissances de deux sur un bit, disjonction par paires, OU combinant vers l'union, auto-OU idempotent) et `MemoryRegion.end`/`.contains` sur le début, le milieu, la fin exclue et sous le début, le tout au vert sous `--interp`. La moitié `BarrierKind` était silencieusement erronée jusqu'à récemment et la manière dont elle l'était mérite d'être connue : un `match` dont aucune branche ne correspondait basculait sur la DERNIÈRE branche, de sorte qu'une vérification qui ne construisait qu'une seule variante réussissait. L'assertion vérifie désormais la paire — la même valeur avec sa branche en premier et avec sa branche en dernier — car seule cette paire distingue un véritable appariement d'étiquette d'un basculement par défaut. Les constantes `MemoryFlags` et les utilitaires `MemoryRegion` qui les consomment restent bloqués par la lacune du vérificateur de types `TypeName.CONST.0`, la même que celle rencontrée par `FileDesc.STDIN`. `MmioRegister<T, MODE>` et l'état fantôme `VerifiedRegister` sont différés : ils nécessitent une véritable fixture mappée en mémoire. |
| `interrupt.vr` | **partiel** | `InterruptCell<T>` prend en charge les mises à jour d'état non bloquantes, les emprunts exclusifs et la détection d'une mise à jour échouée. En mode hébergé, `CriticalSection` laisse le masque d'interruption matériel sous le contrôle de l'OS. [Suite de conformité Interrupt](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partiel** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — l'API arithmétique (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) est verte sous l'interpréteur et en compilation AOT, et l'API d'horloge (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) est verte après un correctif ayant remplacé une dépendance codée en dur par une véritable propagation. |
| `file_ops.vr`      | **partiel** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — les motifs de bits d'OpenMode (read=0 / write=0x301 / append=0x409 / create=0x241 / read_write=2) + les chemins sentinelles d'erreur (chemin manquant → None / -1 / false) sont figés de bout en bout. Remplacement du `mount super.raw.*` obsolète (qui pointait vers `core/sys/raw.vr` supprimé après migration) par le canonique `mount core.intrinsics.runtime.os.{__file_*_raw}`. Avant le correctif, chaque appel `__file_*_raw` compilait silencieusement vers un bouchon de panique permissif. L'aller-retour nominal (écriture→lecture du même contenu) est différé à la suite d'intégration avec une fixture tmpdir. |
| `net_ops.vr`       | **partiel** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — nommage canonique Raw\* (RawTcpStream / RawTcpListener / RawUdpSocket ; rupture d'ombrage #75) + aller-retour fd + balayage connect→None sur port non routable figés. Même correctif architectural que file_ops. L'aller-retour sur socket actif est différé (nécessite une paire de fixtures). |
| `process_ops.vr`   | **non vérifié** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — ProcessExitStatus.success ↔ code==0 + court-circuit Child fd invalide + cohérence args/arg_count figés. Même correctif architectural. Chemin nominal spawn / run différé (nécessite une fixture portable en CI). |
| `process_native.vr`| **partiel** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — suites unitaires, de propriétés, d'intégration et de régression. Construction de l'enregistrement SpawnResult + identité de projection de chaque champ sur 8 configurations de capture (2^3 triplets de Bool) ; disjonction de la sentinelle fd -1 par rapport aux fd valides ; trichotomie du pid de fork(2) via le TAD personnalisé ForkOutcome ; itération de flotte SpawnResult × List<SpawnResult> + entonnoir d'erreur Result<SpawnResult, Text> + répartition à 4 variantes CaptureMode + élévation Maybe<SpawnResult>. Surface d'appels système actifs (native_spawn / native_kill / native_fd_write_all / native_fd_read_chunk) + chemin Windows différés. |
| `context_ops.vr`   | **partiel** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, l'aller-retour `tls_set`/`tls_get`, le triplet DI `context_provide`/`context_get`/`context_end` et le suivi `defer_depth` sont figés de bout en bout et verts sous `--interp`. L'aller-retour est vérifié aux deux polarités : un emplacement écrit via l'encapsulation relit sa valeur, et un emplacement où rien n'a été écrit se lit toujours comme absent. Cette seconde moitié compte car toute la surface était auparavant sans effet pour ses appelants — la valeur était enregistrée sur le cadre de pile de l'encapsulation stdlib ayant appelé l'intrinsèque, et non sur la portée où l'utilisateur avait écrit l'appel, si bien que le retour de `tls_set` la jetait. Un contexte écrit via cette surface vit désormais jusqu'à ce qu'il soit explicitement terminé ou écrasé, ce que fait la table d'emplacements TLS de la plateforme sous AOT, où le retour d'une fonction ne nettoie pas un emplacement. L'invocation du rappel `defer_execute` reste différée au Niveau 1 : l'interpréteur devrait synthétiser une répartition indirecte pour un pointeur `fn(Int) -> Int` arbitraire. |
| `signal.vr`        | **partiel** | L'interpréteur macOS délivre de vrais signaux aux rappels de processus et aux enregistrements bornés à une portée. L'exécutable macOS natif prend également en charge les dispositions ignorée et par défaut. [Gestion des signaux](./signal.md) |
| `fs_watch.vr`      | **partiel** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — les 5 variantes de FsEventKind (Created/Modified/Deleted/Renamed/AttribChanged) + impl Clone + aller-retour de l'enregistrement FsEvent figés. La suite d'intégration ajoute la répartition exhaustive sur les 5 variantes + le prédicat `is_content_mutation` (Created/Modified/Deleted vs Renamed/AttribChanged) + la réduction `events.iter().filter(content_mutation).count()` sur List<FsEvent> + l'identité d'aller-retour par motif de variante. FsWatcher.new() / add / remove / wait ne sont PAS couverts, et la raison n'est pas une fixture manquante : `FsWatcher.new()` panique sous l'interpréteur avec un bouchon inter-module non résolu avant même d'atteindre toute activité sur le système de fichiers. Mesuré ; voir l'encadré d'avertissement ci-dessus. |
| `io_engine.vr`     | **partiel** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — algèbre d'anneau d'EngineDuration (mise à l'échelle from/as, addition/soustraction saturantes, lois d'identité) + partition de Fd (valid ↔ raw >= 0) + Fd.INVALID = -1 + enregistrement TimeSpec figés de bout en bout. La suite d'intégration ajoute saturating_add au plafond MAX + aller-retour EngineDuration ↔ TimeSpec sur des valeurs composées inférieures à la seconde + entonnoir Fd × Maybe open(2) + motif max-via-fold d'EngineDuration sur List + élévation de TimeSpec par appariement de motifs Maybe. Aller-retour du protocole IOEngine + 18 variantes de CompletionOp + validation de raffinement Port/BoundPort + RawSocketAddr V4/V6 différés. |
| `init.vr`          | **partiel** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — les 6 variantes d'InitError (TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized) + lois Eq (réflexivité / symétrie / sensibilité à la charge) + contenu de .message figés. `verum_init` / `verum_shutdown` / `panic_impl` différés (phase d'amorçage et de terminaison ; hors du périmètre des tests intra-processus). |
| `durability.vr`    | **partiel** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — les réexports nommés par l'intention (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) se résolvent via la chaîne `public mount core.sys.common.X`. L'entonnoir d'erreur (`Result<(), OSError>` sur fd invalide) est figé sur full_fsync + data_only_fsync avec balayage de fd invalides. Aller-retour nominal + tranche d'octets CBGR pour pread/pwrite/sync_directory différés. |
| `locking/mod.vr` | **partiel** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — les contrats de données `FileLockKind`, `LockRegion` et `LockError` sont couverts. Les lois de région incluent la réflexivité, la symétrie, la disjonction, l'adjacence, le chevauchement d'un seul octet et la sentinelle EOF `-1`. Les allers-retours `try_lock`/`unlock` actifs nécessitent une fixture fd. |
| **`darwin/errno`** | **complet** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — 38 tests unitaires + 11 de propriétés + 6 d'intégration + 4 de régression. Valeurs errno BSD canoniques (EAGAIN=35, EWOULDBLOCK en alias, ENOENT=2 universel) ; 6 prédicats classifieurs avec disjonction des prédicats ; balayage total sur Int. |
| **`darwin/libsystem`** | **partiel** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — 27u + 9p + 8i + 4r. Constantes POSIX/BSD (O_*, PROT_*, MAP_*, SEEK_*, MADV_*, CLOCK_*) ; algèbre de puissances de deux PROT_* ; partition SEEK de {0,1,2} ; valeurs spécifiques Darwin O_CREAT=0x200, MAP_ANON=0x1000, O_CLOEXEC=0x1000000. FFI active différée. |
| **`darwin/mach`** | **partiel** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — 17u + 7p + 3r. KERN_* 0..=14 + KERN_ABORTED=14 ; VM_PROT_* puissances de deux sur 3 bits (DEFAULT=READ\|WRITE=3, ALL=7) ; ancrage de largeur KernReturn(Int32) (classe de régression issue de T0.4.2 Phase 3). FFI Mach active différée. |
| **`darwin/thread`** | **partiel** | Sous macOS natif, `DarwinThread.spawn` exécute un rappel synchrone sur un nouveau pthread doté de son propre TLS. L'appelant doit maintenir l'argument opaque valide pendant que le travailleur l'utilise. `join()` renvoie le résultat du travailleur, et un second join renvoie `DarwinThreadError.AlreadyJoined`. Un rappel avec captures renvoie `DarwinThreadError.CapturedCallback` avant la création du thread. L'interpréteur signale que l'exécution isolée sur pthread n'est pas prise en charge. [Suite de conformité](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partiel** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — 6u + 3p + 2r. Constantes CLOCK_*_ID (MONOTONIC=6 et NON le 1 de Linux) ; distinction par paires ; borne d'intervalle noyau. Lecteurs d'horloge actifs différés. |
| **`darwin/tls`** | **partiel** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — chaque pthread possède un bloc de contrôle précédé d'une page native protégée. `guard_page_size()` renvoie la taille de page signalée par libSystem. La création et la recherche exposent des pointeurs bruts valides sur le thread appelant jusqu'au nettoyage ou la sortie du thread. `get_tid_fast()` lit l'identifiant noyau de thread mis en cache depuis ce mappage. Elle renvoie `None` avant initialisation et après nettoyage. Les zéros d'emplacement de contexte représentent des liaisons vides. La suite de conformité couvre la taille de page, les limites d'emplacement et de profondeur, ainsi que les huit variantes de `SysTlsError`. |
| **`darwin/io`** | **partiel** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — 30u + 5p + 4r. TAD à 13 variantes DarwinIoDriverError + 9 variantes DarwinIoOpKind + mappeur from_errno + classifieur is_retryable + MAX_EVENTS=256/DEFAULT_TIMEOUT_NS=1e9. La disponibilité est vérifiée avec un vrai tube (*pipe*), des temporisateurs ponctuels et un enregistrement rejeté. |
| **`darwin/mod`** | **partiel** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — 23u + 11p + 7i + 5r. Équivalence de chemin chapeau : chaque valeur chapeau ↔ sous-module direct préservée à travers libsystem/mach/errno/tls/io/thread/time. |
| **`linux/errno`** | **complet** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — 25u + 8p + 4r. EAGAIN=11 et NON le 35 de Darwin ; EWOULDBLOCK≡EAGAIN ; séquence consécutive et distincte par paires des 30 bas-POSIX 1..=30 ; disjonction des prédicats. |
| **`linux/mem`** | **complet** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — 17u + 6p + 3r. PROT_* universels (1/2/4) ; MAP_* spécifiques à Linux (MAP_ANON=0x20 et NON 0x1000 de Darwin ; MAP_ANONYMOUS≡MAP_ANON) ; balayage de distinction par paires sur MAP_*. |
| **`linux/time`** | **partiel** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — 13u + 3p + 4r. 11 ID d'horloge Linux (REALTIME=0, MONOTONIC=1 et NON 6 de Darwin, BOOTTIME=7, TAI=11) ; distinction par paires. |
| **`linux/auxv`** | **complet** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — 15u + 3p + 4r. Constantes auxv AT_* (terminateur NULL=0, PAGESZ=6, RANDOM=25, SYSINFO_EHDR=33 vDSO) ; quatuor UID/EUID/GID/EGID consécutif. |
| **`linux/thread`** | **partiel** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — 16u + 3p + 4r. Drapeaux CLONE_* (VM=0x100 .. NEWPID=0x20000000) ; SIGCHLD=17 et NON 20 de Darwin ; disjoints par paires + puissances de deux. clone(2) actif différé. |
| **`linux/tls`** | **partiel** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — 10u + 7p + 2r. Opérations arch_prctl (SET_GS=0x1001..GET_GS=0x1004 consécutives) ; TLS_ALIGN=64 puissance de deux ; STACK_GUARD_MAGIC=0xDEAD_BEEF_CAFE_BABE ; invariant multiplateforme MAX_CONTEXT_SLOTS=256 avec Darwin. TCB actif différé. |
| **`linux/io`** | **partiel** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — 18u + 4p + 4r. Constantes io_uring SETUP/ENTER/REGISTER ; bits SETUP 0..=7 consécutifs ; drapeaux ENTER puissances de deux ; séquence d'opcodes REGISTER. Anneau io_uring actif différé. |
| **`linux/syscall`** | **partiel** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — 23u + 5p + 5r. Constantes ABI invariantes vis-à-vis de l'architecture : ioctls termios (TIOCGWINSZ=0x5413), opérations fcntl (F_GETFD..F_SETFL=1..=4 consécutives), FD_CLOEXEC=1, O_NONBLOCK=0o4000, drapeaux wait (puissances de deux), opérations futex (PRIVATE = base \| 128). Numéros SYS_* + syscall6 brut différés. |
| **`linux/arch`** | **partiel** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — 15u + 4p + 3r. Numéros SYS_* aarch64 (READ=63 et NON 0 de x86_64, WRITE=64 et NON 1, CLOSE=57, OPENAT2=437 universel) ; bloc consécutif lecture/écriture 62..=67 ; SYS_FSYNC+1=SYS_FDATASYNC. Valeurs x86_64 conditionnées. |
| **`linux/mod`** | **partiel** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — **triade 7u + propriétés/intégration/régression**. Disjonction mono-bit PROT_*/MAP_* + MAP_ANON≡MAP_ANONYMOUS + errno positifs distincts + énumération distincte CLOCK_* ; composition de drapeaux mmap + classification errno ; ancrages de divergence multiplateforme (EAGAIN=11 et NON 35 de Darwin, MAP_ANON=0x20, CLOCK_MONOTONIC=1, CLOCK_BOOTTIME=7 spécifique à Linux). La validation AOT nécessite une cible Linux (`@cfg(target_os="linux")`) — différée sur un exécuteur Linux. |
| **`linux/bpf/error`** | **partiel** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — 20u + 22p + 1r + 12i. TAD à 8 variantes BpfError (OsError / VerifierRejected / InvalidAttachType / FeatureNotSupported / MapTypeMismatch / SizeMismatch / NotFound / UnsupportedHelper) ; stabilité textuelle de Display ; réflexivité Eq + symétrie + sensibilité à la charge + inégalité inter-variantes ; entonnoirs d'agrégation Result<T, BpfError> + List<BpfError> ; table de répartition de classe d'erreur (Permission/Resource/Verifier/Compat/NotFound/Helper/Other) avec classification sensible à errno. |
| **`linux/bpf/map`** | **partiel** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — l'injectivité des discriminants et les étiquettes filaires de `MapType`, les bornes de `MapConfig`, les champs de descripteur et les formes de résultat/tampon de valeur sont couverts. Le CRUD par appel système `bpf()` nécessite l'exécuteur Linux. |
| **`linux/bpf/program`** | **partiel** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — les discriminants de `ProgramType` et `AttachType`, les allers-retours de bytecode et descripteur, les fd distincts de lien/programme, les champs de licence et les formes de résultat de vérificateur/erreur sont couverts. Le chargement et l'attachement actifs nécessitent l'exécuteur Linux. |
| **`linux/bpf/mod`** | **partiel** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — les contrats de données de réexport chapeau et l'assemblage programme/carte/lien XDP sont couverts. `load_program`, l'attachement et les opérations sur cartes en conditions réelles nécessitent l'exécuteur Linux. |
| **`windows/ntstatus`** | **non vérifié** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — 50u + 11p + 12r + 15i. Plus de 50 constantes NTSTATUS (STATUS_SUCCESS / PENDING / TIMEOUT / INVALID_HANDLE / ACCESS_DENIED / NO_MEMORY / OBJECT_NAME_NOT_FOUND / …) couvrant les quatre domaines de sévérité ; répartition par bit de sévérité (`is_success` / `is_information` / `is_warning` / `is_error`) ; accesseurs de champs de bits (`code` / `facility` / `status_code`) ; aller-retour `to_win32_error` ; table de consultation `name()` sur chaque branche documentée ; utilitaires classifieurs (`is_retryable` pour STATUS_PENDING / `is_not_found` pour l'ensemble not-found à 4 branches / `is_access_denied`) ; disjonction par paires de la répartition de sévérité sur l'ensemble des branches documentées. **CORRECTIF FONDAMENTAL INTÉGRÉ** : `is_success` dans la stdlib réécrit pour utiliser la forme bit-31 de NT_SUCCESS `((self.0 as UInt32) >> 31) == 0` au lieu du test signé `self.0 >= 0`, évitant la dérive de signe du transtypage VBC `UInt32 → Int32` dans la branche pass-through de `compile_cast`. Le défaut (et le correctif différé de génération de code VBC) est figé dans `regression_test.vr` §A avec toute la chaîne d'isolation — voir audit.md pour les détails. |
| **`windows/kernel32`** | **non vérifié** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — 75u + 17p + 9r + 27i. Plus de 150 constantes Win32 (MEM_* / PAGE_* / FILE_ATTRIBUTE_* / FILE_FLAG_* / CREATE_* / OPEN_* / TRUNCATE_* / ERROR_* / WAIT_* / INFINITE / FILE_NOTIFY_CHANGE_* / FILE_ACTION_* / FILE_BEGIN/CURRENT/END / LOCKFILE_* / STARTF_USESTDHANDLES / CREATE_NO_WINDOW / HANDLE_FLAG_INHERIT / STILL_ACTIVE / CREATE_SUSPENDED / TLS_OUT_OF_INDEXES) ; contrat de sûreté des masques de bits figé (MEM_* / PAGE_* / FILE_FLAG_* / FILE_NOTIFY_CHANGE_* sont des puissances de deux + distincts par paires) ; poignées standard en négatifs en complément à deux documentés (STD_INPUT=-10/STD_OUTPUT=-11/STD_ERROR=-12 en UInt32 0xFFFFFFF6/0xFFFFFFF5/0xFFFFFFF4) ; WAIT_FAILED ≡ INFINITE tous deux à 0xFFFFFFFF (désambiguïsés par le contexte d'appel). Liaisons FFI (CreateFileW / ReadFile / WaitForSingleObject / …) différées à l'exécuteur Windows. |
| **`windows/ntdll`** | **non vérifié** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — 32u. Newtype Handle (NULL.raw()==0, INVALID.raw()==-1, is_valid pour NULL/INVALID/arbitraire, aller-retour raw) ; drapeaux d'attributs d'objet OBJ_* (8 constantes dont l'union de bits OBJ_VALID_ATTRIBUTES=0x7F2) ; droits standard (GENERIC_READ/WRITE/EXECUTE/ALL + DELETE/READ_CONTROL/WRITE_DAC/WRITE_OWNER/SYNCHRONIZE) ; 13 constantes de masque d'accès FILE_* (FILE_READ_DATA/WRITE_DATA/APPEND_DATA/READ_EA/WRITE_EA/EXECUTE/DELETE_CHILD/READ_ATTRIBUTES/WRITE_ATTRIBUTES + composites FILE_ALL_ACCESS/FILE_GENERIC_READ/WRITE/EXECUTE) ; codes de disposition NtCreateFile (FILE_SUPERSEDE/OPEN/CREATE/OPEN_IF). Liaisons FFI Nt* différées à l'exécuteur Windows. |
| **`windows/tls`** | **non vérifié** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — 15u. MAX_CONTEXT_SLOTS=256 + CONTEXT_STACK_DEPTH=8 (invariants multiplateformes alignés sur Linux/Darwin) ; TCB_MAGIC=0x5645_5255_4D5F_5443 ("VERUM_TC", 16 chiffres hexadécimaux / 64 bits) ; DEFAULT_STACK_SIZE=1 Mio ; GUARD_PAGE_SIZE=4 Kio ; TAD à 8 variantes WindowsTlsError (NotInitialized / AlreadyInitialized / AllocationFailed{code,size} / InvalidSlot{slot} / StackOverflow{slot} / StackUnderflow{slot} / InvalidTcb / TlsIndexExhausted) avec aller-retour de charge + stabilité textuelle de Display. Allocation TCB / TlsAlloc / ctx_push / ctx_pop / ctx_get / ctx_set différés à l'exécuteur Windows. |
| **`windows/time`** | **non vérifié** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — 27u. Constantes d'échelle d'unités (NANOS_PER_SEC=10^9, NANOS_PER_MILLI=10^6, NANOS_PER_MICRO=10^3, MILLIS_PER_SEC=10^3, MICROS_PER_SEC=10^6, FILETIME_UNITS_PER_SEC=10^7, WINDOWS_EPOCH_OFFSET=116444736000000000) + lois d'équivalence inter-unités (NANOS_PER_SEC == NANOS_PER_MILLI × MILLIS_PER_SEC ; NANOS_PER_MILLI == NANOS_PER_MICRO × 1000) ; newtype WindowsDuration — from_nanos/micros/millis/secs + aller-retour as_* + zero/is_zero + add/sub (saturant à zéro) / mul / div + subsec_nanos / subsec_millis sur des entrées en secondes entières et fractionnaires + équivalence multi-échelles 1s/1ms/1µs. WindowsInstant (QueryPerformanceCounter) + sleep + system_time différés à l'exécuteur Windows. |
| **`windows/thread`** | **non vérifié** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — 19u. DEFAULT_THREAD_STACK_SIZE=1 Mio ; constantes de machine à états Once (ONCE_INIT=0, ONCE_RUNNING=1, ONCE_COMPLETE=2 — sentinelles distinctes par paires pour le motif CAS à 3 états) ; TAD à 11 variantes WindowsThreadError (CreateFailed/JoinFailed/SuspendFailed/ResumeFailed/MutexInitFailed/MutexLockFailed/CondInitFailed/CondWaitFailed chacune avec code:UInt32 + TlsInitFailed/AlreadyJoined/AlreadyDetached) avec aller-retour de charge + stabilité textuelle de `message()` pour les variantes à charge unitaire. spawn/join/Mutex/Condvar/SpinLock/Once/futex_wait/wake différés à l'exécuteur Windows. |
| **`windows/winsock2`** | **non vérifié** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — 22u. Constantes de socket compatibles POSIX avec catalogue de divergences multiplateformes figé : AF_INET=2 (POSIX) / AF_INET6=**23** (spécifique Windows, NON le 10 de Linux) ; SOCK_STREAM=1 / SOCK_DGRAM=2 (POSIX) ; SOCK_NONBLOCK=**0** / SOCK_CLOEXEC=**0** (Windows utilise ioctlsocket(FIONBIO) + SetHandleInformation, et non des drapeaux de type de socket()) ; IPPROTO_TCP=6 / IPPROTO_UDP=17 (IANA) ; SOL_SOCKET=**0xFFFF** (spécifique Windows, NON le 1 de Linux) ; SO_ERROR=**0x1007** (spécifique Windows) ; SHUT_RD/WR/RDWR=0/1/2 (POSIX) ; MSG_PEEK=2 (POSIX) ; MSG_DONTWAIT=**0** (Windows n'a pas MSG_DONTWAIT) ; SOCKET_ERROR=-1 (compat POSIX) ; INVALID_SOCKET=**0xFFFFFFFFFFFFFFFF_u64** (spécifique Windows, SOCKET est un UINT_PTR non signé) ; aller-retour de forme d'enregistrement WindowsSockaddrIn / WindowsSockaddrIn6 avec tampon d'adresse IPv6 de 16 octets. Liaisons FFI ws2_32.dll différées à l'exécuteur Windows. |
| **`windows/io`** | **non vérifié** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — 7u. MAX_EVENTS=256 (plafond de retrait IOCP) ; DEFAULT_TIMEOUT_MS=1000 / DEFAULT_TIMEOUT_NS=10^9 avec équivalence inter-unités `NS / 10^6 == MS` ; aller-retour du newtype WindowsIoToken avec sentinelles 0 et 0xFF..FF. IocpDriver / async_read / async_write / IocpEventIter différés à l'exécuteur Windows. |
| **`windows/mod`** | **non vérifié** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — 21u. Accessibilité chapeau + préservation de valeur sur les 8 sous-modules windows — chaque réexport documenté (NtStatus + STATUS_* / constantes Handle kernel32 + GENERIC_/CREATE_/INFINITE/WAIT_/STD_*/INVALID_HANDLE_VALUE / constantes TLS / échelle de temps / catalogue de divergences compat POSIX winsock) se résout à la compilation et produit la valeur attendue à l'exécution. |
| `embedded.vr`      | **partiel** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — suites unitaires, de propriétés, d'intégration et de régression. Arithmétique de pointeur incrémental de StackAllocator (arrondi d'alignement, allocations séquentielles, sentinelle OOM renvoyant 0, sémantique de réinitialisation) + invariant `used() + remaining() == capacity()` + décroissance monotone de remaining + contrat d'alignement relatif à la base du tampon + ancrage de classe de défaut OOM-ne-fait-PAS-avancer-le-décalage. Invariants empty/full/len de RingBuffer sur capacités positives et nulles. Répartition exhaustive à 3 variantes de PanicAction. Intégration : entonnoir OOM Maybe<Int> + motif table-de-struct bootloader + coexistence de deux allocateurs indépendants + collecte de pointeurs List<Int> en ordre croissant. Push/pop MMIO volatile + chemins conditionnés `@cfg(runtime="embedded")` (set_panic_action / embedded_panic / gestionnaire Custom) différés vers vcs/specs/L0-critical/embedded/. |
| `no_runtime.vr`    | **partiel** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — suites unitaires, de propriétés, d'intégration et de régression. Identité de block_on sur les bornes Int/Text/Bool/Int.max/Int.min ; identité d'exécution en ligne de spawn_sync sur 3 formes de fonctions ; cycle de vie à deux états de SyncChannel<T> (Empty → Full(T) → Empty) + send-sur-Full préserve l'existant (ancrage de classe de défaut) + recv-sur-Empty vaut None + alternance sur N cycles revient à Empty ; balayage d'identité de charge de NoOpMutex<T> sur le domaine Int + lock/unlock préserve la valeur. Intégration : pipeline producteur/consommateur SyncChannel vidant List<Int> dans un accumulateur + recueillement des valeurs reçues dans List + motif de retransmission sur 8 cycles ; charge d'enregistrement personnalisé NoOpMutex<IntPair>. Vérification du verrou de mode de compilation `@cfg(runtime="none")` + rejet à la compilation de select!/channels différés vers vcs/specs/L0-critical/. |
| `mod.vr` (chapeau)| **complet** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — suites unitaires, de propriétés, d'intégration et de régression. Lois d'équivalence de chemin : PAGE_SIZE ↔ common.PAGE_SIZE / MAX_CONTEXT_SLOTS ↔ common.MAX_CONTEXT_SLOTS / CONTEXT_STACK_DEPTH ↔ common.CONTEXT_STACK_DEPTH / USIZE_BITS ↔ bitfield.USIZE_BITS. Invariants de constantes (PAGE_SIZE positif + puissance de deux + ≥ 4096 ; MAX_CONTEXT_SLOTS positif + puissance de deux ; USIZE_BITS multiple d'octet + ≥ 32). Préservation de l'identité de type entre chemins chapeau et sous-module direct pour OSError, Fd, MemoryRegion, BarrierKind, MemoryFlags, InitError, TimeSpec, SysContextError, MemProt, MemoryOrdering, MapFlags. Réexports conditionnels par plateforme (linux/darwin/windows) + montages chapeau `@cfg(runtime=*)` différés aux specs vcs par plateforme. |

---

## Champs de bits et MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — primitives de manipulation de bits {#core-sys-bitfield-bit-manipulation-primitives}

> **Statut : régression uniquement**.
>
> Les 8 fonctions libres plus `field_mask` et `USIZE_BITS` sont intégrées dans
> `core/sys/bitfield.vr` et acheminées via le réexport `bitfield.{...}` de
> `core/sys/mod.vr`. L'implémentation est `pure`, `@inline(always)`, sans branchement
> hormis aux bornes documentées `width == 0` / `width >= USIZE_BITS` — après
> monomorphisation, chaque appel se réduit à une ou deux instructions CPU et est
> éligible au repliement de constantes lorsque les arguments sont des constantes
> connues à la compilation.
>
> La suite de conformité est **complète** — le défaut de répartition des fonctions
> libres inter-modules est clos (voir
> [core-tests/sys/bitfield/audit.md §3.2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield/audit.md)).
> Les suites unitaires, de propriétés, d'intégration et de régression sont toutes
> vertes sous `--interp`.
>
> **AOT :** deux défauts de compilation spécifiques à l'AOT qui bloquaient le module
> bitfield sous `verum test --aot` ont été clos — **D1** (`AOT-UMBRELLA-REEXPORT-1`) :
> les fonctions libres de bitfield sont réexportées à travers le chapeau `core.sys`, et
> la compilation stricte (AOT) échouait à résoudre `mount core.sys.{extract_bits}`
> (`E100 unbound variable`) ; et **D7** (`AOT-NOT-USIZE-1`) : le NON bit à bit `!mask`
> sur un `USize` était rejeté par le vérificateur de types. Les deux sont corrigés dans
> `verum_types` (voir defect-class-catalogue §21/§22 — dépôt verum,
> `docs/architecture/defect-class-catalogue.md`).
> L'histogramme d'échecs AOT s'est effondré d'environ 2000 erreurs `unbound` + 147 `NOT`
> à zéro de ces classes ; une exécution AOT complète et durable reste en attente d'un
> environnement de compilation stable.

#### Surface d'API canonique {#canonical-api-surface}

Toutes les opérations travaillent sur `USize` — le mot de champ de bits natif de la
plateforme qui s'apparie avec la lingua franca `to_bits / from_bits` du protocole
`BitfieldElement`. Sur toute cible 64 bits, l'abaissement LLVM est identique au bit près
à `UInt64` ; sur des cibles embarquées 32 bits, `USize` se rétrécit à 32 bits et les
opérations suivent.

```verum
mount core.sys.bitfield;

// --- Constante de largeur en bits ------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Opérations sur un bit -------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Opérations sur masque -------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Opérations sur champ --------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Table des bornes {#boundary-table}

Soit `N = USIZE_BITS`. Chaque opération sur champ sort les cas limites hors du chemin
critique afin que l'appel soit total sur `0..=N` indépendamment des particularités du jeu
d'instructions hôte.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (aucun champ, aucun changement) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (complet) | `value` (lecture directe complète) | `bits` (écrasement complet) | `!0` (tous les bits à un) |

L'extraction de `width >= USIZE_BITS` existe parce que LLVM définit `shl ?, N` comme
`poison` lorsque `N >= bit_width` ; sur x86_64, le silicium masque en outre le compteur
de décalage à `N-1`, produisant `1 << 0 = 1` au lieu de « tous les bits à un ». Sans ce
relèvement, l'expression du chemin critique produirait un comportement indéfini (UB) à la
borne ; avec lui, chaque appel est défini.

#### Lois algébriques {#algebraic-laws}

Chaque opération porte un contrat algébrique :

| Opération | Loi |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Idempotente** : appliquer deux fois avec le même masque ou indice revient au même qu'appliquer une fois. |
| `toggle_bit` | **Auto-inverse** : `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Aller-retour** : `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` pour tout `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Union disjointe** : `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)` lorsque `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Indépendance des champs adjacents** : laisse inchangé chaque bit hors de `[o, o + w)`. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` pour tout `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (la forme sur bit unique est la forme sur masque spécialisée à un masque unitaire). De même pour `clear_bit` ↔ `clear_bits`. |

#### Contrats de l'appelant (NON appliqués à l'exécution) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  pour les opérations *_bit
offset + width <= USIZE_BITS    pour *_bits / extract / insert
width <= USIZE_BITS             pour field_mask / extract / insert
```

Violer ces conditions produit silencieusement la valeur LLVM-poison du décalage
sous-jacent ; les calculs en aval restent définis mais aberrants. Les sites d'appel
issus de la génération de code de champs de bits prouvent ces invariants à partir des
annotations `@bits(N)` environnantes, de sorte que des vérifications à l'exécution ne
seraient que du surcoût pur.

#### Exemple — échantillon de capteur compacté {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// Échantillon compacté sur 16 bits : canal sur 4 bits | valeur sur 12 bits
fn pack_sample(channel: USize, value: USize) -> USize {
    let raw = bitfield.insert_bits(0 as USize, channel, 0 as USize, 4 as USize);
    bitfield.insert_bits(raw, value, 4 as USize, 12 as USize)
}

fn unpack_sample(raw: USize) -> (USize, USize) {
    let channel = bitfield.extract_bits(raw, 0 as USize, 4 as USize);
    let value   = bitfield.extract_bits(raw, 4 as USize, 12 as USize);
    (channel, value)
}
```

#### Protocoles `BitfieldElement` et `Bitfield` {#bitfieldelement-and-bitfield-protocols}

Ces protocoles sous-tendent les types `@bitfield` générés par le compilateur (voir
l'attribut `@bitfield` ci-dessous) :

```verum
public type BitfieldElement is protocol {
    const BIT_WIDTH: USize;
    fn from_bits(bits: USize) -> Self;
    fn to_bits(self) -> USize;
};

implement BitfieldElement for Bool   { const BIT_WIDTH: USize = 1;  ... }
implement BitfieldElement for UInt8  { const BIT_WIDTH: USize = 8;  ... }
implement BitfieldElement for UInt16 { const BIT_WIDTH: USize = 16; ... }
implement BitfieldElement for UInt32 { const BIT_WIDTH: USize = 32; ... }
implement BitfieldElement for UInt64 { const BIT_WIDTH: USize = 64; ... }

public type Bitfield is protocol {
    const SIZE_BYTES: USize;
    const SIZE_BITS:  USize;
    fn zero() -> Self;
    fn as_bytes(&self)        -> &[UInt8];
    fn as_bytes_mut(&mut self) -> &mut [UInt8];
};
```

Le compilateur dérive automatiquement `Bitfield` pour tout type annoté avec
`@bitfield`. Les champs de champ de bits ont une restriction absolue : on ne peut pas
prendre leur adresse (`&field` est interdit). Le nombre total de bits doit s'aligner
sur des frontières d'octets (ou utiliser `@padding` explicitement).

#### Attribut `@bitfield` et types dérivés {#bitfield-attribute-and-derived-types}

```verum
@repr(C)
@bitfield
@endian(little)
public type TcpFlags is {
    @bits(1) fin: Bool,
    @bits(1) syn: Bool,
    @bits(1) rst: Bool,
    @bits(1) psh: Bool,
    @bits(1) ack: Bool,
    @bits(1) urg: Bool,
    @bits(2) reserved: UInt8,
};

let flags = TcpFlags { fin: true, syn: true, ..TcpFlags.zero() };
assert(flags.fin);
assert(flags.syn);
```

Utilitaires de vérification à la compilation (utilisés par l'abaissement `@bitfield`) :

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Défauts ouverts {#open-defects}

La suite de conformité sous `core-tests/sys/bitfield/` fige trois défauts au niveau
du langage qui empêchent la suite de passer au vert à l'exécution ; chacun possède sa
propre tâche sur la piste d'implémentation du langage.

| # | Défaut | Statut |
|---|---|---|
| 1 | La répartition des fonctions libres inter-modules renvoyait silencieusement `Unit`/nil à l'exécution sous l'interpréteur — cela affectait chaque site d'appel `mount X.{free_fn}` et `module.fn(args)`. | **clos** |
| 2 | `mount X.{public_const}` n'enregistre pas le nom pour la génération de code, si bien qu'une importation inter-module d'une `public const` signale une variable non définie. Contournement : `mount X; X.CONST`. | partiel — la forme d'importation nue fonctionne ; la forme sélective non |
| 3 | Des implémentations UInt64 parallèles dans `core.math.bits` faisaient auparavant répartir la génération de code vers la mauvaise implémentation lors de la monomorphisation. **Éliminé** par regroupement vers l'emplacement canonique unique (`core.sys.bitfield`) ; figé dans `regression_test.vr` pour éviter toute réintroduction. | clos |
| 4 | La compilation AOT peut signaler `undefined variable: <VariantName>` pour une variante nue dans une expression de retour de la stdlib, comme `resolution_for` dans `core/database/sqlite/native/vfs_xcurrenttime_api/clock.vr`. Qualifier la variante (`Resolution.RsSeconds`) est le contournement documenté. | Ouvert : les types de retour de déclaration doivent atteindre la recherche de variante en position d'expression. |

Ces défauts ne sont PAS spécifiques à `core.sys.bitfield` — ce sont des lacunes
fondamentales au niveau du langage qui se répercutent en cascade dans chaque module qui
exerce des appels de fonctions libres inter-modules. En fermer un seul débloque la
couverture de nombreux modules en aval à la fois.

### MMIO — E/S mappées en mémoire {#mmio-memory-mapped-i-o}

```verum
// Le mode indique ce que le matériel autorise, et non comment l'accès est
// ordonné — chaque accès MMIO est volatile par construction.
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister`, paramétré par le mode plutôt que de le stocker,
// et construit à partir d'une adresse à la compilation.
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// Depuis core.intrinsics.lowlevel.mmio, réexporté ici.
fn volatile_load<T: Copy>(ptr: *volatile T) -> T;
fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);
fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;
fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

fn barrier(kind: BarrierKind);
fn dmb();
fn compiler_barrier();
fn dsb();
fn isb();
```

Utilisez `volatile_load_acquire` lorsque les opérations mémoire ultérieures doivent
suivre la lecture du registre. Utilisez `volatile_store_release` lorsque les opérations
antérieures doivent précéder l'écriture dans le registre. `core.sys.mmio` exporte
également `BarrierKind` pour les appels à `barrier`. L'implémentation hôte actuelle de
`barrier` a un corps vide.

### Interruptions {#interrupts}

`core.sys.interrupt.InterruptCell<T>` stocke une valeur. Un rappel synchrone passé à
`try_with` prend possession de cette valeur et renvoie `(replacement, result)`. La
cellule installe le remplacement et renvoie `Result.Ok(result)`. Le résultat peut
emprunter une valeur fournie indépendamment par l'appelant.

```verum
mount core.sys.interrupt.InterruptCell;

fn increment(value: Int) -> (Int, Int) {
    let next = value + 1;
    (next, next)
}

fn main() {
    let cell: InterruptCell<Int> = InterruptCell.new(40);
    assert(cell.try_with(increment) is Result.Ok(41));
    assert(cell.try_with(increment) is Result.Ok(42));
}
```

Un appel récursif ou un autre appelant tentant de mettre à jour la même cellule reçoit
immédiatement `Result.Err(InterruptCellError.Busy)`. Si le rappel se déroule (*unwind*),
la garde libère la cellule et tout accès ultérieur renvoie
`InterruptCellError.Poisoned`. Un appelant disposant d'un accès exclusif à la cellule
peut utiliser `get_mut()` pour obtenir `Result<&mut T, InterruptCellError>`.

`with_disabled` applique la même mise à jour à l'intérieur d'une `CriticalSection`. Sa
garde sauvegarde et restaure le masque d'interruption local sur les cibles qui
implémentent le masquage matériel des interruptions. Dans un processus hébergé, le
système d'exploitation contrôle ce masque et le verrou de la cellule sérialise les mises
à jour.

---

## Verrouillage d'octets sur fichiers — `sys.locking` {#byte-range-file-locking-sys-locking}

Verrouillage consultatif d'octets sur fichiers, typé et sûr vis-à-vis des capacités.
Encapsule `fcntl(F_OFD_SETLK)` sous Linux et macOS, et `LockFileEx` sous Windows.
Utilisé par [`core.database`](/fr/docs/stdlib/database) pour implémenter le protocole
de verrouillage à 5 états de SQLite.

```verum
mount core.sys.locking.{LockRegion, FileLockKind, LockHandle, try_lock, unlock};

public type LockKind is Shared | Exclusive;     // pas de variante Unlock — unlock consomme
public type LockRegion is { start: Int, length: Int };  // length == -1 ⇒ jusqu'à EOF
public type LockError is
      Conflict(owner_pid: Maybe<Int>)           // EAGAIN / EWOULDBLOCK
    | IoFailure(OSError);

public type affine LockHandle is { /* ... */ }; // RAII ; doit être consommé
```

### Surface principale {#core-surface}

```verum
public fn try_lock(fd: FileDesc, region: LockRegion, kind: LockKind)
    -> Result<LockHandle, LockError>;

public fn unlock(handle: LockHandle) -> Result<(), LockError>;

// Utilitaires pour verrous d'un seul octet (SQLite PENDING_BYTE / RESERVED_BYTE)
public fn try_lock_byte_exclusive(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
public fn try_lock_byte_shared(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
```

L'annotation **affine** sur `LockHandle` constitue la surface de sûreté : la poignée
peut être déplacée mais pas copiée, et sa destruction sans appeler `unlock` est une
erreur de compilation. Le verrou ne peut pas fuir sur le fd sous-jacent.

Consultatif sous POSIX, obligatoire sous Windows. NFS n'est pas pris en charge —
`try_lock` sur un fd NFS remonte en tant qu'`IoError(OSError)` plutôt que de renvoyer
silencieusement un « succès ».

## Persistance sûre en cas de panne — `sys.durability` {#crash-safe-persistence-sys-durability-1}

Réexports nommés des primitives de durabilité à l'intérieur de `sys.common`. Le module
dédié permet aux appelants de déclarer leur intention à l'endroit de l'importation :

```verum
mount core.sys.durability.{full_fsync, sync_directory};
```

| Fonction | Comportement |
|----------|--------------|
| `full_fsync(fd)` | Linux : `fsync(fd)`. macOS : `fcntl(fd, F_FULLFSYNC)`. Windows : `FlushFileBuffers(handle)`. Ne revient qu'une fois les données sur un stockage stable — pas seulement dans le cache de pages de l'OS. |
| `sync_directory(path)` | Ouvre le répertoire en lecture seule, exécute `fsync` dessus, ferme. Requis sous POSIX après `rename`/`unlink`/`creat` pour que le changement de nom survive à une coupure de courant. Sans effet sous Windows (NTFS journalise les mises à jour de répertoires de manière synchrone). |

Utilisé par [`core.database`](/fr/docs/stdlib/database) entre le vidage des trames WAL
et le point de contrôle ; par [`core.io.atomic_write`](/fr/docs/stdlib/io) pour le
motif renommage-après-écriture ; et par les caches adossés à des fichiers partout. La
distinction `F_FULLFSYNC` est importante sous macOS — un `fsync()` ordinaire sous Darwin
ne vide **pas** le cache d'écriture du disque.

---

## Contrôle des permissions (`#12` / P3.2) {#permission-gating-12-p3-2}

Chaque intrinsèque d'appel système brut (`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`) est enregistré avec le marqueur
`IntrinsicHint.RequiresPermission`. La génération de code consulte ce marqueur pour
insérer une barrière `__permission_check(scope, target) -> Result<(), PermissionDenied>`
avant le corps de l'intrinsèque afin que les contextes interdits (scripts en bac à
sable, sous-routines à capacités atténuées) obtiennent un refus typé au lieu d'un accès
silencieux aux ressources de l'OS.

Le marqueur est appliqué au niveau du registre des intrinsèques par deux vérifications
d'ancrage :

- Chaque intrinsèque de catégorie `Syscall` porte l'indication ; tout nouvel intrinsèque
  ajouté sans elle échoue bruyamment lors de la construction du registre.
- Les intrinsèques `Time`, `Platform` et `Logging` qui portent par ailleurs `IoEffect`
  NE DOIVENT PAS porter `RequiresPermission`. Les soumettre à ce contrôle forcerait
  chaque `print()` et `monotonic_nanos()` à passer par le routeur de permissions sans
  aucun bénéfice de sécurité (aucune cible de ressource contrôlée par l'appelant).

L'insertion de la vérification côté génération de code (avec mise en cache par
`(scope, target)` pour un surcoût à chaud ≤ 2 ns) constitue la phase suivante.

## Modules spécifiques aux plateformes {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount sys.linux;

// Appels système directs (contrôlés — tous les 7 portent IntrinsicHint.RequiresPermission)
unsafe fn syscall_raw(num: Int, a0..a5: Int) -> Int
unsafe fn syscall6(num: Int, a0..a5: Int) -> Int

// Encapsulations courantes
unsafe fn read(fd: Int, buf: *mut Byte, count: Int) -> Int
unsafe fn write(fd: Int, buf: *const Byte, count: Int) -> Int
unsafe fn close(fd: Int) -> Int
fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>
fn mprotect(addr: &unsafe Byte, len: USize, prot: Int32) -> Result<(), OSError>

// Processus
fn getpid() -> Int           fn gettid() -> Int
fn exit(code: Int) -> !      fn exit_group(code: Int) -> !

// Synchronisation
unsafe fn futex_wait(uaddr: *mut Int32, expected: Int32, timeout: *const Timespec) -> Int
unsafe fn futex_wake(uaddr: *mut Int32, n: Int) -> Int

// Temps
fn clock_gettime(clk_id: Int) -> Timespec
type Timespec is { tv_sec: Int64, tv_nsec: Int64 };

// Pilotes d'E/S
type IoUringDriver is { ... };
type EpollDriver   is { ... };

// Primitives de synchronisation (basées sur futex)
type Thread  is { ... };
type Mutex   is { ... };
type Condvar is { ... };
type SpinLock is { ... };
```

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount sys.darwin;

// FFI libSystem.B
@extern("C") fn malloc(size: Int) -> *mut Byte
@extern("C") fn free(ptr: *mut Byte)
@extern("C") fn read(fd: Int, buf: *mut Byte, n: Int) -> Int

// Mach
type mach_port_t = UInt32;
fn mach_task_self() -> mach_port_t
fn mach_vm_allocate(task, addr, size, flags) -> KernReturn
fn mach_vm_deallocate(task, addr, size) -> KernReturn
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Les flux standard Windows résolvent `FileDesc.STDIN`, `FileDesc.STDOUT` et
`FileDesc.STDERR` avec `GetStdHandle`. Les autres descripteurs de fichiers transportent
leurs poignées Win32 existantes. Les lectures et écritures synchrones passent un tampon
d'octets à `ReadFile` ou `WriteFile` et signalent le nombre d'octets fourni par Windows.
Une lecture qui rencontre la fin de fichier ou un tube rompu renvoie zéro octet.

`core.sys.windows.kernel32` importe `GetStdHandle`, `GetLastError`, `ReadFile` et
`WriteFile` depuis `kernel32.dll` avec la convention d'appel système. Il déclare
également des API de fichiers et de mémoire virtuelle telles que `CreateFileW`,
`VirtualAlloc` et `VirtualFree`. Les API natives de fichiers telles que `NtCreateFile`
sont déclarées dans `core.sys.windows.ntdll`. Le pilote de port d'achèvement d'E/S
Windows est disponible en tant que `core.sys.windows.IocpDriver`.

---

## Exécutions alternatives {#alternative-runtimes}

### Embarqué (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount sys.embedded;

// Allocateur sur pile (sans tas)
fn stack_alloc(size: Int, align: Int) -> Maybe<*mut Byte>
fn stack_reset()                                // réinitialise jusqu'au repère

// Bouchons asynchrones (interface synchrone)
// async {...}.await   compile vers une exécution bloquante
```

### `no_runtime` (`@cfg(runtime = "no_runtime")`) {#noruntime-cfg-runtime-noruntime}

```verum
mount sys.no_runtime;

// Toutes les opérations sur le tas renvoient None / une erreur
// L'asynchrone est éliminé à la compilation
// Utilisé pour le démarrage du noyau, les chargeurs d'amorçage
```

---

## Références croisées {#cross-references}

- **[mem](/fr/docs/stdlib/mem)** — `os_alloc` alimente l'allocateur de segments.
- **[io](/fr/docs/stdlib/io)** — les opérations sur fichiers passent par `sys.file_ops`.
- **[net](/fr/docs/stdlib/net)** — TCP/UDP utilise `sys.net_ops` et le moteur d'E/S.
- **[async](/fr/docs/stdlib/async)** — l'exécuteur utilise le moteur d'E/S pour la disponibilité.
- **[intrinsics → runtime](/fr/docs/stdlib/intrinsics)** — intrinsèques bas niveau de temps, TLS et d'appels système.
