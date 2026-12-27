---
sidebar_position: 13
title: Fuzzing baseado em propriedades
description: "Fuzzing de propriedades baseado em mutação e geração sobre o elenco de sementes da bateria canônica. Cada iteração escolhe uma semente, amostra uma cadeia de mutação de 1 a 3 elementos, aplica-a e executa o mutante pelo registro padrão de núcleos (Slot A / B / C). Discordâncias são reduzidas automaticamente a um caso mínimo de falha; o viés de amostragem é observável pela instrumentação de cobertura por mutação, por semente e de distribuição do comprimento de cadeia."
locale: "pt-br"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "2cc10259523cf037"
slug: "/pt-br/docs/architecture/property-fuzz"
---

# Fuzzing baseado em propriedades {#property-fuzz}

> Status: portão estrutural de CI. 500 iterações de fuzzing em cada
> lançamento. Discordâncias são reduzidas automaticamente ao caso mínimo de
> falha para triagem; a instrumentação de cobertura expõe vieses de
> amostragem quando o portão passa.

## Início rápido {#quick-start}

Execute uma propriedade algébrica determinística de involução (`reverse(reverse(xs)) == xs`) representativa dos invariantes de testes baseados em propriedades e fuzzing do Verum:

```verum
/// Deterministic property invariant: reversing a list twice restores the original sequence.
fn reverse_ints(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i = i - 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    let orig: List<Int> = [3, 1, 4, 1, 5];
    let rev = reverse_ints(&orig);
    let twice = reverse_ints(&rev);
    assert_eq(twice, orig);
    print(f"property-fuzz involution ok: len={twice.len()}");
}
```

## 1. Por que este portão existe {#1-why-this-gate-exists}

A bateria canônica de 24 certificados exercita a superfície curada — as
formas que o autor do núcleo pensou em testar. Porém, um núcleo pode
concordar em todo certificado curado e ainda assim divergir em um caso de
borda que o curador nunca considerou. Dois núcleos algoritmicamente
distintos compartilhando um caminho de rejeição rápida são o ponto cego
clássico: ambos rejeitam cedo na mesma família de termos malformados e
parecem idênticos, enquanto diferem sutilmente em formas quase bem-tipadas.

O **fuzzing baseado em propriedades** é o complemento de cauda longa: ele
toma os certificados do caminho de aceitação da bateria canônica como
**sementes**, aplica mutações estruturais (1–3 por iteração) e executa
cada mutante por todos os núcleos registrados. O invariante de propriedade é:

> *Para todo mutante, todo núcleo registrado chega ao mesmo veredito
> (aceitar ou rejeitar).*

Uma discordância é o sinal de falha de auditoria — um bug de implementação
no núcleo é exatamente esse caso. Todas as 500 iterações executam
puramente em processo, sem dependências externas, mantendo o portão leve
na CI.

O portão complementa
[`--differential-kernel`](./three-kernel-differential.md) (que executa a
bateria canônica *curada* pelo mesmo registro) e
[`--differential-lean-checker`](./differential-lean-checker.md) (que
executa a bateria curada entre linguagens, Rust↔Lean).

## 2. Arquitetura {#2-architecture}

```
        seed_certificates() (15 certs de caminho de aceitação canônicos +
                             1 semente mais profunda do combinador K construída à mão = 16 sementes)
                       ↓
     [iteração N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 1–3 mutações da gramática de 11
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Incomplete|Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → cobertura++  ────────────────────────┐
     ├── UnanimousReject → cobertura++  ──────────────────┤
     └── Disagreement → REDUÇÃO (SHRINK) ────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport (vereditos + relatórios de redução + cobertura)
```

## 3. Elenco de sementes {#3-seed-roster}

O conjunto de sementes provém dos **certificados de caminho de aceitação
da bateria canônica** — os 15 certificados que todo núcleo registrado
aceita. Isso compartilha o elenco de sementes com `--differential-kernel`:
uma regressão em qualquer um dos portões exercita a mesma superfície de termos.

Ele é ampliado com uma semente extra construída à mão — o **combinador K**
(`λA. λB. λa. λ_. a` no tipo `ΠA. ΠB. Πa. Π_. A`) — que possui
aninhamento de 4 ligadores (*binders*), mais profundo do que qualquer item
da bateria canônica. Isso dá às cadeias de mutação espaço para alcançar
formas novas que as sementes canônicas rasas não conseguiriam produzir
sozinhas.

Total: 16 sementes. Adicionar um novo certificado de caminho de aceitação à
bateria canônica adiciona-o automaticamente ao elenco de sementes de fuzzing.

## 4. Gramática de mutações {#4-mutation-grammar}

11 mutações cobrem as arestas estruturais do núcleo:

| Mutação | O que faz | Efeito típico |
|---------|-----------|---------------|
| `LiftAllUniverses { delta }` | Soma `delta` a cada `Universe(level)` TANTO no termo quanto no tipo, percorrendo parcelas `Concrete` de `Level::Succ`/`Max` | Geralmente preserva tipabilidade (teste de cumulatividade) |
| `LiftTermUniversesOnly { delta }` | Eleva universos apenas no lado do termo | Geralmente quebra — ambos os núcleos DEVEM rejeitar de modo idêntico |
| `LiftClaimedTypeUniversesOnly { delta }` | Eleva universos apenas no lado do tipo | Geralmente quebra — idem |
| `ReplaceTermWithUniverseZero` | Substitui o termo por `Universe(Concrete(0))` | Geralmente quebra |
| `ReplaceClaimedTypeWithUniverseZero` | Substitui o tipo por `Universe(Concrete(0))` | Geralmente quebra |
| `ReplaceTermWithFreeVariable { idx }` | Substitui o termo por `Var(idx)` (livre no contexto vazio) | DEVE rejeitar como `UnboundVariable` |
| `AppToNonFunction` | Envolve o termo em `App(term, Universe(0))` | DEVE rejeitar (`App` em não-função) |
| `WrapTermInExtraLam { domain }` | Envolve o termo em uma camada lambda extra | Geralmente quebra (o tipo do termo muda) |
| `SwapTermAndType` | Troca os campos `term` e `claimed_type` | Geralmente quebra |
| `PiDomainToUniverseZero` | Substitui o domínio do ligador Pi superior por `Universe(0)` | Frequentemente quebra a compatibilidade do corpo |
| `LamDomainToUniverseZero` | Substitui o domínio do ligador Lam superior por `Universe(0)` | Frequentemente quebra |

Uma **cadeia de mutação** é uma sequência de 1 a 3 mutações aplicadas em
ordem. Cadeias > 3 saturam (as mutações param de produzir formas novas) e
desperdiçam orçamento de CI. `MAX_MUTATION_CHAIN_LEN = 3` é a constante.

## 5. Determinismo + reprodutibilidade {#5-determinism-reproducibility}

O PRNG é xorshift64* inicializado pela constante `base_seed` da campanha
(`0xA174_F022_5EE7_DEAD`). Sem dependência do crate `rand` — o núcleo
mantém sua superfície de dependências mínima.

**Mesma semente → mesma sequência de mutantes.** Uma discordância
encontrada na CI é bissectável reexecutando localmente com a semente
registrada; a tripla exata `(iteration, seed_index, chain_tags)` no
relatório de auditoria identifica unicamente o mutante com falha.

## 6. Redução (shrinking) {#6-shrinking}

Quando uma discordância é encontrada, o arcabouço **reduz automaticamente**
a cadeia para um caso mínimo de falha.

Algoritmo: remoção gulosa de 1 elemento, repetida até o ponto fixo. A
cada passo, tenta remover uma mutação da cadeia (em todas as posições) e
reexecuta pelo registro. A primeira remoção que *preserva* a discordância
torna-se a nova cadeia; repete-se o processo. Termina quando nenhuma remoção
de um único elemento preserva a discordância.

Para `MAX_MUTATION_CHAIN_LEN = 3`, isso leva no máximo 6 chamadas ao
registro por redução — custo desprezível frente ao orçamento de tempo de CI.

Uma cadeia reduzida a vazia é a classe de bug de mais alta prioridade: a
semente sozinha já discorda, o que significa que o desvio de implementação
entre núcleos existe na superfície curada *não mutada*. Isso é relatado
de forma distinta na saída da auditoria.

## 7. Instrumentação de cobertura {#7-coverage-instrumentation}

Três eixos de cobertura são registrados em toda campanha:

* **`per_mutation_hits`** — contagem por tag de mutação. Uma mutação com
  zero ocorrências ao longo de 500 iterações é suspeita (provavelmente um
  bug em `sample_mutation` ou renomeação de tag).
* **`per_seed_hits`** — contagem por índice de semente. Em uma campanha de
  500 iterações sobre 16 sementes, toda semente deve ter ≈ 31 ocorrências
  (escalonamento *round-robin*).
* **`chain_length_distribution`** — histograma dos comprimentos de cadeia
  observados. O índice `i` armazena a contagem de iterações cuja cadeia
  teve comprimento `i+1`. A distribuição deve ser aproximadamente uniforme
  em 1..=`MAX_MUTATION_CHAIN_LEN`.

Exibido na saída em formato texto simples quando o portão **passa** —
captura viés de amostragem antes que ele oculte um bug de núcleo.

## 8. Defeitos que este portão foi projetado para capturar {#8-defects-this-gate-is-designed-to-catch}

As classes de bugs que este portão captura e que `--differential-kernel`
(bateria curada) não consegue capturar:

* **Deslocamento de de Bruijn incorreto em um núcleo** — um deslocamento que
  concorda consigo mesmo, mas diverge de um núcleo baseado em clausuras.
  Cadeias de mutação que elevam universos profundamente exercitam a cascata
  de deslocamentos.
* **Erro por um (*off-by-one*) na aritmética de universos** — toda cadeia
  iniciada por `LiftAllUniverses` sonda a escada de universos.
* **Desvio de η-equivalência** — `WrapTermInExtraLam` produz formas de
  redex-η; um núcleo sem η-equivalência diverge.
* **Captura de substituição em ligadores sombreados** — reescritas de
  domínio encadeadas (`PiDomainToUniverseZero` seguido de
  `WrapTermInExtraLam`) constroem o padrão de sombreamento.

## 9. Executando localmente {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# Saída JSON (detalhes completos de discordância + matriz de cobertura).
verum audit --differential-kernel-fuzz --format json
```

Saída (trecho — portão aprovado):

```
Differential-kernel fuzz — mutation-based property testing
──────────────────────────────────────────────────────────
Iterations:            500
Base seed:             0xa174f0225ee7dead
Registered kernels:    proof_checker, proof_checker_nbe, kernel_v0
Unanimous accept:      X
Unanimous reject:      Y
✓ Disagreements:       0

Mutation coverage:
  app_to_non_function                       ~45
  lam_domain_to_universe_zero               ~45
  lift_all_universes                        ~45
  lift_claimed_type_universes_only          ~45
  ... (11 mutations, all > 0)

Chain-length distribution: len=1 → 167  len=2 → 167  len=3 → 166
```

## 10. Integração na CI {#10-wiring-in-ci}

Parte de `verum audit --bundle`. Sem dependências externas — totalmente
em Rust dentro do processo.

```yaml
- name: Fuzzing de propriedades sobre o registro de núcleos
  run: verum audit --differential-kernel-fuzz
```

## 11. Manutenção {#11-maintenance}

**Adicionando uma semente**: acrescente um certificado de caminho de
aceitação à bateria canônica. O elenco de sementes de fuzzing o incorpora
automaticamente.

**Adicionando uma mutação**:

1. Adicione uma variante ao enum `Mutation` no módulo de fuzzing diferencial.
2. Implemente seu ramo em `apply_mutation`.
3. Estenda a tag de diagnóstico estável da variante.
4. Estenda `sample_mutation` para sorteá-la.
5. Execute `verum audit --differential-kernel-fuzz`; a nova tag deve
   aparecer na matriz de cobertura com ocorrências não nulas.

**Fazendo a triagem de uma discordância**:

1. Leia os detalhes da discordância + a cadeia mínima reduzida no relatório
   de auditoria.
2. Reconstrua o mutante aplicando a cadeia mínima a
   `seed_certificates()[seed_index]`.
3. Execute passo a passo os núcleos em discordância de forma independente —
   o núcleo que produz o veredito errado segundo as regras de tipagem em
   `crates/verum_kernel/src/proof_tree.rs` e
   `crates/verum_proof/src/proof_checker.rs` contém o bug.
4. Adicione um certificado de regressão que espelhe o mutante mínimo à
   bateria canônica para que o bug nunca reapareça silenciosamente.

## 12. Referências cruzadas {#12-cross-references}

- [Núcleo confiável](./trusted-kernel.md) — Slot A.
- [Diferencial de três núcleos](./three-kernel-differential.md) — o portão
  irmão da bateria curada (mesmo registro, distribuição de entradas diferente).
- [Verificador diferencial em Lean](./differential-lean-checker.md) —
  complemento entre linguagens.
- [Superfície da CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabela completa de flags de auditoria.
