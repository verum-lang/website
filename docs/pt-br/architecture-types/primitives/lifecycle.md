---
sidebar_position: 5
title: "Lifecycle — taxonomia de 7 símbolos do CVE"
description: "Como o Verum codifica a maturidade de cada artefato arquitetural: nove variantes mapeadas sobre os sete glifos canônicos do CVE."
slug: "/pt-br/docs/architecture-types/primitives/lifecycle"
locale: "pt-br"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle — taxonomia de 7 símbolos do CVE {#lifecycle-cve-7-symbol-taxonomy}

Todo cog Verum declara seu `ModuleShape.lifecycle` (`Shape.lifecycle` no
núcleo) — a posição do artefato na
[taxonomia de sete símbolos do CVE](../cve/seven-symbols.md). A
declaração é lida pelo mecanismo de auditoria, pelo linter, pelo
catálogo de antipadrões do compilador e pela superfície de dupla
audiência que renderiza tanto visões voltadas a desenvolvedores quanto
visões voltadas a auditores.

Esta página é a referência operacional. Para a narrativa conceitual por
trás dos sete símbolos, leia
[CVE — Construtivo / Verificável / Executável](../cve/overview.md);
para a tabela canônica de glifos, leia
[CVE — sete símbolos canônicos](../cve/seven-symbols.md). Esta página
pressupõe ambos.

## 1. A variante Lifecycle {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Nove variantes — sete delas correspondem aos glifos canônicos do CVE;
duas (`Plan` e `Obsolete`) são variantes legadas do ATS-V mantidas por
compatibilidade retroativa.

| Variante | Glifo CVE (`lifecycle_cve_glyph`) | Etiqueta (`lifecycle_tag`) | Posto (`lifecycle_rank`) | Admissível em corpus maduro? |
|---------|-----------------------------------|-----------------------|-------------------------|---------------------------|
| `Theorem(since)` | `[T]` (`"T"`) | `"theorem"` | 6 | sim (exige fechamento CVE completo) |
| `Definition` | `[D]` (`"D"`) | `"definition"` | 5 | sim |
| `Conditional(conditions)` | `[C]` (`"C"`) | `"conditional"` | 5 | sim |
| `Postulate(citation)` | `[P]` (`"P"`) | `"postulate"` | 4 | sim |
| `Plan(target_completion)` | `"Plan"` (legado) | `"plan"` | 3 | padrão legado quando não anotado |
| `Hypothesis(confidence)` | `[H]` (`"H"`) | `"hypothesis"` | 2 | o núcleo exige `@plan(...)` (`AP-034`, atualmente dispara incondicionalmente no compilador/CLI) |
| `Interpretation(reason)` | `[I]` (`"I"`) | `"interpretation"` | 1 | não — proibido em `strict: true` (`AP-035`; flag de corpus não conectada) |
| `Retracted(reason, repl)` | `[✗]` (`"✗"`) | `"retracted"` | 0 | não — citar produz `AP-033` |
| `Obsolete(reason, repl)` | `[O]` (`"O"`, legado) | `"obsolete"` | 0 | não — substituir antes da remoção |

## 2. Locais de declaração {#2-declaration-sites}

Um cog declara Lifecycle uma única vez, no atributo `@arch_module(...)`
em sua instrução `module …;`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

Dois corolários:

1. **Um Lifecycle por cog.** Lifecycle é uma afirmação em nível de
   módulo, não um atributo por função. A granularidade de verificação em
   nível de função é expressa via `@verify(strategy)` (a escada de
   verificação). (Em `verum_kernel::arch_parse::parse_lifecycle`,
   `Hypothesis(...)` atualmente normaliza para `ConfidenceLevel.Medium`,
   `Conditional(...)` normaliza sua lista de condições para vazia e
   `Retracted(...)` normaliza `replacement` para `Maybe.None`;
   `@plan(...)` ainda não é analisado sintaticamente para
   `DiagnosticContext.has_plan_attribute`.)
2. **Padrões e rigor.** Quando `lifecycle` é omitido de
   `@arch_module(...)`, `shape_default_for_unannotated()` assume por
   padrão `Lifecycle.Plan("unspecified")`. Quando `strict: true` é
   definido, o analisador sintático exige fechamento CVE completo
   (`cve_closure` ou os três campos planos `cve_closure_*`), `AP-035`
   rejeita `Lifecycle.Interpretation`, `AP-037` exige
   `declarations.purpose`, e para `Lifecycle.Theorem(...)` `AP-038` exige
   `declarations.substrate`.

## 3. Ordenação de Lifecycle e disciplina de citação {#3-lifecycle-ordering-and-citation-discipline}

O conjunto parcialmente ordenado em `Lifecycle` é *estruturalmente
portante* no verificador arquitetural.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
impõe uma única desigualdade estrita de posto em toda citação direta:

> Um cog com Lifecycle de posto `R` só pode citar cogs com Lifecycle de
> posto `≥ R` (a violação dispara sempre que
> `citing.lifecycle.rank() > cited.lifecycle.rank()`).

A ordenação de postos é:

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

Consequências da ordem de postos:

- Um cog `[T]` `Theorem` (posto 6) pode citar cogs `[T]` (posto 6);
  citar qualquer cog de posto estritamente inferior (como `[D]`/`[C]`
  em 5, `[P]` em 4 ou `[H]` em 2) dispara `AP-009`.
- Um cog `[D]` `Definition` ou `[C]` `Conditional` (posto 5) pode citar
  `[T]` (6), `[D]` (5) ou `[C]` (5), mas não `[P]` (4), `Plan` (3),
  `[H]` (2), `[I]` (1) nem `[✗]`/`[O]` (0).
- Um cog `[P]` `Postulate` (posto 4) pode citar posto `≥ 4`, e assim por
  diante descendo na ordem.

Uma armadilha comum é a regressão de ciclo de vida *transitiva*: o cog
`A` (posto 6) cita o cog `B` (posto 6), que por sua vez cita o cog `C`
(posto 2 `[H]`). A aresta direta `A → B` satisfaz `AP-009`, mas a cadeia
de 2 saltos `A → B → C` dispara
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
via `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`.

## 4. Guia operacional variante por variante {#4-variant-by-variant-operational-guide}

Cada variante possui uma disciplina recomendada para *quando usá-la*,
*quais atributos adicionais acrescentar* e *como amadurecê-la*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Quando:** o cog está totalmente provado, suas afirmações de
verificação são quitadas na `VerifyStrategy` declarada e todos os três
eixos CVE (Construtivo, Verificável, Executável) estão fechados.

**Atributos acompanhantes:** `@verify(certified)` (ou outra estratégia
forte) em funções públicas, `cve_closure` completo (seja o registro
`cve_closure: CveClosure { ... }` ou os campos planos `cve_closure_C` /
`cve_closure_V_strategy` / `cve_closure_E`) e, opcionalmente, marcadores
`@framework(...)` para resultados externos citados. No **modo estrito**,
o cog também deve declarar:

- `declarations.purpose: Maybe.Some(Purpose { ... })` — limiares
  declarados que delimitam a auditoria
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —
  divulgação do substrato cognitivo
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Maybe.Some(...)` — obrigatório sempre que
  `Foundation` estiver **fora** dos seis perfis do domínio CHL
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**O sentido do eixo E.** Um Teorema `[T]` exige E no sentido
**`StructuralReadiness`**, conforme
[CVE três eixos §3.0](../cve/three-axes.md#three-senses). "Atualmente em
execução em produção" (`CurrentExecution`) e "executou no passado"
(`PostFactumChronicle`) são conceitos distintos; confundi-los com
prontidão estrutural é uma colisão de registro.

**Imposição.** Declarar `Lifecycle.Theorem(...)` sem uma tripla CVE
totalmente fechada dispara
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) com
severidade `Error` em `verum_kernel::arch_anti_pattern` **independentemente
do sinalizador `strict`** (fechamento AT-2
`check_theorem_cve_required_v`). Como `CveIncomplete` é classificado como
uma obrigação não cumprida (`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`), a
compilação comum o expõe como um aviso portando `ATS-V-AP-010` para que
a dívida de prova não se propague em cascata pelos dependentes, enquanto
`verum arch check --strict` e `verum audit` o tratam como um erro de
falha (e `strict: true` exige todos os três campos CVE em tempo de
análise sintática). É por isso que os cabeçalhos da biblioteca padrão
têm como padrão `Lifecycle.Definition`: um módulo que define sua
superfície sem reivindicar um teorema declara isso honestamente e
promove-se para `Theorem` juntamente com seu fechamento CVE.

**Caminho de maturação:** nenhum — `[T]` é o estado terminal. Para
*retratar* um `[T]`, faça a transição para
`Lifecycle.Retracted(reason, Maybe.Some(replacement))`.

**Exemplo:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Quando:** o cog estabelece uma *fronteira* — tipos, entradas de
ontologia de capacidades, constantes de configuração. Não há teorema a
provar; as definições são o conteúdo.

**Atributos acompanhantes:** `@derive(...)` para derivações de
protocolo, `@repr(C)` para registros relevantes para FFI.

**Caminho de maturação:** nenhum — `Definition` é terminal. Se a
fronteira ganhar teoremas que precisem de quitação formal, promova para
`Conditional` ou `Theorem` juntamente com o fechamento CVE completo.

**Exemplo:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Quando:** o cog é provado *sob suposições listadas*. Fora das
suposições, as afirmações do cog não se aplicam. Útil quando as provas
dependem de invariantes externos (garantias do SO, comportamentos de
hardware ou pré-condições explícitas de protocolo).

**Atributos acompanhantes:** `@verify(formal)` (ou mais forte) nas
funções que quitam as propriedades condicionais.

**Caminho de maturação:** quite as condições (mova para `[T]`) ou
rebaixe para `[H]` caso as condições não possam ser satisfeitas.

**Exemplo:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

*(Nota: `parse_lifecycle` atualmente aceita `Lifecycle.Conditional(...)`
e armazena uma lista de condições vazia no `Shape` analisado.)*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Quando:** o cog é aceito *sem* prova interna, com base na força de uma
citação externa: um artigo revisado por pares, um corpus de provas
publicado ou um axioma de quitação do núcleo.

**Atributos acompanhantes:** `@framework(name, "citation")` ou
`@kernel_discharge("...")` nos axiomas postulados para que
`verum audit --framework-axioms` e `verum audit --arch-discharges` os
enumerem.

**Caminho de maturação:** tipicamente terminal. Para internalizar um
postulado (substituir confiança externa por prova interna), gradue para
`[C]` ou `[T]` e remova a citação do axioma de arcabouço.

**Exemplo:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(legado)* {#4-5-plan-targetcompletion-text-legacy}

**Quando:** trabalho comprometido, ainda não implementado. Distinto de
`[P]` Postulate (que carrega respaldo de citação externa). Também usado
como o `lifecycle` padrão em `shape_default_for_unannotated()`
(`Lifecycle.Plan("unspecified")`).

**Por que é mantida.** Declarações existentes
`@arch_module(lifecycle: Lifecycle.Plan(...))` permanecem suportadas por
compatibilidade retroativa.

**Orientação de substituição.** Código novo deve preferir
`Lifecycle.Hypothesis(ConfidenceLevel.Medium)` pareado com um plano de
maturação explícito (observando que `@plan(...)` ainda não está
conectado a `DiagnosticContext.has_plan_attribute`), `Postulate` para
suposições citadas e `Conditional` para provas condicionais.

**Tratamento na auditoria.** `Plan` carrega posto `3` (acima de
`Hypothesis` em 2 e abaixo de `Postulate` em 4) e etiqueta `"plan"` /
glifo `"Plan"`. Ela não dispara um erro por si só, embora cogs de posto
superior (`Theorem`, `Definition`, `Conditional`, `Postulate`) não
possam citar um cog `Plan` sem disparar `AP-009 LifecycleRegression`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Quando:** especulação ou design ativo sem prova ou testes ainda. No
predicado do núcleo `check_hypothesis_without_maturation_plan`, um cog
`[H]` sem `ctx.has_plan_attribute` dispara
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
(`Error` no modo estrito, `Warning` no modo flexível). Na passagem atual
do compilador e da CLI, `@plan(...)` ainda não é analisado
sintaticamente para `has_plan_attribute`, de modo que `AP-034` dispara em
todo cog `Lifecycle.Hypothesis` (e `parse_lifecycle` normaliza o nível
de confiança analisado para `ConfidenceLevel.Medium`).

**Atributos acompanhantes:** `@plan(target: "...", milestones: [...])`
(convenção de documentação até ser conectado a `has_plan_attribute`).

**Caminho de maturação:** conforme o cog amadurece, faça a transição para:

- `Conditional(...)` assim que existir uma prova sob hipóteses explícitas,
- `Theorem(...)` assim que existir uma prova incondicional com fechamento CVE completo, ou
- `Retracted(...)` se a hipótese for abandonada ou refutada.

**Exemplo:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**Quando:** o cog foi registrado com todos os três eixos CVE ausentes e
sem plano de maturação. *Apenas transicional*. Um corpus maduro contém
zero entradas `[I]` — toda Interpretation deve amadurecer para um estado
superior ou ser removida antes da entrega.

No modo `strict: true` (ou quando `ctx.in_mature_corpus` estiver
definido nas verificações do núcleo — `phase_ats_v` e
`verum audit --arch-corpus` atualmente deixam `in_mature_corpus` como
`false`, portanto apenas `strict: true` o dispara no caminho do
compilador/CLI), declarar `Lifecycle.Interpretation(...)` dispara
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
(`Error`), e `lifecycle_is_mature_corpus_forbidden` retorna `true`
exclusivamente para `Interpretation`.

**Caminho de maturação:** provar (`→ [T]` / `[C]`), rebaixar com um
plano (`→ [H]` + `@plan(...)`), ou excluir.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Quando:** o artefato foi deliberadamente retirado — refutado,
descontinuado ou removido do escopo. O registro é preservado como um
*exemplo negativo* na crônica de auditoria.

Citar um cog `[✗]` a partir de qualquer ciclo de vida não retratado
dispara
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
com severidade `Error`, independentemente do posto do cog citante. (Um
cog `[✗]` que cita outro cog `[✗]` é permitido para encadeamento da
crônica.)

**Exemplo:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(Nota: `parse_lifecycle` atualmente captura o primeiro argumento de
string como `reason` e define `replacement` como `Maybe.None`.)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(legado)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Quando:** descontinuado e agendado para remoção. Menos estrito do que
`[✗]` Retracted: o artefato ainda funciona enquanto os chamadores
migram, e citá-lo não dispara `AP-033` (embora cogs de posto superior
que citam um cog `Obsolete` de posto 0 ainda disparem
`AP-009 LifecycleRegression`).

**Orientação de substituição.** Código novo deve preferir
`Lifecycle.Retracted(reason, Maybe.Some(replacement))` para retiradas
explícitas e `Lifecycle.Definition` para módulos de fronteira `[D]`.

## 5. Resumo das verificações em tempo de compilação {#5-compile-time-checks-summary}

O verificador de tipos arquitetural impõe as seguintes verificações
relacionadas a Lifecycle em `verum_kernel::arch_anti_pattern` e
`verum_kernel::arch_parse`:

| Verificação | Código / Erro | Quando dispara |
|-------|--------------|---------------|
| Cog citante tem posto estritamente maior que o cog citado | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) (`ATS-V-AP-009`) | citação direta |
| Cadeia transitiva (`depth ≥ 2`) alcança um cog de posto inferior | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) (`ATS-V-AP-024`) | percurso transitivo de pares |
| `Lifecycle.Theorem(...)` sem fechamento CVE completo (ou `strict: true` sem eixos CVE) | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) (`ATS-V-AP-010`) / `ArchParseError.MissingRequired` | declaração / arch-check |
| Cog ativo cita um cog `[✗]` `Retracted` | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) (`ATS-V-AP-033`) | citação direta |
| `[H]` `Hypothesis` sem `has_plan_attribute` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) (`ATS-V-AP-034`) | local de declaração (`@plan` não conectado, portanto atualmente dispara em todos os cogs `Hypothesis`) |
| `[I]` `Interpretation` em `strict: true` (ou `in_mature_corpus` do núcleo) | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) (`ATS-V-AP-035`) | local de declaração (`strict: true` no compilador/CLI) |
| `[T]` `Theorem` estrito sem `declarations.substrate` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) (`ATS-V-AP-038`) | local de declaração |
| `[T]` `Theorem` sob fundação não-CHL sem `declarations.anchoring` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) (`ATS-V-AP-039`) | local de declaração |

Todas essas verificações executam estaticamente em tempo de compilação
ou auditoria com sobrecarga zero em tempo de execução.

## 6. Enumeração em tempo de auditoria {#6-audit-time-enumeration}

`verum audit --arch-corpus` percorre cada cog anotado, executa todas as
46 verificações de antipadrões em todo o corpus, imprime uma tabela por
cog e grava `target/audit-reports/arch-corpus.json` (que registra
`lifecycle_tag`, `foundation`, `stratum`, `mount_count` e `violations`
de cada cog):

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

Passe `--format json` para emitir a carga JSON estruturada diretamente
para `stdout` para arquivamento posterior ou consultas de distribuição de
ciclo de vida.

## 7. Acesso programático {#7-programmatic-access}

Ambos os lados expõem acessores de dados puros alinhados e fixados por
[`cross-side-pin`](../cross-side-pin.md):

**Lado Verum (`core.architecture.types`):**

- `lifecycle_tag(lc: Lifecycle) -> Text` — etiqueta de token único
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — glifo canônico
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle_rank(lc: Lifecycle) -> Int` — posto inteiro `0..=6` usado
  por `AP-009` e `AP-024`.
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` —
  `true` se e somente se `Interpretation(_)`.

**Lado do núcleo (`verum_kernel::arch::Lifecycle`):**

- `lifecycle.meta() -> LifecycleMeta` — fonte única de verdade que
  retorna `{ tag, cve_glyph, rank }`.
- `lifecycle.tag()`, `lifecycle.cve_glyph()`, `lifecycle.rank()` e
  `lifecycle.is_mature_corpus_forbidden()` — projeções sobre `meta()`.

## 8. Referências cruzadas {#8-cross-references}

- [Visão geral do CVE](../cve/overview.md) — o quadro universal de
  corretude.
- [CVE — sete símbolos canônicos](../cve/seven-symbols.md) — a
  referência de glifos.
- [CVE — sete camadas](../cve/seven-layers.md) — onde Lifecycle se
  situa na aplicação em camadas do CVE.
- [Shape](./shape.md) — o portador agregado do qual Lifecycle é um campo.
- [Antipadrão AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Antipadrão AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [Antipadrão AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [Antipadrão AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Antipadrão AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Antipadrão AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
