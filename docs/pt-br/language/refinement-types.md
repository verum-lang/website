---
sidebar_position: 4
title: Tipos de refinamento
description: "Documentação do Verum: Tipos de refinamento."
locale: "pt-br"
canonicalId: "language/refinement-types"
canonicalSha256: "028137b4615b80f1"
slug: "/pt-br/docs/language/refinement-types"
---

# Tipos de refinamento {#refinement-types}

Um **tipo de refinamento** é um tipo acompanhado de um predicado que todo
valor desse tipo deve satisfazer. Os predicados são escritos no
fragmento de refinamento do Verum — um subconjunto decidível sobre o qual
a camada SMT pode raciocinar diretamente.

## Início rápido {#quick-start}

Codifique pré-condições de positividade e divisão não nula diretamente como tipos de
refinamento (`Positive`, `NonZero`) verificados em tempo de compilação:

```verum
type Positive is Int { self > 0 };
type NonZero is Int { self != 0 };

fn safe_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let n: Positive = 24;
    let d: NonZero = 6;
    assert_eq(safe_div(n, d), 4);
    print(f"refinement-types ok: {safe_div(n, d)}");
}
```

## Sintaxe {#syntax}

Três formas equivalentes:

```verum
// 1. Inline, em uma definição de tipo
type Positive is Int { self > 0 };

// 2. Em uma expressão de tipo
fn square_area(side: Float { self >= 0.0 }) -> Float { side * side }

// 3. Em um campo
type User is {
    age: Int { 0 <= self && self <= 150 },
};
```

Todas as três são dessugarizadas para o mesmo construto central: um tipo base `B` mais
um predicado `P(x)`, escrito na literatura como `{x: B | P(x)}`.

## O que pode entrar em um predicado {#what-can-go-in-a-predicate}

A linguagem de refinamento é intencionalmente pequena e decidível:

- **Comparações**: `==`, `!=`, `<`, `<=`, `>`, `>=`.
- **Conectivos booleanos**: `&&`, `||`, `!`.
- **Aritmética**: `+`, `-`, `*`, `/`, `%` (com não linearidade roteada para o backend com o núcleo não linear mais forte).
- **Operações bit a bit**: `&`, `|`, `^`, `<<`, `>>`.

:::info{title="O que nomeia o valor e o que acontece com um erro de digitação"}
A forma do predicado determina quais nomes vinculam o valor:

- Um refinamento inline aceita `self` ou `it`, como em `Int{ it >= 0 }`.
- Um domínio meta inline também aceita o nome do seu parâmetro:
  `N: meta USize {N > 0}`.
- Um vinculador explícito, como `T where |x| x > 0`, vincula apenas `x`.
  Ele não vincula também `it` ou `self`.

**Todo outro nome em um predicado deve estar no escopo.** Um nome desconhecido
produz `error<E100>: unbound variable in refinement predicate`.
Por exemplo, `type P is Int { slef > 0 };` é rejeitado porque `slef`
não nomeia o valor sob refinamento.

A verificação se aplica ao predicado da **própria declaração de tipo**. Um
refinamento em um parâmetro pode nomear um parâmetro irmão — `fn
combinations(n: Int{>= 0}, k: Int{>= 0, <= n})` está correto — e esses
nomes são locais à função, portanto essa posição é deixada sem julgamento em vez de
ser adivinhada.
:::

- **Acesso a campos**: `self.field`, `self.field.subfield`.
- **Indexação**: `xs[i]`, `xs[i..j]`.
- **Chamadas a funções refletidas**: uma função de usuário pura de expressão
  única é refletida no solucionador como uma definição (veja
  [Reflexão de refinamentos](/pt-br/docs/verification/refinement-reflection)).
- **Quantificadores** (limitados): `forall i in 0..n. P(i)`, `exists i in xs. P(i)`.
- **Predicados embutidos**: `self.is_sorted()`, `self.is_empty()`,
  `self.contains(x)`, etc.

Chamadas gerais de função, recursão, mutação e E/S **não** são permitidas
em predicados.

### Chamadas dependentes preservam o escopo léxico {#dependent-calls-preserve-lexical-scope}

Um predicado pode depender de parâmetros anteriores da função. Em uma chamada, esses
parâmetros são substituídos simultaneamente: uma expressão do chamador
mantém seu significado mesmo que seus nomes de variáveis também ocorram no chamado.
O próprio sujeito do predicado permanece vinculado separadamente. Vinculações locais de `let`,
closure, match e quantificadores não podem capturar variáveis do chamador;
um vinculador interno pode ser renomeado para preservar essa distinção.

Um construto que exija um escopo ou uma regra de transporte de tipo dependente sem suporte
produz um erro de compilação. A preservação de escopo por si só não estabelece
que o predicado seja verdadeiro. Em particular, `W0500` significa que a obrigação não
foi verificada e não é imposta naquele ponto; a compilação bem-sucedida com
esse aviso não é uma prova nem uma garantia de verificação em tempo de execução.

## Onde os refinamentos são verificados {#where-refinements-get-checked}

Em qualquer lugar onde um valor flui de um tipo não refinado para um refinado.

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, 2);      // um divisor concreto diferente de zero
    if x != 0 {
        divide(10, x);  // OK: refinamento sensível ao fluxo fortalece x
    }
}
```

A análise sensível ao fluxo do compilador estreita `x` dentro do ramo `if`
de `Int` para `Int { self != 0 }`, portanto a segunda chamada é bem-sucedida.

### Quais posições carregam uma verificação {#which-positions-carry-a-check}

"Em qualquer lugar onde um valor flui para um tipo refinado" é a intenção. As
posições que carregam essa verificação hoje são estas:

| Onde o refinamento é escrito | Verificado |
|---|---|
| Tipo de um parâmetro | sim |
| Tipo de retorno | sim |
| Tipo de um campo de registro | sim |
| Uma anotação `let`, incluindo desestruturação | sim |
| Carga útil de uma variante — `Consistent(Int{it >= 0})` | sim |
| Por trás de um **tipo nomeado** — `type Positive is Int{it > 0}` | sim |
| Dentro de um **argumento genérico** — `Result<Int{it >= 0}, E>`, `List<Int{it > 0}>` | **não** |

Vale ressaltar explicitamente a linha de tipo nomeado porque é a
grafia que os programas realmente usam — você nomeia o tipo de domínio uma vez
(`Positive`, `Port`, `NonEmpty`) e escreve o nome em todo lugar depois
disso. Um valor que o compilador consegue refutar é
recusado em tempo de compilação (`error<E500>: refinement constraint failed`),
enquanto uma obrigação não resolvida exige inspecionar o diagnóstico e
o modo de verificação; não se deve assumir que ela possua uma verificação em tempo de execução.

Um arquivo de biblioteca retém tanto a representação base declarada quanto o
predicado original de um refinamento nomeado. Layout e posse usam a base;
tipagem e verificações geradas em tempo de execução usam o predicado da declaração
selecionada. Importações qualificadas e renomeadas preservam esse proprietário, mesmo quando
outro módulo declara o mesmo nome de tipo. A representação base não
prova o predicado nem estabelece igualdade semântica com o tipo base.
Consultas de identidade de tipo em VBC (Verum Bytecode) rejeitam portadores refinados quando seu predicado não pode
ser representado, em vez de retornar a identidade do tipo base.

Uma vez que a geração de bytecode seleciona um predicado em tempo de execução, a falha em resolvê-lo ou
compilá-lo é um erro; o compilador não pode omitir silenciosamente sua asserção.
Verificações de carga útil de variante também exigem a declaração do tipo selecionado:
apenas o nome do construtor e a tag são insuficientes. Verificações em tempo de execução preservam
ambos os nomes implícitos de sujeito (`it` e `self`), ou apenas o vinculador explícito
quando um é declarado.

Para anotações nomeadas de parâmetro, retorno e vinculação, o rebaixamento em tempo de execução segue
a cadeia de aliases declarada e verifica cada predicado em seu próprio módulo, sob
seus argumentos de tipo e valor declarados. Variáveis locais do consumidor e funções auxiliares
ou constantes com o mesmo nome não podem substituir essas vinculações. Um predicado compilado
deve produzir `Bool`; um inteiro ou um iterador não é um valor lógico.
Predicados de carga útil de variante não genéricos também retêm seu módulo declarante.

A construção de registro e a atribuição de campo, incluindo atribuição composta,
selecionam o campo a partir da aplicação completa do registro declarado. Suas verificações em tempo
de execução seguem aliases de campo refinados no módulo proprietário. Bibliotecas compiladas
retêm as declarações e dependências auxiliares necessárias para realizar essas
verificações em um novo consumidor; uma declaração ou predicado indisponível impede
a geração de bytecode.

Predicados dependentes de outros valores de campo armazenados e cargas úteis de variantes
genéricas totalmente instanciadas ainda carecem de transporte completo de escopo de declaração.
O suporte a anotações nomeadas não estabelece essas garantias.

A última linha é a que importa conhecer, porque nada na
declaração a marca: o refinamento é aceito, lê-se como uma garantia,
e nenhuma verificação é emitida. Isso ocorre ao *instanciar* um genérico cuja
própria declaração (`Result<T, E>`) não carrega nenhum refinamento, de modo que não há
local de declaração mantendo o predicado.

Se você precisa da garantia ali, coloque-a onde ela é carregada — um tipo
nomeado com um campo refinado, ou um tipo de retorno refinado na função que
produz o valor:

```verum
// Não verificado: o refinamento viaja em um argumento de tipo.
fn stored() -> Result<Int{it >= 0}, Text> { Result.Ok(0) }

// o refinamento é o tipo de retorno.
fn count() -> Int{it >= 0} { 0 }
```

### Lendo e substituindo valores compostos {#reading-and-replacing-compound-values}

Um refinamento preserva a estrutura legível do seu portador. Projeções de tupla
como `.0` e `.1` funcionam através de refinamentos nomeados, aliases e referências
de todos os três níveis. O índice e o tipo de resultado são verificados contra o portador;
um refinamento de um escalar não transforma esse escalar em uma tupla.

Ler um campo não concede permissão para alterar o valor envolvente.
Atribuição projetada e empréstimo mutável de campo são rejeitados quando
exporiam parte de um portador refinado para mutação. Em vez disso, substitua o valor inteiro por
outro valor que satisfaça seu tipo declarado. Essa restrição também se
aplica através de aliases e referências retornadas por funções; o compilador
ainda não prova preservação de invariantes para atualizações arbitrárias de campo.

Métodos selecionados através de aliases retêm suas propriedades computacionais
declaradas e obrigações genéricas. Um chamador puro não pode adquirir permissão para chamar um
método impuro passando por um alias.

## Padrões comuns {#common-patterns}

### Não zero / positivo {#nonzero-positive}

```verum
type NonZero<T: Numeric>  is T { self != T.zero() };
type Positive<T: Numeric> is T { self > T.zero() };
type NonNeg<T: Numeric>   is T { self >= T.zero() };
```

### Intervalos limitados {#bounded-intervals}

```verum
type Percentage   is Float { 0.0 <= self && self <= 100.0 };
type Probability  is Float { 0.0 <= self && self <= 1.0 };
type Octet        is Int   { 0 <= self && self <= 255 };
```

### Coleções refinadas por comprimento {#length-refined-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };
```

### Ordenação / estrutura {#sortedness-structure}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len().
        forall j in (i + 1)..self.len().
            self[i] != self[j]
};
type Palindrome     is Text    { self == self.reverse() };
```

### Formato textual {#textual-shape}

Use um validador explícito retornando `Bool`. `Text.matches` é um iterador de
substrings, não um predicado de expressão regular, e não pode estabelecer um
refinamento de texto. Os [identificadores de configuração](/pt-br/docs/stdlib/configuration#error-taxonomy)
da biblioteca padrão usam um validador de bytes para uma gramática limitada de nomeação ASCII.

## Provando o refinamento na construção {#proving-the-refinement-at-construction}

Quando você cria um valor refinado, o solucionador SMT deve provar que o
predicado é válido.

```verum
fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]   // seguro: xs.len() > 0, portanto xs[0] é bem-definido
}

fn try_first<T: Copy>(xs: &List<T>) -> Maybe<T> {
    if xs.len() > 0 {
        // Refinamento de xs promovido dentro deste ramo.
        let nonempty: &NonEmpty<T> = xs;  // descarga: xs.len() > 0 ✓
        Maybe.Some(first(nonempty))
    } else {
        Maybe.None
    }
}
```

## Pós-condições como refinamentos {#postconditions-as-refinements}

`where ensures P` é um refinamento sobre o tipo de retorno:

```verum
fn abs(x: Int) -> Int { self >= 0 }
    where ensures result == if x >= 0 { x } else { -x }
{
    if x >= 0 { x } else { -x }
}
```

O `self` no refinamento do tipo de retorno refere-se ao valor de retorno;
`result` também pode ser usado na cláusula `ensures`.

## Verificações automáticas de implicação {#automatic-implication-checks}

O verificador de subtipos pode provar implicações entre refinamentos diretos de `Int`
sem chamar um solucionador. Ele suporta literais booleanos, conjunções,
disjunções e comparações do sujeito do refinamento com um literal inteiro sem sufixo
representável por `Int`. Ele preserva a vinculação registrada:
`self` e `it` nomeiam o sujeito implícito, enquanto um vinculador explícito nomeia apenas
o seu próprio sujeito.

Uma comparação inicial pode omitir o sujeito. A precedência usual de operadores
se aplica, então `== 1 || == 2 && > 1` significa `it == 1 || (it == 2 && it > 1)`.
O valor `1` satisfaz a primeira alternativa.

```verum
fn keep(x: Int { self == 1 }) -> Int { == 1 || == 2 && > 1 } { x }
```

Esse verificador constrói uma derivação booleana limitada e verifica seu certificado
contra as expressões exatas e a direção da implicação. O enfraquecimento numérico usa
regras de comparação inteira sem transbordar nos valores extremos. Chamadas,
variáveis livres, aritmética sobre o sujeito, comparações personalizadas e predicados de
ponto flutuante exigem outros mecanismos de verificação; eles não se tornam válidos
porque seu texto-fonte parece semelhante.

Uma implicação não provada ou um orçamento de busca esgotado não fornece evidência.
Em particular, saber que um valor tem tipo `Int` não estabelece um
refinamento arbitrário de `Int`. Esse caminho automático é separado de obrigações
apoiadas por SMT e não estabelece que toda posição da linguagem imponha seus
refinamentos; as limitações abaixo ainda se aplicam.

## Evidência de protocolo {#protocol-evidence}

Uma implementação de protocolo pertence ao seu tipo receptor exato. Uma conversão de valor
de um refinamento para seu portador não transfere uma testemunha de protocolo. Inversamente,
uma implementação para o portador não prova que produtores ou métodos mutantes
preservem um refinamento. Declare e verifique a implementação exigida
para o próprio tipo refinado.

Implementações do portador e refinadas podem ter saídas associadas diferentes; uma
obrigação verifica a saída da implementação correspondente. Um receptor simbólico
não pode tomar emprestada uma testemunha refinada concreta sem evidência de suas próprias restrições.

## Relação com SMT {#relation-to-smt}

Os refinamentos são:
- **Escritos** na sintaxe de expressões do Verum;
- **Traduzidos** para SMT-LIB em tempo de compilação;
- **Descarregados** pela camada SMT (o roteador de capacidades escolhe o adaptador);
- **Apagados** do binário final.

Quando o compilador refuta um refinamento direto contra um valor conhecido
estaticamente (como passar `0` para `b: Int { self != 0 }`), `verum
check` rejeita a chamada com `error<E500>: refinement constraint failed`.
Cláusulas de contrato de função (`requires` / `ensures`) são descarregadas por
`verum verify`, que relata vereditos por função e identifica a
obrigação violada em caso de falha — por exemplo, chamar uma função com
`requires b != 0` com `0` falha em `verum verify` com `Violates: call to
'...' requires b != 0 (precondition)`.

## Limitações {#limitations}

- **Predicados fora do fragmento decidível são relatados, não
  rejeitados.** O compilador analisa sintaticamente o predicado, emite `warning<W0500>`
  para indicar que a restrição não é imposta naquele ponto e
  continua — em consonância com o modelo de verificação gradual do Verum. Tanto
  valores que violam quanto valores que satisfazem são mostrados abaixo para distinguir
  verificações decididas de predicados não decididos:

  | predicado | violado | satisfeito |
  |---|---|---|
  | `Int{it >= 10}` | `error<E500>` | limpo |
  | `Int{it * 2 >= 10}` | `error<E500>` | limpo |
  | `Int{(it, 0).0 >= 10}` | `error<E500>` | limpo |
  | `Int{f"{it}" == "…"}` | `error<E500>` | limpo |
  | `Int{[it][0] >= 10}` | `warning<W0500>` | `warning<W0500>` |
  | `Int{twice(it) >= 10}` | `warning<W0500>` | `warning<W0500>` |

  Os quatro primeiros predicados são decididos: eles recusam um valor que
  os viola e aceitam um que os satisfaz. Os dois últimos não são,
  e emitem aviso em ambas as polaridades em vez de adivinhar — um predicado
  que chama uma função que o solucionador não consegue desdobrar, ou indexa uma lista, é
  analisado sintaticamente e deixado sem imposição. O mesmo aviso `W0500` dispara para
  valores negativos ou entre parênteses em tempo de compilação (`-5`, `(5)`) e para
  nomes de predicados nus (`Int{is_positive}` ou `Int where is_positive`).

  O aviso nomeia o predicado e diz o que fazer:

  > refinement `{… >= 10}` was NOT verified against a value known
  > at compile time (SMT solver returned unknown), so the constraint is
  > not enforced here — express the predicate in terms the solver decides
  > (comparisons, arithmetic, `&&`/`||`/`!`), or check it explicitly in
  > code

  Duas coisas decorrem para quem confia em um refinamento. Um predicado que
  compila limpo foi *verificado*; um predicado que compila com
  `W0500` foi apenas *analisado sintaticamente*. E o aviso só dispara onde o valor
  é conhecido em tempo de compilação — o solucionador responde `unknown` para qualquer
  predicado sobre um valor que ainda não viu, de modo que um refinamento em um
  parâmetro de função não carrega tal sinal na declaração.

- **Predicados recursivos não são refletidos**: não há
  codificação recursiva verificada por `decreases`, portanto uma função que chama a si mesma
  permanece não interpretada e seus objetivos permanecem sem restrição.
- **Mutação não é expressável**: predicados de refinamento são puros;
  `self.is_sorted()` fala sobre um instantâneo, não sobre um invariante contínuo.

Para invariantes que atravessam mutações, veja
**[Contratos](/pt-br/docs/verification/contracts)** e invariantes de laço em
**[Funções](/pt-br/docs/language/functions)**.

## Exemplos práticos {#worked-examples}

### Um registro de conta bancária refinado (fronteiras do sistema) {#a-refined-bank-account-record-system-boundaries}

```verum
type Positive  is Float { self >= 0.0 };
type BankAccount is {
    balance: Positive,
    account_number: Text { self.len() == 10 },
    owner: Text { !self.is_empty() },
};

fn transfer(from: &mut BankAccount, to: &mut BankAccount, amount: Positive)
    requires from != to
    requires from.balance >= amount
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

O solucionador SMT descarrega as pós-condições — desde que o chamador
estabeleça `from != to` e `from.balance >= amount`.

### Um invariante de lista ordenada verificado {#a-verified-sorted-list-invariant}

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(&self) };

@verify(formal)
fn insert<T: Ord>(xs: Sorted<T>, x: T) -> Sorted<T>
    where ensures is_sorted(&result)
{
    let mut out = xs.clone();
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

O [Tutorial de estrutura de dados verificada](/pt-br/docs/tutorials/verified-data-structure)
percorre este exemplo completo com invariantes de laço e mesclagem (`merge`).

## Relação com o núcleo confiável {#relation-to-the-trusted-kernel}

Os tipos de refinamento chegam ao núcleo como o construtor `Refine { base, binder,
predicate }` em `verum_kernel::CoreTerm`. A regra do núcleo é:

> `base` habita algum `Universe(u)`; `predicate` é bem-tipado sob
> o contexto estendido ctx ∪ `binder : base`; o refinamento também vive em
> `Universe(u)`.

Quando o predicado não é sintaticamente trivial, a descarga SMT é executada
fora da TCB. `SmtCertificate` é definido em `verum_kernel::cert` (com um
registro de certificado complementar em `verum_verification::cert_replay`);
`replay_smt_cert` de `verum_kernel` atualmente falha de forma fechada
(`Err(KernelError::UnsupportedSmtCertificate)`) em vez de confiar
silenciosamente na saída do solucionador ou reconstruir uma testemunha
`CoreTerm` a partir de uma prova SMT externa.

Veja **[Arquitetura → núcleo confiável](/pt-br/docs/architecture/trusted-kernel)**
para a regra `Refine` e a história de confiança ao redor dela.

## Opções de configuração do compilador (internos das crates Rust) {#configuration-knobs}

Na crate `verum_types` do compilador, `RefinementConfig` (passado para `RefinementChecker::new`) expõe quatro campos de configuração, todos respeitados pelo verificador:

| Campo            | Padrão  | O que ele controla                                       |
|------------------|---------|----------------------------------------------------------|
| `enable_smt`     | `true`  | Chave mestra para subsunção baseada em SMT. Quando `false`, apenas o verificador sintático dispara; obrigações apenas-SMT retornam `Unknown`. |
| `timeout_ms`     | `100`   | Tempo limite por consulta SMT, encaminhado ao backend via `SmtBackend::set_timeout_ms(ms)` **antes de cada invocação de `check`**. Backends propagam o orçamento de tempo limite por consulta ao solucionador subjacente. |
| `enable_cache`   | `true`  | Memoização de condições de verificação (VC). A chave de cache é `hash(predicate, value)`; obrigações idênticas fazem curto-circuito. |
| `max_cache_size` | `10000` | Descarta o 1/10 menos recente quando o cache atinge essa quantidade de entradas (corte estilo LRU). |

Adaptadores de solucionador personalizados dentro do compilador implementam o trait Rust `SmtBackend` em `verum_smt` e podem sobrescrever `set_timeout_ms` para encaminhar o orçamento por consulta (herdando um padrão no-op compatível em código-fonte caso contrário).

## Referências cruzadas {#cross-references}

- **[Livro de receitas → padrões de refinamento](/pt-br/docs/cookbook/refinements)** —
  os idiomas que você realmente vai usar.
- **[Livro de receitas → validação](/pt-br/docs/cookbook/validation)** — refinamentos
  nas fronteiras do sistema.
- **[Livro de receitas → predicados amigáveis à reflexão](/pt-br/docs/cookbook/logic-functions)**
  — estendendo o vocabulário de refinamento.
- **[Livro de receitas → depuração SMT](/pt-br/docs/cookbook/smt-debug)** — quando o
  solucionador não consegue provar sua obrigação.
- **[Tutorial de estrutura de dados verificada](/pt-br/docs/tutorials/verified-data-structure)**
  — uso ponta a ponta com invariantes de laço.
- **[Verificação → verificação gradual](/pt-br/docs/verification/gradual-verification)**
  — as nove estratégias operacionais (`runtime`, `static`, `formal`,
  `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`)
  e a arquitetura de despacho em duas camadas.
- **[Verificação → reflexão de refinamentos](/pt-br/docs/verification/refinement-reflection)**
  — o fragmento que reflete e o portão de fechamento que impede uma
  folha ruim de envenenar o módulo.
- **[Verificação → axiomas de framework](/pt-br/docs/verification/framework-axioms)**
  — postulando resultados relevantes para refinamentos a partir da matemática
  externa (monotonicidade da métrica quântica de Petz, limites de Bures, ...).
- **[Arquitetura → núcleo confiável](/pt-br/docs/architecture/trusted-kernel)**
  — a regra `Refine` e como a descarga SMT permanece fora da TCB.
