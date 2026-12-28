---
sidebar_position: 8
title: Integração SMT
description: "Como o verum_smt traduz obrigações para SMT-LIB, roteia teorias entre adaptadores de resolvedor, executa portfólios, armazena resultados em cache e impõe a fronteira de confiança entre resolvedor e núcleo."
locale: "pt-br"
canonicalId: "architecture/smt-integration"
canonicalSha256: "357fe33febb3c9a9"
slug: "/pt-br/docs/architecture/smt-integration"
---

# Integração SMT {#smt-integration}

`verum_smt` é a ponte entre o verificador de tipos e o subsistema SMT.
Ele é executado durante a **Fase 3a** (verificação de contratos) e a
subetapa de refinamento / verificador dependente da **Fase 4** (análise
semântica) — veja o
**[pipeline de verificação](/pt-br/docs/architecture/verification-pipeline)**
para os estágios internos do subsistema (5.1–5.7 abaixo são a numeração
própria do subsistema SMT, não fases públicas de compilação).

:::note{title="Sobre a escolha do resolvedor"}
A camada de verificação do Verum é **agnóstica em relação ao backend** no
nível da linguagem. O compilador despacha obrigações para adaptadores de
resolvedor por trás de um roteador de capacidades através do trait de
adaptador `SmtBackend`. O contrato do adaptador com o restante do compilador
é o componente estrutural, não qualquer resolvedor externo isolado.
:::

## Início rápido {#quick-start}

Execute um teorema aritmético roteado pelo tradutor SMT do Verum e resolvido automaticamente junto ao código executável:

```verum
/// Arithmetic obligation routed through Verum's SMT translator and verified automatically.
theorem max_ge_both(a: Int, b: Int)
    ensures (if a >= b { a } else { b }) >= a && (if a >= b { a } else { b }) >= b
{
    proof by auto
}

fn max_int(a: Int, b: Int) -> Int {
    if a >= b { a } else { b }
}

fn main() {
    let m = max_int(17, 42);
    assert_eq(m, 42);
    print(f"smt-integration max_int(17, 42) = {m}");
}
```

## Arquitetura {#architecture}

```mermaid
flowchart TD
    IN[["Obrigação (IR tipada)"]]
    ES["expr_to_smtlib<br/><i>IR tipada → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>injeta definições refletidas</i>"]
    CR["capability_router<br/><i>classifica teoria → escolhe adaptador</i>"]
    A1[["Adaptador A"]]
    A2[["Adaptador B"]]
    PF["portfolio_executor"]
    CACHE[["cache + telemetria"]]

    IN --> ES --> RR --> CR
    CR --> A1
    CR --> A2
    CR --> PF
    A1 --> CACHE
    A2 --> CACHE
    PF --> CACHE
```

Cada caixa a montante de `CACHE` reside em `verum_smt`. A fronteira com o
restante do compilador é o trait de adaptador `SmtBackend`
(`backend_trait.rs` + `solver.rs`), com `PortfolioSolver` em
`solver_adapters.rs` e metadados de capacidade em `solver_capability.rs`;
adaptadores concretos vivem atrás de feature flags para que o mesmo pipeline de
compilação possa ser vinculado contra um conjunto diferente de resolvedores
sem tocar no verificador.

## Tradução {#translation}

`expr_to_smtlib.rs` percorre uma expressão de refinamento / contrato e
emite SMT-LIB:

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

Tipos de dados, genéricos e tipos de refinamento são codificados no sistema
nativo de tipos de dados / sorts do resolvedor por meio da API abstrata de
adaptador — o verificador nunca embute sintaxe específica de adaptador em
seu próprio código.

## Reflexão de refinamento {#refinement-reflection}

Uma função refletida torna-se uma declaração mais um axioma definidor:

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

Isso significa que definições refletidas são cidadãs de primeira classe na
linguagem de obrigações — predicados de refinamento podem chamá-las, e o
adaptador SMT enxerga a mesma estrutura recursiva que o verificador enxerga.

## Roteamento por capacidades {#capability-routing}

`capability_router.rs` classifica cada obrigação pelas teorias que ela
toca (aritmética linear / não linear, vetor de bits, array, string, modelo
finito, tipos de dados recursivos, alternância de quantificadores, …). A
classificação é mecânica: o roteador percorre a árvore SMT-LIB, marca cada
nó com sua contribuição teórica, faz a união das marcas até obter a
assinatura da obrigação e consulta essa assinatura em uma tabela de
capacidades que sabe quais adaptadores conseguem provar o quê.

A saída do roteador é uma lista ranqueada de adaptadores por obrigação, não
uma escolha única — o executor (abaixo) decide se executa apenas o adaptador
do topo, coloca dois adaptadores em corrida ou executa um portfólio.

## Seletor de backend {#backend-switcher}

`backend_switcher.rs` implementa quatro estratégias de execução sobre o
ranqueamento do roteador:

- **Manual** — um adaptador fixo, ignorando o ranqueamento.
- **Auto** — adaptador do topo do ranking; o padrão para obrigações baratas.
- **Fallback** — tenta o adaptador do topo; em timeout / desconhecido
  (`unknown`), recua ao longo do ranking.
- **Portfolio** — coloca vários adaptadores em corrida paralela.

## Portfólio {#portfolio}

`portfolio_executor.rs`:

1. Dispara todo adaptador disponível na mesma obrigação.
2. Aguarda o primeiro resultado conclusivo, ou o timeout.
3. Valida de forma cruzada:
   - todos os adaptadores retornam `unsat` → aceito.
   - todos retornam `sat` (contraexemplo) → rejeitado; um contraexemplo é
     mostrado ao usuário.
   - adaptadores discordam (um `unsat`, outro `sat`) → uma **discordância**
     é sinalizada como erro fatal, nunca resolvida silenciosamente.
   - timeouts tratados conforme a política (veja *Configuração* abaixo).

Usado para `@verify(thorough)` e `@verify(certified)`. Uma discordância é
tratada como um bug da camada SMT, não como um veredito de verificação — a
obrigação não avança.

## Cache {#caching}

Toda obrigação possui uma impressão digital canonizada em SMT-LIB
(SHA-256). Os resultados das provas são armazenados em cache por projeto em
`.verum/verify-cache`. Regras de invalidação:

- **Acerto de cache**: revalida o resultado salvo contra a impressão digital
  atual da obrigação; se houver correspondência, a obrigação é abreviada e
  o resultado é reutilizado.
- **Atualização de adaptador**: as impressões digitais incluem a versão do
  adaptador, portanto uma atualização de adaptador invalida entradas parciais
  mantendo qualquer obrigação cujo adaptador não tenha sido alterado.
- **Atualização do compilador**: `config_hash` participa da impressão
  digital, portanto uma mudança na versão do compilador limpa o cache como
  efeito colateral.

## Telemetria e estatísticas de roteamento {#telemetry-routing-statistics}

Toda chamada `check()` de adaptador registra escolha de roteamento, desfecho
(SAT / UNSAT / unknown), tempo decorrido e classe de teoria em um
`Arc<RoutingStats>` compartilhado na `Session`. A CLI expõe esses dados:

```bash
verum build --smt-stats      # persiste estatísticas em .verum/state/smt-stats.json
verum smt-stats              # imprime relatório legível por humanos
verum smt-stats --json       # JSON legível por máquina
verum smt-stats --reset      # limpa após imprimir
```

O `Context` da sessão (`verum_smt/context.rs`) registra automaticamente em
toda chamada `check()` quando um coletor de estatísticas de roteamento é
instalado via `context.with_routing_stats(arc)`. Tanto a fase de verificação
de contratos quanto o verificador de refinamento conectam automaticamente o
coletor da sessão.

## Busca de provas {#proof-search}

`proof_search.rs` implementa as primitivas de táticas:

- `auto` — chamada de adaptador com configuração padrão.
- `omega` — fragmento linear inteiro (Presburger).
- `ring` — reescrita por axiomas de anel.
- `simp [rules]` — reescrita de simplificação.
- `induction` — indução estrutural.
- `cases` — divisão de casos.

Táticas compõem-se por meio da linguagem de combinadores de `tactics.rs`;
usuários as escrevem por meio do atributo `@verify` e da superfície de DSL
de provas documentada em
**[Verificação → provas](/pt-br/docs/verification/proofs)**.

## Extração de provas e fronteira de reprodução {#proof-extraction-and-replay-boundary}

`verum_smt::proof_extraction` solicita objetos de prova do resolvedor e
núcleos insatisfatíveis (*unsat cores*) a partir de uma resposta `unsat`,
analisa-os em logs de prova diagnósticos estruturados e oferece suporte para
exportar essas estruturas para inspeção e cache.

:::caution{title="Fronteira de reprodução de certificados SMT"}
A reconstrução completa regra por regra de termos de prova SMT para dentro
do núcleo confiável **não** está implementada. Em `verum_kernel`,
`replay_smt_cert` e `replay_smt_cert_with_obligation` validam o envelope de
`SmtCertificate` (versão de esquema, tag de backend reconhecida, rastro não
vazio, tag de regra e hash de obrigação fornecido pelo chamador) e então
**recusam explicitamente rastros opacos de resolvedor com
`KernelError::UnsupportedSmtCertificate`**.

Inspeção diagnóstica ou estrutural sem uma derivação reproduzida de forma
independente pelo núcleo produz `VerificationVerdict::StructuralOnly` — nunca
descarga de teorema. Consequentemente, **resolvedores SMT permanecem dentro
da fronteira de confiança para obrigações descarregadas via SMT**. Remover
resolvedores da base confiável de computação (*trusted computing base*)
aplica-se apenas a provas verificadas diretamente como termos de prova
nativos fechados sob `verum_proof` (`verum-native/1`); veja
**[Fronteiras de confiança do núcleo](/pt-br/docs/architecture/trusted-kernel)**.
:::

## Tática cúbica {#cubical-tactic}

`cubical_tactic.rs` trata obrigações cúbicas / de HoTT que o SMT comum não
consegue descarregar:

- Redução de caminhos.
- Coerência de HIT.
- Normalização de transporte.
- Simplificação de glue / unglue.
- Reescritas da teoria das categorias (associatividade, leis de identidade, …).

Ela decompõe obrigações em fragmentos menores, despacha os decidíveis para
a camada SMT e aplica o sistema de reescrita cúbica para o restante.

## Características de desempenho {#performance-characteristics}

A latência de resolução depende principalmente das teorias tocadas por cada
obrigação e dos orçamentos configurados de timeout e portfólio:

| Fragmento de teoria | Perfil típico do resolvedor |
|---|---|
| Aritmética linear inteira (`LIA`) e vetores de bits de largura fixa (`BV`) | Fragmentos decidíveis tratados rapidamente no caminho padrão de adaptador único. |
| Arrays + quantificadores | Sensível à instanciação por gatilhos (*triggers*) e à profundidade de definições refletidas; limitado pelo timeout por consulta. |
| Strings e aritmética não linear (`NIA`) | Custo de busca substancialmente maior; roteado para adaptadores especializados ou corridas em portfólio. |
| Reescrita cúbica / de caminhos | Decomposta por `cubical_tactic.rs` antes de entregar subobrigações decidíveis ao SMT. |

Meça a mistura real de obrigações e os tempos de resolvedor no seu projeto
com `verum build --smt-stats`, `verum smt-stats` ou `[verify].enable_telemetry` /
`[verify].persist_stats` em `verum.toml`, e reutilize vereditos de obrigações
inalteradas entre compilações via `.verum/verify-cache`.

## Botões de configuração {#configuration-knobs}

O verificador expõe seus parâmetros ajustáveis por meio de structs de
configuração tipadas, cada uma com um `Default` correspondente aos padrões
da especificação. Os campos descritos abaixo são os controles **no nível da
linguagem** — eles descrevem comportamentos que o autor de um projeto Verum
pode razoavelmente configurar, não parâmetros de resolvedor internos ao
adaptador. Ajustes específicos de adaptador pertencem à própria superfície
de configuração do adaptador.

### `RefinementConfig` — verificação de tipos de refinamento {#refinementconfig-refinement-type-verification}

Usada por `RefinementChecker::check_with_smt` e
`verify_refinement_with_assumptions` para consultas de subtipagem de
refinamento (`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`).

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `enable_smt` | `true` | Controla o caminho SMT; quando `false`, recua para subsunção puramente sintática. |
| `timeout_ms` | `100` | Orçamento por consulta. |
| `enable_cache` | `true` | Armazena condições de verificação em cache por impressão digital SHA-256. |
| `max_cache_size` | `10 000` | Limite do tamanho do mapa de cache; entradas mais antigas são removidas em caso de transbordamento. |

O timeout chega à camada SMT pelo setter tipado de timeout do trait do
adaptador, e não escrevendo chaves de parâmetro específicas de resolvedor a
partir do verificador.

### `QEConfig` — eliminação de quantificadores {#qeconfig-quantifier-elimination}

Usada por `QuantifierEliminator` para síntese de invariantes, cálculo de
pré-condição mais fraca e projeção de refinamento.

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `timeout_ms` | `5 000` | Orçamento por consulta. |
| `use_qe_lite` | `true` | Caminho rápido de QE para aritmética linear. |
| `use_qe_sat` | `true` | QE pré-processada por SAT para fórmulas carregadas de booleanos. |
| `use_model_projection` | `true` | Projeção baseada em modelo para casos não lineares. |
| `use_skolemization` | `true` | Fallback de skolemização. |
| `simplify_level` | `2` | Cadeia escalonada de simplificação (`0` pula, `1` simplifica, `2` simplifica + propaga, `3+` acrescenta simplificação de contexto). |

### `InterpolationConfig` — interpolação de Craig {#interpolationconfig-craig-interpolation}

Usada por `InterpolationEngine` para verificação composicional e síntese
de invariantes indutivos.

| Campo | Padrão | Efeito |
|-------|--------|--------|
| `algorithm` | `MBI` | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`. |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | Executa um simplificador de interpolantes sobre o resultado. |
| `timeout_ms` | `5 000` | Orçamento por consulta. |
| `quantifier_elimination` | `true` | Quando `false`, a projeção pula QE — a metade `A ⇒ I` de McMillan permanece sólida; a metade `I ∧ B ⇒ ⊥` perde precisão. |
| `max_projection_vars` | `100` | Rejeita a projeção MBI quando o conjunto de eliminação excede este limite — exponencial no número de variáveis para algumas teorias. |

### `StaticVerificationConfig` — verificação de limites / segurança {#staticverificationconfig-bounds-safety-verification}

Usada por `StaticVerifier` para eliminação em tempo de compilação de
verificações em tempo de execução.

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `timeout_ms` | `30 000` | Tempo de relógio global para o verificador. |
| `constraint_timeout_ms` | `100` | Orçamento por restrição. |
| `enable_proofs` | `true` | Solicita geração de provas. |
| `enable_unsat_cores` | `true` | Extrai núcleos insatisfatíveis mínimos. |
| `minimize_cores` | `true` | Itera para encontrar um núcleo mínimo. |
| `enable_caching` | `true` | Consultas ao cache de provas. |
| `max_cache_size` | `10 000` | Limite de entradas no cache de provas. |
| `auto_tactics` | `true` | Usa a seleção automática de táticas do adaptador. |
| `memory_limit_mb` | `4096` | Teto de memória de todo o processo. |

### `SubsumptionConfig` — subtipagem de refinamento {#subsumptionconfig-refinement-subtyping}

Usada internamente por `SubsumptionChecker`.

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `cache_size` | `10 000` | Limite LRU do cache de resultados de subsunção. |
| Tempo limite de consulta de subsunção | `100` ms | Orçamento por consulta em `SubsumptionConfig`; atualizado dinamicamente sempre que `[verify].solver_timeout_ms` ou `RefinementConfig.timeout_ms` muda. |

### `BisimulationConfig` — bissimulação coindutiva {#bisimulationconfig-coinductive-bisimulation}

Usada por `BisimulationChecker` para verificações de observação finita.
Um limite de desdobramento ou uma clausura recursiva não resolvida retorna
`Unknown`. Esquemas de tipo não estabelecem provas de maior ponto fixo ou
produtividade. Para modelos tipados explícitos, veja
[coindução em nível de modelo](../verification/solver-tuning.md#coinduction-over-a-typed-model).

| Campo | Padrão | Efeito |
|-------|--------|--------|
| `max_depth` | `100` | Teto rígido sobre o desdobramento de destrutores recursivos. |
| `timeout_ms` | `30 000` | Orçamento por consulta. |
| `generate_counterexamples` | `true` | Quando `false`, deixa o slot de contraexemplo vazio para economizar trabalho de formatação. |
| `infinite_strategy` | `BoundedUnfolding` | Um dentre `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid`. |

### `SepLogicConfig` — lógica de separação {#seplogicconfig-separation-logic}

Usada por `SepLogicEncoder` para verificação de formato de heap.

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `entailment_timeout_ms` | `5 000` | Orçamento por acarretamento (*entailment*). |
| `max_unfolding_depth` | `10` | Limite no desdobramento de predicados recursivos. |
| `enable_frame_inference` | `true` | Controla `infer_frame`; quando `false`, retorna falha tipada para que chamadores que precisam apenas da validade do acarretamento pulem o cálculo residual. |

### `UnsatCoreConfig` — extração de núcleo insatisfatível mínimo {#unsatcoreconfig-minimal-unsat-core-extraction}

Usada por `UnsatCoreExtractor`.

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `minimize` | `true` | Itera para encontrar um núcleo mínimo. |
| `quick_extraction` | `false` | Troca minimalidade por velocidade. |
| `max_iterations` | `100` | Limite na contagem de iterações de minimização. |
| `timeout_ms` | `10 000` | Orçamento por extração. |
| `proof_based` | `false` | Usa a API de provas do adaptador em vez de rastreamento por suposições. |

### `ParallelConfig` — portfólio + cube-and-conquer {#parallelconfig-portfolio-cube-and-conquer}

Usada por `ParallelSolver` para resolução multiestratégia / multithread.

| Campo | Padrão | Efeito |
|-------|--------|--------|
| `num_workers` | `cpus()` | Quantidade de threads. |
| `strategies` | `default_strategies()` | Lista de estratégias por worker. |
| `timeout_ms` | `30 000` | Timeout global. |
| `enable_sharing` | `true` | Chave mestra para qualquer troca entre workers. |
| `enable_lemma_exchange` | `true` | Chave por recurso; efetiva apenas quando `enable_sharing` também é verdadeira. |
| `race_mode` | `true` | O primeiro worker conclusivo encerra os demais. |
| `lemma_exchange_interval_ms` | `500` | Frequência com que workers trocam cláusulas aprendidas. |
| `max_lemmas_per_exchange` | `10` | Limite de tamanho da carga por rodada de troca. |
| `enable_cube_and_conquer` | `false` | Particionamento do espaço de busca. |
| `cubes_per_worker` | `4` | Alvo de particionamento. |

### `OptimizerConfig` — otimização MaxSAT / Pareto {#optimizerconfig-maxsat-pareto-optimisation}

Usada por `SmtOptimizer` para otimização de restrições suaves.

| Campo | Padrão | Efeito |
|-------|--------|--------|
| `incremental` | `true` | Controla manipulação de escopo `push` / `pop`. Quando `false`, push / pop são operações nulas (pareadas para que a pilha permaneça balanceada). |
| `max_solutions` | `Some(100)` | Teto para enumeração da frente de Pareto — um limite, não ilimitado. |
| `timeout_ms` | `30 000` | Orçamento por consulta. |
| `enable_cores` | `true` | Extrai núcleos insatisfatíveis para depuração de restrições suaves. |
| `method` | `Lexicographic` | Um dentre `Lexicographic` / `Pareto` / `Independent` / `Box`. |

### `CacheConfig` — cache de resultados de verificação {#cacheconfig-verification-result-cache}

Usada por `VerificationCache` para reutilização de resultados SMT entre
compilações.

| Campo | Padrão | Efeito |
|-------|--------|--------|
| `max_size` | `2 000` | Teto de entradas LRU. |
| `max_size_bytes` | `500 MB` | Teto de memória. |
| `ttl` | `30 days` | Expiração de resultados. |
| `statistics_driven` | `true` | Quando `false`, armazena tudo em cache; quando `true`, condiciona inserções às estatísticas de trabalho por consulta (decisões / conflitos / tempo decorrido) para que consultas triviais não poluam o cache. |
| `min_decisions_to_cache` | `1 000` | Limiar da chave orientada a estatísticas. |
| `min_conflicts_to_cache` | `100` | Limiar da chave orientada a estatísticas. |
| `min_solve_time_ms` | `100` | Limiar da chave orientada a estatísticas. |

## Conectando camadas {#wiring-layers}

A mesma configuração conceitual pode precisar ser conectada em várias
camadas porque os chamadores podem desativá-la de forma independente. O
verificador segue esta hierarquia ao repassar um parâmetro ajustável:

```text
intenção do chamador (flag da CLI / verum.toml / atributo @verify)
    ↓
Opções em nível de sessão (CompilerOptions)
    ↓
Configuração da fase (ex.: VerificationPhaseConfig)
    ↓
Configuração do subsistema (ex.: RefinementConfig)
    ↓
Setters do trait de adaptador (tipados; nunca chaves brutas de parâmetro de resolvedor)
```

Quando um controle é documentado, mas falta uma camada nessa cadeia, o
campo fica **inerte** — ele parece configurável, mas as camadas inferiores
ignoram a mudança. A CI do verificador fixa todo campo de configuração com
ramos pareados de disparo / não disparo para que uma conexão incompleta
seja uma falha rígida de teste, não uma opção silenciosamente ignorada.

## Veja também {#see-also}

- **[Verificação → roteamento SMT](/pt-br/docs/verification/smt-routing)** —
  política de roteamento voltada ao usuário.
- **[Verificação → reflexão de refinamento](/pt-br/docs/verification/refinement-reflection)**
  — quais funções são refletidas e no que se tornam.
- **[Verificação → provas](/pt-br/docs/verification/proofs)** — a DSL de
  táticas.
- **[Referência → verum.toml](/pt-br/docs/reference/verum-toml)** — como
  os campos do manifesto mapeiam para essas configurações.
