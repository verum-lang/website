---
sidebar_position: 32
title: verify
description: "API de verificação de primeira classe para código de usuário — incorpore a verificação interna do compilador em programas Verum como tipos ergonômicos, macros e consultas."
status: regression-only
locale: "pt-br"
canonicalId: "stdlib/verify"
canonicalSha256: "ba29310b6e06fe1d"
slug: "/pt-br/docs/stdlib/verify"
---

# `core.verify` — API de incorporação de verificação {#core-verify-verification-embedding-api}

`core.verify` é o ponto de entrada voltado ao usuário para incorporar
verificação em programas Verum. É o complemento na biblioteca padrão ao
pipeline interno de verificação do compilador (despacho SMT, extração de
provas, reprodução no núcleo e exportação de certificados).

## Filosofia de design {#design-philosophy}

O compilador é responsável pelo pipeline de verificação; este módulo
expõe uma API enxuta e ergonômica por cima para que o código de usuário
possa:

1. **Invocar verificação em nível de valor** — `assert_verified!(x > 0)`
   verifica em tempo de compilação sob a semântica `@verify(proof)`.
2. **Transportar testemunhas de status de verificação em tipos** —
   anotações `Verified<T>` / `Proven<P>` codificam "está provado que
   este valor satisfaz P".
3. **Consultar o nível / estratégia de verificação atual** — código de
   biblioteca que deva se comportar de forma diferente no nível de prova
   vs. no nível de tempo de execução pode ramificar com base nisso.
4. **Anexar diretivas de verificação em posição de valor** —
   `@verify(strategy)` / `@trigger(pattern)` / atributos composáveis a
   partir de código de usuário.

## Organização {#layout}

| Arquivo | O que contém |
|---|---|
| `mod.vr` | reexportações + superfície voltada ao usuário |
| `level.vr` | enum `VerificationLevel` + predicados conscientes do nível |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` + despacho de política e predicados de resultado |
| `certificate.vr` | certificados de prova (`Certificate`, `SerializedCertificate`) |
| `coherence.vr` | verificações de coerência de implementação (sobreposição, regra de órfãos) |
| `kernel_v0/` | declarações de regras de bootstrap e construtores de derivação verificados |
| `kernel_soundness/` | registro de metateoremas — provas de solidez das próprias regras do núcleo |
| `codegen_soundness/` | registro de metateoremas — provas de solidez das passagens de geração de código |
| `separation_soundness/` | registro de metateoremas — solidez da lógica de separação |
| `kernel_self_soundness/` | registro de metateoremas — autossolidez do núcleo |
| `proof_term_examples/` | corpus de termos de prova canônicos |

## Níveis de verificação {#verification-levels}

```verum
// Doze níveis em uma única escala ordinal, não quatro. Não há `Off`:
// `Runtime` (ν = 0) é o piso, e ele ainda verifica — dinamicamente.
public type VerificationLevel is
    | Runtime          // ν = 0     — verificação dinâmica
    | Static           // ν = 1     — fluxo de dados / CBGR / dobra de constantes
    | Fast             // ν = 2     — SMT limitado de único resolvedor
    | Formal           // ν = ω     — portfólio SMT completo
    | Proof            // ν = ω+1   — prova por táticas + reverificação no núcleo
    | Thorough         // ν = ω·2   — formal + obrigações de invariante
    | Reliable         // ν = ω·2+1 — minucioso + concordância entre resolvedores
    | Certified        // ν = ω·2+2 — confiável + exportação de certificado
    | CoherentStatic   // ν = ω·2+3 — certificado α + afirmação simbólica ε
    | CoherentRuntime  // ν = ω·2+4 — certificado α + monitor ε em tempo de execução
    | Coherent         // ν = ω·2+5 — verificação bidirecional α/ε
    | Synthesize;      // ν ≤ ω·3+1 — busca inversa em 𝔐
```

`Refinement` e `Termination` não são níveis — a verificação de
refinamento ocorre a partir de `Static` em diante, e as obrigações de
terminação chegam com `Thorough`.

O nível é definido na camada de manifesto (`[verification].level = "proof"`).
Não existe `current_level()` para lê-lo de volta a partir do código de
usuário; o que `core.verify.level` oferece em seu lugar é um conjunto de
predicados sobre um valor de nível que é PASSADO a uma biblioteca:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // o ordinal,
public fn nu_finite_offset(level: VerificationLevel) -> Int; // como ω·c + k
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` retorna `true` para `Runtime` e
`Static`. `Fast`, `Formal`, `Proof` e todas as demais estratégias de
prova ou coerentes exigem uma prova bem-sucedida. `is_stricter_than`
compara classificações ordinais; use `evaluate_attempt` para decidir o
que um determinado resultado de prova permite.

## Testemunhas em nível de tipo {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` codifica "um `Int` provado como `> 0`". A
testemunha é construída via `try_verify`, que despacha para o backend
SMT sob `@verify(proof)`. Programas que consomem argumentos
`Verified<...>` podem OMITIR verificações redundantes em tempo de
execução porque o tipo testemunha a propriedade.

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>` é uma testemunha fantasma de que `P` possui uma prova. O
termo de prova subjacente fica armazenado no cache de certificados;
`proof_term` o recupera para composição adicional; `replay` o reverifica
contra o núcleo confiável sem percorrer novamente o resolvedor SMT.

## API de tentativa de verificação {#verification-attempt-api}

```verum
// O que o PROVADOR encontrou:
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// O que o COMPILADOR deve fazer a respeito. Não é genérico, nem é um
// relatório da prova — é a decisão.
public type VerificationOutcome is
    | ElideCheck                    // provado; omitir a verificação em tempo de execução
    | EmitRuntimeCheck              // não provado; manter a verificação
    | FallbackWithWarning(Text)     // não provado; mantê-la e avisar
    | HardFail(Text);               // não provado, e o nível proíbe isso

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

Esses tipos e funções estão disponíveis por meio de `core.verify` e
`core.verify.attempt`. `ProofAttempt` registra o resultado do provador;
`evaluate_attempt` mapeia esse resultado e o nível fornecido para um
desfecho.

| Nível | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| Todas as demais estratégias, incluindo `Fast` e modos coerentes | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

Uma prova que falhou retém o motivo fornecido. Uma prova não tentada
recebe um diagnóstico explicando que nenhuma tentativa do resolvedor
ocorreu. Esta função de política não invoca um resolvedor nem verifica
uma prova; os chamadores fornecem o resultado da tentativa.

## Coerência {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

Estas espelham a imposição de coerência do compilador e são expostas
para ferramentas (regras de lint, integração com IDE) que precisam
consultar os mesmos registros.

## Cache de certificados {#certificate-cache}

```verum
public type Certificate is {
    proposition: Proposition,
    proof_term:  ProofTerm,
    strategy:    VerifyStrategy,
    metadata:    CertificateMetadata,
};

public fn save_certificate(c: &Certificate, path: &Text)
    -> Result<(), CertificateError>;
public fn load_certificate(path: &Text)
    -> Result<Certificate, CertificateError>;
```

Os certificados são endereçados por conteúdo pelo hash de seu termo de
prova e serializados para arquivamento / reprodução entre máquinas.
`load_certificate + Proven::replay` é a forma canônica de reverificar
uma prova no momento da implantação sem reexecutar o resolvedor SMT.

## Status {#status}

| Arquivo | Status | Observações |
|---|---|---|
| `mod.vr` | **não documentado** | reexportações — ainda sem suíte de conformidade |
| `level.vr` | **apenas regressão** | predicados conscientes do nível — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **não documentado** | `attempt_verify` estável; auxiliares de retentativa a definir — ainda sem suíte de conformidade |
| `certificate.vr` | **não documentado** | salvamento/carregamento completos + endereçamento por conteúdo — ainda sem suíte de conformidade |
| `coherence.vr` | **não verificado** | verificação de sobreposição + órfãos — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **não verificado** | modelo de regras de bootstrap com derivações opacas — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **não verificado** | registro de metateoremas (todas as provas de solidez registradas) — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **não documentado** | registro de metateoremas — ainda sem suíte de conformidade |
| `separation_soundness/` | **não documentado** | registro de metateoremas — ainda sem suíte de conformidade |
| `kernel_self_soundness/` | **não documentado** | provas de autossolidez — ainda sem suíte de conformidade |
| `proof_term_examples/` | **não documentado** | corpus canônico — ainda sem suíte de conformidade |

## Referência do lado do compilador {#compiler-side-reference}

`core.verify` expõe tipos ergonômicos + macros sobre o pipeline de
verificação do compilador. O pipeline em si é implementado em:

  * `crates/verum_smt/` — despacho de verificação formal agnóstico ao resolvedor
  * `crates/verum_kernel/` — núcleo confiável mínimo para reprodução de provas
  * `crates/verum_verification/` — geração de VCs, orquestração do núcleo
  * `crates/verum_compiler/src/phases/verification_phase.rs` — integração ao pipeline

Consulte `docs/verification/` para a especificação; `core.verify` é a
projeção visível em tempo de execução/biblioteca desse pipeline.
