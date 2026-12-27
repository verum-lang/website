---
title: "Auditoría de honestidad de pruebas"
sidebar_position: 18
description: "Clasifica axiomas, teoremas, lemas y corolarios de nivel superior según la forma del cuerpo de prueba con verum audit --proof-honesty."
locale: "es"
canonicalId: "verification/proof-honesty"
canonicalSha256: "5e9eb66379b7ba0e"
slug: "/es/docs/verification/proof-honesty"
---

# Auditoría de honestidad de pruebas {#proof-honesty-audit}

`verum audit --proof-honesty` clasifica axiomas, teoremas, lemas y corolarios de nivel superior
según la forma del cuerpo de su prueba. Ayuda a localizar cuerpos faltantes, envoltorios superficiales y
dependencias concentradas. No comprueba los tipos de los términos de prueba reportados
ni demuestra que un enunciado formal exprese fielmente un teorema fuente.

Un cuerpo largo puede demostrar la proposición equivocada. Un término de una sola línea puede demostrar la
correcta. Utilice los conteos de pasos para organizar la revisión. La reproducción de certificados es una
comprobación separada.

## Auditorías complementarias {#companion-audits-v2--v3-trusted-boundary-surfaces}

| Indicador | Evidencia observada |
|---|---|
| `--proof-honesty` | Clase de declaración y forma sintáctica del cuerpo de la prueba. |
| `--kernel-discharged-axioms` | Anotaciones intrínsecas, cálculos de diagnóstico y citas. |
| `--apply-graph` | Dependencias nombradas y su resolución. |
| `--reflection-tower` | Huellas de universo declaradas y muestras finitas de reflexión. |
| `--bridge-admits` | Suposiciones puente registradas y su procedencia. |
| `--framework-soundness` | Metadatos de citas del marco de trabajo y su clasificación. |
| `--coord-consistency` | Coordenadas asignadas a declaraciones y sus dependencias. |

### Evidencia, no autoridad de prueba {#evidence-not-just-a-count}

`--kernel-discharged-axioms` utiliza la versión 3 del esquema. Informa
`proof_status: "structural_only"`, `discharge_count: 0` y un
`citation_count` separado. Su `evidence_breakdown` conserva el origen de la evidencia:

- `computed`: se ejecutó un cálculo de diagnóstico; esto por sí solo no aporta ningún término de prueba
  para el teorema anotado.
- `cited`: se registró una referencia; su contenido y traducción formal no fueron
  comprobados al citarla.
- `needs_structural_args`: el despachador carece de las entradas estructurales necesarias para
  su diagnóstico.

El comando termina con un código distinto de cero cuando encuentra estas obligaciones intrínsecas
no verificadas o anotaciones mal formadas. El nombre histórico del comando no
cambia este contrato.

De forma similar, `--apply-graph` informa `dependencies_resolved` por separado de
`proof_status`, cuenta `unverified_theorems` y hace fallar la puerta de prueba cuando
esas obligaciones están presentes. Un nombre resuelto no comprueba una aplicación,
sus argumentos ni sus premisas.

El veredicto común del núcleo `StructuralOnly` preserva esta frontera durante la
agregación. Consulte [Torre de reflexión](./reflection-tower.md) para ver la separación análoga
entre muestras positivas y descarga de pruebas.

## Cobertura de pruebas en la biblioteca estándar {#standard-library-proof-coverage}

No existe una estimación sólida de cobertura obtenida contando declaraciones `theorem`
o restando declaraciones `axiom`. Revise cada resultado reclamado
frente a su enunciado matemático, objetos cuantificados, suposiciones y
prueba real. Un descriptor de acceso de portador, una cota numérica, un año de cita o un marcador de declaración
pueden expresar metadatos útiles sin demostrar el teorema nombrado.

Un inventario de cobertura a nivel fuente debe distinguir un enunciado sin comprobar,
un enunciado supuesto, un juicio comprobado bajo suposiciones explícitas y un
juicio comprobado con una correspondencia validada respecto a su origen. Mantenga las
suposiciones e identidades de los verificadores disponibles para cada resultado aceptado.

## Inicio rápido {#quick-start}

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

Utilice el resultado para seleccionar declaraciones para inspección. Ejecute la certificación
real de pruebas por separado; este comando no la realiza implícitamente.

### Contrato sustantivo ejecutable {#runnable-substantive-contract}

Escriba poscondiciones no vacuas que relacionen la salida con la entrada para que el comprobador de honestidad de pruebas acepte el teorema sin diagnósticos de tautología:

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## Semántica de clasificación {#classification-semantics}

| Clase | Lo que encontró la auditoría |
|---|---|
| `axiom-placeholder` | Una declaración de axioma, incluida una privada. |
| `theorem-admitted` | Un `admit` o `sorry` en el cuerpo, incluso dentro de una táctica anidada. |
| `theorem-vacuous` | La comprobación de contrato marcó el enunciado, por ejemplo porque la conclusión repite una premisa. |
| `theorem-no-proof-body` | La declaración no tiene cuerpo de prueba. |
| `theorem-trivial-true` | El cuerpo no contiene pasos contados. La etiqueta no dice nada sobre la verdad de la proposición. |
| `theorem-axiom-only` | La única cabeza de prueba coincide con una declaración de axioma en el mismo archivo. Un parámetro del teorema con el mismo nombre tiene prioridad. |
| `theorem-single-application` | Una sola aplicación con otro objetivo, incluido un nombre sin resolver. |
| `theorem-single-step` | Otro paso único, como una táctica del solucionador o una hipótesis simple. |
| `theorem-multi-step` | Más de un paso contado. |

El recorredor cuenta llamadas anidadas y clausuras en términos de prueba y expresiones `exact`.
Cuenta `apply` como una táctica, incluidos sus argumentos.
Visita ramas incluso si una ejecución particular pudiera omitirlas.
Una admisión tiene prioridad sobre todas las demás clasificaciones del cuerpo.

La cabeza es una pista sintáctica. La auditoría no puede establecer a qué declaración
importada se resuelve una llamada o qué axiomas utiliza transitivamente un certificado.
Un parámetro puede aportar evidencia, y una cláusula `requires` puede hacer
condicional el resultado. Ninguno de los dos demuestra que exista un testigo.

## Esquema JSON (v3) {#json-schema-v3}

| Campo | Contenido |
|---|---|
| `schema_version`, `evidence`, `kernel_replayed` | `3`, `"syntax-only"`, `false`. |
| `scanned_files`, `parsed_files` | Archivos inspeccionados y archivos con un árbol sintáctico utilizable. |
| `parse_errors`, `parse_error_details` | Archivos que el inventario no pudo leer o analizar, con la ruta y el motivo. |
| `rejected_files`, `source_errors`, `source_error_details` | Archivos analizados con diagnósticos bloqueantes, el número de diagnósticos y sus detalles. Las filas de esos archivos permanecen visibles. |
| `totals`, `by_lineage` | Conteos por clase. Los componentes de ruta `msfs` y `diakrisis` definen los dos grupos de linaje. |
| `rows` | Archivo, nombre de declaración, clase, conteos de pasos, `parameter_count` y `requires_count`. |

Para un único paso nombrado, `head` indica el nombre y `head_origin` describe
la declaración o parámetro coincidente. Un nombre sin coincidencia tiene origen
`unresolved`. Ambos campos son nulos cuando no hay un único nombre simple.
El indicador `review_required` resalta cuerpos superficiales o faltantes, admisiones,
hallazgos de contratos y declaraciones de axiomas. Un valor falso deja la prueba
sin verificar.

Una comprobación de archivo fallida produce un estado de salida distinto de cero incluso cuando el inventario JSON
contiene filas. Compruebe tanto el estado de salida como los arreglos de diagnóstico
antes de usar los conteos.

## Patrón de puerta de CI {#ci-gate-pattern}

Un proyecto puede usar el inventario para rechazar cuerpos de prueba faltantes o declaraciones
de axiomas inesperadas. Dichas comprobaciones hacen cumplir la higiene del código fuente. No exija más
pasos de prueba como sustituto de la corrección: eso recompensa dividir un término en
enlaces intermedios irrelevantes.

Para la admisión de pruebas, exija un enunciado formal coincidente, suposiciones
explícitas y reproducción de certificados exitosa. Agregue controles negativos que
cambien la conclusión, una premisa o una variable ligada y exijan el rechazo.
El inventario sintáctico y la puerta de certificados sirven a propósitos diferentes.

## Promoción de `axiom` a `theorem` {#promoting-axiom-to-theorem}

1. Enuncie la afirmación matemática original con todo su alcance y suposiciones.
2. Defina los portadores y relaciones que dan significado formal a esas palabras.
3. Construya un término de prueba de ese enunciado exacto. Cualquier premisa restante forma
   parte del teorema condicional resultante y debe permanecer visible.
4. Compruebe el término, preserve su correspondencia con el origen y verifique que
   las conclusiones materialmente alteradas sean rechazadas.

Reemplazar una aserción por un descriptor de acceso que devuelve `true`, asumir la
conclusión o añadir pasos `apply` no completa este proceso. Un teorema abstracto
útil puede cuantificar sobre una interfaz, pero aplicarlo a un modelo
concreto sigue exigiendo demostrar las condiciones de esa interfaz.

## Protocolos portadores incluidos en `core.math` {#carrier-protocols-shipped-in-core-math}

Módulos como `core.math.s_definable.class_s_s`,
`core.math.absolute_layer`, `core.math.strata` y
`core.math.diakrisis_primitive` proporcionan interfaces portadoras. Sus nombres y
descriptores de acceso booleanos no certifican los resultados matemáticos correspondientes.
Por ejemplo, un campo de profundidad de clausura no negativo no demuestra la pertenencia
a una clase de clausura semántica sin las demostraciones de representación y clausura.

## Declaraciones `theorem` agregadoras {#aggregator-theorem-declarations}

Combinar resultados nombrados requiere comprobar los tipos y premisas exactos de
sus aplicaciones. Resolver cada dependencia en un grafo `apply` es útil,
pero no demuestra la conclusión agregada. La misma regla se aplica cuando
algunas dependencias ya tienen certificados nativos válidos: sus juicios
deben coincidir con los enunciados utilizados por la prueba agregada.

## Superficies relacionadas {#related-surfaces}

- [Exportación de pruebas](./proof-export.md): formatos admitidos y certificación vinculada al origen.
- [Axiomas del marco](./framework-axioms.md): inventario explícito de confianza.
- [Mapa de módulos del núcleo](./kernel-module-map.md): verificadores y módulos de diagnóstico.
- [Protocolo de auditoría](../architecture-types/audit-protocol.md): evidencia por puerta y comportamiento de salida.
