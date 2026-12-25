---
sidebar_position: 8
title: "Manipuladores de literais"
description: 'Literais com tag em tempo de compilação (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`), interpolação com tag (`${expr}`), `@tagged_literal` e `@interpolation_handler`.'
locale: "pt-br"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/pt-br/docs/language/meta/literal-handlers"
---

# Manipuladores de literais {#literal-handlers}

Verum valida literais específicos de domínio em tempo de compilação em vez de deixar consultas SQL, expressões regulares, datas, URIs, documentos JSON ou comandos shell como strings `Text` não verificadas.

A gramática (`grammar/verum.ebnf`) oferece suporte a:

- **Literais com tag** — `tag#"content"` (string simples com escapes) e `tag#"""content"""` (string multilinha bruta).
- **Literais interpolados com tag** — `tag#"prefix ${expr} suffix"` e `tag#"""... ${expr} ..."""`, combinando análise sintática de domínio em tempo de compilação com interpolação segura `${expr}`.
- **Strings de formatação e manipuladores de interpolação segura** — `f"..."` / `fmt"..."` integrados e manipuladores personalizados declarados com `@interpolation_handler("name")`.

## Por que manipuladores de literais {#why-literal-handlers}

```verum
// Sem literais com tag — Text simples, erros ficam para o tempo de execução:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Com literais com tag — analisados e validados em tempo de compilação:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Erros de sintaxe dentro de um literal com tag são relatados em tempo de compilação com o span de código-fonte do literal.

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

Aspas triplas `"""..."""` são strings multilinhas brutas (sem processamento de escape por barra invertida; escreva `""""` para uma aspa tripla literal) que ainda permitem interpolação `${expr}` em literais interpolados com tag:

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

### Literais com tag integrados fornecidos com o compilador {#built-in-tagged-literals-shipped-with-the-compiler}

O compilador pré-registra estes analisadores integrados de literais com tag em `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`):

| Tag(s) | Representação analisada | Descrição |
|--------|-------------------------|-----------|
| `d#`, `date#`, `datetime#` | `DateTime` (timestamp Unix) | Data / data-hora ISO 8601 (ex.: `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanossegundos) | Literal de duração (ex.: `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Expressão regular validada em tempo de compilação |
| `interval#` | `Interval` | Intervalo numérico com limites inclusivos/exclusivos (ex.: `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Matriz de ponto flutuante em ordem row-major (ex.: `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | URI / URL validada segundo a RFC 3986 |
| `email#` | `Email` | Endereço de e-mail validado |
| `uuid#`, `guid#` | `Uuid` | UUID validado e normalizado |
| `json#` | `Json` | Valor JSON validado em tempo de compilação |
| `xml#` | `Xml` | Documento XML validado em tempo de compilação |
| `yaml#`, `yml#` | `Yaml` | Documento YAML validado em tempo de compilação |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | SQL validado em tempo de compilação com tag de dialeto, slots de parâmetro `${expr}` e impressão digital da instrução de 64 bits |
| `sh#` | `ShellCmd` | Modelo de comando shell rebaixado para `core.shell.exec.sh()` com `${expr}` escapado automaticamente via `core.shell.escape.Escaper.posix` (`$unsafe{...}` ignora o escape dentro de `unsafe`) |

Além disso, `contract#"..."` é reconhecido na gramática para anotações de contratos de verificação formal.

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

:::note{title="Despacho atual para manipuladores `@tagged_literal` personalizados"}

As tags integradas listadas acima executam analisadores completos em tempo de compilação em `LiteralRegistry`. Manipuladores `@tagged_literal("tag")` definidos pelo usuário são validados e registrados em `LiteralRegistry` durante a Passagem 1, enquanto a invocação em tempo de compilação de funções manipuladoras Verum arbitrárias do usuário atualmente produz `ParsedLiteral::Custom` em vez de executar o corpo do usuário em linha.

:::

## Manipuladores de interpolação {#interpolation-handlers}

A interpolação de string integrada usa `f"Hello {name}"` (ou `fmt"..."`), formatando cada `{expr}` via `Display` com especificadores de formato opcionais (`{val:.2}`).

Para interpolação segura específica de domínio (como consultas parametrizadas ou marcação com escape automático), a Passagem 1 (`MetaRegistryPhase`) dá suporte a `@interpolation_handler("name")` em uma `meta fn` de dois parâmetros:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery.with_params(${lift(template.clone())}, List.from_slice($args))
    }
}
```

Para modelos de SQL e shell no código comum hoje, prefira as formas interpoladas com tag integradas `sql#"SELECT * FROM users WHERE id = ${id}"` e `sh#"ls -la ${dir}"`, que realizam análise sintática, parametrização e escape POSIX em tempo de compilação diretamente no compilador.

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
