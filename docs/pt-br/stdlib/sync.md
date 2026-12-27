---
sidebar_position: 2
title: sync
description: "Atomics, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — primitivas de sincronização de threads."
status: partial
status_detail: "As APIs de sincronização têm cobertura parcial nos backends. O tempo de vida do guarda de Mutex permanece incompleto em ambos os backends de execução. O OnceLock nativo suporta publicar e ler um inteiro a partir de threads concorrentes no macOS. Chamadas a inicializadores genéricos e alguns wrappers que encaminham um registro emprestado têm suporte nativo limitado."
status_defects:
  - area: "MutexGuard"
    summary: "O interpretador pode relatar um bloqueio liberado enquanto seu guarda ainda está no escopo. A limpeza nativa na saída do escopo também está incompleta."
  - area: "Condvar"
    summary: "Um worker de ThreadBuilder que chama lock ou notify_one pode ser rejeitado durante a verificação de tipos. A limpeza nativa de guardas e o suporte a futex específico do alvo limitam esperas bloqueantes."
  - area: "OnceLock"
    summary: "A compilação nativa pode rejeitar chamadas por meio de um inicializador genérico. Um wrapper que encaminha uma referência para um registro armazenado pode falhar quando o chamador lê um campo."
locale: "pt-br"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/pt-br/docs/stdlib/sync"
---

# `core.sync` — Primitivas de sincronização {#core-sync-synchronisation-primitives}

Operações atômicas, tipos de bloqueio, variáveis de condição, barreiras
e protocolos marcadores `Send`/`Sync`.

### Camadas de anéis e caminhos de importação {#ring-layering-and-mount-paths}

`core.sync` abrange dois anéis da biblioteca padrão porque as primitivas atômicas ficam na fronteira de hardware/syscall, enquanto os contêineres de bloqueio ficam na camada de dados:

| Camada | Módulo | Anel | Reexportado por `core.sync`? |
|---|---|---|---|
| **Atômicos e bloqueios de baixo nível** | `core.sync.atomic` | **Ring 1 (`platform`, coeso)** | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering`, `AtomicOrdering`, `fence` são reexportados; importe `SpinLock` e `FutexLock` explicitamente de `core.sync.atomic`. |
| **Primitivas de mais alto nível** | `core.sync` (`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`) | **Ring 2 (`data`)** | Tipos centrais reexportados por `core.sync`; importe `OnceLock` explicitamente de `core.sync.once`, e `LockResult`, `TryLockResult`, `PoisonError`, `TryLockError` de `core.sync.mutex`. |

| Arquivo | Anel | O que contém |
|---|---|---|
| `atomic.vr` | Ring 1 | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`), alias `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | Ring 2 | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | Ring 2 | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | Ring 2 | `Once`, `OnceState` (`New`/`InProgress`/`Done`/`Poisoned`), `OnceLock<T>` |
| `semaphore.vr` | Ring 2 | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | Ring 2 | `Condvar`, `CondvarNotifyGuard`, `WaitTimeoutResult`, `producer_consumer_pair<T>` |
| `barrier.vr` | Ring 2 | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | Ring 2 | `WaitGroup` |
| `mod.vr` | Ring 2 | Reexportações de nível superior + implementações dos protocolos marcadores `Send`/`Sync` + `prelude` |

Todos os bloqueios neste módulo são **respaldados por futex**: a contenção estaciona a thread
(ou a tarefa em runtimes assíncronos) em vez de fazer espera ocupada (busy-spinning).

## Início rápido {#quick-start}

```verum
mount core.sync.{AtomicInt, MemoryOrdering, Mutex, Once};

fn main() {
    let counter = AtomicInt.new(0);
    counter.fetch_add(1, MemoryOrdering.Relaxed);
    assert_eq(counter.load(MemoryOrdering.Acquire), 1);

    let shared = Mutex.new(41);
    let mut guard = match shared.lock() {
        Result.Ok(g) => g,
        Result.Err(p) => p.into_inner(),
    };
    *guard = *guard + 1;
    assert_eq(*guard, 42);

    let init = Once.new();
    let mut runs = 0;
    init.call_once(|| { runs = runs + 1; });
    init.call_once(|| { runs = runs + 1; });
    assert_eq(runs, 1);
}
```

### Escolhendo uma primitiva de sincronização {#choosing-a-primitive}

| Necessidade | Primitiva | Observações |
|---|---|---|
| Único contador, flag ou ponteiro livre de bloqueio | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | Menor sobrecarga; escolha `MemoryOrdering` explicitamente. |
| Exclusão mútua sobre estado mutável compartilhado | `Mutex<T>` | Acesso exclusivo; envenenamento consultivo (`mutex.poison()`). |
| Estado compartilhado com muita leitura e escritas ocasionais | `RwLock<T>` | Leitores concorrentes, escritas exclusivas com preferência para escritores. |
| Inicialização preguiçosa única | `Once` / `OnceLock<T>` | Executa um inicializador uma vez; `OnceLock<T>` armazena o resultado. |
| Permissões limitadas de concorrência | `Semaphore` / `SemaphoreGuard` | Contagem de permissões; `Semaphore.binary()` equivale a `new(1)`. |
| Esperar até que um predicado se torne verdadeiro | `Condvar` + `Mutex<T>` | Reverifique o predicado em um laço via `wait_while`. |
| Ponto de encontro / fases de N threads de tamanho fixo | `Barrier` / `Phaser` / `CountDownLatch` | Um `is_leader()` por geração de `Barrier`. |
| Esperar um grupo dinâmico de tarefas terminar | `WaitGroup` | `add(n)` antes de iniciar, `done()` por worker, `wait()` para aguardar. |
| Tarefas assíncronas não bloqueantes em um executor | [`core.async`](/pt-br/docs/stdlib/async) | Prefira canais assíncronos, `AsyncSemaphore` e `Nursery` em vez de bloquear threads do SO. |

## Status dos módulos {#module-status}

Cada módulo `core.sync.*` carrega um status de conformidade explícito — mesmo
contrato de [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) e
[`core.time`](./time.md#module-status). A linha de status é a tabela-verdade
sobre a API pública do módulo exercitada por `core-tests/sync/<module>/`
para o interpretador (Nível 0) e AOT nativo (Nível 1). Leia a cobertura de cada linha
junto com as limitações de backend abaixo; um resultado no interpretador
não é garantia de paridade nativa. Os nomes de status seguem a
[convenção compartilhada](./status-convention.md#status-keywords).

| Módulo | Status | Suíte de conformidade |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — disjunção das variantes de `MemoryOrdering`, injetividade do token canônico de `name()` e leis de `Eq`; idas e voltas de load/store/fetch_add em `AtomicInt`/`AtomicBool` em thread única. Contenção atômica em execução é coberta na suíte de conformidade em nível de linguagem. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — verificações de construção e estado de envenenamento não estabelecem o tempo de vida do guarda. Veja as limitações de backend abaixo. |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — o código-fonte define preferência de escritor, recuperação de envenenamento e filas de espera separadas; a entrega concorrente de guardas ainda precisa de validação de ponta a ponta em runtime. |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — ciclos sequenciais de `try_acquire`/`release`/`try_acquire_many`/`release_many`, atualizações de capacidade e disponibilidade em `add_permits`, `forget_permit` e equivalência de `binary()` a `new(1)`. Contenção em execução está nas especificações L2. |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — a API pública suporta esperas com predicado, timeouts e recuperação de guardas. A entrega bloqueante tem limitações no interpretador e no nativo descritas abaixo. [Variável de condição](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — `Barrier.new`, acessores, `BarrierWaitResult`, `Default`, `Phaser.new`, acessores atômicos e o caminho rápido com contador zero de `CountDownLatch.new` passam; caminhos de espera dependentes de futex são cobertos em L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — respaldado pela tabela de handles do interpretador de Nível 0 em `crates/verum_vbc/src/interpreter/waitgroup.rs`; cobertura concorrente em execução de `wait()`/`done()` está em L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — disjunção das variantes de `OnceState`, tokens canônicos de `name()` (`New` / `InProgress` / `Done` / `Poisoned`) e leis de `Eq`. Cobertura multithread de `Once.call_once` / `call_once_force` está em L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — resolução de reexportações de nível superior, equivalência direta de submódulos e resolução do prelúdio curado (`Mutex`, `MutexGuard`, `RwLock`, `AtomicInt`, `AtomicBool`, `Send`, `Sync`). |

A tabela de status acima registra a conformidade atual em runtime independentemente da
declaração-fonte `@arch_module(..., lifecycle: Lifecycle.Definition)` de cada arquivo.
Ao avaliar o que um backend entrega hoje, baseie-se na tabela acima e nas
suítes de conformidade vinculadas.

---

## Atômicos {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // alias para contextos atômicos
```

`MemoryOrdering` implementa `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq`
— útil para asserções de máquina de estados:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Tipos inteiros atômicos {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` e
`AtomicBool` expõem operações sobre valores escalares (todos implementam
`Default` e `Debug`; `AtomicPtr`, `SpinLock` e `FutexLock` também implementam
`Default`). `AtomicBool` expõe `new`, `load`, `store`, `swap`,
`compare_exchange`, `compare_exchange_weak` e `get_mut` (sem métodos
`fetch_*`); `AtomicInt` fornece adicionalmente `increment(order)` e
`decrement(order)`.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.compare_exchange_weak(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.increment(order) / decrement(order)                   // AtomicInt
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // bit a bit (fetch_xor apenas em AtomicU8)
a.fetch_max(value, order) / fetch_min                   // monótono (AtomicInt)
a.get_mut() -> &mut V                                   // acesso exclusivo
```

Em um `AtomicU16`, `swap`, `fetch_add`, `fetch_sub`, `fetch_and` e
`fetch_or` retornam o valor de 16 bits anterior. Adição e subtração dão volta
módulo 65.536. Um `compare_exchange` bem-sucedido retorna o valor anterior
em `Ok`. Uma comparação que falha retorna o valor observado em `Err` e deixa
o contador inalterado. Cada operação acessa o contador endereçado.

Operações atômicas de load, store, compare-exchange e read-modify-write funcionam
uniformemente entre fronteiras de chamada tanto em registradores escalares locais expostos quanto em
campos de registro no Nível 0 e no Nível 1, enquanto recusam portadores incompatíveis
(cabeçalhos de objetos gerenciados no heap, larguras escalares incompatíveis, endereços de registradores
expostos aposentados, operandos não inteiros e escritas por meio de empréstimos somente leitura)
de forma limpa antes do acesso à memória.

### Barreira de memória {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // barreira autônoma de hardware (mfence/lfence/sfence em x86_64;
                                       // variantes dmb em aarch64)
compiler_fence(MemoryOrder.SeqCst);    // impede apenas reordenação pelo compilador (importada de core.intrinsics)
```

`core.sync` reexporta `fence(order: MemoryOrdering)` de `core.sync.atomic`, enquanto `compiler_fence(order: MemoryOrder)` não é reexportada por `core.sync` e deve ser importada explicitamente de `core.intrinsics` (ou `core.intrinsics.atomic`).

### Guia de ordenação {#ordering-guide}

| Ordenação | Usar quando |
|---|---|
| `Relaxed` | contadores, estatísticas — nenhuma ordenação entre threads necessária |
| `Acquire` | load que deve enxergar escritas `Release` anteriores (lado de leitura do bloqueio) |
| `Release` | store que publica escritas anteriores (lado de escrita do bloqueio) |
| `AcqRel`  | read-modify-write que tanto adquire quanto libera |
| `SeqCst`  | ordem total entre todas as ops `SeqCst` (mais forte; use em caso de dúvida) |

### Posse no heap e ponteiros atômicos {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` cria um slot de endereço vazio. `Heap.new(value)` cria
um proprietário para o valor alocado.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` recebe um endereço esperado e um endereço de
substituição, ambos do tipo `&unsafe T`. Uma troca bem-sucedida publica o
endereço. O chamador deve manter a alocação viva até que todos os leitores terminem
e recuperar cada alocação entregue via `Heap.into_raw()` exatamente uma vez
por meio de `unsafe { Heap.from_raw(raw) }` com seu tipo de elemento original.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // consultivo — explícito, não dirigido por pânico
m.clear_poison()
m.is_locked() -> Bool                    // melhor esforço

m.get_mut() -> LockResult<&mut T>        // empréstimo exclusivo, sem bloqueio
m.into_inner() -> LockResult<T>          // consome
```

`MutexGuard<T>` implementa `Deref<Target=T>` + `DerefMut`. Seu contrato
é manter o bloqueio até o guarda ser descartado e liberá-lo na destruição.

**Limitação conhecida:** esse contrato de tempo de vida ainda não é
confiável em nenhum dos dois backends. O interpretador pode relatar um mutex
desbloqueado enquanto seu guarda ainda está no escopo; a limpeza nativa de guardas pode falhar
ao liberar o bloqueio na saída do escopo. Não dependa do padrão pretendido de
saída de escopo a seguir como uma garantia de sincronização verificada.

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // ponto de liberação pretendido; veja a limitação de tempo de vida acima
```

### O envenenamento é consultivo em Verum {#poisoning-is-advisory-in-verum}

Ao contrário de Rust, Verum NÃO envenena automaticamente em pânico durante o descarte do guarda —
a linguagem ainda não expõe um predicado de "em desenrolamento (unwinding)". Chamadores
que detectam estado inconsistente enquanto seguram o guarda DEVEM invocar
`mutex.poison()` explicitamente antes de lançar. Veja `core/sync/mutex.vr` e [a suíte de regressão](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

---

## `RwLock<T>` {#rwlock}

```verum
RwLock.new(value)

rw.read()       -> LockResult<RwLockReadGuard<T>>
rw.write()      -> LockResult<RwLockWriteGuard<T>>
rw.try_read()   -> TryLockResult<RwLockReadGuard<T>>
rw.try_write()  -> TryLockResult<RwLockWriteGuard<T>>

rw.is_poisoned() / rw.poison() / rw.clear_poison()
rw.get_mut() / rw.into_inner()
```

Múltiplos leitores podem manter o bloqueio simultaneamente. Um escritor precisa de acesso exclusivo. Uma vez que um leitor observa um escritor na fila, ele espera até conseguir adquirir um guarda sem atrasar esse escritor. O último leitor acorda um escritor em espera. Um escritor libera o bloqueio e sinaliza ambas as filas para que leitores elegíveis possam prosseguir juntos. O escalonamento determina quanto tempo um escritor individual espera.

Uma aquisição bem-sucedida retorna um guarda. Uma aquisição envenenada retorna um erro contendo o guarda. Use `into_inner()` no erro de envenenamento para inspecionar ou reparar o valor protegido. `try_read()` e `try_write()` retornam `WouldBlock` em contenção. [Implementação de RwLock](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — inicialização única {#once-one-time-initialisation}

`Once.call_once(f)` executa um inicializador síncrono. Um chamador que chega durante a inicialização espera que ela termine. Um chamador que encontra um `Once` concluído retorna imediatamente. `state()` relata `OnceState.New`, `InProgress`, `Done` ou `Poisoned`, e `is_completed()` informa se a inicialização foi concluída.

Se o inicializador entrar em pânico, o chamador recebe o pânico e um `call_once` posterior relata que a célula está envenenada. `call_once_force` pode reivindicar uma célula envenenada e executar um inicializador de recuperação. `try_call_once` também aceita um inicializador que retorna `Result`. Retornar `Err(e)` repassa o erro ao chamador e torna a célula disponível para outra tentativa.

`OnceLock<T>` armazena o valor produzido pelo inicializador vencedor (`is_initialized()` verifica a presença sem emprestar). `get()` retorna `Maybe<&T>`. Use `get_or_init(f)` para emprestar o valor armazenado ou inicializá-lo primeiro. O empréstimo deve terminar antes de `take(&mut self)` mover o valor para fora e tornar o slot disponível novamente.

```verum
mount core.sync.once.OnceLock;

fn read_limit() -> Int { 64 }

fn probe_limit() -> Int {
    let mut limit: OnceLock<Int> = OnceLock.new();
    {
        let value: &Int = limit.get_or_init(read_limit);
        if *value != 64 { return 0; }
    }
    match limit.take() {
        Maybe.Some(64) => 1,
        _ => 0,
    }
}
```

`set(value)` retorna `Ok(())` quando instala o valor. `try_get_or_set(value)` retorna `Ok(&T)` ao chamador vencedor. Ambos retornam o valor fornecido pelo chamador em `Err(value)` se o slot já estiver inicializado. `get_or_try_init(f)` deixa o slot disponível quando o inicializador retorna um erro. Após um pânico no inicializador, `take()` exclusivo limpa o envenenamento.

No macOS, chamadas concorrentes a `set` e `try_get_or_set` podem publicar um inteiro que cada thread então lê por meio de `get()`. A compilação nativa ainda pode rejeitar uma chamada por meio de um inicializador genérico. Encaminhar um registro emprestado por meio de um wrapper também pode falhar quando o chamador lê um campo. [Cobertura do runtime](./runtime.md#submodule-status-overview)

---

## `Semaphore` — contagem de permissões {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // alias para new(1)

sem.acquire()                            // bloqueia via futex até ficar disponível
sem.try_acquire() -> Bool                // não bloqueante
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // limitado a não negativo
sem.max_permits() -> Int
sem.add_permits(n)                       // aumenta a capacidade E a disponibilidade
sem.forget_permit()                      // reduz a capacidade permanentemente
```

`SemaphoreGuard` libera as permissões retidas ao ser descartado (chame `guard.forget()` para consumir o guarda sem devolver permissões).

### Justificativa de ordenação contra perda de despertar {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` usam ordenação `Release` em
`waiters.fetch_add` para que o registro de quem espera sincronize-com (synchronises-with) o
load `Acquire` em `release()` / `release_many()` / `add_permits()`. Com
`Relaxed`, um liberador concorrente poderia ler `waiters == 0` antes de o
incremento do esperador se tornar visível e pular o `futex_wake`. Veja
`core/sync/semaphore.vr`.

---

## `Condvar` — variável de condição {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // incondicional — sem guarda `if waiters > 0`
cv.notify_all()
cv.waiter_count() -> Int
```

Um esperador captura um instantâneo de uma sequência de 32 bits enquanto segura o mutex, libera o guarda e estaciona se a sequência ainda corresponder. Cada notificação incrementa a sequência antes de acordar os esperadores. Isso também cobre um produtor que libera o mutex do predicado antes de notificar. `wait_while` verifica o predicado sob o mutex readquirido após cada despertar.

`wait_timeout` retorna `LockResult<(MutexGuard<T>, Bool)>`: o guarda readquirido pareado diretamente com uma flag booleana de timeout (`true` em caso de timeout, `false` em caso de notificação ou despertar espúrio). Uma duração não positiva solicita readquisição imediata. Um mutex envenenado retorna um `PoisonError<(MutexGuard<T>, Bool)>` carregando tanto o guarda quanto a flag de timeout. `core.sync.condvar` também exporta `WaitTimeoutResult` (`WaitTimeoutResult.new(timed_out)`, `.timed_out() -> Bool`) e `CondvarNotifyGuard` (guarda RAII que chama `notify_one()` ou `notify_all()` no descarte).

O interpretador compara a sequência e registra o esperador sob um único bloqueio de fila. Acordar um endereço vazio retorna zero. Um broadcast alcança apenas threads registradas naquele endereço. Um callback de `ThreadBuilder.spawn` que chama `Mutex.lock` ou `Condvar.notify_one` pode ser rejeitado porque o compilador não dispõe de evidência de propriedade síncrona para o método importado. O bloqueio nativo também depende da limpeza de guardas e da implementação de futex do alvo (selecionando `__ulock_wait`/`__ulock_wake` do Darwin no macOS e `SYS_futex` direto no Linux por meio de verificações do target-triple). [Implementação de estacionamento no interpretador](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Implementação nativa de futex](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` recebe
// o que você quiser proteger. Não há um `Queue` simples na biblioteca —
// `Deque` é a fila de duas pontas.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Produtor
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// Consumidor
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: frente, não fundo
}
```

---

## `Barrier` — ponto de encontro de N threads {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: exatamente uma por sincronização
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // aproximado
barrier.generation() -> Int               // incrementa a cada passagem
```

`Barrier` é reutilizável — `generation` incrementa cada vez que todas as N threads
chegam, e a barreira é reiniciada para aceitar o próximo lote.

### `Phaser` — barreira reutilizável, expansível e terminável {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // retorna a fase atual
phaser.arrive_and_await() -> Int          // retorna a fase que acabou de concluir
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Codificação de estado empacotado** (veja `core/sync/barrier.vr`):

```
Bits 0-15:  parties (≤ 0xFFFF)
Bits 16-31: arrived (≤ 0xFFFF)
Bits 32-61: phase (30 bits = ~1,07 bilhão de fases)
Bit  62:    terminated
Bit  63:    NÃO USADO (bit de sinal — historicamente guardava terminated, o que
            corrompia silenciosamente a decodificação de phase via deslocamento
            aritmético à direita; a flag agora vive no bit 62)
```

O avanço de fase sob `register` / `arrive_and_await` concorrentes usa um laço CAS
que DEVE preservar `TERMINATED_BIT` — perdê-lo desfaz silenciosamente a
terminação do phaser na chegada seguinte. Mesma classe de perda de dados da
correção em `arrive_and_deregister`; ambos fixados em
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — barreira regressiva de uso único {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // implementa Debug
```

`wait_for_zero_timeout` itera sobre o predicado sob o mutex,
recomputando `remaining_ns` contra um prazo monotônico absoluto a cada
iteração. Despertares espúrios devem reverificar o predicado em vez de relatar
timeout. Veja `CountDownLatch.wait_for_zero_timeout` em `core/sync/barrier.vr`.

---

## `WaitGroup` — barreira de conclusão de tarefas no estilo Go {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // bloqueia até o contador == 0
wg.try_wait() -> Bool                     // não bloqueante
wg.destroy();                             // libera explicitamente o slot da tabela de handles
```

### Tabela de handles do interpretador de Nível 0 {#tier-0-interpreter-handle-table}

O interpretador (`crates/verum_vbc/src/interpreter/waitgroup.rs`) fornece uma
tabela de handles thread-safe respaldando `WaitGroup` (`__waitgroup_new_raw`,
`__waitgroup_add_raw`, `__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`). A tabela de handles
aloca handles novos e monotonicamente crescentes por `new()`, rastreia o
contador de cada grupo sob um `Mutex` e limita `done()` em um contador já
esgotado em vez de causar underflow.

### Despacho de método em `WaitGroup` de campo único {#single-field-record-add-intercept-removed}

Mesmo sob unboxing de registros de campo único, `WaitGroup.add(delta)` despacha
pelo próprio corpo de método de `WaitGroup` e `__waitgroup_add_raw`, enquanto
`Add.add` de `Duration` despacha separadamente pelo seu corpo na biblioteca padrão
e `time_duration_add`.

---

## `Send` e `Sync` {#send-and-sync}

Protocolos marcadores importados de `core.base.protocols` e reexportados por
`core.sync`. `core/sync/mod.vr` fornece implementações para primitivos,
`Text`, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K, V>`, `Set<T>`,
`Mutex<T>`, `Maybe<T>`, `Result<T, E>`, `AtomicInt` e `AtomicBool`
sob as devidas restrições `T: Send` / `T: Send + Sync`.
Canais assíncronos de troca de mensagens vivem em
[`core.async.channel`](/pt-br/docs/stdlib/async#channels) (`Sender<T>` e
`Receiver<T>`), e não em `core.sync`.

```verum
type Send is protocol {};      // valores podem ser transferidos entre threads
type Sync is protocol {};      // &T pode ser compartilhado entre threads
```

### Tabela de derivação automática {#auto-derivation-table}

| Tipo | `Send` quando | `Sync` quando |
|---|---|---|
| primitivos (`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`) | sempre | sempre |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send` (o bloqueio garante exclusão) |
| `Maybe<T>` / `Result<T, E>` | todos os membros `Send` | todos os membros `Send + Sync` |
| `AtomicInt` / `AtomicBool` | sempre | sempre |

### Exclusão explícita {#opting-out}

```verum
// Exclui Sync em restrições genéricas ou implementações condicionais de protocolo:
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## Prelúdio {#prelude}

```verum
public module prelude {
    public mount super.Mutex;
    public mount super.MutexGuard;
    public mount super.RwLock;
    public mount super.AtomicInt;
    public mount super.AtomicBool;
    public mount super.Send;
    public mount super.Sync;
}
```

Importe o prelúdio curado, todo o módulo agregador `core.sync` ou tipos específicos apenas de submódulos:

```verum
mount core.sync.prelude.*;                              // tipos sync centrais curados e marcadores Send/Sync
mount core.sync.*;                                      // reexportações do módulo agregador
mount core.sync.once.OnceLock;                          // apenas submódulo (fora do agregador core.sync)
mount core.sync.atomic.{SpinLock, FutexLock};           // bloqueios de baixo nível apenas do submódulo
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## Referências cruzadas {#cross-references}

- **[base → Cell/RefCell](/pt-br/docs/stdlib/base)** — equivalentes não thread-safe (mutação sem bloqueio).
- **[async](/pt-br/docs/stdlib/async)** — o executor que respalda bloqueios cientes de async.
- **[intrinsics](/pt-br/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/pt-br/docs/stdlib/runtime)** — inicialização do contexto global de runtime (usa `Once`).
