---
sidebar_position: 11
title: "Verificador diferencial em Lean"
description: "Barreira de concordância certificado a certificado entre o núcleo de base confiável de Verum e um executável Lean independente (verum_replay_checker). Uma bateria canônica de 24 certificados é executada em ambos; os veredictos por certificado devem concordar. Enquanto a reprodução tri-provador verifica o formato da metateoria da exportação de solidez, esta barreira verifica o núcleo operacional — os mesmos julgamentos de aceitação/rejeição de uma reimplementação."
locale: "pt-br"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "2e7fe02fbe49530e"
slug: "/pt-br/docs/architecture/differential-lean-checker"
---

# Verificador diferencial em Lean {#differential-lean-checker}

> Estado: barreira de CI fundamental. A bateria canônica de 24
> certificados é executada pelo núcleo de base confiável e pelo
> ReferenceChecker em Lean em cada lançamento; qualquer discordância de
> veredicto certificado a certificado reprova a auditoria.

## Início rápido {#quick-start}

Execute uma lei de associatividade limitada que verificadores de provas independentes comprovam de forma idêntica junto com sua verificação em tempo de execução:

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. Por que esta barreira existe {#1-why-this-gate-exists}

A auditoria de esquema verifica o inventário de regras declaradas e
exporta julgamentos abstratos de tipagem. Lean e Coq podem reproduzir os
esquemas de regras suportados. Isabelle verifica o fragmento estrutural.
Agda registra o inventário.
[Verificação por provadores externos](./external-prover-verification.md)

O verificador diferencial pergunta se o verificador nativo e sua
contraparte em Lean aceitam ou rejeitam o mesmo certificado.

Um erro em qualquer um dos núcleos que não se manifeste como incompatibilidade
no formato da metateoria — um deslocamento de de Bruijn errado, um caso
eta ausente, uma substituição incorreta, um erro de off-by-one na
aritmética de universos — é exatamente o tipo de erro que o verificador
de metateoria não consegue capturar. A correção estrutural é **executar
o mesmo certificado em ambas as implementações e comparar os
veredictos**.

É isso que `--differential-lean-checker` faz. Veja a
[§5](#5-bug-class-this-gate-is-designed-to-catch) para a classe
representativa de erros que esse padrão de projeto revela.

## 2. Os dois núcleos {#2-the-two-kernels}

| Núcleo | Implementação |
|--------|---------------|
| **Base confiável** | O verificador de tipos bidirecional do núcleo sobre um cálculo de `Term` em de Bruijn. A autoridade de veredicto. |
| **Referência em Lean** | Reimplementação independente em Lean 4 (`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`) sobre uma ADT `Term` estruturalmente idêntica. Espelha os quatro invariantes endurecidos do núcleo: completude η, guarda contra estouro de universo, teto de combustível em WHNF e validação do tipo reivindicado. |

As duas implementações foram escritas separadamente contra a mesma
especificação de regras de tipagem
(`crates/verum_kernel/src/proof_tree.rs` e
`crates/verum_proof/src/proof_checker.rs`) — elas só devem discordar
quando uma delas tiver um bug.

## 3. A bateria canônica de 24 certificados {#3-the-24-cert-canonical-battery}

A bateria
(`canonical_battery()` em `crates/verum_kernel/src/canonical_battery.rs`)
é elaborada manualmente para exercitar cada caminho crítico do núcleo e
reside na crate do núcleo como única fonte de verdade: os mesmos 24
certificados fluem por esta barreira (entre linguagens Rust↔Lean) **e**
pela barreira de N núcleos em processo
([diferencial de três núcleos](./three-kernel-differential.md)).
Editar a bateria acontece em um único lugar; ambas as barreiras recebem
a nova cobertura automaticamente.

### Certificados do caminho de aceitação (15 certificados — ambos os núcleos devem aceitar) {#accept-path-certificates-15-certs-both-kernels-must-accept}

| ID do certificado | Termo | Tipo reivindicado | Regras do núcleo exercitadas |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | T-Univ no universo mais baixo |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | T-Univ no meio da torre |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | T-Lam-Intro + T-Var em `U(0)` |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | T-Lam-Intro + T-Var em `U(3)` |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | Identidade polimórfica (profundidade 2) |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form (`max` de domínio/contradomínio) |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | Limite superior da torre de universos |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + busca de vinculador externo |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | T-Pi-Form em universo mais alto |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | Seta identidade em `U(0)` |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | Busca profunda de vinculador (profundidade 3) |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | T-Conv via redução β/η |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form aninhado (profundidade 2) |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | T-Lam-Intro aninhado (profundidade 2) |

### Certificados do caminho de rejeição (9 certificados — ambos os núcleos devem rejeitar) {#reject-path-certificates-9-certs-both-kernels-must-reject}

| ID do certificado | Termo | Tipo reivindicado | Motivo da rejeição |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | T-Univ violada (pula um nível de universo) |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | T-Var variável livre em contexto vazio |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | Incompatibilidade T-Conv (função reivindicada como `U(0)`) |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | Incompatibilidade de domínio T-App-Elim (`U(5)` vs `U(0)`) |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | T-App-Elim aplicada a uma não-função |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | O sucessor exato de universo nunca deve dar a volta para `0` |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | Validação de `claimed_type`: deve ele próprio ser um tipo |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | Incompatibilidade de domínio T-App-Elim aninhada |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | Incompatibilidade T-Conv (função reivindicada como `U(1)`) |

Total: 24 certificados (15 aceitações + 9 rejeições). A bateria é fechada
sob regressão — qualquer novo defeito descoberto contra o núcleo
adiciona uma entrada de regressão em `canonical_battery()`.

## 4. O protocolo {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24 entradas CanonicalCert     │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ núcleo de base     │           │ Serializar bateria │
  │ confiável          │           │ → arquivo JSON     │
  │                    │           └─────────┬──────────┘
  │ Certificate::      │                     │
  │ verify(cert)       │                     ▼
  │ para cada cert     │           ┌────────────────────┐
  │                    │           │ lake build         │
  │ → Vec<Verdict>     │           │ verum_replay_      │
  └─────────┬──────────┘           │ checker (exe Lean) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ Executar exe Lean  │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → veredictos JSON  │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ Verificação cruzada  │
                 │ paridade do campo ok │
                 │ cert a cert          │
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ Total: 24, Concordâncias:│
               │ 24, Discordâncias: 0     │
               └──────────────────────────┘
```

O executável Lean (`verum_replay_checker`) é um alvo Lake definido em
`verification/external/lean/lakefile.toml`. O harness de auditoria em
Rust (`load_differential_battery()` em
`crates/verum_cli/src/commands/audit.rs`) o compila sob demanda (em
cache após a primeira compilação) e então o invoca com o caminho do JSON
da bateria como seu primeiro argumento de linha de comando. A saída é
lida da saída padrão, analisada e comparada com os veredictos em Rust.

Os veredictos são comparados apenas pelo campo `ok : Bool` — rótulos de
erro são armazenados para leitura diagnóstica, mas **não** precisam
coincidir entre as implementações (categorias de erro distintas são uma
escolha de implementação, não uma afirmação de corretude).

## 5. Classe de erros que esta barreira foi projetada para capturar {#5-bug-class-this-gate-is-designed-to-catch}

O padrão diferencial captura divergências algorítmicas visíveis apenas
quando dois núcleos estruturalmente diferentes discordam sobre a mesma
entrada. Um caso representativo na bateria de regressão: o limite
superior da torre de universos. Quando o verificador de certificados do
núcleo infere o kind de `claimed_type`, um `Universe(u32::MAX)` dispara
`UniverseOverflow` em seu sucessor — mesmo que `claimed_type` *seja* um
tipo válido no topo da torre de universos. O tipo `Nat` de Lean é
ilimitado, de modo que uma implementação ingênua em Lean aceita o
certificado enquanto o núcleo de base confiável rejeita corretamente.

A resolução em Verum: a verificação de certificados trata
`UniverseOverflow` vindo da etapa de verificação de kind como
"`claimed_type` reside no topo da torre de universos — ainda é um
tipo". A verificação subsequente de igualdade definicional entre o
inferido e o reivindicado captura qualquer incompatibilidade genuína de
tipos a jusante. O certificado de fronteira
(`defect-2-univ-max-minus-one-ok`) faz parte permanente da bateria de
regressão.

## Certificados de rastreamento gerais {#general-trace-certificates}

O verificador portátil suporta declarações completas de tipos de dados
de primeira ordem, construtores próprios, campos dependentes de
construtores, famílias indexadas, indução dependente e definições locais
verificadas. Domínios de índice formam um telescópio dependente; índices
de resultado de construtor e índices de campo recursivo devem verificar
contra ele. `verification/certificates/check_indexed_induction.py`
reproduz um teorema geral de comprimento de vetor indexado e rejeita
índices ou evidências de indução alterados. O verificador de referência
independente em Lean consome o mesmo certificado serializado; ele não
seleciona uma regra de prova a partir do nome ou dos metadados do
teorema.

`verification/certificates/generate_conservative_refinement.py` constrói
provas gerais fechadas de execução finita e preservação de observação.
Elas quantificam sobre tipos de estado e ação, funções de transição,
elevação de ação dependente de estado e projeção. A comutação de passo é
exigida em toda ação admissível executada. A conclusão preserva estados
visitados e os desfechos distintos de continuar, parar e recusar,
incluindo cargas úteis terminais e de recusa. A preservação de observação
exige adicionalmente comutação pontual de observação.

Execute a verificação de aceitação a partir da raiz do repositório
Verum:

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

O executor usa o processo nativo limitado real e a reprodução
independente em Lean. Controles alteram estado de continuação,
classificação de desfecho, cargas úteis, admissibilidade recursiva e
evidência de observação enquanto mantêm o enunciado formal original. A
rejeição deve alcançar a verificação de provas; um erro de decodificação
ou orçamento de recursos esgotado não conta como controle negativo
bem-sucedido.

Essas provas são leis condicionais de execução. Elas não estabelecem
qualidade de aprendizado, busca ou seleção, disponibilidade universal de
um estado inicial elevado, nem a implementação de um runtime específico
das premissas de transição e entrega. A concordância do verificador de
referência independente tampouco constitui uma prova da corretude da
implementação do verificador em Rust.

## 6. Executando localmente {#6-running-locally}

Execute os comandos a partir da raiz do repositório Verum.
`verification/external/lean/lean-toolchain` seleciona a versão exata do
Lean; use essa fixação para verificações locais e CI em vez de manter
uma segunda versão.

```bash
# Padrão — executa o núcleo de base confiável + exe Lean e relata veredictos por cert.
verum audit --differential-lean-checker

# Saída JSON para consumo por máquina. Bateria + veredictos em Rust
# salvos em target/audit-reports/differential-lean/battery.json;
# veredictos do Lean e veredicto final na saída padrão.
verum audit --differential-lean-checker --format json
```

Pré-requisitos:
- Lean 4 via elan: <https://leanprover.github.io/get_started/>
- A etapa de compilação do Lake é incremental: a compilação inicial
  compila `verum_replay_checker`, e execuções subsequentes reutilizam o
  binário em cache.

## 7. Integração no CI {#7-wiring-in-ci}

A barreira faz parte de `verum audit --bundle` (a auditoria guarda-chuva).
Adicione à matriz do GitHub Actions ao lado da reprodução tri-provador:

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (required for both gates)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

Modo de falha no CI: se qualquer certificado discordar, o harness
encerra com código diferente de zero e imprime os IDs dos certificados
discordantes junto com ambos os veredictos. O padrão de investigação para
depuração é:

1. Leia `term` e `claimed_type` do certificado a partir do JSON da
   bateria.
2. Execute passo a passo ambas as implementações (o verificador nativo
   via `cargo test -p verum_proof` e `cargo test -p verum_kernel
   canonical_battery -- --nocapture`; o Lean via `lake env lean` sobre
   `ReferenceChecker.lean`).
3. O núcleo que produz o veredicto *errado* segundo as regras de tipagem
   em `crates/verum_kernel/src/proof_tree.rs` e
   `crates/verum_proof/src/proof_checker.rs` é o que contém o bug.

## 8. Manutenção {#8-maintenance}

Ao **adicionar um novo certificado** à bateria:

1. Anexe uma entrada `CanonicalCert::accept(...)` ou
   `CanonicalCert::reject(...)` a `canonical_battery()` em
   `crates/verum_kernel/src/canonical_battery.rs`. Use um ID estável em
   kebab-case para referência futura de regressão;
   `load_differential_battery()` em
   `crates/verum_cli/src/commands/audit.rs` projeta diretamente a partir
   dessa única fonte de verdade.
2. Execute `verum audit --differential-lean-checker` e
   `verum audit --differential-kernel`. A bateria atualizada deve atingir
   concordância unânime antes da mesclagem.

Ao **encontrar uma discordância entre núcleos** (ou seja, a barreira
falhou):

1. Adicione um certificado mínimo de regressão que falhe a
   `canonical_battery()`.
2. Corrija o(s) núcleo(s) com comportamento incorreto e documente a
   classe de defeito nos comentários da bateria canônica e nos testes de
   unidade do núcleo.
3. Confirme que o certificado passa a obter concordância unânime em
   todos os verificadores.

## 9. Referências cruzadas {#9-cross-references}

- O escopo e as premissas dos esquemas de regras gerados são descritos em [Verificação por provadores externos](./external-prover-verification.md).
- [Núcleo confiável](./trusted-kernel.md) — a TCB sobre a qual esta
  barreira atua como uma camada diferencial de segunda opinião.
- [Superfície da CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabela completa de flags de auditoria.
