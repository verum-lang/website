---
sidebar_position: 5
title: Intrínsecos
description: "Mais de 700 intrínsecos do compilador — aritmética, operações bit a bit, ponto flutuante, memória, operações atômicas, tensores, GPU, runtime e baixo nível."
status: partial
locale: "pt-br"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "e514a24e00798f03"
slug: "/pt-br/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Intrínsecos do compilador {#core-intrinsics-compiler-intrinsics}

A ponte fornecida pelo compilador entre o código Verum e as operações da
CPU e do runtime. Módulos de mais alto nível da stdlib encapsulam esses
recursos em APIs seguras; esta página enumera a superfície bruta para
autores de runtime, desenvolvedores de drivers e especialistas em
micro-otimização.

**~700 intrínsecos públicos** distribuídos em 31 arquivos, agrupados por categoria.

| Categoria | Arquivo | Contagem aproximada |
|---|---|---|
| [Aritmética](#arithmetic) | `arithmetic.vr` | 100+ |
| [Operações bit a bit](#bitwise) | `bitwise.vr` | 40+ |
| [Ponto flutuante](#float) | `float.vr` | 100+ |
| [Operações atômicas](#atomic) | `atomic.vr` | 80+ |
| [Memória](#memory) | `memory.vr` | 50+ |
| [Informações de tipo](#type-info) | `type_info.vr` | 2 |
| [Conversão](#conversion) | `conversion.vr` | 40+ |
| [Controle](#control) | `control.vr` | 20 |
| [Plataforma](#platform) | `platform.vr` | 10 |
| [SIMD](#simd) | `simd.vr` | 30+ |
| [Tensores](#tensor) | `tensor.vr` | 70+ |
| [GPU](#gpu) | `gpu.vr` | 50+ |
| [Runtime](#runtime) | `runtime/*.vr` | 80+ |
| [Baixo nível](#low-level) | `lowlevel/*.vr` | 90+ |

Anotações que você verá:
- `@vbc_direct_lowering` — O VBC possui um opcode dedicado.
- `@llvm_only` — disponível apenas ao baixar para LLVM (não disponível no
  interpretador VBC).
- `@requires_runtime` — requer um recurso específico do runtime (threads, etc.).
- `@inline(always)` — o compilador sempre fará inline.
- `@target_feature("…")` — requer um recurso específico da CPU.

---

## Chaves de intrínsecos não registradas {#unimplemented-intrinsic-keys}

Uma função declarada com uma chave `@intrinsic` não registrada falha de modo
fechado (*fail-closed*): compilar código de usuário emite um aviso sobre a
chave desconhecida, e chamar a função gera um trap em tempo de execução
nomeando a chave ausente em vez de retornar um valor substituto.

Todas as chaves `verum.*` com namespace declaradas em `core/`
(`verum.io.write_stderr`, `verum.process.exit` e
`verum.x25519.scalar_mult`) estão registradas no registro do VBC, deixando
zero chaves `verum.*` não implementadas na biblioteca padrão. Primitivas
criptográficas (SHA-2, SHA-3/SHAKE, BLAKE3, Ed25519, NIST P-256 e esquemas
pós-quânticos), TLS 1.3, QUIC, HTTP/3, operações determinísticas de ponto
flutuante IEEE 754 (`core.math.ieee754_deterministic`), identidade SPIFFE,
Kubernetes e clientes de cofre de segredos (`core.security.secrets`) são
implementados em Verum puro sobre primitivas VBC registradas, em vez de
intrínsecos de host não implementados.

As primitivas da linguagem e da biblioteca padrão são implementadas
diretamente como intrínsecos VBC registrados, baixados pelo interpretador e
pelo backend LLVM nativo, sem shims em C/C++ escritos no projeto. Aplicam-se
restrições de seleção de alvo e de nível (por exemplo, intrínsecos de
hardware `@llvm_only` não estão disponíveis no interpretador VBC). As
[ferramentas de CLI](/pt-br/docs/tooling/cli) relatam diagnósticos de
intrínsecos específicos da compilação para o alvo selecionado.

## Status de conformidade por submódulo {#conformance-status-by-submodule}

Os status seguem a [convenção de status](./status-convention.md), com suítes
de conformidade em `core-tests/intrinsics/<module>/`.
"Ambos os níveis" significa que a suíte passa em `verum test --interp` e `--aot`.

| Submódulo | Status | Estado |
|---|---|---|
| `arithmetic` | parcial | Para adição, subtração e multiplicação de inteiros, funções genéricas verificadas (*checked*) e saturantes usam o intervalo declarado dos operandos. Outras famílias de operações exigem validação separada. |
| `bitwise` | completo | As suítes unitárias, de propriedades, de integração e de regressão passam em ambos os níveis. |
| `float` | parcial | Auxiliares elementares, de arredondamento (`roundeven`/`rint`/`nearbyint` via `RoundEvenF64`), extremos (`minimum`/`maximum`) e classificação (`is_subnormal`, `is_sign_negative`, `is_sign_positive`) estão registrados e baixados em ambos os níveis, incluindo lowering AOT para `expm1`, `log1p`, `hypot`, `cbrt` e `powi`; a negação polimórfica de ponto flutuante (`fneg`/`fms`) continua limitada no lowering AOT. |
| `memory` | parcial | Operações em nível de valor e a ponte de ponteiros brutos estão cobertas. `memcpy`, `memmove`, `memset`, `memcmp` e `secure_zero` aceitam um endereço inteiro ou um ponteiro, `ptr_is_aligned_to` está disponível, `uninit<T>()` e `zeroed<T>()` carregam metadados declarados de layout de armazenamento (`InitMemory`) na instanciação genérica em ambos os níveis, e `@intrinsic("replace", slot, replacement)` direto impõe todas as regras verificadas de proveniência de escrita em slot e propriedade (*ownership*). |
| `atomic` | parcial | A suíte do interpretador passa; o tratamento em AOT da tupla `(observed, succeeded)` de compare-and-swap e o armazenamento atômico apoiado em `List` via ponteiro bruto continuam parciais. |
| `type_info` | parcial | As propriedades de tipo preservam testemunhas de declaração em ambos os níveis de execução. `needs_drop<T>()` lê o plano de destruição declarado; testemunhas incompletas são recusadas. |
| `conversion` | parcial | Resultados em bytes com endianness têm limitações de representação no interpretador e em AOT; consulte [limitações da conversão de bytes](#byte-conversion-limitations). A reinterpretação de bits de Float32 também possui uma limitação em AOT. |
| `control` | parcial | Dicas de desvio (*branch hints*), no-ops, auxiliares de aleatoriedade do SO e recuperação de payload de pânico passam em ambos os níveis; o unboxing de resultado genérico `expect<T>` sob aritmética continua sendo uma limitação conhecida. |
| `platform` | completo | Passa em ambos os níveis. |
| `tensor` | parcial | A superfície completa executa no interpretador com kernels de CPU reais. Tanto o emissor quanto o interpretador compartilham um único contrato de fio `[dst][mode?][arg-registers]`. **Ahead of time:** as operações principais (`new`, `fill`, `from_slice`, acesso a elementos, `binop`, `unop`, `matmul`, `reduce`, `reshape`, `transpose`, `softmax`, `clone`) baixam para IR nativa; outras operações falham com um erro explícito em tempo de execução nomeando a operação, em vez de falhar na linkedição. |
| `simd` / `gpu` | não documentado | Nenhuma das superfícies tem cobertura completa de conformidade. `simd` continua limitado pelo lowering VBC escalar de pista única sem codificações vetoriais multipista; `gpu` carece de alinhamento de forma de operandos e de uma suíte de conformidade. Trate ambas como indisponíveis. |
| `lowlevel/*` | parcial | Arquivos de arquitetura (`x86_64`, `aarch64`, `kernel`, `mmio`) são privilegiados/`@llvm_only`. A superfície multiplataforma do módulo guarda-chuva (`CpuCapabilities`, `detect_capabilities()`, constantes de largura SIMD) está coberta; `@cfg` em itens `const` seleciona o ramo de fallback (por exemplo, `MAX_SIMD_WIDTH` avalia para 128 em `aarch64`). |
| `runtime/tier,time,text,mem_raw,cbgr` | parcial | As suítes do interpretador passam; caminhos AOT selecionados continuam parciais. |
| `runtime/sync` | parcial | Controles do interpretador e verificações AOT direcionadas sob `--exact` cobrem as assinaturas declaradas de nível de referência e mutabilidade. |
| `runtime/os` | parcial | Leis unitárias, de integração e de propriedades (identidade de ida e volta UTF-8, álgebra de seek, ciclo de vida de exclusão) passam sob `--interp`. |
| `runtime/io` | parcial | Leis unitárias e de propriedades da álgebra de motor sem fd passam sob `--interp`; superfícies de registro são exercitadas pelas suítes de rede. |
| `runtime/tls` | parcial | A álgebra de slots e o comportamento de slot ausente estão cobertos: ler um slot ausente retorna um ponteiro nulo. |
| `runtime/scripting` | parcial | Controles do interpretador cobrem classificação de resultados, `last_error_kind` persistente, globais, combustível de sandbox e marshaling de `List`. AOT relata tipo de resultado de falha 4 porque não possui gancho de compilador. |
| `runtime/async_ops` / `runtime/syscall` | não documentado | Operações assíncronas são exercitadas por `core-tests/async/intrinsics/`; syscalls brutos são vinculações de baixo nível específicas de plataforma. |
| `mod` umbrellas | parcial | Listas explícitas de reexportação passam de forma confiável. Reexportações com curinga por meio de mounts com chaves em módulos guarda-chuva podem resolver de maneira não determinística entre execuções; prefira listas explícitas de reexportação. |

Limitações transversais em aberto: desreferenciação de ponteiros brutos sob
verificações de Nível 0, resolução não determinística de mounts com chaves e
curinga em módulos guarda-chuva, corpos de intrínsecos genéricos pré-compilados
selecionados fora da suíte de aritmética, coerção de literais `Int` puros em
parâmetros `USize`/`ISize` em funções livres pré-compiladas, seleção de
fallback de `@cfg` em itens `const` e isolamento de estado entre testes sob
execuções concorrentes intensas de testes no interpretador.

---

## Aritmética {#arithmetic}

Aritmética genérica sobre `T: Numeric`. Múltiplas variantes cobrem semânticas
verificada (*checked*), de envolvimento (*wrapping*), saturante (*saturating*)
e com relato de estouro (*overflowing*).

Para argumentos inteiros do mesmo tipo, `checked_add`, `checked_sub` e
`checked_mul` retornam `None` se o resultado exato cair fora do intervalo desse
tipo. Os correspondentes `saturating_add`, `saturating_sub` e `saturating_mul`
limitam o resultado ao extremo mais próximo. Por exemplo, somar 250 e 10 como
`UInt8` resulta em `None` para adição verificada e 255 para adição saturante.
Com operandos `Int64`, as mesmas chamadas retornam `Some(260)` e 260.

```verum
// Básicas
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// Verificadas — retornam Maybe<T>; None em caso de overflow
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_shl / checked_shr

// Com relato de overflow — retorna (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr

// Wrapping — aritmética modular, sem overflow
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// Saturantes — limitam em T.MIN / T.MAX
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// Comparação
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// Aritmética larga
widening_mul<T: Integer>(a, b) -> (T, T)          // baixo, alto
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// Utilitários
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` retorna as metades baixa e alta do produto sem sinal na largura
de inteiro declarada. `widening_mul_signed` interpreta ambos os operandos como
valores com sinal em complemento de dois nessa largura. `carrying_add` e
`borrowing_sub` retornam um vai-um (*carry*) ou empresta-um (*borrow*) sem sinal
na mesma largura, inclusive quando os argumentos têm um tipo com sinal. Por
exemplo, multiplicar dois valores `255_u8` produz `(1_u8, 254_u8)`. As
operações de palavra aceitam inteiros primitivos e seus aliases transparentes
por meio de `core.base.protocols.Integer`. Converter um valor `UInt128` com
`as T` usa a largura e o sinal do destino quando `T: Integer`. Por exemplo,
`254_u128` torna-se `-2_i8` para `Int8` e `254_u8` para `UInt8`.
Registros definidos pelo usuário podem fornecer aritmética com protocolos de
operador como `Mul`.

Variantes específicas de largura (por exemplo, `wrapping_add_u32`,
`saturating_mul_u8`) são fornecidas para evitar instanciação genérica em
caminhos críticos (*hot paths*).

### Condições de pânico nas formas com interceptação {#panic-conditions-on-the-trapping-forms}

As operações que não são `checked` / `wrapping` / `saturating` entram em
pânico com as entradas abaixo. Use a família `checked_*` para se recuperar
sem pânico.

| Op | Entra em pânico em (inteiro com sinal T) | Comportamento em ponto flutuante |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | overflow / underflow | IEEE 754 — satura para `±inf` |
| `div` | `b == 0`; **também** `T.MIN / -1` (resultado matemático não é representável) | `x / 0.0 = ±inf`; `0.0 / 0.0 = NaN` |
| `rem` | `b == 0`; `T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN` (resultado matemático `\|T.MIN\|` não é representável) | inverte sinal / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0` (o par `T.MIN / -1` sofre wrap em vez de entrar em pânico) | n/a |

`signum` é total: retorna `-1` / `0` / `1` para inteiros; para `NaN` em ponto
flutuante retorna `NaN`. `add` / `sub` / `mul` em `T` sem sinal são as operações
modulares usuais nas larguras de bits e nunca entram em pânico por overflow.

### Status de conformidade — aritmética (parcial) {#conformance-status-arithmetic-partial}

Suíte: `core-tests/intrinsics/arithmetic/`.

**Coberto sob `--interp`:** `add`, `sub`, `mul`, `div`, `rem`, `neg`, `abs`,
`abs_signed`, `signum`; `checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(mais `_u64`); `add_overflow`, `sub_overflow`, `mul_overflow` e
`overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`; `wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(`Int`) e específicos de largura `wrapping_*_u8`/`_i8`/`_u32`;
`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` e `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`;
`widening_mul`, `widening_mul_signed`, `carrying_add`, `borrowing_sub`;
invólucros de comparação (`eq`/`ne`/`lt`/`le`/`gt`/`ge`); e utilitários inteiros
(`leading_sign_bits`, `ilog2`, `ilog10`, `is_power_of_two`,
`checked_next_power_of_two`, `wrapping_next_power_of_two`). Operações sem
opcodes VBC dedicados (`checked_rem`, `checked_shl`/`shr`,
`overflowing_neg`/`shl`/`shr`, `saturating_div`, `widening_mul[_signed]`,
`carrying_add`, `borrowing_sub`, `leading_sign_bits`, `ilog10`,
`is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`)
são implementadas diretamente como corpos em Verum puro em
`core/intrinsics/arithmetic.vr`. Declarações explícitas `mount X.{name}`
vinculam o nome do intrínseco montado diretamente sem colidir com sobrecargas
não montadas. As funções livres genéricas `min`, `max` e `clamp` usam
`minnum` e `maxnum` de ponto flutuante em suas definições de origem; para
ordenação exata de inteiros, use os métodos de receptor `x.min(y)`,
`x.max(y)` e `x.clamp(lo, hi)`.

**Limitação conhecida:**

- **Despacho de chamadas aninhadas:** chamadas genéricas aninhadas a intrínsecos,
  como `mul(a, add(b, c))`, podem despachar incorretamente a chamada externa.
  Prefira formas de operador (`==`, `<`, `+`, `*`, …) e intrínsecos específicos
  de largura (`saturating_add_u32`, …) em expressões genéricas aninhadas.

---

## Operações bit a bit {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: Int) -> T      shr (arith)  lshr (logical)  ashr (arith)
rotl<T>(a, n) -> T          rotr<T>(a, n) -> T
fshl<T>(a, b, n) -> T       fshr<T>(a, b, n) -> T       // funnel shift

clz<T>(a) -> Int            // conta zeros à esquerda
ctz<T>(a) -> Int            // conta zeros à direita
popcnt<T>(a) -> Int         // contagem de bits 1 (população)
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

Variantes com tamanho explícito: `clz_u32`, `ctz_u64`, `popcnt_u64`, etc.

Todas as formas genéricas operam na **largura de 64 bits** (Valores inteiros
VBC são `i64` em tempo de execução — o mesmo modelo de
[aritmética](#arithmetic)). As variantes de contagem `_u32` são corretas quanto
à largura: `clz_u32` subtrai a folga de 32 bits do portador (`clz64(x) - 32`)
e `ctz_u32` define um bit sentinela (`ctz64(x | 1<<32)`) para que uma palavra
toda zerada produza `32`, não `64`.

`byte_swap_bits` inverte a ordem dos bits *dentro* de cada byte (posições dos
bytes inalteradas) — a identidade `byte_swap_bits = bswap ∘ bitreverse`.
`ashr` faz extensão de sinal; `lshr` preenche com zeros; `shr` puro é
aritmético.

### Status de conformidade — operações bit a bit (completo) {#conformance-status-bitwise-complete}

Suíte: `core-tests/intrinsics/bitwise/`. Tanto `verum test --interp` quanto
`verum test --aot` passam nas suítes unitárias, de propriedades, de integração
e de regressão. Toda função pública é exercitada, incluindo leis da álgebra
booleana (comutatividade, associatividade, De Morgan, distributividade,
idempotência), invariantes de manipulação de bits (involuções, preservação de
popcnt, inverso de rotação), `clz_u32`/`ctz_u32` precisos em largura,
deslocamentos à direita lógico e aritmético (`lshr`/`ashr`) e `byte_swap_bits`.

No modo normal de compilação AOT, o cog da biblioteca padrão `core` é servido a
partir do arquivo pré-compilado embutido para que o codegen nativo compile apenas
as funções alcançáveis.

---

## Ponto flutuante {#float}

```verum
// Elementares
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int) -> T
hypot<T>(x, y) -> T

// Arredondamento
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// Fundidas (FMA/FMS)
fma<T>(a, b, c) -> T       // a*b+c com arredondamento único
fms<T>(a, b, c) -> T       // a*b-c

// Sinal / magnitude
copysign<T>(mag, sign) -> T
minnum / maxnum            // tratamento de NaN IEEE 754
minimum / maximum          // sensível a zero com sinal
fmod / remquo              fabs / fneg

// Trigonometria
sin / cos / tan / asin / acos / atan / atan2 / sincos

// Hiperbólicas
sinh / cosh / tanh / asinh / acosh / atanh

// Classificação
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

Para `Float32` e `Float64`, `exp10(x)` calcula dez elevado a `x`. Ambos os
zeros com sinal resultam em um. Infinito negativo resulta em zero positivo e
infinito positivo resulta em infinito positivo.

`remquo(x, y)` retorna o resto IEEE e um `Int`. Ela arredonda o quociente
para o inteiro mais próximo, desempatando em direção ao inteiro par. O
resultado inteiro mantém os sete bits inferiores da magnitude do quociente
com o sinal do quociente. Um resto zero preserva o sinal de `x`. Uma entrada
`NaN`, dividendo infinito ou divisor zero resulta em `(NaN, 0)`. Para um
dividendo finito e divisor infinito, o resultado é `(x, 0)`.

### Operações de bits IEEE 754 {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity<T>() -> T        nan<T>() -> T         epsilon<T>() -> T
min_positive<T>() -> T    max_float<T>() -> T
```

Modelo de runtime: floats VBC são **f64** IEEE (`Float32` é ampliado para `f64`
em tempo de execução); as formas genéricas são naturalmente `f64` e `_f32`/`_f64`
carregam sua largura. A maioria das funções despacha via um opcode
`MathExtended` (~2 ns).

### Status de conformidade — ponto flutuante (parcial) {#conformance-status-float-partial}

Suíte: `core-tests/intrinsics/float/`. Ambos os níveis registram e baixam
matemática elementar, arredondamento para o par mais próximo (`roundeven`,
`rint`, `nearbyint` via `MathSubOpcode::RoundEvenF64`), `trunc` (via `trunc_f64`),
extremos (`minimum`, `maximum`), predicados de classificação (`is_subnormal`,
`is_sign_negative`, `is_sign_positive`), `expm1`, `log1p`, `hypot`, `cbrt`,
`powi` e constantes IEEE-754 (`epsilon`, `min_positive`, `max_float`).

**Limitação conhecida — apenas AOT (passa no interpretador):** a negação
polimórfica de ponto flutuante (`fneg`/`fms`) não nega floats no lowering AOT.

---

## Operações atômicas {#atomic}

`MemoryOrder` possui cinco variantes: `Relaxed`, `Acquire`, `Release`, `AcqRel`
e `SeqCst`. Toda operação recebe uma ordenação explícita.

| Operação | Restrição genérica | Armazenamento e resultado |
|---|---|---|
| `atomic_load` | `T: Atomic` | Lê `&T`, retorna `T` |
| `atomic_store` | `T: Atomic` | Grava um valor em `&mut T` |
| `atomic_xchg` | `T: Atomic` | Troca por meio de `&mut T`, retorna o valor anterior |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | Compara e troca por meio de `&mut T`, retorna `(T, Bool)` |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | Atualiza por meio de `&mut T`, retorna o valor anterior |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | Usa comparação com sinal e retorna o valor anterior |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | Usa comparação sem sinal e retorna o valor anterior |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | Executa uma atualização bit a bit e retorna o valor anterior |

Compare-and-exchange recebe ordenações separadas de sucesso e de falha. A
variante fraca (*weak*) pode falhar espuriamente. `atomic_fence(order)` e
`compiler_fence(order)` fornecem barreiras (*fences*) sem operando de
armazenamento.

`Atomic` e `Integer` são capacidades independentes: a aritmética inteira
inclui valores de 128 bits, enquanto as implementações atômicas padrão cobrem
larguras escalares de até 64 bits. `target_has_atomic<T>()` verifica o suporte
para o alvo selecionado; uma implementação de protocolo por si só não estabelece
suporte do alvo nem ausência de travas (*lock freedom*).

Os invólucros genéricos não estão totalmente qualificados para uso em tempo de
execução. Seus aliases VBC atuais selecionam operações de 64 bits mesmo para um
tipo mais estreito; use as primitivas explícitas específicas de largura para esse
armazenamento. Funções genéricas de encaminhamento também podem ser rejeitadas
com `E312` enquanto o verificador estabelece a proveniência da referência
armazenada. Essas limitações estão no caminho do invólucro genérico,
independentemente da consulta de capacidade do alvo. Consulte a
[implementação do despacho de intrínsecos](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### Primitivas específicas de largura diretas em VBC {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/ptr(ptr, order)
atomic_store_u8/u16/u32/u64/i32/ptr(ptr, value, order)
atomic_cas_u32/u64/i32/ptr(ptr, old, new, s, f) -> Result<T, T>
atomic_fetch_add_u32/u64/u16(ptr, delta, order) -> T
atomic_fetch_sub_u32/u64
atomic_fetch_and_u32/u64/u16         atomic_fetch_or_u64      atomic_fetch_xor_u64
atomic_exchange_u32/u64/i32(ptr, new, order) -> T
```

### Tamanho de Int (largura de ponteiro da plataforma) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

`atomic_cas_*` retorna um par `(observed_value, succeeded)`: em caso de sucesso,
`observed == expected` e o novo valor é instalado; em caso de falha, `observed`
é o valor atual e a célula permanece intocada. As constantes `ORDERING_*` são
a escala de força em `UInt8` (`Relaxed`=0 … `SeqCst`=4) que os intrínsecos
tipados por largura consomem; o ADT `MemoryOrder` é a superfície tipada sobre
elas.

### Status de conformidade — operações atômicas (parcial) {#conformance-status-atomic-partial}

Suíte: `core-tests/intrinsics/atomic/`. Testes de conformidade de thread única
verificam a semântica de valor (resultado read-modify-write e valor anterior
retornado) para load/store, `fetch_add`/`sub`/`and`/`or`/`xor`, `exchange`,
compare-and-swap e barreiras sob o interpretador. Operações atômicas de load,
store, compare-exchange e RMW também operam uniformemente entre fronteiras de
chamada tanto em registradores escalares locais expostos quanto em campos de
registros nos Níveis 0 e 1, enquanto recusam de forma limpa portadores
incompatíveis (cabeçalhos de objetos gerenciados no heap, larguras escalares
incompatíveis, endereços de registradores expostos aposentados, operandos não
inteiros e escritas por meio de empréstimos somente leitura) antes do acesso à
memória.

**Limitações conhecidas — apenas AOT:** testes operacionais que conduzem
operações atômicas por meio de um ponteiro bruto obtido de `List.as_mut_ptr()`
falham em AOT (incluindo `store` e `load` simples) devido ao caminho de
armazenamento de ponteiro bruto apoiado em `List` no AOT, e não às próprias
instruções atômicas. O tipo `MemoryOrder`, as constantes `ORDERING_*` e as
barreiras passam em ambos os níveis. A semântica de ordenação entre threads
pertence a uma suíte de concorrência (fora do escopo aqui).

---

## Memória {#memory}

```verum
// Em bloco
memmove(dst: *mut Byte, src: *const Byte, n: Int)
memcpy(dst, src, n)
memset(dst, byte: Byte, n)
memcmp(a, b, n) -> Int

// Tipadas
copy<T>(dst: *mut T, src: *const T, count: Int)
copy_nonoverlapping<T>(dst, src, count)           // UB se houver sobreposição
swap<T>(a: *mut T, b: *mut T)
replace<T>(ptr: *mut T, value: T) -> T
forget<T>(value: T)                                // vaza, sem drop
transmute<S, D>(value: S) -> D                    // reinterpreta bits

// Ponteiro
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: Int)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// Fatia / Slice (unsafe)
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: Int) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: Int) -> &mut T
slice_subslice<T>(s: &[T], start, end) -> &[T]
slice_split_at<T>(s: &[T], at: Int) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: Int) -> (&mut [T], &mut [T])

// Inicialização bruta
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Operações de registrador único de core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Operações em bloco inseguras de core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// Conversão de referência
ptr_to_ref<T>(p: *const T) -> &T                   // UB se nulo
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

Uma fatia bruta (*raw slice*) sobre `*const Byte` lê bytes contíguos a partir
do endereço fornecido. Para gravar bytes no local (*in place*), forneça um
`*mut Byte` para `slice_from_raw_parts_mut`. O comprimento conta elementos.
Quando o proprietário é um `List<Byte>`, use seu método `as_slice()` ou
`as_mut_slice()` para que a visualização retenha o layout de armazenamento da
lista.

`list_storage_move` move `count` slots de elementos dentro de uma única lista
emprestada exclusivamente e retorna `()`. Ambos os intervalos devem caber na
capacidade da lista e podem se sobrepor. A operação deixa o comprimento
inalterado e não executa clones nem drops dos elementos. O chamador deve
rastrear quais slots permanecem inicializados e garantir que cada valor vivo
seja descartado (*dropped*) exatamente uma vez. Mover uma referência entre
slots preserva seu tempo de vida original.

Chamadas diretas a `@intrinsic("replace", slot, replacement)` seguem o mesmo
contrato verificado de escrita em slot que `core.base.memory.replace`: o
verificador de tipos valida a aridade, exige uma referência mutável exclusiva
ao slot, verifica a tipagem da substituição, impõe regras de empréstimo em
chamada (*call-loan*) e consumo afim, rejeita escapes de referências
verificadas (`&checked`), preserva o rastreamento de origem do payload antigo
no valor retornado e mantém a proveniência de escrita de empréstimo armazenado
(*stored-loan*) no slot de destino.

### Rastreamento de inicialização {#tracking-initialization}

Use `Maybe<T>` quando precisar verificar se um slot contém um valor.
`is_some()` verifica a variante sem ler o armazenamento bruto. `replace(value)`
armazena `Some(value)` e retorna a opção anterior. `take()` retorna a opção
atual e deixa `None`. Zero é um payload válido.

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

Em `core.intrinsics.memory`, as funções inseguras `uninit<T>()` e `zeroed<T>()`
retornam `T` diretamente e preservam o layout de armazenamento declarado de `T`
(`InitMemory`) através da instanciação genérica em ambos os níveis de
execução. Inicialize o armazenamento obtido de `uninit<T>()` antes de lê-lo ou
descartá-lo. Use o resultado de `zeroed<T>()` como um valor apenas quando o
padrão de bits todo zerado for válido para `T`.

Para inicialização manual, `core.base.memory.MaybeUninit<T>` envolve um único
`T` sem uma tag de inicialização. Rastreie as escritas bem-sucedidas por
conta própria, incluindo escritas por meio de `as_mut_ptr()`. Chame
`assume_init()`, `assume_init_ref()` ou `assume_init_mut()` somente após
estabelecer que o slot contém um `T` válido. Uma referência bruta não pode
estabelecer esse fato.

O método `write(value)` do invólucro sobrescreve o slot sem descartar o
payload antigo. Descartar o invólucro também ignora o destrutor do payload.
Antes de reutilizar ou liberar o armazenamento, mova para fora ou descarte
qualquer valor vivo exatamente uma vez.

### Memória bruta e alinhamento {#raw-memory-and-alignment}

Use `ptr_is_aligned<T>` para verificar o endereço em relação a `T.alignment`.
Essa verificação não lê o valor nem estabelece que o endereço está vivo.
Use `ptr_read_unaligned<T>` ou `ptr_write_unaligned<T>` para um valor em um
endereço que pode não ter o alinhamento natural de `T`. O chamador exige uma
região viva, legível ou gravável que cubra o valor completo. Um valor lido do
armazenamento deve ter uma representação válida para o seu tipo declarado.
Chame `volatile_copy` e `volatile_set` dentro de um bloco `unsafe`. A contagem
é em elementos. Forneça um inteiro concreto de largura de 8, 16, 32 ou 64 bits,
`Float32`, `Float64`, `Bool` ou `Char`. Um parâmetro de tipo aberto ou um
registro do mesmo tamanho não consegue estabelecer o tipo do elemento.

Para uma contagem diferente de zero, forneça ponteiros alinhados e espaço
gravável suficiente no destino. Uma cópia também precisa de elementos de
origem inicializados e legíveis. Intervalos sobrepostos são permitidos. Uma
autocópia executa cada leitura e escrita volátil. Uma contagem zero permite
ponteiros nulos. O acesso volátil não fornece atomicidade nem sincronização.

Uma escrita bruta transfere a propriedade (*ownership*) de seu argumento e
ignora o destrutor do conteúdo anterior. Libere qualquer proprietário anterior
primeiro. Após ler de volta um valor afim, consuma esse proprietário uma vez e
trate os bytes antigos como não inicializados. Um registro com múltiplos campos
ocupa slots completos de valor Verum. Para um formato de fio externo, leia
campos escalares individuais e trate a ordem de bytes explicitamente.

---

## Informações de tipo {#type-info}

Use propriedades de tipo para layout de armazenamento e identidade. Elas retêm
argumentos de tipo exatos através de chamadas genéricas e bytecode salvo.

| Propriedade | Resultado | Significado |
|---|---|---|
| `T.size` | `Int` | Tamanho de armazenamento declarado em bytes |
| `T.alignment` | `Int` | Alinhamento de armazenamento necessário |
| `T.stride` | `Int` | Passo (*stride*) alinhado de elementos de array |
| `T.bits` | `Int` | Tamanho de armazenamento declarado em bits |
| `T.id` | `UInt64` | Identidade verificada dentro de um programa vinculado (*linked*) |
| `T.name` | `Text` | Nome de diagnóstico do tipo completo |

Os tamanhos vêm da declaração resolvida, incluindo aliases e argumentos
genéricos. A grafia de um tipo não estabelece seu layout. Metadados de layout
ausentes são um erro; eles não produzem um tamanho padrão de palavra de máquina.

`T.id` identifica o tipo completo resolvido dentro de um programa vinculado.
Aliases compartilham identidade com seus alvos; declarações nominais e
argumentos genéricos permanecem distintos. A implementação verifica a chave
completa antes de aceitar um identificador compacto. Testemunhas ausentes ou
uma colisão produzem um erro. Esses números não são identificadores de esquema
persistentes nem válidos entre compilações.
Consulte [propriedades de tipo](/pt-br/docs/language/type-properties#names-and-identifiers).

`T.name` resolve aliases e inclui proprietários nominais e argumentos
genéricos. Trata-se de texto de diagnóstico, não de uma chave única nem de
autorização para converter um valor. Tipos chamáveis cujo contrato
computacional completo esteja indisponível para o VBC e projeções não
resolvidas são recusados em vez de receberem um nome apagado.

`core.intrinsics.type_info` exporta duas consultas adicionais:

- `needs_drop<T>() -> Bool` informa se o plano de destruição real pertencente à
  declaração realiza limpeza. Evidências ausentes de campo ou destrutor são
  um erro. Um registro próprio (*owned record*) requer limpeza mesmo que seus
  campos sejam escalares.
- `min_align() -> USize` obtém o alinhamento primitivo mínimo a partir do
  layout de bytes declarado.

---

## Conversão {#conversion}

```verum
// Inteiro ↔ ponto flutuante
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// Precisão
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// Reinterpretação em nível de bits
unsafe fn bitcast<S, D>(x: S) -> D   // escalares numéricos de mesma largura

// Layouts de bytes
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// Específicas de largura: entrada/saída Int, com arrays de 2, 4 ou 8 bytes
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// Endianness
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// Conveniência
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

Use `bitcast` dentro de um bloco `unsafe` para reinterpretar os bits de um
valor inteiro ou de ponto flutuante IEEE. Ambos os argumentos de tipo devem
resolver para escalares numéricos de igual largura em bits. Uma referência,
registro ou handle não pode servir como escalar numérico apenas porque seu
armazenamento tem o mesmo tamanho.

Para os pares IEEE fixos, use `f32_to_bits`, `f32_from_bits`, `f64_to_bits` e
`f64_from_bits`. O interpretador rejeita padrões `NaN` binary64 que entrariam
em conflito com suas tags de valor. Em alvos little-endian, `to_le` e `from_le`
preservam a ordem dos bytes, e `to_be` e `from_be` a invertem.

### Status de conformidade — conversão (parcial) {#conformance-status-conversion-partial}

Suíte: `core-tests/intrinsics/conversion/`.

O suporte à conversão de bytes depende da declaração numérica e do backend de
execução selecionados. As declarações em
[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr)
especificam formatos de resultado; o produtor selecionado também determina
seu armazenamento.

### Limitações da conversão de bytes {#byte-conversion-limitations}

Verificações normais do interpretador no macOS arm64 verificam cada byte de
saída para estas formas:

| Chamada e vinculação do resultado | Interpretador |
|---|---|
| `UInt64.to_be_bytes()`, tipo de resultado inferido | Os bytes esperados passam, incluindo leituras indexadas em um laço. |
| `UInt64.to_be_bytes()` ou `UInt64.to_le_bytes()`, resultado `[Byte; 8]` explícito | Os bytes esperados passam. |
| Literal `[Byte; 8]` tipado | Os bytes esperados passam. |
| `UInt16.to_be_bytes()` com `[Byte; 2]`, ou `UInt32.to_be_bytes()` com `[Byte; 4]` | Os bytes esperados passam. |

A validação em AOT permanece separada. Controles focados de LLVM/JIT cobrem
corpos numéricos selecionados e armazenamento de resultados de chamada em
array, mas não estabelecem programas AOT completos, conversões reversas nem
uso arbitrário em fronteiras de função. Consumidores nativos com armazenamento
não comprovado mantêm as
[recusas de compilação documentadas](/pt-br/docs/architecture/codegen#storage-of-array-call-results).

Arrays de bytes de tamanho fixo não possuem um único layout universal de
armazenamento. Funções selecionadas com assinaturas de array idênticas podem
retornar valores empacotados ou apoiados em lista. Vincular um resultado a
`[Byte; N]` não o copia por si só para um buffer contíguo de bytes. Nem um
tipo de retorno declarado nem uma verificação de elementos bem-sucedida
estabelece um ponteiro bruto de bytes seguro para FFI. Siga o
[contrato de buffer de bytes](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)
para o produtor e consumidor reais no backend de destino.

[`Sha256.digest`](/pt-br/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
também retorna o resumo (*digest*) esperado para uma entrada conhecida por
meio do interpretador comum, incluindo sua conversão interna de comprimento em
big-endian. Outros hashes e a execução nativa de digests precisam de validação
própria.

A reinterpretação de bits de Float32 possui uma limitação separada em AOT:
`f32_to_bits` e `f32_from_bits` podem retornar `0` em vez do padrão de bits
esperado.

---

## Controle {#control}

```verum
trap() -> !                         // aborta — "não deve executar"
unreachable() -> !                   // dica de UB
debugtrap()                          // ponto de interrupção (breakpoint)
nop()                                 // marcador sem operação (no-op)
assume(cond: Bool)                    // dica para o otimizador
likely(cond: Bool) -> Bool            // dica de predição de desvio
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T)
prefetch_write<T>(p: *mut T)

panic(msg: Text) -> !
abort() -> !                          // imediato; sem desenrolamento (unwinding)
debug_assert(cond, msg)
unreachable_unchecked(msg) -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> Never

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // RNG do SO
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` executa um callback síncrono e retorna
seu valor em `Result.Ok`. Se capturar um pânico, o erro é um
`IntrinsicPanicInfo`. Chame `message()` para tomar emprestado seu texto e
`location()` para obter um `IntrinsicSourceLocation` emprestado opcional. Leia
o local com `file()`, `line()`, `column()` e `offset()`. A entrada
`panic_impl` fornece o arquivo, linha e coluna e registra um deslocamento zero.
[Testes de payload de pânico](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Status de conformidade — controle (ambos os níveis) {#conformance-status-control-value-surface-both-tiers}

Suíte: `core-tests/intrinsics/control/` (`verum test --interp` e `--aot`).

Os intrínsecos de **dica de desvio** (*branch-hint*) são semanticamente
transparentes — eles orientam o otimizador enquanto retornam seu operando
principal inalterado: `likely(c)` / `unlikely(c)` retornam `c`, e
`expect<T>(v, hint)` retorna `v` (a dica é apenas consultiva).

`likely`, `unlikely` e `expect` baixam por meio do intrínseco registrado
`expect`, que retorna seu primeiro argumento inalterado e trata o operando de
dica como consultivo em ambos os níveis de execução.

As operações cobertas incluem identidade de dicas de desvio
(`Int` / `Bool` / `Text`), `nop()` / `assume(true)` / `debug_assert(true)`,
`random_float()` ∈ `[0.0, 1.0)`, `random_u64()` e dicas incorporadas em
fluxo de controle.

**Limitação conhecida:** `expect<T>` genérico pode retornar uma representação
de valor encaixotada (*boxed*) cujo uso aritmético (`acc + expect(i * i, 0)`)
produz um resultado incorreto; as dicas não genéricas `likely` e `unlikely`
não são afetadas.

Testes de payload de pânico cobrem conclusão normal de callback e recuperação
de um pânico localizado no interpretador, incluindo execução a partir de
bytecode serializado. A cobertura para operações divergentes e de prefetch
permanece parcial.

---

## Plataforma {#platform}

As constantes de alvo e de modo de compilação usam a configuração de
compilação selecionada. `is_debug()` segue seu sinalizador de asserções de
depuração; `is_release()` é o seu complemento. Essas consultas descrevem o
alvo, não a máquina que executa o compilador.

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // codificação compacta, ver platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // instrução pause / yield
```

Em x86_64, `rdtscp()` lê o contador de timestamp (*time-stamp counter*) e
`IA32_TSC_AUX` juntos. O sistema operacional escolhe o valor auxiliar. Ele
pode ter um significado diferente de um ID de processador. A execução exige
permissão para usar CPUID e ler o contador, e falha em uma CPU sem RDTSCP.
Essa operação não fornece uma barreira de memória completa nem sincronização
entre núcleos.

`target_has_atomic<T>()` informa o suporte a armazenamento atômico para um tipo
inteiro, booleano ou de ponteiro declarado, incluindo aliases. Ela combina o
limite de largura atômica do backend selecionado com as larguras implementadas
pelo VBC. Tamanho igual não torna um registro atômico; argumentos de tipo não
resolvidos são rejeitados. O bytecode genérico mantém a testemunha de tipo e a
avalia em relação ao alvo de execução.

`target_has_feature(feature: Text)` verifica o catálogo de recursos de CPU
selecionado pelo nome exato. Nomes desabilitados e desconhecidos retornam
`false`; metadados de alvo indisponíveis são um erro. Opções de CPU e recursos
governam tanto as consultas quanto a geração de código nativo. Nomes de CPU e
alternâncias de recursos inválidos são rejeitados.

O suporte a armazenamento atômico segue o modelo de execução do alvo; ele não
promete threads em memória compartilhada. Por exemplo, WebAssembly pode
suportar operações de armazenamento atômico em seu modelo de thread única sem
o recurso de CPU `atomics`. Use a consulta de recurso quando essa distinção
importar. Essas funções não estendem os predicados `@cfg` suportados.
Incorporadores (*embedders*) autônomos de VBC devem fornecer explicitamente
as capacidades do alvo; capacidades ausentes nunca se tornam uma resposta
adivinhada.

---

## SIMD {#simd}

Primitivas em nível de pista (`core/intrinsics/simd.vr`). A API de mais alto
nível reside em [`simd`](/pt-br/docs/stdlib/simd).

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// Reduções horizontais
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// Aritmética elemento a elemento
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// Comparações e seleção mascarada
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// Operações bit a bit e de deslocamento
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## Tensores {#tensor}

Computação de tensores em tempo de execução sobre **handles opacos** (`Int` na
superfície). Sustenta `math.tensor` e a pilha de autodiferenciação (*autodiff*).
O interpretador executa kernels de CPU
(`crates/verum_vbc/src/interpreter/tensor.rs`; SVD/QR/eig/einsum/conv2d
incluídos); o Nível 1 baixa diretamente para LLVM IR sem shims em C/C++.

**Contrato de fio e codificação de sub-opcode.** Todo intrínseco de tensor
emite `Opcode::TensorExtended` (`0xFC`) com operandos
`[dst][mode?][arg-registers…]` — todos os valores chegam em registradores,
nunca como imediatos em linha, e o envelope de bytes de operandos (não as
leituras do braço) avança o fluxo de instruções. Essa é a autoridade única
compartilhada pelo emissor, pelos braços do interpretador e pelo lowering AOT.
Dentro de `TensorSubOpcode`:

- `TensorSubOpcode::BatchNorm` recebe o sub-opcode **`0xB9`**.
- O byte de sub-opcode **`0xFF`** é permanentemente reservado como
  `TENSOR_EXT_ESCAPE_SUB_OP` para envelopes de escape estendidos de
  `TensorExtSubOpcode`
  (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`).
  `TensorSubOpcode::from_byte(0xFF)` é permanentemente `None`, garantindo que
  operandos de `BatchNorm` não possam colidir com envelopes de escape.

### Tipos de elemento (constantes `DTYPE_*`) {#element-dtypes-dtype-constants}

Passe estas constantes para `tensor_new` / `tensor_fill` / `tensor_from_slice` /
`tensor_cast` — elas espelham a codificação em bytes de `DType` em tempo de
execução:

| Constante | Id | | Constante | Id |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

Leituras (`tensor_get_scalar → Float`) e escritas (`tensor_set_scalar`,
preenchimentos, cópias `from_slice`) fazem **conversão de dtype** em ambas as
direções, incluindo tensores F32 e inteiros. Alocação nativa de tensores,
inicialização de fatia e desalocação (`verum_tensor_free`) calculam tamanhos
em bytes do buffer subjacente a partir do `dtype` `u8` armazenado no cabeçalho
do tensor (`16` bytes por elemento para `DTYPE_COMPLEX128`, `8` bytes por
elemento para dtypes escalares), garantindo que as larguras de alocação e
desalocação sempre coincidam.

### Tabelas de códigos de operação {#op-code-tables}

| op de `tensor_unop` | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`: 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod ·
6 min · 7 max.
`tensor_cmp`: 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge (tensor Bool).
`tensor_reduce`: 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** ·
5 var (axis &lt; 0 reduz tudo).
`tensor_cumulative`: 0 sum · 1 prod · 2 max · 3 min.

Os valores em bytes são definidos por `TensorUnaryOp`, `TensorBinaryOp`,
`TensorReduceOp` e `CompareOp` nas definições de instrução do VBC.

### Superfície por grupo {#surface-by-group}

```verum
// Criação                         // Fábricas
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// Forma                           // Indexação
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // List de handles
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // List de handles
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// Elemento a elemento             // Álgebra linear
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float
tensor_lerp(a, b, w)

// Reduções                        // Normalização
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // por pista
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // LSE estável
tensor_argmax(t, axis)  // → TENSOR de índices I64 (axis<0 ⇒ global plano)
tensor_topk(t, k, axis) // → tensor de VALORES, ordenado desc.
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// Convoluções (padding válido, stride 1)
tensor_conv(input, kernel)     // operandos 1-D encapsulados automaticamente em NCHW
tensor_conv2d(input, kernel)   // entrada NCHW, kernel OIHW

// Avançadas
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### Contratos de saída única {#single-output-contracts}

A superfície `.vr` retorna UM handle, de modo que cada decomposição retorna
seu **fator primário** documentado: `tensor_qr → Q`,
`tensor_svd → valores singulares`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → autovalores`, `tensor_topk → valores`,
`tensor_split`/`split_at → List de handles`. Tuplas de retorno multifatoriais
não são expostas por essa superfície de handles brutos; use as decomposições de
`core.math.linalg` quando todos os fatores forem necessários.

### Contrato por nível {#tier-contract}

* **Interpretador (Nível 0)** — superfície completa, kernels de CPU;
  conformidade: `core-tests/intrinsics/tensor`.
* **AOT (Nível 1)** — o grupo principal (`new`/`fill`/`from_slice`/
  acesso a elementos/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) baixa para corpos de IR nativa; qualquer outra
  operação baixa para um trap em tempo de execução nomeando a operação não
  suportada, em vez de baixar para um extern indefinido, de modo que uma
  operação não suportada falha no ponto da chamada e não na linkedição.
  Reduções e softmax que respeitam `axis` estão entre as operações sem lowering
  no Nível 1.

### Limitações conhecidas {#open-defects}

| Limitação | O que isso significa para você |
|---|---|
| O broadcasting não retorna nada para um bloco de linha contra uma matriz | Expanda o operando explicitamente antes da operação. |
| `det` e `trace` respondem pelo canal de valor errado | Seus resultados não são utilizáveis; calcule a partir de uma fatoração. |
| Redução e softmax ignoram `axis` quando compilados ahead of time | Eles reduzem sobre tudo. Sob o interpretador, `axis` é respeitado. |
| Tensores não possuem recuperação automática nem formatação `Display` | Tensores nativos armazenam metadados internos de cabeçalho `dtype`/shape para alocação e `verum_tensor_free`, mas tensores não são recuperados automaticamente em laços longos e são renderizados como handles brutos dentro de f-strings. |
| O acesso a elementos ignora os strides de uma visualização (*view*) | Leia por meio do tensor base em vez de por meio de uma visualização. |

---

## GPU {#gpu}

Intrínsecos de orquestração usados por `math.gpu` e `@kernel`.

```verum
// Gerenciamento de dispositivos
gpu_get_device() -> GpuDevice
gpu_set_device(id: Int)
gpu_device_reset()
gpu_mem_info() -> (free: Int, total: Int)
gpu_can_peer(a, b) -> Bool
gpu_enable_peer(a, b) / gpu_disable_peer(a, b)

// Alocação
gpu_malloc<T>(count: Int) -> GpuBuffer<T>
gpu_malloc_managed<T>(count: Int) -> GpuBuffer<T>
gpu_free(buf)
gpu_pin_memory<T>(host: *mut T, count) / gpu_unpin_memory
gpu_prefetch(buf, device_id)

// Transferências
gpu_memcpy(dst, src, bytes, kind: TransferKind)
gpu_memcpy_async(dst, src, bytes, kind, stream)
gpu_memcpy_h2d / d2h / d2d
gpu_memset / gpu_memset_async

// Streams e eventos
gpu_stream_create()                          gpu_stream_create_prio(priority)
gpu_stream_destroy(stream)                   gpu_stream_query(stream) -> Bool
gpu_stream_wait_event(stream, event)
gpu_sync(stream) / gpu_sync_all()

gpu_event_create()                           gpu_event_create_f()
gpu_event_destroy(event)                     gpu_event_record(event, stream)
gpu_event_sync(event)                        gpu_event_query(event) -> Bool
gpu_event_elapsed(start, stop) -> Float

// Lançamento de kernels
gpu_launch(grid, block, kernel, args)
gpu_launch_coop(grid, block, kernel, args)

// API de grafo (captura + reprodução)
gpu_graph_create() / gpu_graph_destroy
gpu_graph_begin(stream) / gpu_graph_end(stream)
gpu_graph_inst(graph) -> GpuExecutable
gpu_graph_launch(exec, stream)

// Enumeração
gpu_enumerate_cuda() -> List<GpuDevice>
gpu_enumerate_metal() -> List<GpuDevice>
gpu_enumerate_rocm() / vulkan()

// Profiling
gpu_marker_push(name: Text)
gpu_marker_pop()
```

---

## Runtime {#runtime}

Intrínsecos anotados com `@requires_runtime`. Consulte
[`runtime`](/pt-br/docs/stdlib/runtime) para as variantes configuradas.

### Assincronia (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Este módulo declara a ABI bruta de runtime. Seus handles opacos não
implementam `Future`, e uma declaração por si só não estabelece suporte de
backend.

A função tipada de polling único (*one-shot*) é
`core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`.
Ela invoca a implementação `Future.poll` selecionada uma vez com o
`&mut Context` do chamador, retornando `Some(value)` para `Poll.Ready(value)` e
`None` para `Poll.Pending`. Um futuro pendente pode clonar o waker fornecido
para notificação posterior, e um valor pronto preserva qualquer tempo de vida
de referência fornecido pelo futuro ou pelo contexto. Ela não conduz um
executor.

As operações brutas `@intrinsic("future_poll_sync")` e
`@intrinsic("exec_with_recovery")` não possuem implementação. Chamadas a essas
declarações são rejeitadas pela VM; o lowering AOT rejeita declarações não
suportadas alcançáveis. Nem um resultado pendente nem uma recuperação
bem-sucedida podem ser inferidos a partir dessas operações brutas. Use a
interface tipada `Future` para polling; APIs de recuperação exigem sua própria
implementação e validação.

Outras declarações brutas incluem `spawn_with_env`, `executor_spawn`,
`executor_block_on`, `default_executor`, `spawn_supervised` e
`supervisor_set_parent`. Seus contratos usam os tipos de handle `Raw*`
declarados no módulo. Consulte [async](/pt-br/docs/stdlib/async) e
[runtime](/pt-br/docs/stdlib/runtime) para as APIs tipadas e suas limitações.

### TLS (`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() / tls_frame_pop()

tls_read_ptr<T>(slot) -> *const T        tls_write_ptr<T>(slot, ptr)
tls_read_i32(slot) / tls_write_i32(slot, v)
tls_read_usize(slot) / tls_write_usize(slot, v)
```

### Chamadas de sistema (`runtime/syscall.vr`) {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### Tempo (`runtime/time.vr`) {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` consulta o host de execução em tempo de execução. O lowering AOT
fornece uma implementação para Linux e macOS; alvos não suportados são
rejeitados. Uma falha na consulta ao sistema operacional é relatada como erro
em vez de uma contagem de processadores fabricada.

### Memória bruta (`runtime/mem_raw.vr`) {#raw-memory-runtime-memraw-vr}

Operações de memória em endereço bruto (ponteiro `Int`) — a camada com
granularidade de bytes sob os ponteiros tipados de
`core/intrinsics/memory.vr`. Endereços são inteiros puros (obtenha um por
meio de `cbgr_allocate` ou FFI); todos os deslocamentos são em BYTES.

```verum
memcpy(dst: Int, src: Int, n: Int) -> Int      // sem sobreposição
memmove(dst: Int, src: Int, n: Int) -> Int     // seguro com sobreposição
memset(dst: Int, value: Int, n: Int) -> Int    // preenche value % 256
memzero(dst: Int, n: Int) -> Int
memcmp(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0

strlen(s: Int) -> Int                          // até o primeiro NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

Conformidade: `core-tests/intrinsics/runtime/mem_raw/` (leis de sobreposição
em ambas as direções, `strlen` até o primeiro NUL, endereçamento com
granularidade de bytes, verificação cruzada de endianness da plataforma),
executada sobre blocos ativos de `cbgr_allocate` em ambos os níveis.

### Sincronização (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(uaddr: *mut Int32, expected, timeout) -> Int
futex_wake(uaddr, n) -> Int                futex_wake_one(uaddr) / futex_wake_all(uaddr)

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Validação — sem trap (retorna o veredicto; traps no estilo ChkRef são
// as verificações no ponto de desreferência, não esta API)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
cbgr_get_generation(ptr: *const Byte) -> UInt32

// Ponte pública de alocação — API de ponteiro de usuário sobre o modelo
// AllocationHeader de 32 bytes (size@0, align@4, generation@8, epoch@12,
// flags@20). Ambos os níveis compartilham o layout: AOT via o runtime
// verum_cbgr_*, o interpretador via uma implementação idêntica em bits.
// O alinhamento é respeitado até 32 (potência de dois); 0 = falha.
cbgr_allocate(size: Int, align: Int) -> Int
cbgr_deallocate(user_ptr: Int)            // sem efeito em 0
cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // preserva min(old,new)
```

### Texto (`runtime/text.vr`) {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

A cópia possui seus bytes UTF-8 e preserva NULs embutidos. O comprimento conta
bytes. Ambas as operações aceitam texto emprestado, incluindo valores criados
em tempo de execução.

| Operação | Resultado |
| --- | --- |
| `text_capacity(&Text)` | Capacidade de armazenamento utilizável em bytes |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` e `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | `Text` próprio (*owned*) |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` e `(Char, Int)` para uma fatia de bytes |
| `char_encode_utf8(ch, buf)` | Número de bytes UTF-8 gravados na fatia de bytes mutável |

### Nível de execução (`runtime/tier.vr`) {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // true no interpretador VBC (Nível 0); false em AOT
get_tier() -> UInt8             // 0 = interpretador VBC, 3 = LLVM AOT
tier_promote(func_id: UInt32)   // dica de promoção de nível
```

`get_tier()` relata o nível de execução VBC/AOT (`0` para o interpretador
VBC, `3` para LLVM AOT); Verum compila para o interpretador VBC ou para AOT
nativo sem JIT. Os níveis de segurança de referência CBGR (`ExecutionTier`) são
um tipo separado definido em `core.runtime.env`.

---

## Baixo nível (`@llvm_only`) {#low-level}

Intrínsecos diretos de hardware. **Não** disponíveis no interpretador VBC.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| | |
|---|---|
| `detect_capabilities() -> CpuCapabilities` |  |
| `const MAX_SIMD_WIDTH: Int` |  |
| `const PREFERRED_SIMD_WIDTH: Int` |  |

### `lowlevel/x86_64.vr` (apenas x86_64) {#lowlevel-x8664-vr-x8664-only}

```verum
type CpuFeatures is { has_sse3, ssse3, sse41, sse42, avx, avx2, avx512f,
                      avx512dq, avx512bw, avx512vl, fma, bmi1, bmi2,
                      popcnt, lzcnt, aes, pclmulqdq, sha, cx16 : Bool };
cpu_features() -> CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<const MASK: UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(a, b, mask)      fmadd_ps_512_mask(a, b, c, mask)
compress_ps_512(a, mask) / expand_ps_512(a, mask)
conflict_d_512(a)

// Manipulação de bits
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Criptográficas
aesenc / aesenclast / aesdec
pclmulqdq<const IMM>(a, b)
sha256msg1 / sha256rnds2

// Privilegiadas
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr3 / write_cr3 / invlpg

// Temporização / serialização
rdtsc / rdtscp / mfence / lfence / sfence / pause

// E/S por porta
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr` (apenas aarch64) {#lowlevel-aarch64-vr-aarch64-only}

```verum
// Todo campo de capacidade carrega o prefixo `has_`, incluindo os que
// eram abreviados aqui antes; `sve_width` é o único UInt32.
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // o alias portável
cpu_features() -> Aarch64CpuFeatures

// Ponto flutuante NEON
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// Inteiro NEON
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// Produto escalar (dot-product)
vdotq_s32(a, b) / vdotq_u32(a, b)

// Criptográficas
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// Atômicas LSE
ldadd_i64 / swp_i64 / cas_i64

// Registradores de sistema
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0

// Barreiras de memória
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Cache
dc_cvac / dc_civac / ic_ivau

// Dicas
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Pontos de entrada de inicialização
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Prólogos / epílogos de interrupção
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
```

---

## Referências cruzadas {#cross-references}

- **[simd](/pt-br/docs/stdlib/simd)** — invólucros de alto nível em torno dos intrínsecos SIMD.
- **[math](/pt-br/docs/stdlib/math)** — camadas libm, de tensores e de GPU construídas sobre esses intrínsecos.
- **[mem](/pt-br/docs/stdlib/mem)** — CBGR usa os intrínsecos atômicos e de memória.
- **[sys](/pt-br/docs/stdlib/sys)** — intrínsecos de syscall conduzem operações de plataforma.
- **[Linguagem → atributos](/pt-br/docs/language/attributes)** — `@llvm_only`, `@requires_runtime`, `@target_feature`.
