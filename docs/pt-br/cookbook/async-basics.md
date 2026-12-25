---
title: "Fundamentos de async / await"
description: "Chamadas assíncronas ansiosas, futures explícitos, tarefas lançadas e tratamento correto de conclusão."
locale: "pt-br"
canonicalId: "cookbook/async-basics"
canonicalSha256: "bf631415de345f69"
slug: "/pt-br/docs/cookbook/async-basics"
---

# Fundamentos de async / await {#async-await-basics}

A implementação atual possui caminhos de conclusão diferentes para chamadas
`async fn`, valores explícitos que implementam `Future` e tarefas criadas com
`spawn`. As limitações abaixo importam ao compô-los. Para a sintaxe, consulte
[Assincronismo e Concorrência](/pt-br/docs/language/async-concurrency).

## Uma `async fn` {#an-async-fn}

**Limitação da implementação atual:** chamar uma `async fn` executa seu
corpo de forma ansiosa (*eager*) e retorna seu resultado. O rebaixamento
(*lowering*) não cria um *future* suspenso que aguarda `.await` para iniciar.
O modificador `async` permite pontos de espera dentro da função; ele não
adia os efeitos colaterais da chamada.

Um bloco `spawn` coloca a operação em uma tarefa filha. Aguardar com `.await`
o manipulador da tarefa da palavra-chave recupera o resultado dessa tarefa:

```verum
async fn double(value: Int) -> Int {
    print("double ran");
    value * 2
}

fn main() {
    print("before call");
    let value: Int = double(21);
    print("after call");
    assert(value == 42);

    let handle = spawn { double(3).await };
    let completed = handle.await;
    assert(completed == 6);
    print("async-basics: ok");
}
```

Saída esperada:

```text
before call
double ran
after call
double ran
async-basics: ok
```

A primeira chamada a `double` executa antes de `after call` ser impresso. A segunda
executa dentro do bloco lançado. `.await` em uma chamada assíncrona direta é um
ponto de cessão (*yield point*) em torno de um valor computado ansiosamente;
`.await` no manipulador da palavra-chave aguarda pela filha. Consulte a
[semântica de chamadas assíncronas](/pt-br/docs/language/async-concurrency#async-functions)
e o [tratador de await da palavra-chave](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/async_nursery.rs).

## Conduzindo um future explícito {#driving-an-explicit-future}

Um *future* explícito implementa `core.async.future.Future`. Seu método `poll`
retorna `Poll.Pending` enquanto há trabalho restante e `Poll.Ready(output)`
quando conclui. `.await` produz o tipo associado `Output`; essa saída pode
ser ela mesma um `Result`.

Isso é diferente de atribuir o resultado de uma chamada assíncrona ansiosa a uma
variável. Adicionar uma anotação do protocolo `Future` não adia uma chamada
`async fn` ansiosa.

`block_on` (`core.async.executor.block_on`) é uma API de executor para um
*future* explícito. Não passe um resultado assíncrono já computado esperando
que o executor execute seus efeitos colaterais anteriores. Consulte as
[limitações do executor](/pt-br/docs/stdlib/async#localexecutor) antes de escolher
esse caminho; `block_on` e as APIs explícitas de executor não possuem a mesma
cobertura validada do exemplo com palavra-chave acima.

## Resultados de tarefas e erros de join {#task-results-and-join-errors}

A implementação atual expõe dois caminhos de conclusão diferentes:

| Valor aguardado | Valor de conclusão |
|---|---|
| Um manipulador inferido da palavra-chave `spawn` | O resultado `T` do corpo da tarefa no caminho atual da palavra-chave. Se o corpo retornar `Result<T, E>`, esse é o resultado que você recebe. |
| A `core.async.task.JoinHandle<T>` da biblioteca por meio de sua implementação declarada de `Future` | `Result<T, JoinError>`. Se `T` já for `Result<Value, WorkError>`, a conclusão tem duas camadas de `Result`. |

A função de biblioteca `core.async.task.spawn(future)` agenda o valor
`Future + Send` fornecido no `AsyncRuntime` ativo (`current_runtime()`)
e retorna `JoinHandle<F.Output>`. Chamar `core.async.task.spawn` fora de um
`AsyncRuntime` ativo entra em pânico explicitamente. Em contraste, o exemplo
executável acima usa a palavra-chave `spawn { ... }`, que executa no caminho
de tarefa da palavra-chave do compilador e produz `T` diretamente.

Para o contrato de `JoinHandle<T>` da biblioteca, `Result.Ok(Result.Ok(value))`
é sucesso da aplicação, `Result.Ok(Result.Err(error))` é recusa da aplicação,
e `Result.Err(JoinError.Cancelled)` ou `Result.Err(JoinError.Panicked)` é
uma falha de *join*. As duas variantes de `JoinError` não possuem carga útil.
Seu método de cancelamento é `cancel()`.

**Limitação conhecida:** a representação da tarefa da palavra-chave e o registro
`JoinHandle<T>` da biblioteca não são intercambiáveis. Anotações explícitas,
campos de registro e invólucros genéricos importados podem selecionar um caminho
de verificação ou de *await* diferente. Não adicione uma anotação de manipulador
da biblioteca a uma tarefa da palavra-chave para obter cancelamento ou uma camada
extra de erro. Em particular, não está estabelecido que uma falha de tarefa da
palavra-chave chegue como `JoinError` simplesmente porque essa variante está
declarada na biblioteca. A distinção é visível nas
[regras de await do verificador](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/expr.rs),
no [rebaixamento de await](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/expressions.rs)
e na [implementação de tarefa da biblioteca](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).

Manipuladores de palavra-chave podem ser coletados em uma lista inferida, como uma
inicializada com `let mut pending = List.new()`. Preserve o tipo inferido do
manipulador em vez de anotar a coleção com o registro não relacionado da biblioteca.

Ao coletar resultados de tarefas, consuma cada manipulador uma vez. Se sua operação
precisar finalizar todas as filhas antes de confirmar dados, retenha as falhas
enquanto faz *join* das filhas restantes e então decida se confirma. Retornar no
primeiro erro de aplicação não garante que as irmãs tenham terminado. Exemplos
apenas de sucesso não estabelecem limpeza em caso de pânico ou cancelamento;
valide esses caminhos no modo de execução em que você implanta.

## Timeouts e cancelamento {#timeouts-and-cancellation}

Os argumentos são avaliados antes de uma função recebê-los. Passar uma chamada
assíncrona ansiosa para `timeout`, `join` ou outro combinador de *futures* não
torna essa chamada preguiçosa (*lazy*). Use um *future* explícito ou a forma
de operação adiada documentada da API quando a fronteira precisar envolver a
operação. Mesmo uma chamada bloqueante adiada precisa de um mecanismo de
interrupção ou *polling* cooperativo para que um *timeout* interrompa seu trabalho.

Um `.await` não é uma verificação universal de cancelamento. O cancelamento e a
limpeza dependem da operação, do executor e do *backend*. Mantenha trabalho
bloqueante fora de uma seção crítica e evite segurar um *lock* enquanto aguarda
por E/S não relacionada. Consulte as
[APIs de cancelamento](/pt-br/docs/stdlib/async#cancellation) e as
[limitações de tempo de vida de guardas](/pt-br/docs/language/async-concurrency#mutex-rwlock).

## Resultados descartados {#discarded-results}

Descartar o resultado de uma chamada assíncrona ansiosa ainda executa seu corpo.
Descartar um *future* explícito não conduz sua implementação de `poll`, e descartar
um manipulador de tarefa não garante que sua filha tenha terminado. Trate o
resultado da aplicação e retenha o *future* ou manipulador de tarefa relevante até
que os requisitos de conclusão da sua operação sejam atendidos.

## Veja também {#see-also}

- [Assincronismo e Concorrência](/pt-br/docs/language/async-concurrency) — sintaxe e limites de execução.
- [`core.async`](/pt-br/docs/stdlib/async) — assinaturas de API e limitações de *backend*.
- [Nursery](/pt-br/docs/cookbook/nursery) — escopos de tarefas.
- [Canais](/pt-br/docs/cookbook/channels) — comunicação entre tarefas.
- [Geradores](/pt-br/docs/cookbook/generators) — `fn*` e `async fn*`.
