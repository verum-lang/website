---
sidebar_position: 8
title: Testes
description: "Documentação do Verum: Testes."
locale: "pt-br"
canonicalId: "tooling/testing"
canonicalSha256: "871bee634414414e"
slug: "/pt-br/docs/tooling/testing"
---

# Testes em Verum {#testing-in-verum}

A superfície de testes do Verum é integrada diretamente ao binário `verum`. Não há
executor de testes separado para instalar, nenhum arquivo de configuração inicial para criar,
e nada equivalente a `cargo test` vs `nextest` vs `proptest` vs
`insta` vs `criterion` vs `tap-junit` — todo estilo de teste de que uma base
de código em produção precisa é acessível a partir de um único comando.

Cada exemplo nesta página utiliza atributos padrão, asserções da biblioteca
padrão e flags de CLI aceitas por `verum test` e `verum bench`. Cada
seção traz links para referências mais detalhadas quando aplicável.

```bash
verum test                    # executa todos os @test, @property, @test_case
verum test --interp           # o mesmo, porém pelo interpretador de Nível 0
verum test --list             # não executa, apenas exibe o que foi descoberto
verum test --format junit     # emite XML JUnit para CI
verum bench                   # executa todos os @bench com amostragem por orçamento de tempo
```

## Início rápido {#quick-start}

Verifique o comportamento de borda com as funções integradas `assert_eq` e `assert_ne`
do Verum (sem sufixo de macro `!`) antes de organizar os casos sob `@test`:

```verum
fn clamp_unit(x: Float) -> Float {
    if x < 0.0 { 0.0 } else if x > 1.0 { 1.0 } else { x }
}

fn main() {
    assert_eq(clamp_unit(-0.5), 0.0);
    assert_eq(clamp_unit(0.4), 0.4);
    assert_eq(clamp_unit(1.8), 1.0);
    assert_ne(clamp_unit(0.4), 0.5);
    print(f"tooling-testing ok: {clamp_unit(0.4)}");
}
```

## Escolhendo um estilo de teste ou verificação {#choosing-a-testing-style}

| Mecanismo | Escopo | Quando usar |
|---|---|---|
| `@test` | Exemplo concreto / regressão | Cenários específicos, casos de borda, fluxos de integração em `tests/` |
| `@test_case(...)` | Tabela parametrizada | Executar o mesmo corpo de asserção em várias linhas selecionadas de entrada/saída |
| `@property` | Aleatorizado (padrão `256` casos + redução) | Leis algébricas, idas e voltas (*round-trips*), invariantes sobre domínios amplos de entrada |
| `@bench` | Amostragem estatística por orçamento de tempo | Acompanhamento de desempenho e comparações de linha de base via `verum bench` |
| `verum verify` | Prova SMT exaustiva | Garantias matemáticas (`requires`, `ensures`, refinamentos) sobre *todas* as entradas |

## Descoberta {#discovery}

A busca só inclui `../core-tests/` quando o pacote se chama `core` e fica em um diretório `core/` que contém `mod.vr`.

`verum test` percorre `tests/*.vr` e `core-tests/*.vr` (recursivamente) e coleta:

| Atributo | O que se torna |
|----------|----------------|
| `@test fn f() { … }` | uma entrada de teste chamada `modulename::f` |
| `@property fn f(args…) { … }` | uma entrada **baseada em propriedades** — o harness fornece entradas aleatórias e reduz (shrink) em caso de falha |
| `@test_case(args…)` em uma função | N entradas, `modulename::f[0]`, `modulename::f[1]`, … |
| `@ignore` / `@ignored` | a entrada está presente, mas é ignorada por padrão |
| teste de arquivo inteiro (o arquivo tem `fn main()` e nenhum `@test`, `@test_case` ou `@property`) | uma entrada nomeada segundo o arquivo |

Se uma fixture em `tests/` contiver um pacote com seu próprio `Verum.toml`
ou `verum.toml`, a descoberta ignora o diretório de build `target/` desse pacote.
Você ainda pode usar `tests/target/` para arquivos-fonte de teste comuns quando `tests/`
não tiver manifesto de pacote.

O executor analisa cada arquivo e avalia `@cfg` antes de listar ou executar
os testes. O modo de teste habilita `@cfg(test)`. A lista `[features].default` do
manifesto fornece as features habilitadas. Um teste desabilitado não deixa nenhuma entrada,
mesmo quando o mesmo arquivo define uma função auxiliar `main`. Se todos os testes estiverem
desabilitados, a suíte JSON e o resumo relatam zero testes.

O interpretador compila cada arquivo de teste separadamente. Dois arquivos em
`tests/` ou `core-tests/` podem definir `main` e auxiliares privados com os
mesmos nomes. Executar um script na raiz do pacote não carrega esses
diretórios de teste como módulos da aplicação. Um diretório como `src/tests/`
ainda pertence à aplicação.

Use `src/lib.vr` para declarações compartilhadas com os testes. Em um pacote que tem
apenas `src/main.vr` como ponto de entrada de código-fonte, um arquivo de teste que define sua própria
`main` executa de forma independente do ponto de entrada da aplicação. Um arquivo de teste sem
uma `main` pode usar declarações do ponto de entrada da aplicação.

Erros de sintaxe e condições `@cfg` malformadas interrompem a descoberta. A mensagem
aponta para a linha e a coluna no arquivo analisado pelo executor. Um corpo ausente
ou ambíguo causa erro de compilação quando o teste é executado. O interpretador verifica a declaração selecionada em seu arquivo-fonte,
inclusive quando outro módulo define uma função com o mesmo nome.

Para inspecionar a lista de testes ativos, execute um dos comandos abaixo.

```bash
verum test --list
verum test --list --format json     # legível por máquina
```

## Níveis de execução {#execution-tiers}

Assim como `verum run`, o executor de testes pode acionar o interpretador VBC (Verum Bytecode)
ou o binário nativo compilado via AOT. Eles se comportam de modo idêntico em testes que
passam; as diferenças estão no relato de falhas e no desempenho:

|  | Interpretador (`--interp`) | AOT (`--aot`, padrão) |
|--|----------------------------|-----------------------|
| Como o teste executa | compila código-fonte verificado → VBC | compila arquivo → binário nativo → cria subprocesso (spawn) |
| Relato de pânico | enum `Panic` de Verum, diagnósticos completos do interpretador | código de saída + stdout/stderr capturados |
| `@property` | Suportado (o único nível que suporta PBT — a injeção de argumentos por iteração exige construção de `Value` em processo) | rebaixa automaticamente para o interpretador |
| Cobertura (`--coverage`) | n/d | instrumentação por contador de entrada de função (apenas em memória; sem exportação de perfil para disco) |
| Uso típico | iteração local rápida, reprodução de testes intermitentes (flaky) | CI, validação de release |

`--interp` — Quando vários arquivos de teste são selecionados, o Verum normalmente inicia um processo por arquivo.

Tanto `--interp` quanto `--aot` executam diretamente contra o arquivo-base de biblioteca
padrão pré-compilado embutido no binário `verum` (`runtime.vbca` e `runtime.core_metadata`),
de modo que binários independentes do SDK executam testes sem exigir um diretório de código-fonte
`core/` adjacente.

Execuções com o mesmo diretório de estado compartilham duas vagas entre `--interp` e `--aot`. Use `--test-threads 1` para executar a suíte em série. Cada solicitação de vaga pode aguardar até 120 segundos. Os arquivos de bloqueio ficam em `~/.verum/state/test-workers` por padrão. Defina `VERUM_STATE_DIR` com um caminho absoluto para mudar o diretório de estado.

`verum test --interp` realiza a verificação de tipos e compila o arquivo de teste selecionado, a
raiz do `cog` (`src/lib.vr` ou `src/main.vr`, quando presente) e os módulos irmãos
em `src` que ele importa. Uma função na raiz pode usar um tipo irmão em sua
assinatura, chamar uma função irmã ou retornar um valor computado com `@const`.
Uma incompatibilidade de tipos aponta para a linha infratora, mesmo em uma função irmã que o
teste nunca chama. Uma raiz malformada também interrompe o teste antes da execução.
Testes ignorados selecionados com `--ignored` ou `--include-ignored` passam pela
mesma verificação.

As flags de CLI são idênticas às de `verum run`:

```bash
verum test --interp                  # Nível 0
verum test --aot                     # Nível 1 (padrão)
verum test --tier interpret          # forma longa, igual a --interp
```

Você também pode fixar o padrão em `verum.toml`:

```toml
[codegen]
tier = "interpret"     # nível preferido em todo o projeto

[test]
parallel = true        # executa testes ativos em um pool rayon
timeout_secs = 30      # encerra testes que ultrapassarem este tempo
deny_warnings = true   # compila com -D warnings
coverage = false
```

## Filtragem {#filtering}

Todos os idiomas conhecidos de `cargo test` / libtest:

```bash
verum test --filter my_module        # correspondência por substring no nome
verum test --filter foo --exact      # exige correspondência exata
verum test --skip slow               # exclui por substring (repetível)
verum test --include-ignored         # executa também entradas marcadas com @ignore
verum test --ignored                 # executa SOMENTE entradas marcadas com @ignore
```

## Formatos de saída — `verum test` {#output-formats}

Uma flag alterna a apresentação; o executor coleta os resultados e emite
a serialização escolhida. Os formatos são fornecidos em dois grupos:

**Voltados a humanos** (padrão `pretty`, alternativa `terse`):

```text
     Testing my_cog v0.1.0 (interpret)

running 4 tests (tier=interpret, parallel=false)
test arith.add        ... ok (0.21ms)
test arith.overflow   ... FAILED (0.35ms)
test math.commutative ... ok (0.24ms)
test math.unsupported ... ignored

failures:

  --- arith.overflow ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "overflow", pc: 15 }
    replay: verum test --filter 'arith.overflow' -Z test.property_seed=0x22e0bfe6f2e1b043

test result: FAILED. 2 passed; 1 failed; 1 ignored; 4 total; finished in 4ms
```

**Voltados a máquinas** — suprimem o preâmbulo e emitem um único documento
analisável por máquina:

| `--format …` | Consumidor |
|--------------|------------|
| `json` | JSON delimitado por quebras de linha com um evento `suite`, um evento `test` nomeado para cada resultado e um evento final `summary`. |
| `junit` / `junit-xml` | JUnit XML 2.x — GitHub Actions, GitLab, Jenkins, CircleCI, Buildkite. |
| `tap` | TAP v13 com blocos de erro YAML — meta-executores clássicos de CI, toolchains Perl, `prove` e a maioria dos painéis corporativos. |
| `sarif` | SARIF 2.1.0 — uploads do GitHub Code Scanning, painéis de segurança do Azure DevOps, pipelines de agregação de análise estática. |

Um teste executado relata seu `outcome` e `duration_ms`. Uma recusa de compilação
tem o resultado `compile-error`. Seu campo `error` contém o motivo do compilador,
incluindo códigos de diagnóstico de código-fonte e mensagens quando disponíveis. Para
declarações conflitantes de chamáveis (por exemplo, quando um arquivo de teste redeclara um
auxiliar já definido em `src/main.vr`), tanto `--interp` quanto `--aot` relatam
ambas as localizações físicas `file:line:column` no código-fonte nas saídas `pretty` e `json`
sem expor identificadores internos de função.
`stdout` e `stderr` capturados aparecem quando não vazios. Uma falha AOT isolada
inclui o `exit_code` ou `signal` Unix do processo de teste quando conhecido. Um worker
que falha antes de produzir um status de teste nativo relata seu próprio encerramento.

Exemplo (abreviado):

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## Asserções {#assertions}

De `core.base.panic` — importadas automaticamente, sem necessidade de cerimônia:

```verum
// Básicas
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Optional / Result
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// Adicionadas para testes com qualidade de referência
assert_approx_eq(left, right, 1e-9);              // Comparação de Float (tolerância posicional)
assert_between(value, lo, hi);                    // intervalo inclusivo
assert_is_sorted(&list);                          // ordem crescente
assert_contains(&list, &needle);                  // pertinência
```

Toda asserção entra em pânico na falha com um prefixo de mensagem estável; o
executor lê o `InterpreterError.Panic` resultante ou o código de saída de processo
1 e categoriza o teste como falho.

:::caution{title="Use catch_unwind para verificar pânicos esperados"}
Para testes que esperam um pânico, invoque `catch_unwind` diretamente em vez de
chamar `assert_panics`:

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

O corpo da closure deve produzir um tipo de expressão concreto. Um bloco terminado em
ponto e vírgula — `|| { something_bad(); }` — não vincula o tipo de retorno genérico
e é recusado com `expected '_', found 'Unit'`; finalize blocos que retornam unidade
com um `()` explícito. Armadilhas em tempo de execução (runtime traps), como divisão por zero, abortam em vez de
realizar unwinding, portanto `catch_unwind` não as intercepta.
:::

## Testes baseados em propriedades {#property-based-testing}

Testes de propriedades recebem parâmetros tipados. O harness sintetiza
geradores a partir dos tipos dos parâmetros (incluindo **tipos de refinamento**
— assim, `Int{ it > 0 && it < 1024 }` é gerado dentro do intervalo gratuitamente),
executa a função 256 vezes por padrão (`[test].proptest_cases = 256`) e reduz qualquer falha para um
contraexemplo mínimo.

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}

@property(runs = 10_000)
fn bounded_square(x: Int{ it > 0 && it <= 100 }) {
    let y = x * x;
    assert_between(y, 1, 10_000);
}
```

O tratamento aprofundado tem sua própria página: **[Ferramentas → Testes baseados
em propriedades](/pt-br/docs/tooling/property-testing)**.

## Testes parametrizados {#parametrised-tests}

Cada `@test_case` fornece uma linha de argumentos. Você pode omitir `@test`.
O executor atribui a cada linha um resultado separado, de modo que uma asserção com falha
identifica as entradas exatas. Este exemplo define quatro linhas.

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Com o arquivo salvo como `tests/prop_cases.vr`, `verum test --list` inclui
de `prop_cases::add_table[0]` até `prop_cases::add_table[3]`.

Forneça um literal por parâmetro posicional. Use uma função separada para
testes `@property`.

- Literais inteiros devem caber tanto no tipo do parâmetro quanto em qualquer sufixo
  explícito. `Int` tem sinal e 64 bits de largura. Um parâmetro `UInt64` pode receber
  `9223372036854775808u64`. Um parâmetro `Byte` aceita valores de 0 a 255.
- Literais de ponto flutuante devem ser finitos. Um parâmetro `Float32` ou um
  sufixo `f32` também exige um resultado finito em precisão simples.
- Use `true` ou `false` para `Bool`. Um parâmetro `Text` recebe o conteúdo da string
  sem as aspas delimitadoras. Se um auxiliar precisar de `&Text`,
  aceite `input: Text` e passe `&input` para o auxiliar dentro do teste.

A descoberta rejeita argumentos ausentes, literais fora do intervalo e expressões
como `1 + 2`. Uma linha ignorada pode ficar de fora de uma execução normal. O executor
valida os argumentos quando você lista os testes, solicita a linha pelo nome exato
ou a seleciona com `--ignored` ou `--include-ignored`. Erros de sintaxe ainda
interrompem a descoberta.

Ambos os níveis de execução verificam os tipos da chamada para cada linha selecionada. Para executar
apenas a terceira linha acima, use
`verum test --exact --filter 'prop_cases::add_table[2]'`. A filtragem limita
quais chamadas o executor gera. Erros de tipo nos corpos de funções ativas do arquivo
de teste ainda podem impedir a compilação.

## Cobertura {#coverage}

```bash
verum test --coverage
```

Instrumenta cada binário de teste AOT com um array de contadores de entrada por função
(`__verum_coverage_counters`) e imprime quantas funções foram instrumentadas.

:::caution{title="Contadores apenas em memória (sem exportação de perfil para disco)"}
`--coverage` emite um array interno de contadores `__verum_coverage_counters` que
é incrementado em cada entrada de função no binário de teste AOT compilado, mas os
contadores permanecem na memória do processo e não são gravados em disco. A toolchain
não emite arquivos `.profraw` nem `.profdata` para `llvm-cov`.
:::

## Benchmarking {#benchmarking}

`verum bench` funciona em paralelo a `verum test`: ele descobre funções `@bench`
em `src/`, `tests/` e `benches/`, compila cada uma e as mede
usando a convenção de amostragem guiada por orçamento de tempo do Criterion.

```bash
verum bench                                            # padrões
verum bench --interp                                   # Nível 0
verum bench --filter hot_path                          # filtro
verum bench --warm-up-time 0.5 --measurement-time 3.0  # ajusta orçamentos
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # comparação de regressão
verum bench --format json | tee target/bench/latest.json
```

Cada benchmark relata:

- **Mediana** (destaque principal), **média**, **desvio padrão (stddev)**, **mínimo**, **MAD**
  (desvio absoluto mediano).
- **IC bootstrap de 95 %** para a mediana (1 000 reamostragens) — impresso como
  `±X%` para que você saiba se uma regressão é real ou ruído.
- **Limites de outliers de Tukey** (1,5 × IQR e 3 × IQR) — relatados como uma
  contagem (proporção `N/M` de outliers sobre amostras); não são descartados silenciosamente.

Os baselines são arquivos JSON em `target/bench/` e incluem o vetor completo
de amostras, permitindo executar análises offline arbitrárias.

A detecção de regressão usa tanto um limiar de ruído QUANTO a sobreposição do IC de 95 %
— um delta principal menor que o limiar OU ICs sobrepostos são
relatados como *noise* (ruído); apenas alterações não sobrepostas acima do limiar
são sinalizadas como *slower* (mais lento) ou *faster* (mais rápido).

## Banco de dados de regressões (PBT) {#regression-database-pbt}

Quando um `@property` falha, a semente (seed) que produziu a falha é
salva em `target/test/pbt-regressions.json`. Toda execução subsequente
**reproduz essas sementes primeiro** antes de sortear novas. Duas propriedades úteis
decorrem disso:

1. **Testes intermitentes deixam de ser intermitentes.** Uma falha de um em um milhão que atingiu uma
   semente específica agora é parte permanente da suíte de testes até que
   você a corrija.
2. **Poda automática após correção.** Quando uma semente reproduzida passa a ter sucesso, o bug que ela
   capturou desapareceu — a entrada é removida do banco automaticamente.

Toda falha imprime um comando de reprodução em uma linha:

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

Copie e cole isso em um terminal para reproduzir a falha exata,
sem precisar fazer arqueologia no git.

## Configuração do projeto (`verum.toml`) {#project-configuration-verum-toml}

Chaves relacionadas a testes:

```toml
[test]
parallel = true              # pool de threads rayon para testes ativos
timeout_secs = 30            # 0 = sem limite
deny_warnings = false        # -D warnings durante o build por teste
coverage = false             # cobertura sempre ativa para este projeto

[codegen]
tier = "aot"                 # nível padrão para run/test/bench
```

Consulte **[Referência → `verum.toml`](/pt-br/docs/reference/verum-toml)** para o
esquema completo do manifesto.

## Visão geral dos recursos {#capability-overview}

Um resumo em nível de capacidades do executor de testes e benchmarks:

| Recurso | O que oferece a você |
|---------|----------------------|
| `@test`, `@test_case`, `@property` | Três formatos de teste — unitário simples, parametrizado e aleatorizado — acionados por uma única CLI |
| Asserções estendidas | `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains`, além de `catch_unwind` para pânicos esperados — cada um imprimindo diagnósticos estruturais, e não apenas *"assertion failed"* |
| Executor de propriedades | Redução (shrinking) integrada no estilo Hedgehog, geradores guiados por tipos de refinamento, reprodução por semente e banco de dados de regressões com poda automática |
| Integração com CI | Formatos de saída JUnit XML, TAP v13, SARIF 2.1.0, NDJSON — todos com esquemas estáveis |
| Cobertura | `verum test --coverage` instrumenta binários de teste AOT com contadores de entrada por função (apenas em memória; sem exportação de perfil para disco) |
| Harness de benchmark | Orçamentos de tempo no estilo Criterion, IC bootstrap de 95 %, classificação de outliers de Tukey e salvamento / carregamento / comparação de baselines |
