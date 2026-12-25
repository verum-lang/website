---
sidebar_position: 25
title: Literais com tag
description: "Literais validados em tempo de compilação — sql#, json#, rx#, url#, d# e mais."
locale: "pt-br"
canonicalId: "language/tagged-literals"
canonicalSha256: "5e6bc2e21c7a3f0a"
slug: "/pt-br/docs/language/tagged-literals"
---

# Literais com tag {#tagged-literals}

Os literais com tag de Verum são a ponte entre uma cadeia de bytes e um
valor fortemente tipado e validado em tempo de compilação. A gramática permite qualquer
identificador como tag; cerca de quarenta tags são reconhecidas nativamente pelo compilador
e produzem tipos reais (`SqlQuery`, `Regex`, `Uri`, …) em vez
de `Text`.

A grafia é sempre a mesma:

```verum
tag#"content"          // single-line — escapes processed
tag#"""content"""      // raw, multi-line — no escapes
```

O compilador atribui a cada literal com tag seu próprio **tipo** em tempo de análise sintática —
essa metade funciona, e é a metade que importa para capturar um `Uri`
usado onde um `Int` era esperado.

:::warning{title="O conteúdo não é validado"}
Conteúdo claramente inválido é aceito por **toda** tag. A sonda inteira consiste em três arquivos e acompanha esta
afirmação para que você possa executá-la novamente:

```verum
// bad.vr — every literal below is nonsense for its tag
fn main() {
    let a = url#"ht!tp:// not a url ??";
    let b = ip#"999.999.999.999";
    let c = d#"not-a-date";
    let e = ver#"not-a-version";
    let f = rx#"[unclosed";
    let g = sql#"!!! not sql @@@";
    print("done");
}
```

`verum check bad.vr` encerra com código **0** sem nenhum diagnóstico. Substituir cada
literal por um bem-formado também encerra com 0, o que por si só não
provaria nada — um verificador que ignorasse o arquivo também responderia 0 duas vezes.
Portanto, a sonda inclui um terceiro arquivo que DEVE falhar:

```verum
// mustfail.vr — the control
fn main() {
    let a = url#"https://example.com/path";
    let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    print("done");
}
```

```
verum check mustfail.vr
error<E400>: Type mismatch: expected 'Int', found 'Uri'
# exit 101
```

Esse controle cumpre dois papéis. Ele mostra que o verificador realmente lê este arquivo,
e mostra que a tag DE FATO atribui um tipo ao literal — `Uri`, não `Text`.
O tipo é atribuído; apenas o conteúdo passa sem exame. Logo, um literal malformado
não é um erro de compilação hoje; planeje o tratamento da falha no ponto em que você
consome o valor.
:::

## Por que literais com tag? {#why-tagged-literals}

Um `Text` simples não diz nada ao compilador sobre o formato dos bytes
que carrega. Literais com tag associam uma **gramática** e um **tipo de resultado**:

| Você escreve                           | Você obtém         | Validado por                   |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`             | parser JSON5 relaxado          |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | gramática SQL                  |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | compilador de regex            |
| `url#"https://example.com/path"`       | `Uri`              | parser de URL (RFC 3986)       |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | parser ISO-8601                |
| `ip#"2001:db8::1"`                     | `IpAddr`           | parser IPv4/IPv6               |
| `ver#"1.2.3-rc.4"`                     | `Version`          | parser de versionamento semântico |

A propriedade importante: um valor malformado **não pode existir** em um programa
Verum. Validadores executam antes que qualquer código seja gerado.

## O registro completo de tags {#the-full-tag-registry}

A gramática agrupa tags por categoria. Toda categoria listada abaixo é
aceita pelo compilador; tags personalizadas recorrem a macros definidas pelo usuário.

### Intercâmbio de dados {#data-interchange}

Tipos de resultado, verificados ao passar cada literal onde um `Int`
é exigido e ler o tipo que o compilador informa:

```verum
json#"..."     → Json
json5#"..."    → Text            // NOT a distinct type — see below
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#` é o caso atípico: produz `Text` comum, portanto é um alias apenas
na grafia e não carrega nenhuma da disciplina de tipos das demais. Se
você quiser a ajuda do verificador, escreva `json#`.

`json#` implementa uma gramática **relaxada** — próxima de JSON5:

```verum
let cfg = json#"""
    {
        name: "verum",       // unquoted keys
        features: [
            "refinement",
            "dependent",     // trailing comma ok
        ],
        /* block comments ok */
        quoted_ok: 'single quotes too',
    }
""";
```

O exemplo de gramática relaxada acima mostra *para que serve* a tag; observe pelo
aviso no topo desta página que o conteúdo não é de fato verificado
contra essa gramática hoje, de modo que um corpo que não seja JSON algum também
compila.

### Linguagens de consulta {#query-languages}

```verum
sql#"..."      → SqlQuery        // SQL-92 with common extensions
gql#"..."      → GraphQLDoc      // alias: graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

Literais SQL participam da *tipagem estruturada de consultas*: o compilador
infere os tipos dos parâmetros e o formato da linha de resultado a partir das
variáveis de vinculação da consulta.

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### Correspondência de padrões {#pattern-matching}

```verum
rx#"..."       → Regex           // alias: re#, regex#
glob#"..."     → GlobPattern     // shell-style globbing
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

Literais de expressão regular são validados em tempo de compilação. Eles **não** são compilados
em uma regex — veja o quadro de perigo em
[cookbook/regex](/pt-br/docs/cookbook/regex), que mede o que `rx#"..."`
realmente faz hoje. Sua API pública é
[`text/regex`](/pt-br/docs/stdlib/text).

:::danger{title="Dez das dezoito formas nesta página nomeiam um tipo que não existe"}

Censo de todos os tipos declarados em `core/`, com comentários
removidos para que um nome dentro de um comentário não seja confundido com uma declaração:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # nothing
```

Ausentes: `csv` → `CsvData`, `cypher` → `CypherQuery`, **`d`/`date` →
`DateTime`**, `email` → `Email`, `gql` → `GraphQLQuery`, `mime` →
`MimeType`, `sparql` → `SparqlQuery`, `sql` → `SqlQuery`, `urn` →
`Urn`, `xpath` → `XPathExpr`.

Presentes e utilizáveis como tipos: `Regex`, `GlobPattern`, `JsonPath`,
`JsonValue`, `PathBuf`, `Url`, `Uuid`, `Duration` e `ShellCommand`.
Diferentemente das outras tags — que atualmente armazenam uma string simples em tempo de execução, de modo que chamadas
de método despacham contra `Text` — **`sh#"..."` é rebaixado diretamente para
`core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) com escape POSIX
automático em `${expr}` via `Escaper.posix` e interpolações explícitas sem escape
`$unsafe{expr}` tanto no Nível 0 quanto no AOT de Nível 1 (veja
[Modo script → Literais `sh#`](/pt-br/docs/getting-started/script-mode#top-level-statements)).
Para as outras tags, a página de regex documenta o comportamento atual como string simples.

As duas metades do compilador também discordam sobre `url#`: uma tabela
diz `Url`, outra diz `Uri`, e `Uri` não é declarado em lugar algum — o
verificador relatará um método ausente "for type `Uri`" em um tipo que
não existe.

Exceto por `sh#"..."`, trate o registro de tags abaixo como a superfície pretendida e
construa valores tipados por meio do próprio construtor de cada tipo ao executar código.
:::

### Identificadores {#identifiers}

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // generic URI (superset of URL)
email#"..."    → EmailAddress    // RFC 5321 local+domain
path#"..."     → Path            // file-system path, platform-aware
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### Temporais {#temporal}

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

Aliases: `date#`, `time#`, `datetime#`. O compilador desambigua
`d#"..."` inspecionando o conteúdo — nenhum tipo explícito é necessário.


### Redes {#networking}

```verum
ip#"192.168.1.1"              → IpAddress    // v4 or v6
ip#"2001:db8::1"             → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"      → MacAddress
host#"api.example.com"       → HostName
```

### Versionamento, codificação {#versioning-encoding}

```verum
ver#"1.2.3"                  → SemVer        // alias: semver#
b64#"SGVsbG8="               → Bytes         // base64-validated
hex#"deadbeef"               → Bytes
pct#"Hello%20World"          → Text          // percent-encoded → Text
```

### Estruturados {#structured}

```verum
mat#"1 2; 3 4"               → Matrix        // row-major matrix
vec#"1, 2, 3"                → Vector
interval#"[0, 1)"            → Interval
ratio#"3/4"                  → Ratio
tensor#"..."                 → Tensor
```

### Código / script {#code-script}

```verum
sh#"..."                     → ShellCommand  // POSIX-escaped `${expr}` + `$unsafe{expr}` splice
css#"..."                    → CssDoc
lua#"..."                    → LuaScript
asm#"..."                    → AsmBlock
contract#"..."               → Contract      // formal spec
```

### Científicos {#scientific}

```verum
chem#"H2O"                   → ChemFormula
music#"C major"              → MusicExpr
geo#"POINT(-74.006 40.7128)" → GeoShape      // WKT
```

## Interpolação: `${expr}` dentro de literais com tag {#interpolation-expr-inside-tagged-literals}

Literais com tag suportam interpolação de expressões com substituição
**segura contra captura**. O escape é sempre `${expr}` — um `$` isolado é literal.

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

O SQL gerado é **parametrizado** — não ocorre concatenação de strings.
`${table}` é interpretado pelo validador SQL como uma posição de identificador;
`${id}` é inferido como um parâmetro. É assim que literais com tag neutralizam
injeções: o validador, não o programador, decide onde as interpolações são seguras.

Para JSON:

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

O validador JSON exige interpolações `${...}` em posições onde um valor JSON
é esperado; interpolar bytes brutos em uma posição de chave é um erro:

```verum
// Error: ${user.field_name} at a JSON key position
let bad = json#"{\"${user.field_name}\": 1}";
```

## Aspas simples vs. aspas triplas {#single-vs-triple-quotes}

| Forma                | Escapes? | Multilinha? | Regra de duplicação para `"""` |
|----------------------|----------|-------------|--------------------------------|
| `tag#"..."`          | sim      | não         | n/d                            |
| `tag#"""..."""`      | não      | sim         | `""""...""""`                  |

Conteúdo entre aspas triplas é **bruto** — sem `\n`, sem `\t`. O único escape é
a regra das aspas quádruplas: `"""` dentro do conteúdo é escrito como `""""`.

```verum
let literal = rx#""""bar"""";   // regex that matches the string bar"""
```

A interpolação (`${expr}`) funciona tanto na forma simples quanto na forma tripla.

## Tags personalizadas {#custom-tags}

O registro de tags é fechado para os validadores do compilador, mas aberto para
código de usuário. Uma macro definida pelo usuário (`meta fn foo`) cujo nome corresponda a uma
tag desconhecida intercepta o literal em tempo de análise sintática:

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // parse KDL at compile time, emit a KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Regras para tags personalizadas:

1. A macro **deve** ser declarada como `meta fn` e retornar um `TokenStream`.
2. O nome da macro é a tag.
3. O corpo recebe o conteúdo do literal como um `tt` (*token tree* — bytes
   UTF-8 brutos encapsulados).
4. Erros de validação são relatados via `@error(...)`; a compilação é
   abortada com o diagnóstico da macro.

## Literais com tag no sistema de tipos {#tagged-literals-in-the-type-system}

O tipo de resultado de um literal com tag interage com o sistema de tipos completo:

```verum
// Refined tagged literal:
let even: Int { self % 2 == 0 } = 42;

// A regex with refined length (compile-time):
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// Tagged literals as const context:
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

Refinamentos sobre o resultado são verificados após a validação.

## Interação com `@verify` {#interaction-with-verify}

Literais com tag são particularmente valiosos para código verificado por SMT:

```verum
@verify(formal)
fn route(req: Request) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if p.matches(rx#"/api/v1/users/\d+") => user_handler(req),
        _ => Response.not_found(),
    }
}
```

A expressão regular é compilada uma única vez em tempo de verificação. O mecanismo SMT
raciocina sobre o conjunto de padrões, e não sobre strings arbitrárias.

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

- **[Sintaxe](/pt-br/docs/language/syntax#tagged-literals)** — o registro léxico.
- **[Metaprogramação](/pt-br/docs/language/meta/overview)** — definindo tags personalizadas.
- **[`text/regex`](/pt-br/docs/stdlib/text)** — a API `Regex`.
- **[Segurança](/pt-br/docs/guides/security)** — literais com tag como defesa
  contra injeção.
