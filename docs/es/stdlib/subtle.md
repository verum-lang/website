---
sidebar_position: 8
title: "subtle — operaciones en tiempo constante y puesta a cero"
description: Operaciones definidas por lo que la máquina NO debe hacer — revelar tiempos de ejecución u omitir un borrado.
status: partial
locale: "es"
canonicalId: "stdlib/subtle"
canonicalSha256: "4b1e552f5ebb6f60"
slug: "/es/docs/stdlib/subtle"
---

# `core.subtle` — operaciones definidas por lo que NO debe ocurrir {#core-subtle-operations-defined-by-what-must-not-happen}

El código ordinario se especifica por el valor que calcula. Las operaciones
aquí se especifican por lo que **no** debe ocurrir mientras se calcula —
razón por la cual una reescritura aparentemente obvia las destruye
silenciosamente.

* `constant_time` — comparación y selección cuyo tiempo de ejecución no
  depende de datos secretos. `==` sobre dos cadenas de bytes termina en la
  primera diferencia, de modo que su tiempo de ejecución revela la longitud del
  prefijo correcto: suficiente para falsificar una etiqueta MAC byte a byte.
* `zeroize` — borrados que sobreviven a la optimización. Un compilador puede
  eliminar una escritura en memoria que nunca vuelve a leerse, lo cual tiene
  exactamente la forma de borrar una clave antes de liberarla.

La aleatoriedad vive en [`core.random`](/es/docs/stdlib/random), donde la
elección entre un CSPRNG (`core.random.secure`) y un generador reproducible
(`core.random.deterministic`) se toma explícitamente en la línea `mount`.

Aquí viven dos pequeñas primitivas que todo programa criptográfico necesita:
usar la alternativa ingenua (`==` normal o una limpieza simple que la
eliminación de escrituras muertas suprime) supera las pruebas ordinarias
mientras filtra secretos en producción.

## ¿Por qué estas dos? {#why-these-two}

| Necesidad | Alternativa ingenua que falla | Qué usar |
|---|---|---|
| Comparar un slice de bytes secreto con uno proporcionado por el usuario | `==` | [`constant_time_eq`](#constant-time-equality) |
| Limpiar bytes secretos o `Text` de la memoria antes de descartarlos | `= 0` / `memset` simple | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

El patrón común: cada alternativa parece correcta y funciona en las pruebas,
pero filtra secretos en producción al someterse a ataques prácticos.

---

## Igualdad en tiempo constante {#constant-time-equality}

### El problema {#the-problem}

Suponga que está verificando una etiqueta HMAC adjunta a una solicitud. La
comprobación ingenua:

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

En las CPU modernas, `==` sobre slices de bytes hace cortocircuito en la
primera discrepancia. El tiempo que tarda esta función es proporcional a la
longitud del prefijo coincidente:

- 0 bytes coincidentes → ~1 ns.
- 1 byte coincidente → ~2 ns.
- 2 bytes coincidentes → ~3 ns.
- ...

Un atacante que mide el tiempo de respuesta a lo largo de muchas sondas
aprende la etiqueta byte a byte, empezando por el primer byte y avanzando.
Un MAC de 32 bytes (256 bits de seguridad) cae en aproximadamente 32 × 256 =
8192 sondas contra un servidor remoto — factible de ejecutar.

Este ataque no es teórico. La [recuperación de la clave de firma de
Xbox 360](https://www.youtube.com/watch?v=9Jrht_UwA7o), el [ataque TLS
Lucky-13](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack) y los
[ataques de temporización contra ECDSA en OpenSSL](https://eprint.iacr.org/2018/367)
emplean todos esta misma clase de canal lateral de temporización.

### La solución {#the-fix}

`constant_time_eq(a, b)` tarda la misma cantidad de tiempo sin importar dónde
se encuentre la primera discrepancia. La implementación:

```verum
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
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
2. **Acumulación mediante XOR en `diff`.** `diff` es `0` si y solo si cada
   byte coincidió. Leer `diff == 0` al final es el único punto donde el
   resultado sale del dominio de tiempo constante.
3. **La comprobación de longitud NO es secreta.** El atacante ya conoce la
   longitud de su sonda (él mismo la envió), de modo que retornar
   anticipadamente ante una discrepancia de longitud no filtra nada que no
   tuviera ya.

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// Devuelve true si y solo si ambos slices tienen igual longitud Y cada byte
/// coincide. El tiempo de ejecución es O(n) sin importar el contenido de entrada.
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// Comparación de tres vías (-1 / 0 / +1 como strcmp) — en tiempo constante.
/// Usada por la comparación MPI en primitivas criptográficas de enteros grandes.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

El atributo `@verify(constant_time)` es una solicitud al backend de
generación de código para **rechazar** cualquier optimización que
reintroduzca ramificaciones o accesos a memoria dependientes de datos. Las
compilaciones de producción con esta anotación hacen cumplir la restricción
en tiempo de compilación.

### Cuándo usar — siempre que compare secretos {#when-to-use-every-time-you-compare-secrets}

Use siempre `constant_time_eq` (nunca `==`) cuando:

- Verifique una etiqueta de salida HMAC / Poly1305 / HKDF.
- Compare una etiqueta AEAD con un valor calculado (el propio `decrypt` del
  AEAD ya hace esto internamente; si escribió su propia criptografía combinada,
  también debe hacerlo).
- Verifique los «componentes enteros» de una firma ECDSA / Ed25519 / ML-DSA
  contra un patrón esperado.
- Verifique contraseñas (aunque el *hash de contraseñas* como Argon2 es más
  apropiado que HMAC para contraseñas).
- Compruebe huellas digitales de certificados.
- Compare cualquier secreto criptográfico (clave de sesión, token portador, …).

### Cuándo NO usar {#when-not-to-use}

- Para **datos no secretos** — rutas de archivo, URL, nombres de encabezado,
  identificadores de protocolo. `==` es correcto y más rápido.
- Para blobs opacos **validados por prefijo de longitud** donde la longitud
  es en sí misma un secreto — en ese caso primero rellene las entradas hasta
  un tamaño común y luego compare.

### Ejemplo rápido — firmar una cookie {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ NO `expected == *tag`
}
```

### Ejemplo — verificar una etiqueta AEAD (hecho automáticamente) {#example-verifying-an-aead-tag-done-for-you}

Las API AEAD de alto nivel (`Aes128Gcm.decrypt`, `ChaCha20Poly1305.decrypt`)
ya utilizan `constant_time_eq` internamente. Solo necesita llamarla si
trabaja por debajo de la capa AEAD.

### Algoritmo — por qué `diff == 0` es seguro {#algorithm-why-diff-0-is-safe}

La comprobación `diff == 0` al final produce un `Bool` a partir de un entero
de 32 bits. En la mayoría de las arquitecturas de CPU, `CMP` + `SETE`
compilan esto a una sola instrucción sin ramificación. En arquitecturas donde
el compilador podría insertar un salto condicional, el atributo
`@verify(constant_time)` hace que la generación de código descienda a
manipulación de bits (`diff |= (diff >> 16); diff |= (diff >> 8); …`) para
mantenerse libre de ramificaciones.

---

## Puesta a cero — limpiar secretos de la memoria {#zeroise-clearing-secrets-from-memory}

### El problema {#the-problem-1}

Cuando un valor que porta un secreto (una clave privada, una clave de sesión,
una contraseña) sale de ámbito, los bytes permanecen en memoria hasta que
algo más los sobrescribe. La memoria paginada puede llegar al disco mediante
swap; los volcados de memoria (*core dumps*) pueden capturarla; un atacante
post mortem (análisis forense de un dispositivo incautado) puede recuperarlos.

Un ingenuo `buf = [0; 32]` no ayuda: un compilador optimizador astuto ve que
`buf` nunca vuelve a leerse y elimina por completo la limpieza como
«eliminación de escrituras muertas» (*dead store elimination*, DSE). Esto ha
afectado al código criptográfico en todos los lenguajes: OpenSSL tuvo que
introducir `OPENSSL_cleanse`, libsodium tiene `sodium_memzero` y Rust tiene
el crate `zeroize`.

### La solución {#the-fix-1}

Una función de puesta a cero que:

1. Escriba ceros en la memoria.
2. Tenga un efecto secundario visible para el compilador que impida la DSE.
3. Idealmente utilice una llamada al sistema específica de la plataforma
   (`explicit_bzero`, `memset_s`, `SecureZeroMemory`) cuando esté disponible.

### API — `core.subtle.zeroize` {#api-core-subtle-zeroize}

`core.subtle.zeroize` se enruta a través del intrínseco del compilador
`secure_zero`, que desciende a un `memset` volátil de LLVM
(`llvm.memset.p0.i64(..., i1 true)`). Debido a que la escritura es volátil,
los pases de optimización —incluidas la eliminación de escrituras muertas y
`MemCpyOpt`— la preservan desde `-O0` hasta `-O3` y con LTO.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Pone a cero un slice de bytes mediante memset volátil. Los slices vacíos no hacen nada.
public fn secure_zero(slice: &mut [Byte]);

/// Reemplaza cada byte en `text` con NUL preservando su longitud en bytes.
/// El almacenamiento propio se limpia con escrituras volátiles; el almacenamiento
/// respaldado por literales o compartido se reemplaza por un nuevo búfer lleno de ceros.
public fn secure_zero_text(text: &mut Text);

/// Pone a cero `n` bytes en `ptr` mediante memset volátil.
/// Seguridad: `ptr` debe ser no nulo y apuntar a una región escribible de
/// acceso exclusivo de al menos `n` bytes.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Ejemplo rápido — limpiar un búfer de clave temporal {#quick-example-wiping-a-temporary-key-buffer}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

Invariantes y riesgos clave:

- **No libera el almacenamiento.** `secure_zero` sobrescribe bytes en su sitio
  y no desasigna el contenedor. Descarte o desasigne el valor después de
  limpiarlo.
- **Cubre únicamente el búfer proporcionado.** Las copias creadas antes de
  llamar a `secure_zero` o `secure_zero_text` conservan sus bytes originales.
- **Sobrescritura en tiempo constante.** Cada byte del slice se escribe sin
  ramificaciones dependientes de datos.

### Buenas prácticas — defensa en profundidad {#best-practices-defence-in-depth}

- **Secretos de vida corta.** Mantenga las claves en ámbito el menor tiempo
  posible. Cárguelas desde el almacén de claves inmediatamente antes de
  usarlas y póngalas a cero después.
- **Sin impresión de depuración.** Evite implementar formato `Debug` para
  tipos secretos. Un futuro atributo `@opaque_debug` hará cumplir esto
  estáticamente.
- **Almacenes de claves en hardware.** Para claves a largo plazo, el lugar
  ideal es no estar nunca en la memoria del proceso: un módulo de seguridad de
  hardware (HSM), un KMS de plataforma o un blob sellado por TPM descifrado
  solo al usarlo.
- **Evite peculiaridades de Drop tras pánico.** Un pánico durante el descarte
  puede impedir que se ejecute la puesta a cero. Prefiera patrones de
  [`ScopeGuard`](/es/docs/stdlib/runtime) que pongan a cero al salir del
  ámbito en cualquier circunstancia.

---

## Relación con otros módulos {#relationship-to-other-modules}

- [`mac/hmac`](/es/docs/stdlib/mac) — la familia HMAC-SHA-2.
  Verifique siempre las etiquetas con `constant_time_eq`.
- [`aead`](/es/docs/stdlib/security/aead) — el descifrado AEAD ya utiliza
  `constant_time_eq` internamente.
- [`random`](/es/docs/stdlib/random) — generadores aleatorios
  criptográficamente seguros y deterministas (`core.random.secure` /
  `core.random.deterministic`).

---

## Estructura de archivos {#file-layout}

| Archivo | Rol |
|---|---|
| `core/subtle/mod.vr` | Módulo paraguas que reexporta `constant_time` y `zeroize` |
| `core/subtle/constant_time.vr` | Igualdad segura frente a temporización (`constant_time_eq`) y comparación de tres vías (`constant_time_compare`) |
| `core/subtle/zeroize.vr` | Borrado volátil de memoria (`secure_zero`, `secure_zero_text`, `secure_zero_bytes`) |

## Referencias {#references}

- [Artículo de Bernstein sobre ataques de temporización](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — el ataque canónico de temporización de caché contra AES
- [Principios de diseño de `libsodium`](https://libsodium.gitbook.io/doc/)
- [Crate `subtle` de Rust](https://docs.rs/subtle/) — primitivas similares de tiempo constante para el ecosistema Rust
