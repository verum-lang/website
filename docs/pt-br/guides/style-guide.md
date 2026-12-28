---
sidebar_position: 2
title: Guia de estilo
description: Nomenclatura, formatação, importações, idiomas — as convenções que a stdlib segue.
locale: "pt-br"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/pt-br/docs/guides/style-guide"
---

# Guia de estilo {#style-guide}

Convenções usadas por `core/` e pelo próprio compilador. Aplicadas por
`verum fmt`; impostas (com sobrescritas) por `verum lint`.

## Início rápido {#quick-start}

Trecho de referência que segue todas as regras de nomenclatura e formatação
deste guia (constantes `SCREAMING_SNAKE_CASE`, tipos e variantes
`UpperCamelCase`, funções `snake_case` e correspondência qualificada de
variantes):

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## Guia rápido em um relance {#style-cheat-sheet}

| Elemento | Convenção | Exemplo |
|---|---|---|
| Tipos, registros, variantes de soma, protocolos | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| Funções, métodos, variáveis locais, campos, módulos | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| Constantes e estáticas | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| Visibilidade | `public`, `public(cog)`, `public(super)`, padrão privado | `public fn open(...)` |
| Formatação (`verum.toml` `[fmt]`) | 4 espaços, `max_width = 100`, vírgulas finais, mounts ordenados | `verum fmt --check` |
| Testes | `@test` / `@property` de nível superior em `tests/*.vr` | `verum test` |

## Nomenclatura {#naming}

### Tipos {#types}

`UpperCamelCase`. Construtores de tipo (variantes) usam a mesma capitalização.

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### Protocolos {#protocols}

`UpperCamelCase`, geralmente um verbo ou adjetivo.

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### Funções, métodos, variáveis {#functions-methods-variables}

`snake_case`.

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### Constantes e estáticas {#constants-statics}

`UPPER_SNAKE_CASE`.

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### Módulos {#modules}

`lower_snake_case`, singular para conceitos, plural quando o módulo
reúne instâncias.

```
core.net.tcp           // conceito
core.collections       // coleção de tipos
core.math.linalg       // subárea
```

### Parâmetros genéricos {#generic-parameters}

Uma letra, maiúscula, significativa sempre que possível. Use `T` para parâmetros
de tipo únicos, `K`/`V` para chaves/valores, `E` para erros, `F` para
funções, `S` para estado, `I` para iteradores.

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### Tempos de vida {#lifetimes}

Verum não exige anotações de tempo de vida em assinaturas — o CBGR e a
análise de escape gerenciam a segurança das referências. Tokens de tempo de vida (`'a`, `'b`)
são aceitos pelo parser para legibilidade ou migração de outras
linguagens, mas são descartados e não impõem restrições de empréstimo.
Omita-os em código Verum idiomático.

## Formatação {#formatting}

`verum fmt` é o árbitro. Principais regras que ele impõe:

- **Indentação de 4 espaços.** Sem tabulações.
- **Largura de linha de 100 caracteres.** Exceções para URLs e literais
  longos.
- **Vírgulas finais** em listas / tuplas / registros multilinha.
- **Uma instrução por linha.** Exceção: fluxo de controle em uma linha
  (`if x { foo() } else { bar() }`) com até 80 caracteres.
- **Anotações de tipo acompanham a ligação**: `let x: Int = 42;`, não
  `let x = 42 : Int;`.

### Chaves {#braces}

Chave de abertura na mesma linha da declaração:

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

Nunca:

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### Inicializadores de campos {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

`..other` para atualização de registro vai por último, sem vírgula final:

```verum
let v2 = User { name: "Bob", ..user };
```

## Importações {#imports}

### Ordenação {#ordering}

1. Biblioteca padrão (`mount core.*`).
2. Cogs externos.
3. Cog atual (`mount self.*`, `mount super.*`, `mount cog.*`, ou relativo a submódulo filho `mount .submod.*`).

Uma linha em branco entre os grupos. Dentro de cada grupo, ordem alfabética.

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// Cogs externos ilustrativos
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### Importações glob {#glob-imports}

Permitidas para módulos no estilo prelúdio (`mount core.*`). Evite nos demais casos;
seja explícito sobre o que está trazendo.

## Visibilidade {#visibility}

- Privado por padrão. Use `public` (`pub` é um sinônimo aceito) para
  a API exportada.
- Use `public(cog)` (ou `pub(cog)`) para expressar acesso com escopo de cog.
  `internal` é um modificador distinto e permanece limitado ao módulo
  definidor no verificador de acesso.
- Consulte as [limitações de visibilidade de importação](/pt-br/docs/language/modules#visibility)
  antes de depender de acesso restrito: importações de código-fonte podem recusar esses itens,
  e alguns caminhos de carregamento de projeto não preservam suas restrições.
- Itens públicos documentados recebem comentários de documentação `///`.

## Documentação {#documentation}

- Comentários de documentação `///` vinculam-se ao item seguinte.
- Comentários internos `//!` vinculam-se ao módulo envolvente.
- Prefira comentários de documentação ricos em exemplos; a biblioteca padrão os usa amplamente.

```verum
/// Dobra o valor, saturando em `Int.MAX`.
///
/// # Exemplos
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## Erros {#errors}

- Prefira um tipo soma de erro tipado a erros de texto para funções não triviais:

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- Reserve `core.base.Error` (o tipo genérico baseado em texto) para scripts
  rápidos e o invólucro mais interno.
- Implemente `Display` (e `Debug` onde for útil) explicitamente para seus tipos de erro
  para que cadeias de erro sejam renderizadas claramente, e use `@derive(Clone, Eq)` para
  igualdade estrutural e clonagem (evite `@derive(Debug, Display, Error)` no
  caminho comum de código-fonte, pois emite `W0507`).

## Convenções de refinamento {#refinement-conventions}

- Mantenha refinamentos curtos e decidíveis. Os longos pertencem a funções
  auxiliares puras com um predicado nomeado.

  ```verum
  // Bom
  type Positive is Int { self > 0 };

  // Refatorar
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- Não refine por mera decoração. Se nenhum chamador ou chamado se beneficia, remova
  o refinamento.

## Referências {#references}

- Use `&T` por padrão. Deixe a análise de escape promover.
- Use `&checked T` quando quiser uma garantia em tempo de compilação de que a
  verificação foi elidida (caminhos críticos de desempenho).
- Use `&unsafe T` apenas com um comentário `// SAFETY: ...` explicando
  a obrigação.

## Cláusulas de contexto {#context-clauses}

- Liste as dependências injetadas em ordem lógica: recursos de dados primeiro,
  contextos de log ou notificação em segundo, instrumentação/métricas em terceiro.
  (Contextos declaram injeção de dependência em tempo de execução via `using [...]`;
  propriedades computacionais inferidas pelo compilador, como `Pure`, `IO`,
  `Async` ou `Mutates`, são rastreadas separadamente e nunca aparecem em
  `using`.)

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- Declare exatamente o que você usa — não adicione um contexto "por precaução".
  O analisador estático sinaliza contextos não utilizados.

## Assincronia {#async}

- Nomeie futuros assíncronos pela tarefa, não pelo estado: `fetch_user`, não
  `user_future`.
- Prefira cadeias curtas de `.await` a `match` profundamente aninhado em `Poll`.
- Prefira `nursery { }` a `spawn` isolado para trabalho concorrente
  que precisa terminar antes de o chamador retornar.

## Testes {#tests}

- Mantenha os testes sob `tests/`, separados de `src/` — `verum test`
  descobre arquivos `.vr` recursivamente sob `tests/`.
- Use `@test` para casos unitários e de integração, `@test_case(...)` para
  casos parametrizados e `@property` para testes baseados em propriedades.
- Nomeie testes como `fn test_<what>_<circumstance>()` ou `fn <what>_should_<outcome>()`.

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## Mensagens de commit (convenção em todo o cog) {#commit-messages-cog-wide-convention}

```
feat(area): ...       - novo recurso
fix(area): ...        - correção de bug
perf(area): ...       - melhoria de desempenho
refactor(area): ...   - sem mudança funcional
docs(area): ...       - apenas documentação
test(area): ...       - apenas testes
build(area): ...      - sistema de compilação
```

## Configuração do formatador {#formatter-configuration}

Configure `verum fmt` em `verum.toml` (ou `.verum.toml`):

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

Use `verum fmt --check` no CI e `verum fmt --stdin` para integrações de
formatação ao salvar no editor. Marcadores de comentário inline como `fmt: off`
não são reconhecidos por `verum fmt`; sobrescreva o tratamento de erro de parsing por execução
com `--on-parse-error fallback|skip|error`.

## Veja também {#see-also}

- **[Boas práticas](/pt-br/docs/guides/best-practices)** — padrões em escala
  mais ampla.
- **[FAQ](/pt-br/docs/guides/faq)** — respostas rápidas para perguntas comuns.
