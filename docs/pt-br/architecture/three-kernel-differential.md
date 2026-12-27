---
sidebar_position: 12
title: Diferencial de Três Núcleos
description: "Porta de concordância de N vias sobre a bateria canônica de 24 certificados: Slot A (proof_checker bidirecional + WHNF), Slot B (proof_checker_nbe Normalização por Avaliação), Slot C (verificador orientado por manifesto kernel_v0). Dois algoritmos de verificação de termos e um invólucro de política de verificador direto são comparados certificado por certificado; qualquer discordância reprova a auditoria."
locale: "pt-br"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "de39b92c1c53c450"
slug: "/pt-br/docs/architecture/three-kernel-differential"
---

# Diferencial de Três Núcleos {#three-kernel-differential}

> Status: porta de CI estrutural. A bateria canônica de 24 certificados é
> executada pelos três slots de verificação registrados em processo a
> cada release; qualquer discordância de veredito em pares reprova a auditoria.

## Início rápido {#quick-start}

Verifique uma identidade aritmética distributiva limpa que todos os três núcleos diferenciais verificam de forma uniforme:

```verum
/// Distributive identity verified uniformly by the differential kernel battery.
theorem mul_two_as_add(n: Int)
    requires n >= -10000 && n <= 10000
    ensures n * 2 == n + n
{
    proof by auto
}

fn main() {
    assert_eq(21 * 2, 21 + 21);
    print(f"three-kernel differential ok: 21 * 2 = {21 * 2}");
}
```

## 1. Por que esta porta existe {#1-why-this-gate-exists}

A auditoria de esquema do núcleo inventaria 38 regras. A reprodução externa verifica o
subconjunto codificado por cada provador selecionado. [Verificação por provador externo](./external-prover-verification.md)

A porta diferencial do verificador em Lean verifica **vereditos do núcleo em tempo de execução
contra uma reimplementação independente em Lean
entre linguagens**
([differential-lean-checker](./differential-lean-checker.md)).

Nenhuma dessas verifica a pergunta:

> *As múltiplas implementações de núcleo em processo são consistentes
> entre si?*

A base confiável (`crates/verum_proof/src/proof_checker.rs`, reexportada
por `verum_kernel`, veja [Fronteiras de Confiança do Núcleo](./trusted-kernel.md)) realiza
verificação de tipos bidirecional com substituição explícita + WHNF.
O registro também contém dois slots de verificação:

* **`proof_checker_nbe.rs`** (`crates/verum_proof/src/proof_checker_nbe.rs`) —
  Normalização por Avaliação. Avaliação semântica baseada em clausuras +
  reificação indexada por nível (*level-indexed quote*). Algoritmo diferente; mesma relação de entrada/saída.
* **Verificador de manifesto `kernel_v0`** — ancora-se no veredito estrutural
  da base confiável e, em seguida, realiza verificações **ortogonais** de meta-solidez:
  toda regra `kernel_v0` deve estar limpa na auditoria, a pegada
  de meta-solidez deve caber em `ZFC + 2 strongly-inaccessibles`,
  e todo intrínseco estrito por regra deve despachar positivamente pelo
  registro canônico.

O Slot B pode expor defeitos de verificação de termos no Slot A porque seu algoritmo de
avaliação difere. O Slot C chama o Slot A e então adiciona verificações de política; ele
compartilha qualquer veredito de termo dessa chamada. A concordância entre os três slots,
portanto, não equivale a três derivações independentes. Os algoritmos de termos
também compartilham sintaxe e auxiliares de nível de universo.

Veja a [§4](#4-bug-class-this-gate-is-designed-to-catch) para a
classe de defeitos representativa que este design traz à tona.

## 2. Os três núcleos {#2-the-three-kernels}

| Slot | Algoritmo |
|------|-----------|
| **A** | Verificação de tipos bidirecional com substituição explícita + WHNF (`proof_checker.rs`). A base confiável. |
| **B** | Normalização por Avaliação com clausuras + reificação indexada por nível (`proof_checker_nbe.rs`). Estruturalmente distinto do Slot A. |
| **C** | Verificador de meta-solidez orientado por manifesto (`kernel_v0`). Ancora-se no veredito estrutural do Slot A e percorre o registro de regras de bootstrap afirmando limpeza de auditoria + pegada de meta-solidez + despacho de intrínsecos estritos. |

O `KernelRegistry` padrão registra todos os três. Um novo slot deve especificar seu cálculo, dependências de confiança e comportamento de
conclusão antes de poder participar significativamente da comparação.

## 3. A bateria canônica {#3-the-canonical-battery}

Uma única biblioteca de 24 certificados — o registro da bateria canônica — é
a fonte da verdade para **toda** auditoria diferencial de núcleos.
Tanto esta porta quanto `--differential-lean-checker` a consomem; a
primeira a executa pelos Slots A / B / C, e a segunda pelo núcleo em
Rust + o executável Lean `ReferenceChecker`. Uma bateria, duas
portas, cobertura complementar.

A bateria cobre:

| Seção | IDs dos Certificados | Regras do núcleo exercitadas |
|-------|----------------------|------------------------------|
| Formação de universo | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + fronteira do topo da torre de universos |
| Busca de variável | `var0-empty-ctx-fails` | T-Var (negativo) |
| Identidade | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| Identidade polimórfica | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var (profundidade 2) |
| Formação de Pi | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| Aplicação | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| Fronteira de estouro de universo | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | Rejeição de `Universe(u32::MAX)` + válvula de escape do topo da torre |
| Validação de tipo reivindicado | `defect-4-claimed-is-value` | `claimed_type` deve ser ele próprio um tipo |
| Função constante | `const-fn` | T-Lam-Intro profundidade 2 |
| Ligador profundo | `deep-var` | T-Var profundidade 3 |
| η-redex | `eta-via-id-application` | T-Conv via η |
| Incompatibilidade de tipos | `id-claimed-as-universe` | T-Conv (negativo) |

Total: 24 certificados. Adicionar uma nova entrada fixa uma regressão para cada
núcleo — o certificado flui pelos Slots A / B / C e pelo
`ReferenceChecker` em Lean automaticamente.

## 4. Classe de erros que esta porta foi projetada para capturar {#4-bug-class-this-gate-is-designed-to-catch}

O padrão diferencial captura erros algorítmicos visíveis apenas quando
dois núcleos estruturalmente diferentes discordam sobre a mesma entrada.
Dois casos representativos capturados pela porta:

1. **Estouro de universo no topo da torre.** O núcleo NbE (Slot B)
   aceitava `Universe(u32::MAX) : Universe(0)` porque seu ramo
   `Term::Universe(n)` usava aritmética ingênua `n + 1`, dando a volta
   para 0 em builds de release — enquanto o núcleo bidirecional (Slot A)
   rejeitava corretamente. Ambos os núcleos agora passam por
   `Level::checked_succ`, retornando `None` (→ `UniverseOverflow`)
   quando o portador concreto atinge `u32::MAX`. Portadores simbólicos
   (`Var`/`Succ`/`Max`) são ilimitados, de modo que o estouro é impossível por
   construção.

2. **App em uma cabeça não funcional.** O núcleo NbE aceitava
   `App(Universe(MAX-1), x) ≡ Universe(MAX-1)` porque o fallback de
   `apply_value` descartava silenciosamente a aplicação. O Slot A
   rejeitava via `NotAFunction`; o colapso silencioso do Slot B gerava uma
   aceitação falsa. Corrigido com a introdução de `Neutral::NStuck(Box<Value>)`:
   cabeças não funcionais envolvem como `NApp(NStuck(f), x)` para que `def_eq` enxergue
   a aplicação estruturalmente e nunca iguale `App(stuck, x)`
   com `stuck` nu. A mesma proteção agora envolve `Fst`/`Snd` e
   `J(_, _, scrutinee)` em escrutínios não canônicos.

Em ambos os casos, o erro teria sido entregue silenciosamente no build de
release do NbE. A porta diferencial os capturou já na primeira execução contra
a bateria canônica; ambos os casos extremos agora são testes de regressão fixados
+ invariantes de fuzzing de propriedades.

## 5. Executando localmente {#5-running-locally}

```bash
# Padrão — executa todos os três núcleos, imprime matriz de vereditos por certificado.
verum audit --differential-kernel

# Saída JSON para consumo por máquina. Relatório gravado em
# target/audit-reports/differential-kernel.json.
verum audit --differential-kernel --format json
```

Sem dependências externas — todos os três núcleos executam em processo em Rust.

## 6. Integração na CI {#6-wiring-in-ci}

Parte de `verum audit --bundle` (a auditoria guarda-chuva).

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

Modo de falha na CI: o relatório enumera cada certificado discordante com
quais núcleos aceitaram vs. rejeitaram. Investigação de depuração:

1. Leia `term` e `claimed_type` do certificado em
   `crates/verum_kernel/src/canonical_battery.rs`.
2. Execute passo a passo os núcleos discordantes de forma independente. Cada núcleo tem
   seu próprio ponto de entrada `verify`; marque o passo de redução com falha.
3. O núcleo que produz o veredito *errado* segundo as regras de tipagem
   em `crates/verum_kernel/src/proof_tree.rs` e
   `crates/verum_proof/src/proof_checker.rs` é o defeituoso.

## 7. Manutenção {#7-maintenance}

Ao **adicionar um certificado** à bateria canônica:

1. Acrescente `CanonicalCert::accept(id, term, claimed_type)` (ou
   `::reject(...)`) a `canonical_battery()` em
   `crates/verum_kernel/src/canonical_battery.rs`. Cada certificado carrega seu
   resultado esperado por meio do campo `expected_outcome: ReplayOutcome`
   (`ReplayOutcome::Accepted`, `ReplayOutcome::Rejected`, etc.), portanto
   não há uma tabela paralela de vereditos para manter sincronizada.
2. Execute `verum audit --differential-kernel` e
   `verum audit --differential-lean-checker`. Ambas as portas devem
   alcançar concordância unânime, e os testes de sanidade por núcleo
   devem concordar com `cert.expected_outcome`, antes do merge.

Ao **encontrar uma discordância entre núcleos**:

1. Audite o relatório para ver *qual* slot discorda.
2. Faça referência cruzada do veredito do Slot A contra as regras de tipagem —
   o Slot A é a base confiável, portanto deve estar correto, a menos que as
   próprias regras de tipagem tenham mudado.
3. Corrija o slot com comportamento incorreto e documente a classe de defeito nos
   comentários da bateria canônica e nos testes unitários do núcleo.
4. Confirme que a discordância passa a ser unânime.

## 8. Referências cruzadas {#8-cross-references}

- [Núcleo Confiável](./trusted-kernel.md) — Slot A.
- [Verificador Diferencial em Lean](./differential-lean-checker.md) —
  o complemento entre linguagens (núcleo da base confiável ↔ Lean
  `ReferenceChecker` sobre a mesma bateria canônica).
- Para a cobertura por backend dos esquemas de regras exportados, veja [Verificação por provador externo](./external-prover-verification.md).
- [Superfície da CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabela completa de flags de auditoria.
