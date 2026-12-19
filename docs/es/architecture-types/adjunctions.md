---
sidebar_position: 12
title: "Adjunciones arquitectónicas"
description: "Cuatro adjunciones canónicas que el analizador reconoce en los movimientos de diseño: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/es/docs/architecture-types/adjunctions"
locale: "es"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "7faa7b8403c3c4e9"
---

# Adjunciones arquitectónicas {#architectural-adjunctions}

Una **adjunción** en sentido arquitectónico es un par de movimientos de
diseño que son *inversos salvo un manifiesto de preservación/ganancia*. El
analizador de adjunciones de ATS-V reconoce cuatro pares canónicos en el
grafo de diseño del proyecto e informa cada instancia junto con los
invariantes que conserva y las obligaciones que elimina.

El analizador forma parte de la tubería de auditoría (`verum audit
--adjunctions`) y produce un informe estructurado que enumera cada par
reconocido, los cogs implicados y el manifiesto de
preservación/ganancia. Las adjunciones son *contrafácticos recuperables*:
identifican movimientos de diseño que el proyecto podría deshacer o
rehacer sin romper el veredicto de carga portante de la auditoría.

## 1. Las cuatro adjunciones canónicas {#1-the-four-canonical-adjunctions}

| Adjunto izquierdo | Adjunto derecho | Qué expresa el movimiento |
|-------------------|-----------------|---------------------------|
| **Inline** | **Extract** | Integrar una función en línea frente a extraer un método a su propio módulo |
| **Specialise** | **Generalise** | Concretar una interfaz genérica frente a elevar una concreta a genérica |
| **Decompose** | **Compose** | Dividir un cog en sub-cogs frente a fusionar sub-cogs en uno solo |
| **Strengthen** | **Weaken** | Endurecer una precondición frente a relajarla |

Cada par satisface la propiedad de adjunción: el adjunto izquierdo
seguido del adjunto derecho devuelve una `Shape` *equivalente salvo
preservación/ganancia*. La parte «salvo» —qué se preserva, qué se gana y
qué se pierde— constituye la salida del analizador.

## 2. El manifiesto de preservación/ganancia {#2-the-preservation-gain-manifest}

Para cada instancia de adjunción reconocida, el analizador informa:

- **Invariantes preservados** — los invariantes arquitectónicos que se
  mantienen por igual a ambos lados de la adjunción.
- **Obligaciones eliminadas** — obligaciones de prueba que un lado
  soporta pero el otro no.
- **Obligaciones adquiridas** — nuevas obligaciones de prueba
  introducidas por el movimiento.
- **Delta neto** — la diferencia entre obligaciones eliminadas y
  adquiridas.

Una adjunción «libre» (sin delta neto) es la clasificación más sólida:
el movimiento es reversible sin alterar el veredicto del proyecto. Una
adjunción «con pérdida» (delta neto positivo en cualquiera de las dos
direcciones) identifica un movimiento que modifica la superficie de carga
portante del proyecto.

## 3. Inline ⊣ Extract {#3-inline-extract}

La adjunción Inline / Extract es la más familiar:

- **Inline** (adjunto izquierdo) — plegar el cuerpo de una función en su
  punto de llamada. Elimina una capa de indirección; la función deja de
  ser una unidad de compilación separada.
- **Extract** (adjunto derecho) — promover un fragmento de código a una
  función independiente en su propio cog. Añade una capa de indirección;
  introduce una nueva unidad de compilación.

La propiedad de adjunción: *inline seguido de extract* devuelve la función
a su forma original, salvo las variables libres capturadas durante la
integración en línea que deban volver a vincularse en la extracción.

**Invariantes preservados**: comportamiento, tipo de retorno, conjunto
de capacidades (`inline` no introduce nuevas capacidades; `extract` no las
elimina).

**Obligaciones adquiridas/eliminadas**: `extract` adquiere aristas
`composes_with` y una declaración `Lifecycle`; `inline` las elimina.

**Ejemplo desarrollado**:

```verum
// ANTES — extraída
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.format.user;

public fn format_user(u: &User) -> Text {
    f"User({u.id}, {u.email})"
}

// DESPUÉS — integrada en línea en el único punto de llamada
fn render_dashboard(users: &List<User>) -> Text {
    users.iter()
         .map(|u| f"User({u.id}, {u.email})")     // <-- integrada en línea
         .collect<Text>()
         .join("\n")
}
```

El analizador reconoce el movimiento e informa:

```
adjunction: Inline ⊣ Extract
  left  (inline):  my_app.dashboard
  right (extract): my_app.format.user

  preserved: [behaviour, return_type, capabilities]
  lifted:   [composes_with("my_app.format.user"),
             lifecycle("my_app.format.user", Definition)]
  acquired: []
  net delta: -2 (move reduces audit surface)
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

La adjunción Specialise / Generalise:

- **Specialise** (izquierdo) — instanciar un genérico en un tipo
  concreto específico, produciendo un cog especializado no genérico.
- **Generalise** (derecho) — abstraer sobre un parámetro de tipo
  concreto, produciendo un cog genérico.

La propiedad de adjunción: *generalise seguido de specialise* en el tipo
concreto original devuelve un cog equivalente en comportamiento, salvo la
sobrecarga adicional de despacho en tiempo de ejecución de la versión
genérica.

**Invariantes preservados**: comportamiento en el tipo especializado,
conjunto de capacidades y predicados de tipos de refinamiento que no
dependen del parámetro de tipo.

**Obligaciones adquiridas** (en la dirección `generalise`): el cog
genérico adquiere obligaciones para satisfacer el parámetro de tipo bajo
todas las instanciaciones que el proyecto pueda ejercitar.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

La adjunción Decompose / Compose:

- **Decompose** (izquierdo) — dividir un cog en sub-cogs más pequeños a
  lo largo de una costura natural (frontera, capacidad, ciclo de vida).
- **Compose** (derecho) — fusionar sub-cogs de nuevo en uno solo.

La propiedad de adjunción: *decompose seguido de compose* usando la misma
costura devuelve un cog equivalente, salvo las anotaciones independientes
de los cogs intermedios.

**Invariantes preservados**: comportamiento agregado, conjunto de
capacidades agregado e invariantes de frontera agregados.

**Obligaciones adquiridas** (en la dirección `decompose`): cada sub-cog
adquiere su propia anotación `Shape` y su propio `Lifecycle`.

**Obligaciones eliminadas** (en la dirección `compose`): la `Shape` del
cog fusionado pasa a ser una única anotación; las aristas intermedias
`composes_with` desaparecen.

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

La adjunción Strengthen / Weaken opera sobre contratos:

- **Strengthen** (izquierdo) — endurecer una precondición o debilitar
  una postcondición.
- **Weaken** (derecho) — relajar una precondición o fortalecer una
  postcondición.

La propiedad de adjunción es más sutil aquí: el movimiento es sólido en
una sola dirección cada vez. Endurecer la precondición es sólido (la
función asume menos responsabilidad); debilitar la postcondición es sólido
(la función promete menos). Los movimientos inversos son *no sólidos* a
menos que se aporte una descarga de prueba adicional.

Por ello, el analizador informa las instancias de Strengthen ⊣ Weaken
*con direccionalidad*: el movimiento es reconocible, pero el informe
señala si el movimiento fue sólido en la dirección tomada.

## 7. Salida de la puerta de auditoría {#7-the-audit-gate-output}

`verum audit --adjunctions` produce un informe estructurado:

```json
{
  "schema_version": 1,
  "verum_version": "0.x.y",
  "instances": [
    {
      "adjunction": "Inline ⊣ Extract",
      "left_cog":  "my_app.dashboard",
      "right_cog": "my_app.format.user",
      "preservation": {
        "preserved": ["behaviour", "return_type", "capabilities"],
        "lifted":    ["composes_with", "lifecycle_definition"],
        "acquired":  [],
        "net_delta": -2
      }
    },
    ...
  ],
  "summary": {
    "total_instances":     4,
    "free_adjunctions":    2,
    "lossy_adjunctions":   1,
    "directional_only":    1
  }
}
```

El veredicto de la puerta es `recognised` si el analizador encontró
adjunciones que coinciden con los patrones canónicos; el veredicto no
aprueba ni suspende la auditoría por sí solo (la mayoría de los proyectos
tienen múltiples adjunciones reconocibles). El *pin de vivacidad* de la
puerta es un par sintético de `Shape` diseñado para *fallar* el
reconocimiento; el analizador informa el par sintético como
`unrecognisable`, confirmando que el reconocedor no es vacuo.

## 8. Cadenas de adjunciones {#8-adjunction-chains}

Las bases de código reales contienen *cadenas* de adjunciones —
secuencias de movimientos relacionados. Una cadena típica:

```
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

El analizador reconoce cadenas y las informa como una única entrada
`adjunction_chain` con la preservación/ganancia por paso agregada a lo
largo de la cadena.

## 9. Por qué importa esto {#9-why-this-matters}

La evolución arquitectónica rara vez es un único movimiento; es una
secuencia de movimientos relacionados a lo largo de la vida del proyecto.
El analizador de adjunciones hace que cada movimiento sea *de primera
clase*: cada par Inline/Extract, Specialise/Generalise, Decompose/Compose,
Strengthen/Weaken es reconocible y tiene documentada su
preservación/ganancia.

Dos consecuencias:

1. **La refactorización se vuelve auditable.** Un equipo que ejecuta
   `--adjunctions` antes y después de una refactorización ve el delta
   arquitectónico exacto. Una refactorización que «debería ser libre» pero
   produce un delta neto positivo es una refactorización que introdujo
   deuda arquitectónica.
2. **La exploración de diseño se vuelve sistemática.** Ante la disyuntiva
   «¿extraigo este método o lo integro en línea?», el equipo ejecuta el
   analizador sobre ambos candidatos y compara los manifiestos de
   preservación. La decisión deja de ser estética.

## 10. Referencias cruzadas {#10-cross-references}

- [Razonamiento contrafáctico](./counterfactual.md) — la maquinaria
  subyacente para la evaluación no destructiva.
- [MTAC](./mtac.md) — el vocabulario modal-temporal que
  `Counterfactually(P)` comparte con el motor contrafáctico.
- [Protocolo de auditoría](./audit-protocol.md) — el ejecutor de la
  puerta `--adjunctions`.
- [Resumen de antipatrones](./anti-patterns/overview.md) — el catálogo
  con el que coopera el analizador de adjunciones.
