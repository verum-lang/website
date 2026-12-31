---
sidebar_position: 25
title: "core.action — atuações Diakrisis do lado DC"
description: "A metade Centrada em Dependências (DC) da dualidade AC/OC: primitivas ε, articulações, atuações, canonicalização de calibre, mônadas de Kleisli, lúdica limitada e monitoramento de coerência."
status: partial
status_detail: "Os testes de conformidade no interpretador passam em todos os submódulos de core.action (primitives, articulation, enactments, gauge, verify, effects, ludics, ludics_lazy e suítes de mônadas: candidates, exception, nondeterm, probability, pure, quantum, reader, state, writer); gauge e verify também possuem evidência LLVM nativa. Os combinadores bind sobre ponteiros de função permanecem sujeitos a restrições de limites de efeito."
slug: "/pt-br/docs/stdlib/action"
locale: "pt-br"
canonicalId: "stdlib/action"
canonicalSha256: "ad9b515632908ff9"
---

# `core.action` — as atuações Diakrisis do lado DC {#core-action-the-dc-side-diakrisis-enactments}

`core.action` é a metade **Centrada em Dependências (DC)** da dualidade
AC/OC do Verum. Onde [`core.math`](./math.md) define os *objetos* —
articulações, teoremas e estruturas matemáticas — `core.action` define
as *ações*: o registro operacional de quais primitivas ε foram atuadas,
como as atuações se compõem e se canonicalizam até o calibre, como
famílias de mônadas de Kleisli classificam a coerência concorrente e como
interações de lúdica limitada decidem a ortogonalidade.

- **Camada de anel (Ring):** Ring 3 (`runtime`) em `core/rings.toml`.
- **Caminho de mount:** `core.action` (submódulos `primitives`,
  `articulation`, `enactments`, `gauge`, `verify`, `effects`, `ludics`,
  `ludics_lazy` e `monads`).
- **Quando escolher `core.action` vs alternativas:** use `core.action`
  para registros operacionais de atuação, equivalência de calibre,
  auditorias de primitivas ε, modelos de leis de mônadas de Kleisli e
  eliminação de cortes em lúdica. Para injeção de dependências de
  aplicação use [`core.context`](./context.md); para contêineres do dia
  a dia e tratamento de erros use `List`, `Maybe` e `Result` em
  [`core.base`](./base.md).

As duas metades da dualidade AC/OC estão conectadas pelo Teorema 108.T
de Diakrisis (dualidade de Morita AC/OC): toda `Articulation` α possui uma
autoatuação sintática canônica `epsilon(α)`, e toda `Enactment` carrega
uma única `Articulation` recuperada por `alpha_of(e)`. A identidade de
unidade `α ⊣ ε` vale diretamente, e a identidade de counidade é
testemunhada até a canonicalização de calibre via `core.action.gauge`.

Para a fundamentação conceitual, consulte
[Verificação → actic-dual](../verification/actic-dual.md).

## Escolhendo um submódulo de `core.action` {#choosing-an-action-submodule}

| Objetivo | Comece com | Tipos principais e pontos de entrada |
|---|---|---|
| Registrar primitivas ε, compor atuações e verificar coerência de calibre | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| Classificar comutatividade de efeitos e leis de mônadas de Kleisli | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, modelos concretos `Pure`/`Reader`/`Writer`/`State`/`Io` |
| Verificar ortogonalidade e eliminação de cortes limitada em lúdica no estilo Girard | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| DI ou tratamento de erros do dia a dia em apps (não registros Diakrisis) | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## Visão geral dos módulos {#module-overview}

| Submódulo | Papel |
| --- | --- |
| `core.action.primitives` | Oito primitivas ε (`Primitive`), tags de texto canônicas e seis predicados de classificação |
| `core.action.articulation` | Registros `Articulation`, construtores Actic brutos, igualdade estrutural e formatação |
| `core.action.enactments` | Composição de `Enactment` (`compose`, `enact_then`, `enact_par`), modalidade de ativação, autopoiese e operadores da adjunção `α ⊣ ε` |
| `core.action.gauge` | Canonicalização de calibre (`canonicalise`), teste de equivalência (`gauge_equivalent`) e predicados de idempotência |
| `core.action.verify` | Veredictos de auditoria (`AuditVerdict`), `gauge_consistency` em lote e `CoherenceMonitor` em fluxo |
| `core.action.effects` | Protocolos de mônadas de Kleisli (`EffectMonad`, `StrongMonad`, `Commutative`), `EffectKind`, `EffectEpsilon` e teoremas de comutatividade |
| `core.action.ludics` | Protocolos de lúdica no estilo Girard (`Locus`, `Design`, `Dessein`), portas limitadas de eliminação de cortes e teoremas de ortogonalidade |
| `core.action.ludics_lazy` | `LazyDesign` coindutivo, `CUT_ELIM_DEFAULT_DEPTH`, `bounded_cut_elim` e `OrthogonalityVerdict` trivalorado |
| `core.action.monads` | Mônadas fortes concretas (`Pure`, `Reader`, `Writer`, `State`, `Probability`, `Quantum`, `Exception`, `Nondeterm`, `Io`) com modelos de leis de primeira ordem |

## Início rápido {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. Testemunhar a ida e volta da adjunção α ⊣ ε
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. Compor atuações primitivas e canonicalizar observações consecutivas
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. Rastrear a coerência de calibre em um fluxo de atuações
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. Primitivas e articulações {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

O lado DC reconhece oito primitivas ε — as sete primitivas Actic
canônicas de Diakrisis mais `EpsilonClassify` para tarefas de classificação
ontológica (subsunção, verificações de instância e percursos de taxonomia).
Toda variante carrega o prefixo `Epsilon` e deve ser tratada em um `match`
exaustivo:

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive` implementa `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`
(renderiza a tag ε canônica de `primitive_as_text`) e `Debug`
(renderiza o nome da variante).

| Variante | `primitive_as_text` | Predicado(s) de classificação que retornam `true` | Papel |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | Articular uma afirmação matemática |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | Executar uma computação |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | Registrar uma observação |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | Construir uma prova |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | Tomar uma decisão algorítmica |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | Mapear entre apresentações |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | Construir um testemunho explícito |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | Classificar em uma ontologia ou taxonomia |

| Função | Assinatura | Comportamento |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | Tag Unicode ε canônica (`"ε_math"`, `"ε_compute"`, …) |
| `is_observational` | `fn(e: Primitive) -> Bool` | `true` somente para `EpsilonObserve` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `true` para `EpsilonConstruct`, `EpsilonMath` e `EpsilonCompute` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | `true` somente para `EpsilonProve` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | `true` somente para `EpsilonDecide` |
| `is_translation` | `fn(e: Primitive) -> Bool` | `true` somente para `EpsilonTranslate` |
| `is_classification` | `fn(e: Primitive) -> Bool` | `true` somente para `EpsilonClassify` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | Igualdade via comparação canônica de tags ε |

A porta de auditoria da CLI `verum audit --epsilon` enumera cada marcador
`@enact(epsilon = ...)` agrupado por primitiva — a contraparte do lado DC
de `--framework-axioms`.

### `core.action.articulation` {#core-action-articulation}

`Articulation` é a projeção sintática em tempo de execução de um axioma
de framework ou primitiva Actic, pareando um nome de framework, citação e
linhagem. Implementa `Clone`, `PartialEq`, `Eq`, `Hash`, `Display`
(renderiza `"<framework>:<lineage>"`) e `Debug`.

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| Função | Assinatura | Comportamento |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | Constrói uma articulação diretamente |
| `raw_actic_articulation` | `fn() -> Articulation` | Articulação Actic neutra (`framework: "actic.raw"`, `lineage: "actic.raw"`) usada para atuações nuas |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | Articulação Actic bruta cuja `lineage` é `primitive_as_text(p)` |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | Igualdade estrutural campo a campo entre `framework`, `citation` e `lineage` |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | Renderiza `"<framework>:<lineage>"` |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | `true` se e somente se `a.framework == "actic.raw"` |

## 2. Atuações e a adjunção α ⊣ ε {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments` define `Enactment`, seus operadores de composição
e ativação, fechamento autopoiético e os testemunhos da adjunção `α ⊣ ε`.
`Enactment` implementa `Clone`, `PartialEq`, `Eq`, `Display` e `Debug`.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### Métodos em `Enactment` {#methods-on-enactment}

| Método | Assinatura | Comportamento |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | Número de primitivas registradas em `steps` |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | Acessor de primitiva indexado em zero; retorna `Maybe.None` fora dos limites |
| `activation_rank` | `fn(&self) -> Int` | Posto de ativação atual |

### Construtores, composição, ativação e adjunção {#constructors-composition-activation-and-adjunction}

| Item | Assinatura | Semântica |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | Atuação de passo único no posto `0` carregando `primitive_articulation(e)` |
| `identity_enact` | `fn() -> Enactment` | Atuação vazia (`name: "id_ε"`, posto `0`, `raw_actic_articulation()`) |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | Composição sequencial (`"a ∘ b"`): concatena `steps`, toma o `max` de `activation_rank` e resolve `articulation` pela regra de absorção abaixo |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | Apelido na grafia Diakrisis para `compose` |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | Composição paralela (`"a ∥ b"`): atualmente delega passos, posto e articulação para `compose`, preservando a intenção semântica paralela em `name` |
| `activation` | `fn(e: Enactment) -> Enactment` | Incrementa `activation_rank` em `1` |
| `activate` | `fn(e: Enactment) -> Enactment` | Apelido para `activation` |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | Soma `k` a `activation_rank`; retorna `e.clone()` inalterado quando `k <= 0` |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | Apelido para `activation_iterate` |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | `activation_rank` mínimo exigido para fechamento autopoiético |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | `true` se e somente se `e.activation_rank >= AUTOPOIETIC_THRESHOLD` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | Retorna a forma normal de calibre de `e` quando `is_autopoietic(e)` vale; caso contrário retorna `e` inalterado |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | Autoatuação sintática `ε(α)` com `steps` vazio, posto `0` e `articulation: alpha` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | Adjunto esquerdo que retorna `e.articulation` |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | Testemunho de unidade/counidade: `true` se e somente se `articulation_eq(alpha, alpha_of(e))` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | Verifica `articulation_eq(alpha, alpha_of(epsilon(alpha)))` |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | Verifica se `e` coincide com `epsilon(alpha_of(e))` em `activation_rank` e `articulation` |

**Absorção de articulação em `compose` e `enact_par`:** se qualquer um dos
operandos carrega uma articulação Actic bruta (`is_raw_actic`), vence o
operando articulado. Se ambos os operandos carregam articulações não brutas
iguais, essa articulação é preservada. Se ambos carregam articulações não
brutas distintas, a atuação composta é redefinida para
`raw_actic_articulation()` para sinalizar a incompatibilidade entre
articulações.

## 3. Catálogo de mônadas de Kleisli (`core.action.effects`) {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Mônadas de Kleisli vs propriedades computacionais"}
Verum **não** possui efeitos algébricos; o compilador rastreia efeitos
colaterais em tempo de compilação por meio de **propriedades computacionais**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`). `core.action.effects` é o
catálogo categórico de mônadas de Kleisli do Teorema 17.T1 e Corolário
17.C2 de Diakrisis, classificando famílias de mônadas por comutatividade
tensorial e coordenada ε para raciocínio `@verify(coherent)`.
:::

### Protocolos de mônadas {#monad-protocols}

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

### Tipos e funções classificadoras em tempo de execução {#runtime-classifier-types-and-functions}

`EffectKind` enumera as oito famílias padrão de mônadas e implementa
`Clone`, `Copy`, `PartialEq`, `Eq`, `Display` e `Debug`. `EffectEpsilon`
classifica seu compartimento estrutural de coordenada ε de Diakrisis
(`EpsZero`, `EpsOmega` ou `EpsOmegaPlusOne`).

| Variante de `EffectKind` | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| Função | Assinatura | Comportamento |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | `true` para as cinco famílias comutativas; `false` para `StateEffect`, `ExceptionEffect` e `IoEffect` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | Compartimento estrutural da coordenada ε |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Representação em string Unicode (`"0"`, `"ω"`, `"ω + 1"`) |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | Nome canônico em Title Case para auditoria e saída JSON-RPC |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | `true` se e somente se ambos `k1` e `k2` forem comutativos |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | `true` se e somente se todo elemento satisfizer `is_commutative_effect` (lista vazia retorna `true`) |

### Teoremas de classificação provados {#proved-classification-theorems}

Todas as afirmações de classificação por família e o corolário de coerência
concorrente por pares são provados estruturalmente (`proof by auto`) em
relação a `is_commutative_effect` e `effect_epsilon`, marcados com
`@framework(diakrisis, ...)`:

- `effect_pure_is_commutative` (`PureEffect`: comutativa, `EpsZero`)
- `effect_reader_is_commutative` (`ReaderEffect`: comutativa, `EpsOmega`)
- `effect_writer_commutative_iff_monoid_commutative` (`WriterEffect`: comutativa, `EpsOmega`)
- `effect_probability_is_commutative` (`ProbabilityEffect`: comutativa, `EpsOmega`)
- `effect_list_is_commutative` (`ListEffect`: comutativa, `EpsOmega`)
- `effect_state_is_not_commutative` (`StateEffect`: não comutativa, `EpsOmegaPlusOne`)
- `effect_exception_is_not_commutative` (`ExceptionEffect`: não comutativa, `EpsOmegaPlusOne`)
- `effect_io_is_not_commutative` (`IoEffect`: não comutativa, `EpsOmegaPlusOne`)
- `concurrent_coherence_under_commutativity` (`parallel_pair_coherent` simétrico para qualquer par comutativo)

## 4. Mônadas fortes concretas (`core.action.monads`) {#4-concrete-strong-monads-core-action-monads}

`core.action.monads` fornece tipos de dados concretos, combinadores de
Kleisli autônomos e modelos decidíveis de leis de primeira ordem com
teoremas de leis de mônadas provados (`proof by auto`) para cada família de
mônadas do catálogo, além de `Quantum<A>`.

### Referência de mônadas concretas {#concrete-monad-reference}

| Submódulo | Tipo e representação | Comutativa / ν | Combinadores autônomos | Modelo de leis de primeira ordem e teoremas provados |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | Sim / `0` | `pure_unit`, `pure_bind`, `pure_strength`, `pure_extract`, `pure_eq` | `PureInt` (`pure_int_unit`, `pure_int_extract`, `pure_int_bind_add`); `pure_left_identity`, `pure_right_identity`, `pure_associativity`, `pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | Sim / `ω` | `reader_unit`, `reader_ask`, `reader_bind`, `reader_strength`, `reader_run`, `reader_local` | `ReaderAffine` (`reader_affine_unit`, `reader_affine_run`, `reader_affine_bind`); `reader_left_identity`, `reader_right_identity`, `reader_associativity`, `reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | Quando `W` comuta / `ω` | `writer_unit`, `writer_tell`, `writer_bind`, `writer_strength`, `writer_run`, `writer_censor` | `WriterInt` (`writer_int_unit`, `writer_int_bind`); `writer_left_identity`, `writer_right_identity`, `writer_associativity`, `writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | Não / `ω + 1` | `state_unit`, `state_get`, `state_put`, `state_modify`, `state_bind`, `state_strength`, `state_run`, `state_eval`, `state_exec` | `StateRes` (`state_unit_m`, `state_get_m`, `state_put_m`, `state_bind_shift`); `state_left_identity`, `state_right_identity`, `state_associativity`, `state_is_not_commutative`, `state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | Sim / `ω` | `prob_unit`, `prob_bernoulli`, `prob_bind`, `prob_strength`, `prob_total_weight`, `prob_float_eq` | Álgebra inteira em pontos-base (`prob_unit_weight_bps`, `prob_product_weight_bps`, `prob_mass_mul`); `prob_left_identity`, `prob_right_identity`, `prob_associativity`, `prob_commutativity`, `prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | Apenas pré-medição / `ω` ou `ω + 1` | `quantum_unit`, `quantum_bind`, `quantum_strength` | `QuantumState` (`q_unit_m`, `q_bind_shift`, `q_project_zero`, `q_dagger_m`); `quantum_left_identity`, `quantum_right_identity`, `quantum_associativity`, `quantum_tensor_commutativity`, `quantum_sequential_non_commutativity`, `quantum_dagger_compact_structure`, `quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | Não / `ω + 1` | `exception_unit`, `exception_throw`, `exception_bind`, `exception_strength`, `exception_catch`, `exception_map_err`, `exception_is_done`, `exception_is_throw`, `exception_eq` | `ExcModel` (`exc_unit_m`, `exc_throw_m`, `exc_bind_m`, `exc_catch_m`); `exception_left_identity`, `exception_right_identity`, `exception_associativity`, `exception_is_not_commutative`, `exception_catch_throw`, `exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | Sim (multiconjunto) / `ω` | `nondeterm_unit`, `nondeterm_zero`, `nondeterm_bind`, `nondeterm_strength`, `nondeterm_combine`, `nondeterm_from_list`, `nondeterm_to_list`, `nondeterm_count`, `nondeterm_is_empty`, `nondeterm_guard`, `nondeterm_map`, `nondeterm_count_eq` | Modelo de cardinalidade (`nd_unit_count`, `nd_zero_count`, `nd_bind_count`, `nd_combine_count`); `nondeterm_left_identity`, `nondeterm_right_identity`, `nondeterm_associativity`, `nondeterm_left_zero`, `nondeterm_combine_zero_left`, `nondeterm_combine_zero_right`, `nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | Não / `ω + 1` | `io_unit`, `io_bind`, `io_strength`, `io_map`, `io_then`, `io_defer`, `io_run`, `io_from_thunk` | `IoTraceModel` (`io_unit_m`, `io_emit_m`, `io_seq_m`); `io_left_identity`, `io_right_identity`, `io_associativity`, `io_is_not_commutative`, `io_then_is_bind_discard` |

### Exemplo: encadeando estado com `State<S, A>` {#example-threading-state-with-state}

`state_run` retorna o valor computado seguido do estado final. Neste
exemplo, `state_modify` incrementa a entrada e `state_bind` passa o
estado atualizado para `state_get`. Chamar `value_and_state(18)` retorna
`(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### Semântica de empréstimo, clonagem e ordenação {#borrowing-cloning-and-ordering-semantics}

- `state_get` duplica o valor recebido por meio de sua implementação de
  `Clone`. Um clone pode carregar uma referência compartilhada já
  armazenada naquele valor. Retornar uma referência para um campo inline
  do estado sobreviveria à invocação e é rejeitado. Se a mesma computação
  local for passada para `state_run` duas vezes, a segunda chamada pode
  relatar uma possível escrita; para uma computação copiável, vincule sua
  segunda cópia antes da primeira chamada.
- `nondeterm_map(m, f)` chama `f` uma vez por candidato e preserva sua
  ordem. `nondeterm_bind(m, f)` concatena as alternativas retornadas por
  cada chamada na mesma ordem, e alternativas vazias não contribuem com
  valores. Ambos inferem o tipo chamável a partir de uma função nomeada
  ou closure. Uma referência retornada a partir de uma entrada ou captura
  deve sobreviver ao resultado que a armazena.
- `nondeterm_strength` e `prob_strength` tomam emprestada sua entrada
  compartilhada (`&A`) e chamam sua implementação de `Clone` para cada
  alternativa, retendo a ordem dos candidatos e os pesos de probabilidade.
  Se um clone toma emprestado de sua origem, mantenha a origem viva
  enquanto usa o resultado.
- `prob_bind` multiplica cada peso externo pelo peso do desfecho interno
  correspondente sem fundir valores duplicados. `prob_bernoulli(p)` limita
  `p` a `[0.0, 1.0]`.
- `writer_bind(m, f, combine)` passa a saída anterior como primeiro
  argumento para `combine` e a saída do callback como segundo.

## 5. Lúdica e eliminação de cortes preguiçosa limitada {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action` fornece uma camada de **lúdica** em duas partes (a semântica
de provas baseada em interação de Girard) consumida pela estratégia de
verificação `coherent`
([gradual-verification](../verification/gradual-verification.md)).

### Superfície de protocolo (`core.action.ludics`) {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| Item | Assinatura / Espécie | Semântica |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | Verifica orçamento positivo e polaridade de locus em um design |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | Conjunção das portas de eliminação de cortes de ambos os designs |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | Aplica `cut_elim_admits_normal_form_at` a ambos os designs |
| `cut_elim_normal_form_exists` | `theorem` provado | Orçamento positivo com `steps_used <= depth_budget` admite redução |
| `cut_elim_commutes_with_composition` | `theorem` provado | Orçamentos positivos compõem-se aditivamente permanecendo admissíveis |
| `orthogonal_iff_cut_succeeds` | `theorem` provado | Orçamentos esquerdo e direito positivos implicam `ludics_pair_orthogonal` |
| `ludics_perf_equivalence` | `theorem` provado | A dualidade de polaridade é involutiva |
| `ludics_lazy_evaluation_required` | `theorem` provado | O modo cofix preguiçoso exclui a avaliação eager |

### Eliminação de cortes preguiçosa limitada (`core.action.ludics_lazy`) {#bounded-lazy-cut-elimination-core-action-ludicslazy}

Como designs de lúdica podem ramificar infinitamente,
`core.action.ludics_lazy` representa estratégias de forma preguiçosa por
meio de rastros de observação e testemunhos de produtividade de
`core.base.coinductive`.

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict` implementa `Clone`, `PartialEq`, `Eq`, `Display`
(`"normalised after <N> steps"`, `"depth-exceeded"`, `"not-bisimilar"`)
e `Debug`. `OrthogonalityVerdict` implementa `Clone`, `Copy`,
`PartialEq`, `Eq`, `Display` (`"orthogonal"`, `"non-orthogonal"`,
`"depth-bound-reached"`) e `Debug`.

| Item | Assinatura | Semântica |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | Constrói um design de lúdica preguiçoso |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | Verifica a guarda de `corec_calls` via `core.base.coinductive.check_productivity` |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | Profundidade padrão de redução limitada |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | Eliminação de cortes condicionada por produtividade: retorna `DepthExceeded` imediatamente se qualquer design não for produtivo; caso contrário executa `bisimilar_up_to(trace1, trace2, depth_bound)` |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | Mapeia `Normalised` para `Orthogonal`, `NotBisimilar` para `NonOrthogonal` e `DepthExceeded` para `DepthBoundReached` |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` para `Orthogonal` e `NonOrthogonal`; `false` para `DepthBoundReached` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` somente para `DepthBoundReached` |

Teoremas provados (`proof by auto`) em `core.action.ludics_lazy`:
`bounded_cut_elim_sound`,
`depth_bound_reached_distinct_from_non_orthogonal` e
`productivity_gate_necessary`.

## 6. Canonicalização de calibre (`core.action.gauge`) {#6-gauge-canonicalisation-core-action-gauge}

A canonicalização substitui cada sequência de passos `EpsilonObserve`
consecutivos por uma única observação e preserva a ordem de todas as
demais primitivas. Uma atuação vazia torna-se a identidade de posto zero
(`name: "id_ε"`) para sua articulação original; uma atuação não vazia
mantém seu posto de ativação e sua articulação com `name: "ε_canonical"`.

`gauge_equivalent` compara os postos de ativação e as sequências ordenadas
de primitivas de duas formas canônicas. Leia o posto com
`activation_rank()`, o comprimento com `step_count()` e uma primitiva
individual com `step(index)` (baseado em zero; fora dos limites retorna
`Maybe.None`).

| Função | Assinatura | Semântica |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | Reduz `e` à sua forma normal de calibre |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | `true` se e somente se `canonicalise(a)` e `canonicalise(b)` compartilharem posto e sequência de primitivas |
| `canonical_size` | `fn(e: Enactment) -> Int` | Contagem de passos de `canonicalise(e)` |
| `is_canonical` | `fn(e: Enactment) -> Bool` | `true` se e somente se `e` já for igual à sua forma canônica em posto e sequência de passos |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | Verificação em tempo de execução de que `canonicalise(canonicalise(e))` coincide com `canonicalise(e)` |

A porta de auditoria `verum audit --round-trip` percorre a ida e volta
`α ⊣ ε` de cada teorema e relata a pertinência à classe de equivalência
canônica de calibre.

## 7. Veredictos de auditoria e monitoramento de coerência (`core.action.verify`) {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify` fornece verificação de ε para atuação única,
relatórios de consistência de calibre em lote e um `CoherenceMonitor`
em fluxo.

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| Função | Assinatura | Semântica |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | Renderiza `"consistent"`, `"too-weak"`, `"too-strong"` ou `"gauge-mismatch"` |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | Canonicaliza `observed` e valida em relação a `declared` (veja as regras abaixo) |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | Compara cada entrada em `observed` com a primeira entrada canonicalizada via `gauge_equivalent` |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | Delega para `is_autopoietic(e)` |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | Cria um monitor vazio com `representative: Maybe.None` e contagens zeradas |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | A primeira observação semeia `representative` e retorna `true`; observações subsequentes incrementam `consistent` (`true`) ou `divergent` (`false`) |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | Captura um instantâneo do monitor em um `ConsistencyReport` |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | `true` se e somente se `m.divergent == 0` (vacuamente `true` quando vazio) |

**Regras impostas por `verify_epsilon`:**

- `Primitive.EpsilonObserve`: retorna `AuditVerdict.TooWeak` se qualquer
  passo na atuação canonicalizada não for observacional; caso contrário
  `Consistent`.
- `Primitive.EpsilonProve`: retorna `AuditVerdict.TooStrong` se nenhum
  passo satisfizer `is_proof_producing`; caso contrário `Consistent`.
- `Primitive.EpsilonConstruct`: retorna `AuditVerdict.TooStrong` se a
  atuação canonicalizada for não vazia e não contiver nenhum passo que
  satisfaça `is_constructive`; caso contrário `Consistent`.
- `EpsilonMath`, `EpsilonCompute`, `EpsilonDecide`, `EpsilonTranslate` e
  `EpsilonClassify`: retornam `AuditVerdict.Consistent`.

Nem `ConsistencyReport` nem `CoherenceMonitor` agregam entre múltiplas
primitivas: cada um tem escopo em uma única `epsilon`, conta atuações
consistentes e divergentes como campos `Int` e retém apenas a primeira
atuação canonicalizada como `representative`.

:::tip{title="Evitando colisões de homônimos com verdict_as_text"}
`core.theory_interop.coord` também define uma função pública chamada
`verdict_as_text` para `TranslationVerdict`. Ao importar ambos os módulos
no mesmo arquivo, qualifique a chamada (`core.action.verify.verdict_as_text`)
ou importe apenas a variante de que precisar.
:::

## Limitações atuais {#current-limitations}

- **Composição paralela estrutural:** `enact_par` atualmente mescla passos
  e posto de ativação de maneira idêntica a `compose`; intercalação
  distinta ou canonicalização de calibre de cálculo de processos ainda não
  estão implementadas.
- **Portadores concretos de mônadas:** `Quantum<A>` atualmente envolve um
  `state_tag: Text` opaco e um portador de valor `A` em vez de vetores de
  amplitude em espaço de Hilbert complexo, portas ou primitivas físicas de
  medição. `Probability<A>` modela apenas suporte discreto finito (sem
  distribuições contínuas; veja `core.math.giry` para densidades com
  medida de referência).
- **Modelos de leis de mônadas de primeira ordem:** teoremas provados de
  leis de mônadas em `core.action.monads.*` descarregam sobre modelos de
  portadores decidíveis de primeira ordem (`PureInt`, `ReaderAffine`,
  `WriterInt`, `StateRes`, massas em pontos-base, `QuantumState`, `ExcModel`,
  contagens de candidatos, `IoTraceModel`) em vez de igualdade extensional
  de funções de ordem superior.
- **Lúdica limitada:** a eliminação de cortes e a ortogonalidade em
  `core.action.ludics_lazy` operam sobre rastros de observação de
  profundidade finita limitados por `depth_bound`. `DepthExceeded` /
  `DepthBoundReached` é sinalizado quando qualquer dos designs falha na
  porta de produtividade (`!lazy_design_is_productive(...)`); rastros
  produtivos que concordam até `depth_bound` retornam
  `Normalised { steps_taken: depth_bound }` (`Orthogonal`).

## Status {#status}

| Submódulo | Status | Suíte de conformidade |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads) (`candidates`, `exception`, `nondeterm`, `probability`, `pure`, `quantum` e `writer` passam sob o interpretador; `io` e `reader_state` permanecem não verificados) |

## Veja também {#see-also}

- [Verificação → actic-dual](../verification/actic-dual.md) — o teorema da dualidade AC/OC.
- [Verificação → gradual-verification](../verification/gradual-verification.md) — as estratégias de verificação `coherent_static`, `coherent_runtime` e `coherent`.
- [Verificação → coherence](../verification/coherence.md) — garantias de coerência operacional.
- [Ferramental → CLI](../tooling/cli.md#audit-subcommands) — as portas de auditoria `--epsilon`, `--round-trip` e `--coherent`.
- [Stdlib → math](./math.md) — o companheiro do lado OC cujos objetos as atuações visam.
- [Stdlib → theory interop](./theory-interop.md) — a ponte de ida e volta `oc_dc_bridge` e coordenadas MSFS.
