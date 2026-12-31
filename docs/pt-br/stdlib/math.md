---
sidebar_position: 1
title: math
description: "Pilha matemática em camadas — libm, álgebra linear, cálculo, tensores, diferenciação automática, redes neurais, SSM, agentes e matemática pura."
status: partial
status_detail: "Testes de conformidade do interpretador passam para core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata} (complete), enquanto subárvores de computação científica (incluindo advanced, autodiff, checked, complex, internal, tensor), neural/SSM/agente, matemática pura e ∞-topos (absolute_layer, algebra, analysis, category, cohesive, cubical, day_convolution, diakrisis_primitive, dual_absolute_layer, fibration, giry, graph, hott, infinity_category, infinity_topos, kan_extension, logic, model_category, operad, quantum_logic, sdg, simplicial, topology) e frameworks fundacionais (arnold_catastrophe, baez_dolan, connes_reconstruction, diakrisis, lurie_htt, msfs, owl2_fs, petz_classification, registry, schreiber_dcct) possuem cobertura parcial no interpretador; a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/pt-br/docs/stdlib/math"
---

# `core.math` — Matemática {#core-math-mathematics}

`core.math` é a biblioteca matemática em camadas de Verum: uma pilha de
computação científica de 10 camadas ao lado de um ramo de matemática pura,
∞-topos e arcabouços fundacionais. É livre de libm — toda rotina escalar,
transcendental e de álgebra linear é implementada em Verum sobre
intrínsecos de CPU.

- **Camadas de anel** (`core/rings.toml`):
  - **Anel 2 (`data`)**: pilha matemática central (`core.math` e
    `core.math.frameworks.msfs.key_symbols`).
  - **Anel 3 (`runtime`)**: submódulos de ponte com runtime e vetores
    (`core.math.distributed`, `core.math.random_vec`,
    `core.math.stack_model`).
  - **Anel 5 (`domain`)**: catálogos de axiomas de frameworks externos e
    autorreconhecimento (`core.math.frameworks`, `core.math.foundations`).
- **Caminhos de mount:** `core.math` reexporta itens comumente usados das
  Camadas 0–7, ou importe submódulos individuais diretamente (como
  `core.math.linalg`, `core.math.calculus`, `core.math.big_uint`,
  `core.math.coding`, `core.math.hott` ou `core.math.frameworks`).
- **Quando escolher `core.math` vs alternativas:** use `core.math.simple`
  para auxiliares convenientes de tensores/treinamento, `core.math.advanced`
  para blocos explícitos (tiling), buffers e kernels de CPU personalizados,
  `core.simd` para pistas SIMD portáveis brutas e `core.random` para geração
  escalar pseudoaleatória ou criptograficamente segura.

## Escolhendo um domínio de `core.math` {#choosing-a-math-domain}

| Carga de trabalho | Comece por | Anel | Pontos de entrada típicos |
|---|---|---|---|
| Matemática escalar, aritmética inteira, inteiros grandes, vetores de bits | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Anel 2 | `f64_decompose`, `BigUint`, divisão euclidiana/piso/teto |
| Vetores, matrizes, decomposições, cálculo numérico | `linalg`, `calculus`, `complex` | Anel 2 | Operações matriciais, transposição, integração/diferenciação numérica |
| Tensores, diferenciação automática, redes neurais, SSMs | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Anel 2 | `DynTensor`, autodiff direta/reversa, camadas |
| Coletivas distribuídas e PRNG vetorial | `distributed`, `random_vec` | Anel 3 | Metadados de coletivas, RNG vetorial divisível |
| Matemática pura, HoTT/cúbica, ∞-topos e axiomas de frameworks | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Anel 2 / Anel 5 | Caminhos, fibrações, teorias epistêmicas, OWL 2 FS |

## Início rápido {#quick-start}

Monte diretamente um submódulo específico — aqui `core.math.integers` para divisão euclidiana/piso e operações de teoria dos números:

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## Status dos módulos {#module-status}

Cada módulo auditado de `core.math.*` rastreia conformidade em `core-tests/math/`
sob a [convenção compartilhada de status](./status-convention.md#status-keywords):

| Módulo | Status | Suíte de conformidade |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — variantes de `DivMode`, divisão euclidiana/piso/teto, MDC/MMC e aritmética modular |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — construção de `RandomKey` e operações de chave PRNG divisível |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` e primitivas de estado de agente |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — aritmética sem sinal de precisão arbitrária `BigUint` |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — construtores e operações de vetor de bits de largura fixa |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — transposição de matrizes e superfície de dados de álgebra linear |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — superfície `OttType` da teoria observacional de tipos |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — variantes e tags `Stratum` de estratificação MSFS |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — fatias de bytes, portadores inteiros, posse de armazenamento, conversões, visões com passo (strided) e limites no interpretador e em AOT |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — comparações exatas bit a bit para `exp`, `exp2`, `expm1`, `ln` e `log2` |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — subconjunto de diferenciação automática direta e reversa |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — tipos e metadados de comunicação coletiva |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — extremos com sinal, empates e magnitudes no interpretador e em AOT |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` e operações verificadas/saturantes em `Int64` |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — categorias finitas, objetos, morfismos e consulta de composição |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — portadores diferenciáveis, descritores de GPU, protocolo neural `Module`, primitivos de RAG/guardrails/SSM e PRNG vetorial |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | Suítes de matemática pura, ∞-topos e teoria de categorias em [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math) cobrindo estruturas algébricas/topológicas/analíticas, caminhos HoTT/cubicais, modalidades coesivas, extensões de Kan, convolução de Day, matrizes de densidade de lógica quântica, protocolos simpliciais/de modelo/∞-categóricos/de ∞-topos, sigma-álgebras de Giry, geometria diferencial sintética e testemunhas portadoras epistêmicas/Diakrisis/MSFS |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | Suítes portadoras de axiomas de frameworks em [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks) cobrindo classificação de catástrofes, marcadores epistêmicos, tipos/contagens de OWL 2 FS, unicidade do registro canônico de frameworks e protocolos de testemunhas categóricas/geométricas |

## Visão geral das camadas {#layer-overview}

Submódulos planos em `core/math/` são arquivos `.vr` únicos (sem `/` ao
final); apenas `frameworks/`, `foundations/`, `rich_s/` e
`s_definable/` são subdiretórios.

```text
Camada 9  Agentes, guardrails e RAG                agent  guardrails  rag
Camada 8  Modelos de espaço de estados e distr.    ssm  distributed (Anel 3)
Camada 7  Redes neurais                            nn
Camada 6  Diferenciação automática                 differentiable  autodiff
Camada 5  GPU / acelerador                         gpu
Camada 4  Sistema de tensores                      tensor
Camada 3  Análise numérica e aleatoriedade vet.    calculus  random_vec (Anel 3)  (PRNG escalar: core.random.deterministic)
Camada 2  Álgebra linear (estilo BLAS)             linalg
Camada 1  Matemática escalar                       constants  elementary  hyperbolic  special
Camada 0  Fundação                                 ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**Matemática pura:** `algebra`, `category`, `category_finite`,
`accessible`, `concrete_accessible`, `topology`, `analysis`,
`analysis_axioms`, `logic`, `hott`, `hott_theorems`, `cubical`,
`simplicial`, `infinity_category`, `infinity_topos`, `kan_extension`,
`fibration`, `model_category`, `operad`, `number_theory`,
`number_theory_axioms`, `coding`, `graph`.

**Fundamentos de ∞-topos:** `quantum_logic`, `giry`, `epistemic`,
`cohesive`, `day_convolution`, `sdg`.

**Pacotes fundacionais e de frameworks:** subdiretórios `frameworks/`,
`foundations/`, `rich_s/`, `s_definable/`, além de módulos Diakrisis e
MSFS de nível superior (`strata`, `stack_model`, `meta_cls`,
`meta_cls_theorems`, `syn_mod`, `syn_mod_axioms`, `absolute_layer`,
`dual_absolute_layer`, `dual_absolute_layer_theorems`,
`diakrisis_primitive`, `open_question`).

**Outros:** `complex`, `bitvec`, `observational`, `examples`,
`internal`, `bytecode`, `mlir`, `simple`, `advanced`, `tactics`.

---

## Camada 0 — Fundação {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

As funções de decomposição retornam registros com três campos públicos. `sign`
é verdadeiro para um bit de sinal negativo. `exponent` é o campo de expoente
polarizado sem sinal. `mantissa` contém os bits de fração armazenados. A função
de composição correspondente aceita o tipo registro mostrado abaixo.

| Formato | Decompor | Registro | Compor |
| --- | --- | --- | --- |
| Binary64 | `f64_decompose(x: Float)` | `F64Bits { sign: Bool, exponent: UInt16, mantissa: UInt64 }` | `f64_compose(bits: F64Bits) -> Float` |
| Binary32 | `f32_decompose(x: Float32)` | `F32Bits { sign: Bool, exponent: UInt8, mantissa: UInt32 }` | `f32_compose(bits: F32Bits) -> Float32` |

```verum
mount core.math.ieee754.{F64Bits, f64_compose, f64_decompose};

fn main() {
    let bits = f64_decompose(-1.5);
    assert(bits.sign);
    assert_eq(bits.exponent, 1023);
    assert_eq(bits.mantissa, 0x8000000000000_u64);

    let one = F64Bits { sign: false, exponent: 1023, mantissa: 0 };
    assert_eq(f64_compose(one), 1.0);
}
```

`classify` e `classify_f32` distinguem valores zero, subnormal, normal,
infinito e NaN. O módulo também fornece os predicados correspondentes,
além de `signbit` e `copysign`. Para binary64, `next_up` e `next_down`
retornam o valor representável adjacente na direção escolhida. `ulp_distance`
conta passos representáveis, trata ambos os zeros com sinal como iguais e
retorna `UInt64.MAX` se qualquer entrada for NaN.

O intrínseco `core.intrinsics.conversion.f64_from_bits` reinterpreta um
`UInt64` como binary64. Bitcasts nativos e constantes de ponto flutuante
serializadas preservam todos os 64 bits, incluindo cargas úteis (payloads) NaN.

Os registradores do interpretador preservam todo valor finito, infinito e NaN
sinalizador. Para um NaN silencioso (quiet NaN), o sinal e os 48 bits inferiores
de fração sempre sobrevivem. Os três bits superiores de carga útil (bits de
fração 50 a 48) determinam quais NaNs silenciosos cabem exatamente. Um NaN
silencioso positivo cabe quando esses bits são zero. Um NaN silencioso negativo
cabe para valores de zero a seis. Para qualquer um dos casos restantes, um
bitcast explícito ou carregamento de constante de ponto flutuante relata o
limite do registrador. Resultados aritméticos, floats importados de um script ou
chamada externa e floats lidos de armazenamento compactado já podem ter esses
três bits zerados quando `f64_to_bits` observa o valor.

### `math.ieee754_deterministic` {#math-ieee754deterministic}

O módulo exporta `sqrt(x: Float) -> Float` e `sqrtf(x: Float32) -> Float32`.
Ambos preservam o sinal do zero. Retornam infinito positivo para infinito
positivo e NaN para entradas negativas diferentes de zero. O interpretador e o
código nativo usam uma raiz quadrada na precisão declarada.

`hypot(x, y)` e `hypotf(x, y)` calculam o comprimento de um vetor
bidimensional. Se qualquer componente for infinito, o resultado é infinito
positivo mesmo quando o outro componente é NaN. Dois componentes zero dão zero
positivo.

`cbrt(x)` e `cbrtf(x)` calculam a raiz cúbica real. Eles preservam o sinal do
zero e do infinito e aceitam entradas finitas negativas.

Essas quatro funções operam sobre os significandos inteiros e arredondam uma
única vez para o resultado representável mais próximo, escolhendo o significando
par em caso de empate. Os nomes terminados em `f` recebem e retornam
`Float32`. Os outros dois usam `Float` (binary64).

A exponencial natural `exp(x)` calcula *e* elevado a *x*. A exponencial de
base dois `exp2(x)` calcula dois elevado a *x*. Ambas usam binary64. As funções
binary32 correspondentes são `expf(x)` e `exp2f(x)`. Todas as quatro retornam um
para qualquer sinal de zero, zero para infinito negativo e infinito positivo
para infinito positivo. Entradas NaN produzem NaN.

Use `expm1(x)` para *e* elevado a *x* menos um, ou `expm1f(x)` para binary32.
Essas funções subtraem um antes do arredondamento. Isso preserva resultados
pequenos próximos a zero, onde arredondar a exponencial primeiro pode resultar
em exatamente um. Ambas preservam o sinal do zero. Infinito negativo mapeia para
−1, infinito positivo para infinito positivo e NaN para NaN.

A implementação limita o resultado com aritmética inteira. Para a exponencial
natural, ela primeiro delimita o resto após subtrair um múltiplo de ln(2). Ela
aumenta a precisão até que ambos os extremos arredondem para o mesmo valor,
inclusive para resultados subnormais. Se o orçamento de precisão se esgotar
antes de os extremos concordarem, a operação entra em pânico.

As demais funções trigonométricas (`sin`, `cos`, `tan`, `asin`, `acos`, `atan`,
`atan2`), hiperbólicas (`sinh`, `cosh`, `tanh`), logarítmicas (`ln`, `log2`,
`log10`, `ln1p`) e de potência (`pow`) — juntamente com suas contrapartes
binary32 `*f` — são igualmente implementadas em Verum puro em
`core/math/ieee754_deterministic.vr`, usando delimitações de ponto fixo
adaptativas construídas exclusivamente sobre os intrínsecos registrados
`sqrt_f64`/`sqrt_f32` e `f{32,64}_{to,from}_bits`. Para funções transcendentais
de propósito geral mais rápidas sem arredondamento estrito exato em bits,
consulte `core.math.libm` ou `core.math.elementary`.

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory fornece mod_pow
```

`gcd`, `gcd_binary` e `lcm` retornam inteiros com sinal não negativos. Eles
entram em pânico se o resultado exceder `Int.MAX`. As formas verificadas
`try_gcd` e `try_lcm` retornam `Maybe<Int>`. Por exemplo, `try_gcd(Int.MIN, -12)`
retorna `Some(4)`, e `lcm(0, Int.MIN)` retorna zero.

`gcd_magnitude(a, b)` retorna o divisor exato como `UInt64`. Ele também está
disponível como `core.math.number_theory.gcd`. Para `(Int.MIN, 0)`, o divisor
é 9223372036854775808. Para calcular um mínimo múltiplo comum com resultado
`UInt64`, use `try_lcm_magnitude(a, b)`. Ele retorna `None` quando o produto
excede `UInt64.MAX`.

`core.math.number_theory.prime_factors` fatora a magnitude e repete cada primo
de acordo com sua multiplicidade. Para `Int.MIN`, retorna 63 dois.
`IntFraction.try_new(p, q)` reduz ambos os componentes antes de testar seus
intervalos com sinal. Ele retorna `None` para um denominador zero ou para uma
fração reduzida que não possa ter denominador positivo com ambos os componentes
em `Int`.

### `math.bits` {#math-bits}

```verum
clz(x) / clz32(x)              ctz(x) / ctz32(x)
popcnt(x) / popcnt32(x)
ffs(x) / ffs32(x)              fls(x) / fls32(x)
highest_bit(x) / lowest_bit(x)
rotl(x, n) / rotr(x, n)        rotl32 / rotr32
bswap(x) / bswap32 / bswap16
bitreverse(x)
```

### `math.checked` {#math-checked}

Invólucros aritméticos seguros contra estouro (camada fina sobre intrínsecos,
mas usando tipos de refinamento para documentar invariantes).

### `math.big_uint` {#math-biguint}

Inteiros sem sinal de precisão arbitrária (`BigUint`) armazenados como membros
`List<UInt32>` normalizados em little-endian sem membros zero à direita
(`BigUint.zero()` possui zero membros). Construído para verificação RSA/DH de
chave pública e aritmética modular em que inteiros fixos de 64 bits são
insuficientes.

| Item | Assinatura | Semântica |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | Identidades aditiva e multiplicativa |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | Constrói a partir de um inteiro sem sinal de 64 bits |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | Decodifica bytes na rede em big-endian (remove bytes zero à esquerda) |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | Codifica em big-endian com preenchimento zero à esquerda até `target_len`; retorna `Maybe.None` se negativo ou pequeno demais para caber `bit_len()` |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `true` sse `self` não possui membros |
| `BigUint.bit_len` | `fn(&self) -> Int` | Posição do bit definido mais alto (`0` para zero) |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | Comparação de três vias (`-1`, `0`, `+1`) e igualdade de valores |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Adição exata sem sinal |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | Retorna `Maybe.None` em caso de underflow (`a < b`) |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Multiplicação clássica (schoolbook) de membros `O(n · m)` |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | Divisão longa normalizada na base `2^32` (Algoritmo D); retorna `BigUint.zero()` se `m.is_zero()` |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | Deslocamento lógico à esquerda de `n` bits |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | Exponenciação binária por quadrados e multiplicações da direita para a esquerda reduzindo módulo `modulus` a cada passo |

```verum
mount core.math.big_uint.{BigUint, modexp};

fn rsa_public_step() {
    let base = BigUint.from_u64(42_u64);
    let exp = BigUint.from_u64(17_u64);
    let modulus = BigUint.from_u64(3233_u64);
    let cipher = modexp(&base, &exp, &modulus);
    assert(cipher.equals(&BigUint.from_u64(2557_u64)));
}
```

:::caution{title="Não é de tempo constante"}
`core.math.big_uint` executa multiplicação schoolbook em tempo variável e
exponenciação modular dependente de desvios. É adequado para verificação de
chave pública e expoentes públicos, não para assinatura ou decifragem com chave
secreta sobre expoentes sensíveis.
:::

### `math.libm` {#math-libm}

Biblioteca de matemática escalar em Verum puro (`sin`, `cos`, `exp`, `log`,
`pow`, etc.) implementada sobre as primitivas em nível de bit acima com zero
dependência de biblioteca C. `core.math.libm.atan` e `atan2` usam uma série
polinomial curta perto de `|x| = 1`; prefira `core.math.elementary` para
`atan`/`atan2` com redução de intervalo ou `core.math.ieee754_deterministic`
para resultados corretamente arredondados.

---

## Camada 1 — Matemática escalar {#layer-1-scalar-math}

### Multiplicação complexa {#complex-multiplication}

`core.math.complex.Complex<T>` suporta `left * right` quando os componentes
implementam `Copy` e a adição, subtração e multiplicação retornam cada uma `T`.
Por exemplo, `Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)` é igual a
`Complex<Int>.new(-7, 22)`.

Para componentes que implementam `Clone`, `left.product(&right)` toma ambos os
operandos por empréstimo e multiplica seus componentes clonados. Mantenha os
operandos vivos se o tipo do componente puder tomar emprestado do receptor de
um clone. `left.scale(&factor)` multiplica ambos os componentes por um escalar
emprestado do tipo `T`.

:::note{title="Comportamento e precisão da matemática escalar"}

Os controles registrados de `core.math.elementary` usam entradas diferentes de
zero para distinguir a função selecionada de um resultado com valor padrão:

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

Cada um é o número correto. Os desvios restantes são de precisão ordinária, não
de um destinatário de chamada incorreto: `exp`, `expm1` e `log` ficam em torno
de nove dígitos significativos, o que é a implementação em Verum puro desta
pilha em vez da libm da plataforma.

`atan` usa redução de intervalo para preservar sua imagem `(−π/2, π/2)` e
evitar a convergência lenta de uma série de Taylor curta perto de `|x| = 1`.
Comparações registradas dão:

```text
entrada elementary atan       referência
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

O erro máximo registrado em `[−40, 40]` é `1.65e-10`; este é um controle
numérico delimitado, não uma garantia sobre todas as entradas de ponto
flutuante. `atan2` usa a mesma implementação.

**Três implementações de `atan`.** `core.math.elementary.atan` / `atan2` usa
redução de intervalo e atinge cerca de `1.65e-10` de precisão (`atan(1.0) ≈ 0.7853981636`);
`core.math.libm.atan` / `atan2` avalia uma série de Taylor curta perto de
`|x| = 1` (`atan(1.0) ≈ 0.7543`); e `core.math.ieee754_deterministic.atan` /
`atan2` usa delimitações de ponto fixo adaptativas para resultados binary64
corretamente arredondados (`atan(1.0) = 0.7853981633974483`). Um `mount core.math.*`
simples resolve para `core.math.elementary`; nomeie o módulo explicitamente
quando o arredondamento estrito importar.

`core.math.elementary.asin` e `acos` recebem valores em `[−1, 1]` e retornam
radianos. Em `0.5`, os resultados são π/6 e π/3 até a precisão de ponto
flutuante. Perto de `1`, `acos` calcula o ângulo pequeno diretamente. Para uma
entrada cujo intervalo é desconhecido, `asin_safe` e `acos_safe` retornam `None`
para NaN ou para um valor fora do intervalo.
:::

### `math.constants` {#math-constants}

Constantes fundamentais binary64/binary32 e apelidos de tipos de refinamento
para domínios matemáticos:

| Símbolo | Definição / Valor | Domínio ou papel |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | Constantes `Float` | Constantes circulares, exponenciais e da razão áurea (além de `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`) |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | Constantes `Float` IEEE 754 | Valores especiais e limites binary64 (além de `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32` para `Float32`) |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | Intervalo aberto `(0, 1)` (`Probability` é apelido de `MathProbability`) |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | Intervalo fechado `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | Ângulo principal `[-π, π)` em radianos |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | Ângulo não negativo `[0, 2π)` em radianos |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | Coeficiente de correlação `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | Inteiro não negativo, inteiro positivo e dimensão positiva de matriz |

### `math.elementary` {#math-elementary}

```verum
// Trigonometria
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// Exponenciais e logaritmos
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// Potências e raízes
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// Arredondamento
floor / ceil / round / rint / trunc / fract

// Mín/máx/limitação
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// Operações fundidas
fma(a, b, c)                            // (a*b + c) com arredondamento único
lerp(a, b, t)                            // interpolação linear
inverse_lerp(a, b, x) -> Float           // onde x se situa em [a, b]
remap(x, lo1, hi1, lo2, hi2) -> Float    // remapeia x de [lo1, hi1] para [lo2, hi2]
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// Variantes seguras — retornam Maybe<T>
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

Funções hiperbólicas e hiperbólicas inversas em Verum puro construídas sobre
`core.math.elementary` (`exp`, `log`, `sqrt`).

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

Funções especiais em Verum puro (aproximações de Lanczos / Stirling e expansões
em série) construídas sobre `core.math.elementary`.

---

## Camada 2 — Álgebra linear {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` recebe uma lista em ordem de linhas
(row-major). Ambas as dimensões devem ser não negativas, seu produto deve caber
em `Int` e a lista deve ter exatamente essa quantidade de elementos. Uma lista
vazia pode representar uma matriz com zero linhas ou zero colunas.
`get(row, col)` e `set(row, col, value)` exigem que ambas as coordenadas estejam
dentro de seus respectivos eixos. Uma coordenada fora dos limites entra em
pânico.

`transpose()` troca as contagens de linhas e colunas, inclusive quando qualquer
uma delas é zero. `matmul()` em uma matriz `m` por `k` e uma matriz `k` por `n`
retorna uma matriz `m` por `n` em ordem de linhas. Quando `k` é zero, cada
entrada de saída é a identidade aditiva. `matvec()` segue a mesma regra para
cada linha de saída.

`Vector.get(i)` e `Matrix.get(row, col)` retornam o elemento por valor. Ambos
entram em pânico em um índice fora dos limites. Seu receptor `@noescape &self`
limita o empréstimo compartilhado do contêiner à chamada. Quaisquer referências
armazenadas no elemento retornado mantêm seus tempos de vida originais.

`Vector.get_ref(i)` e `Matrix.get_ref(row, col)` retornam uma referência
compartilhada para o elemento armazenado. Ambos verificam cada índice,
incluindo seu limite inferior. Use esses acessores para inspecionar um elemento
afim através de seu proprietário. Para um elemento copiável, `Vector.get_or(i, default)`
retorna o elemento quando o índice está dentro dos limites e o valor fornecido
caso contrário.

`clone()` em qualquer um dos contêineres exige `T: Clone` e chama a
implementação de clone do elemento. `Vector.swap(&mut other)` troca as listas
subjacentes de vetores de mesmo comprimento. `Matrix.swap_rows(i, j)` troca
as duas linhas no local. Ambas as trocas também suportam elementos sem uma
implementação de clone.

`gemv` aceita `Transpose.NoTrans`, `Transpose.Trans` e `Transpose.ConjTrans`.
Para uma matriz com `m` linhas e `n` colunas, uma multiplicação transposta lê
`m` elementos de entrada e atualiza `n` elementos de saída. Uma incompatibilidade
de forma entra em pânico.

`gemm` calcula `C = α op(A) op(B) + β C`. Os dois sinalizadores de transposição
selecionam independentemente a matriz original, sua transposta ou sua
transposta conjugada complexa. As dimensões internas devem concordar, e `C` deve
ter as contagens de linhas e colunas resultantes. Com uma dimensão interna
vazia, a operação escalona `C` por `β`.

`trsm` sobrescreve `B` com a solução de `op(A) X = α B` à esquerda ou
`X op(A) = α B` à direita. O sinalizador de triângulo descreve a matriz quadrada
armazenada `A` antes da transposição. `DiagonalType.Unit` trata sua diagonal
como uns.

`syrk` atualiza o triângulo selecionado de uma saída quadrada com
`α A Aᵀ + β C` ou `α Aᵀ A + β C`. O triângulo oposto mantém suas entradas
originais. Esse produto simétrico usa transposição comum mesmo quando o
chamador fornece `Transpose.ConjTrans`.

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` e `Matrix<T>` têm dimensões em tempo de execução.
`StaticVector<T, N>` e `StaticMatrix<T, M, N>` carregam suas dimensões positivas
como parâmetros `meta USize`. `StaticMatrix.from_rows` recebe exatamente `M`
linhas de `N` elementos. Chamar `into_rows()` consome a matriz e retorna as
linhas em sua ordem original. O interpretador VBC suporta a extração dessas
linhas fixas. A compilação nativa de um programa que as extrai e indexa pode
parar ao provar o armazenamento do arranjo retornado através do fluxo de
controle.

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Nível 1 (operações vetoriais)
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // índice de máx |elemento|
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Nível 2 (matriz-vetor)
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // resolução triangular
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // posto-1 simétrico

// Nível 3 (matriz-matriz)
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// Decomposições
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// Solucionadores
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` seleciona um pivô por magnitude em cada coluna. `T` é o tipo
dos elementos da matriz e `R` é o tipo real retornado por sua norma. Use
`lu_solve` com o mesmo fator quadrado para lados direitos sucessivos. Um zero
exato na diagonal do fator superior faz `lu_solve` entrar em pânico.
`solve<T, R>` retorna `Maybe.None` para uma matriz quadrada singular.
`inverse<T, R>` resolve para cada coluna da inversa com uma única fatoração LU
e também retorna `Maybe.None` para uma matriz singular.

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` fatora uma matriz quadrada simétrica definida positiva usando
seu triângulo inferior. Um pivô não positivo retorna `Maybe.None`. Passe o
fator para `cholesky_solve` para resolver outro sistema com a mesma matriz.

Para uma matriz real com pelo menos tantas linhas quanto colunas, `qr_solve`
usa sua fatoração QR de Householder para resolver mínimos quadrados. Para
posto completo de colunas, o resíduo é ortogonal às colunas da entrada. Se uma
entrada diagonal do fator triangular tiver magnitude no máximo igual ao épsilon
de máquina, `qr_solve` define esse componente da solução como zero.

Para uma matriz real finita com `m` linhas e `n` colunas, `svd(&a).into_factors()`
retorna `(u, values, vt)`. Com `k = min(m, n)`, `u` tem `k` colunas
ortonormais, `values` contém `k` valores singulares não negativos em ordem
decrescente, e `vt` é o fator direito transposto completo `n` por `n`.
Multiplicar `u`, a diagonal de `values` e as primeiras `k` linhas de `vt`
reconstrói `a`.

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` retorna `Maybe.Some` da razão entre o maior e o menor valor
singular. Um espectro vazio ou um menor valor singular igual a zero produz
`Maybe.None`. `cond(&a)` entra em pânico com um espectro vazio. Para uma
matriz singular, divide um por zero no tipo escalar. `Float` e `Float32`
retornam infinito positivo. `rank(&a, tol)` conta valores singulares estritamente
acima da tolerância absoluta não negativa. As colunas de `null_space(&a, tol)`
formam uma base ortonormal para o espaço nulo à direita correspondente.

Para uma matriz quadrada simétrica finita, `eigh(&a).into_eigenpairs()` retorna
os autovalores em ordem decrescente e uma matriz cujas colunas são seus
autovetores correspondentes. Uma entrada assimétrica dispara uma asserção.
`into_eigenvalues()` consome a mesma decomposição e retorna apenas seus
autovalores como um `List<T>`.

Para uma matriz quadrada real finita, `schur(&a).into_factors()` retorna `(t, z)`.
As colunas ortogonais de `z` satisfazem `a z = z t`. A diagonal de `t` contém
blocos reais um por um e blocos dois por dois para pares conjugados.
`eig(&a).into_parts()` retorna vetores paralelos de partes reais e imaginárias
em ordem de bloco. Cada par conjugado lista sua parte imaginária positiva
primeiro. A iteração de Schur entra em pânico se atingir seu limite de iterações.

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` começa com o vetor normalizado de todos
uns. Ele para quando a norma euclidiana de `a v − λ v` é no máximo `tol` ou o
orçamento de iterações se esgota. `inverse_iteration(&a, sigma, max_iter, tol)`
reutiliza a fatoração de `a − sigma I`. Vetores unitários sucessivos que
diferem apenas pelo sinal representam a mesma direção. Uma resolução deslocada
singular entra em pânico.

---

## Camada 3 — Análise numérica e aleatoriedade {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// Diferenciação
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // segunda derivada, O(h²)
diff_central_5pt(f, x, h) -> Float           // estêncil de 5 pontos, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // diferença central com optimal_h
richardson(f, x, h, order: USize) -> Float   // ordem em 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// Integração
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // requer n par positivo
simpson38(f, a, b, n: USize) -> Float        // requer n positivo divisível por 3
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2, 3 ou 5 pontos (padrão 5)
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// Solucionadores de EDO — sistema dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// Busca de raízes
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // carrega a última aproximação

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // derivada explícita df
newton(f, x0, tol, max_iter: USize) -> RootResult               // livre de derivada (dif. central)
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// Otimização
type OptimResult is {
    x:          Vector<Float>,
    f_val:      Float,
    converged:  Bool,
    iterations: USize,
};

gradient_descent(f, grad_f, x0, alpha, tol, max_iter: USize) -> OptimResult
gradient_descent_bt(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
newton_optimize(f, grad_f, hess_f, x0, tol, max_iter: USize) -> OptimResult
bfgs(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
```

Observe a distinção entre `newton` e `newton_raphson`: `newton` é livre de
derivada e aproxima `f'(x)` por diferenças centrais usando `optimal_h(x)`, ao
passo que `newton_raphson` aceita uma derivada analítica `df`. Todo localizador
de raízes retorna `RootResult` (`Found(x)` ou `NoConvergence(last)`), e todo
otimizador retorna `OptimResult` (carregando o ponto final `x`, o valor da
função objetivo `f_val`, a flag de convergência `converged` e `iterations`).

### Amostragem aleatória (`core.random.deterministic`) {#mathrandom}

Geradores pseudoaleatórios determinísticos e distribuições escalares/de listas
residem em `core.random.deterministic` (Anel 1.5). Amostradores vetoriais que
retornam ou emprestam `core.math.linalg.Vector<Float>` residem separadamente em
`core.math.random_vec` (Anel 3, documentado abaixo).

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// GERADORES BRUTOS — um fluxo de bits, nada mais.
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // duas palavras: seed e stream

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// AMOSTRAGEM — `Rng` é um REGISTRO que contém uma chave e é dono dos
// métodos de distribuição com estado. Os geradores brutos acima NÃO possuem estes métodos.
type Rng is { key: RandomKey };
Rng.new(seed: UInt64) -> Rng            Rng.from_key(key) -> Rng

rng.uniform_01() -> Float                // [0.0, 1.0)
rng.uniform(low, high) -> Float
rng.normal_01() -> Float
rng.normal(mean, std) -> Float
rng.exponential(rate) -> Float
rng.bernoulli(p) -> Bool
rng.uniform_int(bound) -> UInt64
rng.next_key() -> RandomKey
rng.permutation(n) -> List<USize>
rng.shuffle(&mut xs)
```

```verum
mount core.random.deterministic.{Rng};
mount core.collections.{List};

fn main() {
    let mut r = Rng.new(7);
    let a = r.uniform_01();
    let b = r.uniform_01();
    print(f"advances={a != b} in_range={a >= 0.0 && a < 1.0}");

    let mut xs: List<Int> = List.from([1, 2, 3, 4, 5, 6, 7, 8]);
    r.shuffle(&mut xs);
    let mut sum = 0;
    for i in 0..8 { sum = sum + xs[i]; }
    print(f"shuffle len={xs.len()} sum={sum}");
}
```

```text
advances=true in_range=true
shuffle len=8 sum=36
```

:::note{title="Amostradores escalares e de listas baseados em chave em core.random.deterministic"}
`Rng` é um invólucro com estado em torno de `RandomKey` (`{ high: UInt64, low: UInt64 }`),
enquanto geradores brutos como `XorShift128` e `PCG` são tipos separados.
Funções livres sem estado baseadas em chave em `core.random.deterministic`
incluem `uniform_01`, `uniform`, `uniform_int`, `uniform_int_range`,
`normal_01`, `normal`, `truncated_normal`, `exponential`, `bernoulli`,
`bernoulli_vec` (retorna `List<Bool>`), `geometric`, `poisson`,
`gamma_sample`, `beta_sample`, `chi_squared`, `student_t`, `cauchy`,
`permutation`, `shuffle_vec`, `choice`, `choice_with_replacement` e
`choice_without_replacement`.

Amostradores de `Vector<Float>` — incluindo `categorical`,
`categorical_logits`, `multinomial` e os geradores vetoriais `*_vec` — residem
em `core.math.random_vec`, não em `core.random.deterministic`.
:::

### Amostradores vetoriais (`core.math.random_vec`, Anel 3) {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec` faz a ponte entre `core.random.deterministic.RandomKey`
(Anel 1.5) e `core.math.linalg.Vector<Float>` (Anel 2), portanto fica localizado
no **Anel 3 (`runtime`)** para preservar dependências estritamente descendentes
entre anéis. Toda função divide a `RandomKey` fornecida em subchaves
independentes por elemento por meio de `key.split_n(...)`.

| Função | Assinatura | Semântica |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Amostra `n` valores independentes em `[0.0, 1.0)` |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | Amostra `n` valores independentes em `[low, high)` |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Amostra `n` valores normais padrão `N(0, 1)` |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | Amostra `n` valores normais `N(mean, std²)` |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | Amostra `n` extrações exponenciais com taxa `rate` |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | Amostra um índice de categoria em `0..probs.len()` a partir de probabilidades normalizadas |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | Amostragem Gumbel-max numericamente estável a partir de log-probabilidades não normalizadas |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | Extrai `n` amostras categóricas independentes e retorna contagens por categoria |

---

## Camada 4 — Sistema de tensores {#layer-4-tensor-system}

Um `DynTensor<T>` tem um tipo de elemento e uma forma determinados em tempo
de execução. `Tensor<T>` e `RuntimeShapedTensor<T>` são apelidos para o mesmo
tipo. Um `DynTensor<USize>` pode carregar índices, e um `DynTensor<Bool>` pode
carregar os predicados produzidos por uma comparação elemento a elemento. Passe
essa máscara para `where_tensor(&mask, &x, &y)` para selecionar um elemento de
`x` em cada posição verdadeira e de `y` em cada posição falsa. Todos os três
tensores devem ter a mesma forma e o mesmo dispositivo. O resultado retém a
forma e o tipo de elemento de `x`. Na CPU, `ge(&scores, &zero)` inclui
pontuações iguais a zero. Para pontuações `[-1, 3, 0, -2]`, a máscara
seleciona o segundo e o terceiro valores de `x` e o primeiro e o quarto de `y`.
Cada operando usa seus próprios passos (strides).

Consultas de forma usam a mesma interface para todo tipo de elemento. `rank()` e
`ndim()` fornecem o número de eixos. `dim(axis)` lê o comprimento de um eixo
e exige `axis < rank()`. Funções aritméticas declaram seus próprios requisitos.
Por exemplo, `tensor_sqrt` exige um elemento `RealField`.

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

O compilador aceita uma consulta de posto em um tensor de índices. Aplicar
`tensor_sqrt` a esse tensor produz um erro de restrição na chamada. A mesma
distinção vale para funções genéricas sobre o tipo de elemento.

`core.math.tensor.Device.from_device_id(id)` converte um identificador do
registro em `Maybe<Device>`. O identificador de CPU produz `Maybe.Some(Device.CPU)`.
Uma GPU indexada preserva seu índice. Um identificador de TPU produz `Maybe.None`.
`Device.current()` lê esse posicionamento a partir do `ComputeDevice` fornecido.
Dois posicionamentos de CPU são iguais. Dois posicionamentos de GPU são iguais
quando seus índices de dispositivo coincidem. Um posicionamento de CPU e um de
GPU são diferentes. `core.math.simple.device()` lê o posicionamento padrão do
registro. Ambos relatam um posicionamento sem suporte se o identificador
selecionado não puder ser representado.

Os construtores de `core.math.simple` `zeros`, `ones`, `full`, `arange`,
`linspace`, `eye` e `tensor` exigem o `ComputeDevice` do chamador.
`layer_norm(shape)` usa o mesmo contexto para criar tensores de escala e viés.
`rms_norm(width)` o usa para criar o tensor de escala. As funções de
amostragem `rand` e `randn`, e os construtores de camada `linear` e
`linear_no_bias`, exigem tanto `Random` quanto `ComputeDevice`. Um chamador
pode declarar esses contextos em sua assinatura ou fornecê-los antes da
chamada. Por exemplo, as declarações a seguir passam na verificação de tipos.

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` aceita comprimentos de eixo com sinal. Um único `-1`
solicita o comprimento único que preserva a contagem de elementos de entrada.
Para 24 elementos, `[2, -1, 3]` resolve para `[2, 4, 3]`. Uma forma vazia
descreve um escalar. Para um tensor vazio, `[3, -1]` resolve para `[3, 0]`,
enquanto `[0, -1]` deixa o eixo inferido ambíguo. O cálculo de forma rejeita
múltiplos eixos inferidos, outros comprimentos negativos, um produto que exceda
`USize` e uma alteração na contagem de elementos.

Tensores preenchidos usam o armazenamento de CPU selecionado pelo
`ComputeDevice` do chamador. `full<Float>` armazena valores de 64 bits e
`full<Float32>` armazena valores de 32 bits. `zeros_like`, `ones_like` e
`full_like` alocam no dispositivo do tensor de entrada com sua forma. Uma forma
vazia contém um escalar. Um eixo de comprimento zero torna o tensor vazio e
preserva os demais comprimentos de eixo. O armazenamento de CPU suporta até
oito eixos. Uma solicitação para preencher em uma GPU falha antes da alocação.

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

Com um provedor de CPU, `make_sheet().get(&[1, 2])` lê `-3.5` e as outras
cinco coordenadas retêm `7.25`. As fábricas de CPU `eye`, `arange` e
`linspace` expõem a forma e o tipo de elemento de seu armazenamento calculado.
Por exemplo, `eye(2)` tem forma `[2, 2]`, com uns em sua diagonal.

`core.math.tensor.mm` multiplica dois tensores de posto dois. Por exemplo,
`[[1, -2, 3], [4, 0, -1]]` vezes `[[2, 1], [-1, 3], [0, 2]]` resulta em
`[[4, 1], [8, 2]]`. `bmm` pareia matrizes em dois tensores de posto três com
tamanhos de lote iguais. `matmul` faz broadcast das dimensões de lote iniciais
e contrai o último eixo do operando esquerdo com o eixo de linhas da matriz do
operando direito. Eixos de lote unitários podem se expandir independentemente.
Dois vetores produzem um produto escalar. Um vetor pareado com uma matriz produz
um vetor. Uma contração vazia produz zeros. Dimensões de contração ou lote
incompatíveis geram um erro.

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)` conta
elementos na ordem lógica de `source`. O deslocamento (offset) seleciona o
primeiro elemento. Forma `[2, 2]`, passos `[3, -1]` e deslocamento `2`
selecionam os índices `[[2, 1], [5, 4]]`. A visualização retém o tensor base.
Chame `to_tensor()` para materializar os valores selecionados.

`core.math.advanced.tensor_with_buffer` toma emprestada uma fatia gravável sem
copiar seus elementos. Com forma `[2, 2]` e passos `[3, 1]`, as duas linhas
ocupam as posições `0, 1` e `3, 4`. O elemento na posição `2` permanece
intocado. Mantenha a visualização retornada por `write` para o próximo acesso.
Para uma ordem de linhas invertida, use `HostTensorView<Float>.at_offset` com
passos `[-3, 1]` e origem `3`. Eixos graváveis devem ter intervalos disjuntos.

`core.math.internal.tensor_debug_info` tira um instantâneo (snapshot) de um
`DynTensor`. Seu `id` identifica o resultado dentro do runtime. `storage_size`
conta os bytes de carga útil alocados, o que pode diferir da contagem lógica de
elementos multiplicada pelo tamanho do tipo de elemento.

Para duas matrizes de CPU, defina `PrecisionMode` como `MatrixFloat32` para
elementos `Float32` ou `MatrixFloat64` para `Float`. Ambos os modos arredondam
para o mais próximo, com empates para par, e preservam valores subnormais.
`core.math.advanced.matmul_precise` usa blocos (tiles) de tamanho 32 ao longo
de cada eixo. `matmul_tiled` recebe três tamanhos de bloco positivos e exige
um `ComputeDevice` de CPU. Ambos rejeitam tipos de elementos incompatíveis e os
modos `Float16`, `BFloat16` e `TensorFloat32`.

Em `core.math.advanced`, `CpuStream.new(DeviceId.cpu(), initial, tasks)` assume
a posse de um lote de valores `CpuTask`. `record_event(&work, 2)` marca o
ponto após duas tarefas sem executá-las. Mantenha o stream retornado por
`wait_event(work, &event)`. A chamada executa tarefas até esse ponto sem
repetir tarefas concluídas. `stream_synchronize` executa o restante e retorna o
stream. `with_stream` executa as tarefas restantes e passa o estado final para
um callback. O stream rejeita eventos de outro lote e não pode submeter trabalho
a uma GPU.

Para registrar um kernel de CPU em `core.math.advanced`, mantenha o novo
`KernelRegistry<T>` que `register_kernel` retorna em caso de sucesso. O registro
original permanece inalterado. `core.math.internal.invoke_kernel_direct(&registry, &name, inputs)`
busca o nome exato e toma os tensores de entrada por empréstimo. Ele aceita
tensores de CPU do tipo `Float` ou `Float32` e verifica o suporte SIMD do alvo
e a contagem de entradas antes de executar qualquer callback. O callback de
forma é executado primeiro. Se o kernel retornar um posto ou comprimento de eixo
diferente, a chamada retorna `KernelError.ShapeMismatch`.

Para um tensor de índices `indices: DynTensor<USize>`, `indices.cast<Float32>()`
preserva a forma e arredonda cada inteiro diretamente para binary32. Por
exemplo, `16777217` torna-se `16777216`. Mantenha o tensor de índices original
para buscas exatas.

### Reduções e classificação {#reductions-and-classification}

Em VBC, `core.math.simple.sum`, `mean`, `min` e `max` reduzem todo o tensor a
um escalar. `sum_dim` e `mean_dim` removem o eixo selecionado e mantêm os eixos
restantes em ordem. Um eixo negativo conta a partir do final. Para um tensor
contendo os inteiros de 0 a 23 na forma `[2, 3, 4]`, a soma ao longo do eixo 1
tem forma `[2, 4]` e seu elemento em `[1, 2]` é 54. `core.math.tensor.sum_keepdim`
preserva esse eixo com comprimento um. Um eixo fora do posto do tensor gera um
erro. No backend nativo do macOS, uma redução de eixo na forma `[2, 3]` pode
produzir um tensor de um elemento onde são necessárias três somas de coluna.

Em VBC, `core.math.tensor.softmax` e `log_softmax` normalizam cada faixa ao
longo do eixo selecionado. As linhas são independentes quando o eixo é `-1`.
Para logits `[[1000, 1001], [1000, 999]]`, a primeira linha tem probabilidades
`[0.26894142, 0.73105858]`. Ao longo do eixo `0`, a primeira coluna tem
probabilidades `[0.5, 0.5]`. Ambas as funções preservam a forma e o tipo de
elemento do tensor. O softmax nativo normaliza todos os elementos juntos em vez
de fazê-lo por eixo.

`core.math.tensor.one_hot<Float32>(labels, 3)` transforma um `DynTensor<USize>`
contendo `[2, 0, 1]` nas três linhas `[0, 0, 1]`, `[1, 0, 0]` e `[0, 1, 0]`
em VBC. `one_hot<Float>` produz entradas de precisão dupla. Os rótulos devem
formar um tensor de posto um, a contagem de classes deve ser positiva e cada
rótulo deve ser menor que essa contagem. Um vetor de rótulos vazio resulta na
forma `[0, classes]`. A operação one-hot nativa gera um erro.

`core.math.tensor.accuracy` conta elementos iguais em tensores da mesma forma.
`top_k_accuracy` aceita pontuações de forma `[rows, classes]` e um índice de
classe por linha, que pode vir de `argmax_axis`. Quando pontuações empatam, o
índice de classe menor fica em primeiro lugar. Índices de classe devem estar no
intervalo e `k` deve estar entre um e o número de classes. Para pontuações e
rótulos com sinal, `true_positives`, `false_positives` e `false_negatives`
usam valores maiores que zero como a classe positiva.

Em VBC com um provedor de computação de CPU, `bernoulli<Float>(shape, p)` faz
uma extração uniforme do provedor `Random` ativo por elemento. Uma extração
abaixo de `p` produz 1.0, e uma extração igual ou acima de `p` produz 0.0. O
intervalo aceito para `p` é de 0 a 1 inclusive. Para logits de forma
`[rows, classes]`, `categorical_sample<Float>(&logits)` sorteia uma vez por
logit e retorna um índice de classe inteiro para cada linha.

---

## Camada 5 — GPU {#layer-5-gpu}

`get_registry()` descobre dispositivos na primeira chamada e retorna um
instantâneo compartilhado. A CPU ocupa o índice zero. `get_registry().get_device(DeviceId.cpu())`
retorna suas informações de processador, e `select_device(DeviceSelector.ByIndex(i))`
retorna `None` para um índice além do registro. No interpretador padrão,
alocações e cópias em `DeviceId.cpu()` usam memória do host. A enumeração
física de GPU por meio deste registro está indisponível para Metal, CUDA, ROCm
e Vulkan.

| Operação | Resultado |
|---|---|
| `get_registry().device_count()` | Número de dispositivos registrados, incluindo a CPU |
| `GPUBuffer.allocate(count, device)` | Armazenamento próprio para `count` elementos do tipo de buffer declarado |
| `to_device(&values[..], device)` | Buffer próprio contendo os elementos da fatia do host |
| `to_host(&buffer)` | Um novo `List<T>` na ordem original dos elementos |
| `buffer.free()` | Consome o buffer e libera sua alocação |
| `parallel_devices(&ids[..], &data[..], f)` | Aplica `f(device, &element)` na ordem dos dispositivos e retorna os resultados em uma lista |

Transferências aceitam inteiros de tamanho de máquina, inteiros de 8, 16, 32 e
64 bits, `Float32` e `Float`. Elas verificam o tipo de elemento e a contagem de
bytes antes de copiar. Uma fatia numérica vazia produz um buffer vazio e lê de
volta como uma lista vazia. O mapeamento de dispositivos exige pelo menos um
elemento de entrada por dispositivo solicitado.

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` avança um `DevicePtr<T>` em `n` elementos. O manipulador
original mantém seu endereço. Avançar três elementos move três bytes para `UInt8`
e seis bytes para `UInt16`. O deslocamento em bytes deve caber em `ISize`. O
resultado deve permanecer na mesma alocação ou apontar para uma posição após o
seu fim. Apenas um ponteiro dentro dos limites pode ser desreferenciado.

`MemorySpace` descreve o posicionamento, e `PinnedBuffer<T>` identifica um
intervalo fixado (pinned) no host. A API de kernel declara
`launch(config, kernel, args)` e `device_synchronize()`. Seus tipos de stream,
evento e grafo são `GpuStream`, `GpuEvent` e `CudaGraph`.

Consulte [`simd.gpu`](/pt-br/docs/stdlib/simd#gpu-simd-gpu) e
[`intrinsics → gpu`](/pt-br/docs/stdlib/intrinsics#gpu) para intrínsecos do
lado do dispositivo.

---

## Camada 6 — Diferenciação automática {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// Escolhe ForwardMode quando output_dim > input_dim; caso contrário, ReverseMode.

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// Gradientes
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// Produtos vetor-Jacobiano
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// Ordem superior
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // produto Hessiana-vetor
gnvp(f, &x, &v) -> Vector<Float>            // produto Gauss–Newton

// Controle
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// Memória
core.math.autodiff.checkpoint(f, x)         // marca a fita de gradientes ativa
recompute(values)
```

`ComputeGraph.new()` cria um grafo vazio. O método `record_op` registra
dependências na ordem dos operandos. Entradas externas não contribuem com
arestas. Usar um valor computado duas vezes adiciona duas arestas. Reutilizar um
ID de saída ou usar uma entrada como saída retorna um erro sem alterar o grafo.
O registro por si só não calcula gradientes.

`core.math.autodiff.TensorTape` registra operações de CPU explicitamente. Chame
`watch(&w)` em cada folha. Use `apply` para `Add`, `Sub`, `Mul`, `Div`, `Neg`
e um `Sum` completo. Para uma operação personalizada, chame `register_vjp` e
`apply_custom` na mesma fita. `backward(&loss)` exige uma perda registrada com
um elemento. `get_grad(&w)` retorna um gradiente apenas para folhas que
contribuíram para a perda.

Para calcular a média dos gradientes ao longo de duas etapas, use
`accumulated_backward(&first, 2, false)`, chame `watch` novamente nos mesmos
pesos, registre o segundo grafo e chame `accumulated_backward(&second, 2, true)`.
Apenas a etapa final disponibiliza a média local. Para `w = 3` e perdas `w²` e
`4w`, o gradiente é `(6 + 4) / 2 = 5`. Inicie uma nova fita para o próximo lote.

### Escopos de registro {#recording-scopes}

`GradientScope.no_grad()` suspende o registro na fita atual.
`GradientScope.enable_grad()` pode retomar o registro dentro de um escopo
`no_grad`. `GradientScope.inference_mode()` mantém o registro suspenso mesmo em
chamadas aninhadas a `enable_grad`. Descartar a guarda restaura o modo
envolvente. Uma exceção verificada restaura o modo que estava ativo na entrada
da expressão `try` do bloco de recuperação.

O registro acompanha a computação ativa e não exige um provedor
`AutodiffContext`. `with_no_grad(f)` e `with_inference(f)` mantêm a guarda
correspondente enquanto `f` executa. Iniciar uma derivada enquanto o registro
está suspenso relata um erro. Um cálculo escalar realizado enquanto o registro
está suspenso ainda contribui com seu valor para o resultado e contribui com
zero para sua derivada.

### Posições de checkpoint {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)` retorna
posições de camada em ordem crescente. Uma sequência vazia não tem posições.
Para uma sequência não vazia, a posição zero representa a entrada inicial. O
orçamento limita quantas posições adicionais o cronograma mantém. Nove camadas
com um slot extra resultam em `[0, 5]`. Com oito slots, o espaçamento por raiz
quadrada resulta em `[0, 3, 6]`.

### Checkpoints de tensores {#tensor-checkpoints}

No interpretador de bytecode, `core.math.advanced.checkpoint(segment, inputs)`
executa um segmento de tensor uma vez. Seu `GradientCheckpoint` é dono do
segmento e de seus tensores de entrada. Chame `value()` para obter o resultado
direto e `pullback(seed)` para obter uma lista de gradientes de entrada na ordem
das entradas. Cada pullback recomputa o segmento. Implemente
`CheckpointSegment.forward` de modo que a reprodução produza o mesmo resultado
a partir das entradas salvas. Seu `pullback` recebe essas entradas, a saída
recomputada e o gradiente recebido. Forneça o produto vetor–Jacobiano para sua
operação. A semente deve corresponder à forma e ao dispositivo da saída, e cada
gradiente retornado deve corresponder à sua entrada.

Para o quadrado de 3, uma semente de −2 produz o gradiente −12.

```verum
module checkpoint_doc_example;
mount core.math.advanced.{CheckpointSegment, checkpoint};
mount core.math.gpu.{ComputeDevice, CPUDevice};
mount core.math.tensor.{DynTensor, full, mul, mul_scalar};

type Square is ();

implement CheckpointSegment<Float> for Square {
    fn forward(&self, inputs: &[DynTensor<Float>]) -> DynTensor<Float> {
        mul(&inputs[0], &inputs[0])
    }

    fn pullback(&self, inputs: &[DynTensor<Float>], output: &DynTensor<Float>,
                seed: &DynTensor<Float>) -> List<DynTensor<Float>> {
        List.of(mul(&mul_scalar(&inputs[0], 2.0), seed))
    }
}

fn square_and_pullback(x: Float, seed: Float) -> (Float, Float) {
    provide ComputeDevice = CPUDevice;
    let square: Square = Square;
    let inputs: List<DynTensor<Float>> = List.of(full<Float>(&[1], x));
    let tape = checkpoint(square, inputs);
    let grads = tape.pullback(full<Float>(&[1], seed));
    (tape.value().item(), grads[0].item())
}
```

Para uma sequência de segmentos unários, `optimal_checkpoint(layers, input)`
mantém a entrada em cada fronteira de bloco. Cada bloco contém até
`ceil(sqrt(layers.len()))` camadas. Uma passagem reversa visita os blocos na
ordem inversa, recomputa as saídas de cada bloco e aplica os pullbacks dos
segmentos do último para o primeiro. Uma sequência vazia retorna a entrada e
repassa a semente diretamente. O `core.math.autodiff.checkpoint` qualificado
separadamente marca a fita de gradientes ativa no interpretador. Use a API de
tensores acima quando uma passagem reversa precisar reproduzir um segmento
fornecido.

### Escalonamento de perda em precisão mista {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` recebe um `Float`
positivo e finito. `scale_loss` aplica esse fator de escala antes de
arredondar o resultado para a precisão de armazenamento do tensor. Por exemplo,
com escala 4, um gradiente Float32 armazenado de −10 é desescalado para −2.5.
`unscale_and_check(&mut grads)` atualiza cada tensor da lista, incluindo
visualizações com passo (strided views). Ele retorna `false` quando qualquer
resultado é infinito ou NaN. Essa etapa divide a escala pela metade e reinicia
o contador de crescimento. Após 2.000 etapas finitas consecutivas, a escala
dobra. Uma atualização mantém a escala anterior se o novo valor sofrer
subfluxo para zero ou estouro para infinito.

### Hessianas de funções escalares {#hessians-of-scalar-functions}

`hessian(f)(&point)` avalia o callback uma vez e retorna uma `Matrix<Float>`
quadrada em ordem de linhas. Cada coordenada de entrada tem sua própria
derivada, inclusive coordenadas com valores iguais. Um ponto vazio resulta em
uma matriz zero por zero. O callback recebe um `Vector<Float>` compartilhado e
retorna um `Float` finito. Use `point.get_or(i, 0.0)` para ler uma coordenada.

`hvp(f, &point, &direction)` calcula a Hessiana multiplicada por uma direção
em uma única passagem direcional. Ele recebe um componente de direção finito
por coordenada de entrada. Para `f(x, y) = x³ + 2xy + xy²` em `(-2, 3)`, as
linhas da Hessiana são `[-12, 8]` e `[8, -4]`. A direção `(2, -3)` resulta em
`(-48, 28)`.

Ambas as operações diferenciam as instruções escalares alcançadas pelo
callback. Elas rejeitam uma coordenada de entrada não finita e relatam um erro
se o callback armazenar uma coordenada diferenciada em um campo de registro.

### Derivadas em modo direto para escalares {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` retorna um `JVPResult`. Chame `primal()` para tomar
por empréstimo o valor de `f(x)` e `tangent()` para tomar por empréstimo a
derivada direcional. O callback executa uma vez. Para o quadrado de 3, uma
direção de −2 dá um valor primal de 9 e uma tangente de −12. Uma direção zero
dá uma tangente zero. Para uma função que sempre retorna 3, a tangente é zero
mesmo quando sua entrada também é igual a 3.

O interpretador e o backend nativo do macOS suportam esses polinômios de
`Float`, incluindo um callback que captura um coeficiente independente. Um
registro de gradiente aninhado gera um erro de diferenciação de ordem
superior. Passar um registro com sua própria implementação de `Differentiable`
gera um erro de portador sem suporte durante a diferenciação direta escalar.

### Gradientes escalares no interpretador {#scalar-gradients-in-the-interpreter}

`grad(f)` retorna uma função derivada. `value_and_grad(f)` retorna uma função
que avalia o primal uma vez e retorna tanto seu valor quanto sua derivada. O
tipo de entrada para essas funções síncronas implementa `Differentiable` e
`Copy`. Uma testemunha `Copy` garante que aposentar a entrada não possa
executar um destrutor de usuário. As interfaces gerais `vjp` e `jvp` recebem
uma entrada `Differentiable`. Sua fita escalar executa aritmética `Float` no
interpretador.

Para `f(x) = (x − 2)⁴ + x`, `value_and_grad(f)(4.0)` resulta em `(20.0, 33.0)`,
e `value_and_grad(f)(-1.0)` resulta em `(80.0, -107.0)`.

`grad_argnums(f, positions)` recebe um callback com um argumento posicional.
Selecionar `[0]` retorna uma lista contendo a cotangente desse argumento.
Selecionar `[]` avalia o callback uma vez e retorna uma lista vazia. Uma posição
repetida ou um índice fora da lista de parâmetros do callback gera um erro
quando a transformação é construída.

`jacobian` e `gnvp` recebem um callback do tipo `fn(&Vector<Float>) ->
Vector<Float>`. Suas entradas e derivadas são vetores. Executar esses produtos
em vetores não vazios requer registro agregado, o que a fita escalar do
interpretador não suporta.

`vjp(f, x)` avalia `f` uma vez. O resultado mantém seu valor primal e as
operações registradas. Chame `primal()` para tomar esse valor por empréstimo e
`pullback(seed)` para multiplicar a derivada por uma semente cotangente. Cada
pullback começa com a semente fornecida, portanto você pode reutilizar um
resultado após diferenciar outra entrada.

Para `f(x) = x³ − 4x + 1`, o primal em 2 é 1 e a derivada é 8. Uma semente de
−0.5 resulta em −4. Em −1, o primal é 4 e a derivada é −1. Uma semente de 3
então resulta em −3. O interpretador retém a fita escalar registrada depois que
o resultado sai de escopo, portanto registros repetidos podem aumentar o uso de
memória.

No interpretador, cada registro escalar pode conter até 65.536 nós de tensor.
A entrada, resultados intermediários e quaisquer operandos registrados
separadamente contam para esse limite. Se a fita não puder armazenar outra
operação, o interpretador rejeita essa derivada. Um novo registro começa com
sua própria capacidade.

Durante o registro de gradiente escalar `Float`, um método de origem numérico
selecionado contribui com a aritmética executada por seu corpo. O receptor e
os argumentos explícitos retêm suas conexões de gradiente através da chamada,
assim como o escalar retornado. Isso abrange valores diretos e referências
locais passadas para um `self` por valor. Receptores por referência cuja origem
na fita de gradientes não possa ser recuperada produzem um erro de gradiente
sem suporte. Uma regra de derivada embutida para um nome como `sin` se aplica
quando essa operação embutida é executada. Um método de origem com esse nome
segue seu próprio corpo.

Esse comportamento do interpretador não estabelece diferenciação de tensores ou
nativa, nem valida a transformação separada do compilador para funções
`@differentiable`. Consulte [compilação de autodiff](/pt-br/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation).

### Atenção por produto escalar escalonado {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)` recebe consultas de
forma `[B,H,Q,D]`, chaves de forma `[B,H,K,D]` e valores de forma `[B,H,K,V]`.
Sua saída tem forma `[B,H,Q,V]`. Todos os três tensores compartilham um
dispositivo. Cada lote e cabeça calcula seu próprio softmax sobre as chaves com
uma escala de `1 / sqrt(D)`. A largura de atributos deve ser positiva, e uma
sequência de consultas não vazia precisa de pelo menos uma chave.

`memory_efficient_attention_pullback(q, k, v, dy)` aceita uma cotangente com a
forma da saída e retorna os três gradientes de entrada na ordem consulta, chave
e valor. O pullback recomputa uma linha de pesos de atenção por vez. Ambas as
funções suportam tensores de CPU `Float` e `Float32` no interpretador. Chame o
pullback do tensor diretamente para esta operação.

Para um lote e uma cabeça, consultas `[0, ln(3)]` e chaves `[0, 1]` dão
probabilidades de linha `[1/2, 1/2]` e `[1/4, 3/4]`. Com valores
`[[2, -1], [6, 3]]`, a saída é `[[4, 1], [5, 2]]`. Uma cotangente de saída de
`[[2, -1], [-3, 2]]` dá gradientes de consulta `[1, -0.75]`.

### Valores tangentes e coeficientes escalares {#tangent-values-and-scalar-coefficients}

`core.math.differentiable` define `Differentiable` e `AutodiffScalar`. Ambos
estão disponíveis através de `core.math` e `core.math.autodiff`. Chame
`primal.zero_tangent()` para uma identidade aditiva. Um vetor mantém seu
comprimento, uma matriz mantém suas contagens de linhas e colunas, e um tensor
dinâmico usa a forma e o dispositivo do tensor primal.

`Float`, `Vector<Float>` e `Matrix<Float>` implementam `Differentiable`. Suas
tangentes têm o mesmo tipo que o primal. `scale_tangent` multiplica cada
elemento pelo coeficiente fornecido e retorna a tangente escalonada. Tensores
dinâmicos implementam o protocolo para elementos que satisfazem `AutodiffScalar`,
que estende `RealField` com `from_float(value: Float) -> Self`.

A conversão para `Float` preserva o coeficiente. A conversão para `Float32`
arredonda para binary32. Por exemplo, 16777217 converte-se para 16777216 como
`Float32` e permanece 16777217 como `Float`. Essas conversões permitem que
regras de tensores expressem uma constante no tipo do elemento. A implementação
escalar autônoma de `Differentiable` é para `Float`. Registros definidos pelo
usuário podem implementar o protocolo diretamente. `@derive(Differentiable)`
relata o aviso `W0507` porque o compilador não possui um gerador para esse
protocolo.

---

## Camada 7 — Redes neurais {#layer-7-neural-networks}

Escolha um contrato de passagem direta (forward) pelas dependências de que a
camada precisa. `Module<In, Out>` tem um `forward(&self, input: In) -> Out`
livre de contexto. `StochasticModule<In, Out>` declara
`using [Random, ComputeDevice]` na mesma operação. Importe `Random` de
`core.context.random` e `ComputeDevice` de `core.math.gpu`. Ambos os protocolos
expõem `parameters()` e `parameters_mut()` para tomar emprestados os pesos
tensoriais.

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`, `Embedding`, `Conv1d`, `Conv2d` e as camadas de normalização
implementam `Module`. Seus construtores podem exigir um dispositivo ou
inicialização aleatória mesmo quando sua passagem direta é livre de contexto.
`Dropout`, `MultiHeadAttention`, `FeedForward` e `TransformerBlock`
implementam `StochasticModule`. Os blocos de atenção e transformer recebem
`AttentionInput(input, mask)`. Para um modelo de espaço de estados contendo
atenção, use a restrição estocástica ao chamar `Jamba`, `JambaLayer` ou
`MoETransformerBlock`.

`Dropout.new(p)` aceita `0 ≤ p < 1` e inicia em modo de treinamento. `eval()`
alterna para inferência. Inferência e treinamento com `p == 0` retornam a
entrada inalterada e fazem zero extrações aleatórias. Com `p` positivo, a
operação direta amostra uma máscara e escalona os elementos retidos por
`1 / (1 - p)`. Uma chamada a um provedor `Random` injetado implementado com
métodos comuns de registro também pode falhar em tempo de execução ao
selecionar o método do provedor.

Use `Parameterized.params()` e `params_mut()` para registros de parâmetros com
estado de gradiente. `Parameter.from_tensor(data)` recebe um tensor de ponto
flutuante existente. `Parameter.new(shape)` cria zeros e exige
`ComputeDevice`. Um otimizador recebe as referências mutáveis de parâmetros em
`step` e `zero_grad`. Tanto `SGD.simple(lr)` quanto `AdamW.new(lr, weight_decay)`
suportam ler e alterar a taxa de aprendizado através de `Optimizer`.

`core.math.simple.train` aceita um modelo que implementa tanto
`Trainable<SimpleTensor, SimpleTensor>` quanto `Parameterized`. Implemente
`zero_grad` para limpar os gradientes do modelo e `backward` para acumular a
derivada fornecida em seus parâmetros. Cada lote não vazio fornece um índice de
classe inteiro por linha de logits. O laço de treinamento limpa gradientes,
executa as passagens direta e reversa do modelo e, em seguida, passa
`params_mut()` para `AdamW.step`. O otimizador mantém seus momentos entre
épocas na mesma chamada a `train`. Uma época vazia deixa os pesos inalterados.

Por exemplo, considere um modelo de duas classes que adiciona um viés por
classe a entradas zero. Comece ambos os vieses em `1.0` e treine na classe
`1`, uma vez por época. No interpretador VBC de CPU, duas épocas com a taxa de
aprendizado embutida de `0.001` e decaimento de peso de `0.01` dão vieses de
aproximadamente `0.9979800363` e `1.0019799639`. A perda relatada cai de
`0.6931` para `0.6921`.

No modo de treinamento, `BatchNorm.new(channels).forward(input)` mantém o eixo 1
para canais e calcula a média e a variância populacional de cada canal através
do lote e de todos os eixos espaciais. A saída tem a mesma forma que a
entrada. Com a escala inicial de um e deslocamento de zero, um canal com
entrada constante produz zeros.

| Operação | Entradas |
| --- | --- |
| `Linear.new` | Largura de entrada, largura de saída, sinalizador de viés |
| `Embedding.new` | Tamanho do vocabulário, largura de embedding |
| `Conv2d.new` | Canais de entrada, canais de saída, `(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | Fatia de forma / largura / contagem de atributos |
| `MultiHeadAttention.new` | Largura de embedding, contagem de cabeças, probabilidade de dropout |
| `FeedForward.new` | Largura, largura oculta, probabilidade de dropout, ativação |
| `TransformerBlock.new` | Largura, contagem de cabeças, largura oculta, probabilidade de dropout |
| `RoPE.new` | Largura par positiva e base de frequência positiva |
| `SGD.new` | Taxa de aprendizado, momento, decaimento de peso |
| `CosineScheduler.new` | Taxa inicial, taxa mínima, passos de aquecimento, passos totais |
| `LinearWarmup` | `target_lr` e `warmup_steps` |
| `cross_entropy_loss` | Logits em ponto flutuante `[batch, classes]` e índices inteiros de classe `[batch]` |
| `mse_loss` / `binary_cross_entropy` | Tensores de predição e alvo |
| `clip_grad_norm` | Lista mutável de parâmetros e norma máxima não negativa |

As funções de ativação incluem `relu`, `gelu`, `silu`, `sigmoid`, `softmax_axis`
e `softplus`.

---

## Camada 8 — SSM e computação distribuída {#layer-8-ssm-distributed}

### `math.ssm` — modelos de espaço de estados {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

No interpretador de bytecode, `DataParallel<M, I, O>.new(model, devices)`
configura um `Module<DynTensor<I>, DynTensor<O>>` clonável para processar um
lote de linhas. `I` e `O` têm padrão `Float`. Passe uma fatia não vazia de
entradas `Device.CPU`. Em uma única entrada de CPU, `forward` chama o modelo
original uma vez. Com múltiplas entradas, ele visita os fragmentos não vazios
em ordem, entregando um clone do modelo a cada um. Os tamanhos dos fragmentos
diferem em no máximo uma linha, com as linhas extras atribuídas aos primeiros
fragmentos. Por exemplo, cinco linhas e duas entradas produzem lotes de três e
dois. As saídas são concatenadas ao longo do eixo zero na ordem de entrada. Um
lote vazio passa pelo modelo original uma vez.

`parameters()` e `parameters_mut()` expõem os pesos do modelo original.
Alterações feitas ali ficam visíveis para clones criados pelo próximo `forward`.
Entradas de GPU são rejeitadas ao construir o invólucro. No macOS, a compilação
nativa de uma passagem direta com múltiplas réplicas pode parar antes da
execução quando o compilador não consegue determinar o armazenamento de um
arranjo compactado entre desvios.

`ProcessGroup.world()` lê `WORLD_SIZE` e `RANK` do trabalhador iniciado, ou
`OMPI_COMM_WORLD_SIZE` e `OMPI_COMM_WORLD_RANK` do Open MPI. Cada par deve ser
fornecido em conjunto. Se ambos os pares existirem, seus tamanhos e ranks devem
concordar. Sem nenhum dos pares, um processo tem rank zero em um mundo de um.
`ProcessGroup.from_ranks(ranks)` recebe uma lista ordenada não vazia de ranks
de mundo distintos. Seu `rank()` é a posição do chamador nessa lista. Um
chamador fora do grupo não pode participar. [Ambiente do trabalhador](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Ambiente Open MPI](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

Em um grupo unitário, reduções preservam os valores fornecidos. `all_gather` e
`gather` adicionam um eixo inicial de comprimento um. `broadcast` e `gather`
identificam sua origem ou destino pelo rank de mundo. Uma operação coletiva
que exija um segundo processo relata que o transporte entre processos está
indisponível.

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)`
divide os atributos de saída pelo grupo. Com a coleta desabilitada, cada rank
retorna suas próprias colunas de saída. `RowParallelLinear.new(in_features,
out_features, group, input_is_parallel)` divide os atributos de entrada. Ambos
os construtores exigem `Random` e `ComputeDevice`, e a contagem de atributos
particionada deve ser divisível exatamente pelo tamanho do grupo. `with_bias()`
adiciona um viés treinável inicializado com zeros. `parameters_mut()` expõe a
matriz de pesos local seguida por seu viés opcional.

`RowParallelLinear.local_contribution(input)` calcula o produto local antes do
somatório ou do viés. Para entrada completa `[1, 2, 3, 4]` e linhas de peso
locais `[1, 2]` e `[3, 4]`, as duas contribuições são `5` e `25`. Com
`input_is_parallel` habilitado, passe apenas os atributos de entrada deste rank.
Um `forward` completo paralelo em linhas soma as contribuições e adiciona o viés
uma vez. Ele exige a coletiva do grupo, assim como um `forward` paralelo em
colunas com coleta.

`DistributedDataParallel` recebe um modelo e um grupo de processos.

`PipelineParallel.new(stages, stage_devices, num_microbatches)` recebe uma
lista ordenada de estágios unários `CheckpointSegment<T>` e seus ranks de
mundo. Para o `OneFOneBSchedule` local, `forward_backward_1f1b(inputs, &objective)`
executa cada microlote através de cada estágio, aplica o objetivo escalar e,
em seguida, chama o `pullback` de cada estágio na ordem inversa. Um
posicionamento remoto falha antes que o primeiro estágio execute. As demais
variantes de escalonamento não possuem executor.

O objetivo é um `CheckpointSegment<T>` unário cuja saída tem um elemento. Seu
pullback recebe uma semente de `1 / num_microbatches`. O `PipelineStep<T>`
retornado expõe a perda média por meio de `mean_loss()` e um gradiente de
entrada por microlote, na ordem de entrada, por meio de `input_gradients()`.
Para entradas `2` e `−1`, estágios `x²` e `3x + 1` e um objetivo quadrático, a
perda média é `92.5` e os gradientes de entrada são `156` e `−24`.

`FSDP<M, In, Out>` envolve um `Module<In, Out>`. Os tipos de entrada e saída
têm padrão `DynTensor<Float>`. Em um grupo unitário, cada parâmetro e seu
gradiente retêm suas formas e valores originais. Chamadas a `parameters_mut()`
alteram o modelo usado pelo próximo `forward`. `NoShard` e `ShardGradOp`
podem executar uma passagem direta replicada localmente. Com vários
participantes, `FullShard` exige uma troca de parâmetros e
`reduce_scatter_grads()` exige uma troca de gradientes. Solicitar qualquer uma
das trocas ou configurar precisão mista produz um erro antes de uma chamada ao
modelo ou atualização de parâmetro.

`ActorMesh.spawn(dims, init, capacity)` cria atores locais e caixas de correio
FIFO limitadas. O lançador suporta um host. Ele chama `init(rank)` uma vez por
GPU lógica e slot de pipeline na ordem dos ranks. Por exemplo,
`MeshDims.new(1, 2, 2)` cria quatro atores com ranks de 0 a 3. Use
`mesh.state_at(rank)` para ler o estado atual de um ator.

Chame `mesh.broadcast(message)` com uma mensagem clonável do tipo do ator. Sua
`List<Bool>` registra se cada caixa de correio aceitou a mensagem na ordem dos
ranks. Uma caixa de correio cheia ou fechada retorna `false`. Chamar
`mesh.process_one(rank)` entrega a mensagem mais antiga a esse ator e retorna
sua resposta opcional. Uma caixa de correio vazia relata `TryRecvError.Empty`
enquanto aberta e `TryRecvError.Disconnected` após fechar.

`mesh.slice_mesh(selector)` seleciona ranks ao longo dos eixos de host, GPU e
pipeline. Duas seleções sobrepostas endereçam os mesmos atores. Passe a malha
original ao método `broadcast`, `process_one` ou `close` de uma seleção. Para
uma malha com duas GPUs e dois slots de pipeline, selecionar a GPU 1 e todos os
slots de pipeline tem como alvo os ranks 2 e 3.

`RdmaRef<T>.from_local(value, actor)` transfere a posse para o transporte.
Forneça um `RdmaContext` confiável com um ID de domínio único e implemente
`RdmaPayload` para o tipo do valor. Cada token de região identifica uma única
geração de um registro. `fetch` e `write` verificam o domínio e a vivacidade
antes da transferência. Um registro pode expirar após `is_valid()`, portanto o
provedor deve verificar novamente o proprietário e a geração quando lê ou
escreve. A biblioteca padrão não fornece nenhum driver RDMA de hardware.

---

## Camada 9 — Agentes, RAG e guardrails {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` recebe uma mensagem de sistema e fornece o JSON
Schema retornado por `T.json_schema()`. Implemente `JsonSchemaType` e
`TryFrom<JsonValue, Error = AgentParseError>` no tipo de resultado. Exemplos
passados para `add_example` usam `core.encoding.json.JsonValue`.
`parse_response` aceita um documento JSON completo ou uma resposta JSON cercada
por bloco de código, rejeita chaves de objeto duplicadas e propaga o erro de
conversão do tipo de resultado. Um erro de sintaxe carrega seu deslocamento em
bytes na resposta.

`FunctionCall.parse_arguments<T>()` lê um documento JSON completo a partir da
chamada. Implemente `TryFrom<JsonValue, Error = AgentParseError>` em `T` para
validar os argumentos decodificados. Texto residual, cercas Markdown e valores
rejeitados pela conversão retornam um erro.

`PromptTemplate<Params>` usa os valores de texto fornecidos por
`Params.to_map()`. Para um modelo como `é {name}, {name}`, renderizar com o
nome `Ada` produz `é Ada, Ada`. A renderização preserva marcadores
desconhecidos e chaves dentro dos valores de substituição. Use
`validate(&params)` para verificar se cada marcador tem um valor fornecido.

`Agent.think(&mut self, observation: Text)` retorna uma resposta `Text`.
`Agent.act(&mut self, action: Text)` retorna `Result<JsonValue, Error>`. Seu
valor de sucesso usa `core.encoding.json.JsonValue`. Ambos os métodos recebem
uma solicitação própria (owned), que um agente com estado pode salvar após o
retorno de uma chamada.

Registre uma `Tool` com `LLMAgent.with_tool(tool)` ou `ReActAgent.with_tool(tool)`
e use o agente retornado. `Tool.execute` recebe um `Map<Text, JsonValue>`
compartilhado e retorna `Result<JsonValue, Error>`. Uma ferramenta que soma a
contagem de caracteres de um rótulo a um número recebe o texto `é,к` e o
inteiro `7` de `score(label="é,к", count=7)`, e pode retornar
`JsonValue.JsonInt(10)`. A forma JSON
`{"name":"score","arguments":{"label":"x","count":3}}` passa os mesmos tipos
de argumento. Uma ferramenta desconhecida ou um argumento nomeado malformado
retorna um erro.

Uma chamada de ferramenta bem-sucedida adiciona seu resultado JSON à conversa.
Uma execução ReAct apresenta esse resultado ao modelo como sua próxima
observação, ou apresenta o erro quando uma ferramenta falha. Uma resposta final
encerra o laço. Esgotar `with_max_iterations(n)` retorna um erro. Substituir
uma ferramenta sob o mesmo nome preserva a ferramenta em qualquer outro agente
que ainda seja dono dela. Chamadas `act` diretas consecutivas no mesmo
`LLMAgent` registrado podem relatar um diagnóstico de referência armazenada
durante a verificação de tipos.

Um `LLMAgent` inclui o prompt de sistema e os turnos anteriores quando gera uma
resposta. `generate(&prompt)` lê o histórico da conversa. `think(observation)`
também salva a mensagem do usuário e a resposta do assistente como um turno.
Chamar `reset()` limpa os turnos e preserva o prompt de sistema.

`with_max_tokens(n)` limita cada resposta a `n` tokens gerados. Um orçamento
zero pula a chamada ao modelo. Com um orçamento positivo, o tokenizador deve
fornecer um prefixo não vazio. O modelo recebe o prefixo completo em cada etapa
e fornece logits com forma `[1, prefix length, vocabulary]`. A geração para
antes de adicionar EOS (ID de token 2) à resposta.

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` aceita
implementações separadas de `Guardrail`. Por exemplo, um
`LengthGuardrail.max_only(3).with_truncation()` de entrada passa `"écl"` para o
agente para a observação `"éclair"`. A regra de saída verifica a resposta de
`think`. Uma ação bloqueada retorna um erro antes que `act` alcance o agente
subjacente.

`GuardedAgent<A>` usa `GuardrailChain` como padrão para ambos os tipos de
política. Uma cadeia que é dona de regras heterogêneas gera um erro em tempo
de execução ao liberar uma regra apagada (erased). Chamadas mutáveis repetidas
em um agente com essas cadeias também podem produzir um diagnóstico de
referência armazenada durante a verificação de tipos. Tipos de regra concretos
preservam suas informações de posse.

`LlmTokenizer.encode(&text)` retorna uma `List<U32>`, e `decode(tokens)` recebe
um `&[U32]`. Para alimentar IDs de token a um modelo, construa um tensor de
CPU com `DynTensor.from_indices(values, shape)`. Os valores de entrada são um
`&[USize]` em ordem de linhas e sua contagem deve ser igual ao produto das
dimensões. `to_indices()` retorna os valores inteiros exatos em ordem de
linhas.

`SpeculativeDecoder.new(draft, target, k)` recebe dois modelos causais que
implementam `Module<DynTensor<USize>, DynTensor<Float>>`. Passe um tensor de
tokens de CPU não vazio com forma `[1, length]` para `generate_step(&ids)`.
Cada modelo recebe um prefixo completo e retorna logits com forma
`[1, prefix length, vocabulary]`. O rascunho (draft) propõe `k` tokens
gananciosos. Uma única chamada ao alvo verifica as propostas em relação às
predições das posições de entrada anteriores.

O resultado é um par contendo a `List<U32>` emitida e seu comprimento. Na
primeira discordância, a lista termina com a correção do alvo. Se todas as
propostas coincidirem, a lista inclui um token adicional do alvo. Um orçamento
zero chama o alvo uma vez e retorna um token.

`ContinuousBatcher.new(model, max_batch_size)` aceita um tamanho de lote
positivo. Submeta IDs de token e um orçamento de geração com `add_request` e
guarde o ID de solicitação retornado. Cada `step()` admite solicitações na
fila em ordem de chegada, faz uma chamada ao modelo para as solicitações
ativas que precisam de tokens e retorna pares `(id, tokens)` concluídos. Uma
solicitação é concluída ao atingir seu orçamento de tokens ou em EOS (ID de
token 2). Uma solicitação com orçamento zero retorna uma lista vazia. Um
orçamento positivo exige um prefixo não vazio.

O modelo recebe um tensor de CPU preenchido à direita com forma `[batch, time]`
e retorna logits com forma `[batch, time, vocabulary]`. O escalonador obtém
cada predição no token final dessa solicitação. Uma etapa contendo apenas
solicitações com orçamento zero pula a chamada ao modelo.

No interpretador, `sample_top_p(logits, p)` trata os elementos de um
`DynTensor<Float>` não vazio como uma única distribuição. Ele ordena as
probabilidades de tokens da maior para a menor, mantém o prefixo mais curto
cujas probabilidades somam pelo menos `p` e amostra dentro desse prefixo. O
`U32` retornado é o índice em ordem lógica de linhas. Com massa de
probabilidade zero, o amostrador seleciona o token mais provável. Um tensor
vazio ou um `p` fora de `[0, 1]` gera um erro. O backend nativo reduz essa
operação a argmax para todo `p`.

```verum
type KVCache is { ... };                       PagedKVCache.new(num_blocks, block_size, num_heads, head_dim)

LLMAgent.new(model, tokenizer, system_prompt)
ReActAgent.new(model, tokenizer)
MemoryStore.new(embedding_model, embedding_dimension)

flash_attention(q, k, v, causal) / paged_attention(...)
sample_top_p(logits, p) / sample_temperature(logits, t) / sample_greedy(logits)

type ChatMessage is { role: AgentRole, content: MessageContent, name: Maybe<Text> };
type FunctionSchema is { name: Text, description: Text, parameters: JsonSchema };
type ExecutableTool is protocol {
    fn schema(&self) -> FunctionSchema;
    fn execute(&self, arguments: Text) -> Result<JsonValue, Error>;
}

QuantizedLinear.from_float(&layer, bits)
```

`QuantizedLinear.from_float(&layer, bits)` constrói uma camada de inferência a
partir de uma `Linear` e preserva seu viés opcional. Cada linha de saída da
matriz de pesos recebe sua própria escala e ponto zero. Ambas as larguras de
código suportadas, 4 e 8 bits, usam armazenamento de bytes com sinal. No
interpretador, `forward` aceita um vetor de entrada ou um lote de vetores cuja
última dimensão é a largura de entrada.

`CallableTool<Params, Output>` analisa um documento JSON e chama a função
fornecida quando `Params.try_from` aceita seu valor. Implemente
`JsonSchemaType` e `TryFrom<JsonValue, Error = AgentParseError>` no tipo de
parâmetro, e `Into<JsonValue>` no tipo de saída. Por exemplo, uma ferramenta
que dobra um inteiro não negativo retorna `JsonValue.JsonInt(14)` para o texto
de argumento `7`. JSON malformado e valores rejeitados pelo tipo de parâmetro
produzem um erro.

`FunctionCallingAgent.with_tool(tool)` registra uma `ExecutableTool`. Seu
esquema fornece o nome, a descrição e o esquema de parâmetros enviados ao
modelo. `generate_with_tools(messages)` aceita uma resposta de modelo com um
arranjo `tool_calls`. Cada entrada fornece um ID, um nome e um valor de
argumento JSON. Por exemplo, esta resposta chama duas ferramentas aritméticas
em ordem.

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

Quando `offset` soma três e `scale` multiplica por três, a próxima entrada do
modelo contém `5` em `first` e `12` em `second`. Erros de ferramenta também
carregam seu ID de chamada. O modelo pode então retornar seu texto final. Um
lote que exceda o orçamento restante executa zero chamadas. Um argumento
ausente ou lote vazio retorna um erro. `ToolChoice.Required` exige uma chamada
inicial, `Specific(name)` verifica todo o lote em relação a esse nome e `None`
pula o despacho de ferramentas.

`FunctionCallResult.success(id, value).to_message_content()` retorna
`MessageContent.FunctionResultContent`. Seu campo público `name` contém o ID
da chamada e seu campo público `content` contém o texto JSON do resultado.

`MemoryStore.new(model, dimension)` recebe um modelo de embedding que retorna
um vetor finito e não nulo da dimensão especificada para cada texto.
`add(content, metadata)` armazena uma entrada. `add_batch(contents, metadata_list)`
pareia cada texto com o mapa de metadados na mesma posição e exige listas de
mesmo comprimento.

`retrieve(&query, k)` retorna até `k` pares de texto e similaridade por cosseno,
ordenados por pontuação com entradas anteriores primeiro em caso de empate. Um
armazenamento vazio ou um limite zero retorna uma lista vazia sem invocar o
modelo. `remove(predicate)` remove cada entrada cujos metadados satisfaçam o
predicado.

### `math.guardrails` {#math-guardrails}

Use `ClassificationResult.new()` para criar um resultado vazio. Chame
`set_score(label, score)` para registrar ou substituir uma confiança entre 0 e
1 inclusive. `get(&label)` retorna `Maybe<Float>`. Um rótulo ausente retorna
`Maybe.None`. Uma pontuação de zero retorna `Maybe.Some(0.0)`.
`exceeds_threshold(&label, threshold)` aceita igualdade e retorna `false` para
um rótulo ausente.

| API | Finalidade |
|---|---|
| `ContentClassifier.new(model)` | Envolve um modelo com os limiares padrão de categoria. |
| `Guardrail` | Protocolo para verificar texto de entrada e saída. |
| `PIIFilter.with_patterns(patterns, replacement)` | Usa padrões de ocultação e texto de substituição fornecidos pelo chamador. |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | Verifica pontuações de tópicos em relação às listas configuradas. |
| `GuardrailChain.new(mode)` | Monta verificações de entrada e saída sob um `GuardrailMode`. |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | Anexa verificações separadas à entrada e à saída do agente. |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight tem padrão 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` aceita uma fatia emprestada de documentos. Um chamador pode
construir uma `List<Document>` local e passar sua fatia a um armazenamento
genérico. Um armazenamento que mantenha documentos além da chamada deve ser
dono dos dados que retém. A implementação HNSW clona documentos que possuem
embeddings.

`TextChunker.chunk` mede o tamanho e a sobreposição em valores escalares Unicode.
O separador conta para o tamanho-alvo. Com um alvo de quatro, uma sobreposição
de um e `|` como separador, `A𝄞|λ|界` produz `A𝄞|λ` e `λ|界`. Parágrafos
permanecem intactos, portanto um fragmento (chunk) pode exceder o alvo.

`TextChunker.chunk_with_metadata(&text, &metadata)` retorna uma lista de
documentos. Cada documento é dono de um mapa de metadados com as entradas
fornecidas, o `chunk_index` baseado em zero e a contagem `total_chunks`. Um
`source` textual fornece o prefixo do ID do documento. Por exemplo, uma origem
`manual` dá `manual_0` e `manual_1`. Uma origem ausente ou de outro tipo dá o
prefixo `doc`. O mapa de entrada mantém seu conteúdo original.

`Document.clone()` dá à cópia seu próprio mapa de metadados. Você pode
substituir ou adicionar uma entrada de metadados na cópia enquanto o documento
original mantém suas entradas.

`HNSWIndex.search(&query, k)` classifica vizinhos por distância euclidiana e
retorna até `k` pares de ID de documento e pontuação de similaridade. A
pontuação é `1 / (1 + distance)`, de modo que vizinhos mais próximos aparecem
primeiro. Uma busca com `k = 0` retorna uma lista vazia.

---

## Matemática pura {#pure-mathematics}

Interfaces, modelos executáveis e suposições matemáticas explícitas usadas
pelo sistema de verificação e por `theory_interop`. O suporte varia por ramo:
um protocolo declarado, uma verificação booleana de lei e uma prova verificada
pelo núcleo fornecem garantias diferentes.

- **`algebra`** — grupos, anéis, corpos, reticulados, módulos.
- **`graph`** — estruturas de grafos categoriais/simpliciais/espectrais.
  `graph.dijkstra` calcula pesos mínimos a partir de um vértice em um grafo
  direcionado com pesos de aresta não negativos. O `Map` retornado atribui
  zero ao vértice inicial, mesmo que esteja ausente do grafo, e omite outros
  vértices inalcançáveis. Arestas paralelas e arestas de peso zero participam
  do mesmo cálculo de caminho. O interpretador executa o algoritmo sobre
  `AdjacencyList`. No macOS, a compilação nativa para ao resolver o iterador
  de intervalo inteiro na varredura de distância mínima.
- **`category`** — categorias, funtores, transformações naturais, adjunções,
  mônadas, limites, colimites.
- **`topology`** — topologia geral (point-set), variedades, homologia.
- **`analysis`** (e `analysis_axioms`) — análise real, funcional, teoria da medida.
- **`logic`** — proposições como tipos, termos de prova, decidibilidade.
- **`hott`** — HoTT cúbica: `I`, `HottPath`, `refl`, `transport`, `hcomp`,
  `Equiv`, `IsContr`, `IsProp`, `ua`, `funext`, `S1`, `Susp`, `Trunc`,
  `Quotient`, além dos portadores concretos `PathInt` (`refl_int`, `path_trans`,
  `path_inv`, `path_is_refl`). Um provedor de quociente `Q` usa uma relação `R`
  que implementa `QuotientRelation<A>`. Para um par ordenado `(a, b)`, `R.at(a, b)`
  fornece o tipo de sua evidência. Dada uma testemunha desse tipo, `Q.relate(a, b, witness)`
  retorna um caminho de `Q.class(a)` até `Q.class(b)`.
- **`hott_theorems`** — teoremas provados de transporte em HoTT, grupoide de
  caminhos, `ap` e teoremas concretos de `PathInt` (veja abaixo).
- **`cubical`** — operações de intervalo, `Face`, `comp`, `Glue`.
- **`simplicial`** — `SimplicialSet`, `KanComplex`, `InfinityGroupoid`.
- **`infinity_category`** — `QuasiCategory`, `InfinityFunctor`, `MappingSpace`.
- **`infinity_topos`** — `Sieve`, `GrothendieckTopology`, `InfPresheaf`,
  `InfSheaf`, `InfinityTopos`, `GeometricMorphism`, `DescentObstruction`.
- **`kan_extension`** — `InfLeftKanExtension`, `InfRightKanExtension`,
  `PointwiseKanExtension`.
- **`fibration`** — `GrothendieckFibration`, `CartesianMorphism`.
- **`model_category`** — `QuillenModelStructure`, `WeakEquivalenceClass`,
  `CofibrationClass`, `FibrationClass`, `TrivialCofibration`,
  `TrivialFibration`, `CofibrantObject`, `FibrantObject`,
  `ModelHomotopyCategory`, `QuillenAdjunction`, `QuillenEquivalence`.
- **`operad`** — opérades, opérades `E_n`, ∞-opérades.
- **`number_theory`** (e `number_theory_axioms`) — naturais de Peano,
  primos, divisibilidade, aritmética modular.
- **`coding`** — código de Hamming binário `[7, 4, 3]` e plano de Fano `PG(2, 2)`
  (veja abaixo).

### Teoremas da Teoria de Tipos Homotópica (`core.math.hott_theorems`) {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems` prova propriedades de transporte, grupoide de caminhos,
funtorialidade e caminhos de inteiros sobre as primitivas em `core.math.hott`
com zero declarações `axiom`:

| Grupo | Tática de descarga | Teoremas provados |
| --- | --- | --- |
| Lemas de transporte (`@verify(formal)`) | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| Estrutura de grupoide de tipos (`@verify(formal)`) | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| Funtorialidade de `ap` (`@verify(formal)`) | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| Leis concretas de `PathInt` e igualdade | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### Codificação algébrica (`core.math.coding`) {#algebraic-coding-core-math-coding}

`core.math.coding` implementa o código de Hamming binário perfeito `[7, 4, 3]`
sobre `F_2` com aritmética pura de bits, juntamente com seu estrato de peso 3 —
o plano de Fano de sete retas `PG(2, 2)`. As palavras são máscaras de bits `Int`
nas quais a coordenada `j ∈ 1..=7` corresponde ao bit `j - 1` e a coluna `j` da
matriz de verificação de paridade `H` é `binary(j)`, de modo que a síndrome de
um erro de bit único na coordenada `j` é igual a `j`.

| Item | Assinatura / Valor | Semântica |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | Máscaras de linha de verificação de paridade do código de Hamming `[7, 4]` |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | Contagem populacional SWAR sem laços (`result >= 0`) |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | Peso módulo 2 (`0` ou `1`) |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | `0` em palavras-código, ou coordenada `1..=7` do único erro de bit único mais próximo |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `true` sse `hamming_syndrome(w) == 0` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | Corrige qualquer erro de bit único (identidade em palavras-código) |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | Codificador sistemático que posiciona `d0..d3` nas coordenadas `3, 5, 6, 7` e bits de paridade em `1, 2, 4` |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | Extrai o nibble de dados de 4 bits (`0..15`) de uma palavra-código |
| `hamming_codewords` | `fn() -> List<Int>` | Todas as 16 palavras-código em ordem crescente |
| `fano_lines` | `fn() -> List<Int>` | Sete retas de Fano de `PG(2, 2)` como máscaras de palavras-código de 7 bits com peso 3 |
| `fano_lines_points` | `fn() -> List<List<Int>>` | Sete retas de Fano como subconjuntos de 3 pontos `{p, (p + 1) % 7, (p + 3) % 7}` de `{0..6}` |

Teoremas provados (`proof by auto`) em `core.math.coding`:
`hamming7_perfect_tiling` (bolas de raio 1 em torno das 16 palavras-código
ladrilham todas as 128 palavras de 7 bits de forma única) e
`hamming7_weight_census` (distribuição exata de pesos `1, 0, 0, 7, 7, 0, 0, 1`).

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // corrompe a coordenada 5
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### Modelos categoriais e evidência de leis {#categorical-models-and-law-evidence}

Uma `InfinityCategory` declara seu tipo de objeto `Object`, seu tipo de seta
`Arrow` e as operações puras de extremidade `source` e `target`. Para
`p: &F` com `F: InfPresheaf<C>`, `p.sections(c)` é o tipo das seções desse
pré-feixe no objeto `c`. A restrição ao longo de `f: C.Arrow` recebe uma
seção do tipo `p.sections(C.target(f))` e retorna uma do tipo
`p.sections(C.source(f))`. Uma seção de outro pré-feixe ou outra extremidade
precisa de evidência de que os dois tipos concordam.

Um sítio pareia uma categoria com uma topologia sobre essa categoria. Dados
`category: C` e `topology: J`, onde `J: GrothendieckTopology<C>`,
`Site.new(category, topology)` constrói um `Site<C, J>`. Seus métodos
`category()` e `topology()` tomam os valores fornecidos por empréstimo. Por
exemplo, em uma categoria com um objeto e sua seta identidade, a topologia mais
grossa exige que a peneira contenha a identidade. A topologia na qual toda
peneira cobre também aceita a peneira vazia.

O modelo terminal `point_simplicial_set()` implementa `InfinityTopos` com um
objeto e uma seta, ambos do tipo `()`. Sua apresentação por pré-feixes usa a
categoria vazia. Em cada grau, a única família vazia de componentes corresponde
ao simplex constante no vértice zero. Tomar uma face ou uma degenerescência
rejeita um simplex em um vértice diferente. Nesse modelo, `is_presentable()`
retorna `true`, e `is_cocartesian_closed()` verifica as duas composições de
avaliação e transposição na seta única. Ambos os métodos retornam `Bool`.
[Modelo de ponto terminal](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

Um modelo `SheafInfinityTopos<C>` declara sua `Topology`, um tipo de
feixificação (sheafification) para cada pré-feixe e um tipo de feixe
representável para seu mergulho de Yoneda. Para um `site: Site<C, X.Topology>`,
`construct_sheaf_topos<C, X>(site)` chama `X.from_site(site)` e retorna o
modelo `X` escolhido pelo chamador.
[Declarações de feixe e sítio](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

Para morfismos geométricos `f: X → Y` e `g: Y → Z`,
`compose_geometric(f, g)` retorna um morfismo de `X` para `Z`. Chamar
`apply_direct_image(&simplex)` aplica as ações diretas de `f` e depois de `g`.
Chamar `apply_inverse_image(&simplex)` aplica as ações inversas de `g` e
depois de `f`. As duas categorias intermediárias devem concordar.
`id_geometric<X>()` fornece ações identidade que preservam o simplex de
entrada. A biblioteca armazena as declarações de adjunção e de exatidão à
esquerda como booleanos. Avaliar um mapa de simplex verifica sua ação nessa
entrada.
[Declarações de morfismo geométrico](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)
expõe `Category<Obj, Mor>` com portadores explícitos de objeto e morfismo.
`Mor` é um tipo plano: `source` e `target` são operações, não índices que
restringem quais objetos um morfismo conecta. `compose(f, g)` significa **g após f**.
Sua assinatura não impõe `target(f) == source(g)`; um modelo geral deve tratar
essa condição de domínio explicitamente.

Os métodos `left_identity`, `right_identity` e `associativity` retornam
`Bool`. Eles são consultas diagnósticas. Conformidade com o protocolo e um
`true` retornado não estabelecem as leis universais de categoria nem fornecem
valores de prova do núcleo.

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr)
fornece `TerminalCategory`, implementando `Category<(), ()>`. Ela tem um objeto
e uma seta, portanto todo par de setas é componível. Suas operações de
identidade, composição, origem e destino são executáveis; as consultas de lei
comparam expressões construídas a partir dessas operações. A verificação de
código-fonte, um consumidor genérico de categoria e a serialização/execução VBC
exercitam esse modelo concreto. Ele não é uma implementação de Set, Cat ou Top,
e o módulo não fornece nenhuma testemunha universal de acessibilidade ou de
construção de Grothendieck.

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr)
retém os portadores em `AccessibleCategory<Obj, Mor, kappa>` e
`LambdaPresentable<Obj, Mor, C, lambda>`, onde `C` deve implementar
`Category<Obj, Mor>`. O `underlying_object` de um objeto apresentável retorna
`Obj`. Essas interfaces declaram requisitos de modelo; suas consultas
booleanas não são provas de regularidade, apresentabilidade ou acessibilidade.
Declarações escritas como `axiom` permanecem suposições explícitas.

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)
armazena apresentações finitas. Construir `FiniteCategory` ou adicionar uma
entrada na tabela não certifica suas leis. Suas APIs de busca de identidade e
composição retornam `Text` vazio para entradas ausentes, portanto os
chamadores não devem interpretar uma entrada ausente como uma identidade ou
composto estabelecido.

O
[verificador nativo de categorias finitas](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)
separado valida um instantâneo de apresentação finita. Ele exige uma
identidade para cada objeto e um composto para cada par componível, verifica
extremidades e verifica equações de identidade e associatividade. Ele também
reverifica entradas de tabela armazenadas, incluindo aquelas afetadas pela
substituição de um morfismo. Esse verificador não é invocado automaticamente
pela API de apresentação de Verum, e o sucesso para um modelo finito enumerado
não prova uma afirmação sobre uma categoria infinita.

### Fundamentos de ∞-topos {#topos-foundations}

O módulo de nível superior `core.math` reexporta `OrthomodularLattice` de
`core.math.algebra`, `MeasurableSpace` de `core.math.analysis` e
`SymmetricMonoidalCategory` de `core.math.category`.

- **`quantum_logic`** — `EpistemicHilbertSpace`, medida, comutador.
- **`giry`** — `ProbabilityMeasure`, mônada de Giry, `LlmOracle`.
  Use `FunctorProposal.new(name, log_prob)` para fornecer pontuações na ordem
  do vocabulário. `softmax_probs(&proposals)` do oráculo retorna uma
  probabilidade por proposta na mesma ordem. Na temperatura 2, pontuações de
  `2 * ln(3)`, zero e infinito negativo dão probabilidades de 0.75, 0.25 e
  zero. Infinito negativo mascara uma proposta. Uma lista vazia produz uma
  lista vazia. Uma lista não vazia deve conter uma pontuação finita. O método
  rejeita NaN e infinito positivo, e o oráculo exige uma temperatura finita
  positiva.
- **`epistemic`** — grafos finitos de asserções e cobertura de status.
  `Theory.is_covered_by(&witnesses)` aceita uma lista de mapas de IDs de
  asserção para `EpistemicStatus`. Cada asserção-alvo deve ocorrer em pelo
  menos um mapa em seu status ou acima dele. Mapas diferentes podem testemunhar
  asserções diferentes. Um alvo vazio é coberto pela família vazia. Uma
  asserção-alvo retratada ainda precisa de uma testemunha sob seu próprio ID.
  [Declarações de teoria e status](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — estrutura coesiva: Π ⊣ Disc ⊣ Γ ⊣ coDisc.
- **`day_convolution`** — convolução de Day finita, a unidade de Yoneda e
  `CognitiveExtension`.
- **`sdg`** — geometria diferencial sintética: `D`, `TangentBundle`,
  `JetBundle`, `DifferentialForm`, `DeRhamComplex`, `SdgConnection`
  (`flat_connection`, `curvature`, `parallel_transport`), e invólucros modais
  `ImModality` / `RhModality`.

#### Esperanças e entropia relativa {#expectations-and-relative-entropy}

Um `MeasuredSpace` fornece `integrate_reference`, que integra um observável
escalar sobre sua medida de referência. Use `Shared.new(space)` uma vez e
passe clones desse manipulador para densidades na mesma medida de referência.
`ProbabilityMeasure.new(density, reference)` exige uma densidade do tipo
`fn(Float) -> NonNegative`, onde `NonNegative` vem de `core.math.constants`.
O construtor verifica se a massa integrada difere de um em no máximo `1e-12`.
`measure.expect(&observable)` pondera o observável pela densidade. Pontos de
densidade zero contribuem com zero, mesmo quando o observável é infinito ali.

Por exemplo, dê aos pontos 0 e 1 pesos de referência 2 e 1. Densidades
`p = (1/8, 3/4)` e `q = (1/4, 1/2)` então dão probabilidades `(1/4, 3/4)` e
`(1/2, 1/2)`. A média de `p` é 0.75. Com logaritmos naturais,
`kl_divergence(&p, &q)` é cerca de 0.130812 e a reversa é cerca de 0.143841.
Um conjunto de massa `p` positiva onde `q` se anula dá infinito positivo.
`RadonNikodym.new(q, p)` fornece a densidade de `p` em relação a `q`, aqui 0.5
no ponto 0 e 1.5 no ponto 1. O construtor rejeita massa `p` positiva em um
conjunto `q`-nulo. Sua derivada assume o valor zero em pontos nulos comuns.

Uma medida de Dirac avalia o observável em seu ponto. Construa uma com
`giry_unit(reference, point)`, ou use `measure.into_giry()` para uma densidade.
`giry_map(mu, f, target)` calcula esperanças compondo o observável com `f`.
`giry_bind(mu, kernel)` integra a esperança condicional do núcleo contra `mu`.
Construa o núcleo com `MarkovKernel.new(source, target, conditional)`, usando a
mesma origem compartilhada que `mu`. Para compor dois núcleos, compartilhe o
primeiro destino com a segunda origem.

`core.math.quantum_logic.axiom_antitone(a, b)` e `axiom_orthomodular_law(a, b)`
aceitam um `OrthomodularLattice` com `PartialEq`. Ambos derivam a ordem de
`a.meet(b).eq(a)`. Quando `a ≤ b`, o primeiro verifica `b⊥ ≤ a⊥` e o segundo
verifica `a ∨ (a⊥ ∧ b) = b`. Ambas as implicações valem quando `a ≤ b` é falso.
`Bool2` e `Pow2` em `core.math.examples` fornecem essa igualdade.

Em `core.math.day_convolution`, `Presheaf<C>` carrega o manipulador do
conjunto de seções, a restrição e as funções de funtorialidade para uma
categoria base `C: Category<Int, Int>`. Chame `day_conv(base, f, g)` para
parear dois pré-feixes nessa categoria. Os cinco argumentos de `convolve` são a
convolução emprestada, uma testemunha emprestada implementando `SmcFull<C>`, o
objeto-alvo e duas funções que enumeram as seções de `f` e `g` em um objeto.
Para cada seta de `a ⊗ b` ao alvo, o resultado contém uma `FactorizationTriple`
por par de seções. Seus campos públicos são `obj_a`, `obj_b`, `mor`, `fa` e
`gb`. Essa lista é a apresentação livre da cofim (coend). Calcular a cofim em
si exige quocientar por reindexação ao longo de morfismos.
[Declarações de convolução de Day](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` recebe um modelo implementando `CohesiveStructure<H>`
e coleta seu topos base, quatro funtores, três modalidades compostas e três
testemunhas de adjunção em um registro `CohesiveToposData<H>`.
`differentially_cohesive_data<H, M>` recebe um modelo `DifferentiallyCohesive<H>`
e inclui suas três modalidades infinitesimais e mais duas adjunções em
`DifferentiallyCohesiveData<H>`. Ambos exigem `H: InfinityTopos`. O modelo
fornece funções síncronas sobre manipuladores inteiros de objetos.

`composed_apply<H>(&modality, &handle)` aplica a função interna uma vez e
passa seu resultado para a função externa. A modalidade retém seu topos
ambiente declarado `H`. Quando a função interna soma quatro e a função externa
triplica o resultado, a modalidade de forma composta mapeia o manipulador `5`
para `27`.
[Declarações coesivas](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

Construir objetos transformados e provar as leis de coesão para uma carga útil
exige um modelo ambiente concreto e mapas de comparação verificados. Os
invólucros modais em `sdg` expõem seus valores subjacentes.
[Declarações de SDG](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### Coberturas de Čech finitas {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)`
retorna `Result<CechNerve, CechNerveError>`. No nível `k`, um componente
consiste em `k + 1` posições ordenadas na cobertura. O índice representa os
níveis 0 a 5 e aceita no máximo `MAX_CECH_COMPONENTS` (1.000.000) componentes
entre os níveis solicitados. Ele verifica a contagem antes de alocar sua cópia
da cobertura. Ele calcula tuplas individuais sob demanda.

`component_count(level)` fornece o número de tuplas.
`component(level, ordinal)` retorna seus manipuladores de membros em ordem
lexicográfica de posição. `face(level, ordinal, position)` remove uma posição, e
`degeneracy(level, ordinal, position)` a repete. Essas operações retornam
`Maybe`. Manipuladores iguais em posições diferentes mantêm ordinais separados.
Para uma cobertura `[1001, -12]`, o ordinal 2 no nível 1 denota `[-12, 1001]`.
Suas faces têm ordinais 0 e 1.

`check_descent(&restrictions, &local_sections, &nerve, candidate)` verifica uma
seção inteira global proposta de um pré-feixe finito com valores em conjuntos.
Forneça uma implementação de `CechRestrictions` cujo `to_member` restringe o
candidato a um membro da cobertura. Seus `from_first` e `from_second` restringem
as duas seções locais à mesma sobreposição ordenada. Uma cobertura não vazia
exige o nível 1. A verificação compara todas as seções locais e cada
sobreposição ordenada exatamente. Uma falha identifica os dados ausentes ou a
primeira discordância. O sucesso verifica esse candidato. A existência de uma
seção para toda família compatível, a unicidade e a descida superior exigem
evidência matemática adicional.

Os chamadores fornecem os mapas de restrição primeiro e tratam o `Result`
retornado por `compute_cech_nerve` antes de verificar o candidato.
[Declarações de Čech finitas](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### Diversos {#miscellaneous}

- **`complex`** — números complexos (`Complex<T>`).
- **`category_finite`** — apresentações de categorias finitas: objetos,
  morfismos, tabelas de identidade e composição.
- **`bitvec`** — vetores de bits de largura fixa para hardware verificado e criptografia.
- **`observational`** — teoria de tipos observacional (`OttType`, `OttValue`, `OttEqResult`).
- **`examples`** — implementações de referência funcionais cobrindo as camadas de
  álgebra, categorias, simplicial e topologia.
- **`internal`** — `core.math.bytecode.FunctionBody` exporta VBC em linha reta
  para aritmética escalar, contagens de bits e metadados de tensores.
  `core.math.mlir.MLIRBuilder` exporta MLIR escalar. `emit` infere o tipo de
  resultado e `emit_typed` verifica o tipo solicitado. Ambos os construtores
  verificam tipos de operandos e posse antes de anexar uma instrução. Use
  `finish` para exportar os bytes ou o texto do módulo sem executar o código
  gerado.

  Em `core.math.internal`, `ffi_symbol` procura um par exato de biblioteca e
  símbolo nas entradas `FFIExport` fornecidas por você. Correspondências
  ausentes ou duplicadas retornam um erro. `ffi_call_raw` verifica a aridade
  antes de chamar o adaptador registrado. O adaptador recebe de zero a três
  argumentos `USize` e retorna um `USize`. A busca nunca carrega uma biblioteca
  nem trata um inteiro como endereço de função.

  `copy_bytes` e `fill_bytes` validam todo o intervalo antes de gravar. Para
  intervalos sobrepostos dentro de uma fatia de bytes mutável, use
  `copy_bytes_within`. A função `compare_bytes` compara bytes sem sinal,
  incluindo zeros. Intervalos inválidos retornam `Result.Err(ByteSpanError)`.

  `Value.from_int(n)` retorna um `IntegerValue`. Inteiros com sinal de 48 bits
  cabem em uma palavra VBC. Fora desse intervalo, o valor é dono de uma carga
  útil `I64`. Chame `to_int()` para recuperar o número original. Um índice de
  tabela de VM é inválido como palavra em linha (inline).

- **`simple` / `advanced`** — API de conveniência / API refinada.
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)` toma
  emprestado um intervalo de uma `List<Byte>` existente. Ele retorna
  `Maybe.Some(workspace)` quando o intervalo cabe na lista inicializada e seus
  bytes ocupam endereços consecutivos. Um intervalo vazio é válido. Posições
  fora do intervalo e intervalos não vazios de slots de bytes do tamanho de uma
  palavra retornam `Maybe.None`. O espaço de trabalho usa o armazenamento
  endereçável pelo host fornecido.

  `workspace.alloc(size, alignment)` retorna uma fatia mutável de exatamente
  `size` bytes. O alinhamento é uma potência positiva de dois medida no
  endereço real de armazenamento, incluindo a posição inicial de uma subfatia.
  Espaço insuficiente e alinhamento inválido retornam `Maybe.None` e preservam
  o cursor. Uma solicitação de zero bytes pode consumir preenchimento de
  alinhamento. Armazenamento vazio sem endereço de byte suporta alinhamento um.
  `capacity()` relata o comprimento original, `used()` inclui o preenchimento e
  `remaining()` relata o espaço ainda disponível. Após o uso final de uma fatia
  retornada, `reset()` torna todo o buffer disponível novamente e preserva seu
  conteúdo.

  Para fazer reservas sucessivas, passe o espaço de trabalho para uma função
  que receba `&mut Workspace`. Uma segunda `alloc` direta em um espaço de
  trabalho local extraído de `Maybe.Some` pode relatar `E312` mesmo após o
  uso final da primeira fatia.
- **`tactics`** — biblioteca de táticas para automação de provas.

---

## Pacotes fundacionais e de frameworks {#foundational-and-framework-packages}

Ao lado das camadas de computação científica e matemática pura, `core.math`
hospeda quatro subdiretórios e um conjunto de módulos MSFS e Diakrisis de nível
superior que dão suporte a metaclassificação formal, auditoria de fronteiras de
prova e interoperação entre frameworks.

:::info{title="Distinguindo teoremas provados de axiomas @framework"}
Módulos neste ramo combinam dois tipos distintos de declarações:

- **Declarações `theorem` provadas** são descarregadas pela pilha de
  verificação de Verum (`proof by auto`, `proof by cubical`, etc.) e não
  introduzem novas suposições externas além de quaisquer símbolos que citam.
- **Declarações `axiom` com `@framework(<corpus>, "<citation>")`** são
  postulados explícitos de fronteira confiável que citam resultados da
  literatura matemática externa. Toda dependência transitiva de um axioma
  `@framework` é registrada em certificados de prova e enumerada por
  `verum audit --framework-axioms`.
:::

### Subdiretórios em `core/math/` {#subdirectories-under-core-math}

| Subdiretório | Anel | Conteúdo | Teoremas provados vs axiomas `@framework` |
| --- | --- | --- | --- |
| `frameworks/` | Anel 5 (`frameworks.msfs.key_symbols` no Anel 2) | Pacotes de citações externas: `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis` (metaclassificador), `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`; subdiretórios aninhados `owl2_fs/` (Semântica Direta W3C OWL 2 em `types`, `count`, `object_property`, `data_range`, `class_expr`, `class_axiom`, `object_property_axiom`, `data_property_axiom`, `datatype_definition`, `key`, `assertion`), `msfs/` (`baseline`, `key_symbols`, `self_containment`, `strcat`, `axis_surface`), `bounded_arithmetic/` (`v_0`, `v_1`, `s_2_1`, `v_np`, `v_ph`, `i_delta_0`); e catálogo em tempo de execução `registry` (`FrameworkClass`, `FrameworkRecord`, `FrameworkRegistry`, `populate_canonical_standard`, `populate_diakrisis_extensions`, `populate_msfs_catalogue`, `populate_bounded_arithmetic_family`, `populate_full_canonical`, `registry_meta_classifier_unique`). | Quase inteiramente axiomas `@framework` pareados com auxiliares puros de registro em tempo de execução (`registry.vr`). |
| `foundations/` | Anel 5 | `self_recognition` — espelho parametrizado por testemunhas das regras do núcleo de Verum (`k_refine_depth_strict_comprehension`, `k_univ_predicative_hierarchy`, `k_pos_strict_positivity_blocks_berardi`, `k_norm_strong_normalisation_under_prop_axioms`, `k_fwax_prop_only_admission`, `k_adj_unit_identity`, `k_adj_counit_identity`, `ladder_nu_strict_monotonicity`, `articulation_hygiene_no_overlap`). | Apenas axiomas `@framework(diakrisis, ...)` (sem declarações `theorem` provadas). |
| `rich_s/` | Anel 2 | Portadores de Metateoria Rica Razoável `(R1)`–`(R5)` (`conditions`: `RichS`, `RobinsonQInterpretation`, `ModelInU2`, `GodelCoding`, `AccessibilityWitness`, `LambekScottAdjunction`), membros canônicos (`examples`: ZFC, NBG, MLTT, CIC, HoTT, Cubical HoTT, linear+!, Eff, ∞-topos de Lurie, coesiva, NCG, motívica) e contratestemunhas de independência (`non_examples`). | Apenas axiomas `@framework(msfs, ...)`. |
| `s_definable/` | Anel 2 | Classe `S_S` de estruturas S-definíveis (`class_s_s`: `SSMembership`, `RefinedSSMembership`), axiomas e portador do Lema 3.4 (`axioms`, `lemma_3_4`: `FormallySDefinable`) e `theorems`. | Misto: `class_s_s` e `axioms` declaram axiomas `@framework(msfs, ...)`; `lemma_3_4.vr` reexporta esses axiomas e prova `msfs_lemma_3_4_outputs_in_s_s_global`; `theorems.vr` prova `msfs_ss_local_implies_global`, `msfs_ss_either_flag_implies_global` e `msfs_refined_ss_depth_nonneg`. |

### Módulos Diakrisis e MSFS de nível superior {#top-level-diakrisis-and-msfs-modules}

| Módulo | Anel | Tipos principais e portadores executáveis | Fronteira entre `theorem` provado e `axiom` `@framework` |
| --- | --- | --- | --- |
| `core.math.strata` | Anel 2 | `MathObject`, `Stratum` (`L_Fnd`, `L_Cls`, `L_Cls_top`, `L_Abs`), `math_stratum_tag`, testemunhas construtivas (`StratumDefinabilityWitness`, `StratumMembershipWitness`, `StratumExclusionWitness`, `EmptyStratumRefutation`, `NonCollapseWitness`, `StrictInclusionWitness`, `ConcreteStrictInclusionWitness`, `infty_cosmoi_no_max1_witness`, `strata_non_vacuity_witness`) | Apenas axiomas `@framework(msfs, ...)` (Proposição 2.2 / 2.3 e refutação `L_Abs = ∅`) |
| `core.math.stack_model` | Anel 3 | `Universe`, `universe_as_text`, `universe_eq`, `universe_lt`, `StackArticulation` | Apenas axiomas `@framework(diakrisis, ...)` (ascensão de universo `κ_1 → κ_2`, reflexão de Drake, não representabilidade, limite justo de 2-inacessíveis) |
| `core.math.meta_cls` e `core.math.meta_cls_theorems` | Anel 2 | `MetaClsWitness`, `MetaClsTopWitness`, `CanonicalMaxClassifierWitness`, `CanonicalPhiFWitness`, `EssentialSurjectivityPhiFWitness`, `FullFaithfulPhiFWitness`, `WhiteheadLiftWitness`, `MetaCategoricityWitness`, `StructuralMultiplicityWitness` | Dividido: `meta_cls.vr` declara axiomas de passo `@framework(msfs, ...)`; `meta_cls_theorems.vr` prova `msfs_theorem_9_3_meta_categoricity_full`, `msfs_theorem_9_4_structural_multiplicity_full` e `msfs_theorem_9_6_meta_classification_stabilization_full` como `theorem`s sobre essas testemunhas |
| `core.math.syn_mod_axioms` e `core.math.syn_mod` | Anel 2 | Portadores categoriais `Syn(F)` / `Mod(F)` e ponte de acessibilidade | Dividido: `syn_mod_axioms.vr` declara axiomas `@framework(msfs, ...)`; `syn_mod.vr` prova `msfs_definition_3_3_o2_via_accessibility` e `syn_mod_lemma_3_4_steps_2_3` como `theorem`s |
| `core.math.absolute_layer` | Anel 2 | `FSWitness`, `Pi4Witness`, `Pi3MaxWitness`, `RefinedLAbsWitness`, `sample_fs_non_vacuity_witness` | Apenas axiomas `@framework(msfs, ...)` (Definição 4.4 e pontes de passo AFN-T) |
| `core.math.dual_absolute_layer` e `core.math.dual_absolute_layer_theorems` | Anel 2 | `DualConditionFS`, `DualConditionPi4`, `DualConditionPi3Max`, `DualLAbsCandidate`, `AcOcMoritaDualityWitness` e protocolos de passo de testemunha | Dividido: `dual_absolute_layer.vr` declara axiomas `@framework(msfs, ...)`; `dual_absolute_layer_theorems.vr` prova `msfs_theorem_10_4_ac_oc_morita_duality_full` como `theorem` |
| `core.math.diakrisis_primitive` | Anel 2 | `DiakrisisPrimitive`, `RefinedDiakrisisPrimitive`, `CanonicalDiakrisisPrimitive`, `canonical_diakrisis_primitive`, `canonical_refined_diakrisis_primitive` | `theorem` provado (`diakrisis_refined_t_alpha_rank_nonneg`); zero declarações `axiom` |
| `core.math.open_question` | Anel 2 | `OpenQuestionStatus` (`OqClosed`, `OqOpen`, `OqClosedByLP`), `OpenQuestion`, `ConcreteOpenQuestion`, `open_question_is_closed_status`, `open_question_is_open_status`, `msfs_open_question_q1`..`q5`, `msfs_open_questions_registry` | `theorem` provado (`open_question_status_dichotomy`); zero declarações `axiom` |

---

## Veja também {#see-also}

- **[simd](/pt-br/docs/stdlib/simd)** — vetores SIMD usados internamente por `math.tensor`.
- **[intrinsics](/pt-br/docs/stdlib/intrinsics)** — primitivas brutas de CPU/GPU.
- **[theory_interop](/pt-br/docs/stdlib/theory-interop)** — registro de teorias, tradução, auditoria de coerência e coordenadas MSFS consumindo `math.infinity_topos`, `math.kan_extension` e `math.giry`.
- **[action](/pt-br/docs/stdlib/action)** — atuações do lado DC e catálogo de mônadas de Kleisli pareados com `core.math`.
- **[architecture](/pt-br/docs/stdlib/architecture)** — fundação `@arch_module` e anotações de estrato MSFS.
- **[proof](/pt-br/docs/stdlib/proof)** — certificados de prova que verificam obrigações do módulo matemático.
- **[Verificação → cúbica e HoTT](/pt-br/docs/verification/cubical-hott)** — tipos de caminho cúbicos modelados por `math.hott` e `math.hott_theorems`.
- **[Verificação → axiomas de framework](/pt-br/docs/verification/framework-axioms)** — auditoria de postulados `@framework` em `core.math.frameworks`.
