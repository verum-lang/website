---
sidebar_position: 25
title: Literais com tag
description: "Literais tipados por domínio — sql#, json#, rx#, url#, d#, sh# e mais."
locale: "pt-br"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/pt-br/docs/language/tagged-literals"
---

# Literais com tag {#tagged-literals}

Os literais com tag de Verum anexam uma tag de domínio ao conteúdo de uma string para que o compilador atribua um tipo de domínio (`SqlQuery`, `Regex`, `Uri`, `Json`, `ShellCommand`, …) em vez de `Text` simples. A gramática permite qualquer identificador como tag, e cerca de quarenta tags nativas são reconhecidas pelo compilador imediatamente.

A grafia é sempre a mesma:

```verum
tag#"content"          // single-line — escapes processed
tag#"""content"""      // raw, multi-line — no escapes
```

:::warning{title="Escopo atual de validação e rebaixamento entre pipelines"}
O tratamento de literais com tag difere entre o pipeline padrão da CLI e o pipeline autônomo de expansão de macros:

- **Pipeline padrão `CompilationPipeline` da CLI (`verum check`, `verum run`, `verum build`)**:
  - **Verificações estruturais em tempo de análise sintática (`verum_fast_parser`)** executam apenas para `json#` (token inicial JSON válido e `{}` / `[]` / aspas balanceados) e `sh#` (aspas balanceadas e nenhuma barra invertida à direita fora de `${...}`). Todas as outras tags (`url#`, `ip#`, `d#`, `ver#`, `rx#`, `sql#`, …) são aceitas sem validação de conteúdo.
  - **A verificação de tipos (`verum_types`)** atribui a cada tag reconhecida seu tipo nominal (`Uri`, `IpAddr`, `DateTime`, `Version`, `Regex`, `SqlQuery`, `ShellCommand`, …), de modo que incompatibilidades de tipo são rejeitadas:

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    Corpos malformados em tags diferentes de `json#` e `sh#` não são rejeitados por `verum check`:

    ```verum
    fn main() {
        let a = url#"ht!tp:// not a url ??";
        let b = ip#"999.999.999.999";
        let c = d#"not-a-date";
        let e = ver#"not-a-version";
        let f = rx#"[unclosed";
        let g = sql#"!!! not sql @@@";
    }
    ```

  - **Geração de código (`verum_vbc`)**: **`sh#"..."`** é rebaixado diretamente para `core.shell.command.ShellCommand.new(...)` com escape POSIX automático em `${expr}` via `core.shell.escape.Escaper.posix` e interpolações explícitas `$unsafe{expr}` tanto no Nível 0 quanto no AOT de Nível 1. Outros literais com tag atualmente são rebaixados para constantes de string simples em tempo de execução.
- **`MacroExpansionPhase` + `LiteralRegistry` (`verum_compiler::api::compile_with_config`)**:
  Parsers completos de conteúdo em tempo de compilação para tags nativas (`d#`, `dur#`, `rx#`, `interval#`, `mat#`, `url#`/`uri#`, `email#`, `uuid#`/`guid#`, `json#`, `xml#`, `yaml#`/`yml#`, `sql#` + tags de dialeto e `sh#`) residem em `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`) e executam quando `MacroExpansionPhase` processa nós `LiteralKind::Tagged`. Consulte **[Manipuladores de literais](/pt-br/docs/language/meta/literal-handlers)** para a API de `LiteralRegistry` e a arquitetura de passagens.

Fora de `sh#"..."`, construa objetos de domínio em tempo de execução por meio do construtor de cada tipo da biblioteca padrão (por exemplo, `Regex.new`, `Url.parse` ou `Uuid.parse`) quando validação e métodos de domínio forem necessários em tempo de execução.
:::

## Por que literais com tag? {#why-tagged-literals}

Um `Text` simples não diz nada ao compilador sobre o domínio dos bytes que carrega. Literais com tag associam uma **tag de domínio**, um **tipo de resultado nominal** e (por meio de `LiteralRegistry`) um **parser em tempo de compilação**:

| Você escreve                           | Tipo nominal (`verum_types`) | Parser de `LiteralRegistry`                |
|----------------------------------------|------------------------------|--------------------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                       | Parser JSON (+ verificação estrutural em tempo de análise) |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                   | Parser de dialeto SQL                      |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                      | Validador de regex                         |
| `url#"https://example.com/path"`       | `Uri`                        | Parser de URI (RFC 3986)                   |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                   | Parser ISO-8601                            |
| `ip#"2001:db8::1"`                     | `IpAddr`                     | *(somente tipo; sem parser nativo)*        |
| `ver#"1.2.3-rc.4"`                     | `Version`                    | *(somente tipo; sem parser nativo)*        |

Atribuir tipos nominais distintos separa literais de domínio de `Text` não tipado durante a verificação de tipos, enquanto `LiteralRegistry` fornece os parsers em tempo de compilação usados em `MacroExpansionPhase`.

## O registro completo de tags {#the-full-tag-registry}

O parser rebaixa todo literal de código-fonte `tag#"..."` / `tag#"""..."""` (exceto `contract#`, que usa `LiteralKind::Contract`) para `LiteralKind::Composite`, e `verum_types` atribui os tipos nominais mostrados abaixo (`crates/verum_types/src/infer/env.rs`). Tags não reconhecidas recaem para `Text`, a menos que sejam tratadas por uma declaração `@tagged_literal` personalizada.

### Intercâmbio de dados {#data-interchange}

```verum
json#"..."     → Json            // basic structural check at parse time
json5#"..."    → Text            // not matched in Composite typing; falls back to Text
yaml#"..."     → Yaml            // alias: yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` verifica a estrutura básica de JSON em tempo de análise sintática (token inicial JSON válido e chaves, colchetes e aspas balanceados) e analisa JSON completo em `LiteralRegistry`:

```verum
let cfg = json#"""
    {
        "name": "verum",
        "features": [
            "refinement",
            "dependent"
        ]
    }
""";
```

`json5#` é reconhecida pela gramática de tags do lexer, mas a tabela de tipagem `Composite` do parser não lhe atribui um tipo nominal separado, portanto ela recai para `Text`. Prefira `json#` quando quiser tipagem nominal e verificações estruturais em tempo de análise sintática.

### Linguagens de consulta {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // alias: graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` atualmente atribui o tipo nominal não parametrizado `SqlQuery` a literais `sql#`. Em `LiteralRegistry`, o parser SQL (`sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#`) valida a sintaxe do dialeto, conta os slots de parâmetros `${expr}` e computa uma impressão digital (*fingerprint*) de instrução de 64 bits.

### Correspondência de padrões {#pattern-matching}

```verum
rx#"..."       → Regex           // aliases: re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // alias: jsonpath#
```

`LiteralRegistry` inclui um validador de regex em tempo de compilação para `rx#` e `regex#` (executado em `MacroExpansionPhase`). No pipeline padrão da CLI, `rx#"..."` atribui o tipo `Regex` sem validar nem compilar o padrão em um valor `Regex` em tempo de execução — consulte [Cookbook → Regex](/pt-br/docs/cookbook/regex) e [`text/regex`](/pt-br/docs/stdlib/text) para construir padrões executáveis com `Regex.new(...)`.

:::danger{title="Tipos nominais de tag vs declarações concretas em core/"}

Vários tipos de tag atribuídos por `verum_types` são nomes nominais simbólicos sem uma declaração `type` concreta correspondente em `core/`:

- **Declarados em `core/`**: `Regex`, `GlobPattern`, `JsonPath`, `JsonValue`, `TomlValue`, `PathBuf`, `Url`, `IpAddr`, `Uuid`, `Time`, `Duration`, `Interval`, `Matrix`, `Vector`, `Tensor`, `SemVer` e `ShellCommand` (note que `core.net.http.Version` é a enumeração de versão do protocolo HTTP em vez de um tipo de versão semântica).
- **Somente nominais (sem declaração de tipo concreta em `core/`)**: `CsvData`, `CypherQuery`, `DateTime`, `Email`, `GraphQLQuery`, `HtmlTemplate`, `MimeType`, `SparqlQuery`, `SqlQuery`, `Timezone`, `Uri`, `Urn`, `XPathExpr`, `Xml`, `Yaml`, `CssStyles`, `CidrRange`, `MacAddr`, `Hostname`, `Base64`, `HexBytes`, `PercentEncoded`, `LuaScript`, `Assembly`, `GeoCoord`, `ChemicalFormula` e `MusicNotation`.

Além disso, o verificador de tipos carrega duas tabelas de tags separadas: literais de código-fonte analisados como `LiteralKind::Composite` (`crates/verum_types/src/infer/env.rs`) usam `Uri`, `Json`, `Yaml`, `Xml`, `HtmlTemplate`, `CssStyles`, `Hostname`, `ChemicalFormula`, `MusicNotation` e `GeoCoord`, ao passo que `infer_tagged_literal_type` para `LiteralKind::Tagged` (`crates/verum_types/src/infer/modules.rs`) mapeia essas tags para `Url`, `JsonValue`, `YamlValue`, `XmlDocument`, `HtmlDocument`, `CssStylesheet`, `Host`, `Chemical`, `Musical` e `GeoPoint` (e também mapeia `json5#` para `JsonValue` e `ratio#` para `Ratio`). Como `url#"..."` no código-fonte segue o caminho `Composite`, ele é tipado como `Uri` em vez de `core.net.url.Url`.

Diferentemente das outras tags — que atualmente são rebaixadas para constantes de string simples em tempo de execução — **`sh#"..."` é rebaixado diretamente para `core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) com escape POSIX automático em `${expr}` via `Escaper.posix` e interpolações explícitas sem escape `$unsafe{expr}` tanto no Nível 0 quanto no AOT de Nível 1 (consulte [Modo script → literais `sh#`](/pt-br/docs/getting-started/script-mode#top-level-statements)). Para outros domínios em código executável, construa valores por meio do próprio construtor de cada tipo da biblioteca padrão (`Regex.new`, `Url.parse`, `Uuid.parse`, etc.).
:::

### Identificadores {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986 (`Url` in infer_tagged_literal_type)
uri#"..."      → Uri             // generic URI (`Url` in infer_tagged_literal_type)
email#"..."    → Email           // alias: mail#
path#"..."     → PathBuf         // file-system path
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // alias: guid#
urn#"..."      → Urn
```

### Temporais {#temporal}

```verum
d#"2026-04-17"                → DateTime   // aliases: date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // alias: duration#
tz#"Europe/Warsaw"            → Timezone   // alias: timezone#
```

Todos os literais `d#`, `date#`, `datetime#` e `dt#` atribuem o tipo nominal `DateTime`; use `time#` para `Time`, `dur#`/`duration#` para `Duration` e `tz#`/`timezone#` para `Timezone`.

### Redes {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 or v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // `Host` in infer_tagged_literal_type
```

### Versionamento, codificação {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // aliases: semver#, version#
b64#"SGVsbG8="                → Base64     // alias: base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // alias: percent#
```

### Estruturados {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // alias: matrix#
vec#"1, 2, 3"                 → Vector     // alias: vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // `Ratio` in infer_tagged_literal_type
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### Código / script {#code-script}

```verum
sh#"..."                      → ShellCommand  // aliases: shell#, bash#; POSIX-escaped `${expr}` + `$unsafe{expr}`
css#"..."                     → CssStyles     // alias: style# (`CssStylesheet` in infer_tagged_literal_type)
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // formal specification literal (`LiteralKind::Contract`)
```

### Científicos {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // aliases: chemical#, formula#
music#"C major"               → MusicNotation    // aliases: note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // `GeoPoint` in infer_tagged_literal_type
```

## Interpolação: `${expr}` dentro de literais com tag {#interpolation-expr-inside-tagged-literals}

Literais com tag oferecem suporte à interpolação de expressões com `${expr}` — um `$` isolado é literal.

Em `sh#"..."`, o gerador de código VBC rebaixa interpolações `${expr}` diretamente tanto no Nível 0 quanto no AOT de Nível 1, aplicando escape a cada valor interpolado por meio de `core.shell.escape.Escaper.posix` (enquanto `$unsafe{expr}` interpola texto sem escape explicitamente):

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

Em `sql#` e `json#`, `${expr}` marca posições de parâmetro ou de interpolação de valor para o parser de domínio:

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

```verum
let user = User { id: 42, email: "a@b" };

let payload = json#"""
    {
        "id":    ${user.id},
        "email": ${user.email},
        "admin": false
    }
""";
```

Observe que a extração de slots de parâmetros de `sql#` executa em `LiteralRegistry` (`MacroExpansionPhase`), enquanto no pipeline padrão da CLI apenas `sh#` realiza atualmente o rebaixamento completo em tempo de execução de `${expr}`.

## Aspas simples vs. aspas triplas {#single-vs-triple-quotes}

| Forma                | Escapes? | Multilinha? | Regra de fechamento de aspas |
|----------------------|----------|-------------|------------------------------|
| `tag#"..."`          | sim      | não         | `"` fecha o literal; escape aspas internas com `\"` |
| `tag#"""..."""`      | não      | sim         | `"` e `""` embutidas são literais; `N >= 3` aspas `"` consecutivas fecham com `N - 3` aspas finais literais |

Conteúdo entre aspas triplas é **bruto** — sem `\n`, sem `\t`. `"` simples e `""` duplas dentro do corpo não precisam de escape; uma sequência de três ou mais `"` consecutivas fecha o literal, retendo `N - 3` aspas ao final do conteúdo:

```verum
let quoted = rx#""""bar"""";    // pattern is "bar" (4 closing quotes -> 1 literal " + """)
```

A interpolação (`${expr}`) funciona tanto na forma simples quanto na forma tripla.

## Tags personalizadas {#custom-tags}

Manipuladores de literais com tag definidos pelo usuário são declarados anexando `@tagged_literal("tag")` a uma `meta fn` de um único parâmetro com um tipo de retorno explícito:

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // parse KDL at compile time and emit tokens constructing a KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Regras impostas durante a Passagem 1 (`MetaRegistryPhase`):

1. O manipulador **deve** carregar `@tagged_literal("tag")` em uma `meta fn`.
2. Ele **deve** receber exatamente um parâmetro (o conteúdo do literal) e declarar um tipo de retorno explícito.
3. Erros de validação são relatados via `CompileDiag.emit_error(...)` (ou `@error(...)` em posição de expressão).

Consulte **[Manipuladores de literais](/pt-br/docs/language/meta/literal-handlers)** para o status completo de registro e despacho (`ParsedLiteral::Custom` vs parsers nativos de `LiteralRegistry`).

## Literais com tag no sistema de tipos {#tagged-literals-in-the-type-system}

O tipo nominal de um literal com tag compõe-se com refinamentos e declarações `const`:

```verum
// Refined value:
let even: Int { self % 2 == 0 } = 42;

// Tagged literal with its nominal type:
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## Interação com `@verify` {#interaction-with-verify}

Ao verificar código que faz correspondência com expressões regulares, construa uma `Regex` compilada com `Regex.new(...)` e chame `.is_match(text)` (`Text.matches` é um iterador de substrings, não um predicado de regex):

```verum
mount core.text.regex.Regex;

@verify(formal)
fn route(req: Request, users_re: &Regex) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if users_re.is_match(p) => user_handler(req),
        _ => Response.not_found(),
    }
}
```

## Gramática {#grammar}

Da [referência da gramática](/pt-br/docs/reference/grammar-ebnf):

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## Veja também {#see-also}

- **[Sintaxe](/pt-br/docs/language/syntax#tagged-literals)** — a superfície léxica.
- **[Manipuladores de literais](/pt-br/docs/language/meta/literal-handlers)** — `LiteralRegistry`, `@tagged_literal` e `@interpolation_handler`.
- **[Metaprogramação](/pt-br/docs/language/meta/overview)** — programação em tempo de compilação e registro multipassagem.
- **[`text/regex`](/pt-br/docs/stdlib/text)** — a API `Regex`.
- **[Segurança](/pt-br/docs/guides/security)** — interpolação segura e defesa contra injeção.
