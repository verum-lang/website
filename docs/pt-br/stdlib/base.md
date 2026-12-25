---
sidebar_position: 1
title: base
description: "O prelúdio de Verum — Maybe, Result, Iterator, protocolos de operadores, panic, env e células."
status: partial
locale: "pt-br"
canonicalId: "stdlib/base"
canonicalSha256: "06c0e52e372a8d2f"
slug: "/pt-br/docs/stdlib/base"
---

# `core.base` — Tipos e protocolos fundamentais {#core-base-foundational-types-and-protocols}

Tudo em `core.base` é carregado pelo prelúdio — você não precisa fazer
`mount` dele. Ele contém os tipos e protocolos que todo outro módulo
pressupõe.

Esta página enumera **todos** os itens públicos.

| Arquivo | O que contém |
|---|---|
| `maybe.vr` | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe` |
| `result.vr` | `Result<T,E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | `Ordering` |
| `ops.vr` | `ControlFlow<B,C>`, `Try`, `FromResidual`, `Never`, `Drop` |
| `protocols.vr` | os protocolos de operadores e capacidades (Eq, Ord, Hash, Clone, Copy, Default, Debug, Display, Send, Sync, Add..Shr, From/Into, Deref/AsRef, Numeric, …) |
| `iterator.vr` | protocolo `Iterator` + mais de 30 adaptadores |
| `cell.vr` | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut` |
| `memory.vr` | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<P>`, `ManuallyDrop<T>`, `MaybeUninit<T>` |
| `panic.vr` | `panic`, `assert`, `unreachable`, `todo`, `catch_unwind`, `PanicInfo` |
| *(uuid, ulid, nanoid, snowflake)* | **movido** Geradores de identificadores agora vivem em [`core.id`](/pt-br/docs/stdlib/id). Eles leem o relógio de parede e coletam entropia, portanto não são primitivas da linguagem — `core.base.snowflake` alegava que um ID Snowflake pertence ao lado de `Maybe` e `Result`. |
| `env.vr`             | **parcial** Argumentos de processo, variáveis de ambiente, status de saída e locais padrão. [Testes de conformidade de ambiente](https://github.com/verum-lang/verum/tree/main/core-tests/base/env). |
| `data.vr` | `Data` (valor dinâmico estilo JSON), `parse_json` |
| `serde.vr` | `Serialize`, `Deserialize`, `Serializer`, `Deserializer` |
| `error.vr` | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain` |
| `log.vr` | `LogLevel`, `Logger`, `LogRecord`, `trace`/`debug`/`info`/`warn`/`error` |
| `coinductive.vr` | análise correcursiva (`CorecursiveCall`, `check_productivity`, `bisimilar_up_to`) |
| `primitives.vr` | métodos inerentes em `Int`, `Float`, `Bool`, `Char`, `Byte` |

## Status do módulo {#module-status}

Cada módulo `core.base.*` carrega um status explícito de conformidade que mostra
o que está verificado versus o que permanece parcial. O status é a tabela-verdade
sobre a superfície de API pública do módulo conforme exercitada por
`core-tests/base/<module>/` tanto sob `verum test --interp` (interpretador VBC
de Nível 0) quanto sob `verum test --aot` (LLVM AOT de Nível 1). O mesmo arquivo-fonte
DEVE passar em ambos — divergência entre interpretador e AOT é, por si só, uma
falha de teste (consulte [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests)
para o contrato de descoberta).

| Status | Significado |
|---|---|
| **complete** | Tudo o que **stable** exige, mais o nível de cobertura que o inventário de conformidade define para sua nota máxima: leis algébricas fixadas por testes de propriedade, integração entre módulos da stdlib verificada e achados de auditoria do módulo resolvidos ou encaminhados. Um módulo **stable** é promovido para **complete** quando esses itens são concluídos — os dois não são sinônimos. |
| **stable** | Cada método público tem testes de conformidade sob `--interp` e `--aot`. As leis algébricas são fixadas por testes de propriedade exaustivos ou de domínio amplo. A integração entre módulos da stdlib é verificada. Seguro para depender em produção. |
| **partial** | Um subconjunto da API pública tem testes de conformidade e é estável. O restante é exercitado em `regression_test.vr` por meio de testes com `@ignore` que fixam os defeitos específicos que bloqueiam a cobertura. A superfície de API não ignorada é segura; todo o restante é documentado por módulo em «Defeitos abertos». |
| **regression-only** | O módulo é bloqueado por defeitos da stdlib ou de nível de linguagem a montante (remapeamento de ID de função, despacho de método padrão guiado por arquivo, rastreamento de geração CBGR ao retornar `&Text`, …). Testes de API pública não passam — apenas regressões com `@ignore` existem para fixar as formas dos bugs. Evite em produção até ser promovido. |
| **undocumented** | A documentação nesta referência é autoritativa, mas o módulo não foi encaminhado pela suíte de conformidade `core-tests/`. A página é um retrato de melhor esforço do código-fonte; pode divergir do comportamento em tempo de execução. |
| **unverified** | A suíte de conformidade não foi executada contra este módulo, portanto nada nesta linha é uma medição. Distinto de **undocumented**: o módulo É encaminhado para `core-tests/`, mas nenhum resultado foi registrado desde a verificação de vivacidade que passou a exigir um. |

| Módulo | Status | Suíte de conformidade |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — suítes unitárias, de propriedade e de integração passam sob `--interp`. `Maybe<T>` implementa `Deref`, e um `None` isolado resolve contra o tipo esperado em vez de contra qualquer tipo pai registrado primeiro. |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — suítes unitárias, de propriedade, de integração, de blocos `try` e de protocolo `Try` passam sob `--interp`. |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — o despachante faz inline de `Int.cmp`, `Float.cmp` (NaN compara como Equal), `Bool.cmp` (false &lt; true) e `Text.cmp`. Comparações por meio de uma referência — `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)` — seguem pelo mesmo caminho que comparações sobre valores. `f"{x}"` passa por um `implement Display for T` definido pelo usuário quando existe um. |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — suítes unitárias, de propriedade, de integração e de regressão passam sob `--interp`, cobrindo a superfície `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop`. |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — suítes unitárias, de propriedade, de integração e agnósticas de protocolo passam sob `--interp`, cobrindo `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into` e `Add` até `Shr`. |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — suítes básicas, de propriedade, de integração, agnósticas de protocolo e de regressão passam sob `--interp`; a suíte unitária mantém uma cauda documentada de casos adiados. **Transdutores funcionam de ponta a ponta:** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect` e `.compose2` são executados via `.transduce(…)`, e `.take`, `.drop`, `.drop_while` e `.dedupe` via `.transduce_stateful(…)`. `Range.reduce_with` funciona diretamente; **limitação:** `reduce_with` em receptores `Iterator` entre módulos (`xs.iter()`, `xs.into_iter()`, `Deque.iter()`, `"ab".chars()`) requer um adaptador intermediário (como `.map`, `.take`, `.rev` ou `.filter`). |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — `Cell`, `RefCell`, `OnceCell` e `LazyCell` passam sob `--interp`. Desreferenciar um guarda `RefCell` (`*rc.borrow()`) e um `LazyCell` (`*cell`) produz o valor interno diretamente; chamar métodos no valor interno por meio de um guarda `Ref` / `RefMut` requer uma desreferência explícita `*`. |
| `memory.vr`          | **partial** | O interpretador e o backend nativo exercitam construção de `Heap<T>`, empréstimos e mutação de payload, transferências brutas de propriedade e destruição. [Testes de ciclo de vida de Heap](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Suíte de conformidade de memória](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — suítes unitárias, de propriedade, de integração e de regressão passam sob `--interp`, cobrindo `panic`, `abort`, `exit`, `unreachable`, `todo`, a família `assert*`, `Location`, `PanicInfo`, `catch_unwind`, `CatchResult` e `PanicHook`. |
| `env.vr`             | **partial** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — suítes unitárias, de propriedade, de integração e de regressão passam sob `--interp`, cobrindo argumentos de processo, variáveis de ambiente (`var`, `var_opt`, `set_var`, `remove_var`, `VarError`), auxiliares de status de saída e acessores de diretórios padrão (`home_dir`, `user`, `path`, `temp_dir`, `shell`, `locale`). A consistência de `arg(0)` com `args_count()` permanece parcial sob ambientes de execução de teste do interpretador. |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — suítes unitárias, de propriedade, de integração e de regressão passam sob `--interp`, cobrindo o ADT de sete variantes `Data` (`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`), `DataBuilder`, `parse_json`, `to_json` e travessia por caminho. A resolução de método sobre o valor de retorno encadeado `.new().set(...).build()` permanece parcial; vincule o valor `Data` construído a uma variável local tipada quando necessário. |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — suítes unitárias, de propriedade, de integração e de regressão passam sob `--interp`, cobrindo fábricas de `SerdeError`, `SerdeResult<T>` e os protocolos `Serialize` / `Deserialize` / `Serializer` / `Deserializer`. Idas e voltas em formato de transmissão são exercitadas em `core-tests/encoding/`. |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — `StackFrame.new`, igualdade e formatação passam; formatação de payload de variante e despacho de formatador `Display`/`Debug` via `f"{...}"` permanecem parciais. |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — suítes unitárias, de propriedade, de integração e de regressão passam sob `--interp`, cobrindo `LogLevel` (`Trace`..`Error`), construtores `level_*()`, `LogRecord`, `LogRecordBuilder` e `NullLogger`. Acessar campos diretamente em um valor de retorno encadeado `LogRecordBuilder.new()...build()` permanece parcial; vincule o registro construído a uma variável local tipada primeiro. |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — suítes unitárias, de propriedade, de integração e de regressão passam sob `--interp`, cobrindo `CorecursiveCall`, `ProductivityResult`, `Observation` e `ObservationTrace`. Acessar um campo aninhado diretamente por meio de `t.steps[i].payload` requer vincular `t.steps[i]` a uma variável local tipada primeiro. |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, as famílias `wrapping_*` e `saturating_*` e constantes numéricas (`Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`) passam. Um método chamado em um receptor convertido, `(n as Byte).count_ones()`, preserva a semântica do tipo convertido. **Limitações:** a paridade AOT de conversão de endianness permanece sujeita às [limitações de conversão de bytes](/pt-br/docs/stdlib/intrinsics#byte-conversion-limitations); a propagação de largura por `saturating_add` em inteiros de tamanho fixo e o dobramento de conversões ligadas por `let` permanecem parciais. |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — suítes unitárias, de propriedade, de integração e de regressão passam sob `--interp`, cobrindo `compile`, `compile_with` e `GlobPattern.matches_path` em `*`, `**`, `?`, classes de caracteres (`[abc]`, `[a-z]`, `[!abc]`), escapes e modos de sensibilidade a maiúsculas/minúsculas. |
| `coercion.vr`        | **partial** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — protocolos marcadores `IntCoercible`, `Indexable`, `RangeLike`, `TensorLike` e `BytewiseFfi` estão cobertos; coerção numérica de campos permanece parcial. |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — suítes unitárias, de propriedade, de integração, de prelúdio e de regressão passam sob `--interp`, cobrindo reexportações do prelúdio (`Maybe`, `Result`, `Ordering`, `List`, `Map`, `Set`, `Heap`), aliases de tipo (`Byte`, `Bytes`, `TextResult`), constantes de versão e acessibilidade de `Eq`/`Ord`/`Clone`. Limitações conhecidas: `(1..=10).sum()` inclusivo e a semântica de reinicialização de `take(&mut x)` permanecem parciais. |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — suítes unitárias, de propriedade, de integração e de regressão passam sob `--interp`, cobrindo distância de Levenshtein completa e limitada, similaridade de Jaro e Jaro-Winkler e `closest_text` / `closest_n`. Acessar componentes de tupla diretamente por meio de `List<(Text, Int)>[i].0` requer desestruturação por meio de uma variável local tipada primeiro. |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — [Precedência de versão](#semver-semantic-versioning-2-0-0) e acesso somente leitura aos componentes de versão. |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — [Requisitos de versão](#version-requirements) para publicação e expressões estendidas. `SemVerConstraint.Comparator` registra quais componentes foram omitidos. |
| `retry.vr`           | **partial** | [Testes de conformidade de retry](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). Os auxiliares de retry retornam o primeiro sucesso ou o erro da tentativa que interrompeu a operação. Tipos de erro podem ser usados sem uma implementação de `Clone`. |

A tabela de status reflete a cobertura de conformidade em tempo de execução, enquanto os metadados de código-fonte de cada módulo (`lifecycle: Lifecycle.Definition`) registram seu ciclo de vida de declaração na biblioteca padrão. Consulte a tabela acima para a cobertura atual dos backends.

## Comportamento de retry {#retry-behavior}

O argumento `max_attempts` inclui a primeira chamada e deve ser pelo menos um.
`retry_with_strategy` chama o predicado com uma referência ao erro atual
quando outra tentativa está disponível. Um resultado falso retorna esse erro
imediatamente. Um resultado verdadeiro aplica o atraso configurado e chama a
operação novamente. O primeiro atraso usa o índice de tentativa zero. Na
última tentativa com falha, o auxiliar retorna o erro dessa tentativa diretamente.

A compilação nativa de uma operação de retry pode falhar quando o compilador
perde a convenção de chamada do callback durante a especialização.

## Traços de observação {#observation-traces}

`ObservationTrace.prefix(n)` retorna um traço próprio contendo até as
primeiras `n` observações. Cada observação selecionada tem seu próprio rótulo e
texto de payload. O traço de origem pode ser lido novamente ou sair de escopo
enquanto o prefixo permanece em uso. Um prefixo de comprimento zero não contém observações.

## Superfície de despacho de métodos {#method-dispatch-surface}

O fluxo de despacho de métodos do interpretador combina vários mecanismos — cada um
contribui com uma classe de comportamentos da qual o código do usuário depende. Saber
qual mecanismo dispara para um determinado local de chamada ajuda a restringir diagnósticos
de «method not found» em tempo de execução.

| Camada | O que despacha | Exemplo |
|---|---|---|
| **Corpo numérico declarado** | Um método numérico resolvido exatamente com um corpo no código-fonte mantém o contrato de sua declaração antes do despacho por largura primitiva. | `USize` e `UInt64` podem declarar tipos de retorno diferentes para o mesmo nome de método. |
| **Inline de Nível 0** | Métodos primitivos embutidos (`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...) tratados pelo interpretador quando nenhum corpo numérico selecionado no código-fonte tem precedência. | `42.cmp(&43) == Less` |
| **Busca qualificada pelo tipo do receptor** | `<TypeName>.<method>` na tabela de funções; usa o TypeId do cabeçalho de heap do receptor para recuperar o nome do tipo. | `MyError.message(&err)` |
| **Fallback de TypeId embutido → nome canônico** | Quando o receptor carrega um TypeId embutido fixo (Range/List/Map/Set/Maybe/Result/...) mas nenhum `TypeDescriptor` existe em `self.types`, o despachante mapeia o TypeId para o nome canônico (`Range` para `TypeId(517)` etc.) e tenta a busca novamente. | `range.collect()` onde `range` tem TypeId::RANGE |
| **Sobrescrita pelo tipo do receptor (incompatibilidade qualificada)** | Quando a geração de código emite `T.method` mas o receptor em tempo de execução é na verdade de um tipo diferente (desvio de alias/inferência), o despachante tenta novamente com `<actual>.<bare>`. | `r.is_err()` gerado como `Text.is_err` em um receptor `Result` |
| **Fallback de método padrão de protocolo** | Percorre `TypeDescriptor.protocols` do receptor; para cada impl, tenta o corpo padrão do protocolo (`<ProtocolName>.<method>`). | `err.message()` em um `MyError` do usuário que faz `implement ErrorProtocol` sem sobrescrever `message` |
| **Auto-desreferência pelo protocolo Deref** | Quando o despacho de método falha em um receptor no heap, percorre a cadeia de Deref (profundidade limitada a 4) chamando `deref()` para desembrulhar valores internos e, em seguida, tenta novamente o despacho pelo nome qualificado. | `refmut.push(item)` em `RefMut<List<T>>` |
| **Reescrita de `.into()` ciente do tipo-alvo** | Em tempo de geração de código, `let x: T = expr.into()` é reescrito para `T.from(expr)` quando `T.from` existe na tabela de funções. | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **Correspondência única por sufixo simples** | Último recurso quando o nome simples do método é único em toda a tabela de funções (uma única função terminando em `.<name>`); ignorado em caso de ambiguidade. | `it.next()` não qualificado resolvendo para um `*.next` único |

A largura de armazenamento de um tipo numérico não escolhe sua declaração de método.
Por exemplo, `USize.to_be_bytes` declara `List<Byte>`, enquanto
`UInt64.to_be_bytes` declara `[Byte; 8]`. Uma declaração antecipada sem corpo
no código-fonte preserva o fallback embutido existente. Essas regras de declaração
preservam o contrato de retorno de cada chamada selecionada. Os controles LLVM/JIT
de código-fonte e bytecode decodificado cobrem tanto listas expansíveis quanto arrays
fixos empacotados; o suporte AOT comum permanece sujeito às
[limitações de conversão de bytes](/pt-br/docs/stdlib/intrinsics#byte-conversion-limitations).

A tabela resume os mecanismos de despacho; sua ordem também depende
do receptor e da chamada selecionada pelo compilador. Padrões de protocolo e
encaminhamento de Deref tratam chamadas não resolvidas. Um diagnóstico de
«method not found» pode indicar que um módulo necessário não foi carregado, que falta
uma implementação de protocolo ou que o nome da chamada discorda da declaração arquivada.

---

## `Maybe<T>` — valor opcional {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

O equivalente em Verum de `Option`. Usado sempre que um valor pode estar ausente.

### Construção {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed = "42".parse_int();  // retorna Maybe<Int>
```

### Inspeção {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // requer T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### Desempacotamento {#unwrapping}

```verum
m.unwrap()                 // entra em panic se None
m.expect("must exist")     // entra em panic com mensagem
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // requer T: Default
```

Se um `Maybe<&T>` contém uma referência, `expect` retorna essa referência.
Seu tempo de vida vem do valor armazenado; `expect` marca seu parâmetro de mensagem
como `@noescape msg: &Text`, de modo que uma mensagem de erro `Text` local pode sair
de escopo antes que o chamador use a referência retornada.

### Transformação {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | vinculação monádica (`flat_map` é fornecido como alias) |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`. Qualquer camada ausente produz `None`. |

### Combinação {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // exclusivo: Some/None ou None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Interoperabilidade com Result {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### Mutação {#mutating}

```verum
m.take()                       // -> Maybe<T>, deixa *self = None
m.replace(value)               // -> Maybe<T>, define *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

Uma referência armazenada mantém seu referente original através de `take()`. Se você colocar um recurso afim de volta no slot, descartar o `Maybe` executa o destrutor desse recurso uma vez.

### Iteração {#iteration}

```verum
for x in m.iter() { ... }       // 0 ou 1 elemento
for x in m.iter_mut() { ... }
```

### Auxiliares no nível do módulo {#module-level-helpers}

`collect_maybe` consome um `ConsumingIterator<Item = Maybe<T>>`. Ele retorna
`None` no primeiro item ausente. Um cursor vazio produz `Some` com uma lista
vazia. `flatten_maybe_iter` consome o mesmo tipo de cursor até a exaustão,
ignora itens ausentes e preserva a ordem dos valores presentes. Passe
`items.into_iter()` para transferir uma lista para qualquer um dos auxiliares.

`flatten_maybe(&items)` toma emprestado um `List<Maybe<T>>` e clona cada elemento
presente para a lista de saída. Ele requer `T: Clone`.

### Operador `?` {#operator}

Fora de um `try` local, `?` propaga `None` a partir da função ou closure mais
próxima que retorna `Maybe`:

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // retorna None antecipadamente
    Maybe.Some(text.slice(0, space))
}
```

### Armadilha — engolimento acidental {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` descarta a informação de que o valor estava
ausente. Quando a ausência puder indicar um bug, prefira `expect` (com
uma mensagem precisa) para que o panic carregue valor diagnóstico.

---

## `Result<T, E>` — valor falível {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

O tipo de erro canônico. Por convenção `E` é uma enumeração de erro dedicada
(`type ParseError is …`) ou, para código rápido, `Text`.

### Construção {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### Inspeção {#inspecting-1}

```verum
r.is_ok() -> Bool
r.is_err() -> Bool
r.is_ok_and(|v| *v > 0)
r.is_err_and(|e| matches(e, Error.Timeout))
```

### Conversão {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### Desempacotamento {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug; entra em panic em Err |
| `r.unwrap_err()` | T: Debug; entra em panic em Ok |
| `r.expect("must succeed")` | `@noescape msg: &Text`; não vincula empréstimos retornados a `msg` |
| `r.expect_err("must fail")` | `@noescape msg: &Text`; não vincula empréstimos retornados a `msg` |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### Transformação {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // flatmap em Ok (alias: r.flat_map(...))
r.or_else(|e| recover(e))              // flatmap em Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

Ambas as camadas de um `Result` aninhado devem usar o mesmo tipo de erro para chamar `flatten()`. Um erro de qualquer camada passa adiante inalterado.

### Empréstimo e inspeção {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // passagem direta com efeito colateral em Ok
r.inspect_err(|e| log(e))  // passagem direta com efeito colateral em Err
```

### Iteração {#iteration-1}

```verum
for v in r.iter() { ... }       // 0 elementos em Err, 1 em Ok
for v in r.iter_mut() { ... }
```

### `Error` (tipo genérico leve) {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

Implementa `Debug + Display + Describable + Eq + Clone`. Útil antes de
introduzir uma hierarquia tipada de erros. Substitua por uma enumeração
dedicada de erros (`type MyError is | NotFound | Timeout(Duration)`) assim que
os modos de falha se estabilizarem.

### Operador `?` {#operator-1}

Em uma função ou closure que retorna `Result<_, E>`, `?` desempacota um `Ok`
ou, fora de um `try` local, retorna um erro antecipadamente. Um operando com tipo
de erro `F` requer `E: From<F>` quando a conversão é necessária; o erro retornado
é `E.from(error)`. Dicas de tipo de campos de registro e outras expressões não
alteram o tipo de retorno do invocável envolvente.

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### Armadilha — `unwrap` em bibliotecas {#pitfall-unwrap-in-libraries}

`unwrap` é aceitável em testes e protótipos. Em código de biblioteca, prefira
`?` e deixe o chamador decidir. `expect("invariant: …")` é aceitável
quando você consegue articular por que panic é a única resposta sensata.

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

O resultado de `cmp`. Primitivas de ordenação total.

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // encadeamento lexicográfico
o.then_with(|| compute())   // encadeamento preguiçoso
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // interpreta a partir de -1/0/1
```

Expressão idiomática de comparação lexicográfica:

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` e `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

O protocolo por trás de `?`. Você raramente o escreve diretamente, mas ele
alimenta tipos personalizados de retorno antecipado:

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` separa uma saída bem-sucedida de um resíduo de falha.
Para retorno antecipado, o tipo de retorno da função ou closure envolvente mais
próxima deve fornecer a conversão `FromResidual` correspondente. Implementar
`Try` apenas para um operando não fornece essa conversão.

A biblioteca padrão declara essas conversões de falha em
[`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr)
e [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr):

| Operando | Tipo de retorno do invocável | Falha propagada | Restrição exigida |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`; o erro é descartado | — |

Um `try` no mesmo invocável fornece um limite local de recuperação. Closures
aninhadas mantêm seu próprio tipo de retorno e tratadores; elas não herdam o
escopo de recuperação do invocável envolvente. Consulte
[invocáveis aninhados e recuperação](/pt-br/docs/language/error-handling#nested-callables-and-recovery).

`Never` (alias `!`) é o tipo inferior (*bottom type*); ele pode ser convertido
implicitamente para qualquer tipo. Retornado por `panic`, `exit`, laços infinitos, etc.

---

## Protocolos de operadores {#operator-protocols}

Implementar estes protocolos faz com que seu tipo funcione com a sintaxe
correspondente. De `protocols.vr`:

| Protocolo | Sintaxe | Métodos |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | (marcador) | estende `PartialEq` |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | (ordenável) | `cmp(&self, other: &Self) -> Ordering`; `min`, `max`, `clamp` |
| `Hash` | hashing | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(&self) -> Self` |
| `Copy` | cópia implícita | estende `Clone`; apenas marcador |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> FmtResult` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> FmtResult` |
| `Drop` | saída de escopo | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | aritmética | análogo |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | bit a bit | análogo |
| `AddAssign`..`ShrAssign` | `a += b` etc. | composto no local |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | auto-desreferência | `deref(&self) -> &Self.Target` |
| `DerefMut` | auto-desreferência mutável | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | variantes falíveis | com tipo associado `Error` |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | empréstimo de chave de hash | `borrow(&self) -> &B` |

Uma atribuição como `target = source.clone()` verifica se o valor anterior pode ser descartado. Para manter a propriedade desse valor, chame `core.base.memory.replace(&mut target, replacement)` e use o resultado; chamadas diretas a `@intrinsic("replace", slot, replacement)` aplicam as mesmas verificações de proveniência de escrita em slot, slot mutável exclusivo, tipagem de substituição, empréstimo de chamada, consumo afim e origem do payload antigo. Para um buffer `Text` existente, `target.clone_from(&source)` reutiliza sua alocação quando a capacidade é suficiente.

Clonar um `TypeId` preserva o identificador completo de 64 bits.
Isso também satisfaz a restrição de elemento `Clone` de `List<TypeId>`.

### Protocolos numéricos {#numeric-protocols}

| Protocolo | Pais | Significado |
|---|---|---|
| `Zero` | — | Identidade aditiva: `zero()` e `is_zero()` |
| `One` | — | Identidade multiplicativa: `one()` e `is_one()` |
| `Numeric` | `Copy + Sized` | Aritmética primitiva de inteiros e ponto flutuante |
| `SignedNumeric` | `Numeric` | Aritmética com sinal |
| `Integer` | `Numeric` | Aritmética inteira, incluindo inteiros de 128 bits |
| `SignedInteger` | `Integer` | Aritmética inteira com sinal |
| `Atomic` | `Copy + Sized` | Representações admitidas por operações atômicas |

`Integer` não implica `Atomic`. Operações aritméticas e bit a bit atômicas
genéricas exigem ambas as restrições, `T: Atomic + Integer`. O suporte de destino
permanece separado: use `target_has_atomic<T>()` para o alvo de execução selecionado.

### Protocolos de capacidade {#capability-protocols}

| Protocolo | Significado |
|---|---|
| `Sized` | Capacidade explícita de layout fixo |
| `Send` | Seguro para mover entre threads |
| `Sync` | Seguro para compartilhar `&Self` entre threads |
| `Unpin` | Não fixado estruturalmente |
| `Any` | Identidade de tipo em tempo de execução por meio de `type_id(&self) -> TypeId` |

`Send` e `Sync` são derivados automaticamente; desative-os com `!Send` / `!Sync` em
restrições genéricas (`fn f<T: Send + !Sync>(x: T)`).

Implementações de `Sized` são declaradas juntamente com os tipos primitivos. Um registro
não adquire este protocolo meramente porque seus campos têm tamanhos conhecidos.

### Protocolos de erro {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol { fn from_str(s: &Text) -> Result<Self, ParseError>; }
type ToString is protocol { fn to_string(&self) -> Text; }
```

### Implementações fornecidas pela stdlib {#implementations-the-stdlib-provides}

| Protocolo | Para |
|---|---|
| `Numeric` | todo inteiro primitivo + todo `Float*` |
| `Integer` | todo inteiro primitivo |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | inteiros primitivos de 8, 16, 32 e 64 bits, seus aliases e `Bool`; exclui inteiros de 128 bits |
| `Hasher` | `DefaultHasher` (baseado em FxHash, núcleo `wrapping_mul`) |

Um `Hasher` personalizado implementa `write_byte` para atualizar seu estado e `finish`
para ler o hash. O `write` padrão processa uma fatia de bytes em ordem. O `write_int`
padrão alimenta todos os oito bytes em ordem little-endian. Uma implementação em bloco
pode especializar `write` preservando o resultado de chamadas sucessivas a `write_byte`.

### A tripla Display + Debug + Eq — contrato de tipo de erro {#the-display-debug-eq-triple-error-type-contract}

Todo tipo público da stdlib cujo nome termina em `Error` (e todo tipo de máquina
de estados / status / resultado cujos valores cruzam fronteiras de módulo)
implementa **todos os três**: `Display`, `Debug` e `Eq`.
O contrato é imposto em ~280 tipos de erro da stdlib cobrindo
async, base, collections, compress, database/{common,sqlite,mysql,
postgres}, encoding, intrinsics, io, mem, mesh/{k8s,xds}, meta,
net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket},
runtime, security, sys/{common,linux,darwin,windows,signal},
text e time.

Por que todos os três:

  * **`Display`** — mensagem voltada ao usuário encaminhada por `print(...)`,
    `panic(...)`, renderizador de erros, linhas de log e corpos de erro de
    protocolos de rede. Mensagem em minúsculas / formato de frase; sem nomes
    de símbolos internos. Por exemplo, `"connection refused: 127.0.0.1:5432"`.

  * **`Debug`** — payload de log estruturado encaminhado por `core.base.log.{trace,debug,info,warn,error}`,
    `f"{:?}"`, serializadores de snapshot e dumps amigáveis a depuradores.
    Representação em forma simbólica que retorna fielmente ao construtor literal
    no código-fonte. Por exemplo, `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`.

  * **`Eq`** — disciplina de teste de padrões: `assert_eq(err, ExpectedKind)`
    em testes, `if err == NetworkError.Timeout { … }` em lógica de retry,
    `Set<MyError>` em fluxos de trabalho de deduplicação.

Receita por formato de tipo de erro (os quatro padrões canônicos):

```verum
// Padrão 1 — Todas as variantes unitárias. Auxiliar tag-int evita a
// confusão de caminho-tipo que afeta match em forma de par em tipos de
// variante única.
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// Padrão 2 — Variantes unitárias + com payload mistas. Match direto em par
// com renomeação de campo nos braços com payload; fallback entre variantes.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// Padrão 3 — Tipo unitário de variante única. Eq trivial; evita
// deliberadamente a forma `(SoleVariant, SoleVariant) => true` que o
// verificador de tipos lê como uma busca de caminho-tipo pelo nome isolado da variante.
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// Padrão 4 — Erro em forma de registro com múltiplos campos. Compara
// todos os campos; igualdade estrutural.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

Quando **não** adicionar `Eq`:

  * O erro encapsula um objeto de protocolo (`Heap<dyn Error>`,
    `List<Heap<dyn Error>>`). O protocolo `Error` intencionalmente
    não estende `Eq` — comparar dois objetos de protocolo via texto de
    `.message()` seria um vazamento de oráculo disfarçado de igualdade
    estrutural. Adie `Eq` com um comentário de justificativa inline.

  * O erro carrega um payload do tipo `Span` (ou qualquer outro tipo
    cuja implementação de `Eq` seja instável / dependente de posição) e
    a comparação estrutural de spans geraria falsos negativos entre
    novos parses. Compare apenas os campos significativos e documente
    a omissão.

---

## `Iterator` e adaptadores {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... mais de 60 métodos padrão
}
```

### Métodos consumidores (terminais) {#consuming-methods-terminal}

O `collect<C>()` padrão consome o cursor e chama a implementação selecionada de `C.from_iter`. Uma deque preserva a ordem em que o cursor produz seus itens. Por exemplo, coletar 12, 40 e 21 em `Deque<Int>` produz esses valores nessa ordem. Uma coleção de referências pode sobreviver ao seu cursor quando os referentes originais permanecem vivos. Uma fábrica que mantém um item não pode retornar uma referência a um campo do cursor consumido. Uma fábrica que ignora o cursor pode retornar sua própria coleção vazia.

`last()` consome seu cursor. Um cursor vazio retorna `Maybe.None`. Para uma lista como `[8, 13]`, `list.iter().last()` retorna uma referência ao elemento final, 13. A lista deve permanecer viva enquanto essa referência estiver em uso. Um cursor personalizado pode, da mesma forma, retornar uma referência recebida de seu chamador. Uma referência para armazenamento pertencente ao cursor consumido não pode sobreviver à chamada. Uma função genérica pode encaminhar essa operação através de uma fronteira de módulo. O chamador deve manter vivo o armazenamento que forneceu o elemento final.

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

O `fold(initial, step)` padrão retorna `initial` para um cursor vazio. Para cada item, ele chama `step` com o acumulador atual e o item e, em seguida, leva o valor retornado para a próxima chamada. Um fold pode, portanto, retornar uma referência do acumulador inicial, de um item ou dos valores capturados pelo callback. O armazenamento que fornece essa referência deve permanecer vivo enquanto o resultado estiver em uso.

Para um cursor do tipo `OneItem` que produz uma referência fornecida por seu chamador, este fold seleciona o item final.

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

O `reduce(step)` padrão chama `next()` uma vez. Se o cursor estiver vazio, o resultado é `Maybe.None`. Caso contrário, ele passa o primeiro item e `step` para o `fold` do cursor e retorna `Maybe.Some` do resultado. Um cursor que implementa seu próprio `fold` controla como os itens restantes são combinados.

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

O `try_fold(initial, step)` padrão retorna `Result.Ok(initial)` para um cursor vazio. Um passo bem-sucedido fornece o próximo acumulador. No primeiro `Result.Err`, o método retorna esse erro imediatamente, sem solicitar outro item. Um erro pode carregar uma referência de um item quando seu referente sobrevive ao resultado retornado.

O `partition(predicate)` padrão cria dois acumuladores com `Default.default()`. O primeiro acumulador recebe os itens que satisfazem o predicado. O segundo recebe os itens restantes. Cada item aceito é adicionado com `extend_one`.

O `unzip()` padrão inicia dois acumuladores com `Default.default()`. Para cada par, ele chama `extend_one` no acumulador esquerdo com o primeiro valor e no acumulador direito com o segundo. Ambos os acumuladores recebem seus itens na ordem do cursor.

A função livre `unzip(cursor)` retorna duas listas. Ela consulta o cursor diretamente e move cada componente para sua lista na ordem de entrada. Uma chamada a `cursor.unzip()` usa a implementação selecionada para aquele cursor. Para um cursor proprietário de lista sobre pares como `(Int, &Int)`, a primeira lista contém os inteiros e a segunda contém as referências originais. Seus referentes devem permanecer vivos enquanto essas referências forem usadas.

O `try_collect()` padrão chama `extend_one` para cada item `Result.Ok` e retorna o acumulador em `Result.Ok` quando o cursor se esgota. A coleta para no primeiro erro. Seu valor é retornado em `Result.Err`.

O `sum()` padrão começa com `Self.Item.zero()` e soma cada item em ordem. O `product()` padrão começa com `Self.Item.one()` e multiplica cada item em ordem. Um cursor vazio retorna a identidade correspondente. Ambos os métodos chamam `next()` diretamente, inclusive em cursores que sobrescrevem `fold`.

Os padrões `sum_by(map)` e `product_by(map)` chamam `map` uma vez com uma referência compartilhada para cada item, na ordem do cursor. Eles começam com a identidade aditiva ou multiplicativa do tipo de resultado. Para um cursor que produz 4, 3, 2, 1, o mapeador abaixo fornece uma soma de 14 e um produto de 120. Um cursor de inteiros vazio fornece 0 e 1, respectivamente.

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

Um mapeador pode encaminhar uma referência já armazenada no item quando seu referente sobrevive ao resultado. Uma referência a um campo próprio de um item temporário não pode escapar da chamada. Um registro acumulador personalizado que carrega uma referência compartilhada pode gerar um erro de destruição tipada no interpretador durante `sum_by`.

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> qualquer C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (curto-circuita em false)
.any(|x| pred(x))        // -> Bool (curto-circuita em true)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

O predicado passado para `try_find` toma emprestado cada item uma vez, na ordem de entrada. Um resultado verdadeiro retorna `Result.Ok(Maybe.Some(item))`. Quando o cursor se esgota, o resultado é `Result.Ok(Maybe.None)`. O primeiro erro interrompe a busca. Um erro pode carregar uma referência já armazenada no item enquanto seu alvo permanece vivo. O compilador rejeita um erro que toma emprestado um campo inline do item temporário, mesmo que o chamador leia o erro imediatamente.

Os métodos de extremo de resultado único retornam o primeiro item com o valor ou chave vencedor. Um cursor vazio retorna `Maybe.None`. Um singleton retorna seu item sem chamar o comparador nem a função de chave. A cada item posterior, `min_by` e `max_by` passam o candidato primeiro e o vencedor atual em segundo. Os métodos com chave calculam a chave de cada um desses dois itens para a comparação.

Por exemplo, considere cinco registros com chaves 2, 1, 4, 1, 4, nessa ordem. Com essas chaves na ordenação comum, `min()` retorna o segundo registro e `max()` retorna o terceiro. Um comparador que ordena as chaves do maior para o menor inverte esses resultados. O comparador executa quatro vezes sobre esses cinco registros.

Um cursor pode produzir um registro contendo uma referência a dados externos. Um método de extremo pode retornar esse registro quando o referente sobrevive ao resultado. O verificador de tipos rejeita retornar um item que toma emprestado um campo do próprio cursor consumido.

`List<Int>.iter()` produz `&Int`, portanto uma função de chave para este cursor recebe `&&Int`. Desreferencie duas vezes para comparar os inteiros. Na lista abaixo, `low` é 1 e `high` é 3.

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

Um comparador para o mesmo cursor recebe dois argumentos `&&Int`. Por exemplo, `l.iter().min_by(|a, b| (*(*a)).cmp(*b))` compara os inteiros subjacentes e retorna uma referência para dentro de `l`. A lista deve sobreviver a essa referência.

Em um iterador de duas pontas (*double-ended*), `items.rev().fold(initial, combine)` chama `items.rfold(initial, combine)`. Na outra direção, `items.rev().rfold(initial, combine)` chama `items.fold(initial, combine)`. O iterador reverso passa o valor inicial e o callback para o método selecionado. Para um iterador sobre os dígitos 1, 2, 3 com os folds padrão, dobrar o iterador reverso com valor inicial 0 e o callback `|acc, digit| acc * 10 + digit` produz 321.

Os padrões `is_sorted()`, `is_sorted_by(compare)` e `is_sorted_by_key(key)` param no primeiro par fora de ordem. Um iterador vazio é ordenado. O comparador recebe primeiro o item anterior. A função de chave executa em ambos os itens de cada par adjacente, de modo que para a entrada `1, 3, 2` ela vê `1, 3, 3, 2`. O padrão `is_partitioned(predicate)` para no primeiro item correspondente que sucede um item não correspondente.

O padrão `min_max_by_key(f)` compara chaves em cache por meio de seu método `Ord.cmp`. Chaves iguais mantêm o primeiro item na ordem de entrada. Para um cursor não vazio, ele chama `f` duas vezes no primeiro item e uma vez em cada item posterior. Um cursor vazio não faz chamadas a `f`. Qualquer referência em uma chave em cache deve permanecer válida enquanto o cursor avança. Para um registro com campos `score: &Int` e `serial: Int`, uma chave contendo `reading.score` mantém a referência original. A busca rejeita uma chave contendo `&reading.serial` porque pode reter essa chave após o item ser descartado.

O padrão `min_max()` encontra ambos os extremos em uma única travessia. Para os inteiros 7, 2, 6, 9, 1, 4, ele retorna `Maybe.Some((1, 9))`. Um cursor contendo apenas 7 retorna `Maybe.Some((7, 7))`, e um cursor vazio retorna `Maybe.None`.

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### Métodos adaptadores (preguiçosos — retornam novos iteradores) {#adapter-methods-lazy-return-new-iterators}

Construir um ciclo chama `clone()` do cursor e armazena o cursor original ao lado da cópia. Um cursor pode copiar uma referência a dados externos. Se seu clone obtém o endereço de um campo inline do cursor original, o compilador rejeita a construção. O passo genérico de reinício falha na verificação estrita de tipos quando substitui o cursor ativo.

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — itens externos implementam IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — produz (Int, Item)
.peekable()                   // PeekableIter — adiciona .peek()
.dedup()                      // DedupIter — remove iguais consecutivos
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — passagem direta com efeito colateral
.fuse()                       // FuseIter — None permanece None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — grupos não sobrepostos de até n
.windows(n)                   // WindowsIter — janela deslizante
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — produz (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — para em None
.by_ref()                     // ByRef — itera sem consumir
```

`take_while` descarta o primeiro item que falha em seu predicado e termina aí. Ele também termina se sua fonte retornar `Maybe.None`. `skip_while` produz o primeiro item que falha em seu predicado e cada item seguinte. Um término temporário durante o salto deixa o predicado ativo.

`successors(first, f)` produz os elementos começando em `first`. A cada passo, ele chama `f` uma vez com uma referência compartilhada para o elemento atual, salva o sucessor e produz o elemento atual por valor. Uma semente vazia não produz elementos. Consultas posteriores de um cursor esgotado não chamam o callback. Descartar um cursor parcialmente consumido descarta seu elemento pendente. Um sucessor pode carregar uma referência já armazenada em seu predecessor enquanto o alvo estiver vivo.

`dedup()` produz o primeiro item de cada sequência de iguais consecutivos. Ele salva um clone para comparação e descarta cada item ignorado. Uma vez que um item tenha sido produzido, o limite inferior de tamanho é zero porque todo item restante pode ser igual ao salvo.

`pairwise()` consulta sua fonte uma vez na construção. Cada par contém o item anterior salvo e o próximo item da fonte. O cursor salva um clone desse próximo item para o par seguinte. Fontes vazias e de um único item não produzem pares.

`map_while(f)` termina no primeiro resultado vazio da fonte ou do callback. Consultas posteriores permanecem vazias e nunca mais chamam a fonte nem o callback.

Quando `chain` atinge o fim de seu primeiro cursor ao avançar, ele descarta esse cursor e continua com o segundo. A partir do fim, ele consulta o segundo cursor primeiro. `fuse` descarta seu cursor interno na primeira consulta vazia de qualquer extremidade. Consultas posteriores permanecem vazias.

`peekable().peek()` toma emprestado o próximo item e `peek_mut()` permite que o chamador o altere. Espiadas repetidas reutilizam o mesmo item. A próxima chamada a `next()` consome o item em cache com seu valor atual. Uma consulta vazia também fica em cache. Depois que `next()` entrega esse resultado vazio, uma consulta posterior retoma o cursor subjacente. Descartar o adaptador descarta qualquer item ainda em seu cache.

`chunks(n)` move itens consecutivos para listas de até `n` elementos. Ele produz o grupo parcial final uma vez. Depois que a fonte retorna `Maybe.None` pela primeira vez, o cursor permanece esgotado. O tamanho deve ser positivo.

Use `windows(n)` para ler grupos sobrepostos de `n` itens de um cursor cujo tipo de item implementa `Clone`. Cada janela completa clona seus elementos para uma nova lista. Após a primeira janela, cada novo item da fonte avança a janela em uma posição. Uma fonte menor que a janela produz `Maybe.None`.

`zip_longest(other)` consulta os dois cursores independentemente. Assim que um lado termina, seu lugar em cada par posterior é `Maybe.None`. O cursor combinado termina quando ambos os lados terminam.

`step_by(n)` produz o primeiro item e descarta os itens que pula entre as produções. `inspect(f)` empresta cada item produzido ao callback uma vez, na ordem em que o chamador o lê. O chamador recebe o mesmo item após o retorno do callback.

`cloned()` chama `Clone.clone` do item uma vez para cada referência produzida de qualquer extremidade. Uma consulta vazia pula a clonagem. `cycle()` salva um clone de seu cursor inicial. Quando o cursor atual termina, ele descarta esse cursor e consulta um clone novo uma vez. Se essa consulta for vazia, a chamada retorna `Maybe.None`.

`enumerate().next_back()` lê o comprimento exato do cursor interno antes de consultar sua extremidade traseira, inclusive em um cursor vazio. Leituras reversas mantêm os mesmos índices baseados em zero das leituras diretas.

`scan(state, f)` chama `f` quando o cursor interno produz um item. O callback pode alterar o estado armazenado e retornar `Maybe.None`. Uma consulta posterior continua a partir do estado atualizado.

`filter(predicate)` testa itens até encontrar um para produzir. O predicado recebe uma referência compartilhada para cada item visitado. Em um cursor de duas pontas, `next_back()` testa os itens em ordem reversa.

Quando o cursor interno é de duas pontas e tem tamanho exato, `take(n).next_back()` produz o último item restante nos primeiros `n` itens. Ele descarta quaisquer itens além desse prefixo antes de retornar. Se `skip(n)` encontrar `Maybe.None` durante o salto, essa consulta conta para `n`. Uma chamada posterior continua com a contagem restante de saltos.

`flat_map(f)` lê cada cursor retornado por `f` em ordem. O callback executa uma vez por item externo alcançado. Ele lê o próximo item externo depois que o cursor interno atual retorna `Maybe.None` pela primeira vez. Quando o cursor externo é fundido (*fused*), o cursor resultante também é fundido.

`flatten()` chama `into_iter()` em cada item externo e produz os itens internos em ordem. O primeiro `Maybe.None` de um cursor interno encerra esse cursor. Um cursor externo fundido torna o cursor achatado fundido mesmo quando seus cursores internos podem retomar após `Maybe.None`.

O cursor retornado por `intersperse(separator)` clona seu separador armazenado uma vez entre cada par de itens sucessivos. `intersperse_with(make_separator)` chama a fábrica fornecida nas mesmas posições. Entradas vazias e de um único item não usam separador. Ambos os adaptadores leem o próximo item antes de produzir um separador e mantêm esse item para a chamada seguinte.

`interleave` lê do primeiro cursor, depois do segundo, alternando enquanto ambos produzem itens. Quando um cursor se esgota, o outro fornece os itens restantes. Dois cursores fundidos com o mesmo tipo de item produzem um cursor fundido. Por exemplo, intercalar `1, 2, 3` com `7` produz `1, 7, 2, 3`.

### Encadeamentos idiomáticos {#idiomatic-chains}

```verum
// soma dos quadrados dos números ímpares em 0..100
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// primeiro primo > 1000
let p = (1001..).find(|n| is_prime(n));

// remove duplicatas de uma lista ordenada e junta com vírgulas
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// produz um Map<Int, List<Text>> agrupado por comprimento
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### Armadilha — reutilizar um iterador consumido {#pitfall-re-using-a-consumed-iterator}

Iteradores são de uso único, a menos que implementem `Clone`. Use `.by_ref()`
quando quiser consumir apenas parte de um iterador e continuar iterando
depois.

---

## Células (mutabilidade interior) {#cells-interior-mutability}

### `Cell<T>` — baseada em cópia, `!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // requer T: Clone
c.replace(100);      // retorna o valor antigo
c.take();            // retorna o valor, deixa Default (T: Default)
c.update(|v| v + 1); // aplica função no local
```

### `RefCell<T>` — verificada em tempo de execução, `!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // entra em panic se houver empréstimo ativo
    w.push(1);
}
{
    let r = rc.borrow();           // entra em panic se houver empréstimo mutável ativo
    print(f"{r.len()}");
}

// Variantes sem panic:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — escrita única {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — computação preguiçosa {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // computa na primeira chamada, armazena em cache
```

### Implementações de protocolo {#protocol-implementations}

| Tipo | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | — (mutabilidade interior) | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | — (mutabilidade interior) | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | sim | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` e `RefCell` deliberadamente **omitem `Hash`** — a mutabilidade
interior permitiria que o valor contido (e, portanto, o hash) mudasse
entre inserções e buscas em um `Map<Cell<T>, V>`, quebrando o invariante
do mapa. A mesma política de `Cell<T>: !Hash` / `RefCell<T>: !Hash`.
`OnceCell<T>` é de escrita única: uma vez que `set()` tenha sucesso, tanto
`Eq` quanto `Hash` veem o mesmo valor para sempre, portanto o invariante
Hash–Eq se mantém e `Map<OnceCell<T>, V>` é sólido.

`Display` para `Cell` / `OnceCell` delega transparentemente para o
`Display` do valor interno; o invólucro é invisível para a renderização
voltada ao usuário. `Display` para `RefCell` faz o mesmo quando nenhum
empréstimo mutável está ativo e recorre ao sentinela `<borrowed>` caso
contrário (pois conceder um empréstimo compartilhado para `fmt`
concorrentemente com um empréstimo mutável violaria a verificação
dinâmica de empréstimos; imprimir o sentinela é preferível a entrar em
panic dentro da maquinaria do formatador).

Para equivalentes seguros entre threads, consulte [`sync`](/pt-br/docs/stdlib/sync) (`AtomicCell`,
`Mutex`, `RwLock`, `OnceLock`).

---

## Heap, Shared, Cow, Pin {#heap-shared-cow-pin}

| Tipo | Semântica |
|---|---|
| `Heap<T>` | alocação única no heap; rastreada por CBGR |
| `Shared<T>` | contagem atômica de referências; `Send + Sync` se `T: Send + Sync` |
| `Weak<T>` | referência não proprietária para um `Shared<T>` (quebra ciclos) |
| `Cow<T>` | clone-on-write — `&T` emprestado até você chamar `.to_mut()` |
| `Pin<T>` | encapsula um valor e fornece acesso compartilhado a ele |
| `ManuallyDrop<T>` | encapsula `T` para impedir o descarte automático |
| `MaybeUninit<T>` | encapsula memória possivelmente não inicializada; inicialização segura |

### `Heap<T>` {#heap}

Um `Heap<T>` possui uma alocação. Passar o proprietário por valor transfere
a propriedade. Para tomar emprestado o payload, `as_ref()` e `as_mut()` comparam
a geração e a época armazenadas no proprietário com o cabeçalho da alocação.
Uma incompatibilidade gera um panic.

**Construção**

```verum
Heap.new(value: T) -> Heap<T>                          // panic em OOM
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // padrão de bits 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // sem panic
```

`Heap.new_default()` e a implementação de `Default` para `Heap<T>`
alocam o valor retornado por `T.default()`. Um registro pode fornecer seus
próprios valores iniciais de campo por meio de sua implementação de `Default`.

**Desreferência (verificada por CBGR)**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // desreferência implícita via protocolo Deref — mesma verificação CBGR
```

**Tomando ou transferindo o payload**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` move o valor para fora e libera a alocação.
`into_raw()` mantém a alocação ativa e transfere a responsabilidade por
ela para o chamador. Para retomar a propriedade, chame `Heap.from_raw(p)` uma vez
dentro de um bloco `unsafe` com o ponteiro retornado por `into_raw()`.
`leak()` consome o proprietário e retorna uma referência mutável. A
alocação permanece ativa após o proprietário sair de escopo.

**Introspecção CBGR**

Use os métodos a seguir para inspecionar um proprietário e seu cabeçalho de alocação.

```verum
h.generation()         -> UInt32     // valor em cache da construção
h.epoch()              -> UInt16     // valor em cache da construção
h.is_valid()           -> Bool       // gen + época concordam com o cabeçalho
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // relê o cabeçalho atomicamente (Acquire)
h.current_epoch()      -> UInt16     // relê a época do cabeçalho
h.header_epoch()       -> UInt32     // alias de current_epoch (formato UInt32)
h.capabilities()       -> UInt16     // bits de capacidade do cabeçalho
h.header_size()        -> Int        // tamanho em bytes do cabeçalho CBGR (32)
```

`generation()` e `epoch()` leem os valores armazenados no proprietário.
`header_generation()` e `current_epoch()` leem os valores correspondentes
do cabeçalho de alocação com ordenação acquire.

**Implementações de protocolo**

| Protocolo | Restrição | Comportamento |
|---|---|---|
| `Deref` / `DerefMut` | sempre | `*h` chama `as_ref` / `as_mut` (verificado por CBGR) |
| `Drop` | sempre | Caminho rápido para descarte do payload e `cbgr_dealloc` quando nenhum domínio de hazard está ativo; caso contrário delega para `core.mem.hazard.retire_cbgr_with_drop`, revogando a geração imediatamente e adiando o descarte do payload e a desalocação enquanto qualquer `HazardGuard` / `ThinRefGuard<T>` fixar o bloco. |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — alocação independente |
| `Debug` | `T: Debug` | envolve como `Heap(<inner>)` |
| `Display` | `T: Display` | transparente — delega para `T.fmt`, invólucro invisível |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` e `Weak<T>` {#shared-and-weak}

```verum
// `new` é a única função associada aqui; o restante são MÉTODOS.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

Uma cópia por valor de um manipulador fraco e um `clone()` explícito adicionam, cada um, um observador fraco. Armazenar o manipulador em um registro dá a esse registro seu próprio observador. Depois que o último proprietário forte é descartado, observadores existentes ainda podem ser copiados e suas chamadas a `upgrade()` retornam `Maybe.None`.

`Weak<T>` carrega **`Eq`** e **`Hash`** baseados em identidade — dois
`Weak<T>` comparam como iguais se e somente se foram produzidos a partir da mesma
alocação `Shared<T>` (`pointer + generation + epoch` correspondentes).
Essa é a única igualdade sólida para manipuladores fracos: comparar valores
internos exigiria upgrade seguido de desreferência, mas o upgrade pode falhar
no meio da comparação se outra thread descartar o último `Shared`, quebrando
a transitividade. A igualdade por identidade permite que `Map<Weak<T>, V>` funcione
(caches que quebram ciclos, registros de observadores indexados por chave fraca).
`Debug` em `Weak<T>` renderiza `Weak { gen: N, epoch: M, alive }` ou
`… dropped }` para dumps pós-morte sem vazar ponteiros brutos.

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // clona se for Borrowed
```

### `Pin<T>` {#pin}

`pin.set(value)` requer `T: Unpin`. Ele armazena a substituição e retorna o valor anterior. O chamador assume a propriedade desse valor e deve consumi-lo quando `T` for linear. Chamar `pin.into_inner()` transfere a substituição para o chamador.

O payload reside inline no invólucro. Mover o invólucro pode alterar o endereço do payload.

### Auxiliares de ponteiro bruto {#raw-pointer-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // vazamentos de memória
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
```

### Implementações de protocolo — Display é transparente, Debug é encapsulado {#protocol-implementations-display-is-transparent-debug-is-wrapped}

Tipos de ponteiros inteligentes em `core.base.memory` seguem uma assimetria
deliberada entre **Display** e **Debug**:

| Tipo | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — invólucro invisível | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — invólucro invisível | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — invisível | `Borrowed(<inner>)` / `Owned(<inner>)` |

**Justificativa**:

  * `Display` é para **renderização voltada ao usuário** — `print(x)`,
    `f"…{x}…"`, corpos de erro de protocolos de rede, linhas de log. Ponteiros
    estilo caixa são conceitualmente invisíveis nessa camada:
    `print(Heap.new(42))` deve produzir `42`, não `Heap(42)`.

  * `Debug` é para **payload de log estruturado** — `core.base.log.{trace,debug,info,warn,error}`,
    `f"…{x:?}…"`, dumps estilo gdb, serializadores de snapshot. Aqui o
    invólucro É informação: saber `Heap("hello")` versus `"hello"` bruto
    distingue «com propriedade no heap» de um valor na pilha
    durante a análise de incidentes.

Essa divisão espelha a convenção de `Display` vs. `Debug` em ponteiros de caixa
e se alinha com o [contrato da tripla Display + Debug + Eq](#the-display-debug-eq-triple-error-type-contract)
acima — todo tipo público de ponteiro da stdlib agora fornece
`Display + Debug + Eq + Hash + Clone + Default + Ord` (condicionado pelas
restrições do tipo interno).

Para primitivas completas de memória, consulte [`mem`](/pt-br/docs/stdlib/mem).

---

## `panic` e asserções {#panic-and-assertions}

### Entrando em panic {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // imediato; sem desenrolamento de pilha
exit(code) -> !
```

### Asserções {#assertions}

Asserções principais — sempre ativas, entram em panic em caso de falha:

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

Asserções estendidas (adicionadas para testes com qualidade de referência — consulte
**[Ferramentas → Testes](/pt-br/docs/tooling/testing)**):

```verum
// Comparação de Float com tolerância — use isto EM VEZ DE assert_eq
// em qualquer valor do tipo Float; igualdade IEEE-754 direta quase nunca
// é o que você quer após aritmética.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// Verificação de intervalo inclusivo: falha se v < lo ou v > hi.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// Verificação de ordenação crescente sobre &List<T>. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// Verificação de pertinência. Varredura linear O(n).
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// Espera que a closure entre em panic. Tem sucesso sse isso ocorrer; falha a
// asserção se a closure retornar normalmente. Implementado via
// catch_unwind.
assert_panics<T>(f: fn() -> T, msg: Text)
```

Variantes somente de depuração — removidas em compilações de lançamento (*release*):

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### Marcadores {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### Capturar panics {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

Use `catch_unwind_async` quando o callback aguarda trabalho com `await`. Um retorno
normal produz `Result.Ok(value)`. Um panic que desenrola através desse callback
produz a mesma mensagem e localização no código-fonte que a operação síncrona.

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### Auxiliares de tempo de compilação {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

Com o desenrolamento habilitado, `catch_unwind` retorna `Result.Err(PanicInfo)` quando
o callback entra em panic. Para um panic gerado por `panic_at`, `info.location()`
retorna o arquivo, a linha e a coluna registrados em `Maybe.Some`. Para
`panic(message)`, ele retorna `Maybe.None`. `resume_unwind` preserva a mensagem e a localização originais.

A função insegura [`core.sys.init.set_panic_handler`](./sys.md#initialization)
instala um callback que executa uma vez quando um panic começa. Ele recebe a
mensagem, o arquivo, a linha e a coluna por meio de `&SysInitPanicInfo`. O compilador
deve ser capaz de provar que tanto a chamada quanto a limpeza de quaisquer valores
capturados terminam sem suspender. O tratador padrão escreve os detalhes do panic
na saída de erro padrão.

### `dbg` — imprimir e repassar {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — ambiente do processo {#env-process-environment}

### Argumentos de linha de comando {#cli-arguments}

`args()` retorna o nome do programa seguido por seus argumentos como um `List<Text>`.
No interpretador, o índice zero é o caminho de entrada. Em um executável nativo, ele
é o nome do programa fornecido pelo sistema operacional. Argumentos vazios e valores
literais `--` passados ao programa ocupam, cada um, uma posição.

`args_count()` retorna o número de entradas. `arg(i)` lê uma entrada como
`Maybe<Text>` e retorna `Maybe.None` para um índice fora da lista.
`args_os()` itera sobre as mesmas entradas como texto. Na fronteira do sistema operacional,
UTF-8 malformado é decodificado com o caractere de substituição padrão.

### Variáveis de ambiente {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // iterador sobre (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError` é `NotPresent | NotUnicode(List<Byte>)`.

`vars()` tira um instantâneo (*snapshot*) do ambiente do processo. Cada par contém
o nome e seu valor, incluindo um valor vazio ou quaisquer caracteres `=`
dentro do valor. Alterações feitas após a chamada ficam visíveis a um novo iterador.

### Locais padrão {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME ou USERPROFILE
user() -> Maybe<Text>           // USER ou USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL ou COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP ou /tmp
```

### Informações da plataforma {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" ou "windows"
```

### Saída {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### Utilitários de caminho {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // divide string no estilo PATH
```

---

## `Data` — valor tipado dinâmico {#data-dynamic-typed-value}

Quando você realmente não conhece o esquema (por exemplo, ao ler configuração
JSON arbitrária), `Data` é o valor dinâmico no estilo JSON:

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### Construção e análise sintática {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### Predicados de tipo e acessores {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### Acesso a objetos e arrays {#object-and-array-access}

Um objeto usa uma chave `Text` e um array usa um índice `Int`. Colchetes selecionam
o valor `Data` armazenado, de modo que expressões como `root["items"][0]` podem seguir
valores aninhados. Uma chave ausente, um índice fora do intervalo ou o tipo errado de
contêiner causa um panic.

No macOS, código nativo pode abortar ao construir um objeto `Data` contendo
um array e um segundo campo, antes da primeira busca. O interpretador consegue
construir e indexar o mesmo objeto.

| Operação | Resultado |
|---|---|
| `value.get(key)`, `value.at(index)` | Uma referência compartilhada em `Maybe.Some` quando a posição existe. |
| `value.get_mut(key)`, `value.at_mut(index)` | Uma referência mutável em `Maybe.Some`. Escrever por meio dela atualiza o contêiner. |
| `value.keys()`, `value.values()` | Uma lista opcional de chaves ou valores de um objeto. |

Buscas opcionais retornam `Maybe.None` para uma chave ausente, um índice negativo ou
fora do intervalo, ou um tipo diferente de contêiner. Uma posição contendo
`Data.Null` ainda produz `Maybe.Some`.

### Mesclagem e saída em texto {#merging-and-text-output}

`value.merge(&other)` e `value.deep_merge(&other)` combinam valores.
`value.to_json()` renderiza JSON e `value.to_json_pretty()` adiciona
indentação. Chaves de objetos e valores de texto são colocados entre aspas e escapados.
`value.to_string()` retorna os caracteres originais de um valor de texto e
usa o formato JSON compacto para outras variantes.

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

Para esquemas tipados, prefira tipos registro dedicados com `@derive(Serialize,
Deserialize)` — consulte [`serde.vr`](#serialisation-serialize-deserialize) abaixo.

---

## Serialização — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

O formato é fornecido por uma implementação dos protocolos duais `Serializer` /
`Deserializer` (um por formato: JSON, TOML, YAML, …). A maioria dos tipos de
usuário apenas usa `@derive(Serialize, Deserialize)` e deixa um cog externo
(por exemplo, equivalente a `toml`, `serde_json`) conduzir o formato.

Construtores auxiliares:

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | Um driver de formato toma emprestado seu serializador ativo quando inicia um registro. |
| `RecordSerializer.serialize_field(name, &value)` | Escreve o nome do campo e então pede ao valor para se serializar no mesmo formato. |
| `RecordSerializer.end()` | Consome o escritor e retorna a saída de `serialize_none()` do formato. |

Um erro de nome interrompe a escrita do campo antes que o formato receba seu valor.
Um erro de valor é retornado ao chamador após o nome ter sido escrito.
Um formato que armazena apenas contadores escalares pode finalizar o mesmo escritor com
`end()` após uma escrita de campo bem-sucedida ou após tratar um erro de campo.
Se o formato mantiver uma referência a um valor de campo, esse valor deve viver
enquanto o formato o utilizar.

`SerdeError` é o erro comum: os construtores incluem
`unexpected_type(expected, found)`, `missing_field(name)` e
`unknown_field(name)`.

---

## `error` — backtraces e cadeias {#error-backtraces-and-chains}

Um `StackFrame` expõe seu nome de função, nome de arquivo, linha e coluna. Leia os
quadros (*frames*) de um `Backtrace` por meio de `frames()` em ordem do mais interno para o mais externo.

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| Método | Resultado |
|---|---|
| `Backtrace.capture()` | Captura a pilha de chamadas VBC atual no interpretador. Código nativo retorna um traço vazio. |
| `Backtrace.from_frames(frames)` | Retém os quadros fornecidos em ordem. |
| `bt.frames()` | Toma emprestada a lista de quadros. |
| `bt.is_empty()`, `bt.len()` | Relatam se a lista está vazia e quantos quadros contém. |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### Renderização de cadeias {#chain-rendering}

`format_error_chain(&error)` retorna a primeira descrição seguida por uma
linha começando com `caused by: ` para cada origem. `ErrorChain.new(&error)`
produz as mesmas descrições em ordem. Cada chamada a `next()` avança para
a próxima causa. Uma vez que o iterador retorna `Maybe.None`, chamadas posteriores
retornam `Maybe.None`.

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — protocolo de registro estruturado {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* opaque */ };
```

### Construtores de nível (funções livres) {#level-constructors-free-functions}

Para locais de importação com `mount` que preferem o estilo de função livre em vez de
`LogLevel.Trace`:

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

O próprio `LogLevel` implementa `Eq`, `Ord`, `Clone`, `Copy`, `Hash`,
`Display`, `Debug`, `Default` (padrão é `Info`); `severity()` →
`0..4` e `name()` → `"TRACE".."ERROR"` são os acessores principais.

### Construção de `LogRecord` {#logrecord-construction}

*Métodos construtores encadeáveis (cada um retorna um novo registro):*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | canônico de 3 argumentos |
| `LogRecord.simple(level, message)` | atalho, fields = [] |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — construtor imperativo {#logrecordbuilder-imperative-builder}

Para locais onde um registro é montado ao longo de caminhos de fluxo de controle
(por exemplo, anexando campos condicionalmente antes de finalizar):

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon::disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

Padrões: `Info` / mensagem vazia / sem campos / sem localização de código-fonte.

### Registrando logs com um provedor {#logging-with-a-provider}

`trace`, `debug`, `info`, `warn` e `error` encaminham seu nível e mensagem
para o logger no escopo atual. Declare `using [Logger]` nas funções
que utilizam essas operações e forneça um backend com `provide`.

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` descarta mensagens. Para fornecer um backend da aplicação, implemente
`Logger.log` e `Logger.is_enabled` em seu tipo. Um `provide Logger` aninhado
seleciona o backend interno para aquele bloco e restaura o backend externo quando
o bloco termina. [Provedores de contexto](./context.md)

---

## `coinductive` — análise de produtividade e bissimulação {#coinductive-productivity-bisimulation-analysis}

Use `corec_call` para registrar uma chamada recursiva e sua profundidade de guarda. `check_productivity` relata os nomes das chamadas sem guarda. Para comportamento observado, construa um traço a partir de observações rotuladas com `trace`.

`bisimilar_up_to(left, right, depth)` compara rótulos e payloads em ordem. `Distinct.divergence_at` é o índice baseado em zero da primeira observação divergente, incluindo uma observação presente em apenas um dos lados. `Bisimilar.observed_depth` conta quantas observações concordaram dentro do limite solicitado. Um limite igual a zero não inspeciona nenhum dos traços.

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## Métodos primitivos (`primitives.vr`) {#primitive-methods-primitives-vr}

Métodos inerentes nos tipos numéricos e de caracteres embutidos. Destaques
selecionados — consulte o código-fonte para a lista completa.

Para receptores inteiros com e sem sinal, `x.min(y)` e `x.max(y)` selecionam
o operando menor ou maior usando a ordenação inteira do receptor. Com
`lo <= hi`, `x.clamp(lo, hi)` retorna `lo` abaixo do intervalo, `hi` acima
dele e `x` dentro dele. Todos os três métodos preservam a largura inteira completa,
inclusive para `Int128` e `UInt128`.

`value.format_width(width, fill)` numérico renderiza o texto decimal padrão e
preenche à esquerda. O sinal conta para a largura. Por exemplo, uma largura
de quatro com `.` como caractere de preenchimento renderiza `-7` como `..-7`. Uma largura igual
ou menor que o comprimento do número preserva todos os dígitos.

Os métodos numéricos `to_ne_bytes` e `from_ne_bytes` usam a ordem de bytes do
alvo de compilação. Cada valor ocupa sua largura completa de armazenamento. Por exemplo,
`Int` produz um `List<Byte>` de oito elementos e `UInt128` produz um
`List<Byte>` de 16 elementos. Essas listas são de propriedade independente e mutáveis.
`Int32`, `UInt32` e os tipos de ponto flutuante usam arrays de bytes fixos.
`ISize` e `USize` usam um `List<Byte>` cujo comprimento corresponde à largura de
ponteiro do alvo em bytes. Uma lista passada para `from_ne_bytes` deve conter
exatamente o número de bytes exigido pelo tipo do receptor.

### `Int` (64 bits com sinal) {#int-64-bit-signed}

```
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two
arithmetic:   abs, signum, pow(n), min, max, clamp
checked:      checked_add, checked_sub, checked_mul, checked_div, ...
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, ...
saturating:   saturating_add, saturating_sub, saturating_mul
overflowing:  overflowing_add (-> (T, Bool)), ...
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes
conversion:   to_float, to_binary, to_hex, to_octal, to_text, parse_int
euclidean:    div_euclid, rem_euclid
range:        in_range, ilog2, ilog10, abs_diff
```

Use `n.unsigned_abs()` quando a magnitude precisar caber para todo `Int`.
Seu resultado `UInt64` representa a magnitude de `Int.MIN` exatamente como
`9223372036854775808_u64`.

### `Float` (64 bits) {#float-64-bit}

```
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.NAN
              Float.INFINITY  Float.NEG_INFINITY
classify:     is_nan, is_infinite, is_finite, is_normal,
              is_sign_positive, is_sign_negative
arithmetic:   abs, signum, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(n), exp, log, log10, log2
trig:         sin, cos, tan, asin, acos, atan, atan2
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, copysign, fma, hypot
conversion:   to_int, to_bits, from_bits, to_string, parse_float
```

`Float32` usa precisão IEEE 754 binary32. Uma conversão a partir de `Float`, um
literal `f32` e um literal atribuído a uma ligação `Float32` arredondam todos para essa
precisão. Por exemplo, `16777217.0 as Float32` alarga de volta para
`16777216.0`. `Float32.to_bits()` retorna um `UInt32`. A codificação de
`1.0f32` é `0x3f800000`, e `1e-40` é subnormal em binary32.

### `Bool` {#bool}

```
.count()                // contagem de `true` em uma fatia (idioma de extensão)
.to_int()               // 0 ou 1
.to_text()              // "true" / "false"
parse_bool(text)
```

### `Char` {#char}

```
classify: is_alphabetic, is_numeric, is_whitespace, is_control,
          is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
encoding: encode_utf8, escape_debug
constants:Char.MIN  Char.MAX  Char.UNICODE_LIMIT
```

### `Byte` {#byte}

```
is_ascii, is_ascii_digit, is_ascii_alphabetic, is_ascii_whitespace
to_int, to_char, to_text
Byte.from_int(n)
```

---

## IDs e versionamento {#ids-and-versioning}

### `uuid` — RFC 4122 / 9562 {#uuid-rfc-4122-9562}

```verum
let v4 = Uuid.new_v4();                // 122 bits aleatórios
let v7 = Uuid.new_v7();                // unix-ms de 48 bits + 74 bits aleatórios
let text: Text = v7.to_text();
let back = Uuid.parse(&text)?;
```

v7 é ordenado por tempo — a ordenação lexicográfica corresponde à
ordenação cronológica, ideal para chaves primárias de banco de dados (sem fragmentação de B-tree). O
prefixo de carimbo de tempo de 48 bits vem de
`core.time.system_time.SystemTime.now().timestamp_millis()`
(relógio de parede, `clock_gettime(CLOCK_REALTIME)` em Unix); os
74 bits aleatórios restantes vêm do CSPRNG da plataforma por meio de
`core.sys.common.random_bytes`.

### `snowflake` — IDs de 64 bits do Twitter {#snowflake-twitter-64-bit-ids}

```verum
let mut gen = Snowflake.new(DEFAULT_EPOCH_MS, worker_id)?;
let id: UInt64 = gen.next_id()?;

// Decompor.
let parts = snowflake.parse(id, DEFAULT_EPOCH_MS);
// { timestamp_ms, worker_id, sequence }
```

Layout de bits: `[ 0 | 41-bit unix-ms | 10-bit worker | 12-bit seq ]`.
Cresce monotonicamente dentro de um worker; o gerador expõe
dois erros distintos de regressão de relógio para que relógios de parede não monotônicos
nunca produzam IDs não monotônicos silenciosamente:

- `ClockRegressed(delta_ms)` — o relógio de parede voltou atrás em relação
  ao último ID emitido por este gerador.
- `ClockBeforeEpoch(delta_ms)` — o relógio de parede está **anterior** à
  época configurada (por exemplo, sistemas embarcados com RTC não configurado
  lendo 1970 contra a época do Twitter de 2010, ou testes usando uma época
  futura), evitando *underflow* silencioso na subtração de `UInt64`
  e IDs corrompidos não ordenáveis.

A fonte de relógio de parede é `core.time.system_time.SystemTime.now()
.timestamp_millis()` — `clock_gettime(CLOCK_REALTIME)` em
Linux/macOS, `GetSystemTimePreciseAsFileTime` no Windows.

Satura em 4 M IDs/s por worker (a sequência de 12 bits dá a volta a cada
ms).

Escolha UUID v4/v7 para interoperabilidade entre sistemas, Snowflake para chaves
primárias compactas de banco de dados com particionamento explícito por worker.

### `nanoid` — IDs curtos seguros para URL {#nanoid-url-safe-short-ids}

```verum
let id = nanoid.generate();                                 // 21 caracteres ≈ 126 bits
let short = nanoid.generate_len(10);
let hex = nanoid.generate_with_alphabet(b"0123456789abcdef", 16);
```

Compatível byte a byte com as bibliotecas `nanoid` de JS/Go/Rust/Python.
A amostragem por rejeição sobre a menor máscara de potência de dois que cobre o
alfabeto elimina o viés de módulo. Colisão de aniversário ≈ 1 em 2,4 × 10¹⁸ IDs
no comprimento padrão.

### `semver` — Versionamento Semântico 2.0.0 {#semver-semantic-versioning-2-0-0}

`SemVer` tem campos privados. `SemVer.parse` lê uma versão completa. `major()`,
`minor()` e `patch()` retornam `UInt64`. `prerelease_identifiers()` retorna
`&List<Text>`. Para uma versão de lançamento, a lista é vazia. `Display` inclui metadados de compilação.

```verum
mount core.base.semver.SemVer;

fn main() {
    let a = SemVer.parse(&"1.2.3-beta.1+build.5").unwrap();
    let b = SemVer.parse(&"1.2.3").unwrap();
    assert(a.major() == 1_u64);
    assert(a.prerelease_identifiers().len() == 2);
    assert(a.cmp(&b) is Ordering.Less);
}
```

`cmp` ordena versões por major, minor e, em seguida, patch. Para os mesmos números, um
pré-lançamento precede o lançamento. Compare identificadores de pré-lançamento em ordem, com
identificadores numéricos antes dos alfanuméricos. Para um prefixo compartilhado, a lista mais curta
vem primeiro. Metadados de compilação não afetam a precedência.

`compare_prerelease` compara apenas a parte de pré-lançamento com um `&List<Text>` já analisado
e retorna `Ordering` sem validar os identificadores. Identificadores numéricos de pré-lançamento
podem exceder `UInt64`.

### Requisitos de versão {#version-requirements}

Para [dependências publicadas](/pt-br/docs/reference/verum-toml#version-requirements), use
`core.base.semver_constraint.parse_cargo`. `parse_extended` e seu alias `parse`
também permitem alternativas `||` e espaços ou tabulações entre comparações. Cada
alternativa permite até 32 comparações. Intervalos com hífen e parênteses não são
suportados.

Ambos os analisadores retornam `Result<SemVerConstraint, SemVerConstraintError>`. Componentes
numéricos de versão devem caber em `UInt64`. Zeros à esquerda são inválidos nesses componentes
e em identificadores numéricos de pré-lançamento. Sufixos de pré-lançamento e de compilação exigem uma
versão `major.minor.patch` completa.

`matches_default` aceita um pré-lançamento apenas se uma alternativa correspondente mencionar
explicitamente um pré-lançamento com o mesmo major, minor e patch.
`matches_allow_prerelease` remove essa condição, mas ainda verifica as comparações.
Metadados de compilação não têm efeito na correspondência.

### `glob` — correspondência de padrões estilo shell {#glob-shell-style-pattern-matching}

```verum
glob.matches("src/**/*.rs", "src/foo/bar.rs")    // true
glob.matches("*.rs", "src/lib.rs")               // false — * não cruza /

let pat = glob.compile("target/**")?;
pat.matches_path("target/debug/verum")           // true
```

| Forma | Corresponde a |
| ---- | ------- |
| `*` | sequência de caracteres que não são separadores |
| `**` | qualquer número de segmentos de caminho |
| `?` | único caractere que não é separador |
| `[abc]` / `[a-z]` / `[!abc]` | classe / intervalo / negado |
| `\c` | literal `c` |

`**` segue `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` — a
convenção de Bazel / Cargo / Jest / `.gitignore`.

---

## Veja também {#see-also}

- **[collections](/pt-br/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/pt-br/docs/stdlib/text)** — `Text` (string UTF-8), `Char`, formatador, regex, literais marcados.
- **[mem](/pt-br/docs/stdlib/mem)** — alocador CBGR e a implementação sob `Heap` / `Shared`.
- **[sync](/pt-br/docs/stdlib/sync)** — equivalentes seguros para threads de `Cell`, atômicos, `Mutex`, `RwLock`.
- **[Linguagem → padrões](/pt-br/docs/language/patterns)** — sintaxe de padrões usada com `Maybe` / `Result`.
- **[Linguagem → tratamento de erros](/pt-br/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.
