---
sidebar_position: 9
title: "Shape — portador agregado"
description: "O registro Shape: o agregado de todas as primitivas arquiteturais declaradas por um cog. Leitura e escrita de shapes via @arch_module."
slug: "/pt-br/docs/architecture-types/primitives/shape"
locale: "pt-br"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape — portador agregado {#shape-aggregate-carrier}

Um **Shape** no ATS-V é o portador agregado — o registro de 13 campos
que armazena *todas* as primitivas arquiteturais que um cog declara,
empacotadas como um único valor tipado. O Shape é o que o verificador de
tipos arquiteturais lê, o que os portões de auditoria consomem e aquilo
sobre o qual a álgebra de composição do projeto raciocina.

Se você ler apenas um aprofundamento do ATS-V, este é o que amarra
todos os outros — ele conecta todas as primitivas entre si.

## 1. O registro Shape {#1-the-shape-record}

O portador da biblioteca padrão é `core.architecture.types.ModuleShape`.
O compilador usa `verum_kernel::arch::Shape`. Ambos mantêm a presença de
campos de capacidade separadamente das listas de capacidades armazenadas
e carregam todos os 13 campos em sincronia:

| Campo | Tipo | O que carrega |
|-------|------|---------------|
| `exposes` | `List<Capability>` | Capacidades oferecidas a outros componentes |
| `requires` | `List<Capability>` | Capacidades exigidas restringidas contra inferência de uso do corpo |
| `capability_fields` | `CapabilityFieldPresence` | Se `requires` e `exposes` foram declarados pelo autor, incluindo listas vazias |
| `preserves` | `List<BoundaryInvariant>` | Invariantes de fronteira que o cog declara honrar |
| `consumes` | `List<Text>` | Entradas limitadas de gasto de recursos (`<resource>/<positive_int> <unit>`) |
| `at_tier` | `Tier` | Posicionamento de execução |
| `foundation` | `Foundation` | Perfil metateórico |
| `stratum` | `MsfsStratum` | Estrato de admissibilidade lógica |
| `cve_closure` | `CveClosure` | Tripla de descarga C / V / E |
| `lifecycle` | `Lifecycle` | Estado de amadurecimento CVE de 7 símbolos |
| `composes_with` | `List<Text>` | Nomes dos cogs pares de composição de saída |
| `strict` | `Bool` | Se regras de análise sintática e antipadrões em modo estrito se aplicam |
| `declarations` | `Maybe<ShapeDeclarations>` | Declarações CVE opcionais (`purpose`, `substrate`, `anchoring`, `e_sense`, `self_reference`) |

A oitava primitiva do ATS-V — *Boundary* (`core.architecture.types.Boundary`) —
emparelha `preserves` em `ModuleShape` com os tipos de mensagem do cog
(`messages_in`, `messages_out`), `capability_handoff`, `wire_encoding` e
`physical_layer`.

## 2. A tripla CveClosure {#2-the-cveclosure-triple}

`ModuleShape.cve_closure` resume as citações de descarga no eixo CVE do
cog como um registro:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Três campos, cada um com tipo `Maybe`:

- **`constructive`** — `Maybe.Some(path)` nomeando a função ou construtor
  que produz a testemunha construtiva; `Maybe.None` se ausente.
- **`verifiable_strategy`** — `Maybe.Some(strategy)` selecionando um dos
  nove degraus ordenados de `VerifyStrategy` (`Runtime`, `Static`,
  `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
  `Synthesize`) da
  [escada de verificação](../../verification/gradual-verification.md);
  `Maybe.None` caso contrário.
- **`executable`** — `Maybe.Some(entry_or_command)` nomeando o ponto de
  entrada executável ou o comando de compilação/auditoria; `Maybe.None`
  caso contrário.

Dentro de `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
aceita tanto a grafia de registro `cve_closure: CveClosure { ... }` quanto
os três campos planos `cve_closure_C`, `cve_closure_V_strategy` e
`cve_closure_E`. Os auxiliares `cve_closure_degree(cve) -> Int` (0..=3)
e `cve_closure_is_fully_closed(cve) -> Bool` inspecionam a tripla
diretamente. A ausência de qualquer eixo no modo `strict: true` ou em um
cog `Lifecycle.Theorem(...)` dispara
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010).

## 3. A flag strict {#3-the-strict-flag}

`ModuleShape.strict: Bool` controla a imposição arquitetural estrita.
Padrão: `false`.

No modo `strict: true`:

- **Fechamento CVE em tempo de análise sintática**: `parse_arch_module`
  exige todos os três campos de fechamento CVE (`cve_closure_C`,
  `cve_closure_V_strategy`, `cve_closure_E`, ou um `cve_closure: CveClosure { ... }`
  completo); omitir qualquer um deles gera `ArchParseError.MissingRequired`.
- **Estado transitório proibido**: `Lifecycle.Interpretation` é rejeitado
  via [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).
- **Declarações CVE obrigatórias**: omitir `declarations.purpose` dispara
  [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037);
  para `Lifecycle.Theorem(...)`, omitir `declarations.substrate` dispara
  [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).
- **Promoção de severidade**: quatro verificações que emitem `Warning` no
  modo flexível — `AP-001 CapabilityEscalation`,
  `AP-034 HypothesisWithoutMaturationPlan`, `AP-039 AnchoringOverextension`
  e `AP-040 SelfReferenceWithoutOperator` — escalam para `Error`.

`strict: true` é a configuração recomendada para cogs maduros em
produção; bases de código podem habilitá-la incrementalmente um cog por
vez.

## 4. O atributo `@arch_module(...)` — superfície completa {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

No modo flexível, todo campo é opcional e assume por padrão
`shape_default_for_unannotated()` (núcleo `verum_kernel::arch::Shape::default_for_unannotated()`):

| Campo | Padrão |
|-------|--------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | Restrição omitida (`capability_fields.exposes == false`); lista armazenada `[]` |
| `requires` | Restrição omitida (`capability_fields.requires == false`); lista armazenada `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]` (nenhum par de composição de saída declarado) |
| `cve_closure` | todos `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` fixa os 13
nomes de campos base do atributo (`exposes`, `requires`, `preserves`,
`consumes`, `at_tier`, `foundation`, `stratum`, `lifecycle`,
`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`,
`composes_with`, `strict`), e `parse_arch_module` aceita adicionalmente
os campos de registro `cve_closure` e `declarations`. Repetir o nome de
um campo ou anexar dois atributos `@arch_module` a uma mesma fronteira de
módulo falha em `parse_arch_module` com `ArchParseError.DuplicateDeclaration`
(um erro do analisador no lado do núcleo).

O analisador sintático preserva se cada campo de capacidade estava
presente. Um `requires: []` explícito restringe as capacidades exigidas
ao conjunto vazio; omitir o campo não faz tal afirmação. `exposes`
possui sua própria flag de presença. O portador `ModuleShape` em Verum
mantém ambas as flags em `capability_fields`; uma lista inferida não se
torna intenção declarada pelo autor.

Um cog sem `@arch_module(...)` passa nas verificações arquiteturais de
forma vacante, e `verum audit --arch-coverage` o relata como uma lacuna
de cobertura de anotação.

## 5. Como o Shape é verificado {#5-how-the-shape-is-checked}

A fase ATS-V (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`
chamando `verum_kernel::arch_phase::run_arch_phase_one_with`) verifica
o Shape em relação ao corpo do cog e ao registro de pares em cinco
estágios:

1. **Análise sintática de atributos.** `parse_arch_module` valida cada
   nome de campo (`UnknownField` com sugestão de grafia), formato de
   valor (`InvalidValue`), grafia de variante (`UnknownVariant`),
   unicidade (`DuplicateDeclaration`) e presença CVE em modo estrito
   (`MissingRequired`).
2. **Corpo contra Shape.** A inferência transitiva de capacidades
   baseada em linhas compara as capacidades inferidas do corpo com uma
   restrição `requires` explicitamente declarada pelo autor
   (`AP-001 CapabilityEscalation`). Um `requires` omitido permanece
   irrestrito; `exposes` descreve uma superfície oferecida e nunca
   amplia as permissões do corpo. Chamadas não resolvidas permanecem
   visíveis em vez de serem adivinhadas. AT-5 valida o formato de
   `consumes` (`<resource>/<positive_int> <unit>` com
   `unit ∈ {bytes, ops, ms, ns}`, caso contrário `AP-025 DeclarationDrift`),
   e os coletores de honestidade de provas verificam `AP-041`..`AP-046`.
3. **Verificações entre cogs pares e transitivas.** Os pares resolvidos
   em `composes_with` e o registro de shapes da sessão alimentam
   `AP-004` (mistura de níveis), `AP-005` / `AP-019`
   (compatibilidade de fundação direta e transitiva), `AP-009` / `AP-024`
   (ordenação de ciclo de vida direta e transitiva), `AP-026`
   (construções de corpo de fundação estrangeira em `phase_ats_v`) e
   `AP-033` (citações retratadas). A detecção de ciclos (`AP-003`)
   executa em `verum audit --arch-corpus` sobre arestas `mount`
   resolvidas (ainda não conectada a `phase_ats_v`).
4. **Fechamento CVE e higiene de articulação.** `AP-010` verifica a
   completude do fechamento CVE (incondicionalmente para
   `Lifecycle.Theorem`, e para todos os cogs `strict: true`); em
   `phase_ats_v`, `AP-034` (atualmente disparando em todo
   `Lifecycle.Hypothesis` porque `@plan` não está conectado),
   `AP-035` (`strict: true`), `AP-037` (`Purpose`) e `AP-038`
   (`CognitiveSubstrate`) executam diretamente, enquanto `AP-036`
   (`observer_role_register_mismatches`), `AP-039` (fundações não-CHL) e
   `AP-040` (`self_module_path`) residem em
   `verum_kernel::arch_anti_pattern` e ainda não são preenchidos por
   `phase_ats_v`.
5. **Estrato e honestidade de provas.** `AP-011` rejeita
   `MsfsStratum.LAbs`, e `AP-041`..`AP-046` rejeitam contratos vazios,
   admissões silenciosas, testemunhas `Bool` puras, testemunhas de
   não-vacuidade ausentes, axiomas não certificados e ausência de
   controles negativos.

Cada violação carrega um código RFC estável `ATS-V-AP-NNN`, uma mensagem
para humanos e uma correção sugerida.

## 6. Lendo os Shapes de um projeto {#6-reading-a-project-s-shapes}

Quatro superfícies de CLI inspecionam Shapes em arquivos individuais e
em corpora inteiros:

- **`verum arch query --at FILE [--json]`** — imprime linhas de
  capacidade inferidas, a restrição `requires` declarada pelo autor,
  `exposes`, escalações, direitos mortos (`dead_rights`) e chamadas
  locais não resolvidas.
- **`verum arch check FILE [--strict] [--format json]`** — executa a
  fase ATS-V em um arquivo `.vr`.
- **`verum audit --arch-coverage`** — relata a densidade de adoção de
  `@arch_module(...)` nos arquivos `.vr` em
  `target/audit-reports/arch-coverage.json`.
- **`verum audit --arch-corpus [--format json]`** — percorre todos os
  cogs anotados, executa a análise entre cogs e grava
  `target/audit-reports/arch-corpus.json`:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. Acesso programático {#7-programmatic-access}

Ambos os lados expõem acessores alinhados (fixados por
[`cross-side-pin`](../cross-side-pin.md)):

**Lado do núcleo (`verum_kernel::arch::Shape`):**

- `Shape::default_for_unannotated()` — constrói o shape de linha de base
  não anotado.
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —
  `Some(&[])` quando `requires: []` foi explicitamente declarado; `None`
  quando omitido.
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —
  restrição `exposes` declarada pelo autor (nunca concede uso ao corpo).
- `shape.lifecycle.meta()`, `.cve_glyph()`, `.tag()`, `.rank()`,
  `.is_mature_corpus_forbidden()` — projeções de ciclo de vida.

**Lado Verum (`core.architecture.types`):**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`, `lifecycle_cve_glyph`, `lifecycle_rank`,
  `lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`, `cve_closure_is_fully_closed`
- `capability_tag`, `foundation_tag`, `stratum_tag`, `tier_tag`

Ferramentas que consomem relatórios de auditoria devem usar esses
acessores em vez de rederivar strings de marcação ou postos.

## 8. Apagamento de Shape e inspeção de manifesto AOT {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` é verificado estaticamente em tempo de compilação — **não
há representação por chamada em tempo de execução** e há zero sobrecarga
de despacho em tempo de execução nas chamadas de função.

Para auditoria da cadeia de suprimentos sem arquivos-fonte, o gerador
de código AOT (`verum_codegen`) incorpora um manifesto JSON somente
leitura `VERUM_SHAPE_MANIFEST_v1` (`schema_version`, `tool_version`,
módulos fixados e superfície de capacidades inferida) em uma seção
dedicada dos binários AOT compilados. Inspecione qualquer binário AOT
compilado diretamente com:

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

Isso permite aos auditores verificar o que um artefato compilado
declarou e quais capacidades foram inferidas a partir dele sem precisar
dos arquivos-fonte `.vr` originais, mantendo zero sobrecarga de
execução por chamada.

## 9. Referências cruzadas {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — as sete primitivas tipadas que Shape agrega.
- [Primitivas CVE](./cve.md) — `ShapeDeclarations` e `CveClosure`.
- [Primitivas de Corpus](./corpus.md) — invariantes entre cogs sobre Shapes.
- [Visão geral de CVE](../cve/overview.md) — o arcabouço subjacente à
  tripla CveClosure.
- [Visão geral de antipadrões](../anti-patterns/overview.md) — os 46
  padrões (`AP-001`..`AP-046`) que consomem Shapes.
- [Protocolo de auditoria](../audit-protocol.md) — o executor de portões.
- [Três eixos ortogonais](../orthogonality.md) — capacidade vs
  propriedade vs contexto.
