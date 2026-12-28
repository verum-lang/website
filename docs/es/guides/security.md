---
sidebar_position: 6
title: Seguridad
description: "Cómo construir programas seguros en Verum, y qué aspectos vigilar."
locale: "es"
canonicalId: "guides/security"
canonicalSha256: "d41fbed87df95440"
slug: "/es/docs/guides/security"
---

# Seguridad {#security}

El sistema de tipos y el flujo de verificación de Verum eliminan clases enteras
de vulnerabilidades. Esta guía repasa las herramientas y los riesgos
residuales.

:::caution{title="Qué recomienda esta guía y qué ejecuta esta compilación"}

La tabla enumera los niveles de ejecución disponibles para cada primitiva.

| Recomendado aquí | Estado en esta compilación |
|---|---|
| Firmas ML-DSA, intercambio ML-KEM-768 | Implementaciones FIPS 203 / 204 / 205 en Verum puro en `core.security.pq` (verifica el nivel de ejecución objetivo por algoritmo). |
| Intercambio de claves X25519 | La derivación de clave pública y el cálculo de secreto compartido se ejecutan en el intérprete. La compilación nativa de estas llamadas públicas puede detenerse durante el descenso de arreglos fijos. |
| HKDF, HMAC, SHA-2 | Verum puro; verificado bajo el intérprete; la ejecución nativa en AOT tiene limitaciones en el descenso de arreglos fijos. |
| Cifrado por bloques AES-128 / AES-256 | Verificado contra los vectores FIPS-197 tanto en Nivel 0 como en Nivel 1 AOT. |
| ChaCha20, Poly1305, los AEAD | Verum puro; verificado bajo el intérprete; la ejecución nativa en AOT tiene limitaciones en el descenso de arreglos fijos. |

Por ello, la recomendación sobre AEAD se mantiene en el diseño y, hoy por hoy, solo se ejecuta bajo
`verum run`. Consulta [`security/overview`](/es/docs/stdlib/security/overview)
antes de planificar en torno a cualquier fila: recoge las mediciones por
primitiva y se actualiza conforme se cierran los defectos.

:::

## Qué previene Verum por construcción {#what-verum-prevents-by-construction}

| Clase | Mecanismo |
|---|---|
| Uso tras liberación (*use-after-free*) | Comprobaciones de generación de [CBGR](/es/docs/language/cbgr) |
| Doble liberación (*double-free*) | CBGR rastrea la generación actual |
| Desreferencia nula | Sin `null`; `Maybe<T>` obliga a manejar la ausencia |
| Desbordamiento de búfer | Indexación con comprobación de límites; tipos de refinamiento que demuestran estar en rango |
| Desbordamiento de enteros | APIs explícitas `checked_*` / `saturating_*` / `wrapping_*` |
| Lectura de memoria no inicializada | `MaybeUninit<T>` + comprobación de escape |
| Confusión de tipos | Tipos nominales; conversiones explícitas |
| Carreras de datos | `Send` / `Sync` exigen seguridad entre hilos en tiempo de compilación |
| Inyección de comandos de shell | `sh#"..."` escapa automáticamente los argumentos interpolados; `Command.new(...).arg(...)` evita el análisis de shell |
| Inyección SQL / HTML | APIs de consultas parametrizadas (`core.database`) y codificadores HTML explícitos (solo `json#` y `sh#` realizan comprobaciones en tiempo de análisis en la canalización predeterminada de la CLI) |
| Desajuste de deserialización | Implementaciones explícitas de `Deserialize` combinadas con tipos de refinamiento |
| Entrada de usuario sin validar | Los tipos de refinamiento fuerzan la validación en los límites |

## Qué sigue requiriendo disciplina {#what-still-requires-discipline}

- **Corrección criptográfica** — usa las primitivas criptográficas auditadas de la biblioteca estándar
  bajo [`core.security`](/es/docs/stdlib/security/overview):
  [`aead`](/es/docs/stdlib/security/aead) para cifrado autenticado,
  [`ecc`](/es/docs/stdlib/security/ecc) para X25519, [`pq`](/es/docs/stdlib/security/pq)
  para ML-KEM / ML-DSA, [`kdf`](/es/docs/stdlib/security/kdf) para HKDF.
  No implementes tus propias primitivas: elegir un modo erróneo o
  truncar etiquetas debilita catastróficamente la seguridad.
- **Código en tiempo constante** — el compilador no garantiza resistencia frente a
  canales laterales por defecto. Las primitivas criptográficas de la biblioteca estándar son
  de tiempo constante por construcción, y
  [`core.subtle.constant_time.constant_time_eq`](/es/docs/stdlib/subtle)
  es obligatoria para cualquier comparación de bytes secretos. No ramifiques según
  bytes secretos en tu propio código.
- **Confianza en la cadena de suministro** — consulta el [modelo de confianza](/es/docs/tooling/cog-packages#trust-model)
  para firmas de cogs y avisos de seguridad.
- **Agotamiento de recursos** — DoS mediante memoria, descriptores de archivo abiertos o colas de tareas.
  Usa canales acotados, semáforos y límites de `nursery`.
- **Errores de lógica de negocio** — la verificación demuestra *lo que escribiste*; si
  la especificación es errónea, la demostración no ayuda. Combina el código verificado con
  buenas pruebas.

## Lista de comprobación práctica {#practical-checklist}

### Entradas {#inputs}

- Todas las entradas externas analizadas mediante implementaciones tipadas de
  `Deserialize` con tipos de refinamiento o, para formas JSON arbitrarias,
  `Data` + validación explícita.
- Valida las expresiones regulares explícitamente mediante `core.text.regex`
  (la canalización predeterminada de la CLI no ejecuta la validación de `rx#`
  automáticamente).
- Usa consultas parametrizadas mediante `core.database` en lugar de interpolar
  texto no confiable en cadenas SQL.
- Ejecuta comandos de shell mediante `Command.new(...).arg(...)` o literales
  etiquetados `sh#"..."` (que escapan automáticamente los valores interpolados)
  — nunca concatenes cadenas.
- Escapa explícitamente el texto no confiable antes de renderizar HTML.

### Ejemplo de comprobaciones en tiempo constante y borrado de secretos {#constant-time-and-zeroize-example}

```verum
mount core.subtle.constant_time.constant_time_eq;
mount core.subtle.zeroize.secure_zero;

fn verify_mac(expected: &[Byte], candidate: &[Byte]) -> Bool {
    constant_time_eq(expected, candidate)
}

fn main() {
    let mut key_material: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    let probe: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    assert(verify_mac(&key_material[..], &probe[..]));
    secure_zero(&mut key_material[..]);
    assert_eq(key_material[0], 0_u8);
}
```

### Autenticación / autorización {#authentication-authorisation}

- Las operaciones sensibles requieren `using [Auth]` — sin autenticación global.
- Usa tipos con capacidades restringidas: `Database with [Read]` para vistas
  que no deben escribir.
- [`security.labels`](/es/docs/stdlib/security/labels) proporciona etiquetas de
  clasificación en tiempo de ejecución y comparaciones explícitas. Aplica el resultado de una
  comparación de etiquetas en tu política de aplicación; envolver un valor en
  `Labeled<T>` no restringe automáticamente por dónde puede fluir.

- Identidad de cargas de trabajo (K8s / multiclúster / multinube) —
  [`security.spiffe`](/es/docs/stdlib/security/spiffe) te ofrece
  mTLS basado en SPIFFE-ID con rotación automática.

### Secretos {#secrets}

- Mantén los secretos fuera de los registros (*logs*) y las respuestas públicas. Las etiquetas
  `Labeled<T>` en tiempo de ejecución no hacen que el registrador rechace datos sensibles.
- Para tipos que contienen material de claves, implementa `Drop` para poner a cero el
  búfer antes de liberarlo mediante [`core.subtle.zeroize`](/es/docs/stdlib/subtle)
  (`secure_zero` para porciones de bytes, `secure_zero_text` para `Text`).
- Obtén los secretos de un almacén dedicado, no de variables de entorno: HashiCorp
  Vault, AWS Secrets Manager o GCP Secret Manager mediante
  [`security.secrets`](/es/docs/stdlib/security/secrets).
- Variables de entorno antes que texto plano en disco; secretos de contenedor
  antes que variables de entorno cuando no haya un almacén disponible.

### Criptografía {#crypto}

- **Cifrado autenticado** — usa la capa AEAD:
  [AES-128/256-GCM o ChaCha20-Poly1305](/es/docs/stdlib/security/aead).
  Nunca AES puro ni ChaCha20 puro: carecen de autenticación.
- **Firmas** — [ML-DSA (poscuántico)](/es/docs/stdlib/security/pq)
  para firma poscuántica; [Ed25519 y ECDSA-P256](/es/docs/stdlib/security/ecc)
  en Verum puro para interoperabilidad clásica y heredada.
- **Intercambio de claves** — [X25519](/es/docs/stdlib/security/ecc) emparejado
  con [ML-KEM-768](/es/docs/stdlib/security/pq) para híbrido PQ es el valor predeterminado
  en TLS 1.3 / QUIC.
- **KDFs** — [HKDF-SHA-256 / -SHA-384 / -SHA-512](/es/docs/stdlib/security/kdf)
  para derivación de claves a partir de IKM de alta entropía. La
  [interfaz Argon2id](/es/docs/stdlib/security/auth-primitives#argon2id-support)
  valida perfiles, pero la función de derivación devuelve
  `PasswordHashError.UnsupportedBackend`.
- **MACs** — [HMAC-SHA-256](/es/docs/stdlib/mac) es la opción predeterminada adecuada
  para firma de cookies y MACs de tokens. Verifica siempre las etiquetas con
  `constant_time_eq`, nunca con `==`.
- **Nunca** hagas conversiones `unsafe` entre `[Byte; N]` y otros tipos
  sin poner a cero primero.

### Red {#network}

- **Solo TLS 1.3.** La pila TLS en Verum puro en
  [`core.net.tls13`](/es/docs/stdlib/net/tls/) es exclusivamente 1.3 por diseño;
  no existe ningún indicador `tls12_fallback`. Los clientes detectan los centinelas de degradación de
  RFC 8446 §4.1.3 (`"DOWNGRD\x01"` / `"DOWNGRD\x00"`) en
  `ServerHello.random` y abortan con `ProtocolVersion`.
- Carga explícitamente el almacén de confianza del sistema:
  `ClientOptions.with_system_trust()` (H3) o
  `QuicClientOptions.with_system_trust()` — ambos envuelven
  `TrustStore.system()` con un respaldo determinista a un almacén vacío
  en los backends de macOS / Windows que fallen.
- Fijación de certificados (*pinning*): construye un `TrustStore` a partir de tus cadenas
  DER fijadas mediante `TrustStore.from_der(&[...])` y configúralo en tu
  `ClientConfig` de negociación TLS 1.3 (ten en cuenta que `ClientOptions` y
  `QuicClientOptions` mantienen hoy privados sus campos `trust` y `verify_hostname`
  y exponen `with_system_trust()` como su constructor público de confianza).
- Verificación de nombre de host — activada por defecto dentro de `ClientOptions` /
  `QuicClientOptions` (`verify_hostname: true`) mediante coincidencia SAN de
  RFC 6125 §6.4. El respaldo por CN **no está soportado** (obsoleto).
- [QUIC](/es/docs/stdlib/net/quic/) limita la antiamplificación a
  3× los bytes recibidos (§21.1) antes de completar la validación de ruta; no requiere
  configuración — el límite se aplica directamente en `path.vr`.
- Limita la tasa de entrada: `Semaphore` para conexiones concurrentes y cubo con fugas
  (*leaky bucket*) para rendimiento por IP.

### Concurrencia {#concurrency}

- Usa `nursery` con `on_error: cancel_all` para acotar los árboles de tareas.
- Canales acotados (`bounded(N)`) para limitar la profundidad de la cola.
- Evita el estado compartido mutable; prefiere el paso de mensajes.
- `@verify(static)` detecta violaciones de `Send` / `Sync` en tiempo de compilación.

### FFI {#ffi}

- Todo bloque `extern "C"` lleva un contrato de frontera
  (`requires`, `ensures`, `memory_effects`, `thread_safe`,
  `errors_via`, `@ownership`).
- Punteros de entrada: valida que no sean nulos y comprueba la longitud dentro de límites.
- Punteros de salida: pon a cero antes de retornar si retornas por error.
- Cadenas que cruzan la frontera: `Text.from_utf8` — devuelve
  `Result<Text, Utf8Error>`, de modo que una entrada inválida es un valor que manejas.

### Verificación {#verification}

- Código crítico de seguridad: `@verify(thorough)`.
- Lemas críticos de seguridad: `@verify(certified)` con un término de prueba.
- `@verify(certified)` en CI para cualquier módulo que toque criptografía,
  autenticación o memoria sin procesar.

## Auditoría {#auditing}

```bash
verum audit                      # analiza dependencias frente a la BD de avisos
verum analyze --context          # superficie de contextos de capacidad por función
verum analyze --escape           # distribución de niveles de referencia
verum analyze --refinement       # cobertura de refinamiento / verificación
verum analyze --all              # todo en una sola pasada
verum smt-stats                  # estadísticas de enrutamiento del solucionador de la última compilación
```

## Notificación de vulnerabilidades {#reporting-vulnerabilities}

Problemas de seguridad en el propio Verum: escribe a `security@verum-lang.org`
con una prueba de concepto (PoC). El equipo sigue una política de divulgación coordinada de 90 días.

## Véase también {#see-also}

- **[biblioteca estándar de seguridad](/es/docs/stdlib/security)** — etiquetas, regiones.
- **[Herramientas → paquetes cog → confianza](/es/docs/tooling/cog-packages#trust-model)** — confianza en la cadena de suministro.
- **[Verificación → estrategia thorough](/es/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** — validación cruzada de solucionadores.
- **[FFI](/es/docs/language/ffi)** — contratos de frontera.
