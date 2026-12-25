---
sidebar_position: 3
title: "Roteamento SMT"
description: "Documentação do Verum: Roteamento SMT."
locale: "pt-br"
canonicalId: "verification/smt-routing"
canonicalSha256: "287184286f30d7a5"
slug: "/pt-br/docs/verification/smt-routing"
---

# Roteamento SMT {#smt-routing}

A camada de verificação do Verum despacha cada obrigação por meio de um
**roteador de capacidades** que classifica a obrigação por teoria e
escolhe um backend apropriado. Esta página documenta a política de
roteamento.

:::note{title="Detalhe de implementação vs. contrato da linguagem"}
A linguagem em si **não assume nenhum compromisso com um backend de
verificação específico**. A versão atual inclui múltiplos backends SMT
atrás do roteador porque essa combinação cobre as teorias de que a camada
de verificação do Verum precisa. Sempre que um perfil de backend
específico for nomeado abaixo, trate-o como uma nota sobre a implementação
atual — o contrato do roteador é o que sustenta a garantia. Uma revisão
futura pode substituir inteiramente os solucionadores subjacentes por um
verificador nativo do Verum; o contrato acima desta página não muda.
:::

## Por que mais de um backend {#why-more-than-one-backend}

Nenhum procedimento de decisão único é o melhor em todas as teorias.
Empiricamente, as teorias agrupam-se em perfis de capacidade, e o roteador
classifica as obrigações em um desses perfis antes de despachar:

| Teoria                                    | Perfil de capacidade |
|-------------------------------------------|----------------------|
| Aritmética inteira linear (LIA)           | `arith-core` |
| Vetores de bits                           | `bv` |
| Arrays                                    | `array` |
| Quantificadores (geral, estilo MBQI)      | `quantifier-mbqi` |
| Strings                                   | `strings` |
| Aritmética real não linear                | `nlra` |
| Busca de modelos finitos                  | `fmf` |
| Síntese (SyGuS)                           | `synthesis` |
| Raciocínio abdutivo                       | `abduction` |
| Otimização (MaxSMT)                       | `optimisation` |
| Interpolação                              | `interpolation` |

O **roteador de capacidades** do Verum classifica cada obrigação pelas
teorias que ela usa e despacha para um backend cujo perfil as cubra.

## Como você solicita roteamento {#how-you-request-routing}

Você não seleciona backends diretamente. O roteador de capacidades escolhe
o backend com base na combinação de teorias da obrigação; você escolhe a
*estratégia* (quanto esforço gastar). As estratégias que tocam a camada
SMT:

### `@verify(formal)` — backend único via roteador (padrão) {#verify-formal-single-backend-via-the-router-default}

O roteador inspeciona cada obrigação. Obrigações que misturam teorias
clássicas (LIA + vetores de bits + arrays) seguem o caminho `arith-core`;
obrigações envolvendo strings, aritmética não linear ou busca de modelos
finitos seguem os caminhos `strings`/`nlra`/`fmf`. Obrigações mistas vão
para o perfil que cobrir todas as teorias envolvidas.

### `@verify(fast)` — backend único, timeout curto {#verify-fast-single-backend-tight-timeout}

Mesma decisão do roteador, mas o backend recebe 30% do timeout base e
técnicas caras (portfólio, extração de provas) são ignoradas. Obrigações
que não se resolvem rapidamente retornam como `unknown` e recaem em uma
verificação em tempo de execução.

### `@verify(thorough)` / `@verify(reliable)` — portfólio {#verify-thorough-verify-reliable-portfolio}

Cada obrigação é despachada para **múltiplos backends** além de busca de
provas baseada em táticas, tudo em paralelo. O primeiro `unsat` vence:

- Ambos `unsat`: aceito.
- Ambos `sat` com contraexemplos correspondentes: rejeitado com o
  contraexemplo.
- `unsat` de um, `sat` de outro: **discordância de backends** — o
  objetivo é sinalizado e exige revisão manual (muito raro).
- Timeouts: tratados conforme a política `[verify]`.

Multiplicador de timeout: 2× a base. Recomendado para código crítico de
segurança.

### `@verify(certified)` — portfólio com validação cruzada ortogonal {#verify-certified-portfolio-plus-orthogonal-cross-validation}

Executa `thorough` e adicionalmente reverifica a prova resultante com uma
técnica ortogonal. Discordância é um erro rígido de compilação. O termo
de prova resultante é incorporado ao arquivo VBC como um certificado
exportável (Coq / Lean / Dedukti / Metamath). Multiplicador de timeout: 3×.

### `@verify(synthesize)` — síntese {#verify-synthesize-synthesis}

Trata a obrigação como um *problema de síntese* — dada uma especificação,
o verificador deve gerar um termo que a satisfaça em vez de verificar um
termo fornecido. O roteador despacha para um backend cujo perfil de
capacidade cubra a superfície de síntese. A obrigação deve carregar ao
menos uma declaração `synth-fun` (via `@synth_fun` ou construção
explícita de `SyGuSProblem`); requisições de síntese sem uma assinatura de
função alvo são rejeitadas com um erro claro em vez de serem roteadas
silenciosamente via satisfatibilidade. Usado para geração de invariantes,
preenchimento de lacunas e escrita de táticas. Multiplicador de timeout: 5×.

## Classificação {#classification}

O roteador de capacidades classifica cada obrigação percorrendo sua AST:

1. Percorre a AST da obrigação.
2. Marca cada nó com sua teoria:
   - aritmética (LIA / NIA)
   - vetor de bits
   - array
   - string
   - sequência
   - tipo de dados
   - quantificador
3. Calcula a união das teorias.
4. Consulta `(conjunto-de-teorias, preferência) → perfil de backend` na
   tabela de capacidades.

Estatísticas sobre as decisões finais de roteamento são emitidas com
`--report smt`:

```
profile                obligations   avg-ms   p95-ms   cache-hit
arith-core                   3,281      12       48     88.2%
strings + nlra                  502     34      120     76.1%
portfolio                        47     56      210     50.0%
```

## Alternativa de contingência {#fallback}

O Verum trata backends secundários não como uma "segunda escolha", mas
como um **portfólio complementar de procedimentos de decisão**. Backends
diferentes têm forças disjuntas: quando um retorna `unknown` em uma
obrigação, outro tem uma chance substancial de decidi-la (medida na suíte
de verificação da biblioteca padrão), e vice-versa. A contingência é
automática e transparente — os usuários nunca selecionam backends
manualmente.

### Dois níveis de roteamento {#two-levels-of-routing}

**Nível 1 — roteador de capacidades de nível superior.** Inspeciona a
combinação de teorias da obrigação e escolhe antecipadamente o perfil de
backend *preferido*. É o que `@verify(formal)` usa: um backend por
obrigação, decidido por classificação de teoria (veja a tabela acima).

**Nível 2 — contingência na descarga do caminho de prova.** Dispara
dentro do pipeline de prova de teoremas (`proof by auto`, `proof by smt`,
despacho SMT no nível de táticas). O pipeline submete o objetivo ao
backend primário primeiro. Em caso de `Unknown`, a contingência ressubmete
a *mesma obrigação* a um backend complementar com um procedimento de
decisão diferente. Resultados:

- `Unsat` de qualquer backend → objetivo é válido; o termo de prova
  registra qual backend o decidiu.
- `Sat` → contraexemplo, rejeita.
- Todos `Unknown` → `SmtTimeout`, passa para a próxima tática ou relata
  como não provado.

Consumidores de certificados (`verum audit --framework-axioms`,
reprodução LCF, exportação para Coq/Lean) veem a marca do backend em cada
termo `SmtProof` para saber em qual solidez de procedimento de decisão
estão confiando.

### Gatilhos de contingência {#fallback-triggers}

```
primário Unknown      →  backend complementar (mesma obrigação, novo contexto)
complementar Tmo      →  primário (simétrico — menos comum na prática)
```

Configurável via `verum.toml`:

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## Cache {#caching}

Cada obrigação possui uma impressão digital SMT-LIB. Resultados de prova
(ignorando proveniência) são armazenados em cache entre compilações. O
cache:

- é por projeto (`target/smt-cache/`);
- sobrevive a atualizações de backend se o SMT-LIB da obrigação for
  idêntico;
- é invalidado quando versões de backend mudam de maneiras que possam
  alterar a semântica (teorias corrigidas, novos procedimentos de decisão).

Inspecione:

```bash
$ verum smt-stats
$ verum smt-stats --reset      # força reverificação completa
```

## Telemetria {#telemetry}

Quando `VERUM_SMT_TELEMETRY=1` está definido, o compilador registra cada
decisão de roteamento em `.verum/telemetry/routing.jsonl`:

```json
{"obligation": "binary_search/invariant#3", "theories": ["lia"], "routed": "arith-core", "ms": 8}
{"obligation": "parse/postcond#1", "theories": ["lia","string"], "routed": "strings", "ms": 72}
```

Usado pela equipe do Verum para ajustar o roteador; anonimizado quando
enviado como retorno.

## Escrevendo obrigações amigáveis ao solucionador {#writing-solver-friendly-obligations}

- **Evite quantificadores ilimitados** sempre que possível.
  `forall i: Int. P(i)` é um último recurso; `forall i in 0..n. P(i)`
  geralmente é suficiente.
- **Mantenha a não linearidade local**. `a * b * c` é aceitável;
  `(a * b * c) / (d * e * f)` convida à lentidão.
- **Prefira predicados nomeados** (via reflexão) em vez de fórmulas
  embutidas — o verificador pode reutilizar fragmentos de prova.

## Limitações {#limitations}

- Atualizações de backend são testadas contra a suíte completa de
  conformidade da VCS, mas o comportamento do backend não é reprodutível
  bit a bit entre versões.
- O roteador é calibrado contra um conjunto de benchmarks; cargas de
  trabalho incomuns podem ver roteamento subótimo. Escale a estratégia
  (`@verify(thorough)`) em vez de forçar um backend — o roteador sempre
  escolhe corretamente se tiver tempo suficiente.

## O roteador, o núcleo e a TCB {#the-router-the-kernel-and-the-tcb}

O roteador de capacidades escolhe *para qual* backend despachar; ele não
decide *se* deve confiar no resultado. Todo sucesso SMT produz um
`SmtCertificate` — um rastreamento de prova neutro em relação ao backend
normalizado pela camada de extração de provas. `replay_smt_cert` do
núcleo reconstrói uma testemunha `CoreTerm` a partir do certificado, e essa
reconstrução executa dentro do núcleo confiável.

É por isso que todo backend para o qual o roteador despacha vive
**fora** da base de computação confiável do Verum. Um erro em um backend
roteado que produzisse um `unsat` espúrio falha na reprodução do núcleo;
ele não pode aceitar um teorema falso. Veja
**[Arquitetura → núcleo confiável](/pt-br/docs/architecture/trusted-kernel)**
para a garantia estrutural completa.

## A superfície de decisão `SolverChoice` {#the-solverchoice-decision-surface}

O veredicto do roteador é um valor tipado `SolverChoice`. As variantes
cobrem todo resultado de despacho:

| Variante | Quando o roteador a escolhe |
|----------|-----------------------------|
| `Primary { confidence, reason }` | a obrigação corresponde a um perfil que um único backend primário trata com eficiência (ex.: LIA, vetores de bits, arrays, MaxSMT, interpolação) |
| `Complementary { confidence, reason }` | strings, FMF, síntese, raciocínio abdutivo, não linear com quantificadores — perfis em que um backend complementar é preferido |
| `Portfolio { timeout_ms, tie_breaker }` | ambos os backends lançados em paralelo, o primeiro `unsat` vence; `tie_breaker` ordena retornos simultâneos |
| `CrossValidate { strictness, ... }` | `@verify(reliable)` e `@verify(certified)` — ambos os backends devem concordar independentemente, `strictness` controla o nível de rigor |

O campo `confidence` é um escalar em `[0.0, 1.0]` exposto em
`verum smt-stats --explain` para que usuários possam ver por que o
roteador tomou a decisão. `reason` é uma explicação legível de formato
livre que segue para a crônica de auditoria.

`TieBreaker` e `CrossValidationStrictness` são enumerados na saída de
`--explain`; a barreira de auditoria `verum smt-stats --routing-protocol`
enumera contagens de despacho por variante de `SolverChoice`.

## Backends especializados além do conjunto de propósito geral {#specialised-backends-beyond-the-general-purpose-pool}

Três backends adicionais são registrados:

| Backend | Finalidade |
|---------|------------|
| `dependent_backend` | obrigações Π/Σ que a camada SMT geral não consegue descarregar diretamente |
| `exhaustiveness_backend` | provas de exaustividade de correspondência de padrões |
| `refinement_backend` | verificações de subsunção de tipos de refinamento |

O roteador classifica cada obrigação no backend *mais restrito* capaz de
decidi-la; os backends de propósito geral mais amplos atuam como
contingência quando os especializados rejeitam. Isso mantém os caminhos
especializados rápidos e usa o caminho geral mais lento apenas quando
necessário.

## Despachantes específicos de domínio {#domain-specific-dispatchers}

Além dos backends de propósito geral, o Verum fornece *despachantes*
focados — um para cada conceito da linguagem Verum que possui um
procedimento de decisão no nível de verificação. Cada despachante
reutiliza a infraestrutura existente do roteador de capacidades (sem nova
superfície FFI) e produz um resultado estruturado que o verificador mapeia
para um nível de diagnóstico.

| Despachante | Finalidade |
|---|---|
| `count_o_dispatch` | `count_o_unbounded` de OWL 2 → Busca de Modelos Finitos quando o tipo de refinamento envolvente carrega um limite de cardinalidade. Veja [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity). |
| `count_o_recognizer` | Pré-passagem que percorre a AST invocada a partir de `RefinementVerifier::verify_refinement`. Detecta a forma conjuntiva canônica `count_o_unbounded`, constrói uma `CountOQuery` e roteia através do despachante acima — tornando o arcabouço estendido estrutural em vez de isolado. |

O exemplo de `count_o_dispatch` é ilustrativo do padrão:

1. A verificação de refinamento no lado Verum encontra
   `count_o_unbounded(None, P)` em um contexto como
   `{x : Int | x ≤ K ∧ x = count_o(_, P)}`.
2. O despachante constrói uma `CountOQuery` (corpo do predicado em
   SMT-LIB, nome do sort individual, limite de cardinalidade).
3. Um sinalizador do roteador de capacidades indica "busca de modelos
   finitos necessária", roteando a consulta para um backend cujo perfil
   cobre FMF.
4. O despachante emite uma `FmfQuery` sobre um sort não interpretado com
   cardinalidade ≤ K, chama o backend FMF e extrai a contagem a partir do
   modelo descoberto.
5. O `CountOResult` de 4 variantes (`Decided` / `BoundExceeded` /
   `Unsupported` / `Timeout`) é mapeado para promoção-a-erro /
   contingência-silenciosa / falha-suave conforme o nível de diagnóstico.

No modo stub (sem o backend FMF vinculado), o despachante retorna
`Unsupported` e a contingência V1 `Maybe.None` do chamador é executada —
mantendo o caminho de compilação aberto sem depender rigidamente de um
solucionador externo específico.

## Veja também {#see-also}

- **[Verificação gradual](/pt-br/docs/verification/gradual-verification)**
  — a superfície de 13 estratégias e a arquitetura de despacho em duas
  camadas.
- **[Reflexão de refinamento](/pt-br/docs/verification/refinement-reflection)**
  — como predicados refletidos estendem o vocabulário do verificador sem
  expandir a TCB.
- **[Axiomas de arcabouço](/pt-br/docs/verification/framework-axioms)** —
  postulados explícitos (Lurie HTT, Connes, Petz, ...) para resultados que
  nenhum backend SMT consegue descarregar.
- **[Arquitetura → integração SMT](/pt-br/docs/architecture/smt-integration)**
  — o tratamento interno de obrigações pelo compilador.
- **[Arquitetura → núcleo confiável](/pt-br/docs/architecture/trusted-kernel)**
  — como a reprodução de `SmtCertificate` mantém todo backend SMT fora da
  TCB.
