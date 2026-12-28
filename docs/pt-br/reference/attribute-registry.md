---
sidebar_position: 4
title: Registro de Atributos
description: "Referência completa dos atributos de declaração do Verum, alvos válidos, argumentos e regras de validação."
locale: "pt-br"
canonicalId: "reference/attribute-registry"
canonicalSha256: "f23ee3426830ea74"
slug: "/pt-br/docs/reference/attribute-registry"
---

# Registro de Atributos {#attribute-registry}

Todos os atributos de declaração padrão, organizados por finalidade. Cada tabela
lista a grafia do atributo, seus alvos válidos e sua semântica.

Os atributos de declaração são validados pelo validador de atributos do parser
(`crates/verum_fast_parser/src/attr_validation.rs`) e pelo registro padrão de
atributos (`crates/verum_types/src/attr/standard.rs`). Todo atributo em
`standard.rs` é reconhecido por `attr_validation.rs`, juntamente com atributos de
especificação consumidos pelo compilador e o prefixo `@builtin_*`.

:::caution{title="Códigos de validação de atributos e nomes não registrados"}

O validador do parser emite quatro códigos de diagnóstico para atributos de
declaração:

| Código | Significado |
|--------|-------------|
| `W0400` | Atributo desconhecido (aceito como aviso no-op no modo padrão). |
| `W0401` | Atributo válido colocado em um alvo não suportado (por exemplo, `@inline` em um campo ou `@value` em uma função). |
| `W0402` | Par de atributos conflitantes em um mesmo item (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`), ou atributo desconhecido rejeitado no modo estrito (`allow_unknown = false`). |
| `W0403` | Atributo não repetível duplicado (`@inline`, `@cold`, `@hot`, `@repr`, `@derive`, `@verify`, `@specialize`, `@align`, `@packed`, `@optimize`, `@test`, `@bench`, `@ignore`, `@profile`, `@feature`). |

Além disso, `@repr` em uma função é rejeitado incondicionalmente como erro de
compilação durante a validação de alvos do pipeline
(`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`,
invocada a partir de `phase_type_check`).

**Atributos atualmente não registrados (emitem `W0400`):** os nomes a seguir
estão documentados como anotações em nível de design ou não suportadas e **não**
estão registrados em `attr_validation.rs`:

- `@cap` — não suportado como anotação de autorização integrada (veja
  [capacidades](/pt-br/docs/stdlib/security/capabilities)).
- `@fuzz` — anotação de fuzz-harness da VCS (não consta na tabela de atributos do compilador).
- `@requires_runtime` — marcador não registrado de dependência de recurso de runtime (não implementado; emite `W0400` no código-fonte).
- `@tactic` — táticas de prova são declaradas por meio de sintaxe de tática, e não de um atributo.
- `@vbc_direct_lowering` — marcador interno de abaixamento (*lowering*), não é um atributo registrado de código-fonte.

**Convenções de nomenclatura do Verum:** o Verum declara macros com `meta fn`,
`meta name(...) { ... }`, `@derive_macro("Name")`, `@tagged_literal("tag")` e
`@interpolation_handler("name")` — todos devidamente registrados. Use as grafias
canônicas `@noreturn`, `@offset(N)` e `@ignore`.

:::

## Início rápido {#quick-start}

Combine `@derive(Clone, PartialEq, Eq)`, `@repr(C)` e `@inline(always)` em um
registro e auxiliar verificados pelo registro de atributos:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## Derive {#derive}

| Atributo | Alvo | Resultado |
| --- | --- | --- |
| `@derive(Clone)` | Tipo de valor nominal | Reconstrói o valor usando as operações declaradas de seus componentes. |
| `@clone(copy)` | Campo nomeado de um tipo que deriva `Clone` | Copia exatamente o valor armazenado. Requer `Copy` em seu portador e preserva o refinamento declarado do campo. |
| `@derive(PartialEq)` | Tipo de valor nominal | Gera uma comparação estrutural usando as implementações dos campos. |
| `@derive(Eq)` | Tipo de valor nominal | Gera comparação estrutural e requer `Eq` em seus componentes. |
| `@derive(Hash)` | Tipo de valor nominal | Calcula o hash dos campos e do discriminador ativo para tipos soma. |
| `@derive(Ord)` | Registro de projeto não vazio | Gera comparação lexicográfica. A biblioteca padrão fornece `PartialOrd` por meio de sua implementação genérica (*blanket implementation*) para `Ord`. |
| `@derive(Default)` | Registro de projeto não vazio | Constrói o registro a partir dos valores padrão dos tipos de seus campos. |

Uma derivação não suportada em um projeto produz `W0507`. Um tipo que exija
`Copy`, serialização, exibição ou um *builder* precisa de uma implementação
explícita do contrato correspondente, a menos que seja gerado por um gerador de
derivação registrado por ferramenta. Veja
[implementações derivadas de protocolos](/pt-br/docs/language/meta/derives).

## Layout {#layout}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@repr(C)` | type | layout compatível com C, sem reordenação de campos |
| `@repr(transparent)` | type (um campo) | layout idêntico ao do campo interno |
| `@repr(align(N))` | type | força alinhamento para `N` bytes |
| `@repr(packed)` | type | sem preenchimento (*padding*) entre campos |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | tipo soma | seleciona a largura do discriminante (tipos com sinal `Int8`..`Int64`, `Byte`, `USize`/`ISize` e apelidos em minúsculas como `u8`..`u64` também são aceitos) |
| `@align(N)` | type, field | força alinhamento para `N` bytes |
| `@packed` | type | remove o preenchimento entre campos (conflita com `@bitfield`) |
| `@bitfield` | type | declara um contêiner empacotado de campos de bits (conflita com `@repr` e `@packed`) |
| `@bits(N)` | field | especifica a largura em bits `N` para um campo em um tipo `@bitfield` |
| `@offset(N)` | field | especifica o deslocamento explícito em bits `N` em um layout `@bitfield` esparso |
| `@endian(big \| little \| native)` | type, field | especifica a ordem dos bytes para campos de bits multibyte e serialização |
| `@register_block` | type | marca um bloco de registradores de hardware mapeado em memória |
| `@used` | static, const | impede a eliminação de código morto do símbolo |

A [consulta de layout de tipo](/pt-br/docs/language/type-properties) pode derivar
o tamanho e o alinhamento de um tipo soma com dados em todas as variantes para
uma única representação sem sinal de 8, 16 ou 32 bits. O primeiro campo começa
no próximo limite de oito bytes.

## Verificação {#verification}

O atributo `@verify` recebe uma **estratégia semântica** — o resolvedor
subjacente (adaptador único, portfólio, …) é um detalhe de implementação
escolhido pelo roteador de capacidades. As estratégias são organizadas em uma
escada estritamente monótona de ordinais-ν; veja
**[verificação → verificação gradual](../verification/gradual-verification.md)**
para a escada completa e sua semântica operacional.

O conjunto completo admitido pela gramática:

| Atributo | Alvos | ordinal-ν | Semântica |
|-----------|-------|:---------:|-----------|
| `@verify(runtime)` | fn, type | 0 | apenas verificação por asserção em tempo de execução; sem prova formal |
| `@verify(static)` | fn, type | 1 | apenas verificação estática em nível de tipos |
| `@verify(fast)` | fn, type | 2 | otimiza para verificação rápida (roteador de capacidades com limite de tempo reduzido); pode sacrificar completude em objetivos difíceis |
| `@verify(complexity_typed)` | fn, type | < ω (n) | verificação de aritmética limitada (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); tempo polinomial; orçamento de CI ≤ 30 s. Use para protocolos criptográficos, tempo real, sistemas embarcados |
| `@verify(formal)` | fn, type | ω | verificação SMT completa com a estratégia padrão (padrão recomendado para produção) |
| `@verify(proof)` | fn, type | ω + 1 | bloco de táticas fornecido pelo usuário; o núcleo reverifica. Domina SMT e admite indução. Use para teoremas / lemas fundamentais |
| `@verify(thorough)` | fn, type | ω · 2 | completude máxima; corrida em portfólio com tempo limite estendido; `decreases` / `invariant` / `frame` obrigatórios |
| `@verify(reliable)` | fn, type | ω · 2 + 1 | `thorough` + concordância entre resolvedores: dois adaptadores independentes devem retornar UNSAT; qualquer discordância → UNKNOWN |
| `@verify(certified)` | fn, type | ω · 2 + 2 | `reliable` + materialização de certificado, reverificação pelo núcleo, exportação multiformato — exigido para exportação `.verum-cert` (Coq / Lean / Dedukti / Metamath) |
| `@verify(coherent_static)` | fn, type | ω · 2 + 3 | coerência operacional fraca — α-cert + afirmação simbólica ε; polinomial em `\|P\|·\|φ\|`; CI ≤ 60 s |
| `@verify(coherent_runtime)` | fn, type | ω · 2 + 4 | coerência operacional híbrida — α-cert + monitor ε em tempo de execução; limitado por rastro; CI ≤ 5 min |
| `@verify(coherent)` | fn, type | ω · 2 + 5 | coerência operacional estrita — verificação bidirecional α/ε; exponencial simples; CI ≤ 30 min. Use para código crítico de segurança que exija coerência operacional completa |
| `@verify(synthesize)` | fn, type | ≤ ω · 3 + 1 | modo de síntese — gera um termo que satisfaz a especificação em vez de verificá-lo; o roteador de capacidades despacha para um adaptador com suporte a síntese (baseado em SyGuS) |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | marca uma declaração como um axioma confiável emprestado de um framework externo. Exibido por `verum audit --framework-axioms`. |
| `@framework_translate(src, dst, "citation")` | axiom, theorem, lemma | — | citação de ponte de tradução entre frameworks. |

Múltiplas estratégias podem ser encadeadas (`@verify([proof, static, runtime])`)
para expressar uma *cadeia de fallback* de verificação — a primeira estratégia
bem-sucedida vence; as estratégias posteriores servem como rede de segurança
para obrigações que estratégias anteriores não conseguiram descarregar. As
cadeias são escritas da esquerda para a mais confiável; a escada de estratégias
no lado do núcleo impõe monotonicidade estrita, de modo que
`@verify([runtime, proof])` é rejeitado como uma cadeia malformada.

## Segurança {#safety}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@trusted` | fn | marca a função como verificada como segura apesar de operações inseguras (rastreada por auditoria) |
| `@unsafe_fn` | fn | marca a função como exigindo um contexto `unsafe` |
| `@must_use` / `@must_use("msg")` | fn, type | emite aviso se o valor de retorno não for utilizado |
| `@must_consume` | type | apelido para `type linear` — o valor deve ser consumido exatamente uma vez |
| `@must_handle` | type | tipo de erro/resultado que os chamadores devem tratar |
| `@noescape` | param | restringe um empréstimo de parâmetro gerenciado à chamada síncrona |
| `@unreachable` | braço de match, expr | documenta que este caminho de código é inalcançável |
| `@pure` | fn | apelido de atributo declarando ausência de efeitos colaterais (prefira o modificador `pure fn`) |
| `@deterministic_fp` | fn | semântica de ponto flutuante reproduzível bit a bit. Trava o modo de arredondamento para round-to-nearest-even; proíbe contração FMA; restringe chamadas libm a `core.math.ieee754_deterministic`. Padrão emite aviso em chamador não determinístico. |
| `@deterministic_fp(strict)` | fn | modo estrito: qualquer chamada a uma função não `deterministic_fp` é um erro de compilação em vez de um aviso. |
| `@constant_time` | fn | marca o caminho de código criptográfico como de tempo constante |

Observação: o status de função pura usa canonicamente o modificador de
palavra-chave **`pure fn`** na assinatura da função (rastreado por
`verum_types::computational_properties` em tempo de compilação com sobrecarga
zero em tempo de execução), em vez de `@pure`. Veja
**[linguagem → atributos](/pt-br/docs/language/attributes)**.

## Extração de programas {#program-extraction}

Os atributos `@extract*` marcam provas construtivas e teoremas para
**extração de programas** por `verum extract`: o arquivo emitido contém o
*conteúdo computacional* da função na linguagem-alvo escolhida. Isso difere de
`verum export`, que emite *certificados de prova* para reverificação por um
provador externo.

### Gramática de argumentos {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

O argumento nomeado `realize=` faz um atalho no caminho de síntese de corpo —
o emissor gera um invólucro fino que delega para a função nativa nomeada. Isso
preserva a assinatura de superfície verificada enquanto vincula o esqueleto
extraído a uma primitiva de runtime escrita manualmente (stub criptográfico,
invólucro de intrínseca, syscall externa).

### Tabela de atributos {#attribute-table}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@extract` | fn, theorem, lemma, corollary | extrai como um programa executável no alvo padrão (`verum`). |
| `@extract(<target>)` | mesmo | extrai para `verum` \| `ocaml` \| `lean` \| `coq`. |
| `@extract(realize="fn")` | mesmo | vincula a superfície verificada à função nativa `fn` em vez de sintetizar. Alvo padrão = `verum`. |
| `@extract(<target>, realize="fn")` | mesmo | alvo explícito + vinculação nativa combinados. |
| `@extract_witness` | theorem | emite apenas a testemunha existencial de uma prova construtiva de existência; a obrigação de prova é descarregada na escada de verificação do Verum, e não reemitida. |
| `@extract_witness(<target>)` | theorem | o mesmo com alvo explícito. |
| `@extract_witness(realize="fn")` | theorem | vinculação de testemunha a uma função nativa. |
| `@extract_witness(<target>, realize="fn")` | theorem | combinação completa. |
| `@extract_contract` | fn com tipo de refinamento | preserva o refinamento como uma verificação de contrato em tempo de execução no código extraído. |
| `@extract_contract(<target>)` | mesmo | com alvo explícito. |
| `@extract_contract(realize="fn")` | mesmo | invólucro de contrato vinculado a uma primitiva nativa. |
| `@extract_contract(<target>, realize="fn")` | mesmo | combinação completa. |

Uma única declaração pode carregar vários atributos `@extract*` — cada um
deles emite um arquivo separado no diretório do respectivo alvo.

### Caminhos de saída {#output-paths}

`verum extract` grava um arquivo por par (declaração, alvo):

| Alvo | Caminho | Reverificável por |
|------|---------|-------------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

Substitua o diretório pai com `verum extract --output <dir>`.

### Exemplos {#examples}

```verum
// Extração padrão em Verum — reverificável por `verum check`.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Extração em OCaml com corpo completo.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// Extração apenas da testemunha (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// Extração com preservação de contrato através de uma fronteira FFI.
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// Vincula uma especificação verificada a um invólucro de intrínseca de runtime.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Alvo Coq + vinculação nativa combinados.
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// Implantação multialvo de uma mesma definição verificada.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

Para o guia completo — matriz de cobertura, trilha de auditoria, armadilhas
comuns e integração com o pipeline de compilação — veja
**[Verificação → Extração de programas](/pt-br/docs/verification/program-extraction)**.

Padrões em nível de projeto e substituições por módulo ficam na seção
`[verify]` do `verum.toml` — veja
**[referência → verum.toml](/pt-br/docs/reference/verum-toml#verify-formal-verification)**.

## FFI e plataforma {#ffi-and-platform}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@extern("C")` | fn, bloco extern | ligação C (*C linkage*) |
| `@extern("C", calling_convention = "X")` | fn | substitui a convenção de chamada |
| `@export` / `@export("C")` | fn | exporta símbolo para FFI |
| `@import(from = "lib", name = "sym")` | fn | importa símbolo externo |
| `@link(name = "lib", kind = static \| dylib)` | module | vincula uma biblioteca externa |
| `@calling_convention(C \| stdcall \| ...)` | fn | especifica a convenção de chamada da função |
| `@no_mangle` | fn, static | preserva o nome do símbolo para ligação |
| `@link_name("name")` | fn | substitui o nome do símbolo no vinculador |
| `@link_section("name")` | fn | coloca o símbolo em uma seção ELF / Mach-O / PE nomeada |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | item ffi | transferência de propriedade na fronteira |
| `@ownership(borrow)` / `@ownership(shared)` | item ffi | propriedade emprestada ou compartilhada através da fronteira |
| `@console` | `fn main` | Windows PE `/SUBSYSTEM:CONSOLE` (padrão; ignorado fora do Windows) |
| `@gui` | `fn main` | Windows PE `/SUBSYSTEM:WINDOWS` (sem janela de console; ignorado fora do Windows) |

## Alvo, despacho e concorrência {#target-dispatch-and-concurrency}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@device(cpu)` | fn | executa na CPU (padrão) |
| `@device(gpu)` | fn | roteia pelo abaixamento para GPU |
| `@kernel` | fn | marca como kernel de GPU com semântica de lançamento de kernel |
| `@differentiable(wrt = "x, y", mode = ...)` | fn | habilita diferenciação automática (experimental) |
| `@thread_local` | static, const | armazenamento por thread |
| `@lock_level(level = N)` | type | declara o nível de ordenação de travas (*locks*) para prevenção de deadlock |
| `@deadlock_detection(enabled = ..., timeout = ...)` | fn, module | habilita detecção de deadlock em tempo de execução |
| `@naked` | fn | omite prólogo e epílogo da função (apenas trampolins em assembly) |
| `@interrupt` | fn | marca um manipulador de interrupção |
| `@intrinsic("name")` | fn | vincula a declaração a uma intrínseca VBC fornecida pelo compilador |

## Otimização {#optimisation}

### Inlining {#inlining}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@inline` | fn | sugere *inlining* (o compilador decide — equivalente a `@inline(suggest)`) |
| `@inline(always)` | fn | força *inlining* em todos os locais de chamada |
| `@inline(never)` | fn | proíbe *inlining* (para caminhos de erro frios) |
| `@inline(release)` | fn | faz *inlining* apenas em compilações de lançamento (*release*); tratado como `suggest` em compilações de depuração |
| `@hot` | fn | marca como caminho quente; favorece otimização / layout (conflita com `@cold`) |
| `@cold` | fn | marca como caminho frio; desfavorece otimização / layout (conflita com `@hot` e `@inline`) |
| `@likely` | expr, braço de match | dica de predição de desvio — provavelmente tomado (conflita com `@unlikely`) |
| `@unlikely` | expr, braço de match | dica de predição de desvio — provavelmente não tomado (conflita com `@likely`) |

### Laços e vetorização {#loops-vectorisation}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@unroll(N)` | loop | desenrola o laço por `N` iterações (conflita com `@no_unroll`) |
| `@unroll(full)` | loop | desenrola o laço completamente |
| `@no_unroll` | loop | impede o desenrolamento do laço (conflita com `@unroll`) |
| `@vectorize` | loop, fn | habilita autovetorização (padrão — equivalente a `@vectorize(auto)`) |
| `@vectorize(force)` | loop, fn | força vetorização; emite diagnóstico se o laço não puder ser vetorizado |
| `@vectorize(width: N)` | loop, fn | dica opcional de largura SIMD (ex.: 4, 8, 16); ortogonal ao modo |
| `@simd` / `@simd(prefer)` / `@simd(never)` | loop, fn | apelido de vetorização SIMD para `@vectorize` |
| `@no_vectorize` | loop, fn | desabilita vetorização completamente (conflita com `@vectorize`) |
| `@no_alias` | loop, fn, param | declara que os ponteiros não possuem *aliasing* |
| `@ivdep` | loop | declara ausência de dependências de dados entre iterações |
| `@parallel` | loop | marca para execução paralela do laço |
| `@reduce(op)` | loop | declara um operador de redução (`add`, `multiply`, `min`, `max`, `bitand`, `bitor`, `bitxor`, `and`, `or`, ou os tokens de operador correspondentes) |
| `@prefetch(access = read \| write, locality = N)` | stmt, expr | dica de pré-busca em cache; `locality` é 0–3 (0 = *streaming*; 3 = alta localidade temporal) |
| `@assume(expr)` | stmt, expr | fornece um predicado de suposição para otimização |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | declara o padrão de acesso para otimizações de layout / pré-busca |

### Geração de código {#code-generation}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@optimize(none \| size \| speed \| balanced)` | fn, module | substitui o nível de otimização |
| `@multiversion` | fn | emite múltiplas versões para despacho por recursos de CPU |
| `@cpu_dispatch(features)` | fn | tabela de despacho por recurso de alvo |
| `@target_cpu("name")` | fn, module | direciona para uma CPU específica (ex.: `"native"`, `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | fn | habilita ou desabilita recursos específicos de CPU |
| `@black_box` | expr | barreira de otimização que impede dobramento de constantes através de um valor de benchmark |
| `@optimize_barrier` | stmt | impede reordenação pelo compilador através de uma instrução |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | força avaliação em tempo de compilação / dobramento / propagação |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | semântica de ponto flutuante reproduzível bit a bit — veja [Segurança](#safety) |

### LTO e ligação {#lto-linkage}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@no_lto` | fn, module | exclui da otimização em tempo de ligação (*LTO*) |
| `@lto(always)` | fn, module | força LTO mesmo em compilações de depuração |
| `@lto(thin)` | fn, module | usa Thin LTO para esta unidade |
| `@visibility(hidden \| default \| protected)` | fn | visibilidade de símbolo |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn | ligação granular (`weak` / `linkonce*` / `common` mesclam duplicatas) |
| `@weak` | fn | atalho para `@linkage(weak)` |
| `@noreturn` | fn | a função nunca retorna (entra em pânico, aborta ou entra em laço infinito) |
| `@section("name")` | fn | coloca o símbolo em uma seção nomeada do vinculador |

### PGO (otimização guiada por perfil) e controle de módulo {#pgo-profile-guided-optimisation-and-module-control}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@profile(application \| systems \| research)` | module | declara o perfil de linguagem do módulo |
| `@feature(enable: ["..."])` | module | habilita recursos opcionais da linguagem para o módulo |
| `@no_implicit_prelude` | module | desabilita importações implícitas do prelúdio |
| `@frequency(N)` | fn | chamadas esperadas por segundo fornecidas manualmente quando não há dados de PGO disponíveis |
| `@branch_probability(P)` | expr, braço de match | probabilidade de desvio tomado fornecida manualmente (`0.0`–`1.0`) |

### Disciplina de níveis {#tier-discipline}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@llvm_only` / `@llvm_only(reason = "...")` | fn | a função não pode rodar no interpretador VBC de Nível 0; `--tier=interpret` rejeita chamadas que a alcancem |
| `@vbc_direct_lowering` | fn (intrínseca) | marcador interno não registrado (não é um atributo voltado ao usuário; emite `W0400` no código-fonte) |
| `@requires_runtime` | fn | marcador não registrado (não implementado; emite `W0400` no código-fonte) |

## Testes {#testing}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@test` | fn (sem args) | registra como teste unitário; passa se e somente se retornar sem entrar em pânico |
| `@property` | fn (parâmetros tipados) | teste baseado em propriedades — o executor fornece entradas aleatórias (padrão 256) e encolhe em caso de falha. Veja **[Ferramentas → Testes baseados em propriedades](/pt-br/docs/tooling/property-testing)**. |
| `@property(runs = N)` | fn | substitui a contagem de iterações por propriedade (inteiro positivo). |
| `@property(seed = 0x…)` | fn | fixa uma única semente determinística para CI ou reprodução. |
| `@test_case(args…)` | fn (parâmetros posicionais) | parametriza um teste. Repetir o atributo expande em casos de teste separados que aceitam literais `Int`, `Bool`, `Text` e `Float`. |
| `@ignore` / `@ignore("reason")` | fn | ignora em execuções normais; reabilita com `--include-ignored` ou `--ignored`. |
| `@should_panic` / `@should_panic(expected = "...")` | fn | o teste passa apenas se entrar em pânico (opcionalmente correspondendo à substring da mensagem). |
| `@bench` / `@bench(group)` | fn | registra como benchmark — veja **[Ferramentas → Benchmarks](/pt-br/docs/tooling/testing#benchmarking)**. |
| `@fuzz` | fn | marcador de fuzz-harness da VCS (não registrado no validador do parser; emite `W0400`). |

## Compilação condicional {#conditional-compilation}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@cfg(feature = "X")` | qualquer | inclui se o recurso `X` estiver habilitado |
| `@cfg(target_os = "X")` | qualquer | guarda de sistema operacional alvo (`"linux"`, `"macos"`, `"windows"`, …) |
| `@cfg(target_arch = "X")` | qualquer | guarda de arquitetura alvo (`"x86_64"`, `"aarch64"`, …) |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | qualquer | guarda de compilação de depuração ou teste |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | qualquer | combinadores de predicados booleanos |

## Parâmetros, serialização e validação {#parameters-serialization-and-validation}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@unused` | param, field, item | silencia avisos de não utilizado |
| `@must_use` | fn, type | emite aviso se o resultado for descartado |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | type, field | restrições de validação |
| `@range(min = X, max = Y)` | field | restrição de intervalo numérico |
| `@length(min = N, max = N, exact = N)` | field | restrição de comprimento de texto ou coleção |
| `@pattern("regex")` | field | restrição por expressão regular |
| `@custom(validator_path)` | type, field | função validadora personalizada |
| `@serialize(rename = "...", as = ..., with = path)` | type, field, variant | personaliza a serialização |
| `@deserialize(rename = "...", default = ..., with = path)` | type, field | personaliza a desserialização |
| `@skip_serialize` | field | exclui o campo da serialização |
| `@skip_deserialize` | field | exclui o campo da desserialização |
| `@rename(name = "...")` | field, variant | nome serializado alternativo |
| `@flatten` | field | embute campos aninhados durante a serialização |
| `@default` / `@default(expr)` | field, variant | valor padrão quando ausente durante a desserialização |
| `@flag("-x")` / `@positional` | field | marcadores de argumento de linha de comando de `ShellRender` |

## Registro no metasistema {#meta-system-registration}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@derive_macro("Name")` | `meta fn` | registra um manipulador personalizado de macro de derivação |
| `@tagged_literal("tag")` | `meta fn` | registra um manipulador de literal marcado em tempo de compilação (`tag#"..."`) |
| `@interpolation_handler("name")` | `meta fn` | registra um manipulador seguro de interpolação de string (`name"..."`) |
| `@const_eval` | fn | força avaliação em tempo de compilação |
| `@llvm_only` | fn | não pode rodar no interpretador VBC |

## Documentação {#documentation}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@doc("...")` | qualquer (repetível) | comentário de documentação (`///` dessugara para `@doc`) |
| `@deprecated(since = "...", use = "...", reason = "...")` | qualquer | marca o item como obsoleto |
| `@experimental` | qualquer | marca a API como experimental / instável |
| `@todo` / `@todo("...")` | qualquer (repetível) | marca implementação incompleta |

## Protocolos e diversos {#protocols-and-miscellaneous}

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@std` / `@std(Group)` | fn | provimento automático de contexto padrão |
| `@specialize` / `@specialize(negative = ..., rank = N)` | impl | especialização de implementação de protocolo |
| `@marker` | protocol | marca o protocolo como protocolo marcador (sem métodos) |
| `@auto` | protocol | implementa automaticamente o protocolo para tipos qualificáveis |
| `@sealed` | protocol, type | impede implementações ou extensões externas |
| `@prototype` | fn, module | habilita inferência de tipos relaxada para prototipagem rápida |
| `@internal` | qualquer | apenas interno (excluído da documentação gerada) |
| `@universe_poly` | fn, type | marca a declaração como polimórfica em universo |
| `@sync_cleanup` | type | semântica de limpeza síncrona |
| `@cap(name = "X", domain = "Y")` | fn | não registrado / não suportado como anotação de autorização integrada; veja [limitações de capacidades](/pt-br/docs/stdlib/security/capabilities). |

## Supressão e promoção de lints {#lint-suppression-promotion}

Substituições de severidade no código-fonte para `verum lint`. O primeiro
argumento é o nome da regra (correspondendo às chaves de `[lint.severity]`);
`reason = "..."` é opcional e recomendado.

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@allow("rule", reason = "...")` | qualquer (repetível) | suprime diagnósticos da regra nomeada dentro do intervalo do item |
| `@deny("rule")` | qualquer (repetível) | força a regra nomeada para **erro** dentro do intervalo do item |
| `@warn("rule")` | qualquer (repetível) | força a regra nomeada para **aviso** |

Exemplos:

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

Em caso de sobreposição, vence a supressão mais específica (menor intervalo no
código-fonte); atributos no código-fonte sempre prevalecem sobre
`[lint.severity]` e sinalizadores da CLI. Veja
**[Referência → Configuração de lints → pilha de precedência](/pt-br/docs/reference/lint-configuration#precedence-stack)**.

## Atributos consultivos de Diakrisis {#diakrisis-advisory-attributes}

Estes atributos anotam funções, teoremas e tipos ao longo dos eixos
fundacionais de Diakrisis. Eles são *consultivos* — o compilador os aceita sem
despacho fixo em código, e a análise semântica reside em
`core/meta/diakrisis_attrs.vr` para que ferramentas posteriores (auditoria, IDE,
escadas de verificação) possam inspecioná-los.

Observe que `@effect(<kind>)` aqui é um classificador consultivo de Diakrisis —
ele é separado das **propriedades computacionais** inferidas do Verum
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) e dos **contextos** em tempo de
execução (`using [...]`).

| Atributo | Alvos | Semântica |
|-----------|-------|-----------|
| `@effect(<kind>)` | fn, theorem | Classificador consultivo de Diakrisis. Tipos: `pure` \| `io` \| `state` \| `async` \| `exception` (apelido `exn`) \| `nondet` (apelido `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | type | Nível (∞,∞)-categórico: inteiro \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | Coordenada de ponto fixo ε + orçamento de aproximação em profundidade finita. |
| `@ludic_design` | type, value | marca um valor como um design lúdico (árvore de prova avaliada preguiçosamente). |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | fn, theorem | limite de passos de eliminação de corte (padrão 1000). |

Exemplos:

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### Leitura de atributos consultivos {#reading-advisory-attributes}

Leia o nome e o intervalo de código-fonte por meio de `Attribute.name()` e
`Attribute.span()`. `first_arg()` e `get_arg(index)` emprestam argumentos na
ordem do código-fonte. Um argumento ausente, um índice negativo ou um índice
além do fim retorna `Maybe.None`. `AttributeArg.is_named()` distingue
argumentos nomeados de posicionais. `has_name(name)`, `as_ident()`,
`as_string()` e `as_int()` verificam o nome e o tipo de valor do argumento.

`get_named_arg(name)` empresta o primeiro argumento correspondente.
`named_args()` e `positional_args()` preservam a ordem do código-fonte,
incluindo duplicatas. `as_key_values()` retorna nomes próprios e valores
emprestados; `into_key_values()` consome o atributo para produzir pares
chave-valor próprios. Ambos preservam nomes duplicados e omitem entradas
posicionais.

`as_ident_list()` copia valores identificadores de argumentos posicionais e
nomeados na ordem do código-fonte, ignorando literais de string e números.

Os analisadores consultivos em `core.meta.diakrisis_attrs` (`parse_effect_attr`,
`parse_infinity_category`, `parse_autopoietic`, `parse_ludic_design`,
`parse_cut_elimination`) preservam o intervalo de código-fonte fornecido. Por
exemplo, um identificador `ExN` passado a `parse_effect_attr` produz
`DiakrisisEffectKind.Exception`, enquanto um literal de string com a mesma
grafia produz `Maybe.None`. Leia os valores validados com `kind()`, `level()`,
`epsilon()` e `depth()`, ou `bound()`.

## Atributos personalizados {#custom-attributes}

Manipuladores em tempo de compilação definidos pelo usuário são escritos com
`meta fn` e registrados com `@derive_macro("Name")`, `@tagged_literal("tag")`
ou `@interpolation_handler("name")` (veja
**[Linguagem → metaprogramação](/pt-br/docs/language/meta/overview)**).
Classificadores consultivos também podem ser analisados diretamente a partir de
valores `Attribute` usando `core.meta.attribute`, exatamente como faz
`core.meta.diakrisis_attrs`.

## Veja também {#see-also}

- **[Linguagem → atributos](/pt-br/docs/language/attributes)** — guia em nível
  de uso.
- **[Linguagem → metaprogramação](/pt-br/docs/language/meta/overview)** —
  como escrever funções meta e manipuladores.
- **[Referência → funções meta](/pt-br/docs/reference/meta-functions)** —
  funções `@name(...)` em posição de expressão.
- **[Referência → gramática](/pt-br/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** —
  produções gramaticais de atributos.
