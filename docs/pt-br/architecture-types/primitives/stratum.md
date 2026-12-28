---
sidebar_position: 8
title: "Stratum — estrato de admissibilidade lógica"
description: "A primitiva MsfsStratum: o perfil de admissibilidade lógica de um cog (LFnd / LCls / LClsTop / LAbs — construtivo / clássico / clássico+reflexão / absoluto). LAbs é incondicionalmente inadmissível por AFN-T α (AP-011)."
slug: "/pt-br/docs/architecture-types/primitives/stratum"
locale: "pt-br"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum — estrato de admissibilidade lógica {#stratum-logical-admissibility-stratum}

Um **estrato** (`stratum`) no ATS-V é o **perfil de admissibilidade
lógica** de um cog: quais princípios de raciocínio seu conteúdo tem
permissão para usar e como ele se compõe ao longo do reticulado de
estratos. A primitiva de estrato responde à pergunta *"quanto
compromisso lógico este cog carrega?"*

:::info{title="Empréstimo de nomenclatura — não é a estratificação MSFS de 𝔐"}
Os nomes de variantes `LFnd` / `LCls` / `LClsTop` / `LAbs` são
emprestados do MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)),
mas o estrato do ATS-V mede uma **coisa diferente**. No MSFS
propriamente dito, os estratos classificam objetos do espaço de módulos
`𝔐` **por papel** — `L_Fnd` = fundações ricas (R1)–(R5), `L_Cls` =
*classificadores* (M1)–(M5) (meta-arcabouços como ∞-cosmoi ou Fundações
Univalentes, não "sistemas clássicos"), `L_Cls^⊤` = classificadores
maximais — ao passo que o estrato do ATS-V gradua o *compromisso de
raciocínio* de um cog: construtivo → clássico → clássico + reflexão →
absoluto. As duas escadas se tocam apenas no topo: `LAbs` é
inadmissível aqui *porque* AFN-T prova `L_Abs = ∅` ali. Para a
coordenada MSFS fiel ao artigo de um teorema, veja
[Coordenada MSFS](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Quatro estratos, em ordem crescente de compromisso lógico:

| Estrato | Marcação (`stratum_tag`) | Leitura | Admissibilidade (`stratum_is_admissible`) |
|---------|--------------------------|---------|-------------------------------------------|
| **`LFnd`** | `"l_fnd"` | Nível fundacional — conteúdo base construtivo | `true` (padrão) |
| **`LCls`** | `"l_cls"` | Nível clássico — princípios de raciocínio clássico | `true` |
| **`LClsTop`** | `"l_cls_top"` | Nível clássico-topo — raciocínio clássico com reflexão de nível superior | `true` |
| **`LAbs`** | `"l_abs"` | Nível absoluto — quantificação absoluta / reflexiva | `false` — **incondicionalmente inadmissível** por AFN-T α (Teorema MSFS 5.1) |

## 1. Por que uma estratificação? {#1-why-a-stratification}

A disciplina MSFS aborda uma questão fundamental em fundações formais:
à medida que você sobe em força teórico-demonstrativa, adquire
princípios de raciocínio mais fortes, mas também compromissos
metateóricos mais fortes. A estratificação explícita mantém o conteúdo
forte *endereçável*, impedindo ao mesmo tempo que uma afirmação não
qualificada alcance a fronteira absoluta impossível.

`MsfsStratum` em Verum torna essa estratificação de primeira classe. O
estrato de um cog é declarado em `@arch_module(stratum: ...)` e imposto
por [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
e pelo invariante de corpus [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

## 2. Os quatro estratos em detalhes {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — fundacional {#2-1-lfnd-foundational}

O nível base. O conteúdo aqui:

- Usa raciocínio construtivo sem axiomas clássicos (LEM, AC).
- É admissível sob todo perfil de `Foundation`.

Este é o estrato padrão em `shape_default_for_unannotated()`. A maioria
dos cogs de aplicação e da biblioteca padrão permanece em `LFnd`.

### 2.2 `LCls` — clássico {#2-2-lcls-classical}

O nível clássico. O conteúdo aqui:

- Pode usar princípios clássicos (como LEM ou AC).
- Combina naturalmente com fundações clássicas (`ZfcTwoInacc`, `Cic`).
- Sob fundações puramente construtivas (`Hott`, `Cubical`), suposições
  clássicas devem ser isoladas como condições explícitas ou pontes.

### 2.3 `LClsTop` — clássico com reflexão de nível superior {#2-3-lclstop-classical-with-top-level-reflection}

O nível clássico-topo acrescenta reflexão de nível superior —
raciocínio sobre princípios de reflexão no topo da escada admissível:

- Combina princípios clássicos com descarga da torre de reflexão (veja
  [torre de reflexão](../../verification/reflection-tower.md)).
- É o estrato admissível mais alto no ATS-V
  (`stratum_is_admissible(LClsTop) == true`).

### 2.4 `LAbs` — absoluto {#2-4-labs-absolute}

O nível absoluto representa quantificação absoluta irrestrita, que
AFN-T α (Teorema MSFS 5.1) prova ser uniformemente vazia (`L_Abs = ∅`):

- `stratum_is_admissible(MsfsStratum.LAbs)` retorna `false`
  incondicionalmente (fixado por `stratum_l_abs_unique_inadmissible()` em
  `core.architecture.types` e `msfs_stratum_l_abs_is_inadmissible` em
  `verum_kernel::arch`).
- Declarar `stratum: MsfsStratum.LAbs` falha incondicionalmente em
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  com severidade `Error` e no invariante de corpus
  [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

A variante existe em `MsfsStratum` precisamente para que uma tentativa
de reivindicar a fronteira absoluta seja representável, analisável
sintaticamente e deterministicamente rejeitada pelo verificador, em vez
de ser silenciosamente ignorada.

## 3. A verificação de admissibilidade de estrato {#3-the-stratum-admissibility-check}

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
(`verum_kernel::arch_anti_pattern::check_stratum_admissible`) dispara
com severidade `Error` sempre que um cog declara `stratum: MsfsStratum.LAbs`:

```verum
// ERRO: dispara ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

Resumo do diagnóstico:

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

A remediação é sempre selecionar um estrato admissível em
`{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` que
corresponda à disciplina de raciocínio real do cog.

## 4. Por que `LAbs` não possui exceção — auxiliares e composição {#4-why-labs-has-no-override-helpers-and-composition}

Diferentemente de chamadas entre níveis (`@bridge_tier`) ou costuras
entre fundações (`@framework(bridge_corpus, ...)`), `MsfsStratum.LAbs`
**não** admite atributo de exceção nem válvula de escape por
certificado: AFN-T α prova que o estrato é vazio, portanto tanto a
verificação de cog único (`AP-011`) quanto a verificação do corpus
inteiro (`CorpusInvariant.NoLAbsClaim`) o rejeitam incondicionalmente.

Na composição em pares `compose(A, B)` em
`verum_kernel::arch_composition`:

- Se `A.stratum` ou `B.stratum` for `LAbs`, a composição é rejeitada
  com `AP-011 AbsoluteBoundaryAttempt`.
- Caso contrário, o shape composto assume o **ínfimo** (`min`) na cadeia
  admissível `LFnd < LCls < LClsTop`: por exemplo, compor um cog `LFnd`
  com um cog `LCls` produz `LFnd`.

Auxiliares de dados puros em `core.architecture.types` (espelhados em
`verum_kernel::arch::MsfsStratum`):

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`, `"l_cls"`,
  `"l_cls_top"`, `"l_abs"`.
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `false` para `LAbs`,
  `true` para `LFnd`, `LCls`, `LClsTop`.
- `stratum_l_abs_unique_inadmissible() -> Bool` — pino de solidez que
  afirma ser `LAbs` a única variante inadmissível.

## 5. As auditorias de coordenada MSFS e alinhamento de fundação {#5-the-msfs-coordinate-and-foundation-alignment-audits}

A declaração `(Foundation, MsfsStratum)` por cog do ATS-V trabalha em
conjunto com o maquinário de coordenada MSFS no nível de teoremas de
Verum:

- **`verum audit --arch-corpus`** percorre todo cog anotado, relata as
  marcações `foundation` e `stratum` de cada cog e executa as
  verificações de antipadrões conectadas ao corpus — incluindo
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  (`LAbs` inadmissível) e
  [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) /
  [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
  (incompatibilidades de fundação entre cogs). A verificação de corpo
  contra fundação declarada
  [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
  executa em `phase_ats_v` do compilador (observe que
  `verum audit --arch-corpus` deixa `foreign_foundation_constructs`
  vazio).
- **`verum audit --coord`**, **`--coord-consistency`** e **`--no-coord`**
  calculam e validam a coordenada MSFS em nível de teorema
  `(Framework, ν, τ)` sobre termos de prova (veja
  [Coordenada MSFS](../../verification/msfs-coord.md)).

Disciplina recomendada de pareamento `(Foundation, Stratum)`:

| Foundation | Stratum | Ciclo de vida típico |
|------------|---------|----------------------|
| `ZfcTwoInacc` | `LFnd` | Qualquer estado admissível (`Definition`, `Conditional`, `Postulate`, `Theorem` com fechamento CVE) |
| `ZfcTwoInacc` | `LCls` | `Definition` / `Conditional` / `Theorem` com suposições clássicas explícitas |
| `ZfcTwoInacc` | `LClsTop` | `Postulate` / `Conditional` sob descarga da torre de reflexão |
| `Hott` / `Cubical` | `LFnd` | Conteúdo univalente/cúbico construtivo |
| Qualquer | `LAbs` | **Proibido** (`AP-011` e `CorpusInvariant.NoLAbsClaim`) |

## 6. Stratum e o antipadrão de mistura de registros {#6-stratum-and-the-register-mixing-pattern}

Stratum (`MsfsStratum`) e
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) são
verificações distintas e complementares:

- **`MsfsStratum`** gradua o *compromisso de raciocínio lógico* de um cog
  (`LFnd` / `LCls` / `LClsTop` / `LAbs` proibido), imposto por `AP-011` e
  `CorpusInvariant.NoLAbsClaim`.
- **`AP-006 RegisterMixing`** impõe a proibição antifilosófica de
  registros CVE L6
  (`verum_kernel::arch_anti_pattern::check_register_mixing`): teoremas
  formais não devem citar registros epistêmicos proibidos
  (`ForbiddenRegisterKind`: `AuthoritativeAppeal`, `Phenomenological`,
  `Traditional`, `Interpretive`, `OntologicalDeclaration`) como
  justificativa estrutural, independentemente de qual estrato admissível
  o cog ocupe.

Mesmo em `LCls` ou `LClsTop`, justificativas estruturais devem permanecer
estruturais, descarregadas pelo núcleo ou formalmente citadas via
`@framework(...)`.

## 7. Comportamento padrão de estrato {#7-default-stratum-behaviour}

Cogs sem um campo `stratum:` explícito assumem `MsfsStratum.LFnd` por
padrão via `shape_default_for_unannotated()`. Este é o nível admissível
mais conservador — cogs permanecem construtivos por padrão e optam
explicitamente por `LCls` ou `LClsTop` quando necessário.

## 8. Exemplo prático — projeto multiestrato {#8-worked-example-multi-stratum-project}

```verum
// Estrato LFnd: código de produção, base construtiva
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// Estrato LCls: conteúdo clássico usado em teoremas clássicos
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// Estrato LClsTop: clássico com reflexão de nível superior
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

A auditoria do corpus percorre todo cog anotado e imprime sua fundação,
estrato, montagens e contagem de violações:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

Uma linha por cog, com a coluna `Stratum` exibindo a marcação canônica
(`l_fnd`, `l_cls`, `l_cls_top`). Passe `--format json` para inspecionar
ou agregar o campo `stratum` programaticamente a partir de
`target/audit-reports/arch-corpus.json`.

Manter a maior parte dos cogs em `LFnd` é a linha de base saudável;
subir para `LCls` ou `LClsTop` deve ser deliberado e explícito.

## 9. Referências cruzadas {#9-cross-references}

- [Primitiva Foundation](./foundation.md) — o perfil metateórico
  pareado com Stratum.
- [Primitiva Lifecycle](./lifecycle.md) — a taxonomia CVE de 7 símbolos.
- [Primitiva Composition](./composition.md) — semântica de ínfimo em
  `LFnd < LCls < LClsTop`.
- [Primitiva Corpus](./corpus.md) — `CorpusInvariant.NoLAbsClaim`.
- [Antipadrão AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —
  citações de registros epistêmicos proibidos CVE L6.
- [Antipadrão AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —
  a verificação canônica de admissibilidade de estrato (`stratum ≠ LAbs`).
- [Antipadrão AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —
  alinhamento entre corpo e fundação declarada.
- [Verificação → Coordenada MSFS](../../verification/msfs-coord.md)
  — o maquinário da coordenada MSFS `(Framework, ν, τ)` em nível de
  teorema.
- [Verificação → Torre de reflexão](../../verification/reflection-tower.md)
  — os diagnósticos da torre de reflexão.
