---
sidebar_position: 9
title: random — seguro vs determinístico
description: "Entropia criptograficamente segura do SO (core.random.secure) separada pelo caminho de mount de PRNGs funcionais e com estado reproduzíveis e distribuições de probabilidade (core.random.deterministic)."
status: partial
status_detail: "Auxiliares do CSPRNG do SO (core.random.secure) e PRNGs determinísticos, distribuições, permutações e embaralhamento (core.random.deterministic) são cobertos sob o interpretador em core-tests/random/{secure,deterministic} e core-tests/math/random; a paridade AOT nativa entre plataformas permanece acompanhada."
locale: "pt-br"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/pt-br/docs/stdlib/random"
---

# `core.random` — Aleatoriedade criptográfica e determinística {#core-random-cryptographic-and-deterministic-randomness}

`core.random` situa-se no **Ring 1.5 (byte-primitive)** e divide deliberadamente a aleatoriedade em dois submódulos **sem reexportações na raiz**, obrigando todo chamador a declarar sua garantia de segurança na linha de `mount`:

## Escolhendo um módulo de aleatoriedade {#choosing-a-randomness-module}

| Módulo | Garantia | Semeável / reproduzível | Modo de falha | Usar para |
| --- | --- | --- | --- | --- |
| `core.random.secure` | Imprevisível para um adversário que observe arbitrariamente muitas saídas anteriores (CSPRNG do SO). | Não | Fail-closed: o processo termina se a entropia do SO falhar (nunca recai para um PRNG). | Chaves, nonces, IVs, sais, tokens de sessão, cegamento de compartilhamento de chaves, tokens de redefinição de senha. |
| `core.random.deterministic` | Reprodução exata de fluxo a partir de uma semente `UInt64` explícita; chaves funcionais divisíveis para tarefas paralelas. | Sim | Computação pura (asserções em parâmetros de distribuição inválidos). | Simulações Monte Carlo, testes de propriedade, jogos, embaralhamentos, amostragem numérica reproduzível. |

:::warning{title="A regra de escolha"}
Se um adversário não puder prever a saída, use `core.random.secure`. Se uma execução precisar reproduzir a partir de uma semente, use `core.random.deterministic`. Observar apenas um punhado de saídas de `XorShift128` ou `PCG` expõe seu estado interno — nunca use `core.random.deterministic` para chaves, nonces, sais ou tokens.
:::

## Início rápido {#quick-start}

Extraia inteiros imprevisíveis do CSPRNG do SO via `core.random.secure` e construa fluxos reproduzíveis com semente ou subfluxos PCG independentes via `core.random.deterministic`:

```verum
mount core.random.secure.secure_range;
mount core.random.deterministic.{RandomKey, Rng, PCG};

fn main() {
    // Unpredictable draw from the OS CSPRNG (for tokens, nonces, salts)
    let token_slot = secure_range(1000_u64);
    assert(token_slot < 1000_u64);

    // Reproducible seeded stream via Rng (splits an internal RandomKey)
    let mut r1 = Rng.new(42_u64);
    let mut r2 = Rng.new(42_u64);
    assert_eq(r1.uniform_int(1000_u64), r2.uniform_int(1000_u64));

    // Splittable functional keys + independent PCG streams from one seed
    let (k1, k2) = RandomKey.new(7_u64).split();
    let mut s1 = PCG.new(7_u64, 1_u64);
    let mut s2 = PCG.new(7_u64, 2_u64);
    assert(s1.next_u64() != s2.next_u64());
    let _ = (k1, k2);
}
```

## `core.random.secure` — CSPRNG do sistema operacional {#core-random-secure-operating-system-csprng}

`core.random.secure` preenche buffers de bytes diretamente a partir do CSPRNG da plataforma via `@intrinsic("random_u64")` (e as operações VBC de runtime `RandomU64` / `RandomFloat`):

- **Linux:** chamada de sistema direta `getrandom(2)` tentando novamente em `EINTR` (sem libc).
- **macOS:** `getentropy(3)` por meio de `libSystem`.
- **Windows:** `BCryptGenRandom` (interpretador) / `ProcessPrng` (AOT nativo).
- **Alvos não suportados:** encerramento imediato do processo (sem fallback semeado pelo relógio ou em espaço de usuário).

Código de runtime de baixo nível que precisa de uma extração falível em fatia de bytes usa `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.

### Referência da API segura {#secure-api-reference}

| Função | Assinatura | Comportamento |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | Sobrescreve todos os `buf.len()` bytes no local com bytes frescos do CSPRNG do SO. Listas de comprimento zero são no-op (use `List.from_elem(0_u8, n)`, não apenas `List.with_capacity(n)`). |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | Sobrescreve um array de bytes de tamanho fixo alocado na pilha com `buf.len()` bytes do CSPRNG. |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | Sobrescreve qualquer fatia (ou subfatia) mutável de bytes no local com bytes frescos do CSPRNG do SO. |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | Aloca e retorna uma nova `List<Byte>` com `n` bytes do CSPRNG (retorna uma `List` vazia quando `n <= 0`). |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | Extrai um único inteiro sem sinal criptograficamente seguro do CSPRNG do SO. |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | Extrai um inteiro criptograficamente seguro e sem viés uniformemente em `[0, bound)` via amostragem por rejeição (retorna `0_u64` se `bound <= 1_u64`). |

APIs criptográficas de alto nível (`X25519.generate_secret_key()`, `ml_kem_keygen`, `ml_dsa_sign`) extraem do CSPRNG internamente; chame `core.random.secure` diretamente ao construir nonces, sais ou tokens personalizados:

```verum
mount core.collections.List;
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};

fn mint_aead_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);
    nonce
}

fn mint_session_material() -> (List<Byte>, List<Byte>) {
    let mut key_buf: List<Byte> = List.from_elem(0_u8, 32);
    fill_secure(&mut key_buf);
    let salt: List<Byte> = secure_random_bytes(16);
    (key_buf, salt)
}
```

### Garantias de runtime, entropia de hardware e codificação de rede {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **CSPRNGs do SO respaldados por hardware:** os CSPRNGs da plataforma ressemeiam a partir de fontes de entropia de hardware (RDRAND em x86, instruções de entropia ARM e pools de interrupções do SO) e atendem aos requisitos do NIST SP 800-90B.
- **Extrações uniformes de float IEEE 754:** extrações `RandomFloat` de runtime computam `(bits >> 11) * 2^-53` a partir de 53 bits criptográficos para que todo valor diádico representável em `[0.0, 1.0)` seja uniforme e o arredondamento nunca produza `1.0`. Extrações escalonadas por intervalo validam limites numéricos tanto no interpretador quanto no rebaixamento AOT nativo.
- **Contrato fail-closed:** se a entropia do SO não puder ser obtida, o runtime termina em vez de retornar bytes parciais ou fracos.
- **Envelope de rede VBC escapado em `0xFF`:** `RandomU64` e `RandomFloat` codificam-se dentro do envelope de opcode estendido escapado em `0xFF` com prefixo de comprimento, rejeitando bytes de operando residuais e opcodes legados sem escape antes da execução.

## `core.random.deterministic` — PRNGs reproduzíveis e distribuições {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` é Verum puro e oferece suporte a dois estilos:

1. **Chaves funcionais divisíveis (`RandomKey`)** — chaves de 128 bits no estilo JAX que se dividem em subchaves independentes para amostragem paralela determinística sem estado mutável compartilhado.
2. **Geradores imperativos com estado (`XorShift128`, `PCG`, `Rng`)** — geradores mutáveis para laços sequenciais.

*(Internamente, `RandomKey` e `XorShift128` usam uma função privada de mistura SplitMix64 para expansão de semente e divisão de chaves; SplitMix64 é um auxiliar interno e não um tipo público.)*

### Geradores e chaves {#generators-and-keys}

#### `RandomKey` (chave funcional de 128 bits) {#randomkey-functional-128-bit-key}

| Método | Assinatura | Descrição |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | Expande uma semente de 64 bits em uma `RandomKey` de 128 bits. |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | Divide em duas subchaves independentes. Sempre divida antes de amostrar; nunca passe a mesma chave para duas extrações. |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | Produz `n` subchaves independentes (para workers paralelos ou amostras vetorizadas). |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | Mistura deterministicamente um índice de passo ou ID de worker em uma nova subchave. |

#### `XorShift128` (XorShift128+ com estado, período $2^{128} - 1$) {#xorshift128-stateful-xorshift128-period-2-128-1}

| Método | Assinatura | Descrição |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | Inicializa o estado a partir de uma semente de 64 bits. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Próxima palavra sem sinal de 64 bits. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `Float` uniforme em `[0.0, 1.0)` (53 bits). |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | `Float32` uniforme em `[0.0, 1.0)` (24 bits). |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | Inteiro sem viés por amostragem por rejeição em `[0, bound)` (retorna `0` se `bound == 0`). |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | `Bool` uniforme a partir do bit mais significativo. |

#### `PCG` (PCG-XSH-RR 32/64 com fluxos independentes) {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| Método | Assinatura | Descrição |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | Inicializa um fluxo PCG (`inc = (stream << 1) \| 1`). IDs de `stream` distintos produzem sequências estatisticamente independentes mesmo para a mesma `seed`. |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | Próxima saída permutada de 32 bits. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Palavra de 64 bits montada a partir de duas extrações `next_u32()`. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `Float` uniforme em `[0.0, 1.0)`. |

#### `Rng` (wrapper imperativo sobre `RandomKey`) {#rng-imperative-wrapper-over-randomkey}

`Rng` encapsula uma `RandomKey` e a divide automaticamente em cada extração:

- Construtores: `Rng.new(seed: UInt64) -> Self`, `Rng.from_key(key: RandomKey) -> Self`, `next_key(&mut self) -> RandomKey`.
- Métodos de amostragem: `uniform_01(&mut self) -> Float`, `uniform(&mut self, low: Float, high: Float) -> Float`, `normal_01(&mut self) -> Float`, `normal(&mut self, mean: Float, std: Float) -> Float`, `exponential(&mut self, rate: Float) -> Float`, `bernoulli(&mut self, p: Float) -> Bool`, `uniform_int(&mut self, bound: UInt64) -> UInt64`, `permutation(&mut self, n: USize) -> List<USize>`, `shuffle<T: Copy>(&mut self, v: &mut List<T>)`.

### Distribuições de probabilidade {#probability-distributions}

Todos os 17 amostradores funcionais de distribuição consomem uma `RandomKey`:

| Função | Assinatura | Distribuição e observações |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | Uniforme contínua em `[0.0, 1.0)`. |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | Uniforme contínua em `[low, high)`. |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | Uniforme discreta em `[0, bound)` via amostragem por rejeição. |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | Uniforme discreta em `[low, high)`. |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Normal padrão $\mathcal{N}(0, 1)$ via transformada de Box-Muller. |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | Normal $\mathcal{N}(\text{mean}, \text{std}^2)$. |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | Normal amostrada por rejeição em `[low, high]`; limita a extração final após `max_attempts`. |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | Exponencial com taxa $\lambda$ (média $1/\lambda$). |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | Ensaio único retornando `true` com probabilidade `p`. |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` ensaios de Bernoulli independentes. |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | Falhas antes do primeiro sucesso; impõe `0.0 < p && p <= 1.0` (retorna `0` quando `p == 1.0`). |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Poisson($\lambda$); algoritmo de Knuth para $\lambda < 30$, rejeição normal para $\lambda \ge 30$; impõe `lambda >= 0.0`. |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Gamma($\alpha, \beta$) via Ahrens-Dieter ($\alpha < 1$) e Marsaglia-Tsang ($\alpha \ge 1$); impõe `shape > 0.0 && rate > 0.0`. Nomeada `gamma_sample` para evitar colisão com `core.math.special.gamma`. |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | Beta($\alpha, \beta$) em `[0, 1]` a partir de duas amostras gama independentes. |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | $\chi^2(k)$ via `gamma_sample(key, k / 2.0, 0.5)`. |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | $t$ de Student com $\nu$ graus de liberdade. |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | Cauchy($x_0, \gamma$) via CDF inversa. |

### Embaralhamento, permutações e amostragem {#shuffling-permutations-and-sampling}

| Função | Assinatura | Comportamento |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | Permutação uniforme de Fisher-Yates de `0..n`. |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | Embaralhamento Fisher-Yates no local. |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | Único elemento uniforme de `v`. |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` amostras independentes com reposição. |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` amostras distintas via `permutation`; impõe `n <= v.len()`. |

### Exemplo reproduzível de Monte Carlo {#reproducible-monte-carlo-example}

Usar `RandomKey.fold_in` dá a cada ensaio uma subchave independente, independentemente da ordem de execução ou do paralelismo:

```verum
mount core.random.deterministic.{RandomKey, normal, uniform_01};

fn estimate_pi(seed: UInt64, trials: Int) -> Float {
    let base = RandomKey.new(seed);
    let mut inside = 0;
    let mut i = 0;
    while i < trials {
        let trial_key = base.fold_in(i as UInt64);
        let (kx, ky) = trial_key.split();
        let x = uniform_01(kx);
        let y = uniform_01(ky);
        if x * x + y * y <= 1.0 {
            inside = inside + 1;
        }
        i = i + 1;
    }
    4.0 * (inside as Float) / (trials as Float)
}

fn main() {
    let a = estimate_pi(42_u64, 10_000);
    let b = estimate_pi(42_u64, 10_000);
    assert_eq(a, b);  // idêntico bit a bit entre execuções

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="Nunca reutilize uma RandomKey"}
Valores `RandomKey` são sementes determinísticas, não cursores mutáveis. Passar a mesma chave para duas extrações (`uniform_01(key)` e `uniform_01(key)`) produz números idênticos; derive sempre novas subchaves com `split()`, `split_n(n)` ou `fold_in(tag)`.
:::

### `PCG` multifluxo imperativo e embaralhamento com `Rng` {#imperative-multi-stream-pcg-and-rng-shuffling}

Ao escrever laços sequenciais ou fluxos independentes de workers, use `PCG` com IDs de `stream` distintos ou `Rng` para gerenciar a divisão de chaves automaticamente:

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // Dois fluxos PCG independentes a partir da mesma semente.
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // O Rng com estado divide automaticamente sua RandomKey interna a cada extração.
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## Status {#status}

| Arquivo | Status | Observações |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — cobre `fill_secure`, `fill_secure_array`, `fill_secure_slice`, `secure_random_bytes`, `secure_u64`, `secure_u32` e `secure_range` sem viés sob o interpretador. |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) e [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — cobre `RandomKey`, `XorShift128`, `PCG` multifluxo, `Rng`, todos os amostradores de distribuição, permutações, embaralhamento e amostragem sob o interpretador. |

## Veja também {#see-also}

- [`core.id`](/pt-br/docs/stdlib/id) — geradores de identificadores UUID, ULID, NanoID e Snowflake.
- [`core.subtle`](/pt-br/docs/stdlib/subtle) — comparação em tempo constante e zeragem de segredos.
- [`core.hash`](/pt-br/docs/stdlib/hash) — resumos criptográficos e não criptográficos.
- [`core.math`](/pt-br/docs/stdlib/math) — funções elementares, constantes e amostragem de tensores.
