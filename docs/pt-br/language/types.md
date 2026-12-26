---
sidebar_position: 3
title: Tipos
description: "Sistema de tipos unificado do Verum — primitivos, registros, tipos soma, tuplas, arrays, fatias, funções, genéricos, refinamentos, tipos dependentes e tipos de capacidade."
locale: "pt-br"
canonicalId: "language/types"
canonicalSha256: "c62fc860bf38143e"
slug: "/pt-br/docs/language/types"
---

# Tipos {#types}

O Verum possui uma única forma de definição de tipos: `type Name is ...;`. O que
segue `is` determina qual espécie de tipo você define — um registro, tipo
soma, newtype, apelido de tipo, refinamento, par dependente ou protocolo:

```verum
type Point is { x: Float, y: Float };                     // registro
type Shape is Circle { radius: Float } | Point;           // tipo soma
type UserId is (Int);                                     // newtype
type NonEmptyText is Text { self.len() > 0 };             // refinamento
type Show is protocol { fn show(&self) -> Text; };        // protocolo
```

Todos os tipos semânticos de coleção e texto usam nomes que revelam a
intenção — `List<T>`, `Map<K, V>`, `Set<T>`, `Text`, `Maybe<T>`, `Result<T, E>`
e `Heap<T>` — em vez de nomes específicos de implementação.

## Primitivos {#primitives}

| Tipo | Descrição |
|------|-----------|
| `Bool` | `true` ou `false` (1 byte) |
| `Int` | inteiro canônico com sinal de 64 bits |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | inteiros com sinal de tamanho fixo |
| `UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128` | inteiros sem sinal de tamanho fixo |
| `ISize`, `USize` | inteiros do tamanho de ponteiro da plataforma |
| `Float` / `Float64` | ponto flutuante IEEE 754 canônico de 64 bits |
| `Float32` | ponto flutuante IEEE 754 de 32 bits (veja a nota do Nível 0 abaixo) |
| `Char` | valor escalar Unicode (4 bytes, U+0000..U+10FFFF) |
| `Text` | string UTF-8 (em `core.text`) |
| `Byte` | apelido para `UInt8` |
| `()` | unit (0 bytes) |
| `!` / `Never` | never (tipo bottom inabitado) |
| `unknown` | tipo topo (deve ser estreitado antes do uso) |

:::warning{title="`Float32` não realiza estreitamento no Nível 0"}
No interpretador VBC de Nível 0, um valor `Float32` carrega um padrão de
bits `f64` e despacha para os métodos de `Float`:

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 (codificação f64; f32 é 1065353216)

let y: Float32 = 16777217.0;    // 2^24 + 1, não representável em f32
print(f"{y}");                  // 16777217 (f32 real arredonda para 16777216)

let small: Float32 = 1e-40;     // subnormal como f32
print(f"{small.is_normal()}");  // true (avaliado no intervalo de f64)
```

A anotação `Float32` é verificada pelo sistema de tipos, mas o Nível 0
mantém armazenamento em tempo de execução de 64 bits. Todo método de
`Float32` cuja resposta depende da largura em bits (`to_bits`, `from_bits`,
`is_normal`, `is_subnormal` e limites de arredondamento) é avaliado em
precisão de 64 bits no interpretador, enquanto verificações invariantes à
largura (`is_finite`, `is_nan`) concordam em ambas as larguras.
:::

## Tipo vazio {#empty-type}

O tipo `!` não possui valores. Uma expressão divergente pode ser usada onde
qualquer tipo de resultado é esperado; isso não torna `!` igual a esse tipo.
Nem `()`, nem um valor `unknown`, nem um literal de registro podem
construí-lo. Apelidos preservam essa regra, enquanto a grafia de um tipo
nominal não relacionado não concede nenhum comportamento especial.

`core.math.logic.Void` é um apelido de `!`. Seu registro `Proof<P>` retém
um valor real de `P` como sua testemunha; um inteiro arbitrário não prova
uma proposição arbitrária.

## Registros (tipos produto) {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

Literais de registro:

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User  { id: my_id, email: em, age: 28 };
```

Um literal de registro deve nomear **todos** os campos que o tipo declara:

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

Essa regra vale em qualquer lugar onde um literal de registro apareça e
independentemente de como seu cabeçalho seja escrito — `Point { … }`,
`Self { … }` dentro de um bloco `implement`, uma vinculação `let` anotada ou
uma expressão de retorno de função.

A atualização de registro preenche os campos restantes a partir de um valor
base e é a única forma que pode nomear um subconjunto de campos:

```verum
let p2 = Point { x: 3.0, ..p };    // copia y de p
```

### Visibilidade de campos {#field-visibility}

Exportar um registro deixa os campos não marcados privados ao seu módulo
declarante. Torne um campo `public` para permitir acesso direto a partir de
outros módulos. Em vez disso, uma fábrica pública e acessadores podem
fornecer acesso controlado. Os exemplos acima usam campos em seu módulo
declarante.

Ler, escrever ou nomear um campo em um padrão requer acesso a esse campo.
A construção requer acesso a todos os campos, incluindo aqueles fornecidos
por `..base` ou por um valor padrão. Você pode passar ou emprestar um valor
de seu tipo nomeado sem acessar seus campos privados.

Converter para um registro estrutural fechado não pode expor campos
privados. Converter de volta para um tipo nomeado requer permissão para
construí-lo, mesmo que os campos tenham nomes e tipos idênticos.

### Polimorfismo de linhas {#row-polymorphism}

Tipos registro podem ser *extensíveis* — especifique campos conhecidos e
deixe o restante em aberto por meio de uma variável de linha ao final.
Funções polimórficas em linha funcionam com qualquer registro que possua
pelo menos os campos listados:

```verum
// Aceita qualquer registro com um campo `x: Int`, independentemente do que
// mais ele contenha. A variável de linha `r` captura os campos restantes.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r unifica com { y: Int }
get_x(p3d);  // OK — r unifica com { y: Int, z: Int }
```

Múltiplos campos conhecidos mais uma variável de linha:

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

Polimorfismo de linhas aninhado — cada registro interno pode carregar sua
própria variável de linha:

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

Um registro fechado — sem variável de linha — requer uma correspondência
exata no conjunto de campos; código polimórfico em linha é projetado para
ser estritamente mais permissivo. Observe que a forma aberta atualmente
*faz o parsing* sem impor a restrição de presença de campo: um registro em
que faltam os campos nomeados ainda não é rejeitado. Veja
**[Polimorfismo de Linhas](/pt-br/docs/language/row-polymorphism)** para o
status atual.

## Tipos soma (variantes) {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Variantes sem carga útil, com campos nomeados ou com cargas úteis em tupla
são todas suportadas na mesma declaração.

Campos nomeados de variantes têm sua própria visibilidade. Exportar um tipo
soma não exporta seus campos privados. Fora do módulo declarante, a
construção requer acesso a todos os campos na carga útil selecionada.
Padrões podem vincular campos visíveis e omitir o restante com `..`; nomear
explicitamente um campo privado é rejeitado mesmo com `_`. Importações
renomeadas e apelidos de tipo preservam a visibilidade de campos da
declaração original.

Um construtor com carga útil em tupla copia um valor irrestrito lido de um
local nomeado ou de uma desreferência explícita. Uma variável local afim ou
linear transfere sua posse para a carga útil. Uma carga útil de referência
mantém seu tipo de referência e aponta para o valor original. Um valor
recém-computado torna-se a carga útil diretamente.

A saída nativa ainda tem uma limitação para cargas úteis de registro
construídas a partir de uma desreferência explícita: com
`Choice.Value(*borrowed)`, uma mutação posterior do registro original pode
alterar a carga útil.

Construtores ficam no espaço de nomes do tipo:

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

Um construtor retém seu tipo soma declarante e argumentos de tipo. Por
exemplo, `Color.Red` tem tipo `Color`; restrições de protocolo são
verificadas contra esse tipo declarado. Construir um caso declarado ou um
registro em tupla pode alocar e falhar, mas não invoca um callback do
usuário nem acessa estado externo, portanto é permitido em uma `pure fn`.
Chamadas que computam a carga útil retêm suas próprias propriedades
computacionais; envolver uma chamada assíncrona ou impura em um construtor
não torna essa chamada pura. Uma função que sombreia um nome de construtor
mantém o próprio contrato da função.

Declarações soma distintas permanecem tipos diferentes mesmo quando seus
casos e cargas úteis coincidem, ou quando uma declaração contém todos os
casos de outra. Converta entre eles construindo explicitamente os casos de
destino. Um [apelido](#type-aliases) transparente retém a declaração
original; inspecionar seus casos com correspondência de padrões não altera
essa identidade.

## Tuplas {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

A vírgula final constrói uma tupla de um elemento tanto no valor `(42,)`
quanto no tipo `(Int,)`. Parênteses sozinhos agrupam a expressão ou o tipo
contido neles.

Um componente de tupla pode nomear o valor usado para tipar um componente
posterior. Em `(key: Int, C.at(key))`, o método puro `C.at` seleciona o
tipo do segundo componente. Um par `p` possui `p.1: C.at(p.0)`.
Desestruturar ambos os componentes juntos preserva essa relação. Misturar o
primeiro componente de um par com o segundo componente de outro exige
evidência de que seus índices concordam.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

Uma escrita em `p.0` ou um empréstimo mutável dele invalidaria `p.1`.
Substitua o par inteiro quando sua carga útil antiga puder ser descartada.
Um refinamento bruto como `(key: Int, Int where |value| value == key)`
recebe um diagnóstico; use uma família de tipos verificada para uma
dependência em um valor anterior.

Selecionar um campo afim de uma tupla recém-retornada transfere esse campo
e descarta seus irmãos. Por exemplo, `let sender = oneshot<Int>().0;` mantém
o remetente; o receptor descartado fecha o canal antes da instrução
seguinte, e chamar `sender.send(73)` então retorna `Result.Err(73)`.

Uma declaração como `type Position is (Int, Int);` introduz um registro em
tupla nomeado. Construa-o com `Position(12, 5)`. A expressão `(12, 5)` tem o
tipo anônimo `(Int, Int)`. Ambas as formas suportam padrões posicionais. Em
um padrão como `(first, .., last)`, a última vinculação seleciona o último
campo declarado, inclusive quando o produto está aninhado dentro de um caso
de soma.

## Arrays e fatias {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // array de tamanho fixo
let zeros: [Int; 10] = [0; 10];                // elemento repetido
let ys: &[Int]       = &xs[..];                // fatia (referência que carrega comprimento)
```

`[T; N]` é um tipo de **tamanho fixo**: `N` faz parte dele, portanto
`xs.len()` é uma constante em tempo de compilação e não pode mudar sob uma
vinculação.

Um array fixo pode chamar métodos declarados em fatias. Por exemplo,
`mac.finalize().to_list()` avalia um resumo em array fixo uma vez e copia
seus bytes para a lista. Um receptor compartilhado pode ler o array original;
um método de fatia mutável exige um array gravável ou um valor de array
novo.

Um parâmetro de tipo `[T; _]` deixa o comprimento sem especificação enquanto
mantém o tipo de elemento `T`. Com `pairs: &[(Int, Bool); _]`, um laço
`for pair in pairs` lê um `Int` de `pair.0` e um `Bool` de `pair.1`.

Uma referência para um array **converte-se em fatia** (unsizes). Todas as
três grafias abaixo produzem uma referência de fatia que carrega
comprimento, de modo que uma função que recebe `&[T]` aceita um array
diretamente:

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // referência simples — ajusta para comprimento 5
total(&xs[..]);     // subfatia explícita do intervalo completo — comprimento 5
total(&xs[1..3]);   // janela mais estreita — comprimento 2
```

Um intervalo em um array, fatia ou `List<T>` empresta seus elementos. Tanto
`xs[1..3]` quanto `&xs[1..3]` produzem uma `&[T]` compartilhada sobre os
mesmos dois elementos. Quando `xs` é gravável, `&mut xs[1..3]` permite
atualizações nesses elementos. A visualização empresta seu armazenamento de
suporte durante seu tempo de vida.

Escrever por meio de uma fatia mutável atualiza o array do chamador:

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys agora é [0, 10, 20, 30]
```

### Retornando um array como lista {#returning-an-array-as-a-list}

Para uma função ou closure com resultado declarado `List<T>`, um array
numérico empacotado retornado diretamente pode ser copiado para uma nova
lista. O retorno aloca armazenamento de lista e copia cada elemento, de modo
que o chamador pode expandir o resultado com `push`. Um array vazio produz
uma lista vazia que também pode crescer. A cópia leva tempo proporcional ao
número de elementos.

Essa conversão usa a declaração canônica `List` e sua operação de construção
suportada. Um tipo de usuário com o mesmo nome, argumentos genéricos
correspondentes ou um marcador `ArrayCoercible` por si só não a autoriza.

Esse suporte cobre `return` explícito e expressões de cauda para arrays de
bytes, inteiros e ponto flutuante construídos localmente. O compilador deve
conseguir rastrear a construção do array e os movimentos diretos de valor
até o retorno, inclusive através de blocos aninhados simples. Uma closure
usa seu próprio tipo de resultado declarado.

Conversão automática não é estabelecida para parâmetros de array
arbitrários, resultados de outras chamadas de função ou valores
selecionados entre ramos e laços. Uma anotação de tipo de array sozinha não
estabelece essa conversão. Retornar uma lista existente preserva o
armazenamento da lista; declarar um tipo de lista em um argumento, campo de
registro ou variável local não habilita a mesma conversão de retorno
naquele outro local.

### Buffers de bytes e FFI {#byte-buffers-and-ffi}

Um literal de array de bytes tipado explicitamente cria um buffer
empacotado contendo `N` bytes contíguos. Um `[0; N]` não anotado usa
armazenamento geral de lista. Anotar um valor retornado por uma chamada como
`[Byte; N]` por si só não copia esse valor para um buffer de bytes contíguo.
O acesso bruto a bytes deve seguir o
**[contrato de buffer de bytes FFI](/pt-br/docs/architecture/intrinsic-and-abi-contracts#ffi-byte-buffer-contract)**
para a construção real do buffer e o backend alvo.

```verum
let mut buf: [Byte; 128] = [0; 128];   // empacotado, contíguo para ABI
let ptr = buf.as_ptr();                 // endereça buf[0], não um cabeçalho
```

Para o buffer empacotado acima, `.as_ptr()` e `.as_mut_ptr()` retornam o
endereço do primeiro elemento, quer sejam chamados no buffer ou em uma
subfatia. A aritmética de indexação se mantém: o ponteiro de `&buf[1..]`
está exatamente um byte além do ponteiro de `&buf[..]`.

## Tipos de função {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

**Tipos** de função incluem:

- um marcador opcional `async` ou `pure`,
- tipos de parâmetro (opcionalmente nomeados para assinaturas dependentes),
- tipo de retorno,
- cláusula opcional de contexto `using [...]`,
- quantificação universal de posto 2 para tipos de posto superior:
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (o chamador _não_ escolhe `R` — a
  função deve funcionar para todo `R`).

O resultado de `async fn(A) -> B` é `B`: chamá-la não constrói um futuro
implícito. Um chamável síncrono pode satisfazer um parâmetro de chamável
assíncrono; o inverso exige que o contrato síncrono seja estabelecido.
Nenhuma das anotações promete pureza. `using [...]` descreve dependências de
contexto em tempo de execução, separadamente das propriedades
computacionais inferidas. Limites de erro tipados pertencem a declarações de
função; `throws(E)` não é sintaxe de tipo chamável.

## Apelidos de tipo {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

Apelidos são transparentes — o compilador trata `UserId` e o `Int`
refinado subjacente como o mesmo tipo para unificação.

Uma chamada estática por meio de um apelido de tipo retém os tipos de
parâmetro e as propriedades computacionais do método selecionado. Um
callback síncrono pode chamar o mesmo método síncrono por qualquer uma das
grafias. Um construtor de carga útil alcançado por meio de um apelido
também verifica as computações em seus argumentos.

Uma fábrica genérica pode retornar um registro que contém um callback. Por
exemplo, `Rule<Int>.new(even)` pode armazenar a função nomeada `even` em um
`Rule<Int>`. Uma fábrica que armazena um argumento emprestado também carrega
seu tempo de vida para o registro retornado.

O escopo da linguagem inclui os apelidos de baixo nível `Epoch` (`Int`),
`u32` (`UInt32`) e `RawPtr` (`*mut Int`). Parâmetros de tipo declarados,
declarações de tipo locais e tipos explicitamente montados podem sombrear
esses nomes. Declarações qualificadas de arquivo retêm seu proprietário em
vez de substituir um apelido da linguagem por meio de um nome curto
correspondente.

A representação VBC ABI de um ponteiro bruto é opaca. Seu layout por si só
não estabelece posse nem uma testemunha tipada de cópia/destruição.
Metadados de campo de origem retêm um tipo semântico apenas quando cada
componente possui uma representação declarada; veja
`crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`.

:::note{title="`is` de nível superior vs `=` de tipo associado"}
Definições de tipo de nível superior sempre usam `is`, nunca `=`. A forma `=`
é reservada para **vinculações de tipo associado dentro de blocos
`implement` e `protocol`** (por exemplo, `type Item = WatchEvent<T>;`
dentro de `implement Iterator for Watch { … }`). Veja a
[Referência da gramática — Definições de tipo](/pt-br/docs/reference/grammar-ebnf#2-4-type-definitions-unified-is-syntax)
para as regras completas.
:::

## Newtypes {#newtypes}

Um newtype é um tipo nominal distinto sobre uma única carga útil:

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` NÃO é atribuível a `Fahrenheit` sem uma conversão.
```

Newtypes usam a representação em tempo de execução de sua carga útil.
Cópias de valor e limpeza estrutural seguem as regras de posse declaradas
da carga útil; uma carga útil afim ou linear não se torna copiável. Veja
**[cópia de valores com posse](/pt-br/docs/language/references#copying-owned-values)**.

A destruição tipada atualmente rejeita uma implementação explícita de `Drop`
em um newtype transparente, em vez de contornar o destrutor declarado
descartando silenciosamente apenas a carga útil.

## Tipo unit {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

Um tipo unit nomeado comum tem tamanho e passo zero e alinhamento de um
byte. Um tipo unit genérico tem o mesmo layout para todo argumento de tipo.

## Tipos existenciais (opacos) {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

O chamador vê _algum_ tipo que implementa `Iterator<Item = Int>` sem que o
tipo concreto vaze para a assinatura.

## Objetos dinâmicos (de protocolo) {#dynamic-protocol-objects}

```verum
let shapes: List<Heap<dyn Drawable>> = [
    Heap.new(Circle { radius: 1.0 }),
    Heap.new(Square { side: 2.0 }),
];
```

`dyn P` é um objeto de protocolo polimórfico em tempo de execução sem tamanho
fixo (*unsized*), portanto coleções heterogêneas armazenam manipuladores com
posse encaixotados (`Heap<dyn P>`) ou referências emprestadas (`&dyn P`) em vez
de valores não encaixotados. `List<T>` é construído diretamente a partir de um
literal de array `[a, b, c]` — não é necessária nenhuma macro de coleção. Veja
**[Protocolos](/pt-br/docs/language/protocols)** para saber quando preferir uma
restrição genérica estática em vez de `dyn`.

## Genéricos {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

Restrições são escritas com `:` e combinadas com `+`. Restrições negativas
usam `!`:

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

Veja **[Genéricos](/pt-br/docs/language/generics)** para a sintaxe completa
de parâmetros de tipo.

## Tipos de refinamento (prévia) {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

Coberto em **[Tipos de Refinamento](/pt-br/docs/language/refinement-types)**.

## Tipos dependentes (prévia) {#dependent-types-preview}

```verum
// Tipo sigma — vetor indexado por comprimento
type SizedVec is n: Int, data: [Int; n];

// Construtor de tipo caminho (HoTT cúbico): caminhos de `a` a `b` em `A`
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

Coberto em **[Tipos Dependentes](/pt-br/docs/language/dependent-types)**.

## Cláusulas where {#where-clauses}

Refinamentos de valor também podem ser escritos após uma cláusula `where`
quando isso tornar a leitura mais natural:

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## Tipos afins {#affine-types}

Tipos comuns do Verum são irrestritos (cópia por valor). Prefixe uma
definição de tipo com `affine` (no máximo uma vez: apenas movimento, pode ser
descartado) ou `linear` (exatamente uma vez: deve ser explicitamente
consumido) ao modelar um recurso exclusivo:

```verum
type affine Resource is { handle: Int, path: Text };
type linear Transaction is { tx_id: Int };
```

Veja **[Linearidade](/pt-br/docs/language/linearity)** e
**[Modelo de Memória](/pt-br/docs/language/memory-model)**.

## Tipos restritos por capacidade {#capability-restricted-types}

Um tipo restrito por capacidade (`T with [...]`) restringe quais métodos
podem ser chamados em um valor em tempo de compilação:

```verum
type DatabaseReadOnly is Database with [Read];
type DatabaseFull     is Database with [Read, Write];

fn analyse(db: Database with [Read]) -> Stats { ... }
```

O vocabulário embutido de capacidades abrange `Read`, `Write`, `ReadWrite`,
`Admin`, `Transaction`, `Network`, `FileSystem`, `Query`, `Execute`,
`Logging`, `Metrics`, `Config`, `Cache` e `Auth`, e qualquer identificador
pode definir uma capacidade personalizada.

A atenuação de capacidades é **monotonicamente restritiva**:
`Database with [Read, Write]` é um subtipo de `Database with [Read]`, de
modo que passar um manipulador mais rico onde um conjunto mais restrito é
esperado tem sucesso automaticamente, enquanto expandir capacidades é
rejeitado em tempo de compilação. Tipos restritos por capacidade também se
compõem diretamente com cláusulas `using [...]` (por exemplo,
`using [Database with [Read], Logger]`).

Veja **[Tipos de Capacidade](/pt-br/docs/language/capability-types)** para
as regras completas no nível de tipos e
**[Arquitetura interna do CBGR → Bits de capacidade](/pt-br/docs/architecture/cbgr-internals#capability-bits)**
para a máscara de capacidade em tempo de execução de 8 bits carregada nas
referências CBGR.
