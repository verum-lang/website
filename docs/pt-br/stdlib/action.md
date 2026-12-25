---
sidebar_position: 25
title: "core.action — atuações Diakrisis do lado DC"
description: "A metade Centrada em Dependências (DC) da dualidade AC/OC. Articulações, atuações, primitivas ε, mônadas, lúdica e canonicalização de calibre."
status: regression-only
slug: "/pt-br/docs/stdlib/action"
locale: "pt-br"
canonicalId: "stdlib/action"
canonicalSha256: "4d1dee639d8c8bf5"
---

# `core.action` — as atuações Diakrisis do lado DC {#core-action-the-dc-side-diakrisis-enactments}

O módulo `core.action` é a metade **Centrada em Dependências (DC)**
da dualidade AC/OC do Verum. Onde `core.math` fornece os *objetos* —
articulações, teoremas, estruturas matemáticas — `core.action`
fornece as *ações*: o registro operacional de *qual primitiva ε
foi ativada* para cada articulação.

As duas metades estão conectadas pelo Teorema 108.T de Diakrisis (a
dualidade de Morita AC/OC): toda articulação `α` possui uma atuação
canônica `ε(α)`, e toda atuação carrega uma articulação única.
A adjunção α ⊣ ε é realizada em Verum por meio do par de operadores
`epsilon` / `alpha_of`, com a identidade de unidade imposta pelo
núcleo e a identidade de counidade testemunhada até a canonicalização
de calibre.

Para a explicação conceitual, consulte
[Verificação → actic-dual](../verification/actic-dual.md). Esta
página documenta a superfície real da biblioteca padrão.

## 1. As oito primitivas ε {#1-the-eight-ε-primitives}

O lado DC reconhece oito primitivas ε — as sete primitivas Actic
canônicas de Diakrisis mais `EpsilonClassify` para classificação
ontológica:

```verum
public type Primitive is
    EpsilonMath        // articula uma afirmação matemática
  | EpsilonCompute     // realiza uma computação
  | EpsilonObserve     // registra uma observação
  | EpsilonProve       // constrói uma prova
  | EpsilonDecide      // toma uma decisão (algorítmica)
  | EpsilonTranslate   // mapeia entre apresentações
  | EpsilonConstruct   // constrói uma testemunha
  | EpsilonClassify;   // posiciona algo em uma taxonomia
```

Cada variante carrega o prefixo `Epsilon`, e há oito no
total — `EpsilonClassify` deve ser tratada junto com as sete primitivas
clássicas em um `match` exaustivo.

Toda ação no sistema se eleva a *exatamente uma* primitiva. A
porta de auditoria `verum audit --epsilon` enumera cada marcador
`@enact(epsilon = ...)` agrupado por primitiva — a
contraparte do lado DC para `--framework-axioms`.

## 2. Os quatro tipos centrais {#2-the-four-core-types}

Junto com `Primitive` acima, `core.action` define três tipos de dados
centrais — `Enactment` (`core.action.enactments`), `Articulation`
(`core.action.articulation`) e `EffectKind` (`core.action.effects`):

```verum
// Uma atuação é uma sequência nomeada de primitivas com um posto de
// ativação e a articulação que ela atua.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // ex.: "lurie_htt"
    citation:  Text,                // ex.: "HTT 6.2.2.7"
    lineage:   Text,
};

// Oito efeitos nomeados segundo a família de mônadas que cada um denota.
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment` emparelha uma `Articulation` (o que está sendo afirmado) com seus
`steps: List<Primitive>` ordenados (como ela é atuada) e
`activation_rank: Int`. A canonicalização de calibre para a identidade de counidade
é fornecida separadamente por `core.action.gauge.canonicalise`.

## 3. Protocolos de mônada — a infraestrutura categórica {#3-monad-protocols-the-categorical-infrastructure}

`core.action.effects` fornece três protocolos de mônada usados pelo catálogo
de efeitos de Kleisli:

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

Os tipos de dados concretos de mônada e os operadores autônomos residem em
`core/action/monads/`:

| Arquivo | Tipo | O que faz |
|------|------|--------------|
| `monads/pure.vr` | `Pure<A>` | mônada identidade `Identity(A)` (comutativa) |
| `monads/reader.vr` | `Reader<R, A>` | propaga o ambiente somente leitura `R` através das atuações (comutativa) |
| `monads/writer.vr` | `Writer<W, A>` | acumula uma saída monoidal `W` ao longo das cadeias de atuação (comutativa quando `W` é comutativa) |
| `monads/state.vr` | `State<S, A>` | passa o estado do tipo `S` de uma computação para a próxima e produz um valor do tipo `A` (não comutativa) |
| `monads/probability.vr` | `Probability<A>` | distribuições discretas finitas ponderadas (comutativa sob tensor independente) |
| `monads/quantum.vr` | `Quantum<A>` | mônada de efeito quântico ponderado por amplitude |
| `monads/nondeterm.vr` | `Nondeterm<A>` | enumera alternativas finitas em ordem (comutativa) |
| `monads/exception.vr` | `Exception<E, A>` | mônada de falha com curto-circuito `Throw(E) \| Done(A)` (não comutativa) |
| `monads/io.vr` | `Io<A>` | efeito de E/S diferido em tempo de execução (não comutativa) |

`state_run` retorna o valor computado seguido pelo estado final. Neste exemplo, `state_modify` incrementa a entrada e `state_bind` passa o estado atualizado para `state_get`. Chamar `value_and_state(18)` retorna `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` duplica o valor recebido por meio de sua implementação de `Clone`. Um clone pode carregar uma referência compartilhada já armazenada nesse valor. Retornar uma referência a um campo em linha do estado ultrapassaria o tempo de vida da invocação e é rejeitado. Se a mesma computação local for passada para `state_run` duas vezes, a segunda chamada pode relatar uma possível escrita. Para uma computação copiável, vincule sua segunda cópia antes da primeira chamada.

`nondeterm_map(m, f)` chama `f` uma vez por candidato e preserva sua ordem.
`nondeterm_bind(m, f)` concatena as alternativas retornadas por cada chamada na
mesma ordem. Alternativas vazias não contribuem com valores. Ambas as funções inferem
o tipo chamável a partir de uma função nomeada ou de uma clausura. Uma referência retornada
de uma entrada ou de uma captura deve viver mais do que o resultado que a armazena.

`nondeterm_strength` e `prob_strength` tomam emprestada sua entrada compartilhada e chamam
sua implementação de `Clone` para cada alternativa. As alternativas mantêm
sua ordem e cada probabilidade conserva seu peso. Se um clone contiver uma
referência à sua origem, mantenha a origem viva enquanto estiver usando o resultado.
`prob_bind` multiplica cada peso externo pelo peso do respectivo
resultado interno. `writer_bind` combina a saída anterior com a saída do callback
nessa ordem.

## 4. Lúdica — estrutura interativa de provas {#4-ludics-interactive-proof-structure}

`core.action` fornece uma camada de **lúdica** (a teoria da prova baseada
em interação de Girard) que expõe *jogos* como objetos de primeira classe:

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// Dois loci e os pontos de correcursão que uma verificação de produtividade percorre.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

Dois vereditos com profundidade limitada em `core.action.ludics_lazy`:

| Veredito | Variantes e significado |
|---------|--------------------|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` — resultado de `bounded_cut_elim` (profundidade padrão `CUT_ELIM_DEFAULT_DEPTH = 1000`). |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` — resultado de `orthogonal`. |

A camada de lúdica é usada pela estratégia de verificação `coherent`
([gradual-verification](../verification/gradual-verification.md))
para reconhecer jogos bidirecionais α/ε.

## 5. Canonicalização de calibre — a testemunha de counidade {#5-gauge-canonicalisation-the-counit-witness}

A canonicalização substitui cada sequência contígua de passos `EpsilonObserve`
por uma única observação e preserva a ordem das demais primitivas.
Uma atuação vazia torna-se a identidade de posto zero para sua articulação
original. Uma atuação não vazia mantém seu posto e articulação.

`gauge_equivalent` compara os postos de ativação e as sequências ordenadas
de primitivas de duas formas canônicas. Leia o posto com `activation_rank()`,
o comprimento com `step_count()` e uma primitiva individual com `step(index)`.
Os índices começam em zero. Um índice fora da sequência retorna `Maybe.None`.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

A porta de auditoria `verum audit --round-trip` percorre a viagem de ida e volta
α ⊣ ε de cada teorema e relata o pertencimento à classe de equivalência
canônica de calibre.

## 6. AuditVerdict, ConsistencyReport e CoherenceMonitor {#6-auditverdict-consistencyreport-and-coherencemonitor}

`core.action.verify` expõe a camada de *auditoria* do lado DC:

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// Ambos têm escopo restrito a um único epsilon, e ambos contam em vez de coletar.
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // a primeira atuação consistente
    consistent:     Int,
    divergent:      Int,
};

public fn verify_epsilon(declared: Primitive, observed: Enactment)
    -> AuditVerdict;
public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
public fn monitor_observe(m: &mut CoherenceMonitor, e: Enactment) -> Bool;
public fn monitor_report(m: &CoherenceMonitor) -> ConsistencyReport;
public fn monitor_is_coherent(m: &CoherenceMonitor) -> Bool;
```

Nenhum dos tipos agrega entre primitivas: um relatório trata de um único
ε, nomeado em seu próprio campo `epsilon`, e as contagens são valores `Int` em vez
de listas de registros por primitiva ou por arcabouço. Não há uma lista
`gauge_violations` — uma divergência incrementa `divergent_count`,
e a atuação mantida é `representative`, a primeira consistente em relação
à qual as demais foram julgadas.

## 7. Referências cruzadas {#7-cross-references}

- [Verificação → actic-dual](../verification/actic-dual.md) —
  o teorema da dualidade.
- [Verificação → gradual-verification](../verification/gradual-verification.md)
  — as estratégias `coherent_static` / `coherent_runtime` / `coherent`
  que consomem `core.action`.
- [Ferramentas → CLI](../tooling/cli.md#audit-subcommands) — as
  portas de auditoria `--epsilon` e `--coherent`.
- [Verificação → coherence](../verification/coherence.md) — a
  camada de coerência operacional.
- [Stdlib → math](./math.md) — a contraparte do lado AC (os
  *objetos* que as atuações têm como alvo).
