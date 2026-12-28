---
title: Geradores (síncronos e assíncronos)
description: 'fn* e async fn* — sequências preguiçosas com yield, combinadores, propagação de erros e contrapressão.'
locale: "pt-br"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/pt-br/docs/cookbook/generators"
---

# Geradores {#generators}

Um gerador é uma função que produz uma sequência **de forma preguiçosa**,
suspendendo entre valores em vez de calcular todos eles antecipadamente.
Verum tem dois sabores:

- `fn*` — gerador síncrono, produz um iterador (`Iterator<Item = T>`).
- `async fn*` — gerador assíncrono, produz um iterador assíncrono (`AsyncIterator<Item = T>`, consumido com `for await`). O equivalente de nível mais baixo baseado em polling na biblioteca padrão é `Stream<Item = T>` (`core.async.stream`), cujo protocolo `StreamExt` fornece combinadores de stream.

O interpretador de bytecode pode rejeitar a primeira retomada de um gerador `fn*` quando ele
possui um parâmetro de valor, antes do seu primeiro `yield`. A biblioteca padrão também
fornece iteradores e streams baseados em callbacks que podem ceder valores (`yield`), relatar trabalho
pendente e liberar seu estado ao concluir. [Construtores de geradores da biblioteca
padrão](/pt-br/docs/stdlib/async#generators).

Para o equivalente coindutivo (orientado a observação), consulte
[language/copatterns](/pt-br/docs/language/copatterns). Geradores são
imperativos — você os conduz com `yield`; funções `cofix` são
observacionais — os consumidores as conduzem pedindo `.head` / `.tail`.

## Gerador síncrono — `fn*` {#sync-generator-fn}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        let next = a + b;
        a = b;
        b = next;
    }
}

for n in fibonacci().take(10) {
    print(f"{n} ");
}
// 0 1 1 2 3 5 8 13 21 34
```

`fn* name() -> T` declara um gerador. `yield value` produz o
próximo item e suspende; a execução é retomada na próxima chamada a
`.next()` do iterador.

### Com estado {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

Internamente, o compilador compila o gerador para uma **máquina de
estados** — cada `yield` é um ponto de suspensão. As variáveis locais
do gerador tornam-se campos do estado.

### Parametrizado {#parameterised}

```verum
fn* take_from<I: Iterator<Item = Int>>(n: Int, iter: I) -> Int {
    let mut i = 0;
    for x in iter {
        if i >= n { return; }
        yield x;
        i += 1;
    }
}
```

Geradores podem receber argumentos e interagir com outros iteradores.

## Consumindo geradores síncronos {#consuming-sync-generators}

Conduza um com `for`, ou extraia valores com `next()` até ele se esgotar:

```verum
fn* three() -> Int { yield 1; yield 2; yield 3; }

for n in three() {
    print(f"{n} ");            // 1 2 3
}

let mut g = three();
while let Maybe.Some(n) = g.next() {
    print(f"{n} ");            // 1 2 3
}
```

Geradores são iteradores, portanto a cadeia de adaptadores também se aplica —
aqui em uma expressão geradora, materializada com `collect`:

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Limite uma sequência ilimitada na origem — um `while` com condição de
saída no corpo do gerador, ou um intervalo limitado em um `gen{…}` —
em vez de depender de um adaptador a jusante para pará-la.

Todo o protocolo `Iterator` se aplica — `.map`, `.filter`,
`.flat_map`, `.zip`, `.chain`, `.cycle`, `.step_by`, …. Consulte
[`stdlib/base`](/pt-br/docs/stdlib/base).

## Gerador assíncrono — `async fn*` {#async-generator-async-fn}

Para sequências que envolvem suspensão (rede, arquivos, streams):

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` recebe o caminho como `&Text`, não `&Path`.
    // `BufReader<R: Read>` envolve o `File` subjacente via `into_inner()`.
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` retorna `IoResult<Maybe<Text>>` — EOF é
        // `Maybe.None`, não uma contagem de zero bytes. Não existe
        // `read_line_async`.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Consumir com `for await` {#consume-with-for-await}

```verum
async fn print_file(path: &Path) using [FileSystem] {
    for await result in lines_from(path) {
        match result {
            Result.Ok(line) => print(line),
            Result.Err(e)   => { eprint(&f"{e:?}"); break; }
        }
    }
}
```

`for await` é o análogo assíncrono de `for`. Cada iteração aguarda
o próximo item, de modo que consumidor e produtor se alternam cooperativamente.

### Streams aceitam combinadores naturalmente {#streams-are-combinator-friendly}

`core.async.stream.StreamExt` estende `Stream` com combinadores e coletores (sinks):

| adaptador | adaptador | adaptador |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

Exemplo: buscando uma lista de URLs por meio de um pipeline de `Stream` com `Http1Client`:

```verum
mount core.async.stream.{iter, StreamExt};
mount core.net.http1_client.Http1Client;

async fn fetch_all(client: &Http1Client, urls: List<Text>) -> List<List<Byte>> {
    iter(urls.into_iter())
        .then(|url| client.get(url))
        .filter_map(|res| res.ok())
        .map(|resp| resp.into_body())
        .collect<List<List<Byte>>>()
        .await
}
```

Use `.for_each_concurrent(Maybe.Some(16), |url| ...)` quando precisar de paralelismo
limitado entre futures em andamento em vez de `.then(...)` sequencial.

## Fechando um gerador {#closing-a-generator}

Geradores da linguagem (`fn*`) liberam recursos capturados quando são descartados (`drop`) e não
definem um método `.close()`. Os tipos de geradores da biblioteca padrão em
`core.async.generator` (`Generator`, `AsyncGenerator`, `FnGenerator`,
`UnfoldGenerator`, `RangeGenerator`, `RepeatGenerator`, `SuccessorGenerator`)
fornecem métodos explícitos `close()` e `has_next()` para limpeza antecipada
determinística:

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // libera o estado e marca como esgotado
assert(!g.has_next());
```

Após `close()`, chamadas subsequentes a `.next()` retornam `Maybe.None`.

## Propagação de erros em geradores {#error-propagation-from-generators}

Um `async fn*` que produz `Result<T, E>` é comum. Um auxiliar:

```verum
async fn* try_lines(path: &Path) throws(IoError) -> Text
    using [FileSystem]
{
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());
    loop {
        match reader.next_line_async().await? {
            Maybe.None       => return,                 // EOF
            Maybe.Some(line) => yield line.trim_end(),
        }
    }
}
```

Com `throws(E)` em um `async fn*`, o gerador produz valores `T`;
em caso de erro, a propagação interrompe imediatamente o laço `for await`:

```verum
for await line in try_lines(path) {
    process(line);
}
// Se o gerador lançou erro, o `for await` retorna o erro.
```

Equivalente a um gerador que produz `Result<T, E>`, porém mais
ergonômico.

## Contrapressão {#backpressure}

Geradores assíncronos suspendem nos pontos `.await`. Um consumidor que puxa
lentamente desacelera um produtor que produz rápido — **contrapressão
integrada**. Nenhum canal é necessário.

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // a fonte espera por nós
    }
}
```

## Expressão geradora — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

Para sequências preguiçosas pontuais, use a forma de expressão geradora —
não há necessidade de definir uma função:

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Consulte [language/comprehensions](/pt-br/docs/language/comprehensions) — `gen`
é uma das cinco formas de compreensão.

## Pegadinhas {#gotchas}

### `yield` fora do corpo de `fn*` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // ERRO DE COMPILAÇÃO: yield é válido apenas em fn* / async fn*
}
```

### `return value;` em um gerador {#return-value-in-a-generator}

Geradores não podem retornar um valor com `return` — apenas um `return` vazio para encerrar a
sequência. Se você precisar de um valor final, produza-o com `yield` e depois retorne.

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### Geradores infinitos em um `.collect()` {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` executa para sempre. Adicione um `.take(n)`
antes de `.collect()` se quiser um prefixo finito.

### Cancelamento apenas em pontos `.await` {#cancellation-only-at-await-points}

Geradores assíncronos respeitam o cancelamento apenas entre `.await`s. Um bloco
síncrono longo dentro de um `async fn*` atrasa o cancelamento.
Insira `yield_now().await` para adicionar pontos de verificação de cancelamento.

## Tempo de compilação vs. tempo de execução — geradores são VBC {#compile-time-vs-runtime-generators-are-vbc}

Geradores compilam para uma máquina de estados em VBC. As variáveis locais
capturadas do gerador tornam-se campos; `yield` torna-se um retorno seguido de retomada.
O código resultante é rápido — a sobrecarga é aproximadamente a mesma de um
registro iterador escrito manualmente.

## Veja também {#see-also}

- **[language/async-concurrency](/pt-br/docs/language/async-concurrency#generators-fn-and-async-fn)** —
  a gramática.
- **[language/comprehensions](/pt-br/docs/language/comprehensions)** —
  expressões `gen{ ... }`.
- **[language/copatterns](/pt-br/docs/language/copatterns)** — `cofix` como
  o dual observacional.
- **[`stdlib/base`](/pt-br/docs/stdlib/base)** — `Iterator`.
- **[`stdlib/async`](/pt-br/docs/stdlib/async)** — `Stream`.
