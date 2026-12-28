---
sidebar_position: 15
title: "Ambiente de execução (θ+)"
description: "Como memória, capacidades, recuperação de erros e concorrência se unificam em uma única estrutura de tempo de execução — os detalhes internos do runtime de Verum, documentados conforme a implementação."
locale: "pt-br"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/pt-br/docs/architecture/execution-environment"
---

# Ambiente de execução unificado (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` mantém as configurações de memória,
vinculações de capacidades, estado de recuperação e identidade de tarefa
de um ambiente de execução criado explicitamente. `ExecutionEnv.new()`
cria uma raiz autônoma. `core.runtime.run` fornece uma raiz nova a um
callback síncrono como `&mut ExecutionEnv`. Mantenha o empréstimo dentro
do callback. `fork()` cria um filho com sua própria identidade e um
vínculo com o ID do pai.

## Início rápido {#quick-start}

Provisione um valor de contexto explícito e leia-o através de uma fronteira de chamada para ver o modelo de dependências do ambiente de execução do Verum em ação:

```verum
/// Explicit context provisioning mirroring the execution environment pillars.
context EnvConfig {
    fn max_retries(&self) -> Int;
}

type DefaultEnv is { retries: Int };

implement DefaultEnv {
    fn max_retries(&self) -> Int { self.retries }
}

fn retry_budget() -> Int using [EnvConfig] {
    EnvConfig.max_retries()
}

fn main() {
    provide EnvConfig = DefaultEnv { retries: 3 };
    let budget = retry_budget();
    assert_eq(budget, 3);
    print(f"execution-environment retry_budget = {budget}");
}
```

## Campos do ambiente {#environment-fields}

| Seção | Conteúdo |
| --- | --- |
| Cabeçalho | ID do ambiente, instante de criação, ID do pai, flags |
| `MemoryContext` | Nível de CBGR, alocador, rastreador de gerações, estado de fronteira send |
| `CapabilityContext` | Slots de contexto e vinculações dinâmicas |
| `RecoveryContext` | Supervisor, disjuntores, políticas de nova tentativa, tratadores diferidos |
| `ConcurrencyContext` | Escalonador, driver de E/S, isolamento, paralelismo e identidade de tarefa |

## Pilar 1 — `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

Uma raiz autônoma não possui alocador anexado. Um ambiente configurado
toma emprestado o alocador de seu perfil proprietário.

### Níveis de segurança em tempo de execução (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` em `core/runtime/env.vr` escolhe a configuração
do ambiente para a compilação atual: `Tier0_Full` sob
`@cfg(debug_assertions)`, `Tier3_Unchecked` sob
`@cfg(runtime = "embedded")`, e `Tier1_Epoch` caso contrário.

O nível por referência que o compilador realmente atribui é a enumeração
de três variantes `CbgrTier` em `crates/verum_cbgr`; veja
[níveis de execução](/pt-br/docs/architecture/runtime-tiers) para o
motivo de os dois não se alinharem. As quatro variantes abaixo são a
enumeração própria deste campo:

| Variante          | Orçamento de projeto por derreferência | Garantia                                 |
|-------------------|----------------------------------------|------------------------------------------|
| `Tier0_Full`      | meta < 15 ns                           | CBGR completo: geração + época + limites |
| `Tier1_Epoch`     | orçamento ~8 ns                        | Apenas geração + época                   |
| `Tier2_Gen`       | orçamento ~3 ns                        | Apenas geração                           |
| `Tier3_Unchecked` | 0 ns                                   | Sem verificações em runtime (requer `unsafe`) |

Para referências individuais, o compilador seleciona o `CbgrTier` mínimo
cuja solidez consegue provar. Veja
[detalhes internos de CBGR](/pt-br/docs/architecture/cbgr-internals)
para a análise de escape que orienta essa seleção.

### Semântica de fork (tarefas filhas) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // fresh generation
        send_boundary:       true,                // marks cross-task
        send_boundary_count: 0,
    }
}
```

Um filho herda o alocador e inicia com seu próprio rastreador de
gerações. O fork define sua flag `send_boundary`.

Cada alocação `Shared<T>` carrega suas próprias contagens forte e fraca.
Um novo proprietário começa com contagem forte igual a um. Clonar o
proprietário eleva essa contagem para dois. Quando o proprietário clonado
sai do seu bloco, a contagem retorna a um.

## Pilar 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Fornecendo e recuperando um valor {#providing-and-retrieving-a-value}

Crie um `CapabilityLoan<T>` a partir de um valor existente e passe uma
referência para esse detentor a `provide`. Uma vinculação mantém o
detentor emprestado. Tanto o detentor quanto seu valor devem viver até o
último uso do ambiente. `get<T>()` retorna `Maybe<&T>` e verifica o tipo
solicitado contra o registrado pelo detentor. Um registro diferente com
campos idênticos é um tipo diferente. A compilação nativa dessa busca
verificada para no teste de tipo em tempo de execução. O interpretador a
suporta em bytecode compilado a partir do código-fonte e em bytecode
salvo.

### Slots numerados {#numbered-slots}

`set_slot` instala um detentor tipado em um índice explícito.
`get_slot<T>` verifica os limites do slot e o tipo registrado. Entradas
numeradas e entradas dinâmicas possuem mapas separados. Uma busca pode
retornar `Maybe.None` sem acessar um valor.

### Bifurcando vinculações {#forking-bindings}

`fork()` copia ambas as tabelas de vinculação. Pai e filho podem ler o
mesmo valor fornecido. Substituir a vinculação de um filho deixa intacta
a tabela do pai. O detentor original deve permanecer vivo enquanto
qualquer uma das tabelas se referir a ele.

## Pilar 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Tolerância a falhas integrada à árvore de supervisão. O detalhe central é
que os casos comuns são armazenados **inline**, não no heap: o caminho
quente não paga nenhuma alocação.

```verum
public type RecoveryContext is {
    supervision: Maybe<&SupervisorHandle>,
    strategy: Maybe<RuntimeRecoveryStrategy>,
    circuit_breakers: EnvCircuitBreakers,
    retry_policies_inline: [EnvInlineRetryPolicy; 4],
    retry_policy_count: UInt8,
    retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>,
    defer_stack: List<DeferHandler>,
};
```

### `EnvInlineCircuitBreaker` — 64 bytes {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // up to 24 UTF-8 bytes inline
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // for half-open trial
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Cada ambiente possui oito slots compactos `EnvInlineCircuitBreaker` e uma
tabela de estouro (`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`).
Um slot compacto armazena um nome de serviço de até 24 bytes UTF-8,
contagens de falha (`<= 65535`) e de tentativa (`<= 65535`) em 16 bits, e
um tempo de espera em milissegundos em 32 bits (`<= 4294967295`).
Políticas mais amplas, nomes maiores e entradas adicionais transbordam
para o mapa de estouro; registrar novamente um serviço inline com
parâmetros fora dos limites compactos remove seu slot inline e o migra
para `overflow`. Serviços são registrados com `register_circuit_breaker`
e consultados com `get_circuit_breaker`, que retorna `Maybe.None` para um
nome não registrado.

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32 bytes {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // used for per-error-type lookup
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Quatro slots mantêm políticas de nova tentativa inline
(`EnvInlineRetryPolicy` dentro de `RecoveryContext` em
`core/runtime/env.vr`, usando o layout acima com `backoff_strategy`,
`jitter_factor` e `_padding: [Byte; 12]`; `core/runtime/recovery.vr`
define uma `InlineRetryPolicy` separada de 32 bytes com `backoff_type`,
`jitter_type`, `jitter_value` e `_padding: [Byte; 11]`). O mapa opcional
`retry_policies_overflow` pertence ao ambiente.

### Regras de herança {#inheritance-rules}

Um filho herda o supervisor e as configurações de nova tentativa. Ele
inicia com uma tabela de disjuntores e uma pilha de `defer` vazias. O
pai mantém suas próprias tabelas.

### Tratadores diferidos {#deferred-handlers}

`push_defer` registra uma `fn()` neste ambiente. `run_defers()` remove os
tratadores em ordem inversa à de registro e chama cada um uma vez. Essa
pilha explícita pode ser exercitada independentemente do `defer` léxico
da linguagem.

## Pilar 4 — `ConcurrencyContext` {#pillar-4-concurrencycontext}

```verum
public type ConcurrencyContext is {
    executor: Maybe<&dyn RuntimeExecutor>,
    io_driver: Maybe<&dyn RuntimeIoDriver>,
    isolation: EnvIsolationLevel,
    parallelism: ParallelismConfig,
    task_id: EnvTaskId,
    restart_policy: Maybe<RuntimeRestartPolicy>,
    task_locals: TaskLocalStorage,
};
```

Um ambiente recém-criado possui seu próprio ID de tarefa. Um fork
registra a identidade do pai, herda os serviços configurados e inicia com
seu próprio armazenamento local à tarefa. Uma raiz autônoma deixa o
executor e o driver de E/S vazios.

## Modelos de isolamento {#isolation-models}

`Shared`, `SendOnly` e `Full` são configurações de ambiente. Definir uma
substituição de isolamento ou de prioridade em um `SupervisorSpawnConfig`
descreve um filho com escopo delimitado. A API de submissão desanexada
retorna o futuro ao chamador para configurações que seu escalonador não
consegue aplicar.

## Perfis de runtime {#runtime-profiles}

A biblioteca padrão é organizada em torno de **seis perfis de runtime**
marcados com `@cfg(runtime = "...")` em `core/runtime/` e `core/sys/`. A
taxonomia corresponde a
**[Níveis e perfis de execução](/pt-br/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**:

:::caution{title="Seleção de perfil de runtime"}
Esses seis perfis definem a taxonomia pretendida da biblioteca padrão, e
os módulos carregam atributos `@cfg(runtime = "...")` de acordo. Não há
flag de CLI nem chave `[build] runtime` no manifesto para selecionar um
perfil, e a rejeição em tempo de compilação de recursos não suportados
(como recusar a vinculação de `Heap<T>` sob `no_heap`) não está
implementada. O pré-compilador da stdlib exclui os perfis `embedded` e
`none` via `DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` em
`verum_compiler::module_utils`, enquanto os outros quatro permanecem
compilados.
:::

| Perfil | Executor | Heap | Threads | Driver de E/S | Caso de uso |
|---|---|---|---|---|---|
| `full` | Work-stealing | Alocador do sistema | Threads do SO | `io_uring` / `kqueue` / IOCP | Servidores, CLIs, aplicativos desktop |
| `single_thread` | Cooperativo | Alocador do sistema | Apenas a atual | Reator single-thread | WASM, navegador, embarcado single-core |
| `no_async` | — | Alocador do sistema | Threads do SO | POSIX / Windows bloqueante | Ferramentas em lote, CLIs sem futuros |
| `no_heap` | Cooperativo | Apenas pilha | Apenas a atual | Apenas polling | Tempo real, crítico para segurança |
| `embedded` | — | Apenas pilha | Apenas a atual | Apenas MMIO / registradores | Microcontroladores, freestanding |
| `no_runtime` (`@cfg(runtime = "none")`) | — | Apenas pilha | Apenas a atual | Nenhum | Nenhum runtime — `core/sys/no_runtime.vr` |

Em `core/runtime/config.vr`, `FullRuntime`, `SingleThreadRuntime` e
`SyncRuntime` implementam `RuntimeIoDriver` via `PlatformIOEngine`
(transferências bloqueantes limitadas durante `submit` com conclusões
enfileiradas próprias e de entrega única), enquanto
`@cfg(any(runtime = "no_heap", runtime = "embedded"))` mapeia tanto
`no_heap` quanto `embedded` para `EmbeddedRuntime`
(`StackAllocator<4096>`, `NoopExecutor`, `NoopDriver`).

## Escopo e ciclo de vida de tarefas {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` testa `ctx_has(RUNTIME_SCOPE_SLOT)` (slot
`12_u8`) para informar se a thread chamadora está dentro de um escopo de
runtime ativo. `run`, `run_operation` (sobre `RuntimeOperation`) e
`with_runtime<R, F>` entram em um `RuntimeFrame` afim que empilha um
quadro de contexto local à thread e instala seu token em
`RUNTIME_SCOPE_SLOT`, retornando `Result<(), RuntimeScopeError>`
(`Initialization(RuntimeInitError) | Context(SysContextError)`).
`with_runtime` também envolve o perfil inicializado em um
`RuntimeOwner<R>` afim cujo `Drop` executa `profile.shutdown()` após a
saída do callback e do ambiente. Escopos aninhados empilham quadros
independentes e recebem ambientes distintos; no retorno ou desenrolamento
(unwind), o interpretador restaura os slots de contexto locais à thread
anteriores. Um desenrolamento nativo pode falhar antes de alcançar o
callback.

O ambiente é passado diretamente para o callback com escopo como
`&mut ExecutionEnv`, em vez de ser exposto por meio de uma busca global
ambiente ou de funções separadas de entrada/saída. `ExecutionEnv`
expõe `id()`, `parent_id()`, `age_nanos()`, `memory()` / `memory_mut()`,
`capabilities()` / `capabilities_mut()`, `error_recovery()` /
`error_recovery_mut()`, `concurrency()` / `concurrency_mut()` e
`cleanup()` (também invocado automaticamente por `Drop`).

`SupervisorSpawnConfig.apply_to_env(parent.fork())` aplica vinculações
tipadas e configurações de ambiente suportadas a um filho com escopo
delimitado. O ambiente retornado mantém os empréstimos do seu provedor e
permanece no escopo deles. A submissão desanexada usa o `AsyncRuntime`
ativo e um `JoinHandle` tipado. Uma submissão rejeitada retorna seu
futuro original por meio de `ConfiguredSpawnError`. Veja a
[referência de runtime da biblioteca padrão](/pt-br/docs/stdlib/runtime#execution-environment-runtime-env).

A injeção de dependências no nível da linguagem e o polling assíncrono
possuem suas próprias APIs. Uma aplicação pode usar vinculações
explícitas de capacidades independentemente de `provide` e `using`.

## Bytecode e a fronteira com o SO {#zero-ffi-execution-path}

O runtime modela operações do SO por meio de **intrínsecos de VBC e
opcodes de sistema** definidos em `crates/verum_vbc/src/instruction.rs`.
As tabelas abaixo descrevem a fronteira do bytecode; elas não
estabelecem por si sós como um tratador do interpretador ou um
rebaixamento nativo alcança o SO.

### Opcodes diretos de sistema (`0xE0–0xEA`) {#direct-system-opcodes-0xe0-0xea}

| Opcode | Nome | Papel |
|---:|---|---|
| `0xE0` | `SyscallLinux` | Syscall bruta do Linux: `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | Mapear região de memória (`sys.mmap`) |
| `0xE2` | `Munmap` | Desmapear região de memória (`sys.munmap`) |
| `0xE3` | `AtomicLoad` | Leitura atômica (`sys.atomic_load`) |
| `0xE4` | `AtomicStore` | Escrita atômica (`sys.atomic_store`) |
| `0xE5` | `AtomicCas` | Comparação e troca atômica (`sys.atomic_cas`) |
| `0xE6` | `AtomicFence` | Barreira de memória (`sys.atomic_fence`) |
| `0xE7` | `IoSubmit` | Submeter operações de E/S ao motor de E/S ativo (`io_uring`, `kqueue`, IOCP) |
| `0xE8` | `IoPoll` | Sondar o motor de E/S ativo em busca de conclusões |
| `0xE9` | `TlsGet` | Ler slot de armazenamento local à thread |
| `0xEA` | `TlsSet` | Escrever slot de armazenamento local à thread |

### Portais estendidos de família de sistema (`0xF0–0xF3`) {#extended-system-family-gateways-0xf0-0xf3}

Famílias estendidas de sistema usam codificação envelopada
`[opcode][sub_op:u8][len:varint][operands...]`:

| Opcode | Portal | Enumeração de sub-opcode | Operações cobertas |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | Relógios monotônico/tempo real/CPU (`clock_gettime`), `nanosleep`, espera em milissegundos, `rdtscp` em x86_64 |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`, `mmap` / `munmap` / `madvise`, `getentropy`, ambiente/argv, ops de slot de contexto, esperas de prontidão de E/S, introspecção de nível, backtraces |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Operações Apple/Mach: `vm_allocate` / `vm_deallocate` / `vm_protect`, semáforos Mach, `mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | `futex` / `__ulock_wait` multiplataforma, spinlocks, park/unpark de threads, waitgroups, RMW atômico, barreiras de thread/compilador, ops de slot TLS |

O bytecode e as capacidades declaradas de um cog podem ser validados
offline. Essa validação não comprova as dependências do interpretador ou
do executável gerado. Tratadores do interpretador no host podem usar
bibliotecas básicas do SO; código AOT gerado deve satisfazer a
fronteira estrita sem libc do alvo, e nenhum nível pode usar camadas
intermediárias em C/C++ de autoria do projeto para operações Verum. Ambos
os níveis devem implementar a mesma semântica declarada de operação. Veja
as
[verificações separadas de artefatos de host e AOT](/pt-br/docs/architecture/no-libc-architecture).

## Veja também {#see-also}

- **[Níveis de execução](/pt-br/docs/architecture/runtime-tiers)** — a
  escolha entre interpretador/AOT e como θ+ interage com cada um.
- **[Assincronia e concorrência](/pt-br/docs/language/async-concurrency)**
  — o escalonamento e junção no nível da linguagem.
- **[Detalhes internos de CBGR](/pt-br/docs/architecture/cbgr-internals)**
  — semântica de `MemoryContext`.
- **[Sistema de contextos](/pt-br/docs/language/context-system)** —
  semântica de `CapabilityContext`.
- **[Tratamento de erros](/pt-br/docs/language/error-handling)** —
  semântica de `RecoveryContext` e a árvore de supervisão.
- **[stdlib → runtime](/pt-br/docs/stdlib/runtime)** — as APIs voltadas
  ao usuário (`run`, `with_runtime`, `ExecutionEnv`, `Supervisor`,
  `Runtime`).
