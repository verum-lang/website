---
sidebar_position: 9
title: "Shape — portador agregado"
description: "El registro Shape: el agregado de cada primitiva arquitectónica que declara un cog. Lectura y escritura de shapes mediante @arch_module."
slug: "/es/docs/architecture-types/primitives/shape"
locale: "es"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "cff9692f130384a9"
---

# Shape — portador agregado {#shape-aggregate-carrier}

Un **Shape** en ATS-V es el portador agregado: el registro que contiene *cada*
primitiva arquitectónica que declara un cog, empaquetada como un único valor
tipado. `Shape` es lo que lee el verificador de tipos arquitectónicos, lo que
consumen las puertas de auditoría y aquello sobre lo que razona el álgebra de
composición del proyecto.

Si solo lee un análisis en profundidad de ATS-V, este es el indicado para
completar el panorama: conecta todas las primitivas entre sí.

## 1. El registro Shape {#1-the-shape-record}

El portador de la biblioteca estándar es `core.architecture.types.ModuleShape`.
El compilador utiliza `verum_kernel::arch::Shape`. Ambos conservan la presencia
de los campos de capacidad por separado de las listas almacenadas. Sus campos
incluyen:

| Campo | Tipo | Qué transporta |
|-------|------|----------------|
| `exposes` | `List<Capability>` | Capacidades ofrecidas a otros componentes |
| `requires` | `List<Capability>` | Capacidades requeridas restringidas frente a la inferencia de uso del cuerpo |
| `capability_fields` | `CapabilityFieldPresence` | Si se redactaron `requires` y `exposes`, incluyendo listas vacías |
| `preserves` | `List<BoundaryInvariant>` | Los invariantes de `Boundary` que el cog respeta |
| `consumes` | `List<Text>` | Recursos en tiempo de ejecución renovables o de un solo uso |
| `at_tier` | `Tier` | Ubicación de ejecución |
| `foundation` | `Foundation` | Perfil metateórico |
| `stratum` | `MsfsStratum` | Estrato de módulos MSFS |
| `cve_closure` | `CveClosure` | Resumen de la terna C / V / E |
| `lifecycle` | `Lifecycle` | Estado en los 7 símbolos CVE |
| `composes_with` | `List<Text>` | Lista blanca de composición |
| `strict` | `Bool` | Si se aplican antipatrones de modo estricto |

La octava primitiva de ATS-V —*Boundary*— no es un campo único de `Shape`; se
*sintetiza* a partir de `preserves` + las signaturas de funciones públicas del
cog + la codificación de transporte global del proyecto + la `physical_layer`
tomada por defecto del destino de despliegue.

## 2. La terna CveClosure {#2-the-cveclosure-triple}

`Shape.cve_closure` resume la postura del cog en el eje CVE como un registro:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Tres campos, cada uno de tipo `Maybe`:

- **`constructive`** — `Some(description)` si el cog incluye un constructor, con
  una descripción en texto libre; `None` si el cog es únicamente descriptivo.
- **`verifiable_strategy`** — `Some(strategy)` si el contenido del cog admite
  una estrategia de verificación de la
  [escalera de verificación](../../verification/gradual-verification.md);
  `None` en caso contrario.
- **`executable`** — `Some(extraction_command)` si el contenido del cog es
  extraíble; `None` si el cog existe solo en papel.

`CveClosure` es *redundante* respecto a `Lifecycle` (que ya codifica el estado
C/V/E), pero proporciona información más granular para los informes de
auditoría. Ambos deben ser coherentes; una discrepancia dispara
[`AP-015 DeclarationBodyDrift`](../anti-patterns/articulation.md#ap-015).

## 3. El indicador strict {#3-the-strict-flag}

`Shape.strict: Bool` controla cuán estricto es el verificador de tipos
arquitectónicos. Valor por defecto: `false`.

En modo `strict: true`:

- `Lifecycle` es obligatorio. Se rechaza cualquier cog sin `lifecycle: ...`.
- `Lifecycle.Interpretation` está prohibido
  ([`AP-017`](../anti-patterns/articulation.md#ap-017)).
- Todas las advertencias se promueven a errores.
- Las sugerencias de inferencia de capacidades se elevan a declaraciones
  obligatorias.

`strict: true` es la configuración recomendada para los cogs de producción.
Las bases de código maduras activan el modo estricto en cada cog anotado; la
disciplina es incremental: active el modo estricto cog por cog conforme
maduren.

## 4. El atributo `@arch_module(...)` — superficie completa {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
    ],
    requires:      [
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Clock),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes per call"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Some("explicit_settlement_constructor"),
        verifiable_strategy: Some(VerifyStrategy.Certified),
        executable:          Some("verum extract --target=rust"),
    },
    strict:        true,
)
module payment.settlement;
```

Cada campo es opcional. Los valores por defecto son sensatos:

| Campo | Valor por defecto |
|-------|-------------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` (en modo no estricto) |
| `at_tier` | `Tier.Aot` |
| `exposes` | Restricción omitida; la lista almacenada está vacía |
| `requires` | Restricción omitida; la lista almacenada está vacía |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | (valor por defecto permisivo: importaciones permitidas) |
| `cve_closure` | todo en `None` |
| `strict` | `false` |

El analizador sintáctico conserva si cada campo de capacidad estuvo presente.
Un `requires: []` explícito restringe las capacidades requeridas al conjunto
vacío; omitir el campo no formula tal afirmación. `exposes` posee su propio
indicador de presencia. El portador `ModuleShape` de Verum conserva ambos
indicadores en `capability_fields`; una lista inferida no se convierte en
intención redactada por el autor.

Un cog con un `Shape` enteramente por defecto no aporta información
arquitectónica más allá de su existencia. El compilador no lo rechaza, pero la
crónica de auditoría lo marca como `unannotated` y `verum audit --arch-coverage`
lo notifica como una brecha de cobertura.

## 5. Cómo se verifica el Shape {#5-how-the-shape-is-checked}

El verificador de tipos arquitectónicos comprueba el `Shape` frente al cuerpo
del cog en cinco fases:

1. **Validación de campos.** El tipo de cada campo se verifica de manera
   independiente. Se rechazan valores inválidos (`Foundation.UnknownProfile(...)`
   sin una cita).
2. **Cuerpo frente a Shape.** Las capacidades inferidas del cuerpo se comparan
   con una restricción `requires` declarada explícitamente. Una capacidad fuera
   de esa restricción dispara `AP-001`. Un requisito omitido permanece sin
   restricción. `exposes` describe una superficie ofrecida y no puede ampliar
   los permisos del cuerpo. Las llamadas sin resolver siguen siendo visibles; un
   resultado parcial no puede establecer que las capacidades declaradas sin uso
   sean innecesarias.
3. **Grafo entre cogs.** Se recorren las aristas de `composes_with` en todo el
   proyecto. Los ciclos disparan `AP-003`. El orden de `Lifecycle` dispara
   `AP-009` / `AP-026`. La compatibilidad de `Foundation` dispara `AP-005`.
4. **Coherencia del cierre CVE.** Se verifican de forma cruzada `Lifecycle` y
   `CveClosure`. Las incoherencias disparan `AP-015`.
5. **Comprobaciones de rigor.** Si `strict: true`, se aplican las reglas de la
   §3.

Cada fase emite sus propios diagnósticos con códigos RFC estables.

## 6. Lectura de los Shapes de un proyecto {#6-reading-a-project-s-shapes}

`verum audit --arch-corpus` recorre cada cog anotado y emite un inventario
estructurado:

```text
$ verum audit --arch-corpus

corpus: 267 annotated cogs

  by lifecycle:
    Theorem        : 89
    Definition     : 121
    Conditional    : 31
    Postulate      : 17
    Plan           : 4
    Hypothesis     : 4
    Interpretation : 0
    Retracted      : 1
    Obsolete       : 0

  by tier:
    Aot    : 213
    Interp : 38
    Gpu    : 12
    Check  : 4

  by foundation:
    ZfcTwoInacc       : 256
    Hott              : 8
    Cubical           : 1
    CustomFoundation  : 2

  by stratum:
    LFnd     : 256
    LCls     : 8
    LClsTop  : 1

  strict mode: 121 cogs (45%)
  composes_with cycles: 0

  audit duration: 1.4s
```

El inventario es apto para archivo. El `arch-corpus.json` de una revisión forma
parte de la crónica de auditoría.

## 7. Acceso programático {#7-programmatic-access}

El tipo `verum_kernel::arch::Shape` expone los siguientes accesores empleados
por la canalización de auditoría:

- `Shape::lifecycle.cve_glyph()` — glifo CVE canónico como `&str`.
- `Shape::lifecycle.tag()` — etiqueta `Lifecycle` de un único token.
- `Shape::lifecycle.rank()` — rango entero.
- `Shape::lifecycle.is_mature_corpus_forbidden()` — verdadero si y solo si el
  `Lifecycle` está prohibido en corpus maduros (`Interpretation`).

Las herramientas que consumen informes de auditoría —IDE, bots de revisión de
código— deben utilizar estos accesores en lugar de volver a derivar los
valores.

## 8. Borrado del Shape {#8-shape-erasure}

`Shape` existe *únicamente en tiempo de compilación*. Una vez completada la
fase ATS-V, el compilador borra el `Shape` y no emite metadatos en tiempo de
ejecución. La información arquitectónica *no* está presente en los binarios de
producción.

Dos excepciones:

1. **`@embed_shape(...)`** — atributo opcional que incrusta la forma
   serializada del `Shape` como una constante en el binario para introspección
   en tiempo de ejecución (poco frecuente; se usa en servicios
   autodescriptivos).
2. **Transferencias de capacidades** — las capacidades que fluyen a través de
   fronteras de red se serializan como parte del formato de transporte; la
   comprobación en tiempo de ejecución en el lado receptor hace cumplir el
   invariante de la capacidad. Esto *no* es el `Shape` en sí, sino un valor
   `Capability`.

El comportamiento por defecto es el borrado completo. Los binarios de
producción no son más grandes, ni más lentos, ni consumen más memoria de lo
que harían sin anotaciones ATS-V.

## 9. Referencias cruzadas {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — las siete primitivas tipadas que `Shape` agrega.
- [Vista general de CVE](../cve/overview.md) — el marco subyacente a la terna
  `CveClosure`.
- [Vista general de antipatrones](../anti-patterns/overview.md) — los 32
  patrones que consumen Shapes.
- [Protocolo de auditoría](../audit-protocol.md) — el ejecutor de puertas.
- [Tres ejes ortogonales](../orthogonality.md) — capacidad frente a propiedad
  frente a contexto.
