---
sidebar_position: 16
title: Tratamento de Erros
description: "Documentação do Verum: Tratamento de Erros."
locale: "pt-br"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/pt-br/docs/language/error-handling"
---

# Tratamento de Erros {#error-handling}

Verum possui uma defesa em cinco níveis para erros:

1. **Prevenir com tipos** — tipos de refinamento tornam classes inteiras de erros irrepresentáveis.
2. **Verificação estática** — SMT prova obrigações antes do tempo de execução.
3. **Tratamento explícito** — `Result<T, E>` e `Maybe<T>` são valores.
4. **Tolerância a falhas** — supervisão, reinicialização e circuit breakers.
5. **Contenção de pânico** — `panic` como último recurso, isolado.

## `Result<T, E>` {#result}

O tipo de erro canônico:

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### Propagando com `?` {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // em Err, retorna antecipadamente
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?` extrai `Result.Ok` ou `Maybe.Some`. Fora de um bloco `try` no
mesmo chamável, uma falha retorna antecipadamente da função ou closure
envolvente mais próxima. Seu tipo de retorno seleciona a conversão
`FromResidual`. Um campo de registro, argumento de função ou variável local
anotada pode fornecer um tipo esperado para uma expressão; isso não altera
essa fronteira de retorno.

Uma restrição de callback como `F: fn(Int) -> Result<Int, E>` fornece o
tipo de erro `E` da closure a partir da chamada selecionada. Um callback
aninhado propaga `?` por meio de seu próprio tipo de resultado.

Uma função genérica nomeada também pode fornecer a operação de recuperação.
Dado `value: Result<T, ParseError>`, passar `recover<X>(ParseError) -> Result<X, FrameError>`
para `value.or_else(recover)` seleciona `X = T` e produz `Result<T, FrameError>`.
Cada parâmetro de tipo da função nomeada deve ser determinado pela chamada.

Quando o operando e o tipo de retorno usam tipos de erro diferentes,
`Result<_, F>` propaga para `Result<_, E>` por meio de `E.from(error)`
com a restrição `E: From<F>`. Propagar `Maybe.None` para um `Result`
requer `E: Default` e retorna `Result.Err(E.default())`. Inversamente,
propagar um `Result.Err` para `Maybe` retorna `Maybe.None` e descarta
o erro. Use `ok_or` ou `ok_or_else` antes de `?` quando um valor ausente
precisar de um erro específico.

Consulte [a tabela de conversão da biblioteca padrão](/pt-br/docs/stdlib/base#controlflow-and-try)
para os contratos de `Try` e `FromResidual`.

### Coletando e particionando resultados {#collecting-and-partitioning-results}

`collect_results` retorna os valores bem-sucedidos em ordem e para assim
que encontra um erro. `partition_results` consome toda a entrada e mantém
a ordem original dentro de cada uma de suas duas listas de saída.

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

Fontes preguiçosas personalizadas implementam `core.base.iterator.ConsumingIterator`.
Declare seu `Item` como `Result<T, E>`. Cada chamada a
`into_next(self) -> Maybe<(Self.Item, Self)>` consome o cursor atual.
Retorne `Maybe.Some((item, next_cursor))` para um item e `Maybe.None` ao
final. Isso permite que um coletor retenha cada item enquanto avança ou
descarta o restante do cursor. Uma referência retornada deve ter um referente
que sobreviva ao cursor consumido. O método opcional `remaining_lower_bound`
fornece uma dica de capacidade e tem zero como padrão.

## `throws` {#throws}

Algumas funções declaram uma fronteira de erro tipada:

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // pode lançar ParseError
    resolve(text_addr)?                    // pode lançar DnsError
}
```

- `throws(E)` declara os tipos de erro que se pretende lançar. Um `throw`
  fora de `try/recover` com uma declaração `throws` ausente ou incompatível
  atualmente produz um aviso. Essa anotação não estabelece que toda falha
  seja tratada.
- `throw ErrorValue` constrói e propaga.
- Múltiplos tipos de erro são escritos como `throws(A | B | C)` — o compilador
  sintetiza o tipo soma.

## `try` / `recover` / `finally` {#try-recover-finally}

Tratamento estruturado de erros:

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` — bloco que pode lançar erros.
- `recover` — correspondência de padrões sobre o erro.
- `finally` — sempre executa (sucesso, falha ou retorno antecipado).

Uma variante no estilo de closure:

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

Cada manipulador de recuperação é dono de suas vinculações de padrão. Elas
ficam disponíveis na guarda e no corpo daquele manipulador, e ficam
indisponíveis em manipuladores irmãos ou após `recover`. Uma guarda deve ter
tipo `Bool`, seja o tipo da expressão envolvente inferido ou anotado. Um
manipulador pode sombrear uma vinculação externa sem substituí-la após a
saída do manipulador.

Quando uma exceção sai de um escopo, a limpeza retira os proprietários ativos
antes que o manipulador envolvente receba a exceção. Se um destrutor síncrono
`Drop.drop` levantar um `throw` explícito durante a saída normal do escopo —
seja um valor escalar ou um registro antes possuído, incluindo quedas de
`Heap<T>` e quedas de irmãos de tupla — o valor lançado é preservado através de
`try ... recover` tanto no código-fonte quanto em imagens VBC de transmissão,
distinto dos pacotes `PanicInfo` de tempo de execução levantados por `panic(...)`.
Variáveis locais nomeadas possuídas transferidas para `throw` e vinculações
possuídas capturadas por `recover` são descartadas de forma limpa uma única
vez. Se um método `Drop` levantar uma exceção enquanto uma exceção anterior
já estiver em desenrolamento, o tempo de execução relata a falha secundária
na saída de erro padrão, continua a limpeza e entrega a exceção original ao
`recover`.


### Chamáveis aninhados e recuperação {#nested-callables-and-recovery}

Dentro de um bloco `try`, `?` encaminha uma falha para o manipulador de
recuperação nesse chamável. Uma função aninhada ou closure tem seu próprio
escopo de recuperação: declarar uma closure dentro de um `try` externo não
faz com que o `recover` externo trate o `?` da própria closure. Sem um `try`
local, uma closure que retorna `Result` devolve seu erro ao seu chamador,
inclusive quando invocada após o `try` envolvente ter terminado.

Um `try` dentro da closure trata falhas localmente. O chamável envolvente
mantém seu próprio manipulador para expressões subsequentes. Se o chamador
aplicar `?` ao `Result` retornado pela closure dentro de seu próprio `try`,
essa propagação separada usa o manipulador de recuperação do chamador.

## Prevenindo erros com refinamentos {#preventing-errors-with-refinements}

Tipos de refinamento tornam categorias inteiras de erros inalcançáveis:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Não há caso `Err(DivByZero)` porque `b` não pode ser zero — é um erro de
tipo chamar `divide` com um `b` que possa ser zero.

## Supervisão {#supervision}

Para sistemas concorrentes de longa duração, `SupervisorHandle` (implementando o
protocolo `Supervisor` em `core.runtime.supervisor`) supervisiona e
reinicia tarefas filhas com falha de acordo com uma `SupervisionStrategy`:

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise` aceita uma fábrica de futures (`fn() -> F`) para que o supervisor
possa construir um novo future a cada reinicialização, pareada com um `ChildSpec`
configurado com uma `SupervisorRestartStrategy` (`Permanent`, `Transient` ou
`Temporary`). Chame `sup.shutdown().await` para encerrar o supervisor e todas
as tarefas filhas supervisionadas de forma limpa.

Estratégias de supervisão (`SupervisionStrategy`):
- `OneForOne` — reinicia apenas a tarefa filha que falhou, deixando as irmãs em execução.
- `OneForAll` — reinicia a tarefa filha que falhou e todas as suas irmãs.
- `RestForOne` — reinicia a tarefa filha que falhou e todas as tarefas filhas iniciadas após ela.

## Disjuntores (circuit breakers) {#circuit-breakers}

Para dependências downstream instáveis:

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// O disjuntor não envolve closures diretamente — verifique a prontidão antes da chamada.
// Ele informa se uma chamada é permitida e recebe o resultado de como a chamada se saiu.
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` é a mesma coisa com os valores acima.
Após `failure_threshold` falhas consecutivas, o disjuntor abre;
`is_call_allowed` responde `false` até que `reset_timeout_ms` tenha passado,
e então admite `half_open_max_calls` sondagens antes de fechar novamente.

Manter a decisão e o relato separados é deliberado: o disjuntor nunca
possui o future, portanto funciona da mesma maneira para uma chamada
assíncrona, uma chamada bloqueante ou um lote que você mesmo contabiliza.

## Retentativas {#retries}

Passe a política por referência mutável e forneça uma função que crie um
future por tentativa. O future retorna o valor ou erro daquela tentativa.

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` e `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` entra em pânico se `cond` for falso (ou é removido em
  compilações de lançamento com `@cfg(release)` + prova `@verify(static)`).
- `panic(msg)` desenrola a tarefa atual. Em um contexto supervisionado, o
  supervisor decide como responder. Fora de um supervisor, `panic` aborta o
  processo.

`unreachable()` e `todo()` são pânicos com semântica convencional.

## Não use panic para fluxo de controle {#don-t-use-panic-for-control-flow}

Pânicos servem para «isto nunca deveria acontecer». Use `Result` / `Maybe`
para «isto pode não ter sucesso».

## Erros e `Drop` {#errors-and-drop}

Trate `Drop.drop` como limpeza infalível no design de APIs. Embora um `throw`
explícito levantado durante uma queda síncrona normal se propague para um
manipulador `recover` envolvente (e uma falha secundária do destrutor durante
o desenrolamento seja relatada na saída de erro padrão mantendo a exceção
original como primária), uma limpeza que possa falhar legitimamente deve expor
um método falível `close()` retornando `Result` para que os chamadores tratem
os erros explicitamente.

## Exemplo prático — compondo as cinco camadas {#worked-example-composing-the-five-layers}

Um cliente resiliente para um serviço remoto instável toca cada camada na
ordem certa:

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // Retry é uma função LIVRE que recebe uma config, não um método em um
        // objeto `retry`: `execute_with_retry_config(f, config)` em
        // `core.async.spawn_with`. Ela retorna após `max_retries`, portanto
        // O ESGOTAMENTO É O `Err` — não há predicado `retry.exhausted()`
        // para consultar, e as retentativas acontecem internamente.
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

Camada por camada:

1. **Prevenir** — `events: NonEmpty<Event>` remove o caso extremo de lote
   vazio na fronteira da chamada.
2. **Verificar** — o orçamento de retentativas é carregado em `RetryConfig`,
   de modo que o compilador sabe que o ramo só é alcançável após o esgotamento
   do orçamento de retentativas.
3. **Tratar** — `Result` é conduzido por todo o fluxo, sem atalhos com `?`
   que ocultariam o sinal de circuito aberto.
4. **Tolerar** — `CircuitBreaker` e `RetryConfig` se compõem; um supervisor
   acima desta função a reiniciaria em caso de pânico.
5. **Conter** — nenhum `panic` em lugar algum; o chamador sempre vê um
   `Error` tipado.

Consulte **[Livro de Receitas → resiliência](/pt-br/docs/cookbook/resilience)** para
a interligação da árvore de supervisão ao redor desta função.

## Veja também {#see-also}

- **[Funções](/pt-br/docs/language/functions)** — `throws`, `ensures`,
  `requires`.
- **[Stdlib → base](/pt-br/docs/stdlib/base)** — `Result`, `Maybe`, tipos de
  erro.
- **[Verificação → contratos](/pt-br/docs/verification/contracts)** — como
  contratos transformam erros em obrigações de tempo de compilação.
- **[Livro de Receitas → resiliência](/pt-br/docs/cookbook/resilience)** — retentativa +
  circuit breaker + supervisão em um pipeline completo.
- **[Async e concorrência](/pt-br/docs/language/async-concurrency)** —
  concorrência estruturada e cancelamento interagem com o fluxo de erros.
