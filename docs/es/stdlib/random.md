---
sidebar_position: 9
title: "random — seguro frente a determinista"
description: "Dos clases de aleatoriedad bajo un mismo nombre, de modo que la elección se toma una sola vez, deliberadamente, en la línea mount."
locale: "es"
canonicalId: "stdlib/random"
canonicalSha256: "7129fac76f0ea2a4"
slug: "/es/docs/stdlib/random"
---

# `core.random` — aleatoriedad dividida según la garantía que aporta {#core-random-randomness-split-by-the-guarantee-it-carries}

Aquí conviven dos clases de aleatoriedad, y elegir la incorrecta es un
fallo silencioso y total: la salida parece igualmente aleatoria en una prueba y en
un depurador. Están una junto a la otra, bajo un mismo nombre, de modo que la elección se
toma una sola vez, deliberadamente, en la línea `mount`.

| módulo | garantía | usar para |
|---|---|---|
| `core.random.secure` | impredecible para un adversario que haya visto cualquier cantidad de salidas previas | toda extracción que porte secretos: claves, nonces, IVs, sales, tokens de sesión, cegado de intercambio de claves, tokens de restablecimiento |
| `core.random.deterministic` | una semilla reproduce exactamente todo el flujo | Monte Carlo, simulación, pruebas basadas en propiedades, mezclas (*shuffles*), inicialización de tensores |

## La regla de elección {#the-choice-rule}

Si un adversario no debe predecir el valor, usa `secure`. Si una ejecución debe
ser repetible a partir de una semilla, usa `deterministic`. Nada necesita ambas cosas: una
extracción que debe ser impredecible nunca puede ser reproducible.

La velocidad no es motivo para recurrir a `deterministic`: el CSPRNG de la plataforma
cuesta una llamada al sistema amortizada sobre un búfer, y todo protocolo real extrae
mucha menos aleatoriedad de la que resume (*hash*).

Observar unas pocas salidas de `deterministic` (PCG, XorShift128+,
SplitMix64) revela su estado interno, que es lo que lo hace inutilizable
para cualquier secreto — y exactamente lo que lo hace útil para una
simulación reproducible.

## `core.random.secure` {#core-random-secure}

Cada primitiva criptográfica de esta biblioteca que necesita aleatoriedad
llama al intrínseco de tiempo de ejecución `verum.rng.fill_secure`. Este se enlaza
por plataforma:

- **Linux / Android** → llamada al sistema `getrandom(2)`.
- **macOS / iOS** → `arc4random_buf` (CSPRNG respaldado por ChaCha20).
- **Windows** → `BCryptGenRandom(BCRYPT_USE_SYSTEM_PREFERRED_RNG)`.
- **BSDs** → `getrandom(2)` o `arc4random_buf`.

Estos son los CSPRNGs del núcleo/SO, resembrados a partir de entropía de hardware
(RDRAND en x86, `arch_get_random_*` en ARM, aleatoriedad PMU, interrupciones
físicas). Cumplen los requisitos de generadores de bits aleatorios
`NIST SP 800-90B`.

### Cuándo necesitas bytes aleatorios {#when-you-need-random-bytes}

La mayor parte del tiempo no los necesitas — las API de alto nivel se encargan de ello:

- `X25519.generate_secret_key()` — usa el CSPRNG.
- `ml_kem_keygen(variant)` — usa el CSPRNG.
- `ml_dsa_sign(...)` — usa el CSPRNG para firma protegida (*hedged signing*).

Si realmente necesitas bytes aleatorios sin procesar (p. ej., generar un nonce para un
protocolo que la biblioteca no soporta directamente):

```verum
fn generate_nonce() -> [Byte; 12] {
    let filled = @intrinsic("verum.rng.fill_secure", 12);
    let mut nonce: [Byte; 12] = [0; 12];
    let mut i = 0;
    while i < 12 { nonce[i] = filled[i]; i = i + 1; }
    nonce
}
```

Para el caso común, `core.random.secure` expone ayudantes ergonómicos
construidos sobre el intrínseco:

```verum
mount core.random.secure.{fill_secure, fill_secure_array};
mount core.collections.{List};

let mut nonce: [Byte; 12] = [0 as Byte; 12];
fill_secure_array<12>(&mut nonce);   // forma de tamaño fijo

let mut buf: List<Byte> = List.from_elem(0 as Byte, 32);
fill_secure(&mut buf);               // forma de tamaño dinámico
```

Ambas son funciones libres en `core.random.secure`. Usa
`List.from_elem(value, n)` para construir una
lista de longitud `n`, y esa longitud es lo que rellena `fill_secure` (lee
`buf.len()`, por lo que una lista creada con `with_capacity` de longitud cero volvería
vacía).

Usa `fill_secure_array<N>` para una clave o nonce de tamaño fijo y proporciona su
longitud declarada como `N`. Usa `fill_secure` para una lista. Una extracción de entropía
del SO fallida termina el proceso antes de que cualquiera de las dos funciones pueda retornar a su llamador.
Por lo tanto, los generadores de claves y nonces publican su resultado solo después de que todas las
extracciones requeridas tengan éxito.

### Qué NO usar {#what-not-to-use}

**No** uses `core.random.deterministic` ni ningún otro PRNG de espacio de usuario con fines
criptográficos. Esos son deterministas, reproducibles,
optimizados para velocidad — perfectos para simulación y pruebas, fatales para
criptografía.

Regla general: **si la salida alguna vez se va a usar como clave,
nonce, IV, sal o aleatoriedad de firma**, debe provenir de
`verum.rng.fill_secure`.

### El fallo no es silencioso {#failure-is-not-silent}

Una solicitud de aleatoriedad segura o bien tiene éxito o bien detiene el proceso.
Deliberadamente no hay respaldo de PRNG ni ruta de «mejor esfuerzo»: un
llamador solicita aleatoriedad segura porque una clave, nonce, sal o token de sesión
depende de ella, y una respuesta predecible es peor que ninguna respuesta —
falla silenciosamente, aprueba todas las pruebas y la descubre un atacante
en lugar de nosotros.

## `core.random.deterministic` {#core-random-deterministic}

Generadores reproducibles (PCG, XorShift128+, SplitMix64) y distribuciones de
probabilidad (uniforme, normal, exponencial), además de utilidades de mezcla y
permutación. Escrito en Verum puro; un `RandomKey` hace que un
flujo sea funcional y paralelizable.

## Véase también {#see-also}

- [`core.subtle`](/es/docs/stdlib/subtle) — comparación en tiempo constante y puesta a cero (*zeroization*)
- [`core.hash`](/es/docs/stdlib/hash) — resúmenes criptográficos, agrupados por garantía
