---
sidebar_position: 5
title: Tipos Dependentes
description: "Documentação do Verum: Tipos Dependentes."
locale: "pt-br"
canonicalId: "language/dependent-types"
canonicalSha256: "d140ff99a80e2c05"
slug: "/pt-br/docs/language/dependent-types"
---

# Tipos Dependentes {#dependent-types}

Verum oferece suporte a tipos dependentes completos — tipos que dependem de valores.
Aplicações práticas incluem arrays indexados por comprimento, APIs portadoras
de provas e tipos indutivos superiores cúbicos.

:::caution{title="A seção de tipos de caminho representa a superfície pretendida, não uma implementação funcional"}

Tipos Σ, tipos Π e os exemplos indexados por comprimento
nesta página funcionam. O bloco **path / HoTT** mais abaixo possui dois
problemas que o leitor encontra imediatamente.

**Importar a biblioteca fornecida para no verificador de tipos.**
`core/math/hott.vr` chama o tipo de `HottPath`, e não de `Path`:

```
mount core.math.hott.{ HottPath, refl };
fn same_value<T>(x: T) -> HottPath<T>(x, x) { refl(x) }

error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
```

**Escrever as declarações manualmente compila e executa — e não verifica
nada.** As chamadas `@builtin_*` realmente alcançam bytecode `CubicalExtended`
real, portanto um programa construído dessa forma produz um valor. O tipo que ele
produz, contudo, unifica com qualquer coisa:

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }

fn main() { let x: Int = myrefl(7); }
```

Esse arquivo passa na verificação sem erros, executa e imprime `x=nil` — um tipo de caminho aceito
onde um `Int` era exigido, entregando nada. Não é que o
verificador não consiga enxergar essa forma; um tipo comum na mesma posição é
recusado:

```verum
public type Wrapped is { v: Int };
public fn wrap(x: Int) -> Wrapped { Wrapped { v: x } }

fn main() { let x: Int = wrap(7); }
// error<E400>: Type mismatch: expected 'Int', found 'Wrapped'
//   — este bloco é um contraexemplo; a recusa É o ponto central.
```

A recusa desaparece especificamente para um tipo declarado por meio de
`@builtin_path`, e o motivo está no verificador de tipos e não na
geração de código. `@builtin_*` é um espaço de nomes aberto cujo significado reside no
local de declaração da stdlib, portanto a inferência atribui a qualquer nome sob ele uma *variável
de tipo fresca* — que unifica com `Int`, com `Wrapped`, com qualquer coisa
que a assinatura ao redor por acaso declare.

O `warning<E0410>: unknown meta-function` que costumava acompanhar essas
chamadas desapareceu, e nunca foi o diagnóstico correto:
ao parser faltava a regra de prefixo que tanto o verificador de tipos quanto o validador de
atributos possuem, então ele relatava nomes que o compilador deliberadamente
aceita. O que o substituiu só se manifesta quando nada implementa um nome, e
se manifesta a partir da geração de código, onde isso é verificável.

Logo, os VALORES são reais agora — `@builtin_refl(x)` alcança seu
ramo `CubicalExtended` em vez de compilar para `nil`. O TIPO ainda é
a variável fresca acima, razão pela qual o exemplo abaixo passa na verificação de tipos
onde não deveria. Leia a garantia, e não a aceitação, como intenção de
projeto.
:::

## Tipos Sigma (pares dependentes) {#sigma-types-dependent-pairs}

```verum
// Um vetor cujo comprimento faz parte do seu tipo.
type Vec is n: Int, data: [Int; n];

fn push(v: Vec, x: Int) -> Vec {
    (v.n + 1, v.data.push(x))
}
```

A sintaxe `name: Type` em uma posição `type ... is` introduz um
vínculo dependente. O segundo componente e os seguintes podem referir-se a nomes anteriores.

## Tipos Pi (funções dependentes) {#pi-types-dependent-functions}

```verum
// Uma função cujo tipo de retorno depende do seu argumento.
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}

// Consumidor
fn main() {
    let xs: [Int; 10] = replicate(10, 0);
}
```

Tipos Π surgem naturalmente de tipos refinados: o tipo de retorno `[T; n]`
depende do _valor_ `n`, e não de um numeral em nível de tipo.

### As duas formas de superfície de Π {#the-two-surface-forms-of-π}

Verum permite escrever uma função dependente de duas maneiras equivalentes.
Ambas elaboram para o mesmo tipo de função dependente (`Π`) central no
núcleo. Ambas foram compiladas antes de serem escritas aqui.

**1. Assinatura `fn` dependente de valor** — a forma do dia a dia:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. Cláusula `where` / `ensures`** — preferida quando a relação é
complexa ou quando você quer um nome separado para a prova:

```verum
fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

:::caution{title="Não existe sintaxe de superfície explícita para `Pi`"}
`Π` é o nome do núcleo para o tipo de função dependente, não
algo que você escreve. `type ReplicateOf<T> is Pi (n: Int) . [T; n];`
é um erro de análise sintática — o parser para no `.`. Escreva a própria função
dependente, em uma das duas formas acima, e deixe que ela elabore.

O mesmo se aplica à grafia do vinculador implícito descrita abaixo:
`Pi { k: K } (m: Map<K, V>) . Maybe<V>` tampouco é aceita pelo parser.
Parâmetros implícitos são escritos na própria lista de genéricos da função. Em assinaturas
de teoremas elaboradas sob `verum-source-pi-id/1`, hipóteses de lei dependentes de ordem superior
também podem ser escritas como tipos de função rank-2 exclusivamente meta
`fn<i: meta X>() -> E(...)` e instanciadas via aplicação explícita de termo
`law(j)`, correspondendo a `forall i: X. ...` sob reprodução nativa.
:::

### Parâmetros implícitos {#implicit-parameters}

Um vinculador Π escrito entre chaves é **implícito** — preenchido por
inferência no local de chamada, à maneira como Agda e Lean os tratam:

Em Verum esse vinculador é a própria lista de parâmetros genéricos da função —
não há uma grafia `Pi` separada para escrevê-lo:

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

O chamador escreve `lookup(my_map)` e o compilador sintetiza `K`
e `V` a partir do argumento. Use parâmetros implícitos para
índices relevantes à prova que não devam poluir o local de chamada.

### Universo de um Π {#universe-of-a-π}

Um tipo Π reside em `max(u_domain, u_codomain)` por padrão, onde os
universos são os do vinculador e os do corpo. Se o corpo cair em
`Prop`, o Π cai em `Prop` — essa é a regra `imax` que torna as
proposições impredicativas. Consulte [Universos](./universes.md) para a
explicação completa.

### Relação com tipos de refinamento {#relationship-to-refinement-types}

Um refinamento `T { P(self) }` é exatamente um Σ (par dependente)
`Σ (x: T) . P(x)` com `P(x) : Prop`. O dual, um refinamento na
*saída* de uma função, é exatamente um Π: `Π (x: A) . { y: B | Q(x, y) }`.
Ambos estão escritos aqui em notação matemática, não em sintaxe Verum.
Refinamentos e tipos dependentes são **duas sintaxes para um único mecanismo**.

## Computação em nível de tipo {#type-level-computation}

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<const R: Int, const C: Int, T> is
    { data: [[T; C]; R] };

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // a forma é verificada em nível de tipo
    ...
}
```

Chamar `mul` com formas incompatíveis é um erro de compilação, não um
panic em tempo de execução.

## Tipos de caminho (cúbicos) {#path-types-cubical}

Um `Path<A>(a, b)` é uma prova de que `a` e `b` são iguais como elementos de
`A`. Tipos de caminho têm significado computacional em Verum — provas de
igualdade são _dados_ ao longo dos quais você pode transportar.

```verum
// Reflexividade: todo valor é igual por caminho a si mesmo.
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// Simetria: inverte um caminho.
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// Transporte ao longo de um caminho: move um valor de um tipo igual para outro.
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Assim como `@builtin_refl` acima, `@builtin_sym` e `@builtin_transport` alcançam seus
ramos de bytecode `CubicalExtended` sem `warning<E0410>`, enquanto a inferência de tipos
atualmente atribui às chamadas `@builtin_*` uma variável de tipo fresca — portanto trate este bloco
como a superfície pretendida e não como igualdade de caminhos imposta por tipos.

A stdlib fornece esses itens em `core/math/hott.vr` sob o nome
`HottPath` — escrito `Path` aqui por legibilidade, portanto copie os nomes
da biblioteca em vez deste bloco. Os intrínsecos `@builtin_*`
do lado direito estão realmente vinculados à família de opcodes
`CubicalExtended` do VBC pelo compilador, um ramo cada em
`verum_vbc::codegen::expressions::try_compile_builtin`.

O que *ainda não* está pronto é o TIPO deles — e o motivo é mais
específico do que "nenhum ramo". A inferência tem um ramo dedicado para todo o
prefixo `builtin_`, e o que esse ramo retorna é uma *variável de tipo fresca*:
o tipo real do nome reside no local de declaração da stdlib, não em uma tabela
dentro do compilador, de modo que a verificação bidirecional deve unificar a
variável com o tipo que a assinatura ao redor declara. Uma variável fresca
unifica com qualquer coisa, o que é exatamente o motivo pelo qual a assinatura é
aceita sem que o corpo jamais a contradiga — consulte o quadro no topo
desta página para ver o custo disso.

## Tipo intervalo {#interval-type}

O intervalo `I` é o domínio dos caminhos: `I` tem dois extremos
`i0, i1` e uma estrutura contínua.

```verum
type PathLike<A> is fn(i: I) -> A;
// onde p(i0) = a e p(i1) = b
```

Operações primitivas:
- `i0, i1` — os extremos.
- `meet(i, j)` — mínimo.
- `join(i, j)` — máximo.
- `rev(i)` — reversão (`1 - i`).

## Tipos indutivos superiores {#higher-inductive-types}

HITs permitem declarar **construtores de caminho** — não apenas valores, mas
igualdades entre eles.

Verum aceita duas grafias equivalentes para os metadados de extremos em um
construtor de caminho. A forma de intervalo é concisa:

```verum
type Circle is
    | Base
    | Loop() = Base..Base;   // caminho de Base até Base

type Interval is
    | Zero
    | One
    | Seg()  = Zero..One;
```

A **forma de anotação de tipo** espelha a apresentação matemática `Path<C>(a, b)`
e é a grafia usada em todo o `core/math/hott.vr`:

```verum
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): Path<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Ambas as formas são rebaixadas para os mesmos metadados `PathConstructor` na
variante, e ambas suportam cargas úteis unitárias, de tupla e de registro no
construtor. Nomes de variantes podem ser escolhidos a partir do espaço de palavras-chave de Verum
(`loop`, `merid`, etc.) — construtores de variantes vivem em seu próprio
espaço de nomes e nunca colidem com identificadores reservados.

O casamento de padrões em um HIT deve lidar tanto com construtores de ponto quanto com os de caminho
(verificados quanto à coerência pelo compilador).

## Univalência (computacional) {#univalence-computational}

O normalizador cúbico de Verum implementa **univalência computacional** —
uma equivalência entre tipos torna-se um caminho entre eles, e o
transporte ao longo desse caminho comporta-se operacionalmente.

`ua` é postulado como um axioma Verum (o postulado canônico de
univalência) e reside em `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> Path<Type>(A, B);
```

Por ser um axioma e não um meta-intrínseco, qualquer uso de `ua`
é visível para ferramentas de fronteira confiável a jusante. Com uma equivalência
concreta você pode então transportar:

```verum
// Agora podemos transportar um valor ao longo da equivalência:
let p: Path<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// E o normalizador cúbico computa o que o transporte faz —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — portanto não há proxy em tempo de execução; a equivalência é eliminada
// computacionalmente pelas regras de redução cúbica em
// verum_smt.cubical_tactic.
```

## Apagamento de provas {#proof-erasure}

A maquinaria de tipos dependentes é **apagada** durante a fase de geração de código VBC.
Valores de caminho, aplicações de univalência e transportes tornam-se no-ops ou
operações identidade no bytecode. O modelo de custo:

- Computação em nível de tipo: apenas em tempo de compilação.
- Termos de prova: compilados para funções identidade que o otimizador
  elimina.
- Casamento de padrões dependente: o mesmo código que o casamento comum.

## Quando recorrer a tipos dependentes {#when-to-reach-for-dependent-types}

- **Operações de array onde a forma importa**: multiplicação de matrizes,
  redimensionamento de tensores, broadcasting estático.
- **Invariantes de protocolo**: "esta máquina de estados retorna a `Idle`
  antes de poder aceitar outra requisição".
- **Validação com custo zero**: `Vec` com o comprimento no tipo significa que nenhuma
  verificação de limites jamais é necessária.
- **Raciocínio ao estilo HoTT**: tipos quociente, localizações, manipuladores
  de efeitos expressos como equivalências.

## Quando não usar {#when-not-to}

- Código CRUD comum. Tipos de refinamento geralmente bastam.
- Primeira leitura de Verum. Comece com refinamentos e avance quando
  tiver um motivo.

## Tensores — forma no tipo {#tensors-shape-in-the-type}

O `Tensor<T: Numeric, meta Shape: [USize]>` da stdlib é o uso em
produção de tipos dependentes. A forma é uma lista em tempo de compilação
de tamanhos; o compilador verifica cada operação contra ela.

```verum
mount core.math.tensor.{Tensor, matmul, softmax, reshape};

fn attention<
    T: Numeric,
    const B: USize,          // lote
    const H: USize,          // cabeças
    const L: USize,          // comprimento da sequência
    const D: USize,          // dimensão por cabeça
>(
    q: &Tensor<T, [B, H, L, D]>,
    k: &Tensor<T, [B, H, L, D]>,
    v: &Tensor<T, [B, H, L, D]>,
) -> Tensor<T, [B, H, L, D]> {
    let kt = k.transpose<[0, 1, 3, 2]>();              // [B, H, D, L]
    let scores: Tensor<T, [B, H, L, L]> = matmul(q, &kt);
    let probs = softmax<_, _, 3>(&scores);             // softmax na última dim
    matmul(&probs, v)
}
```

Tudo o que é estrutural é *verificado por tipos*:

- `matmul(a: [M, K], b: [K, N]) -> [M, N]` — uma incompatibilidade de dimensões
  seria um erro de compilação, não um `DimensionError` em tempo de execução.
- `transpose<Perm>` carrega `where meta Perm.is_permutation_of(0..ndim)`.
- `softmax<_, _, Dim>` carrega `where meta Dim < ndim`.
- `reshape<NewShape>` carrega `where meta Shape.product() == NewShape.product()`.

O mesmo tipo `Tensor` é o caminho de código para SIMD em CPU, GPU (MLIR)
e diferenciação automática (`@differentiable`). Descer para formas em tempo de execução é
explícito — `DynTensor<T>` com uma conversão `try_static<Shape>() ->
Maybe<Tensor<T, Shape>>` nas fronteiras.

## Exemplo resolvido — uma API de matrizes segura quanto à forma {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<const R: Int, const C: Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<const R: Int, const C: Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<const N: Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // OK
    // let d = mul(&a, &a);                     // erro de compilação: 4 != 3
}
```

O erro de forma é uma incompatibilidade de tipos, não um `DimensionError` em tempo de execução.
Consulte **[Receitas → tensores seguros quanto à forma](/pt-br/docs/cookbook/shape-safe)**
para o `Tensor<Dims, T>` da stdlib que generaliza esse padrão.

## Relação com o núcleo confiável {#relation-to-the-trusted-kernel}

Π, Σ, Path, `Transport` reflexivo e eliminação indutiva possuem, cada um,
regras de tipagem dedicadas em `verum_kernel` (enquanto `HComp` e `Glue` nomeados são
atualmente recusados com `UnsupportedCubical`), e a reprodução portátil de certificados
`verum-native/1` reside em `verum_proof`. Provas com tipos dependentes alcançam o
núcleo como valores `CoreTerm` com a estrutura exata de domínio / contradomínio
preservada, de modo que a regra App do núcleo substitui argumentos em contradomínios
evitando captura e a regra Path verifica os tipos dos extremos contra o portador.

O núcleo é o **único** verificador confiável — um bug no avaliador NbE
cúbico, no elaborador dependente ou em uma tática não pode aceitar
um teorema falso; ele só pode falhar em construir um termo de prova válido
ou falhar no portão do núcleo.

Consulte **[Arquitetura → núcleo confiável](/pt-br/docs/architecture/trusted-kernel)**
para a tabela completa de regras de tipagem.

## Veja também {#see-also}

- **[Cúbica e HoTT](/pt-br/docs/verification/cubical-hott)** — tratamento mais aprofundado
  dos recursos cúbicos.
- **[Provas](/pt-br/docs/verification/proofs)** — DSL de teoremas/lemas/provas.
- **[Axiomas de arcabouço](/pt-br/docs/verification/framework-axioms)** —
  postulando resultados dependentes da matemática externa
  (resultados de ∞-topos da HTT de Lurie, reconstrução de Connes, etc.) para que
  corpora estratificados permaneçam auditáveis.
- **[Arquitetura → núcleo confiável](/pt-br/docs/architecture/trusted-kernel)**
  — o laço de verificação ao estilo LCF, reprodução portátil `verum-native/1` e fronteiras das regras do núcleo.
- **[Receitas → tensores seguros quanto à forma](/pt-br/docs/cookbook/shape-safe)**
- **[Receitas → provas calculatórias](/pt-br/docs/cookbook/calc-proofs)** — escrevendo
  provas equacionais com `Path` e a DSL de provas.
- **[Tutorial de estrutura de dados verificada](/pt-br/docs/tutorials/verified-data-structure)**
  — tipos dependentes encontram invariantes verificadas por SMT.
