---
sidebar_position: 10
title: "Lógica de separación"
description: "Propiedad exacta del montículo, aserciones de separación admitidas y la frontera entre la implicación lógica SMT y la verificación de programas."
slug: "/es/docs/verification/separation-logic"
locale: "es"
canonicalId: "verification/separation-logic"
canonicalSha256: "6c5e2ee53c477d45"
---

# Lógica de separación {#separation-logic}

La lógica de separación describe lo que un programa posee en memoria. Una aserción
de apuntador (`points-to`) posee una celda; la conjunción separadora combina aserciones sobre
celdas disjuntas. Esto hace posible el razonamiento local: una operación puede preservar
una región no relacionada sin describir cada celda de esa región.

El codificador de separación SMT de Verum comprueba implicaciones lógicas entre aserciones de montículo.
No verifica por sí mismo la ejecución del cuerpo de una función ni produce una
prueba comprobada por el núcleo. Esta distinción importa al elegir la evidencia
necesaria para una afirmación de seguridad de memoria.

## Inicio rápido {#quick-start}

Mute campos disjuntos de forma exclusiva a través de una única referencia `&mut` (`swap_slots`)
sin conflictos de aliasing:

```verum
type SlotPair is { left: Int, right: Int };

fn swap_slots(p: &mut SlotPair) {
    let tmp = p.left;
    p.left = p.right;
    p.right = tmp;
}

fn main() {
    let mut pair = SlotPair { left: 10, right: 20 };
    swap_slots(&mut pair);
    assert_eq(pair.left, 20);
    assert_eq(pair.right, 10);
    print(f"separation ok: ({pair.left}, {pair.right})");
}
```

## Relación con la biblioteca estándar y las capas de verificación de Verum {#relationship-to-stdlib}

| Capa | Ubicación | Qué proporciona |
|---|---|---|
| Modelo algebraico de lógica de separación | [`core.logic.separation`](/es/docs/stdlib/logic) | Tipos de datos puros de Verum (`HeapAssertion`, conjunción separadora, modelo de regla de marco) para herramientas y pruebas de usuario |
| Codificador de implicación lógica SMT (esta página) | `verum_smt::separation_logic::SepLogicEncoder` | Comprobaciones automatizadas del solucionador (`Valid` / `Invalid` / `Unknown`) sobre aserciones `PartialHeap` |
| Tripletas de montículo a nivel de programa | `verum_verification::separation_logic::verify_triple` | Comprobación de un único comando explícito de montículo sobre la misma álgebra espacial |
| Aceptación fiable de pruebas | `verum_kernel` | Recomprobación independiente por el núcleo requerida para afirmaciones de prueba certificadas |

## Aserciones de montículo {#heap-assertions}

El backend de implicación lógica es `verum_smt::separation_logic::SepLogicEncoder`.
Sus operaciones espaciales utilizan el álgebra compartida `verum_smt::partial_heap::PartialHeap`.
Representa un montículo parcial mediante un arreglo de valores y un mapa booleano de asignación,
ambos indexados por direcciones de 64 bits. Los valores son palabras de 64 bits. Solo las
celdas asignadas pertenecen al montículo.

La notación siguiente describe lógica, no sintaxis ejecutable de Verum.

| Aserción | Significado |
|-----------|---------|
| `emp` | El dominio poseído está vacío. |
| `x ↦ v` | El dominio poseído contiene exactamente `x`, cuyo valor es `v`. |
| `P ∗ Q` | Todo el dominio poseído se divide en dos partes disjuntas que satisfacen `P` y `Q`. |
| `P ∧ Q`, `P ∨ Q` | Conjunción o disyunción ordinaria sobre el mismo montículo. |
| `pure(b)` | Una proposición booleana independiente de la propiedad del montículo. No requiere un montículo vacío. |
| `∃x. P`, `∀x. P` | Cuantificación sobre valores de palabra, con enlace léxico y ocultamiento (shadowing). |
| `P −∗ Q` | Toda extensión disjunta que satisface `P` hace que el montículo combinado satisfaga `Q`. |
| Predicado nombrado | Una relación opaca de su nombre, todos los argumentos y el montículo poseído. No puede inspeccionar valores no poseídos. |

Por ejemplo, `x ↦ a ∗ y ↦ b` requiere direcciones distintas y posee exactamente
dos celdas. No implica `x ↦ a`: esa conclusión descartaría la
segunda celda poseída. En cambio, `P ∗ emp` y `emp ∗ P` tienen el mismo
significado que `P`. Los testigos de partición son locales a cada aserción,
incluidas las aserciones en la conclusión.

Las variables libres repetidas conservan su identidad a lo largo de una obligación.
Las variables ligadas ocultan una variable externa únicamente dentro del cuerpo de su cuantificador.
Los predicados nombrados no tienen definición implícita: asumir un predicado no
establece un nombre distinto, argumentos distintos ni una forma particular.

## Expresiones escalares y disposiciones no admitidas {#scalar-expressions-and-unsupported-layouts}

El codificador acepta lógica booleana, igualdad de palabras y comparaciones con signo,
así como suma, resta, multiplicación y negación de palabras. La aritmética es
módulo el tamaño de palabra de 64 bits. Los literales enteros deben caber en el rango
con signo de 64 bits y carecer de sufijo o ser explícitamente `i64`. Otros anchos, sufijos sin signo,
sufijos de unidad, llamadas arbitrarias y formas de expresión no admitidas producen un
error de codificación. Una variable no puede ser a la vez booleana y palabra en la misma
obligación. Estas son las semánticas del codificador, no una garantía de traducción
para tipos fuente arbitrarios o aritmética comprobada.

El caso base de segmento de lista vacío requiere extremos iguales y un montículo
vacío. Los segmentos de lista no vacíos, árboles, bloques y segmentos de arreglo carecen de una
definición exacta de disposición/dominio en este codificador y son rechazados. Aumentar un
presupuesto de despliegue no aporta esa definición faltante. Alcanzar un límite de
trabajo nunca reemplaza una aserción sin terminar por `true`.

## Resultados y evidencia {#results-and-evidence}

`verify_entailment` pregunta si el antecedente y la conclusión negada
pueden cumplirse simultáneamente:

| Resultado | Interpretación |
|--------|----------------|
| `Valid` | El solucionador encontró insatisfacible la condición de contraejemplo codificada. |
| `Invalid` | El solucionador encontró un contraejemplo para la implicación codificada. |
| `Unknown` | El solucionador no pudo decidir, incluyendo tiempo agotado o soporte incompleto de la teoría. |
| Error de codificación | La aserción utiliza semánticas que el codificador no puede representar. |

La API explícita de interpretación de AST en `verum_smt::separation_recognizer`
mapea los errores de codificación a `Unknown`. No resuelve declaraciones fuente. Un resultado del solucionador es evidencia sobre las aserciones
codificadas. La certificación del núcleo requiere además una prueba de la misma
proposición que el núcleo comprueba.

## Comandos explícitos de montículo {#explicit-heap-commands}

La API de compatibilidad en Rust `verum_verification::separation_logic::verify_triple`
y su variante de diagnóstico respaldada por solucionador comprueban un único comando
explícito de montículo con la misma álgebra espacial. Este front-end utiliza direcciones y valores
enteros matemáticos. No los convierte silenciosamente en palabras de máquina con desbordamiento
ni establece correspondencia con el cuerpo de una función Verum arbitraria.

Una escritura actualiza el valor direccionado y preserva las demás celdas. Una lectura
asigna el valor seleccionado a su destino tras evaluar la dirección;
una liberación elimina esa celda del dominio poseído. Cada operación debe demostrar
propiedad, incluso cuando la poscondición es `true`. La asignación requiere una
dirección disponible, preserva las celdas ocupadas y comprueba la poscondición para
toda elección fresca. El agotamiento no puede hacer que la obligación pase vacuamente.

Los términos escalares admitidos son literales y variables enteros, suma,
resta, multiplicación, negación, valor absoluto y condicionales sobre
comparaciones enteras admitidas. Los cuantificadores espaciales ligan enteros léxicamente.
Los campos necesitan una disposición declarada; los valores de montículo estructurados y booleanos necesitan una
representación explícita. La API rechaza estas interpretaciones faltantes y
fórmulas puras no admitidas. La incertidumbre del solucionador sigue siendo un error. Los auxiliares antiguos de
generación simbólica de fórmulas no están cubiertos por esta ruta de verificación de comandos.

## Integración con el código fuente y razonamiento local {#source-integration-and-local-reasoning}

Los teoremas fuente y la traducción SMT genérica mantienen las llamadas a funciones en su
forma declarada. Nombres como `emp` y `points_to` no confieren ninguna autoridad lógica
especial. El verificador de teoremas comprueba la proposición real y su cuerpo de
prueba; hacer coincidir precondiciones y poscondiciones no puede sustituir esa
proposición ni eludir una táctica que falla.

El compilador devuelve un `ProofSummary` que contiene el objetivo elaborado,
las hipótesis iniciales y el tipo de evidencia: suposición, descarga por táctica o
admisión explícita. Estos metadatos no son un certificado del núcleo. La elaboración
ligada a declaraciones de predicados espaciales y una cadena de pruebas específica de separación
de origen a núcleo aún no están implementadas. Utilice la API explícita de aserciones SMT únicamente
con su interpretación documentada.

Los portadores `HeapPredicate` y `HoareTriple` en `core/logic/separation.vr`
y `verum_kernel::separation_logic` describen aserciones y tripletas. Su
existencia no demuestra elaboración sin pérdidas de cargas útiles de texto, verificación
de cuerpos ni reproducción de pruebas. El texto opaco no es un modelo ejecutable de montículo.

La regla del marco preserva una región de montículo no relacionada cuando una operación no puede
modificarla. Aplicar esa regla a programas reales requiere huellas de propiedad
completas y los accesos reales a memoria de la operación. Los auxiliares de
huella existentes aún no establecen esto para disposiciones arbitrarias o predicados
nombrados. No deben asumirse el enmarcado automático general ni las pruebas de regiones de arreglos
a partir del soporte básico de implicación lógica aquí descrito.

Para contratos ordinarios de programas, comience por [Contratos](./contracts.md).
Para la evidencia de pruebas y su frontera de confianza, consulte [Núcleo confiable](./trusted-kernel.md).
