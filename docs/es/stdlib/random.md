---
sidebar_position: 9
title: random — seguro frente a determinista
description: "Entropía criptográficamente segura del sistema operativo (core.random.secure) separada por ruta de importación de los PRNGs funcionales y con estado reproducibles y distribuciones de probabilidad (core.random.deterministic)."
status: partial
status_detail: "Los auxiliares CSPRNG del SO (core.random.secure) y los PRNG deterministas, distribuciones, permutaciones y barajado (core.random.deterministic) están cubiertos bajo el intérprete en core-tests/random/{secure,deterministic} y core-tests/math/random; la paridad AOT nativa multiplataforma sigue en seguimiento."
locale: "es"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/es/docs/stdlib/random"
---

# `core.random` — Aleatoriedad criptográfica y determinista {#core-random-cryptographic-and-deterministic-randomness}

`core.random` reside en el **Anillo 1.5 (byte-primitive)** y divide deliberadamente la aleatoriedad en dos submódulos **sin reexportaciones en la raíz**, obligando a cada llamador a declarar su garantía de seguridad en la línea `mount`:

## Elección de un módulo de aleatoriedad {#choosing-a-randomness-module}

| Módulo | Garantía | Sembrable / reproducible | Modo de fallo | Uso para |
| --- | --- | --- | --- | --- |
| `core.random.secure` | Impredecible para un adversario que observe un número arbitrario de salidas previas (CSPRNG del SO). | No | Falla cerrado (*fail-closed*): el proceso termina si falla la entropía del SO (nunca recurre a un PRNG). | Claves, nonces, IVs, sales, tokens de sesión, cegado de partes de clave, tokens de restablecimiento de contraseña. |
| `core.random.deterministic` | Reproducción exacta del flujo a partir de una semilla explícita `UInt64`; claves funcionales divisibles para tareas paralelas. | Sí | Cálculo puro (aserciones sobre parámetros de distribución inválidos). | Simulaciones de Monte Carlo, pruebas basadas en propiedades, juegos, barajados, muestreo numérico reproducible. |

:::warning{title="La regla de elección"}
Si un adversario no debe predecir la salida, utilice `core.random.secure`. Si una ejecución debe reproducirse a partir de una semilla, utilice `core.random.deterministic`. Observar apenas un puñado de salidas de `XorShift128` o `PCG` expone su estado interno — nunca utilice `core.random.deterministic` para claves, nonces, sales o tokens.
:::

## Inicio rápido {#quick-start}

Extraiga enteros impredecibles del CSPRNG del SO mediante `core.random.secure` y construya flujos reproducibles con semilla o subflujos PCG independientes mediante `core.random.deterministic`:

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

## `core.random.secure` — CSPRNG del sistema operativo {#core-random-secure-operating-system-csprng}

`core.random.secure` rellena búferes de bytes directamente desde el CSPRNG de la plataforma mediante `@intrinsic("random_u64")` (y las operaciones VBC en tiempo de ejecución `RandomU64` / `RandomFloat`):

- **Linux:** llamada al sistema directa `getrandom(2)` con reintento ante `EINTR` (sin libc).
- **macOS:** `getentropy(3)` a través de `libSystem`.
- **Windows:** `BCryptGenRandom` (intérprete) / `ProcessPrng` (AOT nativo).
- **Destinos no soportados:** aborto inmediato del proceso (sin respaldo sembrado por reloj ni en espacio de usuario).

El código en tiempo de ejecución de bajo nivel que necesite una extracción falible sobre un slice de bytes utiliza `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.

### Referencia de API segura {#secure-api-reference}

| Función | Firma | Comportamiento |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | Sobrescribe los `buf.len()` bytes en su lugar con bytes frescos del CSPRNG del SO. Las listas de longitud cero no hacen nada (use `List.from_elem(0_u8, n)`, no solo `List.with_capacity(n)`). |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | Sobrescribe un arreglo de bytes de tamaño fijo asignado en pila con `buf.len()` bytes del CSPRNG. |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | Sobrescribe cualquier slice (o subslice) mutable de bytes en su lugar con bytes frescos del CSPRNG del SO. |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | Asigna y devuelve un nuevo `List<Byte>` de `n` bytes del CSPRNG (devuelve un `List` vacío cuando `n <= 0`). |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | Extrae un único entero sin signo criptográficamente seguro del CSPRNG del SO. |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | Extrae un entero criptográficamente seguro y sin sesgo de manera uniforme en `[0, bound)` mediante muestreo por rechazo (devuelve `0_u64` si `bound <= 1_u64`). |

Las API criptográficas de alto nivel (`X25519.generate_secret_key()`, `ml_kem_keygen`, `ml_dsa_sign`) extraen del CSPRNG internamente; llame a `core.random.secure` directamente al construir nonces, sales o tokens personalizados:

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

### Garantías del entorno de ejecución, entropía por hardware y codificación de red {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **CSPRNGs del SO respaldados por hardware:** los CSPRNG de plataforma se resemillan desde fuentes de entropía por hardware (RDRAND en x86, instrucciones de entropía ARM y grupos de interrupciones del SO) y cumplen los requisitos de NIST SP 800-90B.
- **Extracciones uniformes de flotante IEEE 754:** las extracciones `RandomFloat` en tiempo de ejecución calculan `(bits >> 11) * 2^-53` a partir de 53 bits criptográficos para que todo valor diádico representable en `[0.0, 1.0)` sea uniforme y el redondeo nunca produzca `1.0`. Las extracciones escaladas por rango validan los límites numéricos tanto en el intérprete como en el descenso AOT nativo.
- **Contrato fail-closed:** si no puede obtenerse entropía del SO, el entorno de ejecución termina en lugar de devolver bytes parciales o débiles.
- **Envoltorio de red VBC con escape `0xFF`:** `RandomU64` y `RandomFloat` se codifican dentro del envoltorio de código de operación extendido con prefijo de longitud y escape `0xFF`, rechazando bytes de operando finales y códigos de operación heredados sin escape antes de la ejecución.

## `core.random.deterministic` — PRNGs reproducibles y distribuciones {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` está escrito en Verum puro y admite dos estilos:

1. **Claves funcionales divisibles (`RandomKey`)** — claves de 128 bits al estilo JAX que se dividen en subclaves independientes para muestreo paralelo determinista sin estado mutable compartido.
2. **Generadores imperativos con estado (`XorShift128`, `PCG`, `Rng`)** — generadores mutables para bucles secuenciales.

*(Internamente, `RandomKey` y `XorShift128` utilizan una función privada de mezcla SplitMix64 para la expansión de semilla y la división de claves; SplitMix64 es un auxiliar interno y no un tipo público.)*

### Generadores y claves {#generators-and-keys}

#### `RandomKey` (clave funcional de 128 bits) {#randomkey-functional-128-bit-key}

| Método | Firma | Descripción |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | Expande una semilla de 64 bits en un `RandomKey` de 128 bits. |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | Divide en dos subclaves independientes. Divida siempre antes de muestrear; nunca pase la misma clave a dos extracciones. |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | Produce `n` subclaves independientes (para trabajadores paralelos o muestras vectorizadas). |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | Mezcla deterministamente un índice de paso o ID de trabajador en una nueva subclave. |

#### `XorShift128` (XorShift128+ con estado, período $2^{128} - 1$) {#xorshift128-stateful-xorshift128-period-2-128-1}

| Método | Firma | Descripción |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | Inicializa el estado a partir de una semilla de 64 bits. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Siguiente palabra sin signo de 64 bits. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `Float` uniforme en `[0.0, 1.0)` (53 bits). |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | `Float32` uniforme en `[0.0, 1.0)` (24 bits). |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | Entero sin sesgo muestreado por rechazo en `[0, bound)` (devuelve `0` si `bound == 0`). |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | `Bool` uniforme a partir del bit superior. |

#### `PCG` (PCG-XSH-RR 32/64 con flujos independientes) {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| Método | Firma | Descripción |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | Inicializa un flujo PCG (`inc = (stream << 1) \| 1`). IDs de `stream` distintos producen secuencias estadísticamente independientes incluso con la misma `seed`. |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | Siguiente salida permutada de 32 bits. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Palabra de 64 bits ensamblada a partir de dos extracciones `next_u32()`. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `Float` uniforme en `[0.0, 1.0)`. |

#### `Rng` (envoltorio imperativo sobre `RandomKey`) {#rng-imperative-wrapper-over-randomkey}

`Rng` envuelve un `RandomKey` y lo divide automáticamente en cada extracción:

- Constructores: `Rng.new(seed: UInt64) -> Self`, `Rng.from_key(key: RandomKey) -> Self`, `next_key(&mut self) -> RandomKey`.
- Métodos de muestreo: `uniform_01(&mut self) -> Float`, `uniform(&mut self, low: Float, high: Float) -> Float`, `normal_01(&mut self) -> Float`, `normal(&mut self, mean: Float, std: Float) -> Float`, `exponential(&mut self, rate: Float) -> Float`, `bernoulli(&mut self, p: Float) -> Bool`, `uniform_int(&mut self, bound: UInt64) -> UInt64`, `permutation(&mut self, n: USize) -> List<USize>`, `shuffle<T: Copy>(&mut self, v: &mut List<T>)`.

### Distribuciones de probabilidad {#probability-distributions}

Los 17 muestreadores funcionales de distribución consumen un `RandomKey`:

| Función | Firma | Distribución y notas |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | Uniforme continua en `[0.0, 1.0)`. |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | Uniforme continua en `[low, high)`. |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | Uniforme discreta en `[0, bound)` mediante muestreo por rechazo. |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | Uniforme discreta en `[low, high)`. |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Normal estándar $\mathcal{N}(0, 1)$ mediante transformación de Box-Muller. |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | Normal $\mathcal{N}(\text{mean}, \text{std}^2)$. |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | Normal muestreada por rechazo en `[low, high]`; acota la extracción final tras `max_attempts`. |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | Exponencial con tasa $\lambda$ (media $1/\lambda$). |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | Ensayo único que devuelve `true` con probabilidad `p`. |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` ensayos independientes de Bernoulli. |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | Fallos antes del primer éxito; afirma `0.0 < p && p <= 1.0` (devuelve `0` cuando `p == 1.0`). |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Poisson($\lambda$); algoritmo de Knuth para $\lambda < 30$, rechazo normal para $\lambda \ge 30$; afirma `lambda >= 0.0`. |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Gamma($\alpha, \beta$) mediante Ahrens-Dieter ($\alpha < 1$) y Marsaglia-Tsang ($\alpha \ge 1$); afirma `shape > 0.0 && rate > 0.0`. Llamada `gamma_sample` para evitar colisión con `core.math.special.gamma`. |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | Beta($\alpha, \beta$) en `[0, 1]` a partir de dos muestras gamma independientes. |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | $\chi^2(k)$ mediante `gamma_sample(key, k / 2.0, 0.5)`. |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | $t$ de Student con $\nu$ grados de libertad. |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | Cauchy($x_0, \gamma$) mediante CDF inversa. |

### Barajado, permutaciones y muestreo {#shuffling-permutations-and-sampling}

| Función | Firma | Comportamiento |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | Permutación uniforme de Fisher-Yates de `0..n`. |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | Barajado Fisher-Yates en su lugar. |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | Un único elemento uniforme de `v`. |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` muestras independientes con reemplazo. |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` muestras distintas mediante `permutation`; afirma `n <= v.len()`. |

### Ejemplo reproducible de Monte Carlo {#reproducible-monte-carlo-example}

Usar `RandomKey.fold_in` otorga a cada ensayo una subclave independiente sin importar el orden de ejecución ni el paralelismo:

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
    assert_eq(a, b);  // idéntico bit a bit entre ejecuciones

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="Nunca reutilice un RandomKey"}
Los valores `RandomKey` son semillas deterministas, no cursores mutables. Pasar la misma clave a dos extracciones (`uniform_01(key)` y `uniform_01(key)`) produce números idénticos; derive siempre subclaves frescas con `split()`, `split_n(n)` o `fold_in(tag)`.
:::

### Barajado imperativo con múltiples flujos `PCG` y `Rng` {#imperative-multi-stream-pcg-and-rng-shuffling}

Al escribir bucles secuenciales o flujos independientes de trabajadores, utilice `PCG` con IDs de `stream` distintos o `Rng` para gestionar la división de claves automáticamente:

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // Dos flujos PCG independientes a partir de la misma semilla.
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // Rng con estado divide automáticamente su RandomKey interno en cada extracción.
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## Estado {#status}

| Archivo | Estado | Notas |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — cubre `fill_secure`, `fill_secure_array`, `fill_secure_slice`, `secure_random_bytes`, `secure_u64`, `secure_u32` y `secure_range` sin sesgo bajo el intérprete. |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) y [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — cubre `RandomKey`, `XorShift128`, `PCG` con múltiples flujos, `Rng`, todos los muestreadores de distribuciones, permutaciones, barajado y muestreo bajo el intérprete. |

## Véase también {#see-also}

- [`core.id`](/es/docs/stdlib/id) — generadores de identificadores UUID, ULID, NanoID y Snowflake.
- [`core.subtle`](/es/docs/stdlib/subtle) — comparación en tiempo constante y puesta a cero de secretos.
- [`core.hash`](/es/docs/stdlib/hash) — resúmenes criptográficos y no criptográficos.
- [`core.math`](/es/docs/stdlib/math) — funciones elementales, constantes y muestreo de tensores.
