---
sidebar_position: 9
title: random — seguro frente a determinista
description: "Dos tipos de aleatoriedad bajo un mismo nombre, para que la elección se haga una sola vez y de forma deliberada en la línea mount."
status: partial
locale: "es"
canonicalId: "stdlib/random"
canonicalSha256: "5f83fa07291c77af"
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

`core.random.secure` extrae entropía del CSPRNG del sistema operativo mediante
las operaciones aleatorias VBC en tiempo de ejecución (`RandomU64`, expuesta
mediante `@intrinsic("random_u64")`, y `RandomFloat`). Tanto la interpretación
de Nivel 0 como el AOT de Nivel 1 reducen estas extracciones a través de una
única autoridad verificada de CSPRNG del sistema operativo:

- **Linux** → llamada directa al sistema `getrandom(2)` reintentando `EINTR` (sin libc).
- **macOS** → `getentropy(3)` a través de `libSystem`.
- **Windows** → `BCryptGenRandom` (Nivel 0) / `ProcessPrng` (Nivel 1 AOT).
- **Otros destinos** → terminación abrupta del proceso (sin respaldo sembrado por reloj ni PRNG en espacio de usuario).

Las extracciones en punto flotante obtienen un `Float` IEEE 754 uniforme en
`[0.0, 1.0)` a partir de los 53 bits superiores de una palabra criptográfica de
64 bits (`(bits >> 11) * 2^-53`), de modo que cada valor diádico representable
en `[0.0, 1.0)` es equiprobable y el redondeo nunca produce `1.0`. Las
extracciones `RandomFloat` escaladas por rango validan los límites numéricos
`Float`/`Int` (rechazando operandos no numéricos con un error de discordancia de
tipos) y preservan el tipado de registros flotantes tanto en el intérprete como
en la generación de código nativo.

El código de bajo nivel del entorno de ejecución y del asignador que necesita
una extracción falible sobre una porción de bytes (como la inicialización de las
claves de codificación de punteros del montón en `core.mem.init_encoding_keys`)
invoca `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.
En Linux realiza llamadas directas al sistema `getrandom(2)`; en Windows invoca
`BCryptGenRandom`; en macOS divide la lectura en bloques de 256 bytes mediante
`core.sys.darwin.libsystem.safe_getentropy(buf, len)`, que despacha a través de
`@intrinsic("sys_getentropy", buf, len)` tanto en Tier 0 como en Tier 1 AOT
(validando `0 <= len <= 256` y que `buf` no sea nulo cuando `len > 0`). En
Tier 1 AOT, `verum_sys_getentropy` utiliza entropía real del sistema operativo
según la terna objetivo — `getentropy` + `__error` en Darwin, bucle de llamada
directa en línea `SYS_GETRANDOM` reintentando `-EINTR` en Linux, `ProcessPrng`
en Windows y `-ENOSYS` en destinos no soportados — sin ningún stub de relleno
con ceros ni libc fuera de las ABI documentadas del sistema operativo.

Estos CSPRNGs del sistema operativo se reabastecen desde entropía de hardware
(RDRAND en x86, `arch_get_random_*` en ARM, aleatoriedad de PMU e interrupciones
físicas) y cumplen los requisitos de generación de bits aleatorios de `NIST SP 800-90B`.

### Cuándo necesitas bytes aleatorios {#when-you-need-random-bytes}

La mayor parte del tiempo no los necesitas; las APIs de alto nivel se encargan de ello:

- `X25519.generate_secret_key()` — utiliza el CSPRNG.
- `ml_kem_keygen(variant)` — utiliza el CSPRNG.
- `ml_dsa_sign(...)` — utiliza el CSPRNG para firma protegida (*hedged*).

Cuando necesites bytes aleatorios sin procesar directamente (por ejemplo, para
generar un nonce en un protocolo personalizado), usa las funciones auxiliares de
`core.random.secure`:

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // forma de tamaño fijo
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // rellenado in situ de tamaño dinámico

let salt: List<Byte> = secure_random_bytes(16); // forma cómoda con asignación
```

Las tres son funciones libres en `core.random.secure`. Usa
`List.from_elem(value, n)` para construir una lista de longitud `n`, y esa
longitud es la que `fill_secure` rellena (lee `buf.len()`, de modo que una lista
creada con `with_capacity` y longitud cero volvería vacía).

Usa `fill_secure_array<N>` para una clave o nonce de tamaño fijo e indica su
longitud declarada como `N`. Usa `fill_secure` para rellenar una lista existente,
o `secure_random_bytes(n)` para asignar una nueva `List<Byte>` de `n` bytes
aleatorios seguros. Un fallo en la obtención de entropía del SO termina el
proceso antes de que cualquiera de estas funciones pueda devolver al llamador.
Por lo tanto, los generadores de claves y nonces solo publican su resultado una
vez que todas las extracciones requeridas tienen éxito.

### Qué NO usar {#what-not-to-use}

**No** uses `core.random.deterministic` ni ningún otro PRNG de espacio de usuario para
fines criptográficos. Son deterministas, reproducibles y están
optimizados para velocidad: perfectos para simulación y pruebas, fatales para
criptografía.

Regla práctica: **si la salida va a usarse alguna vez como clave,
nonce, IV, sal o aleatoriedad de firma**, debe proceder de
`core.random.secure` (o de `core.sys.common.random_bytes` para extracciones
falibles de entropía del SO de bajo nivel).

### El fallo no es silencioso {#failure-is-not-silent}

Una solicitud de aleatoriedad segura o bien tiene éxito o bien detiene el proceso.
Deliberadamente no existe respaldo mediante PRNG ni ruta de «mejor esfuerzo»: quien llama
pide aleatoriedad segura porque de ella depende una clave, nonce, sal o token de
sesión, y una respuesta predecible es peor que ninguna respuesta:
falla en silencio, pasa todas las pruebas y termina siendo descubierta por un atacante
antes que por nosotros.

### Codificación en cable del bytecode y aritmética sin signo comprobada {#bytecode-wire-encoding-and-checked-unsigned-arithmetic}

- **Envolvente en cable con escape `0xFF`.** `RandomU64` y `RandomFloat` se
  codifican dentro de la envolvente de códigos de operación extendidos con
  escape `0xFF` y prefijo de longitud, y el decodificador rechaza los bytes de
  operando sobrantes dentro de una envolvente. Los códigos de operación RNG
  heredados sin escape siguen siendo decodificables solo para migración y se
  rechazan antes de la ejecución hasta que se vuelvan a codificar.
- **División y módulo sin signo comprobados.** Tanto en el intérprete VBC como
  en la reducción AOT nativa, la división y el módulo de enteros sin signo
  (`UDivI` y `UModI`) comprueban los tipos de los operandos en enteros en línea,
  enteros empaquetados (*boxed*) de 64 bits y enteros de 128 bits. Mezclar un
  entero sin signo estrecho de 64 bits con un operando de 128 bits extiende con
  ceros el patrón de bits de 64 bits (preservando el bit 63 en lugar de extender
  el signo), los operandos no enteros lanzan un error de discordancia de tipos y
  un divisor cero lanza limpiamente una división por cero.

## `core.random.deterministic` {#core-random-deterministic}

Generadores reproducibles (PCG, XorShift128+, SplitMix64) y distribuciones de
probabilidad (uniforme, normal, exponencial), además de utilidades de mezcla y
permutación. Escrito en Verum puro; un `RandomKey` hace que un
flujo sea funcional y paralelizable.

## Véase también {#see-also}

- [`core.subtle`](/es/docs/stdlib/subtle): comparación en tiempo constante y puesta a cero
- [`core.hash`](/es/docs/stdlib/hash): resúmenes, agrupados por garantía
