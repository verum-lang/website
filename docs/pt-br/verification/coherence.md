---
title: "Coerência operacional (superfície VVA-6 da stdlib)"
sidebar_position: 20
description: "Portadores da biblioteca padrão, vereditos de decidibilidade em três valores e níveis de verificação para coerência operacional alpha-cert / epsilon-cert."
locale: "pt-br"
canonicalId: "verification/coherence"
canonicalSha256: "7f0b2d102a49e4b1"
slug: "/pt-br/docs/verification/coherence"
---

# Coerência operacional (superfície VVA-6 da stdlib) {#operational-coherence-vva-6-stdlib-surface}

O capítulo **VVA-6** da Parte B de VVA especifica uma disciplina de coerência
operacional que relaciona α-certificados e ε-certificados (a dualidade AC/OC de
MSFS §10 e Diakrisis 18.T₁, 18.T₂ e 18.T₃). Embora a regra de decisão completa
no nível do núcleo permaneça pendente, a biblioteca padrão fornece o protocolo
portador tipado, a representação da testemunha de ida e volta, o veredito de
decidibilidade em três valores e a superfície de nível de verificação consumidos
tanto pelo código do usuário quanto pelo caminhante de auditoria.

## Início rápido {#quick-start}

Prove uma pós-condição com múltiplas cláusulas (`result >= a`, `result >= b`,
`result >= 0`) sob `@verify(formal)` para que o mesmo contrato seja descarregado
de forma coerente entre estratégias de verificação:

```verum
@verify(formal)
fn max_non_neg(a: Int, b: Int) -> Int
    where ensures result >= a,
          ensures result >= b,
          ensures result >= 0
{
    let m = if a >= b { a } else { b };
    if m < 0 { 0 } else { m }
}

fn main() {
    assert_eq(max_non_neg(-5, -2), 0);
    assert_eq(max_non_neg(3, 9), 9);
    print(f"coherence ok: {max_non_neg(3, 9)}");
}
```

## Estratégias coerentes na escada de verificação {#coherent-strategies-on-the-verification-ladder}

As três estratégias de coerência operacional são compartilhadas entre a
AST do compilador (`verum_ast::attr::VerificationMode`) e a biblioteca padrão
(`core.verify.level.VerificationLevel`):

| Estratégia | ν | Comportamento |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + afirmação ε simbólica. Tempo polinomial; orçamento de CI ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + monitor ε em tempo de execução. Limitado por rastro; ≤ 5 min |
| `@verify(coherent)` | ω·2+5 | Verificação bidirecional α/ε (estrita). Exponencial simples; ≤ 30 min |

`core.verify.level.VerificationLevel` expõe 12 variantes (`Runtime`, `Static`,
`Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
`CoherentStatic`, `CoherentRuntime`, `Coherent`, `Synthesize`), enquanto a
AST do compilador `verum_ast::attr::VerificationMode` define 13 variantes (as
mesmas 12 mais `ComplexityTyped` para `@verify(complexity_typed)`).

O predicado `requires_coherence_checker(level)` retorna `true` sse `level` for
uma das três variantes Coherent, permitindo que o despacho de verificação
(`verum_smt::coherence`) roteie obrigações de coerência operacional
separadamente do portfólio SMT padrão.

## `core/verify/coherence.vr` — superfície da biblioteca padrão {#core-verify-coherence-vr-stdlib-surface}

O módulo `core.verify.coherence` exporta a testemunha de ida e volta, o
classificador de veredito, o protocolo portador bidirecional, projeções
auxiliares e a instância de referência de identidade:

```verum
mount core.verify.coherence;

// Testemunha construtiva para a identidade de ida e volta Diakrisis 108.T
// α → ε(α) → α(ε(α)) ≃ α e dual ε → α(ε) → ε(α(ε)) ≃ ε.
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// Classificador de três valores para correspondência α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public pure fn coherence_verdict_is_decidable(v: CoherenceVerdict) -> Bool;
public pure fn coherence_verdict_tag(v: CoherenceVerdict) -> Text;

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

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

`CoherenceVerdict` também implementa `PartialEq`, `Eq`, `Display` e `Debug`.

### Variantes de `RoundTripWitness` {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** — testemunha construtiva trivial de
  identidade quando α-cert e ε-cert coincidem por construção (por exemplo,
  efetuações `epsilon(α)` autoinduzidas).
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — testemunha
  explícita carregando as tags pareadas de articulação e efetuação que
  estabelecem a equivalência de ida e volta.

### Variantes de `CoherenceVerdict` {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** — teorema finitamente axiomatizado; α/ε
  ambos terminam em tempo exponencial simples conforme Diakrisis 18.T₂. Este é
  o veredito esperado para uma linha de coerência pronta para produção.
* **`CoherenceVerdict.SemiDecidable { bound }`** — existe procedimento de
  semidecisão sem um limite uniforme de terminação (por exemplo,
  axiomatizações de arcabouço que abrangem um cardinal inacessível como Lurie
  HTT ou Schreiber DCCT). `bound` carrega texto de citação descrevendo o
  formato do procedimento de semidecisão.
* **`CoherenceVerdict.Undecidable { reason }`** — a correspondência
  α-cert / ε-cert é indecidível em geral (por exemplo, teoremas MSFS cientes
  de pilha classificante onde a verificação de equivalência de calibre é
  co-RE).

`coherence_verdict_is_decidable` retorna `true` apenas para
`CoherenceVerdict.Decidable`. `coherence_verdict_tag` renderiza `"Decidable"`,
`"SemiDecidable"` ou `"Undecidable"` para saída de auditoria estruturada.

### Acessores de `CoherenceCert` {#coherencecert-accessors}

Cada acessor toma emprestado o certificado; referências à sua articulação e
efetuação permanecem vinculadas a esse empréstimo. Tanto certificados concretos
quanto valores `dyn CoherenceCert` emprestados suportam classificação. As
implementações devem manter `round_trip_witness`, `is_round_trip_id` e
`verdict` puros.

`verify_alpha_epsilon_correspondence` retorna o veredito declarado do
certificado, e `cert_is_production_ready` exige tanto uma testemunha de ida e
volta presente (`is_round_trip_id()`) quanto um veredito
`CoherenceVerdict.Decidable`.

| Acessor | Retorna | O que certifica |
|---|---|---|
| `theorem_identifier()` | `Text` | Identificador estável para o teorema certificado (usado por caminhantes de auditoria para referência cruzada) |
| `articulation_witness()` | `&Articulation` | Projeção α-cert do lado AC (arcabouço + citação) |
| `enactment_witness()` | `&Enactment` | Projeção ε-cert do lado DC (α inferido + ε) |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | Testemunha construtiva para `α(ε(α)) ≃ α` e `ε(α(ε)) ≃ ε`; `Maybe.None` quando nenhuma testemunha de ida e volta é estabelecida |
| `is_round_trip_id()` | `Bool` | Consulta derivada: `true` sse `round_trip_witness()` for `Maybe.Some(_)` |
| `verdict()` | `CoherenceVerdict` | Classificação de decidibilidade em três valores |

## Instância concreta de referência {#concrete-reference-instance}

`IdentityCoherenceCert` é a instância pronta para uso para o caso de identidade
trivialmente coerente — teoremas cujos α-cert e ε-cert coincidem (por
exemplo, teoremas cujo ε é o `epsilon(α)` autoinduzido conforme VVA §11.3,
onde `α(epsilon(α)) = α` é a ida e volta autoinduzida de Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` retorna `Maybe.Some(RoundTripWitness.Identity)` de
`round_trip_witness()`, `true` de `is_round_trip_id()` e
`CoherenceVerdict.Decidable` de `verdict()`.

## Caminhante de auditoria e fronteira da regra do núcleo {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent` (e `--format json`) varre declarações do projeto em
busca de anotações `@verify(coherent)`, `@verify(coherent_static)` e
`@verify(coherent_runtime)`. Enquanto a regra de correspondência bidirecional no
nível do núcleo permanece pendente, o caminhante de auditoria lista cada
declaração correspondente com `"status": "Pending"`:

```bash
verum audit --coherent
verum audit --coherent --format json
```

Código de usuário pode construir instâncias concretas de `CoherenceCert` por
meio de `core.verify.coherence` hoje, e `verify_alpha_epsilon_correspondence`
fornece a assinatura estável de ponto de chamada na qual a verificação de
correspondência reverificada pelo núcleo se acopla.

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel` expõe todas as 12 estratégias de
verificação em ordem monotônica de ordinais ν:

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
    | CoherentStatic   // ν = ω·2+3
    | CoherentRuntime  // ν = ω·2+4
    | Coherent         // ν = ω·2+5
    | Synthesize;      // ν ≤ ω·3+1
```

Todos os auxiliares de projeção em `core/verify/level.vr` (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`, `nu_render`,
`requires_smt`, `allows_runtime_fallback`, `emits_certificate`,
`requires_coherence_checker` e `is_stricter_than`) tratam todas as 12
variantes:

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

Em `emits_certificate`:

* `VerificationLevel.Coherent` retorna `true` (emite uma testemunha
  bidirecional `CoherenceCert`).
* `VerificationLevel.CoherentStatic` e `VerificationLevel.CoherentRuntime`
  retornam `false` (apenas veredito SMT simbólico ou monitoramento em tempo de
  execução limitado por rastro).

## Superfícies relacionadas {#related-surfaces}

* **[Verificação gradual](./gradual-verification.md)** — escada completa de
  estratégias de verificação incluindo as variantes Coherent.
* **[Protocolo de auditoria](../architecture-types/audit-protocol.md)** —
  catálogo de portões de `verum audit` incluindo `verum audit --coherent`.
* **[Camada dual AC/OC](./actic-dual.md)** — portadores `Articulation` /
  `Enactment` de `core.action.*` que sustentam a testemunha bidirecional.
* **[Coordenada MSFS](./msfs-coord.md)** — projeção `(Framework, ν, τ)` para
  teoremas que carregam níveis de verificação Coherent.
