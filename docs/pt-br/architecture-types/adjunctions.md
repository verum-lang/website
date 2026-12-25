---
sidebar_position: 12
title: "Adjunções arquiteturais"
description: "Quatro adjunções canônicas que o analisador reconhece em refatorações arquiteturais: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/pt-br/docs/architecture-types/adjunctions"
locale: "pt-br"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# Adjunções arquiteturais {#architectural-adjunctions}

Uma **adjunção** no sentido arquitetural é um par de funtores de
refatoração `(F, G)` com `F: Old → New` ⊣ `G: New → Old` — uma
transformação direta pareada com sua contraparte inversa e uma testemunha
explícita de quais proposições são preservadas e ganhas. O analisador de
adjunções do ATS-V reconhece quatro pares canônicos a partir de formatos
de módulo antes/depois (além de adjunções personalizadas declaradas pelo
usuário) e verifica as declarações de preservação e ganho em ambos os
formatos.

O analisador é implementado no lado do núcleo em
`crates/verum_kernel/src/arch_adjunction.rs` com um espelho de dados no
lado de Verum em `core/architecture/adjunction.vr`, e é exercitado pela
porta de auditoria `verum audit --adjunctions`.

## 1. As quatro adjunções canônicas {#1-the-four-canonical-adjunctions}

| Adjunto à esquerda (`Forward`) | Adjunto à direita (`Backward`) | Reconhecedor de delta de formato (na direção `Forward`) |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `after.exposes.len() <= before.exposes.len()` com `foundation` e `stratum` inalterados |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

Quando `direction` é `RefactoringDirection.Backward`, o classificador troca
`(before_shape, after_shape)` antes de executar os reconhecedores, de modo
que ambas as pernas de um par adjunto mapeiem para a mesma variante de
`CanonicalAdjunction`. Os reconhecedores são testados em ordem de
precedência: `StrengthenWeaken`, `DecomposeCompose`, `InlineExtract`,
`SpecialiseGeneralise` e, por fim, `CustomAdjunction(name)` quando nenhum
dos quatro deltas canônicos corresponde.

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. Cobertura de preservação e ganho {#2-preservation-and-gain-coverage}

Cada `Refactoring` pareia valores `ModuleShape` de antes/depois com uma
`AdjunctionWitness` (de `core.architecture.mtac`):

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

Para cada refatoração, `analyze_refactoring` executa quatro verificações:

1. **Classificação** — inspeciona o delta de formato antes/depois para
   selecionar uma `CanonicalAdjunction` (ou marcador personalizado).
2. **Verificação do par adjunto** — verifica a igualdade estrutural
   espelhada de `(forward_name, backward_name)` sob `is_adjoint_of`
   (`a.forward_name == b.backward_name && a.backward_name == b.forward_name`).
   A falha produz `AdjunctionVerdict.BrokenAdjointPair`.
3. **Cobertura de preservação (`PreservedCoverage`)** — verifica cada
   `ArchProposition` em `witness.preserved` contra `before_shape` e
   `after_shape`:
   - `FoundationStable` exige `before.foundation == after.foundation`.
   - `PublicApiUnchanged` exige `before.exposes == after.exposes`.
   - `HasCapability` e proposições personalizadas exigem que a proposição
     seja válida em ambos os formatos (`held_before && held_after`).
   Se qualquer proposição declarada como preservada falhar, o veredicto é
   `AdjunctionVerdict.PreservationFailure`.
4. **Cobertura de ganho (`GainedCoverage`)** — verifica cada
   `ArchProposition` em `witness.gained`, exigindo
   `!held_before && held_after`. Se qualquer ganho declarado já era
   verdadeiro antes ou falhar em valer depois, o veredicto é
   `AdjunctionVerdict.GainClaimFailure`.

Quando todas as verificações passam, o veredicto é
`AdjunctionVerdict.Accepted` com uma lista `diagnostics` vazia.

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

A adjunção Inline / Extract rastreia a redução do grau de composição:

- **Inline** (`Forward`) — absorve cogs auxiliares no chamador para que
  `after.composes_with` encolha (`after.composes_with.len() < before.composes_with.len()`).
- **Extract** (`Backward`) — separa lógica em cogs auxiliares para que
  `composes_with` cresça de volta para a lista de parceiros extraídos.

**Testemunha típica**: `forward_name: "inline"`, `backward_name: "extract"`,
com `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`.

**Exemplo prático**:

```verum
// ANTES — o chamador compõe com my_app.format.user
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// DEPOIS — auxiliar integrado (inlined) em my_app.dashboard
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

Como `composes_with` encolheu de um parceiro para zero enquanto
`foundation` e `exposes` permaneceram idênticos, o analisador classifica o
movimento como `InlineExtract` (`inline_extract`) e retorna `Accepted`:

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

A adjunção Specialise / Generalise rastreia o estreitamento de interface sob
uma fundação e um estrato estáveis:

- **Specialise** (`Forward`) — mantém ou estreita `exposes`
  (`after.exposes.len() <= before.exposes.len()`) enquanto `foundation` e
  `stratum` permanecem inalterados (e as contagens de `preserves` /
  `composes_with` não acionam um reconhecedor de maior precedência).
- **Generalise** (`Backward`) — amplia `exposes` de volta para a
  superfície de capacidade mais geral sob os mesmos `foundation` e
  `stratum`.

Como `SpecialiseGeneralise` fica após `StrengthenWeaken`,
`DecomposeCompose` e `InlineExtract` na precedência do classificador, um
movimento que também altera `preserves` ou `composes_with` é classificado
sob o delta estrutural mais específico.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

A adjunção Decompose / Compose rastreia a divisão e a fusão de módulos:

- **Decompose** (`Forward`) — divide um cog em sub-cogs de modo que
  `after.composes_with.len() > before.composes_with.len()`.
- **Compose** (`Backward`) — funde sub-cogs de volta, revertendo o aumento
  no grau de composição.

Ao executar a perna `Backward` (Compose), o classificador troca
`(before_shape, after_shape)` antes de testar o delta de formato, de modo
que tanto a divisão quanto sua fusão inversa são classificadas como
`DecomposeCompose` (`decompose_compose`).

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

A adjunção Strengthen / Weaken rastreia invariantes de fronteira
declarados em `ModuleShape.preserves`:

- **Strengthen** (`Forward`) — adiciona uma ou mais entradas
  `BoundaryInvariant` a `preserves`
  (`after.preserves.len() > before.preserves.len()`, como adicionar
  `BoundaryInvariant.AllOrNothing` ou
  `BoundaryInvariant.AuthenticatedFirst`).
- **Weaken** (`Backward`) — remove invariantes declarados de `preserves`.

`StrengthenWeaken` tem a precedência mais alta em `classify_refactoring`.
Assim como os outros três pares canônicos, é avaliado por meio do mesmo
`AdjunctionVerdict` de quatro ramos (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`): enfraquecer um formato enquanto
se declara uma proposição não preservada em `witness.preserved` produz
`PreservationFailure`.

## 7. A saída da porta de auditoria {#7-the-audit-gate-output}

`verum audit --adjunctions` executa uma bateria de verificação de seis
entradas cobrindo cada um dos quatro reconhecedores canônicos
(`inline_extract`, `specialise_generalise`, `decompose_compose`,
`strengthen_weaken`), um controle negativo (`preservation_failure_pin`, no
qual `foundation` deriva de `ZfcTwoInacc` para `Hott` sob
`FoundationStable` e DEVE produzir `preservation_failure`) e um pino de
composição de cadeia em dois passos (`chain_composition`). Ele grava
`target/audit-reports/adjunctions.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

O comando é bem-sucedido (`load_bearing: true`) se e somente se cada pino
na bateria corresponder à sua classificação canônica ou veredicto
esperados, incluindo o controle negativo `preservation_failure_pin`. Se
qualquer pino falhar, o comando sai com código diferente de zero.

## 8. Cadeias de adjunções {#8-adjunction-chains}

Adjunções se compõem sequencialmente: se `F ⊣ G` e `F' ⊣ G'`, então
`(F ∘ F') ⊣ (G' ∘ G)`. Uma sequência de múltiplos passos é representada por
`RefactoringChain` e analisada por `analyze_chain`:

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

`chain_accepted` é `true` se e somente se `step_analyses` for **não
vazia** e o veredicto de cada passo for `AdjunctionVerdict.Accepted`.
Cadeias vazias são rejeitadas (`empty_chain_rejected_pin`) para que a
ausência de passos não possa passar como uma cadeia válida.

## 9. Por que isso importa {#9-why-this-matters}

Tornar as refatorações transformações tipadas explícitas transforma
mudanças arquiteturais em artefatos verificáveis:

1. **Declarações de preservação são testadas contra os formatos.** Uma
   refatoração que declara `FoundationStable` ou `PublicApiUnchanged`
   enquanto altera `foundation` ou a superfície `exposes` do módulo falha
   com `PreservationFailure`.
2. **Declarações de ganho não podem ser vacuas.** Uma refatoração que
   declara ganhar uma capacidade (`HasCapability`) só passa se a capacidade
   estava ausente antes e presente depois; caso contrário, falha com
   `GainClaimFailure`.
3. **Mudanças unidirecionais são sinalizadas.** Refatorações declaradas
   sem uma contraparte adjunta correspondente aparecem como
   [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029).

## 10. Referências cruzadas {#10-cross-references}

- [Raciocínio contrafactual](./counterfactual.md) — avaliação não
  destrutiva de proposições arquiteturais em formatos alternativos.
- [MTAC](./mtac.md) — `AdjunctionWitness`, `ArchProposition` e as
  primitivas modal-temporais compartilhadas com o analisador de adjunções.
- [Protocolo de auditoria](./audit-protocol.md) — o executor da porta
  `--adjunctions`.
- [Visão geral dos antipadrões](./anti-patterns/overview.md) — o catálogo
  de 46 padrões incluindo `AP-029 MissedAdjoint`.
