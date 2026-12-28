---
title: Concorrência estruturada com nursery
description: Agrupe tarefas filhas, sincronize-as ao final de um bloco e recupere uma falha tipada.
locale: "pt-br"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/pt-br/docs/cookbook/nursery"
---

# Concorrência estruturada com `nursery` {#structured-concurrency-with-nursery}

Uma **nursery** agrupa tarefas filhas. O interpretador faz a junção
(*join*) delas em toda saída do corpo, enquanto os valores locais ainda
estão vivos. Uma filha pode relatar uma falha tipada ao bloco `recover`
ao redor.

Gramática de `nursery` em Verum:

```ebnf
nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_handlers = nursery_cancel , [ nursery_recover ] | nursery_recover ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

## Recuperar uma falha filha {#recover-a-child-failure}

O worker e o chamador compartilham a declaração `NurseryError`. O chamador
verifica a mensagem real e retorna `37`.

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

## Opções de escalonamento {#scheduling-options}

Um tempo limite inteiro define o orçamento em milissegundos. O
interpretador verifica o prazo monotônico quando uma tarefa filha cede ou
aguarda trabalho. Se o tempo expirar, a nursery interrompe o trabalho
pendente e aguarda que ele seja encerrado. Uma tarefa filha que trata a
interrupção ou bloqueia sua thread pode estender essa espera. O
interpretador registra `max_tasks` e `on_error`. O comportamento de
escalonamento deles é descrito na referência da linguagem.
[Opções de nursery](/pt-br/docs/language/async-concurrency#options)

## Paralelismo limitado {#bounded-parallelism}

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

async fn process_bounded<T, U, F>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> F,
) -> Result<List<U>, Error>
where
    F: Future<Output = Result<U, Error>> + Send,
{
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out = Shared.new(Mutex.new(List.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.get().acquire().await.unwrap();
                let r = f(item).await?;
                out.get().lock().unwrap().push(r);
                Result.Ok(())
            };
        }
    }

    let mut guard = out.get().lock().unwrap();
    let len = guard.len();
    Result.Ok(guard.drain(0, len).collect())
}

// Uso:
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore` (`core.async.semaphore`) fornece o limite de concorrência
não bloqueante; `Mutex.lock()` (`core.sync.mutex`) é síncrono e é adquirido
apenas após a conclusão de `.await`. Na saída normal, a nursery sincroniza
todas as tarefas filhas.

## Fire-and-forget com supervisão {#fire-and-forget-with-supervision}

Para tarefas em segundo plano de longa duração que precisam de semântica de
reinicialização — use `Supervisor` em vez de `nursery`:

`Supervisor` é um **protocolo** sem implementador na árvore;
`SupervisorHandle` é a implementação concreta. A função de início de uma
filha é um argumento para `supervise`, não um campo de sua especificação —
`ChildSpec` carrega apenas política: `name`, `restart`,
`shutdown_timeout_ms`, `max_restarts`, `restart_window_secs`, `priority`.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.runtime.supervisor.{
    ChildSpec, SupervisorConfig, SupervisorError, SupervisorHandle,
};

type MetricsPublisher is {};
implement Send for MetricsPublisher {}
implement Future for MetricsPublisher {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

type CacheSweeper is {};
implement Send for CacheSweeper {}
implement Future for CacheSweeper {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

async fn main() -> Result<(), SupervisorError> {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || MetricsPublisher {},
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // 5 reinicializações em 60s
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

Supervisores estendem a semântica de nursery com políticas de
reinicialização — consulte [`stdlib/runtime`](/pt-br/docs/stdlib/runtime).

## Tratadores {#handlers}

Use `recover |error| { ... }` para tratar a falha de uma tarefa filha. O
corpo e sua expressão de recuperação devem produzir o mesmo tipo. Um
`NurseryError` lançado preserva sua variante e carga útil. A função
envolvente recebe a falha quando a nursery não possui um tratador de
recuperação.

Um retorno antecipado aguarda as tarefas filhas antes de liberar os valores
locais. O cancelamento externo via `on_cancel` requer suporte do
escalonador.

## Armadilhas {#pitfalls}

### Não acesse fora da nursery recursos que ela gerencia {#don-t-reach-outside-the-nursery-for-resources-it-manages}

Uma nursery pode cancelar uma tarefa no meio do caminho; acessar variáveis
"de fora" pode vazar estado construído pela metade:

```verum
// Errado: `result` pode conter estado parcial inconsistente em caso de cancelamento
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (rejeitado sintaticamente: `result` é compartilhado mutavelmente sem Mutex)

// Certo: mantenha o resultado no escopo do corpo da nursery e trave apenas após `.await`
let result = nursery {
    let m = Shared.new(Mutex.new(List.new()));
    for x in items {
        let m = m.clone();
        spawn async move {
            let v = transform(x).await;
            m.get().lock().unwrap().push(v);
        };
    }
    m
};
```

### Use um `Supervisor` para reinicialização {#use-a-supervisor-for-restart}

Tarefas de `nursery` não são reiniciadas em caso de falha. Para serviços de
longa duração que precisam de "se o worker cair, inicie um novo", use
`SupervisorHandle`.

### Um `spawn` sem `nursery` ainda é válido {#a-spawn-without-a-nursery-is-still-legal}

Um `spawn` isolado sem nursery envolvente retorna um `JoinHandle` que o
chamador deve aguardar com `await`. Isso é correto para junções ad-hoc de
duas tarefas (`let h = spawn work(); ...; h.await;`), mas impossibilita
garantir que a tarefa não sobreviverá ao seu chamador.

### Aninhando nurseries {#nesting-nurseries}

Uma nursery interna sincroniza suas próprias tarefas filhas. Quando uma
filha cria sua própria nursery, o escopo externo aguarda essa filha como
uma única tarefa.

## Veja também {#see-also}

- **[async → nursery](/pt-br/docs/stdlib/async)** — API completa.
- **[runtime → supervisão](/pt-br/docs/stdlib/runtime)** — `Supervisor`.
- **[language/async-concurrency](/pt-br/docs/language/async-concurrency)** —
  gramática e referência normativa.
- **[Resiliência](/pt-br/docs/cookbook/resilience)** — retentativas,
  circuit breakers e bulkheads construídos sobre nurseries.
- **[Canais](/pt-br/docs/cookbook/channels)** — para comunicação entre
  tarefas dentro de uma nursery.
- **[Tutorial de pipeline assíncrono](/pt-br/docs/tutorials/async-pipeline)** —
  exemplo com formato de produção.
