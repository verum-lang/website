---
sidebar_position: 12
title: "Ajuste de desempenho"
description: "Documentação do Verum: Ajuste de desempenho."
locale: "pt-br"
canonicalId: "verification/performance"
canonicalSha256: "09508d6e998ca0de"
slug: "/pt-br/docs/verification/performance"
---

# Desempenho de verificação {#verification-performance}

> O tempo de verificação é um recurso fundamentalmente diferente do
> tempo de compilação ou do tempo de execução. Esta página é o guia de solução de problemas
> para "minha prova está lenta" — cobrindo custos da taxonomia de teorias,
> custos de desdobramento de reflexão, gatilhos de instanciação de quantificadores,
> política de cache e padrões concretos de remediação.

Se a execução do seu `verum verify` termina em segundos, esta página ainda
não é para você. Se leva minutos, horas ou falha ao concluir
— comece aqui.

:::note{title="Flags da CLI nesta página"}
Todas as flags referenciadas nesta página — `--profile`,
`--profile-obligation`, `--show-cost`, `--dump-smt`,
`--solver-protocol`, `--check-smt-formula`, `verum smt-stats` — fazem
parte da superfície de CLI entregue.
:::

---

## Início rápido {#quick-start}

Fatore verificações críticas em pequenos auxiliares lineares para que o solucionador prove invariantes rapidamente sem explosão não linear:

```verum
/// Splitting a complex check into a small linear helper keeps SMT verification fast and predictable.
fn remaining_capacity(used: Int, limit: Int) -> Int
    requires used >= 0 && limit >= used && limit <= 1_000_000
    ensures result >= 0 && result + used == limit
{
    limit - used
}

fn main() {
    let rem = remaining_capacity(320, 1024);
    assert_eq(rem, 704);
    print(f"verification-perf remaining capacity = {rem}");
}
```

## 1. Para onde vai o tempo de verificação {#1-where-verification-time-goes}

Cada obrigação passa por cinco estágios:

1. **Emissão** — construção de obrigações no nível de IR em
   `verum_types`. Barata. O(tamanho do corpo da função).
2. **Tradução** — IR → SMT-LIB via `verum_smt::translate`.
   Linear no tamanho da proposição, mais um axioma definidor por
   função refletida alcançada pela proposição.
3. **Roteamento** — classificação de capacidades. Barato, O(1) sobre a
   combinação de teorias da fórmula traduzida.
4. **Resolução** — o custo dominante para a maioria das obrigações.
   Não linear no tamanho da fórmula; exponencial no pior caso.
5. **Validação cruzada e verificações no núcleo** — sob `Certified`, executar
   técnicas de verificação ortogonais adiciona tempo de relógio de parede ao
   resolvedor; verificar termos de prova nativos fechados (`.vproof` /
   `verum-native/1`) em `verum_kernel` é linear no tamanho do termo (observe
   que `replay_smt_cert` valida os campos do envelope e retorna
   `Err(KernelError.UnsupportedSmtCertificate)` em vez de reproduzir rastros
   opacos de resolvedor).

Use `verum verify FILE --profile-obligation` para destacar até as dez
obrigações mais lentas, e `verum smt-stats` / `verum smt-stats --json`
para estatísticas agregadas de roteamento e por teoria.

```bash
verum verify src/main.vr --profile-obligation
verum smt-stats --json
```

---

## 2. Perfil de custo da taxonomia de teorias {#2-theory-taxonomy-cost-profile}

Sob `--solver auto`, o roteador escolhe o backend mais barato para
cada classe de teoria. Orçamentos típicos por obrigação do resolvedor
entre classes de teoria:

| Teoria                     | Tempo típico por obrigação   | Backend                    | Custo de escalonamento               |
|----------------------------|------------------------------|----------------------------|--------------------------------------|
| Bool / LIA                 | 1–10 ms                      | adaptador primário         | Raro; se ocorrer, reflita.           |
| LRA (reais lineares)       | 5–30 ms                      | adaptador primário         | Salto não linear.                    |
| Vetor de bits (< 64 bits)  | 5–20 ms                      | adaptador primário         | Explosão de largura em 256+.         |
| Arrays + LIA               | 10–50 ms                     | adaptador primário         | Extensionalidade ~ 200 ms.           |
| Strings (básico)           | 20–200 ms                    | adaptador com suporte a strings | Strings quantificadas podem atingir segundos. |
| Aritmética não linear      | 50–5.000 ms                  | adaptador com suporte a NLA | Altamente dependente do grau.       |
| Quantificadores FMF        | 100–10.000 ms                | adaptador com suporte a FMF | Limite domínios ou use auxiliares puros; muitas vezes reduz 10×. |
| Misto + quantificadores    | 500+ ms                      | Portfólio                  | Maiores ganhos vêm de dicas de reflexão. |

Se sua obrigação está nas duas primeiras linhas, ela já é rápida.
Se está nas duas últimas, aplicam-se os padrões de remediação da §5.

---

## 3. O que a reflexão custa {#3-what-reflection-costs}

A reflexão é automática: uma função pura, de expressão única e parametrizada
cujo corpo esteja dentro do fragmento traduzido torna-se um
`declare-fun` mais um axioma definidor universalmente quantificado. Não há
botão de desdobramento para ajustar, porque não há codificação recursiva —
uma função que chama a si mesma simplesmente não é refletida.

Custo por função refletida:

- **Uma definição.** Uma igualdade quantificada que o resolvedor instancia sob
  demanda. Desprezível por si só.
- **Suas declarações.** Sorts de parâmetros opacos e quaisquer projeções de campo ou método
  que o corpo utilize adicionam linhas `declare-sort` / `declare-fun`,
  desduplicadas ao longo do módulo.
- **Seus chamadores.** Um predicado composto é uma chamada, não uma cópia: o
  custo de `a() && b()` são as duas definições mais uma, não seus
  corpos expandidos inline.

O que realmente fica caro é o lado da meta — quantificadores em um
corpo de predicado e aritmética não linear abaixo deles.

**Padrões de correção**:

1. Mantenha as folhas pequenas e não quantificadas. Uma projeção de campo ou uma
   comparação é gratuita; um `forall` em um corpo não é.
2. Quando um predicado precisar ser recursivo, deixe-o não refletido e declare
   o que ele garante como `requires` / `ensures` explícitos. A
   obrigação se torna visível em vez de ficar silenciosamente sem restrições.
3. Se uma meta não fechar, execute com `VERUM_TRACE_PROOFS=1` antes de
   ajustar qualquer coisa — uma meta não provada causada por um predicado que nunca
   refletiu parece exatamente igual a uma causada por uma obrigação difícil, e
   os remédios são opostos.

Consulte [Reflexão de refinamentos](./refinement-reflection.md) para o
fragmento, os sorts e o SMT-LIB emitido.

---

## 4. Custos de gatilhos de quantificadores {#4-quantifier-trigger-costs}

Quantificadores universais (`forall x. P(x)`) são a maior fonte isolada
de descontrole do resolvedor. Resolvedores SMT os tratam por meio de
*instanciação*: toda vez que o resolvedor encontra um termo que casa com um
padrão de gatilho, ele instancia o quantificador naquele termo.

O tradutor do Verum (`PatternExtractor` interno em `verum_smt::translate`,
expondo registros públicos `TriggerDiagnostic`) extrai
gatilhos automaticamente dos corpos dos quantificadores — não existe
atributo manual de gatilho na sintaxe de superfície. Quando o corpo de um
quantificador contém apenas operadores interpretados ou vinculadores
ilimitados aninhados, a extração automática de gatilhos pode falhar ao
encontrar um bom padrão ou superinstanciar até gerar uma explosão na busca
de provas.

**Diagnóstico**: execute `verum smt-stats` (ou inspecione `per_theory` em
`verum smt-stats --json`) para verificar contagens de metas por teoria e
tempos médios de resolução.

**Padrões de correção**:

```verum
// Prefira domínios limitados a quantificadores ilimitados sempre que possível:
ensures forall i in 0..xs.len(). xs[i] >= 0

// Envolva expressões aritméticas interpretadas em um auxiliar puro refletido
// para que a extração automática de padrões tenha uma cabeça de função não
// interpretada sobre a qual instanciar:
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)

// Evite quantificadores ilimitados aninhados (`forall x: Int. forall y: Int. ...`);
// em vez disso, decomponha em lemas ou indução explícita.
```

### 4.1 Diagnósticos de gatilhos (W502 / W503 / W504) {#4-1-trigger-diagnostics-w502-w503-w504}

O Verum aplica validação estrutural a todo gatilho de quantificador extraído
(`verum_smt::translate::TriggerDiagnostic`). Os gatilhos são verificados
contra três defeitos em nível de forma — o mesmo catálogo que a literatura
de SMT-LIB / Simplify aponta como "o gatilho falhará silenciosamente ao
disparar":

| Código | Defeito                                      | Correção                                                 |
|--------|----------------------------------------------|----------------------------------------------------------|
| W502   | Sem referências a variáveis ligadas          | O gatilho não menciona nenhuma variável do quantificador — nunca dispara. Reestruture o corpo do quantificador para que seus subtermos referenciem as variáveis ligadas. |
| W503   | Variáveis ligadas ausentes                   | Cobertura parcial — algumas variáveis ligadas não são cobertas pelo padrão extraído. Introduza um predicado auxiliar cobrindo todas as variáveis ligadas ou divida o quantificador. |
| W504   | Cabeça interpretada                          | A cabeça mais externa do gatilho é `+` / `<=` / `=` / combinadores booleanos. Resolvedores SMT nunca instanciam sobre cabeças interpretadas — envolva o operando em uma função auxiliar pura refletida ou limite o domínio. |

A validação é executada incondicionalmente sobre todo gatilho
extraído — um projeto que emite milhares de gatilhos vê
qualquer defeito estrutural imediatamente. Os diagnósticos com código W
carregam `tag()` + `summary()` para consumo pelo renderizador de CLI /
LSP.

Exemplo do antipadrão `W504`:

```verum
// Cabeça interpretada `+`: a extração automática de padrões sobre `x + y`
// dispara W504 porque `+` é um operador interpretado.
ensures forall x: Int, y: Int. x + y == y + x
```

Reescrita:

```verum
// Use uma função auxiliar pura refletida para que o padrão extraído
// tenha uma cabeça de função não interpretada (`sum(x, y)`).
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. Receitas concretas de remediação {#5-concrete-remediation-recipes}

### 5.1 "O resolvedor retornou `unknown`" {#5-1-solver-returned-unknown}

Comece por aqui:

```bash
verum verify --solver portfolio --timeout 300 <target>
```

Se continuar `unknown`, tente uma destas ações:

1. Limite domínios de quantificadores (`forall i in 0..n`) ou envolva
   cabeças interpretadas em funções auxiliares puras refletidas para que
   a extração automática de gatilhos produza padrões limpos.
2. Dê a um predicado recursivo uma formulação não recursiva, ou
   deixe-o não refletido e declare sua garantia como um
   `requires` / `ensures` explícito.
3. Divida a obrigação em submetas via passos `have` em um
   bloco de prova estruturado.
4. Escale para `--mode thorough` (ou `@verify(thorough)`) para uma
   corrida de portfólio com tempo limite maior se a prova for válida,
   mas um único resolvedor estiver falhando heuristicamente.

### 5.2 "Minha prova está lenta na CI" {#5-2-my-proof-is-slow-in-ci}

Verifique `verum version --verbose` e `verum smt-info` em ambos os lados. Desvio
de toolchain ou orçamentos de verificação divergentes são as causas mais comuns de "rápido
localmente, lento na CI". Fixe a versão exata da toolchain `verum` na CI e declare
orçamentos explícitos `[verify.profiles.ci]` em `Verum.toml`:

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 "O predicado parece não significar nada" {#5-3-the-predicate-seems-to-mean-nothing}

Uma meta sobre um predicado que nunca refletiu não é difícil — ela está
sem restrições, e falha da mesma forma que uma obrigação genuinamente
em aberto. Execute `VERUM_TRACE_PROOFS=1` e verifique primeiro os avisos de
reflexão: uma entrada ignorada nomeia a folha que a derrubou. Ajustar o
resolvedor para uma meta sem restrições é tempo gasto na camada errada.

### 5.4 "Discordância de portfólio" {#5-4-portfolio-disagreement}

A estratégia `Certified` exige que ambos os backends concordem. Se eles
discordarem:

```bash
verum verify --mode proof <target> --compare-modes
```

Isso registra a discordância sem falhar o build, para que você possa
inspecionar se um resolvedor tem um bug ou se a codificação é ambígua.
Causas comuns: aritmética não linear tratada de maneira diferente por cada
adaptador, ou uma função definida pelo usuário não refletida cujo símbolo cada
resolvedor deixa não interpretado à sua própria maneira.

### 5.5 "Tempo limite por obrigação" {#5-5-timeout-per-obligation}

Aumente via `--timeout`. Mas primeiro verifique se a obrigação é
de fato provável:

```bash
verum verify --solver portfolio --timeout 600
```

Se 600 segundos entre ambos os backends não conseguirem fechá-la, a
obrigação provavelmente está além do SMT decidível — você precisa de estrutura
(um bloco `proof by induction(…)`) ou de um axioma de framework.

### 5.6 "Alterei uma linha e agora 100 obrigações falham" {#5-6-i-changed-one-line-and-now-100-obligations-fail}

Algo na sua alteração invalidou um lema compartilhado ou um
invariante. Use:

```bash
verum verify --diff HEAD~1
```

para mostrar quais obrigações regrediram em relação ao commit anterior.
A regra de responsabilidade única indica que você adicionou exatamente uma
alteração de invariante; a saída informa quais 99 obrigações
dependiam daquela que você alterou.

### 5.7 "A prova funciona localmente, mas falha após uma atualização da stdlib" {#5-7-proof-works-locally-but-fails-after-a-stdlib-upgrade}

Axiomas de refinamento registrados automaticamente pela stdlib mudam entre
versões. Fixe a versão da stdlib e consulte o guia de migração de
cada lançamento.

---

## 6. Cache {#6-caching}

Verum armazena resultados de verificação em cache em múltiplos níveis:

1. **Intrassessão**: cada execução de `verum verify` lembra
   soluções de obrigações cujo hash SMT-LIB coincide com uma consulta
   anterior.
2. **Entressessões**: passe `--cache` para `verum verify` (ou
   `--closure-cache` / `--closure-cache-root PATH` para cache por teorema
   baseado em hash de fechamento no modo de projeto) e configure o
   armazenamento e a remoção de cache em `verum.toml` via `[verify]`
   (`cache_dir`, `cache_max_size`, `cache_ttl`, `distributed_cache`) e
   `[verify.solver.cache]` (`max_size`, `max_size_bytes`, `ttl`,
   `statistics_driven`). Consulte [Ajuste do resolvedor](./solver-tuning.md)
   para todas as opções de cache.

Se o reaproveitamento de cache estiver menor do que o esperado:

- Verifique se os `obligation_hash`es são estáveis — eles dependem da
  canonicalização SMT-LIB. Identificadores instáveis (por exemplo, constantes
  frescas `Skolem_<n>` no código do usuário) invalidam o cache.
- Confirme que `--cache` ou `--closure-cache` está habilitado para a
  invocação e que `[verify.solver.static] enable_caching` não está
  definido como `false`.

### 6.1 Invalidação de cache {#6-1-cache-invalidation}

Entradas de cache são invalidadas quando:

- A versão do backend SMT muda.
- O hash de obrigação da fórmula não coincide.
- A versão do núcleo muda (alteração de esquema).
- Manualmente removendo `.verum/verify-cache` ou executando `verum clean --all`
  (observe que `verum smt-stats --reset` limpa apenas a telemetria de
  roteamento `smt-stats.json`, não os veredictos SMT em cache).

---

## 7. Perfilando uma única obrigação {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

Se verificações individuais são rápidas, mas o comando está lento, compare `timings.analysis_secs` (carregamento e verificação de tipos), `timings.preparation_secs` (preparação de prova) e `timings.verification_secs` (verificação). Juntos eles compõem `total_time_secs`.

A fase de verificação inclui chamadas diretas ao resolvedor para contratos (`contract_solver_secs`) e corpos de função (`body_solver_secs`). Ambos os campos estão sob `timings`. Somá-los ao total contaria esse tempo duas vezes.

O terminal exibe até dez linhas. `timings.obligations` contém todas as tentativas registradas, incluindo falhas. Cada `name` identifica uma verificação como `sort.ensures[0]` ou `sort.body obligations`, e `secs` fornece sua duração. Se nenhuma verificação individual foi registrada, o terminal recorre aos totais por função.

### 7.2 Canais laterais de depuração SMT {#7-2-smt-debugging-side-channels}

Três variáveis de ambiente controlam a saída de diagnóstico (exportadas pelas
flags da CLI ou pelo usuário):

| Variável de ambiente   | Flag da CLI             | Efeito                                                  |
|------------------------|-------------------------|---------------------------------------------------------|
| `VERUM_DUMP_SMT_DIR`   | `--dump-smt DIR`        | Cada consulta ao resolvedor gravada como `DIR/<prefix>-<NNNNN>.smt2`. |
| `VERUM_SOLVER_PROTOCOL` | `--solver-protocol`    | Linhas `[→]` send + `[←]` recv transmitidas para stderr.      |
| `VERUM_LSP_MODE`       | `--lsp-mode`            | Diagnósticos de verificação emitidos como JSON delimitado por nova linha em stdout. |

Todas as três seguem o modelo **pague apenas pelo que usar**: os motores de verificação
fazem curto-circuito nas chamadas de diagnóstico já na checagem da variável de ambiente, de modo que
o padrão de CI (nenhuma variável de ambiente definida) não paga nenhuma sobrecarga
observável. Todos os motores internos passam pelos mesmos auxiliares
`solver_diagnostics` — um único adaptador de IDE pode
consumir a saída de diagnóstico uniformemente sem casos especiais.

### 7.3 Despejos reproduzíveis (round-trippable) {#7-3-round-trippable-dumps}

A saída de `--dump-smt` pode ser reproduzida diretamente:

```bash
verum verify --dump-smt /tmp/queries src/main.vr
# … consultas despejadas como /tmp/queries/<prefix>-<NNNNN>.smt2
#   (prefixos: z3-query, cvc5-query, ast-goal, smtlib-check, source-words) …

verum verify --check-smt-formula /tmp/queries/z3-query-00042.smt2
# sat
```

Use esse ciclo quando uma obrigação específica estiver lenta e você
quiser iterar sobre flags do resolvedor sem executar todo o
pipeline do Verum a cada vez.

---

## 8. Quando lento é a resposta certa {#8-when-slow-is-the-right-answer}

Algumas obrigações são genuinamente caras. Exemplos:

- **Provas entre estratos** (um teorema no nível físico invocando um
  axioma de teoria das categorias de uma camada diferente) podem levar
  10s–60s na estratégia Certified. Esse é o custo da
  validação cruzada.
- **Invariantes de estado grande** em estruturas de dados concorrentes —
  a combinação de teorias não é trivial.
- **Cadeias de refinamento** com profundidade 5+ — o predicado desdobrado
  transitivamente fica grande.

A válvula de escape é o **rebaixamento de estratégia**: execute esta obrigação
na estratégia `Formal` na CI (build rápido) e na estratégia `Certified`
apenas em branches de lançamento. Configure perfis nomeados sob
`[verify.profiles.<name>]` em `verum.toml` (selecionados via
`verum verify --verify-profile <name>`; observe que tabelas por módulo
`[verify.modules."..."]` são analisadas como entradas prospectivas do
manifesto e ainda não estão conectadas ao despacho de verificação):

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000

[verify.profiles.release]
default_strategy  = "certified"
solver_timeout_ms = 600_000
```

---

## 9. Exemplo prático: otimizando uma prova lenta {#9-worked-example-optimising-a-slow-proof}

Suponha que `verum verify src/sort.vr --profile-obligation` relate:

```text
Slowest obligation: sort_preserves_length (8,421 ms)
```

**Passo 1** — despeje a obrigação:

```bash
verum verify src/sort.vr --dump-smt target/dump --function sort_preserves_length
```

**Passo 2** — inspecione o arquivo `.smt2` despejado em `target/dump/`.
Procure por:

- Profundidade de quantificador sem limite.
- Definições refletidas — um `(declare-fun …)` mais seu
  `(assert (forall …))` por predicado que a meta alcança.
- Decomposição estrutural ausente ou cabeças de quantificadores
  interpretadas (`W504`).

**Passo 3** — substitua o quantificador externo ilimitado por indução
parametrizada explícita em `xs`:

```verum
theorem sort_preserves_length(xs: List<Int>):
    length(sort(xs)) == length(xs)
{
    proof by induction xs
}
```

**Passo 4** — verifique novamente a função isolada:

```bash
verum verify src/sort.vr --function sort_preserves_length --profile-obligation
```

Inspecione a linha de tempo atualizada para confirmar que a obrigação agora
descarrega dentro do orçamento.

---

## 10. Veja também {#10-see-also}

- [Roteamento SMT](./smt-routing.md) — qual backend é escolhido
  e por quê.
- [Reflexão de refinamentos](./refinement-reflection.md) — quais
  funções refletem, em quê e onde termina o fragmento.
- [Fluxo de trabalho na CLI](./cli-workflow.md) §6–7 — comandos `smt-stats` /
  `smt-info`.
- [Contraexemplos](./counterexamples.md) — quando uma prova
  *falha* em vez de ficar lenta.
