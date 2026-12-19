---
sidebar_position: 8
title: "subtle — operaciones en tiempo constante, puesta a cero"
description: "Operaciones definidas por lo que la máquina NO debe hacer: revelar tiempos de ejecución u omitir un borrado."
locale: "es"
canonicalId: "stdlib/subtle"
canonicalSha256: "1dd77c3bb41a1630"
slug: "/es/docs/stdlib/subtle"
---

# `core.subtle` — operaciones definidas por lo que NO debe ocurrir {#core-subtle-operations-defined-by-what-must-not-happen}

El código ordinario se especifica por el valor que calcula. Las operaciones
de este módulo se especifican por lo que **no** debe ocurrir mientras lo
calculan — razón por la cual una reescritura aparentemente obvia las destruye
de forma silenciosa.

* `constant_time` — comparación y selección cuyo tiempo de ejecución no
  depende de datos secretos. `==` sobre dos cadenas de bytes termina en la
  primera diferencia, por lo que su tiempo de ejecución revela la longitud
  del prefijo correcto: suficiente para falsificar una etiqueta MAC byte a
  byte.
* `zeroize` — borrados que sobreviven a la optimización. Un compilador puede
  eliminar una escritura en memoria que nunca vuelve a leerse, que es
  exactamente la forma que adopta el borrado de una clave antes de liberarla.

La generación de aleatoriedad se trasladó a
[`core.random`](/es/docs/stdlib/random), donde la elección entre un CSPRNG y
un generador reproducible se realiza de forma explícita.

Tres primitivas que todo programa criptográfico necesita, reunidas en un solo
módulo. Cada una es diminuta pero esencial: usar la alternativa incorrecta
(el operador `==` normal, una limpieza pensada para depuración o el RNG de
espacio de usuario) es la causa por la que los despliegues criptográficos
reales resultan comprometidos.

## ¿Por qué estas dos? {#why-these-two}

| Necesidad | Alternativa ingenua que falla | Qué usar |
|---|---|---|
| Comparar un segmento de bytes secreto con uno proporcionado por el usuario | `==` | [`constant_time_eq`](#constant-time-equality) |
| Limpiar bytes secretos de la memoria antes de su destrucción | `= 0` / `memset` | El intrínseco `verum.mem.zeroise` — véase [Puesta a cero](#zeroise-clearing-secrets-from-memory) |
| Generar bytes criptográficamente aleatorios | `rand.random`, `Math.random()` | El intrínseco `verum.rng.fill_secure` |

El hilo conductor: cada alternativa parece correcta y funciona en las
pruebas, pero filtra secretos en producción cuando se somete a ataques
prácticos.

---

## Igualdad en tiempo constante {#constant-time-equality}

### El problema {#the-problem}

Supongamos que verificas una etiqueta HMAC adjunta a una petición. La
comprobación ingenua:

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

En las CPU modernas, `==` sobre segmentos de bytes hace cortocircuito en la
primera discrepancia. El tiempo que tarda esta función es proporcional a la
longitud del prefijo coincidente:

- 0 bytes coincidentes → ~1 ns.
- 1 byte coincidente → ~2 ns.
- 2 bytes coincidentes → ~3 ns.
- ...

Un atacante que mida el tiempo de respuesta a lo largo de muchas sondas
aprende la etiqueta byte a byte, empezando por el primer byte y avanzando.
Un MAC de 32 bytes (256 bits de seguridad) cae en aproximadamente
32 × 256 = 8192 sondas contra un servidor remoto — algo viable de ejecutar.

Este ataque no es teórico. La [recuperación de la clave de firma de
Xbox 360](https://www.youtube.com/watch?v=9Jrht_UwA7o), el
[ataque Lucky-13 contra TLS](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack)
y los [ataques de temporización contra ECDSA en OpenSSL](https://eprint.iacr.org/2018/367)
emplean todos esta misma clase de canal lateral de temporización.

### La solución {#the-fix}

`constant_time_eq(a, b)` tarda la misma cantidad de tiempo sin importar en
qué posición se encuentre la primera diferencia. La implementación:

```verum
pub fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
    if a.len() != b.len() { return false; }
    let mut diff: UInt32 = 0;
    let mut i = 0;
    while i < a.len() {
        diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32));
        i = i + 1;
    }
    diff == 0
}
```

Propiedades clave:

1. **Sin cortocircuito.** El bucle itera `a.len()` veces pase lo que pase.
2. **Acumulación mediante XOR en `diff`.** `diff` vale `0` si y solo si
   todos los bytes coincidieron. Leer `diff == 0` al final es el único punto
   donde el resultado abandona el dominio de tiempo constante.
3. **La comprobación de longitud NO es secreta.** El atacante ya conoce la
   longitud de su sonda (la envió él mismo), por lo que retornar pronto ante
   una discrepancia de longitud no filtra nada que no supiera ya.

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// Devuelve true si y solo si ambos segmentos tienen la misma longitud Y cada byte
/// coincide. El tiempo de ejecución es O(n) con independencia del contenido de entrada.
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// Comparación de tres vías (-1 / 0 / +1 como strcmp) — en tiempo constante.
/// Usada por la comparación MPI en primitivas criptográficas de enteros grandes.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

El atributo `@verify(constant_time)` solicita al backend de generación de
código que **rechace** cualquier optimización que reintroduzca saltos o
accesos a memoria dependientes de datos. Las compilaciones de producción con
esta anotación hacen cumplir la restricción en tiempo de compilación.

### Cuándo usarla — siempre que compares secretos {#when-to-use-every-time-you-compare-secrets}

Usa siempre `constant_time_eq` (nunca `==`) al:

- Verificar una etiqueta de salida HMAC / Poly1305 / HKDF.
- Comparar una etiqueta AEAD con un valor calculado (el propio `decrypt` del
  AEAD ya hace esto internamente; si escribiste tu propia composición
  criptográfica, también debes hacerlo).
- Verificar los «componentes enteros» de una firma ECDSA / Ed25519 / ML-DSA
  frente a un patrón esperado.
- Verificar contraseñas (aunque el *hashing de contraseñas* como Argon2 es
  más adecuado que HMAC para contraseñas).
- Comprobar huellas digitales de certificados.
- Comparar cualquier secreto criptográfico (clave de sesión, token portador, …).

### Cuándo NO usarla {#when-not-to-use}

- Para **datos no secretos** — rutas de archivo, URL, nombres de cabecera,
  identificadores de protocolo. `==` es válido y más rápido.
- Para bloques opacos **validados por prefijo de longitud** donde la propia
  longitud es un secreto — en ese caso, rellena primero las entradas hasta un
  tamaño común y luego compara.

### Ejemplo rápido — firmar una cookie {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ NO `expected == *tag`
}
```

### Ejemplo — verificar una etiqueta AEAD (resuelto por la biblioteca) {#example-verifying-an-aead-tag-done-for-you}

Las API AEAD de alto nivel (`Aes128Gcm.decrypt`, `ChaCha20Poly1305.decrypt`)
ya utilizan `constant_time_eq` internamente. Solo necesitas llamarla si
estás trabajando por debajo de la capa AEAD.

### Algoritmo — por qué `diff == 0` es seguro {#algorithm-why-diff-0-is-safe}

La comprobación `diff == 0` al final produce un `Bool` a partir de un entero
de 32 bits. En la mayoría de las arquitecturas de CPU, `CMP` + `SETE`
compilan esto a una única instrucción sin ramificación. En arquitecturas
donde el compilador podría insertar un salto condicional, el atributo
`@verify(constant_time)` hace que la generación de código reduzca la
operación a manipulación de bits (`diff |= (diff >> 16); diff |= (diff >> 8); …`)
para mantenerse libre de saltos.

---

## Puesta a cero — limpiar secretos de la memoria {#zeroise-clearing-secrets-from-memory}

### El problema {#the-problem-1}

Cuando un valor portador de un secreto (una clave privada, una clave de
sesión, una contraseña) sale de ámbito, los bytes permanecen en memoria hasta
que otra cosa los sobrescribe. La memoria paginada puede llegar al disco a
través del intercambio (swap); los volcados de núcleo pueden capturarla; un
atacante post-mortem (análisis forense de un dispositivo incautado) puede
recuperarlos.

Un ingenuo `buf = [0; 32]` no sirve: un compilador optimizador astuto ve que
`buf` no vuelve a leerse nunca más y elimina el borrado por completo como
«eliminación de escritura muerta» (dead store elimination, DSE). Esto ha
afectado al código criptográfico en todos los lenguajes: OpenSSL tuvo que
introducir `OPENSSL_cleanse`, libsodium tiene `sodium_memzero` y Rust cuenta
con el crate `zeroize`.

### La solución {#the-fix-1}

Una función `zeroise` que:

1. Escribe ceros en la memoria.
2. Tiene un efecto secundario visible para el compilador que impide la DSE.
3. Idealmente emplea una llamada del sistema específica de la plataforma
   (`explicit_bzero`, `memset_s`, `SecureZeroMemory`) cuando está disponible.

### Patrón actual — el intrínseco {#today-s-pattern-the-intrinsic}

El intrínseco del compilador `verum.mem.zeroise` incorpora una indicación de
*no elidir* que sobrevive a la DSE y se reduce a `explicit_bzero` /
`memset_s` / `SecureZeroMemory` en plataformas que exponen una de estas
primitivas:

```verum
fn wipe(buf: &mut [Byte; 32]) {
    @intrinsic("verum.mem.zeroise", buf);
}
```

Un módulo envoltorio estable (`core.subtle.zeroize`) encabeza la lista corta
de adiciones a este módulo; cuando llegue, la llamada se simplificará a
`zeroise(buf)`. Hasta entonces, el intrínseco es la forma autorizada de
limpiar secretos.

### Buenas prácticas — defensa en profundidad {#best-practices-defence-in-depth}

- **Secretos efímeros.** Mantén las claves en ámbito durante el menor tiempo
  posible. Cárgalas desde el almacén de claves inmediatamente antes de su
  uso y ponlas a cero después.
- **Sin impresión de depuración.** Rechaza implementar formato `Debug` para
  tipos secretos. Un futuro atributo `@opaque_debug` hará cumplir esto de
  forma estática.
- **Almacenes de claves por hardware.** Para claves a largo plazo, el lugar
  ideal es no estar nunca en la memoria del proceso: un módulo de seguridad
  de hardware (HSM), un KMS de plataforma o un blob sellado por TPM
  descifrado únicamente al usarse.
- **Evita anomalías de destrucción ante pánico.** Un pánico durante la
  destrucción puede impedir que se ejecute la puesta a cero. Prefiere
  patrones con [`ScopeGuard`](https://docs.verum-lang.org/docs/stdlib/runtime)
  que pongan a cero al salir del ámbito en cualquier circunstancia.

---

## Relación con otros módulos {#relationship-to-other-modules}

- [`mac/hmac`](/es/docs/stdlib/mac) — la familia HMAC-SHA-2. Verifica siempre
  las etiquetas con `constant_time_eq`.
- [`aead`](/es/docs/stdlib/security/aead) — el descifrado AEAD ya usa
  `constant_time_eq` internamente.
- [`ecc/x25519`](/es/docs/stdlib/security/ecc) — depende de
  `verum.rng.fill_secure` para la generación de escalares.
- [`pq/ml_kem`](/es/docs/stdlib/security/pq) — ídem para la generación de
  claves.

---

## Organización de archivos {#file-layout}

| Archivo | Función |
|---|---|
| `core/subtle/constant_time.vr` | Comparación segura frente a temporización + comparación de 3 vías |
| `core/random/secure.vr` | Auxiliares aleatorios basados en el intrínseco `verum.rng.fill_secure` |

## Referencias {#references}

- [NIST SP 800-90A](https://csrc.nist.gov/publications/detail/sp/800-90a/rev-1/final) — Recomendaciones sobre generadores de bits aleatorios
- [RFC 4086](https://datatracker.ietf.org/doc/html/rfc4086) — Requisitos de aleatoriedad para la seguridad
- [Artículo de Bernstein sobre ataques de temporización](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — El ataque canónico de temporización de caché contra AES
- [Principios de diseño de `libsodium`](https://libsodium.gitbook.io/doc/)
- [Crate `subtle` de Rust](https://docs.rs/subtle/) — Primitivas similares en tiempo constante para el ecosistema Rust
