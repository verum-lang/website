---
sidebar_position: 8
title: Contraexemplos
description: "Documentação do Verum: Contraexemplos."
locale: "pt-br"
canonicalId: "verification/counterexamples"
canonicalSha256: "1a6ee1f7b5cc4d6c"
slug: "/pt-br/docs/verification/counterexamples"
---

# Contraexemplos {#counterexamples}

> Quando o solucionador não consegue provar uma obrigação, ele retorna `sat` no
> objetivo negado — uma atribuição concreta de valores que viola
> a afirmação. O Verum transforma esses modelos brutos em **contraexemplos
> acionáveis** que apontam para valores reais no código do usuário.

Contraexemplos são o equivalente, no sistema de provas, a uma falha
de teste com uma entrada registrada. Entender o que há em um deles, como
ele é extraído e como é minimizado faz a diferença entre
uma correção rápida e uma manhã inteira tentando decifrar despejos brutos de modelos do solucionador.

---

## Início rápido {#quick-start}

Verifique uma função total de diferença não negativa (`non_negative_diff`) com
`@verify(formal)` para que não exista nenhum contraexemplo para `ensures result >= 0`:

```verum
@verify(formal)
fn non_negative_diff(a: Int, b: Int) -> Int
    where ensures result >= 0
{
    if a >= b { a - b } else { b - a }
}

fn main() {
    assert_eq(non_negative_diff(10, 3), 7);
    assert_eq(non_negative_diff(3, 10), 7);
    assert_eq(non_negative_diff(5, 5), 0);
    print(f"counterexamples ok: diff={non_negative_diff(3, 10)}");
}
```

## 1. Quando um contraexemplo é emitido {#1-when-a-counterexample-is-emitted}

Qualquer uma dessas estratégias produz contraexemplos em caso de falha:

| Estratégia | Emite contraexemplo de solucionador em caso de falha? |
|---|---|
| `runtime` | Não — asserções em tempo de execução entram em pânico diretamente com o valor violador durante a execução. |
| `static` | Sem modelo SMT — diagnósticos sintáticos/de fluxo de dados são relatados sem invocar o solucionador. |
| `fast` / `complexity_typed` / `formal` | Sim — quando o solucionador retorna `sat` no objetivo negado, `verum verify` relata o contraexemplo extraído. |
| `proof` | Sem modelo SMT a menos que uma tática delegue ao SMT; falhas de tática relatam a tática que falhou e o objetivo residual. |
| `thorough` / `reliable` / `certified` | Sim — em `sat`, relata o contraexemplo extraído (e sinaliza qualquer discordância de validação cruzada). |
| `coherent_static` / `coherent_runtime` / `coherent` | Sim em α-obrigações descarregadas via SMT; falhas do monitor ε / de coerência relatam seu próprio diagnóstico de coerência. |
| `synthesize` | Sem modelo de contraexemplo; a síntese relata quando nenhum corpo candidato satisfaz a especificação. |

Obrigações que retornam `unknown` (o solucionador excedeu o tempo limite ou atingiu seu
limite de recursos) NÃO produzem contraexemplos — o solucionador não
conseguiu decidir, portanto nenhuma instância violadora foi construída. Um
resultado `unknown` é relatado separadamente com um diagnóstico
que o distingue de `sat`.

---

## 2. Anatomia de um contraexemplo {#2-anatomy-of-a-counterexample}

Quando `verum verify` encontra um contrato ou obrigação de segurança
falsificável, ele renderiza o modelo extraído por meio de
`CounterExample::format_with_suggestions`:

```text
Counterexample:
  b = 0

Violates: divisor is non-zero (division by zero)

Suggestions:
  • Add precondition: requires b != 0
```

Cada contraexemplo renderizado possui até três blocos:

1. **Atribuições de variáveis** (`Counterexample:`) — pares ordenados
   `name = value` extraídos do modelo do solucionador (omitidos quando a
   obrigação violada contém apenas constantes).
2. **Restrição violada** (`Violates:`) — o texto da obrigação que o
   modelo falsifica.
3. **Sugestões** (`Suggestions:`) — correções opcionais em linguagem
   simples derivadas da restrição violada e das atribuições.

---

## 3. Relatório na CLI e em JSON {#3-cli-and-json-reporting}

`verum verify` imprime contraexemplos diretamente no relatório do terminal
em caso de falha (saindo com código `105`). Para capturar os mesmos
resultados em JSON legível por máquina para painéis de CI ou integrações
com editores, passe `--export <PATH>` ao verificar um arquivo:

```bash
verum verify src/arith.vr --function quotient --export report.json
```

Cada entrada com falha em `results[]` carrega o modelo renderizado em
seu campo de texto `counterexample`:

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

Uma entrada `inconclusive` ou `timeout` não carrega um contraexemplo
porque o solucionador não produziu nenhum modelo falsificador. Consulte
[Fluxo de trabalho da CLI](./cli-workflow.md) para o esquema completo do
relatório `--export`.

Na camada da biblioteca Rust (`verum_smt::counterexample`), os
chamadores podem inspecionar os campos estruturados diretamente em
`CounterExample` (`assignments: Map<Text, CounterExampleValue>`,
`description: Text`, `violated_constraint: Text`) e classificar violações
de segurança em tempo de execução por meio de `FailureCategory::meta()`.

---

## 4. Pipeline de extração {#4-extraction-pipeline}

Um contraexemplo é construído em cinco estágios dentro de
`verum_smt::counterexample`.

### 4.1 Extração de modelo e nomeação {#4-1-model-extraction-and-naming}

Quando a camada SMT retorna `sat`, `CounterExampleExtractor::new`
recebe o modelo do solucionador e `extract(var_names, constraint)`
percorre-o uma vez, mantendo as constantes cujo nome de declaração
corresponde a uma das variáveis solicitadas e convertendo cada
interpretação em um `CounterExampleValue` (`Int`, `Bool`,
`Float`, `Text`, `Array`, `Record` ou `Unknown`).

Extração e nomeação são a MESMA passagem, não duas: `extract_value`
encontra uma constante PELO SEU NOME VERUM nas declarações do modelo,
portanto não há um estágio bruto separado do qual traduzir de volta.

Implementação: `verum_smt::counterexample::CounterExampleExtractor`
— `new(&model)` e em seguida `extract(&var_names, constraint)`.

### 4.2 Formatação da descrição {#4-2-description-formatting}

`CounterExample::new` deriva sua `description` a partir das
atribuições e da restrição violada: um mapa de atribuições vazio
produz `Constraint '<c>' is always false` e, caso contrário, a
descrição lista os pares `name = value` em ordem classificada ao lado
da restrição.

Esta é uma etapa de formatação sobre o modelo, não uma interpretação
abstrata do objetivo.

Implementação: `CounterExample::new` (sua função privada
`generate_description`); renderizada para o usuário por
`CounterExample::format_with_suggestions`.

### 4.3 Minimização {#4-3-minimization}

O Verum aplica minimização em duas fases — uma pura e uma
apoiada pelo solucionador:

**Fase 1: minimização sintática** (sempre aplicada). Passagem pura
sem callbacks (`CounterExample::minimize_syntactic`) que descarta toda
atribuição cujo nome de variável não aparece na string da restrição
violada. Solucionadores SMT frequentemente relatam constantes de predicados auxiliares
que o usuário nunca escreveu; a passagem sintática remove
essas constantes para que o contraexemplo mencione apenas as variáveis das quais a
violação realmente depende.

Correspondência por limites de palavra: `x` é mantida apenas quando a restrição
contém `x` como um token identificador inteiro — correspondência de substring em
`xyz` NÃO conta. Isso mantém o podador conservador quanto a
falsos negativos (falsos positivos são baratos — mantemos uma
variável não utilizada; falsos negativos são defeitos — ocultaríamos uma
variável relevante).

**Fase 2: minimização por delta-debugging**
(`CounterExampleMinimizer::minimize`, alcançada por meio de
`CounterExampleAnalyzer::minimize`). Ela recebe um predicado `is_failing`
fornecido pelo chamador e descarta atribuições uma por vez,
mantendo uma variável apenas quando removê-la faz a obrigação deixar
de falhar. O predicado é onde ocorre uma nova resolução, portanto tanto
o custo quanto qualquer tempo limite por consulta pertencem ao chamador
e não ao próprio `CounterExampleMinimizer`.

Composição do pipeline: `extract → minimize_syntactic →
minimize`. A passagem sintática reduz o domínio de entrada para a
passagem de delta-debugging; um chamador que não fornece predicado executa
apenas a passagem sintática (sem custo de nova resolução).

As reduções são por ATRIBUIÇÃO (descartar uma variável e retestar).
Estreitamento de valores dentro de uma variável — busca binária de um inteiro
em direção a zero, encolhimento de uma `List<T>` elemento por elemento — não é
implementado, nem há um tempo limite integrado separado na passagem do
minimizador.

### 4.4 Sugestões {#4-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample,
constraint)` lê o TEXTO DA RESTRIÇÃO e as atribuições e
emite orientações em linguagem simples. As regras que possui hoje:

- uma comparação numérica cuja testemunha a viola — «Add
  precondition: require `x > 0`», nomeando a variável e o
  limitante retirado da restrição;
- uma restrição contendo `/` — verificar divisão por zero;
- uma restrição mencionando `length` ou `size` — verificar se os índices estão
  dentro dos limites;
- caso contrário, um único recurso alternativo: «Add stronger preconditions to
  rule out this case».

A saída é renderizada por `CounterExample::format_with_suggestions`.

A base de regras é uma cadeia fixa de `if` sobre a string da restrição, não
uma superfície de plugins e não orientada por AST; não há módulo de regras para
estender.

### 4.5 Classificação de categorias de falha {#4-5-failure-category-classification}

Todo contraexemplo carrega uma marcação estruturada `FailureCategory`
que classifica o modo de falha de segurança de memória/execução. A categoria
orienta o despacho de correções rápidas na IDE, contadores de telemetria e
links de documentação — os consumidores ramificam na categoria
em vez de analisar a string de contradição legível por humanos.

A taxonomia é **fechada** (seis marcações; adições são
eventos de versão da linguagem) e particiona-se em três eixos
ortogonais por meio de sinalizadores classificadores. A tabela completa:

| Categoria             | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|-----------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`      | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`  | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`    |                         | ✓                   | ✓                      |                |
| `NullDereference`     |                         | ✓                   | ✓                      |                |
| `NegativeValue`       | ✓                       |                     | ✓                      |                |
| `Other`               |                         |                     |                        | ✓              |

Dois invariantes transversais são fixados pelo teste de deriva
`meta_pin_failure_category_round_trip_and_partitions`
em `verum_smt::counterexample` e aparecem como uma falha
de teste caso divirjam:

* **Aritmética ⊕ memória** — uma categoria é aritmética, memória
  ou nenhuma delas (o caso geral), nunca ambas. Fixado para que uma futura
  categoria híbrida (por exemplo, «estouro de aritmética de ponteiros») force
  uma reclassificação explícita.
* **`has_quickfix_pattern ⇔ ¬is_catch_all`** — igualdade exata.
  Toda categoria nomeada possui uma guarda estruturada que a IDE pode
  oferecer (`x != 0` para `DivisionByZero`, verificação de limites para
  `IndexOutOfBounds`, etc.); apenas o caso geral `Other`
  não possui. Adicionar uma nova categoria nomeada que careça de padrão
  de correção rápida aparece aqui.

Cada variante carrega um campo `display_name`
(por exemplo, `"Division by Zero"`, `"Index Out of Bounds"`) que o
formato JSON e o emissor humano compartilham — fonte única de verdade
para o rótulo legível da categoria. A implementação legada de `Display`
que anteriormente codificava diretamente as seis strings de exibição em linha
agora reduz-se a uma linha que lê da tabela
`FailureCategory::meta()`.

A categoria é exposta no formato JSON como o campo `category`
ao lado do conjunto de sinalizadores por variante:

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

Plugins de IDE que queiram renderizar um filtro «mostrar apenas falhas de
segurança de memória», ou um painel de CI que queira contar
regressões de domínio aritmético separadamente, ramificam nos
sinalizadores classificadores em vez de enumerar nomes de variantes. Novas
categorias já vêm com suas respostas de sinalizadores classificadores
pré-decididas em tabelas no estilo `core_metadata`, o que
significa que consumidores nunca precisam lidar com caminhos alternativos de «categoria
desconhecida» — todo valor `FailureCategory` que o runtime
emite tem um pacote de fatos completo.

---

## 5. Contraexemplos para obrigações quantificadas {#5-counterexamples-for-quantified-obligations}

Afirmações universais (`forall x in domain. P(x)`) exigem cuidado especial.
O solucionador retorna um único `x` que falsifica `P`; o
framework de contraexemplos elabora:

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

Afirmações existenciais (`exists x. P(x)`) relatam «nenhuma testemunha encontrada
dentro da profundidade de busca» com a profundidade utilizada; a afirmação ainda pode
ser verdadeira além dessa profundidade — o relatório informa isso explicitamente.

---

## 6. Contraexemplos e axiomas de framework {#6-counterexamples-and-framework-axioms}

Se a prova usa um axioma `@framework(id, "citation")` e a
prova falha, o diagnóstico lista a dependência do framework:

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan.aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

Isso ajuda o usuário a distinguir «está faltando um passo» de «citei
o axioma errado».

Veja [Axiomas de framework](./framework-axioms.md).

---

## 7. Quando o solucionador retorna `unknown` {#7-when-the-solver-returns-unknown}

Não é um contraexemplo: o solucionador não conseguiu decidir. Causas típicas
e diagnósticos:

| Causa                                     | Mitigação                                                                 |
|-------------------------------------------|---------------------------------------------------------------------------|
| Tempo limite excedido                     | `--timeout 120` (ou estratégia `Thorough`).                               |
| Explosão de aritmética não linear         | Mude para `--solver portfolio` ou `--mode thorough`; ou decomponha manualmente. |
| Instanciação ilimitada de quantificadores | Limite o domínio do quantificador (`forall i in 0..n`), envolva expressões em funções auxiliares puras refletidas para que a extração automática de padrões produza cabeças não interpretadas ou decomponha manualmente com passos `have`. |
| Predicado nunca refletido                 | Verifique os avisos de reflexão — uma entrada ignorada nomeia a folha.    |
| Combinação de teorias em fronteira difícil| Use a estratégia `Certified` para colocar ambos os backends em corrida.   |

O diagnóstico para `unknown` é distinto de um contraexemplo —
ele NÃO afirma que a afirmação é falsa, apenas que o solucionador não
conseguiu concluir para nenhum dos lados.

---

## 8. Exploração interativa de contraexemplos {#8-interactive-counterexample-exploration}

`verum verify --interactive` varre o projeto, lista os arquivos
com problemas de verificação e oferece um pequeno prompt sobre eles:

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

Portanto, o laço é de reverificação por ARQUIVO com um orçamento maior, além de
um lembrete de táticas. Subcomandos interativos por obrigação sobre um
contraexemplo (`show failed`, `explain <n>`, `reduce <var>`, `trace`)
não estão implementados.

Implementação: `verum_cli::commands::verify::execute_interactive`.

---

## 9. O que contraexemplos NÃO são {#9-what-counterexamples-are-not}

- **Não são testes.** Executar a função com o valor do contraexemplo
  pode ou não travar; o contraexemplo é um contraexemplo lógico
  para a *especificação*, não necessariamente uma
  falha em tempo de execução.
- **Não são garantidamente mínimos.** A minimização sintática descarta apenas
  variáveis não referenciadas, e o delta-debugging por atribuição não
  encolhe valores escalares ou de lista individuais em direção a zero (com
  qualquer nova resolução regida pelo `--timeout` do chamador). Para
  obrigações grandes, os valores relatados podem ainda ser reduzíveis.
- **Não são uma prova de `P(x)` para todos os outros `x`.** Um contraexemplo
  prova `¬∀ P`, isto é, existe um falsificador. Ele NÃO
  diz «quase todas as entradas falsificam».
- **Não são estáveis entre versões do solucionador.** Diferentes adaptadores
  de solucionador podem escolher modelos diferentes para a mesma consulta
  falsificável (`sat`); o contraexemplo relatado é o que chegou primeiro na
  corrida de portfólio.

---

## 10. Extensões {#10-extensions}

- **Delta-debugging no nível de AST**: minimizar o
  programa, não apenas as entradas, para isolar a contradição.
- **Comparação de contraexemplos**: quando uma prova começa a falhar, comparar
  o novo contraexemplo com o último conhecido como válido.
- **Reprodução de contraexemplos**: tratar o contraexemplo como uma
  semente de teste de propriedade; inseri-lo em `verum run` para
  exercitar a máquina concreta.
- **Contraexemplos para objetivos com muitos quantificadores**: relatório aprimorado
  de escolemização para que falhas de «exists x» nomeiem o
  vinculador do quantificador em vez de uma constante de Skolem sintética.
- **Integração com IDE**: contraexemplos como dicas flutuantes em linha
  no VS Code (veja [LSP](../tooling/lsp.md)).

---

## Veja também {#see-also}

- [Roteamento SMT](./smt-routing.md) — qual backend produziu o
  veredito `sat`.
- [Provas](./proofs.md) — quando você escreve uma prova, a tática
  que falhou e seu objetivo residual são mostrados em vez disso.
- [Ajuste de desempenho](./performance.md) — como
  perfilar e acelerar a verificação.
- [Fluxo de trabalho da CLI](./cli-workflow.md) — sinalizadores de contraexemplo em
  contexto.
