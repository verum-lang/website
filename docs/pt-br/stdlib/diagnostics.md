---
sidebar_position: 3
title: core.diagnostics
description: "Guarda-chuva de introspecção em tempo de execução somente leitura — PanicReport, visões de alocação CBGR, anel de auditoria de capacidades, quadros de chamada e instantâneos de tarefas assíncronas."
status: partial
status_detail: "core-tests/diagnostics possui cobertura parcial no interpretador sobre PanicReport, composição de Location e formatação de contexto de pânico; os construtores em tempo de execução TaskInfo assíncrono e MemHeaderView permanecem acompanhados."
locale: "pt-br"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/pt-br/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics` é o guarda-chuva de observabilidade voltado ao usuário do Verum (Anel 4, `language-services`, definido em `core/diagnostics.vr`). Ele compõe superfícies de introspecção somente leitura de três camadas inferiores em um único alvo de importação estável e adiciona `PanicReport` para montar despejos de pânico multicamadas:

| Módulo de origem | Anel | Superfície reexportada por `core.diagnostics` |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, `record_*` helpers, funções de commit/consulta/alternância do anel |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

Importe com `mount` a partir de `core.diagnostics` em vez de acessar diretamente os módulos locais de cada camada, para que o código de aplicação e de hooks de pânico permaneça isolado de alterações internas de layout.

## Garantias de projeto {#design-guarantees}

- **Instantâneos somente leitura.** Todo tipo de diagnóstico é um instantâneo de metadados passado por valor. Nenhum deles expõe estado mutável do runtime, continuações brutas de tarefas, futuros ou ponteiros de carga útil `&unsafe T` que possam contornar o CBGR ou o cancelamento assíncrono.
- **Seguro entre threads.** Os valores de instantâneo não contêm referências emprestadas a uma pilha em pânico nem a um quadro ativo de executor, de modo que os relatórios podem cruzar fronteiras de threads e ser serializados em logs com segurança.
- **Custo em tempo de execução opcional (opt-in).** Reexportações não custam nada quando não são referenciadas, e o anel de auditoria de capacidades inicia desabilitado atrás de uma porta atômica (`enable_cap_audit` / `disable_cap_audit`) para que o caminho crítico do CBGR mantenha seu orçamento de validação abaixo de 15 ns.

## Escolhendo uma primitiva de diagnóstico {#choosing-a-diagnostic-primitive}

| Necessidade | Primitiva | Observações |
| --- | --- | --- |
| Montar um despejo no ponto de pânico combinando contexto de thread, tarefa e CBGR | `PanicReport` (`PanicReport.from_info`, `format_panic_context`) | `Display` compacto em uma única linha para caminhos de falta de memória (OOM); despejo em múltiplas seções para logs de falha |
| Inspecionar cabeçalhos de alocação CBGR ou contagens de alocações ativas | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count` | Instantâneos somente leitura passados por valor sem expor ponteiros de carga útil `&unsafe` |
| Auditar verificações de capacidade CBGR sob demanda | `CapEvent`, `CapEventKind`, `enable_cap_audit` / `disable_cap_audit` | Desabilitado por padrão atrás de uma porta atômica para manter o caminho crítico abaixo de 15 ns inalterado |
| Capturar quadros de chamada do mais interno para o mais externo | `CallFrame`, `current_call_stack(skip)` | Passe `1` para ignorar o quadro do hook de pânico ou `0` para iniciar no ponto de captura |
| Capturar instantâneos de metadados de tarefas do executor assíncrono | `TaskInfo`, `TaskLifecycleState` | Instantâneo de metadados seguro entre threads sem emprestar continuações ativas |
| Contadores contínuos de produção, histogramas ou spans distribuídos | [`core.metrics`](/pt-br/docs/stdlib/metrics) / [`core.tracing`](/pt-br/docs/stdlib/tracing) | Use módulos de telemetria operacional em vez de instantâneos de diagnóstico de falha |

## Início rápido {#quick-start}

Construa um `PanicReport` a partir de um `PanicInfo`, adicione o contexto disponível de thread, tarefa, CBGR ou pilha de chamadas e formate-o como uma entrada compacta de log em uma única linha (`Display`) ou como um despejo em múltiplas seções (`format_panic_context`):

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Resumo em uma única linha via Display:
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // Despejo indentado em múltiplas seções:
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport` é o registro compositor do guarda-chuva para despejos no ponto de pânico. Apenas `info` é obrigatório; todos os demais campos refletem contexto que pode ou não existir no local do pânico (código síncrono vs. tarefa do executor vs. violação de ponteiro CBGR).

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| Campo | Significado |
| --- | --- |
| `info` | Sempre presente. Mensagem de pânico e `Location` opcional no código-fonte. |
| `task` | Instantâneo de tarefa assíncrona quando o pânico ocorreu dentro de uma tarefa conduzida por executor com diagnósticos de tarefa disponíveis. |
| `header` | Instantâneo de alocação CBGR quando uma operação de ponteiro (use-after-free, violação de capacidade) disparou o pânico e teve acesso ao `AllocationHeader`. |
| `call_stack` | Quadros de chamada em ordem do mais interno para o mais externo (correspondendo a `current_call_stack`). Vazia quando a travessia de quadros não está disponível ou é ignorada. |
| `thread_name` | Rótulo da thread do SO quando definido. `Text` vazio é tratado como sem nome. |

### Construtores, builders e predicados {#constructors-builders-and-predicates}

```verum
implement PanicReport {
    public fn from_info(info: PanicInfo) -> PanicReport;

    public fn with_task(mut self, task: TaskInfo) -> PanicReport;
    public fn with_header(mut self, header: MemHeaderView) -> PanicReport;
    public fn with_call_stack(mut self, frames: List<CallFrame>) -> PanicReport;
    public fn with_thread_name(mut self, name: Text) -> PanicReport;

    public fn has_task(&self) -> Bool;
    public fn has_header(&self) -> Bool;
    public fn has_thread_name(&self) -> Bool;
    public fn has_call_stack(&self) -> Bool;

    public fn format_panic_context(&self) -> Text;
}
```

- `from_info(info)` cria um relatório mínimo onde `task` e `header` são `Maybe.None`, `call_stack` está vazia e `thread_name` está vazio (`has_*()` retornam todos `false`).
- `with_thread_name("")` faz `has_thread_name()` continuar retornando `false`.
- `with_call_stack(current_call_stack(1))` ignora o próprio quadro do hook de pânico; passe `0` para iniciar na chamada de captura.

### Protocolos de formatação {#formatting-protocols}

- **`format_panic_context(&self) -> Text`** renderiza um despejo em múltiplas seções começando com `PanicReport at panic site:`, com seções indentadas por dois espaços na ordem: `panic`, `at` (quando `info.location()` é `Some`), `thread`, `task` (via `TaskInfo.format_panic_context`), `header` (via `MemHeaderView.format_panic_context`) e `call stack` (`#0`, `#1`, …). Como constrói um `Text` com posse (owned), manipuladores de pânico em caminho de falta de memória (OOM) devem preferir `Display` ou formatadores individuais de componentes.
- **`Display`** emite uma única linha amigável para logs: `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`, omitindo qualquer segmento opcional que esteja ausente.
- **`Debug`** emite um despejo estruturado em múltiplas linhas delegando à implementação de `Debug` de cada componente presente.

## Identidade de pânico (`PanicInfo` e `Location`) {#panic-identity-panicinfo-and-location}

Reexportado de `core.base.panic`:

```verum
public type Location is {
    public file: Text,
    public line: Int,
    public column: Int,
};

public type PanicInfo is {
    public message: Text,
    public location: Maybe<Location>,
};
```

| Tipo / Método | Assinatura / Comportamento |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | Formata como `file:line:column`. |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | Formata como `PanicInfo { message: ..., at file:line:column }` (omitindo `at` quando `location` é `Maybe.None`). |

## Introspecção de alocação CBGR (`MemHeaderView`) {#cbgr-allocation-introspection-memheaderview}

Reexportado de `core.mem.diagnostics`, `MemHeaderView` captura um instantâneo consistente com ordenação Acquire de um `AllocationHeader` CBGR de 32 bytes sem expor nenhum ponteiro bruto aos dados do usuário.

```verum
public type MemHeaderView is {
    public generation: UInt32,
    public epoch: UInt16,
    public capabilities: UInt16,
    public size: UInt32,
    public alignment: UInt32,
    public type_id: UInt32,
    public flags: UInt32,
    public ref_count: UInt32,
};
```

| Item | Assinatura / Comportamento |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — carrega `generation`/`epoch` via caminho rápido Acquire e faz o instantâneo de capacidades, campos de layout, flags e contagem de referências. |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — retrocede `HEADER_SIZE` (32 bytes) a partir de um ponteiro de usuário gerenciado por CBGR. |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — retorna `Maybe.None` para um ponteiro nulo; caso contrário, faz o instantâneo do cabeçalho subjacente a `ptr`. Ponto de entrada recomendado para hooks de pânico. |
| `generation(&self)` / `flags(&self)` | Acessores que retornam `UInt32`. |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | Predicados de bits de capacidade (`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`). |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int` (cabeçalho mais bytes de carga útil). |
| `format_panic_context(&self)` | Bloco de cabeçalho CBGR indentado por dois espaços para despejos de pânico. |
| `Display` / `Debug` | Linha única `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]` (`Display`) e detalhamento de campos em múltiplas linhas (`Debug`). |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — fronteira de enumeração com formato estável. |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — fronteira de contador de alocações ativas com formato estável. |

## Pilhas de chamadas (`CallFrame` e `current_call_stack`) {#call-stacks-callframe-and-currentcallstack}

Reexportado de `core.mem.diagnostics`, `CallFrame` representa um quadro por valor em uma pilha de chamadas ordenada do mais interno para o mais externo:

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| Item | Assinatura / Comportamento |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — constrói um quadro não simbolizado a partir de um endereço de retorno bruto ou deslocamento de instrução VBC (`0` é reservado como sentinela de ausência de quadro). |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — constrói um quadro simbolizado. |
| `is_symbolicated(&self)` | Retorna `true` quando `function` não está vazio. |
| `Display` / `Debug` | `Display` formata `function (file:line:column)` quando simbolizado, ou `<unsymbolicated 0xIP>` caso contrário. |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — captura quadros na ordem do mais interno para o mais externo, ignorando os `skip` quadros do topo. |

:::note{title="Funções de fronteira aguardando produtores no runtime"}
`live_allocations()`, `live_allocation_count()` e `current_call_stack(skip)` são fronteiras de API com formato estável cujos hooks produtores no runtime ainda não estão conectados. Até que o índice lateral global de alocações e os percorredores de quadros VBC de Nível 0 / DWARF de Nível 1 sejam integrados, `live_allocations()` e `current_call_stack(_)` retornam um `List` vazio, e `live_allocation_count()` retorna `0`. Um resultado vazio significa, portanto, que o produtor está inativo, não que existam zero alocações ou quadros.
:::

## Anel de auditoria de capacidades CBGR (`CapEvent` e `CapEventKind`) {#cbgr-capability-audit-ring-capevent-and-capeventkind}

Enquanto `MemHeaderView` captura o estado atual de uma alocação, o anel de auditoria de capacidades registra um histórico limitado de transições de estado CBGR confirmadas para depuração forense de erros de use-after-free, revogação dupla, estreitamento de capacidades e contagem de referências.

### `CapEventKind` {#capeventkind}

```verum
public type CapEventKind is
    | Revoke
    | Attenuate
    | RefIncr
    | RefDecr
    | GenBump
    | EpochAdvance;
```

Implementa `Display` (nomes em snake_case: `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`), `Debug`, `PartialEq` e `Eq`.

| Variante | Transição registrada |
| --- | --- |
| `Revoke` | CAS bem-sucedido de `try_revoke` (geração incrementada; corridas que falham não emitem nada). |
| `Attenuate` | Estreitamento monotônico de capacidade via `attenuate_capabilities`. |
| `RefIncr` | Incremento de contagem de referências no caminho lento (empréstimos `&checked` não modificam `ref_count`). |
| `RefDecr` | Decremento da contagem de referências. |
| `GenBump` | `increment_generation` explícito na reutilização de segmento. |
| `EpochAdvance` | Avanço global de época no reinício da contagem de geração (`ptr_id == 0`; delta de época transportado nos campos `capabilities_before` / `capabilities_after`). |

### `CapEvent` {#capevent}

```verum
public type CapEvent is {
    public kind: CapEventKind,
    public seq: UInt64,
    public ptr_id: UInt64,
    public generation_before: UInt32,
    public generation_after: UInt32,
    public capabilities_before: UInt16,
    public capabilities_after: UInt16,
    public timestamp_ns: UInt64,
};
```

| Método | Assinatura / Comportamento |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — constrói um evento não confirmado (`seq == 0`). |
| `sequence(&self)` | Retorna o número de sequência monotônico atribuído pelo anel (`0` antes da confirmação). |
| `is_committed(&self)` | Retorna `self.seq != 0`. |
| `bumped_generation(&self)` | Retorna `true` para `CapEventKind.Revoke` e `CapEventKind.GenBump`. |
| `modified_capabilities(&self)` | Retorna `true` para `CapEventKind.Revoke` e `CapEventKind.Attenuate`. |
| `cleared_capabilities(&self)` | Retorna `self.capabilities_before & !self.capabilities_after`. |
| `format_panic_context(&self)` | Bloco de evento de auditoria indentado por dois espaços para despejos de pânico. |
| `Display` / `Debug` | Linha única `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]` (`Display`) e despejo em múltiplas linhas (`Debug`). |

### Controles, registradores e leitores do buffer em anel {#ring-buffer-controls-recorders-and-readers}

Reexportados sob nomes estáveis a partir de `core.mem.cap_audit_ring`:

| Item | Assinatura | Papel |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | Capacidade fixa em potência de dois de slots do anel de auditoria global. |
| `enable_cap_audit` | `fn enable_cap_audit()` | Armazena com ordenação Release a flag de gravação do runtime como habilitada (idempotente). |
| `disable_cap_audit` | `fn disable_cap_audit()` | Desabilita novas confirmações; eventos já confirmados permanecem legíveis. |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | Verificação relaxada no caminho crítico para saber se a gravação está ativa. |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | Retorna `0` quando desabilitado; caso contrário, reserva um número de sequência monotônico, publica no anel de slots lock-free e retorna a sequência atribuída. |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | Captura até `n` (limitado a `CAP_AUDIT_RING_CAPACITY`) eventos confirmados mais recentes em ordem crescente de `seq`, ignorando slots atualmente ocupados ou sobrescritos. |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | Retorna o maior número de sequência reservado desde o início do processo. |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra uma transição `CapEventKind.Revoke`. |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra uma transição `CapEventKind.Attenuate`. |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra uma transição `CapEventKind.RefIncr`. |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra uma transição `CapEventKind.RefDecr`. |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra uma transição `CapEventKind.GenBump`. |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra uma transição global `CapEventKind.EpochAdvance`. |

```verum
mount core.diagnostics.{
    enable_cap_audit, disable_cap_audit,
    record_attenuate, recent_cap_events,
};
mount core.mem.capability.{CAP_READ, CAP_WRITE};

fn inspect_recent_capability_events() {
    enable_cap_audit();

    let _seq = record_attenuate(
        0x1000,
        1,
        CAP_READ | CAP_WRITE,
        CAP_READ,
        0,
    );

    let events = recent_cap_events(16);
    for event in events {
        print(f"{event}");
    }

    disable_cap_audit();
}
```

## Introspecção de tarefas assíncronas (`TaskInfo` e `TaskLifecycleState`) {#async-task-introspection-taskinfo-and-tasklifecyclestate}

Reexportados de `core.async.diagnostics`, estes tipos fornecem uma projeção com apagamento de tipo do estado de tarefas do executor, adequada para tabelas de tarefas heterogêneas e relatórios de pânico.

### `TaskLifecycleState` {#tasklifecyclestate}

```verum
public type TaskLifecycleState is
    | Pending
    | Running
    | Parked
    | Completed
    | Cancelled
    | Failed;
```

Implementa `Display` (minúsculas: `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`), `Debug`, `PartialEq` e `Eq`. `Completed`, `Cancelled` e `Failed` são estados terminais.

### `TaskInfo` {#taskinfo}

Todos os cinco campos de `TaskInfo` são privados; construa valores via `TaskInfo.new` e leia os campos por meio dos getters públicos abaixo:

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| Método | Assinatura / Comportamento |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | Retorna `&TaskId` (chame `.as_int()` para obter o identificador numérico da tarefa). |
| `state(&self)` | Retorna `&TaskLifecycleState` — o estado de ciclo de vida atual da tarefa. |
| `name(&self)` | Retorna `&Text` — o nome de diagnóstico da tarefa (vazio quando sem nome). |
| `poll_count(&self)` | Retorna `Int` — total de polls concluídos pela tarefa até o momento. |
| `last_error(&self)` | Retorna `&Text` — última descrição de falha registrada (vazia quando nenhuma). |
| `is_terminal(&self)` | Retorna `true` para `Completed`, `Cancelled` ou `Failed`; `false` para `Pending`, `Running` ou `Parked`. |
| `format_panic_context(&self)` | Bloco de tarefa assíncrona indentado por dois espaços (inclui `last_error` quando não está vazio). |
| `Display` / `Debug` | Linha única `task[id=...,state=...,polls=...,name=...]` (`Display`) e despejo estruturado em múltiplas linhas (`Debug`). |

## Estado de conformidade {#conformance-status}

| Módulo | Estado | Suíte de conformidade |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — cobre `PanicReport.from_info`, `with_thread_name`, predicados `has_*`, `format_panic_context`, `Display`/`Debug` e composição de `Location` no interpretador. Caminhos de integração `with_task`, `with_header` e `with_call_stack` ao vivo, testes do guarda-chuva de auditoria de capacidades e paridade nativa AOT permanecem em aberto. |

Consulte a [convenção de status](/pt-br/docs/stdlib/status-convention) para definições dos rótulos.

## Documentação relacionada {#related-documentation}

- [`core.mem`](/pt-br/docs/stdlib/mem) — alocador CBGR, `AllocationHeader` e máscaras de capacidade.
- [`core.async`](/pt-br/docs/stdlib/async) — tarefas, executores, nurseries e cancelamento.
- [`core.tracing`](/pt-br/docs/stdlib/tracing) — rastreamento distribuído compatível com OpenTelemetry.
- [`core.metrics`](/pt-br/docs/stdlib/metrics) — contadores, medidores (gauges) e histogramas compatíveis com Prometheus.
- [Diagnósticos de falhas](/pt-br/docs/tooling/diagnostics) — relatórios de falha no nível do toolchain e `verum diagnose`.
