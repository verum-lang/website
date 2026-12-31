---
sidebar_position: 3
title: runtime
description: "core.runtime — o runtime do Verum (ExecutionEnv, executor, supervisão, pool de threads, recuperação, temporizadores, TLS) documentado em conformidade com a implementação em core/runtime."
status: partial
status_detail: "O acesso ao supervisor no interpretador funciona; o uso nativo de resultados emprestados por meio de acessores de inicialização preguiçosa pode falhar. O tempo de vida do guarda de mutex e a limpeza geral de recursos nativos permanecem incompletos. Consulte as limitações da API e dos submódulos abaixo."
status_defects:
  - area: "threads nativas no interpretador"
    summary: "A criação, junção e desvinculação via pthread recusam explicitamente. O interpretador não fornece execução concorrente isolada de callbacks de threads nativas."
  - area: "pool de threads"
    summary: "O envio de trabalho e a junção de resultados inteiros via PoolTaskHandle.join executam no interpretador; valores de retorno tipados genéricos ainda passam resultados por um canal."
  - area: "ponte de contexto"
    summary: "Os slots de contexto leem e escrevem corretamente a partir de uma única tarefa. Duas tarefas escrevendo no mesmo slot em paralelo não é coerente; confine um contexto à tarefa que o forneceu."
  - area: "alocação em pilha"
    summary: "Os alocadores são autocontidos e estão disponíveis, mas um método em um bloco implement parametrizado por um genérico constante não resolve, o que abrange a maior parte da superfície ergonômica. Chame as funções livres diretamente."
  - area: "texto"
    summary: "Um par de categoria de caixa Unicode é classificado incorretamente. Todo o restante na superfície de texto do runtime está correto."
  - area: "operações assíncronas"
    summary: "Medir o tempo decorrido durante um sleep não é confiável no interpretador. Leia o relógio diretamente em ambos os lados em vez disso."
locale: "pt-br"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/pt-br/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **Legenda de status.** Veja [sistema de selos de status da stdlib](/pt-br/docs/stdlib/overview#stdlib-status-badge-system).

O módulo de runtime é o único ponto onde a linguagem encontra o sistema
operacional. Tudo que possui uma chamada `sys.*` subjacente —
escalonamento, futures, threads, temporizadores, arenas de memória, TLS,
laços de retentativa — reside aqui. `core/runtime/` define cinco perfis
de runtime (`full`, `single_thread`, `no_async`, `no_heap`, `embedded`),
ao lado do perfil mínimo `none` (`core/sys/no_runtime.vr`) na taxonomia
de seis perfis; cada perfil substitui uma implementação compatível das
interfaces abaixo. Veja [níveis de runtime → perfis](/pt-br/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
para saber quando escolher cada perfil.

Tudo o que está documentado aqui corresponde às fontes `.vr` em
`core/runtime/`. Itens marcados com *(protocolo)* são interfaces tipadas
que múltiplos perfis implementam; itens marcados com *(registro)* são
tipos concretos.

## Escolhendo uma superfície de runtime {#choosing-a-runtime-surface}

| Objetivo | Submódulo | Tipos principais e pontos de entrada |
|---|---|---|
| Transportar pilares de memória, capacidade, recuperação e concorrência por tarefa | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| Escolher um perfil de runtime de destino (`full`, `single_thread`, `no_async`, `embedded`) | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| Supervisionar tarefas filhas e árvores reiniciáveis | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| Repetir falhas transitórias ou interromper erros em cascata | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| Descarregar trabalho bloqueante para threads trabalhadoras limitadas | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| Criar ou inspecionar threads do SO diretamente | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| Arenas de alocação com buffer fixo / sem heap | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## Início rápido {#quick-start}

Inspecione os contratos de nível de execução CBGR e a identidade da tarefa raiz por meio de `core.runtime.env`:

```verum
mount core.runtime.env.{ExecutionTier, EnvTaskId};

fn main() {
    let full = ExecutionTier.Tier0_Full;
    let unchecked = ExecutionTier.Tier3_Unchecked;
    assert(full.requires_generation());
    assert(!unchecked.requires_generation());

    let root = EnvTaskId.main();
    assert(root.parent_id is Maybe.None);
}
```

## Visão geral do status dos submódulos {#submodule-status-overview}

A tabela abaixo resume o status de conformidade por submódulo em
`core-tests/runtime/` (Anel 3, com `runtime.thread` e `runtime.pool`
fornecendo as primitivas subjacentes de thread de SO e pool de workers para `core.async`):

| Módulo | Status | Suíte de conformidade e notas |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — reexportação canônica da superfície de runtime CBGR |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — reexportação fina de `spin_loop_hint` (de `core.intrinsics.runtime.sync`) |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — reexportação canônica fina de intrínsecas brutas de syscall |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — reexportação fina de `core.intrinsics.runtime.time` |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — reexportações de slots locais de thread |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — intrínsecas de análise de texto, formatação, codificação UTF-8 e classificação de caracteres |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — tempo decorrido medido durante um sleep não é confiável no interpretador |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — testes ativos no interpretador e em código nativo passam; escritas paralelas em um mesmo slot de contexto permanecem rastreadas |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — submit e join executam; `ThreadPool` aceita callbacks `fn(Int) -> Int` / `fn(Int)` |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — restrito a `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`; threads nativas no macOS oferecem suporte a spawn/join/detach enquanto o interpretador recusa a criação de threads nativas |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — configuração de perfil (`RuntimeConfig`, `IoOp`); dois caminhos de exibição incompletos |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — alocadores de pilha, arena e pool executam em VBC compilado a partir do código-fonte e salvo; a busca em arquivo para métodos com genéricos constantes possui uma limitação separada |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — políticas de retentativa e circuit breakers; `Drop` estrangeiro em um guarda de escopo não é executado |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — tarefas desvinculadas configuradas exigem suporte do escalonador para suas opções |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — filas genéricas usam um mutex por anel; concorrência nativa precisa de validação separada |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — acesso ao supervisor raiz no interpretador passa; acesso nativo emprestado ao supervisor raiz pode falhar |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — escopos síncronos restauram o estado local de thread no interpretador; entrada de callback nativo possui uma limitação de posse |

A cobertura de backend deve ser validada separadamente. Verificações
bem-sucedidas no interpretador não estabelecem a corretude nativa de
referências retornadas nem de tempo de vida de recursos.

**Limitações conhecidas:** o acesso repetido ao supervisor raiz funciona
no interpretador. Na execução nativa, a inicialização preguiçosa produz o
valor esperado uma vez, mas usar o resultado emprestado por meio da
cadeia de acessores usada por `root_supervisor()` pode falhar. A
inicialização bem-sucedida por si só não estabelece o acesso seguro à
referência retornada.

O tempo de vida do guarda de mutex também permanece incompleto: uma
verificação no interpretador pode relatar o mutex desbloqueado enquanto
o guarda ainda está em escopo. A destruição geral de recursos nativos
próprios e a limpeza de guardas de trava permanecem incompletas. Veja
[limitações de mutex](./sync.md#mutex) e
[tempo de vida de recursos](/pt-br/docs/language/references#resource-lifetime).

## Mapa de módulos {#module-map}

| Submódulo         | Conteúdo                                                          |
|-------------------|-------------------------------------------------------------------|
| `runtime.env`     | **`ExecutionEnv` (θ+)** — memória / capacidades / recuperação / concorrência. |
| `runtime.config`  | Protocolo `RuntimeConfig` e implementações específicas de perfil. |
| `runtime.executor` | Protocolo `RuntimeExecutor` e `NoopExecutor`.                    |
| `runtime.supervisor` | Árvore de supervisão — `Supervisor`, `SupervisorHandle`, `ChildSpec`, estratégias de reinicialização. |
| `runtime.recovery` | Políticas de retentativa, circuit breakers, backoff e jitter.     |
| `runtime.pool`    | Tarefas bloqueantes, filas limitadas de workers e handles de resultado (`ThreadPool`, `PoolTaskHandle`). |
| `runtime.thread`  | Threads de SO (`Thread`, `ThreadBuilder`, `ThreadJoinHandle<T>`, `StackTrace`). |
| `runtime.time`    | Reexporta `monotonic_nanos`, `realtime_secs`, `realtime_nanos`, `num_cpus`, `sleep_ms`, `sleep_ns`. |
| `runtime.tls`     | Primitiva de armazenamento local de thread.                       |
| `runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator` e `PoolAllocator` com buffer fixo. |
| `runtime.task_queue` | Filas com roubo de trabalho e limitadas (`WorkDeque`, `Stealer`, `StealResult`, `WorkStealingPool`, `BoundedQueue`). |
| `runtime.syscall` | Importações de intrínsecas `sys.*` da plataforma.                |
| `runtime.sync`    | Reexportação fina apenas de `spin_loop_hint` (de `core.intrinsics.runtime.sync`). |
| `runtime.cbgr`    | Integração CBGR-runtime: rastreadores de geração / época.         |
| `runtime.ctx_bridge` | Pontes entre acesso a contexto baseado em slots e a cláusula `using [...]` da linguagem. |
| `runtime.text`    | Reexporta intrínsecas de texto do runtime.                        |
| `runtime.async_ops` | Implementação de `await` / `select` no nível de opcode.         |
| `runtime.spawn`   | Opções de ambiente com escopo e envio tipado ao executor assíncrono ativo. |

## Ambiente de execução — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` cria uma raiz independente sem alocador, executor
ou driver de E/S anexado; `root.fork()` cria um filho com um novo ID,
rastreador de geração, tabela de circuit breakers e pilha de defers,
herdando vínculos de capacidade, políticas de retentativa e serviços de
runtime configurados.
Seus quatro pilares são `MemoryContext` (transportando `ExecutionTier`),
`CapabilityContext`, `RecoveryContext` e `ConcurrencyContext`
(transportando `EnvIsolationLevel` e `RuntimeRestartPolicy`).
`ExecutionEnv` expõe `id()`, `parent_id()`, `age_nanos()`,
`memory()` / `memory_mut()`, `capabilities()` / `capabilities_mut()`,
`error_recovery()` / `error_recovery_mut()`, `concurrency()` /
`concurrency_mut()` e `cleanup()` (invocado automaticamente por `Drop`).

Para delimitar um ambiente em uma operação síncrona, chame
`core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`,
ou implemente o protocolo `RuntimeOperation` (`fn apply(self, env: &mut ExecutionEnv)`)
e passe o valor para `run_operation`. A entrada com escopo empilha um
quadro de contexto local de thread e registra seu token de quadro em
`RUNTIME_SCOPE_SLOT` (slot `12_u8`), de modo que
`core.runtime.is_initialized()` informa se a thread chamadora está
dentro de um escopo de runtime ativo; o ambiente em si é passado
explicitamente como `&mut ExecutionEnv` para o callback em vez de ser
obtido por meio de um acessor global ambiente. Chamadas aninhadas
empilham quadros independentes e recebem ambientes distintos; descartar
o guarda afim interno `RuntimeFrame` desempilha o quadro tanto no
retorno normal quanto no desenrolamento no interpretador. Falhas de
inicialização e de quadro de contexto retornam `RuntimeScopeError`
(`Initialization(RuntimeInitError) | Context(SysContextError)`). A
entrada de callback nativo pode falhar durante a cópia de um valor
próprio.

Um `CapabilityLoan<T>` (`CapabilityLoan.new(&value)`) mantém um
empréstimo tipado que `CapabilityBinding.from(&loan)` armazena nas
tabelas numeradas `slots` ou dinâmicas `dynamic_ctx` de
`CapabilityContext`. Mantenha tanto o valor quanto o detentor do
empréstimo vivos durante todo o tempo de vida de cada ambiente que os
toma emprestado. Este exemplo sobrescreve uma cota em um filho e lê
ambas as cotas de volta. A busca verificada executa no interpretador; a
compilação nativa para no teste de tipo dinâmico.

```verum
mount core.runtime.env.{CapabilityContext, CapabilityLoan};
type Quota is { limit: Int };
type Audit is { limit: Int };
fn main() {
    let original = Quota { limit: 41 };
    let override_value = Quota { limit: 73 };
    let root_loan = CapabilityLoan.new(&original);
    let child_loan = CapabilityLoan.new(&override_value);
    let root = CapabilityContext.new().provide(&root_loan);
    let child = root.fork().provide(&child_loan);
    let parent_quota = root.get<Quota>().expect("parent quota");
    let child_quota = child.get<Quota>().expect("child quota");
    assert_eq(parent_quota.limit, 41);
    assert_eq(child_quota.limit, 73);
    assert(child.get<Audit>().is_none());
}
```

`RecoveryContext` incorpora o estado de tolerância a falhas local da
tarefa inline para evitar alocação em heap no caminho crítico:

- **Circuit breakers (`EnvCircuitBreakers`):** oito slots inline de
  64 bytes `EnvInlineCircuitBreaker` armazenam serviços cujos nomes
  cabem em 24 bytes UTF-8 e cujos limites de política satisfazem
  `failures_to_open <= 65535`, `trial_limit <= 65535` e
  `cooldown_ms <= 4294967295`. Políticas mais amplas, nomes maiores e
  entradas além de oito transbordam para um mapa próprio em heap
  (`overflow: Maybe<Map<Text, CircuitBreaker>>`); registrar novamente um
  serviço inline com parâmetros fora dos limites compactos remove seu
  slot inline e o move para `overflow`. Registre e consulte serviços por
  meio de `register_circuit_breaker(name, config)` e
  `get_circuit_breaker(&name)`.
- **Políticas de retentativa e defers:** quatro slots inline de 32 bytes
  `EnvInlineRetryPolicy` com um
  `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>`
  opcional, além de uma pilha LIFO `defer_stack` controlada por
  `push_defer` / `run_defers` (executada automaticamente por
  `ExecutionEnv.cleanup` em `Drop`).

`SupervisorSpawnConfig.with_context(&holder)` (também configurável via
`SpawnConfigBuilder` com um `PriorityLevel` de tarefa) fornece o mesmo tipo de
vínculo para `apply_to_env(parent.fork())`. O `spawn_with` desvinculado
aceita um future `Send` com saída `Send` e retorna um `Result`. Seu
valor de sucesso é o handle de junção tipado do executor ativo. Cada
erro detém o future de entrada. `NoActiveExecutor` relata a ausência de
executor, `ScopedEnvironment` um ambiente emprestado explicitamente
ativo e `UnsupportedConfiguration` uma substituição que o executor não
consegue reter entre polls. Veja [campos de ambiente e semântica de fork](/pt-br/docs/architecture/execution-environment).

## Configuração do runtime {#runtime-configuration}

`with_runtime<R, F>(operation)` inicializa o perfil `R: RuntimeConfig`,
entra em um quadro `RUNTIME_SCOPE_SLOT`, constrói um `ExecutionEnv`
configurado com handles emprestados para o alocador do perfil (além de
executor e driver de E/S quando os recursos `async` / `io` estão
ativos) e empresta `(&R, &mut ExecutionEnv)` ao callback síncrono. Um
guarda afim interno `RuntimeOwner<R>` garante que `profile.shutdown()`
execute uma única vez após o término do callback e de seu ambiente,
tanto no retorno normal quanto no desenrolamento no interpretador. `run`
e `run_operation` criam um escopo sem inicializar um perfil personalizado.

Perfis de host (`FullRuntime`, `SingleThreadRuntime`, `SyncRuntime`)
respaldam seu `RuntimeAllocator` com `TieredAllocator` ou
`SimpleAllocator` (pareando com rastreamento de concessão local de
thread `ProfileTls` no macOS); `EmbeddedRuntime` usa um
`StackAllocator<4096>` inline com `NoopExecutor` e `NoopDriver`.

`core.runtime.config.RuntimeConfig` associa cada perfil a um alocador,
um executor e um driver de E/S. Todo executor tem um ciclo de vida.
Código genérico sobre `RuntimeExecutor` pode inspecionar sua contagem de
tarefas e encerrá-lo. Por exemplo, o perfil síncrono não possui trabalho
assíncrono agendado.

Um perfil empresta seus próprios serviços por meio de `allocator_ref()`,
`executor_handle()` e `io_driver_ref()`. Monte `RuntimeConfig` para
chamá-los. Esses métodos fazem parte do protocolo em todos os perfis,
mesmo quando a aplicação não habilita nenhum recurso de pacote. Perfis
personalizados implementam todos os três acessores. Perfis síncronos
podem retornar `NoopExecutor` e perfis embarcados podem retornar
`NoopDriver`. O serviço concreto determina quais operações funcionam.

Para preparar uma requisição, monte `IoOp` de `core.runtime.config` (drivers
implementam `RuntimeIoDriver`, produzem `IoCompletion` e relatam falhas por
meio de `RuntimeIoError`).
Cada variante expõe os campos necessários para construí-la. `Read` e
`Write` recebem um descritor, um buffer emprestado e um deslocamento.
`Connect` recebe um descritor e um endereço de socket emprestado.
`Accept` e `Close` recebem um descritor. Construir uma requisição não
executa E/S.

O driver do perfil full executa a operação durante `submit` e pode
bloquear o chamador. Um envio bem-sucedido retorna um `IoHandle` opaco.
Passe-o para `wait` no mesmo driver para consumir o resultado uma vez.
Uma operação pode falhar mesmo quando o envio teve sucesso.

```verum
mount core.runtime.executor.{NoopExecutor, RuntimeExecutor};

fn active_after_shutdown<E: RuntimeExecutor>(executor: &E) -> Int {
    executor.shutdown();
    executor.active_tasks()
}

fn main() {
    let executor = NoopExecutor;
    assert_eq(active_after_shutdown(&executor), 0);
}
```

### Escolhendo um perfil de runtime {#choosing-a-runtime-profile}

A configuração padrão para macOS e Linux em x86-64 ou ARM64, e Windows
em x86-64, habilita `runtime = "full"`. Uma configuração explícita de
runtime substitui esse padrão. O perfil usado para preparar uma biblioteca
determina quais declarações seu arquivo contém. Um arquivo reduzido não
pode fornecer `FullRuntime` a uma aplicação que o solicite.

Os perfis `full` e `single_thread` expõem `core.runtime.task_queue`. Um
proprietário de `WorkDeque` remove a tarefa mais recente. Um stealer
pega a mais antiga. Um anel ocupado retorna `StealResult.Retry` para
`steal()`. As operações que aguardam pelo mutex do anel incluem `push`,
`pop`, `try_pop` e `steal_retry`. O executor usa uma fila separada para
tarefas agendadas.

O driver de E/S da plataforma em `full`, `single_thread` e `no_async`
executa a operação durante `submit`. O envio pode bloquear. O driver
enfileira o resultado e libera o buffer emprestado do chamador antes de
retornar. Leituras e escritas podem completar parcialmente, com no máximo
4096 bytes por envio. Consuma cada resultado uma vez com `wait(handle)`
ou `poll`. Um handle ausente gera `WouldBlock` enquanto o driver estiver
aberto.

`FullRuntime` e `SingleThreadRuntime` usam `ProfileExecutor`. Seu
contrato `AsyncExecutor` adiciona duas operações. `block_on(future)`
retorna o `Output` associado do future concreto. `spawn(future)` retorna
um `JoinHandle<F.Output>` e exige que tanto o future quanto sua saída
satisfaçam `Send`. Código que precise de qualquer uma dessas operações
pode declarar uma restrição `AsyncExecutor`.

## Configurando workers assíncronos {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` sobrescreve a contagem de
workers do perfil. Zero mantém o polling na thread chamadora. Um valor
positivo solicita essa quantidade de workers. Um valor negativo retorna
um erro.

```verum
mount core.async.executor.AsyncRuntimeConfig;

fn main() {
    let local = AsyncRuntimeConfig.default().worker_threads(0).unwrap();
    assert_eq(local.configured_worker_threads(), 0);
    let parallel = local.worker_threads(3).unwrap();
    assert_eq(parallel.configured_worker_threads(), 3);
    assert(parallel.worker_threads(-1).is_err());
}
```

Passe a configuração validada para `AsyncRuntime.with_config`. O perfil
full solicita a contagem lógica de CPUs do host. O perfil single-thread
define a contagem como zero e desabilita o roubo de trabalho.

## Métricas de runtime e benchmarking — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime` também define a fachada leve de métricas `Runtime` e a
estrutura de benchmarking integrada usada por funções `@bench`:

```verum
public type Runtime is ();

implement Runtime {
    public fn current_epoch() -> UInt32;
    public fn memory_usage() -> Int;
    public fn advance_epoch();
    public fn allocation_count() -> Int;
    public fn validate_all();
}
```

Os métodos da fachada `Runtime` são acessores placeholder que relatam
`0` (`current_epoch`, `memory_usage`, `allocation_count`) ou realizam
chamadas sem efeito (`advance_epoch`, `validate_all`).

Para medição de tempo baseada em iterações, `core.runtime` fornece
`Bencher` (`new`, `iter`, `ns_per_iter`, `elapsed`, `with_iterations`),
o auxiliar `benchmark(name, f) -> BenchmarkResult`, `BenchmarkResult`
(`name`, `ns_per_iter`, `iterations`, `total_ns`) e o contexto
`Benchmark` (`new`, `run`, `report`).

`core.runtime` também reexporta intrínsecas de runtime de baixo nível de
`core.intrinsics` para conexão de executores e supervisores:
`global_allocator`, `default_executor`, `default_io_driver`,
`middleware_chain_empty`, `single_thread_block_on`, `exec_with_recovery`,
`spawn_supervised`, `supervisor_log_escalation` e `supervisor_set_parent`.

## Supervisão — `runtime.supervisor` {#supervision-runtime-supervisor}

Supervisão no estilo Erlang/OTP sobre tarefas assíncronas. Um
supervisor detém um conjunto de filhos; cada filho tem um `ChildSpec`
que declara como o supervisor reage quando o filho falha.

### Tipos principais {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // reinicia apenas o filho que falhou
    | OneForAll          // reinicia todos os filhos em qualquer falha
    | RestForOne;        // reinicia o filho que falhou e seus sucessores

// NÃO é `RestartStrategy` — esse nome pertence a outro tipo em
// `runtime.env`. O do supervisor recebe o prefixo.
public type SupervisorRestartStrategy is
    | Permanent          // sempre reinicia
    | Transient          // reinicia apenas em saída anormal
    | Temporary;         // nunca reinicia

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // reinicialização iniciada pelo operador
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// Um rastreador, não um par de configurações: os contadores são atômicos
// e residem no tipo, para que um supervisor leia a janela sem trava.
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// Sem fábrica `start`, sem lista `modules`, sem `ty`, sem `significant` —
// um filho é nomeado e agendado, e o trabalho é entregue a
// `SupervisorHandle.supervise` em vez de armazenado na especificação.
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // maior inicia antes, para depois
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // cancela, aguarda e então força
    | Brutal   { public timeout_ms: UInt32 }   // força após um tempo limite mínimo
    | Infinite;                                // aguarda para sempre
```

`ChildSpec.new(name)` fornece Transient / 5000 ms / 10 reinicializações
por 60 s / prioridade 100; `ChildSpec.permanent(name)` difere apenas na
estratégia de reinicialização. `ShutdownStrategy.graceful()` é 5000 ms
e `ShutdownStrategy.brutal()` é 100 ms.

`ChildSpec` e `SupervisorRestartStrategy` implementam `Clone`. Clonar
uma especificação de filho preserva seu nome, política de reinicialização,
limites, tempo limite e prioridade. Uma configuração também pode armazenar
e clonar uma especificação de filho opcional.

### Criando um supervisor {#creating-a-supervisor}

```verum
// A janela reside aqui como dois números simples; `RestartIntensity` é o
// rastreador de runtime que o supervisor constrói a partir deles. Não há
// `AutoShutdownStrategy`, e o nome é um `Text`, não um `Maybe<Text>`.
public type SupervisorConfig is {
    strategy:                  SupervisionStrategy,
    max_restarts:              UInt16,
    restart_window_secs:       UInt32,
    escalation:                EscalationPolicy,
    shutdown:                  ShutdownStrategy,
    enable_circuit_breaker:    Bool,
    circuit_breaker_threshold: UInt16,
    name:                      Text,
};

implement SupervisorConfig {
    public fn one_for_one(name: Text) -> Self;      // e os outros dois
}

implement SupervisorHandle {
    public fn new(config: SupervisorConfig) -> Self;
    public fn root(config: SupervisorConfig) -> Self;
    public fn id(&self) -> SupervisorId;
    public fn name(&self) -> Text;
    public fn status(&self) -> SupervisorStatus;
    public fn set_parent(&self, parent: &SupervisorHandle) -> Result<(), SupervisorError>;

    public async fn supervise<F, T>(...) -> Result<ChildId, SupervisorError>;
    public async fn restart(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn terminate(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn shutdown(&self) -> Result<(), SupervisorError>;
}

public type SupervisorStatus is {
    id: SupervisorId, name: Text, strategy: SupervisionStrategy,
    child_count: Int, running_count: Int,
    total_restarts: UInt64, last_restart_ns: UInt64, is_running: Bool,
};

public type SupervisorError is
    | TooManyRestarts { public count: Int, public window_secs: UInt32 }
    | ChildNotFound(ChildId)
    | ShuttingDown
    | ShutdownTimedOut(ChildId)
    | SpawnFailed(Text)
    | ChannelClosed
    | InvalidSpec(Text)
    | NoParentSupervisor
    | Other(Text);
```

Passe uma fábrica para `supervise` para que cada reinicialização crie um
novo future. Use `status()` para inspecionar as contagens de filhos
registrados e em execução. Durante `shutdown()`, o supervisor fecha o
registro e interrompe seus filhos em ordem de prioridade.

`set_parent(&parent)` mantém um vínculo fraco. Mantenha um handle para
o pai enquanto ele precisar receber escalonamentos. Tentar vincular um
supervisor a si mesmo ou a um de seus descendentes retorna
`SupervisorError.InvalidSpec` e preserva seu pai existente.

### Atalhos integrados {#built-in-shortcuts}

```verum
public fn root_supervisor() -> &SupervisorHandle;

public async fn spawn_supervised<F, T>(future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_permanent<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_temporary<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;
```

### Escalonamento {#escalation}

Quando um supervisor excede `RestartIntensity`, ele escalona para seu
supervisor pai de acordo com `EscalationPolicy`:

```verum
public type EscalationPolicy is
    | RestartSubtree         // reinicia todo filho deste supervisor
    | EscalateToParent       // a variante @default
    | Terminate              // interrompe toda a árvore
    | LogAndIgnore;          // para filhos não críticos

public type EscalationReason is
    | RestartLimitExceeded {
          child_id: ChildId, child_name: Text,
          max_restarts: UInt16, window_secs: UInt32,
          last_failure: FailureReason,
      }
    | SubSupervisorEscalation {
          supervisor_id: SupervisorId, reason: Heap<EscalationReason>,
      }
    | InternalFault { error: Text }
    | AllStrategiesExhausted;
```

`EscalateToParent` segue vínculos pais vivos até alcançar um supervisor
com outra política. Se o último supervisor na cadeia também usar
`EscalateToParent`, ele registra a falha e encerra seus filhos. A
mensagem de escalonamento inclui a falha de origem e os IDs dos
supervisores que a encaminharam.

## Recuperação — `runtime.recovery` {#recovery-runtime-recovery}

Laços de retentativa, circuit breakers, backoff e jitter. Disponível em
todos os perfis (incluindo `no_async` — a forma síncrona usa os mesmos
tipos).

### Retentativa {#retry}

Todo nome neste módulo carrega um prefixo `Recovery` —
`BackoffStrategy` e `RetryPolicy` sem prefixo não são declarados. Os
atrasos são em milissegundos, não `Duration`, e não há variante de
Fibonacci.

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // retentativa imediata

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // multiplicador 2
}

// Um tipo soma, não um tipo de função.
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // tempos limite, reinicialização de conexão
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // porcentagem de 0 a 100 do atraso
    | Fixed(UInt64)                    // mais ou menos essa quantidade de ms
    | Full;                            // 0 .. atraso

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// A configuração e a política são dois tipos: a política carrega o
// estado em execução.
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // retentativas registradas; começa em zero
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

A política de retentativa assume a posse da mensagem passada para
`record_retry(message)`. A mensagem mais recente fica disponível em
`last_error`. Chamar `reset()` a limpa e zera `current_attempt`. O
contador acumulado `total_retries` é preservado.

### Circuit breaker {#circuit-breaker}

```verum
// Três variantes simples — o prazo e a contagem de tentativas são estado
// no disjuntor, não carga útil na variante de estado.
public type RecoveryCircuitState is
    | Closed                 // normal
    | Open                   // rejeitando
    | HalfOpen;              // testando recuperação

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // Open -> HalfOpen após esse tempo
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* estado atômico */ };
public type CircuitBreakerStats is { /* contadores */ };
public type CircuitBreakerError<E> is
    | Open                     // o disjuntor rejeitou a chamada; sem erro interno
    | Failed(E);               // a chamada executou e falhou, carregando E
```

`execute_with_retry` recebe uma política mutável e uma função sem
argumentos. Cada tentativa chama essa função para criar um novo future
com `Output = Result<T, E>`. `execute_with_circuit_breaker` recebe um
disjuntor compartilhado e o mesmo tipo de função. Um disjuntor aberto
retorna `CircuitBreakerError.Open` antes de invocar a função. Uma
chamada com falha retorna `CircuitBreakerError.Failed(error)`, mesmo
quando o predicado configurado exclui esse erro do contador de falhas.

Ambos os auxiliares podem retornar uma referência que a fábrica já
mantém. O referente deve sobreviver ao resultado retornado. Um future
pode suspender e então retornar essa referência. Retornar uma referência
a um campo pertencente ao future temporário deixaria o chamador com uma
referência pendente, por isso o compilador rejeita essa implementação.

### As variantes inline {#the-inline-variants}

`InlineCircuitBreaker` e `InlineRetryPolicy` são armazenados por valor
para evitar uma alocação em heap no caminho crítico;
`RecoveryCircuitBreaker` e `RecoveryRetryPolicy` acima destinam-se a
estado de longa duração compartilhado entre tarefas.
`RuntimeRecoveryStrategy` seleciona entre eles.

## Threads — `runtime.thread` {#threads-runtime-thread}

Threads em nível de sistema operacional. Disponível apenas em perfis que
possuem suporte a threads (`full`, `no_async`). Suspenso em
`single_thread`, `no_heap` e `embedded`. O módulo declara
`@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`
como sua fronteira de plataforma suportada; FreeBSD é excluído na
fronteira do módulo em vez de recorrer a uma implementação do host.

No macOS, `ThreadId.current()` e `Thread.current_id()` retornam o
identificador de kernel Darwin da thread chamadora. Ceder a vez
preserva essa identidade. `Thread.available_parallelism()` informa o
número de processadores disponíveis para o processo. `Thread.sleep_ms(n)`
e `Thread.sleep(duration)` suspendem a thread chamadora. Uma duração
zero ou negativa retorna imediatamente. O escalonamento pode fazer com
que um sleep positivo dure mais do que o solicitado.

No macOS nativo, `Thread.builder().name("sum").spawn(calculate)` inicia
uma thread passível de junção (joinable). Se `calculate` retornar
`19 * 4 - 3`, a junção do handle retorna `Result.Ok(73)`. O callback
deve ser síncrono e não capturar nenhum valor. Uma closure com uma
variável local capturada ou um tamanho de pilha rejeitado retorna
`ThreadError.SpawnFailed` antes da execução do callback. Use
`ThreadBuilder.spawn` para tratar falhas de inicialização. O atalho
`Thread.spawn` entra em pânico em caso de falha. O construtor de alto
nível retorna `SpawnFailed` no Linux e Windows nativos.

Um handle pode ser unido uma única vez. Seu identificador fica
disponível quando o worker inicia. A junção aguarda o worker e move seu
resultado para o chamador. Um pânico no callback produz
`ThreadError.Panicked`. Uma falha na junção nativa produz
`ThreadError.JoinFailed`. Descartar um handle não unido desvincula o
worker. Seu resultado é liberado assim que o worker termina.

O interpretador relata uma operação não suportada para `pthread_create`,
`pthread_join` e `pthread_detach`, incluindo declarações com um nome
de vínculo estrangeiro explícito. Ele também rejeita chamadas de sistema
brutas `clone` e `clone3` do Linux.

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* campos privados */ };
implement<T> ThreadJoinHandle<T> {
    public fn id(&self) -> ThreadId;
    public fn name(&self) -> Maybe<&Text>;
    public fn is_finished(&self) -> Bool;
    public fn join(mut self) -> Result<T, ThreadError>;
}

public type ThreadBuilder is {
    public name: Maybe<Text>,
    public stack_size: Maybe<Int>,
};

implement ThreadBuilder {
    public fn new() -> ThreadBuilder;
    public fn name(self, name: Text) -> ThreadBuilder;
    public fn stack_size(self, size: Int) -> ThreadBuilder;
    public fn spawn<T: Send>(self, f: fn() -> T)
        -> Result<ThreadJoinHandle<T>, ThreadError>;
}

implement Thread {
    public fn spawn<T: Send>(f: fn() -> T) -> ThreadJoinHandle<T>;
    public fn builder() -> ThreadBuilder;
    public fn current_id() -> ThreadId;
    public fn yield_now();
    public fn sleep(duration: Duration);
    public fn sleep_ms(ms: Int);
    public fn available_parallelism() -> Int;
    public fn park();
    public fn unpark(thread_id: ThreadId);
}

public type ThreadError is
    | SpawnFailed | JoinFailed | Panicked | InvalidName;

public type ThreadStackFrame is {
    public ip: UInt64,
    public symbol: Maybe<Text>,
    public file: Maybe<Text>,
    public line: Maybe<Int>,
    public column: Maybe<Int>,
};
```

`StackTrace.capture()` registra até 64 quadros ativos na thread
chamadora, começando pela chamada mais interna. O interpretador fornece
nomes de função e localizações de código-fonte disponíveis. Seus
quadros possuem um ponteiro de instrução zero. Quadros no macOS nativo
contêm endereços de retorno. Seus campos de símbolo e código-fonte ficam
vazios. Outros alvos nativos podem retornar um rastreamento vazio.

Use `trace.len()` ou `trace.is_empty()` antes de indexar `trace.frames()`.
Por exemplo, `trace.frames()[0].ip` lê o endereço de retorno mais
interno no macOS nativo. `StackTrace.empty()` constrói um rastreamento
vazio em todos os níveis.

## Pools de workers bloqueantes {#blocking-worker-pools}

Use `ThreadPool` para trabalho bloqueante com um argumento inteiro.
Use uma função livre ou uma closure sem valores capturados. O envio
verifica o objeto chamável mesmo quando ele chega por meio de outra
função. Um callback que captura um valor ou uma referência é recusado
antes que o trabalho entre na fila.

Um pool local reutiliza seus workers. O pool global do processo inicia em
seu primeiro envio. `pool.submit(func, arg)` é um método de instância,
enquanto `ThreadPool.global_submit(func, arg)` é um método **estático** em
`ThreadPool`; ambos aceitam `fn(Int) -> Int` e retornam um
`PoolTaskHandle`, de modo que os trabalhos podem ser coletados em qualquer ordem.

| Método | Tipo | Assinatura |
|---|---|---|
| `ThreadPool.new` | Estático | `fn new(num_workers: Int) -> ThreadPool` (usa `4` como padrão quando `<= 0`) |
| `ThreadPool.submit` | Instância | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | Estático | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | Instância | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | Estático | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | Instância | `fn join(&mut self) -> Int` (idempotente; chamadas subsequentes retornam `0`) |

```verum
mount core.runtime.pool.ThreadPool;

fn triple(x: Int) -> Int { x * 3 }

fn main() {
    let pool = ThreadPool.new(2);
    let mut first = pool.submit(triple, 15);
    let mut second = ThreadPool.global_submit(triple, 9);
    assert_eq(second.join(), 27);
    assert_eq(first.join(), 45);
}
```

O interpretador executa trabalhos enviados com `submit` e
`global_submit` na thread chamadora. No Darwin, workers nativos
executam o callback em threads do sistema operacional. Outros alvos
nativos não oferecem esse pool. Uma contagem positiva de workers
seleciona o tamanho de um pool local. Passar zero ou uma contagem
negativa seleciona quatro workers.

Para um trabalho que publica sua própria conclusão, use
`pool.dispatch(callback, arg)` ou
`ThreadPool.global_dispatch(callback, arg)`. Ambos recebem um `fn(Int)`
e retornam `Unit`. Os callbacks públicos do pool devem concluir sem
suspender. No Darwin, dispatch retorna quando a fila aceita o trabalho.
Uma fila cheia aguarda capacidade. O interpretador executa um callback
local durante o envio e enfileira callbacks globais aninhados para o
próximo turno do escalonador. Fechar um pool local drena seus trabalhos
aceitos.

Workers assíncronos de banco de dados e observadores de sistema de
arquivos entram por meio de uma operação separada do escalonador. O
interpretador enfileira o worker antes de executar sua primeira
instrução e preserva seus valores locais entre suspensões (yields).

Descartar o pool local faz a junção de seus workers. Um handle de
conclusão pode sobreviver a esse pool. Sua primeira chamada a `join()`
retorna o resultado do callback, e chamadas subsequentes retornam zero.
Descartar um handle não coletado aguarda a conclusão e descarta o
resultado.

## Tempo — `runtime.time` {#time-runtime-time}

`runtime.time` é uma reexportação fina das declarações canônicas
conectadas em `core.intrinsics.runtime.time` — uma única fonte de
verdade para ambos os níveis, mantendo uma única definição canônica em
vez de duplicar árvores de runtime. `Instant`, `Duration` e tipos de
calendário vivem em [`core.time`](/pt-br/docs/stdlib/time), não aqui.

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — nanossegundos monotônicos
    realtime_secs,     // fn() -> Int64  — segundos Unix
    realtime_nanos,    // fn() -> UInt64 — nanossegundos Unix
    num_cpus,          // fn() -> Int    — contagem lógica de CPUs
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

Imports de consumidores preservam o destino qualificado de cada
reexportação. `core-tests/runtime/time/` verifica `monotonic_nanos` e
`num_cpus` por meio desse shim para garantir que alcancem suas
implementações de runtime pretendidas.

## Armazenamento local de thread — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls` é uma reexportação fina de `core.intrinsics.runtime.tls` —
a API de slots brutos sobre um armazenamento dedicado `user_tls_slots`
(opcodes VBC `TlsGet` `0xE9` / `TlsSet` `0xEA`, sub-opcodes `TlsSlot*`
`0x50–0x54` de `SyncExtended` `0xF3` e `PushContext` / `PopContext`
`0xB3` / `0xB4`; o sistema de contextos preenche slots altos separados e
não pode colidir).

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — par balanceado:
    tls_frame_pop,     // fn()                  — desempilha o quadro do TOPO
    tls_read_ptr, tls_write_ptr,      // <T> acesso bruto por deslocamento
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

Observe a disciplina de quadros: `tls_frame_pop()` NÃO recebe argumento
algum — trata-se de um desempilhamento em pilha balanceada, não de uma
restauração endereçada por token.

## Alocadores de pilha / arena / pool — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

Alocadores de latência determinística sobre buffers fixos `[Byte; SIZE]`.
O uso PRINCIPAL são os perfis `no_heap` / `embedded` (o alocador do
EmbeddedRuntime). O módulo não é protegido por `cfg`; suas
implementações autocontidas também estão disponíveis no runtime completo
(arenas de requisição, pools de conexão). A superfície real da API:

```verum
public type StackAllocator<const SIZE: Int> is { /* buffer + topo bump + marca d'água */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* em blocos */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* lista livre */ };
// Predefinições: TinyStackAllocator (1 KiB) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // apenas LIFO
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // mantém a marca d'água vitalícia
    public fn reset_all(&mut self);   // limpa a marca d'água também
}
```

Os três alocadores implementam `core.mem.allocator.Alloc`. Alocações em
pilha alinham o endereço retornado dentro do buffer de apoio. Uma arena
avança para um bloco posterior quando o tamanho e o alinhamento
solicitados não cabem no bloco atual. Um pool rastreia seus blocos livres
separadamente de seus conteúdos, incluindo blocos menores que uma
palavra de máquina. Uma solicitação grande demais ou esgotada preserva
alocações ativas. A realocação preserva o prefixo inicializado que cabe
no novo tamanho.

Este pool tem espaço para um bloco. A segunda alocação relata
esgotamento, e o byte no primeiro bloco permanece legível até ser
liberado.

```verum
mount core.runtime.stack_alloc.PoolAllocator;
mount core.mem.allocator.{Alloc, AllocError, Layout};

fn reserve_byte<A: Alloc>(store: &mut A) -> Result<*mut Byte, AllocError> {
    store.alloc(Layout.from_size_align(1, 1))
}

fn pooled_byte() -> Bool {
    let mut pool = PoolAllocator<4, 1>.new();
    let byte = match reserve_byte(&mut pool) {
        Result.Ok(ptr) => ptr,
        Result.Err(_) => return false,
    };
    unsafe { *byte = 37; }
    let full = pool.alloc_block() is Result.Err;
    let retained = unsafe { *byte } == 37;
    pool.free_block(byte);
    full && retained && pool.available() == 1
}
```

Os tipos concretos e chamadas por meio de `Alloc` funcionam em VBC
compilado a partir do código-fonte e salvo. Carregar um método com
genérico constante por meio do arquivo da biblioteca padrão possui uma
limitação separada de busca de método.

```verum
public type ArenaSavepoint is { chunk: Int, pos: Int, total: Int };

implement<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> ArenaAllocator<CHUNK_SIZE, MAX_CHUNKS> {
    public fn new() -> Self;
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining_in_chunk(&self) -> Int;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn reset(&mut self);
    public fn save(&self) -> ArenaSavepoint;
    public fn restore(&mut self, savepoint: ArenaSavepoint);
}
```

`ScopedStack<SIZE>` e `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` envolvem um
empréstimo mutável de um `StackAllocator` ou `ArenaAllocator` e
restauram automaticamente seu ponto de salvamento em `Drop`. Aliases de
conveniência incluem `SmallArena` (4 KiB × 16), `MediumArena`
(16 KiB × 32) e `ConnectionPool` (`PoolAllocator<1024, 128>`).

A imposição de perfis em tempo de compilação — como rejeitar
`Heap.new(v)` sob `no_heap` — não está implementada; veja
[níveis de runtime → perfis](/pt-br/docs/architecture/runtime-tiers#axis-3-runtime-profiles).

## Ponte de contexto — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge` conecta `CtxGet`, `CtxProvide`, `CtxEnd` e
trampolins de spawn emitidos por AOT ao armazenamento canônico de slots em
`core.sys.common` (slots TLS da plataforma sob AOT; a `ContextStack` do
interpretador no Nível 0).

| Função | Assinatura | Comportamento |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | Lê a palavra bruta do slot para `slot_id`, ou `0` se não definido ou fora do intervalo. |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | Instala `value` no slot `slot_id`; entra em panic se `slot_id` estiver fora de `0..CONTEXT_SLOT_COUNT`. |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | Limpa o slot `slot_id` na saída de escopo; entra em panic se `slot_id` estiver fora de `0..CONTEXT_SLOT_COUNT`. |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | Conta os slots de contexto atualmente preenchidos em `0..CONTEXT_SLOT_COUNT`. |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | Copia `count` entradas empacotadas de 16 bytes `(slot_id: Int64, value: Int64)` de um buffer de spawn do pai para os slots TLS da thread filha com guardas contra ponteiro nulo, contagem negativa e estouro. |

## Filas com roubo de trabalho e limitadas — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue` fornece deques genéricos com roubo de trabalho
protegidos por mutex e uma fila FIFO MPMC limitada (distinta da
`ChaseLevDeque` de tamanho fixo interna do executor). Proprietários
removem sua tarefa mais recente (`pop_back`), enquanto stealers reivindicam
a tarefa mais antiga (`pop_front`).

| Tipo | Métodos principais | Semântica |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | Desfecho de uma tentativa de roubo não bloqueante (`Retry` quando a trava da fila vítima está disputada). |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | Deque do lado do proprietário (`DEFAULT_CAPACITY = 256`, `MIN_CAPACITY = 16`, `MAX_CAPACITY = 1 << 24`). Implementa `Send` + `Sync` quando `T: Send`. |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | Manipulador stealer clonável. `steal()` ignora anéis ocupados com `Retry`; `steal_retry()` e `steal_batch()` aguardam pela trava. |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | Coleção de deques por worker com roubo entre pares em round-robin que avança `start_index` em caso de sucesso. |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | FIFO MPMC limitado (capacidade arredondada para cima até uma potência de dois, mínimo 2). Uma fila cheia retorna `Result.Err(value)` sem descartar o item. |

## Concorrência tipada — `core.concurrency` {#typed-concurrency-core-concurrency}

Para modelos de concorrência tipados de nível mais alto além de `core.async`
e `core.sync`, veja **[`core.concurrency`](/pt-br/docs/stdlib/concurrency)**:

- `core.concurrency.process` — álgebra de processos Hoare-CSP e cálculo π
  em que processos concorrentes compõem sobre canais tipados.
- `core.concurrency.session` — protocolos de canais com tipos de sessão
  Honda-Vasconcelos-Kubo (`Send`, `Recv`, `End`) verificados em tempo de
  compilação para evitar incompatibilidades de protocolo e deadlocks.

Para execução de processos filhos do SO (`Command`, `Child`, `ExitStatus`,
`Stdio`), veja **[`core.io`](/pt-br/docs/stdlib/io)** (`core.io.process`).
Para controle de terminal e TTY, veja **[`core.term`](/pt-br/docs/stdlib/term)**.

## Veja também {#see-also}

- **[arquitetura → ambiente de execução](/pt-br/docs/architecture/execution-environment)**
  — o layout completo e o ciclo de vida de θ+.
- **[arquitetura → níveis de runtime](/pt-br/docs/architecture/runtime-tiers)**
  — modo de execução, níveis de segurança CBGR e os seis perfis de runtime.
- **[stdlib → async](/pt-br/docs/stdlib/async)** — `Future`, `Task`,
  `nursery`, `spawn_with`, canais, streams.
- **[stdlib → concorrência](/pt-br/docs/stdlib/concurrency)** — álgebra de
  processos em cálculo π e protocolos com tipos de sessão.
- **[stdlib → io](/pt-br/docs/stdlib/io)** — arquivos, fluxos e processos filhos (`core.io.process`).
- **[stdlib → sync](/pt-br/docs/stdlib/sync)** — mutexes, rwlocks,
  atômicos, barreiras.
- **[stdlib → term](/pt-br/docs/stdlib/term)** — estilização de terminal, layout e primitivas TTY.
- **[linguagem → async e concorrência](/pt-br/docs/language/async-concurrency)**
  — os construtos da linguagem voltados ao usuário.
- **[linguagem → tratamento de erros](/pt-br/docs/language/error-handling)** —
  `throws`, `try`, `recover`, `defer`, `errdefer`.
