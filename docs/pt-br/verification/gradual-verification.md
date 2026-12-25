---
sidebar_position: 1
title: "Verificação Gradual"
description: "Documentação do Verum: Verificação Gradual."
locale: "pt-br"
canonicalId: "verification/gradual-verification"
canonicalSha256: "4ef3fbfe54a0e5f2"
slug: "/pt-br/docs/verification/gradual-verification"
---

# Verificação Gradual {#gradual-verification}

> Um único programa abrange todo o espectro da verificação — verificações
> em tempo de execução para protótipos, análise estática para código comum,
> provas formais para invariantes críticos e provas certificadas com
> validação cruzada para o núcleo.

A verificação em Verum é **semântica, não específica de backend**. Você
escolhe o quanto deseja provar (a *intenção*); o compilador escolhe a
técnica (a *implementação*). Isso permite que o resolvedor interno evolua
sem alterar o código do usuário, e permite que um único projeto misture
estratégias arquivo por arquivo.

## Arquitetura em duas camadas {#two-layer-architecture}

A intenção de verificação em Verum passa por **duas camadas distintas**.
Compreender ambas é a diferença entre escrever anotações que por acaso
compilam e escrever anotações que encaminham a obrigação para onde você
deseja que ela vá.

### Camada 1 — gradiente em tempo de compilação (`VerificationLevel`) {#layer-1-compile-time-gradient-verificationlevel}

Esta é a chave de três vias de granularidade grossa
`Runtime | Static | Proof` que conduz as decisões de *pipeline*: se a
camada SMT é invocada, se verificações de asserção em tempo de execução
são emitidas, se um certificado de prova é produzido. Definida em
`verum_verification::level`.

### Camada 2 — estratégia operacional (`VerifyStrategy`) {#layer-2-operational-strategy-verifystrategy}

Esta é a estratégia por obrigação de sete vias
`Runtime | Static | Formal | Fast | Thorough | Certified | Synthesize`
que conduz as decisões do *resolvedor*: qual backend usar, quão agressivo
é o tempo limite, se um portfólio deve competir em paralelo, se validação
cruzada é exigida, se a meta deve ser tratada como síntese. Definida em
`verum_smt::verify_strategy`; o despacho reside em
`BackendSwitcher::solve_with_strategy`.

Todo atributo `@verify(strategy)` que você escreve é projetado sobre
*ambas* as camadas — o gradiente grosso controla o pipeline, e a
estratégia fina controla o resolvedor.

## As treze estratégias {#the-thirteen-strategies}

A produção gramatical `verify_strategy` (veja a
[Referência da gramática — Funções](../reference/grammar-ebnf.md#2-5-functions))
admite treze palavras-chave canônicas, cobrindo as nove estratégias
centrais, três estratégias de *coerência* e uma estratégia *tipada por
complexidade*. Cada uma possui um comportamento operacional **distinto**
(sem colapso de apelidos de `proof` em `formal` ou de `reliable` em
`thorough`):

| Estratégia          | Ordinal ν      | Gradiente | O que faz | Quando usar |
|---------------------|:--------------:|-----------|-----------|-------------|
| `runtime`           | 0              | Runtime   | apenas verificação de asserção em tempo de execução; sem SMT | prototipagem, compilações de desenvolvimento |
| `static`            | 1              | Static    | verificação estática em nível de tipos; sem chamadas ao resolvedor no caminho rápido | o caminho rápido padrão |
| `fast`              | 2              | Proof     | roteador de capacidades com tempo limite de 0,3×; desconhecidos não bloqueiam | desenvolvimento iterativo |
| `complexity_typed`  | < ω (n)        | Proof     | verificação em aritmética limitada (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0); tempo polinomial; orçamento de CI ≤ 30 s | protocolos criptográficos, tempo real, sistemas embarcados |
| `formal`            | ω              | Proof     | verificação SMT completa, roteador de capacidades escolhe o backend | padrão recomendado para produção |
| `proof`             | ω + 1          | Proof     | bloco de táticas fornecido pelo usuário; núcleo reverifica. Domina o SMT e admite indução. | teoremas, lemas fundacionais |
| `thorough`          | ω · 2          | Proof     | corrida de portfólio com tempo limite de 2× — o primeiro sucesso vence; `decreases` / `invariant` / `frame` obrigatórios | obrigações difíceis |
| `reliable`          | ω · 2 + 1      | Proof     | `thorough` + dois adaptadores de resolvedor devem ambos retornar UNSAT; qualquer discordância → UNKNOWN | código crítico, auditorias de segurança |
| `certified`         | ω · 2 + 2      | Proof     | `reliable` + materialização de certificado, reverificação pelo núcleo e exportação multiformato | crítico para segurança, auditoria externa, exportação `.verum-cert` |
| `coherent_static`   | ω · 2 + 3      | Proof     | certificado α + afirmação simbólica ε; polinomial em `\|P\|·\|φ\|`; CI ≤ 60 s | coerência fraca; fallback de produção |
| `coherent_runtime`  | ω · 2 + 4      | Hybrid    | certificado α + monitor ε em tempo de execução; limitado por rastro; CI ≤ 5 min | coerência híbrida; monitoramento em tempo de execução |
| `coherent`          | ω · 2 + 5      | Proof     | verificação bidirecional α/ε via ponte 108.T; exponencial simples; CI ≤ 30 min | código de segurança crítica que exige coerência operacional completa |
| `synthesize`        | ≤ ω · 3 + 1    | Proof     | trata a meta como problema de síntese; o roteador de capacidades despacha para um adaptador capaz de síntese (baseado em SyGuS) | síntese de programas, preenchimento de lacunas, geração de invariantes |

**Monotonicidade estrita.** Os ordinais ν são fixados para tornar a
escala estritamente monótona:

```text
ν-rank:   0 < 1 < 2 < n<ω < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**Triplete de coerência.** A família `coherent_*` realiza o Teorema
18.T1 (coerência operacional): para um programa `P` com propriedade `φ`,
a estratégia estrita `coherent` verifica TANTO o certificado estático α
QUANTO o monitor em tempo de execução ε para o dual `T_108(φ)` e rejeita
o veredicto se e somente se qualquer um dos lados falhar ou eles
discordarem. As variantes polinomiais / limitadas por rastro fornecem
fallbacks práticos. Veja VFE `foundational-extensions.md` §6 para a
semântica completa.

**Estratégia `complexity_typed`.** Encaminha a meta através do estrato de
aritmética limitada (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0 conforme
`core.math.frameworks.bounded_arithmetic`). A verificação ocorre em
*tempo polinomial* de acordo com a classe de complexidade do sistema, e o
resultado weak-AFN-T (Teorema 137.T) garante que nenhum L_Abs pode ser
realizado dentro do estrato fraco — a verificação em aritmética limitada
é estritamente mais fraca do que a verificação em aritmética completa, mas
com um orçamento de desempenho tratável.

O invariante ν de Diakrisis vive no nível dos ordinais contáveis; o enum
`verum_smt::verify_strategy::NuOrdinal` do Verum codifica exatamente os
treze estratos para que uma verificação de CI possa garantir posições
distintas por estratégia. Veja a
[página de coordenadas MSFS](msfs-coord.md#2-the-ordinal-type) para a
codificação completa em forma normal de Cantor usada para coordenadas em
nível de teorema.

**Ortogonalidade de `synthesize`.** `synthesize` é *modalmente ortogonal*
à escala linear: ela retorna um par `(GoalShape, WitnessShape)` em vez
de um veredicto booleano, portanto seu ν é um **limite superior**, não
um valor fixo. Uma síntese bem-sucedida colapsa para o ν da estratégia
da testemunha (conforme MSFS Thm 4.4).

`formal` é o padrão recomendado e é o que `verum verify` seleciona
quando nenhum `--mode` é passado; `@verify` sem argumento comporta-se da
mesma forma.

### Onde fica o despacho {#where-the-dispatch-lives}

Quando o compilador vê `@verify(thorough)` em uma função, a cadeia é:

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::BackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   define temporariamente `self.current = BackendChoice::Portfolio`,
   executa todos os backends capazes em paralelo, aceita o primeiro
   sucesso e restaura o backend do chamador.

`certified` passa adicionalmente por `solve_cross_validate`, que executa
duas técnicas de verificação ortogonais e levanta um erro rígido de
compilação se elas discordarem — um erro em um resolvedor ou uma
divergência de codificação em qualquer um dos pipelines é capturado
nesse portão, nunca incorporado silenciosamente a um teorema aceito.

### Mapeamento em nível de projeto {#project-level-mapping}

Para a configuração correspondente em nível de projeto e sobrescritas por
módulo, veja o esquema `[verify]` / `[verify.modules."..."]` abaixo.

## Solicitando uma estratégia {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(formal)     fn standard()   { ... }
@verify(proof)      fn critical()   { ... }
@verify(thorough)   fn invariant()  { ... }
@verify(certified)  fn audited()    { ... }
```

As invocações de CLI correspondentes (incluindo os modos de driver de
CLI `compare`, `cubical` e `dependent`):

```bash
verum verify --mode runtime      # apenas asserções em tempo de execução
verum verify --mode proof        # SMT completo (padrão)
verum verify --mode thorough     # corrida de portfólio + terminação/invariantes obrigatórios
verum verify --mode certified    # validação cruzada + certificados reverificados pelo núcleo
verum verify --mode compare      # tempo de execução + prova lado a lado
verum verify --mode cubical      # prova focada em táticas cúbicas
verum verify --mode dependent    # prova focada em tipos dependentes
```

No nível do projeto, defina um padrão e sobrescritas por módulo na seção
`[verify]` de `verum.toml`:

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 10000
enable_telemetry  = true        # grava .verum/state/smt-stats.json
persist_stats     = true

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

Aplicam-se multiplicadores de tempo limite específicos por estratégia:
`fast 0.3×`, `thorough 2×`, `certified 3×`, `synthesize 5×`.

## O que cada estratégia realmente faz {#what-each-strategy-actually-does}

### `runtime` {#runtime}

Refinamentos tornam-se chamadas `assert`. Cláusulas `ensures` tornam-se
verificações pós-retorno. Uma falha causa pânico na tarefa atual. Útil
para iteração rápida.

### `static` {#static}

- **Fluxo de dados**: estreita tipos pelo fluxo de controle.
  `if x > 0 { ... }` fortalece `x` dentro do ramo.
- **CBGR**: elisão de verificação de geração, análise de escape,
  promoção de nível de referência (documentado em
  **[componentes internos do CBGR](/pt-br/docs/architecture/cbgr-internals#compile-time-analysis-suite)**).
- **Tipagem por refinamento**: predicados verificados via regras de
  subtipagem; sem chamadas ao resolvedor no caminho rápido.

### `formal` / `proof` {#formal-proof}

Quando um refinamento ou contrato não pode ser descarregado
sintaticamente, o compilador traduz-o para SMT-LIB e despacha-o através
do **roteador de capacidades** (veja **[roteamento SMT](/pt-br/docs/verification/smt-routing)**).
O roteador escolhe um adaptador com base na mistura de teorias da
obrigação.

Os resultados são armazenados em cache indexado pela impressão digital
SMT-LIB — uma prova permanece válida até que a função ou suas
dependências mudem. O tempo de compilação escala linearmente com o
número de obrigações *novas*.

### `fast` {#fast}

Como `formal`, porém o tempo limite do resolvedor é reduzido para 30%
da base e estratégias não triviais (portfólio, extração de prova) são
ignoradas. Metas que exigem mais do que algumas centenas de
milissegundos são retornadas como «desconhecido» em vez de bloquear a
compilação.

### `thorough` / `reliable` {#thorough-reliable}

Coloca as estratégias disponíveis em corrida paralela — SMT direto, SMT
com dicas de quantificadores, busca de provas, fechamento de congruência
— e aceita o primeiro sucesso. O tempo limite é 2× a base.

### `certified` {#certified}

Executa `thorough` *e* faz validação cruzada do resultado com uma
técnica de verificação ortogonal. Uma discordância entre os dois
pipelines é um erro rígido de compilação. A prova resultante é embutida
no arquivo VBC como um certificado exportável para Coq, Lean, Dedukti ou
Metamath. Use isto para código sujeito a auditoria externa.

### `synthesize` {#synthesize}

Trata a meta como um *problema de síntese*: dada uma especificação, gera
um termo (corpo de função, testemunha, tática) que a satisfaça. Útil
para preencher obrigações de prova ou criar esboços de código contra um
contrato.

## Obrigações de prova {#proof-obligations}

Quando o compilador não consegue descarregar uma obrigação
sintaticamente, ele produz uma obrigação semelhante a:

```
obligation binary_search/postcond at src/search.vr:25:5
  context:
    xs: List<Int>
    key: Int
    result: Maybe<Int>
  goal:
    result is Some(i) => xs[i] == key
```

A obrigação é despachada através do roteador de capacidades e entregue a
um único adaptador, ao executor de portfólio ou ao avaliador de táticas
com base na estratégia selecionada.

## Telemetria e estatísticas {#telemetry-and-stats}

A telemetria é opcionalmente desativável via `[verify] enable_telemetry`.
Após uma compilação que tenha tocado qualquer verificação:

```bash
$ verum smt-stats
  Strategy                      Goals   Median (ms)   p95     Hit rate
  formal                        14221   34           210     92.4 %
  thorough                         68  2840         9210      —
  certified                         4  7500        16400     100 %
```

```bash
$ verum smt-stats --json        # legível por máquina
$ verum smt-stats --reset       # limpa após imprimir
```

As estatísticas persistem em `.verum/state/smt-stats.json` quando
`[verify] persist_stats = true` (o padrão).

## Axiomas de framework — tornando visíveis as fronteiras confiáveis {#framework-axioms-making-trusted-boundaries-visible}

Nem todo teorema pode — ou deve — ser reprovado a partir dos primeiros
princípios. Alguns resultados vêm do restante da matemática: a *Higher
Topos Theory* de Lurie, a Coesão Diferencial de Schreiber, o teorema de
reconstrução de Connes, a classificação de Petz de métricas quânticas
monótonas, as formas normais de catástrofes de Arnold–Mather, a
coerência de tricategorias de Baez–Dolan e assim por diante. O Verum
permite *postular* esses resultados como axiomas mantendo a fronteira
absolutamente explícita.

### Declarando um axioma de framework {#declaring-a-framework-axiom}

```verum
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos(c: Int) -> Bool
    ensures c >= 0;

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition(m: Int) -> Bool
    ensures m >= 0;
```

`@framework(identifier, "citation-string")` é um atributo tipado. O
identificador é um nome curto de framework legível por máquina (por
convenção correspondendo a um arquivo em `core/math/frameworks/<name>.vr`);
a citação é uma referência livre legível por humanos para o resultado
específico que está sendo postulado.

### Enumerando a fronteira confiável {#enumerating-the-trusted-boundary}

Antes de aceitar um corpus de provas, todo revisor externo quer ver o
conjunto exato de resultados confiáveis nos quais ele se apoia. O Verum
emite esse conjunto sob demanda:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    …
  ▸ petz_classification (2 markers)
    …
  ▸ schreiber_dcct (4 markers)
    …
```

Atributos `@framework(...)` malformados (formato de argumentos incorreto)
fazem o comando sair com código diferente de zero, para que a CI barre
«nenhum axioma oculto».

### Marcadores de teoremas estratificados {#stratified-theorem-tags}

Para corpora que distinguem teoremas rigorosos, condicionais a
framework e estratificados (a formalização do Monismo Holonômico
Unitário é a canônica), a convenção é registrar o motivo de cada axioma
na linha `@framework` e usar a saída de `verum audit --framework-axioms`
como trilha de auditoria canônica — a base confiável de cada teorema
está a um simples `grep` de arquivo de distância.

## O núcleo confiável — `verum_kernel` {#the-trusted-kernel-verumkernel}

Todo o maquinário de provas acima (elaboração em `verum_types`, táticas
em `verum_verification`, despacho SMT em `verum_smt`, NbE cúbico,
registro de axiomas de framework) produz termos de prova em um **cálculo
tipado explícito**. Um crate separado — `verum_kernel`, mantido sob um
orçamento de auditoria de um único revisor / uma única sessão — é o
**único verificador confiável**. Se o núcleo aceita um termo, o teorema
é considerado provado; se rejeita um termo, nenhuma passagem posterior
pode resgatá-lo.

O núcleo expõe três pontos de entrada:

| Ponto de entrada    | Papel |
|---------------------|-------|
| `infer`             | Dados um `CoreTerm` e um registro de axiomas, retorna o tipo inferido do termo ou um `KernelError` tipado. |
| `verify_full`       | Dados um `CoreTerm` e um tipo *esperado*, confirma que `infer` concorda com o tipo esperado. |
| `replay_smt_cert`   | Rederiva um termo de prova verificável a partir de um `SmtCertificate`; falha de modo fechado se o certificado não puder ser reproduzido. |

Cada um recebe o contexto de tipagem e o registro de axiomas como
entradas somente leitura.

Duas implicações decorrem dessa fronteira:

1. **O SMT está fora da TCB.** Todo adaptador de resolvedor produz um
   `SmtCertificate`; o núcleo rederiva um termo de prova verificável a
   partir do certificado via `replay_smt_cert`. Um erro em um resolvedor
   que emita uma «prova» espúria falha na reprodução aqui — ele não pode
   vazar para um teorema aceito.

2. **As táticas estão fora da TCB.** Toda tática — incluindo cada uma das
   22 integradas — produz um `CoreTerm`, que o núcleo reverifica. Uma
   tática com defeito pode recusar-se a construir, ou construir um termo
   mal tipado, mas nunca pode mentir para o núcleo.

A base de computação confiável explícita é, portanto, exatamente:

- o compilador hospedeiro e suas dependências vinculadas (inevitável),
- o laço `verum_kernel::{check, infer, verify_full}` e suas sub-rotinas
  (`substitute`, `structural_eq`, regras de universo), e
- os axiomas registrados via `AxiomRegistry::register` (cada um carrega
  sua atribuição `FrameworkId`).

Todos os demais subsistemas — o elaborador, as 22 táticas, os backends
SMT, o avaliador NbE cúbico, os exportadores — podem conter erros, mas
esses erros manifestam-se como «o elaborador recusou um programa válido»
ou «a reprodução do certificado SMT falhou», nunca como «um teorema
falso foi aceito».

## Subindo na escala {#moving-up-the-ladder}

Não há dia de virada obrigatória — as funções evoluem de forma
independente:

1. Escreva em `@verify(runtime)`.
2. Anote invariantes; o compilador reporta o que provou em
   `@verify(static)`.
3. Preencha `ensures` / tipos de refinamento para os invariantes que
   importam para você e adicione `@verify(formal)`.
4. Para invariantes difíceis de provar, escale para `@verify(thorough)`.
5. Para os 0,01% críticos, use `@verify(certified)` e revise a prova
   exportada.

## A superfície da biblioteca padrão `core.verify` {#the-core-verify-stdlib-surface}

Código de biblioteca que precisa raciocinar sobre sua própria postura
de verificação usa o espelho voltado ao usuário dos tipos de política
internos expostos em `core.verify`:

| Módulo                      | Superfície                                                                                |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [Estratégias `VerificationLevel`](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + despacho de política `evaluate_attempt` |
| `core.verify.certificate`   | `CertificateSummary` (visão somente leitura dos campos de envelope de `verum_kernel::SmtCertificate`) + `validate_schema` + `get_metadata` |

Chamadores que desejam a mesma semântica «provar ou recorrer ao
fallback» que o compilador impõe passam por
`evaluate_attempt(level, attempt) -> outcome`. A tabela de desfechos:

| Nível   | `Proven`     | `Failed(r)`                | `Unattempted`                |
|---------|--------------|----------------------------|------------------------------|
| Runtime | `EmitRuntimeCheck` | `EmitRuntimeCheck`   | `EmitRuntimeCheck`           |
| Static  | `ElideCheck`       | `FallbackWithWarning(r)` | `FallbackWithWarning(…)` |
| Todas as demais estratégias, incluindo `Fast` e modos coerentes | `ElideCheck` | `HardFail(r)` | `HardFail(…)` |

A API de código-fonte e o compilador usam essa política para cada
estratégia. `allows_runtime_fallback` é verdadeiro apenas para `Runtime`
e `Static`; a posição ordinal por si só não determina o fallback.
`Failed(r)` preserva seu motivo, enquanto `Unattempted` produz um
diagnóstico de tentativa ausente. Chamar `evaluate_attempt` mapeia um
resultado fornecido para um desfecho; isso não executa o resolvedor nem
estabelece uma prova.

A construção de certificados reais permanece do lado do núcleo;
`CertificateSummary` é uma visão apenas de inspeção, de modo que o
código do usuário não pode forjar bytes de rastro. O envelope carrega um
campo `schema_version` e uma lista livre de pares chave-valor `metadata`
para contexto diagnóstico; `validate_schema` rejeita qualquer
certificado cuja versão exceda o `CERTIFICATE_SCHEMA_VERSION` atual do
núcleo.

## Veja também {#see-also}

- **[Reflexão de refinamentos](/pt-br/docs/verification/refinement-reflection)**
  — tornando predicados refletidos disponíveis ao resolvedor.
- **[Roteamento SMT](/pt-br/docs/verification/smt-routing)** — como o
  roteador de capacidades escolhe entre os backends SMT disponíveis.
- **[Contratos](/pt-br/docs/verification/contracts)** — `requires`,
  `ensures`, `invariant`.
- **[Provas](/pt-br/docs/verification/proofs)** — a DSL de táticas.
- **[Cúbico & HoTT](/pt-br/docs/verification/cubical-hott)** — raciocínio
  equacional superior.
- **[Referência → verum.toml](/pt-br/docs/reference/verum-toml#verify-formal-verification)**
  — esquema completo de `[verify]`.
- **[Arquitetura → pipeline de verificação](/pt-br/docs/architecture/verification-pipeline)**
  — os componentes internos do lado do resolvedor.
- **[Arquitetura → núcleo confiável](/pt-br/docs/architecture/verification-pipeline#trusted-kernel)**
  — os caminhos de verificação nomeado e portável, suas fronteiras de
  confiança e os limites atuais de cobertura.
