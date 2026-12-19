---
sidebar_position: 9
title: random — seguro frente a determinista
description: "Dos tipos de aleatoriedad bajo un mismo nombre, para que la elección se haga una sola vez y de forma deliberada en la línea mount."
status: partial
locale: "es"
canonicalId: "stdlib/random"
canonicalSha256: "69746090962eba86"
slug: "/es/docs/stdlib/random"
---

# `core.random` — aleatoriedad dividida según la garantía que ofrece {#core-random-randomness-split-by-the-guarantee-it-carries}

Aquí conviven dos tipos de aleatoriedad, y elegir el equivocado supone un
fallo silencioso y total: la salida parece igualmente aleatoria en una prueba y en
un depurador. Están uno junto al otro, bajo un mismo nombre, para que la elección se
haga una sola vez y de forma deliberada en la línea `mount`.

| módulo | garantía | uso recomendado |
|---|---|---|
| `core.random.secure` | impredecible para un adversario que haya visto cualquier cantidad de salidas previas | toda extracción que porte secretos: claves, nonces, IVs, sales, tokens de sesión, cegado de intercambio de claves, tokens de restablecimiento |
| `core.random.deterministic` | una semilla reproduce exactamente todo el flujo | Monte Carlo, simulación, pruebas basadas en propiedades, mezclas, inicialización de tensores |

## La regla de elección {#the-choice-rule}

Si un adversario no debe predecir el valor, usa `secure`. Si una ejecución debe
ser repetible a partir de una semilla, usa `deterministic`. Nada necesita ambos: una
extracción que debe ser impredecible nunca puede ser reproducible.

La velocidad no es una razón para recurrir a `deterministic`: el CSPRNG de la plataforma
cuesta una llamada al sistema amortizada sobre un búfer, y cualquier protocolo real extrae
mucha menos aleatoriedad que la cantidad de datos que somete a hash.

Observar unas pocas salidas de `deterministic` (PCG, XorShift128+,
SplitMix64) revela su estado interno, que es lo que lo vuelve inutilizable
para cualquier secreto — y exactamente lo que lo hace útil para una
simulación reproducible.

## `core.random.secure` {#core-random-secure}

Cada primitiva criptográfica de esta biblioteca que necesita aleatoriedad
llama al intrínseco de tiempo de ejecución `verum.rng.fill_secure`. Este se enlaza
según la plataforma:

- **Linux / Android** → llamada al sistema `getrandom(2)`.
- **macOS / iOS** → `arc4random_buf` (CSPRNG respaldado por ChaCha20).
- **Windows** → `BCryptGenRandom(BCRYPT_USE_SYSTEM_PREFERRED_RNG)`.
- **BSDs** → `getrandom(2)` o `arc4random_buf`.

Estos son los CSPRNGs del núcleo o del sistema operativo, reabastecidos desde entropía de hardware
(RDRAND en x86, `arch_get_random_*` en ARM, aleatoriedad de PMU e interrupciones
físicas). Cumplen los requisitos de generación de bits aleatorios de `NIST SP 800-90B`.

### Cuándo necesitas bytes aleatorios {#when-you-need-random-bytes}

La mayor parte del tiempo no los necesitas; las APIs de alto nivel se encargan de ello:

- `X25519.generate_secret_key()` — utiliza el CSPRNG.
- `ml_kem_keygen(variant)` — utiliza el CSPRNG.
- `ml_dsa_sign(...)` — utiliza el CSPRNG para firma protegida (*hedged*).

Si realmente necesitas bytes aleatorios sin procesar (por ejemplo, generar un nonce para un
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

Para el caso habitual, `core.random.secure` expone auxiliares ergonómicos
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
lista de longitud `n`, y esa longitud es la que `fill_secure` rellena (lee
`buf.len()`, de modo que una lista creada con `with_capacity` y longitud cero volvería
vacía).

Usa `fill_secure_array<N>` para una clave o nonce de tamaño fijo e indica su
longitud declarada como `N`. Usa `fill_secure` para una lista. Un fallo en la obtención
de entropía del SO termina el proceso antes de que cualquiera de las dos funciones pueda devolver al llamador.
Por lo tanto, los generadores de claves y nonces solo publican su resultado una vez que todas las
extracciones requeridas tienen éxito.

### Qué NO usar {#what-not-to-use}

**No** uses `core.random.deterministic` ni ningún otro PRNG de espacio de usuario para
fines criptográficos. Son deterministas, reproducibles y están
optimizados para velocidad: perfectos para simulación y pruebas, fatales para
criptografía.

Regla práctica: **si la salida va a usarse alguna vez como clave,
nonce, IV, sal o aleatoriedad de firma**, debe proceder de
`verum.rng.fill_secure`.

### El fallo no es silencioso {#failure-is-not-silent}

Una solicitud de aleatoriedad segura o bien tiene éxito o bien detiene el proceso.
Deliberadamente no existe respaldo mediante PRNG ni ruta de «mejor esfuerzo»: quien llama
pide aleatoriedad segura porque de ella depende una clave, nonce, sal o token de
sesión, y una respuesta predecible es peor que ninguna respuesta:
falla en silencio, pasa todas las pruebas y termina siendo descubierta por un atacante
antes que por nosotros.

## `core.random.deterministic` {#core-random-deterministic}

Generadores reproducibles (PCG, XorShift128+, SplitMix64) y distribuciones de
probabilidad (uniforme, normal, exponencial), además de utilidades de mezcla y
permutación. Escrito en Verum puro; un `RandomKey` hace que un
flujo sea funcional y paralelizable.

## Véase también {#see-also}

- [`core.subtle`](/es/docs/stdlib/subtle): comparación en tiempo constante y puesta a cero
- [`core.hash`](/es/docs/stdlib/hash): resúmenes, agrupados por garantía
