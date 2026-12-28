---
sidebar_position: 7
title: Axiomas de marco
description: "Postulación de resultados matemáticos externos como axiomas confiables con atribución explícita y enumeración de la frontera de confianza resultante mediante verum audit --framework-axioms."
locale: "es"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/es/docs/verification/framework-axioms"
---

# Axiomas de marco {#framework-axioms}

> Algunos teoremas provienen del resto de las matemáticas. Verum te permite
> postularlos como axiomas manteniendo la frontera de confianza
> **absolutamente explícita**: cada resultado externo del que depende una
> prueba aparece por nombre y cita en `verum audit --framework-axioms` y
> `verum audit --coord`.

## Inicio rápido {#quick-start}

Mantén explícitas las suposiciones del dominio en las cláusulas `requires` en lugar de ocultarlas como axiomas sin comprobar:

```verum
/// Explicit assumption hygiene: keep every hypothesis visible in `requires` rather than hidden.
theorem guarded_increment(n: Int, cap: Int)
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures n + 1 <= cap
{
    proof by auto
}

fn step_up(n: Int, cap: Int) -> Int
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures result <= cap
{
    n + 1
}

fn main() {
    let next = step_up(4, 10);
    assert_eq(next, 5);
    print(f"framework-axioms explicit guard ok: {next}");
}
```

## Por qué existen los axiomas de marco {#why-framework-axioms-exist}

No todo teorema puede —ni debe— volver a demostrarse desde primeros principios.

- **HTT 6.2.2.7** (*Higher Topos Theory* de Lurie) establece que la
  ∞-categoría de haces sobre un ∞-sitio pequeño es un ∞-topos. No existe
  ninguna prueba mecanizada de HTT en ningún asistente de pruebas.
- **El axioma (vii) de Connes 2008** (la condición de primer orden en el
  teorema de reconstrucción de triples espectrales de Connes–Chamseddine) es un
  conocido paquete de 7 axiomas; tampoco nadie ha mecanizado la prueba de
  reconstrucción circundante.
- **Petz 1996** clasifica las métricas monótonas sobre espacios de matrices —de
  nuevo conocido, pero no mecanizado.

Negarse a avanzar hasta que cada resultado de este tipo vuelva a demostrarse
desde la teoría de tipos desnuda haría inviable la formalización de física o
matemáticas no triviales. Fingir que los resultados son locales a la prueba
volvería invisible la frontera de confianza para los revisores externos.

La resolución de Verum es un atributo tipado: **declara la dependencia
explícitamente, en el axioma, con una cita que puedas consultar.**

## Declaración de un axioma de marco {#declaring-a-framework-axiom}

La sintaxis es un atributo ordinario sobre un `axiom` (o cualquier teorema /
lema / corolario que quieras marcar como dependiente transitivamente de un
resultado externo):

```verum
type SheafInfinityTopos is protocol { fn is_infinity_topos(&self) -> Bool; };
type SpectralTriple is protocol { fn first_order_holds(&self) -> Bool; };

@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C: Site>(c: C) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition<A: SpectralTriple>(spectral_triple: A) -> Bool
    ensures spectral_triple.first_order_holds();

@framework(petz_classification, "Petz 1996 monotone metrics")
axiom petz_monotone<N: Nat>(rho: DensityMatrix<N>) -> Bool
    ensures rho.is_monotone_under_cptp();
```

Dos argumentos, siempre en este orden:

1. Un **identificador de marco** — corto, legible por máquina, en `snake_case`.
   Convención: coincidir con el archivo bajo `core/math/frameworks/<name>.vr`
   donde vive el paquete completo de axiomas del marco. La biblioteca estándar
   proporciona once paquetes canónicos; la columna de la derecha enumera el
   número de axiomas en cada uno:

   | Identificador             | Fuente                                                    | Archivo stdlib                                       | Axiomas |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|--------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7       |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5       |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Theorem 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8       |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4       |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8       |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4       |
   | `diakrisis`               | Teoremas fundacionales de Diakrisis (núcleo de dualidad 108.T α/ε) | `core/math/frameworks/diakrisis.vr`                  | 5       |
   | `diakrisis_acts`          | Elenco de actos de Diakrisis (acciones de Articulation Calculus) | `core/math/frameworks/diakrisis_acts.vr`             | 16      |
   | `diakrisis_biadjunction`  | Teoremas de biadjunción de Diakrisis                      | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2       |
   | `diakrisis_extensions`    | Extensiones fundacionales de Diakrisis                    | `core/math/frameworks/diakrisis_extensions.vr`       | 4       |
   | `diakrisis_stack_model`   | Teoremas del modelo de pila de Diakrisis                  | `core/math/frameworks/diakrisis_stack_model.vr`      | 5       |

   La biblioteca estándar proporciona **68 axiomas de marco en 11 marcos
   de un solo archivo** bajo `core/math/frameworks/` (más 2 axiomas en
   `core/math/frameworks/registry.vr`), junto con paquetes de marcos
   multimódulo (`owl2_fs/`, `msfs/` y `bounded_arithmetic/`).
   Añadir un nuevo marco consiste en colocar un nuevo archivo en
   `core/math/frameworks/` y citarlo desde las pruebas. La CLI de auditoría los
   descubre automáticamente; `verum audit --framework-axioms` enumera el
   inventario completo.

   Cada archivo de la biblioteca estándar sigue una estructura común:

   - un protocolo portador (p. ej., `Site`, `InfinityTopos`, `SpectralTriple`,
     `OperatorMonotoneFunction`, `FunctionGerm`, `Tricategory`) que
     testifica los datos algebraicos mínimos sobre los que tratan los axiomas;
   - un axioma `@framework(name, "citation")` por cada teorema nombrado en la
     obra fuente;
   - cláusulas `requires` / `ensures` que transportan la precondición y la
     conclusión de cada teorema para que las pruebas aguas abajo basadas en
     `apply` puedan consumirlas realmente.

2. Una **cita** — un literal de cadena de formato libre. Sé lo bastante
   específico como para que un auditor pueda encontrar el resultado exacto:
   número de sección, número de teorema, nombre del axioma, referencia de
   página. Todo axioma incluido en la biblioteca estándar sigue el patrón
   `"<short-ref> (<short-description>)"`, p. ej.
   `"HTT 6.2.2.7"`, `"DCCT §3.9 (cohesive hexagon)"`, `"Connes 2008
   axiom (vii) — Poincaré duality"`.

El atributo es válido según la gramática mediante la producción genérica de
atributos `identifier , [ '(' , attribute_args , ')' ]` (véase la
[Referencia de gramática — Visibilidad y atributos](../reference/grammar-ebnf.md#2-2-visibility-and-attributes)),
y tipado por `verum_ast::attr::FrameworkAttr`. Un `@framework(...)` mal formado
(número incorrecto de argumentos, cita que no es cadena) es un error de usuario
reportable, no una aceptación silenciosa.

## Enumeración de la frontera de confianza {#enumerating-the-trusted-boundary}

Antes de aceptar un corpus de pruebas para publicación / auditoría / uso aguas
abajo, todo revisor quiere ver el conjunto exacto de resultados externos de
los que depende. Verum emite ese conjunto bajo demanda:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9      (src/category.vr)
    · axiom kan_extension_universal  —  HTT 4.3.3.7      (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2        (src/category.vr)
  ▸ petz_classification (2 markers)
    · axiom petz_monotone           —  Petz 1996 monotone metrics (src/quantum.vr)
    · axiom uhlmann_fidelity        —  Petz–Uhlmann 1986          (src/quantum.vr)
  ▸ schreiber_dcct (4 markers)
    · axiom cohesive_hexagon         —  DCCT §3.9         (src/cohesive.vr)
    · axiom super_cohesion           —  DCCT §3.10        (src/cohesive.vr)
    · axiom rheonomy_modality        —  DCCT §3.12        (src/cohesive.vr)
    · axiom differential_cohesion    —  DCCT §4.1         (src/cohesive.vr)
```

- La herramienta recorre cada archivo `.vr` bajo la raíz del proyecto, omitiendo
  `target/`, directorios ocultos y `node_modules/`.
- Se recopilan todos los marcadores en declaraciones `axiom`, `theorem`, `lemma`
  y `corollary`.
- Se recorren tanto `Item.attributes` como `{Theorem,Axiom}Decl.attributes`, de
  modo que la ubicación del atributo (fuera de la palabra clave frente a
  dentro de la declaración) no afecta a su visibilidad.
- Los atributos `@framework(...)` mal formados hacen que el comando termine con
  código distinto de cero, para que CI pueda exigir «cero axiomas ocultos»:

  ```bash
  $ verum audit --framework-axioms
  ...
  Warning: 1 malformed @framework(...) marker(s) found:
    · src/bad.vr on missing_second_arg  —  expected @framework(<ident>, "<citation>")

  Error: 1 malformed @framework(...) attribute(s) — expected
    @framework(<ident>, "<citation>")
  $ echo $?
  1
  ```

## Fronteras de exportación y certificados {#export-and-certificate-boundaries}

`verum export` habilita actualmente solo dos destinos: `--to typed-ir` (AST
tipado con versión) y `--to owl2-fs` (OWL 2 Functional-Style Syntax). Los
destinos de prueba externos (`coq`, `lean`, `dedukti`, `agda` y `metamath`) se
rechazan con fallo cerrado y código de salida `106` antes de escribir ninguna
salida, e `isabelle` no es un destino CLI reconocido. Véase
[Exportación de pruebas](./proof-export.md) para conocer la política exacta de
rechazo y los criterios de admisión.

Al exportar una ontología OWL 2 con
`verum export --to owl2-fs --with-provenance`, el archivo auxiliar
`<output>.provenance.json` registra el `framework_name` y la
`framework_citation` de cada declaración como metadatos de atribución (no como
un certificado de prueba reproducido). En el cálculo mínimo de certificados
nativos (`.vproof` / `verum-native/1`), no existe ningún constructor de
axioma de marco: cualquier premisa asumida debe enunciarse explícitamente en el
juicio cerrado o comprobarse bajo un perfil separado.

## Etiquetas de teoremas estratificados {#stratified-theorem-tags}

Para los corpus que distinguen teoremas *rigurosos*, *condicionales a un marco*
y *estratificados*, el flujo de trabajo es:

1. Un teorema del núcleo riguroso no lleva `@framework` sobre sí mismo y
   depende únicamente de axiomas marcados con `@framework`. La prueba es tan
   sólida como los resultados citados.
2. Un teorema condicional a un marco lleva su propio marcador `@framework`, de
   modo que los consumidores ven de inmediato que es condicional a X.
3. Un teorema estratificado lista todos los marcadores pertinentes y la salida
   de la auditoría convierte la estratificación en un simple `grep`.

La convención: la base de confianza de cada teorema es visible para cualquier
revisor en segundos, y la procedencia nunca se filtra sin control.

## Interacción con el núcleo confiable {#interaction-with-the-trusted-kernel}

En el verificador nativo de términos nombrados, `infer` resuelve un
`CoreTerm::Axiom` por nombre en el `AxiomRegistry` suministrado. Una búsqueda
exitosa devuelve el tipo almacenado por el registro. Un nombre desconocido falla.
Cuando tanto el teorema actual como el axioma registrado tienen coordenadas, el
verificador también aplica la política de coordenadas. La autorización para este
uso proviene de la declaración registrada. Una cita registra el origen de una
suposición.
[APIs de verificación](../architecture/verification-pipeline.md#checking-apis)

## El registro de axiomas IOU — extensión de confianza de reglas del núcleo {#the-iou-axiom-registry-kernel-rule-trust-extension}

Las declaraciones de usuario marcadas con `@framework` registran suposiciones
realizadas por una prueba. El inventario de reglas del núcleo describe qué
reglas de inferencia tienen un esquema abstracto y qué obligaciones permanecen
para esas reglas.
El exportador lee `canonical_rules()` en `verum_kernel::soundness`.

| Estado | Qué registra el inventario |
|---|---|
| `Proved` | Una derivación local de esquema de regla sobre la relación de tipado exportada. |
| `UnverifiedFrameworkReference` | Una referencia aguas arriba, con `lemma_path`, `framework` y `citation`. Su aplicabilidad a la implementación sigue abierta. |
| `Admitted` | Una obligación de regla explícitamente sin resolver y su motivo. El exportador omite el teorema. El inventario IOU nombrado está disponible mediante `iou_axiom_specs()`. |
| `Unsupported` | Un rechazo ejecutable o una inferencia sin regla nativa. |
| `ModelUnavailable` | Un juicio nativo cuya evidencia requerida está ausente de la exportación. |

Por ejemplo, las siete reglas de función dependiente y par con referencias
tienen pruebas de constructores en los modelos de Lean y Coq. Aplicar uno de
esos constructores demuestra el esquema declarado. Importar e instanciar el
resultado citado aguas arriba para el verificador concreto sería una prueba
separada.
`K_FwAx` en sí es `ModelUnavailable` porque la exportación carece de la búsqueda
en el registro autoritativo y de la política de coordenadas usadas por el
verificador nativo.

### La auditoría `--trust-extension-report` {#the-trust-extension-report-audit}

`verum audit --trust-extension-report --format json` lista las clasificaciones
de reglas, referencias y motivos. Las 38 entradas incluyen 21 clasificadas como
`Proved`, siete referencias no verificadas, cinco reglas no soportadas y cinco
juicios nativos fuera del modelo. El recuento explícito de `Admitted` y la lista
IOU nombrada son ambos cero. Esos dos recuentos cubren únicamente las
suposiciones explícitas registradas mediante ese mecanismo. La reproducción
externa tiene una cobertura distinta para cada backend.
[Verificación con demostradores externos](../architecture/external-prover-verification.md)

## Ejemplo práctico — puente entre dos sistemas de pruebas {#worked-example-bridging-two-proof-systems}

```verum
// Archivo: src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// Un sitio de Grothendieck en el sentido de HTT.
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// El axioma HTT 6.2.2.7 — el resultado principal.
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// Un teorema que consume el axioma. No está marcado con @framework
/// en sí mismo: es riguroso en Verum *módulo* el axioma registrado,
/// y la dependencia transitiva es visible para
/// `verum audit --framework-axioms`.
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

`verum audit --framework-axioms` sobre este archivo imprime:

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

— exactamente la información sobre la frontera de confianza que un revisor
externo necesita antes de aceptar `bures_topology_is_topos` como resultado
válido.

## Véase también {#see-also}

- **[Verificación gradual](/es/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  — la sección que introduce el atributo en el contexto del espectro de 13
  estrategias.
- **[Arquitectura → núcleo confiable](/es/docs/architecture/verification-pipeline#trusted-kernel)**
  — cómo se conecta `AxiomRegistry::register` en el bucle de verificación LCF.
- **[Contratos](/es/docs/verification/contracts)** — sintaxis de `requires` /
  `ensures` utilizada por las declaraciones de axiomas.
- **[Pruebas](/es/docs/verification/proofs)** — aplicación de axiomas dentro de
  guiones de tácticas mediante `apply`.
