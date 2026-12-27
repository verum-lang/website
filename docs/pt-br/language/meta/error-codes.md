---
sidebar_position: 9
title: "Diagnósticos de meta"
description: "Referência completa dos códigos de erro do subsistema meta (M0xx–M6xx), erros de meta-função em posição de expressão (E0410, E0441–E0446), avisos de atributos (W0400–W0403), avisos de estágio (W1000–W1002) e recomendações do linter meta."
locale: "pt-br"
canonicalId: "language/meta/error-codes"
canonicalSha256: "612e7e3ea94f4c53"
slug: "/pt-br/docs/language/meta/error-codes"
---

# Diagnósticos do subsistema meta {#meta-subsystem-diagnostics}

O subsistema de metaprogramação emite diagnósticos estruturados por meio do pipeline padrão de diagnósticos do compilador (`verum build`, `verum check` e o LSP).

Esta página documenta cada código emitido por:

1. **Validação de meta-funções e atributos** (`crates/verum_error/src/registry.rs`, `verum_fast_parser::attr_validation`, `verum_types::infer`) — `E0410`, `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002`.
2. **Avaliador meta, sandbox, citação e higiene** (`crates/verum_compiler/src/meta/error.rs::MetaError`) — `M001`–`M607`.
3. **Linter meta** (`crates/verum_compiler/src/meta/linter/`) — verificações de segurança e proteção em corpos de `meta fn`.

## Início rápido {#quick-start}

Chame meta-funções implementadas em posição de expressão (`@file()`,
`@stringify(...)`) cujas aridades exatas são validadas pelo registro do
compilador:

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## Erros de meta-função em posição de expressão (`E0410`, `E0441`–`E0446`) {#expression-position-meta-function-errors-e0410-e0441-e0446}

Validados contra a autoridade única `verum_ast::meta_fn::REGISTRY` antes da inferência de tipos:

| Código | Condição |
|--------|----------|
| `E0410` | Meta-função desconhecida: `@name(...)` não nomeia uma meta-função registrada do compilador, nem `@builtin_*`, nem uma declaração `meta` em escopo. |
| `E0441` | `@name(...)` nomeia uma macro `meta` declarada em escopo, mas a expansão de macro em nível de expressão ainda não é rebaixada (`lowered`). |
| `E0442` | `@name(...)` está registrada com `Status::Unimplemented` (reservada pela linguagem, não existe rebaixamento). |
| `E0443` | Meta-função chamada com o número errado de argumentos (violação de `Arity`). |
| `E0444` | Argumento de meta-função viola seu `ArgKind` (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), ou um marcador de tipo cúbico é usado em posição de valor. |
| `E0445` | Erro em tempo de compilação gerado pela própria chamada `@error("...")` do programa. |
| `E0446` | Meta-função de aridade diferente de zero nomeada isoladamente sem parênteses (não pode ser passada como valor; envolva em uma lambda). |
| `E0000` / `W0000` | Diagnóstico gerado dentro de uma `meta fn` por meio dos builtins `compile_error` / `compile_warning` (`using [CompileDiag]`); em posição de expressão, use `@error("...")` (`E0445`) ou `@warning("...")`. |

## Avisos de atributo de declaração, derivação e estágio {#declaration-attribute-derive-and-stage-warnings}

| Código | Categoria | Significado |
|--------|-----------|-------------|
| `W0400` | Atributo | Atributo desconhecido (aceito como aviso sem efeito no modo de validação padrão). |
| `W0401` | Atributo | Atributo válido colocado em um alvo não suportado (nota: `@repr` em uma função é um erro de compilação incondicional). |
| `W0402` | Atributo | Atributos conflitantes em um item (ex.: `@cold` + `@hot`), ou atributo desconhecido rejeitado no modo estrito (`allow_unknown = false`). |
| `W0403` | Atributo | Atributo duplicado não repetível em um item (ex.: dois atributos `@verify` ou dois `@inline`). |
| `W0507` | Derivação | `@derive(...)` foi aceito sintaticamente, mas não gera implementação para o protocolo solicitado neste tipo. |
| `W1000` | Estagiamento | Incompatibilidade de estágio em uma expressão `quote`. |
| `W1001` | Estagiamento | Estágio meta não utilizado. |
| `W1002` | Estagiamento | Aviso de rebaixamento de estágio. |

## Códigos de erro do avaliador meta (`M0xx`–`M6xx`) {#meta-evaluator-error-codes-m0xx-m6xx}

`MetaError` (`crates/verum_compiler/src/meta/error.rs`) agrupa erros de avaliação em tempo de compilação em sete famílias numeradas. Códigos selecionados também carregam um sufixo de código `E` padrão equivalente (indicado entre parênteses) para compatibilidade com ferramentas.

### `M0xx` — Erros meta centrais {#m0xx-core-meta-errors}

| Código | Variante | Significado |
|--------|----------|-------------|
| `M001` | `MetaFunctionNotFound` (`E100`) | Função meta não encontrada em escopo |
| `M002` | `MetaArityMismatch` | Número errado de argumentos para uma função meta |
| `M003` | `TypeMismatch` (`E101`) | Incompatibilidade de tipo em uma expressão meta |
| `M004` | `MetaEvaluationFailed` | Falha geral na avaliação em tempo de compilação |
| `M005` | `CircularDependency` | Dependência circular de chamada entre funções meta |
| `M006` | `InvalidMetaStage` | Nível de estágio inválido em `meta(N)` ou `quote(M)` |
| `M007` | `MetaStageMismatch` | Violação de coerência de estágio (`current` vs `target`) |
| `M008` | `MetaFunctionNotPure` | Função meta possui efeitos colaterais proibidos em tempo de compilação |

### `M1xx` — Erros de builtins meta {#m1xx-meta-builtin-errors}

| Código | Variante | Significado |
|--------|----------|-------------|
| `M101` | `UnknownBuiltin` | Nome de builtin meta desconhecido |
| `M102` | `ArityMismatch` | Número errado de argumentos para um builtin meta |
| `M103` | `TypeMismatchBuiltin` (`E101`) | Tipo de argumento não corresponde à assinatura do builtin |
| `M104` | `BuiltinEvalError` | Falha na execução do builtin meta |
| `M105` | `BuiltinNotAvailable` | Builtin não está disponível no estágio atual |
| `M106` | `AssertionFailed` | Asserção falhou durante a execução em tempo de compilação |

### `M2xx` — Erros de contexto meta {#m2xx-meta-context-errors}

| Código | Variante | Significado |
|--------|----------|-------------|
| `M201` | `MissingContext` (`E100/E101`) | Builtin exige um contexto não declarado em `using [...]` |
| `M202` | `UnknownContext` (`E100`) | Nome de contexto desconhecido em uma cláusula `using` |
| `M203` | `ContextCapabilityDenied` | Operação negada pelas capacidades do contexto ativo |
| `M204` | `ContextScopeViolation` | Contexto meta usado fora de seu escopo válido |
| `M205` | `DuplicateContext` | Mesmo contexto listado mais de uma vez em `using [...]` |

### `M3xx` — Erros de sandbox e limite de recursos {#m3xx-sandbox-and-resource-limit-errors}

| Código | Variante | Significado |
|--------|----------|-------------|
| `M301` | `ForbiddenOperation` (`E103`) | Operação proibida na sandbox meta (relógio, RNG, criação de processo, FFI, global mutável) |
| `M302` | `MemoryLimitExceeded` | Orçamento de memória excedido (padrão da sandbox: `100 MB`) |
| `M303` | `RecursionLimitExceeded` | Profundidade de recursão excedida (padrão da sandbox: `1_000`) |
| `M304` | `IterationLimitExceeded` | Orçamento de iterações de laço excedido (padrão da sandbox: `1_000_000`) |
| `M305` | `TimeoutExceeded` | Orçamento de tempo de execução excedido (padrão da sandbox: `30_000 ms`) |
| `M306` | `IONotAllowed` (`E103`) | E/S de arquivo ou rede tentada em contexto meta |
| `M307` | `UnsafeNotAllowed` (`E103`) | Construção `unsafe` tentada em contexto meta |
| `M308` | `PathTraversalBlocked` | Caminho absoluto, travessia `..` ou symlink de escape bloqueado em `BuildAssets` |

Ao encontrar `M301` ou `M306`, mude para a alternativa sancionada em tempo de compilação: `BuildAssets.load_text` / `BuildAssets.load` para arquivos somente leitura com escopo no projeto, `ProjectInfo.package_version()` / `ProjectInfo.target_triple()` para metadados determinísticos de compilação, e `Hygiene.gensym(...)` para identificadores únicos.

### `M4xx` — Erros de citação e higiene {#m4xx-quote-and-hygiene-errors}

| Código | Variante | Significado |
|--------|----------|-------------|
| `M400` | `InvalidQuoteSyntax` | Sintaxe malformada dentro de um bloco `quote { ... }` |
| `M401` | `UnquoteOutsideQuote` | Emenda `$` usada fora de qualquer bloco `quote` envolvente |
| `M402` | `HygieneViolation` | Captura acidental de nome detectada pela verificação de higiene |
| `M403` | `GensymCollision` | Colisão interna de símbolo gerado |
| `M404` | `ScopeResolutionFailed` | Vínculo (`binding`) não pode ser resolvido no código gerado |
| `M405` | `QuoteStageError` | Estágio de destino inválido (`quote(target)` onde `target >= current`) |
| `M406` | `LiftTypeMismatch` | `lift(...)` chamado em um tipo sem representação de token em tempo de compilação |
| `M407` | `InvalidTokenTree` | Árvore de tokens malformada dentro de um `quote` |
| `M408` | `CaptureNotDeclared` | Identificador capturado sem vínculo explícito ou emenda de parâmetro |
| `M409` | `RepetitionMismatch` | Comprimentos de sequência incompatíveis na expansão `$[for ...]` |

### `M5xx` — Erros de computação em nível de tipo {#m5xx-type-level-computation-errors}

| Código | Variante | Significado |
|--------|----------|-------------|
| `M501` | `TypeReductionFailed` | Computação em nível de tipo falhou ao reduzir |
| `M502` | `NormalizationDiverged` | Normalização de tipo excedeu o limite de iterações |
| `M503` | `SMTVerificationFailed` | O solucionador SMT não pôde verificar uma restrição de tipo |
| `M504` | `ProofConstructionFailed` | Falha ao construir termo de prova para o objetivo |
| `M505` | `RefinementViolation` | Predicado de refinamento violado em tempo de compilação |
| `M506` | `MetaWhereUnsatisfied` | Restrição `where meta` não satisfeita |

### `M6xx` — Erros de avaliação const {#m6xx-const-evaluation-errors}

| Código | Variante | Significado |
|--------|----------|-------------|
| `M601` | `NonConstExpression` | Expressão não pode ser avaliada em tempo de compilação |
| `M602` | `ConstOverflow` | Estouro de inteiro durante avaliação `const` |
| `M603` | `DivisionByZero` | Divisão por zero durante avaliação `const` |
| `M604` | `ConstTypeMismatch` | Incompatibilidade de tipo em uma expressão `const` |
| `M605` | `IndexOutOfBounds` | Índice de array ou fatia fora dos limites na avaliação `const` |
| `M606` | `PatternNotExhaustive` | Padrões não exaustivos em um `match` `const` |
| `M607` | `NoMatchingArm` | Nenhum ramo correspondente em um `match` `const` |

## Emitindo diagnósticos a partir de funções meta (`CompileDiag`) {#emitting-diagnostics-from-meta-functions-compilediag}

Autores de código meta relatam diagnósticos voltados ao chamador por meio de `core.meta.contexts.CompileDiag`:

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

Não há método `abort`: emita diagnósticos e retorne `TokenStream.empty()` para que o compilador relate todas as descobertas em uma única passagem. `CompileDiag.has_errors()`, `.error_count()` e `.warning_count()` inspecionam as contagens acumuladas.

Para diagnósticos com múltiplos spans e sugestões de correção, use `DiagnosticBuilder`:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record or write an explicit implement block")
    .emit();
```

## Recomendações do linter meta (`MetaLinter`) {#meta-linter-advisories-metalinter}

`MetaLinter` (`crates/verum_compiler/src/meta/linter/patterns.rs`) verifica corpos de `meta fn` contra dezoito padrões de segurança e proteção:

- **Erros de segurança (sempre `error`):** injeção de SQL, injeção de comando, travessia de caminho, execução dinâmica de código, acesso inseguro à memória, E/S oculta, mutação global e exposição de dados sensíveis.
- **Avisos de segurança e desempenho (padrão `warning`):** concatenação de strings com entradas externas, interpolação de formato insegura, confusão de tipos, conversões sem verificação, possíveis pânicos em tempo de compilação (`panic` / `unwrap`), recursão ilimitada, laços ilimitados, acesso à API de tempo de execução, operações não determinísticas, uso excessivo de recursos e complexidade ciclomática acima do limiar.
- **Imposição de anotações:** uma função marcada com `@safe` que acione qualquer padrão inseguro falha com erro de lint; uma função não anotada com padrões inseguros recebe um aviso e é marcada automaticamente como `@unsafe`.

## Lendo um diagnóstico {#reading-a-diagnostic}

Todo diagnóstico relata severidade, código, mensagem, span primário e spans secundários, notas e linhas de ajuda opcionais:

```text
error[M402]: Hygiene violation for 'x': accidental capture of caller binding
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ resolves to caller's `x` without being spliced
   |
   = help: pass `x` as a parameter to the meta function and splice it with `$x`
```

`verum build` e `verum check` renderizam diagnósticos em formato legível por humanos na saída de erro padrão (nenhum dos dois comandos aceita atualmente a flag `--format json`). Diagnósticos JSON legíveis por máquina estão disponíveis por meio do LSP e nos comandos que oferecem suporte à saída JSON, como `verum lint --format json`, `verum test --format json`, `verum bench --format json`, `verum audit --format json` e `verum verify --lsp-mode`.

## Veja também {#see-also}

- **[Modelo de compilação](./compilation-model)** — regras da sandbox e orçamentos de recursos.
- **[Quote e higiene](./quote-and-hygiene)** — higiene baseada em conjuntos de escopos e `M400`–`M409`.
- **[Estagiamento](./staging)** — aritmética de estágios e `M006` / `M007` / `M405` / `M406`.
- **[Referência → meta-funções](/pt-br/docs/reference/meta-functions)** — `E0410` e `E0441`–`E0446`.
- **[stdlib → meta](/pt-br/docs/stdlib/meta)** — referência da API de `CompileDiag`.
