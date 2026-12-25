---
sidebar_position: 3
title: Interoperabilidade de teorias
description: Registro de teorias, tradução, auditoria de coerência e protocolo de intercâmbio JSON-RPC.
status: partial
locale: "pt-br"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "dcfb0928aae1bc68"
slug: "/pt-br/docs/stdlib/theory-interop"
---

# `core.theory_interop` — primitivos de intercâmbio de teorias {#core-theoryinterop-theory-interchange-primitives}

Um módulo da biblioteca padrão voltado à pesquisa que organiza, traduz e
audita **teorias formalmente representadas** como objetos em um
∞-topos. Destinado à infraestrutura de provas e a ferramentas externas
que precisam trocar ou comparar teorias entre ferramentas
(pontes para provadores de teoremas, plugins de IDE, tradutores baseados em LLM).

:::note{title="Caminho canônico do módulo"}
Importe as APIs de interoperabilidade de teorias a partir de `core.theory_interop` (ou de seus
submódulos `core.theory_interop.core`, `protocol`, `coord`,
`congruence_closure` e `bridges`).
:::

:::caution{title="Público-alvo"}
Se você está escrevendo código de aplicação, não precisa deste módulo.
Se você está construindo um provador de teoremas sobre Verum ou
integrando raciocinadores automatizados externos, continue lendo.
:::

## Organização dos módulos {#module-layout}

| Módulo | Operações |
|---|---|
| `core` | Carregar teorias, traduzir afirmações, verificar coerência e auditar dependências |
| `protocol` | Despachar requisições e codificar resultados JSON |
| `coord` | Resolver frameworks publicados para coordenadas |
| `congruence_closure` | Decidir igualdade entre termos com símbolos de função não interpretados |
| `bridges` | Traduzir entre representações de teorias suportadas |

## Pilha arquitetural {#architecture-stack}

`core.theory_interop` é a **camada de aplicação** de uma pilha matemática
muito maior sob [`math`](/pt-br/docs/stdlib/math). O chamador obtém uma
API de uma linha; a teoria das categorias fica fora do ponto de chamada.

A separação é deliberada. `core/math/` é o lar canônico dos
primitivos matemáticos e é reutilizável de qualquer lugar; este módulo é
a superfície restrita voltada ao usuário para interoperabilidade de teorias. Outros componentes
construídos sobre `core/math/` — verificação, metateoremas de corretude do núcleo,
lógica de separação — não pagam o custo de importação de um servidor JSON-RPC ou de um
registro de pontes.

```
Camada de aplicação de interoperabilidade de teorias (este módulo)
 ├── core.vr      — load_theory, translate, check_coherence, audit
 └── protocol.vr  — servidor JSON-RPC (theory/list, claim/translate, …)
        │
        ▼
Fundação matemática (core/math/)
 ├── epistemic.vr       — EpistemicStatus, Theory e cobertura finita de afirmações
 ├── infinity_topos.vr  — ∞-topos, descida, violações de coerência
 ├── kan_extension.vr   — Lan/Ran, categorias vírgula, obstrução
 ├── quantum_logic.vr   — estados epistêmicos quânticos, matrizes densidade
 ├── giry.vr            — mônada de Giry, oráculo LLM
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
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Tipos centrais {#core-types}

### Registro {#registry}

`new_registry()` retorna um registro vazio. `list_theories(&registry)` retorna
os nomes na ordem de carregamento. `find_theory(&registry, &name)` retorna uma entrada
emprestada quando esse nome está presente. `load_theory` retorna `None` para um nome vazio ou
já registrado. O próximo carregamento bem-sucedido recebe o próximo identificador (handle).

### `LoadedTheory` {#loadedtheory}

`handle()` identifica a entrada. `claim_count()` conta declarações e
`dependency_count()` conta arestas direcionadas individuais. `snapshot()` retorna
um grafo com posse para operações como propagação de status.

### Carregamento {#loading}

`Theory.new(name)` cria um grafo de afirmações nomeado e vazio. `add_claim(claim)`
aceita cada identificador de afirmação não vazio uma única vez. Os identificadores mantêm sua ordem
de inserção, o que define os índices usados em um mapeamento de afirmações. `add_dependency(source,
target)` registra uma aresta de uma afirmação conhecida para um pré-requisito. Ele recusa
alvos vazios e arestas duplicadas. Ele retém um alvo ausente para o auditor.

## Tradução {#translation}

### `TranslationResult` {#translationresult}

Cada alvo tem um lugar no resultado. `optimistic_rank(index)` retorna o
status mais forte entre as afirmações mapeadas para lá. `conservative_rank(index)`
retorna o mais fraco. Ambos retornam `None` se o alvo não tiver contribuição ou se
o índice estiver fora do intervalo. `target_count()` inclui alvos não mapeados.

Para um alvo mapeado, a obstrução é a distância absoluta entre os
níveis de status conservador e original, dividida pelo maior entre um e
o nível original, limitada a um. Um alvo não mapeado contribui com um.
`quality()` é igual a um menos a obstrução média. Um alvo vazio tem
qualidade um.

### Operações {#operations}

`translate(&source, &target, &mapping)` retorna `Some(result)` para uma função
parcial válida. Cada par conecta um índice de origem a um índice de destino.
Várias origens podem mapear para um destino. Uma origem repetida ou um índice fora do intervalo
retorna `None`.

`registry.translate_claims(&source_name, &target_name, &mapping)` também
registra a correspondência para verificações de coerência. Uma chamada bem-sucedida substitui a
correspondência anterior para aquele par ordenado. Um mapeamento inválido
mantém o registro anterior disponível.

## Coerência {#coherence}

### `CoherenceResult` {#coherenceresult}

`is_coherent(&result)` informa o veredito. `coherence_quality(&result)`
informa a qualidade global. Um resultado obstruído também expõe
`violation_count()` e `obstruction_severity()`.

### Operações {#operations-1}

`check_coherence(&registry, &pairs)` examina traduções registradas para
os pares ordenados de nomes de teoria fornecidos. Registros ausentes produzem violações.
Para um par componível, verifica se as afirmações mapeadas podem continuar para a
próxima teoria. Onde existe uma tradução direta, compara os alvos reais das
afirmações e o desvio entre as traduções direta e composta.

## Auditoria {#auditing}

`audit_theory(&mut theory)` propaga status pelo grafo de afirmações.
Uma afirmação com um pré-requisito mais fraco pode ser rebaixada. O resultado informa o
número de alterações de status, ciclos de dependência detectados e referências pendentes,
bem como contagens de afirmações e arestas. A operação RPC audita um instantâneo com posse.
`audit_meta()` audita o grafo integrado de três afirmações.

## Protocolo JSON-RPC (`protocol.vr`) {#json-rpc-protocol-protocol-vr}

### Tipos de envelope {#envelope-types}

Construa uma requisição com `JsonRpcRequest.new(id, method, params)`. O ID é
um inteiro e os parâmetros são texto de objeto JSON. A resposta preserva
o ID. Respostas bem-sucedidas carregam texto JSON em `result()`. Em caso de falha,
`error_code(&response)` retorna o código numérico.

### Registros de parâmetros tipados {#typed-parameter-records}

O decodificador lê um documento JSON completo e recusa chaves de objeto decodificadas
duplicadas. Um corpo de carregamento contém os arrays opcionais `claims` e `dependencies`.
Uma afirmação fornece seu `id` único, `claim_type`, texto `content`
e `status` usando os nomes das variantes de `core.math.epistemic`. Cada
dependência é um par de identificadores de afirmação. Um mapa de tradução contém pares
de índices inteiros. Uma requisição de coerência contém pares de nomes de teoria.
Um corpo ou array de pares também pode ser fornecido como uma string codificada em JSON.

### Servidor {#server}

`new_server()` retorna um servidor vazio. `handle_request(&mut server, request)`
(também reexportado na raiz do módulo guarda-chuva como `serve_request`)
consome uma requisição e retorna sua resposta. Uma afirmação, mapeamento ou
dependência malformada produz o erro `-32602` antes de o servidor publicar o novo estado.
Carregar um nome já existente também é um erro. Uma teoria desconhecida produz
`1001`. Uma requisição de coerência sem uma tradução registrada produz
`1002`. Métodos desconhecidos produzem `-32601`.

### Catálogo de métodos {#method-catalogue}

| Método | Parâmetros | Resultado |
|---|---|---|
| `theory/list` | Objeto | Nomes das teorias registradas em ordem de carregamento |
| `theory/load` | `name`, `body` | Nome registrado e identificador (handle) |
| `theory/audit` | `theory` | Contagens, alterações de status, contagens de ciclos e referências pendentes, saúde |
| `claim/translate` | `source`, `target`, `map` opcional | Contagens de extensão, obstrução média e máxima, qualidade |
| `theory/coherence` | `pairs` | Veredito de coerência e qualidade global ou severidade |
| `meta/audit` | Objeto | Resultado da auditoria integrada |

## Exemplo {#example}

Uma requisição de carregamento pode carregar um objeto JSON comum como seu corpo.

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Pontes entre frameworks (`bridges/`) {#cross-framework-bridges-bridges}

Traduções concretas entre frameworks externos nomeados. Cada
ponte é um artefato estrutural registrado com marcadores
`@framework(...)` e auditado por
`verum audit --bridge-discharge`.

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` — par de Morita {#bridges-owl2tohtt-vr-bridges-htttoowl2-vr-morita-pair}

O **par equivalente de Morita** entre OWL 2 Direct Semantics ↔ Higher Topos Theory.
A ponte direta (`owl2_to_htt.vr`) mapeia
cada operador OWL 2 para sua imagem categórica em HTT
(pré-feixes / monomorfismos / pares adjuntos / categorias de funtores);
a ponte inversa (`htt_to_owl2.vr`) mapeia cada imagem HTT de volta
à sua pré-imagem OWL 2. **31 marcadores em cada direção**, pareados
1 para 1.

**Entrada única no registro.** O par é registrado em
`bridges/mod.vr` como `MORITA_PAIR_OWL2_HTT`, consumindo o
registro unificado `MoritaBridgePair` que captura cada par de pontes
fornecido pelo Verum. Não há classificador `Fidelity` por ponte
nem módulo de ida e volta por ponte: a enumeração canônica
`TranslationVerdict` de `core.theory_interop.coord`
classifica cada par uniformemente, e um único axioma
`bridge_round_trip_property` sustenta a afirmação de corretude de cada par.

**Afirmação de corretude.** Tradução fiel conforme W3C OWL 2 Direct
Semantics §5.6 — nenhuma hipótese de mundo fechado é silenciosamente
injetada. A equivalência de Morita é estruturalmente garantida por meio do
pareamento unificado de marcadores e do único axioma
`bridge_round_trip_property` que sustenta cada par
registrado.

**Referências cruzadas:**

- [Verificação → integração OWL 2](/pt-br/docs/verification/owl2)
  — a pilha completa de OWL 2.
- [Livro de receitas → raciocínio OWL 2](/pt-br/docs/cookbook/owl2-reasoning)
  — demonstração ponta a ponta no estilo Pizza.
- [Pacote de framework `owl2_fs`](/pt-br/docs/verification/framework-axioms)
  — o inventário de axiomas de framework.

### `bridges/oc_dc_bridge.vr` {#bridges-ocdcbridge-vr}

A ponte opera sobre os registros `Articulation` e `Enactment` de
`core.action`. `translate(articulation)` cria uma efetivação contendo
a articulação fornecida. `inverse(enactment)` retorna essa articulação
armazenada, preservando seu framework, citação e linhagem.

`canonicalize(articulation)` retorna sua entrada. `decide_gauge_on_fragment`
compara articulações canonizadas e retorna um `GaugeDecision` construtivo
(`Equivalent { canonical_rep }` ou
`Distinct { left_normal, right_normal }`). O predicado de calibre
`gauge_verdict_for(&left, &right)` aceita duas articulações e retorna
`GaugeVerdict.SemiDecidable` para cada par. O módulo também define os
registros testemunha `RoundTripCertificate`, `Sigma1Certificate` e
`UndecidabilityReduction`, juntamente com os axiomas do framework Diakrisis sobre
esses tipos. `bridges/mod.vr` registra tanto `MORITA_PAIR_OC_DC` quanto
`MORITA_PAIR_OWL2_HTT` em `registered_morita_pairs()`.

---

## Coordenada MSFS (`coord.vr`) {#msfs-coordinate-coord-vr}

`coord_of(articulation)` retorna um `MsfsCoord` contendo o nome de seu framework,
um ordinal ν e o booleano τ. Um τ verdadeiro é interpretado como intensional
e um τ falso é interpretado como extensional. O nome do framework determina a
coordenada. Duas articulações com o mesmo framework e citações diferentes
têm a mesma coordenada.

| Framework | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | extensional |
| `petz_classification` | 2 | extensional |
| `arnold_catastrophe` | 2 | intensional |
| `owl2_fs` | 1 | intensional |
| `lurie_htt` | ω | intensional |
| `connes_reconstruction` | ω | extensional |
| `baez_dolan` | ω + 1 | intensional |
| `schreiber_dcct` | ω + 2 | intensional |
| Qualquer outro nome de framework | 0 | intensional |

`Ordinal` armazena um coeficiente inteiro de ω e um deslocamento finito.
`ord_omega_times_plus(n, k)` constrói ω·n + k. `ord_lt` compara primeiro o
coeficiente e depois o deslocamento. `theorem_coord` mantém os nomes dos frameworks
na ordem de entrada e toma o maior ordinal. Seu τ é intensional
quando toda entrada é intensional. Uma entrada vazia tem ordinal zero e um
τ intensional.

`verdict_of(obstruction)` classifica a tradução por sua pontuação de obstrução.
`verdict_admits` aceita os quatro primeiros vereditos da tabela.

| Obstrução | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| Acima de 0 até 0.05 | `Strong` |
| Acima de 0.05 até 0.20 | `Moderate` |
| Acima de 0.20 até 0.50 | `Weak` |
| Acima de 0.50 | `Untranslatable` |

---

## Fechamento por congruência (`congruence_closure.vr`) {#congruence-closure-congruenceclosure-vr}

Um mecanismo de fechamento por congruência baseado em union-find para o fragmento de igualdade
de teorias importadas. Usado pelo caminho de reprodução de provas quando
a base confiável precisa reconhecer igualdades estruturais extraídas
do objeto de prova do provador externo. A implementação é
o E-grafo padrão no estilo Nelson-Oppen com representantes de
quociente.

---

## Status {#status}

| Arquivo | Status | Observações |
|---|---|---|
| `core.vr` | **undocumented** | carga completa / translate / check_coherence / audit — sem suíte de conformidade em `core-tests/` |
| `protocol.vr` | **undocumented** | seis métodos JSON-RPC (`theory/list`, `theory/load`, `theory/audit`, `claim/translate`, `theory/coherence`, `meta/audit`) — sem suíte de conformidade em `core-tests/` |
| `congruence_closure.vr` | **undocumented** | union-find + regra de congruência + saturação — sem suíte de conformidade em `core-tests/` |
| `coord.vr` | **unverified** | registro completo + resolvedor de coordenadas ordinais — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **complete** / misto | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) cobre `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` e `registered_morita_pairs()`; `htt_to_owl2` cobre o fragmento decidível em DL sem ∞-grupoides |

## Veja também {#see-also}

- **[math → infinity_topos](/pt-br/docs/stdlib/math)** — as construções
  subjacentes de ∞-topos.
- **[math → kan_extension](/pt-br/docs/stdlib/math)** — tradução funtorial
  preservadora de teoremas.
- **[proof](/pt-br/docs/stdlib/proof)** — certificados de prova para teoremas
  traduzidos.
- **[Verificação → provas](/pt-br/docs/verification/proofs)** — como
  teoremas traduzidos por interoperabilidade tornam-se declarações `theorem` em Verum.
- **[Verificação → coord MSFS](/pt-br/docs/verification/msfs-coord)** —
  o mecanismo operacional de consistência de coordenadas.
- **[Verificação → OWL 2](/pt-br/docs/verification/owl2)** — o lado
  OWL 2 da ponte `owl2_to_htt`.
- **[Verificação → actic-dual](/pt-br/docs/verification/actic-dual)** —
  a dualidade AC/OC que a `oc_dc_bridge` realiza.
