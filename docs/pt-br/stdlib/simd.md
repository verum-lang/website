---
sidebar_position: 2
title: "simd"
description: "SIMD portável — Vec<T,N>, Mask<N>, aritmética, redução, embaralhamento, gather/scatter e GPU."
status: partial
status_detail: "core-tests/simd/bytes é stable no interpretador e core-tests/simd/gpu possui cobertura parcial no interpretador para tipos de metadados; o rebaixamento de vetores de hardware e provas de armazenamento de retorno de array nativo permanecem rastreados."
locale: "pt-br"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/pt-br/docs/stdlib/simd"
---

# `core.simd` — SIMD portável {#core-simd-portable-simd}

Tipos de dados vetorizados com despacho por plataforma, metadados e intrínsecas
de kernels GPU e auxiliares portáveis de varredura de bytes.

### Escolhendo uma superfície SIMD {#choosing-a-simd-surface}

| Necessidade | Módulo | Por quê |
|---|---|---|
| Busca de bytes, verificações UTF-8, CRC-32C, Base64/Hex | `core.simd.bytes` | Rotinas portáveis em nível de byte com cobertura estável no interpretador |
| Pistas vetoriais de largura fixa e máscaras portáveis | `core.simd` (`Vec<T, N>`, `Mask<N>`) | Aritmética por pista, embaralhamentos (shuffles), comparações e reduções |
| Metadados e intrínsecas de dispositivo/grade/buffer GPU | `core.simd.gpu` | Geometria de lançamento de kernels (`Grid`, `GpuBlock`) e descritores de buffer |
| Álgebra linear de alto nível ou tensores | [`core.math`](./math.md) (`linalg`, `tensor`) | Decomposições matriciais, visões com passo (strided) e diferenciação automática |

## Início rápido {#quick-start}

Comece por `core.simd.bytes` para somas de verificação portáveis e codecs de buffer:

```verum
mount core.simd.bytes.{crc32c, base64_encode, hex_encode};

fn main() {
    let payload = "123456789";
    assert_eq(crc32c(payload.as_bytes()), 0xE3069283_u32);

    let mut encoded: List<Byte> = List.new();
    let b64_len = base64_encode(&[0xFB_u8, 0xFF_u8], &mut encoded);
    let hex_len = hex_encode(&[0xFB_u8, 0xFF_u8], &mut encoded);
    assert_eq(b64_len, 4);
    assert_eq(hex_len, 4);
}
```

### Camadas de anéis {#ring-layering}

| Módulo | Anel | Dependências | Conteúdo |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Anel 1 (`platform`, coeso)** | Apenas fundação e intrínsecas | `SimdElement`, `Vec<T, N>`, `Mask<N>`, constantes de recursos da CPU e tipos de kernel e intrínsecas de dispositivo de `core.simd.gpu`. |
| `core.simd.bytes` | **Anel 2 (`data`)** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | Varreduras de bytes de alto nível (`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`), CRC-32C e auxiliares de buffer Base64/Hex. |

:::caution{title="Suporte de execução"}
O interpretador constrói e lê todas as pistas (lanes) de um `Vec<T, N>` por meio de
seu array fixo. As intrínsecas de aritmética e redução usam registradores
escalares. A compilação nativa também pode parar ao provar o armazenamento de um
array retornado. Veja as seções de construção e redução abaixo.
:::

| Arquivo | Anel | O que contém |
|---|---|---|
| `mod.vr` | Anel 1 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, aritmética, redução, comparação, embaralhamento (shuffle), gather/scatter, constantes de recursos da CPU |
| `gpu.vr` | Anel 1 | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `TransferKind`, `Grid`, `GpuBlock`, intrínsecas de dispositivo e memória compartilhada |
| `bytes.vr` | Anel 2 | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, auxiliares Base64/Hex |

---

## `Vec<T, N>` {#vec}

```verum
type SimdElement is protocol {
    const BITS: USize;
    const LANES_128: USize;
    const LANES_256: USize;
    const LANES_512: USize;
};

type Vec<T: SimdElement, N: meta USize> is { lanes: [T; N] };
```

### Aliases (larguras mais usadas) {#aliases-most-commonly-used-widths}

```verum
// 128 bits
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256 bits — mesmos tipos de elemento, o dobro de pistas
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512 bits
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### Construção {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // difunde escalar
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
v.store_unaligned(ptr: *mut T)
```

O array de pistas é privado. `from_array` recebe exatamente `N` elementos do tipo
`T`, e `to_array` consome o vetor. `splat` avalia seu argumento
uma vez e o difunde para todas as `N` posições. Por exemplo, o interpretador
preserva o bit de sinal de zero negativo binary32 em cada uma de quatro pistas.

```verum
mount core.simd.{Vec, Vec4f};
mount core.intrinsics.float.{f32_from_bits, f32_to_bits};

fn main() {
    let bits = 2147483648_u32;
    let v: Vec4f = Vec4f.splat(f32_from_bits(bits));
    let lanes = v.to_array();
    for i in 0..4 { assert(f32_to_bits(lanes[i]) == bits); }
}
```

### Aritmética {#arithmetic}

Requer `T: SimdElement + Numeric`:

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, arredondamento único
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Redução {#reduction}

Requer `T: SimdElement + Numeric`:

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Aritmética e reduções multipista"}
A redução escalar de um vetor de quatro pistas contendo `10.0f32`,
`20.0f32`, `30.0f32` e `40.0f32` falha ao produzir o `100.0f32`
exigido. Somar difusões de quatro pistas de `3.0f32` e `4.0f32` pode
falhar em uma verificação de armazenamento tipado ao ler o resultado. Para código
no interpretador que precisa de uma soma, consuma a entrada com `to_array()` e
acumule os elementos explicitamente.

No macOS, o backend nativo consegue rebaixar a operação de difusão de array fixo.
Um programa que em seguida lê um array retornado por meio da API pública de vetor pode
parar durante o rebaixamento nativo com `UnprovenArrayStorage`.
:::

### Comparação → `Mask<N>` {#comparison-maskn}

Requer `T: SimdElement + Ord`:

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### Operações condicionais via máscaras {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### Embaralhamento / permutação {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### Gather / scatter {#gather-scatter}

```verum
Vec<T, N>.gather(base: *const T, indices: Vec<Int32, N>) -> Vec<T, N>
v.scatter(base: *mut T, indices: Vec<Int32, N>)
Vec<T, N>.masked_gather(base: *const T, indices: Vec<Int32, N>, mask: Mask<N>, default: Vec<T, N>) -> Vec<T, N>
v.masked_scatter(base: *mut T, indices: Vec<Int32, N>, mask: Mask<N>)
```

---

## `Mask<N>` {#mask}

```verum
type Mask<N: meta USize> is { lanes: [Bool; N] };

// Aliases
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| Operação de máscara | Comportamento |
|---|---|
| `Mask<N>.all() -> Mask<N>` | Todas as `N` pistas ativas (`true`) |
| `Mask<N>.none() -> Mask<N>` | Nenhuma pista ativa (`false`) |
| `m.count() -> USize` | Número de pistas ativas |
| `m.any() -> Bool` | `true` se pelo menos uma pista estiver ativa |
| `m.all_active() -> Bool` | `true` se toda pista estiver ativa |
| `m.and(other: Mask<N>) -> Mask<N>` | E lógico pista a pista |
| `m.or(other: Mask<N>) -> Mask<N>` | OU lógico pista a pista |
| `m.not() -> Mask<N>` | NÃO lógico pista a pista |

---

## Flags de recursos da CPU (constantes em tempo de compilação) {#cpu-feature-flags-compile-time-constants}

| Constante | Tipo | Condição de destino |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

Proteja caminhos específicos de arquitetura com `@cfg(target_feature = "...")` (ou inspecione as constantes booleanas em tempo de execução/compilação) e use `load_unaligned` em fatias arbitrárias (use `load_aligned` apenas quando o ponteiro satisfizer `ptr.is_aligned_to(N * T.size)`):

```verum
mount core.simd.Vec8f;

@cfg(target_feature = "avx2")
fn fast_dot(a: &[Float32], b: &[Float32]) -> Float32 {
    let mut acc = Vec8f.splat(0.0f32);
    let mut i = 0;
    while i + 8 <= a.len() && i + 8 <= b.len() {
        let va = Vec8f.load_unaligned(&a[i] as *const Float32);
        let vb = Vec8f.load_unaligned(&b[i] as *const Float32);
        acc = va.fma(vb, acc);
        i = i + 8;
    }
    acc.reduce_add()
}
```

O atributo `@multiversion` é analisado e mantido nas declarações sem
emitir corpos multiversionados nem despacho por CPUID em tempo de execução,
de modo que a função compila para seu único corpo escrito. Para uma compilação
fixada em um único conjunto de instruções, use `@target_feature` — consulte
[intrínsecas → plataforma](/pt-br/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Metadados de compilação SIMT, descritores de geometria de lançamento e intrínsecas
do lado do dispositivo em `core.simd.gpu` (Anel 1).

`GpuBackend` enumera **alvos de compilação** (`Cuda | Rocm | Metal | Vulkan`),
o que é intencionalmente distinto de `core.math.gpu.GPUBackend` (disponibilidade
de dispositivo, que inclui `SYCL` e `None`). `GpuDevice` e `GpuBuffer<T>`
são registros simples de descritores — `GpuDevice` **não** é uma declaração
`context`, e `GpuBuffer<T>` carrega metadados brutos de ponteiro de dispositivo
sem métodos de alocação ou transferência no lado do hospedeiro em `core.simd.gpu`.

### Tipos {#types}

```verum
type GpuBackend is Cuda | Rocm | Metal | Vulkan;

type GpuDevice is {
    id: Int,
    name: Text,
    compute_capability: Int,
    memory_bytes: Int,
    max_threads_per_block: Int,
    max_shared_memory: Int,
    warp_size: Int,
};

type GpuConfig is {
    backend: GpuBackend,
    opt_level: Int,
    enable_tensor_cores: Bool,
    max_shared_memory: Int,
    default_block_size: Int,
    enable_async_copy: Bool,
    compute_capability: Int,
};

type GpuBuffer<T> is { ptr: Int, len: Int, size_bytes: Int, device_id: Int };

type TransferKind is HostToDevice | DeviceToHost | DeviceToDevice;

type Grid     is { public x: Int, public y: Int, public z: Int };
type GpuBlock is { public x: Int, public y: Int, public z: Int };
```

`Grid` e `GpuBlock` expõem campos de coordenadas `public`; `GpuDevice`, `GpuConfig` e `GpuBuffer<T>` mantêm seus campos privados (construa `GpuConfig` por meio de seus métodos fábrica abaixo).

### Auxiliares de Grid e GpuBlock {#grid-gpublock-helpers}

| Construtor / Método | Assinatura | Descrição |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | Grade 1D `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | Grade 2D `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | Grade 3D `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | Bloco de threads 1D `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | Bloco de threads 2D `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | Bloco de threads 3D `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | Retorna `self.x * self.y * self.z` |

### Fábricas de configuração {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (32 KiB compartilhado, bloco 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (tensor cores >= SM 70, cópia assíncrona >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (64 KiB compartilhado, bloco 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (32 KiB compartilhado, bloco 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal(), Linux/Windows -> cuda(80)
```

### Intrínsecas de thread (dentro do escopo `@device(gpu)`) {#thread-intrinsics-inside-device-gpu-scope}

```verum
thread_id_x() -> Int       thread_id_y() -> Int       thread_id_z() -> Int
block_id_x() -> Int        block_id_y() -> Int        block_id_z() -> Int
block_dim_x() -> Int       block_dim_y() -> Int       block_dim_z() -> Int
grid_dim_x() -> Int        grid_dim_y() -> Int        grid_dim_z() -> Int

sync_threads()             sync_warp()
warp_size() -> Int
global_thread_id() -> Int
global_thread_id_2d() -> (Int, Int)
```

### Intrínsecas de memória compartilhada {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### Exemplo — definição de kernel e configuração de lançamento {#example-kernel-definition-and-launch-configuration}

```verum
mount core.simd.gpu.{
    GpuConfig, Grid, GpuBlock,
    global_thread_id, sync_threads,
    shared_alloc, shared_load_f64, shared_store_f64,
};

@device(gpu)
fn vec_add(a: &[Float], b: &[Float], c: &mut [Float], n: Int) {
    let i = global_thread_id();
    if i < n {
        c[i] = a[i] + b[i];
    }
}

fn plan_launch(len: Int) -> (GpuConfig, Grid, GpuBlock) {
    let cfg = GpuConfig.auto();
    let block = GpuBlock.d1(256);
    let blocks = (len + block.total_threads() - 1) / block.total_threads();
    (cfg, Grid.d1(blocks), block)
}
```

:::note{title="Memória de dispositivo no hospedeiro e despacho de kernels"}
`core.simd.gpu` define apenas alvos de compilação, geometria de lançamento e
intrínsecas de thread/memória compartilhada no lado do dispositivo — ele não
fornece alocação de buffers no lado do hospedeiro (`GpuBuffer` não possui métodos
construtores nem de transferência) nem sintaxe de lançamento com três divisas
(`<<<...>>>`, que não faz parte de `grammar/verum.ebnf`). Para intrínsecas de
baixo nível de memória de GPU no hospedeiro, streams e grafos, consulte
[`core.intrinsics.gpu`](/pt-br/docs/stdlib/intrinsics#gpu).
:::

---

## Primitivas de varredura de bytes — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

As varreduras de bytes usam laços escalares. Os auxiliares de soma de verificação e
codificação compartilham as implementações portáveis nos módulos de checksum e
codificação.

Inicie `crc32c_update` com zero e passe seu resultado anterior para cada nova chamada.
Os codificadores anexam ao final de `out` e retornam o número de bytes adicionados.
A decodificação retorna essa contagem em caso de sucesso. Uma entrada malformada
deixa `out` inalterado e retorna uma posição de erro medida em bytes. Use Base64
padrão com preenchimento e maiúsculas ou minúsculas para entrada hexadecimal.

```verum
// Busca de um único byte
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Qualquer um dentre vários bytes
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (índice, qual-agulha)

// Terminador de cabeçalho HTTP (\r\n\r\n ou \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Substring — busca escalar sobre find_byte
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Validação UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Salto de espaços em branco / caracteres estruturais JSON
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Codificação/decodificação Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Codificação/decodificação Hex
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Casos de uso:

| Primitiva | Uso no framework |
|---|---|
| `find_byte` | Analisador de cabeçalhos HTTP/1.1 — encontrar `\r\n`, `:`, `;` |
| `find_any_of` | JSON — encontrar qualquer caractere estrutural (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Detecção de fim de cabeçalhos HTTP (chamada única) |
| `find_subslice` | Correspondência de prefixo de roteador, busca de caminho em buffer |
| `is_valid_utf8` | Decodificação de texto na fronteira de rede |
| `skip_whitespace` | Pré-passagem do analisador JSON |
| `crc32c` | Integridade de cabeçalhos QUIC, somas de verificação de blocos de BD |
| `base64_encode/decode` | Autenticação HTTP Basic, JWT, transporte binário |
| `hex_encode/decode` | Exibição de resumos de hash, formato de rede bytea |

## Status de implementação {#implementation-status}

| Camada | Status / Estado | Suíte de testes |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — declarado com operações públicas de vetor/máscara; o backend LLVM atualmente rebaixa `SimdExtended` por meio de fallback escalar de pista única | — |
| `core.simd.gpu` | `partial` — ADTs de dados puros, fábricas de configuração e declarações de intrínsecas de dispositivo | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Anel 2) | `stable` — varreduras de bytes escalares portáveis, validação UTF-8, CRC-32C, auxiliares Base64/Hex | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| Despacho de recursos de CPU em tempo de execução `@multiversion` | Não implementado — analisado e mantido nas declarações; único corpo escrito compilado | — |

## Referências cruzadas {#cross-references}

- **[math → tensor](/pt-br/docs/stdlib/math)** — operações de tensores construídas sobre SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/pt-br/docs/stdlib/intrinsics)** — as funções intrínsecas de nível mais baixo.
- **[Linguagem → atributos](/pt-br/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
