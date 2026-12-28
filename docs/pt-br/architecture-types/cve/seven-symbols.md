---
sidebar_position: 4
title: "CVE — Sete símbolos canônicos"
description: "A taxonomia de sete glifos que classifica todo artefato Verum: [T] [D] [C] [P] [H] [I] [✗]."
slug: "/pt-br/docs/architecture-types/cve/seven-symbols"
locale: "pt-br"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "3ae3b2ad64344617"
---

# CVE — Sete símbolos canônicos {#cve-seven-canonical-symbols}

## Autoaplicação CVE do documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definição (os sete glifos são definidos aqui;
locais consumidores usam as definições). Pino cruzado:
`pin_lifecycle_variants_aligned` em
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

Todo artefato Verum carrega exatamente um de sete status CVE
canônicos, exposto como um glifo compacto. Os glifos são usados em
relatórios de auditoria, na primitiva ATS-V
[`Lifecycle`](../primitives/lifecycle.md) e em diagnósticos emitidos
pelo compilador, pelo linter e pelo LSP.

Os sete cobrem *toda* célula produtiva da
[tabela-verdade CVE](./seven-configurations.md). As configurações
não exibidas na tabela não foram omitidas — elas são transicionais
ou inalcançáveis na prática (uma afirmação "verificável, mas não
construtiva" não é estável).

## 1. Visão geral da taxonomia {#1-the-taxonomy-at-a-glance}

| Glifo | Nome da variante | C | V | E | Resumo em uma linha |
|---|---|---|---|---|---|
| `[T]` | Theorem | presente | presente | presente | Fechamento completo — provado, executável, a afirmação mais forte. |
| `[D]` | Definition | presente | trivial | presente | Fronteira definida por decreto; nada a provar. |
| `[C]` | Conditional | cond. | cond. | cond. | Provado sob hipóteses listadas. |
| `[P]` | Postulate | presente | externo | presente | Aceito via citação externa. |
| `[H]` | Hypothesis | parcial | ausente | ausente | Especulativo, com plano de maturação. |
| `[I]` | Interpretation | ausente | ausente | ausente | Apenas descritivo; status transicional. |
| `[✗]` | Retracted | n/a | n/a | n/a | Retirado; registro mantido como exemplo negativo. |

Um status legado separado — `Obsolete` (renderizado `"O"` por
`lifecycle_cve_glyph`) — é mantido para "descontinuado, agendado
para remoção". Ele é *menos* rigoroso do que `[✗]` Retratado: o
artefato ainda funciona, mas espera-se que seja substituído. Código
novo deve preferir `[✗]` para retiradas deliberadas.

### 1.1. Os três sentidos de E (executabilidade) {#three-senses-of-e}

O eixo CVE-E desambigua três sentidos operacionalmente distintos de
"executável" — consulte [three-axes §3.0](./three-axes.md#three-senses)
para a desambiguação canônica:

| Sentido | Significado | Canônico para E? |
|---|---|---|
| **Prontidão estrutural** | O artefato admite uma representação funcional implantável em um ambiente adequado | Sim — ESTE É o eixo E |
| **Execução corrente** | O artefato está atualmente em execução em produção | Mais forte — caracteriza maturidade L0, NÃO o eixo E |
| **Crônica post-factum** | Histórico acumulado de execuções passadas | Material para a crônica de antifragilidade da §15, NÃO o eixo E |

O enum `ExecutabilitySense` do lado Verum
(`core.architecture.types.ExecutabilitySense`) expõe todos os
três; o pino de solidez `executability_sense_canonical_unique`
(`core/architecture/types.vr`) garante que exatamente um deles
(`StructuralReadiness`) ancore CVE-E. Confundir os sentidos é uma
colisão de registro e produz defeitos silenciosos na crônica de
auditoria (a auditoria lê "executável", mas o artefato não é
implantável, ou vice-versa).

A taxonomia de sete símbolos trata E no **sentido de prontidão
estrutural**: um `[T]` Teorema exige que o artefato seja
implantável, não apenas "executando hoje" ou "executou ontem".

## 2. O poset de Lifecycle {#2-the-lifecycle-poset}

Os sete símbolos (mais os legados `Plan` e `Obsolete`) formam uma
ordem parcial sob `rank`. O antipadrão
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
usa essa ordem para rejeitar citações que vão de um artefato de
posto alto para um artefato citado de posto estritamente inferior.

```text
  rank 6  [T] Theorem ───────────────────────────────────────────┐
                                                                  │
  rank 5  [D] Definition ── [C] Conditional ── (pares)            │
                                                                  │
  rank 4  [P] Postulate                                           │
                                                                  │
  rank 3  Plan (legado ATS-V — comprometido, ainda não construído)│
                                                                  │
  rank 2  [H] Hypothesis                                          │
                                                                  │
  rank 1  [I] Interpretation                                      │
                                                                  │
  rank 0  [✗] Retracted ── [O] Obsolete ── (pares)                │
                                                                  │
   ↑ um artefato de posto alto PODE citar um de posto alto ───────┘
   ↓ um artefato de posto alto NÃO DEVE citar um de posto baixo
```

O poset não é uma ordem total — `[D]` e `[C]` são pares (posto 5),
e `[✗]` e `[O]` são pares (posto 0). O poset é preservado através
de importações, `mount`s e arestas `composes_with`. Um cog `[T]`
citando um cog `[H]` produz um diagnóstico `LifecycleRegression` em
tempo de compilação com o nome do cog citante, o nome do cog
citado e a diferença de posto.

## 3. Especificação glifo a glifo {#3-glyph-by-glyph-specification}

### 3.1 `[T]` Teorema — fechamento CVE completo {#3-1-t-theorem-full-cve-closure}

**Variante:** `Lifecycle.Theorem(since)`

**CVE:** C ∧ V ∧ E — todos os três eixos positivos.

**Construtor:** explícito, computável, de primeira classe.
**Verificação:** algorítmica, limitada, verificável pelo núcleo.
**Executável:** extrai para código executável sem fallback de
verificação em tempo de execução.

**Quando usar:** o artefato está totalmente provado, a prova é
reverificada pelo núcleo confiável e o comportamento em tempo de
execução corresponde à especificação. A afirmação mais forte que o
Verum pode fazer. Um cog `Theorem` *pode* ser citado por qualquer
outro ciclo de vida, pode ser extraído para qualquer alvo e é o
único ciclo de vida adequado para rotulagem "crítico para a
segurança" (*safety-critical*).

**Exemplo prático:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.crypto.aead.encrypt",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum test",
)
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Maybe.Some(plaintext))
{ … }
```

A decoração `@verify(certified)` descarrega a pós-condição com
motores de verificação validados de forma cruzada, exporta um
certificado de prova e o reverifica por meio do núcleo. A anotação
`Lifecycle.Theorem("v1.0")` (junto com seus campos obrigatórios de
fechamento CVE conforme AT-2 / `AP-010`) fixa esse fato na camada
arquitetural.

### 3.2 `[D]` Definição — fronteira por decreto {#3-2-d-definition-boundary-by-fiat}

**Variante:** `Lifecycle.Definition`

**CVE:** C ∧ trivial ∧ E — construtor presente, verificação trivial
(definições não têm conteúdo a verificar), executável no sentido
trivial (definições reduzem-se a si mesmas).

**Quando usar:** o artefato estabelece uma *fronteira* — uma
declaração de tipo, uma entrada na ontologia de capacidades, uma
constante fundacional. Não há teorema a provar; a definição *é* o
conteúdo.

**Exemplo prático:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl` define o que significa ser uma URL de banco de dados
nesta base de código. Não há teorema a provar sobre a definição em
si; o código subsequente que produzir um `DatabaseUrl` deve
satisfazer o refinamento, mas o status CVE da definição é `[D]`.

### 3.3 `[C]` Condicional — provado sob hipóteses {#3-3-c-conditional-proven-under-hypotheses}

**Variante:** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE:** C ∧ V ∧ E — *em relação às condições listadas*. Fora das
condições, o artefato é indefinido; dentro delas, lê-se como um
`[T]` Teorema.

**Quando usar:** a prova depende de suposições que o próprio
artefato não descarrega — tipicamente restrições de capacidade,
invariantes de ambiente ou afirmações externas de solidez. As
condições são listadas literalmente para que auditores subsequentes
possam verificá-las no ponto de chamada.

**Exemplo prático:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Result.Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

A corretude da função é condicional ao fato de `fs.realpath`
retornar um caminho canônico — uma propriedade que o sistema
operacional subjacente deve ao programa. Os auditores verificam as
condições externamente; o artefato em si é `[C]`.

### 3.4 `[P]` Postulado — aceito via citação {#3-4-p-postulate-accepted-via-citation}

**Variante:** `Lifecycle.Postulate(citation: Text)`

**CVE:** C ∧ externo ∧ E — construtor presente, verificação delegada
a uma base externa confiável, executável.

**Quando usar:** o artefato é aceito *sem* uma prova interna, com
base na força de uma citação externa: um artigo revisado por pares,
um corpus de provas publicado, um axioma de descarga do núcleo. A
citação é obrigatória e legível por máquina.

**Exemplo prático:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Universe-Ascent"
    ),
)
module my_app.universe.bridge;

@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
public axiom k_universe_ascent_admitted() -> Bool;
```

O cog declara que seu conteúdo repousa sobre a regra
`K-Universe-Ascent` do núcleo, que é aceita pela base confiável.
Observe que `@framework(...)` se associa a declarações `axiom` /
`theorem` / `lemma` / `corollary` dentro do módulo (não ao cabeçalho
`module` em si) para que `verum audit --framework-axioms` enumere cada
item citado.

### 3.5 `[H]` Hipótese — especulativo com um plano {#3-5-h-hypothesis-speculative-with-a-plan}

**Variante:** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE:** C-parcial ∧ V-ausente ∧ E-ausente — a formulação pode
estar presente, mas sem verificação nem forma executável.

**Quando usar:** o artefato é uma *aposta* que a equipe está fazendo
— formulado, graduado por confiança (`Low` / `Medium` / `High`),
mas ainda não provado nem implementado. Um artefato `[H]` é pareado com
um plano de maturação; no catálogo do núcleo, uma hipótese sem plano
dispara [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(No passo atual do parser/compilador, `@plan(...)` ainda não está
conectado a `DiagnosticContext.has_plan_attribute`, portanto `AP-034`
dispara atualmente em todo cog `Lifecycle.Hypothesis`; `parse_lifecycle`
também normaliza `Hypothesis(...)` para `ConfidenceLevel.Medium`,
`Conditional(...)` para uma lista vazia de condições e `Retracted(...)`
para `replacement: Maybe.None`.)

**Exemplo prático:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

O cog está em projeto ativo. Código de produção NÃO DEVE citá-lo:
citar `[H]` (posto 2) a partir de um `[T]` Teorema (posto 6) ou de
qualquer cog de posto superior dispara `AP-009 LifecycleRegression`
(e cadeias de múltiplos saltos disparam
`AP-024 TransitiveLifecycleRegression`).

### 3.6 `[I]` Interpretação — apenas descritivo {#3-6-i-interpretation-descriptive-only}

**Variante:** `Lifecycle.Interpretation(reason: Text)`

**CVE:** C-ausente ∧ V-ausente ∧ E-ausente — nenhum dos três eixos
está presente. O artefato existe *apenas* como prosa descritiva.

**Quando usar:** *transicional* — o artefato foi redigido, mas
ainda não foi rearticulado em nenhum dos status superiores. Corpora
maduros DEVEM conter zero entradas `[I]`.
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
sinaliza qualquer anotação `[I]` em um cog declarado em modo
`strict: true` ou dentro de um corpus maduro; o diagnóstico força o
autor a fazer o upgrade (`[H]` com plano, `[C]` com condições ou
superior) ou remover a anotação.

**Por que existe:** durante a exploração arquitetural inicial,
alguns artefatos são redigidos antes que qualquer parte do
maquinário C/V/E seja realizada. Nomear o status como `[I]` em vez
de "todo" força a equipe a amadurecê-lo explicitamente ou a
retratá-lo explicitamente — não há caminho silencioso de `[I]` para
"em produção".

### 3.7 `[✗]` Retratado — retirado {#37-retracted--withdrawn}

**Variante:** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE:** não aplicável — o artefato foi retirado.

**Quando usar:** um artefato declarado anteriormente foi refutado,
descontinuado ou substituído. O registro é preservado como um
*exemplo negativo* na crônica de auditoria, mas nenhum cog ativo
pode citar um `[✗]`.

Uma anotação `[✗]` DEVE carregar:

1. Um `reason` — por que foi retratado? (refutado, substituído,
   escopo removido etc.)
2. Um `replacement` opcional — o nome canônico do artefato que o
   substitui, se houver.

Citar um cog `[✗]` a partir de um ciclo de vida ativo produz um
erro em tempo de compilação
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

## 4. As variantes legadas `Plan` e `Obsolete` {#4-the-legacy-plan-and-obsolete-variants}

Existem duas outras variantes de `Lifecycle` para compatibilidade
retroativa:

- **`Plan(target_completion: Text)`** — a variante legada do ATS-V
  para "comprometido, mas ainda não implementado". Distinta de `[P]`
  Postulado; `lifecycle_cve_glyph` retorna o literal `"Plan"` (fora
  do alfabeto de sete símbolos). Código novo DEVE preferir `[H]`
  Hipótese (acompanhada de um plano de maturação; observe que
  `@plan(...)` ainda não está conectado a `has_plan_attribute`), ou
  `[D]` Definição com implementações de esboço.
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** — a
  variante legada para "descontinuado, agendado para remoção"
  (renderizada como `"O"` por `lifecycle_cve_glyph`; campo do núcleo
  `deprecation_reason`). Distinta de `[✗]` Retratado: o artefato
  ainda funciona, mas espera-se que seja substituído. Artefatos
  históricos mantêm a variante; novas descontinuações devem preferir
  `[✗]`.

Os sete glifos canônicos constituem a taxonomia *primária*; as
variantes legadas existem para migração.

## 5. Renderização de glifos nas superfícies {#5-glyph-rendering-across-surfaces}

| Superfície | Renderização de `[T]` Teorema |
|---|---|
| Código-fonte (Verum) | `Lifecycle.Theorem("v1.0")` |
| Mensagem diagnóstica | `[T]` |
| `verum_kernel::arch::Lifecycle::meta()` do núcleo | `tag = "theorem"`, `cve_glyph = "T"`, `rank = 6` |
| JSON do corpus de auditoria (`--arch-corpus`) | `"lifecycle_tag": "theorem"` |
| Hover do LSP (`verum_lsp/src/hover.rs`) | Ainda não renderizado (o hover do LSP atualmente mostra tipos/documentação de itens, não glifos de `@arch_module` / `Lifecycle`) |

`verum export` dá suporte apenas a `typed-ir` e `owl2-fs` e recusa
a exportação de teoremas para assistentes de prova externos (`coq`,
`lean`, `agda`, `dedukti`, `metamath`) com falha fechada e código de
saída `106` (apenas o catálogo abstrato de esquemas de regras do núcleo é
emitido separadamente por `verum audit --kernel-soundness`).

As renderizações são estáveis entre versões. Os tokens de glifo
canônicos são `"T"`, `"D"`, `"C"`, `"P"`, `"H"`, `"I"`, `"✗"`
(cruz de votação Unicode, U+2717), além de `"O"` para a variante
legada `Obsolete` e `"Plan"` para a variante legada `Plan`.

## 6. Acesso programático ao glifo CVE de um cog {#6-programmatic-access-to-a-cog-s-cve-glyph}

No **lado do núcleo Rust**, `verum_kernel::arch::Lifecycle` expõe
`.cve_glyph() -> &'static str`, `.tag() -> &'static str` e
`.rank() -> u8` (todas projeções finas sobre
`verum_kernel::arch::Lifecycle::meta()`).

No **lado da stdlib Verum**, `core.architecture.types` expõe as
funções de dados puros correspondentes `lifecycle_cve_glyph`,
`lifecycle_tag` e `lifecycle_rank` sobre `ModuleShape.lifecycle`:

```verum
mount core.architecture.types.{lifecycle_cve_glyph, lifecycle_tag};

let lifecycle = shape.lifecycle;
print(f"status: {lifecycle_cve_glyph(lifecycle)} ({lifecycle_tag(lifecycle)})");
// status: T (theorem)
```

Ferramentas e consumidores do lado Verum devem chamar esses
acessores canônicos em vez de rederivar glifos a partir dos nomes
das variantes. Para a declaração completa do tipo `Lifecycle` e a
lista de auxiliares, consulte
[`core.architecture.types.Lifecycle`](../primitives/lifecycle.md).

## 7. Referências cruzadas {#7-cross-references}

Marcadores de relação conforme a convenção introduzida em
[three-axes §5](./three-axes.md#5-cross-references):

- *arcabouço:* [Três eixos](./three-axes.md) — eixos C/V/E
  ortogonais cujas configurações produzem esses sete glifos.
- *arcabouço:* [Sete configurações](./seven-configurations.md) —
  semântica da tabela-verdade subjacente a cada glifo.
- *refinamento:* [Sete camadas](./seven-layers.md) — aplicação em
  camadas do arcabouço CVE entre objeto / prova / método /
  fundamento / forma / comunicação / arcabouço.
- *refinamento:* [Higiene de articulação](./articulation-hygiene.md)
  — proibições de registro em CVE-L6 sobre autoaplicação.
- *operacionalização:* [primitives/lifecycle](../primitives/lifecycle.md)
  — a primitiva ATS-V `Lifecycle` que carrega esses glifos.
- *operacionalização:* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
  e [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
  — antipadrões que consomem a ordenação do ciclo de vida.
