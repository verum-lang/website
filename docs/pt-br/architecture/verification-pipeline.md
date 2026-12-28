---
sidebar_position: 14
title: Pipeline de Verificação
description: "O subsistema de verificação SMT — VCGen, roteamento, portfólio, fronteira de extração e reprodução de provas, cache e APIs de verificação do núcleo confiável."
locale: "pt-br"
canonicalId: "architecture/verification-pipeline"
canonicalSha256: "0f0cdf1f6012a593"
slug: "/pt-br/docs/architecture/verification-pipeline"
---

# Pipeline de Verificação {#verification-pipeline}

Esta página documenta a arquitetura interna do **subsistema de verificação
SMT** do Verum para desenvolvedores do compilador. O subsistema possui
dois pontos de invocação no pipeline de compilação:

:::note{title="A escolha do resolvedor é um detalhe de implementação"}
A camada da linguagem se comunica com um backend SMT abstrato por meio do trait
adaptador `SmtBackend`. O compilador despacha obrigações para um ou mais adaptadores
de resolvedor por meio do roteador de capacidades; seleções específicas de
adaptadores são um detalhe interno de implementação, não parte do contrato da
linguagem Verum.
:::

- **Fase 3a — verificação de contratos** — descarrega literais
  `contract#"..."` antes que o verificador de tipos veja a função
  anotada.
- **Fase 4 — verificação de refinamentos / dependente** — executa como uma
  subetapa da análise semântica (o `DependentVerifier`), coletando
  obrigações de tipos de refinamento, cláusulas `ensures` / `requires` e
  invariantes de laço.

Os resultados de ambas fluem para a Fase 5 de geração de código VBC como dicas
de promoção de nível e eliminação de limites. Para o modelo voltado ao usuário,
consulte **[Verificação gradual](/pt-br/docs/verification/gradual-verification)**;
para a política de seleção de resolvedores, consulte
**[Roteamento SMT](/pt-br/docs/verification/smt-routing)**.

## Início rápido {#quick-start}

Execute um único módulo que exercita a coleta de obrigações, a codificação SMT e a descarga de teoremas de ponta a ponta:

```verum
/// Single-file target exercising obligation collection, SMT encoding, and proof checking.
fn safe_sub_clamped(a: Int, b: Int) -> Int
    requires a >= 0 && b >= 0 && a <= 1_000_000 && b <= 1_000_000
    ensures result >= 0 && result <= a
{
    if a >= b { a - b } else { 0 }
}

theorem sub_clamped_zero_right(a: Int)
    requires a >= 0 && a <= 1_000_000
    ensures a - 0 == a
{
    proof by auto
}

fn main() {
    assert_eq(safe_sub_clamped(10, 3), 7);
    assert_eq(safe_sub_clamped(3, 10), 0);
    print(f"verification-pipeline safe_sub_clamped(10, 3) = {safe_sub_clamped(10, 3)}");
}
```

## Visão geral das subfases {#sub-phase-overview}

A numeração interna (5.1–5.7) abaixo refere-se aos estágios internos próprios
do subsistema — o trabalho do resolvedor, e não as fases públicas do pipeline.

| Subfase | Estágio | Resumo |
|---|---|---|
| **5.1** | Coleta de obrigações | tipos de refinamento, `requires` / `ensures`, invariantes de laço, dicas de CBGR |
| **5.2** | Codificação SMT | `verum_smt::expr_to_smtlib` + injeção de definições refletidas |
| **5.3** | Roteador de capacidades | classificação por teoria → adaptador / portfólio |
| **5.4** | Executor | síncrono / portfólio / validação cruzada, tempo limite por obrigação |
| **5.5** | Fronteira de extração e reprodução de provas | extração de logs de diagnóstico do resolvedor; o núcleo recusa rastros SMT opacos (`UnsupportedSmtCertificate`) |
| **5.6** | Cache | impressão digital SMT-LIB → resultado, `target/smt-cache/` |
| **5.7** | Elim. de limites e dicas de CBGR | informar a Fase 5 (geração de código VBC) e a Fase 6 (monomorfização) sobre acessos a arrays comprovadamente seguros e níveis de referência |

```mermaid
flowchart TD
    IN[["TypedAST<br/>(da Fase 4)"]]
    S1["5.1 · Coleta de obrigações<br/><i>refinamentos, ensures/requires,<br/>invariantes de laço, dicas de CBGR</i>"]
    S2["5.2 · Codificação SMT<br/><i>expr_to_smtlib + definições refletidas</i>"]
    S3["5.3 · Roteador de capacidades<br/><i>classificação por teoria →<br/>adaptador / portfólio</i>"]
    S4["5.4 · Executor<br/><i>síncrono · portfólio ·<br/>validação cruzada · tempo limite</i>"]
    S5["5.5 · Fronteira de extração e reprodução de provas<br/><i>extração de log do resolvedor · fronteira explícita do núcleo</i>"]
    S6["5.6 · Cache<br/><i>impressão digital SMT-LIB → resultado</i>"]
    S7["5.7 · Eliminação de limites e dicas de CBGR<br/><i>acessos seguros a arrays · níveis</i>"]
    OUT[["TypedAST anotada + evidência de verificação"]]

    IN --> S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> OUT
```

## 5.1 — Coleta de obrigações {#5-1-obligation-collection}

Percorre a `TypedAST` (e a MIR da trilha de verificação quando rebaixada) e emite uma `VerificationObligation` por
afirmação lógica que deve valer:

Cada `VerificationObligation` carrega um identificador, um tipo (`kind`), as
vinculações em escopo que formam seu contexto, um predicado-alvo, o trecho de
código-fonte do qual foi emitida e um modo de verificação (`runtime` /
`static` / `smt` / `portfolio` / `certified`).

Duas enumerações `ObligationKind` modelam as obrigações transportadas através de
`verum_verification`:

- **`verum_verification::context::ObligationKind`**: `RefinementConstraint`,
  `MemorySafety`, `DataRaceFreedom`, `Precondition`, `Postcondition`,
  `LoopInvariant`, `Termination` e `Custom`.
- **`verum_verification::proof_validator::ObligationKind`** (formas
  canônicas de transmissão para telemetria/diagnóstico): `Precondition`,
  `Postcondition`, `InvariantEstablishment`, `InvariantPreservation`,
  `Termination`, `Assertion`, `Refinement`, `MemorySafety` e `UserGoal`.

| Tipo (`Kind`) | Origem |
|---|---|
| `RefinementConstraint` / `Refinement` | Um tipo de refinamento como `Int { self > 0 }` ou uma fronteira de estreitamento. |
| `Precondition` | Uma cláusula `where requires`. |
| `Postcondition` | Uma cláusula `where ensures`. |
| `LoopInvariant` / `InvariantEstablishment` / `InvariantPreservation` | Uma cláusula `invariant` em um laço. |
| `Termination` | Uma medida de terminação `decreases`. |
| `MemorySafety` | Uma verificação de segurança de referências / CBGR. |
| `DataRaceFreedom` | Uma verificação de segurança de concorrência. |
| `Assertion` / `UserGoal` / `Custom` | Asserções explícitas e objetivos de prova fornecidos pelo usuário. |

Fontes: `verum_verification::context`, `verum_verification::proof_validator`
e ganchos em `verum_compiler::phases::verification_phase` e
`verum_types::infer` que emitem obrigações durante a análise de fluxo.

## 5.2 — Codificação SMT {#5-2-smt-encoding}

`verum_smt::expr_to_smtlib` traduz expressões Verum para SMT-LIB
2.6. O tradutor lida com:

- Tipos primitivos → sortes SMT (`Int`, `Real`, `Bool`, `Bitvector N`).
- Tipos algébricos de dados → `declare-datatypes` SMT.
- Predicados refletidos → `declare-fun` mais um axioma definidor
  universalmente quantificado (sem codificação recursiva).
- Instanciações genéricas → sortes SMT monomorfizadas.
- Tipos cúbicos / de caminho → projetados para seu conteúdo computacional.

Injeção de definições refletidas: o subconjunto de funções refletidas alcançáveis
a partir da obrigação atual é coletado (via fecho transitivo) e seus corpos são
emitidos como `(define-fun-rec …)` antes do `(assert (not goal))` da obrigação.

## 5.3 — Roteador de capacidades {#5-3-capability-router}

`verum_smt::capability_router` classifica cada obrigação por uso de
teorias. O classificador percorre a AST do objetivo e a marca com as teorias
que ela toca; o roteador então mapeia o conjunto de teorias para uma escolha
de adaptador.

| Forma de AST encontrada | Marcação de teoria adicionada |
|---|---|
| Add / Sub / Mul | LIA |
| Mul de dois não-constantes | NIA (não linear) |
| Bit-and / Bit-or / Shift | BV |
| Index / Length | Array |
| Concat / Matches | String |
| Forall / Exists | Quantifier |

O mapeamento do conjunto resultante de marcações para uma escolha de adaptador
segue as regras abaixo. O roteador não nomeia nenhum resolvedor específico —
ele escolhe o adaptador mais bem ranqueado cujas capacidades declaradas cobrem
o conjunto de marcações. Quando o modo portfólio está ativo, vários adaptadores
competem em paralelo.

| Conjunto de marcações | Escolha de adaptador |
|---|---|
| Subconjunto de `LIA ∪ BV ∪ Array ∪ Quantifier` | Adaptador mais forte em aritmética linear. |
| Contém `String` ou `NIA` | Adaptador mais forte nessas teorias. |
| Contém `FiniteModelFinding` | Adaptador que anuncia busca de modelos finitos. |
| Caso contrário (e modo portfólio ativo) | Disputa em paralelo entre os adaptadores disponíveis. |
| Caso contrário | Adaptador ranqueado por padrão. |

## 5.4 — Executor {#5-4-executor}

Três estratégias de execução:

| Modo | Comportamento | Gatilho |
|---|---|---|
| **Único (Single)** | Despacha para o resolvedor escolhido pelo roteador; aguarda o resultado | `@verify(formal)` |
| **Portfólio (Portfolio)** | Ambos os resolvedores mais busca de provas em paralelo; a primeira resposta vence | `@verify(thorough)` / `@verify(reliable)` |
| **Validação cruzada (Cross-validate)** | Portfólio mais uma técnica ortogonal; exige concordância; erro em caso de discordância | `@verify(certified)` |

Tempo limite: padrão de 10 s (`10_000` ms) por obrigação, configurável via
`verum.toml [verify] solver_timeout_ms`. Ao atingir o tempo limite, a estratégia
de contingência (`other-solver` por padrão) tenta novamente com o resolvedor não
preferencial.

## 5.5 — Extração de provas e certificação {#5-5-proof-extraction-certification}

Quando a extração de provas está habilitada, `verum_smt::proof_extraction` pode
solicitar objetos de prova e núcleos insatisfatíveis mínimos de uma resposta
`unsat` do resolvedor e normalizá-los em árvores de prova diagnósticas
estruturadas para inspeção, cache e exportação.

:::caution{title="Fronteira de reprodução de certificados SMT"}
Logs de prova de resolvedores são **evidência diagnóstica**, não certificados
de prova reproduzidos pelo núcleo. Em `verum_kernel`, `replay_smt_cert` e
`replay_smt_cert_with_obligation` validam o envelope `SmtCertificate`
(versão de esquema, etiqueta de backend reconhecida, rastro não vazio, etiqueta
de regra e hash de obrigação fornecido pelo chamador) e então **recusam
explicitamente rastros opacos de resolvedores com `KernelError::UnsupportedSmtCertificate`**.

A inspeção estrutural de metadados do resolvedor ou citações de auditoria sem uma
prova reproduzida de forma independente da proposição declarada produz
`VerificationVerdict::StructuralOnly`, e não descarga de teorema. A aceitação
verificada por máquina fora da fronteira de confiança do resolvedor usa termos
de prova nativos fechados verificados por `verum_proof` (verificadores duais
`verum-native/1` de substituição e normalização por avaliação); consulte
**[Fronteiras de Confiança do Núcleo](/pt-br/docs/architecture/trusted-kernel)**.
:::

**Apagamento de provas** (padrão, controlado por `[codegen] proof_erasure = true`):
declarações de prova e conteúdo fantasma de prova são apagados antes da Fase 5 de
geração de código VBC para que o executável compilado não carregue custo de
verificação de provas em tempo de execução.

## 5.6 — Cache {#5-6-caching}

**Chave**: SHA-256 do texto da consulta SMT-LIB canonicalizada somado à tupla
de versão do resolvedor e ao hash de configuração.

**Armazenamento**: `.verum/verify-cache`, indexado por impressão digital da
obrigação, armazenando o resultado da verificação (`sat` / `unsat` / `unknown`
/ `timeout`) e metadados associados.

**Invalidação**:
- Mudança no texto da obrigação → novo hash, falha de cache.
- Atualização do resolvedor ou mudança de configuração → incompatibilidade de tupla de versão / hash de configuração, invalidação.
- Manual: apague `.verum/verify-cache` ou execute `verum clean --all`.

A aceitação em cache reutiliza veredictos de verificação armazenados para
obrigações inalteradas; ela não promove um veredicto de resolvedor SMT a uma
prova nativa verificada pelo núcleo.

## 5.7 — Eliminação de limites e dicas de CBGR {#5-7-bounds-elimination-cbgr-hints}

Os resultados do verificador alimentam adiante a Fase 5 de geração de código VBC
e a Fase 6 de monomorfização:

- **Eliminação de limites de array**: se o resolvedor provar `i < xs.len()`
  para todo ponto de chamada, a verificação de limites é removida antes da
  geração de código.
- **Promoção de nível de referência**: se análise de escape + resultados de
  refinamento provarem que uma referência `&T` nunca é armazenada além de seu
  escopo, ela é promovida para `&checked T` — a geração de código emite
  `RefChecked` em vez de `Ref`, com custo zero.
- **Elisão de capacidade**: um `Database with [Read]` que nunca alcança um
  método que exija `Write` dispensa a verificação de capacidade.

A saída do subsistema carrega `VerificationPhaseResults`
(`BoundsEliminationResults`, `CBGROptimizationResults` e
`SmtVerificationResults`) consumidos pela geração de código VBC e por passos
posteriores cientes de refinamentos (`passes/cbgr_integration.rs`).

## Desempenho {#performance}

A latência de verificação varia acentuadamente conforme o fragmento de teoria e
o tamanho da obrigação:

| Fragmento de teoria | Perfil de roteamento e custo |
|---|---|
| Somente `LIA` / `LIA + BV` | Fragmentos lineares e de vetores de bits decidíveis despachados ao adaptador primário de aritmética linear; tipicamente rápidos sob tempos limite padrão por consulta. |
| `LIA + String` | Roteado para adaptadores com suporte a strings; o custo de busca cresce com restrições de string e interações de comprimento. |
| Não linear (`NIA`) | Roteado para adaptadores com suporte não linear ou corridas de portfólio; substancialmente mais caro e sensível a orçamentos de tempo limite. |
| Cúbico / caminho | Decomposto pela tática cúbica antes de entregar subobrigações decidíveis à camada SMT. |

Meça a distribuição real e os tempos para uma base de código específica com
`verum build --smt-stats`, `verum smt-stats` ou `[verify].enable_telemetry` /
`[verify].persist_stats`.

## Telemetria {#telemetry}

Executar `verum build --smt-stats` (ou habilitar `[verify].persist_stats = true`
em `verum.toml`) persiste estatísticas agregadas de roteamento e tempos do
resolvedor em `.verum/state/smt-stats.json`, que podem ser inspecionadas ou
redefinidas com `verum smt-stats [--json] [--reset]`.

Usado para ajustar o roteador de capacidades e detectar regressões entre
atualizações de resolvedores.

## Núcleo confiável {#trusted-kernel}

A verificação possui caminhos de checagem distintos. O cálculo nomeado
`CoreTerm` é verificado por `verum_kernel`; certificados fechados portáteis usam
o crate menor `verum_proof` (verificadores duais `verum-native/1` de substituição
e normalização por avaliação, com uma fronteira de trabalhador fora do processo),
e a elaboração opt-in fiel à fonte usa `verum_source_proof`. A reprodução
independente em Lean cobre formas selecionadas de certificados portáteis. Uma
checagem bem-sucedida em uma representação não estabelece cobertura das demais.

### APIs de verificação {#checking-apis}

| Ponto de entrada | Papel |
|---|---|
| `verum_proof::admission::replay` | Decodifica estritamente um `Judgment` `verum-native/1`, impõe limites estruturais e exige que ambos os verificadores (substituição e NbE) aceitem. |
| `verum_source_proof::replay` | Elabora uma declaração-fonte selecionada (`verum-source-pi-id/1` ou `verum-source-finite/1`), delega a `verum_proof` e vincula hashes de fonte SHA-256 e trechos. |
| `infer` | Infere o tipo de um `CoreTerm` nomeado a partir de seu contexto e registro de axiomas em `verum_kernel`. |
| `verify_full` | Verifica a formação do objetivo e compara o tipo da prova com o objetivo no fragmento `CoreTerm` livre de indutivos. |
| `infer_with_inductives` | Infere com um registro explícito de declarações indutivas. |
| `verify_with_inductives` | Verifica a formação do objetivo e uma prova contra esse registro. |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | Valida um envelope `SmtCertificate` e o hash de obrigação fornecido pelo chamador, então recusa rastros opacos de resolvedores com `KernelError::UnsupportedSmtCertificate`. |

A eliminação indutiva ordinária verifica a família completa de ramos, a
titularidade dos construtores, a instanciação de parâmetros e as hipóteses
recursivas. Construtores carregam sua declaração proprietária; uma variável local
com a mesma grafia não é um construtor. Campos recursivos vêm da declaração
antes da substituição de parâmetros. A recursão aninhada exige positividade
estrita verificada a partir da definição do contêiner, em vez de presumida pelo
seu nome.

A conversão de tipos preserva a vinculação léxica e distingue variáveis livres
de variáveis ligadas. Parâmetros de tipo e campos de construtor devem respeitar
o universo da declaração. O esquema de declaração não fornece um telescópio de
parâmetros de universo separado para cada parâmetro de tipo de dados.

As declarações são verificadas antes da admissão. Definições transparentes
devem ter corpos fechados e bem tipados nos seus tipos declarados. Indutivos
mutuamente dependentes são admitidos atomicamente após verificar tipos de campos,
limites de universo, escopo de parâmetros e positividade estrita contra cada
membro do grupo. Nomes de tipo desconhecidos são erros. Os registros retêm
identidades de dependência e rejeitam um ambiente posterior que substitua uma
dependência por outra declaração de mesmo nome.

A eliminação de quociente suporta mapas que respeitam a relação para um tipo de
resultado constante. `QuotElim` carrega uma prova explícita `respect`: entradas
relacionadas devem produzir saídas iguais. Formação, introdução, a função de
casos e essa prova são verificadas no núcleo. Um motivo de quociente
genuinamente dependente é recusado porque a coerência de transporte dependente
está fora das regras suportadas pelo núcleo. O transporte ordinário verifica que
o caminho relaciona tipos e que o valor habita seu tipo de origem.

### Base de computação confiável {#trusted-computing-base}

Uma afirmação de prova depende do verificador efetivamente invocado, de sua
implementação e ambiente de execução, e de quaisquer suposições fornecidas por
meio de seu contexto ou registro de axiomas. A reprodução independente adiciona
uma checagem separada apenas para a declaração exata e a representação de
certificado que aceita. O compilador Rust, as dependências vinculadas e o
ambiente de execução permanecem parte da fronteira nativa de verificação.

Táticas, elaboração e busca por resolvedores destinam-se a produzir evidência
para verificação. Sua saída, uma entrada de auditoria, um diagnóstico
`VerificationVerdict::StructuralOnly` ou uma árvore de prova diagnóstica
reconstruída não constituem, por si só, aceitação de prova. Consulte
[honestidade de provas](/pt-br/docs/verification/proof-honesty) para a distinção
entre evidência e metadados de auditoria.

### Limitações atuais {#current-limitations}

A eliminação indutiva superior é recusada porque a API de termos nomeados não
verifica a evidência de coerência de caminho exigida. Seus dados de declaração e
assinatura não devem ser interpretados como uma prova indutiva superior aceita.

O cálculo de certificados portáteis suporta declarações indutivas de primeira
ordem, construtores com titularidade, indução dependente e definições locais
transparentes. Seus verificadores de substituição e normalização por avaliação e
o verificador de referência independente em Lean reproduzem esse fragmento. Campos
recursivos diretos recebem hipóteses de indução explícitas. Tipos de campos de
construtores podem depender de campos anteriores; a construção substitui seus
valores reais, e a indução preserva essas dependências enquanto insere
hipóteses recursivas. Autorreferências e referências futuras em tipos de campos
são rejeitadas. Famílias indexadas carregam um telescópio de índices verificado,
índices de resultado do construtor e campos recursivos diretos em índices
explícitos. Seus motivos de indução quantificam tanto sobre índices quanto sobre
valores. Grupos mutuamente recursivos e recursão aninhada ou com valor de função
permanecem fora desse fragmento portátil. Declarações nomeadas devem ser
traduzidas e verificadas; elas não se tornam certificados portáteis
automaticamente. Controles de eliminação geral de registros dependentes e de
evidência alterada são reproduzidos por
`verification/certificates/check_dependent_constructors.py`. Controles gerais de
preservação de comprimento de vetores indexados e de índices malformados são
reproduzidos por `verification/certificates/check_indexed_induction.py`.

A introdução de pares dependentes usa a família esperada: para um objetivo
`Σ(y : A). B(y)`, o verificador checa o primeiro valor em `A` e o segundo em
`B(first)`. Esse tipo esperado se propaga por funções, argumentos, campos de
construtor, ramos de indução e eliminação de identidade. Uma testemunha pareada
com evidência sobre um valor diferente é rejeitada. Os algoritmos portáteis de
substituição e normalização por avaliação e a reprodução independente em Lean
verificam essas regras. Isso não estabelece correção completa do verificador nem
estende a gramática de declarações indutivas suportada.

Famílias esperadas também alcançam introduções por meio de definições locais
transparentes, incluindo cadeias de apelidos e usos sob ligadores posteriores.
Cada definição é verificada antes do uso, mesmo quando não utilizada. Isso não
refina o tipo declarado de um resultado de função arbitrária ou de uma suposição
de contexto: estes retêm seus tipos declarados. Normalizar uma expressão não
verificada apagaria obrigações relevantes.

O verificador de referência em Lean usa operações totais para travessia de
ligadores, substituição e redução de cabeça fraca limitada por combustível.
Provas gerais estabelecem composição de travessias, cancelamento de
levantamento/rebaixamento e substituição após inserir um ligador novo, incluindo
campos aninhados de tipos de dados. Essas provas dizem respeito às operações
executáveis sobre termos; preservação de tipagem, o algoritmo completo de
verificação e a correspondência com a implementação em Rust permanecem
obrigações separadas. O módulo de prova é `VerumExternalReplay.TermOperations`.

`VerumExternalReplay.TermScope` prova a preservação de escopo sob extensão de
contexto, levantamento e substituição, e que todo certificado aceito pelo
verificador de referência tem uma prova e um objetivo fechados. A admissão
nativa e a reprodução independente verificam o escopo antes da normalização. O
escopo estabelece que variáveis estão ligadas; não estabelece tipagem nem
correção lógica.

`VerumExternalReplay.ReductionScope` prova que toda redução de cabeça fraca
limitada por combustível preserva o escopo, incluindo indução de construtores e
execuções truncadas. `VerumExternalReplay.ReductionSemantics` conecta cada
resultado do avaliador a uma sequência finita de passos explícitos beta, let,
projeção, transporte de identidade e indução. As regras não assumem a correção
do avaliador. A exaustão de combustível pode deixar um termo redutível, portanto
alcançabilidade não implica normalidade. Esses resultados não estabelecem
preservação de tipagem nem correspondência com o verificador em Rust.

Certificados de política de execução também verificam ação condicional e
identidade de continuação, preservação de fila estrangeira, recusa de crédito
após erro ou desenrolamento, e preservação de recibo através da interpretação.
Uma interpretação falha permanece inadmissível após transformações posteriores.
Confirmação de transporte e elegibilidade para crédito de desfecho são fatos
distintos. Essas são leis gerais do modelo explícito de política, verificadas
junto a controles de rejeição de políticas alteradas; correspondência com código
de aplicação, consumo afim, fidelidade de adaptadores e entrega durável
permanecem obrigações separadas. O ponto de entrada reproduzível é
`verification/certificates/check_dispatch_contract.py`.

A localidade de suporte de candidatos é verificada como um contrato condicional
separado. Em um candidato válido fixo, preservar pertinência e testemunhas de
suporte em um domínio admitido não vazio preserva a admissão desse mesmo domínio.
O suporte de tempo e de eventos pode ter testemunhas diferentes. A seleção a
partir do conjunto elegível retém pertinência no universo completo de situações;
a comparação de identidade exige o mesmo domínio e contexto de pontuação. Essas
leis em nível de predicado não provam limiares aritméticos, confiança
estatística, completude do otimizador nem correspondência com a aplicação.
Expandir o universo completo pode alterar o custo de seleção. O ponto de entrada
reproduzível do verificador é `verification/certificates/check_candidate_locality.py`.

A execução finita geral e a preservação de observações são verificadas usando
esse fragmento. O enunciado exige comutação de passo em cada ação admissível
executada e preserva estados visitados, terminação e cargas de recusa. Ele não
estabelece seleção de programa, aprendizado, efeitos externos reais nem a
correspondência de uma implementação arbitrária com essas premissas. Consulte
[certificados gerais de rastro](/pt-br/docs/architecture/differential-lean-checker#general-trace-certificates).

A inicialização retrospectiva possui um critério construtivo: em cada fibra
ocupada de histórico alcançável, o estado consultado tem um único valor
compatível se e somente se a consulta for constante nessa fibra. Nenhum valor é
exigido para um diagnóstico inalcançável. O refinamento transporta toda a família
de estados compatíveis retendo cada testemunha de histórico; ele não seleciona
um representante arbitrário nem redefine o estado para um padrão. Esses
enunciados são provados em `VerumExternalReplay.DiagnosticFactorization` e
reproduzidos nativamente por meio de `verification/certificates/check_diagnostic_fibres.py`.
O critério de unicidade não fornece por si só um algoritmo executável de
reconstrução.

Transportes exatos de um passo também se compõem: se cada imersão comuta com
sua execução parcial via `Option.map`, sua composta também comuta. A
definição é preservada e refletida; a injetividade da composta exige
adicionalmente a injetividade de ambas as imersões. Essas leis condicionais têm
provas diretas em Lean em `VerumExternalReplay.ExactTransports` e reprodução
portátil via `verification/certificates/check_exact_transports.py`. Elas não
verificam uma gramática de aquisição, aprendiz, implementação nem generalização
empírica.

Programas finitos tipados de registradores têm um teorema separado de preservação
estrutural em `VerumExternalReplay.TypedPrograms`. Referências indexadas por
contexto permitem entradas e registradores anteriores, incluindo resultados
intermediários compartilhados; listas heterogêneas de argumentos impõem a
assinatura de cada primitiva. A tradução expande cada primitiva de origem em um
programa-alvo finito, com substituição que evita captura e emenda de
continuações. Dada correspondência exata de primitivas e literais, o teorema
preserva todo o resultado de execução `Option` em cada entrada traduzida,
incluindo falha em uma instrução cujo resultado não é utilizado.

Sortes de origem e de destino podem diferir, e múltiplas sortes de origem podem
mapear para a mesma sorte de destino. A rerrotulação de registradores preserva
posições, e programas expandidos podem usar sortes intermediárias fora da imagem
desse mapeamento. A definição é preservada e refletida; a reflexão de um
resultado específico exige adicionalmente uma tradução de valores injetiva para
essa sorte de resultado. Esses enunciados cobrem operações parciais puras
determinísticas e programas finitos estritos (eager). Eles não estabelecem
efeitos, execução recursiva, custos de recursos nem correspondência entre
compilador e runtime. Reprodução e controles de prova alterada estão
disponíveis em `verification/external/lean/check_typed_programs.py`.

`ProgramTotality` deriva condições exatas de sucesso a partir dessa RI tipada.
Um certificado fornece uma pré-condição de entrada e uma relação de saída; sua
pré-condição mais fraca vale exatamente quando o avaliador existente retorna um
valor que satisfaz essa relação. Provas de domínio de primitivas compõem-se com
contratos de continuação e emenda provada de programas. A mesma condição se
aplica através do rebaixamento de código finito, de modo que chamadas falhas não
utilizadas, operandos não resolvidos e chamados ausentes não podem desaparecer de
um argumento de totalidade. Condições fechadas são decidíveis quando o predicado
de saída é decidível. Essas leis cobrem código finito estrito; conclusão de
recursos nativos, execução recursiva e correspondência Branch/Fold precisam de
provas separadas.

O cálculo portátil nativo verifica a mesma lei geral de preservação de macros,
incluindo seus corolários de definição e reflexão de resultado injetiva.
Referências indexadas por contexto, ambientes heterogêneos, substituição e
emenda de continuações são definições ordinárias verificadas. Ambientes são
produtos dependentes derivados; as provas usam indução estrutural e transporte
de identidade sem assumir extensionalidade de funções. Tanto os algoritmos
nativos quanto o verificador independente de reprodução em Lean validam os
certificados gerados por meio de `verification/certificates/check_typed_programs.py`.
Controles de evidência modificada rejeitam premissas omitidas de correspondência
e injetividade. Controles de execução cobrem sortes de origem mescladas, sortes
intermediárias exclusivas do alvo, instruções falhas não utilizadas e captura de
registradores.

O certificado portátil nativo quantifica sobre portadores de sortes e valores no
universo base; o teorema direto em Lean permite níveis de universo
independentes. Esses são resultados de preservação de modelo. A correspondência
com a elaboração da linguagem-fonte e com o compilador/runtime reais permanece
uma obrigação separada. Um produtor de certificados nomeado não é o elaborador
da linguagem-fonte Verum.

Observadores parciais puros usam um estado inicial, uma operação de atualização e
uma operação separada de leitura. A reprodução concorda com a dobra (fold)
online em todo histórico finito ordenado de eventos. A comutação de estado
inicial, atualização e leitura implica preservação exata de observações e
reflexão de definição; esses transportes se compõem. Produtos exigem ambos os
componentes: seus domínios de atualização e leitura são as interseções dos
respectivos domínios dos componentes. Uma leitura indefinida não bloqueia
silenciosamente atualizações de estado, e um produto pendente não pode retornar a
saída de apenas um componente.

Observadores podem compartilhar execução de atualização quando têm estados
iniciais iguais e atualizações parciais puras determinísticas extensionalmente
iguais sobre o mesmo histórico ordenado. `VerumExternalReplay/SharedUpdates.lean`
prova que cada leitura separada recebe o mesmo estado resultante. Uma
atualização falha retém sua posição da primeira falha, estado precedente, evento
de entrada e erro; anexar eventos não pode apagar nem substituir essa recusa.
Nomes, hashes ou saídas amostradas iguais não estabelecem a premissa, e estado
mutável oculto do hospedeiro a invalida. Essas leis justificam fatorar a
computação do modelo; titularidade nativa, escalonamento e custos de recursos
ainda precisam de evidência independente de correspondência.

`VerumExternalReplay/SealedAppend.lean` vincula evidência verificada de anexo à
origem, às identidades exatas de histórico predecessor e sucessor e ao
comprimento completo do prefixo. Conteúdos iguais sob identidades diferentes não
permitem reutilização. Evidência ausente seleciona a varredura existente;
evidência incompatível recusa a fronteira. A indução sobre fronteiras aceitas
contíguas preserva a origem e os eventos originais. Continuar o avaliador de
atualização existente sobre o sufixo exato preserva seu resultado, incluindo a
primeira recusa. Essas leis exigem históricos imutáveis e igualdade de eventos
legítima e estável; um `Arc` não prova por si só nenhuma das premissas.
Contabilização de trabalho nativo e titularidade retida permanecem verificações
separadas.

`VerumExternalReplay/PersistentEvents.lean` conecta florestas imutáveis de
blocos (chunks) a listas ordenadas de eventos. Cada ramo deve armazenar em cache
sua contagem exata de eventos, e o comprimento externo de um snapshot deve
equivaler à soma sobre suas raízes. Sob esses invariantes, a busca em árvore e
em snapshot concorda com a indexação de lista, incluindo a fronteira final.
Mesclagens ordenadas com transporte (carry) preservam o predecessor seguido
pelo novo sufixo; anexos concluídos preservam índices antigos e expõem índices
do sufixo no deslocamento correto. Continuar o avaliador de atualização
compartilhado preserva, portanto, seu resultado e primeira recusa. Tamanhos
diferentes de blocos e bifurcações retidas não alteram a sequência de eventos.
Vincular identidades de eventos a proprietários reais em tempo de execução,
verificar transições nativas e justificar limites de balanceamento ou de recursos
são obrigações separadas. Essas leis de representação não substituem a
verificação paga de igualdade de prefixo.

`check_persistent_history_export.py` verifica operações nativas congeladas de
anexo contra essa representação, retendo as identidades exatas de snapshot, nó e
proprietário da entrada. Ele verifica recusas de trabalho, ordem de publicação,
indexação e contagens de proprietários retidos; capacidades de armazenamento
relatadas são verificadas apenas como limites inferiores. Campos de ciclo de
vida ausentes ou esquemas desconhecidos recusam a reprodução. O esquema de
bordas mais rico também verifica proprietários de anexo retornados,
envenenamento após um desenrolamento do medidor de trabalho, comportamento de
nova tentativa e limites mistos de iterador direto/reverso. Rótulos não
substituem a identidade do proprietário; o tempo de vida do cursor segue as
operações registradas. Essas exportações finitas usam origens abstratas e não
estabelecem titularidade física em tempo de execução, comportamento arbitrário
de pânico nem correção de todo o motor.

`check_periodic_routing_export.py` verifica uma projeção nativa separada de
roteamento automático: cada ação física recebe no máximo sua única concessão de
arrendamento de aquisição, fronteiras periódicas preservam o proprietário
pendente e uma primeira recusa de retenção permanece aderente. Recibos
liquidados devem conservar suas concessões reais e concordar com os totais do
razão. Execuções nativas independentes cobrem direito zero, um materializador
pausado e recusa de capacidade em múltiplas janelas de retenção. Essas
execuções não possuem incumbentes instalados; elas não estabelecem retenção de
incumbentes nem decisões de dano, titularidade oculta de VM ou um teorema
universal de refinamento.

`VerumExternalReplay/ObservableLasso.lean` cobre uma trajetória autônoma de
estado finito que se fecha ao retornar a um estado anterior. Para estados
`0..n-1` fechando em `r`, a projeção cronológica `i mod p` preserva toda
transição exatamente quando o período positivo `p` divide `n-r`. Corresponder o
rótulo exato de cada estado ao rótulo em `i mod p` preserva então todas as
observações finitas por meio do modelo de execução compartilhado. Um transiente
interno invisível é permitido: estados `0,1,2,1,2,…` com rótulos `0,1,0`
produzem o ciclo observável puro `0,1,0,1,…`.

O menor candidato válido é o menor período positivo de toda a palavra
observável infinita. Reciprocamente, qualquer período observável puro positivo
implica que o comprimento do ciclo bruto é um candidato válido, portanto a
rejeição exaustiva da família limitada de candidatos prova ausência de
periodicidade pura. A prova usa periodicidade sob restos e máximos divisores
comuns; ela não infere um período apenas a partir de uma amostra finita. Um
período observável arbitrário não minimal não precisa dividir o comprimento
concreto do ciclo. O uso nativo exige um portador fechado completo, rótulos
imutáveis exatos e correspondência com a execução real de atualização e leitura.
Vinculação de revisão e titularidade de publicação atual são obrigações
adicionais; esses resultados não estabelecem o período de um ambiente físico
nem a eficiência de aquisição.

A construção de observadores especializa o teorema de programas tipados para
linhas de entrada arbitrárias heterogêneas de eventos e consultas de leitura. A
substituição de registradores representa vinculação explícita de entrada,
incluindo referências repetidas ou reordenadas. Tanto verificadores nativos
quanto reprodução independente em Lean validam os certificados completos de
preservação de observadores e definição de programas tipados por meio de
`verification/certificates/check_partial_observers.py`. Teoremas diretos em Lean
e controles causais de prova são verificados por meio de
`verification/external/lean/check_partial_observers.py`. A preservação de
estados visitados também reutiliza o modelo de execução de refinamento
conservativo.

Cada teorema diz respeito a um histórico ordenado a partir de sua origem
declarada. Históricos independentes não podem ser combinados somando seus
estados finais, e estado suficiente para um observador não precisa dar suporte
a outro observador. Esses resultados assumem a correspondência declarada de
primitivas puras e entradas. Eles não estabelecem um aprendiz, um adaptador
concreto de runtime, proveniência física de eventos nem custos de recursos.
Indefinição semântica e orçamentos esgotados de verificação ou execução são
distintos.

O formato suportado de exportação de observadores pode ser verificado contra
esse modelo com `verification/external/lean/check_observer_export.py`. A
extração preserva árvores finitas de código próprio, chamadas léxicas, aridade
declarada de operandos, cada instrução estrita, saída explícita ou do último
registrador e vinculações ordenadas de entrada. O rebaixamento usa substituição
verificada de registradores e emenda. O modelo semântico concreto representa
aritmética verificada de 64 bits, empacotamento truncado de bytes e recusas
exatas de primitivas. Classificações fornecidas de recusa de primitivas são
verificadas explicitamente; uma recusa de recurso não pode ser substituída por
indefinição semântica.

O modelo operacional retém posições de parada, registradores de prefixo,
contagens de despacho e contabilização estrutural de trabalho. A admissão de
observadores verifica largura de interface e de entrada, compartilha a
permissão de despacho entre leituras e atualizações e cobra a seleção de raiz
separadamente da execução do corpo. O teorema `execute_projection` em
`verification/external/lean/VerumExternalReplay/FiniteExecutionProjection.lean`
prova que toda execução finita que conclui ou é semanticamente recusada tem o
mesmo resultado parcial que o rebaixamento tipado. Uma parada por orçamento não
fornece conclusão sobre a definição da computação pura.

Cada igualdade exportada é verificada pelo núcleo Lean contra um snapshot
privado de modelo. Relatórios retêm as fontes de prova, identificam modelo,
exportação e bytes do verificador e auditam axiomas de teoremas. Uma nova
execução falha substitui um veredicto anterior; apenas um relatório completo
com `status: verified` estabelece aceitação. Observações reais podem,
portanto, ser verificadas quanto a recusas exatas e trabalho acumulado,
incluindo falhas após a conclusão de um corpo. Essa contabilização modela o
medidor limitado exportado e contadores de 64 bits, com vinculações válidas e
estados de orçamento alcançáveis. Ela não estabelece comportamento arbitrário de
medidor, limites físicos de tempo ou memória, titularidade estrangeira,
comportamento de pânico nem proveniência de eventos. Conformidade finita é
distinta de uma prova universal do runtime estrangeiro e da reprodução nativa de
certificados Verum.

O modelo de ciclo de vida em `VerumExternalReplay/ObserverOwnership.lean`
verifica identidade de instância antes da identidade de estado. Uma efetivação
(commit) rejeitada retém sua preparação original e deixa o destino inalterado.
Uma nova alocação de estado invalida preparações anteriores mesmo quando seu
valor está inalterado. Leituras retêm seu corte imutável; uma bifurcação
possui um proprietário de instância independente. Relacionar essas identidades a
alocações vivas e construtores privados é uma obrigação explícita de
implementação estrangeira; o modelo não estabelece segurança de memória afim
nem comportamento de pânico.

`VerumExternalReplay/ObserverInstallation.lean` verifica o caminho semântico de
instalação: um prefixo receptor compatível não contém lacunas e é reproduzido a
partir do estado inicial da definição. Histórico retido conflitante sob a mesma
origem é recusado. Verificações estruturais de recusa preservam a ordenação
nativa: um corte inválido precede comparações de histórico, comparações de
treinamento precedem comparações novas (fresh) e o primeiro conflito precede a
primeira lacuna. Cortes são relativos ao nascimento da linguagem de entrada no
diário; uma posição global de evento não pode substituir esse comprimento
relativo. Admissão, fidelidade de origem e recusas de recursos em tempo de
execução permanecem obrigações separadas.

`VerumExternalReplay/ExactNames.lean` prova que uma tabela somente-anexo de
chaves exatas atribui nomes estáveis e injetivos dentro de um espaço de nomes
compartilhado. Uma chave pode conter tanto a entrada completa quanto uma saída
estruturada arbitrária. Nomes existentes permanecem disponíveis na capacidade
máxima; recusar uma nova chave preserva a tabela. Bifurcações devem
compartilhar o espaço de nomes para que essas garantias se apliquem entre
ramos. Tabelas independentes podem atribuir o mesmo número a chaves diferentes,
portanto rótulos numéricos de época iguais por si sós não estabelecem
titularidade comum. Essas são leis gerais de modelo; observações congeladas de
implementação são verificadas separadamente.

`verification/external/lean/check_lifecycle_export.py` verifica a exportação
separada de ciclo de vida. Ele preserva valores estruturados completos,
identidades de origem tipadas, históricos ordenados e classes de identidade de
alocação retidas. Proprietários repetidos devem reter suas definições e cargas
imutáveis; novas bifurcações e preparações devem ter identidades novas. A
instalação é reproduzida de forma independente a partir do prefixo receptor.
Verificações de nomeação retêm a tabela compartilhada entre observações e
verificam cobranças de comparação e comportamento de recusa.

Uma invocação retomável pode relatar `Suspended` com sua fase de observador,
motivo de recusa de trabalho ou despacho, contagem cumulativa de despachos e
presença explícita de erro de medidor. O verificador de ciclo de vida preserva
isso como uma recusa de recurso sem construir um relatório de execução. Ele
verifica monotonicidade observável de orçamento e limita o delta de despacho da
concessão atual pela contagem cumulativa de invocações. Esses metadados não
carregam os quadros retidos, operandos nem titularidade necessários para
retomar. A correção da continuação exige evidência separada de transição de
estado; a reprodução legada de execução concluída não a estabelece.

`verification/external/lean/check_transfer_export.py` verifica código
transferido contra o cartão portátil original e sua tripla correlacionada
declarada inicializador/atualização/leitura. O pontuador exato preserva o
alfabeto congelado completo para cada contexto, incluindo desfechos não
observados, e agrupa filhos por valores completos de leitura dentro de cada
contexto. Ele verifica KT filho contra KT pai e contra a máxima verossimilhança
empírica do pai, usando aritmética exata e limiares estritos de seleção e
risco. A confirmação compara a pontuação conjunta com o treinamento e aplica os
limiares da família original; ela não exige que a pontuação apenas-nova passe
de forma independente. Um receptor instalado deve ter comprado treinamento e
confirmado validação conjunta; recomputar corretamente uma decisão negativa não
estabelece admissão.

Instalação e estado atual são fronteiras de reprodução separadas. O verificador
dobra o prefixo original de instalação e o histórico atual completo contra seus
respectivos cortes retidos, verifica prefixos imutáveis e evidência posterior e
rejeita um snapshot pareado com o histórico errado. A publicação bifurca o
observador instalado, portanto o proprietário publicado difere do proprietário
retido da instalação. Sem observações de transição, essas verificações
estabelecem apenas valores de extremidade e separação de identidade. Quando o
rastro nativo original é fornecido, o verificador acompanha efetivações de
alcance (catch-up), a bifurcação de publicação e leituras em sua ordem real.
Toda efetivação bem-sucedida deve consumir o próximo evento retido do histórico.
Seus cortes antes/depois, valores completos e relatório de execução do corpo
exposto devem concordar com o modelo independente; transições ausentes,
identidades reutilizadas e relatórios alterados são rejeitados.

Relatórios de corpo são reproduzidos com trabalho suficiente do modelo. Eles não
reconstroem o orçamento nativo de trabalho nem certificam custos de alocação. O
adaptador também não estabelece proveniência física de eventos, transições
recusadas ou não observadas, validade arbitrária de tempo de parada nem limites
de ingresso de letra completa.

`VerumExternalReplay/RetainedExecution.lean` dá à VM retida quadros
explícitos, escopos léxicos, registradores, prefixos resolvidos de argumentos e
fases de instrução. Uma única visão imutável de origem fornece o despacho, os
operandos e a saída selecionada de cada escopo. O adaptador de código finito
próprio preserva essas observações; resolver uma instrução não copia sua lista
de instruções envolvente. Execução atômica, em fases e sem medidor compartilham
as mesmas transições e interface de origem. `RetainedExecutionTrace.lean` prova
que serviços concluídos a partir do mesmo estado e semântica fixa têm estados
finais idênticos e resultados ordenados de retorno de chamada (callback),
independentemente do fatiamento. Ele também prova permissões originais
imutáveis, uso monótono e contabilização exata entre concessões. Tentativas
recusadas permanecem no histórico de serviço; concessões atômicas subdimensionadas
descartadas não se somam para formar uma instrução admitida. Essas são leis de
modelo; sua aplicação a uma implementação exige observações originais de
transição e um adaptador semântico explícito.

`VerumExternalReplay/WorkDrain.lean` fornece um contrato de terminação e
composição para um serviço que drena uma concessão de trabalho existente. Todo
callback em continuação deve reduzir o trabalho restante ou diminuir um posto
de fase retido com trabalho inalterado. Passos pagos podem redefinir o posto;
passagens não pagas não podem formar um ciclo. Um callback pode, em vez disso,
ceder explicitamente, preservando seu estado e devolvendo o controle sem
reivindicar conclusão. Concessões zero nunca invocam o callback, e cedências,
resultados concluídos e recusas retêm seu estado exato, trabalho restante e
efeitos ordenados.

`GuardedDrain.lean` constrói esse contrato de progresso a partir de uma guarda
de tempo de execução. Um callback pendente que aumenta trabalho é recusado; um
que não gasta trabalho e não diminui seu posto cede. A guarda retém todo o
estado, trabalho e efeitos do callback, e preserva resultados já retornados de
pronto/recusado. Ela não oculta um medidor inválido recortando seu valor.
Contabilização limitada de trabalho, portanto, ainda exige um medidor monótono.
Uma codificação provada de posto finito preserva a comparação lexicográfica de
um ordinal limitado invertido, nível de ciclo de vida e fase local, sem
adicionar aritmética à implementação nativa. Inverter um ordinal ilimitado não
forneceria o mesmo argumento de terminação.

O acionador usa o callback fornecido diretamente, sem um limite arbitrário de
iterações ou uma cobrança extra para o laço externo. As provas compõem
invariantes de callback, contabilização e correspondência de transição, e
rejeitam uma execução truncada que ainda possui trabalho e progresso pendente.
Aplicar esse contrato a um serviço nativo exige evidência para seu posto de
progresso e cada callback real, incluindo recusas de recursos. Contadores
finais iguais ou uma reprodução de um laço interno de pontuação por si sós não
estabelecem essa correspondência. O contrato também não prova um limite de
tempo de relógio de parede nem terminação dentro de callbacks estrangeiros.

`check_guarded_driver_export.py` verifica observações congeladas de acionador
nativo contra `GuardedDrainTrace.lean`: cada concessão de trabalho, par
trabalho/posto de callback e cedência explícita ou exaustão deve seguir a
guarda e preservar continuidade dentro de sua concessão. Uma concessão zero não
pode conter um callback. Essas verificações usam os intervalos finitos de
ordinal, nível e fase da representação nativa exportada. Proveniência de fonte e
binário deve ser estabelecida separadamente. Retornos externos prontos e
recusados seguem o ramo de origem inspecionado; o pacote não observa esses
valores de retorno externos separadamente. Projeções de posto também omitem
cargas de transação retidas, portanto essa reprodução não estabelece
titularidade completa de receptor ou VM.

`check_service_export.py` verifica operações reais dentro de um serviço retido:
conclusão de validação, o portão pago de publicação, preparação de receptor e
instalação. Cada operação exportada deve unir-se à projeção completa de
snapshot de seu antecessor. O verificador de acionador existente verifica
consumo de trabalho, progresso de fase e parada; resultados externos observados
separadamente devem concordar com a operação final. Concessões zero não contêm
operações, e tanto erros de publicação quanto receptores bloqueados retêm seus
fatos reais de trabalho e titularidade.

O adaptador verifica identidades de tentativa, definição, publicação,
admissão de assinatura e piso instalado dentro de cada rastro. Linhagem física e
ordinal permanecem fixos durante o serviço; a instalação avança a época de
saída enquanto retém a vinculação de origem original. Identidades de Arc são
rótulos opacos locais ao processo, portanto execuções independentes são
comparadas por uma renomeação bijetiva dentro de cada rastro. O desfecho de
publicação suportado retém uma assinatura aguardando sua origem. Os snapshots
omitem cargas de VM, estado de alocação e outras entradas de fila; essas
verificações estabelecem a correspondência exportada de controle e
titularidade, não refinamento completo de VM, correção FIFO ou terminação
dentro de um callback.

`check_preaction_export.py` verifica a fronteira de registro exposta. Um
preditor retido deve concordar com suas alocações de consulta/evento, e a guarda
nativa de snapshot atual deve concordar com as identidades de revisão e de
pontuação aprendida do preditor. Proprietários bifurcados permanecem distintos
mesmo quando seus valores coincidem. `RetainedOwnership.lean` verifica cada
registro contra sua vinculação anterior: as alocações retidas de amostra,
consulta, evento e preditor não podem mudar sob a mesma chave de
proprietário/invocação. Uma remoção ou substituição observada aposenta essa
vinculação, que não pode reaparecer depois. Essas propriedades se compõem ao
longo de toda a sequência aceita de pontos de verificação, incluindo observações
de proprietários não relacionados. Avaliações registradas e tardias são
comparadas com registros observados anteriormente e identidades de invocação
concluídas. Pontos de verificação de invocação fornecidos devem seguir o modelo
de fases: cancelamento e entrega desconhecida não podem se tornar conclusão. O
modelo fornece um caminho possível de transição entre pontos de verificação;
fases intermediárias omitidas não são tratadas como observações.

O adaptador também verifica que recusas expostas de invocação e alvo preservam
o runtime, o registro e a fronteira do receptor. O predicado nativo de
correspondência de captura permanece uma observação: este pacote não expõe
separadamente sua igualdade de slot e entradas de presença. O construtor privado
do registro vincula o preditor ao seu snapshot; verificar os campos expostos
não prova esse construtor nem o alocador. Cargas de transação pendentes,
escalonamento de lista, execução de VM e aritmética de pontuação exigem sua
própria evidência. Um rótulo de fase por si só não pode estabelecer titularidade
através de predição, observação e aprendizado.

`verification/external/lean/check_retained_execution_export.py` reproduz
observações congeladas de máquina nativa contra `RetainedNative.lean`. Ele
verifica quadros vinculados à origem, operandos resolvidos, ordem de callbacks,
guardas ativas, ordem de admissão, cobranças parciais de trabalho e relatórios
consumidores. Chamadas primitivas interrompidas retêm seu veneno e trabalho
cobrado; nenhum valor de retorno é inventado para um desenrolamento. Execuções
inteiras e fatiadas devem compartilhar sua origem real, semântica e autoridade
de entrada antes que seus estados finais e fluxos de callback sejam comparados.

`verification/external/lean/check_retained_invocation_export.py` estende essa
fronteira para a chamada envolvente. Ele verifica corte retido e titularidade
de entrada, prefixos pagos de vinculação, a permissão original imutável,
cobranças de despacho por serviço, preservação de um corpo concluído diante de
trabalho de saída negado e a leitura selecionada ou atualização preparada.
Valores de vinculação e saída são reproduzidos de forma independente em Lean;
classes de identidade de alocação e snapshots intermediários de invólucros são
verificados pelo protocolo de extração. Nenhum dos dois verificadores autentica
o exportador ou prova pureza arbitrária de callback, sucesso de alocação,
comportamento não observado de instalação e efetivação ou correção nativa
universal.

`VerumExternalReplay/AffineService.lean` separa titularidade retida, um
resultado consumido e envenenamento. Suas leis gerais provam que novas
tentativas consumidas preservam o resultado anterior e não podem alterar a
carga nem emitir efeitos; o envenenamento tem precedência sobre o consumo. A
classificação de erros é independente da titularidade: uma falha terminal de
recurso consome a chamada, enquanto a suspensão em um limite original imutável
retém o estado sem prometer progresso adicional.

O adaptador de invocação preserva o defeito de estado terminal do esquema
original e dá suporte explícito ao esquema corrigido. Novas tentativas
terminais corrigidas retêm `AlreadyReturned`, `Undefined` ou `Resource` conforme
apropriado, sem trabalho repetido, callbacks ou publicação. A reprodução vincula
retornos normais e guardas de entrada ao modelo de ciclo de vida afim. As
observações preservadas exercitam novas tentativas através da chamada
envolvente; elas não exercitam a guarda consumida da invocação direta nem toda
projeção de classificação e retomabilidade. Esses ramos precisam de suas próprias
observações nativas. Passar nessas reproduções finitas também não anula falhas
na execução mais ampla de integração do produtor.

`VerumExternalReplay/RetainedNames.lean` modela uma comparação ou inserção
admitida em uma varredura retomável de nomes exatos. Seu invariante de prefixo
verificado sobrevive a anexos em tabela compartilhada. Trabalho negado preserva
o cursor; nomeação bem-sucedida projeta para o internador exato e preserva
injetividade entre ramos. Isso exige a mesma chave completa e proprietário de
espaço de nomes, atualizações serializadas somente-anexo, comparação exata e
alocação bem-sucedida. Não estabelece correspondência com continuações nativas
sem suas observações de estado.

`verification/external/lean/check_retained_names_export.py` verifica uma
exportação separada de cursores nativos de nomeação após avaliação de corpo.
Concessões de zero e uma unidade são verificadas contra a transição de
varredura retida. A exportação carrega as identidades reais de cursor e
proprietário de entrada, consulta completa e valor selecionado, corte nativo e
espaço de nomes de propriedade do cursor. Anexos cronológicos de irmãos e
concessões de capacidade são verificados contra a mesma tabela. Snapshots
ausentes, chaves substituídas e progresso não observado são rejeitados. Essa
fronteira cobre nomeação; não verifica a avaliação de VM precedente nem
autentica identidades de ponteiros exportados. A CI reproduz as observações
nativas congeladas originais do cursor e rejeita alterações em titularidade de
entrada, posições de varredura, resultados de irmãos, tabelas compartilhadas e
limites de capacidade. A consulta retida também deve compartilhar seu
proprietário real de entrada nativo e conteúdo completo com a chamada que
produziu o valor selecionado.

O adaptador semântico de observador adquirido modela operações verificadas de
64 bits, rastros de eventos do mais antigo para o mais novo, consultas e
desfechos estruturados. A capacidade de rastro de primitiva é uma recusa de
recurso; dados ausentes são indefinição semântica. Controles sintéticos
positivos e de exportação corrompida validam o próprio verificador. A aceitação
de uma implementação exige que sua exportação congelada real e identidades
registradas de produtor passem na reprodução; esses controles por si sós não
são evidência em tempo de execução. A fronteira exclui falha de alocador,
medidores arbitrários, alvos de 32 bits, correção de aprendizado e inscrição
padrão.

Versões de adaptador são explícitas. `AcquiredV1` retém o formato legado de
eventos; `AcquiredV2` exige um campo opcional `pose` em todo evento e dá
suporte a `Unit`, `Zero`, `EmptyTrace`, `Identity`, `EventPose` e `QueryPose`.
Uma pose histórica ausente produz uma recusa por dados ausentes, enquanto um
zero presente é um valor. Versões, primitivas, campos desconhecidos e
combinações de versão sem suporte são rejeitados; novos campos nunca são
inferidos a partir do estado vivo atual.

`VerumExternalReplay/SensoryPort.lean` especifica snapshots sensoriais imutáveis
como bytes exatos de esquema e corpo capturados com a observação. A presença da
porta faz parte da identidade de interface; o conteúdo da carga permanece dado
ordinário. Uma carga vazia presente difere de uma porta ausente. Leituras de
evento e de consulta expõem os mesmos bytes capturados, e uma flag de interface
forjada não pode fabricar dados ausentes. O modelo dá suporte a comprimento em
bytes e acesso indexado sem interpretar o esquema nem recuperar conteúdo a
partir de uma chave compacta.

As provas preservam valores capturados sob futuros anexos de histórico e
estabelecem concordância entre atualizações online e reprodução sobre eventos
completos. A instalação rejeita carga ou presença alterada mesmo quando campos
escalares mais antigos coincidem. `verification/external/lean/check_sensory_export.py`
reproduz exportações nativas congeladas de ciclo de vida sensorial com uma
definição explícita `AcquiredV3`. O formato usa `sensory: true` para uma porta de
origem presente e um objeto esquema/corpo para uma carga capturada; portas e
cargas ausentes omitem o campo. `false` explícito, `null`, valores não-byte e
campos desconhecidos são rejeitados. O adaptador preserva metadados de interface
forjados para que o modelo precise reproduzir a recusa relatada de dados
ausentes. Adaptadores legados retêm seu vocabulário fechado.

Exportações conjuntas selecionam o mesmo adaptador explícito para
inicialização, gramáticas estruturais, programas materializados, estados retidos
e reprodução de histórico. `AcquiredV3` também dá suporte a portas ordinárias sem
dados sensoriais e à primitiva verificada `Succ`; declarar `AcquiredV2` não
autoriza essa primitiva. Nomeação estrutural e indexada pode carregar
`declared_triples: null`, mas uma declaração não nula de família correlacionada
exige seu próprio adaptador. Campos desconhecidos permanecem erros.

A seção de reprodução física carrega uma definição e se vincula à primeira
instalação bem-sucedida. A verificação checa o prefixo completo do histórico
instalado, a dobra do sufixo a partir do estado instalado, a dobra completa a
partir do inicializador e a igualdade dos estados semânticos vivo relatado e
reproduzido. Recusas de histórico alterado retêm a solicitação completa de
instalação. Onde a exportação omite cortes de instância antes/depois, ela não
fornece evidência de preservação de quadro vivo. Valores de reprodução física
não possuem identificadores de proprietário separados; cargas iguais não
estabelecem identidade nominal. A titularidade é verificada por meio das
operações de ciclo de vida que realmente fornecem esses identificadores. Essas
verificações finitas e leis universais de modelo não estabelecem temporização de
captura nativa de dispositivo, titularidade de alocador nem correspondência para
execuções nativas arbitrárias.

`VerumExternalReplay/SignatureCatalogues.lean` separa publicação imutável de
assinatura da seleção específica do consumidor de chamadas iniciais, de
atualização e de leitura. Identidade de origem e semântica de execução devem
concordar antes que qualquer fase seja incluída. Uma incompatibilidade de porta
pode excluir atualização ou leitura enquanto retém o inicializador. Leis
universais de projeção preservam a ordem e as identidades exatas de assinatura e
corpo; números de versão iguais ou programas impressos iguais não podem
substituir proprietários nominais.

`verification/external/lean/check_signature_catalogue_export.py` reproduz de
forma independente as transições exportadas de catálogo. Ele verifica travessia
de pai, índices de fase, identidade de corpo, aridade, trabalho pago, recusa de
capacidade e entrega ao construtor. Uma continuação deve começar em um estado
retido observado sob a mesma origem, semântica e portas; a capacidade pode
aumentar em nova tentativa. A entrega bem-sucedida exige um catálogo completo e
não tomado e altera apenas seu estado de tomado. Falhas de alocação não são
modeladas como recusas de capacidade.

O relatório de reprodução separa eventos verificados de catálogo de eventos não
verificados de publicação, vinculação, enfileiramento, congelamento e execução.
Sua evidência finita não estabelece execução arbitrária de VM nem admissão
empírica. A exportação retém proprietários de assinatura e corpo, mas não
identifica cada instância mutável de biblioteca após a conclusão da travessia.
Consequentemente, valores correspondentes de estado retido não podem autenticar
titularidade entre instâncias distintas com conteúdos idênticos.

`VerumExternalReplay/SourceCalibration.lean` modela calibração de propriedade da
origem, verificações limitadas de pré-voo e titularidade de token preparado. Sua
relação de representação compara pertinência de suporte enquanto preserva
metadados exatos de origem, revisão e proprietário; mapas nativos ordenados não
precisam equivaler a listas ordenadas por inserção.

`verification/external/lean/check_source_calibration_export.py` verifica
transições congeladas de perfil, recusas tipadas de pré-voo, snapshots
imutáveis de declaração e gaguejo (stuttering) de serviço. Sua exportação
versionada de calibração adiciona ordinais prospectivos de reserva e identidades
de linha de abertura. O modelo de reserva existente verifica que a declaração
gasta o próximo ordinal antes da entrada, que tentativas retidas o preservam e
que observações físicas não alocam nem reembolsam um olhar (look). Linhas de
abertura devem seguir a fronteira congelada de calibração na ordem da origem. O
esquema legado permanece estrito e não fornece tal evidência. Essas são projeções
dos proprietários visíveis da descoberta; elas não estabelecem um inventário
global de risco, identidade real de alocação nem fidelidade de carga de linha.
Estados iniciais são fronteiras fornecidas. O relatório identifica projeções
ausentes de camada de corte, tokens preparados e espinhas de materializador
separadamente: concordância de perfil por si só não pode estabelecer
titularidade nem causalidade dessas operações. A contabilização lógica de
trabalho não prova travessia exata de snapshot. Essas verificações estabelecem
correspondência finita para a projeção declarada, sem provar a agenda completa
de observadores nem validade estatística.

`VerumExternalReplay/ActionCapture.lean` separa a observação de desfecho de uma
ação de uma observação posterior de nascimento retomado. Cada uma tem presença
opcional independente; dados terminais ausentes não podem ser reconstruídos a
partir do estado atual ou retomado. Uma ação falha pode fornecer um desfecho
apenas quando seu terminal pertence à mesma operação de ação e possui escopo de
ação. A falha original, incluindo seu detalhe diagnóstico, permanece uma falha.
Dados retomados exigem um resultado terminal bem-sucedido com retomada; eles não
transformam um reinício falho em sucesso.

O alvo semântico completo retém o tipo de desfecho observado e bytes exatos de
esquema/corpo. O status de retomada é separado. O sucessor em continuação é o
desfecho para um passo ordinário ou recusa, o nascimento distinto para um
reinício bem-sucedido e ausente após falha ou um terminal parado. Uma guarda de
sucessor compara exatamente duas observações presentes. Passar com dados
ausentes não estabelece igualdade e não fornece bytes ausentes.

O modelo retém o corte de despacho e a observação pré-ação separadamente da
conclusão. Ele rejeita anexo para uma ação diferente e deriva a consulta apenas
da solicitação retida. Iniciar uma invocação limpa seu slot de captura anterior,
inclusive quando o valor da ação se repete. A solicitação retida conserva o
valor completo da ação; uma consulta sensorial usa um codificador de bytes
explicitamente fornecido. Isso não estabelece serialização injetiva de tipos de
ação arbitrários.

`VerumExternalReplay/ActionTargetWire.lean` codifica o tipo de desfecho e ambos
os campos sensoriais delimitados por comprimento. Seu decodificador é uma inversa
à esquerda para campos cujos comprimentos cabem em inteiros sem sinal de 64
bits, provando que codificações iguais implicam alvos semânticos iguais. Toda
materialização bem-sucedida decodifica para o alvo original e cabe na capacidade
total explícita em bytes. O alfabeto completo de bytes é suportado; campos
vazios permanecem distintos de observações ausentes. O sucesso da alocação
nativa é uma obrigação separada.

`verification/external/lean/check_action_capture_export.py` reproduz observações
estruturadas congeladas de construtor e execução. Ele verifica aceitação do
construtor ou a recusa exata, cada campo de captura retornado, bytes-alvo ou
recusa de dados ausentes, a ação despachada com valor em bytes, a consulta
sensorial pré-ação retida e os bytes reais de entrada. Estágio de falha, contexto
e causa são preservados como dados. O carregador JSON compartilhado rejeita
chaves duplicadas e constantes numéricas não-JSON como `NaN` e `Infinity`,
inclusive em metadados fora de uma projeção de modelo. O decodificador rejeita
campos desconhecidos, resultados ambíguos e observações de capacidade de
alocador para as quais essa exportação não fornece evidência.

Essas observações finitas não estabelecem temporização de captura nativa,
igualdade legítima para tipos de ação arbitrários, limpeza real de slot,
chamadas de guarda de sucessor nem fidelidade física de adaptador. As leis gerais
de modelo correspondentes permanecem condicionais a essas obrigações de
implementação. Nem o formato em fio nem a reprodução estabelecem uma regra de
decisão sobre previsões nem normalização sobre um subconjunto lembrado de
desfechos possíveis.

`verification/external/lean/check_joint_export.py` aceita uma exportação
conjunta separada de produtor. Ele recomputa o inicializador original e o
relatório de execução, estado de prefixo receptor, transição de bifurcação e
reprodução completa. Ele verifica o recibo nominal de definição retido,
consistência original de família/índice/olhar e aritmética exata de cobrança
Uniform ou Kraft, preservando a autoridade declarada do candidato. Inteiros
nativos grandes retêm sua representação decimal canônica; nunca são arredondados
para ponto flutuante ou posto de tamanho de máquina. Palavras de código
estrutural e metadados de perfil de admissão são retidos explicitamente. O
esquema conjunto original preserva essas palavras sem afirmar uma
correspondência de programa. O esquema de testemunha estrutural inclui os
catálogos imutáveis reais, endereços próprios, endereços nativos decodificados e
ambos os programas materializados. `VerumExternalReplay/StructuralNames.lean`
recomputa de forma independente decodificação, codificação e materialização de
comprimento gama e largura fixa. A reprodução verifica catálogos completos,
escopos de operandos, raízes selecionadas e bibliotecas capturadas, então
vincula os resultados aos programas adquiridos inicializador, atualização e
leitura. Nomes que passam na decodificação no mesmo catálogo imutável possuem
endereços estruturais únicos. Essas verificações não provam correspondência de
índice de enumeração, cardinalidade de gramática, somabilidade de Kraft, custos
exatos de medidor de auditoria, admissão estatística nem avaliação de taxa em
ponto flutuante. Uma nova declaração confiável é uma nova premissa de produtor,
não prova de independência em relação a evidência anterior. A CI também reproduz
uma exportação nativa congelada da aquisição automática ordinária, verificando
seu inicializador original, recibo de autoridade retido, histórico receptor e
concordância de bifurcação/vivo/reprodução completa. Históricos longos compõem
igualdades de transição verificadas pelo núcleo sem ampliar limites de prova.
Essa evidência cobre o produtor identificado e observações exportadas; controles
sintéticos por si sós não estabelecem correspondência nativa, e o comportamento
conjunto de leitura não é exportado aqui.

`CompositionalFamily` prova uma contagem exata para um espaço finito livre de
duplicatas de alternativas de instrução, escolhas de operandos, nomes de
programas-filhos e registradores de saída. Uma ramificação (branch) inclui ambas
as famílias filhas; uma dobra (fold) inclui sua família de corpo completa.
Contagens usam produtos e somas sem enumerar cada nome. Dependências devem
preceder sua declaração-pai, e proprietários repetidos, filhos ausentes e
larguras de corpo incompatíveis são recusados. A condição de ramificação
adicionada deve caber na largura nativa de índice de entrada, mesmo quando uma
família filha está vazia. Antes de projetar aridades, um construtor verificado
genérico verifica identidades únicas de primitivas, valores literais únicos e um
conjunto não vazio de alternativas de instrução. Sua especificação prova tanto
condições de aceitação quanto de rejeição. Primitivas distintas podem
compartilhar uma aridade; chamadas capturadas permanecem alternativas distintas
mesmo quando seus corpos são iguais, correspondendo ao contrato nativo de
declaração. `check_compositional_census.py` verifica esse censo de declaração e
o denominador de olhar pago Uniform contra uma exportação nativa congelada de
aquisição. Seu codec de origem preserva as identidades de primitivas do produtor
e valores completos Bit/Sequence e valida a estrutura de programas capturados.
Outros vocabulários de primitivas e valores exigem seu próprio codec vinculado à
origem. Essas verificações não estabelecem que programas capturados executam
com sucesso, nem o mapeamento de índices nativos de enumeração para palavras de
código, correção de codec de palavra, execução de VM Branch/Fold, limites de
recursos ou qualidade de aquisição. Estes exigem evidência separada de
correspondência.

`DeclarationCoverage` prova cobertura de árvores finitas de programas léxicos
sobre um alfabeto fixo e validado de primitivas e literais. Ele computa limites
separados para instruções por corpo, profundidade de aninhamento e largura de
entrada de filho. Toda árvore bem formada pertence à família de declarações em
camadas sob quaisquer limites que atendam a esses requisitos. Ambos os corpos de
ramificação são selecionados independentemente de seu catálogo de filhos
compartilhado; dobras exigem portas de acumulador e elemento. A verificação de
pertinência preserva escopos de operandos, corpos não vazios, saídas
selecionadas e larguras exatas de filhos, e seu teorema de correção descarta
árvores malformadas. Esse teorema diz respeito ao esquema matemático de
declaração. Verificações nativas de estouro de construtor, limites de retenção
e alocação, renomeação e materialização de índice de biblioteca, transições de
cursor e progresso do escalonador exigem provas de correspondência separadas.
Aumentar limites matemáticos não prova que uma máquina finita pode construir ou
pesquisar a declaração resultante.

As amostras (fixtures) nativas retidas de ciclo de vida exercitam recusas de
efetivação estrangeira e obsoleta, efetivação bem-sucedida, leituras retidas e
atuais, instalação e reprodução de receptor, falhas de instalação estrutural e
nomeação exata entre bifurcações. Elas também verificam a exaustão canônica de
orçamento e a capacidade de rastro adquirido através da fronteira real de
recusa em tempo de execução. A CI reproduz essas observações contra o modelo e
rejeita mutações que restaurem classificações de recusa incorretas. Essa
aceitação pertence ao produtor congelado identificado; alterações posteriores
no código-fonte exigem nova evidência, e falhas de regressão nativas não
relacionadas permanecem separadas.

`verification/external/lean/check_physical_read_export.py` reproduz leituras
e efetivações nativas retidas em fronteiras físicas medidas. Ele verifica o
proprietário cronológico e o corte, resultados completos de consulta/atualização
e relatórios de execução, portas de eventos anteriores, transições de espaço de
nomes e comportamento da tabela terminal. Consultas hipotéticas são verificadas
como consultas; a correspondência física exige adicionalmente uma leitura cujas
portas completas e nome correspondam ao estado medido anterior ou sucessor. A
chave bruta `Next` do corpus e o nome adquirido da tabela de transição são
verificados separadamente. Um desfecho `End` não deve ter sucessor na tabela,
mesmo que o runtime já tenha retomado outro episódio.

A CI retém as observações congeladas completas de sucessor e terminal em
amostras comprimidas sem perdas. Sua proveniência registra a exportação
original, o JSON compacto, o binário do produtor e os hashes de origem. Fatos
de rastros longos são provados a partir das listas completas de eventos,
compilados uma vez em um snapshot privado de modelo e importados por lotes
limitados de afirmações; todo teorema gerado recebe a mesma auditoria de
axiomas.

O esquema `synarc-physical-observer-read-v2` exige metadados explícitos de
prefixo inferior. O verificador atual aceita um primeiro piso observado sem
pisos inferiores nem dicionário de níveis, verifica que o piso existe e usa a
época base de entrada, e prova que cada entrada de consulta e atualização é
igual à sua observação bruta. Prefixos não vazios exigem evidência adicional de
projeção e são rejeitados. O esquema legado não aceita esses novos campos nem
infere seus valores. Qualquer correção de esquema aplicada a uma exportação
congelada registra tanto os hashes originais quanto os derivados e preserva cada
observação.

A busca de desfecho do produtor congelado identificado corresponde à identidade
completa de amostra, época, tempo e evento, e rejeita múltiplos registros
correspondentes. Trata-se de uma auditoria do código-fonte fixado do produtor,
separada da reprodução no núcleo de suas observações exportadas. A reprodução
finita não estabelece admissão original de orçamento de trabalho, fidelidade
geral de projeção de prefixo inferior, fidelidade arbitrária de mundo nem
aposentadoria. Alterações posteriores de produtor exigem uma nova reprodução
congelada; passar nessas observações não implica que regressões nativas não
relacionadas passem.

`VerumExternalReplay/ObserverRetirement.lean` especifica a aposentadoria
condicional de um observador parcial adquirido. Somente um recibo de indefinição
semântica pertencente à instância e ao corte atuais pode remover o observador
com falha e seu sufixo dependente. O vocabulário e a época anteriores são
restaurados enquanto o prefixo sobrevivente retém seus estados atuais de
observador. O armazenamento de recibos é limitado, e novas tentativas consomem
uma permissão compartilhada e estritamente decrescente de trabalho.

A aposentadoria preserva o registro físico completo fornecido a ela. Antes de
uma ação, isso dá suporte a tentar novamente a seleção e a preparação quando a
linguagem anterior ainda as admite dentro do orçamento restante. Após uma ação,
o registro fornecido deve já conter a ação efetivada e o desfecho. A
continuação cria uma aresta apenas quando o corte original projeta exatamente na
época restaurada e o próximo valor é definido pelos observadores efetivados
sobreviventes. Exaustão de recursos e recusa de fonte estrangeira não
constituem contraexemplos semânticos. Essas são leis condicionais de modelo:
recibos fiéis, transições nativas atômicas, registros físicos e contabilização
real de trabalho exigem evidência congelada de implementação. Controles de
modelo por si sós não estabelecem essa correspondência.

`check_retirement_export.py` verifica o contrato de fronteira
`synarc-observer-retirement-v1`. Seu produtor deve capturar de forma
independente um snapshot na entrada da tentativa viva, no ponto imediatamente
anterior à primeira mutação de representação e na saída. O snapshot de
pré-efetivação inclui, portanto, quaisquer atualizações precedentes a
observadores inferiores sobreviventes. Tanto recibos bem-sucedidos quanto
recusas de recursos são comparados com essas observações; um recibo não pode
fornecer sua própria evidência de antes/depois. O verificador reproduz o
resultado tipado `Undefined`, compara identidades reais de instância/estado e
portas físicas, preserva o prefixo atual e o desfecho efetivado e verifica o
diário completo somente-anexo com cobranças ponderadas de slots. O trabalho
consumido antes de uma recusa posterior permanece consumido. O modelo usa o
comprimento do diário como sua revisão lógica; comparações separadas verificam a
identidade de corte nativo. A cobertura nativa é relatada separadamente para
BeforeAct, AfterAct e prefixos sobreviventes não vazios. A CI retém uma
exportação nativa congelada cobrindo ambas as fronteiras de ação, recusas de
recursos e um observador inferior sobrevivente avançado. Seus bytes originais
são reproduzidos contra o modelo, incluindo cortes independentes de
pré-efetivação. Mutações sintéticas verificam o comportamento de rejeição. Essa
evidência finita não estabelece correção para execuções arbitrárias nem
substitui a revisão dos ganchos de snapshot do produtor.

`VerumExternalReplay/CommonDescriptionCost.lean` prova a lei exata de
ranqueamento para um corpus fixo e interpretação de codificação: minimizar o
custo completo de descrição equivale a maximizar o ganho comum de codificação
menos a taxa do próprio nome do candidato. Custos de contexto não selecionados
se cancelam apenas quando inalterados; taxas de domínio e de nome permanecem
pagáveis. A prova usa um grupo aditivo ordenado exato, não reassociação em
ponto flutuante. Avaliação correta de logaritmo, identidades compartilhadas de
corpus e alfabeto, evidência de admissão e correspondência nativa de pontuação
permanecem obrigações separadas.

`VerumExternalReplay/EnumerableMass.lean` especifica alocação exata para uma
família enumerável sem exigir sua cardinalidade total. Um razão de massa
restante limita toda soma parcial finita; pesos de olhares pagos de forma
independente são `1 / ((j + 1) * (j + 2))`. Combinar massa de programa e de
olhar preserva esse limite. Para um nome de prefixo de comprimento `L`, a massa
alocada é exatamente `1 / (2^L * (j + 1) * (j + 2))`. Palavras inválidas ou não
utilizadas não redistribuem sua massa, e medições repetidas exigem nomes
distintos de olhares pagos.

O modelo aritmético em `VerumExternalReplay/ExactMass.lean` usa denominadores
inteiros positivos e multiplicação cruzada exata. A composição de codecs preserva
tanto valores decodificados quanto sufixos não lidos. Uma testemunha separada de
enumeração fornece um índice estável para cada código, decodificação exata e
trabalho cumulativo finito para alcançá-lo à medida que o orçamento cresce.
Massa positiva por si só não prova escalonamento justo. A lei de decodificador
em nível de interface é uma premissa. Certificados nativos concretos de prova
em [`check_prefix_codes.py`](https://github.com/verum-lang/verum/blob/main/verification/certificates/check_prefix_codes.py)
derivam decodificação preservadora de sufixo e propriedade livre de prefixos
para árvores binárias de análise com rejeição explícita, incluindo campos de
largura fixa, lacunas ordinais rejeitadas, cortes gama e árvores de continuação
dependentes de valor. Eles derivam subprobabilidade de Kraft, massa gama não
gasta exata, preços de palavras concatenadas e a soma finita e cauda do olhar
pago. Os mesmos termos de prova são verificados independentemente em Lean, com
listas vazias de axiomas. Esses são certificados portáteis, não táticas
adicionais de prova na fonte Verum nem uma tradução geral de Rust.

Para um cabeçalho gama/opcode emitido e resto arbitrário, os certificados provam
o comprimento exato `1 + opcodeWidth + 2*high + restLength`. Seu mínimo
obrigatório produz um limite otimista de preço diádico. A palavra completa
emitida ainda determina a cobrança do candidato; o limite do cabeçalho não pode
substituir essa cobrança.

[`check_prefix_export.py`](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_prefix_export.py)
reproduz catálogos nativos congelados completos, palavras de código e corpos
materializados contra um analisador estrutural independente. Ele verifica ordem
léxica de filhos Branch/Fold, campos recursivos de ancestral/membro/aridade,
sufixos não lidos arbitrários e preços exatos. Relatórios distinguem controles
reais selecionados de entradas de catálogo não utilizadas, e recibos conjuntos
de candidatos de componentes enumerados isoladamente. Alterar um proprietário,
ordem de filhos, corpo, palavra, aresta recursiva ou preço é rejeitado.
Observações nativas de trabalho são verificadas quanto à consistência aritmética
e de permissão; isso não é um teorema geral de custo nem prova de titularidade
física de ponteiros.

As leis universais de código e as observações nativas finitas têm escopos
diferentes. A correspondência geral entre o codec Rust e seu modelo, travessia
exaustiva, execução recursiva de VM, integração nativa de limite de abertura e
calibração estatística permanecem obrigações separadas. O protocolo de prefixo
não reinterpreta nomes finito-uniformes retidos.

[Massa de eventos classificados](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ClassifiedMass.lean)
limita a probabilidade de um objetivo a partir de conjuntos disjuntos de
desfechos concluídos corretamente classificados: o extremo inferior é a massa
sabidamente capaz de atingir o objetivo; o extremo superior é um menos a massa
sabidamente incapaz de atingi-lo. Trabalho desconhecido, malformado, não
visitado ou não terminante não justifica renormalizar essas massas. O modelo
racional exato admite qualquer conclusão de objetivo fora do portador que caiba
no orçamento restante de massa. Adicionar evidência de classificação ou novos
nomes únicos com pesos antigos inalterados estreita o intervalo. Um extremo
inferior estritamente acima do extremo superior de outra ação estabelece um
ranqueamento estrito de um passo.

[Processos STOP/BIT parciais](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/PartialStop.lean)
fornecem pesos de eventos concluídos para núcleos binários causais cuja massa
de saída é no máximo um. Um banco KT congelado com um seletor parcial é um
desses núcleos: seleções indefinidas contribuem zero sem condicionar os
caminhos restantes. Todo corte finito enumera blocos completos seguidos de um
STOP final, tem nomes únicos e massa total no máximo um, e ganha massa
monotonicamente conforme o corte cresce. Largura de bloco positiva fixa torna
os nomes em fio achatados injetivos. Esses pesos podem alimentar diretamente as
leis de eventos classificados. Mapear recusa nativa ou não terminação para uma
seleção indefinida, análise fiel e pureza do seletor ainda exigem
correspondência de implementação; o teorema não estabelece terminação quase
certa nem um procedimento de decisão executável para divergência.

Essas são leis reutilizáveis de modelo em Lean. Pesos de eventos concluídos,
callbacks de classificação fiéis e puros e correspondência entre uma previsão
aprendida e a dinâmica física permanecem premissas. Limites de busca de prefixo
não podem fornecer massa de eventos concluídos. Semântica de medida infinita e
correspondência com a implementação nativa exigem provas separadas.

`VerumExternalReplay/CanonicalProduct.lean` prova quando um produto racional
exato pode omitir uma segunda passagem de normalização após cancelamento
cruzado. Ambas as entradas já devem ter numerador e denominador coprimos; o par
resultante então equivale exatamente ao produto ordinário totalmente
normalizado. Numeradores zero são suportados, enquanto a divisão exige um
divisor positivo. Uma testemunha canônica carregada por um acumulador preserva
esse invariante através de produtos. Frações brutas não podem adquirir essa
testemunha sem normalização ou uma prova. Comparações estritas retêm seu
resultado exato. O modelo também prova terminação e correção da redução exata
de resto euclidiano, incluindo ordenação inicial de operandos e o caminho rápido
unitário. Aplicar essas leis a um auxiliar aritmético nativo ainda exige
verificar seus construtores, fronteiras de mutação e comportamento de falha; o
teorema aritmético por si só não fornece limite de tempo de execução.

`VerumExternalReplay/AdditiveTraversal.lean` prova busca exaustiva de produto
pela soma dos custos dos componentes. Cada camada de custo deve ser finita, não
conter duplicatas e descrever sua pertinência exatamente. Cada tupla admitida
então pertence a um balde e é alcançada em um prefixo finito, mesmo para
suportes infinitos. Suportes finitos podem ter tamanhos diferentes ou ser
vazios. Uma instância diádica mantém o ordinal zero isolado e agrupa ordinais
positivos em `[2^(e-1), 2^e)`; o recorte preserva os valores originais dos
componentes. A posição de travessia não substitui um nome existente nem uma
alocação de probabilidade. Essas são garantias de enumeração, não limites de
tempo de execução nativa ou trabalho; uma implementação retomável deve preservar
separadamente seu cursor e proveniência.

`VerumExternalReplay/RectangularNames.lean` preserva nomes originais quando um
produto retangular finito muda sua ordem de serviço. A coordenada máxima do
componente seleciona uma casca (shell); tamanhos recortados de caixa e uma
ordem explícita de desempate definem o posto original. Decodificação por busca
binária e ranqueamento são inversos em seus domínios válidos, e tuplas válidas
distintas têm nomes distintos. Nomes fora do intervalo e produtos vazios são
recusados. As provas usam números naturais ilimitados; implementações em
palavras de máquina exigem adicionalmente aritmética intermediária
representável. Um contador de serviço não pode substituir um nome original, e o
próximo nome de um cursor não identifica um materializador já retido.
Titularidade em tempo de execução e correspondência de pausa exigem evidência
separada.

`VerumExternalReplay/ExactCardinality.lean` prova preservação de contagens
estruturais finitas quando resultados concluídos são memoizados por identidade
imutável de proprietário. Um posto decrescente de dependência constrói a
contagem única para um grafo acíclico de declarações. Referências repetidas
ainda contribuem fatores independentes de escolha: uma ramificação que usa o
mesmo filho duas vezes contribui o quadrado de sua contagem. Contagens iguais não
tornam proprietários distintos intercambiáveis.

Conjuntos de operandos incluem entradas, literais e registradores anteriores.
Podar uma alternativa de aridade positiva exige um conjunto de operandos vazio
em toda posição representada; alternativas nulárias retêm sua única tupla vazia
de operandos. Linguagens de filhos vazias retornam zero sem entrada de
memoização. A publicação expõe apenas uma contagem concluída, e a indução sobre
publicações preserva a exatidão. A recorrência inclui a escolha do registrador
de saída para todo corpo não vazio. Essas são leis aritméticas e de nível de
conclusão no modelo. Testes nativos congelados verificam censo concreto,
reutilização e comportamento de recusa; eles não estabelecem uma bijeção nativa
universal de enumeração, latência limitada de bigint nem progresso de alocação.

`check_dyadic_ownership_export.py` verifica a projeção finita exportada de
titularidade diádica contra os modelos de nomes originais e travessia aditiva.
Cada seleção emitida tem um proprietário retido; um nome de enumeração pendente
é separado do trabalho emitido. As verificações preservam identidade de
inicializador enquanto a materialização está pausada, exigem trabalho avaliado
antes da promoção e retêm a recusa relatada ao transferir trabalho para o
conjunto desconhecido. Passos de trabalho zero e extensão de capacidade
preservam o estado exportado. O formato é explicitamente versionado e não
recua para a interpretação de família correlacionada.

O formato mais rico de titularidade verifica adicionalmente a identidade do
inicializador através da promoção, identidades exatas de busca e origem durante
a materialização, e a autoridade de olhar pago, índice e denominador em
conjunto. Motivos tipados de parada distinguem falta de trabalho de um limite
imutável de despacho; a retomabilidade também depende do estado de execução
retido. Operações explícitas de nova tentativa negada preservam o estado retido.
Extensões de capacidade tomam o máximo entre o limite existente e a concessão
solicitada, de modo que uma concessão menor é uma operação nula. Um
proprietário estacionado e uma recusa devem permanecer intactos ou ser
transferidos juntos para o conjunto desconhecido; um candidato concluído não
pode retroceder para um materializador anterior. Campos obrigatórios ausentes
recusam a verificação em vez de selecionar uma interpretação mais antiga. Texto
diagnóstico opaco não é usado como semântica de VM.

O formato com autoridade de proveniência também preserva o proprietário exato de
gramática e sua autoridade de origem através da materialização, promoção de
candidato e inscrição de membro. Uma gramática retida mapeia para uma autoridade
imutável; gramáticas diferentes podem compartilhar uma autoridade. Autoridades
de origem e de proveniência usam um espaço de nomes de identidade, enquanto
identidades de gramática, busca, inicializador e olhar pago permanecem
separadas. A proveniência deve existir antes da inicialização e não pode
desaparecer uma vez retida. Campos ausentes não selecionam um formato mais
antigo.

Essas vinculações dizem respeito a identidades de autoridade. A identidade exata
de objeto de proveniência e sua ligação com a definição executável, eventos de
alocação/pagamento de olhar e recibos privados de invocação permanecem
obrigações separadas. Executar um teste nativo congelado e verificar sua
projeção exportada não estabelece correção para toda execução em tempo de
execução.

`VerumExternalReplay/AcquisitionScheduling.lean` separa endereços de
declaração, aberturas pagas e turnos de serviço. Sua enumeração diagonal alcança
toda profundidade positiva finita e rodada de evidência. Na projeção da fila
para identidades estáveis de tentativa próprias, uma entrada com `k`
predecessores é selecionada dentro de `k + 1` turnos de serviço quando novas
chegadas e tentativas inacabadas entram na cauda. Somente a abertura consome um
olhar pago; uma fonte não aberta adiada por recurso recebe o olhar atual quando
eventualmente abre. A recusa de recurso não fornece avaliação semântica
negativa.

Uma rodada fixa de fonte retém identidades nominais de proprietário mesmo
quando suas posições de armazenamento mudam. Com todo proprietário escalonado
ainda disponível, a seleção retorna exatamente o prefixo congelado da lista;
recém-chegados aguardam a próxima rodada. Perder um proprietário recusa a
seleção em vez de substituí-lo ou pulá-lo.

A busca persistente alterna uma fronteira ininterrupta com um cursor de
revisita. Revisões de perfil substituem o cursor de revisita sem redefinir esse
turno nem a fronteira. Para um cursor cujo sucessor bem-sucedido aumenta seu
posto em um, `n` declarações concluídas avançam o posto da fronteira em pelo
menos `floor(n / 2)`, mesmo com revisões e suspensões intercaladas. Uma
declaração conta quando seu endereço e sucessor são retidos: a abertura pode
subsequentemente ficar sem trabalho. Tentar novamente um endereço existente, um
sucessor recusado e uma sondagem ordinária de serviço não contam como novas
declarações.

Quando um cursor de revisita está disponível, a contagem é exata: começar com um
turno de fronteira dá `ceil(n / 2)` avanços de fronteira, enquanto começar com
um turno de revisita dá `floor(n / 2)`. Revisões retêm a fase; suspensões
preservam o estado inteiro. A premissa de disponibilidade importa: sem um
cursor de revisita, o recurso alternativo pode avançar a fronteira em ambos os
turnos. Essas são contagens de declarações concluídas, não limites de chamadas
ou tempo de execução.

Aplicar esses limites exige titularidade retida, perfis de entrada compatíveis,
callbacks que retornem, trabalho utilizável após captura e roteamento e
trabalho atômico suficiente ou continuações reais de VM. A projeção de
escalonamento não prova que esses recursos ficarão disponíveis nem que cargas
arquivadas de continuação permaneçam intactas. Concluir a entrada de uma
declaração também exige observações reais chegando; justiça de CPU por si só
não pode concluir a coleta. O limite não estabelece velocidade de aquisição,
retenção infinita em memória fixa nem conformidade nativa de escalonador.
`check_acquisition_scheduling.py` verifica as provas e rejeita afirmações
alteradas sobre substituição de proprietário, redefinições de fronteira,
recusas de recursos, preços e armazenamento.

`VerumExternalReplay/FiniteDecoder.lean` prova um limite empírico para uma
representação fixa em uma coorte rotulada finita. Se `n[z,y]` conta observações
com valor de representação `z` e rótulo `y`, nenhum decodificador determinístico
dessa representação pode rotular corretamente mais do que `sum_z max_y n[z,y]`
observações. Um rótulo majoritário construtivamente selecionado em cada fibra
atinge o limite. Qualquer estado ou histórico de decodificador usado para
distinguir observações deve ser incluído na representação. Observações
repetidas retêm sua multiplicidade; rótulos conflitantes em uma fibra impedem
decodificação perfeita mesmo quando a própria entrada bruta foi retida.

Se a representação grosseira fatora através de uma mais fina, todo
decodificador grosseiro pode ser elevado à representação mais fina, portanto
sua melhor contagem atingível não pode diminuir. Isso descreve distinções
disponíveis, não se um aprendiz irá adquiri-las ou explorá-las. A prova exige
uma codificação fiel das classes reais de igualdade da coorte e do domínio
finito de rótulos. Ela não certifica um extrator nativo nem extrapola acurácia
de treinamento para novas observações. `test_finite_decoder.py` verifica o
grafo construtivo de prova e rejeita limites que descartem repetições, invertam
refinamento ou transfiram um resultado específico de coorte para dados não
vistos.

`VerumExternalReplay/CategoricalPrediction.lean` prova predição exata de meia
contagem de Dirichlet em alfabeto finito: um rótulo com contagem `c` tem
probabilidade `(2*c + 1) / (2*total + K)`, onde `K` é o tamanho fixo do
alfabeto. Cada observação é pontuada antes de sua contagem ser incrementada.
Rótulos desconhecidos são recusados. As provas estabelecem probabilidades de
caminho positivas, normalização sobre toda árvore futura finita, contagens
independentes para cada contexto e normalização quando o próximo contexto é
escolhido a partir de observações anteriores. Um sufixo retido (held-out)
começa a partir das contagens de treinamento fornecidas; compor amostras
preserva todo fator e contagem sem redefinir o preditor.

`VerumExternalReplay/CommonWindow.lean` separa reavaliação descritiva de
admissão. Dentro de cada contexto comum, ambas as partições usam o mesmo
alfabeto declarado, incluindo desfechos ausentes da janela observada. Seus
conjuntos de células, contagens retidas e seletores podem diferir. A seleção de
contexto usa o prefixo antes do próximo desfecho. O modelo prova que ambas as
partições aceitam exatamente as mesmas palavras finitas e que cada distribuição
soma um sobre todo esse espaço de palavras. Rótulos desconhecidos são
recusados; o suporte não é aumentado a partir dos desfechos sendo pontuados.
Fixar a declaração antes da entrada permanece uma obrigação da fonte.

Para probabilidades filhas `q_old`, `q_new` e uma referência positiva
compartilhada `p`, a razão `(q_new / p) / (q_old / p)` é igual a
`q_new / q_old`. O filho antigo também deve ter probabilidade positiva. A
comparação retém as massas originais de nome e olhar pago: sua razão ponderada
é `(q_new * mass_new) / (q_old * mass_old)`. Frações equivalentes não reduzidas
são aceitas. O verificador de obrigações do modelo exige a mesma identidade de
janela retida, suporte ordenado e valor de referência; linhas iguais em janelas
com proprietários separados não satisfazem esse requisito de identidade.
Igualdade de ponteiros nativos depende de construção imutável para estabelecer
as demais propriedades. Essas leis não reproduzem uma implementação estrangeira
nem estabelecem uma garantia estatística de admissão. Uma pontuação descritiva
de substituição não pode criar evidência nova nem autoridade de instalação.

`check_common_window_export.py` reproduz as probabilidades KT do pai e de ambos
os filhos a partir de leituras nativas exportadas e do suporte comum declarado.
Ele verifica as razões de compressão exportadas e o cancelamento da referência
compartilhada. Cada contexto retém seu próprio alfabeto, incluindo rótulos não
observados. Campos de preço original devem concordar com seus fatores
declarados de nome e olhar; uma alocação de uso único não inventa um olhar
pago.

Essa reprodução toma as leituras e a observação de proprietário compartilhado
como entradas. Descrições de depuração de programa e metadados de consulta não
provam execução de VM nem acesso causal. A exportação não expõe o estágio
nativo de comparação ponderada por preço, portanto sua correspondência permanece
uma obrigação separada. Pontuações correspondentes não estabelecem que o suporte
foi declarado antes dos desfechos nem autorizam admissão estatística.

`VerumExternalReplay/CausalCoding.lean` fornece um núcleo de predição binária
cujas probabilidades dependem do estado retido antes de cada bit ser observado.
O espaço completo de palavras finitas é normalizado a partir de todo estado
inicial. A pontuação de continuação preserva o estado treinado e todo fator de
probabilidade. Uma máscara XOR residual fixada antes do corpo preserva seu
comprimento e permuta esse espaço, inclusive quando a máscara é mais curta ou
mais longa que o corpo. Escolher a máscara ou o estado inicial a partir do corpo
sendo pontuado não satisfaz esse contrato.

`VerumExternalReplay/BinaryPrediction.lean` instancia esse núcleo usando o
preditor categórico existente de meia contagem. Seu teorema de correspondência
identifica tanto a verossimilhança exata de caminho quanto as contagens retidas
finais com a pontuação categórica. Todo corpo finito de bits tem massa
positiva. A biblioteca de frações exatas também prova o cancelamento de um
fator positivo comum em uma razão de verossimilhanças, de modo que fatores de
comprimento idênticos podem ser cancelados de ambas as pontuações sem alterar a
razão.

`VerumExternalReplay/KTMerge.lean` compara duas palavras binárias
inicializadas separadamente com sua concatenação sob o mesmo preditor KT
exato. Para duas palavras de dezesseis zeros, a razão de fusão é
`315208830571481 / 62142696120150 > 3`; para dezesseis zeros seguidos de
dezesseis uns, é `1 / 601080390 < 1`. Um peso fixo de nomeação de `1/3`
portanto permite a primeira compra e recusa a segunda. Igualdade no preço não
dá ganho. Ambos os pares de palavras têm probabilidade positiva sob a mesma
fonte IID justa, portanto uma lei de fonte compartilhada não força contagens de
amostras correspondentes nem uma fusão lucrativa.

Essas são probabilidades de palavras ordenadas, não probabilidades de eventos de
contagem com fatores multinomiais. As provas identificam as frações com
pontuação sequencial; elas não inferem um tempo universal de compra,
impossibilidade de aprendizado binário, garantia adaptativa de seleção nem
arrependimento finito independente de fonte a partir de uma aproximação
assintótica. A auditoria de axiomas em Lean permite apenas as dependências
herdadas de extensionalidade proposicional e correção de quociente. Verificar
as desigualdades inteiras correspondentes com as táticas de teoremas do Verum é
uma verificação separada: metadados de descarga de táticas não são um
certificado reproduzível pelo núcleo nativo.

`VerumExternalReplay/PositionPrediction.lean` modela células independentes de
contador selecionadas por chaves exatas. Ele prova que pontuar um corpo contra
contadores congelados concorda com a pontuação incremental quando o cronograma de
posição é injetivo. Essa condição importa: reutilizar uma célula dentro do
corpo altera probabilidades posteriores. O preditor residual usa os bytes
completos de contexto e a posição do bit como sua chave; a referência bruta usa
apenas a posição do bit.

`VerumExternalReplay/ResidualPrediction.lean` reproduz linhas completas de
bytes em ordem de bit menos significativo, preservando ambos os bancos de
contadores e a razão exata através de treinamento, avaliação nova e continuação
ao vivo. Seu adaptador estrito de exportação nativa verifica cada fronteira
fornecida, incluindo todas as chaves e contagens alocadas, e consome todo o
fluxo. Testemunhas intermediárias de transição são dicas de computação não
confiáveis: o Lean prova cada transição antes de reutilizá-la no teorema de
fluxo completo. O verificador audita axiomas de teoremas e vincula as
identidades de exportação, modelo e produtor a um snapshot imutável de
reprodução.

Isso estabelece correspondência para a evidência fornecida de linhas concluídas.
Não prova execução nativa de VM, causalidade física pré-observação,
comportamento parcial de transação, recusas de estouro nem garantias
estatísticas de parada. Estas exigem sua própria evidência de implementação e
suposições explícitas.

`VerumExternalReplay/FiniteWire.lean` combina esse núcleo com uma lei própria
de comprimento. A lei conserva massa em todo corte finito e prova que a massa
restante torna-se menor do que toda tolerância racional positiva. Conservação
por si só é insuficiente: uma distribuição pode deixar massa positiva em corpos
infinitos. A lei geométrica concreta atribui ao comprimento `n` massa
`2^-(n+1)` e prova que sua cauda se anula. Uma largura fixa de unidade dá
suporte a comprimentos em bits ou bytes; a pontuação deriva o comprimento a
partir do corpo completo e recusa unidades incompletas.

`VerumExternalReplay/AdaptiveLength.lean` estende essa lei própria com um
histograma compartilhado de comprimentos de bytes concluídos. Com contagem
`C(n)` e total `N = sum C(n)`, o próximo comprimento tem probabilidade
`(C(n) + 2^-(n+1)) / (N+1)`. Um prefixo de `m` bytes usa a cauda inclusiva
`(sum(n >= m) C(n) + 2^-m) / (N+1)`. As provas estabelecem conservação exata,
cauda que se anula, suporte positivo para comprimentos não vistos e um
incremento de contagem por linha concluída, incluindo linhas vazias.
Compartilhar esse fator positivo entre candidato e referência preserva sua
razão de verossimilhanças exatamente; ainda assim altera suas probabilidades
absolutas.

`VerumExternalReplay/AdaptiveResidual.lean` compõe o banco de comprimento
aprendido com os preditores posicionais retidos. Sua partição de prefixos inclui
parar no comprimento atual em bytes e todos os 256 possíveis próximos bytes.
Isso exige um núcleo causal comum, estado retido e máscara fixa entre
comprimentos finais; normalizar separadamente em cada comprimento não implica
essa consistência. O adaptador de linhas concluídas verifica o histograma
aprendido contra cada fronteira fornecida. Adaptadores nativos separados de
consulta e fronteira verificam probabilidades exatas de candidato e referência,
previsões retidas, bancos privados de linhas parciais e resultados observados de
recusa e publicação contra registros congelados. Históricos repetidos reutilizam
provas de transição verificadas pelo núcleo; toda previsão e consulta fornecida
ainda tem sua própria afirmação verificada. Essas reproduções finitas não provam
toda execução nativa, falha de alocador, caminho de estouro nem evento físico
de amostragem.

`VerumExternalReplay/AtomicPublication.lean` modela uma publicação que possui
tanto uma revisão de observador quanto um banco aprendido imutável. A admissão
exige as identidades exatas do corte de leitura e do banco anterior. Uma
atualização verificada também prova que sua transição preparada pertence a essa
leitura; esse invariante de construtor privado justifica a efetivação subjacente
do observador. Recusas estrangeiras e obsoletas retêm ambos os componentes
publicados e retornam a mesma atualização. Transferência rejeitada para um
irmão preserva, portanto, a autoridade da atualização em seu proprietário
original.

`VerumExternalReplay/PredictiveReplay.lean` compõe leituras pré-evento,
atualizações de VM e aprendizado de alvo completo. Reproduzir uma cauda retida
em pedaços dá o mesmo resultado que reproduzi-la junta. Toda linha concluída
adiciona uma amostra e uma observação de comprimento, incluindo um alvo vazio.
Avançar apenas a VM não pode, portanto, produzir a fronteira aprendida coerente
para uma cauda não vazia. `VerumExternalReplay/ResidualContinuation.lean`
conecta a pontuação incremental de bits a essa operação de linha completa. Um
passo separado de fim de linha publica a amostra, o total de bits e a
observação de comprimento; processar o último bit é insuficiente. Passos
atômicos negados de pontuação retêm o cursor privado inteiro, e pausas
arbitrárias preservam o resultado concluído sem contar a linha duas vezes.

`verification/external/lean/check_predictive_transactions.py` conecta essas leis
a um fluxo completo de eventos nativos congelados. Ele verifica identidades
retidas de corte, entrada, pontuação e modelo; avalia os programas exportados de
leitura e atualização; e compara cada estado parcial observado de pontuador com
um prefixo verificado do modelo incremental. A admissão de efetivação é
derivada das identidades reais de corte e pontuação. Recusas devem reter ambos
os componentes publicados e retornar a mesma atualização. Novas identidades de
revisão, pontuação e modelo não podem reutilizar alocações retidas anteriores,
mesmo quando suas cargas concordam. Previsões congeladas retêm suas contagens
originais de modelo através de efetivações posteriores. Provas de prefixo
compartilhadas são verificadas antes da reutilização, e cada observação
fornecida retém sua própria obrigação.

Fronteiras iniciais de pontuação e codificações de callback explicitamente
declaradas são premissas de entrada para essa reprodução de transação. Uma
chamada de preparação de VM pode ganhar progresso antes de uma recusa posterior
de recurso; a lei de cursor inalterado aplica-se a um passo atômico negado de
pontuação. Quadros internos de VM e classificações nativas de erro precisam de
evidência separada de continuação. Essas observações finitas não estabelecem
comportamento universal nativo de estouro, alocador, veneno ou causalidade
física.

Expressividade é uma obrigação separada de titularidade, normalização e
reprodução bem-sucedida. `AcquiredBytes` modela uma linguagem de primitivas de
observador adquirido cujas operações preservam folhas existentes de strings de
bytes. Uma saída bem-sucedida só pode conter strings de bytes de suas entradas,
histórico retido ou literais finitos do programa. Indexar bytes produz um
número; pareamento, seleção e extração sensorial não constroem uma nova string
de bytes. A prova eleva esse invariante através da semântica existente de
programas tipados e código finito com chamadas aninhadas. Um decodificador exato
`(Bytes context, Bytes mask)` preserva a mesma restrição.

O modelo prova uma transformação separadora dependente da entrada: anexar um
byte a uma entrada não pode ser implementado para toda entrada finita por
nenhum programa antigo fixo. O argumento geral contabiliza seus literais
finitos; o caso livre de literais já tem um contraexemplo de um byte. O
resultado de entrada ilimitada não assume que uma máquina nativa tenha recursos
ilimitados. O código-fonte Rust fixado tem uma correspondência revisada com o
modelo de primitivas; essa revisão não é uma tradução verificada por máquina da
semântica de Rust.

`ProgramProperties` fornece um contrato geral de extensão: programas antigos
imersos devem preservar sua semântica parcial exata, enquanto expressividade
adicional estrita exige um comportamento que nenhum programa antigo possa
realizar. Construtores gerais de sequência instanciam esse contrato como um
exemplo de modelo. Isso não é uma afirmação de que esses construtores por si
sós forneçam universalidade. Iteração estrutural, continuações retidas,
simulação semântica de outras arquiteturas, aquisição e custo computacional
exigem provas adicionais. Callbacks externos arbitrários e a VM completa estão
fora do modelo de primitivas preservadoras de bytes.

`ConditionalExpressiveness` separa um modelo probabilístico normalizado da
classe de dependências que ele pode expressar. Com o modelo, contexto, máscara e
comprimento fixos, fatores posicionais independentes obedecem a
`P(00) × P(11) = P(01) × P(10)`. Fatores comuns de comprimento e bits restantes
preservam essa identidade. A lei estritamente positiva com probabilidades
diagonais `3/8` e probabilidades fora da diagonal `1/8` a viola, apesar de ser
normalizada. Isso isola um limite de independência em vez de uma questão de
suavização de massa zero.

O modelo de núcleo causal existente pode reter o prefixo do alvo e realiza essa
lei correlacionada. Modelos posicionais imergem-se exatamente, e um teorema geral
de transporte exige tanto concordância de probabilidade quanto preservação de
transições futuras de estado. Esses são resultados semânticos de
expressividade. Eles não provam aquisição, eficiência computacional nem
correspondência de implementação nativa, e não impõem tal limitação a misturas
ou a outras famílias de modelos. As provas de normalização e titularidade do
modelo posicional nativo permanecem válidas.

`check_expressiveness_export.py` verifica testemunhas separadoras nativas
congeladas. Ele reproduz linhas completas de treinamento, previsões, massas
pontuais exatas e o evento condicionante declarado. Ele também avalia um
programa legado de atualização pré-evento sobre ordens opostas de desfecho,
comparando os valores resultantes de VM, bancos aprendidos inteiros, bytes-alvo
retornados e identidades nominais observadas. A reprodução usa a imersão exata
no contrato dependente de desfecho. Identidades registradas de origem, binário
e log vinculam os dados fornecidos; controles estritos rejeitam programas,
titularidade e probabilidades alterados. Essas são observações finitas com uma
premissa explícita de banco-semente e callback, não uma reprodução do ciclo de
vida causal mais recente nem uma prova de execução nativa arbitrária.

`FrozenTraining` separa parâmetros retidos por uma previsão de seu caminho
causal em evolução e delta de treinamento pendente. O caminho pode depender de
bits anteriores do alvo; a pontuação sempre lê o banco original de parâmetros.
Visitas repetidas à mesma célula estatística acumulam sua multiplicidade
completa. A linha completa publica esse delta uma vez. Fatiamento e passos
negados de pontuação preservam o resultado final, e uma linha parcial não pode
retornar um banco concluído.

Essa distinção importa quando chaves sofrem aliasing. Começando com uma célula
KT binária vazia, dois bits zero têm verossimilhança congelada `1/4`. Atualizar
essa célula entre bits produz, em vez disso, `3/8`: um contrato diferente de
previsão. O modelo genérico prova igualdade com a previsão congelada declarada
sem exigir chaves distintas, e retém o teorema de normalização de corpo finito.

`StoppedProcess` estende a predição causal para blocos completos com uma escolha
STOP em cada fronteira. Uma probabilidade pontual inclui seu STOP final; um
cilindro de prefixo o omite. Todo corte finito de continuações possíveis,
junto com sua cauda restante, equivale a esse mesmo cilindro. A interface de
pontuação recusa blocos parciais ou superdimensionados. Um limite uniforme de
continuação fornece uma cauda geométrica e um corte finito explícito para toda
tolerância positiva de erro, provando que nenhuma massa permanece em saídas
infinitas. Probabilidades positivas de parada em prefixos individuais por si sós
não fornecem essa garantia.

`ContextualStop` instancia esse modelo com células KT separadas de STOP e BIT.
Um seletor total recebe o tipo de decisão e os bits brutos já revelados em
ordem do mais recente para o mais antigo. Ele escolhe um contexto e inversão
opcional de desfecho; a pontuação lê um banco congelado ao longo de toda a
linha. Desfechos canônicos de treinamento preservam inversão e toda visita
repetida de célula, incluindo o STOP final. Se cada contagem congelada de STOP
for no máximo `C`, qualquer desfecho tem probabilidade pelo menos
`1 / (4*C + 2)`, uniformemente sobre prefixos. Isso estabelece terminação
própria sem exigir chaves de contexto distintas. Contagens nativas de largura
fixa exigem aritmética mais larga antes que sua soma seja dobrada.

Essas são leis exatas de modelo. A correspondência ainda exige que o seletor
real, a ordem dos bits em fio, a aritmética de contadores, as pausas retidas e
a publicação de linha completa concordem com elas. Um seletor indefinido é uma
recusa, e a exaustão de recursos retém trabalho pendente; nenhum dos dois pode
ser reinterpretado como um desfecho de probabilidade zero. O modelo posicional
nativo permanece um contrato suportado separado.

O adaptador congelado de exportação contextual verifica toda tentativa nativa
fornecida para sua amostra declarada de seletor: ordem bruta de prefixo,
contexto selecionado e inversão, recusas de trabalho, bancos congelados e
preparados, probabilidades pontuais e de referência exatas e o passo separado de
publicação de linha concluída. A comparação de bancos esparsos cobre tanto
chaves fornecidas quanto esperadas; uma comparação de suporte verificada prova
concordância de contagens em cada chave. Visitas repetidas retêm sua
multiplicidade completa.
`verification/external/lean/check_contextual_rows_export.py` vincula a
reprodução às identidades congeladas de origem e artefato. Essa verificação
finita de projeção não estabelece totalidade arbitrária de seletor adquirido,
refinamento nativo Branch/Fold, comportamento de alocador nem titularidade de
ponteiros.

`PartialPrediction` fornece um contrato separado para seletores parciais. Cada
decisão resolvida tem um par normalizado de pesos; seleções recusadas e
pendentes retêm desfechos explícitos e sua massa de entrada. Um rastro completo
bem-sucedido tem exatamente o produto de seus fatores resolvidos. Todo corte
finito conserva massa total entre folhas completas, recusadas e pendentes,
enquanto a porção concluída é no máximo um. Todo rastro finito bem-sucedido
aparece em todos os cortes suficientemente profundos, portanto o limite não
omite sucessos difíceis.

Um produto de prefixo definido limita, portanto, a massa de continuações finitas
bem-sucedidas. Igualdade exige provas adicionais de totalidade e cauda que se
anula. Seleção indefinida permanece uma recusa tipada, pausas de recursos
permanecem pendentes e esgotar o horizonte de prova preserva massa não
resolvida. A interface parcial STOP/BIT usa o mesmo protocolo de blocos e
admite o modelo parado total como um caso especial. Correspondência nativa e
totalidade do seletor ainda exigem sua própria evidência.

`OutcomeTransitions` dá à execução ao vivo e à reprodução de histórico um único
contrato de linha concluída. A predição precede o desfecho; o mesmo desfecho
capturado dirige tanto a transição de estado quanto o aprendizado. Uma captura de
um despacho retido diferente é recusada. Atualizações antigas imergem-se
ignorando o desfecho, o que prova sua limitação: históricos pré-evento iguais
dão resultados de VM iguais independentemente da ordem dos desfechos. O modelo
compõe-se com treinamento de linha congelada e a guarda nominal de publicação
existente. Decodificação de estado e de banco permanecem premissas explícitas.

Uma implementação deve reter desfechos reais concluídos independentemente da
seleção de amostras de treinamento, preservar sua ordem e titularidade de
despacho e usar a mesma semântica de atualização durante aquisição, instalação e
execução ao vivo. Comparação de âncora por si só não estabelece de onde veio uma
captura física. Esses modelos especificam as obrigações de correspondência; eles
não certificam todo caminho nativo nem substituem reprodução vinculada à origem.

`CausalJournal` separa um evento físico concluído da disponibilidade de seus
bytes-alvo. A vinculação verifica um diário completo e a âncora exata de
revisão retida. O despacho fecha esse diário até a conclusão; uma ação
estrangeira ou entrega não observada retorna a invocação retida. A publicação
bem-sucedida preserva o histórico anterior, preenche o slot reservado e retém
o desfecho real. Uma ação conhecida sem bytes de sensor pode ser registrada,
enquanto seu alvo permanece indisponível. Confirmação legada não carrega
desfecho e não pode ser tratada como reprodução causal completa. A projeção de
captura concorda com a semântica de alvo existente e ignora bytes de reinício.
Identidade nativa de âncora e slot, fidelidade de callback e comportamento
interno de cursor exigem evidência separada de correspondência.

`check_physical_causal_export.py` verifica reservas físicas congeladas, falhas
estruturadas de ação, bytes-alvo exatos e observações completas de publicação
em diário. A reprodução verifica cada conjuntivo exportado de guarda de
titularidade, frescor de slot reservado, recusas retidas, ordem independente de
conclusão e preservação de entrada legada. Relatórios distinguem
`captured_publications`, que retêm desfechos concluídos, de
`legacy_publications`, que registram eventos sem desfechos. A preparação é
verificada quanto à continuidade de estágio externo, titularidade publicada
inalterada e limites de orçamento de trabalho. Comparações de ponteiro e raiz
nativa permanecem observações de execução fornecidas; cursores internos de
árvore, comportamento de alocador e verdade de adaptador físico estão fora
desta prova.

`CausalObservation` conecta o contrato de linha concluída a um callback escalar
nativo declarado: decodificar o desfecho exato little-endian de oito bytes,
anexá-lo às entradas pré-evento retidas e preservar seu identificador de
interface. Larguras erradas e bytes fora do intervalo são recusados. A leitura
ainda usa a consulta pré-desfecho; a atualização executa o programa adquirido
exportado sobre as entradas concluídas.

`AcquiredCausalObservation` estende esse contrato para eventos estruturados,
consultas, rastros e bytes exatos de desfecho. Ambos os adaptadores usam a
mesma lei de conclusão de entrada: anexar um valor decodificado preservando a
interface e todo o prefixo de entrada. O decodificador de bytes tem ida e volta
provada e não pode causar aliasing entre fios aceitos distintos. A admissão de
linha do receptor compara a origem, consulta e contexto pré-evento completos,
incluindo dados sensoriais, pose e ação. Uma verificação separada de diário
exige a mesma entrada pré-evento e fio completo de desfecho. Essas são leis de
modelo; o adaptador nativo ainda deve fornecer as linhas comparadas e observações
de publicação para estabelecer correspondência de implementação.

`check_causal_snapshot.py` reproduz históricos exportados completos, incluindo
observações antes de cada leitura avaliada, e verifica a instalação contra o
histórico retido. Bancos de treinamento e de avaliação nova, ramos de ordem de
desfecho, entradas concluídas de atualização, leituras finais, previsões e
publicação nominal são verificados em conjunto. Controles estritos rejeitam
histórico, estado, entrada de desfecho, valores de banco forjados e revisões
reutilizadas. As identidades de origem e de recibo nativo são retidas com a
exportação congelada. Isso estabelece correspondência para os snapshots
exportados. Fidelidade nativa de captura, autoridade física de diário,
identidade de ponteiro de interface, aceitação de aquisição e continuações
internas de VM permanecem fora dessa evidência; a semântica do callback escalar
e a associação entre exportação e programa são premissas explícitas.

Serialização tipada sem perdas é uma obrigação separada. A ida e volta de seu
decodificador prova injetividade, e recodificar identifica a imagem canônica,
excluindo apelidos aceitos. Restringir probabilidades em fio a essa imagem dá
massa total no máximo um. Ela é normalizada em um comprimento escolhido
exatamente quando a massa omitida é zero; XOR não remove essa condição. Esses
modelos executáveis estabelecem contabilização de massa, sem estabelecer uma
representação aprendida, correspondência nativa de pontuador, dominância de
modelo nulo nem um limite estatístico de horizonte infinito.

### Máximo de KT com contagens fixas {#fixed-count-kt-maximum}

Os certificados nativos de prova estabelecem o máximo exato de KT quando o
histograma completo por desfecho é fixo. Para tamanho de alfabeto declarado
`K > 0`, defina `R(a,n) = product(i < n, a + 2*i)`. Uma célula com contagens
`n_y` tem verossimilhança `product_y R(1,n_y) / R(K,sum_y n_y)`. Entre todas as
partições finitas que preservam cada contagem de desfecho, o máximo é
`product_y (R(1,n_y) / R(K,n_y))`.

A prova constrói uma partição que atinge esse valor: uma célula pura por
desfecho, incluindo coordenadas de contagem zero. Ela deriva positividade,
divisão, fusão, preservação do histograma completo, remoção de célula zero e
divisão pela máxima verossimilhança empírica fixa do pai. Uma lei separada de
intervalo de fatores relaciona a travessia agrupada de contadores começando em
zero ao mesmo produto crescente. Contagens totais iguais ou o número de
desfechos observados não podem substituir o histograma completo nem o alfabeto
declarado.

Os [certificados aritméticos construtivos](https://github.com/verum-lang/verum/blob/main/verification/certificates/generate_fixed_kt.py)
usam indução e eliminação de identidade. Ambos os algoritmos nativos de
verificação checam seus termos de prova; a reprodução independente em Lean
verifica os termos exatos com listas vazias de axiomas. O produtor compartilha
lemas verificados por meio de aplicações ordinárias e produtos balanceados,
evitando expansão repetida sem ampliar o núcleo confiável. Esses são
certificados portáteis, não táticas adicionais da linguagem-fonte.

A [reprodução do pontuador congelado](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_fixed_kt_export.py)
reconstrói contagens a partir de coordenadas ordenadas de contexto, célula e
desfecho, então verifica frações exatas de KT e verossimilhança do pai e o
envelope em Lean. Comparações de frações exigem numeradores e denominadores
positivos. A reprodução vincula as identidades de exportação, modelo capturado,
produtor e verificador, e exige uma lista de candidatos fixada de forma
independente. Trata-se de correspondência finita de exportação; tradução Rust,
leis genéricas `Clone`/`Ord`, correção de implementação `BigUint` e
titularidade física permanecem obrigações separadas. O limite é diagnóstico:
ele não autoriza um preditor, admissão, poda ou reprecificação.

### Capacidade cega ao desfecho {#outcome-blind-capacity}

`VerumExternalReplay/RefinementCapacity.lean` prova um limite superior estrito
finito sobre a verossimilhança KT filha dividida pela máxima verossimilhança
empírica do pai. Para um tamanho de alfabeto positivo fixo `K` e `n`
observações, sejam `q = n / K` e `r = n % K`, usando divisão inteira. Com
fatorial crescente `(a)_m` e `w(K,m) = (1/2)_m / ((K/2)_m * m^m)`, o limite é
`G(K,n) = n^n * w(K,q)^(K-r) * w(K,q+1)^r`, com `0^0 = 1`. A prova cobre toda
partição finita de refinamento de largura `K` e constrói uma partição que
atinge a igualdade: totais balanceados de rótulos divididos em filhos de
rótulo puro. Contextos vazios contribuem um; limites multiplicam-se entre
contextos.

`VerumExternalReplay/CapacityRecurrence.lean` prova a atualização exata de uma
observação, incluindo virada (rollover) do quociente. O limite não é monótono
na contagem de amostras: por exemplo, `G(8,1) = 1/8`, mas `G(8,2) = 1/16`. Ele
pode descartar um limiar em um prefixo específico; não pode justificar descartar
permanentemente um candidato nem aceitar um sem sua pontuação exata. Um
contexto unitário (singleton) tem capacidade `1/K`, portanto refinar contextos
únicos de estado exato não pode por si só fornecer generalização preditiva
compartilhada entre estados não vistos.

Essas provas em aritmética racional usam os axiomas padrão do Lean `propext`,
`Classical.choice` e `Quot.sound`. Elas estabelecem um máximo algébrico finito,
não um limite estatístico de erro, execução nativa ou correção de
contabilização de recursos. O verificador nativo de reprodução finita retém sua
política de axiomas separada e mais restrita.

Para verossimilhança positiva do pai e `alpha*q` positivo, a comparação exata
`Q / Pmax > 1 / (alpha*q)` é equivalente a `alpha*q*Q > Pmax`. Aqui `q` é a
massa alocada de programa e olhar. A comparação separada de preferência de
código `q*Qchild > QparentPredictive` não estabelece um limite de falsos
positivos sob toda hipótese nula.

`VerumExternalReplay/FiniteAdmission.lean` prova um limite de erro finito
condicional em um espaço comum de desfechos cujos átomos são caminhos completos
de experimento. Se a massa preditiva soma no máximo um e a máxima
verossimilhança do pai domina pontualmente a verdadeira probabilidade nula, a
probabilidade de rejeição de um teste é no máximo `alpha*q`. A união sobre uma
família paga finita é no máximo `alpha*sum(q)`, portanto no máximo `alpha`
quando as alocações somam no máximo um. Eventos sobrepostos de rejeição não
exigem suposição de independência. Uma seleção dependente de dados é coberta
apenas quando sua rejeição implica que um desses mesmos testes pagos rejeita.
Cada entrada repetida é cobrada; um novo nome ou olhar não é gratuito. Use
`0 < alpha < 1` para um nível de erro não trivial.

`VerumExternalReplay/FiniteRisk.lean` estende essa fundação para primeiros
cruzamentos em horizontes finitos arbitrários. Uma massa preditiva não negativa
flui de cada histórico para seu conjunto completo de possíveis próximos
desfechos sem aumentar. Históricos de primeiro cruzamento formam um corte:
descendentes de um cruzamento anterior não são contados novamente. O modelo
prova que sua massa equivale ao evento completo de caminho sob um fluxo nulo
conservador. Se a massa nula for limitada por um envelope `D`, então cruzar
`D <= alpha*q*Q` tem massa de evento no máximo `alpha*q`. Essa comparação não usa
divisão e permanece definida em históricos de massa zero; a própria razão não
precisa ser uma supermartingale. Uma família finita pré-declarada com alocação
total no máximo um tem risco de união no máximo `alpha`, incluindo eventos
sobrepostos.

Publicação atrasada é coberta quando todo caminho publicado retém um cruzamento
de limiar genuíno anterior daquele mesmo experimento. O evento de caminho
selecionado é então um subconjunto do evento de cruzamento, portanto sua
probabilidade obedece ao mesmo limite. A seleção pode depender do histórico
finito completo; ela não precisa publicar o cruzamento mais antigo. Isso não
autoriza um novo preditor, fronteira retrospectiva de experimento, alocação
alterada nem um recibo de cruzamento inventado. Uma implementação deve preservar
a titularidade e o prefixo causal que conectam a publicação ao seu cruzamento
original.

O teorema exige ramos completos de desfecho, massa preditiva causal e
dominação pontual da nula. Ele não infere essas propriedades a partir de um
rastro nativo bem-sucedido. Semântica de probabilidade em horizonte infinito,
declarações adaptativas, titularidade retida de linhas e o cálculo exato de
verossimilhança da implementação exigem suas próprias provas de correspondência.

Essas são garantias condicionais explícitas. A prova não deriva dominância da
verossimilhança nula, seleção causal de contexto nem um protocolo válido de
treinamento e avaliação congelados a partir de contagens. A predição de cada
teste deve ter massa total no máximo um sobre o mesmo espaço amostral completo;
uma pontuação marginal ou de prefixo por si só não fornece essa premissa. Parada
em horizonte infinito, atualizações nativas de contagens, identidades de
alfabeto, computação de verossimilhança e decisões reais de admissão ainda
exigem evidência separada.

A formação de caminho dependente nomeado verifica a evidência do caminho base, o
portador da família e ambas as fibras de extremidade. A redução homogênea exige
evidência real de reflexividade; extremidades iguais de laço por si sós são
insuficientes. Consulte
[reduções cúbicas](/pt-br/docs/verification/cubical-hott#computational-univalence)
para as fronteiras circundantes do verificador e de provadores externos.

O transporte ordinário de caminho verifica o valor de origem contra o tipo
esquerdo do caminho e retorna seu tipo direito. Somente evidência reflexiva
computa para o valor de origem. Transporte cúbico generalizado com uma face de
regularidade não é suportado por este termo nomeado.

`CoreTerm::HComp` e `CoreTerm::Glue` nomeados brutos são recusados
(`UnsupportedCubical`) porque vinculação geral de dimensão, elementos parciais
arbitrários e equivalências dependentes de colagem arbitrárias estão fora do
verificador de núcleo nomeado. Sua sintaxe bruta não pode autorizar reduções
de face. Separadamente, `crates/verum_kernel/src/total_glue.rs` fornece regras
derivadas de colagem estrita (`GlueIndex`, `TotalGlue`, `GlueEquivalence`,
`GlueCover`, `PartialGlue`) para isomorfismos estritos sobre o fragmento
limitado `Pi`/`Sigma`/`Path` em uma face implicada ou cobertura parcial finita,
reproduzindo projeções e substituições de intervalo ou termo por meio de
julgamentos ordinários do núcleo; essas regras derivadas não atribuem regras de
tipagem ou redução a `CoreTerm::Glue` arbitrário nem a equivalências dependentes
gerais. A álgebra canônica compartilhada de faces (`cofibration.rs`) e seu
rebaixamento com escopo no analisador sintático, juntamente com a álgebra de
intervalos de De Morgan (`interval.rs`) e o escopo explícito de dimensão em
`Context`, não substituem a composição de Kan geral. A eliminação indutiva
superior é recusada porque a evidência de coerência de caminho não é
verificada.

A correção completa do cálculo nomeado e a cobertura completa de ponta a ponta
de provas de superfície não foram estabelecidas.
A exportação externa de provas permanece sujeita às restrições descritas em
[exportação de provas](/pt-br/docs/verification/proof-export).

## Veja também {#see-also}

- **[Integração SMT](/pt-br/docs/architecture/smt-integration)** — o subsistema
  SMT envolvente (adaptadores de resolvedor, táticas de busca de provas).
- **[Verificação → verificação gradual](/pt-br/docs/verification/gradual-verification)** —
  modelo voltado ao usuário, atributo `@framework(...)`, auditoria da fronteira
  confiável.
- **[Verificação → roteamento SMT](/pt-br/docs/verification/smt-routing)** —
  política de seleção de resolvedores.
- **[stdlib de prova → PCC](/pt-br/docs/stdlib/proof#proof-carrying-code-pcc-vr)** —
  formato de certificado.
