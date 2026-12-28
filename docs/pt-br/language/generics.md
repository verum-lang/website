---
sidebar_position: 7
title: Genéricos
description: "Parâmetros de tipo, restrições, HKT, tipos existenciais, anotações de kind, polimorfismo de contexto e polimorfismo de universo."
locale: "pt-br"
canonicalId: "language/generics"
canonicalSha256: "5fac9d5123e0dac9"
slug: "/pt-br/docs/language/generics"
---

# Genéricos {#generics}

Genéricos em Verum parametrizam itens por **tipos**, **valores em tempo de compilação**,
**kinds**, **contextos** e (raramente) **níveis de universo**. Esta página
percorre cada uma dessas formas.

## Início rápido {#quick-start}

Parametrize um registro (`BoxPair<A, B>`) e uma função com restrição (`max_of<T: Ord>`)
resolvidos com monomorfização de custo zero:

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## Visão geral dos tipos de parâmetros {#parameter-kinds-at-a-glance}

| Tipo de parâmetro | Sintaxe | Resolvido em | Custo em tempo de execução |
|---|---|---|---|
| **Tipo** | `<T: Ord>` | Monomorfizado em tempo de compilação | 0 ns |
| **Meta / valor constante** | `<N: meta USize>` | Constante em tempo de compilação | 0 ns |
| **Ordem superior (HKT)** | `<F<_>: Functor>` | Construtor de tipos em tempo de compilação | 0 ns |
| **Polimorfismo de contexto** | `<using C>` | Conjunto de DI herdado / propagado | 0–30 ns |
| **Função polimórfica de ordem 2** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | Quantificado dentro do tipo da função | Despacho no local da chamada |
| **Nível de universo** | `<universe u>` | Estratificação em tempo de compilação (provas) | 0 ns (apagado) |

## Parâmetros de tipo {#type-parameters}

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

Por convenção:

- `T`, `U`, `V` — tipos de elementos de uso geral.
- `K`, `V` — chave / valor de mapa.
- `A`, `B`, `C` — composição curried (functors, transdutores).
- `E` — tipo de erro.
- `F<_>`, `G<_>` — construtores de tipos (HKT).
- `I` — iterador; `S` — fluxo (*stream*).

O compilador não impõe essas convenções; a biblioteca padrão
as segue.

## Argumentos de tipo explícitos {#explicit-type-arguments}

Coloque os argumentos de tipo explícitos diretamente após o nome da função. Uma chamada também pode
inferi-los a partir do receptor, dos argumentos de valor ou do tipo de resultado esperado.

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

Na primeira chamada, `<Int>` fixa o tipo do operando. Na segunda,
o sufixo `_i16` determina `Int16` por meio da negação. Os dois valores
ocupam oito e dois bytes respectivamente, portanto `widths()` retorna `10`.
Forneça um argumento de tipo explícito quando as restrições disponíveis deixarem um
parâmetro indeterminado.

## Restrições {#bounds}

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

Semântica:

- `T: Bound1 + Bound2` — interseção (ambas devem valer).
- `T: !Bound` — restrição **negativa**. O tipo **não** deve implementar
  `Bound`.
- `T: Protocol<A, B>` — restrição parametrizada.
- `T: Protocol<Item = U>` — restrição com vinculação de tipo associado.
- `F: fn(Float) -> Float` exige um chamável (*callable*) que aceite um `Float`
  e retorne um `Float`. Uma rotina de diferenciação numérica pode usar essa
  restrição para chamar seu argumento em dois pontos próximos. O compilador verifica a
  contagem de argumentos, os tipos dos parâmetros e o tipo de resultado no ponto da chamada. Uma função
  nomeada e uma closure que captura um valor local podem ambas satisfazer a
  mesma assinatura. O chamador invoca qualquer uma delas como `f(x)`.

Uma restrição de chamável é direcional: uma função síncrona pode satisfazer uma
permissão de chamada assíncrona, ao passo que uma função assíncrona não pode satisfazer um
requisito exclusivamente síncrono. Parâmetros de chamáveis aninhados são verificados
de forma contravariante e resultados de chamáveis de forma covariante; outros componentes mantêm
identidade exata de tipo e requisitos de contexto. Em contraste, `where F = fn(A)
-> B` é uma equação exata de tipos, não uma permissão de chamável. Tanto o verificador
de código-fonte quanto as declarações retidas em arquivo preservam essa distinção.

Um protocolo pode colocar uma restrição de chamável em um de seus próprios parâmetros de tipo.
Por exemplo, `Family<A, R: fn(A, A) -> Bool>` aceita
`fn(Int, Int) -> Bool` para `R` quando `A` é `Int`. Implementações e
tipos de protocolo dinâmicos verificam a mesma restrição de chamável. Um segundo parâmetro
do tipo `Bool`, um resultado `Int` ou um chamável assíncrono falham neste
exemplo. Uma implementação genérica pode fornecer sua própria restrição de chamável correspondente.

### Restrições de tipos associados {#associated-type-bounds}

Restrinja o tipo associado de um protocolo:

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### Implementações condicionais {#conditional-implementations}

As próprias implementações podem ser genéricas sobre restrições:

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

`List<T>` implementa `Display` **somente quando** `T` o faz.

### Despacho por instanciação {#per-instantiation-dispatch}

Quando um bloco `implement` inerente fixa um ou mais parâmetros de tipo em
um tipo concreto, os métodos definidos ali são **apenas** acessíveis em
instanciações correspondentes. É assim que `core.sys.mmio` modela tipos marcados por acesso
como `MmioRegister<T, MODE>` (e `VerifiedRegister<T, MODE>`):

```verum
// `read` só existe quando MODE = ReadOnly / ReadWrite / WriteOneToClear.
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write` só existe quando MODE = WriteOnly / ReadWrite / …
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly possui `read`
    status.write(0x0001);        // ✗ E400 na verificação de tipos — ReadOnly não possui `write`
}
```

A correspondência usa o tipo de receptor completo da implementação selecionada:

- Os parâmetros da implementação são inferidos a partir do receptor e devem satisfazer
  suas restrições declaradas. Ocorrências repetidas de um mesmo parâmetro devem concordar.
- Argumentos concretos e aninhados mantêm sua identidade de declaração, permissões
  de referência e restrições de chamável. Apelidos (*aliases*) resolvem para seus alvos declarados.
- Argumentos de valor mantêm sua espécie escalar e domínio declarado. Predicados de
  refinamento devem descrever os mesmos valores permitidos em ambas as direções.
- Variáveis comuns de inferência no ponto da chamada podem ser inferidas. Um parâmetro
  universalmente quantificado do chamador mantém sua identidade e não pode ser especializado por uma
  implementação candidata.

Os parâmetros do método são inferidos a partir daquela chamada de método independentemente dos
parâmetros do receptor da implementação.

## Cláusulas `where` {#where-clauses}

Quando as restrições ficam complexas, mova-as para `where`:

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // restrição de tipo associado
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

Quatro formas de cláusulas podem se empilhar em uma função — duas sob `where`
(restrições / meta) e duas cláusulas de contrato (palavras-chave isoladas,
além de `where ensures` para pós-condições):

- `where T: Bound` — restrições genéricas (após a palavra-chave `where`).
- `where meta <expr>` — predicados em tempo de compilação sobre genéricos.
- `requires <expr>` — cláusula de pré-condição. Isolada, em sua própria
  linha de assinatura; múltiplos predicados podem ser separados por vírgula
  (`requires a, b`) ou escritos repetindo a palavra-chave `requires`.
- `ensures <expr>` — cláusula de pós-condição. Isolada (`ensures p, q` ou
  cláusulas `ensures` repetidas), ou escrita com `where ensures <expr>`
  (itens `ensures` separados por vírgula).

`where requires` **não** é aceito pelo parser — sempre escreva pré-condições
com a palavra-chave isolada `requires`.

Consulte [language/functions](/pt-br/docs/language/functions#contracts) e
[verification → contracts](/pt-br/docs/verification/contracts) para a
gramática completa.

## Parâmetros meta {#meta-parameters}

Um **parâmetro meta** é um valor em tempo de compilação que participa da identidade
do tipo. Escreva `N: meta Int` para declarar um parâmetro de valor com portador `Int`.
Parâmetros de tipo e parâmetros de valor ocupam suas próprias posições declaradas;
um valor não pode substituir um argumento de tipo, nem um tipo pode substituir um argumento de valor.

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

Cada chamada instancia o próprio parâmetro da função. Em `inferred_call`,
`Cell<7>` determina `N`; em `forward`, o resultado mantém o `M` do chamador.
`Cell<1>` e `Cell<2>` são tipos diferentes. Dois parâmetros declarados
independentemente não se tornam iguais apenas porque ambos têm portador `Int` ou
compartilham o mesmo nome.

Um array fixo pode carregar um parâmetro de valor em seu comprimento. Dado um parâmetro
`bytes: &mut [Byte; N]`, um chamador com um array de 12 bytes pode fornecer `<12>`
explicitamente ou deixar que o argumento determine `N`. Fornecer `<16>` para esse
array produz uma incompatibilidade de comprimento.

### Domínios de valor {#value-domains}

Um refinamento restringe quais valores podem ser fornecidos:

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

Identidade e domínio são obrigações separadas:

- Uma constante deve satisfazer o refinamento declarado. `Extent<-1>` é rejeitado.
- O domínio declarado de um argumento simbólico deve implicar o domínio exigido.
  Aqui `M > 0` e `M >= 7` estabelecem ambos `M >= 0`. Um
  `M: meta Int` irrestrito não pode ser usado como argumento de `Extent<M>`.
- Argumentos explícitos e inferidos de funções devem satisfazer o mesmo domínio.
  A inferência não dispensa um refinamento. Apelidos preservam essas obrigações.

Um domínio meta embutido pode nomear seu parâmetro explicitamente. Em
`N: meta USize {N > 0}`, `N`, `it` e `self` referem-se a esse mesmo valor.
A vinculação permanece anexada à sua declaração entre importações, chamadas
de função e escopos de implementação; o chamador pode usar um nome de parâmetro
diferente. Um refinamento herdado de um apelido de tipo mantém a própria vinculação do apelido.
Um vinculador de refinamento explícito vincula apenas seu nome declarado.

A verificação simbólica de domínios suporta combinações booleanas de comparações entre
parâmetros inteiros primitivos e literais inteiros representados com exatidão dentro
do intervalo de seu portador. Predicados desconhecidos
e expressões sem suporte são recusados; texto de predicado idêntico
não é, por si só, uma prova.

### Genéricos const {#const-generics}

A grafia legada `const N: Int` também declara um parâmetro de valor. Prefira
`N: meta Int` em código novo; `const` é mantido para declarações existentes.

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### Expressões const em posições genéricas {#const-expressions-in-generic-positions}

Aritmética fechada como `2 + 3` é avaliada antes da verificação de um argumento
de valor. Passar um parâmetro existente preserva a identidade desse parâmetro.
Aritmética simbólica geral de índices não é representada: `Extent<N + 1>` e
`Extent<N - 1>` são rejeitados, inclusive quando seu resultado satisfaria o
domínio exigido. Eles não podem ser tratados silenciosamente como `Extent<N>`.

Famílias de tipos associados também oferecem suporte a parâmetros de valor (`meta Int`,
`meta Bool`, domínios de valor refinados e telescópios mistos de tipo/valor) com
identidade de portador pertencente à declaração e verificação de domínio; consulte
**[Protocolos → Tipos associados genéricos](/pt-br/docs/language/protocols#generic-associated-types-gats)**.

### Limites de tempo de execução e de bibliotecas {#runtime-and-library-boundaries}

O VBC preserva parâmetros de valor pertencentes à declaração por meio de assinaturas de função,
chamadas e serialização de bytecode. Argumentos explícitos, inferência a partir de argumentos
nominais e encaminhamento a partir de outra função genérica usam os mesmos slots de
testemunha (*witness slots*). Os parâmetros locais de um método permanecem separados dos parâmetros
de seu receptor, inclusive quando têm o mesmo nome.

O VBC armazena um argumento de valor integral em um slot assinado de 64 bits. A declaração
fornece o tipo inteiro. Uma dimensão `USize` inferida, portanto, mantém seu
intervalo sem sinal quando um método a encaminha. Um valor deve caber tanto em seu tipo
declarado quanto no slot. Por exemplo, `UInt8` pode carregar 255, enquanto valores `UInt64`
acima de 9.223.372.036.854.775.807 excedem o slot.

O verificador de código-fonte atualmente rejeita um argumento explícito como `7_u8` em uma
chamada livre com `N: meta UInt8`. A inferência a partir de um receptor nominal funciona para
dimensões de matriz `USize` positivas.

Os metadados da biblioteca devem reter os parâmetros de valor e os domínios da declaração.
Tipos apagados em tempo de execução não podem estabelecer essas garantias. Recompile bibliotecas
cujos metadados não tenham as declarações de origem em vez de depender de nomes de parâmetros
inferidos ou de um tipo de substituição irrestrito.

## Tipos de ordem superior (HKT) {#higher-kinded-types-hkt}

Construtores de tipos — tipos que recebem tipos — são de primeira classe:

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>` é um construtor de tipos de kind `Type -> Type`.
`F<A>` o aplica.

### Anotações de kind explícitas {#explicit-kind-annotations}

Duas sintaxes equivalentes:

```verum
// Forma com marcador de posição:
type Functor<F<_>> is protocol { ... };

// Forma com anotação de kind:
type Functor<F: Type -> Type> is protocol { ... };
```

Kinds superiores:

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## Tipos existenciais {#existential-types}

Oculte o tipo concreto por trás de restrições de protocolo:

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

O chamador vê "*algum* iterador de `Int`" — ele pode iterar, mas
não conhece o tipo concreto. Três conceitos relacionados, porém distintos:

- `some I: P` (posição de retorno) — o próprio tipo existencial: esta
  função oculta um tipo concreto por trás da restrição `P`, escolhido pela
  função e opaco para o chamador.
- Uma restrição genérica simples, `<T: P>` (posição de parâmetro) — o chamador
  escolhe o tipo concreto; a função é monomorfizada por tipo,
  exatamente como em [Despacho estático vs. dinâmico](/pt-br/docs/language/protocols#static-vs-dynamic-dispatch).
  Parâmetros explícitos `<T: P>` são o estilo idiomático, embora a
  gramática também aceite tipos de protocolo estáticos escritos como
  `implement P` (ou o alias contextual `impl P`).
- `dyn T` — polimorfismo em tempo de execução via vtable; menos eficiente, mas
  coleções heterogêneas funcionam.

Apelidos de tipos existenciais:

```verum
type Plugin is some P: PluginInterface;
```

Consulte [language/types](/pt-br/docs/language/types#existential-opaque-types).

## Funções em nível de tipo {#type-level-functions}

Compute tipos a partir de tipos em tempo de compilação:

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

O lado direito é uma expressão de tipo usando os parâmetros; não há
corpo de função a executar — o compilador substitui na instanciação.

## Parâmetros de contexto {#context-parameters}

Uma função pode abstrair sobre *qual* contexto ela usa:

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// Chamadores especializam:
forward<Kafka>(msg);
forward<Redis>(msg);
```

O polimorfismo de contexto permite escrever combinadores de ordem superior que
**propagam** contextos do callback para o chamador:

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // o chamador também deve fornecer C
{
    items.iter().map(f).collect()
}
```

## Polimorfismo de ordem 2 {#rank-2-polymorphism}

Um campo com tipo `fn<R>(...)` contém uma função que funciona para todo `R`.
Cada chamada fornece seu próprio tipo acumulador. O campo pode manter os mesmos
valores capturados entre essas chamadas.

Uma função síncrona de ordem 2 pode ser passada por valor para um parâmetro que
aceita uma `async fn<R>` com os mesmos tipos de argumento, resultado e requisitos
de contexto. Um parâmetro declarado com `fn<R>` exige uma função síncrona.

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

Ambas as chamadas consomem itens inteiros. O primeiro redutor os soma a um acumulador
inteiro. O segundo atualiza um booleano quando um item é igual a sete.
Atribuir a `step` uma função especializada para acumuladores inteiros falha
porque o campo também aceita outros tipos de acumulador.

O nome `R` está no escopo dentro do tipo de função do campo. Ao construir
o campo, o parâmetro de closure `sink` obtém seu tipo a partir dessa declaração.

Em assinaturas de teoremas dependentes verificadas sob `verum-source-pi-id/1`, um tipo
de função de ordem 2 também pode quantificar puramente sobre parâmetros meta com uma lista
de parâmetros de valor vazia — como `fn<i: meta X>() -> E(w(r(i)), w(i))` — sem exigir
nenhum parâmetro fictício em tempo de execução. A aplicação explícita de termo (`law(j)`) instancia o
parâmetro meta vinculado e elabora para o mesmo produto dependente que
`forall i: X. ...` sob reprodução de provas nativa; consulte
[Perfil de Verificação de Sistemas de Conhecimento](/pt-br/docs/verification/knowledge-systems#exact-verum-source-profile).

## Parâmetros de tempo de vida / região {#lifetime-region-parameters}

A gramática aceita um tempo de vida onde quer que um parâmetro de tipo possa aparecer,
portanto isto é analisado sintaticamente:

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**Ele não restringe nada.** Anotações de tempo de vida são analisadas sintaticamente e
descartadas: `&'static Text` e `&Text` são verificados de forma idêntica, e uma
assinatura cujas anotações discordam entre si é aceita
exatamente como uma cujas anotações concordam. A segurança de referências em Verum
vem do CBGR e da análise de escape, que leem o código — não das
anotações.

Escreva-as apenas como documentação, se tanto, e nunca como uma afirmação que o
compilador irá exigir que você cumpra. A *inferência* de regiões é onde a garantia
reside; consulte [Referências](/pt-br/docs/language/references).

## Polimorfismo de universo {#universe-polymorphism}

Universos distinguem tipos dos universos que os contêm. Parâmetros explícitos
de nível exigem a configuração do sistema de tipos do projeto:

```toml
[types]
universe_polymorphism = true
```

Uma função livre pode preservar o universo de um valor em nível de tipo:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

A grafia alternativa declara o mesmo tipo de parâmetro de nível:

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

Cada chamada instancia `u` independentemente; a verificação do corpo da função o mantém
rígido. Um parâmetro de nível não é nem um parâmetro de tipo comum nem um
valor em tempo de execução. Restrições de formação de universo como `A: Type(u)` e
assinaturas de ordem superior portadoras de universo não são aceitas. Para polimorfismo
de valor comum, use `fn identity<A>(value: A) -> A { value }`.

Consulte [universos](/pt-br/docs/language/universes) para a hierarquia, assinaturas
importadas, inferência de nível verificada e seus limites.

## Valores padrão em parâmetros genéricos {#defaults-on-generic-parameters}

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

O padrão é usado quando o chamador omite o argumento de tipo (note que
`core.collections.Map<K, V>` em si recebe dois parâmetros de tipo e usa
`DefaultHasher`):

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H é DefaultHasher por padrão

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// H explicitamente CustomHasher
```

Um padrão à direita pode usar argumentos de tipo anteriores. Por exemplo, com `Packet<A, B = Boxed<A>, C = B>`, escrever `Packet<Int>` dá tanto a `B` quanto a `C` o tipo `Boxed<Int>`. Escrever `Packet<Int, Bool>` dá a `C` o tipo `Bool`.

Um padrão como `V = S.Item` seleciona `Item` por meio da restrição de protocolo declarada em `S`. Isso também vale quando o tipo concreto implementa outro protocolo com um tipo associado chamado `Item`.

## Coerência e regras de órfãos {#coherence-and-orphan-rules}

`implement P for T` é coerente somente se *ou*:

- `T` estiver definido no cog atual, *ou*
- `P` estiver definido no cog atual.

Essa é a **regra dos órfãos**: ela impede que dois cogs implementem o
mesmo protocolo para o mesmo tipo externo de maneiras incompatíveis.

Violações são atualmente relatadas como um aviso `[coherence]` em vez
de rejeitadas — o código compila e executa. Consulte
[Protocolos → Coerência](/pt-br/docs/language/protocols#coherence-orphan-rule)
para o diagnóstico e o que escrever em seu lugar.

Uma hierarquia de especialização permite que blocos `implement` *mais específicos* substituam
blocos *menos específicos*:

```verum
implement<T: Display> MyProto for T { ... }          // bloco implement genérico
@specialize
implement MyProto for Text { ... }                    // vence quando T = Text
```

Consulte [language/protocols](/pt-br/docs/language/protocols#specialisation).

## Armadilhas de unificação genérica {#generic-unification-gotchas}

### `T: U` em vez de `T = U` {#t-u-instead-of-t-u}

`T: U` é uma restrição (*T implementa U*). `T = U` é uma restrição de
igualdade (*T é o mesmo tipo que U*). Elas parecem semelhantes, mas fazem
coisas diferentes:

```verum
where T: Into<U>     // T pode ser convertido para U
where T = U          // T é literalmente U (restritivo)
```

### Variância {#variance}

Verum não expõe anotações de variância em parâmetros de tipo.
A subtipagem entre `Container<T>` e `Container<U>` exige `T = U`,
exceto para alguns tipos da biblioteca padrão (`&T` covariante em `T`,
`fn(T) -> U` contravariante em `T` + covariante em `U`). Isso mantém
o sistema de tipos simples; ao custo de algumas conversões que você
de outra forma obteria gratuitamente.

### Profundidade de inferência de tipos {#type-inference-depth}

Genéricos profundamente aninhados podem travar a inferência. Anote tipos
intermediários quando o solucionador reclamar:

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## Veja também {#see-also}

- **[Tipos](/pt-br/docs/language/types)** — a gramática de tipos.
- **[Protocolos](/pt-br/docs/language/protocols)** — tipos associados, GATs.
- **[Tipos dependentes](/pt-br/docs/language/dependent-types)** — Σ / Π / path.
- **[Tipos de capacidade](/pt-br/docs/language/capability-types)** — `T with [...]`.
- **[Tipos de refinamento](/pt-br/docs/language/refinement-types)** —
  refinamentos em parâmetros.
