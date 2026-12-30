---
sidebar_position: 1
title: async
description: "Futures, tarefas, canais, streams, temporizadores, nursery, select e execução paralela."
status: partial
status_detail: "A cobertura de conformidade varia conforme a API e o backend. Alguns programas assíncronos compilam e executam nativamente, mas isso não estabelece paridade para todos os caminhos de executor, prazo, cancelamento ou limpeza. A sequência de LocalExecutor prescrita nesta página entra em pânico assim que há uma tarefa para conduzir, e block_on também falha; usar spawn e aguardar o handle com await funciona — veja a seção LocalExecutor."
locale: "pt-br"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/pt-br/docs/stdlib/async"
---

# `core.async` — Execução assíncrona {#core-async-asynchronous-execution}

**Verificações de backend:** as verificações de HTTP no interpretador cobrem
respostas binárias, prazos de cabeçalho, cancelamento antes da leitura e um
prazo global para cabeçalhos que chegam lentamente. Esse mesmo caminho HTTP
completo carece de validação nativa AOT. As verificações nativas cobrem sucesso
de handler eager, erros tipados e pânicos capturados; elas não estabelecem
correção geral de cancelamento ou limpeza de recursos. Veja
[avaliação assíncrona eager](/pt-br/docs/language/async-concurrency#async-functions)
e [tempo de vida de guards](/pt-br/docs/language/async-concurrency#mutex-rwlock).

Kit completo de ferramentas assíncronas no **Ring 3 (`runtime`)**: protocolo
`Future`, executores, canais, streams assíncronos, temporizadores e intervalos,
concorrência estruturada (`nursery`), corrida (`select`), protocolos de E/S
assíncrona, barreiras de pânico, diagnósticos, circuit breakers, políticas de
retentativa e auxiliares paralelos.

## Escolhendo uma primitiva assíncrona {#choosing-an-async-primitive}

Comece com a primitiva de alto nível que corresponde ao seu padrão de coordenação; desça para `Poll<T>` e `Waker` abaixo apenas ao implementar futures ou streams personalizados.

| Necessidade | Use | Módulo |
|---|---|---|
| Operação assíncrona única | `async fn` + `.await` | Recurso nativo da linguagem + `core.async.future` |
| Tarefas filhas concorrentes limitadas a um escopo | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| Tarefa em segundo plano desvinculada | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| Passagem de mensagens ponto a ponto (MPSC / limitado) | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| Eventos fan-out de um para muitos | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| Competir múltiplas ramificações assíncronas | `select { ... }` / `Either<A, B>` | `core.async.select` |
| Sequência assíncrona de valores | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| Limitar operações concorrentes | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| Aguardar, definir timeout ou tick periódico | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| Isolar pânicos dentro de um future explícito | `panic_safe(future)` | `core.async.panic_fence` |

## Início rápido {#quick-start}

Escreva `async fn` e `.await` diretamente, ou componha máquinas de estados tipadas com `Poll<T>` ao implementar futures personalizados:

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## Status dos módulos {#module-status}

Cada módulo `core.async.*` traz um status explícito de conformidade que
descreve a cobertura medida e o escopo de backend de cada superfície de API.
O status é a tabela-verdade sobre a superfície de API do módulo conforme
exercitada por `core-tests/async/<module>/` tanto sob `verum test --interp`
(interpretador VBC de Nível 0) quanto sob `verum test --aot` (LLVM AOT de
Nível 1, `--test-threads 1`).

| Status | Significado |
|---|---|
| **complete** | Tudo o que **stable** exige, mais a barra de cobertura que o inventário de conformidade define para sua nota máxima: leis algébricas fixadas por testes de propriedade, integração entre módulos da stdlib verificada e os achados de auditoria do módulo resolvidos ou encaminhados. A conclusão também exige verificações de ponta a ponta tanto no interpretador quanto no backend nativo AOT; **stable** por si só não implica isso. |
| **stable** | A suíte coberta passa no interpretador. A cobertura nativa deve ser declarada separadamente; este status não estabelece paridade entre backends. Veja a [convenção compartilhada de status](./status-convention.md#status-keywords). |
| **partial** | Apenas um subconjunto da API tem cobertura medida. Consulte as limitações específicas de backend antes de usá-lo; um teste que passa ou não é ignorado, por si só, não é garantia de segurança em produção. |
| **regression-only** | O módulo é bloqueado por defeitos upstream na stdlib ou na linguagem. Os testes de API pública não passam; apenas regressões marcadas com `@ignore` fixam os formatos de falha conhecidos. Evite em produção. |
| **undocumented** | A documentação nesta referência é autoritativa, mas o módulo não passa pela suíte de conformidade `core-tests/`; consulte as declarações na fonte para detalhes de tempo de execução. |
| **unverified** | A suíte de conformidade não foi executada contra este módulo, portanto nada nesta linha é uma medição. Distinto de **undocumented**: o módulo É encaminhado para `core-tests/`, mas nenhum resultado está registrado no inventário de conformidade. |

| Módulo | Status | Suíte de conformidade |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — suítes unitárias, de propriedade, de integração e de regressão como guarda cobrem a álgebra de dois estados. |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` compara o endereço de dados e os dois callbacks de despertar. Um clone compara igual à sua origem. Dois valores `noop_waker()` construídos de forma independente podem comparar desiguais no interpretador. |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — construção, variantes de `SelectResult` e interoperabilidade com `Maybe`. Futures auto-conduzidos podem retornar um valor de propriedade própria ou uma referência mantida para o chamador. `join` e `select` genéricos têm restrições adicionais de propriedade. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — variantes de `BackoffStrategy`, cobertura de `match` e geradores de atraso com jitter de `Backoff` (`exponential_no_jitter`, `exponential_full_jitter`, `exponential_decorrelated`, `fibonacci_full_jitter`) apoiados por `random_u64` passam sob `--interp`. |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — identidades de tarefa e álgebra de erro de join têm cobertura focada; a execução completa do escalonador continua limitada pela integração de runtime. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — variantes de ciclo de vida de `TaskLifecycleState`, partição, classificação de estado terminal e histogramas em `List`. Módulo puro de tipos de dados — sem dependência de runtime. |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — um observador pendente pode substituir seu waker ou cancelar o registro ao ser descartado. Cancelar desperta os observadores registrados e publica o motivo antes de invocar os callbacks. |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — álgebra de variantes `TrySendError` e `TryRecvError`, recuperação de payload e classificação de sinal de retentativa. |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`, `TryRecvResult<T>`, `LagPolicy` e interoperabilidade com `Maybe`. |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`, `SelectError` e contabilidade de resultado de corrida. |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — políticas de `NurseryErrorBehavior` e ordenação por prioridade/severidade. |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`, `IsolationLevel`, ordenação de `Priority` e classificação de reinicialização. |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — ciclo de vida do disjuntor `CircuitState` (`Closed` → `Open` → `HalfOpen` → `Closed`) e classificação de tentativas. |
| `executor.vr`      | **partial** (superfície de configuração) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — a superfície de configuração passa sob `--interp`: construção de `RuntimeBuilder`, seus setters e cadeias completas de builder, os presets de `AsyncRuntimeConfig` (`default` / `cpu_bound` / `io_bound`) e superfície de setters, contêineres em lote de builders e as leis algébricas que os presets obedecem. Viagens completas de `block_on(future)` ao vivo carecem de paridade de runtime nativo. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — suítes unitárias, de propriedade, de integração e de regressão passam sob `--interp`, cobrindo leis de `size_hint` nos limites empty / once / repeat, persistência de exaustão no laço de poll, término orientado por gerador via `stream_from_fn`, drenagem de uma `List` por um driver de poll manual e clonagem de elementos genéricos. A cobertura de adaptadores encadeados (`map` / `filter` / `take` uns sobre os outros) permanece parcial por trás de despacho restrito de `implement`. |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — vinculado ao runtime; requer cobertura de banco de testes de executor |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — a superfície de construção para `Sleep`, `SleepUntil` e `Delay`, a partição imediato-versus-primeiro-tick de `TimerInterval`, viagens completas de máquina de estados de debounce e throttle, recusa de um instante não monotônico, reset-e-aquisição em intervalos representativos e igualdade de `TimeoutError`. |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — compensação de deriva de `Interval.tick()` bloqueante, construtores de `AsyncInterval`, `reset()` e restrição de período negativo; o polling de stream `AsyncInterval` ao vivo requer um executor ativo. |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — `AsyncRead`, `AsyncWrite`, `AsyncBufRead` e polling de `WriteFuture<W>` de posse própria entre pendente, progresso parcial, `WriteZero` e erros de E/S. |
| `parallel.vr` | **partial** (interpretador) | Os auxiliares de coleção processam elementos em ordem. O interpretador suporta capturas com posse e rejeita capturas mutáveis de pilha em um visitante. [Testes de coleção](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (interpretador) | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — envolva um future explícito com `panic_safe(future)`. Um poll pendente pode ser tentado novamente. Um poll pronto retorna `Result.Ok(value)`, e um pânico durante o poll interno retorna `Result.Err(info)` com sua mensagem e localização opcional. Ambos os desfechos concluem a barreira. Fazer poll novamente entra em pânico. A barreira mantém seu future interno até ser descartada, para que um valor pronto possa emprestá-lo. |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — aquisição enfileirada, cancelamento, devolução de permissão e fechamento. |
| `async_iterator.vr`| **complete** (superfície de protocolo) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — suítes unitárias, de propriedade, de integração e de regressão passam no interpretador. Cobre a montagem de `AsyncIterator` e `IntoAsyncIterator`, genéricos restritos por protocolo (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`), conversão própria blanket de `IntoAsyncIterator`, projeção de tipo associado `B.IntoAsyncIter` em fronteiras de função e assinaturas de ida e volta de `List<A: AsyncIterator>`. Uma implementação blanket de `Stream`→`AsyncIterator` não é fornecida; cada tipo com formato de `Stream` carrega sua própria implementação direta de `AsyncIterator` em seu módulo proprietário. |
| `intrinsics.vr`    | **partial**  | [Testes de polling](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) cobrem payloads prontos, um future pendente e notificação de despertar fornecida pelo chamador. As operações `spawn` e `sleep` exigem um executor configurado. |

### Cobertura de backend {#backend-coverage}

Um programa assíncrono eager básico compila para um executável nativo:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` produz um binário nativo cuja saída registrada é `async=42`.
Esse controle estabelece a execução assíncrona eager básica, não a correção
completa de executor ou de limpeza de recursos.

Uma permissão adquirida de semáforo consome uma vaga. A liberação explícita e
a saída de escopo devolvem ambas essa vaga uma única vez. Os aguardantes
adquirem em ordem de fila. Se um aguardante notificado for descartado antes de
tomar a permissão, o próximo aguardante vivo é despertado. Fechar o semáforo
desperta os adquirentes pendentes com `SemaphoreError.Closed`.

## `Poll<T>` — a álgebra de dois estados {#poll-the-two-state-algebra}

> **Status: partial.**
> Coberto por suítes unitárias, de propriedade, de integração e de regressão
> como guarda no interpretador (`--interp`) e em AOT (`--aot --test-threads 1`).
> Cobre as leis no formato de `Functor` (identidade, composição, `Pending` como
> elemento absorvente), a viagem de ida e volta do isomorfismo com `Maybe` e os
> protocolos `Eq` / `Clone` / `Default` sobre um domínio representativo de
> payloads `Int`.
> Suíte de conformidade:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

A álgebra fundamental de estado de poll. Toda superfície assíncrona na stdlib
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, verificações de
cancelamento, …) retorna `Poll<T>` como seu sinal de conclusão de caminho quente.

```verum
public type Poll<T> is
    | Ready(T)      // computação concluída com valor
    | Pending;      // incompleto — o chamador deve fazer poll novamente
```

### Predicados {#predicates}

```verum
p.is_ready() -> Bool         // O(1), em linha
p.is_pending() -> Bool       // O(1), em linha; is_ready ⊕ is_pending = true ∀ p
```

### Mapeamento funtorial {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` é o elemento absorvente: `Pending.map(f) == Pending` para qualquer
`f`; a closure nunca é invocada. `Ready(t).map(f)` materializa
`Ready(f(t))`.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### Extração {#extraction}

```verum
p.unwrap(self)            -> T                  // entra em pânico se Pending
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` é a ponte canônica para `Maybe<T>`: `Ready(t) ↔ Some(t)`
e `Pending ↔ None`. A direção inversa é a implementação `From<Maybe<T>>`
abaixo; as duas juntas formam um isomorfismo estrutural entre
`Poll<T>` e `Maybe<T>` na superfície observável.

### Conversões {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Construindo `Poll.Ready`.** Apenas `From<Maybe<T>> for Poll<T>` é fornecida
> para que a conversão a partir de `Maybe<U>` nunca se sobreponha a uma
> implementação blanket genérica de `From<T>`. Escreva `Poll.Ready(value)`
> diretamente para encapsular um valor concreto; é explícito, inequívoco e
> rebaixado diretamente para o construtor da variante.

### `Poll<Result<T, E>>` — composição de resultados assíncronos {#poll-async-result-composition}

`map_ok` / `map_err` vivem na forma `Poll<Result<T, E>>` para que funções
assíncronas cujo `Output` seja `Result<T, E>` sejam compostas sem
desestruturação intermediária.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // atalho para Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // atalho para Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` permanece o elemento absorvente em ambos os ramos:
`Pending.map_ok(f) == Pending` e `Pending.map_err(f) == Pending`.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))` (sem reempacotamento); simétrico
para `map_err`.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### Implementações de protocolo {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // estrutural em Ready/Pending
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### Leis algébricas {#algebraic-laws}

Todas fixadas por `core-tests/async/poll/property_test.vr`:

| Lei | Declaração |
|---|---|
| **Identidade de funtor** | `p.map(\|x\| x) == p` |
| **Composição de funtor** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending absorve map** | `Pending.map(f) == Pending` |
| **Ida e volta de Maybe** | `Poll.from(p.ready()) == p` |
| **Preservação de ramo de Result** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; simétrico para `map_err` |
| **Eq reflexivo / simétrico / transitivo** | leis padrão de igualdade no portador de duas variantes |
| **Invariância de Default** | `Poll.default() = Pending` para todo tipo de payload |

### Correspondência de padrões {#pattern-matching}

`Poll<T>` é exaustivo em dois ramos; aninhe com `Maybe` ou `Result` para
os padrões compostos comuns:

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## Protocolo `Future` {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map` chama seu callback uma vez, quando o future de entrada produz
`Ready`. Por exemplo, suponha que `reading` produza `Pending` duas vezes e
depois `Ready(41)`. Se `adjust` soma `32` a um inteiro, `reading.map(adjust).await`
retorna `73`.

`FutureExt.block()` consome o future e faz poll dele com um waker no-op. Após
`Pending`, ele cede a thread atual e faz poll novamente. Use-o para futures que
fazem progresso em polls sucessivos. Use o runtime assíncrono para futures que
precisam de um evento de E/S, um temporizador ou um canal para despertá-los.

Um future pode retornar uma referência fornecida pelo seu chamador. Por exemplo,
um future que guarda `source: &Int` pode retornar `Pending` enquanto atualiza um
campo `Bool` e depois retornar `Poll.Ready(self.source)`. O chamador deve manter
o inteiro original vivo enquanto usa o resultado. Uma referência a um campo do
próprio future consumido ou ao contexto temporário de polling não pode escapar
de `block()`.

Quando um future concreto retorna uma referência fornecida pelo seu chamador,
`.await` preserva o tempo de vida dessa referência através de `Pending` e
`Ready`. Se `poll` retorna `&self.value`, mantenha o future em uma vinculação
local. Use a referência antes de fazer poll ou alterar o future novamente.

No interpretador, aguardar um future temporário com await o descarta uma vez
quando o polling retorna `Ready` ou lança uma exceção. O chamador recebe o valor
lançado original. Aguardar um future nomeado o mantém vivo até que seu dono o
descarte.

Aguardar um parâmetro de tipo `F: Future` chama seu método `poll` selecionado.
Uma função assíncrona genérica pode encaminhar o future e retornar `F.Output`.
Para um resultado que empresta um valor do chamador, mantenha esse valor vivo
até o último uso do resultado. Em código nativo, desreferenciar uma referência
capturada por um ramo de `select` pode retornar seu endereço.

Uma função genérica pode publicar qual future ela aguarda. Por exemplo,
`async fn finish<F: Future>(job: F) -> F.Output { job.await }` pode ser
importada e chamada com um future que retorna uma referência fornecida pelo
chamador. O chamador precisa de evidência de que o `poll` selecionado retorna
essa referência. Um resultado que aponta para dentro do future consumido ou de
seu contexto temporário de polling recebe `E312`. Uma função que apenas retorna
um valor de fallback separado pode aceitar o mesmo future sem fazer poll dele.

Uma implementação importada cujo arquivo fornece apenas a declaração de `poll`
pode produzir `E312` para um resultado por referência, incluindo um retornado
por `Poll.Ready(self.source)`. O verificador precisa da origem dessa referência.

### Fábricas {#factories}

```verum
ready(value) -> ReadyFuture<T>             // conclui imediatamente
pending<T>() -> PendingFuture<T>         // nunca conclui
lazy(|| compute()) -> Lazy<F, T>           // closure adiada
```

### Combinadores (também disponíveis em `FutureExt`) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // para filhos que retornam Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // falha rápida em Err
select(fut1, fut2)             -> Select2                 // o primeiro a concluir vence
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // vencedor; perdedor cancelado
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all` faz poll dos futures na ordem de entrada até que
um esteja pronto. Seu `value` e seu `index` baseado em zero identificam o
vencedor. A lista `remaining` transfere os outros futures ao chamador em sua
ordem original. Entrada vazia retorna `SelectError.EmptyInput`.

`core.async.select.try_first` aguarda cada future na ordem de entrada até que um
tenha sucesso. Ele retorna esse valor e libera os futures não consultados. Se
todos os futures falharem, ele retorna `TryFirstError.LastError` com o último
erro. Entrada vazia retorna `TryFirstError.EmptyInput`.

`try_join_all(futures).await` faz poll dos filhos na ordem de entrada. Quando um
filho retorna um erro, a chamada retorna esse erro imediatamente e libera os
outros filhos. Em caso de sucesso, os valores aparecem na ordem de entrada mesmo
quando filhos posteriores terminam primeiro. Uma entrada vazia tem sucesso com
uma lista vazia.

`join(left, right).await` preserva a ordem das duas entradas. Se cada filho
retorna uma referência fornecida pelo chamador, o par guarda essas duas
referências. Ambas as referências ainda apontam para os inteiros originais. Por
exemplo, desreferenciar os resultados para entradas que se referem a `41` e `32`
resulta em uma soma de `73`.

Um poll pendente mantém ambos os filhos vivos. Quando ambos concluem no próximo
poll, `join` retorna suas saídas e libera cada filho uma vez. Com `select`, se
o filho esquerdo está pendente e o filho direito retorna `73`, o resultado é
`SelectResult.Right(73)`. Ambos os filhos foram liberados quando esse poll
retorna.

`core.async.future.select(left, right).await` faz poll do filho esquerdo
primeiro. Se ambos estiverem prontos, retorna `SelectResult.Left` e descarta o
filho direito. O filho vencedor pode retornar uma referência a um valor de
propriedade do chamador. Cada filho deve manter referências aos seus próprios
campos e ao contexto de polling dentro de seu `poll`. Se o verificador não
conseguir estabelecer esse tempo de vida, a chamada recebe `E312`.

---

## Tarefas {#tasks}

As APIs de tarefas são declaradas em
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).
Obtenha um `TaskId` a partir de `Task.id()`, `JoinHandle.id()` ou `TaskId.new()` (seu
campo `public id: Int` é legível diretamente ou via `as_int()`), e compare ou
calcule o hash de identificadores via `PartialEq`, `Eq`, `Hash` e `Debug`. `JoinError`
implementa `PartialEq`, `Eq`, `Debug` e `Display`; seus casos são `Cancelled`
e `Panicked`.

| Operação | Resultado / comportamento |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` para o future fornecido |
| `spawn_blocking(f)` | `JoinHandle<T>` para uma função bloqueante que retorna `T` |
| `spawn_detached(future)` | Inicia uma tarefa sem join handle |
| `yield_now()` | `YieldNow`, um future de escalonamento cooperativo |
| `h.cancel()` | Solicita o cancelamento de um `JoinHandle` |
| `h.detach()` | Desanexa o handle para que a tarefa continue executando de forma independente |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` por meio da implementação de `Future` do handle |

Um callback bloqueante pode transferir um valor de propriedade própria ao seu
worker. Passe uma função síncrona nomeada ou passe uma closure `move`
diretamente para `spawn_blocking`. Os valores capturados e o resultado devem
implementar `Send`. Por exemplo, se `input` possui um registro `Send` com `n`
igual a `74`, então `spawn_blocking(move || { input.n + 3 })` produz um handle
que conclui com `Result.Ok(77)`. Capturar uma referência a uma variável local do
chamador falha na verificação de transferência.

Sua implementação de `Future` acrescenta o resultado de join: para uma tarefa
cujo `T` é `Result<Value, WorkError>`, seu `Output` é
`Result<Result<Value, WorkError>, JoinError>`. Um erro de aplicação e um erro
de join ocupam camadas diferentes; `Cancelled` e `Panicked` não têm payload.

**Limitação conhecida:** a palavra-chave `spawn` também possui um caminho de
handle de tarefa do compilador que produz o resultado do corpo da tarefa
diretamente. Os métodos do registro da biblioteca e `Future.Output` não devem
ser assumidos para todo handle de palavra-chave, nem obtidos adicionando uma
anotação. Veja
[contratos de conclusão de tarefa](/pt-br/docs/cookbook/async-basics#task-results-and-join-errors)
antes de armazenar handles em uma coleção ou em um wrapper genérico.

### `JoinSet<T>` — coleção dinâmica de tarefas {#joinset-dynamic-task-collection}

Importe `JoinSet` explicitamente de `core.async.task` (a raiz `core.async` não o reexporta):

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` É o future — `implement<T> Future for JoinSet<T>`
// com `Output = Result<T, JoinError>`. Aguardá-lo com await produz a PRIMEIRA
// tarefa a terminar e remove essa tarefa do conjunto, portanto a condição
// do laço é estar vazio. Não há `join_next`.
// Também expõe `len()`, `cancel_all()` e `detach_all()`.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // sem payload
    }
}
```

---

## Canais {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

Cada extremidade é afim. Mover um remetente para um registro transfere esse
remetente para o registro. Chame `tx.clone()` quando dois proprietários
precisarem enviar. Descartar um remetente deixa seus pares conectados. Após o
descarte do último remetente, o receptor pode drenar as mensagens enfileiradas e,
em seguida, `try_recv()` relata `TryRecvError.Disconnected`. Descartar o
receptor faz `try_send(value)` retornar o valor não enviado em
`TrySendError.Disconnected(value)`.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // ilimitado (`core.async`)
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // (`core.async.channel`)
unbounded_channel<T>()                                  // apelido em `core.async.channel`
bounded_channel<T>(cap)                                 // apelido em `core.async.channel`

// API síncrona
tx.send(value)  -> Result<(), SendError<T>>               // bloqueia (futex) se limitado estiver cheio
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // com prazo

// API assíncrona — aguardável com contrapressão baseada em waker
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>; conclui ao fechar

// Inspeção
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Receptor (também implementa Future<Output = Maybe<T>> e AsyncIterator<Item = T>)
rx.recv() -> Maybe<T>                                     // bloqueante síncrono
rx.recv_fut() -> RecvFut<T>                               // Future assíncrono explícito
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // drenagem em lote em buf sob um único lock
rx.recv_batch(max) -> List<T>                             // drenagem em lote retornando List<T>
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver implementa Stream<Item = T> — funciona com `for await msg in rx { ... }`
// e todos os combinadores de StreamExt (map, filter, take, etc.).
```

### Contrapressão assíncrona {#async-backpressure}

A extremidade emissora pode ser clonada. A extremidade receptora tem um único
proprietário e pode ser movida. Um canal limitado aceita `send_async(value)`
imediatamente quando há espaço. Um envio pronto conclui sem clonar seu waker.
Quando a fila está cheia, o polling registra o waker do remetente. Se abrir
espaço ou o receptor fechar durante o registro, o remetente agenda outro poll.
Remover uma mensagem desperta os remetentes aguardando para tentar novamente.
Descartar um envio pendente remove seu registro.

Cada chamada a `rx.recv_fut()` cria um future com seu próprio registro de
despertar. Vários futures de recebimento podem aguardar na mesma extremidade.
Descartar um cancela sua espera e deixa os outros leitores registrados. Fazer
poll novamente de um recebimento pendente substitui seu waker. Uma mensagem em
buffer é entregue uma vez, e um canal fechado e drenado retorna `Maybe.None`.
Ambos os caminhos prontos evitam clonar o waker.

Fechar o receptor desperta envios pendentes. O próximo poll retorna
`Result.Err(SendError(value))` com o valor original não enviado. Uma referência
armazenada na mensagem mantém o tempo de vida de seu referente. Mensagens já na
fila permanecem disponíveis para o receptor. Um `send(value)` síncrono aguarda na
mesma condição de capacidade usando uma palavra de espera do SO.

### Integração com cancelamento {#cancellation-integration}

Ambas as variantes assíncronas aceitam um parâmetro `&CancellationToken` por
meio de `*_cancellable` — ao disparo do token, o future resolve imediatamente
com `Err(CancellationError)` ou `Err(CancellableSendError.Cancelled(..))`,
cancela o registro de seu waker e devolve o controle. Padrão:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // canal fechado
        Err(_)      => return,   // shutdown disparado
    },
    _ = idle_timeout.await => return,
}
```

### One-shot — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

Cada extremidade tem um único proprietário. `oneshot<T>()` sincroniza publicação
(`OneshotSender.send`), fechamento por descarte do remetente (`Drop for OneshotSender<T>`),
polling do receptor (`Future for OneshotReceiver<T>`) e descarte do receptor
(`Drop for OneshotReceiver<T>`) sob um único lock de estado, de modo que
chamadores concorrentes não podem observar um `RecvError` espúrio enquanto um
remetente está publicando, e um valor enviado é consumido no máximo uma vez.
Descartar um remetente que não enviou desperta um receptor em espera com
`Err(RecvError)`. Se o receptor já tiver sido descartado, `send(value)`
retorna o valor não enviado em `Err(value)`. Descartar `OneshotReceiver`
libera imediatamente qualquer waker pendente e qualquer valor enviado não
consumido, e todos os callbacks de waker e descartes de payload ou waker
executam fora do guard do mutex.

### Broadcast (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Remetente
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // retorna a contagem de ouvintes
tx.clone() -> BroadcastSender<T>                           // múltiplos produtores
tx.subscribe() -> BroadcastReceiver<T>                     // novo receptor iniciando agora
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// Receptor — implementa Future E Stream
rx.recv() -> BroadcastRecv<T>                              // future aguardável
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Políticas de atraso — `LagPolicy` {#lag-policies-lagpolicy}

Um receptor aplica sua política de atraso na próxima vez que faz poll ou chama `try_recv()` após o anel ter sobrescrito uma mensagem não lida.

| Variante | Semântica |
|---|---|
| `LagTolerant` (padrão) | Retorna `BroadcastRecvError.Lagged(n)`; avança para a mensagem disponível mais antiga. |
| `DropOldest` | Avança silenciosamente; nunca retorna `Lagged`. Remetentes nunca bloqueiam. |
| `DropSlowReceiver` | Fecha essa assinatura e decrementa a contagem de recebimentos ativos uma vez. Recebimentos seguintes retornam `Closed`. |

Cada extremidade é afim. Atribuí-la a uma nova vinculação transfere o handle.
Chame `tx.clone()` para um segundo produtor e `tx.subscribe()` para um receptor
com seu próprio cursor. Um novo receptor começa na posição atual de publicação.

Cada recebimento obtém uma cópia tipada do valor publicado. Leitores de `Text`
são donos de seu texto, e cópias de `Shared<T>` retêm a mesma alocação. Para
distribuir o acesso a um objeto afim, publique um handle `Shared<T>` para ele.
Ler um valor afim não encapsulado de um canal de broadcast falha na verificação
de propriedade.

`BroadcastReceiver<T>` implementa tanto `Future<Output = Result<T, BroadcastRecvError>>`
(`.await` direto) quanto `Stream<Item = Result<T, BroadcastRecvError>>` (laços `for await`
e combinadores). Descartar o último remetente fecha o canal e desperta os
receptores pendentes. Cada receptor pode drenar seus valores restantes antes de
observar `Closed`. Wakers executam após o canal liberar seus locks de publicação
e registro.

---

## Streams {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
};
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` cria um future para o próximo item. Após um poll pendente, descartar o future libera seu empréstimo do stream. Um novo future pode retomar o polling do mesmo stream.

### Fábricas {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // requer I: Iterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // infinito (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // marcador de stream leve; para intervalos temporizados use core.async.interval.interval(Duration)
```

`once_future(fut)` continua fazendo poll do mesmo future após `Pending`. Ele produz um item ao concluir. Polls posteriores retornam o fim do stream. O future fornecido permanece vivo até que o stream seja descartado.

`stream_repeat_n(item, n)` chama `clone()` para os primeiros `n - 1` itens e move o valor armazenado para fora no poll final. Uma contagem não positiva gera um stream vazio com uma dica de tamanho exata igual a zero.

`stream_unfold(initial, step)` chama `step` com o estado atual e faz poll do
future que ele retorna. `Maybe.Some((item, next_state))` produz o item e salva
o próximo estado. Cada cursor retém sua própria etapa através de `Pending`.
Descartar um cursor também descarta sua etapa pendente. Assim que uma etapa
retorna `Maybe.None`, polls posteriores relatam exaustão sem chamar a fábrica
novamente.

### Adaptadores (retornam novos streams) {#adapters-return-new-streams}

`first.chain(second)` aceita dois tipos de stream com o mesmo tipo de item.
Quando o primeiro stream retorna `Pending`, o segundo stream permanece ocioso.
Descartar o adaptador nesse ponto libera ambos os cursores. Assim que o primeiro
stream relata exaustão, o adaptador o descarta e faz poll do segundo na mesma
chamada.

Um stream com `peekable` mantém um item pronto até que `poll_next` o transfira
ao chamador. Chamadas repetidas a `peek` emprestam o mesmo item. Descartar o
cursor libera um item em buffer. O cursor também armazena em cache o fim do
stream. Após `Pending`, o próximo `peek` faz poll da origem novamente.

`then(make)` faz poll de um future mapeado por vez. Se esse future retorna `Pending`, o próximo poll o retoma antes de solicitar outro item da origem. Descartar o adaptador libera seu future pendente.

Uma origem pendente deixa inalterada a contagem de itens pulados. Na entrada `3`, `5`, `7`, `9`,
`skip(2)` produz `7` e `9`. Um predicado de `skip_while` que testa se um item
está abaixo de `6` examina `3`, `5` e `7`. Ele produz `7` e `9` e termina após
três chamadas ao predicado.

`intersperse(separator)` produz um clone do separador entre itens adjacentes.
Para uma origem que produz `2`, pausa e depois produz `3` e `5`, usar `0` como
separador gera `2, 0, 3, 0, 5`. Após produzir um separador, o adaptador retém o
próximo item até que o chamador faça poll novamente ou descarte o cursor.

`fuse()` descarta sua origem no primeiro fim de stream. Polls posteriores retornam
`Poll.Ready(Maybe.None)` imediatamente. Descartar o cursor enquanto sua origem
está pendente também libera a origem.

`filter`, `take_while`, `find`, `any` e `all` passam cada item disponível ao predicado por referência compartilhada. Uma origem pendente deixa o predicado intocado. Em um stream de `41`, `6` e `8`, um predicado de número par faz `filter` produzir `6` e `8` em ordem. Com a mesma entrada, `find` retorna `6` após examinar dois itens. `take_while` para em `41`, e polls subsequentes deixam o predicado intocado.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` chama `into_stream()` uma vez para cada item externo. Ele mantém o cursor interno através de `Pending` e faz poll dele até a conclusão antes de avançar o stream externo. Descartar o adaptador também descarta seu cursor interno ativo. `flat_map(f)` aplica `f` a cada item externo, converte seu resultado em um stream e mantém esse cursor através de `Pending`.

`inspect` observa cada item pronto e então o produz inalterado. Com entradas `2`, `3` e `5`, um callback de `scan` que começa em `10`, soma cada item e retorna `Maybe.Some(total)` produz `12`, `15` e `20`. Um poll pendente da origem deixa ambos os callbacks ociosos.

`buffered(capacity)` lê antecipadamente até `capacity` itens e os produz na
ordem da origem. A capacidade deve ser positiva. Se a origem retornar `Pending`,
o adaptador ainda pode produzir um item em buffer. Ele drena o buffer antes
de relatar o fim do stream.

`StreamExt` não possui métodos `buffer_unordered` ou `timeout_each`. Para um
prazo por item, envolva cada future em um `timeout`.

### Consumidores (terminais) {#consumers-terminal}

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)` retorna um future `StreamNext<Self>` cujo `Output`
é `Maybe<Self.Item>` (não há método `try_next` em `StreamExt`; para streams
falíveis, faça `match` no `Result<T, E>` retornado dentro de `Maybe.Some`).

`for_each_concurrent(limit, f)` retorna um future que chama `f` para cada item
e faz poll dos futures resultantes. Cada um deve retornar `()`. Use `Maybe.Some(n)`
com um `n` positivo para limitar o número de futures não concluídos. `Maybe.None`
deixa esse número ilimitado.

Se a origem retornar `Pending`, o consumidor permanece pendente mesmo quando não
há futures filhos em execução. Ele conclui assim que a origem terminar e todos
os filhos tiverem finalizado. Com alguns callbacks, o compilador pode rejeitar
chamadas repetidas a `StreamForEachConcurrent.poll` com `E312`. A lógica de
polling está em `core/async/stream.vr`.

### Exemplo {#example}

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---

## Geradores {#generators}

Os construtores em `core.async.generator` produzem itens sob demanda. Todos os
tipos de geradores síncronos (`Generator<T>`, `FnGenerator<T, F>`,
`UnfoldGenerator<T, St, F>`, `RangeGenerator`, `RepeatGenerator<T>` e
`SuccessorGenerator<T, F>`) implementam tanto `Iterator` quanto `IntoIterator`,
de modo que podem ser conduzidos diretamente em laços `for`. Um callback
síncrono passado a `Generator.from_fn` ou `generator_from_fn` produz cada
`Maybe.Some(item)`. O primeiro `Maybe.None` libera o callback e suas capturas.
`AsyncGenerator.from_fn` aceita um callback de poll com a assinatura
`fn(&mut Context) -> Poll<Maybe<T>>`. Ele recebe o contexto do chamador a cada
poll. `Pending` mantém o callback vivo, e `Ready(None)` encerra o stream.
`close()` libera antecipadamente um callback ativo. Polls subsequentes relatam
exaustão.

| Construtor | Sequência |
| --- | --- |
| `generator_range(start, end)` | Inteiros de `start` até `end` exclusivo. Um intervalo vazio ou decrescente não produz itens. |
| `generator_repeat(value)` | Clones da semente até que `close()` a libere. |
| `generator_successors(first, step)` | A semente e, em seguida, os resultados sucessivos de `step`. O item implementa `Copy` e o callback o recebe por valor. |
| `generator_unfold(initial, step)` | Cada chamada toma posse do estado e retorna `(item, next_state)`. Isso aceita estado afim. |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` retorna 15. Um laço `for` pode conduzir um iterador com
callback através de múltiplos itens. Duas expressões `next()` separadas na mesma
variável local com callback podem ser rejeitadas durante a verificação de tempo
de vida, mesmo para uma função nomeada sem capturas.

Com um gerador de intervalo, encadear `filter` e `map` pode falhar durante a
busca de métodos. Coletar um adaptador `take` em uma lista pode falhar no
interpretador ao resolver `FromIterator`.

### Sintaxe de função geradora {#generator-function-syntax}

Funções geradoras declaradas com `fn*` usam um quadro de linguagem suspenso. O
interpretador de bytecode pode rejeitar a primeira retomada de uma função como
`fn* numbers(seed: Int) -> Int { yield seed; }` com
`incompatible owned parameter calling conventions`. Os construtores com callback
acima executam por meio de métodos comuns de iterador e stream. [Sintaxe e
exemplos de geradores](/pt-br/docs/cookbook/generators).

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — gerador síncrono; retorna `Iterator<Item=T>`.
- `async fn* name(...) -> T` — gerador assíncrono; retorna `AsyncIterator<Item=T>` (um `Stream<T>`).

Dentro de um gerador:

```verum
yield value;                // emite valor
// `return` (sem valor) encerra o gerador
```

Geradores assíncronos suportam `.await`:

```verum
// `Http.get_streaming` e `body.next_chunk()` não existem —
// `Response` mantém seu corpo como um campo `List<Byte>` e uma resposta é
// totalmente recebida no momento em que você a possui. O `.await` que um
// gerador pode usar é a própria requisição.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## Nursery — concorrência estruturada {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // nome do campo corresponde à sintaxe de superfície
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // falha de tarefa única
    | Multiple(List<Heap<Error>>)            // WaitAll coletou múltiplas falhas
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// Builder
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // apelido para new
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// Funções com escopo da biblioteca padrão:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` passa ao callback um `Shared<Nursery>`. Chame
`scope.get().try_spawn(future)` para submeter um filho ao runtime ativo.
O future e sua saída devem satisfazer `Send`. Uma chamada bem-sucedida retorna
um `TaskHandle<T>` para aguardar o resultado com await ou solicitar cancelamento
com `abort()`. Descartar esse handle deixa o nursery responsável pelo filho.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Todas as cópias do handle observam o mesmo estado de admissão. Após a conclusão
normal do escopo, `try_spawn` retorna `NurseryError.Closed`. O cancelamento
retorna `NurseryError.Cancelled`. Atingir um limite de concorrência configurado
retorna `NurseryError.TaskLimitExceeded { limit, attempted }`. O método de
conveniência `spawn` entra em pânico nessas falhas.

### Um prazo em um nursery léxico {#a-deadline-on-a-lexical-nursery}

No interpretador, esta função retorna 504. A tarefa em espera é interrompida em seu próximo ponto de suspensão, e o nursery aguarda por ela antes de retornar. O orçamento usa milissegundos inteiros. Uma operação bloqueante pode estender a espera.

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### Garantias {#guarantees}

- As funções com escopo aguardam até que todo produtor admitido termine, falhe
  ou reconheça o cancelamento. Descartar um `Nursery` de posse direta solicita
  cancelamento para seus filhos restantes.
- `spawned_count()` conta admissões. `pending_count()` e `completed_count()`
  refletem o encerramento dos produtores independentemente do consumo de
  resultados.
- `CancelAll` solicita o cancelamento dos irmãos na primeira falha observada.
  `WaitAll` coleta todas as falhas. `FailFast` preserva a primeira falha
  observada e, em seguida, cancela e drena os filhos restantes antes de
  retornar.
- Um timeout registra as contagens pendentes e concluídas e inicia o
  cancelamento. As funções com escopo então aguardam até que os produtores
  restantes se encerrem.
- Tarefas criadas com spawn herdam a pilha de contextos.

---

## Cancelamento {#cancellation}

O cancelamento cooperativo é implementado por `core.async.cancellation`.
Uma tarefa cancelada continua executando até atingir um *ponto de cancelamento* — um
`.await` em um future ciente de cancelamento, uma verificação explícita de `throw_if_cancelled`
ou a saída de um `CancelScope`.

### Tipos principais {#core-types}

```verum
// Origem para uma flag de cancelamento.
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // construtor estático; origem filha que propaga do pai
  .token()     -> CancellationToken                  // handle observador (barato de clonar)
  .cancel()                                          // com CancelReason.Cancelled padrão
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// Handle para observar ou cancelar a flag compartilhada.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // callback síncrono; cancela registro via RAII
  .child_source() -> CancellationTokenSource          // árvore de propagação
  .combine(&[t1, t2, ...]) -> CancellationToken       // agregação qualquer-de (fn estática)
  .with_timeout(Duration) -> CancellationToken        // cancelamento automático (fn estática)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // sentinela; nunca dispara
```

`CancellationTokenSource.token()` retorna um observador de posse própria. Você pode
retorná-lo junto com sua origem ou mantê-lo após a origem sair de escopo. O token
retornado por `core.net.shutdown.GracefulShutdown.token()` (em [`core.net`](/pt-br/docs/stdlib/net), não `core.async.cancellation`) também compartilha a flag sem tomar emprestado o controlador.

### Estado compartilhado — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag` é o registro de estado atômico público compartilhado via
`Shared<CancellationFlag>` entre todo `CancellationToken`,
`CancellationTokenSource` e `CancelScope` em um grupo de cancelamento:

| Método | Assinatura | Comportamento |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | Cria uma flag ativa (não cancelada) com registros vazios de aguardantes, callbacks e filhos fracos. |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | Verificação `Acquire` sem bloqueios sobre a palavra de estado de cancelamento. |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | Retorna um clone do motivo de cancelamento vencedor, ou `Maybe.None` enquanto ativa. |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | Faz a transição única de ativa para cancelada, drena aguardantes, callbacks síncronos e flags filhas fracas fora de seus locks e retorna `true` apenas para o chamador vencedor. |

`CancellationToken` implementa `Clone`. O original e suas cópias compartilham uma
única flag de cancelamento, inclusive quando um token é copiado dentro de
`Maybe<CancellationToken>`. Chamar `cancel()` em qualquer um desses handles torna
`is_cancelled()` verdadeiro para todos eles. Um `CancellationToken.new()` separado
tem sua própria flag.

### Motivos estruturados {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason` implementa `Clone`, `Display`, `Debug`, `PartialEq` e `Eq`,
e expõe `message(&self) -> Maybe<&Text>` e `is_timeout(&self) -> Bool`.
Filhos de um pai cancelado veem `ParentCancelled` — não o motivo próprio do pai.
Isso torna explícita a rastreabilidade estruturada.

### Integração com await {#awaitable-integration}

`token.cancelled()` retorna um `CancelledFuture` que conclui com o
`CancelReason` do token. Componha com `select`:

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

Polls pendentes repetidos com um waker equivalente mantêm um único registro.
Quando o endereço de dados ou um callback de despertar muda, o próximo poll
substitui o waker anterior. Cancelar o token desperta o waker atual uma vez.
Descartar o future pendente remove seu registro.

### Ponte para callbacks síncronos — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... realiza trabalho ...
// O descarte de `reg` cancela o registro ANTES de cancel disparar. Se cancel já
// aconteceu, o callback disparou de forma síncrona dentro de `register()`.
```

### Cancelamento com escopo — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... trabalho ...
// Descartar `scope` cancela `token` (a menos que `scope.dismiss()` tenha sido chamado).
```

Variantes de escopo:

```verum
CancelScope.new()                              // cancelamento automático ao descartar
CancelScope.linked_to(&parent_token)           // padrão origem-filho
CancelScope.with_timeout(Duration)             // cancelamento automático + timeout
scope.dismiss()                                // desativa o cancelamento ao descartar
scope.cancel()                                 // explícito
```

### Regras de propagação (normativas) {#propagation-rules-normative}

1. **Pai → filho**: `source.cancel()` propaga para todo token vinculado via
   `child_source()` / `linked_to()`. Filhos disparam com
   `CancelReason.ParentCancelled`.
2. **Combinar**: tokens de `CancellationToken.combine(&inputs)` disparam quando
   qualquer entrada dispara.
3. **Idempotente**: chamadas subsequentes a `cancel_with()` após um cancelamento
   são no-ops; vence o motivo da primeira chamada.
4. **Callbacks e wakers registrados** são drenados sob lock e então invocados sem
   o lock retido (sem reentrância).
5. **Registros / futures descartados** cancelam o registro automaticamente.

## Assinatura assíncrona de sinais — `core.signal` {#async-signal-subscription-core-signal}

No Linux e no macOS, `ctrl_c()`, `terminate()` e `hup()` aguardam SIGINT,
SIGTERM e SIGHUP, respectivamente. Todas as três retornam
`Result<(), SignalStreamError>`. Serviços que tratam vários sinais de
encerramento podem usar o sinal retornado para decidir se devem recarregar ou
sair.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Para notificações repetidas, `signal_stream(&signals)?` cria um `AsyncIterator`
de `Result<Signal, SignalStreamError>`. Cada assinante pode observar uma entrega
de forma independente, e chegadas do mesmo sinal podem coalescer. Veja a
[referência de assinatura de sinais](./signal.md).

## Temporizadores {#timers}

Temporizadores assíncronos monotônicos residem em `core.async.timer`, e tipos de
intervalo periódico residem em `core.async.interval` (assim como `TimerInterval`
em `core.async.timer`).

### Sleep, delay e timeout (`core.async.timer`) {#sleep-delay-and-timeout-core-async-timer}

Observe que **`delay` e `timeout` recebem `duration` PRIMEIRO e `future` EM SEGUNDO**:

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### Estruturas de estado `Debounce` e `Throttle` (`core.async.timer`) {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce` e `Throttle` são estruturas com estado de controle de taxa (não
funções livres que envolvem um único future):

| Tipo | Construtores e métodos | Semântica |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`, `trigger(&mut self)`, `is_settled(&self) -> Bool`, `async fn settled(&self)`, `reset(&mut self)` | Cada `trigger()` empurra o prazo para frente em `delay`; `settled().await` conclui quando `delay` decorre sem um disparo mais recente. |
| `Throttle` | `Throttle.new(interval: Duration)`, `try_acquire(&mut self) -> Bool`, `async fn acquire(&mut self)`, `reset(&mut self)` | Permite no máximo uma operação por `interval`; a primeira chamada tem sucesso imediatamente, e chamadas subsequentes aguardam até `last_allowed + interval`. |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // executa imediatamente na primeira chamada
    limiter.acquire().await;   // aguarda até 100 ms após a chamada anterior
}
```

### Comparação de tipos de intervalo {#interval-types-comparison}

Quatro tipos de intervalo existem em `core.async` para modelos de execução
distintos — escolha aquele que corresponde a um laço bloqueante, um `.tick().await`
assíncrono ou um `Stream` componível:

| Tipo / Fábrica | Módulo | Formato da API | Comportamento |
|---|---|---|---|
| `Interval` | `core.async.interval` | `tick(&mut self) -> Int` bloqueante | Faz a **thread chamadora** dormir via `Time.sleep`; retorna a contagem de períodos decorridos (`1` normalmente, `> 1` se ticks foram perdidos) e alcança o cronograma sem deriva. |
| `AsyncInterval` (`interval(period: Duration)`, `interval_ms(ms: Int)`) | `core.async.interval` | `Stream<Item = ()>` | Stream não bloqueante que produz `()` a cada `period` (períodos negativos limitados a `0`); compõe-se com combinadores de `StreamExt`. |
| `TimerInterval` | `core.async.timer` | `tick(&mut self).await -> Instant` assíncrono | Método assíncrono que retorna o `Instant` monotônico agendado de cada tick usando `sleep_until`. Construtores: `TimerInterval.new(period)` e `TimerInterval.immediate(period)`. |
| `StreamInterval` (`interval(period_ms: Int)`) | `core.async.stream` | `Stream<Item = ()>` | Marcador leve de stream em milissegundos inteiros cujo `poll_next` atualmente retorna `Poll.Ready(Maybe.Some(()))` imediatamente; prefira `core.async.interval.interval(Duration)` ou `TimerInterval` para cadenciamento temporizado real. |

### Intervalos periódicos (`core.async.interval`) {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. Ticker bloqueante de thread (retorna contagem de ticks decorridos)
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. Ticker de método assíncrono (retorna o Instant agendado)
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. Ticker baseado em stream (compõe-se com StreamExt)
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| Tipo | Construtores e métodos |
|---|---|
| `Interval` | `Interval.new(period: Duration)`, `Interval.immediate(period: Duration)`, `tick(&mut self) -> Int`, `period(&self) -> Duration`, `reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`, `interval(period: Duration) -> AsyncInterval`, `interval_ms(ms: Int) -> AsyncInterval`, `period(&self) -> Duration`, `reset(&mut self)`, `Stream<Item = ()>` |

---

## Runtime e executor {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor` (`core.async.select` também define apelido `SelectTimeoutError` como `TimeoutError`)
// ExecutionEnv reside em `core.runtime.env` (`core.runtime`), não em `core.async.executor`.

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // não existe variante com prazo
```

Dentro de um `AsyncRuntime` em execução, `.await` em um `Future` fornece a ele
um waker. Enquanto esse future estiver pendente, o runtime atende às tarefas
enfileiradas e aos temporizadores vencidos. Uma tarefa pode aguardar o `JoinHandle`
de uma irmã imediatamente após criá-la com spawn. Fora de um runtime registrado,
aguardar um future avulso continua fazendo poll dele após cessões cooperativas.

### Auxiliares globais {#global-helpers}

```verum
block_on(future) -> Output                 // laço de polling autônomo com noop_context(); não entra no AsyncRuntime
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

Executor single-threaded para futures `!Send`:

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` NÃO recebe future e retorna o
// número de tarefas que conduziu. Faça spawn de tudo primeiro, depois conduza.
// Não existe `run_until`.
let completed = exec.run_until_complete();
```

:::warning

**Limitação conhecida:** a sequência acima entra em pânico assim que há uma
tarefa para conduzir.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Cada chamada funciona isoladamente — `new()`, um `spawn_local` isolado e
`run_until_complete` em um executor vazio todos retornam. O pânico exige uma
tarefa criada com spawn que seja efetivamente conduzida, portanto uma sondagem
que parasse antes disso relataria a API como saudável. `block_on` também falha,
de forma diferente: `method 'poll' not found on receiver of runtime kind Int`.

**Conduzindo um future com `spawn` e `.await`:**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` retorna um handle e aguardar o handle com await conduz a tarefa até a
conclusão — aguardar com await funciona a partir de uma `fn main` síncrona.
Esse é o ponto de entrada suportado para conduzir tarefas assíncronas.

:::

---

## Configuração de spawn {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` submete um future ao runtime ativo e
retorna um `JoinHandle` para sua saída. Tanto o future quanto sua saída devem
implementar `Send`. O escalonamento usa os padrões do runtime ativo. As
configurações de prioridade, isolamento, recuperação, reinicialização, timeout e
nome não têm efeito de escalonamento por meio desta função.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Retentativa e circuit breaker {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` chama uma operação síncrona
que retorna `Result<T, Text>`. Após cada falha, aguarda o atraso base
multiplicado pelo número de tentativas falhas. Retorna o primeiro resultado
bem-sucedido ou o último erro. Um orçamento vazio de tentativas retorna um erro
imediatamente.

`execute_with_retry_config(f, config)` aplica backoff exponencial.
`RetryConfig.new` recebe o número total de tentativas, o atraso inicial em
milissegundos, o atraso máximo em milissegundos e o fator inteiro de crescimento.
O máximo se aplica a todo atraso, incluindo o primeiro. O padrão permite três
tentativas, com atraso inicial de 100 ms, fator dois e teto de 5 s.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Circuit breaker {#circuit-breaker}

`CircuitBreakerConfig.new` aceita o número de falhas consecutivas que abre o
circuito, o tempo de espera (cooldown) em milissegundos e o número máximo de
chamadas de teste durante a recuperação. Todos os três valores devem ser não
negativos. Um limiar de falhas zero abre o circuito na primeira falha. Um limite
de testes zero impede que um circuito aberto admita chamadas de recuperação.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

Após o tempo de espera, cada verificação bem-sucedida de `is_call_allowed()`
reserva um teste. Verificações seguintes retornam `false` assim que o limite de
testes é atingido. Um teste bem-sucedido fecha o circuito. Um teste falho inicia
outro tempo de espera. Um sucesso relatado enquanto o circuito já está aberto o
mantém aberto.

---

## Auxiliares paralelos {#parallel-helpers}

Os auxiliares consomem uma lista na ordem de entrada. `parallel_map` retorna um
valor por entrada, `parallel_filter_map` mantém cada payload `Some` e
`parallel_for_each` chama seu visitante uma vez por elemento. Um mapeador pode
retornar um valor de propriedade própria ou uma referência a um argumento externo
que viva por tempo suficiente. O interpretador suporta um visitante que captura
um `Shared<AtomicInt>` por valor. Ele rejeita um visitante que sofre mutação em
uma variável de pilha capturada.

`parallel_reduce` realiza uma dobra à esquerda (left fold) e retorna `Maybe.None`
para uma lista vazia. Esses quatro auxiliares processam sua entrada
sequencialmente para qualquer contagem de workers, incluindo zero.

`parallel_scan_exclusive` (importado de `core.async.parallel`) recebe uma operação associativa e um valor inicial.
Sua primeira saída é o valor inicial e cada saída subsequente inclui as entradas
anteriores. Uma lista vazia produz uma lista vazia. Um comprimento não vazio
deve ser uma potência de dois. Outros comprimentos entram em pânico.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## Intrínsecas de baixo nível (`intrinsics.vr`) {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // reexportado de core.intrinsics.runtime.async_ops
```

`ExecutorHandle.current()` lê o slot `0` do contexto local da thread (`SLOT_RUNTIME = 0`)
via `core.sys.common.ctx_get(0_u8)`, retornando `Maybe.Some(ExecutorHandle { handle: ptr as Int })`
quando um `AsyncRuntime` está ativo na thread e `Maybe.None` caso contrário.
`ExecutorHandle.in_async_context()` retorna `ExecutorHandle.current().is_some()`.

`future_poll_sync` faz poll de um `Future` uma vez. Retorna `Maybe.Some(output)`
ao concluir e `Maybe.None` enquanto pendente. O future recebe o waker do
`Context` do chamador. Para um laço de poll manual, mantenha o waker vivo e crie
um contexto a partir dele para cada poll. Uma saída emprestada segue o tempo de
vida de sua origem. `yield_now()` retorna um future `IntrinsicsYieldNow` que
chama `cx.waker().wake_by_ref()` e retorna `Poll.Pending` em seu primeiro poll e,
em seguida, `Poll.Ready(())` no próximo poll.

---

## `Waker` e `Context` {#waker-and-context}

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| Operação | Assinatura / Comportamento |
|---|---|
| `noop_waker()` | `-> Waker` — cria um waker no-op |
| `noop_context()` | `-> Context` — cria um contexto de poll respaldado por um waker no-op |
| `Context.from_waker(waker: &Waker)` | `-> Context` — envolve um waker emprestado para polling |
| `cx.waker()` | `-> &Waker` — empresta o waker de `Context` |
| `waker.wake()` | consome o waker e enfileira a tarefa |
| `waker.wake_by_ref()` | enfileira a tarefa sem consumir o waker |
| `waker.will_wake(&other)` | `-> Bool` — informa se dois wakers têm como alvo a mesma tarefa |
| `waker.clone()` | `-> Waker` — clona o handle de notificação |

Um clone possui seu handle de notificação e pode sobreviver ao waker original ou
ao contexto de poll. Adaptadores que implementam callbacks brutos constroem um
waker com `unsafe { Waker.from_raw(raw) }`. O chamador transfere um handle vivo e
garante que cada clone retenha dados e callbacks válidos. `wake_by_ref` preserva
o handle. Tanto `wake` quanto `drop` o consomem.

---

## Herança de contexto através de `.await` e `spawn` {#context-inheritance-across-await-and-spawn}

- `.await` preserva a pilha de contextos atual literalmente.
- `spawn` faz um snapshot da pilha de contextos do pai no momento do spawn.
- `nursery { spawn ... }` — tarefas herdam os contextos do nursery.
- Canais **não** propagam contextos (são dutos puros de dados).

Veja **[Linguagem → sistema de contextos](/pt-br/docs/language/context-system)** para as regras.

---

## `semaphore` — limitador cooperativo de tarefas {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

Use `try_acquire()` para tentar a aquisição sem esperar. Transfira a permissão
para a operação que possui a vaga, ou chame `permit.release()` para devolvê-la
antecipadamente. `add_permits(n)` aumenta a capacidade disponível. Fechar o
semáforo rejeita novas aquisições e desperta os aguardantes pendentes.

Implantações típicas:

  - fan-out de saída limitado (N requisições HTTP concorrentes)
  - retirada em pool de conexões de banco de dados
  - limitação de taxa para tarefas assíncronas limitadas por CPU (N inferências paralelas)
  - contrapressão produtor/consumidor sem um canal

## `backoff` — políticas de atraso para retentativas {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

Quatro estratégias padrão da indústria:

| Estratégia | Fórmula | Notas |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | determinístico |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | padrão da AWS |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | whitepaper da AWS; melhor para grandes frotas |
| `FibonacciFullJitter` | `base × F(n+1)` com jitter | rampa mais suave |

Aritmética inteira protegida contra overflow sobre microssegundos. Assim que
`base × 2^attempt` causaria overflow em UInt64, o valor bruto satura em
`cap_us` — valores patológicos de `max_attempts` estabilizam no teto configurado
em vez de sofrer wrap-around.

---

## Protocolos de E/S assíncrona (`core.async.io_protocols`) {#async-i-o-protocols-core-async-ioprotocols}

Protocolos de E/S assíncrona baseados em poll e adaptadores de future de uso
único com posse própria (reexportando `IoResult`, `IoErrorKind` e `StreamError`
de `core.io.protocols`):

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| Adaptador / Fábrica | Assinatura | Comportamento |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`; faz poll de `reader.poll_read(cx, &mut self.buf)`. |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`; executa em laço através de escritas parciais até todos os bytes serem escritos, relatando `WriteZero` em uma escrita zero para entrada não vazia e `InvalidData` para uma contagem de bytes fora do intervalo. |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`; faz poll de `writer.poll_flush(cx)`. |

Veja [`core.io`](/pt-br/docs/stdlib/io) para os protocolos síncronos
`Read`/`Write`/`Seek`/`BufRead` e wrappers concretos de arquivo e stream.

---

## Barreira de pânico assíncrona (`core.async.panic_fence`) {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>` envolve um `Future` explícito de modo que pânicos disparados
durante `F.poll` sejam capturados e convertidos em
`Result.Err(IntrinsicPanicInfo)` em vez de desenrolar a tarefa do executor
silenciosamente:

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **Repetível enquanto pendente:** `Poll.Pending` reinicia a flag de conclusão para que polls subsequentes conduzam o future interno normalmente.
- **Conclusão de disparo único:** tanto `Poll.Ready(Result.Ok(value))` quanto um pânico capturado (`Poll.Ready(Result.Err(info))`) concluem a barreira; fazer poll novamente entra em pânico com `"PanicFence polled after completion"`.
- **Posse no local:** a barreira mantém `inner` vivo até que ela própria seja descartada, permitindo que um valor pronto tome emprestado de `inner` ou do contexto do chamador.
- **Fronteira explícita de `Future`:** passe um valor `Future` explícito; chamadas comuns eager de `async fn` executam no momento da invocação e precisam de uma fronteira no local da chamada. Reserve `panic_safe` para fronteiras por requisição ou por conexão, em vez de encapsular toda a infraestrutura do executor.

---

## Diagnósticos de runtime (`core.async.diagnostics`) {#runtime-diagnostics-core-async-diagnostics}

Instantâneos somente leitura de introspecção do estado de tarefas assíncronas,
sem superfície de mutação e sem escapes de continuação (companheiro de
`core.mem.diagnostics` e `core.diagnostics`):

### `TaskLifecycleState` {#tasklifecyclestate}

Implementa `Display` (em minúsculas `"pending"`..`"failed"`), `Debug`, `PartialEq` e `Eq`:

| Variante | Terminal? | Significado |
|---|---|---|
| `Pending` | Não | Criada com spawn, mas ainda não recebeu poll. |
| `Running` | Não | Em execução no momento em um executor. |
| `Parked` | Não | Retornou `Poll.Pending`; aguardando em um `Waker`. |
| `Completed` | Sim | Concluída normalmente com um valor. |
| `Cancelled` | Sim | Cancelada explicitamente antes de produzir um valor. |
| `Failed` | Sim | Entrou em pânico durante a execução (mensagem em `last_error`). |

### `TaskInfo` {#taskinfo}

Implementa `Display` (resumo de log em uma linha) e `Debug` (dump post-mortem multilinha):

| Membro | Assinatura / Tipo | Descrição |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | Constrói um instantâneo de tarefa. |
| `id` | `fn id(&self) -> &TaskId` | Identificador estável da tarefa. |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `true` para `Completed`, `Cancelled` ou `Failed`. |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | Bloco de contexto de pânico indentado com dois espaços incluindo `id`, `state`, `name`, `poll_count` e `last_error` opcional. |

---

## Veja também {#see-also}

- **[sync](/pt-br/docs/stdlib/sync)** — atômicos, mutexes e condvars usados por código assíncrono.
- **[runtime](/pt-br/docs/stdlib/runtime)** — `ExecutionEnv`, supervisão.
- **[time](/pt-br/docs/stdlib/time)** — `Duration`, `Instant`, intrínsecas de tempo.
- **[Linguagem → assincronismo e concorrência](/pt-br/docs/language/async-concurrency)** — sintaxe de superfície (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Arquitetura → níveis de runtime](/pt-br/docs/architecture/runtime-tiers)** — detalhes internos do executor.
