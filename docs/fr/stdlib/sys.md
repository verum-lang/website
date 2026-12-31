---
sidebar_position: 3
title: sys
description: "Amorçage du noyau V-LLSI — appels système directs, moteur d'E/S et abstractions de plateforme."
status: partial
status_detail: "Les liaisons d'appels système de plateforme, les passerelles temps/processus/mémoire de l'OS et les abstractions V-LLSI disposent d'une couverture partielle en interpréteur et en natif sur Linux, macOS et Windows ; les modules embarqués et no-runtime sont conditionnés à la compilation et testés séparément."
locale: "fr"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/fr/docs/stdlib/sys"
---

# `core.sys` — Amorçage du noyau V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` est l'interface OS de plus bas niveau utilisée par les modules de
plus haut niveau tels que `io`, `net`, `async` et `mem`.

**V-LLSI** = Verum Low-Level System Interface. Ses frontières d'exécution
AOT générées sont :

- **Linux** : instructions `syscall` / `svc #0` directes via `syscall_raw`.
- **macOS** : ABI stable d'Apple via `libSystem.B.dylib` (Mach + Darwin).
- **Windows** : `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime** : allocateur par incrément (`bump`), aucun appel système, bouchons pour l'asynchrone.

Il s'agit d'exigences pour le code généré, et non d'une affirmation que chaque
chemin AOT actuel y est conforme. L'interpréteur hôte peut utiliser la libc
et les bibliothèques système, sous réserve de la portabilité de la CLI et
d'une sémantique d'API cohérente. Voir [l'état sans libc AOT et la frontière de compatibilité hôte](/fr/docs/architecture/no-libc-architecture).

La plupart du code utilisateur n'importe jamais `sys` directement. Cette page
s'adresse aux auteurs de runtime, aux développeurs de pilotes et aux ingénieurs noyau.

### Choisir une surface de `core.sys` {#choosing-a-sys-surface}

| Objectif | Privilégier | Notes |
|---|---|---|
| E/S portables sur fichiers, processus, temps ou sockets dans les applications | [`core.io`](./io.md), [`core.net`](./net.md), [`core.time`](./time.md) | API de plus haut niveau bâties sur `core.sys` avec une ergonomie portable |
| Descripteurs bas niveau portables, erreurs et opérations OS encapsulées | `core.sys.common`, `core.sys.error`, `core.sys.{file,time,net,process}_ops`, `core.sys.io_engine` | Abstractions multiplateformes `FileDesc`, `OSError` / `OSErrorKind`, `IOVec` et multiplexeurs |
| Appels système propres à la plateforme, API Mach/Win32 ou eBPF Linux | `core.sys.linux.*`, `core.sys.darwin.*`, `core.sys.windows.*` | Conditionnés par `@cfg(target_os = "...")` ; consultez la couverture par plateforme ci-dessous |
| Cibles bare-metal, micrologiciels, registres MMIO ou sans runtime | `core.sys.embedded`, `core.sys.no_runtime`, `core.sys.mmio`, `core.sys.bitfield`, `core.sys.interrupt` | Exclus de la compilation hôte par défaut ; activés sous les profils bare-metal/embedded |

## Démarrage rapide {#quick-start}

Classez les codes d'erreur bruts de l'OS cible en valeurs portables `OSErrorKind` et encapsulez les descripteurs de fichiers bruts dans `FileDesc` :

```verum
mount core.sys.common.{OSError, OSErrorKind, FileDesc};

fn main() {
    // Portable classification of a raw target error code
    let custom = OSError.new(99999, "unmapped platform code");
    assert_eq(custom.code, 99999);
    assert(custom.kind() is OSErrorKind.Unknown);
    assert(!custom.would_block());
    assert(!custom.interrupted());

    // Distinct FileDesc wrapper over raw OS descriptors
    let stdout = FileDesc.from_raw(1);
    assert_eq(stdout.as_raw(), 1);
}
```

### Stratification en anneaux {#ring-layering}

| Sous-module | Anneau | Rôle |
|---|---|---|
| `core.sys` (parapluie, `common`, `error`, `cabi`, `init`, `io_engine`, `bitfield`, `mmio`, `*_ops`, `process_native`, `fs_watch`, `locking`, `durability`, `linux/*`, `darwin/*`, `windows/*`, `embedded`, `no_runtime`) | **Anneau 1 (`platform`, cohésif)** | Frontière des appels système OS, ABI, TLS et matériel (cohésif avec `core.mem`, `core.sync.atomic`, `core.intrinsics.lowlevel`, `core.simd`). |
| `core.sys.interrupt` | **Anneau 2 (`data`)** | Enveloppes `InterruptCell<T>` et `CriticalSection` construites sur `core.sync`. |
| `core.sys.signal` | **Anneau 3 (`runtime`)** | Type algébrique `Signal`, dispositions, `SignalFlag`, `SignalRegistration` et répartition des signaux sur travailleurs asynchrones (`core.signal` s'appuie directement sur ce module). |

| Domaine | Fichiers |
|---|---|
| Types communs et taxonomie d'erreurs | `common.vr`, `error.vr` (`OSErrorKind`) |
| Alias entiers FFI C-ABI | `cabi.vr` (`CInt`, `CUInt`, `CLong`, `CULong`, `CSize`, `CSSize`, `COff`, `CMode`, `CPid`, `CUid`, `CGid`, `CClockId`, `CSockLen`, `CFd`) |
| Liaisons brutes d'appels système | `core/intrinsics/runtime/os.vr` (emplacement canonique ; `core/sys/raw.vr` n'existe plus). |
| Opérations encapsulées | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (chacun monte les intrinsèques bruts depuis `core.intrinsics.runtime.os.{...}`). |
| Création native de processus sûre face au fork | `process_native.vr` (`SpawnResult`, `native_spawn`, `native_kill`, `native_fd_write_all`, `native_fd_read_chunk`) |
| Abstraction d'E/S et surveillance FS | `io_engine.vr`, `fs_watch.vr` |
| Initialisation | `init.vr` (`verum_init()`, `verum_shutdown()`, `InitError`) |
| Signaux | `signal.vr` (`Signal`, `SignalFlag`, `SignalRegistration`, `on_signal`, `ignore_signal`, `reset_signal`, `raise_signal`) |
| Contrôle matériel | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Verrouillage de fichiers par plage d'octets | `locking/mod.vr` (`LockHandle` affine RAII) |
| Persistance sûre en cas de panne | `durability.vr` (`full_fsync`, `sync_directory`) |
| Runtimes alternatifs | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (`mod.vr`, `error.vr`, `map.vr`, `program.vr` — chargeur de cartes et programmes eBPF en Verum pur directement au-dessus de `SYS_BPF`, `SYS_PERF_EVENT_OPEN` et `SYS_IOCTL`). Prend en charge x86_64 et aarch64 — les numéros d'appels système propres à l'architecture résident dans `arch.vr` et sont réexportés par `syscall.vr` ; les appels système hérités propres à x86_64 (`open`, `stat`, `mkdir`, …) sont conditionnés par `@cfg(target_arch="x86_64")`, les variantes portables `*at` (`openat`, `newfstatat`, `mkdirat`, …) étant disponibles sur les deux architectures. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `winerror.vr`, `bcrypt.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Couverture par plateforme {#platform-coverage}

`core.sys` est la couche la plus basse de la bibliothèque : de fines enveloppes
au-dessus du système d'exploitation, conditionnées par plateforme. Ce qui est
disponible dépend de la plateforme cible de compilation, et l'écart entre
plateformes est suffisamment important pour devoir être anticipé.

Le module parapluie `core.sys` ainsi que l’ensemble des modules plateforme
Linux (`core.sys.linux.*`) et Windows (`core.sys.windows.*`) réussissent
l’admission des sources sur leurs triplets cibles respectifs
(`@cfg(target_os = "linux")` et `@cfg(target_os = "windows")`) ; le
comportement à l’exécution sur les hôtes cibles est suivi séparément par module
ci-dessous.

:::caution{title="La couverture est spécifique au module et à la cible"}

Le tableau ci-dessous résume les audits de modules enregistrés ; il ne
constitue pas une révalidation multiplateforme récente. Lisez chaque ligne
en parallèle avec la page de son module et l'audit associé. Une suite
d'interpréteur réussie n'établit pas la prise en charge native ni celle de
Windows. En particulier :

* Les liaisons d'appels système Windows (`core.sys.windows.*`) et les enveloppes de
  répertoires et de chemins larges `core.io.file` / `core.io.fs` passent
  l'admission des sources `@cfg(target_os = "windows")`, mais le comportement à
  l'exécution sur des hôtes Windows reste non vérifié en CI. Voir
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
| `SysMemoryOrdering` | Énumération d'ordonnancement mémoire bas niveau dans `core.sys.common`, réexportée sous le nom `core.sys.SysMemoryOrdering` (préfixée délibérément pour ne pas masquer `core.sync.atomic.MemoryOrdering`). |

### Taxonomie portable des erreurs OS — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error` classe les codes d'erreur bruts du système d'exploitation cible (`errno` sous Linux/macOS, `WinError` Win32/Winsock sous Windows) dans l'énumération à 15 variantes `OSErrorKind` sans confondre les tables numériques entre plateformes :

| Variante | `errno` Linux / macOS | `WinError` / Winsock Windows |
|---|---|---|
| `WouldBlock` | `EAGAIN` | `ERROR_IO_PENDING`, `WSAEWOULDBLOCK` |
| `Interrupted` | `EINTR` | `WSAEINTR` |
| `NotFound` | `ENOENT` | `ERROR_FILE_NOT_FOUND`, `ERROR_PATH_NOT_FOUND` |
| `AlreadyExists` | `EEXIST` | `ERROR_FILE_EXISTS`, `ERROR_ALREADY_EXISTS` |
| `InvalidInput` | `EINVAL` | `ERROR_INVALID_PARAMETER`, `WSAEINVAL` |
| `PermissionDenied` | `EACCES`, `EPERM` | `ERROR_ACCESS_DENIED`, `WSAEACCES` |
| `ConnectionRefused` | `ECONNREFUSED` | `ERROR_CONNECTION_REFUSED`, `WSAECONNREFUSED` |
| `ConnectionReset` | `ECONNRESET` | `WSAECONNRESET` |
| `BrokenPipe` | `EPIPE` | `ERROR_BROKEN_PIPE` |
| `TimedOut` | `ETIMEDOUT`, `ETIME` | `ERROR_SEM_TIMEOUT`, `WAIT_TIMEOUT`, `ERROR_TIMEOUT`, `WSAETIMEDOUT` |
| `NotSupported` | `ENOSYS`, `ENOTSUP`, `EOPNOTSUPP` | `ERROR_NOT_SUPPORTED`, `WSAEOPNOTSUPP` |
| `Cancelled` | `ECANCELED` | `ERROR_OPERATION_ABORTED` |
| `NotConnected` | `ENOTCONN` | `WSAENOTCONN` |
| `EndOfFile` | — | `ERROR_HANDLE_EOF` |
| `Unknown` | Tout autre code ou cible non déclarée | Tout autre code |

### Alias entiers C-ABI — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

Chaque bloc `extern` dans `core/sys/{linux,darwin,windows}` utilise les nouveaux types tuples à largeur bornée de `core.sys.cabi` plutôt que le type naturel `Int` sur 64 bits de Verum, évitant ainsi les incompatibilités d'ABI aux frontières FFI :

| Type Verum | Type sous-jacent | Type C / POSIX | Usages courants |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | Descripteurs de fichiers, numéros de signaux, `errno`, drapeaux |
| `CUInt` | `(UInt32)` | `unsigned int` | Compteurs non signés et drapeaux |
| `CLong` | `(Int)` | `long` (POSIX 64 bits) | `time_t`, entiers longs à largeur de registre natif |
| `CULong` | `(UInt)` | `unsigned long` (POSIX 64 bits) | `ino_t`, `nlink_t`, tailles |
| `CSize` | `(USize)` | `size_t` | Longueurs de tampons, tailles d'allocation |
| `CSSize` | `(Int)` | `ssize_t` | Compteurs de retour de `read`/`write`/`recv`/`send` (`-1` en cas d'erreur) |
| `COff` | `(Int)` | `off_t` | Décalages de `lseek` et `mmap` |
| `CMode` | `(UInt32)` | `mode_t` | Bits de mode de `open`/`chmod`/`mkdir` |
| `CPid` | `(Int32)` | `pid_t` | Identifiants de processus et de thread (`getpid`, `fork`, `waitpid`) |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | Identifiants d'utilisateur et de groupe |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | Longueurs d'adresses pour `bind`/`connect`/`accept`/`getsockopt` |
| `CFd` | `(Int32)` | fd POSIX (`int`) | Alias universel de fd brut ; sentinelles `CFD_STDIN` (`0`), `CFD_STDOUT` (`1`), `CFD_STDERR` (`2`) |

### Constantes {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // utilisez core.sys.page_size() pour la taille de page OS à l'exécution
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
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
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC sur macOS, fsync sur Linux (data_only_fsync appelle fdatasync)
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Verrous consultatifs par plage d'octets (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Aléa cryptographique — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Toutes les enveloppes portent `IntrinsicHint.RequiresPermission` ; le
contrôle des capacités est appliqué par le contexte de l'appelant et les
vérifications de capacités du compilateur. Les erreurs sont des **`OSError`
typées** avec le code brut de la plateforme et un message localisé.

`random_bytes(buf)` remplit `buf` depuis le CSPRNG de la plateforme : appels
système directs `getrandom(2)` avec nouvelle tentative sur `EINTR` sous Linux,
`core.sys.darwin.libsystem.safe_getentropy` par blocs de 256 octets sous macOS
et `BCryptGenRandom` sous Windows.
`safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>` répartit
via `@intrinsic("sys_getentropy", buf, len)` au Niveau 0 comme en AOT de
Niveau 1, en validant `0 <= len <= 256` et un pointeur `buf` non nul lorsque
`len > 0`. En AOT de Niveau 1, `verum_sys_getentropy` puise dans l'entropie du
système d'exploitation selon le triplet cible — `getentropy` Darwin avec
`__error`, boucle d'appel système en ligne direct `SYS_GETRANDOM` sous Linux
réessayant sur `-EINTR`, `ProcessPrng` sous Windows et `-ENOSYS` sur les cibles
non prises en charge — sans repli vers un remplissage par zéros et sans libc en
dehors des ABI système documentées.

## Alignement sur page {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## Mémoire OS {#os-memory}

Allocation OS directe multiplateforme dans `core.sys.common` (adossée à `mmap` /
`VirtualAlloc`, en contournant le CBGR) :

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

Ces fonctions sous-tendent l'allocateur par segments dans `mem`. Les appels de
protection et de conseil propres à chaque plateforme (`mmap`, `munmap`,
`mprotect`, `madvise` sous Linux/Darwin ; `VirtualAlloc`, `VirtualFree`,
`VirtualProtect` sous Windows) résident dans `core.sys.linux.mem`,
`core.sys.darwin.libsystem` et `core.sys.windows.kernel32`.

---

## Threads et TLS {#threads-and-tls}

Utilitaires multiplateformes de threads et de CPU exportés par `core.sys` :

```verum
public fn get_thread_id() -> UInt64          // TID natif de l'OS (core.sys.common)
public fn num_cpus() -> Int                  // nombre de CPU en ligne (core.sys)
```

La création de threads OS et la synchronisation bas niveau résident dans les modules propres à la cible :

| Module plateforme | Types et assistants de thread | Types de synchronisation |
|---|---|---|
| `core.sys.linux.thread` | `Thread` (alias de `LinuxThread`), `ThreadFn`, `ThreadError`, `spawn` (réexporté par `core.sys` sous le nom `spawn_thread`), `yield_now`, `futex_wait`, `futex_wake`, `futex_requeue` | `LinuxMutex`, `LinuxCondvar`, `LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread` (alias de `DarwinThread`), `ThreadFn`, `ThreadError`, `spawn`, `yield_now`, `current_thread`, `current_tid`, `futex_wait`, `futex_wake` | `DarwinMutex`, `DarwinCondvar`, `DarwinSpinLock`, `DarwinOnce`, `FutexMutex`, `FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`, `ThreadFunc`, `WindowsThreadError`, `spawn`, `yield_now`, `current_thread_id`, `futex_wait`, `futex_wake` (les alias sans préfixe `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` sont réexportés par `core.sys.windows`) | `WindowsMutex`, `WindowsCondvar`, `WindowsSpinLock`, `WindowsOnce`, `Win32Semaphore` |

### TLS (stockage local au thread) {#tls-thread-local-storage}

Les modules d'amorçage TLS propres à chaque plateforme (`core.sys.linux.tls`,
`core.sys.darwin.tls`, `core.sys.windows.tls`) gèrent le bloc de contrôle par
thread (`ThreadControlBlock` / `DarwinThreadControlBlock` / `WindowsThreadControlBlock`) via
`init_main_thread_tls`, `create_thread_tls`, `cleanup_thread_tls`,
`get_current_tcb`, `get_tid_fast` et `check_stack_guard`, ainsi que les
opérations d'emplacements de contexte par thread (`ctx_get`, `ctx_set`,
`ctx_clear`, `ctx_push`, `ctx_pop`). Sous Linux, `core.sys.linux.tls` lit et
écrit les champs du TCB via les intrinsèques TLS bas niveau du runtime
(`tls_read_ptr`, `tls_write_ptr`, `tls_read_i32`, `tls_write_i32`,
`tls_read_usize`, `tls_write_usize`).

---

## Système de contextes (stockage V-LLSI) {#context-system-v-llsi-storage}

Le système dynamique `using` / `provide` stocke ses liaisons dans des
emplacements de contexte TLS par thread (`MAX_CONTEXT_SLOTS = 256`,
`CONTEXT_STACK_DEPTH = 8`), adossés aux intrinsèques d'emplacements et de
trames VBC/AOT (`ctx_slot_get_pointer`, `ctx_slot_set_pointer`,
`ctx_slot_clear`, `context_frame_push`, `context_frame_pop`).

```verum
public type SysContextError is
    | SlotNotFound { slot: UInt8 }
    | SlotOverflow { slot: UInt8 }
    | StackOverflow { depth: Int }
    | TlsNotInitialized
    | InvalidSlot { slot: Int }
    ;

public fn ctx_get(slot: UInt8) -> Maybe<&unsafe Byte>;
public fn ctx_get_mut(slot: UInt8) -> Maybe<&unsafe Byte>;
public fn ctx_set(slot: UInt8, value: &unsafe Byte);
public fn ctx_has(slot: UInt8) -> Bool;
public fn ctx_clear(slot: UInt8);
public fn ctx_push_frame() -> Result<&unsafe Byte, SysContextError>;
public fn ctx_pop_frame();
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

Sous le Niveau 0, les intrinsèques TLS, de contexte et de suivi de la pile `defer`
V-LLSI passent par la pile de contextes de l'interpréteur ; la répartition des rappels
`defer_execute` s'exécute nativement en AOT de Niveau 1. Voir `core-tests/sys/context_ops/`
pour la suite de conformité.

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
    pure fn pending(&self) -> UInt32;
    pure fn has_pending(&self) -> Bool;
    pure fn is_open(&self) -> Bool;
    fn shutdown(&mut self) -> Result<(), EngineIoError>;
}

// Les champs de charge utile des variantes de CompletionOp ont la portée `public(in core.sys)`.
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
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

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

:::caution{title="Limitation de l'interpréteur de Niveau 0"}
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
compilation AOT compile ; l'exécution en direct de `FsWatcher.new()` sous
l'interpréteur n'est pas prise en charge.
:::

---

## Verrous de fichiers par plage d'octets — `sys.locking` {#byte-range-file-locks-sys-locking}

Enveloppe typée de haut niveau autour des primitives `fcntl` (`F_OFD_SETLK`
sous Linux, `F_SETLK` sous Darwin) et `LockFileEx` (sous Windows) propres à
chaque plateforme dans `sys.common`. La surface exposée à l'utilisateur exprime
le cycle de vie via un `LockHandle` affine qui consomme son récepteur lors de
`unlock`, empêchant toute fuite de verrou sur le descripteur de fichier
sous-jacent.

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = « du début jusqu'à EOF »
};

public type LockError is
    | Conflict(owner_pid: Maybe<Int>)
    | IoFailure(err: OSError);

public type affine LockHandle is { /* ... */ };

public fn try_lock(fd: FileDesc, region: LockRegion, kind: FileLockKind)
    -> Result<LockHandle, LockError>;
public fn unlock(mut handle: LockHandle) -> Result<(), LockError>;
public fn try_lock_byte_exclusive(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
public fn try_lock_byte_shared(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
```

Le protocole de verrouillage SQLite à 5 états (SHARED / RESERVED / PENDING /
EXCLUSIVE) est construit par-dessus ces primitives dans
`core.database.sqlite.native.l0_vfs.locking`. Consultatif uniquement sur
POSIX ; obligatoire sur Windows ; NFS n'est pas pris en charge (`try_lock`
renvoie `LockError.IoFailure` sur les systèmes de fichiers non pris en charge).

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
| macOS | `fcntl(fd, F_FULLFSYNC)` (vide le cache d'écriture du disque, plus fort qu'un `fsync` ordinaire) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | sans effet (NTFS journalise les mises à jour de répertoires de façon synchrone) |

Utilisé par [`core.database`](/fr/docs/stdlib/database) entre le vidage de
trame WAL et le point de contrôle, ainsi que par [`core.io`](/fr/docs/stdlib/io)
pour la persistance atomique par écriture puis renommage.

---

## Initialisation {#initialization}

```verum
fn verum_init() -> Result<(), InitError>;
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

`verum_init()` ne prend aucun paramètre et initialise séquentiellement le TLS,
le système de contextes, l'allocateur CBGR et le gestionnaire de panique
(`verum_shutdown()` les arrête dans l'ordre inverse). Les branches d'erreur
nomment le sous-système qui n'a pas pu démarrer, chacune avec un `reason`. La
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
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs`
(interpréteur / Niveau 0) et `crates/verum_codegen/src/llvm/platform_ir.rs`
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

### Conformité et limitations connues {#conformance-open-defects}

Voir [le tableau de statut des modules ci-dessous](#module-status) pour la
couverture par module. Tant l'API arithmétique
(`SysTimeOpsDuration.from_*`, `as_*`, `zero`) que l'API d'horloge
(`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) passent sous
l'interpréteur et en AOT.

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

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" lorsque stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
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
table d'environnement du processus ; les appelants doivent synchroniser l'accès
avec les modifications de cet environnement.

---

## Création native de processus sûre face au fork — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

Implémentation par appels système directs `pipe` + `fork` + `dup2`/`dup3` +
`execve` pour Linux et macOS (zéro libc, zéro couche intermédiaire C), soutenant
`core.io.process` et `core.shell`. Pour rester strictement sûre vis-à-vis des
signaux asynchrones après `fork()`, la logique parente pré-matérialise un bloc
contigu d'octets `argv` terminé par NUL et une table de pointeurs avant le
fork ; l'enfant n'alloue jamais, n'acquiert aucun verrou et ne touche jamais au
TLS d'exécution, sortant directement avec `_exit(127)` / `exit_group(127)` si
`dup` ou `execve` échoue.

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // -1 si non redirigé par tube
    public stdout_fd: Int,   // -1 si non redirigé par tube
    public stderr_fd: Int,   // -1 si non redirigé par tube
};

public fn native_spawn(
    program: &Text,
    args: &List<Text>,
    capture_stdin: Bool,
    capture_stdout: Bool,
    capture_stderr: Bool,
) -> Result<SpawnResult, Text>;

public fn native_kill(pid: Int, sig: Int) -> Result<(), Text>;
public fn native_fd_write_all(fd: Int, data: &[Byte]) -> Result<Int, Text>;
public fn native_fd_read_chunk(fd: Int, max: Int) -> Result<List<Byte>, Text>;
```

`native_fd_write_all` et `native_fd_read_chunk` opèrent dans des tampons sur
pile de 4096 octets et réessaient `EINTR` en interne. Sous Windows, les quatre
fonctions renvoient `Result.Err(...)` en orientant les appelants vers
`core.io.process`.

---

## Primitives de signaux — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal` (Anneau 3) détient le type algébrique multiplateforme `Signal`
(18 variantes POSIX avec les méthodes pures `to_raw`, `from_raw`, `name` et `is_catchable`), le
contrôle brut des dispositions (`ignore_signal`, `reset_signal`, `raise_signal`),
le drapeau atomique `SignalFlag`, les rappels automatiques de processus sans
capture (`on_signal`), les enregistrements à capture bornés à une portée
(`affine SignalRegistration`) et la taxonomie `SignalError` à 6 variantes. Les
observateurs noyau par plateforme résident dans
`core.sys.linux.signal_watch.SignalWatch` et
`core.sys.darwin.signal_watch.SignalWatch`.

Voir **[`core.signal`](/fr/docs/stdlib/signal)** pour la table complète des
numéros de signaux, l'architecture à trois couches (`core.sys.signal` →
`core.signal` → `core.shell.signal`) et des exemples d'utilisation asynchrone.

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
vous puissiez voir quelles parties de l'interface sont testées en conformité et
lesquelles restent partielles. Le statut est la table de vérité sur la surface d'API du
module telle qu'exercée par `core-tests/sys/<module>/` sous `verum test
--interp` (Niveau 0, interpréteur VBC) et `verum test --aot` (Niveau 1,
LLVM AOT).

| Statut | Signification |
|---|---|
| **complete** | Tout ce qu'exige **stable**, plus la barre de couverture fixée par l'inventaire de conformité pour sa note maximale : lois algébriques figées par des tests basés sur les propriétés, intégration inter-stdlib vérifiée, et conclusions de l'audit du module corrigées ou acheminées. Un module **stable** passe à **complete** lorsque celles-ci aboutissent — les deux ne sont pas synonymes. |
| **stable** | Chaque méthode publique est testée en conformité. Lois algébriques figées par des tests de propriétés exhaustifs ou sur grand domaine. Intégration inter-stdlib vérifiée. L'interpréteur et l'AOT s'accordent sur chaque test. Sûr pour une utilisation en production. |
| **partial** | Un sous-ensemble de l'API publique est testé en conformité. Le reste est exercé dans `regression_test.vr` via des tests `@ignore` (ou de contournement) figeant les défauts spécifiques qui bloquent la couverture. La surface d'API non ignorée est sûre ; tout le reste est documenté par module sous « Défauts ouverts ». |
| **regression-only** | Le module est bloqué par des défauts en amont de la stdlib ou du langage. Les tests d'API publique restent désactivés ; seules des régressions `@ignore` verrouillent les formes de défauts. Ne pas utiliser en production. |
| **undocumented** | La documentation de cette référence fait autorité, et le module n'est pas routé dans la suite de conformité `core-tests/`. La page actuelle est un instantané au mieux du source ; elle peut diverger du comportement à l'exécution. |
| **unverified** | La suite de conformité n'a pas été exécutée sur ce module, donc rien sur sa ligne n'est une mesure. Distinct de **undocumented** : le module EST routé dans `core-tests/`, mais aucun résultat n'a été enregistré depuis la vérification de vivacité qui a commencé à en exiger un. |

| Module | Statut | Suite de conformité |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — la surface au niveau des types est couverte : `PAGE_SIZE`, les utilitaires d'alignement sur page, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysMemoryOrdering`, `SysContextError`, `FcntlLockKind` et les familles de constantes `ACCESS_*` / `SEEK_*` / `F_*LCK`, plus les limites d'emplacements de contexte. |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — taxonomie portable `OSErrorKind` à 15 variantes couverte directement sous l’interpréteur ; classification des codes par cible (`native_error_kind`, `native_error_message`) exercée transitivement via `core-tests/sys/common`. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — les suites unitaires, de propriétés et de régression couvrent chaque alias ABI C (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) faisant l'aller-retour via la construction de tuple-newtype et les sentinelles `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR`. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — les suites unitaires, de propriétés, d'intégration et de régression couvrent les allers-retours bit unique, masque, masque de champ et extraction-insertion, y compris les appels de fonctions libres inter-modules. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — les variantes de `BarrierKind` et leur répartition, `compiler_barrier`/`dmb`, les lois de champ de bits de `MemoryFlags` et `MemoryRegion.end`/`.contains` passent sous `--interp`. Les constantes `MemoryFlags` et les chemins mappés en matériel `MmioRegister<T, MODE>` / `VerifiedRegister` restent partiels. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` prend en charge les mises à jour d'état non bloquantes, les emprunts exclusifs et la détection d'une mise à jour échouée. `CriticalSection` en environnement hébergé laisse le masque d'interruption matériel sous le contrôle de l'OS. [Suite de conformité Interrupt](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — tant l'API arithmétique (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) que l'API d'horloge (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) passent sous `--interp` et `--aot`. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — les motifs binaires `OpenMode` (`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`), les liaisons canoniques `core.intrinsics.runtime.os.{__file_*_raw}` et les sentinelles d'erreur de chemin manquant sont couverts ; l'intégration réelle de lecture/écriture en répertoire temporaire reste partielle. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — les noms canoniques `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, évitant le masquage de `core.net.*`), l'aller-retour sur fd et `connect` renvoyant `None` sur les ports non routables sont couverts. Les allers-retours sur sockets réels restent différés en attente d'une paire de fixtures. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — `ProcessExitStatus.success ↔ code==0`, le court-circuit sur fd invalide de `SysChild` et la cohérence `args`/`arg_count` sont couverts ; l'intégration réelle de `spawn`/`run` reste partielle. |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — suites unitaires, de propriétés, d'intégration et de régression. Construction de l'enregistrement SpawnResult + identité de projection de chaque champ sur 8 configurations de capture (triplets Bool $2^3$) ; disjonction de la sentinelle fd -1 par rapport aux fds valides ; trichotomie de pid de fork(2) via un ADT ForkOutcome personnalisé ; itération de flotte SpawnResult × List<SpawnResult> + entonnoir d'erreur Result<SpawnResult, Text> + répartition CaptureMode à 4 variantes + élévation Maybe<SpawnResult>. La surface d'appels système réels (native_spawn / native_kill / native_fd_write_all / native_fd_read_chunk) + chemin Windows est différée. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, la persistance de `tls_set`/`tls_get` après retour d'enveloppe, le triplet DI `context_provide`/`context_get`/`context_end` et le suivi `defer_depth` passent sous `--interp` ; l'invocation du rappel `defer_execute` reste réservée à l'AOT Niveau 1. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — l'interpréteur macOS délivre de vrais signaux aux rappels de processus et aux enregistrements bornés à une portée. L'exécutable macOS natif prend également en charge les dispositions ignorées et par défaut. [Gestion des signaux](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — FsEventKind à 5 variantes (Created/Modified/Deleted/Renamed/AttribChanged) + implémentation Clone + aller-retour d'enregistrement FsEvent figés. La suite d'intégration ajoute la répartition exhaustive sur 5 variantes + le prédicat `is_content_mutation` (Created/Modified/Deleted vs Renamed/AttribChanged) + la réduction `events.iter().filter(content_mutation).count()` sur List<FsEvent> + l'identité d'aller-retour de motif de variante. FsWatcher.new() / add / remove / wait ne sont PAS couverts, et la raison n'est pas une fixture manquante : `FsWatcher.new()` panique sous l'interpréteur avec un bouchon inter-modules non résolu avant d'atteindre toute activité sur le système de fichiers. Voir l'encadré d'avertissement ci-dessus. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — algèbre d'anneau de EngineDuration (mise à l'échelle from/as, addition/soustraction saturantes, lois d'identité) + partition de Fd (valid ↔ raw >= 0) + Fd.INVALID = -1 + enregistrement TimeSpec figés de bout en bout. La suite d'intégration ajoute le bornage saturating_add à MAX + l'aller-retour EngineDuration ↔ TimeSpec sur des valeurs composées inférieures à la seconde + l'entonnoir Fd × Maybe open(2) + le motif EngineDuration max-via-fold sur List + l'élévation TimeSpec via filtrage par motif sur Maybe. Aller-retour du protocole IOEngine + CompletionOp à 16 variantes + validation de raffinement Port/BoundPort + RawSocketAddr V4/V6 différés. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — InitError à 6 variantes (TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized) + lois Eq (réflexivité / symétrie / sensible à la charge utile) + contenu de .message figés. `verum_init` / `verum_shutdown` / `panic_impl` différés (phase d'amorçage + de terminaison ; hors du champ des tests intra-processus). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — les réexportations nommées par intention (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) se résolvent via la chaîne `public mount core.sys.common.X`. L'entonnoir d'erreur (`Result<(), OSError>` sur fd invalide) est figé sur full_fsync + data_only_fsync avec le balayage des fds invalides. Aller-retour nominal + pread/pwrite/sync_directory avec tranches d'octets CBGR différés. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — les contrats de données `FileLockKind`, `LockRegion` et `LockError` sont couverts. Les lois de région incluent la réflexivité, la symétrie, la disjonction, l'adjacence, le chevauchement d'un seul octet et la sentinelle EOF `-1`. Les allers-retours réels `try_lock`/`unlock` nécessitent une fixture fd. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — valeurs errno BSD canoniques (`EAGAIN=35`, `EWOULDBLOCK` aliasé, `ENOENT=2` universel), prédicats classificateurs avec disjonction et vérifications totales sur `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — constantes POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), algèbre de puissances de deux de `PROT_*`, partition `SEEK`, drapeaux propres à Darwin (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`) et `safe_getentropy` via `@intrinsic("sys_getentropy", buf, len)`. Les enveloppes FFI réelles restantes sont partielles. |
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
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — Accessibilité parapluie et préservation de valeurs à travers les sous-modules Windows — chaque réexportation documentée (NtStatus + STATUS_* / constantes Handle kernel32 + GENERIC_/CREATE_/INFINITE/WAIT_/STD_*/INVALID_HANDLE_VALUE / constantes TLS / échelle de temps / catalogue de divergence de compatibilité POSIX winsock) se résout à la compilation et produit la valeur attendue à l'exécution. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — suites unitaires, de propriétés, d'intégration et de régression. Arithmétique d'allocation par incrément de `BumpAllocator` (arrondi d'alignement, allocations séquentielles, sentinelle OOM renvoyant 0, sémantique de réinitialisation) + invariant `used() + remaining() == capacity()` + décroissance monotone de remaining + contrat d'alignement relatif à la base du tampon + garde-fou de classe de défaut « OOM n'avance PAS le décalage ». Invariants vide/plein/len de `RingBuffer` sur capacités positives + nulle. Répartition exhaustive sur 3 variantes de `PanicAction`. Intégration : entonnoir OOM `Maybe<Int>` + motif de table de structures de chargeur d'amorçage + coexistence de deux allocateurs indépendants + ordre croissant de collecte de pointeurs `List<Int>`. Push/pop MMIO volatil et chemins conditionnés par `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / gestionnaire `Custom`) sont couverts par la suite de conformité embarquée au niveau du langage. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — suites unitaires, de propriétés, d'intégration et de régression. Identité de block_on sur les bornes Int/Text/Bool/Int.max/Int.min ; identité d'exécution en ligne de spawn_sync sur 3 formes de fonction ; cycle de vie à deux états de SyncChannel<T> (Empty → Full(T) → Empty) + send sur Full préserve l'existant (garde-fou de classe de défaut) + recv sur Empty vaut None + alternance sur N cycles revient à Empty ; balayage d'identité de charge utile de NoOpMutex<T> sur le domaine Int + lock/unlock préserve la valeur. Intégration : pipeline producteur/consommateur SyncChannel drainant List<Int> dans un accumulateur + collecte des éléments reçus dans List + motif de retransmission sur 8 cycles ; charge utile d'enregistrement personnalisé NoOpMutex<IntPair>. Vérification de la porte de mode de compilation `@cfg(runtime="none")` et rejet à la compilation de `select`/canaux restent suivis séparément. |
| `mod.vr` (parapluie)| **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — Équivalence de chemin des réexportations parapluie et invariants de constantes sur `PAGE_SIZE`, `MAX_CONTEXT_SLOTS`, `CONTEXT_STACK_DEPTH`, `USIZE_BITS` ainsi que les types réexportés (`OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `SysMemoryOrdering`, `MapFlags`). Les réexportations conditionnelles par plateforme (`linux`/`darwin`/`windows`) et les montages `@cfg(runtime=*)` requièrent une validation spécifique à la cible. |

---

## Champs de bits et MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — primitives de manipulation de bits {#core-sys-bitfield-bit-manipulation-primitives}

> **Statut : partial**.
>
> Les 8 fonctions libres plus `field_mask` et `USIZE_BITS` sont définies dans
> `core/sys/bitfield.vr` et réexportées via `core/sys/mod.vr` (`bitfield.{...}`).
> L'implémentation est `pure`, `@inline(always)` et sans branchement sauf aux
> bornes documentées `width == 0` et `width >= USIZE_BITS` — sous monomorphisation,
> chaque appel s'abaisse en une ou deux instructions CPU et se replie lorsque les
> arguments sont des constantes à la compilation.
>
> Sous `--interp`, les suites unitaires, de propriétés, d'intégration et de
> régression couvrent les appels de fonctions libres inter-modules et les
> allers-retours de champs de bits. En compilation AOT stricte, les réexportations
> parapluie de champs de bits (comme `mount core.sys.{extract_bits}`) et le NON
> bit-à-bit (`!mask`) sur les valeurs `USize` compilent proprement ; une parité
> plus large de la suite AOT reste suivie séparément.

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

#### Limitations connues {#open-defects}

Deux limitations au niveau du langage affectent les appelants
important des constantes ou des variantes nues entre modules :

| Domaine | Limitation | Contournement |
|---|---|---|
| Montages sélectifs de `public const` | `mount X.{public_const}` n'enregistre pas le nom de la constante pour la génération de code et signale une variable non définie. | Utilisez l'accès qualifié par le module (`mount X; X.CONST`). |
| Variantes nues dans les expressions de retour sous AOT | La compilation AOT peut signaler `undefined variable: <VariantName>` pour une variante non qualifiée dans une expression de retour. | Qualifiez la variante par le nom de son type (par exemple, `Resolution.RsSeconds`). |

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
`Result<&mut T, InterruptCellError>`. `InterruptCellError` implémente `Display`,
`Debug`, `PartialEq` et `Eq`.

`with_disabled` applique la même mise à jour à l'intérieur d'une
`CriticalSection`. Sa garde sauvegarde et restaure le masque d'interruption
local sur les cibles qui implémentent le masquage matériel des interruptions.
Dans un processus hébergé, le système d'exploitation contrôle ce masque et le
verrou de la cellule sérialise les mises à jour.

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

L'insertion de la vérification des permissions côté génération de code (avec mise
en cache par paire `(scope, target)`) est inactive lors de l'abaissement.

## Modules spécifiques à chaque plateforme {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// Appel système direct à six arguments (`syscall` x86_64 / `svc #0` aarch64)
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// Enveloppes courantes d'appels système
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// Processus
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// Synchronisation et temps (API futex canonique dans core.sys.linux.thread)
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// Pilotes d'E/S (core.sys.linux.io)
// IoUringDriver, EpollDriver

// Primitives de synchronisation (core.sys.linux.thread — basées sur futex)
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### Chargeur eBPF Linux en Verum pur (`core.sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `error.vr`, `map.vr`, `program.vr`) implémente
le chargement de programmes eBPF Linux, le CRUD sur cartes et l'attachement
directement en Verum pur au-dessus des appels système bruts `SYS_BPF`,
`SYS_PERF_EVENT_OPEN` et `SYS_IOCTL`, conformément à l'UAPI `<linux/bpf.h>`
x86_64 et aarch64 — avec zéro libc et zéro couche intermédiaire C/C++.

| Sous-module | Types | Fonctions |
|---|---|---|
| `bpf.error` | `BpfError` (`OsError { errno }`, `VerifierRejected { log }`, `InvalidAttachType { program, attach }`, `FeatureNotSupported(Text)`, `MapTypeMismatch { expected, actual }`, `SizeMismatch { expected, actual }`, `NotFound`, `UnsupportedHelper(UInt32)`) | `Display`, `Debug`, `PartialEq`, `Eq` |
| `bpf.map` | `MapType` (`Hash`, `Array`, `ProgArray`, `PerfEventArray`, `PercpuHash`, `PercpuArray`, `StackTrace`, `CgroupArray`, `LruHash`, `LpmTrie`, `Sockmap`, `RingBuf`, `BloomFilter`, …), `MapConfig`, `MapDescriptor` | `create_map(config: &MapConfig)`, `map_lookup(map, key, value_out)`, `map_update(map, key, value, flags)`, `map_delete(map, key)`, `map_iterate(map)` |
| `bpf.program` | `ProgramType` (`SocketFilter`, `Kprobe`, `SchedCls`, `SchedAct`, `Tracepoint`, `Xdp`, `PerfEvent`, `CgroupSkb`, `Tracing`, `Lsm`, `Syscall`, …), `AttachType` (`CgroupInetIngress`, `XdpDrv`, `PerfEvent`, `TraceFentry`, …), `ProgramBytecode`, `ProgramDescriptor`, `Link` | `load_program(bytecode: &ProgramBytecode)`, `attach_xdp`, `attach_tc`, `attach_cgroup`, `attach_tracepoint`, `attach_kprobe` |

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// FFI libSystem.B.dylib et enveloppe d'entropie du système d'exploitation
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Primitives Mach VM
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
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

Le réseautage Winsock2 (`core.sys.windows.winsock2`, adossé à `ws2_32.dll`) est
réexporté depuis `core.sys.windows`. Tandis que les utilitaires de connexion,
d'adressage et de datagrammes emploient des alias compatibles POSIX (`socket`,
`connect`, `bind`, `listen`, `accept`, `accept4`, `send`, `recv`, `sendto`,
`recvfrom`, `shutdown`, `getsockname`, `getpeername`), les E/S sur socket et
la fermeture sont exposées uniquement sous leurs noms explicites `winsock_read`,
`winsock_write` et `winsock_close` — `core.sys.windows` omet volontairement les
alias nus `read`, `write` et `close` pour éviter de masquer les opérations sur
fichiers et descripteurs entre modules.

---

## Runtimes alternatifs {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// Allocateur par incrément sur un tampon statique fourni par l'appelant (sans tas)
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // 0 en cas d'OOM
alloc.reset();                   // réinitialisation O(1) au décalage 0

// Tampon circulaire à capacité fixe et actions de panique sans tas (Halt | Reset | Custom)
```

### `no_runtime` (`@cfg(runtime = "none")` ou `@cfg(runtime = "embedded")`) {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// Bouchons synchrones async-vers-sync pour les builds bare-metal / chargeur d'amorçage :
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — tampon synchrone à un seul élément
// NoOpMutex<T> — verrou sans effet mono-thread
```

---

## Références croisées {#cross-references}

- **[mem](/fr/docs/stdlib/mem)** — `os_alloc` alimente l'allocateur par segments.
- **[io](/fr/docs/stdlib/io)** — les opérations sur fichiers passent par `sys.file_ops`.
- **[net](/fr/docs/stdlib/net)** — TCP/UDP utilise `sys.net_ops` et le moteur d'E/S.
- **[async](/fr/docs/stdlib/async)** — l'exécuteur utilise le moteur d'E/S pour la disponibilité.
- **[intrinsics → runtime](/fr/docs/stdlib/intrinsics)** — intrinsèques bas niveau de temps, TLS et appels système.
