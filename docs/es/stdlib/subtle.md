---
sidebar_position: 8
title: "subtle — operaciones en tiempo constante y puesta a cero"
description: Operaciones definidas por lo que la máquina NO debe hacer — revelar tiempos de ejecución u omitir un borrado.
status: partial
status_detail: "core-tests/subtle/constant_time es stable bajo el intérprete, y core-tests/subtle/zeroize y core-tests/security/util/constant_time cuentan con cobertura parcial en el intérprete (con preservación de memset volátil fijada a nivel de generación de código); core-tests/security/util/zeroize sigue sin verificarse y la paridad AOT nativa se rastrea por separado."
locale: "es"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/es/docs/stdlib/subtle"
---

# `core.subtle` — operaciones definidas por lo que NO debe ocurrir {#core-subtle-operations-defined-by-what-must-not-happen}

**Anillo 1.5 (`byte-primitive`) — Comparación consciente de canales laterales y borrado volátil de memoria**

El código ordinario se especifica por el valor que calcula. Las primitivas en
`core.subtle` se especifican por lo que **no** debe ocurrir mientras se calcula
— razón por la cual las reescrituras ingenuas pasan las pruebas unitarias mientras
filtran secretos en producción.

- `core.subtle.constant_time` — igualdad de slices de bytes, igualdad de
  `Text` UTF-8 y comparación de tres vías de slices de bytes estructuradas
  con enmascaramiento de bits sin ramificaciones en lugar del operador `==`
  con cortocircuito.
- `core.subtle.zeroize` — borrados volátiles de memoria (`secure_zero`,
  `secure_zero_text`, `secure_zero_bytes`) que sobreviven a la eliminación de
  escrituras muertas (*dead-store elimination*) en todos los niveles de optimización.

La aleatoriedad reside en [`core.random`](/es/docs/stdlib/random), donde la
elección entre un CSPRNG (`core.random.secure`) y un generador reproducible
(`core.random.deterministic`) es explícita en la línea `mount`.

## Cómo elegir una primitiva resistente a canales laterales {#choosing-a-subtle-primitive}

| Necesidad | Alternativa ingenua que falla | Use en su lugar |
|---|---|---|
| Comparar una etiqueta secreta o clave frente a bytes no confiables | `==` (sale en el primer byte distinto) | [`constant_time_eq`](#constant-time-equality) |
| Comparar cadenas UTF-8 secretas (resúmenes hex, tokens portadores, MACs base64) | `==` en `Text` (hace cortocircuito en el primer byte distinto) | [`constant_time_eq_text`](#constant-time-equality) |
| Comparar enteros grandes o arreglos de bytes secretos de longitud fija | Bucle lexicográfico `<` / `==` | [`constant_time_compare`](#constant-time-equality) |
| Borrar slices o búferes de bytes secretos antes de destruirlos | Asignación simple o `memset` no volátil (eliminado por DSE) | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| Borrar búferes `Text` UTF-8 secretos antes de destruirlos | Reasignar o dejar que `Text` se destruya sin borrado | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| Verificar una etiqueta de autenticación con clave HMAC o Poly1305 | Calcular la etiqueta y comprobarla con `==` | [`core.mac`](/es/docs/stdlib/mac) (`verify_hmac_*` / `poly1305_verify` delegan en `constant_time_eq`) |

## Inicio rápido {#quick-start}

```verum
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};
mount core.subtle.zeroize.secure_zero;

fn main() {
    let expected: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    let candidate: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    assert(constant_time_eq(&expected[..], &candidate[..]));
    assert(constant_time_eq_text(&"tok_abc", &"tok_abc"));
    assert(!constant_time_eq_text(&"tok_abc", &"tok_xyz"));

    let mut key: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    secure_zero(&mut key[..]);
    assert_eq(key[0], 0_u8);
    assert_eq(key[3], 0_u8);
}
```

---

## Igualdad en tiempo constante {#constant-time-equality}

### Por qué falla el `==` ordinario {#why-ordinary-fails}

Comparar dos slices de bytes con `==` hace cortocircuito en la primera
discrepancia. El tiempo de ejecución escala con la longitud del prefijo coincidente,
lo que permite a un atacante que envía sondas repetidas recuperar una etiqueta MAC
o un token secreto byte a byte.

### Implementación sin ramificaciones a nivel de código fuente {#source-level-branchless-implementation}

`core.subtle.constant_time` evita ramificaciones dependientes de secretos y
búsquedas en memoria indexadas por secretos a nivel de código fuente Verum:

- `constant_time_eq(a, b)` comprueba primero las longitudes públicas, luego itera
  sobre cada byte acumulando `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))`
  y comprueba `diff == 0` una vez tras el bucle.
- `constant_time_eq_text(a, b)` delega directamente en
  `constant_time_eq(a.as_bytes(), b.as_bytes())` sobre los slices de bytes UTF-8
  subyacentes para que las comparaciones de cadenas secretas compartan el
  mismo acumulador sin ramificaciones.
- `constant_time_compare(a, b)` itera sobre cada byte de slices de igual longitud
  y usa la máscara de cero sin ramificaciones
  `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`
  para fijar la primera diferencia de byte no nula sin ramificar dentro del bucle;
  únicamente el valor de retorno público final (`-1`, `0` o `1`) se clasifica al final.

### Superficie de API {#api-surface}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_eq_text,
    constant_time_compare,
};

@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

@verify(constant_time)
public fn constant_time_eq_text(a: &Text, b: &Text) -> Bool;

@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

| Función | Retorno | Comportamiento con longitudes desiguales |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | Devuelve `false` de inmediato; la longitud se trata como pública |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | Devuelve `false` de inmediato; la longitud en bytes UTF-8 se trata como pública |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | Compara las longitudes de inmediato (`-1` si `a.len() < b.len()`, `1` en caso contrario) |

:::warning{title="Frontera actual de generación de código para @verify(constant_time)"}
Las tres funciones llevan `@verify(constant_time)` en el código fuente para documentar
la intención y emplean algoritmos de máscaras de bits en Verum puro que evitan
ramificaciones dependientes de secretos a nivel de fuente. **La verificación automática
del compilador/generación de código del descenso en máquina en tiempo constante aún no se
hace cumplir**: las pasadas de optimización de LLVM no están actualmente restringidas ni
auditadas automáticamente por `@verify(constant_time)` para demostrar que ninguna instrucción
de destino introduce una ramificación dependiente de secretos. Donde las garantías de
temporización a nivel de hardware sean críticas, inspeccione el ensamblador de destino
generado para su plataforma y nivel de optimización.
:::

### Cuándo usarlo {#when-to-use}

Use siempre `constant_time_eq` (para slices de bytes) o `constant_time_eq_text`
(para valores `Text` UTF-8) en lugar de `==` al comparar:

- Etiquetas de autenticación HMAC, Poly1305 o BLAKE3 con clave (bytes sin
  procesar, hex o base64).
- Hashes de contraseñas, tokens portadores, claves de API e identificadores de sesión.
- Huellas de certificados y componentes de bytes de firmas.

El descifrado AEAD de alto nivel (`Aes128Gcm.decrypt`, `Aes256Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) ya invoca `constant_time_eq` internamente. Si las
propias longitudes son secretas, rellene ambas entradas hasta una longitud fija
común antes de comparar.

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};

fn verify_tag(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)
}

fn verify_bearer_token(expected: &Text, provided: &Text) -> Bool {
    constant_time_eq_text(expected, provided)
}
```

---

## Puesta a cero (`zeroize`) — limpiar secretos de la memoria {#zeroise-clearing-secrets-from-memory}

### Por qué falla la puesta a cero simple {#why-plain-zeroing-fails}

Escribir ceros en un búfer justo antes de que salga de ámbito es una escritura
muerta (*dead store*): las pasadas de optimización (`DeadStoreElimination`, `MemCpyOpt`)
pueden suprimir por completo las escrituras no volátiles, dejando claves o texto
plano en la memoria del proceso, el intercambio (*swap*) o los volcados de fallo.

### Superficie de API — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize` pasa por el intrínseco VBC `secure_zero`, que desciende a
un `memset` volátil de LLVM (`llvm.memset.p0.i64(..., i1 true)`). Como la escritura
es volátil, las pasadas de optimización desde `-O0` hasta `-O3` y LTO preservan
la sobrescritura.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Pone a cero un slice de bytes mediante memset volátil. Los slices vacíos no hacen nada.
public fn secure_zero(slice: &mut [Byte]);

/// Sustituye cada byte en `text` por NUL manteniendo la longitud en bytes.
/// El almacenamiento propio se borra con escrituras volátiles; el almacenamiento respaldado
/// por literales o compartido se reemplaza por un nuevo búfer relleno de ceros.
public fn secure_zero_text(text: &mut Text);

/// Pone a cero `n` bytes en `ptr` mediante memset volátil.
/// Seguridad: `ptr` debe ser no nulo y apuntar a una región escribible de acceso exclusivo
/// de al menos `n` bytes.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Ejemplo rápido — borrar material de claves efímero {#quick-example-wiping-ephemeral-key-material}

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

### Invariantes y errores comunes {#invariants-and-pitfalls}

- **No libera el almacenamiento.** `secure_zero` sobrescribe bytes en su sitio
  sin liberar el contenedor. Destruya o libere después de borrar.
- **Cubre únicamente el búfer proporcionado.** Cualquier copia clonada previamente
  conserva sus bytes originales; evite clonaciones accidentales de búferes secretos.
- **Requiere acceso exclusivo.** El borrado de slices exige acceso mutable exclusivo;
  `secure_zero_bytes` requiere que el invocador mantenga la validez y exclusividad
  durante `n` bytes.
- **Secretos de vida corta y limpieza en caso de error.** Cargue material de claves
  solo durante el ámbito mínimo necesario y borre tanto en rutas de error como en
  retornos normales. Evite imprimir búferes secretos en registros o diagnósticos.

## Estructura de archivos {#file-layout}

| Archivo | Rol |
|---|---|
| `core/subtle/mod.vr` | Módulo paraguas que exporta `constant_time` y `zeroize` |
| `core/subtle/constant_time.vr` | `constant_time_eq`, `constant_time_eq_text` y `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text` y `secure_zero_bytes` |

## Véase también {#see-also}

- [`core.mac`](/es/docs/stdlib/mac) — generación de etiquetas HMAC y Poly1305 (empareje la verificación con `constant_time_eq`)
- [`core.security.aead`](/es/docs/stdlib/security/aead) — cifrado autenticado que utiliza `constant_time_eq` internamente
- [`core.security.spiffe`](/es/docs/stdlib/security/spiffe) — credenciales de identidad de carga de trabajo borradas con `secure_zero`
- [`core.random`](/es/docs/stdlib/random) — CSPRNG `core.random.secure` y `core.random.deterministic`
