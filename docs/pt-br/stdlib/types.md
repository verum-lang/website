---
sidebar_position: 46
title: "core.types — primitivas avançadas do sistema de tipos"
description: "Kinds polimórficos, teoria de tipos quantitativa (QTT) e teoria de tipos em dois níveis (2LTT) — o vocabulário de nível de pesquisa sobre o qual se constroem a camada de verificação e as bibliotecas de tipos de ordem superior."
status: partial
status_detail: "core-tests/types/poly_kinds está completo sob o interpretador; core-tests/types/qtt e core-tests/types/two_level possuem cobertura parcial no interpretador sobre as superfícies de dados QTT e 2LTT; a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/pt-br/docs/stdlib/types"
---

# `core.types` — primitivas avançadas do sistema de tipos {#core-types-advanced-type-system-primitives}

Este módulo é a superfície voltada ao usuário do maquinário avançado do
sistema de tipos do compilador. Ele expõe três vocabulários ortogonais:

| Submódulo | Teoria | Citação principal |
|-----------|--------|-------------------|
| `core.types.poly_kinds` | Kinds polimórficos + unificação de kinds | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Teoria de tipos quantitativa (consciente de recursos) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Teoria de tipos em dois níveis (separação de fases) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` também reexporta os principais tipos e funções curados de
todos os três submódulos no nível superior (portanto
`mount core.types.{Kind, Quantity, Layer};` funciona diretamente), ao lado
de aliases primitivos curtos injetados pelo compilador (`U8`, `I32`,
`F64`, …).

A maior parte do código de aplicação nunca toca estes módulos — eles são
o vocabulário falado por extensões de verificação formal, bibliotecas
conscientes de recursos e autores de macros de avaliação em estágios.
Todos os demais permanecem uma camada acima em `core.base.*`, onde
`Maybe`, `Result`, `List`, `Iterator`, `Heap` e `Shared` já oferecem a
superfície ergonômica.

## Escolhendo um submódulo de teoria de tipos {#choosing-a-type-theory-submodule}

| Necessidade | Use | Superfície principal |
| --- | --- | --- |
| Inferência de protocolos de ordem superior e unificação de kinds (`*`, `* → *`, `Constraint`) | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| Multiplicidade de recursos em tempo de compilação, vazamentos lineares e verificações de aliasing | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| Separação de fases entre tipos fibrantes cúbicos/HoTT e estágios estritos UIP / `@meta` | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| Estruturas de dados e posse de uso diário em aplicações | [`core.base`](/pt-br/docs/stdlib/base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| Certificados de prova verificados pelo núcleo e construções de HoTT cúbica | [`core.proof`](/pt-br/docs/stdlib/proof), [`core.math`](/pt-br/docs/stdlib/math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## Início rápido {#quick-start}

Verifique regras de multiplicidade de recursos diretamente usando `core.types.qtt`:

```verum
mount core.types.qtt.{
    Quantity, allows, add_quantity, usage_empty, record_use, usage_of, check_binding,
};

fn main() {
    assert(allows(Quantity.One, 1));
    assert(!allows(Quantity.One, 2));
    assert(allows(add_quantity(Quantity.One, Quantity.One), 2));

    let mut usage = usage_empty();
    record_use(&mut usage, "token");
    assert_eq(usage_of(&usage, "token"), 1);
    assert(check_binding("token", Quantity.One, 1) is Maybe.None);
    assert(check_binding("token", Quantity.One, 2) is Maybe.Some(_));
}
```

## Relação com o compilador {#relationship-to-the-compiler}

Cada submódulo em `core.types.*` é o **espelho em nível de código-fonte**
do módulo correspondente do compilador em `verum_types`, mantido paralelo
em API para que ferramentas em espaço de usuário (bibliotecas de macros,
DSLs tipadas, andaimes de prova) possam raciocinar com exatamente as
mesmas álgebras que o compilador impõe:

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unificador)  │─────▶│  ::poly_kinds            │
│                          │      │  (inferência de kinds    │
│                          │      │   durante checagem tipos)│
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, regras fluxo)│      │  (separação de estágios) │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — kinds polimórficos {#core-types-polykinds-polymorphic-kinds}

Hindley-Milner em nível de kind: variáveis de kind, três construtores de
kind (`Type`, `Constraint`, `→`) e unificação de kinds de primeira ordem de
Robinson com occurs-check. Espelha `verum_types::poly_kinds`, que infere
kinds para tipos genéricos declarados pelo usuário, protocolos e
parâmetros de ordem superior.

### Superfície {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // o kind de restrição de protocolo
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ, quantificável

public type KindError is
    | Mismatch        { public lhs: Kind, public rhs: Kind }
    | OccursCheck     { public var: Text, public in_kind: Kind }
    | OverApplication { public kind: Kind, public arg: Kind };

public type KindSubst is { public entries: Map<Text, Kind> };

public type KindApplication is {
    public result: Kind,
    public bindings: KindSubst,
};

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;

public fn subst_empty() -> KindSubst;
public fn subst_single(name: Text, kind: Kind) -> KindSubst;
public fn subst_lookup(s: &KindSubst, var_name: Text) -> Maybe<Kind>;
public fn subst_size(s: &KindSubst) -> Int;
```

`Kind` implementa `Clone`, `PartialEq`, `Eq`, `Display` e `Debug`.
`KindError` implementa `PartialEq`, `Eq`, `Display` e `Debug`.

### Unificação {#unification}

O unificador completo de primeira ordem no estilo de Robinson é
fornecido neste módulo, retornando `Result<KindSubst, KindError>` —
`Result.Ok(subst)` trazendo a substituição mais geral que torna `a ≡ b`,
ou um `KindError` estruturado (`Mismatch` ou `OccursCheck`):

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

O occurs-check descarta ciclos como `α ~ * → α` que, de outra forma, se
expandiriam em um kind infinito. `kind_apply` percorre um kind
substituindo cada `KVar` presente em `s` (idempotente uma vez que a
substituição esteja em forma normal), e `kind_compose(s1, s2)` calcula
`s2 ∘ s1` (aplica `s1`, depois `s2`).

```verum
mount core.types.poly_kinds.{
    k_type, k_arrow, k_var, kind_unify, subst_lookup,
};

// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *
let lhs = k_arrow(k_var("α"), k_type());
let rhs = k_arrow(k_type(), k_var("β"));
match kind_unify(lhs, rhs) {
    Result.Ok(subst) => {
        let alpha = subst_lookup(&subst, "α");
        let beta = subst_lookup(&subst, "β");
        assert(alpha.is_some() && beta.is_some());
    },
    Result.Err(err) => panic(f"{err}"),
}
```

### Auxiliares de conveniência {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — toda folha é `KType` / `KConstraint`; não há nenhum
  `KVar` em lugar algum. Forma de produção após a conclusão da inferência.
- `kind_arity` — contagem dos níveis `KArrow` na espinha direita.
  `Type` tem aridade 0; `Type → Type → Type` tem aridade 2.
- `apply_args` — unifica em cadeia uma lista de kinds de argumento ao
  longo da espinha de setas, retornando
  `Result.Ok(KindApplication { result, bindings })` ou
  `Result.Err(KindError.OverApplication { .. })` / um erro de unificação.
- `free_vars` — coleta o `Set<Text>` deduplicado de cada nome `KVar`
  livre em `k`.

### Consumidores típicos {#typical-consumers}

- **Protocolos de ordem superior**: `type Functor is protocol { type F<_>; … };`
  — o parâmetro de tipo `F<_>` é inferido no kind `* → *`.
- **Hierarquias de protocolos** sobre construtores de tipos: por exemplo,
  `Monad<M<_>>` estendendo `Applicative<M<_>>` exige ambos `M` no kind
  `* → *`.
- **Contêineres heterogêneos**: `HList` / `HMap` codificam sua lista de
  kinds de elementos no nível de kind e unificam os kinds por elemento
  contra `* → *` quando o contêiner mapeia sobre seus elementos.

## `core.types.qtt` — teoria de tipos quantitativa {#core-types-qtt-quantitative-type-theory}

Cada vinculação carrega uma *quantidade* — um elemento do semianel de
recursos `{0, 1, ω}` estendido com contagens afins limitadas
`AtMost { n }` (apagado / linear / irrestrito / no máximo `n`). O
sistema de tipos impõe essas contagens em tempo de compilação,
prevenindo *vazamentos de recursos* (vinculação linear usada zero vezes)
e *violações de aliasing* (vinculação linear usada duas vezes).

### Superfície {#surface-1}

```verum
public type Quantity is
    | Zero                            // apagado (apenas em tempo de compilação)
    | One                             // exatamente uma vez em tempo de execução
    | Many                            // reutilização irrestrita
    | AtMost { public n: Int{>= 0} }; // afim (no máximo n usos)

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Composição sequencial (soma de usos ao longo do encadeamento com `let`).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Composição multiplicativa (escalonamento sob ligadores λ).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Ordenação de subquantidade: Zero ≤ One ≤ AtMost(n) ≤ Many (para n >= 1).
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

A álgebra:

| Operação | Identidade | Absorvente | Nota |
|----------|------------|------------|------|
| `add_quantity` | `Zero` | `Many` | fluxo sequencial de `let` (satura em `QTT_SATURATION`) |
| `mul_quantity` | `One` | `Zero` / `Many` | escalonamento sob λ (`Many × Zero == Zero`) |
| `is_sub` | reflexiva, antissimétrica, transitiva | — | direciona a coerção de quantidade |

`normalize_quantity` colapsa `AtMost { n: 0 }` para `Zero` e
`AtMost { n: m }` para `m > QTT_SATURATION` para `Many`, mantendo
`AtMost { n: 1 }` distinto de `One` (já que `AtMost { n: 1 }` permite
zero usos e `One` exige exatamente um).

`add_quantity` é composição sequencial: quando uma vinculação flui por
duas etapas sequenciais, o uso observado é somado. `mul_quantity`
escalona sob um ligador: se um parâmetro é usado `outer` vezes em um
corpo e o valor vinculado carrega a quantidade `inner`, seu uso efetivo
por ponto de chamada é `outer × inner`. Ambas as operações saturam para
`Many` em `QTT_SATURATION` (`1 << 30`) para que o refinamento `Int{>= 0}`
em `AtMost.n` nunca sofra overflow.

### Rastreamento de uso {#usage-tracking}

```verum
public type UsageCount is { public runtime: Int{>= 0} };
public type TrackedBinding is { public name: Text, public declared: Quantity };
public type UsageMap is { public counts: Map<Text, Int> };

public fn usage_empty() -> UsageMap;
public fn record_use(usage: &mut UsageMap, name: Text);
public fn usage_of(usage: &UsageMap, name: Text) -> Int;
public fn merge_sequential(a: &UsageMap, b: &UsageMap) -> UsageMap;
public fn merge_branches_max(a: &UsageMap, b: &UsageMap) -> UsageMap;

public type QttViolation is
    | OverUse  { public binding: Text, public observed: Int, public declared: Quantity }
    | UnderUse { public binding: Text, public declared: Quantity }
    | ErasedUsedAtRuntime { public binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;

public fn check_usage(
    bindings: List<TrackedBinding>,
    usage: &UsageMap,
) -> List<QttViolation>;
```

`Quantity`, `UsageCount`, `TrackedBinding` e `QttViolation`
implementam `PartialEq`, `Eq`, `Clone`, `Display` e `Debug`
(`UsageCount` também implementa `Copy`). `UsageMap` omite
intencionalmente `Eq` e `Display` porque a iteração de entradas de mapa
não tem ordem canônica — inspecione as contagens por meio de `usage_of`.

- `merge_sequential` soma contagens de uso ponto a ponto ao longo de
  instruções sequenciais (`stmt1; stmt2`).
- `merge_branches_max` toma o máximo ponto a ponto entre ramos
  alternativos de fluxo de controle (`if`/`else`, braços de `match`).
- `check_binding` verifica uma vinculação contra uma contagem
  observada; `check_usage` verifica toda a `List<TrackedBinding>` de um
  escopo contra um `UsageMap`, retornando cada violação em ordem de
  declaração.

`check_binding` normaliza a quantidade declarada primeiro e depois
aplica:

| declarado | observado | veredicto |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — uma vinculação apagada chegou ao tempo de execução |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | qualquer | `None` |

`One` com `observed != 1` produz duas violações distintas: zero usos
gera `UnderUse`, e dois ou mais geram `OverUse` (transportando a
contagem observada).

### Consumidores típicos {#typical-consumers-1}

- **Handles de arquivo, sockets, canais** — vinculações lineares
  impedem uso após fechamento, fechamento duplo e vazamento sem
  fechamento.
- **Canais de disparo único** (`oneshot.Sender`) — a operação `send`
  consome o remetente com quantidade `One`.
- **Tokens de capacidade** — segredos, autorização com escopo de sessão,
  nonces criptográficos; a quantidade `Zero` torna tokens exclusivos de
  prova apagáveis após a verificação.

Consulte [`language/linearity`](/pt-br/docs/language/linearity) para a
sintaxe de superfície construída sobre QTT (os modificadores de tipo
`affine` e `linear`).


## `core.types.two_level` — separação de fases da 2LTT {#core-types-twolevel-2ltt-phase-separation}

Voevodsky e o grupo Annenkov–Capriotti–Kraus–Sattler estratificam os
universos em duas camadas:

- **Fibrant** — dá suporte à HoTT / teoria de tipos cúbica; UIP *não*
  vale; caminhos são objetos de primeira classe.
- **Strict** — satisfaz o princípio da unicidade de provas de
  identidade (UIP); a igualdade é decidível; sem computação de caminhos.

A superfície da biblioteca padrão espelha `verum_types::two_level` para
que ferramentas possam modelar camadas de universo e impor a regra de
coerção unidirecional.

### Superfície {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / cúbica — UIP falha
    | Strict;                         // UIP vale — igualdade decidível

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // contágio de estritude
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // dobra com identidade Fibrant

public type StratifiedUniverse is {
    public layer: Layer,
    public level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { public universe: StratifiedUniverse }
    | LevelMismatch { public from_level: Int, public to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

`Layer`, `StratifiedUniverse` e `LayerVerdict` implementam
`PartialEq`, `Eq`, `Clone`, `Display` e `Debug`. `Layer` também
implementa `Copy` e `Ord` (`Layer.Fibrant < Layer.Strict`, correspondendo
a `layer_flows_to`).

### Os dois invariantes {#the-two-invariants}

1. **Fluxo de camadas** — `Fibrant ≼ Strict`. Um universo fibrante faz
   coerção *para* um universo estrito no mesmo nível, mas não no sentido
   inverso. `universe_coerces_to` impõe isso com uma exigência de nível
   igual (não há mudança de nível através da fronteira de camada).
2. **Contágio de estritude** — se qualquer componente de uma soma /
   produto / Σ carregar a camada `Strict`, o todo carrega `Strict`.
   `layer_mix` é comutativa e calcula o supremo (*join*) no reticulado
   `Strict > Fibrant`; `layer_mix_all` dobra uma lista de camadas com
   identidade `Layer.Fibrant`.

### Barreira de solidez {#soundness-gate}

`check_layer_flow(actual, expected)` retorna `LayerVerdict.LayerOk`
apenas quando o universo real pode aparecer legalmente onde `expected` é
exigido. Os dois modos de falha emergem separadamente para que os
diagnósticos distingam "nível de universo errado" (`LevelMismatch`) de
"tentativa de usar um tipo estrito onde um tipo fibrante era exigido"
(`StrictInFibrant`).

### Consumidores típicos {#typical-consumers-2}

- **Tipos de refinamento** — predicados de refinamento são avaliados na
  camada `Strict` (a aritmética de índices termina e respeita UIP).
  Valores fibrantes podem sofrer coerção para contextos `Strict` no mesmo
  nível via `universe_coerces_to`, enquanto `check_layer_flow` impede
  que igualdades exclusivas de `Strict` vazem de volta para computações
  de caminhos fibrantes.
- **Biblioteca padrão de HoTT cúbica** (`core.math.hott`,
  `core.math.cubical`) — tipos de caminho, `transport`, `hcomp` e `Glue`
  vivem em `Fibrant`; misturar um tipo `Strict` em uma definição
  fibrante é capturado como `StrictInFibrant`.
- **Fases de metaprogramação** — reduções `@meta` em estágios operam em
  `Strict` (igualdade decidível em tempo de compilação), separadas de
  forma limpa de código fibrante em tempo de execução ou polimórfico em
  caminhos.

## Como estes três interagem {#how-these-three-interact}

Os três vocabulários são deliberadamente ortogonais:

| | Kind | Quantidade | Camada |
|-|------|------------|--------|
| O que parametriza | Construtores de tipos | Vinculações | Universos |
| Exemplos | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| Verificado em | Inferência de kinds | Percurso de uso | Verificação de fluxo de universo |

Uma vinculação pode carregar simultaneamente todas as três anotações.
Por exemplo, um handle de arquivo linear usado em uma função com tipo de
refinamento dentro de um universo fibrante tem:

- Kind `*` (o tipo é um tipo comum em nível de valor).
- Quantidade `One` (o handle é usado exatamente uma vez — escreve e
  depois fecha).
- Camada `Fibrant` (o universo da função envolvente participa da
  estrutura homotópica do módulo).

As três verificações são independentes e comutam — o compilador executa
primeiro a inferência de kinds (ela determina se os tipos são bem
formados), depois a análise de uso QTT e, por fim, o fluxo de camadas. Um
erro em qualquer fase é relatado como um diagnóstico separado.

## Quando recorrer a estes módulos {#when-to-reach-here}

Quase nunca a partir de código de aplicação. Bibliotecas que precisem de:

- **Despacho de protocolo de ordem superior sobre kinds diferentes de
  `Type`** — por exemplo, um `Traversable` genérico abstraído sobre o
  kind do contêiner.
- **Rastreamento de recursos lineares além de tipos `affine`** — por
  exemplo, um protocolo com tipos de sessão em que exatamente uma
  mensagem por estado deve ser enviada.
- **Computação em estágios** na qual valores em tempo de compilação
  possuem camadas de universo distintas de tipos fibrantes — por exemplo,
  uma regex compilada cuja representação em tempo de compilação vive em
  `Strict` e cuja interface em tempo de execução é separada pelo fluxo
  de camadas.

…importam estes módulos. Todos os demais permanecem uma camada acima em
`core.base.*`.

## Veja também {#see-also}

- [`language/dependent-types`](/pt-br/docs/language/dependent-types) —
  como tipos Σ, Π e de caminho se compõem com essas primitivas.
- [`language/linearity`](/pt-br/docs/language/linearity) — a sintaxe de
  superfície que consome `core.types.qtt`.
- [`verification/cubical-hott`](/pt-br/docs/verification/cubical-hott) —
  a DSL de provas da camada fibrante.
- [`language/meta/overview`](/pt-br/docs/language/meta/overview) —
  metaprogramação em estágios / em dois níveis.
