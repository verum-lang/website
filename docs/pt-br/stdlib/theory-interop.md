---
sidebar_position: 3
title: "Interoperabilidade de teorias"
description: "Registro de teorias, tradução por extensão de Kan, auditoria de coerência de descida, protocolo de intercâmbio JSON-RPC, coordenadas MSFS, fechamento de congruência de Nieuwenhuis-Oliveras e pontes de Morita entre frameworks."
status: partial
status_detail: "Os testes de conformidade no interpretador passam em todos os 5 submódulos em core-tests/theory_interop: bridges é complete (com oc_dc_bridge possuindo sua própria suíte parcial), e core, protocol, congruence_closure, coord e coord_ordinal possuem cobertura partial; a paridade AOT nativa e as suítes MsfsCoord/MsfsTheoremCoord são rastreadas separadamente."
locale: "pt-br"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/pt-br/docs/stdlib/theory-interop"
---

# `core.theory_interop` — primitivos de intercâmbio de teorias {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop` organiza, traduz e audita **teorias formalmente
representadas** como objetos em um ∞-topos. Destina-se à infraestrutura de
provas e a ferramentas externas (pontes para provadores de teoremas, plugins de
IDE e tradutores assistidos por LLM) que trocam ou comparam teorias formais
entre sistemas.

- **Camada de anel:** Anel 5 (`domain`) em `core/rings.toml`; o submódulo leve
  em dependências `core.theory_interop.coord` reside mais abaixo no **Anel 3
  (`runtime`)**, permitindo que `core.math.frameworks.registry` e ferramentas de
  auditoria resolvam coordenadas sem puxar toda a camada de ∞-topos ou JSON-RPC.
- **Caminho de montagem:** `core.theory_interop` (submódulos `core`,
  `protocol`, `coord`, `congruence_closure` e `bridges`).

:::caution{title="Público-alvo"}
Se você está escrevendo código de aplicação comum, não precisa deste módulo.
Se estiver construindo ferramentas de verificação, pontes para assistentes de
prova ou serviços automatizados de comparação de teorias sobre o Verum,
continue lendo.
:::

## Estrutura do módulo {#module-layout}

| Submódulo | Anel | Operações |
| --- | --- | --- |
| `core.theory_interop.core` | Anel 5 | Carrega teorias, traduz afirmações (manualmente ou com auxílio de oráculo), verifica coerência de descida, audita grafos de dependência e classifica vereditos |
| `core.theory_interop.protocol` | Anel 5 | Tipos wire JSON-RPC 2.0, parsers de parâmetros tipados, servidor com estado e despachante de métodos |
| `core.theory_interop.coord` | Anel 3 | Classificação de vereditos de obstrução (`TranslationVerdict`), álgebra enumerável de `Ordinal` e coordenadas MSFS `(framework, ν, τ)` |
| `core.theory_interop.congruence_closure` | Anel 5 | Fechamento de congruência de Nieuwenhuis–Oliveras sobre DAGs finitos de termos básicos |
| `core.theory_interop.bridges` | Anel 5 | Registro de pontes de Morita entre frameworks (`MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`) e marcadores direcionais de tradução |

## Pilha de arquitetura {#architecture-stack}

`core.theory_interop` é a **camada de aplicação** acima da fundação matemática
em [`core.math`](/pt-br/docs/stdlib/math). Outros consumidores de `core.math` —
verificação, metateoremas de solidez do núcleo e lógica de separação — não
pagam o custo de importação de um servidor JSON-RPC ou registro de pontes.

```text
Camada de aplicação theory-interop (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — Servidor JSON-RPC (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Anel 3)
 ├── congruence_closure.vr — Fechamento de congruência de termos básicos de Nieuwenhuis-Oliveras
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, registro MoritaBridgePair
        │
        ▼
Fundação matemática (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, propagação de status
 ├── infinity_topos.vr  — ∞-topos, descida, violações de coerência
 ├── kan_extension.vr   — Lan/Ran, categorias vírgula, obstrução
 ├── quantum_logic.vr   — estados epistêmicos quânticos, matrizes de densidade
 ├── giry.vr            — mônada de Giry, LlmOracle, sample_above
 ├── cohesive.vr        — modalidades coesivas (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, extensão cognitiva
 └── hott.vr            — HoTT cúbica, tipos de caminho, equivalências
```

## Escolhendo um submódulo de interoperabilidade de teorias {#choosing-a-theory-interop-submodule}

| Necessidade | Use | Superfície principal |
| --- | --- | --- |
| Carregar grafos de afirmações, executar traduções manuais ou assistidas por oráculo, verificar coerência de descida e auditar ciclos/referências pendentes | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| Expor o registro de teorias, tradução, auditoria e verificações de coerência através de uma fronteira JSON-RPC 2.0 estrita | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| Resolver coordenadas MSFS `(framework, ν, τ)`, comparar ordinais enumeráveis ou classificar vereditos de obstrução no Anel 3 | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| Decidir igualdade de termos básicos sobre DAGs finitos com terminação garantida | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| Inspecionar registros bidirecionais de pontes de Morita (`OC ↔ DC`, `OWL 2 ↔ HTT`) ou executar decisões construtivas de gauge | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| Usar as primitivas matemáticas subjacentes ou a descarga autônoma de provas no núcleo sem JSON-RPC ou pontes | [`core.math`](/pt-br/docs/stdlib/math), [`core.proof`](/pt-br/docs/stdlib/proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## Início rápido {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Operações centrais (`core.theory_interop.core`) {#core-operations-core-theoryinterop-core}

### Registro e carregamento de teorias {#registry-and-theory-loading}

`new_registry()` retorna um `TheoryRegistry` vazio. `list_theories(&registry)`
retorna os nomes registrados na ordem de carregamento.
`find_theory(&registry, &name)` retorna `Maybe<&LoadedTheory>`.
`load_theory(&mut registry, theory)` retorna `Maybe.None` para um nome vazio ou
duplicado sem consumir um handle; cada teoria aceita recebe o próximo handle
inteiro sequencial começando em `1`.

`Theory.new(name)` cria um grafo nomeado de afirmações vazio. `add_claim(claim)`
aceita cada identificador de afirmação não vazio uma única vez em ordem de
inserção (o que define os índices inteiros usados nos mapeamentos de
afirmações). `add_dependency(source, target)` registra uma aresta de
pré-requisito a partir de uma afirmação conhecida, recusando alvos vazios e
arestas duplicadas enquanto retém alvos ausentes para que o auditor possa
reportá-los como referências pendentes.

| Tipo / Função | Assinatura | Semântica |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | Registro em memória de teorias carregadas e traduções registradas |
| `new_registry` | `fn() -> TheoryRegistry` | Cria um registro vazio (`next_handle: 1`) |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | Métodos: `handle(&self) -> Int`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | Registra um nome de teoria único e não vazio |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | Toma emprestada uma entrada de teoria registrada pelo nome |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | Nomes registrados na ordem de admissão |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | `true` sse existe um registro de tradução para `(source, target)` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Valida e registra (ou substitui atomicamente) um mapeamento de afirmações; mapeamentos inválidos preservam qualquer registro anterior |

### Tradução e mapeamento assistido por oráculo {#translation-and-oracle-assisted-mapping}

Cada afirmação de destino recebe um slot em `TranslationResult`.
`optimistic_rank(index)` retorna o posto mais forte de status de origem
mapeado para aquele destino, e `conservative_rank(index)` retorna o mais fraco
(ambos retornam `Maybe.None` para destinos não mapeados ou índices fora do
intervalo). `target_count()` conta todas as afirmações de destino, incluindo as
não mapeadas.

Para cada destino mapeado, a obstrução local é
`min(|conservative - original| / max(original, 1), 1.0)`. Cada destino não
mapeado contribui com `1.0`. `quality()` é igual a `1.0 - average_obstruction()`,
e uma teoria de destino vazia tem qualidade `1.0`.

| Tipo / Função | Assinatura | Semântica |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | Correspondência armazenada entre duas teorias nomeadas |
| `TranslationResult` | Métodos: `target_count(&self) -> Int`, `optimistic_rank(&self, index: Int) -> Maybe<Int>`, `conservative_rank(&self, index: Int) -> Maybe<Int>`, `average_obstruction(&self) -> Float`, `maximum_obstruction(&self) -> Float`, `quality(&self) -> Float` | Limites de status por destino e estatísticas agregadas de obstrução |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Avalia uma função parcial de pares `(source_idx, target_idx)`; retorna `Maybe.None` em índices de origem repetidos ou índices fora do intervalo |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | Consulta `sample_above(oracle, &ctx, confidence)` para cada afirmação de origem usando um `ContextEmbedding` derivado do ID da afirmação, resolve IDs de afirmações de destino correspondentes, ignora entradas fora do vocabulário ou de baixa confiança e delega para `translate` |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | Classifica `result.average_obstruction()` via `verdict_of` |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `true` para todo veredito diferente de `TranslationVerdict.Untranslatable` |

### Verificação de coerência {#coherence-checking}

`check_coherence(&registry, &pairs)` inspeciona traduções registradas para os
pares ordenados de nomes de teoria fornecidos. Registros ausentes produzem
violações; para pares componíveis, verifica se afirmações mapeadas continuam na
próxima teoria e compara traduções diretas com traduções compostas e desvios.

`CoherenceResult` implementa `Display` e `Debug` (`Eq` é omitido
intencionalmente porque `Obstruction` transporta uma
`List<CoherenceViolation>`).

| Tipo / Função | Assinatura | Semântica |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | Métodos: `violation_count(&self) -> Int`, `obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | Verificação de coerência de descida sobre traduções registradas |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `true` para `Coherent`, `false` para `Obstruction` (mesmo que `severity == 0.0`) |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | Retorna `global_quality` quando `Coherent`, ou `max(0.0, 1.0 - severity)` quando `Obstruction` |

### Auditoria de dependências (`AuditResult`) {#dependency-auditing-auditresult}

`audit_theory(&mut theory)` propaga status pelo grafo de afirmações
(rebaixando afirmações cujos pré-requisitos possuem status mais fracos) e
percorre o grafo iterativamente para detectar ciclos e referências pendentes.
A saúde é calculada como `1.0 - min(total_issues / claim_count, 1.0)` (ou `1.0`
quando `claim_count == 0`). `audit_meta()` audita a metateoria integrada de
três afirmações `T_meta`.

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

Métodos acessores em `AuditResult` (cujos campos são privados ao módulo): `name(&self) -> Text`,
`claim_count(&self) -> Int`, `dependency_count(&self) -> Int`,
`status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`,
`dangling_count(&self) -> Int` e `health(&self) -> Float`.

Teoremas formais internos provados (`@verify(formal)`, `proof by auto`,
privados ao módulo em `core.theory_interop.core`): `yoneda_fully_faithful`,
`translation_quality_bounded`, `coherent_translations_compose`,
`meta_audit_succeeds` e `zero_obstruction_exact`.

## Protocolo wire JSON-RPC (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### Tipos de envelope e auxiliares de resposta {#envelope-types-and-response-helpers}

| Tipo / Função | Assinatura / Campos | Semântica |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(campos privados)* | Construtor `JsonRpcRequest.new(id, method, params)`; `id = -1` marca notificações |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(campos privados)* | Acessores `id(&self) -> Int`, `result(&self) -> Maybe<Text>`; exatamente um entre `result` ou `error` é preenchido |
| `JsonRpcError` | `{ code: Int, message: Text }` *(campos privados)* | Implementa `Display`, `Debug`, `PartialEq`, `Eq` |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | Construtor de conveniência que atribui `id = 1` |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` sse `resp.result` é `Maybe.Some(_)` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` sse `resp.error` é `Maybe.Some(_)` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | Retorna o código numérico de erro, ou `0` quando nenhum erro está presente |

### Registros de parâmetros tipados e parsers {#typed-parameter-records-and-parsers}

Os decodificadores de parâmetros analisam um documento JSON completo por meio
de análise JSON estrita (`core.encoding.json.parse_strict`) e rejeitam chaves de
objeto duplicadas, campos desconhecidos dentro de corpos de teoria ou
identificadores vazios. Um `body` de carregamento ou arranjo de pares
(`map` / `pairs`) pode ser passado diretamente como JSON ou aninhado como uma
string codificada em JSON.

| Registro | Campos | Função de parsing |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(campo privado)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — espera `name` e `body` (`claims` e/ou `dependencies`) |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(campos privados)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — espera `source`, `target` e `map` opcional |
| `AuditParams` | `{ theory_name: Text }` *(campo privado)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — espera `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(campo privado)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — espera `pairs` |

Cada objeto de afirmação em `body.claims` deve conter exatamente quatro campos:
`id`, `claim_type` (um nome de variante `ClaimType`), `content` e `status` (um
nome de variante `EpistemicStatus`).

### Servidor e catálogo de métodos {#server-and-method-catalogue}

`new_server()` retorna um `TheoryInteropServer` vazio.
`handle_request(&mut server, req)` (envolvido por `serve_request`, que é
reexportado na raiz guarda-chuva `core.theory_interop`) despacha uma
requisição e retorna sua resposta.

| Método | Parâmetros | Resultado JSON bem-sucedido |
| --- | --- | --- |
| `theory/list` | Objeto JSON (`{}`) | Arranjo de nomes de teorias registradas na ordem de carregamento |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`, contagens (`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`) e `health` (audita um snapshot próprio) |
| `claim/translate` | `source`, `target`, `map` opcional | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` ou `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | Objeto JSON (`{}`) | Resultado da auditoria da `T_meta` integrada |

**Códigos de erro retornados pelo despachante:**

| Código | Significado |
| --- | --- |
| `-32601` | Método desconhecido |
| `-32602` | Parâmetros inválidos ou malformados, nome de teoria duplicado ou mapeamento de afirmação fora do intervalo |
| `1001` | Teoria nomeada não encontrada no registro |
| `1002` | O par de teorias solicitado não possui tradução registrada durante `theory/coherence` |

Exemplo de carga de parâmetros `theory/load`:

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Pontes entre frameworks (`core.theory_interop.bridges`) {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges` registra pacotes de marcadores direcionais de
tradução como entradas unificadas `MoritaBridgePair` auditadas por
`verum audit --bridge-discharge`.

| Item | Assinatura / Valor | Semântica |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | Registro de metadados para um par de pontes bidirecional |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `true` sse `pair.verdict` é `TranslationVerdict.Morita` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | Delega para `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `true` sse `pair.forward_markers == pair.inverse_markers` |
| `bridge_round_trip_property` | `axiom` `@framework(diakrisis, ...)` | Afirmação genérica de solidez garantindo pareamento equilibrado e ida e volta admissível |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, marcadores `1` / `1` | Par de Morita AC/OC registrado |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, marcadores `31` / `31` | Par de Morita OWL 2 ↔ HTT registrado para o fragmento decidível de DL |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | Retorna `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` e `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

A ponte direta (`owl2_to_htt.vr`) mapeia operadores da Semântica Direta OWL 2
(`core.math.frameworks.owl2_fs`) para imagens categoriais HTT de Lurie
(pré-feixes, monomorfismos, pares adjuntos, limites/colimites e funtores
enriquecidos), e a ponte inversa (`htt_to_owl2.vr`) mapeia essas imagens HTT de
volta para pré-imagens OWL 2 no fragmento decidível de DL. Ambas as pontes
declaram **31 axiomas públicos de tradução pareados** correspondendo a
`MORITA_PAIR_OWL2_HTT` (`forward_markers: 31`, `inverse_markers: 31`) em seis
camadas: 5 axiomas de classe, 6 axiomas de propriedade de objeto, 8 axiomas de
flag característica, 7 axiomas de expressão de classe, 2 axiomas individuais e 3
axiomas de propriedade de dados (`DataProperty`, `DataSomeValuesFrom` e
`DataAllValuesFrom`).

Cada axioma tanto em `owl2_to_htt.vr` quanto em `htt_to_owl2.vr` é
parametrizado por testemunha sobre o protocolo `Interpretation` de OWL 2 e
expressões de origem com cláusulas `ensures` não vacuas condicionadas por
`Interpretation`.

:::note{title="Escopo do fragmento OWL 2 ↔ HTT"}
A equivalência de Morita é fiel para o fragmento da Semântica Direta OWL 2 DL
sem injetar uma suposição de mundo fechado; objetos HTT superiores fora do
fragmento decidível de DL são apenas aproximados.
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

Opera sobre `Articulation` e `Enactment` de `core.action`:

| Item | Tipo / Assinatura | Semântica |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | Adjunto à esquerda `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | Adjunto à direita `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | Representante canônico identidade no fragmento atual |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | Testemunha construtiva de equivalência/separação |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | Compara articulações canonizadas construtivamente |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | Classificação operacional de decidibilidade |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | Atualmente retorna `GaugeVerdict.SemiDecidable` conservadoramente para todo par |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | Registros testemunha | Testemunhas estruturadas para os axiomas do Capítulo 16 do Diakrisis (`round_trip_property`, `gauge_decidability_finite`, `gauge_semi_decidability_recursive`, `gauge_undecidable_general`) |

## Coordenadas MSFS e álgebra ordinal (`core.theory_interop.coord`) {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal` codifica ordinais enumeráveis da forma `ω · n + k` abaixo de `ε_0`
usando `{ public omega_coefficient: Int, public finite_offset: Int }`, ordenados
lexicograficamente. Ambos os componentes devem ser não negativos; os construtores
preservam entradas `Int` brutas para diagnósticos, enquanto pares negativos
inválidos não possuem ordem ordinal nem rótulo válido.

| Função | Assinatura | Semântica |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | Ordinal finito `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Ordem estrita lexicográfica (`omega_coefficient` e então `finite_offset`); `false` se algum operando tiver componente negativo |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Igualdade estrutural componente a componente (incluindo pares inválidos) |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | Máximo lexicográfico; propaga um operando inválido se um dos lados for inválido |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | `true` sse `o` for válido e `o.omega_coefficient == 0` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | `true` sse `o` for válido e `o.omega_coefficient > 0` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | Renderiza `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"`, etc., ou `"invalid"` quando qualquer componente for negativo |

### `MsfsLabel`, `MsfsCoordOrigin`, `MsfsCoord` e `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

Declarações de coordenadas distinguem a proveniência do rótulo `(ν, τ)` de um
framework (`tau == true` para intensional, `false` para extensional) em vez de
fabricar um rótulo de fallback para frameworks desconhecidos:

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — um rótulo de
  coordenada `(ν, τ)` válido.
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`.
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — associa o nome de
  um framework à sua proveniência (`msfs_coord(framework, ordinal, tau)` constrói
  uma entrada `MsfsCoordOrigin.Supplied`; `coord_of(articulation)` consulta o
  framework da articulação no catálogo embutido).
- Acessores: `coord_framework(c) -> Text`,
  `coord_origin(c) -> MsfsCoordOrigin`,
  `coord_label(c) -> Maybe<MsfsLabel>` (retorna `Maybe.None` para
  `Unregistered`, `MetaClassifier` ou ordinais negativos inválidos fornecidos),
  `coord_as_text(c) -> Text` e `coord_eq(a, b) -> Bool`.
- `auto_induced_epsilon_coord(c)` preserva o mesmo `MsfsCoord` (verificado por
  `auto_induced_epsilon_coord_preserves(c)`).

| Framework | Origem / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier` (rótulo não aplicável) | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | extensional (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | extensional (`false`) |
| `owl2_fs` | `Catalogue(1)` | intensional (`true`) |
| `petz_classification` | `Catalogue(2)` | extensional (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | intensional (`true`) |
| `lurie_htt` | `Catalogue(ω)` | intensional (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | extensional (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | intensional (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | intensional (`true`) |
| Qualquer outro nome de framework | `Unregistered` (`coord_label` retorna `Maybe.None`) | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }`
agrega dependências multiframework de um teorema por meio de
`theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` e as renderiza via
`theorem_coord_as_text(t)`:

- `dependency_coords(t) -> List<MsfsCoord>` retorna as coordenadas de entrada
  em ordem (incluindo repetições e proveniência).
- `dependency_label(t) -> Maybe<MsfsLabel>` retorna `Maybe.Some` com o máximo
  ordinal (`ord_max`) e a conjunção de `tau` em todas as entradas quando
  `coords` for não vazia e toda dependência possuir um `coord_label` válido;
  entradas vazias ou qualquer dependência sem rótulo/inválida produzem
  `Maybe.None`. Essa dobra calcula um limite superior de dependência e nunca
  estabelece um mínimo de julgamento (`minimum_status=unproven`).

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict` (`Morita`, `Strong`, `Moderate`, `Weak`, `Untranslatable`;
implementa `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`, `Debug`) classifica
uma pontuação de obstrução por meio de `verdict_of(obstruction: Float)`.
`verdict_as_text` renderiza rótulos em minúsculas (`"morita"`, `"strong"`,
`"moderate"`, `"weak"`, `"untranslatable"`), e `verdict_admits` retorna `true`
para toda variante exceto `Untranslatable`.

| Obstrução | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## Fechamento de congruência (`core.theory_interop.congruence_closure`) {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure` implementa o procedimento de
fechamento de congruência de termos básicos de **Nieuwenhuis–Oliveras** sobre
`core.collections.union_find.UnionFindInt`. A completude de Knuth–Bendix é
evitada intencionalmente porque pode divergir; o fechamento de congruência por
tabela de assinaturas sobre um DAG finito de termos básicos sempre termina em no
máximo `O(|terms|)` rodadas (cada rodada aplica hash a assinaturas de termos não
constantes `"symbol|c0,c1,..."` em
`O(|terms| · α(|terms|) · arity_avg · log|terms|)`).

### Referência da API {#api-reference}

| Tipo / Função | Assinatura / Campos | Semântica |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(campos privados)* | Nó em um DAG de termos básicos indexado por inteiros (`0..n`) |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | Constrói um termo e armazena `arity` em cache |
| `term_is_constant` | `fn(t: Term) -> Bool` | `true` sse `t.arity == 0` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | Igualdade sintática pré-fechamento em `symbol`, `arity` e `args` |
| `Equation` | `{ lhs: Int, rhs: Int }` *(campos privados)* | Igualdade de entrada `lhs ≡ rhs` sobre IDs de termos |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | Constrói uma equação |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(campos privados)* | Universo completo finito de termos e equações a fechar |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | Constrói um conjunto de equações |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(campos privados)* | Classes de equivalência finais e contagem de iterações até a convergência |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | Semeia `UnionFindInt` com `eqs.equations` e itera fusões na tabela de assinaturas até o ponto fixo |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | ID representante canônico da classe de equivalência de `t_id` |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | `true` sse `t1_id` e `t2_id` compartilham um representante |

Axiomas de fronteira confiável `@framework(diakrisis, ...)` em
`congruence_closure.vr`: `congruence_close_terminates`,
`congruence_close_sound`, `congruence_close_complete` e
`gauge_decidability_via_congruence_closure`.

### Exemplo: derivando `f(a) ≡ f(b)` a partir de `a ≡ b` {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## Status {#status}

| Arquivo | Status | Notas |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) cobre `TheoryRegistry`, `load_theory`, `translate`, `check_coherence`, `audit_theory`, `audit_meta` e auxiliares de veredito |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) cobre os parsers de parâmetros JSON-RPC 2.0, todos os seis métodos do servidor e os caminhos de erro `-32601`/`-32602`/`1001`/`1002` |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) cobre os construtores de `Term`, igualdade sintática, propagação de congruência de Nieuwenhuis–Oliveras e convergência de ponto fixo |
| `coord.vr` | **partial** | `TranslationVerdict` ([core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)) e `Ordinal` ([core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)) passam no interpretador; as suítes `MsfsCoord` / `MsfsTheoremCoord` são rastreadas separadamente |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) cobre `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` e `registered_morita_pairs()`, e [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) cobre `translate`, `inverse`, `canonicalize` e `decide_gauge_on_fragment`; `htt_to_owl2` é fiel no fragmento decidível de DL com 31 marcadores inversos parametrizados por testemunha pareados 1-para-1 com `owl2_to_htt` |

## Veja também {#see-also}

- **[Stdlib → math](/pt-br/docs/stdlib/math)** — as construções subjacentes de ∞-topos, extensão de Kan, epistêmicas e de Giry.
- **[Stdlib → action](/pt-br/docs/stdlib/action)** — tipos `Articulation` e `Enactment` consumidos por `oc_dc_bridge` e `coord`.
- **[Stdlib → proof](/pt-br/docs/stdlib/proof)** — certificados de prova para teoremas traduzidos.
- **[Verification → proofs](/pt-br/docs/verification/proofs)** — como teoremas traduzidos aparecem como declarações `theorem` do Verum.
- **[Verification → MSFS coord](/pt-br/docs/verification/msfs-coord)** — auditorias operacionais de consistência de coordenadas.
- **[Verification → OWL 2](/pt-br/docs/verification/owl2)** — o lado OWL 2 da ponte `owl2_to_htt`.
- **[Verification → framework axioms](/pt-br/docs/verification/framework-axioms)** — auditoria das fronteiras `@framework` e `@framework_translate`.
- **[Verification → actic-dual](/pt-br/docs/verification/actic-dual)** — a dualidade AC/OC realizada por `oc_dc_bridge`.
- **[Cookbook → OWL 2 reasoning](/pt-br/docs/cookbook/owl2-reasoning)** — exemplo completo de raciocínio em ontologias.
