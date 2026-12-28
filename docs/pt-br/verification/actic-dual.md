---
sidebar_position: 19
title: Biblioteca Padrão Dual OC / DC (Actic)
description: "Documentação do Verum: Biblioteca Padrão Dual OC / DC (Actic)."
locale: "pt-br"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/pt-br/docs/verification/actic-dual"
---

# Centrado em Objetos vs. Centrado em Dependências — a Biblioteca Padrão Dual {#object-centric-vs-dependency-centric-the-dual-stdlib}

> De acordo com Diakrisis 108.T (dualidade de Morita AC/OC), toda articulação
> α possui uma efetuação canônica ε(α). O Verum entrega o dual como uma
> camada de primeira classe na biblioteca padrão: `core.math.*` (OC, articulações) e
> `core.action.*` (DC, efetuações). A adjunção α ⊣ ε é
> realizada pelo par `epsilon` / `alpha_of`, com a identidade de unidade
> imposta pelo núcleo e a identidade de counidade
> testemunhada módulo canonização de calibre.

---

## 1. A dualidade, em resumo {#1-the-duality-briefly}

Uma **teoria matemática** pode ser apresentada de duas maneiras
complementares:

- **Centrada em objetos (OC)** — o que *existe*: os objetos, morfismos,
  axiomas e o universo de discurso.
- **Centrada em dependências (DC)** — o que *é feito*: as práticas,
  os passos que um agente executa e o registro operacional de uma derivação.

Assistentes de prova clássicos (Coq, Lean, Agda, F\*, …) entregam o lado
OC: teoremas, tipos, táticas. O lado DC — o rastreamento de qual
ε-primitiva (math, compute, observe, prove, decide, translate,
construct) foi ativada para qual articulação — é deixado a cargo do
usuário / IDE / ferramental. Diakrisis 108.T (o teorema da dualidade de Morita
AC/OC) mostra que os dois lados são categoricamente equivalentes:
toda articulação autoinduz uma efetuação canônica, e toda
efetuação carrega uma articulação única.

O Verum é o primeiro assistente de prova a entregar **ambas** as metades da
dualidade como biblioteca padrão. O lado DC viabiliza:

- Auditoria de coordenadas ε por função (`verum audit --epsilon`).
- Projeção da coordenada MSFS `(Framework, ν, τ)` por teorema.
- Raciocínio composicional sobre *qual* ε-primitiva foi ativada
  em qual passo de uma cadeia — uma granularidade indisponível em
  sistemas puramente OC.

---

## 2. As oito ε-primitivas {#2-the-eight-ε-primitives}

`core.action.primitives` entrega sete atos primitivos canônicos de
Diakrisis além da extensão de catálogo `ε_classify` para classificação
ontológica e verificações de subsunção. Todas as oito são folhas do
dual Actic:

| Primitiva | Nome de superfície | Intenção em Diakrisis |
|---|---|---|
| `EpsilonMath` | `ε_math` | Raciocínio matemático puro (intuicionista, proposições como tipos). |
| `EpsilonCompute` | `ε_compute` | Avaliação total de função computável. |
| `EpsilonObserve` | `ε_observe` | Observação somente leitura de um estado externo. |
| `EpsilonProve` | `ε_prove` | Produção de uma testemunha de prova via tática / reverificação do núcleo. |
| `EpsilonDecide` | `ε_decide` | Ramificação sobre um predicado decidível. |
| `EpsilonTranslate` | `ε_translate` | Tradução de articulação entre arcabouços (extensão de Kan). |
| `EpsilonConstruct` | `ε_construct` | Prova construtiva de existência produzindo uma testemunha. |
| `EpsilonClassify` | `ε_classify` | Classificação ontológica / subsunção / verificação de instância (a extensão da superfície de verificação). |

Predicados classificadores (`is_observational`, `is_constructive`,
`is_proof_producing`, `is_decision_point`, `is_translation`,
`is_classification`) elevam cada primitiva a um `Bool` para que o código
de usuário possa fazer casamento de padrões no *tipo* de ε sem enumerar todos os oito casos.

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. O tipo Articulation {#3-the-articulation-type}

`core.action.articulation` entrega a projeção sintática de uma
Articulação — um tipo registro plano que carrega o nome do arcabouço,
a citação e a linhagem:

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

O elemento neutro `raw_actic_articulation()` é usado por
efetuações elevadas diretamente de uma ε-primitiva nua — ele captura
«isto é Diakrisis Actic §1 (primitiva canônica), nenhuma fundação específica
escolhida ainda». `primitive_articulation(p)` produz a
articulação Actic por primitiva; `articulation_eq(a, b)` é a
igualdade estrutural.

Esta é uma projeção *sintática* da noção 2-categórica de Diakrisis:
uma Articulação verdadeira é um objeto de `⟨⟨·⟩⟩` (o
2-stack classificante `𝔐` de fundações Rich, MSFS). O registro plano
é suficiente para a aritmética no nível da biblioteca padrão; a estrutura
2-categórica completa reside em [`core.theory_interop`](msfs-coord.md).

---

## 4. Efetuações {#4-enactments}

`core.action.enactments` entrega o tipo `Enactment` — uma sequência de
ε-primitivas mais um posto de ativação da modalidade A, anexada à
Articulação que ela efetua:

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 Construtores e operações elementares {#4-1-constructors-and-elementary-operations}

| Operação | Alias canônico de Diakrisis | Semântica |
|---|---|---|
| `primitive_enact(p)` | — | Eleva uma ε-primitiva para um `Enactment` com `articulation = primitive_articulation(p)`. |
| `identity_enact()` | — | Efetuação vazia; posto de ativação 0; `articulation = raw_actic_articulation()`. |
| `compose(a, b)` | `enact_then(a, b)` | Composição sequencial `a then b`. As listas de passos são concatenadas; posto de ativação = máx; articulação absorve (`raw` absorve em não-`raw`; incompatibilidade entre não-`raw` recai em `raw` para sinalizar conflito de calibre). |
| `enact_par(a, b)` | — | Composição paralela `a ‖ b`. Na camada da biblioteca padrão é observacionalmente idêntica a `compose`; mantida como superfície pública separada para que paralelismo futuro estilo CCS possa especializar sem quebrar pontos de chamada. |
| `activation(e)` | `activate(e)` | Modalidade A aplicada uma vez; incrementa `activation_rank` em 1. |
| `activation_iterate(e, n)` | `activate_n(e, n)` | Iteração limitada da modalidade A por um `n` finito. |
| `is_autopoietic(e)` | — | Predicado: `activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`. |
| `autopoiesis(e)` | — | Operação de fechamento: `canonicalise(e)` se autopoiético, caso contrário `e` inalterado. |

Tanto os nomes canônicos de Diakrisis (`enact_then`, `enact_par`,
`activate`, `activate_n`, `autopoiesis`) quanto os nomes históricos do Verum
(`compose`, `activation`, `activation_iterate`, `is_autopoietic`)
são públicos e estáveis; o código de usuário pode escolher qualquer um.

### 4.2 A adjunção α ⊣ ε {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

A adjunção `α ⊣ ε` é realizada no nível dos *dados centrais*:

- A **identidade de unidade** `η_α : α ≡ alpha_of(epsilon(α))` é **definicional**
  — o núcleo emite uma igualdade após a canonização. A regra de tipagem
  `K-Adj-Unit` confere esse status:

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- A **identidade de counidade** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)`
  é uma **2-célula frouxa própria** para um `e` genérico — `epsilon(alpha_of(e))`
  é a autoefetuação sintática da articulação de `e`, que não possui
  passos; um `e` genérico possui passos próprios. Os dois são
  *equivalentes módulo calibre* sse `e` for equivalente módulo calibre ao seu eu
  sintático (decidido por `gauge_equivalent`). Quando concordam:

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T enuncia a dualidade como uma equivalência (∞, ∞)-categórica
estrita; a realização na biblioteca padrão do Verum é fiel na direção
da unidade (igualdade estrita) e frouxa na direção da counidade (equivalência
de calibre). A counidade frouxa é exatamente o que uma camada de dados de
biblioteca padrão consegue testemunhar sem sair dos tipos de primeira ordem — fortalecê-la para a
forma estrita exigiria maquinário de 2-funtor em nível de núcleo, do qual
esta camada se mantém deliberadamente fora.

### 4.3 Canonização de calibre {#4-3-gauge-canonicalisation}

`core.action.gauge` entrega a canonização que decide quais
efetuações são «a mesma módulo calibre»:

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise` colapsa sequências adjacentes de observação (idempotência de
`ε_observe ∘ ε_observe = ε_observe`), preserva `activation_rank` quando
`steps` não é vazio (redefinindo `activation_rank = 0` quando `steps` está
vazio) e preserva a articulação. `gauge_equivalent` decide a
equivalência reduzindo ambos os lados à forma canônica.

### 4.4 Auditoria ε {#4-4-ε-audit}

`core.action.verify` entrega a auditoria ε operacional:

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon` verifica se a coordenada ε *declarada*
(aquela que o usuário marcou com `@enact(epsilon = "ε_prove")`) é
consistente com a efetuação *observada* (a cadeia real de
primitivas executada). Por exemplo, declarar `ε_prove` mas nunca
produzir uma testemunha de prova resulta em `TooStrong`; declarar
`ε_observe` enquanto se executa uma primitiva construtiva resulta em
`TooWeak`. A auditoria está integrada à CLI por meio de `verum audit --epsilon`.

---

## 5. A anotação `@enact` {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon: "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

Três formas superficiais equivalentes:

| Forma | Rebaixamento |
|---|---|
| `@enact(epsilon: "...")` | argumento nomeado com dois-pontos ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon: "...")` | argumento nomeado com igual ⇒ mesma forma `Binary Assign` |
| `@enact("...")` | posicional ⇒ literal de texto simples |

O analisador sintático `EnactAttr::from_attribute` aceita todas as três.
A canonização aceita tanto os oito nomes de primitiva (mapeando alternativas ASCII
como `epsilon_prove` e `epsilon_decide` para `ε_prove`,
`ε_decide`, …) quanto coordenadas ordinais na forma normal de Cantor (`"0"`,
`"ω"`, `"ω+k"`, `"ω·n+k"`, `"ω²"`, `"Ω"`, além de grafias em ASCII como
`"omega"` e `"omega^2"`).

`verum audit --epsilon` (opcionalmente com `--format json`) percorre o
projeto enraizado em `verum.toml` e imprime a distribuição de ε: quantas
declarações residem em cada compartimento ε. Marcadores malformados (primitiva
ou ordinal desconhecido, argumento ausente) são sinalizados com a lista canônica de
primitivas para sugestão de correção.

---

## 6. Verificação cruzada com a especificação de Diakrisis {#6-cross-checking-against-the-diakrisis-specification}

A especificação de Diakrisis para a camada DC está estruturada em seis
capítulos: primitiva dual básica (Cap. 02), as sete operações canônicas
(Cap. 03–05), os teoremas do lado Actic (Cap. 06), o
argumento de corretude (Cap. 07–08) e um mapeamento para a biblioteca padrão do Verum (Cap. 09).
A implementação do Verum corresponde ao mapeamento do Cap. 09 literalmente para as
sete primitivas e os nomes canônicos de operação; ela diverge em
três pontos:

| Aspecto | Esboço em Diakrisis | Implementação no Verum |
|---|---|---|
| `activate_n(e, n: Ordinal)` | `n` é um `Ordinal` transfinito | `n` é um `Int` finito |
| Semântica de `enact_par` | «composição paralela verdadeira» (estilo CCS) | observacionalmente idêntica a `compose` (sequencial) — mesmo rastro observável, sem camada de escalonamento CCS |
| Identidade de counidade de α ⊣ ε | equivalência (∞, ∞)-categórica estrita conforme 108.T | 2-célula frouxa módulo canonização de calibre |

Essas divergências são uma estratificação deliberada: a camada da biblioteca padrão
entrega tanto da dualidade quanto pode ser testemunhado em tipos de primeira ordem
e aritmética finita, e a camada do núcleo carrega o
maquinário para as formas estritas / transfinitas.

---

## 7. Exemplo prático — a efetuação `prove_yoneda` {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // Constrói uma efetuação produtora de prova sobre a articulação Lurie HTT.
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // observa o diagrama
        compose(
            primitive_enact(EpsilonMath),   // passo de raciocínio matemático
            primitive_enact(EpsilonProve),  // produz a testemunha
        ),
    );

    // alpha_of retorna "actic.raw" porque a cadeia foi construída a partir de
    // primitivas brutas — para anexar a articulação Lurie HTT, componha com
    // epsilon(alpha):
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // Unidade da adjunção: alpha_of faz ida e volta da articulação.
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // Auditoria ε: o ε_prove declarado deve corresponder à cadeia observada.
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

O exemplo ilustra as três camadas operacionais:

1. **Composição de primitivas** — encadeamento sequencial `then` das
   ε-primitivas.
2. **Anexação de articulação** — `compose(epsilon(α), e)` eleva uma
   cadeia bruta para uma cadeia anexada a uma fundação Rich específica.
3. **Auditoria** — `verify_epsilon` decide se a intenção declarada
   (`ε_prove`) é consistente com a cadeia observada.

---

## 8. Onde procurar na biblioteca padrão {#8-where-to-look-in-the-standard-library}

| Superfície | Origem |
|---------|--------|
| Esqueleto de `core.action.*` — tipos, construtores, travessia | `core/action/` |
| Articulação + par α ⊣ ε (`epsilon`, `alpha_of`) | `core/action/articulation.vr`, `core/action/enactments.vr` |
| Atributo `@enact` e `verum audit --epsilon` | módulo `audit` |
| `core.theory_interop` Yoneda / Kan / descida — veja também [Coordenada MSFS](msfs-coord.md) | `core/theory_interop/` |
| Aliases canônicos de Diakrisis (`enact_then`, `enact_par`, `activate`, `activate_n`, `autopoiesis`) | `core/action/enactments.vr` |

---

## 9. Leitura complementar {#9-further-reading}

- [Coerência operacional](coherence.md) — `core/verify/coherence.vr`:
  o protocolo portador `CoherenceCert` que operacionaliza a dualidade AC/OC
  na camada da estratégia `@verify(coherent)`. Fornece a
  testemunha bidirecional α-cert ⟺ ε-cert consumida por
  `verum audit --coherent`.
- [Auditorias de consistência de coordenadas + solidez de arcabouço](coord-consistency-audit.md)
  — percursos de auditoria que fazem verificação cruzada de citações de Articulação em
  tempo de auditoria do corpus.
- [Coordenada MSFS](msfs-coord.md) — `core.theory_interop` e a
  projeção em reticulado `(Framework, ν, τ)` que consome Articulações.
- [Higiene de Articulação](articulation-hygiene.md) — a verificação de higiene
  de superfície que faz par com a biblioteca padrão OC/DC no nível de tipos.
- [Axiomas de arcabouço](framework-axioms.md) — como axiomas `@framework(name,
  citation)` instalam Articulações no núcleo.

## Superfície de implementação — módulos do núcleo {#implementation-surface-kernel-modules}

O sistema bidirecional α/ε reside em três módulos do núcleo
(veja [mapa de módulos do núcleo](./kernel-module-map.md) para o layout completo
de confiança):

| Módulo | Papel |
|--------|------|
| `verum_kernel::eps_mu` | Maquinário de coerência estilo ε-μ; entrega os predicados `check_eps_mu_coherence` (estritamente fail-closed), `check_eps_mu_coherence_with_witness` e `check_eps_mu_coherence_v3_final` (com registro de auditoria) que as estratégias `@verify(coherent_*)` invocam. |
| `verum_kernel::diakrisis_bridge` | Fronteira confiável para a canonização universal de K-Round-Trip. Cada admissão `BridgeId` nomeia um resultado específico de pré-impressão de Diakrisis (parágrafo + número do teorema) — por exemplo, `BridgeId::ConfluenceOfModalRewrite` cita o Teorema 16.10 de Diakrisis. Quando a pré-impressão se resolve e o resultado chega como um algoritmo estrutural, a admissão correspondente é removida e os pontos de chamada são reverificados contra o lema agora derivável. |
| `verum_kernel::adjoint_functor` | Pares adjuntos L ⊣ R — a infraestrutura categórica que o par α ⊣ ε instancia. |

O portão `verum audit --bridge-admits` enumera todas as admissões
`BridgeId` ativas (`verum_kernel::round_trip::enumerate_bridge_admits`),
expondo o manifesto de IOU por lançamento para que os usuários possam
acompanhar quais resultados da pré-impressão de Diakrisis ainda estão
admitidos vs. descarregados. Separadamente,
`verum audit --bridge-discharge` percorre pontos de chamada
`apply kernel_*_strict(args)` e reproduz chamadas com argumentos literais
por meio de `verum_kernel::dispatch_intrinsic`. Veja
[Protocolo de auditoria](../architecture-types/audit-protocol.md).

- Diakrisis Cap. 12-actic — a especificação de origem que esta camada
  implementa. Capítulos-chave: Cap. 02 (a primitiva AC e a lista de
  ε-primitivas), Cap. 04 (o teorema da dualidade 108.T), Cap. 09
  (a prescrição de mapeamento para a biblioteca padrão do Verum que este módulo segue
  literalmente).
