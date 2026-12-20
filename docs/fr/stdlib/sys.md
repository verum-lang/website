---
sidebar_position: 3
title: sys
description: "Amorçage du noyau V-LLSI — appels système directs, moteur d'E/S et abstractions de plateforme."
status: partial
locale: "fr"
canonicalId: "stdlib/sys"
canonicalSha256: "adade1e67479ac63"
slug: "/fr/docs/stdlib/sys"
---

# `core.sys` — Amorçage du noyau V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` est l'interface OS de plus bas niveau utilisée par les modules de
plus haut niveau tels que `io`, `net`, `async` et `mem`.

**V-LLSI** = Verum Low-Level System Interface. Ses frontières d'exécution
AOT générées sont :

- **Linux** : instructions `syscall` directes via `syscall6`.
- **macOS** : ABI stable d'Apple via `libSystem.B.dylib` (Mach + Darwin).
- **Windows** : `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime** : allocateur sur pile, aucun appel système, bouchons pour l'asynchrone.

Il s'agit d'exigences pour le code généré, et non d'une affirmation que chaque
chemin AOT actuel y est conforme. L'interpréteur hôte peut utiliser la libc
et les bibliothèques système, sous réserve de la portabilité de la CLI et
d'une sémantique d'API cohérente. Voir [l'état sans libc AOT et la frontière de compatibilité hôte](/fr/docs/architecture/no-libc-architecture).

La plupart du code utilisateur n'importe jamais `sys` directement. Cette page
s'adresse aux auteurs de runtime, aux développeurs de pilotes et aux ingénieurs noyau.

| Domaine | Fichiers |
|---|---|
| Types communs | `common.vr` |
| Liaisons brutes d'appels système | `core/intrinsics/runtime/os.vr` (emplacement canonique post-migration ; `core/sys/raw.vr` n'existe plus). |
| Opérations encapsulées | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (chacun monte les intrinsèques bruts depuis `core.intrinsics.runtime.os.{...}`). |
| Abstraction d'E/S | `io_engine.vr` |
| Initialisation | `init.vr` |
| Signaux | `signal.vr` |
| Contrôle matériel | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Verrouillage de fichiers par plage d'octets | `locking/mod.vr` (`LockHandle` affine RAII) |
| Persistance sûre en cas de panne | `durability.vr` (`full_fsync`, `sync_directory`) |
| Runtimes alternatifs | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (chargeur de cartes et programmes eBPF en Verum pur directement au-dessus de `SYS_BPF`, `SYS_PERF_EVENT_OPEN` et `SYS_IOCTL`). Prend en charge x86_64 et aarch64 — les numéros d'appels système propres à l'architecture résident dans `arch.vr` et sont réexportés par `syscall.vr` ; les appels système hérités propres à x86_64 (`open`, `stat`, `mkdir`, …) sont conditionnés par `@cfg(target_arch="x86_64")`, les variantes portables `*at` (`openat`, `newfstatat`, `mkdirat`, …) étant disponibles sur les deux architectures. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Couverture par plateforme {#platform-coverage}

`core.sys` est la couche la plus basse de la bibliothèque : de fines enveloppes
au-dessus du système d'exploitation, conditionnées par plateforme. Ce qui est
disponible dépend de la plateforme cible de compilation, et l'écart entre
plateformes est suffisamment important pour devoir être anticipé.

:::caution{title="La couverture est spécifique au module et à la cible"}

Le tableau ci-dessous résume les audits de modules enregistrés ; il ne
constitue pas une révalidation multiplateforme récente. Lisez chaque ligne
en parallèle avec la page de son module et l'audit associé. Une suite
d'interpréteur réussie n'établit pas la prise en charge native ni celle de
Windows. En particulier :

* La couche fichier Windows est incomplète. Par exemple, `core.io.file`
  sélectionne les constantes de position de fichier Windows mais dépend encore
  d'opérations sur fichiers dépourvues d'implémentation Windows. Windows dispose
  d'un itérateur de répertoires et de liaisons pour chemins larges. Leur
  comportement à l'exécution sur Windows reste non vérifié. Voir
  [les E/S de fichiers](./io.md) pour plus de détails.
* Plusieurs surfaces de `core.sys` ne sont accessibles qu'à travers
  l'interpréteur ; le chemin ahead-of-time pour les programmes qui montent un
  sous-module de la bibliothèque standard est une question distincte à laquelle
  cette page ne répond pas.

:::

## Types communs {#common-types}

`OSError` expose les données d'échec brutes de la plateforme via ses champs
publics `code` et `message`. `OSError.from_code(code)` construit une erreur à
partir d'un code natif ; `OSError.new(code, message)` conserve un message de
diagnostic fourni. `kind()` renvoie une catégorie `OSErrorKind` pour la cible
de compilation. Le type de catégorie est disponible depuis `core.sys.error` et
`core.sys.common`.

La classification utilise les constantes errno Linux, errno macOS ou WinError
Windows, y compris les erreurs Winsock dans le domaine Windows. Des entiers
égaux provenant de systèmes différents ne désignent pas nécessairement la même
défaillance. `would_block()` et `interrupted()` utilisent cette classification
spécifique à la cible. Les codes non reconnus et les cibles sans table de
classification déclarée produisent `OSErrorKind.Unknown` ; le code `Int`
d'origine et le message restent disponibles. Le texte de diagnostic ne détermine
pas la catégorie.

| Type | Signification |
|------|---------------|
| `OSError` | `code: Int` natif et `message: Text`, avec classification portable via `kind()`. |
| `FileDesc` | Type distinct encapsulant un descripteur de fichier `Int`. |
| `IOVec` | Une adresse de tampon d'octets et une longueur pour les E/S vectorisées. |
| `PageSize` | Alias de `USize`. |
| `MemProt` | Permissions de lecture, écriture et exécution. Utilisez `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` ou `READ_WRITE_EXEC` sur `MemProt`. |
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

Enveloppes d'appels système indépendantes de la plateforme qui répartissent vers
`sys.linux` / `sys.darwin` / `sys.windows` sous une signature unique. C'est la
forme qu'appellent effectivement les modules de la stdlib en pur Verum
(`core.database.sqlite`, `core.security.aead`, `core.io.file`).

```verum
// E/S de fichiers — toutes positionnelles, ne perturbent pas le décalage du fd
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Métadonnées de fichier
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Durabilité
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC sur macOS, fdatasync sur Linux
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Verrous consultatifs par plage d'octets (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Aléa cryptographique — getrandom / SecRandomCopyBytes / BCryptGenRandom
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Toutes les enveloppes portent `IntrinsicHint.RequiresPermission` ; la
vérification des capacités incombe à l'appelant (généralement via
`sys.permissions`). Les erreurs sont des **`OSError` typées** avec l'errno
brut et un message localisé.

## Alignement sur page {#page-alignment}

```verum
fn page_align_up(x: Int) -> Int
fn page_align_down(x: Int) -> Int
fn is_page_aligned(x: Int) -> Bool
```

---

## Mémoire OS {#os-memory}

`mmap` / `VirtualAlloc` directs (en contournant le CBGR) :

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

Ces fonctions sous-tendent l'allocateur par segments dans `mem`.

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

### TLS (stockage local au thread) {#tls-thread-local-storage}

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

Le code utilisateur interagit avec ceci via `provide` / `using` — voir
[Langage → système de contextes](/fr/docs/language/context-system).

### `core.sys.context_ops` — surface brute TLS + DI V-LLSI {#core-sys-contextops-raw-v-llsi-tls-di-surface}

Les fines enveloppes de `core.sys.context_ops` se situent une couche en dessous
de l'API typée `ctx_*` ci-dessus. Elles prennent un emplacement ou un `type_id`
brut indexé par `Int` et le transmettent directement à l'intrinsèque
d'interpréteur / AOT sous-jacent. N'utilisez cette surface que depuis le code
d'implémentation du runtime ; le code utilisateur doit privilégier la famille
typée `ctx_*`.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // plafond de l'arène par thread V-LLSI

public fn tls_get(slot: Int) -> Int                    // lit l'emplacement TLS
public fn tls_set(slot: Int, value: Int)               // écrit l'emplacement TLS

public fn context_provide(type_id: Int, value: Int)    // empile une valeur DI
public fn context_get(type_id: Int) -> Int             // provide le plus récent pour type_id
public fn context_end(type_id: Int)                    // dépile le provide le plus récent

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // dépile le sommet (le Niveau 1 invoque le rappel)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // tronque la pile à depth
```

#### Contrat Niveau 0 vs Niveau 1 {#tier-0-vs-tier-1-contract}

| Opération | Niveau 0 (interpréteur) | Niveau 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | aller-retour via `state.context_stack` | aller-retour via le TCB par thread |
| `context_provide` / `context_get` / `context_end` | aller-retour via `state.context_stack` | aller-retour via le TCB par thread |
| `defer_register` / `defer_run_to` / `defer_depth` | maintient la pile `(fn_id, arg)` — suivi de profondeur exact | maintient la pile + répartition des rappels de nettoyage |
| `defer_execute` (invocation du rappel) | **non invoqué** — l'interpréteur ne peut pas synthétiser de répartition indirecte `fn(Int) -> Int` | invoqué via la mécanique de trame d'appel |

Le câblage de l'interpréteur a été finalisé dans cette branche — avant
correction, chaque intrinsèque brut ci-dessus renvoyait une constante `0`/`nil`,
laissant l'arène de contextes V-LLSI entièrement inerte sous le Niveau 0. Voir
`core-tests/sys/context_ops/audit.md` pour le rapport de conformité.

---

## Types valeur — `sys.io_engine` {#value-types-sys-ioengine}

Types valeur munis de types de raffinement utilisés par le protocole du moteur
d'E/S ci-dessous.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // toujours non négatif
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
| `d.saturating_sub(other)` | borne inférieure à `EngineDuration.ZERO` |
| `d.to_timespec()` | projection POSIX `timespec` |

### Prédicats de `Fd` {#fd-predicates}

| Méthode | Sémantique |
|---|---|
| `Fd.INVALID` | sentinelle `Fd(-1)` |
| `f.as_raw()` | accesseur `Int32` |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (panique si invalide) |

### Descripteurs standards {#standard-descriptors}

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
        -> Result<Int{>= 0}, EngineIoError>;   // implémentation par défaut sur `wait`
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
    user_data: UInt64,              // jeton propre de l'appelant, renvoyé tel quel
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

Utilisez `submit_one(op, user_data)` pour transmettre une opération à un pilote.
Pour un lot, `submit(ops)` emprunte de manière mutable une tranche d'opérations
et leurs étiquettes de complétion. `OpBatch.submit_to` nécessite un lot mutable.
Sa méthode `as_slice()` donne un accès en lecture seule pour inspection.

Le pilote traite le lot dans l'ordre. Un compteur de succès identifie le
préfixe accepté. Si la première opération échoue, le pilote renvoie une erreur.
Gardez chaque tampon accepté en vie jusqu'à ce que son opération se termine ou
que son annulation soit confirmée. Conservez les tampons accessibles en écriture
exclusifs pendant tout cet intervalle. L'emprunt mutable lors de la soumission
ne garantit pas à lui seul la durée de vie d'une opération en cours.

`op_timeout(ts)` prend son `TimeSpec` à deux champs par valeur.

Sur Darwin, deux opérations sans effet peuvent porter le même jeton de 64 bits.
Chacune produit une complétion distincte de zéro octet, et `user_data()` renvoie
le jeton d'origine. Le même appel d'attente peut recueillir un résultat
immédiat et un événement de temporisation du noyau. La complétion générique de
lecture et d'écriture sur Darwin utilise encore des notifications de
disponibilité. Utilisez les API de lecture et d'écriture sur descripteur lorsque
vous avez besoin des octets transférés.

`create_io_engine` prend une profondeur de file et renvoie `some E: IOEngine`.

Sélection par plateforme :

- **Linux** : `IoUringDriver` (repli : `EpollDriver`)
- **macOS** : `KqueueDriver`
- **Windows** : `IocpDriver`

`op_read(fd, buffer, offset)` et `op_write(fd, buffer, offset)` préservent le
décalage d'octets signé. Passez `-1` pour avancer à partir de la position
courante du fichier, `0` pour commencer au début, ou un décalage positif pour
une E/S positionnelle. Les deux constructeurs rejettent les décalages
inférieurs à `-1`.

Sur macOS, `KqueueDriver.add_read_oneshot(fd, token)` enregistre une
notification de disponibilité unique. `add_timer(id, milliseconds, token,
oneshot)` enregistre un temporisateur. `poll(0)` revient immédiatement, un
délai positif est mesuré en millisecondes et un délai négatif attend
indéfiniment. Lisez `get_event(i)` pour les indices inférieurs au compteur
renvoyé. La complétion transporte le jeton 64 bits d'origine. `close()` libère
le descripteur et la destruction d'un pilote actif le ferme également. Un
descripteur lisible nécessite toujours une lecture pour transférer ses octets.

`create_io_engine` convertit les échecs d'initialisation du backend en
`EngineIoError`. Utilisez `EngineIoError.from_os(error)` pour une `OSError`, ou
`EngineIoError.from_os_code(code)` pour un code `Int` natif de la cible de
compilation. Aucune des deux conversions ne réduit le code vers `Int32`.

Les catégories connues restent structurées ; les erreurs sans catégorie
portable conservent leur code OS et leur message de diagnostic dans `Other`.
Linux essaie `epoll` lorsque l'initialisation d'`io_uring` échoue et renvoie
l'erreur `epoll` si ce repli échoue également. La fabrique ne conserve pas les
deux échecs.

Ces convertisseurs interprètent des codes errno ou WinError, pas des valeurs
NTSTATUS. Le chemin de complétion IOCP Windows nécessite encore une traduction
NTSTATUS correcte et des compteurs d'octets de complétion pleine largeur ; la
prise en charge de la classification portable des erreurs n'établit pas la
correction de ce backend de complétion.

---

## Surveillance du système de fichiers — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Surveillance native et événementielle du système de fichiers s'appuyant sur le
mécanisme noyau de chaque plateforme :

| Plateforme | Backend |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (appels système directs `inotify_init1` + `inotify_add_watch`) |
| Windows | `ReadDirectoryChangesW` (overlapped + WaitForMultipleObjects) |

Latence inférieure à la milliseconde, pilotée par le noyau ; aucun surcoût de
scrutation.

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

    /// Ajoute un chemin à l'ensemble surveillé. Le même chemin peut être
    /// ajouté plusieurs fois ; les événements se déclenchent une fois par enregistrement.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Retire une surveillance ajoutée précédemment. Retirer un chemin qui
    /// n'a jamais été ajouté renvoie `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Attend le ou les prochains événements. Une LISTE VIDE signifie que le
    /// délai est expiré, pas une erreur. Délai en millisecondes ; `-1` bloque
    /// indéfiniment.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

Il n'y a ni `.watch()`, ni `.recv()`, ni `.recv_with_timeout()` — l'ensemble
surveillé est géré avec `add`/`remove` et les événements sont drainés par
`wait`, qui renvoie une LISTE car un seul réveil du noyau peut en transporter
plusieurs. Une attente bornée est `wait(ms)` ; une attente bloquante est
`wait(-1)`.

:::caution{title="Ne s'exécute pas encore au Niveau 0"}
`FsWatcher.new()` panique sous l'interpréteur avant même toute activité sur le
système de fichiers :

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Les types fonctionnent — `FsEventKind` et `FsEvent` se construisent, se
filtrent par motifs et font des allers-retours — tout comme le reste de la
couche `sys` autour, ce qui rend la défaillance facile à manquer : lire et
écrire des fichiers via `io.file` fonctionne dans le même programme. La
signature ci-dessus est ce que déclare `core/`, et ce contre quoi une
compilation AOT compile ; considérez le comportement à l'exécution comme non
vérifié tant que cet encadré reste présent.
:::

---

## Verrous de fichiers par plage d'octets — `sys.locking` {#byte-range-file-locks-sys-locking}

Enveloppe typée de haut niveau autour des primitives `fcntl` / `LockFileEx`
propres à chaque plateforme dans `sys.common`. La surface exposée à
l'utilisateur exprime le cycle de vie via un `LockHandle` affine qui consomme
son récepteur lors de `.unlock()` — la libération sans déverrouillage
explicite est également sûre (gérée par `Drop`).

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

Le protocole de verrouillage SQLite à 5 états (SHARED / RESERVED / PENDING /
EXCLUSIVE) est construit par-dessus ces primitives dans
`core.database.sqlite.native.l0_vfs.locking`. Consultatif uniquement sur
POSIX ; obligatoire sur Windows ; NFS non pris en charge.

---

## Persistance sûre en cas de panne — `sys.durability` {#crash-safe-persistence-sys-durability}

Surface de réexportation nommée par intention au-dessus des primitives de
durabilité dans `sys.common`. Les appelants préfèrent `mount
core.sys.durability.{full_fsync, sync_directory}` plutôt que d'aller puiser
dans l'espace de noms commun fourre-tout, afin que l'intention soit visible au
point d'importation.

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

// `SysInitPanicInfo`, qui porte la localisation sous forme de trois champs
// simples plutôt que d'un `SourceLocation`. Il n'y a pas d'identifiant de thread.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

Les branches d'erreur nomment le sous-système qui n'a pas pu démarrer, chacune
avec un `reason` — il n'existe ni `InvalidConfig` ni `PlatformError`. La
fonction `panic_impl` ne revient jamais.

La fonction non sûre `core.sys.init.set_panic_handler` prend un rappel. Le
rappel reçoit `&SysInitPanicInfo`, renvoie `()` et ne doit jamais paniquer.
Le compilateur vérifie que le rappel s'exécute de manière synchrone et que la
destruction de chaque valeur capturée peut s'achever sans suspension.

Une enveloppe qui accepte un `fn(&SysInitPanicInfo)` arbitraire perd la
garantie sur les valeurs capturées. Transmettre ce paramètre à
`set_panic_handler` échoue même à l'intérieur d'un bloc `unsafe`. Passez
directement une fonction synchrone nommée ou enregistrez une fermeture dont le
compilateur peut vérifier les captures.

---

## Opérations temporelles — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` est la couche au niveau des appels système sur laquelle
repose [`core.time`](/fr/docs/stdlib/time). Deux types enregistrement et une
petite surface de fonctions libres acheminent vers trois fonctions brutes
décorées par `@intrinsic` (`__time_monotonic_nanos_raw`,
`__time_sleep_nanos_raw`, `__time_now_ms_raw`) dont l'exécution est
implémentée dans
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
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Lecture d'horloge monotone — non négative, non décroissante entre appels séquentiels. POSIX `clock_gettime(CLOCK_MONOTONIC)` / équivalent. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, exprimé sous forme de Duration. |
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

Voir [le tableau de statut des modules ci-dessous](#module-status) pour le
nombre actuel de tests au vert et les défauts bloquants. La surface d'API
arithmétique (`SysTimeOpsDuration.from_*` / `as_*` / `zero`) est stable aussi
bien dans l'interpréteur qu'en AOT. Chaque API touchant à l'horloge
(`SysTimeOpsInstant.now`, `sleep_*`, `wall_clock_ms`) est actuellement
conditionnée par le défaut de propagation de montage d'intrinsèques mis en
évidence par la suite de ce module, audité dans
`core-tests/sys/time_ops/audit.md`.

---

## Opérations sur les fichiers — `sys.file_ops` {#file-operations-sys-fileops}

Fine couche Verum au-dessus des appels système POSIX canoniques sur les
fichiers. Le newtype `OpenMode` regroupe les motifs binaires canoniques des
drapeaux `O_*` afin que les appelants n'aient pas à importer directement des
constantes propres à la plateforme.

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // None si ENOENT
public fn write_file(path: Text, content: Text) -> Bool  // true en cas de succès
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // false si absent
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // sentinelle -1
```

Le contrat d'erreur est volontairement simplifié à cette couche — l'appelant
reçoit un `Maybe` ou un `Bool` et doit consulter `errno` séparément si une
propagation structurée des erreurs est requise. `core.io.fs` est la forme de
plus haut niveau qui passe par `Result<T, OSError>`.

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
    public fn read_stdout(&self) -> Text  // "" lorsque stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<Child>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` et `arg_count()` exposent la même invocation que `core.base.env`.
Utilisez `core.base.env.arg(i)` pour un accès indexé optionnel. Utilisez
`arg_unchecked(i)` lorsque l'appelant a établi `0 <= i < arg_count()`. Un
indice hors bornes interrompt l'exécution.

Le point d'entrée bas niveau `init_process_args(argc, argv)` dans
`core.sys.common` et son API de transfert `core.base.env` sont non sûrs. Il
accepte la table d'arguments `*const *const Byte` détenue par l'OS, pas une
référence gérée. L'appelant doit l'initialiser une fois avant de démarrer
d'autres threads et maintenir la table ainsi que ses chaînes terminées par
NUL en vie pendant toute la durée de vie du processus. Les accesseurs bruts
d'arguments et d'environnement préservent ce contrat de propriété ; ils ne
prolongent pas la durée de vie d'un tampon local. Sur macOS,
`core.sys.darwin.libsystem.process_environment()` lit la table
d'environnement du processus ; les appelants doivent synchroniser l'accès
avec les modifications de cet environnement.

---

## TCP / UDP brut — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Types de sockets de repli uniquement FFI. L'API riche destinée à
l'utilisateur réside dans [`core.net.tcp` / `core.net.udp`](/fr/docs/stdlib/net)
— `RawTcpStream`, `RawTcpListener`, `RawUdpSocket` sont ici les formes brutes
que le code utilisateur NE DOIT PAS utiliser sauf pour contourner
explicitement la frontière asynchrone de `IoEngine` (par exemple dans des
harnais de test bas niveau).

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
`TcpStream` / `TcpListener` / `UdpSocket` masquaient silencieusement l'API
riche `core.net.*` et cassaient la résolution de la méthode `addr.port()`.

---

## Statut des modules {#module-status}

Chaque module `core.sys.*` porte un statut de conformité explicite afin que
vous sachiez sur quoi vous pouvez compter aujourd'hui par rapport à ce qui est
encore en cours. Le statut est la table de vérité sur la surface d'API du
module telle qu'exercée par `core-tests/sys/<module>/` sous `verum test
--interp` (Niveau 0, interpréteur VBC) et `verum test --aot` (Niveau 2,
LLVM AOT).

| Statut | Signification |
|---|---|
| **complete** | Tout ce qu'exige **stable**, plus la barre de couverture fixée par l'inventaire de conformité pour sa note maximale : lois algébriques figées par des tests basés sur les propriétés, intégration inter-stdlib vérifiée, et conclusions de l'audit du module corrigées ou acheminées. Un module **stable** passe à **complete** lorsque celles-ci aboutissent — les deux ne sont pas synonymes. |
| **stable** | Chaque méthode publique est testée en conformité. Lois algébriques figées par des tests de propriétés exhaustifs ou sur grand domaine. Intégration inter-stdlib vérifiée. L'interpréteur et l'AOT s'accordent sur chaque test. Sûr pour une utilisation en production. |
| **partial** | Un sous-ensemble de l'API publique est testé en conformité. Le reste est exercé dans `regression_test.vr` via des tests `@ignore` (ou de contournement) figeant les défauts spécifiques qui bloquent la couverture. La surface d'API non ignorée est sûre ; tout le reste est documenté par module sous « Défauts ouverts ». |
| **regression-only** | Le module est bloqué par des défauts en amont de la stdlib ou du langage. Les tests d'API publique ne passent pas encore — seules des régressions `@ignore` existent pour verrouiller les formes de bogues. À éviter en production jusqu'à promotion. |
| **undocumented** | La documentation de cette référence fait autorité, mais le module n'a pas encore été routé dans la suite de conformité `core-tests/`. La page actuelle est un instantané au mieux du source ; elle peut diverger du comportement à l'exécution. |
| **unverified** | La suite de conformité n'a pas été exécutée sur ce module, donc rien sur sa ligne n'est une mesure. Distinct de **undocumented** : le module EST routé dans `core-tests/`, mais aucun résultat n'a été enregistré depuis la vérification de vivacité qui a commencé à en exiger un. |

| Module | Statut | Suite de conformité |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — la surface au niveau des types est couverte : `PAGE_SIZE`, les utilitaires d'alignement sur page, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysContextError`, `FcntlLockKind` et les familles de constantes `ACCESS_*` / `SEEK_*` / `F_*LCK`, plus les limites d'emplacements de contexte. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — les suites unitaires, de propriétés et de régression couvrent chaque alias ABI C (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) faisant l'aller-retour via la construction de tuple-newtype et les sentinelles `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR`. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — les suites unitaires, de propriétés, d'intégration et de régression sont toutes couvertes. La suite de propriétés balaie les allers-retours bit unique, masque, masque de champ et extraction-insertion. L'appel d'une fonction libre à travers une frontière de module renvoie ici une vraie valeur, ce qui n'était pas le cas auparavant. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — les cinq variantes de `BarrierKind` et leur répartition, `compiler_barrier`/`dmb`, les lois de champ de bits de `MemoryFlags` (bit unique puissance de deux, disjonction deux à deux, OR combine en l'union, auto-OR idempotent) et `MemoryRegion.end`/`.contains` sur le début, le milieu, la fin exclue et en dessous du début, tout est au vert sous `--interp`. La moitié `BarrierKind` était silencieusement fausse jusqu'à récemment et la façon dont elle était fausse mérite d'être connue : un `match` dont aucune branche ne correspondait retombait sur la DERNIÈRE branche, de sorte qu'une vérification ne construisant qu'une seule variante passait. Le garde-fou asserte désormais la paire — la même valeur confrontée à sa branche en premier et à sa branche en dernier — car seule cette paire distingue une vraie correspondance d'étiquette d'une chute par défaut. Les constantes `MemoryFlags` et les utilitaires `MemoryRegion` qui les consomment restent bloqués par la lacune du vérificateur de types `TypeName.CONST.0`, la même que rencontre `FileDesc.STDIN`. `MmioRegister<T, MODE>` et l'état fantôme `VerifiedRegister` sont différés : ils nécessitent une véritable fixture mappée en mémoire. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` prend en charge les mises à jour d'état non bloquantes, les emprunts exclusifs et la détection d'une mise à jour échouée. `CriticalSection` en environnement hébergé laisse le masque d'interruption matériel sous le contrôle de l'OS. [Suite de conformité Interrupt](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — l'API arithmétique (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) est au vert sous l'interpréteur et en compilation ahead-of-time, et l'API d'horloge (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) est au vert après un correctif qui a remplacé une dépendance codée en dur par une propagation réelle. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — motifs binaires OpenMode (read=0 / write=0x301 / append=0x409 / create=0x241 / read_write=2) + chemins de sentinelle d'erreur (chemin manquant → None / -1 / false) figés de bout en bout. A remplacé l'obsolète `mount super.raw.*` (qui pointait vers `core/sys/raw.vr` supprimé après migration) par le canonique `mount core.intrinsics.runtime.os.{__file_*_raw}`. Avant correctif, chaque appel `__file_*_raw` compilait silencieusement vers un bouchon de panique permissif. L'aller-retour nominal (écriture→lecture du même contenu) est différé à la suite d'intégration avec fixture tmpdir. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — les noms canoniques `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, évitant le masquage de `core.net.*`), l'aller-retour sur fd et `connect` renvoyant `None` sur les ports non routables sont couverts. Les allers-retours sur sockets réels restent différés en attente d'une paire de fixtures. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — cohérence ProcessExitStatus.success ↔ code==0 + court-circuit sur fd invalide de Child + args/arg_count figés. Même correctif architectural. Le chemin nominal spawn / run est différé (nécessite une fixture portable en CI). |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — suites unitaires, de propriétés, d'intégration et de régression. Construction de l'enregistrement SpawnResult + identité de projection de chaque champ sur 8 configurations de capture (triplets Bool $2^3$) ; disjonction de la sentinelle fd -1 par rapport aux fds valides ; trichotomie de pid de fork(2) via un ADT ForkOutcome personnalisé ; itération de flotte SpawnResult × List<SpawnResult> + entonnoir d'erreur Result<SpawnResult, Text> + répartition CaptureMode à 4 variantes + élévation Maybe<SpawnResult>. La surface d'appels système réels (native_spawn / native_kill / native_fd_write_all / native_fd_read_chunk) + chemin Windows est différée. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, l'aller-retour `tls_set`/`tls_get`, le triplet DI `context_provide`/`context_get`/`context_end` et le suivi `defer_depth` sont figés de bout en bout et au vert sous `--interp`. L'aller-retour est vérifié aux deux polarités : un emplacement écrit via l'enveloppe restitue sa valeur à la relecture, et un emplacement que rien n'a écrit reste lu comme absent. Cette seconde moitié compte parce que toute la surface était autrefois sans effet pour ses appelants — la valeur était enregistrée dans la trame de pile de l'enveloppe stdlib ayant appelé l'intrinsèque, pas dans la portée où l'utilisateur avait écrit l'appel, de sorte que le retour de `tls_set` la supprimait. Un contexte écrit via cette surface vit désormais jusqu'à ce qu'il soit explicitement terminé ou écrasé, ce que fait la table d'emplacements TLS de la plateforme sous AOT, où le retour d'une fonction n'efface pas un emplacement. L'invocation du rappel `defer_execute` reste différée au Niveau 1 : l'interpréteur devrait synthétiser une répartition indirecte pour un pointeur `fn(Int) -> Int` arbitraire. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — l'interpréteur macOS délivre de vrais signaux aux rappels de processus et aux enregistrements bornés à une portée. L'exécutable macOS natif prend également en charge les dispositions ignorées et par défaut. [Gestion des signaux](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — FsEventKind à 5 variantes (Created/Modified/Deleted/Renamed/AttribChanged) + implémentation Clone + aller-retour d'enregistrement FsEvent figés. La suite d'intégration ajoute la répartition exhaustive sur 5 variantes + le prédicat `is_content_mutation` (Created/Modified/Deleted vs Renamed/AttribChanged) + la réduction `events.iter().filter(content_mutation).count()` sur List<FsEvent> + l'identité d'aller-retour de motif de variante. FsWatcher.new() / add / remove / wait ne sont PAS couverts, et la raison n'est pas une fixture manquante : `FsWatcher.new()` panique sous l'interpréteur avec un bouchon inter-modules non résolu avant d'atteindre toute activité sur le système de fichiers. Mesuré ; voir l'encadré d'avertissement ci-dessus. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — algèbre d'anneau de EngineDuration (mise à l'échelle from/as, addition/soustraction saturantes, lois d'identité) + partition de Fd (valid ↔ raw >= 0) + Fd.INVALID = -1 + enregistrement TimeSpec figés de bout en bout. La suite d'intégration ajoute le bornage saturating_add à MAX + l'aller-retour EngineDuration ↔ TimeSpec sur des valeurs composées inférieures à la seconde + l'entonnoir Fd × Maybe open(2) + le motif EngineDuration max-via-fold sur List + l'élévation TimeSpec via filtrage par motif sur Maybe. Aller-retour du protocole IOEngine + CompletionOp à 18 variantes + validation de raffinement Port/BoundPort + RawSocketAddr V4/V6 différés. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — InitError à 6 variantes (TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized) + lois Eq (réflexivité / symétrie / sensible à la charge utile) + contenu de .message figés. `verum_init` / `verum_shutdown` / `panic_impl` différés (phase d'amorçage + de terminaison ; hors du champ des tests intra-processus). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — les réexportations nommées par intention (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) se résolvent via la chaîne `public mount core.sys.common.X`. L'entonnoir d'erreur (`Result<(), OSError>` sur fd invalide) est figé sur full_fsync + data_only_fsync avec le balayage des fds invalides. Aller-retour nominal + pread/pwrite/sync_directory avec tranches d'octets CBGR différés. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — les contrats de données `FileLockKind`, `LockRegion` et `LockError` sont couverts. Les lois de région incluent la réflexivité, la symétrie, la disjonction, l'adjacence, le chevauchement d'un seul octet et la sentinelle EOF `-1`. Les allers-retours réels `try_lock`/`unlock` nécessitent une fixture fd. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — valeurs errno BSD canoniques (`EAGAIN=35`, `EWOULDBLOCK` aliasé, `ENOENT=2` universel), prédicats classificateurs avec disjonction et vérifications totales sur `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — constantes POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), algèbre de puissances de deux de `PROT_*`, partition `SEEK`, et drapeaux propres à Darwin (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`). FFI réel différé. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*` (`0..=14`, `KERN_ABORTED=14`), `VM_PROT_*` puissance de deux sur 3 bits (`DEFAULT=READ\|WRITE=3`, `ALL=7`), et vérifications de largeur de `KernReturn(Int32)`. FFI Mach réel différé. |
| **`darwin/thread`** | **partial** | Sur macOS natif, `DarwinThread.spawn` exécute un rappel synchrone sur un nouveau pthread doté de son propre TLS. L'appelant doit maintenir l'argument opaque valide pendant que le travailleur l'utilise. `join()` renvoie le résultat du travailleur, et un second join renvoie `DarwinThreadError.AlreadyJoined`. Un rappel avec captures renvoie `DarwinThreadError.CapturedCallback` avant la création du thread. L'interpréteur signale que l'exécution de pthreads isolés n'est pas prise en charge. [Suite de conformité](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — constantes `CLOCK_*_ID` (`MONOTONIC=6`, distinct de `1` sous Linux), distinction deux à deux et bornes de plage noyau. Lecteurs d'horloge réels différés. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — chaque pthread possède un bloc de contrôle précédé d'une page native protégée. `guard_page_size()` renvoie la taille de page signalée par libSystem. La création et la consultation exposent des pointeurs bruts valides sur le thread appelant jusqu'au nettoyage ou à la sortie du thread. `get_tid_fast()` lit l'identifiant de thread noyau mis en cache depuis ce mappage. Il renvoie `None` avant l'initialisation et après le nettoyage. Les zéros d'emplacement de contexte représentent des liaisons vides. La suite de conformité couvre la taille de page, les limites d'emplacements et de profondeur, ainsi que les huit variantes de `SysTlsError`. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — variantes `DarwinIoDriverError` et `DarwinIoOpKind`, `from_errno`, `is_retryable`, et `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`. La disponibilité est vérifiée avec un vrai tube, des temporisateurs uniques et un enregistrement rejeté. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — équivalence de chemin parapluie à travers `libsystem`, `mach`, `errno`, `tls`, `io`, `thread` et `time`. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11` (distinct de `35` sous Darwin), `EWOULDBLOCK≡EAGAIN`, distinction de la séquence bas-POSIX `1..=30`, et disjonction des prédicats. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*` (`1`/`2`/`4`), `MAP_*` propres à Linux (`MAP_ANON=0x20`, `MAP_ANONYMOUS≡MAP_ANON`), et distinction deux à deux. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — identifiants d'horloge Linux (`REALTIME=0`, `MONOTONIC=1`, `BOOTTIME=7`, `TAI=11`) et distinction deux à deux. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — constantes de vecteur auxiliaire `AT_*` (`NULL=0`, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33`) et identifiants consécutifs UID/EUID/GID/EGID. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — drapeaux `CLONE_*` (`VM=0x100`..`NEWPID=0x20000000`), `SIGCHLD=17`, et disjonction des puissances de deux deux à deux. `clone(2)` réel différé. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — opérations `arch_prctl` (`SET_GS=0x1001`..`GET_GS=0x1004`), `TLS_ALIGN=64`, `STACK_GUARD_MAGIC`, et `MAX_CONTEXT_SLOTS=256`. TCB réel différé. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — constantes `SETUP` / `ENTER` / `REGISTER` d'`io_uring` et drapeaux binaires. Anneau `io_uring` réel différé. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — constantes ABI invariantes selon l'architecture (`TIOCGWINSZ`, opérations `fcntl`, `FD_CLOEXEC`, `O_NONBLOCK`, drapeaux wait, opérations futex). Numéros `SYS_*` et `syscall6` brut différés. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — numéros `SYS_*` aarch64 (`READ=63`, `WRITE=64`, `CLOSE=57`, `OPENAT2=437`, bloc consécutif lecture/écriture, `SYS_FSYNC+1=SYS_FDATASYNC`). Valeurs x86_64 conditionnées. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — disjonction `PROT_*`/`MAP_*`, `MAP_ANON≡MAP_ANONYMOUS`, classification `errno`, distinction `CLOCK_*`, et vérifications de divergence multiplateforme. La validation AOT requiert une cible Linux (`@cfg(target_os="linux")`). |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — ADT `BpfError` à 8 variantes (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`), `Display`, lois `Eq`, entonnoirs d'agrégation et répartition par classe d'erreur sensible à errno. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — chargeur de cartes `SYS_BPF` en Verum pur ; l'injectivité du discriminant `MapType` et les étiquettes filaires, les bornes `MapConfig`, les champs de descripteur et les formes de tampons résultat/valeur sont couverts. Le CRUD d'appel système `bpf(2)` en direct requiert un hôte Linux doté des permissions BPF. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — chargeur et outil d'attachement de programmes `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` en Verum pur (UAPI `<linux/bpf.h>` x86_64 et aarch64, zéro libc, zéro couche intermédiaire C) ; les discriminants `ProgramType` et `AttachType`, les allers-retours de bytecode et de descripteur, les fds de lien/programme distincts, les champs de licence et les formes de résultats vérificateur/erreur sont couverts. Le chargement et l'attachement en direct requièrent un hôte Linux. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — contrats de données de réexportation parapluie et assemblage de programmes, cartes et liens XDP/TC/socket-filter/tracepoint/kprobe/cgroup en Verum pur sont couverts. `load_program`, l'attachement et les opérations sur cartes en direct requièrent un hôte Linux. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — constantes `NTSTATUS` couvrant les quatre domaines de sévérité, répartition par bit de sévérité (`is_success` / `is_information` / `is_warning` / `is_error`), accesseurs de champ de bits (`code` / `facility` / `status_code`), `to_win32_error`, `name()`, et classificateurs retry/not-found/access-denied. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — constantes Win32 (`MEM_*`, `PAGE_*`, `FILE_*`, `CREATE_*`, `OPEN_*`, `ERROR_*`, `WAIT_*`, descripteurs standards, `TLS_OUT_OF_INDEXES`) et disjonction des masques de bits. Liaisons FFI (`CreateFileW`, `ReadFile`, `WaitForSingleObject`, …) différées à l'exécuteur Windows. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — newtype `Handle`, drapeaux d'attributs d'objet `OBJ_*`, constantes de masque d'accès standards et `FILE_*`, et codes de disposition `NtCreateFile`. Liaisons FFI `Nt*` différées à l'exécuteur Windows. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`, `CONTEXT_STACK_DEPTH=8`, `TCB_MAGIC`, constantes de pile/page de garde, et ADT `WindowsTlsError` à 8 variantes avec `Display`. Allocation TCB et `TlsAlloc` différées à l'exécuteur Windows. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — constantes d'échelle temporelle, `WINDOWS_EPOCH_OFFSET`, et arithmétique et conversions de `WindowsDuration`. `WindowsInstant` (`QueryPerformanceCounter`), `sleep` et `system_time` différés à l'exécuteur Windows. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`, constantes d'état `Once`, et ADT `WindowsThreadError` à 11 variantes avec `message()`. Primitives de thread/synchronisation en direct différées à l'exécuteur Windows. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — constantes de socket Windows (`AF_INET6=23`, `SOL_SOCKET=0xFFFF`, `SO_ERROR=0x1007`, `INVALID_SOCKET`) et agencements `WindowsSockaddrIn` / `WindowsSockaddrIn6`. Liaisons FFI `ws2_32.dll` différées à l'exécuteur Windows. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`, constantes de délai d'attente et allers-retours `WindowsIoToken`. `IocpDriver` et opérations d'E/S asynchrones différés à l'exécuteur Windows. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — 21 tests unitaires. Accessibilité parapluie + préservation de valeurs à travers les 8 sous-modules Windows — chaque réexportation documentée (NtStatus + STATUS_* / constantes Handle kernel32 + GENERIC_/CREATE_/INFINITE/WAIT_/STD_*/INVALID_HANDLE_VALUE / constantes TLS / échelle de temps / catalogue de divergence de compatibilité POSIX winsock) se résout à la compilation et produit la valeur attendue à l'exécution. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — suites unitaires, de propriétés, d'intégration et de régression. Arithmétique de pointeur incrémental de StackAllocator (arrondi d'alignement, allocations séquentielles, sentinelle OOM renvoyant 0, sémantique de réinitialisation) + invariant `used() + remaining() == capacity()` + décroissance monotone de remaining + contrat d'alignement relatif à la base du tampon + garde-fou de classe de défaut « OOM n'avance PAS le décalage ». Invariants vide/plein/len de RingBuffer sur capacités positives + nulle. Répartition exhaustive sur 3 variantes de PanicAction. Intégration : entonnoir OOM Maybe<Int> + motif de table de structures de chargeur d'amorçage + coexistence de deux allocateurs indépendants + ordre croissant de collecte de pointeurs List<Int>. Push/pop MMIO volatil + chemins conditionnés par `@cfg(runtime="embedded")` (set_panic_action / embedded_panic / gestionnaire Custom) différés à vcs/specs/L0-critical/embedded/. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — suites unitaires, de propriétés, d'intégration et de régression. Identité de block_on sur les bornes Int/Text/Bool/Int.max/Int.min ; identité d'exécution en ligne de spawn_sync sur 3 formes de fonction ; cycle de vie à deux états de SyncChannel<T> (Empty → Full(T) → Empty) + send sur Full préserve l'existant (garde-fou de classe de défaut) + recv sur Empty vaut None + alternance sur N cycles revient à Empty ; balayage d'identité de charge utile de NoOpMutex<T> sur le domaine Int + lock/unlock préserve la valeur. Intégration : pipeline producteur/consommateur SyncChannel drainant List<Int> dans un accumulateur + collecte des éléments reçus dans List + motif de retransmission sur 8 cycles ; charge utile d'enregistrement personnalisé NoOpMutex<IntPair>. Vérification de la porte de mode de compilation `@cfg(runtime="none")` + rejet à la compilation de select!/channels différés à vcs/specs/L0-critical/. |
| `mod.vr` (parapluie)| **complete** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — suites unitaires, de propriétés, d'intégration et de régression. Lois d'équivalence de chemin : PAGE_SIZE ↔ common.PAGE_SIZE / MAX_CONTEXT_SLOTS ↔ common.MAX_CONTEXT_SLOTS / CONTEXT_STACK_DEPTH ↔ common.CONTEXT_STACK_DEPTH / USIZE_BITS ↔ bitfield.USIZE_BITS. Invariants de constantes (PAGE_SIZE positif + puissance de deux + ≥ 4096 ; MAX_CONTEXT_SLOTS positif + puissance de deux ; USIZE_BITS multiple d'octet + ≥ 32). Préservation d'identité de type à travers les chemins parapluie + sous-module direct pour OSError, Fd, MemoryRegion, BarrierKind, MemoryFlags, InitError, TimeSpec, SysContextError, MemProt, MemoryOrdering, MapFlags. Réexportations conditionnelles par plateforme (linux/darwin/windows) + montages parapluie `@cfg(runtime=*)` différés aux specs vcs par plateforme. |

---

## Champs de bits et MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — primitives de manipulation de bits {#core-sys-bitfield-bit-manipulation-primitives}

> **Statut : regression-only**.
>
> Les 8 fonctions libres plus `field_mask` et `USIZE_BITS` sont intégrées dans
> `core/sys/bitfield.vr` et transitent par la réexportation `bitfield.{...}` de
> `core/sys/mod.vr`. L'implémentation est `pure`, `@inline(always)`, sans
> branchement sauf aux bornes documentées `width == 0` / `width >= USIZE_BITS`
> — sous monomorphisation, chaque appel se réduit à une ou deux instructions CPU
> et est éligible au repliement de constantes lorsque les arguments sont des
> constantes à la compilation.
>
> La suite de conformité est **complete** — le défaut de répartition de
> fonctions libres inter-modules est clos (voir
> [core-tests/sys/bitfield/audit.md §3.2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield/audit.md)).
> Les suites unitaires, de propriétés, d'intégration et de régression sont toutes
> au vert sous `--interp`.
>
> **AOT :** deux défauts de compilateur spécifiques à l'AOT qui bloquaient le
> module bitfield sous `verum test --aot` ont été clos — **D1**
> (`AOT-UMBRELLA-REEXPORT-1`) : les fonctions libres bitfield sont réexportées
> via le parapluie `core.sys`, et la compilation stricte (AOT) échouait à
> résoudre `mount core.sys.{extract_bits}` (`E100 unbound variable`) ; et
> **D7** (`AOT-NOT-USIZE-1`) : le NON bit-à-bit `!mask` sur un `USize` était
> rejeté par le vérificateur de types. Les deux sont corrigés dans `verum_types`
> (voir defect-class-catalogue §21/§22 — dépôt verum, `docs/architecture/defect-class-catalogue.md`).
> L'histogramme d'échecs AOT est tombé d'environ ~2000 erreurs `unbound` + 147
> `NOT` à zéro pour ces classes ; une exécution AOT complète et soutenue est en
> attente d'un environnement de compilation stable.

#### Surface d'API canonique {#canonical-api-surface}

Toutes les opérations portent sur `USize` — le mot de champ de bits natif de
la plateforme qui s'associe à la lingua franca `to_bits / from_bits` du
protocole `BitfieldElement`. Sur toute cible 64 bits, l'abaissement LLVM est
identique au bit près à `UInt64` ; sur les cibles embarquées 32 bits, `USize`
se restreint à 32 bits et les opérations suivent.

```verum
mount core.sys.bitfield;

// --- Constante de largeur en bits --------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Opérations sur un seul bit ----------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Opérations par masque ---------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Opérations sur champ ----------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Tableau des bornes {#boundary-table}

Soit `N = USIZE_BITS`. Chaque opération sur champ extrait les cas limites hors
du chemin critique afin que l'appel soit total sur `0..=N`, quelles que soient
les particularités du jeu d'instructions hôte.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (aucun champ, aucun changement) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (complet) | `value` (lecture intégrale) | `bits` (écrasement intégral) | `!0` (tous les bits à un) |

Le relèvement `width >= USIZE_BITS` existe parce que LLVM définit `shl ?, N`
comme poison lorsque `N >= bit_width` ; sur x86_64, le silicium masque en
plus le compteur de décalage à `N-1`, produisant `1 << 0 = 1` au lieu de « tous
les bits à un ». Sans ce relèvement, l'expression du chemin critique produirait
un comportement indéfini (UB) à la borne ; avec lui, chaque appel est défini.

#### Lois algébriques {#algebraic-laws}

Chaque opération porte un contrat algébrique :

| Opération | Loi |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Idempotente** : appliquer deux fois avec le même masque/indice revient à appliquer une fois. |
| `toggle_bit` | **Auto-inverse** : `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Aller-retour** : `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` pour tout `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Union disjointe** : `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)` lorsque `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Indépendance des champs adjacents** : laisse inchangé chaque bit hors de `[o, o + w)`. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` pour tout `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (la forme à un bit est la forme par masque spécialisée à un masque unitaire). Idem pour `clear_bit` ↔ `clear_bits`. |

#### Contrats de l'appelant (NON vérifiés à l'exécution) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  pour les opérations *_bit
offset + width <= USIZE_BITS    pour *_bits / extract / insert
width <= USIZE_BITS             pour field_mask / extract / insert
```

Violer ces conditions produit silencieusement la valeur poison LLVM du décalage
sous-jacent ; les calculs en aval restent définis mais erronés. Les sites
d'appel de génération de code des champs de bits prouvent ces invariants à
partir des annotations `@bits(N)` environnantes, de sorte que des vérifications
à l'exécution constitueraient un surcoût pur.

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

Ces protocoles sous-tendent les types `@bitfield` générés par le compilateur
(voir l'attribut `@bitfield` ci-dessous) :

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
`@bitfield`. Les champs d'un champ de bits ont une restriction absolue : on ne
peut pas prendre leur adresse (`&field` est interdit). Le nombre total de bits
doit s'aligner sur des frontières d'octets (ou utiliser un `@padding` explicite).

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

Utilitaires de vérification à la compilation (utilisés par l'abaissement de
`@bitfield`) :

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Défauts ouverts {#open-defects}

La suite de conformité sous `core-tests/sys/bitfield/` fige trois défauts au
niveau du langage qui empêchent la suite de passer au vert à l'exécution ;
chacun dispose de sa propre tâche sur la piste d'implémentation du langage.

| # | Défaut | Statut |
|---|---|---|
| 1 | La répartition de fonctions libres inter-modules renvoyait silencieusement `Unit`/nil à l'exécution sous l'interpréteur — cela affectait chaque site d'appel `mount X.{free_fn}` et `module.fn(args)`. | **clos** |
| 2 | `mount X.{public_const}` n'enregistre pas le nom pour la génération de code, si bien qu'une importation inter-modules d'une `public const` signale une variable non définie. Contournement : `mount X; X.CONST`. | partiel — la forme de montage nu fonctionne ; la forme sélective non |
| 3 | Des implémentations `UInt64` parallèles dans `core.math.bits` provoquaient auparavant une répartition vers la mauvaise implémentation lors de la monomorphisation. **Éliminé** en regroupant vers l'emplacement canonique unique (`core.sys.bitfield`) ; figé dans `regression_test.vr` pour empêcher toute réintroduction. | clos |
| 4 | La compilation AOT peut signaler `undefined variable: <VariantName>` pour une variante nue dans une expression de retour de la stdlib, telle que `resolution_for` dans `core/database/sqlite/native/vfs_xcurrenttime_api/clock.vr`. Qualifier la variante (`Resolution.RsSeconds`) est le contournement documenté. | Ouvert : les types de retour de déclaration doivent atteindre la recherche de variantes en position d'expression. |

Ces défauts NE SONT PAS propres à `core.sys.bitfield` — ce sont des lacunes
fondamentales au niveau du langage qui se répercutent en cascade dans chaque
module exerçant des appels de fonctions libres inter-modules. En clore l'un
quelconque débloque la couverture dans de nombreux modules en aval à la fois.

### MMIO — E/S mappées en mémoire {#mmio-memory-mapped-i-o}

```verum
// Le mode indique ce que le matériel autorise, pas comment l'accès est
// ordonné — chaque accès MMIO est volatil par construction.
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

Utilisez `volatile_load_acquire` lorsque des opérations mémoire ultérieures
doivent suivre la lecture du registre. Utilisez `volatile_store_release`
lorsque des opérations antérieures doivent précéder l'écriture du registre.
`core.sys.mmio` exporte également `BarrierKind` pour les appels à `barrier`.
L'implémentation hôte actuelle de `barrier` a un corps vide.

### Interruptions {#interrupts}

`core.sys.interrupt.InterruptCell<T>` stocke une valeur. Un rappel synchrone
passé à `try_with` prend possession de cette valeur et renvoie
`(replacement, result)`. La cellule installe le remplacement et renvoie
`Result.Ok(result)`. Le résultat peut emprunter une valeur fournie
indépendamment par l'appelant.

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

Un appel récursif ou un autre appelant tentant de mettre à jour la même
cellule reçoit immédiatement `Result.Err(InterruptCellError.Busy)`. Si le
rappel déroule la pile, la garde libère la cellule et tout accès ultérieur
renvoie `InterruptCellError.Poisoned`. Un appelant disposant d'un accès
exclusif à la cellule peut utiliser `get_mut()` pour obtenir
`Result<&mut T, InterruptCellError>`.

`with_disabled` applique la même mise à jour à l'intérieur d'une
`CriticalSection`. Sa garde sauvegarde et restaure le masque d'interruption
local sur les cibles qui implémentent le masquage matériel des interruptions.
Dans un processus hébergé, le système d'exploitation contrôle ce masque et le
verrou de la cellule sérialise les mises à jour.

---

## Verrouillage de fichiers par plage d'octets — `sys.locking` {#byte-range-file-locking-sys-locking}

Verrouillage consultatif par plage d'octets, typé et sûr vis-à-vis des
capacités. Encapsule `fcntl(F_OFD_SETLK)` sous Linux et macOS, et
`LockFileEx` sous Windows. Utilisé par [`core.database`](/fr/docs/stdlib/database)
pour implémenter le protocole de verrouillage à 5 états de SQLite.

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

// Commodités pour les verrous sur un octet (SQLite PENDING_BYTE / RESERVED_BYTE)
public fn try_lock_byte_exclusive(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
public fn try_lock_byte_shared(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
```

L'annotation **affine** sur `LockHandle` constitue la surface de sûreté : le
descripteur peut être déplacé mais pas copié, et sa destruction sans appeler
`unlock` est une erreur de compilation. Le verrou ne peut pas fuir sur le fd
sous-jacent.

Consultatif sous POSIX, obligatoire sous Windows. NFS n'est pas pris en
charge — `try_lock` sur un fd NFS remonte sous forme d'`IoError(OSError)`
plutôt que de renvoyer silencieusement « succès ».

## Persistance sûre en cas de panne — `sys.durability` {#crash-safe-persistence-sys-durability-1}

Réexportations nommées des primitives de durabilité dans `sys.common`. Le
module dédié permet aux appelants de déclarer leur intention au point
d'importation :

```verum
mount core.sys.durability.{full_fsync, sync_directory};
```

| Fonction | Comportement |
|----------|--------------|
| `full_fsync(fd)` | Linux : `fsync(fd)`. macOS : `fcntl(fd, F_FULLFSYNC)`. Windows : `FlushFileBuffers(handle)`. Ne revient qu'une fois les données sur un stockage stable — pas seulement dans le cache de pages de l'OS. |
| `sync_directory(path)` | Ouvre le répertoire en lecture seule, exécute `fsync` dessus, puis ferme. Requis sur POSIX après `rename`/`unlink`/`creat` pour que le changement de nom survive à une coupure de courant. Sans effet sous Windows (NTFS journalise les mises à jour de répertoires de façon synchrone). |

Utilisé par [`core.database`](/fr/docs/stdlib/database) entre le vidage de
trame WAL et le point de contrôle ; par [`core.io.atomic_write`](/fr/docs/stdlib/io)
pour le motif renommage-après-écriture ; et par les caches adossés à des
fichiers partout ailleurs. La distinction `F_FULLFSYNC` importe sur macOS —
un `fsync()` ordinaire sur Darwin ne vide **pas** le cache d'écriture du disque.

---

## Contrôle des permissions {#permission-gating-12-p3-2}

Chaque intrinsèque d'appel système brut (`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`) est enregistré avec le marqueur
`IntrinsicHint.RequiresPermission`. La génération de code consulte ce marqueur
pour insérer une barrière
`__permission_check(scope, target) -> Result<(), PermissionDenied>` avant le
corps de l'intrinsèque afin que les contextes sur liste de refus (scripts en
bac à sable, sous-routines à capacités atténuées) reçoivent un refus typé au
lieu d'un accès silencieux aux ressources de l'OS.

Le marqueur est appliqué au niveau du registre d'intrinsèques par deux
vérifications de garde-fou :

- Chaque intrinsèque de catégorie `Syscall` porte l'indication ; les nouveaux
  ajoutés sans elle échouent bruyamment lors de la construction du registre.
- Les intrinsèques `Time`, `Platform` et `Logging` qui portent `IoEffect` NE
  DOIVENT PAS porter `RequiresPermission`. Les soumettre à ce contrôle
  forcerait chaque `print()` et `monotonic_nanos()` à passer par le routeur de
  permissions sans aucun bénéfice de sécurité (aucune cible de ressource
  contrôlée par l'appelant).

L'insertion de la vérification côté génération de code (avec mise en cache par
paire `(scope, target)` pour un surcoût à chaud ≤ 2 ns) constitue la phase
suivante.

## Modules spécifiques à chaque plateforme {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount sys.linux;

// Appels système directs (contrôlés — tous les 7 portent IntrinsicHint.RequiresPermission)
unsafe fn syscall_raw(num: Int, a0..a5: Int) -> Int
unsafe fn syscall6(num: Int, a0..a5: Int) -> Int

// Enveloppes courantes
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

#### Chargeur eBPF Linux en Verum pur (`sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `program.vr`, `map.vr`, `error.vr`) implémente
le chargement de programmes eBPF Linux, le CRUD sur cartes (`lookup` / `update` /
`delete`) et l'attachement (XDP, TC, filtre de socket, tracepoint, kprobe et
cgroup) directement en Verum pur au-dessus des appels système bruts `SYS_BPF`,
`SYS_PERF_EVENT_OPEN` et `SYS_IOCTL`, conformément à l'UAPI `<linux/bpf.h>`
x86_64 et aarch64 — sans libc ni couche intermédiaire C/C++.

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

Les flux standards Windows résolvent `FileDesc.STDIN`, `FileDesc.STDOUT` et
`FileDesc.STDERR` avec `GetStdHandle`. Les autres descripteurs de fichiers
transportent leurs handles Win32 existants. Les lectures et écritures
synchrones passent un tampon d'octets à `ReadFile` ou `WriteFile` et signalent
le nombre d'octets fourni par Windows. Une lecture qui rencontre la fin de
fichier ou un tube rompu renvoie zéro octet.

`core.sys.windows.kernel32` importe `GetStdHandle`, `GetLastError`, `ReadFile`
et `WriteFile` depuis `kernel32.dll` avec la convention d'appel système. Il
déclare également des API de fichiers et de mémoire virtuelle telles que
`CreateFileW`, `VirtualAlloc` et `VirtualFree`. Les API de fichiers natives
telles que `NtCreateFile` sont déclarées dans `core.sys.windows.ntdll`. Le
pilote de port d'achèvement d'E/S Windows est disponible en tant que
`core.sys.windows.IocpDriver`.

---

## Runtimes alternatifs {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount sys.embedded;

// Allocateur sur pile (sans tas)
fn stack_alloc(size: Int, align: Int) -> Maybe<*mut Byte>
fn stack_reset()                                // réinitialise au repère

// Bouchons asynchrones (enveloppe synchrone)
// async {...}.await   compile vers une exécution bloquante
```

### `no_runtime` (`@cfg(runtime = "no_runtime")`) {#noruntime-cfg-runtime-noruntime}

```verum
mount sys.no_runtime;

// Toutes les opérations sur le tas renvoient None / erreur
// L'asynchrone est éliminé à la compilation
// Utilisé pour le démarrage du noyau et les chargeurs d'amorçage
```

---

## Références croisées {#cross-references}

- **[mem](/fr/docs/stdlib/mem)** — `os_alloc` alimente l'allocateur par segments.
- **[io](/fr/docs/stdlib/io)** — les opérations sur fichiers passent par `sys.file_ops`.
- **[net](/fr/docs/stdlib/net)** — TCP/UDP utilise `sys.net_ops` et le moteur d'E/S.
- **[async](/fr/docs/stdlib/async)** — l'exécuteur utilise le moteur d'E/S pour la disponibilité.
- **[intrinsics → runtime](/fr/docs/stdlib/intrinsics)** — intrinsèques bas niveau de temps, TLS et appels système.
