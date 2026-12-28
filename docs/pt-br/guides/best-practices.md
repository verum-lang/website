---
sidebar_position: 3
title: Boas práticas
description: Padrões nos quais a biblioteca padrão e o código Verum em produção convergem.
locale: "pt-br"
canonicalId: "guides/best-practices"
canonicalSha256: "f44188e3f432defa"
slug: "/pt-br/docs/guides/best-practices"
---

# Boas práticas {#best-practices}

Idiomas e princípios de organização nos quais usuários experientes convergem.
Curtos, opinativos e com justificativas.

## Início rápido {#quick-start}

Modele invariantes de fronteira com um pequeno refinamento (`PositiveLimit`),
retorne um tipo soma de erro de domínio tipado (`ParseFailure`) e trate erros
explicitamente sem entrar em pânico:

```verum
type PositiveLimit is Int { self > 0 };

type ParseFailure is EmptyInput | TooLarge(Int);

fn parse_limit(raw: &Text, max_allowed: PositiveLimit) -> Result<Int, ParseFailure> {
    if raw.is_empty() {
        return Result.Err(ParseFailure.EmptyInput);
    }
    let n = raw.parse_int().unwrap_or(0);
    if n <= 0 {
        Result.Err(ParseFailure.EmptyInput)
    } else if n > max_allowed {
        Result.Err(ParseFailure.TooLarge(n))
    } else {
        Result.Ok(n)
    }
}

fn main() {
    let cap: PositiveLimit = 100;
    let limit = match parse_limit(&"64", cap) {
        Result.Ok(v) => v,
        Result.Err(_) => 1,
    };
    assert_eq(limit, 64);
    assert(parse_limit(&"250", cap) is Result.Err(ParseFailure.TooLarge(_)));
    print(f"best-practices ok: limit={limit}");
}
```

## Do problema ao idioma em Verum {#problem-to-idiom}

| Problema | Construção idiomática em Verum | Onde saber mais |
|---|---|---|
| Impor invariantes de domínio nas fronteiras | Tipos de refinamento (`Int { self > 0 }`) + newtypes | [Receitas → Refinamentos](/pt-br/docs/cookbook/refinements) |
| Propagar erros tipados de forma limpa | `Result<T, E>` + `?` + `throws(...)` | [Linguagem → Tratamento de erros](/pt-br/docs/language/error-handling) |
| Injetar DB / Logger / Clock simuláveis | `context` + `using [...]` + `provide` | [Linguagem → Sistema de contextos](/pt-br/docs/language/context-system) |
| Executar tarefas concorrentes com limpeza garantida | `nursery { spawn ... }` + `join_all` | [Stdlib → `core.async`](/pt-br/docs/stdlib/async) |
| Manter estado compartilhado seguro sem tempos de vida | `&T` (CBGR), `&checked T`, `Mutex<T>`, `Shared<T>` | [Receitas → Referências](/pt-br/docs/cookbook/references) |
| Testar leis e casos de borda sistematicamente | `@test`, `@test_case`, `@property` em `tests/` | [Ferramentas → Testes](/pt-br/docs/tooling/testing) |
| Provar invariantes críticos exaustivamente | `requires` / `ensures` / `invariant` + `verum verify` | [Verificação → Contratos](/pt-br/docs/verification/contracts) |

## Modele seu domínio e, em seguida, seus dados {#model-your-domain-then-your-data}

Verum oferece tipos de refinamento, tipos soma, registros e newtypes.
Use-os nessa ordem ao modelar um novo domínio.

1. **Tipos de refinamento** capturam invariantes:
   `type Port is Int { 1 <= self && self <= 65535 };`,
   `type NonEmpty<T> is List<T> { self.len() > 0 };`.
2. **Tipos soma** capturam alternativas que devem ser tratadas de forma exaustiva:
   `type Outcome is Success(Data) | Failure(Reason);`.
3. **Registros** agrupam campos nomeados:
   `type User is { id: UserId, name: Text, email: Text };`.
4. **Newtypes** distinguem primitivas estruturalmente idênticas:
   `type UserId is (Int) { self > 0 };`.

Não recorra a um simples `Int` / `Text` quando um newtype resolveria.

## Torne estados inválidos irrepresentáveis {#make-invalid-states-unrepresentable}

O compilador só consegue evitar erros que você expressou em tipos. Troque
verificações defensivas em tempo de execução por codificação em nível de tipo:

```verum
// Fraco — todo chamador precisa lembrar de verificar
fn process(user: User, is_authenticated: Bool) { ... }

// Forte — o tipo afirma que a verificação já ocorreu
fn process(user: AuthenticatedUser) { ... }
```

## Mantenha os refinamentos pequenos {#keep-refinements-small}

Um predicado decidível curto custa milissegundos ao resolvedor SMT; um
complexo, com quantificadores, manipulação de strings e referências cruzadas
entre parâmetros, pode custar segundos. Se um refinamento crescer, extraia um
predicado auxiliar puro nomeado — ele reutiliza fragmentos de prova e acelera
o resolvedor.

## Comece com `@verify(static)`, evolua onde compensar {#start-with-verify-static-upgrade-where-it-pays}

Os perfis `application` e `systems` usam `@verify(runtime)` por padrão
(e `[verify].default_strategy` usa `"formal"` por padrão quando você
invoca `verum verify`), portanto opte por `@verify(static)` onde quiser
verificações rápidas de fluxo de dados e CBGR em tempo de compilação sem
SMT. Recorra a `@verify(formal)` em funções onde os contratos realmente
raciocinam sobre valores, e use `@verify(thorough)` para código crítico
de segurança: criptografia, invariantes de protocolo e kernels.

## Prefira concorrência estruturada {#prefer-structured-concurrency}

Qualquer `spawn` que deva terminar antes de o chamador retornar pertence
a um bloco `nursery`. Tarefas *fire-and-forget* (publicadores de métricas,
laços de longa duração) pertencem a um `Supervisor`. O `spawn` isolado destina-se
apenas a trabalhos muito curtos do tipo "execute isso agora, não nos importamos".

## Torne os contextos parte da assinatura de tipo {#make-contexts-part-of-the-type-signature}

Se a sua função usa `Database`, declare explicitamente: `using [Database]`. Não
oculte isso atrás de uma "configuração global". O compilador propaga a
declaração através de `spawn` e `.await`; testes podem fornecer (`provide`) um mock
sem qualquer framework de mocking.

Agrupe conjuntos comuns em `using Name = [...]`:

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## Prefira `&T` a `&checked T`, e `&checked T` a `&unsafe T` {#prefer-t-to-checked-t-to-unsafe-t}

- **Use `&T` por padrão.** A análise de escape promove a maioria delas.
- **Solicite `&checked T` explicitamente** quando até mesmo uma verificação CBGR
  de `< 15 ns` importar e você quiser que o compilador prove que a verificação pode ser omitida.
- **Recorra a `&unsafe T` apenas** quando precisar de FFI ou primitivas; acompanhe-a
  com um comentário `// SAFETY: ...`.

## Retorne `Result<T, E>`, propague com `?` {#return-result-propagate-with}

Não entre em pânico em erros recuperáveis. Uma biblioteca que entra em pânico
com entrada inválida é mais difícil de compor do que uma que retorna `Result`.

## Use tipos soma de erro tipados nas fronteiras de bibliotecas {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

Os chamadores podem fazer `match` com precisão; alterações internas não quebram
o tratamento no ponto de chamada.

## Prefira `Maybe` a valores sentinela {#embrace-maybe-over-sentinel-values}

`Maybe.None` é mais claro do que `-1`, `""` ou `List.new()` como
valores marcadores. O compilador força o tratamento; sentinelas apodrecem.

## Mantenha as funções curtas; extraia sem hesitar {#keep-functions-short-extract-ruthlessly}

As assinaturas de tipo detalhadas de Verum tornam funções longas dolorosas. Isso
é um recurso — ele incentiva você a criar unidades pequenas e componíveis. Busque
funções com contratos óbvios; deixe o sistema de tipos documentá-las.

## Prefira iteradores a laços baseados em índice {#prefer-iterators-to-index-based-loops}

```verum
// Não faça
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// Faça
for x in xs.iter() {
    process(x);
}
```

Iteradores compõem bem, são seguros contra estouro de limites e habilitam
variantes paralelas ou preguiçosas (*lazy*) sem refatoração.

## Mantenha suítes `@test` organizadas sob `tests/` {#write-test-near-the-code-under-test}

`verum test` descobre funções de nível superior `@test`, `@test_case` e
`@property` em arquivos `.vr` recursivamente sob `tests/` (módulos
`@cfg(test)` embutidos dentro de `src/` não são descobertos por `verum test`).
Espelhe a estrutura de módulos de `src/` dentro de `tests/` — por exemplo,
`src/date.vr` pareado com `tests/date_test.vr` — para que testes unitários
permaneçam fáceis de localizar sem misturar auxiliares exclusivos de teste
nos arquivos-fonte de produção.

```verum
// tests/date_test.vr
mount my_cog.date.{parse_date};

@test
fn parses_iso_8601() { ... }

@test
fn rejects_invalid() { ... }
```

## Testes de propriedade para tudo que for algébrico {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    let mut ys = xs.clone();
    ys.reverse();
    ys.reverse();
    assert_eq(ys, xs);
}
```

O executor de testes do Verum possui testes baseados em propriedades integrados. Use-o
para invariantes de estruturas de dados, ida e volta (*round-trips*) de parsers e
qualquer outra coisa cuja especificação seja uma identidade matemática.

## Mantenha estruturas de `@bench` focadas {#keep-bench-harnesses-focused}

`verum bench` descobre funções `@bench` sem argumentos sob `benches/`,
`tests/` e `src/` (mantê-las em `benches/` separa a configuração de benchmark
do código de biblioteca):

```verum
// benches/fib_bench.vr
mount my_cog.fib.{fibonacci_iterative};

const ITERS: Int = 1_000;

@bench
fn bench_fibonacci_iter() {
    let mut i = 0;
    while i < ITERS {
        let _ = fibonacci_iterative(30);
        i += 1;
    }
}
```

Execute com `verum bench`. Mantenha os benchmarks significativos: não compare
código pesado em construtores, a menos que seja isso que você está medindo.

## A documentação é um entregável de primeira classe {#documentation-is-a-first-class-deliverable}

`///` em todo item `public`. Inclua um exemplo curto quando a assinatura
não for autoexplicativa. O gerador de documentação (`verum doc`) extrai esses
comentários para um site navegável.

## Organizando um cog {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # reexportações da API pública
│   ├── types.vr           # tipos centrais
│   ├── parser.vr          # um conceito por arquivo
│   ├── serde.vr
│   └── internal/          # auxiliares não públicos
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## Superfície de nomenclatura — em ordem {#naming-surface-in-order}

1. **Substantivos** — `User`, `Request`, `Connection`.
2. **Adjetivos** — `Sorted<T>`, `Validated`, `NonEmpty<T>`.
3. **Verbos** — `process`, `validate`, `connect`.
4. **Advérbios** (raro) — `eagerly_collect`, `lazily_map`. Apenas quando
   houver uma variante barata e outra custosa e valer a pena manter ambas.

## Não parametrize em excesso {#don-t-over-parameterise}

Uma função que recebe `Collection<Display + Hash + Ord>` provavelmente está
fazendo coisas demais. Prefira tipos concretos até que o polimorfismo
se pague. Adicione genéricos quando tiver dois chamadores concretos.

## Otimize após medir o desempenho {#optimise-after-profiling}

`verum profile` e `verum bench` são suas fontes da verdade. Não faça
otimizações manuais antes de medir — a análise de escape CBGR é
surpreendentemente eficaz, e o LLVM ainda mais. A combinação frequentemente
supera código "rápido" escrito à mão.

## Veja também {#see-also}

- **[Guia de estilo](/pt-br/docs/guides/style-guide)** — as regras de nível
  mais baixo.
- **[Padrões de refinamento](/pt-br/docs/cookbook/refinements)**.
- **[Nursery](/pt-br/docs/cookbook/nursery)**.
