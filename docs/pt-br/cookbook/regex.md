---
title: Correspondência de expressões regulares
description: Expressões regulares com core.text.regex — match, find, captures, replace, split e sintaxe suportada.
locale: "pt-br"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/pt-br/docs/cookbook/regex"
---

# Regex {#regex}

Expressões regulares em Verum vivem em `core.text.regex`. Construa um padrão
compilado com `Regex.new(pattern)`, que valida a sintaxe e compila uma única vez um
programa de correspondência reutilizável `RxProg`, retornando `Result<Regex, RegexError>`.

:::caution{title="Use Regex.new em vez de literais rx# em código executável"}

O literal marcado `rx#"..."` passa na verificação de tipos como `Regex`, mas é rebaixado para uma constante
`Text` simples em tempo de execução em vez de chamar `Regex.new`. Chamar `.find` em
um literal `rx#"..."`, portanto, despacha para `Text.find` (procurando no
padrão pelo texto alvo), e `.is_match` falha em tempo de execução.

Construa sempre padrões com `Regex.new` em código executável:

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

Para a gramática léxica de literais marcados, veja
[language/tagged-literals](/pt-br/docs/language/tagged-literals#pattern-matching).
:::

## Início rápido {#quick-start}

Compile expressões regulares com `Regex.new` e verifique correspondências contra
strings de entrada:

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## Correspondência básica {#basic-match}

`is_match` testa se o padrão casa em qualquer lugar do `Text` de entrada.
Ancore com `^` e `$` para exigir correspondência da string inteira.

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // true se a linha contém "error"
    let _b = at_start.is_match(line.clone());  // true se a linha começa com "error"
    let _c = at_end.is_match(line.clone());    // true se a linha termina com "error"
    Result.Ok(exact.is_match(line))            // true apenas se a linha for igual a "error"
}
```

## Find — primeira correspondência {#find-first-match}

`find` retorna `Maybe<Text>` contendo a primeira substring correspondente, ou
`Maybe.None` quando nenhuma correspondência existe:

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## Capturas {#captures}

`captures` executa o padrão sobre `text` e retorna `Maybe<List<Text>>` para
a primeira correspondência:

- `caps[0]` — a correspondência inteira.
- `caps[i]` (para `i >= 1`) — o *i*-ésimo grupo de captura posicional (baseado em 1).
- Grupos opcionais que não participaram aparecem como valores `Text` vazios (`""`).

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // ex.: "2026"
        let month = caps[2];  // ex.: "04"
        let day = caps[3];    // ex.: "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## Capturas nomeadas {#named-captures}

Grupos de captura nomeados (`(?<name>...)` e `(?P<name>...)`) são rejeitados pelo
parser de padrões. O motor suporta apenas grupos de captura posicionais, com o grupo
`0` sendo a correspondência inteira e `1..N` os grupos entre parênteses lidos por índice a partir
da `List<Text>` retornada por `captures`.

## Iterar todas as correspondências {#iterate-all-matches}

`find_all` varre toda a entrada avidamente e retorna todas as correspondências
não sobrepostas como uma `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` expõe nove métodos: `new`, `is_match`, `find`, `find_all`,
`captures`, `replace`, `replace_all`, `split` e `as_str`. Tanto `find_all`
quanto `split` alocam uma `List<Text>` avidamente, e `captures` retorna grupos apenas para
a primeira correspondência. Para extrair grupos de captura para cada correspondência, execute `find_all`
e chame `captures` em cada substring correspondente.

## Substituir {#replace}

`replace` reescreve a primeira correspondência e `replace_all` reescreve todas as
correspondências não sobrepostas. Ambos aceitam um `Text` de substituição que suporta
referências reversas posicionais indexadas em 1 (`$1`, `$2`, ...):

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### Lógica de substituição personalizada {#custom-replacement-logic}

`Regex` fornece apenas substituição baseada em string (`replace` e `replace_all`);
não há callback de substituição baseado em closure. Para reescritas computadas por correspondência,
itere sobre as correspondências retornadas por `find_all` (ou `captures`) e monte
a string de saída em código Verum.

## Dividir {#split}

`split` particiona a entrada em cada correspondência e retorna uma `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## Validando strings de entrada {#validating-input-strings}

`Text.matches` itera ocorrências literais de `Text` em vez de avaliar um
predicado de expressão regular, e a verificação de refinamento em tempo de compilação não
descarrega chamadas arbitrárias de função em tempo de execução em predicados. Valide strings
estruturadas nas fronteiras do programa construindo um `Regex` com `Regex.new` e
testando `is_match`:

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## Sintaxe de padrão e flags suportadas {#supported-pattern-syntax-and-flags}

O parser de padrões em `core.text.regex_engine` aceita:

- Literais e literais escapados (`\.`, `\$`, `\\`, `\n`, `\t`, `\r`).
- Classes de caracteres `[a-z]` e classes negadas `[^...]` com intervalos e
  escapes dentro da classe.
- Classes abreviadas ASCII `\d`, `\w`, `\s` e suas negações `\D`, `\W`, `\S`.
- `.` casando qualquer byte exceto `\n`.
- Quantificadores gananciosos `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` sobre qualquer átomo,
  incluindo grupos de captura (com semântica de captura da última repetição e
  proteção contra repetição de largura zero).
- Alternância `|` no nível superior e dentro de grupos (mais à esquerda primeiro).
- Âncoras de linha `^` e `$`.
- Grupos de captura posicionais `(...)`.

Construções malformadas ou não suportadas retornam `Result.Err(RegexError)` informando
o deslocamento de byte onde o parsing parou.

:::caution{title="Flags em linha não são suportadas"}

Diretivas de flags em linha (`(?i)`, `(?m)`, `(?s)`, `(?x)`, `(?-u)`) são rejeitadas
por `Regex.new`:

| Padrão | Resultado |
|---|---|
| `(?i)hello` | `Result.Err` (rejeitado) |
| `(?m)^start` | `Result.Err` (rejeitado) |
| `(?s).` | `Result.Err` (rejeitado) |
| `(?x)a b` | `Result.Err` (rejeitado) |
| `(?-u)\d+` | `Result.Err` (rejeitado) |
| `hello` | `Result.Ok` (corresponde) |

Para correspondência sem distinção entre maiúsculas e minúsculas, normalize o caso da entrada antes de testar ou
enumere alternativas em uma classe de caracteres como `[Hh]ello`.
:::

## Suporte a Unicode {#unicode-support}

O motor de regex em Verum puro é **orientado a bytes** e suas classes abreviadas
(`\d`, `\w`, `\s`, `\D`, `\W`, `\S`) são **somente ASCII**. Classes de propriedades
Unicode (`\p{...}`, `\P{...}`) são rejeitadas por `Regex.new`, e `.` casa qualquer
byte único diferente de `\n`.

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

Para correspondência não ASCII, faça correspondência com literais explícitos ou normalize/classifique
caracteres antes de chamar o motor de regex.

## Grupos não capturantes {#non-capturing-groups}

Grupos não capturantes `(?:...)` são rejeitados pelo parser de padrões. Use grupos
comuns entre parênteses `(...)` para agrupar alternâncias ou quantificadores quando você
não precisar do valor capturado:

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## Lookaround {#lookaround}

Asserções de lookahead e lookbehind (`(?=...)`, `(?!...)`, `(?<=...)`,
`(?<!...)`) são rejeitadas por `Regex.new`. Expresse o contexto ao redor como parte da
correspondência e extraia o grupo de captura interno, ou divida a verificação em duas
correspondências.

## Notas de desempenho {#performance-notes}

- **Compilado uma vez em `Regex.new`.** `Regex.new` analisa o padrão uma vez em um
  programa interno `RxProg`; cada método toma `&self.program` emprestado sem
  reanalisar. Construa valores `Regex` uma vez e reutilize-os em buscas
  repetidas.
- **Complexidade de retrocesso (backtracking).** O motor é um analisador por backtracking com
  tempo exponencial no pior caso em padrões com quantificadores aninhados ou ambíguos.
  Evite executar padrões não confiáveis ou quantificadores aninhados sobre entradas não confiáveis.
- **Correspondência ASCII orientada a bytes.** As classes abreviadas casam intervalos de bytes ASCII.
- **Prefira operações literais de `Text`.** Ao verificar uma substring ou prefixo
  fixo, prefira `Text.contains`, `Text.starts_with` ou `Text.ends_with` em vez de
  construir uma expressão regular.

## Armadilhas {#pitfalls}

### Escape de metacaracteres {#metacharacter-escaping}

Dentro de literais de string comuns (`"..."`), barras invertidas seguem as regras de escape
de string, então escapes de regex exigem barras invertidas duplas (`"\\d+"`, `"\\s+"`,
`"\\."`).

### Ancoragem {#anchoring}

- `Regex.new("\\d+")` casa dígitos **em qualquer lugar** da string.
- `Regex.new("^\\d+$")` casa **apenas** quando a string inteira é composta por dígitos.
- `Regex.new("^\\d+")` casa apenas quando dígitos aparecem no início.

### Formatos estruturados {#structured-formats}

Não faça parsing de HTML, JSON ou SQL aninhados com expressões regulares. Use parsers
dedicados ou os decodificadores estruturados da biblioteca padrão para gramáticas recursivas.

### Quantificadores gananciosos {#greedy-quantifiers}

Quantificadores (`*`, `+`, `?`, `{m,n}`) são gananciosos — `"<.+>"` casa do
primeiro `<` até o último `>` em `"<a><b>"`. Em vez disso, restrinja a classe de caracteres,
como `"<[^>]+>"`.

## Veja também {#see-also}

- **[language/tagged-literals](/pt-br/docs/language/tagged-literals)** — sintaxe
  léxica de literais marcados, incluindo `rx#`.
- **[`stdlib/text`](/pt-br/docs/stdlib/text)** — operações de `Text` e `Regex`.
- **[Validação](/pt-br/docs/cookbook/validation)** — padrões de validação na fronteira.
- **[Padrões de refinamento](/pt-br/docs/cookbook/refinements)** — tipos de refinamento para
  valores de domínio validados.
