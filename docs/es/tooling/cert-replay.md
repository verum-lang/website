---
sidebar_position: 20
title: Inspección de certificados SMT
description: "Documentación de Verum: Inspección de certificados SMT — formatos, canalización de reproducción estructural, backends, esquema JSON y fronteras de autoridad."
locale: "es"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/es/docs/tooling/cert-replay"
---

# `verum cert-replay` — Inspección de certificados SMT {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay` inspecciona envolventes de certificados SMT (`SmtCertificate`),
ejecuta el comprobador estructural intrínseco de Verum (`kernel_only`) y recopila
veredictos de reproducción por backend a lo largo de las ranuras de verificadores reconocidas.

El adaptador `kernel_only` comprueba la integridad del contenido (`body_hash` BLAKE3),
la pertenencia a la teoría SMT-LIB, la descomposición de pasos específica del formato y
la pertenencia del nombre de regla en el registro canónico de reglas. **No** verifica la
validez lógica de cada paso de inferencia desde sus premisas hasta su conclusión. Por
tanto, su resultado exitoso es `StructuralOnly`, nunca `Accepted`.

Un certificado puede contener una conclusión falsa junto con un hash BLAKE3 recién
calculado que coincida. Del mismo modo, reconocer un nombre de regla como `refl` no
establece que los dos términos en la conclusión de ese paso sean iguales. La integridad
y la cobertura de nombres de reglas son diagnósticos útiles para detectar salidas de
solucionadores corruptas o malformadas, pero ninguna elimina a un solucionador SMT de la
base de cómputo confiable.

Para términos de prueba nativos comprobados frente a enunciados exactos mediante los
comprobadores nativos confiables de Verum, utilice [reproducción nativa de pruebas](./native-proof-replay.md).

## Inicio rápido {#quick-start}

Modela el veredicto de envolvente `StructuralOnly` frente a `Rejected` devuelto por `verum cert-replay` antes de invocar backends externos de reproducción:

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## Referencia de subcomandos {#subcommand-reference}

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### Modos de entrada (`--cert` frente a banderas en línea) {#input-modes-cert-vs-inline-flags}

Tanto `replay` como `cross-check` aceptan un certificado de una de dos
formas mutuamente excluyentes:

- **Entrada desde archivo (`--cert <FILE>`)**: lee un `SmtCertificate` serializado
  en JSON desde disco y comprueba su `body_hash` almacenado frente al resumen BLAKE3
  de `body`. Recomendado para certificados persistidos y detección de manipulaciones.
- **Entrada en línea (`--format`, `--theory`, `--conclusion`, `--body`)**:
  construye un `SmtCertificate` en memoria y calcula `body_hash` automáticamente a
  partir de `--body`. Cada una de `--format`, `--theory`, `--conclusion` y `--body`
  debe suministrarse y no estar vacía.

Cuando se pasa `--cert`, las banderas en línea se ignoran.

### Opciones comunes {#common-options}

| Bandera | Valor por defecto | Significado |
| --- | --- | --- |
| `--backend <BACKEND>` | *(obligatoria en `replay`; opcional y repetible en `cross-check`)* | Ranura de backend a invocar. En `cross-check`, omitir `--backend` ejecuta todas las ranuras de backend externas junto con la línea base siempre activa `kernel_only`. |
| `--cert <FILE>` | — | Ruta a un archivo JSON `SmtCertificate` (por ejemplo `proof.cert.json`). |
| `--format <FMT>` | `""` | Etiqueta de formato de certificado en línea (obligatoria cuando se omite `--cert`). |
| `--theory <TH>` | `""` | Nombre de teoría SMT-LIB en línea (obligatoria cuando se omite `--cert`). |
| `--conclusion <C>` | `""` | Cadena de conclusión en forma de teorema en línea (obligatoria cuando se omite `--cert`). |
| `--body <BODY>` | `""` | Texto sin procesar del cuerpo del certificado en línea (obligatoria cuando se omite `--cert`). |
| `--require-consensus` | `false` | En `cross-check`, exige además que todo backend distinto de `ToolMissing` haya devuelto `Accepted`. |
| `--output <FMT>` | `plain` | Formato del informe: `plain`, `json` o `markdown`. |

## Esquema JSON del certificado (`proof.cert.json`) {#certificate-json-schema-proof-cert-json}

Los archivos pasados a `--cert` se deserializan directamente en
`verum_verification::cert_replay::SmtCertificate`:

| Campo | Tipo | Obligatorio | Descripción |
| --- | --- | --- | --- |
| `format` | string | sí | Identificador de formato canónico en `snake_case` (véase `verum cert-replay formats`). |
| `theory` | string | sí | Etiqueta de teoría SMT-LIB declarada (validada frente a la lista permitida de 20 entradas `KNOWN_THEORIES`). |
| `conclusion` | string | sí | Conclusión en forma de teorema afirmada por el certificado (no debe estar vacía). |
| `body` | string | sí | Carga útil de traza de prueba sin procesar específica del formato (no debe estar vacía). |
| `body_hash` | string | sí | Resumen hexadecimal BLAKE3 de 64 caracteres en minúsculas de `body`. Comprobado por `kernel_only` para detectar modificaciones posteriores a la emisión. |
| `source_solver` | string \| `null` | no | Cadena de procedencia libre opcional que identifica la compilación del verificador de origen. |

Ejemplo de `proof.cert.json` usando el formato `verum_canonical` independiente
del backend:

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## Formatos de certificado admitidos (`verum cert-replay formats`) {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats` enumera los **6** formatos de certificado reconocidos
por el descomponedor estructural: cuatro formatos de traza neutrales al backend o
entre solucionadores más dos formatos de prueba nativos para los backends SMT
primario y secundario.

| Formato / alias | Sintaxis de traza analizada por `decompose_cert` | Sintaxis de comentarios |
| --- | --- | --- |
| `verum_canonical` (alias: `canonical`, `verum`) | Orientado a líneas: `step <id> <rule> [<premise>...] : <conclusion>` | `;` hasta el final de línea |
| `alethe` | Formas entre paréntesis: `(assume <id> <expr>)`, `(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`, `(anchor ...)` | `;` hasta el final de línea |
| `lfsc_pattern` (alias: `lfsc`) | Expresiones S anidadas cuyos átomos cabeza de lista se resuelven en el registro canónico de reglas | `;` hasta el final de línea |
| `open_smt` (alias: `opensmt`, `opensmt2`) | Orientado a líneas: `<id> := <rule> [<premise>...] : <conclusion>` | `;` hasta el final de línea |
| `mathsat` (alias: `mathsat5`) | Orientado a líneas: `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` hasta el final de línea |
| Formato de prueba nativo del solucionador primario | Árbol de expresiones S anidadas `(rule_name <subproof>* <conclusion>)` recorrido en profundidad | `;` hasta el final de línea |

Ejecute `verum cert-replay formats --output json` para inspeccionar los 6 identificadores
exactos de formato registrados en su compilación de la cadena de herramientas:

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

Listar un formato significa que el descomponedor estructural puede analizar la
sintaxis de sus pasos y comprobar sus nombres de reglas; **no** implica
reproducción de inferencia semántica.

## Backends de reproducción reconocidos (`verum cert-replay backends`) {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends` enumera las **6** ranuras de backend reconocidas:

- **`kernel_only`** (alias: `kernel`, `is_intrinsic: true`): línea base de
  inspección estructural integrada en Verum. Siempre se ejecuta primero tanto en
  `replay` como en `cross-check`. Devuelve `StructuralOnly` o `Rejected` (nunca `Accepted`).
- **Ranuras de adaptadores externos** (`is_intrinsic: false`): `verit`, `open_smt`
  (alias: `opensmt`, `opensmt2`), `mathsat` (alias: `mathsat5`), más las ranuras
  de los solucionadores SMT primario y secundario impresas por
  `verum cert-replay backends`.

:::warning{title="Los adaptadores externos de reproducción de inferencias no están implementados"}
Seleccionar cualquier backend externo produce `ReplayVerdict::Error` con el mensaje
`certificate inference replay adapter for <backend> is not implemented`.
Instalar el ejecutable de un solucionador en `PATH` **no** implementa el adaptador.
Los dobles de prueba (`MockReplayEngine`) existen únicamente en pruebas unitarias de
crates y no pueden seleccionarse mediante la CLI.
:::

Ejemplo de estructura de `verum cert-replay backends --output json`:

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## Etapas de inspección estructural y diagnósticos `Rejected` {#structural-inspection-stages-and-rejected-diagnostics}

Cada ejecución de `replay` y `cross-check` ejecuta primero `KernelOnlyReplayEngine`
a través de seis comprobaciones secuenciales. Si alguna comprobación falla, devuelve
`ReplayVerdict::Rejected` con un `reason` específico de la etapa:

| Etapa | Comprobación realizada | `reason` de rechazo |
| --- | --- | --- |
| 1. Presencia del cuerpo | `body` no está vacío | `empty body` |
| 2. Presencia de la conclusión | `conclusion` no está vacía | `empty conclusion` |
| 3. Lista permitida de teorías | `theory` está en `KNOWN_THEORIES` (20 lógicas SMT-LIB: `QF_BV`, `QF_LIA`, `QF_LRA`, `QF_NIA`, `QF_NRA`, `QF_UF`, `QF_UFLIA`, `QF_UFLRA`, `QF_UFNIA`, `QF_UFNRA`, `LIA`, `LRA`, `NIA`, `NRA`, `UF`, `UFLIA`, `UFLRA`, `UFNIA`, `UFNRA`, `ALL`) | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. Integridad BLAKE3 | El resumen hexadecimal BLAKE3 recalculado de `body` coincide con `body_hash` | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. Descomposición de pasos | `decompose_cert` analiza `body` para `format` en uno o más registros `InferenceStep` | `cert body malformed (line N): <detail>` o `cert body decomposed to zero steps` |
| 6. Registro de nombres de reglas | El `rule` de cada paso se asigna a una entrada en `KERNEL_RULE_REGISTRY` (proposicional/resolución, De Morgan/ITE/XOR, igualdad, modus ponens/suposiciones, cuantificadores/ligadores, aritmética lineal/no lineal, arreglos, reescrituras, definiciones y marcadores de cierre) | `rules not in canonical kernel-rule registry: <sorted list>` |

Cuando pasan las seis comprobaciones, `kernel_only` emite `StructuralOnly` con
`detail`:

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## Ejemplos prácticos {#worked-examples}

### Inspección estructural en línea (texto plano) {#inline-structural-inspection-plain-text}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

El comando imprime el informe completo y sale con código distinto de cero porque la
inspección estructural por sí sola no establece autoridad de prueba.

### Informe JSON (`--output json`) {#json-report-output-json}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Informe Markdown (`--output markdown`) {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### Certificado rechazado (regla no registrada) {#rejected-certificate-unregistered-rule}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### Informe de comprobación cruzada (`verum cert-replay cross-check`) {#cross-check-report-verum-cert-replay-cross-check}

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## Autoridad de resultados y estado de salida {#result-authority-and-exit-status}

| Resultado | Significado | ¿Establece autoridad de prueba? |
| --- | --- | --- |
| `StructuralOnly` | Se inspeccionaron integridad, teoría, sintaxis y nombres de reglas; no se comprobó la validez lógica de la inferencia. | No |
| `Accepted` | El adaptador seleccionado recomprobó los pasos de prueba y aceptó el certificado (requiere un adaptador de reproducción de inferencias implementado con una frontera de confianza explícita). | Depende del adaptador |
| `Rejected` | La inspección o reproducción rechazó el artefacto; inspeccione `reason` para conocer la etapa que falló. | No |
| `ToolMissing` | El ejecutable de reproducción externo solicitado no estaba disponible en `PATH`. | No |
| `Error` | El adaptador de reproducción no está implementado o falló con un error interno o de transporte. | No |

### Contrato de códigos de salida {#exit-code-contract}

- `verum cert-replay formats` y `verum cert-replay backends` salen con `0` cuando
  `--output` es válido.
- `verum cert-replay replay` y `verum cert-replay cross-check` siempre imprimen
  su informe (`plain`, `json` o `markdown`) antes de devolver el estado. Ambos
  salen con **código distinto de cero** siempre que falte autoridad de prueba — incluido
  cuando `kernel_only` devuelve `StructuralOnly`, cuando un backend externo devuelve
  `Error` o `ToolMissing`, o cuando `cross-check` se ejecuta sin
  `--require-consensus`. Eliminar `--require-consensus` nunca convierte la
  inspección estructural ni los adaptadores ausentes en un código de salida exitoso.

La certificación nativa de teoremas requiere un enunciado bien formado, un término de
prueba comprobado frente a él, suposiciones explícitas y una elaboración fiel desde el
código fuente. La certificación entre formatos requiere además una traducción que
preserve el enunciado y su comprobación por el sistema de destino. Ni el nombre de archivo
de un certificado ni el éxito de una inspección estructural satisfacen estas obligaciones.

## Contrato de validación {#validation-contract}

| Regla | Error |
| --- | --- |
| `--output` no es `plain` / `json` / `markdown` | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| `--format` desconocido | Error de argumento inválido listando los nombres de formato y alias reconocidos |
| `--backend` desconocido | Error de argumento inválido listando los nombres de backend reconocidos |
| `--theory`, `--conclusion` o `--body` en línea vacío | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| Archivo `--cert` ilegible o JSON inválido | Fallo de E/S o `cert file <path> must be valid SmtCertificate JSON: ...` |

## Véase también {#see-also}

- **[Reproducción nativa de pruebas](./native-proof-replay.md)** — juicios nativos
  comprobados por el núcleo (`verum-native/1`) y portadores de pruebas desde fuente.
- **[Verificación → exportación de pruebas](../verification/proof-export.md)** —
  tabla de distinción de artefactos y fronteras actuales de exportación.
- **[Verificación → núcleo confiable](../verification/trusted-kernel.md)** —
  el comprobador nativo portable `proof_checker` y la base de cómputo confiable.
- **[Referencia CLI](./cli.md#smt-certificate-replay)** — resumen de CLI
  de nivel superior.
