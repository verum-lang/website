---
sidebar_position: 1
title: CLI
description: "Documentação do Verum: CLI."
locale: "pt-br"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/pt-br/docs/tooling/cli"
---

# `verum` — Interface de linha de comando {#verum-command-line-interface}

O binário `verum` é autocontido: compilador, interpretador, vinculador,
gerenciador de pacotes, servidor LSP e formatador em um único executável. Ele
expõe os seguintes subcomandos.

## Início rápido — da tarefa ao comando {#task-to-command}

| Objetivo | Comando |
|---|---|
| Criar um novo projeto | `verum new my_app` (ou `--template cli-app` / `web-api` / `library`) |
| Executar um único arquivo `.vr` rapidamente (interpretador Nível 0) | `verum run --interp src/main.vr` |
| Verificar tipos sem gerar um binário | `verum check` |
| Descarregar refinamentos e contratos com SMT | `verum verify` (`--mode proof` por padrão) |
| Executar testes unitários e de propriedade em `tests/` | `verum test` (ou `verum test --interp --filter <substr>`) |
| Compilar um binário AOT nativo otimizado (Nível 1) | `verum build --release` |
| Formatar e aplicar lint ao código em CI | `verum fmt --check && verum lint --deny-warnings` |
| Abrir o Studio IDE visual | `verum studio` |

### Alvo executável da CLI {#runnable-cli-target}

Salve este arquivo como `src/main.vr` (ou passe-o diretamente para `verum run --interp`) para testar rapidamente `verum check`, `verum run --interp`, `verum build` e `verum test`:

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## Ciclo de vida do projeto {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## Compilação, execução e testes {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` usa o interpretador por padrão. Executar um projeto com
`verum run` ou `verum run ./my-project` usa `[codegen].tier` do seu
manifesto, cujo padrão é `"aot"`. Passe `--interp` ou `--aot` para selecionar
o backend explicitamente; `--tier interpret` e `--tier aot` são seletores
nomeados equivalentes. `--release` altera as configurações de compilação sem sobrescrever
o backend selecionado. Consulte [modos de execução](/pt-br/docs/architecture/runtime-tiers#selecting-the-execution-mode)
para precedência e configuração.

Um arquivo interpretado explícito seleciona seu próprio ponto de entrada, inclusive
quando o compilador reutiliza bytecode em cache. Se vários módulos de um
projeto declararem `main`, especifique o arquivo que contém aquele que deve ser executado.
Consulte [pontos de entrada](/pt-br/docs/getting-started/project-structure#entry-points).

### Invocação de scripts {#script-invocation}

**Scripts de arquivo único** usam uma linha shebang `#!` ou um bloco de metadados
inline `// /// script` para habilitar instruções de nível superior sem uma `fn main()` envolvente.
A invocação direta `verum file.vr` (sem o subcomando `run`) e a execução direta `./file.vr` exigem
um shebang `#!` no byte 0 e usam o interpretador por padrão. Para compilar um script
para código nativo, use `verum run --aot file.vr` (ou defina `[profile] tier = 1` no
frontmatter `// /// script`); o cabeçalho do script continua habilitando o parsing de script.
Para comandos rápidos de uma linha e pipelines de shell, use `verum -e '<code_or_expr>'` ou
envie o código-fonte via pipe para `verum -`.

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # execução via shebang no SO (chmod +x antes)
$ verum hello.vr                # invocação direta, sem `run` (exige #!)
$ verum -e '21 * 2'             # expressão inline (imprime 42 automaticamente)
$ echo 'print(42);' | verum -   # script pela entrada padrão
```

Um arquivo `.vr` sem shebang deve usar a forma explícita `verum
run` — o atalho direto exibe um aviso acionável
que aponta de volta para `verum run`. O contrato completo, o esquema do frontmatter e a propagação
de código de saída estão em **[Primeiros Passos → Modo
script](/pt-br/docs/getting-started/script-mode)**.

#### Flags de permissão {#permission-flags}

Use a forma explícita `verum run` para definir flags de permissão para um
script. Essas flags complementam as declarações do frontmatter:

```bash
verum run --allow=<scope>[=<target>] script.vr  # adiciona uma única permissão
verum run --allow-all script.vr               # conjunto universal de permissões
verum run --deny-all script.vr                # conjunto vazio de permissões
```

`--allow` é repetível: `--allow=net=api.example.com:443
--allow=fs:read=./data` instala ambas. `--allow-all` e
`--deny-all` são mutuamente exclusivos e sobrescrevem flags
`--allow` repetidas.

Argumentos após o arquivo em invocações diretas `verum script.vr ...`
são repassados ao script. Use `verum run` ao definir flags do executor.

Flags de permissão explícitas instalam uma política mesmo sem frontmatter. Arrays
de permissão explicitamente vazios e `--deny-all` selecionam concessões vazias impostas; a omissão
tanto de declarações quanto de flags mantém a execução irrestrita legada. O modo
de permissão e as concessões contribuem para as identidades de cache de VBC e AOT.

As concessões de sistema de arquivos `fs:read` e `fs:write` são impostas separadamente com
normalização léxica de caminho, as concessões `env` controlam leituras, escritas e a enumeração
`env.vars()`, e as concessões `net` suportam subdomínios curinga `*.domain`.
Símbolos FFI brutos não classificados fora da tabela de fronteira de runtime ainda contornam a
barreira de FFI, e esses controles de runtime não substituem o isolamento em nível de SO para
código não confiável. Consulte
[Permissões de script e limites de imposição](/pt-br/docs/getting-started/script-mode#enforcement-limits).

`verum test` e `verum bench` formam a superfície de testes voltada ao
desenvolvedor — testes baseados em propriedades com redução integrada (shrinking),
testes parametrizados, reprodução determinística por semente, formatos de saída para CI
(JUnit / TAP / SARIF) e benchmarks com orçamento de tempo no estilo Criterion.
Guia completo em **[Ferramental → Testes](/pt-br/docs/tooling/testing)**;
aprofundamento em PBT em **[Ferramental → Testes baseados em propriedades](/pt-br/docs/tooling/property-testing)**.

## Compilação da biblioteca padrão {#standard-library-compilation}

Para verificar módulos individuais durante o desenvolvimento, passe seus nomes qualificados de arquivo-módulo. O compilador resolve importações contra toda a árvore de código-fonte selecionada pelo alvo e verifica os tipos dos corpos dos módulos nomeados.

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

Por padrão, a verificação usa a plataforma hospedeira. Use `--target` para selecionar as declarações e os corpos de função habilitados por `@cfg` para uma plataforma diferente. Por exemplo, você pode verificar fontes Linux no macOS.

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

Um módulo excluído pelo alvo falha na verificação. As verificações de código-fonte não publicam um arquivo nem executam código do alvo.

Para verificar todos os módulos e produzir o arquivo e seus metadados, execute a compilação completa.

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N` limita o número de workers independentes de admissão de código-fonte.
Use `1` para admissão sequencial; omita a opção para usar o padrão de
paralelismo disponível do compilador. Contagens zero e não inteiras são rejeitadas.
O orçamento de workers não paraleliza todas as fases de compilação. Cada worker
possui seu próprio estado de inferência, enquanto as declarações são compartilhadas por meio de um
instantâneo imutável do projeto. Os diagnósticos de código-fonte mantêm sua ordem original e apontam
para arquivos na árvore de código-fonte selecionada. Quando um método falha, o compilador
continua verificando os outros métodos ativos na mesma implementação.
Cada diagnóstico aponta para o método que o causou.

Quando vários módulos relatam o mesmo intervalo de código-fonte relacionado, o resumo
de falhas lista seu arquivo, linha, código de diagnóstico quando disponível e o
número de módulos afetados. Por exemplo, vários erros de acesso a campo podem
levar à mesma declaração de visibilidade. Cada erro individual ainda
identifica o uso que o compilador rejeitou.

Qualquer falha de admissão de código-fonte impede a publicação do arquivo. Uma chamada
de produção bem-sucedida grava o arquivo, os metadados de tipo, o grafo de símbolos e seu
recibo de validação. `--target`, quando fornecido, deve corresponder ao alvo
de compilação do produtor do arquivo.

`Modules with unavailable operations` conta módulos de código-fonte distintos nos quais
o compilador encontrou um intrínseco ou uma metafunção indisponível. Um membro
do arquivo pode conter vários módulos de código-fonte. A compilação pode publicar o arquivo
com uma contagem diferente de zero. Atingir uma operação relatada dispara um pânico.

Com `--verbose`, `verum stdlib precompile` escreve uma linha de relatório na saída
de erro padrão após a publicação. Remova o prefixo `[stdlib-unavailable] `, incluindo
o espaço final, e analise o restante da linha como JSON. O campo
`affected_modules` fornece a contagem acima. Cada entrada em `operations`
identifica o `module` de código-fonte, o `offset` em bytes baseado em zero em seu arquivo
de código-fonte, a `function` envolvente (ou `<top-level>`) e a `operation`.
Um array vazio significa que o compilador não encontrou nenhum desses locais nesta compilação.
Execute o projeto para verificar os caminhos de código que ele utiliza.

Ao compilar a toolchain em Rust, defina `VERUM_PRECOMPILE_THREADS` com a mesma
contagem positiva de workers para controlar a compilação automática da stdlib. Essa configuração
de escalonamento não torna válido um arquivo desatualizado nem desabilita verificações semânticas.

## Consultas de arquitetura e identidade de níveis {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # o que este código pode fazer?
verum diff-tiers FILE [--json]        # ambos os níveis concordam sobre ele?
```

**`verum arch query`** responde à pergunta voltada à máquina da
disciplina *inference-first* do ATS-V-2: a superfície de capacidades *inferida*
do módulo (resolvida por linhas e transitiva — o `Network` de um auxiliar
alcança a superfície do módulo pelo grafo de chamadas, e os chamados montados
são resolvidos entre fronteiras de módulos), o *pino* `@arch_module`
se houver um declarado, e o julgamento bidirecional entre eles —
**escalations** (o código excede o pino) e **dead rights** (fixados no pino,
nunca exercidos). Os resumos por função carregam suas variáveis de linha
abertas (parâmetros nomeados portadores de capacidades), e chamadas locais
não resolvidas são *expostas, nunca adivinhadas*. `--json` emite o esquema de máquina
somente-anexação que agentes de codificação consomem no ciclo perguntar → corrigir → comparar;
cada átomo carrega sua proveniência (`computed`, ou a fonte de citação
para pinos extern e declarações `@max_shape` de protocolo).

**`verum diff-tiers`** executa o programa duas vezes. Use as mesmas entradas e isole as operações de gravação. O resultado é `identical` apenas se os dois modos forem confirmados, ambos os processos terminarem com código `0` e `stdout` coincidir byte a byte. Caso contrário, o comando informa `DIVERGENT` e retorna o código `3`. No relatório `--json`, consulte `reason` para saber o motivo e `route` para conferir o modo de cada execução. Se as saídas diferirem, o relatório indica a primeira linha afetada e o deslocamento em bytes.

## Manifestos de forma binária {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # o que este binário afirma fazer?
```

Todo binário AOT incorpora um **manifesto de forma**: um bloco JSON marcado por número mágico
contendo a versão do esquema, a toolchain de compilação e a
superfície de capacidades do programa (fixada e inferida) conforme o compilador
a julgou. `verum inspect` lê esse manifesto de volta **sem o compilador** —
a partir de qualquer binário Verum, em qualquer lugar — para que um artefato implantado possa responder
"o que você pode fazer?" anos após sua compilação. Um binário que não seja Verum é
recusado com um diagnóstico (saída 1), nunca deduzido.

## Verificação e análise {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` executa dois motores cooperantes: um caminho rápido de varredura textual
(20 regras — construções no estilo Rust, declarações de contexto ausentes, caminhos quentes de CBGR, …)
e um caminho orientado à AST (regras de tipos de refinamento e outras regras exclusivas do Verum
cuja evidência é estrutural). Consulte **[Referência →
Regras de lint](/pt-br/docs/reference/lint-rules)** para o conjunto de regras embutido,
**[Arquitetura → Motor de lint](/pt-br/docs/architecture/lint-engine)**
para o design, e **[Receitas → Receitas de linter](/pt-br/docs/cookbook/linter-recipes)**
para receitas de pre-commit / CI / migração.

Os modos de verificação mapeiam para estratégias documentadas em **[Verificação →
verificação gradual](/pt-br/docs/verification/gradual-verification)**.

### Subcomandos de auditoria — `verum audit` {#audit-subcommands}

`verum audit` é a ferramenta de fronteira de confiança para todo o projeto. Ela expõe
**52 gates** (51 gates individuais organizados em nove faixas mais o agregador
`--bundle`), além de modificadores de gate (`--no-coord`, `--docker`, `--backend` e
`--strict`).
Cada gate emite tanto saída legível por humanos quanto JSON estruturado
(sob `target/audit-reports/*.json`); o JSON tem `schema_version` fixado
para fins de arquivamento. Para a formalização em nível de predicado, consulte
[Verificação → gates de solidez](../verification/soundness-gates.md);
para o fluxo de trabalho, consulte
[ATS-V → protocolo de auditoria](../architecture-types/audit-protocol.md).

#### Faixa de solidez do núcleo (13 gates) {#kernel-soundness-band-13-gates}

| Flag | Verifica |
|------|----------|
| `--kernel-rules` | A lista de regras de inferência da base confiável (uma linha por regra com citação) |
| `--kernel-recheck` | Reverifica cada teorema do projeto contra a base confiável |
| `--kernel-soundness` | Verifica o inventário abstrato de regras e emite arquivos de esquema Lean e Coq. O relatório lista operações não suportadas e julgamentos de modelo ausentes. A execução em ferramenta externa e a correspondência em Rust têm evidências separadas. |
| `--trust-extension-report` | Lista o status de esquema de cada regra, referência a framework não verificada, admissão explícita, recusa executável ou julgamento de modelo ausente. [Axiomas de framework](/pt-br/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | Executa Lean, Coq e Isabelle em suas respectivas exportações. Lean e Coq verificam os esquemas de regras suportados. Isabelle cobre o fragmento estrutural. Um resultado `SchemaElaborated` significa que a ferramenta aceitou seu esquema gerado. `--backend` seleciona o provador e `--strict` exige que cada provador selecionado esteja disponível. [Verificação por provador externo](/pt-br/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | Executa a bateria canônica de certificados no executável em Rust e no executável em Lean e compara as decisões de aceitação/rejeição para cada entrada. [Verificador diferencial em Lean](/pt-br/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | O manifesto auto-hospedado em Verum do kernel_v0 comparado ao sistema de arquivos |
| `--kernel-intrinsics` | Registro de intrínsecos do núcleo — cada entrada de despacho `kernel_*` |
| `--kernel-discharged-axioms` | Inventário de evidências intrínsecas; `structural_only`, zero descargas de prova, diferente de zero para obrigações não verificadas |
| `--differential-kernel` | Gate de concordância de N vias sobre a bateria canônica de 24 certificados. Executa cada certificado pelo registro padrão do núcleo — Slot A (bidirecional + WHNF), Slot B (Normalização por Avaliação com fechamentos + quote indexado por nível), Slot C (verificador de metassolidez orientado por manifesto) — e afirma aceitação/rejeição unânime. Complementar a `--differential-lean-checker`: aquele gate compara o núcleo da base confiável contra uma reimplementação independente em Lean entre linguagens; este gate compara três algoritmos estruturalmente distintos no mesmo processo sobre a mesma bateria. Consulte [diferencial de três núcleos](/pt-br/docs/architecture/three-kernel-differential). |
| `--differential-kernel-fuzz` | Fuzzing de mutação baseado em propriedades sobre o elenco de sementes da bateria canônica. Cada iteração escolhe uma semente, amostra uma cadeia de mutação (comprimento 1–3 de uma gramática de 11 variantes — elevações de universo, trocas de subtermos, reescritas de domínio de ligador, injeções de aplicação, substituições de variável livre), aplica-a e executa o mutante pelo registro padrão do núcleo (Slot A / B / C). Discordâncias são reduzidas automaticamente para um caso mínimo com falha via remoção gulosa de 1 elemento. O relatório de auditoria traz contagens de acertos por mutação + contagens de acertos por semente + distribuição de comprimento de cadeia para que o viés de amostragem seja observável quando o gate passa. Consulte [fuzz de propriedades](/pt-br/docs/architecture/property-fuzz). |
| `--reflection-tower` | Pegadas declaradas e amostras finitas de reflexão; diagnósticos estruturais, não provas de teoremas |
| `--codegen-attestation` | Status de descarga do núcleo por passe de codegen |

#### Faixa ATS-V (tipos arquiteturais) (6 gates) {#ats-v-architectural-types-band-6-gates}

| Flag | Verifica |
|------|----------|
| `--arch-discharges` | O catálogo de antipadrões de 46 padrões (`ATS-V-AP-001`..`ATS-V-AP-046`) |
| `--arch-coverage` | Densidade de anotações + relatório de `Shape` ausentes |
| `--arch-corpus` | Inventário por ciclo de vida dos cogs anotados |
| `--counterfactual` | Bateria de cenários não destrutiva sobre `Shape`s |
| `--adjunctions` | Detecção de adjunções arquiteturais (4 pares canônicos) |
| `--yoneda` | Verificador de equivalência de Yoneda conforme a especificação ATS-V §20.7 |

#### Faixa de frameworks e citações (10 gates) {#framework-citation-band-10-gates}

| Flag | Verifica |
|------|----------|
| `--framework-axioms` | cada marcador `@framework(name, "citation")`, agrupado |
| `--framework-conflicts` | pares de frameworks sabidamente incompatíveis |
| `--framework-soundness` | classificação K-FwAx por axioma (`sound` / `trivial-placeholder`) |
| `--foundation-profiles` | inventário de fundação por cog |
| `--accessibility` | enact / EpsilonOf sem `@accessibility(λ)` |
| `--soundness-iou` | Lista regras não resolvidas por categoria, distinguindo admissões explícitas, referências não verificadas, operações não suportadas e verificações nativas fora do modelo. |
| `--dependent-theorems <axiom>` | percorredor do grafo de aplicação para impacto a jusante |
| `--apply-graph` | Resolução de dependências e inventário de teoremas não verificados; a resolução não prova aplicações |
| `--bridge-discharge` | Percorre chamadas `apply kernel_*_strict(args)` em corpos de prova e reproduz chamadas com argumentos literais via `verum_kernel::dispatch_intrinsic` |
| `--bridge-admits` | admissões de marcadores de ponte + suas pendências de citação (IOUs) |

#### Faixa de higiene e coerência (7 gates) {#hygiene-coherence-band-7-gates}

| Flag | Verifica |
|------|----------|
| `--hygiene` | classificação de formas superficiais autorreferenciais (relatório de fatoração) |
| `--hygiene-strict` | rejeita `self` bruto em funções livres (gate de CI) |
| `--coord` | coordenada MSFS `(Framework, ν, τ)` por teorema (modo somente coordenadas, pulando a auditoria de dependências) |
| `--coord-consistency` | gate de supremo das coordenadas citadas por teorema |
| `--coherent` | status α-cert ⟺ ε-cert de `@verify(coherent*)` por teorema |
| `--epsilon` | cada marcador `@enact(epsilon = …)` agrupado por primitiva ε |
| `--proof-honesty` | classificação de forma do corpo da prova por teorema |

#### Faixa de exportação e formato cruzado (3 gates) {#cross-format-export-band-3-gates}

| Flag | Verifica |
|------|----------|
| `--round-trip` | status de ida e volta 108.T por teorema (Decidable / SemiDecidable / Undecidable) |
| `--cross-format` | matriz de cobertura entre formatos (Lean / Coq / Dedukti / Metamath / Isabelle) |
| `--owl2-classify` | fecho de subclasse OWL 2 + violações de ciclo / disjunção |

#### Faixa de mecanização e cobertura (6 gates) {#mechanisation-coverage-band-6-gates}

| Flag | Verifica |
|------|----------|
| `--htt-roadmap` | status de cobertura da mecanização de HTT de Lurie |
| `--ar-roadmap` | status de cobertura da mecanização de Adámek-Rosický |
| `--manifest-coverage` | Audita cada campo de manifesto `verum.toml` e relata seu status de conexão ao compilador (`load-bearing` / `partial` / `forward-looking`) |
| `--mls-coverage` | Audita a cobertura de Segurança Multinível (Multi-Level Security) em fontes `.vr` (fronteiras `@declassify`, funções e parâmetros classificados e consumidores de contexto sink) |
| `--verify-ladder` | enumeração da escada de estratégias de verificação por cog |
| `--ladder-monotonicity` | a verificação de monotonicidade do ordinal ν na escada de verificação |

#### Faixa de ferramental (2 gates) {#tooling-band-2-gates}

| Flag | Verifica |
|------|----------|
| `--proof-term-library` | inventário de exemplos canônicos de termos de prova |
| `--signatures` | auditoria de assinaturas de ida e volta entre formatos |

#### Flags modificadoras de gate {#gate-modifier-flags}

Estas flags modificam um modo de auditoria específico em vez de atuarem como gates de auditoria autônomos:

| Flag | Modifica | Efeito |
|------|----------|--------|
| `--no-coord` | `verum audit` simples | Pula a passagem padrão de coordenadas por teorema que `verum audit` simples executa junto com a auditoria de dependências; ignorada quando qualquer flag de gate específica é definida. |
| `--docker` | `--cross-format-roundtrip` | Executa ferramentas de prova externas dentro de imagens de contêiner em vez de binários no `PATH` do hospedeiro (equivalente a `VERUM_FOREIGN_TOOL_BACKEND=docker`). |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | Seleciona quais backends de provador invocar (repetível; padrão `all`). |
| `--strict` | `--external-prover-replay` | Falha o gate em provadores indisponíveis, além de erros graves. |

#### Faixa de stdlib pré-compilada e registro (4 gates) {#precompiled-stdlib-registry-band-4-gates}

| Flag | Verifica |
|------|----------|
| `--stdlib-layers` | classificação de camadas runtime / proof / meta sobre o arquivo embutido da stdlib |
| `--proof-archive` | decodifica a tabela `theorems` do arquivo embutido e reverifica cada recibo de descarga |
| `--cross-format-roundtrip` | exportação Coq / Lean 4 e verificação de ida e volta em ferramenta externa por teorema |
| `--attribute-registry` | exporta cada atributo reconhecido pelo compilador com seus alvos e aridade |

#### Faixa de despachantes específicos de domínio {#domain-specific-dispatcher-band}

Despachantes focados roteiam formas específicas de predicado pela infraestrutura
existente de roteador de capacidades (sem nova superfície de FFI) e produzem resultados
estruturados mapeados para veredictos de verificação. Esses despachantes executam
automaticamente em vez de ficarem atrás de uma flag CLI separada de `verum audit` (não há
opção `--count-o-dispatch` em `verum audit`):

| Despachante | Roteia |
|-------------|--------|
| `verum_smt::count_o_dispatch` | Predicados OWL 2 `count_o_unbounded` dentro de contextos limitados por refinamento → busca de modelos finitos via SMT (consulte [Verificação → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)). |

#### Agregador (1 gate) {#aggregator-1-gate}

| Flag | Verifica |
|------|----------|
| `--bundle` | Agrega as auditorias configuradas; um resumo não é um certificado de cada teorema do corpus |

`--format plain` (padrão) emite saída legível por humanos. `--format json`
emite um esquema estável analisável por máquina, adequado para painéis de CI
e arquivamento em `audit-reports/*.json`. Cada subcomando pode ser passado
individualmente (por ex. `verum audit --framework-axioms`); inspecione o relatório
do bundle para ver os gates efetivamente incluídos.

Os gates de prova de intrínsecos, reflexão e grafo de aplicação relatam evidências
estruturais separadamente do status da prova. Eles retornam valor diferente de zero quando
restam obrigações não verificadas. Nem um diagnóstico positivo nem uma entrada bibliográfica
fornece um termo de prova nativo. Consulte [Auditoria de honestidade de prova](../verification/proof-honesty.md).

### Perfilamento e orçamentos de verificação — `verum verify` {#verification-profiling--budgets}

O padrão é `--mode proof`. Use `thorough` ou `certified` para selecionar a estratégia correspondente. Para um arquivo, `compare`, `cubical` e `dependent` também selecionam o caminho de prova. O modo `runtime` do projeto executa uma verificação sem provar os contratos. Consulte o [fluxo de trabalho de verificação](../verification/cli-workflow.md) para relatórios de arquivo e códigos de saída.

| Flag | Finalidade |
|------|------------|
| `--profile` | Mostra quanto tempo levam a análise, a preparação da prova e a verificação. |
| `--profile-obligation` | Habilita `--profile` e lista até dez das verificações mais lentas, incluindo tentativas com falha. |
| `--budget DURATION` | Define o orçamento de tempo do projeto (`120s`, `2m`, `1h` ou um número de segundos). Com `FILE`, a CLI emite aviso e ignora o orçamento. Na verificação de um projeto com `--mode runtime` sem comparação, a CLI emite texto simples e ignora `--budget` e `--export`. |
| `--export PATH` | Habilita `--profile` e salva um relatório JSON. Para um único arquivo, use `verum verify src/main.vr --export report.json`. O relatório do projeto mostra o resultado de cada arquivo em `files[].status`. A estratégia de prova aparece em `mode`. Quando `mode` é `compare`, a estratégia aparece em `comparison_strategy`. |
| `--distributed-cache URL` | Cache compartilhado de provas em S3 / Redis (por ex. `s3://bucket/verify-cache`). |
| `--verify-profile NAME` | Para o projeto, seleciona um perfil de `[verify.profiles]` em `verum.toml`. |
| `--diff GIT_REF` | Uma lista de arquivos alterados obtida de `--diff` não garante que apenas esses arquivos serão verificados. Forneça um caminho específico ao comando quando o isolamento for importante. |
| `--dump-smt DIR` | Despeja cada consulta SMT-LIB em `DIR/<function>-<idx>.smt2`. |
| `--check-smt-formula FILE` | Despacha um arquivo `.smt2` bruto para o resolvedor configurado; imprime `sat/unsat/unknown`. Ignora o argumento `FILE`. |
| `--solver-protocol` | Registra cada envio/recebimento do resolvedor em stderr, prefixado com `[→]` / `[←]`. |
| `--lsp-mode` | `--lsp-mode` ou `VERUM_LSP_MODE` emite um diagnóstico JSON por linha. `--export` e os códigos de saída usuais continuam válidos. |
| `--interactive-tactic` | Abre a mesma sessão de projeto que `--interactive`. Omita `FILE`. |
| `--smt-proof-preference FORMAT` | Valida o formato selecionado (`verum-native` por padrão, `canonical` ou `alethe`). Não grava um certificado. |
| `--closure-cache` | No modo projeto, `--closure-cache` solicita cache de teoremas. `--closure-cache-root PATH` seleciona o diretório e também solicita o cache. Compare execuções com as mesmas [entradas](../tooling/incremental-cache.md) e verifique os acertos reais de cache antes de atribuir uma aceleração à reutilização. |
| `--closure-cache-root PATH` | Solicita um diretório para o cache de teoremas do projeto e implica `--closure-cache`. |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) executa o despachante do projeto separadamente. Leia `theorems[].verdict`. `open` e `timeout` fazem a execução falhar. `dispatch_pending` é uma falha para `thorough` e `certified` e apenas informativo nos demais casos. Somente `closed` significa que o despachante fechou a obrigação. Um teorema pendente conta uma vez em `pending_strict` se alguma estratégia declarada for `thorough` ou `certified`. Em `totals`, `dispatch_pending` inclui `pending_strict`. Um valor positivo de `hard_failures` retorna `105`. `hard_failures = open + timeout + pending_strict`. |
| `--ladder-format plain\|json` | Formato de saída para `--ladder`. JSON adequado para consumo por CI / IDE. |

Equivalentes no manifesto em `[verify]`: `total_budget`, `slow_threshold`,
`distributed_cache`, `cache_dir`, `cache_max_size`, `cache_ttl`,
`profile_slow_functions`, `profile_threshold`, `profiles.<name>.*`.
Flags de CLI sempre sobrescrevem o manifesto.

## Catálogo de táticas {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

Expõe o catálogo canônico de 15 combinadores + 12 leis algébricas.
Usado por autocompletar da IDE, gerador de documentação e fixação de forma em CI.
Guia completo em **[Ferramental → Catálogo de táticas](/pt-br/docs/tooling/tactic-catalogue)**.

## Rascunho de provas {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Sugestões ranqueadas de próximo passo de tática para um estado de prova focado.
Alimenta painéis de hover em LSP / REPL.
Guia completo em **[Ferramental → Rascunho de provas](/pt-br/docs/tooling/proof-drafting)**.

## Reparo de provas {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Onde `<K>` é um dentre: `refine-depth`, `positivity`, `universe`,
`fwax-not-prop`, `adjunction`, `type-mismatch`, `unbound-name`,
`apply-mismatch`, `tactic-open`.

Motor estruturado de sugestões de reparo para falhas tipadas de prova / núcleo.
Guia completo em **[Ferramental → Reparo de provas](/pt-br/docs/tooling/proof-repair)**.

## Cache incremental por hash de fechamento {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

Superfície de inspeção / controle para o cache de hash de fechamento por teorema
(`target/.verum_cache/closure-hashes/`). A flag `verum verify
--closure-cache` é a leitora/escritora de produção; este
subcomando destina-se a inspeções ad-hoc + scripts de CI. Guia completo em
**[Ferramental → Cache incremental](/pt-br/docs/tooling/incremental-cache)**.

## Importação de teoremas de sistemas externos {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

Lê um arquivo-fonte em Coq / Lean 4 / Mizar / Isabelle e emite um
esqueleto `.vr` do Verum com uma declaração admitida com `proof by axiom;`
por teorema importado, atribuído de volta à origem via
`@framework(<system>, "<source>:<line>")`. Observe que `verum export`
atualmente recusa alvos de prova externos (`coq`, `lean`, `dedukti`,
`agda`, `metamath`); consulte **[Ferramental → Importação de sistemas
externos](/pt-br/docs/tooling/foreign-import)** para o fluxo de trabalho completo e
a ressalva sobre esqueletos `axiom`.

## Protocolo de táticas com LLM {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

Propositor de provas por LLM com falha segura (fail-closed) no estilo LCF. Um LLM pode propor
sequências de táticas para um objetivo focado, mas o núcleo reverifica cada
passo antes de efetivar — qualquer rejeição descarta a proposta.
Cada invocação é registrada em uma trilha de auditoria somente-anexação indexada
por id do modelo + hash do prompt + hash da resposta, de modo que a prova seja
reproduzível a partir do log. Guia completo em **[Ferramental → Protocolo de táticas
com LLM](/pt-br/docs/tooling/llm-tactic)**.

## REPL de provas {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

Driver não interativo em lote para a máquina de estados do REPL de provas.
Aplique táticas, navegue com `undo` / `redo`, solicite dicas e
emita a árvore de provas em formato Graphviz DOT — tudo pelo shell, com
feedback de nível de núcleo em cada passo. Saída diferente de zero em qualquer
rejeição do núcleo (amigável a CI). Guia completo em **[Ferramental →
REPL de provas](/pt-br/docs/tooling/proof-repl)**.

## Registro de distribuição de cogs {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

Esses comandos mantêm um catálogo local de manifestos de verificação JSON.
`publish` e `verify` recalculam o hash da cadeia a partir das strings de hash
armazenadas no envelope. Eles não calculam hash de arquivos-fonte ou saídas de compilação,
não autenticam atestados nem estabelecem reprodutibilidade.

Para um nome e versão já existentes, um hash de cadeia registrado diferente é recusado.
O mesmo hash de cadeia é aceito como uma operação sem efeito (no-op), mantendo o manifesto
armazenado inalterado mesmo que a descrição, as tags ou os atestados enviados difiram.
`consensus` compara hashes de cadeia registrados entre raízes de sistema de arquivos.

Consulte o [registro local de manifestos de cog](/pt-br/docs/tooling/cog-registry) para esses
comandos e seus limites. A publicação de arquivos-fonte usa o fluxo separado de
[empacotamento de cogs](/pt-br/docs/tooling/cog-packages).

## Reprodução de certificados SMT {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

Inspeção de certificados SMT e relatórios de adaptadores. O adaptador exclusivo do núcleo verifica
integridade e estrutura; ele não estabelece validade lógica nem remove resolvedores
da base de computação confiável. Adaptadores externos de reprodução de inferência não são
suportados. Ambos os comandos de reprodução emitem seus relatórios e falham quando a autoridade
de prova está ausente, incluindo verificações cruzadas sem `--require-consensus`. Consulte
[Inspeção de certificados SMT](/pt-br/docs/tooling/cert-replay) para o significado dos resultados e limites.

## Benchmarking contínuo {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

Superfície de comparação direta contra Coq / Lean4 / Isabelle / Agda
em nove métricas canônicas (LOC do núcleo, velocidade de compilação,
pico de memória, cobertura de exportação entre formatos, cobertura da biblioteca de
táticas, diversificação de confiança, aceitação de táticas por LLM etc.).
A saída em Markdown destaca a célula líder para cada métrica.
Guia completo em **[Ferramental → Benchmarking contínuo](/pt-br/docs/tooling/benchmarking)**.

## Documentação automática para artigos {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Percorre cada declaração `theorem`, `lemma`, `corollary` e `axiom`
no projeto (ou apenas declarações `public` quando
`--public` é passado) e renderiza Markdown / LaTeX / HTML diretamente
a partir do corpus. Elimina o problema de fonte duplicada
(`paper.tex` + corpus Verum): o corpus É o rascunho do artigo.
Guia completo em **[Ferramental → Gerador automático de artigos](/pt-br/docs/tooling/auto-paper)**.

## Perfilamento — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

O primeiro comando cronometra uma verificação do cog atual. O segundo verifica um
arquivo e salva o mesmo relatório que imprime. O último restringe o modelo
estático de custos à função nomeada. Um relatório de projeto qualifica nomes de
função com seus módulos para que duas funções com o mesmo nome permaneçam
distinguíveis.

Use os tempos do compilador para investigar verificações lentas. Use o modelo de CBGR para
inspecionar referências e escolher o que medir em benchmarks. A execução em runtime e a
verificação de provas têm suas próprias medições.

## Documentação e diagnósticos {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # por ex. verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # backends de verificação
verum smt-stats [--json] [--reset]     # telemetria de roteamento da última sessão
```

`verum explain` aceita o código exatamente como o diagnóstico o imprime — o
`E400` em `error<E400>: type mismatch`. O `E` inicial é opcional, portanto
`verum explain 400` também funciona. Os códigos são agrupados em faixas pelo que deu errado:

| Faixa | Significado | Exemplo |
|-------|-------------|---------|
| `E0xx` | análise sintática | `E001` token inesperado |
| `E1xx` | resolução de nomes | `E100` variável indefinida, `E102` aridade incorreta |
| `E2xx` | módulos | `E201` importação circular |
| `E3xx` | memória e tempos de vida | `E305` valor não inicializado, `E310` uso após movimentação |
| `E4xx` | tipos | `E400` incompatibilidade de tipos, `E404` membro desconhecido, tipo não resolvido ou implementação de protocolo ausente |
| `E5xx` | verificação | `E502` predicado de refinamento falso |
| `E6xx` | contextos | `E600` contexto não fornecido |
| `E8xx` | FFI | `E800` convenção de chamada externa |
| `E9xx` | interno | `E900` erro interno do compilador |

Execute `verum explain E404` para ver como corrigir um campo de registro e como
dar a uma lista vazia um tipo de elemento. Para um campo de registro escrito incorretamente, o
diagnóstico aponta para o rótulo. O compilador considera campos visíveis no
tipo selecionado e omite a edição sugerida quando vários nomes são igualmente próximos.

Quando você executa um rascunho a partir da entrada padrão com `--stdin-filepath`, o
diagnóstico mostra o texto que o compilador verificou. O arquivo em disco permanece
inalterado. Se uma localização puder se referir a várias revisões diferentes na
mesma sessão, o compilador imprime a localização sem um trecho de código-fonte.

Uma verificação de projeto com falha imprime um resumo. Dois erros em linhas diferentes
ainda têm localizações separadas, mesmo quando suas mensagens coincidem.

Uma mensagem como `source dependencies changed while loading` nomeia uma
declaração cuja verificação de tipos anterior dependia de um registro de
módulos diferente. Procure pela busca, apelido de módulo ou catálogo alterado na
mensagem. Uma declaração conflitante significa que duas definições foram apresentadas
sob um mesmo nome qualificado. Declarações chamáveis conflitantes relatam ambas as
localizações físicas `file:line:column` do código-fonte tanto em `--interp` (Nível 0) quanto em
`--aot` (Nível 1), na saída de diagnóstico legível por humanos (`pretty`) e estruturada
(`--format json`), citando o nome chamável conflitante uma vez
sem expor identificadores internos de função. O compilador recusa-se a reutilizar
qualquer um dos resultados inconsistentes. Se isso acontecer em um projeto limpo, inclua as
importações, o alvo, a versão da CLI e o diagnóstico exato no relatório de bug.

Mantenha quaisquer zeros à esquerda. `verum explain E0801` explica uma falha ao
especializar código genérico para uma compilação nativa. Verifique a primeira mensagem para o
tipo concreto e qualquer protocolo exigido. Se ela relatar um intervalo de bytecode
inválido, recompile a biblioteca afetada com o compilador atual. `E801` refere-se
a uma incompatibilidade de ABI, e `E613` identifica um requisito de contexto não declarado.

Se a compilação nativa falhar ao verificar um tipo em tempo de execução ou descartar um
valor, a mensagem pode identificar uma função, uma instrução VBC e um
registrador. O índice da instrução começa em zero dentro daquela função. Por
exemplo, `IsType` testa a identidade de um valor em tempo de execução. Uma identidade
ausente significa que o compilador não pôde determinar como realizar esse
teste no alvo. Inclua a mensagem inteira e o alvo no seu
relatório. Use a localização no código-fonte para navegação quando houver uma disponível.

Para um callback tipado, `CallClosureTyped` identifica o local da chamada e o
registrador que contém o callback. Se o compilador selecionou uma função específica
para essa chamada, a mensagem também pode nomeá-la como a produtora. Uma assinatura
não resolvida significa que o compilador não conseguiu estabelecer o tipo completo do callback
para código nativo. Inclua a declaração do callback e os tipos usados
no local da chamada ao relatar esse erro.

## Relatórios de falhas fatais {#crash-reports}

A toolchain captura pânicos e sinais fatais em relatórios estruturados
sob `~/.verum/crashes/`. Consulte
**[Ferramental → Diagnósticos de falhas fatais](/pt-br/docs/tooling/diagnostics)** para o
fluxo de trabalho completo; os comandos em si são:

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## Interativo {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio` (apelido `verum playground`) usa `--host 127.0.0.1` e
`--port 0` (porta efêmera) por padrão. Para hospedagem em nó remoto, LAN/VPN ou proxy reverso HTTPS,
configure `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin`
(`VERUM_STUDIO_PUBLIC_ORIGIN`) e um `--token` pré-compartilhado opcional
(`VERUM_STUDIO_TOKEN`, com pelo menos 24 caracteres imprimíveis sem espaços em branco). A autenticação por
token Bearer é sempre obrigatória; encerre o TLS via proxy reverso HTTPS,
WireGuard/Tailscale ou encaminhamento de porta SSH ao vincular além do loopback.
Consulte **[Verum Studio — Hospedagem local e em nó remoto](./studio.md#local-and-remote-node-hosting)**.

## Empacotamento {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Pré-compilação e reprodutibilidade de cogs (`verum cog`) {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile` compila a árvore de fontes de um cog local (a partir de
`--cog-dir` ou do `Verum.toml` do diretório atual) em um arquivo `.vbca` em
`<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`, a menos que seja
sobrescrito com `--out`.

`verum cog reproduce` verifica se um arquivo `.vbca` de referência é
idêntico byte a byte à pré-compilação local de seu código-fonte. Ele opera em
três modos: uma árvore de fontes local (`--source-dir` + `--reference-vbca`),
um tarball de fontes local (`--source-tar` + `--reference-vbca`) ou uma
especificação de registro remoto (`<name>@<version> [--registry URL]`). Passe
`--keep-workdir` para manter o diretório de compilação temporário após o
término da comparação.

## Workspace {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## Sistema de tipos arquiteturais (`verum arch`) {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

Esses comandos fornecem superfícies estruturadas legíveis por máquina para
agentes de codificação junto com saída de CLI amigável a humanos (design de
público duplo):

| Subcomando | O que expõe |
|---|---|
| `query`   | "O que o código neste caminho pode fazer?" — a superfície de capacidades inferida (resolvida por linhas, transitiva), o pino `@arch_module` e o julgamento entre eles. `--json` é o contrato de máquina somente-anexação. |
| `explain` | Informações estruturadas de tipo arquitetural para um cog: `Shape` + violações de antipadrões + sugestões. |
| `catalog` | O catálogo de antipadrões com códigos estáveis `ATS-V-AP-NNN`. 46 entradas (`ATS-V-AP-001`..`ATS-V-AP-046`). Equivalente a `verum audit --arch-discharges` filtrado para a tabela do catálogo. |
| `check`   | Invariantes de ATS-V em um arquivo `.vr`: faz o parsing dele, percorre cada declaração de módulo, lê `@arch_module(...)`, executa o catálogo e relata violações. Um módulo sem a anotação passa vacuamente. |

Para o inventário de regras de inferência do núcleo, use `verum audit --kernel-rules`.
Para o catálogo em si, consulte
**[Arquitetura como Tipos → visão geral de antipadrões](/pt-br/docs/architecture-types/anti-patterns)**.

## Primitivas cúbicas / HoTT (`verum cubical`) {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

Inventário das primitivas cúbicas / HoTT tipadas (Path / Refl /
J / Transp / Coe / Hcomp / Comp / Glue / Equiv / Univalence + outras
7), do registro de regras de computação e do validador de fórmulas
de face. Base arquitetural para a teoria de tipos cúbica neutra em relação à fundação
no Verum. Consulte
**[Ferramental → Cúbico](/pt-br/docs/tooling/cubical)**.

## Importação de base de conhecimento (`verum import`) {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

Inverso de `verum export`. Lê um formato externo de base de
conhecimento e emite um arquivo `.vr` com os atributos tipados
correspondentes. Suporta a Sintaxe de Estilo Funcional OWL 2;
faz ida e volta com `verum export --to owl2-fs`.

Para importação de teoremas de Coq / Lean4 / Mizar / Isabelle, consulte
`verum foreign-import` acima.

## Extração de programas (`verum extract`) {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

Percorre o projeto em busca de declarações marcadas com `@extract` /
`@extract_witness` / `@extract_contract`, despacha cada uma para o
pipeline de extração de programas no `ExtractTarget` do atributo
e emite arquivos por alvo em `<output>/<decl>.{vr,ml,lean,v}`.
O diretório de saída padrão é `extracted/`. Consulte
**[Verificação → extração de programas](/pt-br/docs/verification/program-extraction)**.

## Verificação de termos de prova {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof` reverifica um certificado JSON `.vproof`
(`{ term, claimed_type, metadata }`) por meio do verificador nativo portável
(`proof_checker`). Sai com 0 se, e somente se, o termo tiver o tipo reivindicado.
O verificador implementa 17 regras de tipagem e conversão (`T-Var`..`T-Conv`,
além de `T-Data`, `T-Construct`, `T-Induct` e `T-Let`, cobrindo Π, Σ, Id,
tipos indutivos de primeira ordem e definições locais transparentes com
polimorfismo de universo). Passe `--meta-mode` (equivalente a `--meta-lift 1`)
ou `--meta-lift N` para reverificar o certificado com cada `Universe(n)`
deslocado para `Universe(n + N)`.

`elaborate-proof` percorre cada `theorem`, `lemma` e `corollary` em
`<FILE>` e emite um arquivo `<theorem-name>.vproof` por declaração elaborada
em `<output-dir>` (padrão: `<source-dir>/elaborated/`).
A saída pode ser consumida por `check-proof`. Sem `--allow-empty`,
uma execução que pule todas as declarações e produza zero certificados sai com
código diferente de zero.

## Cache do modo script (`verum cache`) {#script-mode-cache-verum-cache}

```bash
verum cache path                 # mostra a raiz do cache
verum cache list                 # entradas por hash
verum cache show <ENTRY>         # detalhes da entrada
verum cache gc [--max-size BYTES]  # remove por LRU até ficar abaixo do tamanho
verum cache clear                # apaga tudo
```

O cache de VBC do modo script fica em `~/.verum/script-cache/`. Sua chave
inclui os bytes do código-fonte, o resumo criptográfico de conteúdo do executável, a identidade
da biblioteca padrão, a versão do compilador e as flags de execução. A consulta ao cache também valida
dependências de código-fonte registradas. Alterar os bytes do compilador invalida entradas
mesmo que a versão, o tamanho do arquivo e o carimbo de data/hora permaneçam os mesmos; copiar um
executável idêntico preserva sua identidade. O executável deve permanecer
inalterado durante a execução. Se sua identidade de conteúdo não puder ser lida, a execução
de script relata um erro em vez de reutilizar uma chave baseada apenas na versão.

`gc` remove as entradas acessadas menos recentemente até ficar abaixo de um orçamento; `clear`
remove tudo.

## Saúde e diagnósticos (`verum doctor`) {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

Inspeção de integridade da instalação do Verum. Verifica se o diretório
home é gravável, inspeciona o cache de scripts e o armazenamento de
conteúdo, analisa qualquer `verum.lock` no diretório atual e sonda a
superfície da gramática de permissões. `--json` emite NDJSON para scripts;
`--strict` sai com código diferente de zero tanto para avisos quanto para falhas.

Para relatórios de falhas fatais por pânico / sinal fatal, consulte a
família [`verum diagnose`](#crash-reports) acima.

## Inspeção de arquivos VBC (`verum vbc-version`) {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

Para um único módulo `.vbc`, o comando padrão lê o cabeçalho fixo
e relata o número mágico, a versão, os deslocamentos de seção, os hashes e a compatibilidade
com esta toolchain. Use `--raw` para uma linha de campos `key=value`.
A verificação de cabeçalho não valida corpos de função.

Para um arquivo `.vbca`, escolha uma consulta. Cada consulta lê os módulos
na ordem do arquivo e suporta membros compactados e não compactados.

- `--dump-fn` imprime os bytes e as instruções decodificadas de cada função
  cujo nome contém a substring. Uma declaração sem bytecode é
  marcada como `EMPTY BODY`.
- `--string` procura um ID numérico de string em cada módulo. Os IDs são locais
  a um módulo. Ao ler um ID de método a partir de um disassembly, use a linha
  correspondente ao módulo que contém essa função.
- `--find-strings` pesquisa uma substring com distinção entre maiúsculas e minúsculas em todas as tabelas
  de strings, incluindo literais e mensagens de diagnóstico. O relatório JSON
  contém `is_stdlib`, `module_count`, `modules_scanned`, `string_count`,
  `match_count` e um array `matches`. Cada correspondência tem `module`, `id` e
  `text`. Uma pesquisa bem-sucedida sem correspondências retorna um array vazio
  em `matches`.
  O campo `archive_blake3` identifica os bytes exatos de todo o arquivo, incluindo qualquer compactação. Compare-o com `archive=` no recibo de geração (bake receipt) do compilador.

Consultas de strings validam todo o bytecode. `--dump-fn` verifica os hashes dos membros
e decodifica apenas os corpos das funções correspondentes. Uma verificação com falha faz
o comando sair com erro. Verifique o código de saída antes de usar quaisquer
linhas já impressas. O relatório JSON é gravado somente após a conclusão da varredura.

## Hooks do Git (`verum hooks`) {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

Gerencia hooks do git para o projeto atual. O subcomando `install`
conecta
`verum lint --since HEAD --severity error` + `verum fmt --check`
em `.git/hooks/pre-commit`. Cada hook gerado traz um
marcador de cabeçalho para que `uninstall` só mexa em arquivos criados por nós, e
`status` informa se há um hook instalado e se ele é um
dos nossos.

## Autocompletar de shell (`verum completions`) {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

Emite um script de autocompletar para o shell nomeado. Coloque-o no
caminho de autocompletar do shell (por ex. `~/.zsh/completions/_verum`)
para habilitar o autocompletar com Tab para cada subcomando e flag de `verum`.

## Serviços {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent` serve o Agent Protocol voltado à máquina sobre stdio
usando JSON-RPC com enquadramento `Content-Length` (`stdout` emite apenas quadros
do protocolo).

## Configuração {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # verifica erros de digitação em verum.toml

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # apelido

verum clean [--all]
verum version [--verbose]
```

`config show` resolve `verum.toml` + sobrescritas de CLI e imprime a
configuração efetiva — a fonte da verdade para "o que está realmente sendo
compilado". Consulte **[Referência → verum.toml](/pt-br/docs/reference/verum-toml)**
para o esquema do manifesto.

`typed-ir` exporta uma AST tipada versionada para um arquivo-fonte. `owl2-fs`
exporta a ontologia do projeto; seu arquivo auxiliar opcional de proveniência registra
atribuição em vez de certificação de teoremas.

Os formatos externos de prova `lean`, `coq`, `dedukti`, `agda` e `metamath` são
reconhecidos, mas recusados antes de criar ou substituir arquivos: seus exportadores
não preservam exatamente o enunciado e a prova originais. `export-proofs` possui
as mesmas restrições. Consulte
**[Verificação → exportação de provas](/pt-br/docs/verification/proof-export)** para o
caminho separado de certificação nativa.

## Flags de compilação globais e compartilhadas {#global-and-shared-compilation-flags}

```
--verbose / -v          # saída detalhada (global)
--quiet / -q            # suprime saída não essencial (global)
--color auto|always|never
--tier interpret|aot|check  # sobrescreve o nível de execução
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # sobrescrita de manifesto / recurso de linguagem
-D <lint>               # nega lint (`verum build`)
-W <lint>               # emite aviso no lint (`verum build`)
-A <lint>               # permite lint (`verum build`)
-F <lint>               # proíbe lint (`verum build`)
```

`--tier`, `--cbgr` e `-Z` são aceitos por subcomandos de compilação e configuração
(`build`, `run`, `test`, `bench`, `check`, `fmt`, `lint`, `doc`,
`repl`, `lsp`, `dap`, `config show`, `config validate`). `-D`, `-W`, `-A`
e `-F` controlam os níveis de lint em `verum build`.

## Variáveis de ambiente {#environment-variables}

```
VERUM_HOME=~/.verum               # raiz da toolchain
VERUM_LOG=debug                   # nível de log
VERUM_REGISTRY_TOKEN=...          # token Bearer para publicação de pacote
```

As estatísticas de roteamento SMT são habilitadas via `verum build --smt-stats` ou
`[verify].enable_telemetry` / `[verify].persist_stats` em `verum.toml`
(persistindo em `.verum/state/smt-stats.json`), em vez de uma variável de
ambiente.

`verum package publish` lê `VERUM_REGISTRY_TOKEN` antes de seu arquivo de
credenciais. Consulte [Pacotes de cog](/pt-br/docs/tooling/cog-packages#publishing) para requisitos de autenticação
e publicação.

## Arquivos de configuração {#configuration-files}

- **`verum.toml`** — manifesto do projeto (consulte [verum.toml](/pt-br/docs/reference/verum-toml)).
- **`target/.verum-cache/core/`** — cache da stdlib core pré-compilada.
- **`target/.verum-check-cache/v1.bin`** — cache incremental de verificação de tipos.
- **`target/aot-object-cache/`** — cache de arquivos-objeto AOT.
- **`target/.verum_cache/closure-hashes/`** — cache de verificação por hash de fechamento.
- **`.verum/verify-cache`** — cache persistente de verificação SMT.

## Veja também {#see-also}

- **[Sistema de compilação](/pt-br/docs/tooling/build-system)** — como invocações
  alimentam o pipeline.
- **[Pacotes de cog](/pt-br/docs/tooling/cog-packages)** — fluxos de `verum package`.
- **[Referência → Comandos da CLI](/pt-br/docs/reference/cli-commands)** — referência
  completa por comando com todas as flags.
