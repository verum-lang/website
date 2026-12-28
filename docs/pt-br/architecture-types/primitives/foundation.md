---
sidebar_position: 6
title: "Foundation — perfil metateórico"
description: "A primitiva Foundation: ZfcTwoInacc, Hott, Cubical, Cic, Mltt, Eff e CustomFoundation — cada cog declara o perfil fundacional sobre o qual repousa seu corpus de provas."
slug: "/pt-br/docs/architecture-types/primitives/foundation"
locale: "pt-br"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation — perfil metateórico {#foundation-meta-theoretic-profile}

Uma **fundação** no ATS-V é o perfil metateórico sobre o qual repousa o
corpus de provas de um cog. O mecanismo de verificação do Verum admite
múltiplas fundações, e nem todo par é automaticamente compatível — compor
dois cogs cujas fundações se contradizem sem uma ponte de funtor explícita
dispara [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

A primitiva Foundation responde *"sob qual universo matemático vive o
corpus de provas deste cog?"*. Citações entre fundações e perfis de
fundação são auditáveis via `verum audit --framework-axioms`,
`verum audit --foundation-profiles`, `verum audit --framework-conflicts` e
`verum audit --arch-corpus`.

## 1. A variante Foundation {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (name, framework_corpus)
```

Seis perfis canônicos mais uma válvula de escape personalizada (espelhada
no lado do núcleo como `verum_kernel::arch::Foundation::Custom { name,
framework_corpus }`):

| Fundação | Etiqueta (`foundation_tag`) | Leitura | Uso típico |
|------------|------------------------|---------|-------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Teoria de conjuntos de Zermelo-Fraenkel + 2 cardinais fortemente inacessíveis | O padrão. As regras do núcleo do Verum são corretas sob este perfil. |
| **`Hott`** | `"hott"` | Teoria de Tipos Homotópica (Fundações Univalentes) | Tipos indutivos superiores, equivalências-como-igualdade. |
| **`Cubical`** | `"cubical"` | Teoria de Tipos Cúbica | Interpretação computacional dos tipos de caminho de HoTT. |
| **`Cic`** | `"cic"` | Cálculo de Construções Indutivas | Teoria de tipos dependentes indutiva no estilo Coq/Rocq. |
| **`Mltt`** | `"mltt"` | Teoria de Tipos de Martin-Löf | O núcleo intuicionista da teoria de tipos dependentes. |
| **`Eff`** | `"eff"` | Topos Efetivo | Topos de realizabilidade de Hyland (semântica de realizabilidade construtiva). |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | Específica do projeto | Fundação definida pelo usuário citando um corpus de arcabouço registrado. |

## 2. O padrão — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Quando `@arch_module(...)` não especifica uma fundação, o compilador
assume como padrão `Foundation.ZfcTwoInacc`. Esta é a fundação sob a
qual:

- As regras do núcleo do Verum são provadas corretas.
- A hierarquia de universos da base confiável do núcleo é interpretável.
- Os diagnósticos de reflexão finita da torre de reflexão são quitados.

### Convenção de uso de etiquetas {#tag-usage-convention}

O tipo variante `Foundation` possui sete construtores, enquanto
`ZfcTwoInacc` é a etiqueta padrão em `core/` — incluindo
`core/math/hott.vr` e `core/math/cubical.vr`. Esses módulos *expõem*
primitivas HoTT e cúbicas, mas seu código-fonte `.vr` é ele próprio
implementado na metateoria ZFC padrão do Verum.

As variantes canônicas não-ZFC (`Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`)
são reservadas para cogs cuja própria semântica em `.vr` exige os
axiomas dessa fundação para corretude. Em `verum_kernel::arch_anti_pattern`,
reivindicar uma fundação que contradiz os axiomas citados corresponde a
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)
(atualmente exercitado em testes/sondas do núcleo; `foundation_forgeries`
ainda não é populado por `phase_ats_v` nem por `verum audit --arch-corpus`).

## 3. Tabela de compatibilidade de fundações {#3-foundation-compatibility-table}

`foundation_directly_subsumed_by(src, target)` (espelhando
`verum_kernel::arch::Foundation::directly_subsumed_by`) reconhece apenas
a identidade mais duas inclusões canônicas assimétricas sem uma ponte
explícita:

| `src` | `target` | Justificativa |
|-------|----------|---------------|
| `F` | `F` (qualquer `F` canônico) | Identidade (reflexividade) |
| `Mltt` | `Cic` | CIC subsume a Teoria de Tipos de Martin-Löf (MLTT + famílias indutivas) |
| `Hott` | `Cubical` | A Teoria de Tipos Cúbica subsume a Book HoTT |

`foundation_directly_subsumed_by` é deliberadamente **assimétrica**:
`foundation_directly_subsumed_by(Cic, Mltt)` é `false`, e
`foundation_directly_subsumed_by(Cubical, Hott)` é `false` (fixado por
`foundation_canonical_inclusions_hold()` em `core.architecture.types`).

Ao compor dois cogs `A` e `B`, `check_foundation_drift` (`AP-005`),
`compose(A, B)` e `CorpusInvariant.FoundationConsistency` aceitam o par
se e somente se `A.foundation == B.foundation` ou houver subsunção direta
em qualquer direção (`Mltt ↔ Cic`, `Hott ↔ Cubical`). Todos os pares
entre paradigmas — como `ZfcTwoInacc ↔ Hott`, `ZfcTwoInacc ↔ Cic`,
`ZfcTwoInacc ↔ Mltt`, ou qualquer par envolvendo `CustomFoundation` —
exigem uma ponte de funtor explícita.

## 4. Conectando fundações por ponte — `@framework(bridge_corpus, ...)` e `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

Quando dois cogs em fundações incompatíveis precisam ser compostos, o
ATS-V documenta a costura entre fundações por meio de duas superfícies
de atributos:

1. **Marcador de citação no axioma ou teorema de ponte** via
   `@framework(bridge_corpus, "...")`:

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **Declaração de ponte no nível do corpus** via
   `@arch_corpus(foundation_bridges: [...])` (analisada por
   `verum_kernel::arch_parse::parse_arch_corpus`, que atualmente não
   possui chamadores no compilador/CLI fora de testes unitários do
   núcleo):

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

Nota sobre a conexão atual do verificador:

- `@framework(bridge_corpus, "...")` aparece em
  `verum audit --framework-axioms` e
  `verum audit --foundation-profiles` como parte da fronteira confiável
  legível por máquina do projeto, tornando explícito o teorema de
  interpretação para os auditores.
- Nem `check_foundation_drift` (`AP-005`) nem
  `check_foundation_consistency` (`CorpusInvariant.FoundationConsistency`)
  suprime pares de fundações incompatíveis com base em
  `foundation_bridges` ou `@framework(bridge_corpus, ...)` hoje; a
  supressão automática sensível a pontes ainda não está conectada no
  compilador nem na CLI.

## 5. Por que as fundações importam — consequências para a corretude {#5-why-foundations-matter-soundness-consequences}

Duas razões pelas quais o ATS-V rastreia fundações explicitamente em vez
de admitir composição arbitrária entre fundações:

### 5.1 Fundações diferentes possuem axiomas incompatíveis {#5-1-different-foundations-have-incompatible-axioms}

O axioma da univalência de Voevodsky vale em `Hott` e `Cubical`, mas é
incompatível com UIP (unicidade de provas de identidade) em ambientes
clássicos `MlttUip` / `Cic`. Compor um cog dependente de univalência com
um cog dependente de UIP sem isolamento ou sem uma ponte explícita deriva
uma contradição.

A primitiva Foundation impede a composição silenciosa entre paradigmas,
capturando arestas diretas via
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) e cadeias
de múltiplos saltos (`depth ≥ 2`) via
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019).

### 5.2 Fundações diferentes possuem hierarquias de universos distintas {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` modela universos por meio de dois cardinais fortemente
inacessíveis (`κ₁ < κ₂`), enquanto `Cic`, `Mltt` e `Hott` carregam
disciplinas distintas de cumulatividade e polimorfismo de universos.
Misturar suposições de universo entre fundações sem uma interpretação
explícita produz raciocínio incorreto em nível de universo.

## 6. Auditando fundações e citações de arcabouço {#6-auditing-foundations-and-framework-citations}

Quatro sinalizadores de `verum audit` inspecionam a superfície
fundacional de um projeto:

- **`verum audit --framework-axioms`** — enumera cada marcador
  `@framework(name, "citation")` anexado a declarações `axiom`,
  `theorem`, `lemma` e `corollary`, agrupado por nome de arcabouço:

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — classifica cada citação
  `@framework(...)` em sua fundação lógica subjacente
  (`FoundationProfile` em `verum_kernel::foundation_profile`), imprime
  contagens por fundação e nomes de arcabouços não resolvidos, sinaliza
  pares incompatíveis (como UIP ⊥ univalência) e grava
  `target/audit-reports/foundation-profiles.json`.
- **`verum audit --framework-conflicts`** — verifica nomes distintos de
  arcabouços citados contra a matriz de incompatibilidades conhecida e
  encerra com código diferente de zero em caso de conflitos.
- **`verum audit --arch-corpus`** — relata a etiqueta declarada
  `@arch_module(foundation: ...)` de cada cog anotado juntamente com
  violações `AP-005` / `AP-019` entre cogs em
  `target/audit-reports/arch-corpus.json`.

## 7. Fundações personalizadas {#7-custom-foundations}

Projetos que exigem uma fundação fora dos seis perfis canônicos
constroem `Foundation.CustomFoundation(name, framework_corpus)` no lado
do Verum (espelhando `verum_kernel::arch::Foundation::Custom { name,
framework_corpus }`):

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

Fundações personalizadas:

- Carregam tanto um `name` legível por humanos quanto uma citação
  `framework_corpus` e renderizam a etiqueta `"custom"` via
  `foundation_tag`.
- São **opacas** para `foundation_directly_subsumed_by` — toda
  composição com outra fundação exige uma ponte explícita.
- Disparam [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  quando pareadas com `Lifecycle.Theorem(...)` sem um campo explícito
  `declarations.anchoring` (já que fundações personalizadas ficam fora
  dos seis perfis do domínio CHL).

**Limitação do analisador sintático:** `verum_kernel::arch_parse::parse_foundation`
aceita as seis variantes unitárias canônicas (`ZfcTwoInacc`, `Hott`,
`Cubical`, `Cic`, `Mltt`, `Eff`) em `@arch_module(foundation: ...)`.
Cogs operando sob uma fundação personalizada citam seu corpus externo via
`@framework(<corpus>, "<citation>")` juntamente com o valor programático
`Foundation.CustomFoundation(...)`.

## 8. Antipadrões de fundação {#8-foundation-anti-patterns}

Quatro antipadrões impõem disciplina de fundação em declarações, corpos
e grafos entre cogs:

| Antipadrão | Escopo | Gatilho |
|--------------|-------|---------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | Composição direta | Compor dois cogs cujas fundações não são iguais nem diretamente subsumidas (`Mltt → Cic`, `Hott → Cubical`) sem uma ponte |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | Múltiplos saltos (`depth ≥ 2`) | Cadeia transitiva `composes_with` alcança uma fundação incompatível sem uma ponte |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | Declaração ↔ citação | `Shape.foundation` declarado contradiz os axiomas de arcabouço citados (predicado do núcleo exercitado por testes/sondas; `foundation_forgeries` ainda não conectado no compilador/CLI) |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | Declaração ↔ corpo | O corpo cita construtos de uma fundação estrangeira não diretamente subsumida por `Shape.foundation` |

Além disso, [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
exige que qualquer cog `[T]` `Theorem` fora das seis fundações do
domínio CHL declare `declarations.anchoring` explicitamente.

## 9. Exemplo prático — projeto multifundação {#9-worked-example-multi-foundation-project}

Um projeto que combina um cog de produção fundamentado em ZFC, um cog de
pesquisa fundamentado em HoTT e uma ponte explícita de corpus:

```verum
// Production cog — ZFC-grounded
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Research cog — HoTT-grounded
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Bridge cog — explicit framework citation
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` enumera a fundação declarada de cada cog
(sinalizando pares entre fundações sem ponte via `AP-005` / `AP-019`),
enquanto `verum audit --framework-axioms` e
`verum audit --foundation-profiles` expõem a citação estrutural
`@framework(bridge_corpus, ...)`. (`@arch_corpus(foundation_bridges: ...)`
é analisado por `verum_kernel::arch_parse::parse_arch_corpus` em testes
do núcleo e ainda não está conectado para suprimir `AP-005` na CLI.)

## 10. Referências cruzadas {#10-cross-references}

- [Primitiva Lifecycle](./lifecycle.md) — a taxonomia de 7 símbolos do
  CVE que se compõe ao lado de Foundation.
- [Primitiva Stratum](./stratum.md) — o estrato de admissibilidade
  lógica pareado com Foundation.
- [Shape](./shape.md) — o portador agregado.
- [Antipadrão AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Antipadrão AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019).
- [Antipadrão AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Antipadrão AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026).
- [Verificação → axiomas de arcabouço](../../verification/framework-axioms.md)
  — o mecanismo de citação `@framework(...)` e inventário.
- [Verificação → torre de reflexão](../../verification/reflection-tower.md)
  — a hierarquia metateórica da qual Foundation participa.
