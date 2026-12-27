---
sidebar_position: 8
title: Funções
description: "Documentação do Verum: Funções."
locale: "pt-br"
canonicalId: "language/functions"
canonicalSha256: "59f72f6eb206215e"
slug: "/pt-br/docs/language/functions"
---

# Funções {#functions}

## Início rápido {#quick-start}

Combine uma `pure fn`, um parâmetro de função de ordem superior (`fn(Int) -> Int`) e
uma atualização de parâmetro `&mut` em um único exemplo executável:

```verum
pure fn square(n: Int) -> Int {
    n * n
}

fn apply_twice(f: fn(Int) -> Int, x: Int) -> Int {
    f(f(x))
}

fn bump(counter: &mut Int, delta: Int) -> Int {
    *counter += delta;
    *counter
}

fn main() {
    assert_eq(apply_twice(square, 3), 81);
    let mut n = 10;
    assert_eq(bump(&mut n, 5), 15);
    assert_eq(n, 15);
    print(f"functions ok: {apply_twice(square, 3)}, n={n}");
}
```

## Anatomia {#anatomy}

```verum
public async fn invoke(callback: async fn(&mut Int) -> Int,
                       counter: &mut Int) -> Int {
    callback(counter)
}
```

De fora para dentro:

- `public` — visibilidade; `pub` também é aceito.
- `async` — permite operações assíncronas; a chamada executa de forma ávida (eager) e retorna seu resultado declarado.
- `fn` — declaração de função.
- `callback: async fn(&mut Int) -> Int` — um parâmetro chamável com um contrato assíncrono explícito.
- `counter: &mut Int` — um parâmetro de referência mutável.
- `-> Int` — o tipo de resultado, sem um invólucro future implícito.
- `{ ... }` — o corpo; sua expressão final fornece o resultado.

Parâmetros genéricos, requisitos de contexto `using [...]`, fronteiras de erro
tipadas e pré-condições ou pós-condições são componentes separados da
assinatura. Contextos fornecem dependências em tempo de execução; propriedades
computacionais descrevem operações inferidas do corpo. Uma anotação de chamável
não estabelece pureza. Consulte [injeção de contexto](./context-system.md),
[tratamento de erros](./error-handling.md) e
[async e concorrência](./async-concurrency.md).

## Modificadores de função {#function-modifiers}

A visibilidade precede os modificadores de função (`visibility` e
`function_modifiers` são produções separadas em `verum.ebnf`). As formas de
visibilidade são `public` (ou a abreviação `pub`), `public(cog)`,
`public(super)`, `public(in path)`, `internal` (atualmente restrito ao módulo
de definição), `protected` e `private` (padrão quando omitido).

A ordem importa para `function_modifiers`:

| Modificador | Significado | Implica |
|-------------|-------------|---------|
| `pure` | solicita uma verificação das propriedades computacionais inferidas | sem expansão de cláusula de contexto; veja as limitações abaixo |
| `meta` / `meta(N)` | executável em tempo de compilação no estágio N | `pure`; pode usar `using` apenas com meta-contextos |
| `async` | executa de forma ávida e retorna o resultado declarado | use `spawn` para uma tarefa separada; futures explícitos têm seu próprio contrato de sondagem |
| `cofix` | ponto fixo coindutivo (correcursivo) | deve satisfazer uma verificação de produtividade |
| `unsafe` | pode realizar operações não verificadas | chamadores exigem bloco `unsafe { ... }` |

Modificadores e requisitos de contexto expressam contratos diferentes. Em
particular, `async` não solicita pureza, e `using [...]` declara dependências
em tempo de execução em vez de um conjunto de propriedades computacionais.

### Modelo de ordem da assinatura {#signature-order-template}

Toda assinatura de função em Verum segue uma ordem canônica de cláusulas (`grammar/verum.ebnf`):

```verum
@verify(formal)                                 // 1. atributos
public                                          // 2. visibilidade (public | pub | public(cog) | ...)
pure async unsafe                               // 3. modificadores (pure -> meta -> async -> cofix -> unsafe)
fn process<T: Ord>(items: &List<T>) -> Int      // 4. fn name<generics>(params) -> ReturnType
    using [Logger, Database]                    // 5. contextos de DI em tempo de execução
    where T: Display                            // 6. restrições genéricas
    requires items.len() > 0                    // 7. pré-condições
    ensures result >= 0                         // 8. pós-condições
{
    items.len()
}
```

### Pureza e propriedades computacionais {#purity-and-computational-properties}

`pure fn` verifica os requisitos computacionais de seu corpo e dos chamáveis
que invoca. Sua regra de propriedades exclui `IO`, `Async`, `Mutates`,
`ReadsExternal`, `WritesExternal`, `FFI` e `Spawns`. Permite `Fallible`,
`Divergent` e `Allocates`: a pureza não estabelece terminação nem ausência de
falhas. Variantes de propriedades específicas de recursos não são todas
cobertas por esta regra de exclusão; consulte a
[implementação de requisitos de propriedades](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/computational_properties.rs).

Uma função pura pode atualizar um campo de um registro que possui. Atribuir
ao mesmo campo por meio de uma referência mutável altera o registro do
chamador e contribui com `Mutates`. O acesso implícito a campos por meio de
`DerefMut` segue a mesma regra. Ler o campo preserva a restrição pura.

Expressões de argumentos padrão e cláusulas `requires`/`ensures` também
contribuem para a restrição da função verificada. Operações desconhecidas
nessas expressões permanecem desconhecidas através de invólucros de
encaminhamento.

Uma função recursiva pode satisfazer um requisito de callback síncrono quando
o compilador consegue seguir toda chamada alcançável e descartar suspensão.
Isso também se aplica a funções mutuamente recursivas em módulos diferentes.
Uma chamada assíncrona ou não resolvida alcançável deixa a restrição em
aberto. Uma função recursiva síncrona ainda pode executar indefinidamente.

Os requisitos de chamada vêm do tipo do chamável selecionado. Uma pegada de
corpo conhecida ou uma restrição declarada pode estabelecer a propriedade
exigida; a ausência de informação não pode estabelecer pureza. Em particular,
nem `fn(A) -> B` nem `async fn(A) -> B` por si só promete um callback puro.

Um parâmetro do tipo `pure fn(A) -> B` exige um callback síncrono cujas
operações satisfaçam a restrição pura. A mesma restrição se aplica a um
callback localmente quantificado como `pure fn<T>(T) -> T`.

```verum
pure fn difference(a: Int, b: Int) -> Int { a * 2 - b }

fn apply(f: pure fn(Int, Int) -> Int, a: Int, b: Int) -> Int {
    f(a, b)
}

fn forward() -> Int { apply(difference, 27, 11) } // 43
fn reverse() -> Int { apply(difference, 11, 27) } // -5
```

Chamar uma função pura emprestada verifica sua invocação. Assumir a posse
também exige contabilizar a limpeza de suas capturas. Em um índice de tipo,
um callback puro sem contexto aplicado a entradas estáveis mantém a identidade
do callback e a ordem de seus argumentos. Por exemplo, dado
`p: C.at(f(x))`, retornar `p` como `C.at(g(x))` exige evidência de que os
valores de índice concordam.

Uma closure ou uma função nomeada pode satisfazer um parâmetro de callback
síncrono quando seus métodos-fonte concretos chamam outras operações
síncronas. Quando o corpo itera sobre um valor possuído, o verificador segue
os métodos `into_iter` e `next` selecionados e verifica a limpeza do cursor e
de seus elementos. Uma função ou closure libera os parâmetros por valor que
ainda possui quando retorna. Retornar um parâmetro inteiro transfere a posse
ao chamador. Um callback pode passar os únicos campos de dois registros afins
para uma função síncrona. Por exemplo, em `sink(left.take(), right.take())`,
cada `take` consome seu registro e retorna seu campo. Se um registro tiver
seu próprio destrutor ou um retorno antecipado o deixar não consumido, sua
limpeza ainda conta para a restrição do callback.
Um construtor de registro que armazena uma cópia de um callback mantém suas
capturas vivas no registro retornado. Um registro de entrada com seu próprio
`Drop` ainda pode executar esse destrutor quando a cópia original sair de
escopo. Uma operação desconhecida em qualquer um desses caminhos deixa a
restrição do callback em aberto.
Por exemplo, um callback pode analisar um `Text` com `parse_int()`,
transformar o valor de sucesso com `Result.map` e transformar o erro com
`Result.map_err`. Ambas as transformações devem satisfazer seus tipos de
callback síncronos declarados. Passar uma transformação assíncrona falha na
chamada que a exige.

A mesma regra se aplica a `@intrinsic(...)`: verificar seus operandos não
estabelece as propriedades computacionais da operação. Sem um contrato de
operação conhecido, o verificador retém uma pegada irrestrita e se recusa a
usá-la como evidência de pureza. Operações rebaixadas para constantes obtêm
seu contrato puro do registro canônico VBC; isso não concede pureza a
operações de tempo de execução nem a seus argumentos. Adição, subtração,
multiplicação e divisão com sinal escalares verificadas têm uma restrição de
construção de valor: podem alocar seu resultado `Maybe` e falhar ao alocar,
mas não chamam código do usuário nem acessam estado externo. O estouro
aritmético é representado por `Maybe.None`. Essa restrição também se aplica a
construtores de dados selecionados, independentemente dos requisitos de seus
argumentos. Instruções excluídas pelos predicados `@cfg` do alvo de compilação
não contribuem com propriedades.

Uma declaração intrínseca sem corpo herda apenas a restrição estabelecida por
seu rebaixamento VBC selecionado, inclusive por meio de aliases importados.
Uma anotação intrínseca em um corpo de código-fonte não substitui a
verificação desse corpo. Uma restrição síncrona exclui suspensão; ela não
estabelece pureza nem remove os requisitos das expressões de argumento.
Operações não classificadas permanecem irrestritas.

O comprimento em bytes e as visões em bytes de `Text`, o comprimento de fatias
e as visões embutidas de ponteiro de fatia/array têm uma restrição de
construção de valor. Eles leem a entrada fornecida e podem alocar ou falhar;
os cálculos de seus operandos retêm seus próprios requisitos.

Um invólucro somente de referência pode preservar a restrição de um intrínseco
antes que seu corpo completo seja verificado quando encaminha parâmetros
declarados diretamente para aquela operação selecionada. Parâmetros genéricos
devem pertencer à declaração, tipos de argumento devem concordar exatamente e
qualquer conversão escalar deve passar na verificação comum de coerção.
Trabalho executável extra, entradas ocultas ou uma conversão não provada não
herdam essa evidência.

Depois que o corpo de um método é verificado, sua restrição inferida
permanece anexada a esse método para chamadas diretas e uso como valor de
função. Outro método com o mesmo nome não pode fornecer essa evidência.

Quando um campo de registro e um método de instância têm o mesmo nome, uma
expressão de membro lê o campo. Caso contrário, um método selecionado como
`counter.read` mantém o tipo concreto do receptor quando se torna um chamável.
Seus parâmetros comuns, resultado e restrição assíncrona ainda se aplicam. Por
exemplo, um método `async fn read(&self, n: Int) -> Int` pode ser armazenado
como `async fn(Int) -> Int`. Um consumidor que exige `fn(Int) -> Int` o
rejeita. Uma assinatura `pure fn` importada fornece uma restrição síncrona
mesmo quando seu corpo de implementação está indisponível.

Informações de propriedades inferidas podem estar indisponíveis para chamadas
antecipadas e declarações importadas. Uma chamada sem evidência suficiente
pode, portanto, ser rejeitada dentro de uma função pura mesmo quando sua
implementação for pura. Não há garantia geral de inferência de propriedades
independente da ordem de declaração nem de transporte completo de
propriedades através de bibliotecas compiladas.

Requisitos de contexto são separados. `using [C]` declara uma dependência em
tempo de execução e é proibido em uma função pura. `using [!C]` não é uma
anotação de pureza, e a exclusão do uso de contexto no corpo não é totalmente
imposta. Propriedades computacionais como IO não são declarações de contexto
disponíveis implicitamente. Consulte [injeção de contexto](./context-system.md)
para as verificações de contexto suportadas.

## Parâmetros {#parameters}

Padrões de parâmetro, não apenas nomes:

```verum
fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

fn process((head, tail): &(Item, List<Item>)) { ... }
```

O parâmetro receptor usa as formas dedicadas:

```verum
fn method(&self) { ... }               // empréstimo imutável
fn mutate(&mut self) { ... }           // empréstimo mutável
fn consume(self) { ... }               // por valor
fn read_checked(&checked self) { ... } // empréstimo provado seguro
```


Em uma função síncrona segura, `@noescape` em um parâmetro nomeado `&T` ou
`&mut T` limita o empréstimo à chamada. A implementação pode ler o referente e
pode modificá-lo por meio de uma referência mutável. Retornar o empréstimo,
armazená-lo em um objeto sobrevivente ou capturá-lo em uma closure retornada
é um erro de tempo de vida. Uma referência já armazenada dentro do referente
mantém seu próprio tempo de vida quando copiada.

Uma closure `move` pode possuir um registro e passá-lo para uma função com
escopo em cada chamada. Se essa função copiar uma referência compartilhada do
registro para seu resultado, o resultado toma emprestado o referente original.
Uma referência ao próprio campo da captura permanece dentro da chamada.

O mesmo atributo em `&self` ou `&mut self` restringe o empréstimo do receptor à
chamada. Um método pode retornar uma referência previamente armazenada no
receptor quando seu referente viver o suficiente. Tomar emprestado o próprio
armazenamento do receptor e retornar esse empréstimo é um erro de tempo de vida.
Um método como `pair.exchange(first, last)` pode retornar ambos os valores
anteriores e armazenar duas novas referências. Cada novo referente deve
permanecer vivo enquanto o chamador usar a referência armazenada
correspondente.

Uma implementação de protocolo herda esse requisito na posição do receptor ou
do argumento, inclusive quando a implementação usa um nome de parâmetro
diferente. Chamadores podem passar um buffer local por meio de uma restrição
de protocolo genérica ou de um receptor de protocolo dinâmico.

### Valores padrão de parâmetros {#default-parameter-values}

Parâmetros finais podem declarar expressões de valor padrão avaliadas sempre
que uma chamada omitir esses argumentos:

```verum
const seed: Int = 42;

fn with_seed(value: Int = seed) -> Int {
    value
}

fn caller() -> Int {
    let seed = 7;
    with_seed()   // avalia para 42 usando o seed do módulo declarante
}
```

A avaliação de argumentos padrão impõe quatro contratos em tempo de
compilação:

- **Isolamento de escopo léxico.** Uma expressão padrão omitida é avaliada no
  escopo léxico de seu módulo declarante (resolvendo constantes, auxiliares,
  tipos e escopo do receptor do módulo declarante). Ela nunca captura variáveis
  locais do chamador, vinculações do módulo do chamador, dicas de tipo de
  retorno do chamador nem vinculações genéricas do chamador.
- **Rejeição de ciclos e profundidade.** Cadeias de argumentos padrão
  cíclicas diretas e mútuas são rejeitadas em tempo de compilação, e a
  elaboração de argumentos padrão aninhados é limitada a uma profundidade máxima
  de aninhamento de 8.
- **Portadores escalares declarados.** Padrões literais serializados são
  validados em relação ao portador escalar semântico declarado do parâmetro, em
  vez de um slot ABI de ponteiro apagado ou dica de tipo textual. Aliases
  inteiros da largura de ponteiro (`USize`, `UIntSize`, `usize`, `ISize`,
  `IntSize`, `isize` e aliases de tipo transparentes sobre eles) mantêm seu
  sinal e domínio completo de 64 bits (`0..=18446744073709551615` para
  `USize`; `-9223372036854775808..=9223372036854775807` para `ISize`). Sufixos
  de literais inteiros devem corresponder ao portador declarado; literais fora
  do intervalo, sufixos incompatíveis e padrões literais escalares em
  ponteiros brutos ou referências não seguras (`*const T`, `*mut T`,
  `&unsafe T`) são rejeitados.
- **Padrões importados de arquivo.** Padrões literais escalares são
  serializados nos metadados do módulo e reproduzidos através de fronteiras de
  arquivo compilado com verificação completa de portador. Expressões padrão
  não literais dependem de seu escopo léxico definidor e são rejeitadas com um
  diagnóstico explícito quando omitidas em uma chamada a uma função importada
  de arquivo, em vez de falhar silenciosamente ou relatar um erro de aridade
  incorreta.

### Nomes em tipos de função {#names-in-function-types}

Uma entrada nomeada em um tipo de função pode aparecer em tipos de entrada
posteriores e no resultado. Cada chamada substitui seus argumentos na ordem em
que foram passados. Aqui o resultado é indexado pelos dois valores fornecidos
a `op`.

```verum
type IndexedResult is protocol {
    pure fn at(first: Int, second: Int) -> Type;
};

fn apply_at<C: IndexedResult>(
    op: fn(left: Int, right: Int) -> C.at(left, right)
) -> C.at(11, 27) {
    op(11, 27)
}
```

Uma declaração `pure fn` sem contexto pode fornecer um índice. Por exemplo,
`difference(left, right)` e `difference(right, left)` selecionam índices
distintos. Um alias de importação preserva a identidade da função original.

```verum
pure fn difference(left: Int, right: Int) -> Int { left - right }

fn keep<C: IndexedResult>(
    left: Int, right: Int, value: C.at(difference(left, right), left)
) -> C.at(difference(left, right), left) {
    value
}
```

Um tipo de função aninhado pode usar uma entrada externa. Uma entrada interna
com o mesmo nome a sombreia. Um nome introduzido dentro de um refinamento como
`Int where |x| true` é local ao seu predicado.

## Retorno {#return}

A última expressão no corpo é o valor de retorno. `return expr;` é um
operador de fluxo de controle para retorno antecipado.

Uma anotação de retorno omitida pode ser inferida a partir do corpo da função.
Use um tipo de retorno explícito em uma fronteira pública; uma função que não
retorna valor tem tipo `()`.

Uma função genérica pode retornar o resultado de um método emprestado em um
parâmetro que possui. Neste exemplo, o cursor é consumido quando `take_first`
retorna. A implementação de `next` selecionada determina se seu item pode
sobreviver ao cursor.

```verum
mount core.base.iterator.Iterator;
mount core.base.maybe.Maybe;

fn take_first<I: Iterator>(mut cursor: I) -> Maybe<I.Item> {
    cursor.next()
}
```

Um cursor que produz um inteiro pode retorná-lo por valor. Um cursor que copia
uma referência compartilhada de um campo pode retornar essa referência enquanto
seu alvo original viver. Retornar uma referência para um inteiro armazenado
dentro do cursor produz `E312` porque o armazenamento do cursor termina no
retorno. A mesma verificação se aplica através de uma função de
encaminhamento e através de uma declaração importada.

Um trabalhador (worker) pode manter uma referência para dados de posse do
chamador entre uma sondagem pendente e a próxima. Por exemplo, um invólucro
pode chamar `self.work.read(&mut self.clock)` e retornar o trabalhador ao
chamador. Se o `read` selecionado armazenar uma referência ao relógio do
invólucro no trabalhador retornado, a chamada produz `E312` porque o relógio é
destruído com o invólucro. A mesma verificação se aplica quando o chamador
importa a implementação de um arquivo.

A mesma regra se aplica quando uma função retira um trabalhador de um slot
mutável `Maybe<F>`. Ela pode colocar o trabalhador de volta em `Pending` e ler
um resultado de dados possuídos pelo chamador na próxima sondagem. Armazenar
uma referência ao contexto temporário da sondagem no trabalhador produz `E312`
mesmo quando a função retorna apenas um booleano.

Um método estático pode retornar o mesmo tipo de resultado. Por exemplo, uma
implementação de `Source<T>` pode declarar
`origin<I: Feed<Item = T>>(input: I) -> T`. Se o método `read` selecionado
copiar uma referência existente de `input`, `Source<&Int>.origin(input)`
retorna uma referência para o inteiro original. Esse inteiro deve sobreviver
ao resultado. O mesmo requisito se aplica quando `origin` encaminha `input`
para um auxiliar genérico que chama `read`.

Uma tupla pode carregar o resultado do método ao lado de sua entrada original.
Aqui `pair(73)` retorna `(73, 73)`. Para um registro com um campo de
referência compartilhada, o `clone` selecionado pode copiar a referência
existente do campo quando seu alvo sobreviver ao par retornado.

```verum
mount core.base.protocols.Clone;

fn pair<T: Clone>(value: T) -> (T, T) {
    let other = value.clone();
    (other, value)
}
```

Um resultado `List<T>` declarado suporta copiar arrays numéricos empacotados
produzidos diretamente para uma nova lista expansível, sujeito às
[limitações de retorno de arrays](./types.md#returning-an-array-as-a-list).
Isso se aplica na própria fronteira de retorno da função ou closure.

A propagação de erro com `?` usa a fronteira de retorno da função ou closure
mais próxima, a menos que um `try` nesse mesmo chamável trate a falha. Tipos
esperados para campos de registro, argumentos e variáveis locais anotadas não
substituem o tipo de retorno do chamável. Consulte
[propagação de erros](/pt-br/docs/language/error-handling).

## Funções geradoras {#generator-functions}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

async fn* stream_events() -> Event using [Ws] {
    while let Maybe.Some(e) = Ws.next().await {
        yield e;
    }
}
```

**Uma geradora declara o tipo que ela PRODUZ (`yield`), não o tipo que ela retorna.**
`fn* fibonacci() -> Int` é uma função cujos chamadores recebem um
`Iterator<Item = Int>`; o `-> Int` descreve um único `yield`. Escrever
`-> Iterator<Int>` diz que a geradora produz iteradores inteiros.

- `fn*` — geradora síncrona; declare `-> T`, os chamadores recebem `Iterator<Item = T>`.
- `async fn*` — geradora assíncrona; declare `-> T`, os chamadores recebem
  `AsyncIterator<Item = T>`, que é um `Stream<T>`.

`grammar/verum.ebnf` declara a regra na produção `yield`
(`fn* range(n: Int) -> Int`), e a biblioteca padrão a escreve da mesma
forma: `core/shell/command.vr` declara
`async fn* stream_lines(&self) -> Result<Text, ShellError>`, produzindo um
resultado por vez.

## Invariantes de laço e cláusulas decreases {#loop-invariants-and-decreases}

Laços dentro de funções verificadas aceitam duas cláusulas:

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    decreases hi - lo
{
    ...
}
```

- `invariant` — deve valer na entrada e após cada iteração.
- `decreases` — uma medida bem-fundada que decresce estritamente a cada
  iteração. Prova a terminação.

## Contratos {#contracts}

### `requires` — pré-condições {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Múltiplas pré-condições podem ser separadas por vírgula em uma única cláusula `requires`
ou conjungidas repetindo a palavra-chave `requires` em linhas separadas.

### `ensures` — pós-condições {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Múltiplas pós-condições podem ser escritas separadas por vírgula em uma
única cláusula `ensures` ou repetindo a palavra-chave `ensures`; `where
ensures <expr>` também é aceito para pós-condições (`where requires`
não é analisado sintaticamente). `result` refere-se ao valor de retorno. Consulte
**[verificação → contratos](/pt-br/docs/verification/contracts)** para a
gramática completa das cláusulas.

### `old(expr)` em pós-condições {#old-expr-in-postconditions}

`old(expr)` captura o valor de `expr` na entrada da função — útil para
contratos de «delta»:

```verum
fn push<T>(xs: &mut List<T>, x: T)
    ensures xs.len() == old(xs.len()) + 1
{
    xs.push(x);
}
```

### `invariant` + `decreases` — contratos de laço {#invariant-decreases-loop-contracts}

```verum
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()          // verdadeiro em toda iteração
        decreases hi - lo                             // estritamente decrescente → terminação
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

O `invariant` deve implicar a pós-condição quando conjungido com a negação da
condição do laço. A expressão `decreases` deve ser um valor não negativo e
bem-fundado que decresce estritamente a cada iteração — ela prova que o laço
termina.

### Como os contratos são descarregados {#how-contracts-are-discharged}

1. Cláusulas `requires` / `ensures` geram obrigações SMT na **Fase 3a**
   (contratos) e na **Fase 4** (análise semântica).
2. `invariant + decreases` geram obrigações locais ao laço na Fase 4.
3. Cada obrigação é despachada para um único adaptador de solucionador ou
   para o portfólio, conforme a estratégia `@verify(...)` da função.
4. Os resultados são armazenados em cache pela impressão digital SMT-LIB e
   reutilizados entre compilações incrementais.

Consulte **[verificação → contratos](/pt-br/docs/verification/contracts)** para
a semântica completa e
**[livro de receitas → adicionando verificação](/pt-br/docs/cookbook/adding-verification)**
para um passo a passo guiado.

## Tratamento de erros {#error-handling}

```verum
fn parse_port(s: Text) throws(ParseError) -> Result<Int, Error>
{
    let n = s.parse<Int>()?;
    if n < 0 || n > 65535 {
        throw ParseError.OutOfRange(n);
    }
    Ok(n)
}
```

- `?` propaga um `Result.Err` ou `Maybe.None` por meio da conversão de
  retorno do chamável ou de seu manipulador `try` local.
- `throw E` constrói e propaga um erro. Fora de um bloco `try ... recover`,
  usar `throw` em uma função sem uma cláusula `throws(...)` correspondente
  emite um aviso do compilador (declare `throws(...)` na assinatura ou trate o
  erro em `try ... recover`).

## Closures {#closures}

Um valor comum `fn(T) -> U` pode representar uma função nomeada ou uma
closure com um ambiente compartilhado. Uma closure usa
`|parameters| expression`; escreva `|| expression` quando não houver
parâmetros.

Um contrato de chamável fornece os tipos de parâmetros omitidos da closure.
Quando você anota um parâmetro, ele deve aceitar toda entrada que o chamador
possa passar. Por exemplo, uma closure que recebe `Bool` não pode preencher um
parâmetro `fn(Int) -> Int`. A mesma regra se aplica a `fn<A>(A) -> A` para
toda escolha de `A`.

Uma coerção para um tipo de função exige um chamável com uma assinatura
compatível. Um inteiro ou ponteiro bruto não pode fornecer um callback, mesmo
dentro de `unsafe`.

```verum
fn probe() -> Int {
    let value: Int = 7;
    let f = || value;
    f()
}
```

Esta função retorna `7`. A criação de closure verifica o tipo de declaração
original de cada valor capturado. Capturas possuídas devem ter uso
irrestrito: um recurso afim ou linear não pode entrar em um chamável
compartilhado comum. Evidência de tipo ausente é uma recusa, não permissão
para copiar. Tipos de parâmetro e resultado de função não descrevem a posse
de seu ambiente.

No interpretador, uma captura imutável possui uma cópia feita usando as
regras comuns de cópia por valor do tipo capturado. Copiar o chamável
resultante retém esse mesmo ambiente. Seus valores capturados são destruídos
quando o proprietário final do chamável é liberado. Vincular um chamável lido
de um campo de registro também retém um proprietário; encerrar essa
vinculação não invalida o chamável do registro.

Uma função genérica pode retornar uma closure que chama uma função
fornecida. Quando essa função retorna uma cópia de uma referência
compartilhada capturada, a referência retornada ainda aponta para o valor
original. Neste exemplo, `later(4)` retorna uma referência para `value`, e
`probe_reference()` lê `73`.

```verum
fn relay_read<T>(read: fn(Int) -> T) -> fn(Int) -> T {
    move |n: Int| -> T { read(n) }
}

fn probe_reference() -> Int {
    let value = 73;
    let saved = &value;
    let read: fn(Int) -> &Int = move |_n: Int| -> &Int { saved };
    let later = relay_read(read);
    *later(4)
}
```

O valor original deve viver até o último uso da referência. Se a função
fornecida tomar emprestado um campo de seu próprio receptor capturado, esse
receptor também deve permanecer vivo enquanto o resultado estiver em uso.

Callbacks puros carregam os mesmos requisitos de armazenamento quando uma
closure retornada os chama. A restrição de entrada `A: Copy` permite que cada
invocação passe seu argumento ao primeiro callback e libere o argumento
original sincronamente.

```verum
mount core.base.protocols.Copy;

public fn compose<A: Copy, B, C>(
    first: pure fn(A) -> B, second: pure fn(B) -> C,
) -> fn(A) -> C {
    move |value: A| -> C { second(first(value)) }
}
```

Com duplicação seguida de soma três, a composição mapeia 20 para 43. Inverter
os callbacks mapeia 20 para 46 e 11 para 28. Se um callback genérico puder
retornar uma referência para seu próprio armazenamento capturado, o chamador
deve estabelecer que a referência permanece válida. Importar a composição de
um módulo compilado preserva essa verificação.

Um método de instância também pode ser salvo como um chamável. Avaliar
`let read = make_counter().read` avalia `make_counter()` uma vez e mantém o
receptor resultante disponível para cada chamada. O temporário original e a
cópia do chamável seguem, cada um, as regras comuns de destruição. Para salvar
um método que recebe `&mut self` em um registro, vincule-o por meio de uma
referência mutável ativa, como
`let loan = &mut counter; let update = loan.update;`. Chamadas por meio de
`update` então alteram `counter`. Um registro mutável que exigiria uma célula
de captura com posse recebe um diagnóstico quando essa célula não possui ciclo
de vida tipado.

Capturas mutáveis usam células compartilhadas. A verificação se aplica ao
conteúdo da célula, portanto encaixotar um recurso não contorna sua restrição
de posse:

```verum
fn probe() -> Int {
    let mut value: Int = 7;
    let f = || { value = value + 1; value };
    f();
    f()
}
```

Esta função retorna `9`: ambas as chamadas acessam a mesma célula.
Compartilhar um chamável não promete estado independente nem segurança entre
threads. Referências explícitas mantêm seu tipo de referência e permanecem
sujeitas às regras de empréstimo e tempo de vida; esta verificação de posse
não prova essas regras por si só. Células de captura mutáveis não carregam o
ciclo de vida tipado necessário para argumentos chamáveis possuídos ou
proprietários chamáveis capturados. Essas fronteiras recusam o portador sem
suporte; a invocação local baseada em célula continua disponível no
interpretador.

Closures genéricas mantêm os argumentos de tipo exatos de seu criador,
independentemente dos valores capturados. Esses argumentos permanecem
disponíveis após o retorno do criador, inclusive quando a closure cria outra
closure:

```verum
fn make<T>(value: T) -> fn() -> T {
    || { let inner = || value; inner() }
}

fn probe() -> Int {
    let f = make(7);
    f()
}
```

Esta função retorna `7`. Instanciações diferentes mantêm argumentos de tipo
separados. A invocação, callbacks síncronos e recuperação de pânico usam a
evidência da própria closure. A especialização nativa segue a criação da
closure e especializa corpos aninhados, removendo argumentos de tipo
dinâmicos. A execução nativa exige que o produtor exato do chamável permaneça
disponível para o rebaixador (lowerer). Ambientes imutáveis formados e
copiados localmente têm ciclos de vida tipados; valores chamáveis que cruzam
parâmetros, valores de retorno, armazenamento em agregados ou junções de fluxo
de controle são recusados quando seu contrato de produtor não pode ser
estabelecido. Nem uma assinatura correspondente nem um ponteiro com o formato
esperado concede essa autoridade ausente. A recuperação completa de todos os
valores de funções nomeadas e ambientes mutáveis está fora do contrato de
rebaixamento nativo.

Argumentos ausentes, tipos associados não resolvidos e slots genéricos
legados ambíguos são recusados. Um valor de função genérica nomeada precisa
de uma assinatura chamável esperada completa para determinar seus argumentos
de tipo. Bytecode legado com valores capturados, mas sem tipos de captura
declarados, deve ser recompilado.

Uma closure tem sua própria fronteira de retorno e recuperação. Seu `?` usa
seu próprio tipo de retorno, seja escrito explicitamente ou inferido de sua
assinatura chamável. Um `try` externo que envolve a expressão da closure não
se torna o manipulador da closure. Consulte
[chamáveis aninhados e recuperação](/pt-br/docs/language/error-handling#nested-callables-and-recovery).

## Declarações antecipadas {#forward-declarations}

Em blocos `extern` e corpos de protocolos, `fn` termina com `;` em vez de
um corpo:

```verum
extern "C" {
    fn malloc(size: Int) -> &unsafe Byte;
    fn free(ptr: &unsafe Byte);
}

type Describable is protocol {
    fn describe(&self) -> Text;
};
```
