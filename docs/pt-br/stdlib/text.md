---
sidebar_position: 3
title: texto
description: Text, Char, strings de formato, regex, literais marcados, dobramento de caixa, TextBuilder, representações numéricas de texto.
status: partial
status_detail: "As APIs de texto e caractere possuem cobertura parcial no interpretador e em código nativo. Os controles de módulos cobertos incluem texto central, caracteres, dobramento de caixa, o construtor, formatação, expressões regulares, literais marcados, bytes, copy-on-write e armazenamento. A formatação numérica e casos de regressão em processo compartilhado mantêm limitações."
status_defects:
  - area: "texto"
    summary: "Restam duas marcações e ambas aparecem apenas quando vários testes compartilham um processo: ordenação por meio de uma comparação que retorna Less e um fold que constrói uma string formatada. Nenhuma se reproduz em um programa isolado."
  - area: "caractere"
    summary: "Duas sondas são mantidas para uma comparação ASCII sem distinção de caixa e para uma classificação de categoria geral."
  - area: "numérico"
    summary: "decimal é o módulo mais frágil da árvore — a negação em um receptor inteiro não é despachada, e as falhas subsequentes decorrem disso. bigint está completo."
locale: "pt-br"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/pt-br/docs/stdlib/text"
---

# `core.text` — texto UTF-8, Char, formatação, regex {#core-text-utf-8-text-char-formatting-regex}

> **Legenda de status.** Veja o [sistema de selos de status da stdlib](/pt-br/docs/stdlib/overview#stdlib-status-badge-system).
>
> O receptor Text é o tipo mais utilizado na biblioteca padrão depois de `Int`,
> portanto qualquer defeito em Text se propaga amplamente. A suíte de conformidade em
> `core-tests/text/` fixa cada comportamento da API pública com `@test`, cada
> lei algébrica com `@property`/varreduras exaustivas, cada integração entre
> módulos da stdlib com `@test` e cada defeito ativo com um teste de regressão
> marcado com `@ignore`. Quando um defeito é corrigido, remover o `@ignore` deve
> fazer o teste passar imediatamente.

`Text` é o tipo de string UTF-8 de Verum: mutável no local via `&mut`, com
armazenamento inline para valores curtos (*small-string storage*). Seus campos no
código-fonte são `{ptr: &unsafe Byte, len: Int, cap: Int}`. O runtime também
rastreia a posse do armazenamento; a capacidade por si só não identifica o
alocador nem permite liberar o buffer. Esses campos não definem uma ABI
externa portável.

- **Posicionamento de anel (`core/rings.toml`):** `text.text`, `text.char` e `text.binary64` (análise IEEE 754 decimal para binary64) ficam no **Anel 0 (`primitive`)**, e `Text` é reexportado automaticamente por `core.prelude`. O guarda-chuva `core.text` junto com `format`, `regex`, `builder`, `case_fold`, `tagged_literals` e `numeric` ficam no **Anel 2 (`data`)**.
- **Caminho de mount:** `Text` está disponível sem mount; monte auxiliares adicionais de `core.text.{...}`, `core.text.prelude.*` ou submódulos específicos (`core.text.regex`, `core.text.builder`, `core.text.case_fold`, `core.text.numeric.*`).

### Escolhendo uma API de texto {#choosing-a-text-api}

| Necessidade | API / Submódulo | Por quê |
|---|---|---|
| Strings UTF-8 gerais | `Text` (`core.prelude`) | Mutação no local via `&mut`, armazenamento inline para strings curtas, fatiamento UTF-8 completo e iteradores |
| Montagem incremental em laços | `TextBuilder` (`core.text.builder`) | Buffer pré-alocado que evita realocações quadráticas ao anexar |
| Correspondência e extração de padrões | `Regex` (`core.text.regex`) | Motor de expressões regulares em Verum puro, agnóstico de nível |
| Interpolação e formatação personalizada | `f"..."` / `core.text.format` | Literais de formato em tempo de compilação, além de `Formatter`, conversão de base e auxiliares `Display`/`Debug` |
| Comparação ASCII sem distinção de maiúsculas/minúsculas | `core.text.case_fold` | Dobramento e comparação ASCII `NOCASE` compatíveis com SQLite |
| Strings numéricas de precisão arbitrária | `core.text.numeric.{bigint, decimal, rational}` | Inteiros exatos (`BigInt`), decimais (`Decimal`, `BigDecimal`) e racionais |

## Início rápido {#quick-start}

```verum
mount core.text.builder.TextBuilder;
mount core.text.regex.Regex;

fn main() {
    let mut b = TextBuilder.with_capacity(32);
    b.push(&"hello, ");
    b.push(&"verum");
    let greeting = b.into_text();

    let re = Regex.new("v[a-z]+").unwrap();
    assert_eq(re.find(greeting), Maybe.Some("verum".clone()));
}
```

### Conversões em um relance {#text-conversions}

| De → Para | Expressão idiomática | Notas |
|---|---|---|
| `Text` → `&Text` | `&s` (ou `&"literal"`) | Empréstimo com cópia zero; exigido por parâmetros `&Text` |
| `Text` → `&[Byte]` | `s.as_bytes()` | Fatia de bytes UTF-8 sem alocação |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | Valida UTF-8 |
| Concatenação repetida → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | Evita realocações quadráticas em laços |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | Análise verificada retornando `Result` |
| Inteiros / decimais de precisão arbitrária | `core.text.numeric.{bigint, decimal}` | `BigInt` (`complete`) e `Decimal` |

| Arquivo | O que contém | Status |
|---|---|---|
| [`text.vr`](#text) | API UTF-8 de `Text`, iteradores (`Chars`, `ByteIter`, `CharIndices`, `Lines`, `TextMatches`, `TextMatchIndices`), `Utf8Error`, `Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | Classificação de `Char`, codificação UTF-16, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `TextAlignment`, `Sign`, `FmtResult`, `DebugStruct`/`Tuple`/`List`/`Map`, `WriteError`/`WriteErrorKind`, `LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`, `int_to_text`/`int_to_text_radix`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — sete operações no motor em Verum puro (`regex_engine.vr`), agnóstico de nível | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | Validadores em tempo de execução `validate_json` / `validate_sql` / `validate_uri` | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (`NOCASE` apenas ASCII do SQLite) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — construção incremental de strings | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `modular` | **stable / partial** (`BigInt`, `modular`, `Rational`: stable; `Decimal`, `BigDecimal`: partial) — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Vocabulário de status — compartilhado com o inventário de conformidade (`core-tests/INVENTORY.md`); cada linha de módulo acima e em [Conformidade e limitações conhecidas](#conformance-defects) aponta diretamente para a pasta da sua suíte de conformidade:

| Status | Significado |
|---|---|
| **complete** | Tudo o que **stable** exige, além do patamar de cobertura que o inventário de conformidade estabelece para sua nota máxima: leis algébricas fixadas por testes de propriedade, integração entre módulos da stdlib verificada e os achados de auditoria do módulo concluídos ou encaminhados. Um módulo **stable** é promovido a **complete** quando esses itens são entregues — os dois termos não são sinônimos. |
| **stable** | Todo método público é testado quanto à conformidade. Leis algébricas são fixadas por testes de propriedade exaustivos ou de amplo domínio. A integração entre módulos da stdlib é verificada. Interpretador e AOT concordam em cada teste. Seguro para depender em produção. |
| **partial** | Um subconjunto da API pública é testado em conformidade e estável. O restante é exercitado em `regression_test.vr` por meio de testes marcados com `@ignore` que fixam os defeitos específicos que bloqueiam a cobertura. A superfície de API não ignorada é segura; todo o resto está documentado por módulo em "Conformidade e limitações conhecidas". |
| **regression-only** | O módulo é bloqueado por defeitos de nível de linguagem ou de partes anteriores da stdlib. Os testes da API pública ainda não passam — existem apenas regressões com `@ignore` para fixar o formato dos bugs. Evite em produção até a promoção. |
| **undocumented** | A documentação nesta referência é autoritativa, mas o módulo ainda não passou pela suíte de conformidade `core-tests/`. A página atual é um retrato aproximado do código-fonte; ela pode divergir do comportamento em tempo de execução. |
| **unverified** | A suíte de conformidade não foi executada contra este módulo, portanto nada em sua linha constitui uma medição. Distinto de **undocumented**: o módulo ESTÁ roteado para `core-tests/`, mas nenhum resultado foi registrado desde a verificação de atividade que passou a exigir um. |

`Text` implementa: `Clone`, `Drop`, `PartialEq`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Unpin`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&Text>`, `From<Char>`,
`FromStr` (e `FromStr` para todo tipo primitivo via `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Construção {#construction}

```verum
let s: Text = "hello";                 // literal estático (cap = 0)
let s2 = Text.new();                   // vazio
let s3 = Text.with_capacity(64);       // pré-aloca; len() == 0
let s4 = Text.try_with_capacity(1024); // equivalente falível
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // apelido para from_utf8 (apelido de compatibilidade)
let s6 = Text.from_utf8_lossy(bytes);  // substitui UTF-8 malformado por U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD em substitutos não pareados
let s9 = Text.from_char('A');          // Text de um único caractere
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // literal de formato
```

### Comprimento e capacidade {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` conta os bytes UTF-8 inicializados, incluindo bytes NUL embutidos.
`char_count()` conta valores escalares Unicode. `as_bytes()` empresta os bytes
inicializados. A capacidade sobressalente e o terminador NUL final ficam fora dessa visualização.

#### Rastreamento de capacidade {#capacity-tracking}

`capacity()` é o número de bytes que o armazenamento atual pode conter. Um valor
de texto fixo relata seu comprimento em bytes. `Text.with_capacity(n)` produz texto
vazio com espaço para pelo menos `n` bytes quando `n` é positivo. Solicitações não
positivas produzem texto vazio com capacidade zero.

Anexar além da capacidade reservada faz crescer o mesmo valor de texto. Por exemplo,
inserir os bytes de `a` e `b` em `Text.with_capacity(1)` deixa o valor igual a
`"ab"` com comprimento de dois bytes.

`Text.try_with_capacity(n)` relata falhas de alocação por meio de `AllocError`.
Quando adicionar o terminador causaria estouro, ela retorna
`AllocError.CapacityOverflow { requested: n }` antes de alocar.
`Text.with_capacity(n)` entra em pânico em caso de falha de alocação.

Uma cópia própria preserva os bytes inicializados. A capacidade sobressalente pertence
ao buffer específico. Use `reserve` na cópia quando ela precisar de espaço para mais bytes.

A cópia nativa pressupõe um registro `Text` ativo e válido com seu buffer de suporte;
ela não valida ponteiros inseguros arbitrários. Locais e parâmetros próprios usam
limpeza tipada com posse de armazenamento fornecida pela operação alocadora.
Atribuições a locais próprios e campos de registro liberam seu armazenamento anterior;
bytes literais em pool permanecem compartilhados. A recuperação completa em todos os
contêineres e saídas excepcionais ainda não foi verificada. Veja
[copiando valores próprios](../language/references.md#copying-owned-values).

### Indexação (baseada em bytes e caracteres) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // byte bruto
s.char_at(byte_idx)  -> Maybe<Char>            // caractere começando em byte_idx
s.nth_char(n)        -> Maybe<Char>            // n-ésimo escalar Unicode
s.byte_index_of_char(n) -> Maybe<Int>          // deslocamento em bytes do n-ésimo caractere
s.is_char_boundary(idx) -> Bool                // ponto seguro de divisão em bytes
```

`Text` **não** é indexado por caractere — `s[i]` seria ambíguo sobre UTF-8
e não é fornecido deliberadamente.

### Iteração {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (divide em '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — veja abaixo
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — veja abaixo
s.to_chars()     -> List<Char>     // atalho de coleta para lista, MATERIALIZADO
```

A lista contém um elemento por valor escalar Unicode, na ordem da origem. Por exemplo, `"Aλ🙂".to_chars()` produz `['A', 'λ', '🙂']`. Texto vazio produz uma lista vazia.

:::danger{title="matches e match_indices retornam VAZIO no Nível 0"}
Verificado, e trata-se de uma resposta incorreta em vez de uma falha fatal:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // executa zero vezes
```

Conduzir o iterador manualmente mostra o primeiro `next()` já respondendo
`Maybe.None`, enquanto as duas etapas que seu corpo executa — `slice` e depois
`find` — ambas têm sucesso quando escritas no ponto de chamada do mesmo
programa. Portanto, um chamador que conta ocorrências obtém zero e segue adiante.

Use `find` em um laço, avançando após cada correspondência, até que isso seja corrigido.
:::

`lines`, `matches` e `match_indices` produzem `Text` PRÓPRIO, não `&Text` —
`Lines.next` retorna `Maybe<Text>`. Cada linha é uma nova alocação, de modo que
dividir um arquivo grande em linhas aloca o custo do arquivo novamente. O
receptor é `&self` e permanece emprestado pelo tempo de vida do iterador; são
os ITENS que são próprios.

Os quatro tipos centrais de iteradores (`Chars`, `ByteIter`, `CharIndices`, `Lines`)
implementam `Iterator`, `IntoIterator` e `FusedIterator`; `TextMatches`
e `TextMatchIndices` implementam `Iterator` e `IntoIterator`.

### Fatiamento {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // intervalo em bytes
s.substring(start_byte, end_byte) -> Text      // intervalo em bytes (delega para slice)
s.split_at(mid: Int) -> (Text, Text)           // divisão por byte
```

`slice(start_byte, end_byte)` valida tanto o intervalo em bytes (`0 <= start <= end <= s.len()`) quanto os limites de caracteres UTF-8 em ambas as extremidades, entrando em pânico se qualquer índice estiver fora dos limites ou cair dentro de um ponto de código multibyte:

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### Predicados {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // todo caractere satisfaz is_numeric
s.is_alphabetic() -> Bool              // todo caractere satisfaz is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // todo caractere satisfaz is_whitespace; "" → false
s.is_blank() -> Bool                   // vazio ou apenas espaços em branco
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### Busca {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // primeiro índice em bytes (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // último índice em bytes
s.find_char(ch: Char) -> Maybe<Int>            // primeiro byte do caractere
s.index_of(needle: &Text) -> Maybe<Int>        // apelido para find
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // contagem sem sobreposição
s.count_matches(pattern: &Text) -> Int         // apelido de count
```

### Divisão {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // partes DA DIREITA PARA A ESQUERDA
s.rsplitn(n: Int, sep: &Text) -> List<Text> // da direita para a esquerda; o restante
                                            //   não dividido é o ÚLTIMO elemento
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // mantém o separador
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // apelido de split_whitespace
s.lines() -> Lines
```

> **Contrato de ordem de `rsplit`.**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]` e
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]` — a ordem padrão da indústria
> da direita para a esquerda, fixada pelos controles `regression_z_rsplit*` em
> `core-tests/text/text/regression_test.vr`.

### Aparamento e remoção de prefixos/sufixos {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // único Char sem alocar um Text de 1 caractere
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(rest) em caso de correspondência, None caso contrário
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // rest em caso de correspondência, self caso contrário
s.remove_suffix(suffix: &Text) -> Text
```

### Conversão de caixa {#case-conversion}

```verum
s.to_uppercase() -> Text                       // Unicode completo
s.to_lowercase() -> Text
s.to_upper() -> Text                           // apelido
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // mais rápido; apenas ASCII
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // primeiro caractere em maiúscula
s.to_title_case() -> Text                      // cada palavra com inicial maiúscula
s.swapcase() -> Text                           // maiúscula↔minúscula
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // no local, &mut self
s.make_ascii_lowercase()
```

> **Conversão de caixa no local.** `make_ascii_*` é implementado como
> reconstrução e atribuição (`*self = self.to_ascii_*()`), o que está correto
> para todas as formas de `Text` (valor inline SSO, literal estático, registro no heap).
> A cobertura distingue cada representação por meio de
> `regression_z_make_ascii_*` (uma guarda por classe de representação).

### Substituição {#replacement}

`Text.replace` busca da esquerda para a direita e avança para além de cada correspondência.
Por exemplo, `"ababa".replace(&"aba", &"X")` retorna `"Xba"`. Um padrão vazio
preserva a entrada. Se o alocador rejeitar o tamanho do texto de substituição,
a chamada dispara um pânico de alocação.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // todas as correspondências
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### Mutação (`&mut self`) {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | Anexa dígitos decimais com sinal ao buffer atual. |
| `s.push_byte(b: Byte)` | pressupõe contexto UTF-8 válido |
| `s.push_str(other: &Text)` |  |
| `s.insert(idx: Int, ch: Char)` |  |
| `s.insert_str(idx: Int, other: &Text)` |  |
| `s.truncate(new_len: Int)` |  |
| `s.clear()` |  |
| `s.pop() -> Maybe<Char>` |  |
| `s.remove(idx: Int) -> Char` |  |
| `s.retain(predicate: fn(Char) -> Bool)` |  |
| `s.reserve(additional: Int)` |  |
| `s.shrink_to_fit()` |  |
| `s.shrink_to(min_capacity: Int)` |  |

### Preenchimento e centralização {#padding-centering}

`pad_left`, `pad_right` e `pad_center` medem a largura em valores escalares
Unicode. Cada posição de preenchimento comporta um `Char` completo. Preencher `é7` à
esquerda até a largura quatro com `界` produz `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // alinha à direita, preenche à esquerda
s.pad_right(width: Int, fill: Char) -> Text    // alinha à esquerda, preenche à direita
s.pad_start(width: Int, fill: Char) -> Text    // apelido para pad_left
s.pad_end(width: Int, fill: Char) -> Text      // apelido para pad_right
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // preenchimento numérico com zeros
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size espaços
```

### Concatenação / Junção / Repetição / Inversão {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // por escalar Unicode
```

### Análise e conversão {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // entra em pânico se inválido
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // consome
s.encode_utf16() -> List<Int>
```

`parse_float()` aceita um decimal completo com sinal, com ponto e expoente
opcionais. Ele arredonda para o valor binary64 mais próximo, escolhendo o
significando par em um ponto médio exato. Por exemplo, `"0.75"` é representado
exatamente e `"5e-324"` arredonda para o menor subnormal positivo. Valores além
do limiar de estouro arredondam para infinito com sinal.

`to_float()` lê um prefixo decimal após espaços em branco iniciais. Por exemplo,
`"  +.75tail".to_float()` retorna `0.75`. A mesma entrada gera um
`ParseError` com `parse_float()`.

`FromStr` é implementado para `Int`, `Int8`, `Int16`, `Int32`, `Int128`,
`UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128`, `Float`, `Float32`,
`Bool` e o próprio `Text` (`Int64`/`ISize`, `USize` e `Float64`
herdam `FromStr` por meio de seus aliases de coerência de protocolo
`Int`, `UInt64` e `Float`).

### Construção (incremental) {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // via AddAssign

// Concatenação intensa: prefira TextBuilder (veja abaixo)
```

### Armadilhas {#pitfalls}

- **índice em bytes ≠ índice em caracteres** — `s.find(&"…") -> Maybe<Int>` retorna um
  deslocamento em bytes. Fatiar por um deslocamento em caracteres exige `byte_index_of_char`
  ou `char_indices()`.
- **O armazenamento de literais é compartilhado** — `truncate` cria armazenamento próprio antes
  de encurtar um valor respaldado por literal. Ele preserva fronteiras de caracteres UTF-8
  e rejeita comprimentos negativos. `clear` usa a mesma operação de truncamento.
- **Inserção / remoção em um Text mutável** — métodos de inserção e remoção de
  caracteres que envolvem desreferência de `&mut Char` têm limitações conhecidas
  em alguns caminhos de despacho; prefira `TextBuilder` ou construção baseada em fatias
  ao construir strings incrementalmente.

### Tipos de erro {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // implementa Display, Debug, Eq
public type Utf16Error is { index: Int };              // implementa Display, Debug, Eq
public type ParseError is { public message: Text };    // implementa Display, Debug, Eq
```

---

## `Char` {#char}

`Char` é um valor escalar Unicode (até `U+10FFFF`, excluindo
substitutos).

### Classificação ASCII {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Classificação Unicode {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### Conversão {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // Unicode completo
c.make_ascii_uppercase()                                        // &mut self, no local
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### Codificação UTF-8 / UTF-16 {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3 ou 4
c.len_utf16() -> Int                 // 1 ou 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // retorna os bytes escritos
c.encode_utf16(buf: &mut [Int])  -> Int     // retorna as unidades de código escritas
```

### Categorias Unicode {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` retorna uma das 30 categorias definidas pelo Unicode 17.0.
Por exemplo, `'ǅ'` é uma letra em caixa de título (`GeneralCategory.Lt`), e `'Ⅻ'` é um
número-letra (`GeneralCategory.Nl`). A categoria `Cs` descreve pontos de código
substitutos, que estão fora do intervalo de valores válidos de `Char`.
[Dados Unicode General_Category](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Letra
    | Mn | Mc | Me                                // Marca
    | Nd | Nl | No                                // Número
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // Pontuação
    | Sm | Sc | Sk | So                           // Símbolo
    | Zs | Zl | Zp                                // Separador
    | Cc | Cf | Cs | Co | Cn;                     // Outro
```

Predicados de grupo (`public pure fn`): `is_letter()`, `is_mark()`,
`is_number()`, `is_punctuation()`, `is_symbol()`, `is_separator()`,
`is_other()`. Implementa `Debug`.

### `CharPattern` — protocolo de predicado de caractere {#charpattern-character-predicate-protocol}

`CharPattern` é implementado por `Char` (corresponde a si mesmo), `fn(Char) -> Bool`
(predicado arbitrário), `AnyChar` (construído a partir de `char_any_of(&[c1, c2, ...])`)
e `CharRange` (construído a partir de `char_range(start, end)`).

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // apelido
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Testando caracteres individuais com CharPattern:
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches recebe &Text; use trim_matches_char para um único Char:
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## Strings de formato — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // formato Debug
let hex = f"{byte:02X}";                 // hexadecimal maiúsculo de 2 caracteres
let pct = f"{ratio:.2%}";                // porcentagem com 2 casas decimais
let pad = f"{name:>20}";                 // alinhado à direita com largura 20
let lz  = f"{n:05}";                     // preenchido com zeros, largura 5
```

### Gramática de especificadores de formato {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Campo | Valores |
|---|---|
| `fill` | qualquer caractere (padrão: espaço) |
| `align` | `<` esquerda, `>` direita, `^` centro |
| `sign` | `+` sempre, `-` apenas negativos (padrão), espaço para espaço inicial |
| `#` | forma alternativa (`0x` para hex, `0b` para binário, ...) |
| `0` | preenchimento numérico com zeros |
| `width` | inteiro; ou `*` para ler do próximo argumento |
| `precision` | inteiro; controla dígitos de ponto flutuante / truncamento de string |
| `type` | `?` Debug, `x`/`X` hex, `o` octal, `b` binário, `e`/`E` científica, `%` porcentagem |

### Exemplos {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // trunca para 5 caracteres
```

---

## Formatação {#formatting-write}

:::note{title="Protocolo Write de coletor de bytes"}
`core.text.format` não define um protocolo `Write` separado — [`core.io.protocols.Write`](/pt-br/docs/stdlib/io) é o protocolo único de coletor de bytes em toda a biblioteca padrão. `core.text.format` fornece `WriteError` / `WriteErrorKind`, reexporta os tipos canônicos de formatação de `core.base.protocols` e define protocolos especializados de formatação numérica e auxiliares de impressão.
:::

### `WriteError` e `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` e `WriteError.buffer_full()` são construtores públicos.
`WriteErrorKind` e `WriteError` implementam ambos `PartialEq`, `Eq`, `Display` e `Debug`.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // padrão Left
public type Sign is Minus | Plus | Space;                 // padrão Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    public fill: Char,
    public align: TextAlignment,
    public sign: Sign,
    public width: Maybe<Int>,
    public precision: Maybe<Int>,
    public alternate: Bool,
    public format_type: Maybe<Char>,
};
```

| Operação | Resultado |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Alinhamento à esquerda, preenchimento com espaço, sinal de menos para números negativos e saída inteira decimal. |
| `spec.with_width(w)` | Define a largura mínima do campo. |
| `spec.with_precision(p)` | Define a precisão. |
| `spec.with_align(a)` | Seleciona alinhamento à esquerda, à direita ou centralizado. |
| `spec.with_fill(c)` | Seleciona o caractere de preenchimento. |
| `spec.zero_padded()` | Seleciona alinhamento à direita e preenchimento com zeros. |
| `spec.with_type(t)` | Seleciona a base numérica inteira com `'b'`, `'o'`, `'x'` ou `'X'`. |
| `spec.alternate_form()` | Inclui o prefixo da base, mesmo para zero. |

Cada construtor retorna a especificação atualizada. Por exemplo, um formatador que usa
`FormatSpec.new().with_type('x').alternate_form()` escreve `0x0` para zero e
`-0x8000000000000000` para `Int.MIN`.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

O receptor em toda implementação de `Display` / `Debug` (`TextFormatter` é um apelido para `Formatter`, definido em `core.base.protocols` e reexportado por `core.text.format`). `Formatter` fornece métodos inerentes de escrita (`write_str`, `write_char`, `write_bytes`, `write_int`, `write_float`), acessadores de especificação (`width`, `precision`, `align`, `fill`, `alternate`) e construtores estruturados de depuração (`debug`, `debug_struct`, `debug_tuple`, `debug_list`, `debug_map`).

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### Protocolos de formatação especializados {#specialized-formatting-protocols}

`core.text.format` define seis protocolos especializados de formatação para representações numéricas alternativas:

| Protocolo | Especificador de formato | Método | Implementação embutida |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

Funções de conveniência de formatação em `core.text.format`:

```verum
int_to_text(n: Int) -> Text                      // decimal; trata Int.MIN com segurança
int_to_text_radix(n: Int, radix: Int) -> Text    // base 2..=36, dígitos minúsculos
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // precisão padrão 6
format_upper_exp(value: &Float) -> Text          // precisão padrão 6
```

### Auxiliares de depuração {#debug-helpers}

Um construtor toma seu destino emprestado até que a formatação termine. Use `field` para
uma estrutura ou tupla, `entry` para uma lista ou mapa e `finish()` para escrever a
representação. A ordem dos membros é a ordem em que você adicionou os valores.

| Construtor | Membros | Exemplo de saída |
|---|---|---|
| `DebugStruct` | Campos rotulados | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Campos posicionais | `Pair(12, 7)` |
| `DebugList` | Valores | `[start, a, bc]` |
| `DebugMap` | Pares chave/valor | `{left: 1, right: 2}` |

Por exemplo, uma função pode receber um construtor de tupla mutável e formatar ambas
as coordenadas por meio de suas implementações de `Debug`.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Crie o construtor com `let mut fields = out.debug_tuple("Pair")` e passe
`&mut fields` e as duas coordenadas para `pair_fields`.

`DebugList.entries` aceita um `Iterator` cujo item implementa `Debug`.
Construtores de mapa formatam cada chave antes de seu valor. Quando um membro retorna um
`FormatError`, o construtor preserva esse erro, ignora os membros subsequentes
e o retorna a partir de `finish()`. O destino retém seu texto anterior.
Em caso de sucesso, o formatador de destino aplica sua especificação de formato ativa
a cada componente que escreve.

### Funções de impressão (exigem `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // pura
format_debug_text(s: &Text) -> Text                   // pura; Text entre aspas/escapado
format_display<T: Display>(value: &T) -> Text         // pura
dbg<T: Debug>(value: T) -> T                          // imprime em stderr e repassa o valor
```

`FmtResult` é `Result<(), FormatError>` — o tipo de retorno canônico de
`Display.fmt` e `Debug.fmt_debug`.

### Constantes do módulo e `core.text.prelude` {#module-constants-and-core-text-prelude}

Definidas em `core/text/mod.vr`:

```verum
public const SSO_CAPACITY: Int = 23;                // capacidade inline em bytes para small-string
public const MAX_UTF8_BYTES: Int = 4;               // máximo de bytes UTF-8 por Char
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

Para arquivos que fazem formatação intensa e saída em stdout/stderr, `mount core.text.prelude.*;` traz `Text`, `Chars`, `print`, `println`, `eprint`, `eprintln`, `dbg`, `Formatter` e `FormatSpec` para o escopo em um único mount.

---

## Regex {#regex}

`Regex.new(pattern)` compila um padrão uma única vez. Ela retorna `Result<Regex, RegexError>`. Um erro de análise relata o deslocamento em bytes onde a análise parou. Mantenha o valor `Regex` para pesquisar múltiplos textos ou aplicar várias operações ao mesmo texto.

| Método | Resultado | Significado |
|--------|-----------|-------------|
| `is_match(text)` | `Bool` | Se existe uma correspondência |
| `find(text)` | `Maybe<Text>` | Primeira correspondência |
| `find_all(text)` | `List<Text>` | Todas as correspondências sem sobreposição |
| `replace(text, replacement)` | `Text` | Substitui a primeira correspondência |
| `replace_all(text, replacement)` | `Text` | Substitui todas as correspondências |
| `split(text)` | `List<Text>` | Segmentos de texto entre correspondências |
| `captures(text)` | `Maybe<List<Text>>` | Correspondência completa seguida das capturas numeradas |
| `as_str()` | `Text` | Padrão original |

### Motor {#engine}

Todas as sete operações de correspondência tomam emprestado o mesmo programa compilado. O [motor de correspondência é escrito em Verum](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

O motor suporta os seguintes construtos.

| Recurso | Notas |
|---------|-------|
| literais, `\.` `\$` `\\` `\n` `\t` `\r` | literais escapados |
| `[a-z]`, `[^…]` | intervalos + escapes dentro de classes |
| `\d \w \s` / `\D \W \S` | semântica ASCII |
| `.` | qualquer byte exceto `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | ganancioso, sobre QUALQUER átomo incl. grupos |
| `(…)` | capturas posicionais; quantificadores de grupo usam a captura da última repetição |
| `a\|b` (nível superior e agrupado) | alternância leftmost-first |
| `^` `$` | âncoras |

O motor utiliza retrocesso (backtracking). Repetições ambíguas podem levar tempo exponencial no comprimento da entrada.

### Sintaxe de substituição {#replacement-syntax}

Ambos os métodos de substituição interpretam `$0` como a correspondência completa, `$1`, `$2` e números subsequentes como grupos de captura, e `$$` como um cifrão literal. Eles consomem todos os dígitos decimais consecutivos em um número de grupo. Um grupo ausente ou que não participou contribui com uma string vazia. Um cifrão seguido por texto comum, como `$x`, permanece literal.

### Grupos de captura {#capture-groups}

```verum
mount core.text.regex.Regex;

fn main() {
    let regex = Regex.new("(ab)+").unwrap();
    let groups = regex.captures("xabab").unwrap();
    assert_eq(groups[0], "abab");
    assert_eq(groups[1], "ab");
    assert_eq(regex.replace_all("abxab", "($1)"), "(ab)x(ab)");
}
```

Um grupo que não participou contribui com uma string vazia.

---

## Literais marcados {#tagged-literals}

Validadores em tempo de compilação e em tempo de execução para literais de string marcados.
Marcadores reconhecidos (cada um compila para uma verificação em tempo de execução
`validate_<tag>(literal_text)`; pânico em `false`):

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (escape por padrão)
url#"https://example.com/search?q=${q}"        // → Url (codificado para URL)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### Validadores em tempo de execução {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // deve iniciar com { } / [ ] / " "
public fn validate_sql(s: Text)  -> Bool   // deve iniciar com SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH (insensível a maiúsculas);
public fn validate_uri(s: Text)  -> Bool   // deve conter ://;
```

Esses validadores são verificações de **formato estrutural**, não analisadores completos —
eles rejeitam entradas obviamente malformadas, mas não garantem
validade sintática. Para validação completa, passe o valor por um
analisador específico (`json.parse(&t)`, `sql.parse(&t)`, ...).

Marcadores desconhecidos tornam-se definidos pelo usuário via `@meta_macro` — veja
[metaprogramação](/pt-br/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Construção incremental de texto sem alocações repetidas. Respaldado por um
único buffer `Text` crescente; O(1) amortizado por byte.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // anexa '\n'

let s = b.build();                       // clona o buffer (construtor reutilizável)
let s2 = b.into_text();                  // consome o construtor
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // anexa text + '\n'
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // clona
b.into_text() -> Text                      // consome
b.clone()     -> TextBuilder
```

Implementa `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## Comparação com dobramento de caixa {#case-folded-comparison}

Dobramento de caixa para subconjunto ASCII — corresponde à semântica de
colação `NOCASE` documentada do SQLite. Bytes não-ASCII passam sem alteração; para
dobramento de caixa Unicode completo (`CaseFolding.txt`, status = C+S+T), adicione o
pacote `cog.verum.collation-icu`.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Dobramento
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// Comparação — não aloca; byte a byte sem distinção de caixa
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Função | Comportamento |
|--------|---------------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; identidade caso contrário |
| `fold_byte_ascii(b)` | Variante em byte — chamador pré-verificou ASCII (`b < 0x80`) |
| `fold_text_ascii(s)` | Minúsculas ASCII na string inteira; não-ASCII intocado |
| `compare_ascii_nocase(a, b)` | `Ordering` — lexicográfica sobre os bytes dobrados |
| `equal_ascii_nocase(a, b)` | Igualdade booleana, saída antecipada |

Usado por `core.database.sqlite.native.l2_record.collation.NOCASE`,
que é a colação que a porta nativa do SQLite expõe de fábrica.

---

## Representações numéricas de texto {#numeric-text-representations}

Cinco submódulos sob `core.text.numeric` (consulte [`core.text.numeric`](./decimal.md) para a referência completa):

| Módulo | Tipo | Propósito |
|---|---|---|
| `decimal` | `Decimal` *(campos privados `coefficient`, `scale`)* | Precisão fixa (escala 0..=18, coeficiente `Int` de 64 bits com sinal). Codec PG `NUMERIC`. Cargas de trabalho financeiras. |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | Inteiro com sinal de precisão arbitrária (blocos na base `10^9`, little-endian). |
| `bigdecimal` | `BigDecimal` *(campos privados `coefficient`, `scale`)* | Irmão de Decimal com coeficiente BigInt. Escala até 1024. |
| `rational` | `Rational` *(campos privados `numerator`, `denominator`)* | Aritmética racional exata em forma canônica reduzida (MDC euclidiano). |
| `modular` | (funções livres) | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

Cobertura de protocolos padrão em `core.text.numeric`:

- `Decimal` implementa `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` e `Ord`.
- `RoundingMode` implementa `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` e `Eq`.
- `BigInt`, `BigDecimal` e `Rational` implementam cada um `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` e `Ord`.
- Todos os cinco tipos de erro (`DecimalError`, `BigIntError`, `BigDecimalError`, `RationalError`, `ModularError`) implementam `Clone`, `Display`, `Debug`, `PartialEq` e `Eq`.

### `Decimal` {#decimal}

```verum
mount core.text.numeric.decimal.{
    Decimal, DecimalError, RoundingMode, MAX_SCALE,
    HalfEven, HalfUp, HalfDown, Truncate,
    parse_decimal,
};

Decimal.zero()                                  // (0, 0)
Decimal.one()                                   // (1, 0)
Decimal.from_int(n)                             // (n, 0)
Decimal.from_parts(coef, scale) -> Result<Decimal, DecimalError>

d.is_zero()    d.is_negative()    d.is_positive()
d.abs()    d.neg()
d.add(other)  -> Result<Decimal, DecimalError>
d.sub(other)  -> Result<Decimal, DecimalError>
d.mul(other)  -> Result<Decimal, DecimalError>
d.div(other, precision: Int, mode: RoundingMode) -> Result<Decimal, DecimalError>

parse_decimal(text: &Text) -> Result<Decimal, DecimalError>
```

`MAX_SCALE = 18`. `RoundingMode` é `HalfEven | HalfUp | HalfDown | Truncate`.

`DecimalError` é um dentre:
`ParseEmpty | ParseInvalidChar { byte_offset, byte } | ParseInvalidShape { reason } | ScaleOutOfRange { scale } | Overflow { op } | DivByZero`.

### `BigInt` {#bigint}

```verum
mount core.text.numeric.bigint.{
    BigInt, BigIntError, BIGINT_BASE, BIGINT_DIGITS_PER_CHUNK,
    parse_bigint,
};

BigInt.zero()                          // (sign=false, digits=[])
BigInt.one()                           // (sign=false, digits=[1])
BigInt.from_int(n)

b.is_zero()  b.is_negative()  b.is_positive()
b.is_even()  b.is_odd()
b.abs()  b.neg()
b.add(other)  b.sub(other)  b.mul(other)
b.div_rem(other) -> Result<(BigInt, BigInt), BigIntError>

parse_bigint(text: &Text) -> Result<BigInt, BigIntError>
```

Constantes: `BIGINT_BASE = 10^9`, `BIGINT_DIGITS_PER_CHUNK = 9`.
A multiplicação é clássica (schoolbook) O(N×M); a divisão usa o Algoritmo D de Knuth.

### `BigDecimal` {#bigdecimal}

Mesma superfície que `Decimal`, porém com coeficiente BigInt. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Aritmética racional exata. Sempre canônica (reduzida por mdc). A API inclui
`add` / `sub` / `mul` / `div` / `reciprocal` além de `parse_rational`.

### `modular` {#modular}

Funções livres de teoria dos números sobre BigInt:

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y) com a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## Notas de implementação {#implementation-notes}

- **Armazenamento**: o interpretador pode codificar até seis bytes UTF-8 diretamente em
  um valor. Valores maiores usam um descritor e armazenamento de bytes. O armazenamento nativo
  possui uma representação separada; nenhum dos layouts constitui uma ABI portável em nível de código-fonte.
- **Decodificação UTF-8.** Em caso de falha, `from_utf8` retorna um `Utf8Error` cujo
  `valid_up_to()` fornece o comprimento em bytes do prefixo válido.
  `from_utf8_lossy` emite um U+FFFD para cada subparte maximal de uma sequência
  malformada. Por exemplo, `E2 82 41` decodifica para `�A`, e `FF FF` decodifica para
  `��`. O método público `push_byte` espera que o chamador preserve UTF-8
  válido. Use uma coleção de bytes para entrada arbitrária.
  [Padrão Unicode, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` vs `Text`**: `&Text` é a forma emprestada (barata para passar);
  `Text` é própria. Protocolos como `AsRef<Text>` permitem que a maioria das APIs aceite qualquer uma.
- **Custo de concatenação**: `s + &t` aloca um novo `Text`. Para construção
  intensa, use `TextBuilder`.

## Exemplo — contador de frequência de palavras {#example-word-frequency-counter}

```verum
fn word_freq(text: &Text) -> Map<Text, Int> {
    let mut freq = Map.new();
    for w in text.split_whitespace() {
        let k = w.to_ascii_lowercase();
        *freq.entry(k).or_insert(0) += 1;
    }
    freq
}
```

## Conformidade e limitações conhecidas {#conformance-defects}

A suíte `core-tests/text/` fixa o contrato em cada submódulo:

| Submódulo | Status | Suíte de conformidade e notas atuais |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — a desambiguação de nomes com escopo de mount para `core.text.ParseError` vs `core.cli.error.ParseError` continua limitada em código de usuário AOT. |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — a classificação e a codificação Unicode centrais passam sob o interpretador; pequenas regressões em casos de borda permanecem rastreadas. |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — o dobramento de caixa apenas ASCII (semântica `NOCASE` do SQLite; bytes não ASCII passam sem alteração) passa sob o interpretador. |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — a construção incremental de texto passa sob o interpretador. |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — usa vinculações locais explícitas de desreferência para auxiliares de formatação de `&Primitive` (veja abaixo). |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — compilação, busca, captura, divisão e substituição de regex em Verum puro passam sob o interpretador. |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — validadores estruturais para literais marcados JSON, SQL e URI passam sob o interpretador. |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — a negação aritmética e as operações dependentes continuam parciais. |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — a aritmética de inteiros de precisão arbitrária passa sob o interpretador. |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — construtores e guardas de sinal passam; adição e multiplicação continuam parciais. |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — a aritmética racional reduzida exata passa sob o interpretador. |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — MDC, exponenciação/inverso/raiz quadrada modulares, primalidade e TCR passam sob o interpretador. |

### Principais limitações de compilador e runtime {#highest-leverage-open-defects}

Duas limitações em nível de compilador afetam usuários de `core.text`:

| Área | Limitação atual |
|---|---|
| Resolução de nomes com escopo de mount em AOT | Em compilações AOT nativas, `ParseError` não qualificado no código de usuário pode colidir entre `core.text.ParseError` e `core.cli.error.ParseError`; qualifique o caminho explicitamente quando ambos os módulos estiverem montados. |
| Desreferência automática de referência em primitivos | Chamar um método com receptor por valor diretamente sobre um parâmetro `&Primitive` (`value.to_hex()`) pode passar bits de referência em vez do escalar desreferenciado; `core.text.format` evita isso por meio de vinculações locais explícitas de desreferência. |

#### Contrato de formatação {#formatting-contract}

Funções livres da biblioteca padrão com formato `public fn f(value: &Primitive)` que
chamam um método `self` por valor sobre `value` materializam a desreferência por meio de uma
vinculação local:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // materializa em um novo registrador Int
    v.to_hex()
}
```

Chamar `value.to_hex()` diretamente passa o registrador de referência CBGR em vez
do valor `Int` desreferenciado, e `(*value).to_hex()` dobra novamente para
a mesma forma de despacho no interpretador. Materializar `let v: Int = *value;`
garante que o valor escalar seja passado de forma limpa (o mesmo padrão usado por
`format_lower_exp` e `format_upper_exp` via `float_to_exp(*value, 6, false)`).

#### Contrato de despacho de métodos primitivos {#architectural-rule-pinned-by-the-b-close}

Tipos primitivos que compartilham um mesmo tipo subjacente em tempo de execução com NaN-boxing (`Char → Int`,
`Byte → Int`, `Float32 → Float`) exigem tratadores explícitos de despacho de métodos para
métodos com argumento `&mut` cujo rebaixamento `@intrinsic("...")` não é disparado em
pontos comuns de chamada de método pelo usuário (como `ch.encode_utf8(...)`), porque
o despacho dinâmico de métodos indexa pelo tipo de runtime do receptor.

## Veja também {#see-also}

- [`base`](/pt-br/docs/stdlib/base) — protocolos `Display`, `Debug`, `FromStr`, `ToString`.
- [`io`](/pt-br/docs/stdlib/io) — `Read` / `Write` para E/S de texto em fluxo.
- [`collections`](/pt-br/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Linguagem → tipos de refinamento](/pt-br/docs/language/refinement-types) — por ex., `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
