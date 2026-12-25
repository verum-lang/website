---
title: Coerência operacional (prévia da stdlib para VVA-6)
sidebar_position: 20
description: "Documentação do Verum: Coerência operacional (prévia da stdlib para VVA-6)."
locale: "pt-br"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/pt-br/docs/verification/coherence"
---

# Coerência operacional (prévia da stdlib para VVA-6, M4.E) {#operational-coherence-vva-6-stdlib-preview-m4-e}

O capítulo **VVA-6** da Parte B de VVA exige uma regra de núcleo que decida
a correspondência α-cert ⟺ ε-cert (a dualidade AC/OC de MSFS §10 +
Diakrisis 18.T₁ / 18.T₂ / 18.T₃). A regra de núcleo completa está bloqueada por
pré-impressão na camada do núcleo; **M4.E** entrega a superfície do lado da biblioteca padrão
na qual a regra do núcleo se acoplará quando chegar.

## Escada de verificação de três estratégias {#three-strategy-verify-ladder}

As estratégias `@verify(...)` correspondentes já estão integradas no
lado Rust (`verum_ast::attr::VerificationMode`) e agora espelhadas na
biblioteca padrão do Verum (`core/verify/level.vr::VerificationLevel`):

| Estratégia | ν | Comportamento |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + afirmação ε simbólica. Tempo polinomial; orçamento de CI ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + monitor ε em tempo de execução. Limitado por rastro; ≤ 5 min |
| `@verify(coherent)` | ω·2+5 | Verificação bidirecional α/ε (estrita). Exponencial simples; ≤ 30 min |

Antes de M4.E, o `VerificationLevel` da biblioteca padrão tinha apenas as 9 estratégias base;
o trio Coherent vivia apenas no lado Rust, criando uma divergência
entre biblioteca padrão e Rust. Após M4.E, ambos os lados concordam em 12 variantes
(Runtime / Static / Fast / Formal / Proof / Thorough / Reliable /
Certified / **CoherentStatic / CoherentRuntime / Coherent** /
Synthesize).

O novo predicado `requires_coherence_checker(level)` retorna `true`
sse o nível for uma das três variantes Coherent — usado pela bifurcação de
despacho SMT `verum_smt::coherence` para rotear ao verificador de coerência
operacional em vez do portfólio padrão.

## `core/verify/coherence.vr` — superfície da biblioteca padrão {#core-verify-coherence-vr-stdlib-surface}

O módulo entrega:

```verum
mount core.verify.coherence;

// Classificador de três valores para correspondência α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn is_round_trip_id(&self) -> Bool;
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

### Variantes de `CoherenceVerdict` {#coherenceverdict-variants}

* **`Decidable`** — teorema finitamente axiomatizado; α/ε ambos terminam
  em tempo exponencial simples conforme Diakrisis 18.T₂. Este é o
  veredito que o `audit-reports/round-trip.json` do corpus espera para uma
  linha «pronta para produção».
* **`SemiDecidable { bound }`** — existe procedimento de semidecisão, mas
  nenhum limite uniforme de terminação. Caso comum: a axiomatização do arcabouço
  abrange um cardinal inacessível (Lurie HTT, Schreiber DCCT).
  `bound` é um texto de citação que descreve o formato do procedimento de
  semidecisão.
* **`Undecidable { reason }`** — a correspondência α-cert / ε-cert é
  indecidível em geral. Caso comum: teoremas MSFS cientes de pilha classificante
  onde o verificador de equivalência de calibre é co-RE.

### Acessores de `CoherenceCert` {#coherencecert-accessors}

Cada acessor toma emprestado o certificado. Referências à sua articulação e
efetuação permanecem vinculadas a esse empréstimo. Um certificado concreto e um
`dyn CoherenceCert` emprestado suportam ambos a classificação. As implementações
devem manter `is_round_trip_id` e `verdict` puros. A primeira função de
verificação retorna o veredito declarado do certificado. A verificação de prontidão
exige tanto uma identidade de ida e volta quanto um veredito decidível.

| Acessor | Retorna | O que certifica |
|---|---|---|
| `theorem_identifier()` | `Text` | Identificador estável para o teorema certificado (usado por caminhantes de auditoria para referência cruzada) |
| `articulation_witness()` | `&Articulation` | Projeção α-cert do lado AC (arcabouço + citação) |
| `enactment_witness()` | `&Enactment` | Projeção ε-cert do lado DC (α inferido + ε) |
| `is_round_trip_id()` | `Bool` | `true` sse `α(ε(α)) ≃ α` E `ε(α(ε)) ≃ ε` (Diakrisis 16.T₁₀ + 108.T) |
| `verdict()` | `CoherenceVerdict` | Classificação de decidibilidade em três valores |

## Instância concreta de referência {#concrete-reference-instance}

`IdentityCoherenceCert` é a instância pronta para uso para o caso de identidade
trivialmente coerente — teoremas cujos α-cert e ε-cert são
idênticos (por exemplo, teoremas cujo ε é o `epsilon(α)` autoinduzido
conforme VVA §11.3, onde `α(epsilon(α)) = α` é a ida e volta autoinduzida de
Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

A instância sempre relata `is_round_trip_id() == true` e
`verdict() == Decidable` — efetuações autoinduzidas são finitamente
axiomatizadas por Diakrisis 18.T₂.

## Nota arquitetural — acoplamento da regra do núcleo {#architectural-note-kernel-rule-docking}

Antes de M4.E, os marcadores `@verify(coherent)` correspondentes no corpus MSFS /
Diakrisis despachavam por meio de `verum audit --coherent`, que
relatava `Status::Pending` para cada linha — a superfície de auditoria chegou
antes do portador da biblioteca padrão. Após M4.E:

1. O protocolo portador está implementado.
2. Instâncias concretas podem ser construídas por código de usuário.
3. O caminhante de auditoria pode classificar a decidibilidade corretamente quando a
   regra do núcleo chegar.

Quando a regra completa do núcleo de VVA-6 chegar (dependência de pré-impressão), a
função pura `verify_alpha_epsilon_correspondence` torna-se um julgamento
reverificado pelo núcleo. Antes da regra, ela é a superfície no formato da biblioteca padrão
contra a qual o caminhante de auditoria despacha; após a regra, permanece a mesma
função, mas com reverificação do núcleo em cada ponto de chamada.

## `core/verify/level.vr` — VerificationLevel estendido {#core-verify-level-vr-extended-verificationlevel}

A enumeração `VerificationLevel` da biblioteca padrão do Verum foi ampliada de 9 para 12
variantes em M4.E:

```verum
public type VerificationLevel is
    | Runtime          // ν = 0
    | Static           // ν = 1
    | Fast             // ν = 2
    | Formal           // ν = ω
    | Proof            // ν = ω+1
    | Thorough         // ν = ω·2
    | Reliable         // ν = ω·2+1
    | Certified        // ν = ω·2+2
    | CoherentStatic   // ν = ω·2+3  (NOVO em M4.E)
    | CoherentRuntime  // ν = ω·2+4  (NOVO em M4.E)
    | Coherent         // ν = ω·2+5  (NOVO em M4.E)
    | Synthesize;      // ν ≤ ω·3+1
```

Todos os blocos `match` em `level.vr` foram exauridos novamente (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`,
`emits_certificate`). O novo predicado `requires_coherence_checker`
retorna `true` para as três variantes Coherent:

```verum
public fn requires_coherence_checker(level: VerificationLevel) -> Bool {
    match level {
        VerificationLevel.CoherentStatic  => true,
        VerificationLevel.CoherentRuntime => true,
        VerificationLevel.Coherent        => true,
        _                                 => false,
    }
}
```

`emits_certificate` também foi atualizado — `Coherent` agora relata `true`
(ele emite um `CoherenceCert`); `CoherentStatic` / `CoherentRuntime`
relatam `false` (apenas veredito SMT / limitado por rastro).

## Superfícies relacionadas {#related-surfaces}

* **[Verificação gradual](./gradual-verification.md)** — referência completa
  da escada de 9 estratégias (agora estendida para 12 com variantes
  Coherent).
* **[`verum audit --coherent`](./actic-dual)** — caminhante de auditoria de
  coerência operacional (o consumidor de `CoherenceCert`).
* **[Camada dual AC/OC](./actic-dual)** — portadores `Articulation`
  / `Enactment` de `core.action.*` que sustentam a testemunha bidirecional.
* **[Coordenada MSFS](./msfs-coord)** — projeção `(Framework, ν, τ)`
  para teoremas que carregam níveis de verificação Coherent.
