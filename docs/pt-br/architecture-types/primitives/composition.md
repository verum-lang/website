---
sidebar_position: 4
title: "Composition — álgebra de composição de cogs"
description: "A primitiva Composition: como cogs são compostos, as leis de conservação e a disciplina de composes_with."
slug: "/pt-br/docs/architecture-types/primitives/composition"
locale: "pt-br"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Composition — álgebra de composição de cogs {#composition-cog-composition-algebra}

Uma **composição** em ATS-V é a relação tipada entre dois cogs na qual um
compõe com (monta / cita) o outro. Na superfície declarativa de
`ModuleShape`, `Composition` aparece como um único campo de lista:

```verum
composes_with: List<Text>,    // nomes de cogs pares com os quais este cog compõe
```

Por trás desse campo reside uma **álgebra de composição** tipada
`A ⊗ B`, implementada em `verum_kernel::arch_composition` e espelhada em
`core.architecture.composition`: quais cogs podem compor legalmente, como
capacidades e metadados se combinam através da fronteira e quais
invariantes o grafo resultante deve satisfazer.

## 1. O campo composes_with {#1-the-composeswith-field}

Todo cog declara os cogs pares com os quais compõe por meio de
`@arch_module(composes_with: [...])`:

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Dois regimes governam `composes_with`:

- **`composes_with: ["a", "b", "c"]`** — lista explícita de pares. A fase
  ATS-V e os verificadores entre cogs resolvem `"a"`, `"b"` e `"c"` no
  registro de shapes da sessão para verificar compatibilidade direta e
  transitiva de fundações (`AP-005` / `AP-019`), ordenação de ciclo de vida
  (`AP-009` / `AP-024`), compatibilidade de níveis (`AP-004`) e citações
  retratadas (`AP-033`). A aciclicidade (`AP-003` /
  `CorpusInvariant.NoCircularDependencies`) reside em
  `verum_kernel::arch_anti_pattern` e `verum_kernel::arch_corpus`
  (ainda não conectada em `phase_ats_v` a partir de `composes_with`).
- **`composes_with: []` (ou omitido)** — nenhum par de composição de
  saída declarado (`shape_default_for_unannotated()` inicializa
  `composes_with` como `[]`). No nível de auditoria de corpus,
  `verum audit --arch-corpus` constrói seu `composes_graph` para `AP-003`
  a partir de arestas `mount` resolvidas em arquivos `.vr` (em vez de a
  partir de declarações `composes_with`, e sem invocar `verify_corpus`).

## 2. O grafo de composição {#2-the-composition-graph}

Em todo um projeto, as declarações `composes_with` conduzem as
verificações de pares enquanto `verum audit --arch-corpus` constrói o
grafo de ciclos `AP-003` a partir de arestas `mount` resolvidas em
arquivos `.vr`. Juntos, eles modelam o grafo direcionado de dependências:
uma aresta do cog `A` para o cog `B` registra que `A` depende de ou
compõe com `B`.

O grafo é o *esqueleto arquitetural* do projeto. Três propriedades são
fundamentais:

1. **Aciclicidade.** O grafo deve ser um DAG. Um cog que participa de um
   ciclo dispara
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003), e a
   verificação em nível de corpus
   [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies)
   captura ciclos de múltiplos saltos em todo o grafo.
2. **Disciplina de repasse de capacidades.** Na composição pareada
   `A ⊗ B`, toda capacidade em `B.requires` deve ser satisfeita por
   `A.exposes` (`B.requires ⊆ A.exposes`); qualquer capacidade ausente
   dispara [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
   Consulte [Primitiva Capability](./capability.md#3-capability-conservation-across-composition).
3. **Fechamento sob ordenação de ciclo de vida.** Se `A` cita `B` e o
   `Lifecycle` de `A` tem posto `R`, então o `Lifecycle` de `B` deve ter
   posto `≥ R` (direta: `AP-009`; transitiva: `AP-024`). Consulte
   [Primitiva Lifecycle](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Essas verificações formam a disciplina estrutural da *álgebra de
composição*.

## 3. Os quatro movimentos canônicos de composição {#3-the-four-canonical-composition-moves}

O [analisador de adjunções](../adjunctions.md) (`core.architecture.adjunction`,
espelhando `verum_kernel::arch_adjunction`) classifica refatorações
arquiteturais em quatro pares adjuntos canônicos `F ⊣ G` (além de
`CustomAdjunction(Text)`):

| Par adjunto (`CanonicalAdjunction`) | Avanço (`F`) / Retorno (`G`) | Reconhecedor de delta de shape |
|-------------------------------------|------------------------------|--------------------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | Grau de composição diminui / aumenta |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | Fundação e estrato permanecem estáveis ao especializar / generalizar |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | `composes_with` cresce / encolhe conforme um cog se divide ou se funde ao longo de uma costura |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` cresce / encolhe |

Cada movimento carrega um manifesto de cobertura de preservação/ganho
verificado por `analyze_refactoring` e documentado em
[adjunções](../adjunctions.md).

## 4. Fluxo de capacidades entre cogs {#4-cross-cog-capability-flow}

Quando `compose(A, B)` (`A ⊗ B`) avalia dois shapes em
`verum_kernel::arch_composition`, ele impõe o repasse de capacidades e
computa os campos do `ModuleShape` composto de forma determinística:

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (exige B.requires ⊆ A.exposes)
                        ▼
   Composto (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

Especificamente, `compose(A, B)` aplica as seguintes regras de mesclagem:

- **`exposes`**: união de `A.exposes` e `B.exposes`, menos as capacidades
  de `A.exposes` consumidas por `B.requires` (elas se tornam repasses
  internos e não são mais expostas externamente).
- **`requires`**: `A.requires` unido a quaisquer `B.requires` não
  satisfeitas por `A.exposes` (quando a regra 1 tem sucesso, toda
  `B.requires` é satisfeita por `A.exposes`, de modo que `requires` é
  igual a `A.requires`).
- **`preserves`**, **`consumes`**, **`composes_with`**: união do tipo
  conjunto de ambos os lados (as entradas mescladas de `preserves`
  permanecem declarações e por si sós não provam preservação
  comportamental).
- **`foundation`**: a fundação mais específica sob `directly_subsumed_by`
  (`Mltt ⊑ Cic`, `Hott ⊑ Cubical`).
- **`at_tier`**: interseção de níveis (`compose_tiers`); um nível
  concreto restringe um conjunto `MultiTier`, e dois conjuntos `MultiTier`
  se intersectam.
- **`stratum`**: ínfimo em `LFnd < LCls < LClsTop` (`LAbs` é rejeitado).
- **`lifecycle`**: o ciclo de vida de menor posto (`min(A.rank, B.rank)` —
  a composição só é tão madura quanto seu membro mais fraco).
- **`cve_closure`**: ínfimo através dos eixos (cada eixo só é fechado se
  ambos os lados o fecharem; `verifiable_strategy` assume a estratégia de
  menor posto).
- **`strict`**: E lógico (`A.strict && B.strict`).
- **`capability_fields`**: `CapabilityFieldPresence { requires: false,
  exposes: false }` porque a composição deriva valores em vez de redigir
  uma nova declaração.

Qualquer capacidade em `B.requires` ausente de `A.exposes` rejeita `A ⊗ B`
com [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
Nos níveis de corpo do cog e de múltiplos saltos,
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) e
[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
protegem contra uso não declarado no corpo e escalação de privilégios em
múltiplos saltos.

## 5. A lei da associatividade {#5-the-associativity-law}

A composição arquitetural pretende ser **associativa** para triplas
pareadamente compatíveis:

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

Parentetizar uma tripla compatível de formas diferentes deve concordar
nos campos de shape resultantes (`foundation`, `stratum`, `tier`, `strict`,
`lifecycle`). Isso importa especialmente quando macros ou pipelines de
compilação multi-cog montam composições mecanicamente.

Do lado Verum, `core.architecture.composition` declara a ponte de descarga
do núcleo `kernel_arch_composition_associative`; do lado do núcleo, testes
unitários e de propriedade sobre `verum_kernel::arch_composition`
exercitam diretamente a álgebra de metadados (testes de propriedade validam
o comportamento de metadados da álgebra em vez de provarem refinamento
comportamental das implementações compostas). Uma falha não é um código
`AP-NNN` separado no catálogo canônico de 46 padrões (`AP-001`..`AP-046`)
— ela falha diretamente na suíte de testes de composição do núcleo.

## 6. O elemento identidade {#6-the-identity-element}

O shape unitário trivial é `shape_default_for_unannotated()`
(`verum_kernel::arch::Shape::default_for_unannotated()`):

- `exposes: []`, `requires: []`, `preserves: []`, `consumes: []`,
  `composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`, `declarations: Maybe.None`

Compor dois shapes padrão tem sucesso trivialmente (`compose(u, u)`
retorna `CompositionResult.Composed(...)`), e compor um cog não anotado
com qualquer shape compatível ZFC/LFnd não adiciona novos requisitos nem
novas exposições de capacidade.

## 7. Composição de pacotes de cog vs composição na árvore de código-fonte {#7-cog-package-composition-vs-source-tree-composition}

O campo `composes_with` é baseado em *nome de cog*, não em caminho de
arquivo. As mesmas regras composicionais aplicam-se quer o cog composto
resida em:

- A mesma árvore de código-fonte (cog local).
- Uma dependência de workspace (cog irmão).
- Um pacote de cog obtido de um registro (cog remoto).

O verificador arquitetural percorre o grafo de nomes de cogs
independentemente do layout físico de arquivos, mantendo as declarações
de composição invariantes sob movimentações de arquivos ou repositórios.

## 8. A disciplina de composição transitiva {#8-the-transitive-composition-discipline}

Uma questão sutil: *se `A` compõe com `B` e `B` compõe com `C`, como `C`
afeta `A`?*

Dois mecanismos distintos aplicam-se:

- **Superfície de capacidades**: em `A ⊗ B`, capacidades de `A.exposes`
  consumidas por `B.requires` tornam-se repasses internos e saem da lista
  `exposes` composta; capacidades que `B` não reexpõe permanecem
  encapsuladas atrás da `Boundary` de `B` (`messages_in` / `messages_out`).
- **Disciplina transitiva de pares**: o percorredor transitivo de pares
  (`verum_kernel::arch_transitive::for_each_transitive_peer`, limitado à
  profundidade `32`) ainda percorre `A → B → C` ao longo das arestas
  `composes_with` para capturar regressões de ciclo de vida em múltiplos
  saltos ([`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024))
  e rebaixamentos de fundação em múltiplos saltos
  ([`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)).

O encapsulamento oculta capacidades internas de chamadores a montante, mas
nunca oculta fundações mais fracas ou ciclos de vida não provados do
percorredor transitivo de auditoria.

## 9. composes_with e Ciclo de Vida CVE {#9-composeswith-and-cve-lifecycle}

Declarar um par em `composes_with` atua como uma citação no sentido de
[CVE](../cve/overview.md). Seguem-se três consequências diretas e
transitivas:

1. **Ordenação de ciclo de vida** — o posto de `Lifecycle` de todo par
   direto `B` deve ser `≥` o posto de `A` (caso contrário
   `AP-009 LifecycleRegression`), e todo par alcançável transitivamente em
   profundidade `≥ 2` deve igualmente satisfazer `rank ≥ A.rank` (caso
   contrário `AP-024 TransitiveLifecycleRegression`). Citar um cog
   `Retracted` `[✗]` a partir de qualquer ciclo de vida ativo dispara
   `AP-033 RetractedCitationUse`.
2. **Compatibilidade de fundação** — a `Foundation` de `B` deve ser igual
   à de `A` ou diretamente subsumida com ela (caso contrário
   `AP-005 FoundationDrift` diretamente, ou `AP-019 FoundationDowngrade`
   transitivamente).
3. **Admissibilidade de estrato** — nenhum dos lados pode declarar
   `MsfsStratum.LAbs` (`AP-011 AbsoluteBoundaryAttempt`).

A álgebra de composição, portanto, *não* é um monoide livre — ela é
restringida pelas regras de admissibilidade por eixo.

## 10. O motor operacional — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

A discussão acima cobre a superfície *declarativa* — o campo
`composes_with`, as regras de admissibilidade e as leis de conservação.
ATS-V também expõe a superfície *operacional* como um cog do lado Verum,
`core.architecture.composition`, que espelha o módulo do lado do núcleo
`verum_kernel::arch_composition`.

A superfície operacional expõe:

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

O motor do núcleo `verum_kernel::arch_composition::compose` é invocado em
cadeias multimódulo por `verify_composition_chain` em
`verum_kernel::arch_phase` (espelhado por
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)).
Para cada passo `(A, B)` em uma cadeia, `compose(A, B)` avalia quatro
regras de metadados pareadas:

1. Fluxo de capacidades (`B.requires ⊆ A.exposes`, senão `AP-018 MissingHandoff`).
2. Compatibilidade de fundação (`directly_subsumed_by`, senão `AP-005 FoundationDrift`).
3. Compatibilidade de nível (`tier_compatible_with`, senão `AP-004 TierMixing`).
4. Admissibilidade de estrato (nenhum dos lados é `LAbs`, senão `AP-011 AbsoluteBoundaryAttempt`).

A aciclicidade (`AP-003 DependencyCycle` e
`CorpusInvariant.NoCircularDependencies`) é imposta nos níveis de grafo e
de corpus, onde o grafo `composes_with` completo está disponível. Em caso
de sucesso, `compose` retorna `CompositionResult.Composed(merged_shape)`;
em caso de falha, retorna `CompositionResult.Rejected(violations)`
carregando códigos estáveis do catálogo canônico de 46 padrões
(`AP-001`..`AP-046`).

`compose` verifica os metadados arquiteturais fornecidos; ele não
inspeciona corpos de implementação, não prova refinamento comportamental e
não estabelece correspondência de posse em tempo de execução.

## 11. Referências cruzadas {#11-cross-references}

- [Primitiva Capability](./capability.md) — o que flui através da
  composição.
- [Primitiva Lifecycle](./lifecycle.md) — a disciplina de postos que a
  composição deve respeitar.
- [Primitiva Foundation](./foundation.md) — o perfil metateórico que a
  composição deve respeitar.
- [Primitiva Stratum](./stratum.md) — o estrato de admissibilidade lógica
  que a composição deve respeitar.
- [Primitiva Boundary](./boundary.md) — a disciplina do tráfego de borda,
  onde ocorre o trânsito da composição.
- [Shape](./shape.md) — o portador agregado.
- [Corpus](./corpus.md) — invariantes entre cogs e o percorredor
  transitivo de pares.
- [Adjunções](../adjunctions.md) — os quatro pares adjuntos canônicos no
  grafo de refatoração.
- [Superfície de operacionalização](../operationalisation.md) — catálogo
  completo de auxiliares de dados puros e fixações de solidez.
- [Testes de fixação cruzada](../cross-side-pin.md) — disciplina de
  alinhamento.
- [Antipadrão AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Antipadrão AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Antipadrão AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Antipadrão AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
