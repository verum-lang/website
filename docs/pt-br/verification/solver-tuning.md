---
sidebar_position: 31
title: Ajuste do Solucionador
description: "Referência completa para ajustar o motor de verificação formal do Verum — orçamentos agnósticos ao solucionador, estratégias, perfis, substituições por módulo, parâmetros de subsistemas e receitas de fluxo de trabalho."
locale: "pt-br"
canonicalId: "verification/solver-tuning"
canonicalSha256: "38ffdd2eb3b541f7"
slug: "/pt-br/docs/verification/solver-tuning"
---

# Ajuste do Solucionador {#solver-tuning}

Esta página é o **manual do operador** para o motor de verificação
agnóstico ao solucionador do Verum: orçamentos, estratégias, perfis,
substituições por módulo e controles de ajuste de subsistemas para
eliminação de quantificadores, interpolação, verificação estática,
lógica de separação, núcleos insatisfatíveis (unsat cores), portfólios
paralelos e cache de resultados.

Se você só deseja aumentar o orçamento por função, use
`@verify(thorough)` e pare a leitura por aqui. Se você precisa limitar
o uso de memória em CI, ajustar a eliminação de quantificadores ou a
interpolação, ou depurar uma prova travada, esta é a página para salvar
nos favoritos.

As implementações subjacentes dos solucionadores são detalhes internos
do compilador; manifestos públicos e flags de CLI expõem controles em
nível de estratégia e de subsistema, em vez de tabelas específicas de
fornecedores de backend.

## Receitas rápidas — do sintoma ao ajuste {#symptom-to-knob}

| Sintoma | Primeiro ajuste a alterar | Onde |
|---|---|---|
| Uma função difícil expira por tempo limite | `@verify(thorough)` (2× tempo limite + corrida em portfólio) | Atributo da função |
| Inspecionar consultas geradas ou tempos por cláusula | `verum verify --dump-smt <DIR>` / `--profile-obligation` | Flag de CLI |
| Build de CI gastando tempo demais na verificação | `--timeout <SECS>` ou `[verify] total_budget` | CLI / `verum.toml` |
| Laços de quantificadores / `forall` retornando `Unknown` | Ajustar eliminação de quantificadores / limites de MBQI / E-matching | `[verify.solver.qe]` |
| Prova de nível de auditoria exigindo verificação cruzada | `@verify(certified)` ou `verum verify --mode certified` | Atributo / CLI |
| Iteração rápida durante prototipagem | `@verify(runtime)` ou `verum verify --mode runtime` | Atributo / CLI |

---

## Início rápido {#quick-start}

Mantenha os objetivos de prova na aritmética linear inteira decidível (`QF_LIA`) para que o solucionador SMT os descarregue em milissegundos sob o orçamento padrão do solucionador:

```verum
/// Linear integer arithmetic (QF_LIA) discharges in milliseconds under default budgets.
fn clamp_u16(x: Int) -> Int
    ensures result >= 0 && result <= 65535
{
    if x < 0 { 0 } else if x > 65535 { 65535 } else { x }
}

theorem clamped_shift_bounded(x: Int)
    requires x >= 0 && x <= 100
    ensures x + 1 >= 1 && x + 1 <= 101
{
    proof by auto
}

fn main() {
    assert_eq(clamp_u16(-5), 0);
    assert_eq(clamp_u16(70000), 65535);
    assert_eq(clamp_u16(443), 443);
    print(f"solver-tuning clamp_u16(443) = {clamp_u16(443)}");
}
```

## Como ler esta página {#how-to-read-this-page}

Cada subseção aborda **uma struct de configuração** na pilha de
verificação. Para cada uma, você encontra:

- **Proprietário** — qual subsistema é dono da struct.
- **Onde é definido** — seção do manifesto, flag de CLI ou atributo
  `@verify`.
- **Padrão** — o valor obtido de `Default::default()`.
- **Efeito** — o que a alteração do valor realmente faz.
- **Escopo de conexão** — qual escopo de parâmetro do adaptador do
  solucionador (global, Config ou Solver) o campo alcança; consulte
  [disciplina de escopo](#parameter-scope-discipline) para saber por que
  isso importa.

Cada campo listado controla a invocação correspondente do solucionador.

:::info{title="Configuração de manifesto"}
`[verify.solver]` e suas subtabelas são desserializadas com
`deny_unknown_fields`: uma chave ou tabela com erro de digitação falha
na análise sintática e aponta o item inválido. Uma tabela parcial é
aceita — todo campo possui valor padrão, portanto definir uma chave
mantém as chaves irmãs e as demais tabelas intactas.

Os nomes das subtabelas seguem o subsistema de verificação:
`[verify.solver.qe]`, `[verify.solver.interpolation]`,
`[verify.solver.static]`, `[verify.solver.bisimulation]`,
`[verify.solver.sep_logic]`, `[verify.solver.unsat_core]`,
`[verify.solver.optimizer]`, `[verify.solver.parallel]` e
`[verify.solver.cache]`.

Os orçamentos de verificação de nível superior (`solver_timeout_ms`,
`default_strategy`, `total_budget`, `slow_threshold`), os perfis
nomeados `[verify.profiles.<name>]` e as substituições
`[verify.modules."<path>"]` residem diretamente sob `[verify]`. Duas
structs internas nesta página — `RefinementConfig` e
`SubsumptionConfig` — herdam seus orçamentos de `[verify]` em vez de
expor tabelas dedicadas no manifesto.
:::

---

## Três camadas de ajuste {#three-layers-of-tuning}

Quando você ajusta o solucionador, o valor flui através de três
camadas aninhadas:

```
verum.toml [verify.*]            ← política persistente do projeto
   ↓
CLI flag (--solver, --timeout)   ← substituição por invocação
   ↓
@verify(strategy) attribute      ← substituição por função
```

A camada **mais específica** prevalece. A ordem de precedência planejada
(maior → menor; observe que `[verify.modules."<path>"]` e
`fail_on_divergence` são atualmente analisados como chaves prospectivas do
manifesto e ainda não estão conectados ao despacho de verificação):

1. Flag de CLI (`verum verify --timeout 60`, em segundos inteiros)
2. Perfil ativo do manifesto (`[verify.profiles.<name>]` quando
   `--verify-profile <name>`)
3. Substituição por módulo no manifesto (`[verify.modules."<path>"]`)
4. `[verify]` / `[verify.solver]` de nível superior
5. Atributo `@verify(strategy)` na função
6. Padrão embutido

Dentro da camada 4 (manifesto), as structs abaixo constituem o esquema
autoritativo.

---

## Orçamentos de verificação, perfis e substituições de módulo {#verification-budgets-profiles-and-module-overrides}

A maioria dos projetos precisa apenas de configurações de nível
superior em `[verify]`, perfis nomeados selecionados com
`verum verify --verify-profile <name>` e substituições por módulo:

```toml
[verify]
default_strategy      = "formal"     # padrão de @verify (a CLI `verum verify` usa `--mode proof` por padrão)
solver_timeout_ms     = 10_000       # orçamento base; fast=0.3x, thorough=2x, certified=3x, synthesize=5x
total_budget          = "120s"
slow_threshold        = "5s"
fail_on_divergence    = true         # chave prospectiva do manifesto

[verify.modules."crypto.signing"]    # chave prospectiva de substituição por módulo
strategy              = "certified"
solver_timeout_ms     = 60_000

[verify.profiles.ci]
default_strategy      = "fast"
solver_timeout_ms     = 3_000
total_budget          = "60s"

[verify.profiles.release]
default_strategy      = "certified"
solver_timeout_ms     = 300_000
fail_on_divergence    = true
```

---

## RefinementConfig — subtipagem de tipos de refinamento {#refinementconfig-refinement-type-subtyping}

**Proprietário**: `verum_types::refinement::RefinementChecker`.

**Onde é definido**: `[verify]` de nível superior (`solver_timeout_ms`)
e substituições por módulo (`[verify.modules."<path>"]`).

**Quando é usado**: sempre que o verificador de tipos prova uma
subtipagem de refinamento `T{φ1} <: T{φ2}` — o que ocorre em todo lugar
em que refinamentos aparecem, incluindo argumentos de função, tipos de
retorno e vinculações `let`.

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `enable_smt` | `true` | Quando `false`, recorre apenas à subsunção sintática — rápida, porém conservadora (rejeita programas válidos que exigem resolução formal). |
| `timeout_ms` | `100` | Orçamento de verificação por consulta. A especificação exige 10–500 ms para verificações de refinamento; valores fora dessa faixa disparam um aviso durante a verificação de tipos. |
| `enable_cache` | `true` | Memoiza condições de verificação por sua impressão digital SHA-256. Desabilitar acrescenta ~30% ao tempo total de verificação. |
| `max_cache_size` | `10 000` | Limite LRU. Cada entrada ocupa ~512 B, logo 10 mil entradas ≈ 5 MB. |

**Receita — retorno rápido na IDE**:

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.cache]
max_size          = 50_000   # cache maior = mais reaproveitamento
```

**Receita — CI rigoroso**:

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000   # generoso; CI prioriza correção, não latência
```

---

## QEConfig — eliminação de quantificadores {#qeconfig-quantifier-elimination}

**Proprietário**: `verum_smt::quantifier_elim::QuantifierEliminator`.

**Usado por**: síntese de invariantes, cálculo de pré-condição mais
fraca, projeção de refinamentos.

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `timeout_ms` | `5 000` | Orçamento do solucionador por chamada de QE. |
| `max_iterations` | `10` | Reservado para eliminação iterativa de quantificadores (atualmente sem uso). |
| `use_qe_lite` | `true` | Tenta primeiro a tática `qe-light` do solucionador — rápida para aritmética linear. |
| `use_qe_sat` | `true` | Pré-processa via SAT fórmulas densas em Booleanos antes da QE. |
| `use_model_projection` | `true` | Projeção baseada em modelos para casos não lineares. |
| `use_skolemization` | `true` | Recurso alternativo via funções de Skolem quando QE-lite + projeção falham. |
| `simplify_level` | `2` | Consulte a tabela de cadeias abaixo. |

`simplify_level` mapeia para cadeias crescentes de táticas do solucionador:

| Nível | Cadeia |
|-------|--------|
| `0` | `skip` (identidade — sem reescrita) |
| `1` | `simplify` |
| `2` (padrão) | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

Níveis mais altos produzem invariantes menores e mais legíveis, porém
consomem mais tempo. `0` é útil quando você deseja alimentar o resultado
da QE diretamente em um reescritor subsequente que possui seu próprio
simplificador.

---

## InterpolationConfig — interpolação de Craig {#interpolationconfig-craig-interpolation}

**Proprietário**: `verum_smt::interpolation::InterpolationEngine`.

**Usado por**: verificação composicional (dividir um objetivo difícil
em A ⇒ I, I ∧ B ⇒ ⊥), síntese de invariantes indutivos (usar o
interpolante como invariante candidato).

| Campo | Padrão | Efeito |
|-------|--------|--------|
| `algorithm` | `MBI` | Escolha: `McMillan` (baseado em provas, mais forte), `Pudlak` (dual, mais fraco), `Dual` (combina ambos), `Symmetric` (evita viés McMillan/Pudlak), `MBI` (baseado em modelos, nativo do solucionador), `PingPong` / `Pogo` (especializados). |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | Executa `simplify` sobre o resultado antes de retornar. |
| `timeout_ms` | `Some(5 000)` | Orçamento do solucionador por interpolação; `None` = ilimitado (apenas para execuções offline). |
| `proof_based` | `false` | Reservado para alternativa baseada em provas. |
| `model_based` | `true` | Reservado para dica de alternativa MBI. |
| `quantifier_elimination` | `true` | Quando `false`, `project_onto_shared` da MBI ignora a QE e retorna a fórmula original. A correção de McMillan (`A ⇒ I`) é preservada; a metade `I ∧ B ⇒ ⊥` se degrada. |
| `max_projection_vars` | `100` | Rejeita a projeção MBI quando o conjunto de eliminação é maior — exponencial em algumas teorias. |

**Receita — heaps grandes**:

```toml
[verify.solver.interpolation]
algorithm            = "MBI"
quantifier_elimination = false   # ~30% de redução no codificador
max_projection_vars  = 50         # desiste antes em caso de explosão combinatória
```

---

## StaticVerificationConfig — limites e segurança {#staticverificationconfig-bounds-safety}

**Proprietário**: `verum_smt::static_verification::StaticVerifier`.

**Usado por**: eliminação em tempo de compilação de verificações em
tempo de execução (controlada internamente via `CompilerOptions` / `VerificationPhaseConfig.enable_bounds_elimination`).

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `timeout_ms` | `30 000` | Tempo de relógio global para toda a passagem do verificador. |
| `constraint_timeout_ms` | `100` | Orçamento do solucionador por restrição — aciona degradação graciosa (a restrição permanece no CFG em tempo de execução em vez de ser eliminada). |
| `enable_proofs` | `true` | Solicita geração de provas ao solucionador. |
| `enable_unsat_cores` | `true` | Extrai núcleos insatisfatíveis mínimos para diagnósticos. |
| `minimize_cores` | `true` | Itera para encontrar um núcleo *mínimo* (mais custoso). |
| `enable_caching` | `true` | Consultas ao cache de provas entre execuções. |
| `max_cache_size` | `10 000` | Limite LRU sobre o cache de provas. |
| `enable_parallel` | `false` | Reservado — os contextos atuais do adaptador do solucionador não são Send/Sync. |
| `num_workers` | `cpus().max(4)` | Reservado. Piso fixado em 4, portanto uma máquina com 2 núcleos ainda registra 4. |
| `auto_tactics` | `true` | Usa seleção automática de táticas do solucionador ao construir solucionadores. |
| `memory_limit_mb` | `Some(4096)` | Teto de memória em nível de processo — consulte [disciplina de escopo de parâmetros](#parameter-scope-discipline) para entender por que isto é global, e não por solucionador. |

---

## Motor de ponto fixo — cláusulas de Horn e relações recursivas {#fixedpoint-engine-horn-clauses-and-recursive-relations}

A API de integração em Rust `verum_smt::fixedpoint::FixedPointEngine`
resolve cláusulas de Horn restritas (CHC) e relações recursivas sobre o
solucionador interno de ponto fixo do compilador. Registrar uma relação
transfere sua declaração ao motor e retorna um identificador
compartilhado. A declaração retém os tipos exatos de seus argumentos,
incluindo larguras de vetores de bits e sorts nomeados. Fatos preservam
valores literais; cláusulas de Horn vinculam universalmente suas
variáveis declaradas e retêm suas restrições. `RecursivePredicate.vars`,
`DatalogRule.vars` e `CHC.vars` declaram esses vinculadores
explicitamente; constantes simbólicas não declaradas são rejeitadas.
Toda premissa recursiva e toda guarda participam da implicação.
Definições recursivas são validadas completamente antes que suas regras
sejam instaladas. Registrar uma relação isoladamente não adiciona fatos.
Um ciclo recursivo sem semente, portanto, não deriva nada no menor ponto
fixo.

Para uma consulta de derivabilidade, `Sat` significa que o átomo
consultado decorre das regras registradas, e `Unsat` significa que não
decorre. `Unknown` é inconclusivo; não deve descarregar uma obrigação de
prova. Defina limites do motor e de recursos por meio de parâmetros do
motor agnósticos ao solucionador passados para `set_params`. Uma resposta
do solucionador não é um certificado de prova verificado pelo núcleo.

`validate_solution` verifica uma interpretação completa proposta contra
cada regra original, asserção de fundo e propriedade global fornecida.
Cada relação possui parâmetros simbólicos explícitos e distintos em sua
ordem de argumentos registrada. Seu corpo deve ser uma fórmula de teoria
livre de quantificadores sobre esses parâmetros; referências a
predicados recursivos, símbolos livres e definições ocultas de funções
são recusados. Interpretações ausentes ou desconhecidas e tipos de
argumentos incompatíveis constituem erros. Uma asserção de fundo falsa é
verificada como uma obrigação, em vez de ser assumida para tornar toda
prova vacua.

A validação usa um novo solucionador e aceita apenas quando toda obrigação
negada é insatisfatível. `validate_solution_with_config` aceita uma
`ContextConfig` para essa verificação; um resultado desconhecido retém
seu motivo como erro. A aceitação estabelece uma sobreaproximação
indutiva, não o menor ponto fixo nem a correção do programa-fonte.
Respostas brutas de consulta são expostas separadamente e não são
convertidas em soluções vazias. Um corpo de predicado como `x >= 0` é
uma propriedade dos estados daquela relação, não um invariante global
incondicional.

`RecursiveProgramVerifier.verify_recursive_program` verifica um
`RecursiveProgram` explícito: declarações de relações, regras de Horn e
valores `VerificationCondition` quantificados universalmente. Cada
condição vincula suas entradas, saídas e variáveis intermediárias,
especifica hipóteses de relações alcançáveis e restrições de caminho, e
enuncia a asserção exigida. Todas as relações são registradas antes das
regras, permitindo recursão mútua. Definições ou condições de segurança
ausentes, relações desconhecidas, variáveis não vinculadas e tipos
incompatíveis constituem erros; uma relação intencionalmente vazia exige
uma regra explícita com guarda falsa.

O verificador reduz a negação de cada asserção a uma nova relação de
violação. Ele retorna `Verified` somente quando toda violação é
inalcançável, ou `Refuted` com o índice da condição que falhou e
qualquer resposta bruta de backend. Um resultado desconhecido é um erro,
incluindo exaustão de recursos. Cada chamada usa um motor novo para que
modelos anteriores e registros com falha não possam afetar verificações
posteriores. `verify_recursive_program_with_params` aceita parâmetros do
motor de ponto fixo e de recursos; a chamada padrão usa o algoritmo CHC
SPACER e o tempo limite padrão de verificação.

Trata-se de correção parcial do modelo fornecido. O chamador deve
estabelecer que suas regras cobrem o programa real e que suas condições
expressam o contrato pretendido. A terminação é uma verificação separada
sobre o modelo explícito de autochamação e a função de ranqueamento;
nenhum dos resultados estabelece correspondência com o código-fonte nem
fornece um certificado verificado pelo núcleo.

Esta é uma API de integração de solucionador em Rust, não uma anotação de
código-fonte Verum.

---

## SubsumptionConfig — detalhes internos da subtipagem de refinamentos {#subsumptionconfig-refinement-subtyping-internals}

**Proprietário**: `verum_smt::subsumption::SubsumptionChecker`.

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `cache_size` | `10 000` | Limite LRU sobre o cache de resultados. |
| Tempo limite por consulta | `100` ms | Orçamento de verificação por consulta em `SubsumptionConfig`. **Atualizado dinamicamente** sempre que `RefinementConfig.timeout_ms` ou `[verify].solver_timeout_ms` muda, para que o novo orçamento entre em vigor imediatamente. |

Esta é uma struct interna; você normalmente não a configura diretamente
— `[verify].solver_timeout_ms` e `RefinementConfig.timeout_ms` propagam-se
para cá.

---

## Funções de ranqueamento sobre transições guardadas {#ranking-functions-over-guarded-transitions}

`verum_smt::ranking::RankingFunction::verify` aceita parâmetros
simbólicos explícitos, um predicado de domínio, argumentos sucessores
guardados e uma `ContextConfig`. Ela prova que o domínio implica tanto
um ranque inteiro não negativo quanto a restrição adicional do candidato.
Para cada transição, o domínio e a guarda de caminho devem implicar que
os argumentos sucessores simultâneos permanecem no domínio e diminuem
estritamente o ranque. A restrição adicional é provada, nunca assumida
para ocultar contraexemplos.

Somente `Unsat` de cada obrigação negada conta como sucesso. `false`
refuta o ranque candidato; não prova não terminação. `Unknown` do
solucionador e modelos malformados retornam erros. Os parâmetros devem ser
constantes simbólicas distintas, e cada sucessor deve possuir o sort
exato correspondente. As configurações de recursos aplicam-se a cada
obrigação.

`RecursiveProgramVerifier::verify_termination` usa o mesmo verificador
com os parâmetros explícitos da função e suas autochamadas guardadas.
Estas são APIs de modelo em Rust; elas não certificam corpos de
código-fonte arbitrários, arestas recursivas omitidas, recursão mútua,
semântica de estouro de inteiros ou reprodução no núcleo. Adaptadores de
código-fonte devem fornecer toda transição relevante e contabilizar a
execução interveniente.


### Verificação de corpos de laços estruturados {#checking-structured-loop-bodies}

`verify_loop_invariant_with_precondition` verifica um predicado de
entrada explícito, invariante, corpo, condição de saída e pós-condição.
A inicialização deve decorrer do predicado de entrada e dos tipos
escalares declarados. A preservação verifica o invariante no estado
sucessor real, e a suficiência de saída verifica a pós-condição.
`verify_termination_in_domain` usa a mesma redução de corpo e o
verificador de ranqueamento compartilhado para provar não negatividade,
fechamento de domínio e decréscimo estrito. O chamador também deve
estabelecer a entrada no domínio fornecido.

O corpo suportado consiste em expressões `Int` e `Bool`, atribuições
sequenciais, vinculações locais simples em escopo, blocos e ramificações
condicionais. Cada atribuição lê o estado precedente. Ramificações
convergem por meio de expressões condicionais tipadas, preservando ambos
os caminhos sem enumerar combinações de caminhos; caudas de bloco e
vinculações sombreadas retêm seu significado léxico. Adição, subtração,
multiplicação e negação executadas devem permanecer dentro dos limites de
inteiros com sinal de 64 bits em cada passo intermediário. Condições de
ramificação e de curto-circuito Booleano guardam essas obrigações de
segurança. Termos de especificação usam aritmética inteira matemática
sobre estados-fonte limitados.

Nomes desconhecidos, tipos incompatíveis e efeitos não suportados
retornam erros. Chamadas, mutações de referências ou agregados, laços
aninhados, transferências antecipadas de controle, guardas de padrão,
divisão, resto e operações bit a bit exigem semântica adicional e são
rejeitados. A API legada `verify_loop_invariant` não fornece nenhuma
suposição de entrada além dos tipos; `verify_termination` não fornece
nem restrição de domínio nem condição de saída. Nenhuma delas infere
suposições ausentes a partir do invariante ou ranque candidato. Essas
APIs em Rust verificam o fragmento de AST suportado; elas não certificam
saída arbitrária de compilador nem produzem certificados de núcleo.


### Condições de enquadramento escalar {#scalar-frame-conditions}

`verify_frame_condition_with_precondition` usa a mesma transição de
código-fonte verificada para provar que cada variável de estado fora da
lista `modifies` mantém seu valor original no retorno. Ela verifica o
corpo completo, incluindo blocos aninhados, ramificações, variáveis
locais em escopo e segurança aritmética intermediária. A API de
conveniência `verify_frame_condition` assume apenas os tipos declarados
na entrada. Nomes desconhecidos na lista `modifies` são erros, e
permitir que toda variável mude não contorna a validação do corpo.
Somente uma obrigação provada tem sucesso; contraexemplos e resultados
inconclusivos do solucionador são erros.

Trata-se de um enquadramento de pós-estado para o fragmento escalar
suportado. Uma escrita temporária seguida de restauração pode
satisfazê-lo. Não é uma garantia de rastro de escrita, aliasing de heap
ou interferência concorrente; chamadas e efeitos de memória precisam de
sua própria semântica verificada antes que essas APIs possam aceitá-los.

---

## BisimulationConfig — equivalência coindutiva {#bisimulationconfig-coinductive-equivalence}

**Proprietário**: `verum_smt::coinductive::BisimulationChecker`.

**Escopo**: o verificador de observações em nível de expressão em Rust.
Um esquema de tipo no código-fonte por si só não pode estabelecer um
maior ponto fixo nem produtividade.

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `max_depth` | `100` | Limite rígido para o desdobramento de destrutores recursivos. A exaustão retorna `Unknown`. |
| `timeout_ms` | `30 000` | Orçamento do solucionador por consulta. |
| `generate_counterexamples` | `true` | Quando `false`, deixa o espaço do contraexemplo como `None` para economizar trabalho de formatação — útil quando você precisa apenas da resposta Booleana. |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` verifica observações finitas; a exaustão é inconclusiva. `CoinductiveHypothesis` não consegue descarregar observações recursivas não resolvidas. `GreatestFixpoint` exige um modelo resolvido e retorna um resultado desconhecido na API apenas de expressões. `Hybrid` preserva essas limitações. |

### Coindução sobre um modelo tipado {#coinduction-over-a-typed-model}

`verum_smt::coinductive::CoinductionModel` verifica uma relação
candidata `R` sobre estados simbólicos pareados. As representações de
estado à esquerda e à direita podem ter sorts diferentes; cada estado
inicial e cada sucessor devem preservar o sort de seu respectivo lado.
Todo par de observações deve ter sorts correspondentes.

O modelo fornece estados iniciais, pares de observações e pares
sucessores. `verify(ContextConfig)` descarrega estas obrigações:

1. O par inicial pertence a `R`.
2. Todo par em `R` possui observações iguais, para **todo** par de
   observações.
3. Todo par sucessor de todo par em `R` pertence a `R`.

Juntas, as duas últimas obrigações afirmam `R ⊆ F(R)`, onde `F` conjuga
a igualdade de observações com a pertinência de todos os pares
sucessores em seu argumento de relação. Esse argumento ocorre apenas
positivamente, logo `F` é monótona. A coindução então fornece a
pertinência do par inicial ao maior ponto fixo de `F`. Expressões podem
depender de ambos os estados simbólicos: trata-se de um modelo de seu
comportamento conjunto, não de uma suposição de implementações
independentes.

Cada obrigação é verificada perguntando se sua negação é satisfatível.
Somente `Unsat` a descarrega. `CandidateRefuted` identifica a obrigação
que falhou e inclui um contraexemplo do solucionador quando disponível;
um candidato refutado não prova que os estados iniciais sejam
inequivalentes. `Unknown` permanece inconclusivo, e a política de
recursos configurada aplica-se a cada consulta ao solucionador.

Isso estabelece um teorema sobre o modelo fornecido. Conectar
observações e sucessores à execução real do código-fonte, provar
produtividade e reproduzir evidências no núcleo de provas do Verum são
obrigações separadas. O verificador exclusivo de expressões não
constrói essa correspondência automaticamente.

---

## SepLogicConfig — lógica de separação {#seplogicconfig-separation-logic}

**Proprietário**: `verum_smt::separation_logic::SepLogicEncoder`.

**Usado por**: verificação de formas de heap (listas encadeadas,
árvores, predicados de grafos).

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `entailment_timeout_ms` | `5 000` | Orçamento do solucionador por acarretamento. |
| `max_unfolding_depth` | `10` | Limite para o desdobramento de predicados recursivos (`ListSeg`, `TreePred`). |
| `enable_frame_inference` | `true` | Controla `infer_frame`; quando `false`, retorna falha tipada para que chamadores que precisam apenas da validade do acarretamento pulem o cálculo residual (~30% de redução no codificador em heaps grandes). |
| `enable_symbolic_execution` | `true` | Reservado — recurso ainda não habilitado por padrão no codificador. |
| `enable_caching` | `true` | Reservado — a infraestrutura de cache de codificação existe, mas ainda não é lida. |

---

## UnsatCoreConfig — extração de núcleo mínimo {#unsatcoreconfig-minimal-core-extraction}

**Proprietário**: `verum_smt::unsat_core::UnsatCoreExtractor`.

**Usado por**: relato de erros de tipos de refinamento (quais cláusulas
entram em contradição?), depuração de busca de provas.

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `minimize` | `true` | Itera para encontrar um núcleo *mínimo*. |
| `quick_extraction` | `false` | Troca minimalidade por velocidade — retorna o primeiro núcleo insatisfatível que o solucionador encontrar. |
| `max_iterations` | `100` | Limite na contagem de iterações de minimização. |
| `timeout_ms` | `Some(10 000)` | Orçamento do solucionador por extração — incorporado nos mesmos `Params` que definem `unsat_core: true`. |
| `proof_based` | `false` | Usa a API de provas do solucionador em vez de rastreamento de suposições — mais lento, porém mais preciso. |

---

## ParallelConfig — portfólio + cube-and-conquer {#parallelconfig-portfolio-cube-and-conquer}

**Proprietário**: `verum_smt::parallel::ParallelSolver`.

**Usado por**: modos `@verify(thorough)` e `@verify(certified)` —
múltiplos trabalhadores de solucionador competem para descarregar o
mesmo objetivo.

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `num_workers` | `cpus()` | Contagem de threads de trabalho. |
| `strategies` | `default_strategies()` | Lista de estratégias por trabalhador (lógica, táticas, semente). |
| `timeout_ms` | `Some(30 000)` | Tempo limite global. |
| `enable_sharing` | `true` | **Portão mais amplo** — precisa ser verdadeiro para *qualquer* troca entre trabalhadores. |
| `enable_lemma_exchange` | `true` | Portão por funcionalidade; efetivo apenas quando `enable_sharing` também for verdadeiro. |
| `race_mode` | `true` | O primeiro a terminar encerra os demais. |
| `lemma_exchange_interval_ms` | `500` | Frequência com que os trabalhadores trocam cláusulas aprendidas. |
| `max_lemmas_per_exchange` | `10` | Limite de tamanho de carga útil por rodada. |
| `enable_cube_and_conquer` | `false` | Particionamento do espaço de busca. |
| `cubes_per_worker` | `4` | Meta de particionamento. |

**Receita — verificação determinística**:

```toml
[verify.solver.parallel]
enable_sharing  = false   # sem comunicação cruzada
race_mode       = false   # todos os trabalhadores terminam; resultado estável
num_workers     = 1       # thread única para reprodutibilidade completa
```

---

## OptimizerConfig — MaxSAT / Pareto {#optimizerconfig-maxsat-pareto}

**Proprietário**: `verum_smt::optimizer::MaxSATSolver` / `verum_smt::optimizer::ParetoOptimizer` (subsistema de otimização módulo teorias).

**Usado por**: otimização módulo teorias (refinamento de melhor esforço,
resolução de restrições flexíveis ponderadas).

| Campo | Padrão | Efeito |
|-------|--------|--------|
| `incremental` | `true` | Controla a manipulação de escopo `push` / `pop`. Quando `false`, `push`/`pop` não têm efeito (pareados para que a pilha permaneça balanceada). |
| `max_solutions` | `Some(100)` | Teto para enumeração da frente de Pareto. Não é ilimitado — uma frente mais larga que 100 é truncada. |
| `timeout_ms` | `Some(30 000)` | Orçamento do solucionador por consulta. |
| `enable_cores` | `true` | Extrai núcleos insatisfatíveis para depuração de restrições flexíveis. |
| `method` | `Lexicographic` | `Lexicographic` (priorizado) / `Pareto` (fronteira) / `Independent` / `Box` (caixa delimitadora). |

---

## CacheConfig — cache de resultados de verificação {#cacheconfig-verification-result-cache}

**Proprietário**: `verum_smt::verification_cache::VerificationCache`.

**Usado por**: reutilização de resultados SMT entre compilações (`.verum/verify-cache`).

| Campo | Padrão | Efeito |
|-------|-------:|--------|
| `max_size` | `2 000` | Limite de entradas. |
| `max_size_bytes` | `524_288_000` (`500 MB`) | Limite de memória (bytes `u64`). |
| `ttl` | `{ secs = 2_592_000, nanos = 0 }` (`30 days`) | Expiração dos resultados (tabela TOML `std::time::Duration`). |
| `statistics_driven` | `true` | Quando `false`, armazena tudo em cache. Quando `true`, condiciona inserções às estatísticas do solucionador. |
| `min_decisions_to_cache` | `1 000` | ≥ essa quantidade de decisões SMT → armazena em cache. |
| `min_conflicts_to_cache` | `100` | ≥ essa quantidade de conflitos → armazena em cache. |
| `min_solve_time_ms` | `100` | ≥ esse tempo decorrido → armazena em cache. |
| `distributed_cache` | `None` | Tabela opcional `DistributedCacheConfig` (`{ s3_url, cache_dir, trust, verify_signatures }`); para uma string de URL simples, use `[verify].distributed_cache` no nível superior. |

O cache orientado por estatísticas só é acionado para chamadores que
roteiam através de `VerificationCache::insert_with_stats`. O caminho
padrão `get_or_verify` usa `insert` incondicional, portanto os limiares
de estatísticas acima aplicam-se apenas quando os chamadores fornecem
estatísticas explicitamente.

---

## Disciplina de escopo de parâmetros {#parameter-scope-discipline}

A camada SMT possui três escopos de parâmetros distintos que **não são
intercambiáveis** — mesmo para a mesma chave de parâmetro:

| Escopo | Mecanismo | Persistência |
|--------|-----------|--------------|
| Global | Parâmetro de tempo de execução global ao processo | Global ao processo; a chamada mais recente prevalece. |
| Context | Opções de construção do contexto de verificação | Aplicado quando um novo contexto é inicializado. |
| Query | Parâmetros de solucionador por consulta | Com escopo restrito a uma única invocação de verificação. |

A alocação de escopo verificada por controle de verificação:

| Controle | Global | Context | Query |
|----------|:------:|:-------:|:-----:|
| Teto de memória (`memory_limit_mb`) | Suportado | Ignorado | Roteia consultas incorretamente |
| Semente de reprodutibilidade | Suportado | Parcial | Suportado |
| Seleção automática de táticas (`auto_tactics`) | Suportado | Suportado | Não suportado |
| Geração de provas (`enable_proofs`) | Suportado | Suportado | Não suportado |
| Tempo limite (`timeout_ms`) | Parcial | Suportado | Suportado |
| Extração de núcleo insatisfatível (`enable_unsat_cores`) | Não suportado | Suportado | Suportado — deve ser agrupado no mesmo lote de parâmetros que o tempo limite |
| Estratégia de quantificadores | n/a | n/a | Suportado (opção por consulta) |

:::warning{title="Não confie na sua intuição"}
Um parâmetro que parece configurável em qualquer escopo frequentemente
não é. O comportamento de ignorar silenciosamente do adaptador faz com
que uma escolha incorreta produza um modo de falha do tipo «a
configuração parece funcionar» que só aparece sob estresse
(`memory_max_size` é o exemplo canônico: defini-lo em `Config` permite que
a compilação tenha sucesso, mas o adaptador ignora o limite; defini-lo
em `Solver` faz o adaptador rotear mal consultas simples).

Se você estiver adicionando um novo parâmetro ao verificador, **verifique
empiricamente** em cada escopo antes de fazer o commit. A suíte de
conformidade do verificador inclui testes de regressão para todo
parâmetro conectado dessa forma.
:::

### Chamadas de parâmetros do solucionador são destrutivas {#solver-parameter-calls-are-destructive}

Uma armadilha sutil na fronteira do adaptador: aplicar um conjunto de
parâmetros a uma instância ativa do solucionador *substitui* seu estado
de parâmetros atual. O verificador agrupa cada parâmetro ajustável por
solucionador em uma única aplicação em lote por consulta, para que duas
chamadas adjacentes não apaguem acidentalmente as configurações uma da
outra. A suíte de conformidade possui um teste de regressão que fixa
esse comportamento de agrupamento.

---

## Fluxos de trabalho comuns {#common-workflows}

### Sensível à latência (IDE / durante a digitação) {#latency-sensitive-ide-on-type}

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.qe]
timeout_ms        = 500
simplify_level    = 1        # mais barato

[verify.solver.cache]
max_size          = 100_000  # janela de reutilização maior
ttl               = { secs = 604_800, nanos = 0 }  # 7 dias (tabela std::time::Duration; ou defina [verify].cache_ttl = "7d")
```

### CI / compilações de produção {#ci-production-builds}

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000
total_budget      = "120s"

[verify.solver.static]
auto_tactics      = false    # remove não determinismo heurístico
memory_limit_mb   = 16_384

[verify.solver.parallel]
enable_sharing    = false    # determinismo
race_mode         = false
num_workers       = 1
```

### Depuração profunda de provas {#deep-proof-debugging}

```toml
[verify.solver.unsat_core]
minimize          = true
proof_based       = true     # lento, porém preciso
timeout_ms        = 60_000

[verify.solver.optimizer]
incremental       = false    # sem reuso de escopo — estado limpo por consulta
```

### Ultraconservador (lançamento / artefatos certificados) {#ultra-conservative-release-certified-artefacts}

```toml
[verify]
default_strategy   = "certified"
solver_timeout_ms  = 60_000
fail_on_divergence = true

[verify.solver.static]
enable_proofs      = true

[verify.solver.parallel]
enable_sharing     = false
race_mode          = false

[verify.solver.unsat_core]
proof_based        = true
```

---

## Telemetria e inspeção {#telemetry-inspection}

Após uma compilação com `verum build --smt-stats` ou uma execução de
`verum verify`, inspecione o que cada configuração realmente realizou:

```bash
verum smt-stats              # legível por humanos
verum smt-stats --json       # legível por máquina
verum smt-stats --reset
```

A saída inclui o total de objetivos, tempo médio e total de resolução,
resultados, contagens de despacho por estratégia, saúde da validação
cruzada e, por teoria, contagens de objetivos, porcentagens resolvidas e
milissegundos médios. Use-a para validar que uma mudança de ajuste
produziu o efeito esperado antes de fazer o commit do manifesto.

---

## Veja também {#see-also}

- **[Arquitetura → Integração SMT](/pt-br/docs/architecture/smt-integration)** —
  como as configurações fluem da sessão para o solucionador.
- **[Referência → verum.toml](/pt-br/docs/reference/verum-toml)** —
  esquema completo de `[verify]`.
- **[Verificação → Roteamento SMT](./smt-routing.md)** —
  lógica de seleção de backend por teoria.
- **[Verificação → Desempenho](./performance.md)** —
  compromissos entre custo e completude entre estratégias.
- **[Verificação → Fluxo de trabalho na CLI](./cli-workflow.md)** —
  substituições por invocação e gerenciamento de orçamento.
