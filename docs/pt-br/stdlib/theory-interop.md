---
sidebar_position: 3
title: "Interoperabilidade de teorias"
description: "Registro de teorias, tradução por extensão de Kan, auditoria de coerência de descida, protocolo de intercâmbio JSON-RPC, coordenadas MSFS, fechamento de congruência de Nieuwenhuis-Oliveras e pontes de Morita entre frameworks."
status: partial
locale: "pt-br"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "295414a86889a8e1"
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

Métodos acessores em `AuditResult`: `name(&self) -> Text`,
`claim_count(&self) -> Int`, `dependency_count(&self) -> Int`,
`status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`,
`dangling_count(&self) -> Int` e `health(&self) -> Float`.

Teoremas formais provados (`@verify(formal)`, `proof by auto`) em
`core.theory_interop.core`: `yoneda_fully_faithful`,
`translation_quality_bounded`, `coherent_translations_compose`,
`meta_audit_succeeds` e `zero_obstruction_exact`.

## Protocolo wire JSON-RPC (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### Tipos de envelope e auxiliares de resposta {#envelope-types-and-response-helpers}

| Tipo / Função | Assinatura / Campos | Semântica |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` | Construtor `JsonRpcRequest.new(id, method, params)`; `id = -1` marca notificações |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` | Acessores `id(&self) -> Int`, `result(&self) -> Maybe<Text>`; exatamente um entre `result` ou `error` é preenchido |
| `JsonRpcError` | `{ code: Int, message: Text }` | Implementa `Display`, `Debug`, `PartialEq`, `Eq` |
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
| `LoadParams` | `{ theory: Theory }` | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — espera `name` e `body` (`claims` e/ou `dependencies`) |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — espera `source`, `target` e `map` opcional |
| `AuditParams` | `{ theory_name: Text }` | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — espera `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — espera `pairs` |

Cada objeto de afirmação em `body.claims` deve conter exatamente quatro campos:
`id`, `claim_type` (um nome de variante `ClaimType`), `content` e `status` (um
nome de variante `EpistemicStatus`).

### Servidor e catálogo de métodos {#server-and-method-catalogue}

`new_server()` retorna um `TheoryInteropServer` vazio.
`handle_request(&mut server, req)` (reexportado na raiz do módulo como
`serve_request`) despacha uma requisição e retorna sua resposta.

| Método | Parâmetros | Resultado JSON bem-sucedido |
| --- | --- | --- |
| `theory/list` | Objeto JSON (`{}`) | Arranjo de nomes de teorias registradas na ordem de carregamento |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | Contagens (`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`) e `health` (audita um snapshot próprio) |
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
| `MoritaBridgePair` | `{ forward_framework, inverse_framework, verdict: TranslationVerdict, forward_markers: Int, inverse_markers: Int }` | Registro de metadados para um par de pontes bidirecional |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `true` sse `pair.verdict` é `TranslationVerdict.Morita` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | Delega para `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `true` sse `pair.forward_markers == pair.inverse_markers` |
| `bridge_round_trip_property` | `axiom` `@framework(diakrisis, ...)` | Afirmação genérica de solidez garantindo pareamento equilibrado e ida e volta admissível |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, marcadores `1` / `1` | Par de Morita AC/OC registrado |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, marcadores `31` / `31` (veja nota abaixo) | Par de Morita OWL 2 ↔ HTT registrado para o fragmento decidível de DL |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | Retorna `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` e `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

A ponte direta (`owl2_to_htt.vr`) mapeia operadores da Semântica Direta OWL 2
(`core.math.frameworks.owl2_fs`) para imagens categoriais HTT de Lurie
(pré-feixes, monomorfismos, pares adjuntos, limites/colimites e funtores
enriquecidos), e a ponte inversa (`htt_to_owl2.vr`) mapeia essas imagens HTT de
volta para pré-imagens OWL 2 no fragmento decidível de DL. Ambos os arquivos
declaram **30 axiomas públicos** em seis camadas: 5 axiomas de classe, 6 axiomas
de propriedade de objeto, 8 axiomas de flag característica, 7 axiomas de
expressão de classe, 2 axiomas individuais e 2 axiomas de propriedade de dados.

:::note{title="Ressalvas atuais da ponte OWL 2 ↔ HTT"}
1. **Metadados de contagem de marcadores:** tanto `owl2_to_htt.vr` quanto
   `htt_to_owl2.vr` declaram **30** axiomas públicos de tradução, enquanto a
   constante de metadados `MORITA_PAIR_OWL2_HTT` em `bridges/mod.vr` registra
   atualmente `forward_markers: 31` e `inverse_markers: 31`.
2. **Assimetria na parametrização por testemunha:** `owl2_to_htt.vr` declara
   axiomas parametrizados por testemunha quantificados sobre `Interpretation` e
   expressões de origem OWL 2, enquanto `htt_to_owl2.vr` ainda declara axiomas
   placeholder sem parâmetros `() -> Bool ensures true` aguardando
   fortalecimento parametrizado por testemunha.
3. **Escopo do fragmento:** a tradução é fiel para o fragmento da Semântica
   Direta OWL 2 DL sem injetar uma suposição de mundo fechado; objetos HTT
   superiores fora do fragmento decidível de DL são apenas aproximados.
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
usando `{ omega_coefficient: Int, finite_offset: Int }`, ordenados
lexicograficamente.

| Função | Assinatura | Semântica |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | Ordinal finito `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Ordem estrita lexicográfica (`omega_coefficient` e então `finite_offset`) |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Igualdade componente a componente |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | Máximo lexicográfico |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | `o.omega_coefficient == 0` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | `o.omega_coefficient > 0` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | Renderiza `"0"`, `"2"`, `"ω"`, `"ω+1"`, `"ω·2+1"`, etc. (deslocamentos de um dígito renderizam literalmente; deslocamentos fora de `0..=9` renderizam como `"n"`) |

### `MsfsCoord` e `MsfsTheoremCoord` {#msfscoord-and-msfstheoremcoord}

`MsfsCoord { framework: Text, ordinal: Ordinal, tau: Bool }` registra o posto
de profundidade `ν` de um framework e o sinalizador de intensionalidade `τ`
(`true` = intensional, `false` = extensional). `coord_of(articulation)` resolve
o nome do framework na tabela canônica abaixo (ignorando citação/linhagem).
`auto_induced_epsilon_coord(c)` preserva a mesma tripla `(framework, ν, τ)`
(verificada por `auto_induced_epsilon_coord_preserves(c)`).

| Framework | ν | τ |
| --- | --- | --- |
| `actic.raw` | `0` | extensional (`false`) |
| `owl2_fs` | `1` | intensional (`true`) |
| `petz_classification` | `2` | extensional (`false`) |
| `arnold_catastrophe` | `2` | intensional (`true`) |
| `lurie_htt` | `ω` | intensional (`true`) |
| `connes_reconstruction` | `ω` | extensional (`false`) |
| `baez_dolan` | `ω + 1` | intensional (`true`) |
| `schreiber_dcct` | `ω + 2` | intensional (`true`) |
| Qualquer outro nome de framework | `0` | intensional (`true`) |

`MsfsTheoremCoord { frameworks: List<Text>, ordinal: Ordinal, tau: Bool }`
agrega dependências multiframework de um teorema por meio de
`theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` e as renderiza via
`theorem_coord_as_text(t)`:

- `frameworks` retém os nomes de framework de entrada na ordem de inserção.
- `ordinal` toma o supremo via `ord_max` (`ord_zero()` quando vazio).
- `tau` é `true` (intensional) sse toda coordenada de entrada for intensional
  (`true` vacuosamente quando vazio).

Auxiliares adicionais de coordenadas: `msfs_coord(framework, ordinal, tau)`,
`coord_as_text(c)` e `coord_eq(a, b)`.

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
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` | Nó em um DAG de termos básicos indexado por inteiros (`0..n`) |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | Constrói um termo e armazena `arity` em cache |
| `term_is_constant` | `fn(t: Term) -> Bool` | `true` sse `t.arity == 0` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | Igualdade sintática pré-fechamento em `symbol`, `arity` e `args` |
| `Equation` | `{ lhs: Int, rhs: Int }` | Igualdade de entrada `lhs ≡ rhs` sobre IDs de termos |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | Constrói uma equação |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` | Universo completo finito de termos e equações a fechar |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | Constrói um conjunto de equações |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` | Classes de equivalência finais e contagem de iterações até a convergência |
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
| `core.vr` | **unverified** | Registro, tradução, despacho de oráculo, coerência de descida e auditoria — sem suíte em `core-tests/` |
| `protocol.vr` | **unverified** | Seis métodos JSON-RPC e parsers de parâmetros tipados — sem suíte em `core-tests/` |
| `congruence_closure.vr` | **unverified** | Fechamento de congruência por tabela de assinaturas — sem suíte em `core-tests/` |
| `coord.vr` | **unverified** | Álgebra ordinal, coordenadas MSFS e vereditos — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) e [core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal) |
| `bridges/` | **partial** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) cobre `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` e `registered_morita_pairs()`; `htt_to_owl2` cobre apenas o fragmento decidível de DL e atualmente contém axiomas placeholder |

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
