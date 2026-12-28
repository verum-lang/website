---
sidebar_position: 9
title: "Exportación de pruebas"
description: "Formatos de exportación admitidos, rechazo de destinos de prueba externos, rutas de salida, archivos complementarios de procedencia y requisitos de admisión para verum export."
locale: "es"
canonicalId: "verification/proof-export"
canonicalSha256: "681cae3cb141cef7"
slug: "/es/docs/verification/proof-export"
---

# Exportación de pruebas {#proof-export}

`verum export` (y su alias `verum export-proofs`) ofrece dos destinos de
exportación habilitados — **IR tipada versionada** (`typed-ir`) y **sintaxis de
estilo funcional OWL 2** (`owl2-fs`) — mientras **rechaza** los destinos de
prueba externos (`lean`, `coq`, `dedukti`, `agda` y `metamath`) fallando de
forma segura (*fail-closed*) antes de descubrir o crear ningún archivo de
salida.

:::warning{title="Los destinos de prueba externos se rechazan antes de cualquier E/S de archivos"}
El exportador del proyecto todavía no preserva el enunciado fuente tipado
exacto hasta los renderizadores de asistentes de pruebas externos. Imprimir
`axiom name : Prop`, `sorry`, `Admitted`, `postulate` o `$= ? $.` no
establecería el enunciado fuente, y una cita de origen o un archivo
complementario de procedencia no puede reparar una traducción faltante.
Solicitar `lean`, `coq`, `dedukti`, `agda` o `metamath` termina con el código
de salida `106` (`FeatureNotImplemented`) y deja intacta cualquier salida
existente seleccionada por el usuario.
:::

## Inicio rápido {#quick-start}

Verifique localmente un teorema aritmético limpio antes de exportar su IR de prueba tipada con `verum export --to typed-ir` (o su alias `verum export-proofs`):

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## Sinopsis del comando {#command-synopsis}

Tanto `verum export` como `verum export-proofs` se enrutan a través de la
misma implementación en `crates/verum_cli/src/commands/export.rs`:

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| Indicador / Argumento | Obligatorio | Comportamiento |
|---|---|---|
| `--to <FORMAT>` | Sí | Selecciona el formato de destino (véase la tabla de destinos más abajo). |
| `[FILE]` | Solo para `typed-ir` | Archivo fuente `.vr` único que comprobar en tipos y exportar. Sin uso para `owl2-fs`, que recorre el proyecto enraizado en `Verum.toml`. |
| `-o`, `--output <PATH>` | No | Ruta del archivo de destino. Toma por defecto `<source>.vtir` para `typed-ir` y `certificates/owl2-fs/export.ofn` para `owl2-fs`. Los directorios padre se crean automáticamente. |
| `--with-provenance` | No | Para `owl2-fs`, escribe un archivo complementario de atribución en `<output>.provenance.json`. Ignorado por `typed-ir`. No habilita los destinos de prueba externos rechazados ni conlleva autoridad de prueba. |

## Formatos de destino {#target-formats}

| Destino (`--to`) | Alias aceptados | Extensión | Estado | Ruta de salida predeterminada | Comportamiento de salida |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`, `vtir` | `.vtir` | Habilitado | `<source>.vtir` | `0` en exportación comprobada; distinto de cero si falla la comprobación de tipos o se omite `<FILE>` |
| `owl2-fs` | `owl2_fs`, `ofn` | `.ofn` | Habilitado | `certificates/owl2-fs/export.ofn` | `0` al exportar; distinto de cero si no se encuentra manifiesto o falla la E/S de archivos |
| `lean` | `lean4` | `.lean` | Rechazado | Ninguno escrito | `106` (`FeatureNotImplemented`) |
| `coq` | `v` | `.v` | Rechazado | Ninguno escrito | `106` (`FeatureNotImplemented`) |
| `dedukti` | `dk` | `.dk` | Rechazado | Ninguno escrito | `106` (`FeatureNotImplemented`) |
| `agda` | — | `.agda` | Rechazado | Ninguno escrito | `106` (`FeatureNotImplemented`) |
| `metamath` | `mm` | `.mm` | Rechazado | Ninguno escrito | `106` (`FeatureNotImplemented`) |

Cualquier nombre de formato no reconocido (por ejemplo `isabelle`) se rechaza
durante el análisis de argumentos con un diagnóstico de argumento inválido y
código de salida `1`.

## Exportación de IR tipada (`--to typed-ir`) {#exporting-typed-ir-to-typed-ir}

`typed-ir` emite una serialización JSON canónica, versionada y
autodescriptiva de un único módulo Verum comprobado
(`verum_compiler::typed_export`, esquema `verum-typed-ir` versión `2.0.0`)
después de la comprobación de tipos del *front-end* y antes del descenso a
bytecode o código nativo.

```bash
# Salida predeterminada: src/main.vtir
verum export --to typed-ir src/main.vr

# Ruta de salida explícita
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### Contrato y bytes canónicos {#contract-and-canonical-bytes}

1. **Comprobado antes de exportar.** El *front-end* ejecuta análisis sintáctico
   completo, registro e inferencia de tipos (`check_only`) antes de construir el
   artefacto. Un archivo con cualquier error de tipos es rechazado y no escribe
   ningún archivo `.vtir`.
2. **Frontera de esquema explícita.** Los tipos de cable se convierten
   explícitamente en lugar de serializarse directamente desde estructuras AST
   internas.
3. **Determinismo de bytes.** Los mapas usan claves ordenadas, las
   declaraciones se ordenan por nombre, los elementos anidados conservan el
   orden fuente y la salida es JSON formateado con salto de línea final. No
   entran en el archivo marcas temporales, rutas absolutas del sistema de
   archivos ni valores del entorno.
4. **Expresiones estructuradas con respaldo sin pérdida.** Los contratos
   (`requires`, `ensures`, `decreases`), atributos y cuerpos se emiten de
   forma estructurada cuando están cubiertos, recurriendo a un nodo explícito
   `Opaque { source }` renderizado por el impresor bonito canónico para las
   formas no cubiertas.
5. **Atributos literales.** Los atributos se conservan con sus nombres y
   argumentos renderizados desde la fuente para que los backends externos
   puedan indexar sobre ellos.

Envolvente representativa de nivel superior:

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## Exportación de ontologías OWL 2 (`--to owl2-fs`) {#exporting-owl-2-ontologies-to-owl2-fs}

`owl2-fs` recorre todos los archivos `.vr` bajo el directorio del manifiesto del
proyecto actual (omitiendo directorios ocultos, `target/` y `node_modules/`),
construye el `Owl2Graph` canónico compartido con `verum audit --owl2-classify`
y escribe un documento `.ofn` en sintaxis de estilo funcional W3C OWL 2
ordenado para obtener diferencias deterministas en CI.

```bash
# Salida predeterminada: certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# Ruta de salida personalizada más archivo complementario de procedencia (build/domain.ofn.provenance.json)
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

Consulta [Integración con OWL 2](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)
para el mapeo exacto de atributos a axiomas, las reglas de IRI base y el flujo
de trabajo de ida y vuelta con `verum import --from owl2-fs`.

### Archivo complementario de procedencia (`--with-provenance`) {#provenance-sidecar-with-provenance}

Cuando se pasa `--with-provenance` junto con `--to owl2-fs`, Verum escribe
`<output>.provenance.json` junto al archivo `.ofn`. Cada
entrada registra la atribución de declaraciones descubierta durante el
recorrido del proyecto:

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

El archivo auxiliar incluye los axiomas, teoremas, lemas y corolarios declarados en el nivel superior de los archivos fuente encontrados. Con `--with-provenance`, un error al recorrer o analizar los archivos, un marcador `@framework` mal formado en cualquiera de estas declaraciones o un intervalo ambiguo en el código fuente detienen la exportación antes de que se escriba cualquiera de los dos archivos de salida.

| Campo del archivo complementario | Significado |
|---|---|
| `schema_version` | Si alguna declaración tiene varias marcas `@framework`, todo el archivo usa la versión `2`. En los demás casos usa la `1`. |
| `target_format` | Cadena canónica del destino (`"owl2-fs"`). |
| `declaration_count` | Número de declaraciones `axiom`, `theorem`, `lemma` y `corollary` recopiladas. |
| `declarations[].name`, `kind`, `source_file` | Identificador declarado, palabra clave de clase y ruta relativa al manifiesto. |
| `declarations[].framework_name`, `framework_citation` | Los dos campos describen la única marca. Si no hay ninguna o hay varias, ambos valen `null`. |
| `declarations[].frameworks` | Solo en la versión `2`. Cada declaración incluye todos los pares `{name, citation}` en el orden del código fuente, con repeticiones y nombres desconocidos. Sin marcas, la lista es `[]`. |
| `declarations[].discharge_strategy` | Siempre `"statement_only"` — indica metadatos de atribución sin un término de prueba descendido. |
| `declarations[].obligation_hash`, `proof_term` | Campos reservados (`null`); la procedencia no certifica ni reproduce pruebas. |

## Rechazo de destinos de prueba externos {#refusal-of-foreign-proof-targets}

Invocar `verum export` o `verum export-proofs` con `lean`, `coq`, `dedukti`,
`agda` o `metamath` falla de inmediato antes de explorar archivos del proyecto
o modificar el sistema de archivos:

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

Repetir el comando nunca sobrescribe un artefacto existente ni lo reemplaza con
un andamiaje admitido. Cualquier andamiaje histórico almacenado en otro lugar
permanece como entrada de migración sin verificar, no como certificado de prueba.

## Artefactos diferenciados {#distinct-artifacts}

| Artefacto | Significado |
|---|---|
| Juicio `verum-native/1` | Enunciado nativo exacto y certificado reproducido por el verificador portátil |
| Juicio `verum-native-funext/1` | Reproducción nativa bajo extensionalidad funcional dependiente seleccionada explícitamente |
| Portador `verum-source-pi-id/1` | Fuente real más declaración seleccionada, elaboradas bajo un perfil lógico explícito |
| Portador `verum-source-finite/1` | Cuerpo y contratos reales de función finita, elaborados en un juicio nativo sobre todas las entradas |
| `.vproof` | Certificado cerrado mínimo aceptado por `verum check-proof` bajo su propio contrato de entrada |
| `SmtCertificate` | Envolvente no confiable del solucionador que transporta bytes de traza opacos y un hash de obligación; rechazado por `replay_smt_cert` con `UnsupportedSmtCertificate` |
| IR tipada (`.vtir`) | Representación canónica de programa comprobado (`verum-typed-ir` v`2.0.0`), no una prueba externa de teoremas |
| Salida OWL 2 (`.ofn`) | Representación de ontología emitida desde atributos `@owl2_*`, no una prueba de contratos fuente |
| Archivo complementario de procedencia (`.provenance.json`) | Metadatos de atribución de origen y `@framework(...)`, no un certificado de teorema |

## Renderizadores externos retenidos frente a rutas de admisión habilitadas {#retained-foreign-renderers-vs-enabled-admission-paths}

Los renderizadores externos internos retenidos en el código base son
componentes de implementación ejercitados por controles de regresión de
renderizado, no rutas habilitadas de admisión de pruebas de proyectos. Las
aplicaciones soportadas preservan cada argumento explícito, y los
renderizadores rechazan proposiciones intermedias, enlaces con ámbito o
instanciaciones genéricas que no pueden traducir fielmente en lugar de omitir
esos pasos para demostrar solo una conclusión final.

Las comprobaciones de formato por sí solas no establecen la aceptación por parte
del verificador de destino. Un control independiente dirigido sobre Lean
comprueba una aplicación renderizada real y rechaza la misma aplicación con un
argumento alterado, sin afirmar solidez general de traducción.

Para la comprobación de pruebas fuente y nativas, utiliza el
[perfil de sistemas de conocimiento](./knowledge-systems.md) o el
[perfil explícito de funciones fuente finitas](../tooling/native-proof-replay.md#finite-source-function-contracts).

## Condiciones para habilitar un destino de prueba {#conditions-for-enabling-a-proof-target}

Habilitar un destino de prueba externo como exportador de certificados de
proyecto exige todo lo siguiente:

1. **Preservación completa del enunciado.** Los ligadores, niveles de universo,
   tipos dependientes, premisas, definiciones y axiomas admitidos deben
   traducirse fielmente sin colapsar los enunciados a simples marcadores `Prop`.
2. **Términos de prueba habitados.** Un término de prueba debe habitar su
   enunciado traducido; un enunciado de proposición no es su propia prueba.
3. **Reproducción en el verificador de destino.** El verificador de destino debe
   reproducir el término emitido sin ninguna suposición no declarada ni hueco
   admitido.
4. **Procedencia y desenlaces conservados.** Las identidades de origen, las
   identidades de destino y los desenlaces del verificador deben registrarse
   junto con el certificado.

La preservación de pruebas es más débil que la conservatividad, la fidelidad o
la equivalencia de fundamentos. Cada propiedad metateórica más fuerte requiere su
propia prueba; una etiqueta de marco no puede establecer ninguna de ellas.

## Implementación y documentación relacionada {#implementation-and-related-documentation}

- Puerta de admisión de exportación del proyecto:
  [`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- Serializador de IR tipada:
  [`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- Elaborador de fuente independiente:
  [`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [Flujo de trabajo de verificación CLI](./cli-workflow.md): códigos de salida
  (`101`, `105`, `106`) y contratos de comandos.
- [Perfil de sistemas de conocimiento](./knowledge-systems.md): reproducción
  nativa y vinculada al código fuente reproducible.
- [Integración con OWL 2](./owl2.md): flujo de trabajo de exportación e
  importación en sintaxis de estilo funcional.
