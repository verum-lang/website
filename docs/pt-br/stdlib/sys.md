---
sidebar_position: 3
title: sys
description: Inicialização do núcleo V-LLSI — syscalls diretas, motor de E/S, abstrações de plataforma.
status: partial
status_detail: "Ligações de syscalls de plataforma, pontes de tempo/processo/memória do SO e abstrações V-LLSI possuem cobertura parcial no interpretador e em código nativo no Linux, macOS e Windows; módulos embedded e no-runtime são restritos por build e testados separadamente."
locale: "pt-br"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/pt-br/docs/stdlib/sys"
---

# `core.sys` — Inicialização do núcleo V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` é a interface de sistema operacional de mais baixo nível usada por
módulos de nível mais alto, como `io`, `net`, `async` e `mem`.

**V-LLSI** = Verum Low-Level System Interface. Seus limites de runtime
gerado em AOT são:

- **Linux**: instruções diretas `syscall` / `svc #0` via `syscall_raw`.
- **macOS**: ABI estável da Apple via `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: alocador bump, sem syscalls, stubs para async.

Estes são requisitos para código gerado, não uma afirmação de que todo
caminho AOT atual esteja em conformidade. O interpretador hospedeiro pode usar
libc/bibliotecas do sistema, sujeito à portabilidade da CLI e à consistência
da semântica de API. Consulte [Status de AOT sem libc e limite de compatibilidade do hospedeiro](/pt-br/docs/architecture/no-libc-architecture).

A maior parte do código de usuário nunca importa `sys` diretamente. Esta página
destina-se a autores de runtime, escritores de drivers e engenheiros de kernel.

### Escolhendo uma superfície de `core.sys` {#choosing-a-sys-surface}

| Objetivo | Prefira | Observações |
|---|---|---|
| E/S portátil de arquivos, processos, tempo ou sockets em aplicações | [`core.io`](./io.md), [`core.net`](./net.md), [`core.time`](./time.md) | APIs de nível mais alto construídas sobre `core.sys` com ergonomia portátil |
| Descritores de baixo nível portáteis, erros e operações encapsuladas do SO | `core.sys.common`, `core.sys.error`, `core.sys.{file,time,net,process}_ops`, `core.sys.io_engine` | `FileDesc`, `OSError` / `OSErrorKind`, `IOVec` multiplataforma e abstrações de multiplexador |
| Syscalls específicas de plataforma, APIs Mach/Win32 ou eBPF do Linux | `core.sys.linux.*`, `core.sys.darwin.*`, `core.sys.windows.*` | Protegidos por `@cfg(target_os = "...")`; inspecione a cobertura por plataforma abaixo |
| Alvos bare-metal, firmware, registradores MMIO ou sem runtime | `core.sys.embedded`, `core.sys.no_runtime`, `core.sys.mmio`, `core.sys.bitfield`, `core.sys.interrupt` | Excluídos do pacote padrão do hospedeiro; habilitados sob perfis bare-metal/embedded |

## Início rápido {#quick-start}

Classifique códigos brutos de erro do SO alvo em valores portáteis `OSErrorKind` e encapsule descritores de arquivo brutos em `FileDesc`:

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

### Camadas de anéis {#ring-layering}

| Submódulo | Anel | Papel |
|---|---|---|
| `core.sys` (guarda-chuva, `common`, `error`, `cabi`, `init`, `io_engine`, `bitfield`, `mmio`, `*_ops`, `process_native`, `fs_watch`, `locking`, `durability`, `linux/*`, `darwin/*`, `windows/*`, `embedded`, `no_runtime`) | **Anel 1 (`platform`, coeso)** | Fronteira de syscalls do SO, ABI, TLS e hardware (coesa com `core.mem`, `core.sync.atomic`, `core.intrinsics.lowlevel`, `core.simd`). |
| `core.sys.interrupt` | **Anel 2 (`data`)** | Invólucros `InterruptCell<T>` e `CriticalSection` construídos sobre `core.sync`. |
| `core.sys.signal` | **Anel 3 (`runtime`)** | ADT `Signal`, disposições, `SignalFlag`, `SignalRegistration` e despacho assíncrono de sinais em worker (`core.signal` constrói diretamente sobre este módulo). |

| Área | Arquivos |
|---|---|
| Tipos comuns e taxonomia de erros | `common.vr`, `error.vr` (`OSErrorKind`) |
| Aliases inteiros da C-ABI | `cabi.vr` (`CInt`, `CUInt`, `CLong`, `CULong`, `CSize`, `CSSize`, `COff`, `CMode`, `CPid`, `CUid`, `CGid`, `CClockId`, `CSockLen`, `CFd`) |
| Vinculações de syscalls brutas | `core/intrinsics/runtime/os.vr` (destino canônico; `core/sys/raw.vr` não existe mais). |
| Operações encapsuladas | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (cada um monta intrínsecos brutos de `core.intrinsics.runtime.os.{...}`). |
| Criação nativa de processos segura após fork | `process_native.vr` (`SpawnResult`, `native_spawn`, `native_kill`, `native_fd_write_all`, `native_fd_read_chunk`) |
| Abstração de E/S e observação de FS | `io_engine.vr`, `fs_watch.vr` |
| Inicialização | `init.vr` (`verum_init()`, `verum_shutdown()`, `InitError`) |
| Sinais | `signal.vr` (`Signal`, `SignalFlag`, `SignalRegistration`, `on_signal`, `ignore_signal`, `reset_signal`, `raise_signal`) |
| Controle de hardware | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Bloqueio de arquivo por faixa de bytes | `locking/mod.vr` (`LockHandle` RAII afim) |
| Persistência resistente a falhas | `durability.vr` (`full_fsync`, `sync_directory`) |
| Runtimes alternativos | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (`mod.vr`, `error.vr`, `map.vr`, `program.vr` — carregador de mapas e programas eBPF em Verum puro diretamente sobre `SYS_BPF`, `SYS_PERF_EVENT_OPEN` e `SYS_IOCTL`). Suporta tanto x86_64 quanto aarch64 — números de syscall específicos de arquitetura ficam em `arch.vr` e são reexportados por `syscall.vr`; syscalls legadas exclusivas de x86_64 (`open`, `stat`, `mkdir`, …) ficam protegidas por `@cfg(target_arch="x86_64")`, com as variantes portáveis `*at` (`openat`, `newfstatat`, `mkdirat`, …) disponíveis em ambas. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `winerror.vr`, `bcrypt.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Cobertura por plataforma {#platform-coverage}

`core.sys` é a camada mais baixa da biblioteca: invólucros finos sobre o
sistema operacional, condicionados por plataforma. O que está disponível para
você depende da plataforma para a qual compila, e a diferença entre plataformas
é ampla o suficiente para exigir planejamento.

O guarda-chuva `core.sys`, juntamente com todos os módulos de plataforma Linux
(`core.sys.linux.*`) e Windows (`core.sys.windows.*`), passam na admissão de
código-fonte em seus respectivos target triples (`@cfg(target_os = "linux")` e
`@cfg(target_os = "windows")`); o comportamento em tempo de execução nos
hospedeiros de destino é acompanhado separadamente por módulo abaixo.

:::caution{title="A cobertura é específica para o módulo e o alvo"}

A tabela abaixo resume auditorias de módulos registradas; ela não é uma nova
revalidação multiplataforma recente. Leia cada linha em conjunto com a página
do respectivo módulo e a auditoria vinculada. Uma suíte que passa no
interpretador não estabelece suporte nativo nem em Windows. Em particular:

* Vinculações de chamadas de sistema do Windows (`core.sys.windows.*`) e os wrappers
  de diretório e caminhos largos de `core.io.file` / `core.io.fs` passam na
  admissão de código-fonte `@cfg(target_os = "windows")`, mas o comportamento
  em tempo de execução em hosts Windows permanece não verificado na CI.
  Consulte [E/S de arquivos](./io.md) para detalhes.
* Diversas superfícies de `core.sys` são alcançáveis apenas por meio do
  interpretador; o caminho ahead-of-time para programas que montam um submódulo
  da biblioteca padrão é uma questão separada que esta página não responde.

:::

## Tipos comuns {#common-types}

`OSError` expõe dados brutos de falha da plataforma por meio de seus campos
públicos `code` e `message`. `OSError.from_code(code)` constrói um erro a
partir de um código nativo; `OSError.new(code, message)` preserva uma mensagem
de diagnóstico fornecida. `kind()` retorna uma categoria `OSErrorKind` para o
alvo de compilação. O tipo de categoria está disponível em `core.sys.error` e
`core.sys.common`.

A classificação usa errno do Linux, errno do macOS ou constantes WinError do
Windows, incluindo erros do Winsock no domínio do Windows. Inteiros iguais em
sistemas diferentes não significam necessariamente a mesma falha.
`would_block()` e `interrupted()` usam essa classificação específica do alvo.
Códigos não reconhecidos, e alvos sem uma tabela de classificação declarada,
produzem `OSErrorKind.Unknown`; o código `Int` original e a mensagem
permanecem disponíveis. O texto de diagnóstico não determina a categoria.

| Tipo | Significado |
|------|-------------|
| `OSError` | `code: Int` e `message: Text` nativos, com classificação portável via `kind()`. |
| `FileDesc` | Tipo distinto que encapsula um descritor de arquivo `Int`. |
| `IOVec` | Um endereço e comprimento de buffer de bytes para E/S vetorizada. |
| `PageSize` | Alias de `USize`. |
| `MemProt` | Permissões de leitura, escrita e execução. Use `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` ou `READ_WRITE_EXEC` em `MemProt`. |
| `MapFlags` | Flags de compartilhamento e posicionamento. `MapFlags.PRIVATE_ANON` cria um mapeamento anônimo privado. `MapFlags.SHARED` compartilha um mapeamento respaldado por arquivo. |
| `SysMemoryOrdering` | Enum de ordenação de memória de baixo nível em `core.sys.common`, reexportado como `core.sys.SysMemoryOrdering` (prefixado deliberadamente para não sombrear `core.sync.atomic.MemoryOrdering`). |

### Taxonomia portável de erros de SO — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error` classifica códigos brutos de erro do SO alvo (`errno` no Linux/macOS, `WinError` do Win32/Winsock no Windows) no enum de 15 variantes `OSErrorKind` sem confundir tabelas numéricas entre plataformas:

| Variante | `errno` Linux / macOS | `WinError` / Winsock do Windows |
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
| `Unknown` | Qualquer outro código ou alvo não declarado | Qualquer outro código |

### Aliases inteiros da C-ABI — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

Todo bloco `extern` em `core/sys/{linux,darwin,windows}` usa os newtypes de tupla com largura vinculada de `core.sys.cabi` em vez do `Int` natural de 64 bits do Verum, evitando incompatibilidades de ABI nas fronteiras FFI:

| Tipo Verum | Tipo subjacente | Tipo C / POSIX | Usos comuns |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | Descritores de arquivo, números de sinal, `errno`, flags |
| `CUInt` | `(UInt32)` | `unsigned int` | Contagens e flags sem sinal |
| `CLong` | `(Int)` | `long` (POSIX 64 bits) | `time_t`, inteiros longos da largura nativa de registrador |
| `CULong` | `(UInt)` | `unsigned long` (POSIX 64 bits) | `ino_t`, `nlink_t`, tamanhos |
| `CSize` | `(USize)` | `size_t` | Comprimentos de buffer, tamanhos de alocação |
| `CSSize` | `(Int)` | `ssize_t` | Contagens de retorno de `read`/`write`/`recv`/`send` (`-1` em erro) |
| `COff` | `(Int)` | `off_t` | Deslocamentos de `lseek` e `mmap` |
| `CMode` | `(UInt32)` | `mode_t` | Bits de modo de `open`/`chmod`/`mkdir` |
| `CPid` | `(Int32)` | `pid_t` | IDs de processo e thread (`getpid`, `fork`, `waitpid`) |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | IDs de usuário e grupo |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | Comprimentos de endereço de `bind`/`connect`/`accept`/`getsockopt` |
| `CFd` | `(Int32)` | fd POSIX (`int`) | Alias universal de fd bruto; sentinelas `CFD_STDIN` (`0`), `CFD_STDOUT` (`1`), `CFD_STDERR` (`2`) |

### Constantes {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // use core.sys.page_size() para o tamanho de página em runtime do SO
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## Auxiliares multiplataforma de arquivo e aleatoriedade — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Invólucros de syscall agnósticos à plataforma que despacham para
`sys.linux` / `sys.darwin` / `sys.windows` sob uma única assinatura. Este é o
formato que os módulos da stdlib em Verum puro (`core.database.sqlite`,
`core.security.aead`, `core.io.file`) realmente chamam.

```verum
// E/S de arquivo — todas posicionais, não perturbam o deslocamento do fd
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Metadados de arquivo
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Durabilidade
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC no macOS, fsync no Linux (data_only_fsync chama fdatasync)
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Bloqueios consultivos por faixa de bytes (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Aleatoriedade criptográfica — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Todos os invólucros carregam `IntrinsicHint.RequiresPermission`; o controle
de capacidades é aplicado pelo contexto do chamador e pelas verificações de
capacidade do compilador. Os erros são **`OSError` tipados** com código bruto
da plataforma mais mensagem localizada.

`random_bytes(buf)` preenche `buf` a partir do CSPRNG da plataforma: syscalls
diretas `getrandom(2)` tentando novamente em `EINTR` no Linux,
`core.sys.darwin.libsystem.safe_getentropy` em blocos de 256 bytes no macOS e
`BCryptGenRandom` no Windows.
`safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>` despacha
por meio de `@intrinsic("sys_getentropy", buf, len)` tanto no Nível 0 quanto
no AOT de Nível 1, validando `0 <= len <= 256` e um `buf` não nulo para
`len > 0`. No AOT de Nível 1, `verum_sys_getentropy` obtém entropia do SO de
acordo com o target triple — `getentropy` com `__error` no Darwin, loop de
syscall direta `SYS_GETRANDOM` em linha tentando novamente em `-EINTR` no
Linux, `ProcessPrng` no Windows e `-ENOSYS` em alvos sem suporte — sem
fallback de preenchimento com zeros e sem libc fora das ABIs documentadas do SO.

## Alinhamento de página {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## Memória do sistema operacional {#os-memory}

Alocação direta multiplataforma no SO em `core.sys.common` (respaldada por
`mmap` / `VirtualAlloc`, contornando a CBGR):

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

Estas funções dão suporte ao alocador de segmentos em `mem`. Chamadas de
proteção e aconselhamento específicas de plataforma (`mmap`, `munmap`,
`mprotect`, `madvise` no Linux/Darwin; `VirtualAlloc`, `VirtualFree`,
`VirtualProtect` no Windows) residem em `core.sys.linux.mem`,
`core.sys.darwin.libsystem` e `core.sys.windows.kernel32`.

---

## Threads e TLS {#threads-and-tls}

Auxiliares multiplataforma de thread e CPU exportados de `core.sys`:

```verum
public fn get_thread_id() -> UInt64          // TID nativo do SO (core.sys.common)
public fn num_cpus() -> Int                  // contagem de CPUs online (core.sys)
```

Criação de threads do SO e sincronização de baixo nível residem nos módulos
específicos de alvo:

| Módulo de plataforma | Tipos e auxiliares de thread | Tipos de sincronização |
|---|---|---|
| `core.sys.linux.thread` | `Thread` (alias de `LinuxThread`), `ThreadFn`, `ThreadError`, `spawn` (reexportado por `core.sys` como `spawn_thread`), `yield_now`, `futex_wait`, `futex_wake`, `futex_requeue` | `LinuxMutex`, `LinuxCondvar`, `LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread` (alias de `DarwinThread`), `ThreadFn`, `ThreadError`, `spawn`, `yield_now`, `current_thread`, `current_tid`, `futex_wait`, `futex_wake` | `DarwinMutex`, `DarwinCondvar`, `DarwinSpinLock`, `DarwinOnce`, `FutexMutex`, `FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`, `ThreadFunc`, `WindowsThreadError`, `spawn`, `yield_now`, `current_thread_id`, `futex_wait`, `futex_wake` (os aliases sem prefixo `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` são reexportados por `core.sys.windows`) | `WindowsMutex`, `WindowsCondvar`, `WindowsSpinLock`, `WindowsOnce`, `Win32Semaphore` |

### TLS (armazenamento local à thread) {#tls-thread-local-storage}

Módulos de inicialização de TLS por plataforma (`core.sys.linux.tls`,
`core.sys.darwin.tls`, `core.sys.windows.tls`) gerenciam o bloco de controle
por thread (`ThreadControlBlock` / `DarwinThreadControlBlock` / `WindowsThreadControlBlock`) via
`init_main_thread_tls`, `create_thread_tls`, `cleanup_thread_tls`,
`get_current_tcb`, `get_tid_fast` e `check_stack_guard`, além das operações de
slot de contexto por thread (`ctx_get`, `ctx_set`, `ctx_clear`, `ctx_push`,
`ctx_pop`). No Linux, `core.sys.linux.tls` lê e escreve campos do TCB por meio
dos intrínsecos de TLS de baixo nível do runtime (`tls_read_ptr`,
`tls_write_ptr`, `tls_read_i32`, `tls_write_i32`, `tls_read_usize`,
`tls_write_usize`).

---

## Sistema de contextos (armazenamento V-LLSI) {#context-system-v-llsi-storage}

O sistema dinâmico `using` / `provide` armazena suas vinculações em slots de
contexto TLS por thread (`MAX_CONTEXT_SLOTS = 256`, `CONTEXT_STACK_DEPTH = 8`),
respaldados pelos intrínsecos de slot e quadro de VBC/AOT
(`ctx_slot_get_pointer`, `ctx_slot_set_pointer`, `ctx_slot_clear`,
`context_frame_push`, `context_frame_pop`).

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

Código de usuário interage com isso via `provide` / `using` — consulte
[Linguagem → sistema de contextos](/pt-br/docs/language/context-system).

### `core.sys.context_ops` — superfície bruta de TLS + DI da V-LLSI {#core-sys-contextops-raw-v-llsi-tls-di-surface}

Os invólucros finos em `core.sys.context_ops` ficam uma camada abaixo da API
tipada `ctx_*` acima. Eles recebem um slot ou `type_id` bruto indexado por
`Int` e o repassam diretamente ao intrínseco subjacente do interpretador / AOT.
Use essa superfície apenas em código de implementação de runtime; código de
usuário deve recorrer à família tipada `ctx_*`.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // teto da arena por thread da V-LLSI

public fn tls_get(slot: Int) -> Int                    // lê slot de TLS
public fn tls_set(slot: Int, value: Int)               // escreve slot de TLS

public fn context_provide(type_id: Int, value: Int)    // empilha valor de DI
public fn context_get(type_id: Int) -> Int             // provide mais recente para type_id
public fn context_end(type_id: Int)                    // desempilha o provide mais recente

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // desempilha o topo (Nível 1 invoca o callback)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // trunca a pilha até depth
```

#### Contrato Nível 0 vs Nível 1 {#tier-0-vs-tier-1-contract}

| Operação | Nível 0 (interpretador) | Nível 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | ida e volta via `state.context_stack` | ida e volta via TCB por thread |
| `context_provide` / `context_get` / `context_end` | ida e volta via `state.context_stack` | ida e volta via TCB por thread |
| `defer_register` / `defer_run_to` / `defer_depth` | mantém pilha `(fn_id, arg)` — rastreamento de profundidade preciso | mantém pilha + despacho de callback de limpeza |
| `defer_execute` (invocação de callback) | **não invocado** — o interpretador não consegue sintetizar despacho indireto `fn(Int) -> Int` | invocado via maquinário de quadro de chamada |

No Nível 0, os intrínsecos de TLS, contexto e rastreamento da pilha de defer
da V-LLSI são roteados pela pilha de contexto do interpretador; o despacho do
callback de `defer_execute` executa nativamente no AOT de Nível 1. Consulte
`core-tests/sys/context_ops/` para a suíte de conformidade.

---

## Tipos de valor — `sys.io_engine` {#value-types-sys-ioengine}

Tipos de valor com tipos de refinamento usados pelo protocolo do motor de E/S
abaixo.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // sempre não negativo
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### Construtores e acessores de `EngineDuration` {#engineduration-constructors-and-accessors}

| Construtor | Retorno |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns (≈ 584 anos) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (limite de 1 ano) |

| Acessor | Retorno |
|---|---|
| `d.as_nanos()` | `d.0` (identidade) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | limita em `EngineDuration.MAX` |
| `d.saturating_sub(other)` | limita inferiormente em `EngineDuration.ZERO` |
| `d.to_timespec()` | projeção para `timespec` POSIX |

### Predicados de `Fd` {#fd-predicates}

| Método | Semântica |
|---|---|
| `Fd.INVALID` | sentinela `Fd(-1)` |
| `f.as_raw()` | acessor `Int32` |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (entra em pânico se inválido) |

### Descritores padrão {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## Motor de E/S {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // impl padrão sobre `wait`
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

// Os campos de payload nas variantes de CompletionOp têm escopo `public(in core.sys)`.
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
    | Close { fd: Fd }              // Fd, não ValidFd — pode já estar fechado
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // o próprio token do chamador, ecoado de volta
    result: Int32,                  // negativo = errno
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
type ErrnoCode is Int32 { > 0 };    // refinado: um errno nunca é <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

Use `submit_one(op, user_data)` para transferir uma operação a um driver.
Para um lote, `submit(ops)` toma emprestada uma fatia mutável de operações e
seus rótulos de conclusão. `OpBatch.submit_to` precisa de um lote mutável. Seu
método `as_slice()` fornece acesso somente leitura para inspeção.

O driver processa o lote em ordem. Uma contagem bem-sucedida identifica o
prefixo aceito. Se a primeira operação falhar, o driver retorna um erro.
Mantenha cada buffer aceito vivo até que sua operação conclua ou o cancelamento
seja confirmado. Mantenha buffers graváveis exclusivos por todo esse intervalo.
O empréstimo mutável na submissão por si só não impõe o tempo de vida de uma
operação pendente.

`op_timeout(ts)` recebe seu `TimeSpec` de dois campos por valor.

No Darwin, dois no-ops podem carregar o mesmo rótulo de 64 bits. Cada um produz
uma conclusão separada de zero bytes, e `user_data()` retorna o rótulo
original. A mesma espera pode coletar um resultado imediato e um evento de
temporizador do kernel. A conclusão genérica de leitura e escrita no Darwin
ainda usa notificações de prontidão. Use as APIs de leitura e escrita de
descritor quando precisar dos bytes transferidos.

`create_io_engine` recebe uma profundidade de fila e retorna `some E: IOEngine`.

Escolhas por plataforma:

- **Linux**: `IoUringDriver` (fallback: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` e `op_write(fd, buffer, offset)` preservam o
deslocamento de bytes com sinal. Passe `-1` para avançar a partir da posição
atual do arquivo, `0` para iniciar do começo ou um deslocamento positivo para
E/S posicional. Ambos os construtores rejeitam deslocamentos abaixo de `-1`.

No macOS, `KqueueDriver.add_read_oneshot(fd, token)` registra uma notificação
de prontidão. `add_timer(id, milliseconds, token, oneshot)` registra um
temporizador. `poll(0)` retorna imediatamente, um timeout positivo é medido em
milissegundos e um timeout negativo aguarda indefinidamente. Leia
`get_event(i)` para índices abaixo da contagem retornada. A conclusão carrega
o token original de 64 bits. `close()` libera o descritor e descartar um
driver ativo também o fecha. Um descritor legível ainda precisa de uma leitura
para transferir seus bytes.

`create_io_engine` converte falhas de inicialização do backend em
`EngineIoError`. Use `EngineIoError.from_os(error)` para um `OSError`, ou
`EngineIoError.from_os_code(code)` para um código `Int` nativo do alvo de
compilação. Nenhuma das conversões estreita o código para `Int32`.

Categorias conhecidas permanecem estruturadas; erros sem uma categoria portável
mantêm seu código do SO e mensagem de diagnóstico em `Other`. O Linux tenta epoll
quando a inicialização do io_uring falha e retorna o erro do epoll se esse
fallback também falhar. A fábrica não retém ambas as falhas.

Esses conversores interpretam códigos errno ou WinError, não valores NTSTATUS.
O caminho de conclusão IOCP do Windows ainda precisa de tradução correta de
NTSTATUS e contagens de bytes de conclusão com largura completa; o suporte
portável a classificação de erros não estabelece a correção desse backend de
conclusão.

---

## Observador do sistema de arquivos — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Monitoramento nativo e orientado a eventos do sistema de arquivos sobre o
recurso de kernel de cada plataforma:

| Plataforma | Backend |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (syscalls diretas `inotify_init1` + `inotify_add_watch`) |
| Windows | `ReadDirectoryChangesW` (overlapped + WaitForMultipleObjects) |

Latência submilissegundo, orientado pelo kernel; sem sobrecarga de polling.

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
    /// Abre um novo observador. `Err` quando o backend nativo estiver
    /// indisponível ou não puder ser inicializado.
    public fn new() -> Result<FsWatcher, Text>;

    /// Adiciona um caminho ao conjunto observado. O mesmo caminho pode ser
    /// adicionado mais de uma vez; eventos disparam uma vez por registro.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Remove uma observação adicionada anteriormente. Remover um caminho que
    /// nunca foi adicionado retorna `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Aguarda o(s) próximo(s) evento(s). Uma LISTA VAZIA significa que o
    /// timeout expirou, não um erro. Timeout em milissegundos; `-1` bloqueia
    /// indefinidamente.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

Não há `.watch()`, `.recv()` nem `.recv_with_timeout()` — o conjunto de
observação é gerenciado com `add`/`remove` e os eventos são drenados por `wait`,
que retorna uma LISTA porque um único despertar do kernel pode carregar vários
eventos. Uma espera limitada é `wait(ms)`; uma espera bloqueante é `wait(-1)`.

:::caution{title="Limitação do interpretador de Nível 0"}
`FsWatcher.new()` entra em pânico sob o interpretador antes de qualquer
atividade de sistema de arquivos ser executada:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Os tipos funcionam normalmente — `FsEventKind` e `FsEvent` constroem, fazem
correspondência e preservam ida e volta — assim como o restante da camada `sys`
ao redor, o que torna a falha fácil de passar despercebida: ler e escrever
arquivos via `io.file` funciona no mesmo programa. A assinatura acima é o que
`core/` declara, e é contra ela que uma compilação AOT compila; a execução ao
vivo de `FsWatcher.new()` no interpretador não é suportada.
:::

---

## Bloqueios de arquivo por faixa de bytes — `sys.locking` {#byte-range-file-locks-sys-locking}

Invólucro tipado de alto nível em torno das primitivas por plataforma `fcntl`
(`F_OFD_SETLK` no Linux, `F_SETLK` no Darwin) e `LockFileEx` (Windows) em
`sys.common`. A superfície voltada ao usuário expressa o ciclo de vida por meio
de um `LockHandle` afim que consome seu receptor em `unlock`, evitando
vazamentos de bloqueio no descritor de arquivo subjacente.

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = "do início até o EOF"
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

O protocolo de bloqueio SQLite de 5 estados (SHARED / RESERVED / PENDING /
EXCLUSIVE) é construído sobre essas primitivas em
`core.database.sqlite.native.l0_vfs.locking`. Apenas consultivo no POSIX;
obrigatório no Windows; NFS não é suportado (`try_lock` retorna
`LockError.IoFailure` em sistemas de arquivos sem suporte).

---

## Persistência resistente a falhas — `sys.durability` {#crash-safe-persistence-sys-durability}

Superfície de reexportação com nomes de intenção sobre as primitivas de
durabilidade em `sys.common`. Os chamadores preferem `mount
core.sys.durability.{full_fsync, sync_directory}` em vez de acessar o
namespace comum genérico, para que a intenção fique visível no ponto de
importação.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

Backends por plataforma:

| Plataforma | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | syscall direta `fsync(fd)` | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)` (descarrega o cache de escrita do disco, mais forte que `fsync` comum) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | no-op (NTFS registra atualizações de diretório de forma síncrona no journal) |

Usado por [`core.database`](/pt-br/docs/stdlib/database) entre a descarga de quadros WAL
e o checkpoint, e por [`core.io`](/pt-br/docs/stdlib/io) para persistência atômica
de escrita e renomeação.

---

## Inicialização {#initialization}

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

// `SysInitPanicInfo`, que transporta a localização como três campos
// simples em vez de um `SourceLocation`. Não há id de thread.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()` não recebe parâmetros e inicializa TLS, o sistema de
contextos, o alocador CBGR e o manipulador de pânico em sequência
(`verum_shutdown()` os encerra na ordem inversa). As variantes de erro nomeiam
o subsistema que falhou ao iniciar, cada um com um `reason`. A função
`panic_impl` nunca retorna.

A função insegura `core.sys.init.set_panic_handler` recebe um callback. O
callback recebe `&SysInitPanicInfo`, retorna `()` e nunca deve entrar em
pânico. O compilador verifica se o callback executa de forma síncrona e se o
descarte de cada valor capturado pode ser concluído sem suspender.

Um invólucro que aceita um `fn(&SysInitPanicInfo)` arbitrário perde a garantia
sobre os valores capturados. Encaminhar esse parâmetro para `set_panic_handler`
falha mesmo dentro de um bloco `unsafe`. Passe uma função síncrona nomeada
diretamente ou registre uma closure na qual o compilador possa verificar suas
capturas.

---

## Operações de tempo — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` é a camada no nível de syscall sobre a qual
[`core.time`](/pt-br/docs/stdlib/time) se apoia. Dois tipos registro e uma
pequena superfície de funções livres roteiam para três funções brutas decoradas
com `@intrinsic` (`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`,
`__time_now_ms_raw`) cujo runtime é implementado em
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs`
(interpretador / Nível 0) e `crates/verum_codegen/src/llvm/platform_ir.rs`
(AOT / Nível 1).

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Método | Retorno | Semântica |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Leitura de relógio monotônico — não negativo, não decrescente entre chamadas sequenciais. POSIX `clock_gettime(CLOCK_MONOTONIC)` / equivalente. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, expresso como Duration. |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`. |

### `SysTimeOpsDuration` {#systimeopsduration}

| Construtor | Retorno |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| Acessor | Retorno |
|---|---|
| `d.as_nanos()` | `d.nanos` (identidade) |
| `d.as_micros()` | `d.nanos / 1_000` (truncamento inteiro em direção a zero) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

A cadeia de acessores forma um refinamento: `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Funções livres {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // dorme por d.nanos
public fn sleep_ms(ms: Int)              // dorme por ms milissegundos
public fn sleep_secs(s: Int)             // dorme por s segundos
public fn wall_clock_ms() -> Int         // milissegundos desde a época Unix (relógio de parede)
```

### Conformidade e limitações conhecidas {#conformance-open-defects}

Consulte [a tabela de status dos módulos abaixo](#module-status) para a
cobertura por módulo. Tanto a API aritmética (`SysTimeOpsDuration.from_*`,
`as_*`, `zero`) quanto a API de relógio (`SysTimeOpsInstant.now`, `elapsed`,
`duration_since`) passam sob o interpretador e AOT.

---

## Operações de arquivo — `sys.file_ops` {#file-operations-sys-fileops}

Fino invólucro no lado Verum sobre as syscalls POSIX canônicas de arquivo. O
newtype `OpenMode` empacota os padrões de bits canônicos das flags `O_*` para
que os chamadores não precisem importar constantes específicas de plataforma
diretamente.

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // None em ENOENT
public fn write_file(path: Text, content: Text) -> Bool  // true em caso de sucesso
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // false se ausente
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // sentinela -1
```

O contrato de erro é intencionalmente com perda nesta camada — o chamador
recebe um `Maybe` ou `Bool` e espera-se que consulte `errno` separadamente se
for necessária propagação estruturada de erros. `core.io.fs` é o formato de
nível mais alto que canaliza por `Result<T, OSError>`.

---

## Operações de processo — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" quando stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` e `arg_count()` expõem a mesma invocação que `core.base.env`. Use
`core.base.env.arg(i)` para acesso indexado opcional. Use `arg_unchecked(i)`
quando o chamador tiver estabelecido `0 <= i < arg_count()`. Um índice fora
dos limites interrompe a execução.

A entrada de baixo nível `init_process_args(argc, argv)` em `core.sys.common`
e sua API de encaminhamento em `core.base.env` é insegura. Ela aceita a tabela
de argumentos `*const *const Byte` de propriedade do SO, não uma referência
gerenciada. O chamador deve inicializá-la uma vez antes de iniciar outras
threads e manter a tabela e suas strings terminadas em NUL vivas durante todo
o tempo de vida do processo. Os getters brutos de argumentos e de ambiente
preservam esse contrato de propriedade; eles não estendem o tempo de vida de
um buffer local. No macOS, `core.sys.darwin.libsystem.process_environment()`
lê a tabela de ambiente do processo; os chamadores devem sincronizar o acesso
com alterações nesse ambiente.

---

## Criação nativa de processos segura após fork — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

Implementação por syscalls diretas `pipe` + `fork` + `dup2`/`dup3` + `execve`
para Linux e macOS (zero libc, zero shims em C), que dá suporte a
`core.io.process` e `core.shell`. Para permanecer estritamente segura para
sinais assíncronos após `fork()`, a thread-pai pré-materializa um bloco de
bytes `argv` contíguo terminado em NUL e uma tabela de ponteiros antes do fork;
o filho nunca aloca, adquire bloqueios nem toca no TLS do runtime, saindo
diretamente com `_exit(127)` / `exit_group(127)` se `dup` ou `execve` falhar.

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // -1 se não redirecionado por pipe
    public stdout_fd: Int,   // -1 se não redirecionado por pipe
    public stderr_fd: Int,   // -1 se não redirecionado por pipe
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

`native_fd_write_all` e `native_fd_read_chunk` operam em buffers de pilha de
4096 bytes e tentam novamente em `EINTR` internamente. No Windows, todas as
quatro funções retornam `Result.Err(...)` direcionando os chamadores para
`core.io.process`.

---

## Primitivas de sinais — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal` (Anel 3) detém o ADT multiplataforma `Signal` (18 variantes
POSIX com métodos puros `to_raw`, `from_raw`, `name` e `is_catchable`), o controle bruto de
disposição (`ignore_signal`, `reset_signal`, `raise_signal`), o `SignalFlag`
atômico, callbacks automáticos sem captura no processo (`on_signal`), registros
com captura e escopo (`affine SignalRegistration`) e a taxonomia de 6 variantes
`SignalError`. Os observadores de kernel por plataforma residem em
`core.sys.linux.signal_watch.SignalWatch` e
`core.sys.darwin.signal_watch.SignalWatch`.

Consulte **[`core.signal`](/pt-br/docs/stdlib/signal)** para a tabela completa
de números de sinal, a arquitetura em três camadas (`core.sys.signal` →
`core.signal` → `core.shell.signal`) e exemplos de uso assíncrono.

---

## TCP / UDP bruto — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Tipos de socket de fallback somente para FFI. A API rica voltada ao usuário
vive em [`core.net.tcp` / `core.net.udp`](/pt-br/docs/stdlib/net) —
`RawTcpStream`, `RawTcpListener` e `RawUdpSocket` aqui são as formas brutas às
quais o código de usuário NÃO deve recorrer, a menos que esteja explicitamente
contornando a fronteira assíncrona de `IoEngine` (por exemplo, em suítes de
teste de baixo nível).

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

O prefixo de nome `Raw*` é obrigatório — antes da renomeação, os nomes nus
`TcpStream` / `TcpListener` / `UdpSocket` sombreavam silenciosamente a API rica
`core.net.*` e quebravam a busca do método `addr.port()`.

---

## Status dos módulos {#module-status}

Cada módulo `core.sys.*` carrega um status explícito de conformidade para que
você possa ver quais partes da superfície são testadas em conformidade e quais
permanecem parciais. O status é a tabela-verdade sobre a superfície da API do
módulo conforme exercitada por `core-tests/sys/<module>/` tanto sob
`verum test --interp` (interpretador VBC de Nível 0) quanto sob `verum test --aot`
(LLVM AOT de Nível 1).

| Status | Significado |
|---|---|
| **complete** | Tudo o que **stable** exige, mais o padrão de cobertura que o inventário de conformidade define para sua nota máxima: leis algébricas fixadas por testes de propriedade, integração entre módulos da stdlib verificada e achados de auditoria do módulo resolvidos ou encaminhados. Um módulo **stable** é promovido a **complete** quando isso é concluído — os dois não são sinônimos. |
| **stable** | Todo método público testado em conformidade. Leis algébricas fixadas por testes de propriedade exaustivos ou de domínio amplo. Integração entre módulos da stdlib verificada. Interpretador e AOT concordam em cada teste. Seguro para depender em produção. |
| **partial** | Subconjunto da API pública testado em conformidade. O restante é exercitado em `regression_test.vr` via testes marcados com `@ignore` (ou em estilo de contorno) fixando os defeitos específicos que bloqueiam a cobertura. A superfície de API não ignorada é segura; todo o resto é documentado por módulo em "Limitações conhecidas". |
| **regression-only** | O módulo é bloqueado por defeitos a montante na stdlib / na linguagem. Os testes da API pública permanecem desabilitados; apenas regressões marcadas com `@ignore` fixam os formatos de defeito. Não use em produção. |
| **undocumented** | A documentação nesta referência é autoritativa, e o módulo não é roteado pela suíte de conformidade `core-tests/`. A página atual é um retrato de melhor esforço do código-fonte; ela pode divergir do comportamento em runtime. |
| **unverified** | A suíte de conformidade não foi executada contra este módulo, portanto nada em sua linha é uma medição. Distinto de **undocumented**: o módulo ESTÁ roteado em `core-tests/`, mas nenhum resultado foi registrado desde a verificação de vivacidade que passou a exigir um. |

| Módulo | Status | Suíte de conformidade |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — a superfície em nível de tipos é coberta: `PAGE_SIZE`, os auxiliares de alinhamento de página, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysMemoryOrdering`, `SysContextError`, `FcntlLockKind` e as famílias de constantes `ACCESS_*` / `SEEK_*` / `F_*LCK`, além dos limites de slots de contexto. |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — taxonomia portável de 15 variantes `OSErrorKind` coberta diretamente no interpretador; classificação de código por alvo (`native_error_kind`, `native_error_message`) exercitada transitivamente via `core-tests/sys/common`. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — suítes unitárias, de propriedade e de regressão cobrem cada alias de ABI C (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) em ida e volta por construção de tuple-newtype e os sentinelas `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR`. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — suítes unitárias, de propriedade, de integração e de regressão cobrem operações de bit único, máscara, máscara de campo e ida e volta extract-insert, incluindo chamadas de funções livres entre módulos. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — variantes e despacho de `BarrierKind`, `compiler_barrier`/`dmb`, leis de campo de bits de `MemoryFlags` e `MemoryRegion.end`/`.contains` passam sob `--interp`. Constantes de `MemoryFlags` e caminhos mapeados em hardware de `MmioRegister<T, MODE>` / `VerifiedRegister` permanecem parciais. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` suporta atualizações de estado não bloqueantes, empréstimos exclusivos e detecção de atualização falha. `CriticalSection` em modo hospedado deixa a máscara de interrupções de hardware sob controle do SO. [Suíte de conformidade de interrupt](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — tanto a API aritmética (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) quanto a API de relógio (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) passam sob `--interp` e `--aot`. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — padrões de bits de `OpenMode` (`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`), vinculações canônicas `core.intrinsics.runtime.os.{__file_*_raw}` e sentinelas de erro de caminho ausente são cobertos; integração de leitura/escrita ao vivo em diretório temporário permanece parcial. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — nomes canônicos `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, evitando sombreamento de `core.net.*`), ida e volta de fd e `connect` retornando `None` em portas não roteáveis são cobertos. Idas e voltas de sockets ao vivo permanecem adiadas aguardando um par de fixtures. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — `ProcessExitStatus.success ↔ code==0`, curto-circuito de fd inválido em `SysChild` e coerência de `args`/`arg_count` são cobertos; integração de `spawn`/`run` ao vivo permanece parcial. |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — Suítes unitária, de propriedade, de integração e de regressão. Construção do registro `SpawnResult` + identidade de projeção de cada campo em 8 configurações de captura (triplas de `Bool` 2^3); disjunção do sentinela fd `-1` em relação a fds válidos; tricotomia de pid de `fork(2)` via ADT personalizado `ForkOutcome`; iteração de frota `SpawnResult × List<SpawnResult>` + funil de erro `Result<SpawnResult, Text>` + despacho de 4 variantes de `CaptureMode` + elevação `Maybe<SpawnResult>`. Superfície de syscall ao vivo (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) + caminho Windows adiados. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, persistência de `tls_set`/`tls_get` entre retornos de invólucros, a tripla de DI `context_provide`/`context_get`/`context_end` e o rastreamento de `defer_depth` passam sob `--interp`; a invocação de callback de `defer_execute` permanece exclusiva de AOT de Nível 1. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — o interpretador no macOS entrega sinais reais a callbacks de processo e registros com escopo. O executável nativo no macOS também suporta disposições ignoradas e padrão. [Tratamento de sinais](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — `FsEventKind` de 5 variantes (`Created`/`Modified`/`Deleted`/`Renamed`/`AttribChanged`) + impl `Clone` + ida e volta do registro `FsEvent` fixados. A suíte de integração adiciona despacho exaustivo de 5 variantes + predicado `is_content_mutation` (`Created`/`Modified`/`Deleted` vs `Renamed`/`AttribChanged`) + redução `events.iter().filter(content_mutation).count()` sobre `List<FsEvent>` + identidade de ida e volta de padrão de variante. `FsWatcher.new()` / `add` / `remove` / `wait` NÃO são cobertos, e o motivo não é falta de fixture: `FsWatcher.new()` entra em pânico sob o interpretador com um stub entre módulos não resolvido antes de atingir qualquer atividade de sistema de arquivos. Veja a caixa de atenção acima. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — Álgebra de anel de `EngineDuration` (escala `from`/`as`, soma/subtração saturante, leis de identidade) + partição de `Fd` (`valid ↔ raw >= 0`) + `Fd.INVALID = -1` + registro `TimeSpec` fixados de ponta a ponta. A suíte de integração adiciona `saturating_add` no limite `MAX` + ida e volta `EngineDuration ↔ TimeSpec` em valores compostos sub-segundo + funil `Fd × Maybe` de `open(2)` + padrão máximo-via-fold de `EngineDuration` sobre `List` + elevação de `TimeSpec` via correspondência de padrão `Maybe`. Ida e volta do protocolo `IOEngine` + 16 variantes de `CompletionOp` + validação de refinamento `Port`/`BoundPort` + `RawSocketAddr` V4/V6 adiados. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — `InitError` de 6 variantes (`TlsFailed`/`ContextFailed`/`AllocatorFailed`/`PanicHandlerFailed`/`AlreadyInitialized`/`NotInitialized`) + leis de `Eq` (reflexividade / simetria / sensibilidade a payload) + conteúdo de `.message` fixados. `verum_init` / `verum_shutdown` / `panic_impl` adiados (tempo de inicialização + tempo de encerramento; fora do escopo de testes em processo). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — Reexportações com nomes de intenção (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) resolvem via cadeia `public mount core.sys.common.X`. Funil de erro (`Result<(), OSError>` em fd inválido) fixado entre `full_fsync` + `data_only_fsync` com a varredura de fd inválido. Ida e volta de caminho feliz + fatia de bytes CBGR de `pread`/`pwrite`/`sync_directory` adiados. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — Os contratos de dados de `FileLockKind`, `LockRegion` e `LockError` são cobertos. As leis de região incluem reflexividade, simetria, disjunção, adjacência, sobreposição de byte único e o sentinela EOF `-1`. Idas e voltas de `try_lock`/`unlock` ao vivo exigem uma fixture de fd. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — valores canônicos de errno BSD (`EAGAIN=35`, `EWOULDBLOCK` com alias, `ENOENT=2` universal), predicados classificadores com disjunção e verificações totais sobre `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — constantes POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), álgebra de potências de dois de `PROT_*`, partição de `SEEK`, flags específicas do Darwin (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`) e `safe_getentropy` via `@intrinsic("sys_getentropy", buf, len)`. Os invólucros FFI ao vivo restantes são parciais. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*` (`0..=14`, `KERN_ABORTED=14`), `VM_PROT_*` potências de dois de 3 bits (`DEFAULT=READ\|WRITE=3`, `ALL=7`) e verificações de largura de `KernReturn(Int32)`. FFI Mach ao vivo adiado. |
| **`darwin/thread`** | **partial** | No macOS nativo, `DarwinThread.spawn` executa um callback síncrono em uma nova pthread com seu próprio TLS. O chamador deve manter o argumento opaco válido enquanto o worker o utiliza. `join()` retorna o resultado do worker, e um segundo join retorna `DarwinThreadError.AlreadyJoined`. Um callback com capturas retorna `DarwinThreadError.CapturedCallback` antes da criação da thread. O interpretador relata que a execução isolada de pthread não é suportada. [Suíte de conformidade](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — constantes `CLOCK_*_ID` (`MONOTONIC=6`, distinto do `1` do Linux), distinção aos pares e limites de faixa do kernel. Leitores de relógio ao vivo adiados. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — Cada pthread possui um bloco de controle precedido por uma página nativa protegida. `guard_page_size()` retorna o tamanho de página reportado pela libSystem. Criação e busca expõem ponteiros brutos válidos na thread chamadora até a limpeza ou saída da thread. `get_tid_fast()` lê o ID de thread do kernel em cache a partir desse mapeamento. Ele retorna `None` antes da inicialização e após a limpeza. Zeros de slot de contexto representam vinculações vazias. A suíte de conformidade cobre o tamanho de página, limites de slot e profundidade e as oito variantes de `SysTlsError`. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — variantes de `DarwinIoDriverError` e `DarwinIoOpKind`, `from_errno`, `is_retryable` e `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`. A prontidão é verificada com um pipe real, temporizadores one-shot e um registro rejeitado. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — equivalência de caminhos no guarda-chuva entre `libsystem`, `mach`, `errno`, `tls`, `io`, `thread` e `time`. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11` (distinto do `35` do Darwin), `EWOULDBLOCK≡EAGAIN`, distinção na sequência POSIX baixa `1..=30` e disjunção de predicados. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*` (`1`/`2`/`4`), `MAP_*` específicos do Linux (`MAP_ANON=0x20`, `MAP_ANONYMOUS≡MAP_ANON`) e distinção aos pares. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — IDs de relógio do Linux (`REALTIME=0`, `MONOTONIC=1`, `BOOTTIME=7`, `TAI=11`) e distinção aos pares. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — constantes de vetor auxiliar `AT_*` (`NULL=0`, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33`) e IDs consecutivos UID/EUID/GID/EGID. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — flags `CLONE_*` (`VM=0x100`..`NEWPID=0x20000000`), `SIGCHLD=17` e disjunção de potências de dois aos pares. `clone(2)` ao vivo adiado. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — operações `arch_prctl` (`SET_GS=0x1001`..`GET_GS=0x1004`), `TLS_ALIGN=64`, `STACK_GUARD_MAGIC` e `MAX_CONTEXT_SLOTS=256`. TCB ao vivo adiado. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — constantes e flags de bit `SETUP` / `ENTER` / `REGISTER` do `io_uring`. Anel `io_uring` ao vivo adiado. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — constantes de ABI invariantes à arquitetura (`TIOCGWINSZ`, operações `fcntl`, `FD_CLOEXEC`, `O_NONBLOCK`, flags de espera, operações futex). Números `SYS_*` e `syscall6` bruto adiados. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — números `SYS_*` em aarch64 (`READ=63`, `WRITE=64`, `CLOSE=57`, `OPENAT2=437`, bloco consecutivo de leitura/escrita, `SYS_FSYNC+1=SYS_FDATASYNC`). Valores de x86_64 condicionados. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — disjunção de `PROT_*`/`MAP_*`, `MAP_ANON≡MAP_ANONYMOUS`, classificação de `errno`, distinção de `CLOCK_*` e verificações de divergência multiplataforma. A validação AOT requer um alvo Linux (`@cfg(target_os="linux")`). |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — ADT de 8 variantes `BpfError` (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`), leis de `Display` e `Eq`, funis de agregação e despacho de classe de erro sensível a errno. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — Carregador de mapas `SYS_BPF` em Verum puro; injetividade do discriminante `MapType` e rótulos wire, limites de `MapConfig`, campos de descritor e formatos de resultado/buffer de valor são cobertos. CRUD ao vivo via syscall `bpf(2)` requer um hospedeiro Linux com permissões BPF. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — Carregador e anexador de programas `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` em Verum puro (UAPI `<linux/bpf.h>` x86_64 e aarch64, zero libc, zero shims C); discriminantes `ProgramType` e `AttachType`, idas e voltas de bytecode e descritor, fds distintos de link/programa, campos de licença e formatos de resultado do verificador/erro são cobertos. Carregamento e anexação ao vivo requerem um hospedeiro Linux. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — contratos de dados de reexportação no guarda-chuva e montagem em Verum puro de programa, mapa e link XDP/TC/socket-filter/tracepoint/kprobe/cgroup são cobertos. `load_program`, anexação e operações de mapa ao vivo requerem um hospedeiro Linux. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — constantes `NTSTATUS` cobrindo todos os quatro domínios de severidade, despacho de bits de severidade (`is_success` / `is_information` / `is_warning` / `is_error`), acessores de campos de bits (`code` / `facility` / `status_code`), `to_win32_error`, `name()` e classificadores de retry/not-found/access-denied. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — constantes Win32 (`MEM_*`, `PAGE_*`, `FILE_*`, `CREATE_*`, `OPEN_*`, `ERROR_*`, `WAIT_*`, handles padrão, `TLS_OUT_OF_INDEXES`) e disjunção de máscaras de bits. Vinculações FFI (`CreateFileW`, `ReadFile`, `WaitForSingleObject`, …) adiadas para o runner Windows. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — newtype `Handle`, flags de atributo de objeto `OBJ_*`, constantes de máscara de acesso padrão e `FILE_*` e códigos de disposição de `NtCreateFile`. Vinculações FFI `Nt*` adiadas para o runner Windows. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`, `CONTEXT_STACK_DEPTH=8`, `TCB_MAGIC`, constantes de pilha/página de guarda e ADT de 8 variantes `WindowsTlsError` com `Display`. Alocação de TCB e `TlsAlloc` adiados para o runner Windows. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — constantes de escala de tempo, `WINDOWS_EPOCH_OFFSET` e aritmética e conversões de `WindowsDuration`. `WindowsInstant` (`QueryPerformanceCounter`), `sleep` e `system_time` adiados para o runner Windows. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`, constantes de estado `Once` e ADT de 11 variantes `WindowsThreadError` com `message()`. Primitivas de thread/sincronização ao vivo adiadas para o runner Windows. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — constantes de socket do Windows (`AF_INET6=23`, `SOL_SOCKET=0xFFFF`, `SO_ERROR=0x1007`, `INVALID_SOCKET`) e layouts `WindowsSockaddrIn` / `WindowsSockaddrIn6`. Vinculações FFI de `ws2_32.dll` adiadas para o runner Windows. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`, constantes de timeout e idas e voltas de `WindowsIoToken`. `IocpDriver` e operações de E/S assíncrona adiados para o runner Windows. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — Alcançabilidade no guarda-chuva e preservação de valor entre os submódulos do Windows — cada reexportação documentada (NtStatus + STATUS_* / constantes Handle de kernel32 + GENERIC_/CREATE_/INFINITE/WAIT_/STD_*/INVALID_HANDLE_VALUE / constantes de TLS / escada de escala de tempo / catálogo de divergência POSIX-compat do winsock) resolve em tempo de compilação e produz o valor esperado em tempo de execução. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — Suítes unitária, de propriedade, de integração e de regressão. Aritmética bump de `BumpAllocator` (arredondamento de alinhamento, alocações sequenciais, sentinela de OOM retorna 0, semântica de reset) + invariante `used() + remaining() == capacity()` + `remaining` monotonicamente decrescente + contrato de alinhamento relativo à base do buffer + fixação de classe de defeito de que OOM NÃO avança o deslocamento. Invariantes vazio/cheio/len de `RingBuffer` em capacidades positivas + zero. Despacho exaustivo de 3 variantes de `PanicAction`. Integração: funil OOM `Maybe<Int>` + padrão de tabela de estruturas de bootloader + coexistência de dois alocadores independentes + coleção de ponteiros `List<Int>` em ordem crescente. Push/pop MMIO volátil e caminhos condicionados por `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / manipulador `Custom`) são cobertos pela suíte de conformidade embarcada em nível de linguagem. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — Suítes unitária, de propriedade, de integração e de regressão. Identidade `block_on` nos limites `Int`/`Text`/`Bool`/`Int.max`/`Int.min`; identidade de execução inline de `spawn_sync` em 3 formatos de função; ciclo de vida de dois estados de `SyncChannel<T>` (`Empty → Full(T) → Empty`) + envio em `Full` preserva existente (fixação de classe de defeito) + `recv` em `Empty` é `None` + alternância de N ciclos retorna a `Empty`; varredura de identidade de payload de `NoOpMutex<T>` sobre o domínio `Int` + lock/unlock preserva valor. Integração: pipeline produtor/consumidor de `SyncChannel` drenando `List<Int>` em acumulador + coletando recebidos de volta em `List` + padrão de retransmissão de 8 ciclos; payload de registro personalizado `NoOpMutex<IntPair>`. Verificação do gate de modo de compilação `@cfg(runtime="none")` e rejeição em tempo de compilação de `select`/canais permanecem acompanhadas separadamente. |
| `mod.vr` (guarda-chuva)| **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — Equivalência de caminhos de reexportação no guarda-chuva e invariantes de constantes entre `PAGE_SIZE`, `MAX_CONTEXT_SLOTS`, `CONTEXT_STACK_DEPTH`, `USIZE_BITS` e tipos reexportados (`OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `SysMemoryOrdering`, `MapFlags`). Reexportações condicionais por plataforma (`linux`/`darwin`/`windows`) e montagens `@cfg(runtime=*)` exigem validação específica por alvo. |

---

## Campos de bits e MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — primitivas de manipulação de bits {#core-sys-bitfield-bit-manipulation-primitives}

> **Status: partial**.
>
> As 8 funções livres mais `field_mask` e `USIZE_BITS` são definidas em
> `core/sys/bitfield.vr` e reexportadas por meio de `core/sys/mod.vr` (`bitfield.{...}`).
> A implementação é `pure`, `@inline(always)` e sem desvios (branchless), exceto
> nos limites documentados `width == 0` e `width >= USIZE_BITS` — sob
> monomorfização, cada chamada é rebaixada para uma ou duas instruções de CPU e
> dobrada quando os argumentos são constantes em tempo de compilação.
>
> Sob `--interp`, suítes unitárias, de propriedade, de integração e de regressão
> cobrem chamadas de funções livres entre módulos e idas e voltas de campos de
> bits. Sob AOT estrito, reexportações de campos de bits do guarda-chuva (como
> `mount core.sys.{extract_bits}`) e NOT bit a bit (`!mask`) em valores `USize`
> compilam de forma limpa; paridade mais ampla da suíte AOT permanece
> acompanhada separadamente.

#### Superfície canônica da API {#canonical-api-surface}

Todas as operações operam sobre `USize` — a palavra de campo de bits nativa da
plataforma que faz par com a língua franca `to_bits / from_bits` do protocolo
`BitfieldElement`. Em qualquer alvo de 64 bits o rebaixamento LLVM é idêntico
em bits a `UInt64`; em alvos embarcados de 32 bits `USize` estreita para 32
bits e as operações acompanham.

```verum
mount core.sys.bitfield;

// --- Constante de largura de bits --------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Operações de bit único --------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Operações de máscara ----------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Operações de campo ------------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Tabela de limites {#boundary-table}

Seja `N = USIZE_BITS`. Toda operação de campo eleva os casos de limite para
fora do caminho quente para que a chamada seja total sobre `0..=N`
independentemente das peculiaridades do conjunto de instruções hospedeiro.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (sem campo, sem alteração) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (completo) | `value` (leitura direta completa) | `bits` (sobrescrita completa) | `!0` (todos uns) |

A elevação de `width >= USIZE_BITS` existe porque o LLVM define `shl ?, N` como
poison quando `N >= bit_width`; em x86_64 o silício mascara ainda mais a
contagem de deslocamento para `N-1`, produzindo `1 << 0 = 1` em vez de "todos
uns". Sem a elevação, a expressão do caminho quente produziria UB no limite;
com ela, toda chamada é definida.

#### Leis algébricas {#algebraic-laws}

Toda operação carrega um contrato algébrico:

| Operação | Lei |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Idempotente**: aplicar duas vezes com a mesma máscara/índice equivale a aplicar uma vez. |
| `toggle_bit` | **Autoinversa**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Ida e volta**: `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` para qualquer `o + w ≤ USIZE_BITS`. |
| `field_mask` | **União disjunta**: `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)` quando `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Independência de campos adjacentes**: deixa inalterado todo bit fora de `[o, o + w)`. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` para todo `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (a forma de bit único é a forma de máscara especializada para uma máscara unitária). O mesmo vale para `clear_bit` ↔ `clear_bits`. |

#### Contratos do chamador (NÃO impostos em tempo de execução) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  para operações *_bit
offset + width <= USIZE_BITS    para *_bits / extract / insert
width <= USIZE_BITS             para field_mask / extract / insert
```

Violar estas condições produz silenciosamente o valor poison do LLVM do
deslocamento subjacente; computações subsequentes permanecem definidas, porém
com lixo. Os pontos de chamada de geração de código de campos de bits provam
essas invariantes a partir das anotações `@bits(N)` ao redor, portanto
verificações em tempo de execução seriam pura sobrecarga.

#### Exemplo — amostra empacotada de sensor {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// Amostra empacotada de 16 bits: canal de 4 bits | valor de 12 bits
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

#### Protocolos `BitfieldElement` e `Bitfield` {#bitfieldelement-and-bitfield-protocols}

Os protocolos sustentam os tipos `@bitfield` gerados pelo compilador
(consulte o atributo `@bitfield` abaixo):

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

O compilador deriva automaticamente `Bitfield` para qualquer tipo anotado com
`@bitfield`. Campos de bitfield têm uma restrição absoluta: não é possível
obter seu endereço (`&field` é proibido). O total de bits deve se alinhar a
fronteiras de byte (ou usar `@padding` explícito).

#### Atributo `@bitfield` e tipos derivados {#bitfield-attribute-and-derived-types}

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

Auxiliares de verificação em tempo de compilação (usados pelo rebaixamento de
`@bitfield`):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Limitações conhecidas {#open-defects}

Duas limitações no nível da linguagem afetam chamadores que importam constantes
ou variantes nuas entre módulos:

| Área | Limitação | Contorno |
|---|---|---|
| Montagens seletivas de `public const` | `mount X.{public_const}` não registra o nome da constante para geração de código, reportando variável indefinida. | Use acesso qualificado pelo módulo (`mount X; X.CONST`). |
| Expressões de retorno de variante nua sob AOT | A compilação AOT pode reportar `undefined variable: <VariantName>` para uma variante não qualificada em uma expressão de retorno. | Qualifique a variante com o nome de seu tipo (por exemplo, `Resolution.RsSeconds`). |

### MMIO — E/S mapeada em memória {#mmio-memory-mapped-i-o}

```verum
// O modo diz o que o hardware permite, não como o acesso é ordenado —
// todo acesso MMIO é volátil por construção.
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister`, parametrizado pelo modo em vez de armazená-lo,
// e construído a partir de um endereço em tempo de compilação.
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// De core.intrinsics.lowlevel.mmio, reexportados aqui.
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

Use `volatile_load_acquire` quando operações de memória posteriores precisarem
suceder à leitura do registrador. Use `volatile_store_release` quando operações
anteriores precisarem preceder a escrita no registrador. `core.sys.mmio` também
exporta `BarrierKind` para chamadas a `barrier`. A implementação atual de
`barrier` para hospedeiro possui um corpo vazio.

### Interrupções {#interrupts}

`core.sys.interrupt.InterruptCell<T>` armazena um único valor. Um callback
síncrono passado para `try_with` assume a propriedade desse valor e retorna
`(replacement, result)`. A célula instala `replacement` e retorna
`Result.Ok(result)`. O resultado pode tomar emprestado um valor fornecido de
forma independente pelo chamador.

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

Uma chamada recursiva ou outro chamador tentando atualizar a mesma célula
recebe `Result.Err(InterruptCellError.Busy)` imediatamente. Se o callback
desenrolar a pilha (unwind), o guarda libera a célula e acessos subsequentes
retornam `InterruptCellError.Poisoned`. Um chamador com acesso exclusivo à
célula pode usar `get_mut()` para obter `Result<&mut T, InterruptCellError>`.
`InterruptCellError` implementa `Display`, `Debug`, `PartialEq` e `Eq`.

`with_disabled` aplica a mesma atualização dentro de uma `CriticalSection`.
Seu guarda salva e restaura a máscara local de interrupções em alvos que
implementam mascaramento de interrupções de hardware. Em um processo hospedado,
o sistema operacional controla essa máscara e o bloqueio da célula serializa as
atualizações.

---

## Controle de permissões {#permission-gating-12-p3-2}

Todo intrínseco de syscall bruta (`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`) é registrado com o marcador
`IntrinsicHint.RequiresPermission`. A geração de código consulta o marcador
para inserir um portão
`__permission_check(scope, target) -> Result<(), PermissionDenied>` antes do
corpo do intrínseco, de modo que contextos em lista de negação (scripts em
sandbox, sub-rotinas com capacidades atenuadas) recebam uma recusa tipada em
vez de acesso silencioso a recursos do SO.

O marcador é imposto no nível do registro de intrínsecos por duas verificações
fixadas:

- Todo intrínseco da categoria `Syscall` carrega a dica; novos adicionados sem
  ela falham ruidosamente em tempo de construção do registro.
- Intrínsecos de `Time`, `Platform` e `Logging` que porventura carreguem
  `IoEffect` NÃO DEVEM carregar `RequiresPermission`. Impor controle de
  permissão neles forçaria cada `print()` e `monotonic_nanos()` a passar pelo
  roteador de permissões sem nenhum benefício de segurança (sem alvos de
  recursos controlados pelo chamador).

A inserção da verificação de permissões no lado da geração de código (com
cache por `(scope, target)`) está inativa no rebaixamento.

## Módulos específicos de plataforma {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// Syscall direta de seis argumentos (x86_64 `syscall` / aarch64 `svc #0`)
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// Invólucros comuns de syscalls
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// Processos
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// Sincronização e tempo (API canônica de futex em core.sys.linux.thread)
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// Drivers de E/S (core.sys.linux.io)
// IoUringDriver, EpollDriver

// Primitivas de sincronização (core.sys.linux.thread — baseadas em futex)
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### Carregador eBPF Linux em Verum puro (`core.sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `error.vr`, `map.vr`, `program.vr`) implementa
carregamento de programas eBPF Linux, CRUD de mapas e anexação diretamente em
Verum puro sobre as syscalls brutas `SYS_BPF`, `SYS_PERF_EVENT_OPEN` e
`SYS_IOCTL`, correspondendo à UAPI `<linux/bpf.h>` de x86_64 e aarch64 — com
zero libc e zero shims C/C++.

| Submódulo | Tipos | Funções |
|---|---|---|
| `bpf.error` | `BpfError` (`OsError { errno }`, `VerifierRejected { log }`, `InvalidAttachType { program, attach }`, `FeatureNotSupported(Text)`, `MapTypeMismatch { expected, actual }`, `SizeMismatch { expected, actual }`, `NotFound`, `UnsupportedHelper(UInt32)`) | `Display`, `Debug`, `PartialEq`, `Eq` |
| `bpf.map` | `MapType` (`Hash`, `Array`, `ProgArray`, `PerfEventArray`, `PercpuHash`, `PercpuArray`, `StackTrace`, `CgroupArray`, `LruHash`, `LpmTrie`, `Sockmap`, `RingBuf`, `BloomFilter`, …), `MapConfig`, `MapDescriptor` | `create_map(config: &MapConfig)`, `map_lookup(map, key, value_out)`, `map_update(map, key, value, flags)`, `map_delete(map, key)`, `map_iterate(map)` |
| `bpf.program` | `ProgramType` (`SocketFilter`, `Kprobe`, `SchedCls`, `SchedAct`, `Tracepoint`, `Xdp`, `PerfEvent`, `CgroupSkb`, `Tracing`, `Lsm`, `Syscall`, …), `AttachType` (`CgroupInetIngress`, `XdpDrv`, `PerfEvent`, `TraceFentry`, …), `ProgramBytecode`, `ProgramDescriptor`, `Link` | `load_program(bytecode: &ProgramBytecode)`, `attach_xdp`, `attach_tc`, `attach_cgroup`, `attach_tracepoint`, `attach_kprobe` |

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// FFI de libSystem.B.dylib e invólucro de entropia do SO
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Primitivas de Mach VM
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Os fluxos padrão do Windows resolvem `FileDesc.STDIN`, `FileDesc.STDOUT` e
`FileDesc.STDERR` com `GetStdHandle`. Outros descritores de arquivo carregam
seus handles Win32 existentes. Leituras e escritas síncronas passam um buffer
de bytes para `ReadFile` ou `WriteFile` e relatam a contagem de bytes
fornecida pelo Windows. Uma leitura que encontra fim de arquivo ou pipe
quebrado retorna zero bytes.

`core.sys.windows.kernel32` importa `GetStdHandle`, `GetLastError`, `ReadFile`
e `WriteFile` de `kernel32.dll` com a convenção de chamada do sistema. Também
declara APIs de arquivo e memória virtual como `CreateFileW`, `VirtualAlloc` e
`VirtualFree`. APIs nativas de arquivo como `NtCreateFile` são declaradas em
`core.sys.windows.ntdll`. O driver de porta de conclusão de E/S do Windows está
disponível como `core.sys.windows.IocpDriver`.

A rede Winsock2 (`core.sys.windows.winsock2`, apoiada por `ws2_32.dll`) é
reexportada de `core.sys.windows`. Enquanto auxiliares de conexão,
endereçamento e datagrama usam apelidos compatíveis com POSIX (`socket`,
`connect`, `bind`, `listen`, `accept`, `accept4`, `send`, `recv`, `sendto`,
`recvfrom`, `shutdown`, `getsockname`, `getpeername`), a E/S e o encerramento de
sockets são expostos exclusivamente sob seus nomes explícitos `winsock_read`,
`winsock_write` e `winsock_close` — `core.sys.windows` omite intencionalmente
apelidos simples `read`, `write` e `close` para evitar sombreamento de
operações de arquivo/handle entre módulos.

---

## Runtimes alternativos {#alternative-runtimes}

### Embarcado (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// Alocador bump sobre um buffer estático fornecido pelo chamador (sem heap)
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // 0 em OOM
alloc.reset();                   // reset O(1) para o deslocamento 0

// Buffer circular de capacidade fixa e ações de pânico sem heap (Halt | Reset | Custom)
```

### `no_runtime` (`@cfg(runtime = "none")` ou `@cfg(runtime = "embedded")`) {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// Stubs síncronos de async-para-sync para compilações bare-metal / bootloader:
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — buffer síncrono de elemento único
// NoOpMutex<T> — bloqueio no-op de thread única
```

---

## Referências cruzadas {#cross-references}

- **[mem](/pt-br/docs/stdlib/mem)** — `os_alloc` alimenta o alocador de segmentos.
- **[io](/pt-br/docs/stdlib/io)** — operações de arquivo chamam por meio de `sys.file_ops`.
- **[net](/pt-br/docs/stdlib/net)** — TCP/UDP usa `sys.net_ops` e o motor de E/S.
- **[async](/pt-br/docs/stdlib/async)** — o executor usa o motor de E/S para prontidão.
- **[intrinsics → runtime](/pt-br/docs/stdlib/intrinsics)** — intrínsecos de baixo nível de tempo, TLS e syscall.
