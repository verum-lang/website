---
sidebar_position: 8
title: "Manipuladores de literais"
description: 'Literais com tag (sql#"...", rx#"...", json#"...", sh#"..."), analisadores LiteralRegistry, interpolação com tag (${expr}), @tagged_literal e @interpolation_handler.'
locale: "pt-br"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/pt-br/docs/language/meta/literal-handlers"
---

# Manipuladores de literais {#literal-handlers}

A arquitetura de manipuladores de literais do Verum separa literais específicos de domínio — consultas SQL, expressões regulares, datas, URIs, documentos JSON e comandos shell — de strings `Text` não tipadas por meio de tipos nominais de domínio e analisadores em tempo de compilação no `LiteralRegistry`.

A gramática (`grammar/verum.ebnf`) oferece suporte a:

- **Literais com tag** — `tag#"content"` (string simples com escapes) e `tag#"""content"""` (string multilinha bruta).
- **Literais interpolados com tag** — `tag#"prefix ${expr} suffix"` e `tag#"""... ${expr} ..."""`, combinando tags de domínio com interpolação `${expr}`.
- **Strings de formatação e manipuladores de interpolação segura** — `f"..."` / `fmt"..."` integrados e manipuladores personalizados declarados com `@interpolation_handler("name")`.

:::warning{title="Escopo do pipeline: MacroExpansionPhase vs CLI padrão"}

A análise sintática completa em tempo de compilação por meio de `LiteralRegistry::parse_literal` é executada na `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`) ao processar nós `LiteralKind::Tagged`.

O `CompilationPipeline` padrão da CLI (`verum check`, `verum run`, `verum build`) **não** invoca `LiteralRegistry::parse_literal` atualmente: ele executa verificações estruturais básicas em tempo de análise para `json#` e `sh#` (`verum_fast_parser`), atribui tipos nominais de tag em `verum_types` e rebaixa `sh#` diretamente para `core.shell.command.ShellCommand.new(...)` com escape POSIX (`Escaper.posix`), sem validar o conteúdo de outras tags. Consulte **[Literais com tag](/pt-br/docs/language/tagged-literals)** para a tabela completa de tipos da CLI padrão e o comportamento de rebaixamento.

:::

## Início rápido {#quick-start}

Use literais de formatação integrados (`f"..."`) e literais inteiros tipados
(`0xFF_u8`) verificados diretamente pelo compilador:

```verum
fn main() {
    let label = "verum";
    let version = 5;
    let formatted = f"{label}-v{version}";
    assert_eq(formatted, "verum-v5");
    assert_eq(0xFF_u8, 255_u8);
    print(f"meta-literals ok: {formatted}");
}
```

## Por que manipuladores de literais {#why-literal-handlers}

```verum
// Text simples — sem tipo de domínio:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Literais com tag — tipos nominais de domínio, com analisadores em LiteralRegistry:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Quando a `MacroExpansionPhase` invoca `LiteralRegistry::parse_literal`, erros de sintaxe dentro de um literal com tag suportado são relatados em tempo de compilação com o span de código-fonte do literal.

## Literais com tag {#tagged-literals}

Sintaxe (`grammar/verum.ebnf`):

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### Forma multilinha {#multi-line-form}

Aspas triplas `"""..."""` são strings multilinhas brutas (sem processamento de escape por barra invertida; `"` e `""` embutidos são literais, e uma sequência de `N >= 3` aspas consecutivas fecha o literal com `N - 3` aspas literais finais) que ainda permitem interpolação `${expr}` em literais interpolados com tag:

```verum
let payload = json#"""
{
    "user": "${user_name}",
    "active": true
}
""";

let query = sql#"""
    SELECT id, name
    FROM users
    WHERE id = ${user_id}
      AND active = true
""";
```

### Literais com tag integrados em `LiteralRegistry` {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`) pré-registra estes analisadores integrados de literais com tag para a `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`):

| Tag(s) | Variante `ParsedLiteral` | Descrição |
|--------|--------------------------|-----------|
| `d#`, `date#`, `datetime#` | `DateTime` (timestamp Unix) | Data / data-hora ISO 8601 (ex.: `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanossegundos) | Literal de duração (ex.: `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Validador de expressões regulares |
| `interval#` | `Interval` | Intervalo numérico com limites inclusivos/exclusivos (ex.: `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Matriz de ponto flutuante em ordem row-major (ex.: `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | Analisador de URI / URL segundo a RFC 3986 |
| `email#` | `Email` | Analisador de endereço de e-mail |
| `uuid#`, `guid#` | `Uuid` | Analisador de UUID normalizado |
| `json#` | `Json` | Analisador de JSON (também verificado estruturalmente em tempo de análise na CLI padrão) |
| `xml#` | `Xml` | Analisador de documento XML |
| `yaml#`, `yml#` | `Yaml` | Analisador de documento YAML |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | Analisador de SQL com tag de dialeto, slots de parâmetro `${expr}` e impressão digital da instrução de 64 bits |

Duas tags adicionais são tratadas fora de `LiteralRegistry::register_builtin_handlers()`:

- **`sh#`**: não é pré-registrada na tabela de manipuladores de `LiteralRegistry` (apesar de possuir um ramo `ParsedLiteral::ShellCmd`); na geração de código VBC (`verum_vbc`), é rebaixada diretamente para `core.shell.command.ShellCommand.new(...)` com `${expr}` escapado automaticamente via `core.shell.escape.Escaper.posix` (`$unsafe{...}` ignora o escape).
- **`contract#"..."`**: reconhecida na gramática para anotações de contratos de verificação formal.

### Registrando um manipulador `@tagged_literal` personalizado {#registering-a-custom-taggedliteral-handler}

Manipuladores personalizados de literais com tag são registrados na Passagem 1 (`MetaRegistryPhase`) anexando `@tagged_literal("tag")` a uma `meta fn`. A fase de registro valida que o manipulador:

1. É declarado como uma `meta fn`.
2. Aceita **exatamente um parâmetro** (o texto literal).
3. Declara um tipo de retorno explícito.

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;

@tagged_literal("semver")
public meta fn parse_semver(content: Text) -> SemVer
    using [CompileDiag]
{
    match SemVer.parse(&content) {
        Result.Ok(v) => v,
        Result.Err(err) => {
            CompileDiag.emit_error(
                f"invalid semver literal: {err}",
                MetaSpan.call_site(),
            );
            SemVer.zero()
        }
    }
}
```

:::note{title="Despacho atual para manipuladores @tagged_literal integrados e personalizados"}

Na `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`), as tags integradas listadas acima executam seus analisadores em tempo de compilação no `LiteralRegistry` para nós `LiteralKind::Tagged`, enquanto manipuladores `@tagged_literal("tag")` definidos pelo usuário são validados e registrados durante a Passagem 1 e atualmente produzem `ParsedLiteral::Custom` em vez de executar o corpo Verum do usuário em linha.

No `CompilationPipeline` padrão da CLI (`verum check`, `verum run`, `verum build`), `LiteralRegistry::parse_literal` não é invocado: literais com tag recebem tipos nominais em `verum_types`, verificações estruturais básicas em tempo de análise são executadas para `json#` e `sh#`, e `sh#` é rebaixado diretamente para `ShellCommand.new(...)`. Consulte **[Literais com tag](/pt-br/docs/language/tagged-literals)**.

:::

## Manipuladores de interpolação {#interpolation-handlers}

A interpolação de string integrada usa `f"Hello {name}"` (ou `fmt"..."`), formatando cada `{expr}` via `Display` com especificadores de formato opcionais (`{val:.2}`).

Para interpolação segura específica de domínio (como consultas parametrizadas ou marcação com escape automático), a Passagem 1 (`MetaRegistryPhase`) dá suporte a `@interpolation_handler("name")` em uma `meta fn` de dois parâmetros:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

public type SqlQuery is {
    template: Text,
    params:   List<Text>,
};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery {
            template: ${lift(template.clone())},
            params: List.from_slice($args),
        }
    }
}
```

Em código executável no pipeline padrão da CLI, `sh#"ls -la ${dir}"` é rebaixado diretamente para `ShellCommand.new(...)` com escape POSIX automático em `${expr}` tanto no Nível 0 quanto em AOT de Nível 1; a análise sintática de slots de parâmetro de `sql#"SELECT * FROM users WHERE id = ${id}"` é executada no `LiteralRegistry` sob a `MacroExpansionPhase` (fora da `MacroExpansionPhase`, use APIs de consulta parametrizada em `core.database` ao executar consultas em tempo de execução).

## Anotações de segurança do linter (`@safe` / `@unsafe`) {#linter-safety-annotations-safe-unsafe}

O linter meta (`crates/verum_compiler/src/meta/linter/`) analisa manipuladores `meta fn` — incluindo manipuladores de interpolação — em busca de riscos de injeção e segurança (injeção de SQL, injeção de comando, travessia de caminho, concatenação ou formatação sem escape de entradas externas):

- `@safe` afirma que o manipulador passa por todas as verificações de segurança do linter meta; se um padrão inseguro for encontrado, o linter emite um erro rígido.
- `@unsafe` marca um manipulador que emite intencionalmente entrada sem escape; locais de chamada emitem avisos.
- Um manipulador não anotado com padrões inseguros detectados recebe um aviso e é marcado automaticamente como `@unsafe`.

## Literais compostos e adaptativos ao contexto {#composite-and-context-adaptive-literals}

A gramática (`grammar/verum.ebnf` §1.5.4) também define produções sintáticas para literais compostos (`ident#"..."`, `ident#(...)`, `ident#[...]`, `ident#{...}`) e literais simples adaptativos ao contexto (`#RRGGBB` / `#RRGGBBAA` literais de cor hexadecimais, `@ident`, `$ident`). Atributos de registro personalizados como `@suffixed_literal` ou `@context_adaptive_literal` não fazem parte do registro de atributos do compilador; use os literais com tag integrados acima ou construtores tipados comuns (`Duration.from_millis(500)`, `Money.from_cents(...)`) para unidades de domínio.

## Veja também {#see-also}

- **[Literais com tag (página da linguagem)](/pt-br/docs/language/tagged-literals)** — guia voltado ao usuário sobre a sintaxe de literais de Verum.
- **[Tipos de macro](./macro-kinds)** — como os manipuladores de literais se encaixam entre as quatro formas de macro.
- **[API de fluxo de tokens](./token-api)** — `TokenStream`, `Literal`, `MetaSpan` e `CompileDiag`.
- **[Modelo de compilação](./compilation-model)** — registro da Passagem 1 e regras da sandbox.
- **[Diagnósticos](./error-codes)** — códigos de erro meta e recomendações do linter.
