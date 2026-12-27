---
sidebar_position: 15
title: Assincronia e Concorrência
description: "Documentação do Verum: Assincronia e Concorrência."
locale: "pt-br"
canonicalId: "language/async-concurrency"
canonicalSha256: "b899641aafa9e83f"
slug: "/pt-br/docs/language/async-concurrency"
---

# Assincronia e Concorrência {#async-and-concurrency}

Verum oferece sintaxe `async` / `.await`, futuros explícitos, tarefas iniciadas por `spawn` e concorrência estruturada. Para compor esses recursos corretamente, distinga uma operação que já foi executada de um valor que ainda precisa ser sondado (*polled*).

## Funções `async` {#async-functions}

```verum
async fn answer() -> Int { 7 }
```

Chamar uma `async fn` executa seu corpo de forma imediata (*eager*) e retorna seu resultado declarado. Esse é o modelo de chamada da linguagem no interpretador e na redução (*lowering*) nativa. O marcador `async` não envolve esse resultado em um futuro, e adicionar `.await` a uma chamada direta não adia o trabalho já realizado.

Um bloco `async { … }` segue a mesma regra imediata: ele é executado de imediato e tem o tipo do resultado de seu corpo. Ele permite `.await` dentro do bloco sem tornar a função envolvente um contexto assíncrono. Referências retornadas pelo bloco mantêm suas restrições comuns de empréstimo e tempo de vida; `async` não estende o tempo de vida de um valor local. Use `spawn { … }` quando o trabalho precisar pertencer a uma tarefa separada.

Futuros explícitos e tarefas criadas com `spawn` têm mecanismos de conclusão separados. Seu escalonamento, cancelamento e limitações entre níveis são descritos abaixo; a lei de chamada imediata não estabelece que esses mecanismos estejam completos.

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // A chamada imediata fornece Int diretamente.
    print(takes_int(answer()));
}
```

Isso importa ao passar trabalho para um timeout, limite de cancelamento ou manipulador de pânico: os argumentos são avaliados antes de a função receptora ser executada. Um envoltório (*wrapper*) que recebe um `Result` já computado não consegue interromper nem capturar o trabalho que o produziu. Use a forma de operação adiada da API (uma *closure* ou um futuro explícito) quando o limite precisar envolver a própria operação. Adiar a chamada é apenas o primeiro requisito para um timeout: uma *closure* bloqueante ainda pode ocupar sua thread até retornar. A operação e a API de timeout devem suportar sondagem cooperativa ou outro mecanismo explícito de interrupção.

## `.await` {#await}

Há três casos distintos:

| Expressão aguardada | O que conduz a conclusão |
|---|---|
| Um valor explícito que implementa `Future` | Seu método `poll` retorna `Poll.Pending` ou `Poll.Ready(value)`; `.await` produz o `Output` declarado. |
| Um manipulador inferido da palavra-chave `spawn` | Conclusão da tarefa criada, produzindo o resultado de seu corpo. |
| Uma chamada direta a `async fn` | Seu resultado computado de forma imediata; a chamada em si não cria um futuro. |

O protocolo explícito é declarado em `core.async.future`. Seu `Output` é um tipo associado, de modo que um futuro pode produzir um escalar, um registro ou `Result<T, E>`. `Poll.Ready(Result.Err(error))` significa que o futuro foi concluído com um erro; isso é distinto de `Poll.Pending`.

Futuros arquivados com posse (*owned*) cujo `Output` se expande por meio de aliases de tipo genéricos ou renomeados — como `WriteFuture<TcpStream>` produzindo `IoResult<Int>` — resolvem seu layout de saída com posse diretamente em `.await`, enquanto futuros que carregam referências emprestadas através de limites de suspensão ou retorno são rejeitados pela verificação de empréstimo (`E312`).

**Limitação conhecida:** saídas de futuros genéricos aninhados arbitrários e combinações personalizadas de tipos associados fora de envoltórios com posse verificados exigem verificação no modo de execução que sua aplicação utiliza.

## `spawn` {#spawn}

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn` produz um manipulador de tarefa (*task handle*). Use um bloco quando a própria operação precisar ser executada dentro da tarefa filha:

```verum
let handle = spawn { fetch(url).await };
```

A conclusão do manipulador e `Future.poll` explícito são mecanismos separados da redução imediata de uma chamada direta a `async fn`.

A biblioteca `core.async.task.JoinHandle<T>` declara um `Future.Output` igual a `Result<T, JoinError>`. A representação de tarefa da palavra-chave e esse registro de biblioteca não compartilham um mesmo caminho de conclusão verificado: um manipulador inferido da palavra-chave pode produzir `T` diretamente. Uma anotação de tipo de biblioteca não estabelece suporte a cancelamento nem insere uma camada de erro de junção (*join-error*). Veja
[limites de resultado de tarefas](/pt-br/docs/cookbook/async-basics#task-results-and-join-errors)
para essa distinção, especialmente quando `T` já é um `Result`.

**Limitação conhecida:** aguardar o mesmo manipulador duas vezes
é atualmente aceito. Não confie no verificador para impor uma disciplina de manipulador de consumidor único. Consuma manipuladores por valor ao coletar resultados de tarefas.

### Encaminhamento de contextos {#context-forwarding}

Por padrão, uma tarefa criada com `spawn` **herda a pilha de contextos do pai** — a tarefa enxerga os mesmos contextos `Database`, `Logger`, `Http` e outros que o pai possuía ao chamar `spawn`.

O encaminhamento explícito nomeia quais contextos passam para a tarefa filha; o restante é descartado:

```verum
spawn using [Database, Logger] async { ... }
// ─ a filha só enxerga Database e Logger, sem Http / sem Clock / ...
```

Isso é tanto um recurso de segurança (evita vazamento de capacidades entre limites de tarefas) quanto uma ferramenta de auditoria (cada `spawn` lista exatamente o que a filha pode usar).

## `select` {#select}

`select` sonda valores explícitos de `Future` ou manipuladores produzidos pela palavra-chave `spawn`. Um ramo pronto fornece seu resultado ao corpo do ramo. Um ramo pendente não impede que outros ramos sejam sondados.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

Este exemplo imprime `7`: o primeiro ramo está pendente quando o segundo fica pronto. Cada operando deve usar `.await`. Um resultado imediato direto de `async fn` não pode participar, a menos que o valor retornado implemente ele mesmo `Future`.

Guardas são executadas uma vez, na ordem do código-fonte, ao entrar na seleção. Uma guarda falsa impede a construção do futuro daquele ramo. Um resultado concluído que não corresponde ao seu padrão desabilita o ramo permanentemente para essa seleção; ele não é sondado novamente. Um ramo `else` é executado após uma varredura se nenhum ramo habilitado produzir um resultado pronto correspondente. Sem `else`, esgotar todos os ramos elegíveis gera um erro.

Com `biased`, cada varredura começa no primeiro ramo. Caso contrário, a seleção escolhe um ramo inicial aleatório e visita os ramos ciclicamente. A ordem aleatória não fornece uma garantia determinística de justiça ou latência.

Futuros nomeados e futuros alcançados por meio de campos ou referências são emprestados: mutações feitas por `poll`, incluindo a substituição do receptor, permanecem visíveis ao seu dono. Futuros temporários pertencem à seleção. Sua limpeza é executada antes do corpo selecionado, e um resultado pronto descartado é limpo usando seu tipo de saída declarado. Metadados de posse sem suporte são recusados; grafos de declaração recursivos com posse não são suportados por esse caminho de limpeza.

**Limite de execução:** o driver cede o controle cooperativamente entre varreduras pendentes. Ele não estaciona (*park*) em notificações de prontidão. Um método `poll` bloqueante bloqueia o driver, e uma seleção permanentemente pendente continua sondando. Redução completa de máquina de estados assíncrona e integração com reator são necessárias para execução assíncrona escalável em geral.

## `nursery` — concorrência estruturada {#nursery-structured-concurrency}

Uma *nursery* define o escopo das tarefas iniciadas em seu corpo. No interpretador, cada saída aguarda as tarefas filhas antes de liberar os valores locais do corpo. Isso inclui um `return` antecipado, uma saída de laço e uma exceção. Um `spawn` comum dentro de uma filha também pertence ao escopo. Uma *nursery* aninhada rastreia suas próprias filhas e herda o prazo anterior.

O parâmetro de `recover` tem tipo `core.async.nursery.NurseryError`. Este exemplo retorna `37`. A filha fornece a mensagem inspecionada pelo pai.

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

### Opções {#options}

| Opção | Tipo de origem ou valores aceitos | Comportamento do interpretador |
|---|---|---|
| `timeout` | `Duration` ou milissegundos inteiros | Um inteiro define um prazo monotônico em milissegundos. A expiração interrompe filhas pendentes em pontos de suspensão cooperativos e relata `NurseryError.Timeout` após o encerramento delas. |
| `max_tasks` | `Int` | Registra o limite configurado. O escalonador do interpretador pode iniciar mais tarefas. |
| `on_error` | `cancel_all`, `wait_all`, `fail_fast` | Registra a política. Ao final do corpo, o interpretador aguarda as filhas, incluindo as irmãs restantes após uma falha. O padrão é `cancel_all`. |

### Conclusão e recuperação {#completion-and-recovery}

Uma *nursery* bem-sucedida retorna o valor de seu corpo. Em caso de falha de uma filha, o pai recebe um `NurseryError`. Um bloco `recover` pode retornar um valor substituto do mesmo tipo que o corpo. Uma *nursery* sem bloco `recover` propaga a falha. Um `throw 37` no código-fonte escapando de uma filha aparece como `NurseryError.Panic` com a mensagem `unhandled exception: 37`.

O timeout registra quantas filhas diretas estavam pendentes e quantas haviam terminado com sucesso quando o escalonador observou a expiração. Uma tarefa que bloqueia sua thread, ou captura a interrupção, pode estender a espera. A exceção original do corpo sobrevive à limpeza. A sintaxe `on_cancel` requer suporte externo de cancelamento do escalonador que não está disponível no interpretador.

## Geradores: `fn*` e `async fn*` {#generators-fn-and-async-fn}

Verum possui geradores como recursos de primeira classe da linguagem, ortogonais à assincronia. Um **gerador síncrono** `fn*` produz um iterador; um **gerador assíncrono** `async fn*` produz um iterador assíncrono.

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### Consumo {#consumption}

```verum
// Gerador síncrono → laço for comum:
for i in range(10) { print(i); }

// Gerador assíncrono → `for await`:
for await page in fetch_pages(&base) {
    process(&page);
}
```

### Gramática {#grammar}

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield` só é válido dentro de um corpo `fn*` ou `async fn*`.
- Geradores não podem usar `return expr` (apenas `return` sem expressão para parar).
- Todas as expressões `yield` devem produzir tipos compatíveis.

### Geradores vs. `cofix` {#generators-vs-cofix}

Geradores são a forma produtora *imperativa*; `cofix` é a forma produtora *observacional*. Veja
[copadrões](/pt-br/docs/language/copatterns) para saber quando cada uma é a melhor escolha.

## Cancelamento {#cancellation}

O cancelamento é cooperativo. Uma tarefa é marcada como cancelada; o próximo `.await` (ou ponto de verificação de cancelamento) observa a sinalização e a propaga. O contrato de concorrência estruturada inclui limpeza e manipuladores `on_cancel`. A limpeza nativa de recursos tem a limitação descrita em
[Mutex / RwLock](#mutex-rwlock); a sintaxe de cancelamento por si só não estabelece que um guarda foi liberado.

## `join` / `try_join` {#join-tryjoin}

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`, `join3`, `join4`, `join5` e `join_all` aguardam todos os futuros; `try_join`, `try_join3` e `try_join_all` falham rapidamente (*fail fast*) no primeiro `Err`.

## Canais {#channels}

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

Espécies de canais, pelo construtor que os cria:
- `bounded<T>(n)` / `channel<T>()` — MPSC: muitos produtores, UM consumidor.
  O par é `(Sender<T>, Receiver<T>)`; `Sender` é clonável, `Receiver` deliberadamente não é.
- `broadcast_channel<T>(n)` — muitos produtores, muitos consumidores (todo receptor enxerga toda mensagem). O par é `(BroadcastSender<T>, BroadcastReceiver<T>)`, e `tx.subscribe()` distribui receptores adicionais.
- `oneshot<T>()` — envio único, recepção única: `(OneshotSender<T>, OneshotReceiver<T>)`. A publicação, o descarte do remetente, a sondagem do receptor e o descarte do receptor sincronizam-se sob uma única trava de estado para que um valor enviado seja consumido no máximo uma vez sem `RecvError` espúrio; descartar qualquer extremidade limpa *wakers* pendentes e valores não consumidos prontamente, e todos os callbacks de *waker* e descartes executam fora da guarda do mutex.

`Channel<T>` em si é o anel limitado simples subjacente — construa-o com `Channel.new(capacity)` quando quiser um único objeto em vez de um par remetente/receptor.

Canais são seguros para `Send` quando `T: Send`.

## Send / Sync {#send-sync}

- `Send` — valores desse tipo podem ser movidos entre threads.
- `Sync` — `&T` pode ser compartilhado entre threads (equivalente a `&T: Send`).

Ambos são derivados automaticamente. Use `!Send` / `!Sync` para optar explicitamente por não implementá-los.

## Operações atômicas {#atomics}

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic` expõe os tipos atômicos padrão com ordenação de memória explícita (`Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst`).

## Mutex / RwLock {#mutex-rwlock}

`core.sync.mutex.Mutex.lock()` é uma operação **síncrona e bloqueante**. Ela retorna `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`; ela não se torna assíncrona ao escrever `.await` após a chamada. Evite bloquear uma thread de executor cooperativo enquanto aguarda uma trava disputada.

Um guarda concede acesso ao seu valor protegido por meio de `Deref`. Acesso e tempo de vida de recurso são contratos separados: uma leitura bem-sucedida por meio de um guarda não demonstra que descartá-lo destrava o mutex.

**Limitação conhecida:** o tempo de vida do guarda está incompleto em ambos os backends. O interpretador pode relatar um mutex destravado enquanto seu guarda permanece em escopo. A limpeza nativa pode deixar uma trava retida após a saída do escopo. Verifique a posse durante o uso do guarda bem como na liberação; RAII nativo geral e limpeza de cancelamento não estão estabelecidos. Veja
[referências e tempo de vida de recursos](/pt-br/docs/language/references#resource-lifetime).

## Executor por roubo de trabalho {#work-stealing-executor}

O runtime contém um escalonador por roubo de trabalho (*work-stealing*) e drivers de E/S de plataforma. Esses componentes não tornam suspendível um corpo de função imediato. Para que uma operação participe da sondagem cooperativa, sua API deve realmente retornar um futuro e relatar prontidão por meio desse futuro.

O interpretador e o backend nativo precisam de validação separada para a API escolhida. Veja [modos de execução](/pt-br/docs/architecture/runtime-tiers#axis-1-execution-mode).

## Configurações de runtime {#runtime-configurations}

A configuração do escalonador usa a seção `[runtime]`:

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # contagem automática de threads trabalhadoras
```

O modo de execução é selecionado separadamente por meio de `[codegen].tier` ou das flags de CLI. Os perfis de runtime propostos são descritos em
[perfis de runtime](/pt-br/docs/architecture/runtime-tiers#axis-3-runtime-profiles);
`[runtime] kind = "full"` não é um seletor de perfil suportado.

## Padrões práticos {#worked-patterns}

### Fan-out / fan-in com concorrência limitada {#fan-out-fan-in-with-bounded-concurrency}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

Veja **[Cookbook → nursery](/pt-br/docs/cookbook/nursery)** para mais detalhes.

### Produtor / consumidor com contrapressão {#producer-consumer-with-backpressure}

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // suspende se estiver cheio
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

Pipeline completo no **[tutorial de pipeline assíncrono](/pt-br/docs/tutorials/async-pipeline)**.

### Corrida com timeout {#racing-with-timeout}

Inicie o timeout em torno de uma operação adiada. Se `fetch(url)` for uma `async fn` imediata, passar `fetch(url)` para um auxiliar de timeout avalia a busca antes que esse auxiliar comece. Passar uma *closure* ou um futuro explícito só é útil quando a API desse auxiliar aceita e conduz tal argumento. Uma *closure* que bloqueia sem ceder o controle não se torna interrompível apenas por ser passada como callback.

Para uma operação em múltiplas etapas, decida se o prazo cobre toda a operação ou cada tentativa individual. Reiniciar um timeout após cada byte recebido, por exemplo, permite que um par lento estenda o tempo total da requisição indefinidamente.

Veja [Cookbook → resiliência](/pt-br/docs/cookbook/resilience) para o vocabulário de composição e verifique o contrato de avaliação de cada API.

## Veja também {#see-also}

- **[Stdlib → async](/pt-br/docs/stdlib/async)** — futuros, executores, temporizadores.
- **[Stdlib → sync](/pt-br/docs/stdlib/sync)** — operações atômicas, travas, barreiras.
- **[Sistema de contextos](/pt-br/docs/language/context-system)** — propagação.
- **[Níveis de runtime](/pt-br/docs/architecture/runtime-tiers)** — como funciona.
- **[Arquitetura → ambiente de execução (θ+)](/pt-br/docs/architecture/execution-environment)**
  — estrutura de contexto por tarefa.
- **[Cookbook → async basics](/pt-br/docs/cookbook/async-basics)**
- **[Cookbook → channels](/pt-br/docs/cookbook/channels)**
- **[Cookbook → generators](/pt-br/docs/cookbook/generators)**
- **[Cookbook → nursery](/pt-br/docs/cookbook/nursery)**
- **[Cookbook → scheduler](/pt-br/docs/cookbook/scheduler)**
- **[Tutorial de pipeline assíncrono](/pt-br/docs/tutorials/async-pipeline)**
