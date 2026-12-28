---
sidebar_position: 15
title: "Autoaplicação — ATS-V anotado pelo ATS-V"
description: "O ATS-V tipa a si mesmo. Cada primitiva do sistema de tipos arquiteturais é declarada em um cog Verum cujo próprio ModuleShape é verificado pelo mesmo verificador de tipos arquiteturais."
slug: "/pt-br/docs/architecture-types/self-application"
locale: "pt-br"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# Autoaplicação — ATS-V anotado pelo ATS-V {#self-application-ats-v-annotated-by-ats-v}

Uma alegação de solidez em um sistema que classifica outros é mais
forte quando *o sistema sobrevive à sua própria classificação*. Um
sistema de tipos arquiteturais que não consegue anotar suas próprias
primitivas é mais fraco do que os artefatos que afirma governar.

O ATS-V é **autoaplicável**. Cada primitiva do sistema de tipos
arquiteturais — `Capability`, `Boundary`, `Composition`, `Lifecycle`,
`Foundation`, `Tier`, `MsfsStratum` e `CveClosure`, agregadas em
`ModuleShape` (espelhando `verum_kernel::arch::Shape` no núcleo) — é
declarada em módulos Verum cujas próprias formas `@arch_module(...)`
são verificadas pelo mesmo verificador de tipos arquiteturais.

Esta página documenta a autoaplicação: qual cog declara os tipos do
ATS-V, o que sua forma declara, como a recursão é fundamentada sem
circularidade e o que `verum audit --arch-corpus` registra.

## 1. O cog que declara o ATS-V {#1-the-cog-that-declares-ats-v}

As primitivas do ATS-V residem em `core.architecture.types`. Sua
declaração `@arch_module(...)` e seus `mount`s reais em
`core/architecture/types.vr`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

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

`core.architecture.types` — como os módulos irmãos sob `core/architecture/`
(`mod`, `types`, `capability_ontology`, `mtac`, `counterfactual`,
`adjunction`, `yoneda`, `composition`, `corpus`, `phase`, `parse`) —
declara-se como `Lifecycle.Definition`, `Foundation.ZfcTwoInacc` e
`MsfsStratum.LFnd` (`anti_patterns` escreve `@arch_module(lifecycle = Lifecycle.Definition)`
e herda os padrões `Foundation.ZfcTwoInacc` e `MsfsStratum.LFnd`
de `Shape::default_for_unannotated()`). Essa disciplina de
autoatestação estende-se por toda a biblioteca padrão: **100%** dos
arquivos `.vr` com módulos sob `core/` carregam declarações
`@arch_module(...)`, impostas estruturalmente por
`pin_universal_arch_module_coverage_in_core` em
`crates/verum_kernel/tests/k_arch_v_alignment.rs`. O compilador
verifica essas declarações em cada módulo exatamente como verifica
qualquer outro cog anotado.

## 2. A disciplina — nenhuma escapatória privilegiada {#2-the-discipline-no-privileged-escape}

Não existe **nenhuma válvula de escape privilegiada**. O verificador de
tipos arquiteturais que valida código de aplicação também valida
`core.architecture.types` e seus módulos irmãos `core.architecture.*`.
Qualquer violação de forma nos módulos ATS-V da biblioteca padrão
emerge pelo mesmo pipeline de diagnósticos que o código de usuário.

Três consequências concretas:

1. **Honestidade de ciclo de vida em nível de definição.** Como
   `core.architecture.types` define tipos e funções auxiliares de dados
   puros em vez de reivindicar um teorema autônomo sobre um corpo de
   prova externo, ele declara `Lifecycle.Definition` (`[D]`) —
   alinhado à taxonomia CVE, na qual definições são construtivas e
   executáveis com verificação trivial.
2. **Consistência fundacional em relação aos mounts.** Sua declaração
   `Foundation.ZfcTwoInacc` é verificada em relação ao seu par montado
   (`core.io`), que também ocupa `ZfcTwoInacc`.
3. **Disciplina do grafo entre cogs.** Módulos a jusante em
   `core.architecture` — incluindo `anti_patterns`, `composition`,
   `corpus`, `phase`, `mtac`, `counterfactual`, `adjunction` e
   `yoneda` — montam `core.architecture.types` de forma limpa, sem
   ciclos (`AP-003`) nem regressões de ciclo de vida (`AP-009`).

## 3. Por que a autoaplicação é mais do que estética {#3-why-self-application-is-more-than-aesthetics}

Uma primitiva de que o próprio ATS-V precisa, mas que não consegue
expressar em sua própria superfície, sinalizaria um vocabulário
incompleto. A autoaplicação testa se as primitivas canônicas são
suficientes para descrever os próprios módulos do ATS-V.

Três verificações concretas:

### 3.1 Teste: o ATS-V consegue expressar seu próprio caráter fundacional? {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types` declara `Foundation.ZfcTwoInacc` e
`MsfsStratum.LFnd`. Nenhuma variante especial de fundação ou estrato é
necessária para tipar os próprios módulos do ATS-V.

### 3.2 Teste: o ATS-V consegue expressar sua própria disciplina de capacidades? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types` define tipos de dados puros e funções
auxiliares totais (`tier_tag`, `tier_compatible_with`, `lifecycle_rank`,
`stratum_is_admissible`, `foundation_directly_subsumed_by` e pinos de
solidez) sem expor ou exigir capacidades ambientais. Omitir `exposes`
e `requires` (assumindo por padrão listas vazias com sinalizadores de
presença não declarados em `CapabilityFieldPresence`) expressa isso
diretamente.

### 3.3 Teste: o ATS-V consegue expressar suas próprias regras de composição? {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types` monta `core.io` e é montado pelos demais
submódulos `core.architecture.*`. O grafo acíclico de composição padrão,
a compatibilidade fundacional e as regras de ordenação de ciclo de vida
tipam essas relações sem isenções.

## 4. Fundamentando a recursão sem circularidade {#4-the-recursion-grounded-by-lifecycle-theorem}

A autoaplicação seria circular se a solidez do verificador dependesse
de executar as próprias definições em Verum que estão sendo
verificadas. A recursão é fundamentada por duas fronteiras estruturais:

1. **`Lifecycle.Definition` evita alegações de prova circulares.**
   `core.architecture.types` declara `[D]` Definition em vez de um
   `[T]` Theorem autorreferencial não fundamentado. Seus pinos de
   solidez em dados puros (`lifecycle_rank_strict_order_holds`,
   `stratum_l_abs_unique_inadmissible`,
   `foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`)
   são funções totais decidíveis sobre essas definições.
2. **A base confiável do verificador é independente.** Os tipos de
   superfície do ATS-V residem em Verum (`core/architecture/*.vr`),
   enquanto o parser arquitetural, a álgebra de composição e o
   verificador de antipadrões são implementados em Rust em
   `crates/verum_kernel/src/arch*.rs`. O núcleo em Rust é
   auditável de forma independente, e os módulos em Verum espelham seus
   tipos.

A recursão é, portanto, de *autodescrição* (os módulos de superfície do
ATS-V carregam anotações ATS-V válidas verificadas pelo compilador), e
não de *bootstrapping* circular (o núcleo não depende do espelho em
Verum para validar a si mesmo).

## 5. A perspectiva das sete camadas CVE {#5-the-cve-seven-layer-perspective}

A autoaplicação é uma questão de CVE-L6: *o arcabouço satisfaz a
disciplina C-V-E quando aplicado a si mesmo?* Consulte
[CVE — higiene de articulação](./cve/articulation-hygiene.md)
para as regras de proibição de registro de L6.

Para `core.architecture.types` em `[D]` Definition:

- **C (Construtivo):** as primitivas e os auxiliares de dados puros são
  realizados diretamente como tipos e funções em Verum.
- **V (Verificável):** o módulo é verificado pelo ATS-V durante a
  compilação e fixado ao núcleo em Rust por testes de alinhamento.
- **E (Executável):** os tipos e as funções auxiliares de dados puros
  compilam e executam como código padrão da biblioteca padrão de Verum.

## 6. O registro na crônica de auditoria {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` percorre cada arquivo `.vr` anotado em
todo o projeto e em `core/`, constrói o grafo global de mounts entre
cogs, executa `check_all_anti_patterns` por cog e grava
`target/audit-reports/arch-corpus.json`. Cada entrada de cog em `cogs`
segue o esquema emitido por `audit_arch_corpus_with_format`:

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

O relatório envolvente registra `schema_version`, `kernel_version`,
`discipline` (`"ats_v_arch_corpus"`), `load_bearing` (`true` se e
somente se `total_violation_count == 0`), `annotated_cog_count`,
`total_violation_count`, `violations_by_code` e `cogs`. O relatório do
corpus trata `core.architecture.types` com exatamente o mesmo esquema e
as mesmas verificações de violação que qualquer outro cog anotado —
não há nenhum sinalizador especial de isenção.

## 7. O espelho no lado do núcleo {#7-the-kernel-side-mirror}

Os módulos `core.architecture.*` no lado Verum espelham os módulos em
Rust sob `crates/verum_kernel/src/arch*.rs` (`arch`, `arch_parse`,
`arch_anti_pattern`, `arch_composition`, `arch_corpus`, `arch_phase`,
`arch_mtac`, `arch_counterfactual`, `arch_adjunction`, `arch_yoneda`).
A suíte de alinhamento entre lados em
`crates/verum_kernel/tests/k_arch_v_alignment.rs` verifica elencos de
variantes, funções auxiliares, entradas da ontologia de capacidades e
nomes de axiomas de descarga do núcleo em ambos os lados.

O lado do núcleo é a *base confiável* que realiza a verificação
arquitetural; o lado Verum é a *superfície de autoaplicação* disponível
para bibliotecas Verum e ferramentas de auditoria. Qualquer divergência
entre os dois emerge como uma falha em `k_arch_v_alignment`.

## 8. O fechamento final {#8-the-final-closure}

A autoaplicação fecha a disciplina do arcabouço: cada cog anotado
declara seu `ModuleShape`, o núcleo verifica essa forma contra o
catálogo de antipadrões e as violações emergem como diagnósticos com
código RFC (`ATS-V-AP-NNN`). O ATS-V inclui seus próprios módulos da
biblioteca padrão nessa verificação, em vez de isentá-los.

## 9. Referências cruzadas {#9-cross-references}

- [Visão geral de Arquitetura como Tipos](./index.md) — o arcabouço
  aplicado ao código de usuário.
- [As oito primitivas arquiteturais](./primitives/overview.md) —
  o conjunto canônico exercitado pela autoaplicação.
- [CVE — higiene de articulação](./cve/articulation-hygiene.md) —
  a disciplina de proibição de registro de L6 que a autoaplicação
  satisfaz.
- [Protocolo de auditoria](./audit-protocol.md) — o fluxo de trabalho
  de auditoria e os relatórios de corpus.
