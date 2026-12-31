---
sidebar_position: 32
title: verify
description: Níveis de verificação gradual, despacho de políticas de tentativa de prova, inspeção de envelopes de certificado, certificados de coerência AC/OC e inventários de solidez do núcleo.
status: partial
status_detail: "Testes de conformidade do interpretador passam em core-tests/verify/{level, attempt, certificate, coherence}, core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems} e core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*}, cobrindo todas as doze variantes de VerificationLevel, despacho de política de ProofAttempt, validação de CertificateSummary, certificados de coerência AC/OC, o esquema abstrato de solidez do núcleo e os termos, derivações, regras de tipagem e auxiliares de lemas de descarga do bootstrap kernel_v0. Módulos de axiomas de descarga do núcleo e a paridade com AOT nativo são acompanhados separadamente."
locale: "pt-br"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/pt-br/docs/stdlib/verify"
---

# `core.verify` — Política de verificação, certificados e inventários de solidez {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify` é o complemento na biblioteca padrão no Anel 4 (`language-services`
em `core/rings.toml`) para o pipeline de verificação de propriedade do compilador
do Verum. Ele se divide claramente em duas superfícies:

1. **Superfície de política e certificados voltada ao usuário** — reexportada na
   raiz guarda-chuva `core.verify.*`:
   - `core.verify.level`: a escada de verificação gradual de 12 níveis, projeção
     ordinal e predicados de capacidade.
   - `core.verify.attempt`: despacho de política `ProofAttempt` e
     `VerificationOutcome` correspondente à tabela de elisão de verificações do compilador.
   - `core.verify.certificate`: inspeção somente leitura do envelope
     `CertificateSummary` e validação de esquema.
   - `core.verify.coherence`: certificados de coerência operacional α-cert ⟺ ε-cert
     (`CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`,
     `IdentityCoherenceCert`).
2. **Superfície metateórica e de atestação de solidez** — montada explicitamente por
   caminho qualificado para manter o espaço de nomes voltado ao usuário desimpedido:
   - `core.verify.kernel_soundness`: inventário abstrato de esquema do núcleo de 38 regras.
   - `core.verify.kernel_v0`: modelo bootstrap do Cálculo das Construções (CoC)
     e lista de auditoria de 10 regras.
   - `core.verify.kernel_self_soundness`: axiomas de descarga da torre de reflexão predicativa.
   - `core.verify.codegen_soundness`: seis axiomas de descarga de simulação de passos do compilador.
   - `core.verify.separation_soundness`: axioma de descarga de alinhamento da superfície de lógica de separação.

## Escolhendo um módulo de verificação {#choosing-a-verification-module}

| Necessidade | Use | Módulo |
| --- | --- | --- |
| Analisar, comparar e renderizar os 12 níveis de verificação gradual (`Runtime`..`Synthesize`) | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level` (reexportado em `core.verify`) |
| Avaliar a política de elisão de verificações para um `ProofAttempt` frente a um nível-alvo | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt` (reexportado em `core.verify`) |
| Inspecionar e validar o esquema de envelopes de certificados de prova emitidos | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate` (reexportado em `core.verify`) |
| Verificar testemunhas operacionais de coerência α-cert ⟺ ε-cert | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence` (reexportado em `core.verify`) |
| Auditar listas de regras do núcleo, termos bootstrap CoC ou axiomas de descarga | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | Submódulos qualificados `core.verify.*` |
| Redigir teoremas formais, termos de prova ou combinadores lógicos diretamente | [`core.proof`](./proof) ou [`core.logic`](./logic) | Módulos irmãos de métodos formais |

## Mapeando níveis para atributos e modos de CLI {#level-attribute-mapping}

| Anotação `@verify(...)` | `core.verify.level.VerificationLevel` | `verum verify --mode` | Garantia |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | Apenas verificações de asserção em tempo de execução |
| `@verify(static)` | `Static` | `proof` | Descarga sintática / de fluxo de dados rápida sem SMT pesado |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof` (padrão) | Verificação SMT padrão de refinamentos e contratos |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | Tempo limite estendido, corrida de portfólio, terminação e invariantes |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | Obrigações com validação cruzada + certificados de prova reverificados pelo núcleo |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | Coerência operacional AC/OC (α-cert ⟺ ε-cert simbólico/em tempo de execução/bidirecional) |
| `@verify(synthesize)` | `Synthesize` | `proof` | Síntese de testemunhas (limite superior modalmente ortogonal) |

:::note{title="Superfície de política e atestação, não um resolvedor em tempo de execução"}
O compilador é responsável pela resolução SMT, extração de provas, reprodução
no núcleo e assinatura de certificados. As funções em `core.verify` operam
sobre valores puros de política e metadados entregues ao código de biblioteca:
chamar `evaluate_attempt`, `validate_schema` ou
`verify_alpha_epsilon_correspondence` não invoca um resolvedor SMT nem forja um
traço de prova verificado pelo núcleo.
:::

## Início rápido {#quick-start}

```verum
mount core.verify.{
    VerificationLevel, ProofAttempt, VerificationOutcome,
    CertificateSummary,
    parse_level, nu_render, is_stricter_than,
    evaluate_attempt, requires_runtime_check,
    validate_schema,
};
mount core.verify.certificate.CERTIFICATE_SCHEMA_VERSION_MAX;

fn main() {
    let level = parse_level("certified").unwrap();
    assert_eq(nu_render(level), "ω·2+2");
    assert(is_stricter_than(level, VerificationLevel.Formal));

    let outcome = evaluate_attempt(level, ProofAttempt.Proven);
    assert(outcome is VerificationOutcome.ElideCheck);
    assert(!requires_runtime_check(outcome));

    let failed = evaluate_attempt(
        VerificationLevel.Static,
        ProofAttempt.Failed("solver timeout"),
    );
    assert(requires_runtime_check(failed));

    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-1",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "certified"), ("timeout_ms", "30000")],
    };
    assert(validate_schema(cert));
    print(f"verify ok: {nu_render(level)}\n");
}
```

## Mapa de módulos {#module-map}

| Submódulo | Reexportado em `core.verify`? | Papel |
|---|---|---|
| `core.verify.level` | Sim | `VerificationLevel` com 12 variantes, projeção ordinal, análise sintática e predicados de capacidade |
| `core.verify.attempt` | Sim | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt` e predicados de desfecho |
| `core.verify.certificate` | Sim | `CERTIFICATE_SCHEMA_VERSION_MAX`, `CertificateSummary`, `validate_schema`, busca de metadados |
| `core.verify.coherence` | Sim | Protocolo de coerência α-cert ⟺ ε-cert, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | Não (montagem qualificada) | Inventário `KernelRule` de 38 regras, classificação `LemmaStatus` e consultas de censo |
| `core.verify.kernel_v0` | Não (montagem qualificada) | Modelo bootstrap CoC de 5 construtores (`CoreTerm`, `Context`, `Derivation`, `DefinitionalEquality`) e `soundness_roster()` |
| `core.verify.kernel_self_soundness` | Não (montagem qualificada) | Axiomas `@kernel_discharge` da torre de reflexão predicativa |
| `core.verify.codegen_soundness` | Não (montagem qualificada) | Seis axiomas `@kernel_discharge` de simulação de passos de geração de código |
| `core.verify.separation_soundness` | Não (montagem qualificada) | Axioma `@kernel_discharge` de alinhamento de superfície `.vr` ↔ núcleo da lógica de separação |

---

## Níveis de verificação {#verification-levels}

`core.verify.level` define doze estratégias de descarga ordenadas estritamente ao
longo de uma escada ordinal contável $\nu = \omega \cdot c + k$. Não existe nível `Off`:
`Runtime` ($\nu = 0$) é o piso e mantém verificações dinâmicas. `Refinement` e
`Termination` não são níveis separados — verificações de refinamento começam em `Static`, e
obrigações de terminação/invariante entram em `Thorough`.

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — verificação dinâmica
    | Static           // ν = 1     — fluxo de dados / CBGR / dobramento de constantes
    | Fast             // ν = 2     — SMT limitado com resolvedor único
    | Formal           // ν = ω     — portfólio SMT completo
    | Proof            // ν = ω+1   — prova por táticas + reverificação no núcleo
    | Thorough         // ν = ω·2   — formal + obrigações de invariantes
    | Reliable         // ν = ω·2+1 — thorough + consenso entre resolvedores
    | Certified        // ν = ω·2+2 — reliable + exportação de certificado
    | CoherentStatic   // ν = ω·2+3 — α-cert + afirmação ε simbólica
    | CoherentRuntime  // ν = ω·2+4 — α-cert + monitor ε em tempo de execução
    | Coherent         // ν = ω·2+5 — verificação bidirecional α/ε
    | Synthesize;      // ν ≤ ω·3+1 — busca inversa no espaço de síntese
```

`VerificationLevel` implementa `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`
(renderiza a string canônica da anotação) e `Debug` (renderiza o nome da variante).

### Escada ordinal e matriz de capacidades {#ordinal-ladder-and-capability-matrix}

| Variante | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
|---|---|---:|---:|---|---|---|---|---|
| `Runtime` | `"runtime"` | 0 | 0 | `"0"` | `false` | `true` | `false` | `false` |
| `Static` | `"static"` | 0 | 1 | `"1"` | `true` | `true` | `false` | `false` |
| `Fast` | `"fast"` | 0 | 2 | `"2"` | `true` | `false` | `false` | `false` |
| `Formal` | `"formal"` | 1 | 0 | `"ω"` | `true` | `false` | `false` | `false` |
| `Proof` | `"proof"` | 1 | 1 | `"ω+1"` | `true` | `false` | `true` | `false` |
| `Thorough` | `"thorough"` | 2 | 0 | `"ω·2"` | `true` | `false` | `false` | `false` |
| `Reliable` | `"reliable"` | 2 | 1 | `"ω·2+1"` | `true` | `false` | `true` | `false` |
| `Certified` | `"certified"` | 2 | 2 | `"ω·2+2"` | `true` | `false` | `true` | `false` |
| `CoherentStatic` | `"coherent_static"` | 2 | 3 | `"ω·2+3"` | `true` | `false` | `false` | `true` |
| `CoherentRuntime` | `"coherent_runtime"` | 2 | 4 | `"ω·2+4"` | `true` | `false` | `false` | `true` |
| `Coherent` | `"coherent"` | 2 | 5 | `"ω·2+5"` | `true` | `false` | `true` | `true` |
| `Synthesize` | `"synthesize"` | 3 | 1 | `"ω·3+1"` | `true` | `false` | `true` | `false` |

### Funções de consulta de nível {#level-query-functions}

Os níveis de verificação de um projeto são configurados em `Verum.toml` ou por
meio de atributos `@verify(<strategy>)` em vez de serem lidos de um estado global ambiente;
`core.verify.level` expõe funções puras sobre um `VerificationLevel` fornecido:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;
public fn nu_finite_offset(level: VerificationLevel) -> Int;
public fn nu_render(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(level: VerificationLevel, other: VerificationLevel) -> Bool;
```

- `parse_level` diferencia maiúsculas de minúsculas e retorna `Maybe.None` para
  strings não reconhecidas.
- `is_stricter_than(a, b)` compara pares ordinais lexicograficamente em
  `(nu_omega_coeff, nu_finite_offset)`.
- `allows_runtime_fallback` retorna `true` apenas para `Runtime` e `Static`;
  `Fast` e todos os níveis mais fortes exigem uma prova bem-sucedida.

---

## Despacho de tentativa de prova (`core.verify.attempt`) {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt` espelha `verum_verification::level` para que ferramentas e
bibliotecas de usuário possam aplicar exatamente a mesma política de elisão de
verificações e falha que o compilador.

```verum
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

public type VerificationOutcome is
    | ElideCheck
    | EmitRuntimeCheck
    | FallbackWithWarning(Text)
    | HardFail(Text);

public fn evaluate_attempt(
    level: VerificationLevel,
    attempt: ProofAttempt,
) -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

### Tabela de decisão de política {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| `Fast` até `Synthesize` (incluindo estratégias coerentes) | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` retorna `true` para `EmitRuntimeCheck` e
  `FallbackWithWarning(_)`, e `false` para `ElideCheck` e `HardFail(_)`.
- `is_hard_failure` retorna `true` apenas para `HardFail(_)`.
- `is_warning` retorna `true` apenas para `FallbackWithWarning(_)`.
- Tanto `ProofAttempt` quanto `VerificationOutcome` implementam `PartialEq`, `Eq`,
  `Clone` e `Debug`.

---

## Resumo do envelope de certificado (`core.verify.certificate`) {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate` expõe uma visão mínima e orientada à leitura do
envelope de certificado SMT do núcleo (`verum_kernel::SmtCertificate`). A construção
de um certificado completo reproduzível com bytes de traço de prova é restrita ao
núcleo para que o código do usuário não possa forjar traços.

```verum
public const CERTIFICATE_SCHEMA_VERSION_MAX: Int = 1;

public type CertificateSummary is {
    public schema_version: Int,
    public backend: Text,
    public backend_version: Text,
    public obligation_hash: Text,
    public verum_version: Text,
    public created_at: Text,
    public metadata: List<(Text, Text)>,
};

public fn validate_schema(cert: CertificateSummary) -> Bool;
public fn get_metadata(cert: CertificateSummary, key: Text) -> Maybe<Text>;
public fn metadata_count(cert: CertificateSummary) -> Int;
public fn has_metadata(cert: &CertificateSummary, key: &Text) -> Bool;
```

- `validate_schema` retorna `true` se e somente se
  `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX`
  (a versão `0` é aceita para envelopes legados pré-versionamento).
- `get_metadata` percorre `cert.metadata` na ordem de inserção; se uma chave
  aparecer mais de uma vez, vence o primeiro valor correspondente.
- `metadata_count` retorna `cert.metadata.len()`.
- `has_metadata` verifica a presença da chave por referência sem consumir `cert`.
- `CertificateSummary` implementa `PartialEq`, `Eq`, `Clone` e `Debug`.
- Para armazenamento em pacote endereçado por conteúdo de objetos de prova dentro
  de arquivos VBC, veja [`core.proof.pcc`](/pt-br/docs/stdlib/proof#proof-carrying-code-pcc-vr).

```verum
mount core.verify.certificate.{
    CertificateSummary, CERTIFICATE_SCHEMA_VERSION_MAX,
    get_metadata,
};

fn read_strategy_tag() {
    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-2",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "reliable"), ("timeout_ms", "15000")],
    };
    assert_eq(get_metadata(cert, "strategy"), Maybe.Some("reliable"));
}
```

---

## Coerência operacional (`core.verify.coherence`) {#operational-coherence-core-verify-coherence}

`core.verify.coherence` define a superfície de testemunha da biblioteca padrão
para **coerência operacional AC/OC** — verificando a correspondência entre um
certificado de articulação ($\alpha$-cert, via `core.action.articulation.Articulation`)
e um certificado de efetivação ($\varepsilon$-cert, via
`core.action.enactments.Enactment`) sob estratégias `@verify(coherent)`.

```verum
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};
```

### Funções e instância de referência {#functions-and-reference-instance}

| Símbolo | Assinatura / papel |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — `true` apenas para `CoherenceVerdict.Decidable` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — retorna `"Decidable"`, `"SemiDecidable"` ou `"Undecidable"` |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — lê o veredito de decidibilidade do certificado |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — `true` se e somente se `cert.is_round_trip_id()` e `coherence_verdict_is_decidable(cert.verdict())` |
| `IdentityCoherenceCert` | Implementação concreta com `@derive(Clone)` de `CoherenceCert` para teoremas trivialmente coerentes cujo $\alpha$-cert e $\varepsilon$-cert coincidem (`round_trip_witness` retorna `Maybe.Some(RoundTripWitness.Identity)`, `verdict` retorna `CoherenceVerdict.Decidable`) |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` implementa `PartialEq`, `Eq`, `Display` (`"decidable"`,
`"semi-decidable (<bound>)"`, `"undecidable: <reason>"`) e `Debug`.

```verum
mount core.verify.coherence.{
    CoherenceCert,
    coherence_verdict_is_decidable, coherence_verdict_tag,
    verify_alpha_epsilon_correspondence, cert_is_production_ready,
};

fn check_coherence<C: CoherenceCert>(cert: &C) -> Bool {
    let verdict = verify_alpha_epsilon_correspondence(cert);
    let tag = coherence_verdict_tag(verdict);
    if !coherence_verdict_is_decidable(verdict) {
        print(f"{cert.theorem_identifier()} requires review: {tag}");
        return false;
    }
    cert_is_production_ready(cert)
}
```

---

## Superfície metateórica e de atestação de solidez {#meta-theoretic-and-soundness-attestation-surface}

Os cinco módulos abaixo **não** são reexportados em bloco a partir de `core.verify`.
Monte-os pelo caminho qualificado ao escrever verificadores de auditoria, inspeções
metateóricas ou corpora de provas que citem fronteiras de descarga do núcleo.

### Inventário de solidez das regras do núcleo (`core.verify.kernel_soundness`) {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness` espelha os 38 identificadores de regra compartilhados com
`crates/verum_kernel/` (`KERNEL_RULE_COUNT = 38`) ao longo de sete fragmentos de
`RuleCategory` (`CatStructural`, `CatCubical`, `CatRefinement`, `CatQuotient`,
`CatInductive`, `CatSmtAxiom`, `CatDiakrisis`).

```verum
public type LemmaStatus is
    | Proved
    | Unsupported { public reason: Text }
    | ModelUnavailable { public reason: Text }
    | Admitted { public reason: Text }
    | UnverifiedFrameworkReference {
        public lemma_path: Text,
        public framework: Text,
        public citation: Text,
    };
```

#### Classificação honesta por regra {#honest-per-rule-classification}

O inventário distingue deliberadamente classificação abstrata de esquema, juízos
de modelo ausentes, recusas executáveis e citações de frameworks externos:

| Classificação | Contagem | Regras | Significado |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | Classificadas como provadas no **esquema abstrato de regras**; ainda é necessária uma prova de correspondência para vincular as decisões do verificador executável ao modelo |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | Verificações executáveis do núcleo cujo juízo (desigualdade de profundidade modal, registro de declarações, positividade estrita, tipagem de ramos, busca autoritativa de axiomas) não pode ser expresso na exportação abstrata |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | Explicitamente **recusadas** pelo núcleo executável (distintas de suposições admitidas) |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | Mantêm referências não verificadas a montante de `mathlib4` ou `zfc` roteadas por `core.verify.kernel_v0.lemmas.*` |
| `Admitted` | 0 | (nenhuma) | Zero admissões explícitas no inventário |

#### API pública {#public-api}

| Módulo / reexportação | Símbolos |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(os campos de registro/variante são privados)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(os campos de registro/variante são privados)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### Modelo CoC bootstrap (`core.verify.kernel_v0`) {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0` define uma linguagem mínima de termos do Cálculo das
Construções em de Bruijn com 5 construtores e um modelo de derivação de 10 regras.
Observe que os arquivos guarda-chuva `mod.vr` em `kernel_v0`, `kernel_v0/lemmas`,
`kernel_self_soundness`, `codegen_soundness` e `separation_soundness` não
reexportam publicamente seus submódulos; monte os submódulos folha diretamente
(por exemplo, `core.verify.kernel_v0.soundness.soundness_roster`). Os campos de `RuleSoundnessRecord` e
`LemmaStatus` em `kernel_v0.soundness` são públicos para inspeção de auditoria,
enquanto os campos de termo/contexto/derivação de nível mais baixo permanecem
privados ao módulo (use os construtores e acessadores fornecidos):

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`): `Var`, `Universe`, `Pi`,
  `Lam`, `App`, com os construtores `variable`, `universe`, `type_universe`,
  `product`, `abstraction`, `application`, além de `same_term`, `substitute`,
  `is_strictly_positive` e `occurs_in`.
- **`Context` e `Judgment`** (`core.verify.kernel_v0.{context, judgment}`):
  pilha de tipos de Bruijn (`empty`, `depth`, `extend_context`, `lookup`,
  `lookup_shifted`), `ForwardAxiomWitness` e juízo de tipagem `Judgment`.
- **`Derivation` e `DefinitionalEquality`**: `Derivation` com 10 casos (`Var`,
  `Univ`, `FwAx`, `Pos`, `PiForm`, `LamIntro`, `AppElim`, `BetaConv`,
  `EtaConv`, `Sub`), `DefinitionalEquality` (`Refl`, `Beta`, `Eta`, `Trans`,
  com os construtores `reflexivity`, `beta_step`, `eta_step`, `then_step`),
  `term_of`, `type_of` e construtores de regras em `core.verify.kernel_v0.rules.*`.
- **Lista de auditoria (`core.verify.kernel_v0.soundness.soundness_roster()`)**:
  retorna 10 entradas `RuleSoundnessRecord` com
  `LemmaStatus.{Proved, Admitted, DischargedByFramework}` — 4 regras
  (`T-Var`, `T-Univ`, `T-FwAx`, `T-Pos`) são marcadas como `Proved`, e 6 regras
  (`T-Pi-Form`, `T-Lam-Intro`, `T-App-Elim`, `T-Beta`, `T-Eta`, `T-Sub`) apontam
  para cinco declarações de lemas `@framework` em arquivos folha sob
  `core.verify.kernel_v0.lemmas.*` (`subst_preserves_typing`,
  `cartesian_closure_for_pi`, `church_rosser_confluence`,
  `function_extensionality`, `cumulative_universe_inclusion`).

:::warning{title="Modelo bootstrap vs núcleo nativo de produção"}
`core.verify.kernel_v0` é um modelo bootstrap do lado do Verum e é **distinto do
verificador nativo de produção** em `crates/verum_kernel/`. As cinco declarações
em `core.verify.kernel_v0.lemmas/` são axiomas `@framework` citando literatura
externa (`mathlib4` / `zfc`), não provas Verum autônomas verificadas por máquina.
Não trate `kernel_v0` como uma prova independente de solidez do verificador executável.
:::

### Módulos de atestação de solidez (axiomas `@kernel_discharge`) {#soundness-attestation-modules-kerneldischarge-axioms}

Três submódulos especializados declaram axiomas `@kernel_discharge(...)` emparelhados
com citações `@framework(...)` para que corpora de provas e subcomandos de auditoria
possam referenciar explicitamente fronteiras metateóricas e do compilador:

| Módulo | Axiomas `@kernel_discharge` declarados | Escopo e nota de confiança |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | Registra a fronteira metateórica da torre de reflexão sob `ZFC + 2-inacc` (reconhecendo explicitamente a incompletude de Gödel em vez de alegar autoconsistência interna) |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | Espelha os seis passos do compilador rastreados por `verum audit --codegen-attestation`; atualmente admitidos com citações publicadas de diagramas de simulação em vez de provas mecanizadas de simulação em Verum |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | Atesta o alinhamento estrutural entre `core.logic.separation` (`HeapPredicate`, `HoareTriple`, `Capability`) e `crates/verum_kernel/` |

---

## Status de conformidade {#conformance-status}

| Submódulo | Status | Suíte de conformidade e notas |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | Reexportações guarda-chuva dos submódulos verificados de política e certificado |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 níveis, análise sintática, projeções ordinais, predicados de capacidade |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — despacho de política (`evaluate_attempt`), predicados de desfecho e `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`, `validate_schema`, busca de metadados, `has_metadata` e `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — protocolo de coerência α/ε e `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — esquema abstrato de julgamentos, níveis do modelo de universos, categorias de regras, inventário do corpus de teoremas e classificação `LemmaStatus` (`judgment`, `model`, `rules`, `theorem`, `theorems`) |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — sintaxe/substituição de `CoreTerm`, `Context` de Bruijn, `Derivation`/`DefinitionalEquality`, regras de tipagem executáveis (`k_var`, `k_univ`, `k_pi_form`, `k_lam_intro`, `k_app_elim`, `k_beta`, `k_eta`, `k_sub`, `k_pos`), auxiliares de lemas de descarga (`beta`, `cartesian`, `eta`, `sub`, `subst`) e a lista de 10 regras `soundness_roster()` |
| `core.verify.kernel_self_soundness` | **undocumented** | Axiomas `@kernel_discharge` da torre de reflexão |
| `core.verify.codegen_soundness` | **undocumented** | Axiomas `@kernel_discharge` de simulação de passos de geração de código |
| `core.verify.separation_soundness` | **undocumented** | Axioma `@kernel_discharge` de alinhamento da lógica de separação |

## Implementação do lado do compilador {#compiler-side-implementation}

O pipeline de verificação do compilador que respalda estas declarações reside em:

- `crates/verum_smt/` — despacho de verificação formal agnóstico de resolvedor
- `crates/verum_kernel/` — verificador de provas confiável e verificação de certificados
- `crates/verum_verification/` — geração de condições de verificação e projeção de níveis
- `crates/verum_compiler/src/phases/verification_phase.rs` — integração com o pipeline do compilador

## Veja também {#see-also}

- **[Verificação → verificação gradual](/pt-br/docs/verification/gradual-verification)** — como os níveis `@verify(...)` conduzem a compilação.
- **[Verificação → coerência](/pt-br/docs/verification/coherence)** — semântica de coerência operacional α/ε.
- **[Verificação → núcleo confiável](/pt-br/docs/verification/trusted-kernel)** — arquitetura do verificador de provas nativo.
- **[Verificação → kernel v0](/pt-br/docs/verification/kernel-v0)** — especificação CoC bootstrap.
- **[Verificação → atestação de codegen](/pt-br/docs/verification/codegen-attestation)** — atestação de simulação de passos do compilador.
- **[Verificação → torre de reflexão](/pt-br/docs/verification/reflection-tower)** — fronteira de reflexão predicativa.
- **[Stdlib → proof](/pt-br/docs/stdlib/proof)** — pacotes de prova, reflexão de refinamentos, contratos, táticas e pontes de núcleo.
- **[Stdlib → logic](/pt-br/docs/stdlib/logic)** — álgebras de lógica modal de Kripke, linear e de separação.
