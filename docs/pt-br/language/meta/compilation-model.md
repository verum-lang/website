---
sidebar_position: 2
title: "Modelo de compilação"
description: "Como o compilador de Verum agenda a metaprogramação — arquitetura multipassagem, sandbox meta, garantias de determinismo e limites de recursos."
locale: "pt-br"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "6a920236c2dfa04c"
slug: "/pt-br/docs/language/meta/compilation-model"
---

# O modelo de compilação da metaprogramação {#the-metaprogramming-compilation-model}

A metaprogramação é integrada diretamente ao pipeline de compilação de Verum, em vez de ser acoplada como um pré-processador de texto. Esta página explica **quando** o código em tempo de compilação é executado, **o que** a sandbox permite e proíbe, e **quais** limites de recursos protegem cada avaliação.

## Início rápido {#quick-start}

Calcule uma constante de layout alinhada durante a avaliação em tempo de
compilação e reutilize a mesma função `@const` em tempo de execução:

```verum
@const
fn align_up(size: Int, align: Int) -> Int {
    ((size + align - 1) / align) * align
}

const HEADER_ALIGNED: Int = align_up(20, 8);

fn main() {
    assert_eq(HEADER_ALIGNED, 24);
    assert_eq(align_up(16, 8), 16);
    print(f"meta-compilation ok: aligned={HEADER_ALIGNED}");
}
```

## O problema do ovo e da galinha {#the-chicken-and-egg-problem}

Em um pipeline ingênuo de passagem única, a resolução de nomes espera que todo item gerado já exista antes de ser executada, enquanto a expansão de macros espera que os tipos declarados e os itens entre arquivos já estejam visíveis antes de expandir.

Verum evita esse conflito com um **modelo de compilação multipassagem** que registra declarações em todos os módulos antes de executar a expansão ou a verificação semântica.

### Passagem 1 — Analisar + Registrar {#pass-1-parse-register}

Os arquivos-fonte no `cog` são analisados em ASTs, e a fase de registro meta (`crates/verum_compiler/src/phases/meta_registry_phase.rs`) varre as declarações de nível superior antes da execução de qualquer expansão de macro:

- Registra declarações `meta fn`, manipuladores `@derive_macro("Name")`, manipuladores `@tagged_literal("tag")`, manipuladores `@interpolation_handler("name")` e declarações `@differentiable` em `MetaRegistry` e `LiteralRegistry`.
- Registra declarações FFI `extern` para que a sandbox meta possa bloquear chamadas em tempo de compilação a funções externas.
- Verifica dependências circulares entre funções meta (`M005`).

Ao final da Passagem 1, o compilador possui uma visão entre arquivos de todos os manipuladores registrados, independentemente da ordem dos arquivos ou das declarações.

### Passagem 2 — Expandir macros {#pass-2-expand-macros}

Usando os registros da Passagem 1, `MacroExpansionPhase`
(`crates/verum_compiler/src/phases/macro_expansion.rs`, conectada em
`verum_compiler::api::compile_with_config`) expande construções em tempo de compilação:

1. Derivações integradas geram blocos `implement` comuns (`verum_compiler::api::compile_with_config` executa `expand_source_derives` para `Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow` e `MysqlTypedRow` antes da Passagem 1; `MacroExpansionPhase` usa `DeriveRegistry::new()` cobrindo `Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`, `ShellRender` e `Command` ao lado dessas seis, enquanto `Ord` é injetado no caminho de análise sintática de projeto em `pipeline/derive_inject.rs`).
2. Literais com tag (`LiteralKind::Tagged`) são analisados e validados por meio de `LiteralRegistry`.
3. `MetaLinter` analisa funções meta em busca de padrões inseguros (`@safe`/`@unsafe`).
4. Emendas (`splices`) de `quote` são expandidas sob o sistema de higiene, seguidas por uma verificação de higiene pós-emenda para capturar capturas acidentais.

:::note{title="Pipeline padrão da CLI vs MacroExpansionPhase"}

O pipeline padrão `CompilationPipeline` da CLI (`verum check`, `verum run`,
`verum build`) não invoca `LiteralRegistry::parse_literal` em literais com
tag: `verum_fast_parser` verifica a estrutura básica para `json#` e `sh#`,
`verum_types` atribui tipos nominais de tag e `verum_vbc` rebaixa `sh#`
diretamente para `ShellCommand.new(...)`. Consulte
**[Literais com tag](/pt-br/docs/language/tagged-literals)** e
**[Manipuladores de literais](./literal-handlers)** para a fronteira exata do pipeline.

:::

### Passagem 3 — Análise semântica {#pass-3-semantic-analysis}

Após a expansão, a inferência de tipos, a verificação de refinamento, a análise CBGR, a verificação de contextos e a verificação são executadas sobre a AST expandida. Mensagens de erro e diagnósticos do LSP operam sobre o código expandido com intervalos de código-fonte (`spans`) apontando de volta para as localizações de origem.

### Resolução entre arquivos na prática {#cross-file-resolution-in-practice}

```verum
// arquivo: domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// arquivo: api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

Como a Passagem 1 registra declarações em todos os módulos antes que a Passagem 2 expanda os atributos, as derivações de `UserRecord` enxergam `User` sem ordenação manual de arquivos nem declarações antecipadas.

## A sandbox meta {#the-meta-sandbox}

Como uma `meta fn` é executada dentro do compilador, E/S irrestrita, relógios, aleatoriedade ou subprocessos quebrariam compilações reproduzíveis e o cache incremental. Verum impõe uma **sandbox** na execução em tempo de compilação durante a análise sintática, a análise estática (`linting`) e a avaliação.

### O que a sandbox permite {#what-the-sandbox-allows}

| Categoria | Operações permitidas |
|-----------|----------------------|
| Computação pura | Toda aritmética, lógica, fluxo de controle, casamento de padrões |
| Coleções | `List`, `Map`, `Set`, `Text` |
| Citação (`quoting`) | `quote { ... }`, `QuoteBuilder`, manipulação de `TokenStream` |
| Reflexão | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`, `CodeSearch`, `Schema` |
| Diagnósticos | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `emit_help`, `diagnostic()` |
| Higiene | `Hygiene.gensym`, `call_site`, `def_site`, `mixed_site`, `invocation_id`, `stage_unique_ident` |
| Recursos de compilação | `BuildAssets.load`, `load_text`, `exists`, `list_dir`, `metadata` (somente leitura com escopo no projeto) |
| Cache | `MacroState.cache_get`, `cache_set`, `memo`, `depend_on_file`, `depend_on_type` |
| Trabalho meta paralelo | `meta async fn` para trabalho limitado por CPU em tempo de compilação |

### O que a sandbox proíbe {#what-the-sandbox-forbids}

| Categoria | Operações proibidas | Código de erro |
|-----------|---------------------|----------------|
| E/S de rede | Sockets, clientes HTTP, qualquer chamada de rede | `M306` |
| E/S de arquivo sem escopo | Qualquer escrita no sistema de arquivos, ou qualquer leitura fora de `BuildAssets` / raiz do projeto (`..` ou caminhos absolutos) | `M306`, `M308` |
| Relógio e aleatoriedade | Relógios do sistema, temporizadores monotônicos, RNGs | `M301` |
| Criação de processos e FFI | Execução de subprocessos e chamadas FFI `extern` | `M301` |
| Blocos `unsafe` | Ponteiros brutos / construções `unsafe` dentro de código meta | `M307` |
| Globais mutáveis | Estado global mutável compartilhado entre invocações | `M301` |

Operações proibidas são rejeitadas estaticamente ou na entrada da avaliação com um diagnóstico de sandbox (`M301`–`M308`).

### Garantias de determinismo {#determinism-guarantees}

1. **Saída determinada pelas entradas.** Dados os mesmos tokens de origem e entradas de `BuildAssets`, uma função meta produz saída idêntica em toda compilação.
2. **Armazenável em cache.** `MacroState.cache_get` / `cache_set` e o cache incremental do compilador indexam os resultados pelas impressões digitais das entradas.
3. **Compilações reproduzíveis.** Compilar o mesmo `cog` em máquinas diferentes produz saída VBC (Verum Bytecode) e metadados de prova idênticos.
4. **Distribuição segura de cogs.** Consumidores podem verificar cogs portadores de provas sem confiar no host de compilação do autor.

### `BuildAssets` — arquivos somente leitura com escopo no projeto {#buildassets-project-scoped-read-only-files}

O carregamento de arquivos de versão, esquemas ou modelos estáticos usa o contexto `BuildAssets`:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{BuildAssets, CompileDiag, Hygiene};

meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag, Hygiene]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(
                f"failed to read VERSION: {e.message()}",
                Hygiene.call_site(),
            );
            TokenStream.empty()
        }
    }
}
```

Regras impostas por `BuildAssets`:

- Os caminhos são resolvidos em relação à raiz do projeto ou aos diretórios de ativos configurados; caminhos absolutos e travessia com `..` são bloqueados (`M308`).
- Links simbólicos que resolvem para fora da raiz do projeto são rejeitados antes da leitura.
- Não existe API de escrita; funções meta não podem modificar o sistema de arquivos.
- Leituras de ativos integram-se ao rastreamento de dependências (`MacroState.depend_on_file`).

## Funções meta assíncronas {#meta-async-functions}

`meta async fn` oferece suporte a trabalho paralelo limitado por CPU em tempo de compilação (por exemplo, processar tipos ou esquemas independentes concorrentemente):

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{TypeInfo, AstAccess};

meta async fn generate_all(names: List<Text>) -> TokenStream
    using [TypeInfo, AstAccess]
{
    let mut out = TokenStream.empty();
    for name in names {
        let part = generate_one(name).await;
        out = out.append(part);
    }
    out
}
```

As regras da sandbox permanecem estritamente impostas dentro de `meta async fn`: contextos de E/S em tempo de execução (`Http`, `FileSystem`, `Database`) nunca estão em escopo em tempo de compilação.

## O linter meta {#the-meta-linter}

Além das verificações rígidas da sandbox, o `MetaLinter` (`crates/verum_compiler/src/meta/linter/`) analisa estaticamente corpos de `meta fn` em busca de riscos de segurança e proteção:

- **Padrões de segurança (erros):** injeção de SQL, injeção de comando, travessia de caminho, execução dinâmica de código, acesso inseguro à memória, E/S oculta, mutação global e exposição de dados sensíveis.
- **Avisos de segurança e desempenho:** concatenação ou formatação de strings sem escape com entradas externas, conversões sem verificação, possíveis pânicos em tempo de compilação (`panic` / `unwrap`), recursão ou laços ilimitados, acesso à API de tempo de execução, operações não determinísticas e alta complexidade ciclomática.
- **Anotações de segurança:** uma `meta fn` anotada com `@safe` falha no linting se qualquer padrão inseguro for detectado; uma função não anotada com padrões inseguros detectados recebe um aviso e é marcada automaticamente como `@unsafe`.

Consulte [Diagnósticos](./error-codes) para o catálogo completo de diagnósticos.

## Limites de recursos em tempo de compilação {#compilation-time-resource-limits}

Toda invocação meta é executada sob limites explícitos de recursos impostos por `ResourceLimiter` (`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`):

| Recurso | Padrão da sandbox | Perfil restritivo | Perfil permissivo | Código de erro |
|---------|-------------------|-------------------|-------------------|----------------|
| Iterações de laço | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| Profundidade de recursão | `1_000` (`DEFAULT_RECURSION_LIMIT = 256` em `core.meta`) | `100` | `10_000` | `M303` |
| Alocação de memória | `100 MB` (`DEFAULT_MEMORY_LIMIT = 64 MB` em `core.meta`) | `10 MB` | `1 GB` | `M302` |
| Tempo limite de execução | `30_000 ms` (30 s) | `5_000 ms` (5 s) | `300_000 ms` (5 min) | `M305` |

Uma `meta fn` pode inspecionar seus limites ativos em tempo de compilação por meio de `MetaRuntime` (`MetaRuntime.recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`) ou por estágio por meio de `StageInfo` (`stage_recursion_limit()`, `stage_iteration_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`).

Quando uma macro se aproxima de um orçamento de recursos, armazene subcomputações repetidas em cache com `MacroState.memo` / `MacroState.cache_set` em vez de depender de limites mais altos.

## Observabilidade {#observability}

Diagnósticos em tempo de compilação emitidos por meio de `CompileDiag` aparecem diretamente em `verum build`, `verum check` e no LSP, e `MetaBench` expõe temporizadores e contadores de memória em tempo de compilação dentro do código meta. Uma flag dedicada de CLI para despejar código-fonte expandido (como `--show-expansions`) não está implementada atualmente em `verum build` ou `verum check`.

## Veja também {#see-also}

- **[Tipos de macro](./macro-kinds)** — formas de derivação, atributo, função e declarativa.
- **[Quote e higiene](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder` e higiene baseada em conjuntos de escopos.
- **[Estagiamento](./staging)** — citação em N estágios, `lift` e referências entre estágios.
- **[API de fluxo de tokens](./token-api)** — `TokenStream`, `Token`, `Literal` e `MetaSpan`.
- **[Diagnósticos](./error-codes)** — todos os códigos `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446` e `W04xx` emitidos pelo subsistema meta.
