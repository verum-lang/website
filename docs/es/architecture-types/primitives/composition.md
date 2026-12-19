---
sidebar_position: 4
title: "Composition — álgebra de composición de cogs"
description: "La primitiva Composition: cómo se componen los cogs, las leyes de conservación y la disciplina de composes_with."
slug: "/es/docs/architecture-types/primitives/composition"
locale: "es"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "4b4a72fa535e8623"
---

# Composition — álgebra de composición de cogs {#composition-cog-composition-algebra}

Una **composición** en ATS-V es la relación entre dos cogs en la
que uno monta (importa / usa) al otro. La primitiva `Composition`
es la más sencilla de las ocho: aparece como un único campo en
`Shape`:

```verum
public composes_with: List<Text>,    // nombres de cogs con los que este cog puede componerse
```

Detrás de este campo sencillo yace un *álgebra* de composición: qué
cogs pueden componerse legalmente con cuáles otros, qué fluye a
través de la composición y qué leyes de conservación satisface la
composición.

## 1. El campo composes_with {#1-the-composeswith-field}

Cada cog declara el conjunto de cogs con los que *se compone
legalmente*:

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Tres regímenes semánticos:

- **`composes_with: ["a", "b", "c"]`** — lista blanca explícita. El
  cog solo puede importar desde `a`, `b`, `c` (transitivamente, a
  través de reexportaciones).
- **`composes_with: []`** — lista vacía explícita. Ningún otro cog
  *puede* componerse con este cog. Se utiliza para cogs que son
  binarios de usuario final u hojas aisladas intencionalmente.
- **campo omitido** — valor predeterminado permisivo. Se permiten
  importaciones sujetas a comprobaciones de capacidad/frontera.

La asimetría: `[]` explícito significa «rechazo que se compongan
conmigo»; una lista blanca explícita significa «rechazo componerme
con cogs que no estén en la lista». Juntos forman un filtro de
admisibilidad preciso.

## 2. El grafo de composición {#2-the-composition-graph}

En todo el proyecto, las declaraciones `composes_with` inducen un
grafo dirigido: una arista del cog A al cog B si la lista blanca de
A contiene a B (o si A omite el campo y las comprobaciones de
capacidad/frontera admiten la importación).

El grafo es el *esqueleto arquitectónico* del proyecto. Importan
tres propiedades:

1. **Aciclicidad.** El grafo debe ser un DAG. Un ciclo dispara
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003).
2. **Clausura bajo conservación de capacidades.** Si A se compone
   con B, entonces el conjunto efectivo de capacidades de A adquiere
   (transitivamente) las capacidades expuestas de B — a menos que A
   las encapsule explícitamente. Véase
   [la primitiva Capability](./capability.md#3-capability-conservation-across-composition).
3. **Clausura bajo ordenación de Lifecycle.** Si A se compone con B
   y el `Lifecycle` de A tiene rango R, entonces el `Lifecycle` de B
   debe tener rango ≥ R. Véase
   [la primitiva Lifecycle](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Estas tres clausuras constituyen el *álgebra de composición*.

## 3. Los cuatro movimientos canónicos de composición {#3-the-four-canonical-composition-moves}

El [analizador de adjunciones](../adjunctions.md) reconoce cuatro
movimientos sobre el grafo de composición:

| Movimiento | Efecto en el grafo |
|------------|--------------------|
| **Inline** | Eliminar un nodo; fusionar las aristas entrantes/salientes en el invocador. |
| **Extract** | Dividir un nodo en dos; redistribuir las aristas. |
| **Compose** | Fusionar dos nodos adyacentes en uno; combinar sus `Shape`. |
| **Decompose** | Dividir un nodo a lo largo de una costura; producir dos nodos con `Shape` separados. |

Cada movimiento tiene un manifiesto de preservación/ganancia
documentado en [adjunciones](../adjunctions.md).

## 4. Flujo de capacidades entre cogs {#4-cross-cog-capability-flow}

Cuando el cog A se compone con el cog B, el sistema de tipos
arquitectónico exige el siguiente flujo de datos:

```text
   B expone:   [Cap1, Cap2, Cap3]
   B requiere: [Cap_x]
                    │
                    │ A "composes_with B"
                    ▼
   Vista efectiva de A:
     - Puede ejercer Cap1, Cap2, Cap3 a través de B (contribuye transitivamente a A.exposes)
     - Debe satisfacer Cap_x en tiempo de ejecución (A debe proveerla o requerirla transitivamente)
```

La lista efectiva `requires` de A crece con `B.requires`. La lista
efectiva `exposes` de A crece con `B.exposes` *a menos que* A
encapsule la capacidad — es decir, confine su uso dentro de código
privado de modo que la superficie pública de A no deje escapar la
capacidad.

[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001)
y [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
comprueban en conjunto que las capacidades *declaradas* de A
reflejen con precisión sus capacidades efectivas.

## 5. La ley de asociatividad {#5-the-associativity-law}

La composición arquitectónica debe ser **asociativa**:

```text
   (A ∘ B) ∘ C   ≡   A ∘ (B ∘ C)
```

Dos composiciones de los mismos cogs bajo distintas agrupaciones
entre paréntesis deben producir `Shape` equivalentes. Esto se
cumple trivialmente para composiciones escritas a mano; la ley se
vuelve portante para composiciones *generadas por macros*, donde una
macro `@derive(...)` podría inyectar dependencias sintéticas que
dependan de la parentización.

La ley de asociatividad se exige mediante el axioma de descarga de
núcleo [`kernel_arch_composition_associative`](../operationalisation.md)
declarado en `core.architecture.composition`. El banco de pruebas de
propiedades (*proptest*) del núcleo en el módulo de composición
arquitectónica muestrea ternas válidas de `Shape` y afirma que
plegado a la izquierda ≡ plegado a la derecha en todo el espacio de
entrada. Una violación no es un código AP-NNN separado en el catálogo
canónico de 40 patrones (AP-001..AP-040): aflora directamente como un
fallo del pin de solidez del motor.

## 6. El elemento identidad {#6-the-identity-element}

El álgebra de composición tiene un elemento identidad: un cog que
se compone con cualquier cosa de forma *vacua*, declarando un `Shape`
con `exposes` vacío, `requires` vacío y `composes_with: ["*"]`. Un
cog así no añade contenido arquitectónico; componerse con él deja
inalterado el `Shape` circundante.

En la práctica, el elemento identidad rara vez se declara de forma
explícita. Resulta útil como *prueba unitaria*, confirmando que el
comprobador de tipos arquitectónico trata correctamente la identidad.
El [analizador de adjunciones](../adjunctions.md) verifica la ley de
identidad como parte de su manifiesto de preservación.

## 7. Composición de paquetes cog frente a composición en el árbol de código fuente {#7-cog-package-composition-vs-source-tree-composition}

El campo `composes_with` se basa en el *nombre de cog*, no en la
ruta de archivo. Se aplican las mismas reglas composicionales tanto
si el cog compuesto reside en:

- El mismo árbol de código fuente (cog local).
- Una dependencia del espacio de trabajo (cog hermano).
- Un paquete cog obtenido del registro (cog remoto).

El comprobador de tipos arquitectónico recorre el grafo de nombres de
cog con independencia de la ubicación física. Esto hace que el
álgebra de composición sea invariante bajo refactorización (mover
cogs entre archivos, paquetes o repositorios).

## 8. La disciplina de composición transitiva {#8-the-transitive-composition-discipline}

Una pregunta sutil: *si A se compone con B, y B se compone con C,
¿se compone A con C?*

La respuesta depende de la disciplina de `Boundary` de B. Si la
superficie pública de B reexporta el contenido de C, entonces A se
compone *transitivamente* con C. Si B *encapsula* a C — expone solo
su propia superficie pública — entonces A no se compone con C en el
sentido arquitectónico; A y C no tienen arista.

Las ranuras `messages_in` / `messages_out` de la primitiva
`Boundary` hacen explícito el tránsito: una reexportación aparece en
`messages_out` de B, mientras que una dependencia encapsulada no lo
hace.

## 9. composes_with y el Lifecycle de CVE {#9-composeswith-and-cve-lifecycle}

La declaración `composes_with` *es* una cita en el sentido de
[CVE](../cve/overview.md). Un cog que se compone con B está *citando*
el contenido de B como elemento portante para sí mismo. Tres
consecuencias:

1. **Ordenación de Lifecycle** — el rango de `Lifecycle` de B debe
   ser ≥ al de A (de lo contrario `AP-009 LifecycleRegression`).
2. **Compatibilidad de Foundation** — el `Foundation` de B debe
   componerse con el de A (de lo contrario `AP-005 FoundationDrift`).
3. **Admisibilidad de Stratum** — si B menciona contenido de un
   estrato superior, A debe acomodarlo o usar un puente.

Por lo tanto, el álgebra de composición *no* es un monoide libre:
está restringida por las reglas de admisibilidad por eje.

## 10. El motor operacional — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

La exposición anterior cubre la superficie *declarativa*: el campo
`composes_with`, las reglas de admisibilidad y las leyes de
conservación. ATS-V también distribuye la superficie *operacional*
como un cog separado del lado de Verum,
`core.architecture.composition`, que refleja el módulo
`verum_kernel::arch_composition` del lado del núcleo.

La superficie operacional expone:

```verum
public type CompositionResult is
    | Composed(Shape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool
public fn composition_result_tag(r: CompositionResult) -> Text
public fn composition_result_violation_count(r: CompositionResult) -> Int

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool
@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool
```

El motor es invocado en la fase 6.5 de ATS-V por el recorredor entre
módulos (`verify_composition_chain` en
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)).
Para cada par `(A, B)` donde el grafo de cogs monta B desde A, el
motor evalúa las cinco reglas de composición — flujo de capacidades,
compatibilidad de fundamento, compatibilidad de nivel, admisibilidad
de estrato y ausencia de ciclos — y devuelve o bien un `Shape`
fusionado o una lista de violaciones estructuradas que portan los
códigos RFC canónicos de 40 patrones (AP-001..AP-040).

El pin de asociatividad `kernel_arch_composition_associative` descarga
la regla `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` siempre que la terna sea
compatible por pares. El banco de pruebas *proptest* del lado del
núcleo muestrea ternas válidas de `Shape` y afirma que plegado a la
izquierda ≡ plegado a la derecha en todo el espacio de entrada.

## 11. Referencias cruzadas {#11-cross-references}

- [Primitiva Capability](./capability.md) — qué fluye a través de la
  composición.
- [Primitiva Lifecycle](./lifecycle.md) — la disciplina de rango que
  la composición debe respetar.
- [Primitiva Foundation](./foundation.md) — el perfil metateórico que
  la composición debe respetar.
- [Primitiva Stratum](./stratum.md) — el estrato MSFS que la
  composición debe respetar.
- [Primitiva Boundary](./boundary.md) — la disciplina del tráfico en
  las aristas, donde ocurre el tránsito de la composición.
- [Shape](./shape.md) — el portador agregado.
- [Adjunciones](../adjunctions.md) — los cuatro movimientos canónicos
  sobre el grafo de composición.
- [Superficie de operacionalización](../operationalisation.md) —
  catálogo completo de auxiliares de datos puros y pines de solidez.
- [Pruebas de pin entre lados](../cross-side-pin.md) — disciplina de
  alineación.
- [Antipatrón AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Antipatrón AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Antipatrón AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Antipatrón AP-018 MissingHandoff](../anti-patterns/articulation.md).
