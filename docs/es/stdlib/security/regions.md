---
sidebar_position: 13
title: "regions — cálculo de regiones de Tofte-Talpin"
description: "Superficie orientada al usuario para el análisis de cálculo de regiones de Verum — modele y razone sobre valores tipados por región, entornos de tiempo de vida y comprobaciones de escape."
locale: "es"
canonicalId: "stdlib/security/regions"
canonicalSha256: "0bb3e12e80012899"
slug: "/es/docs/stdlib/security/regions"
---

# `core.security.regions` — cálculo de regiones {#core-security-regions-region-calculus}

## ¿Qué es realmente este módulo? {#what-is-this-module-really}

Este módulo NO es un asignador de regiones en tiempo de ejecución. Es la **superficie
orientada al usuario para el análisis de cálculo de regiones de Verum** — un pequeño conjunto de herramientas de
tipos y funciones que permiten *modelar* tiempos de vida, conjuntos de regiones y
la puerta de solidez de escape que el compilador utiliza internamente.

El asignador real en tiempo de ejecución (puntero incremental, arena generacional) vive
en **[`core.mem.arena`](/es/docs/stdlib/mem)**, y el grupo de arenas por solicitud de Weft en
[`core.net.weft.arena_pool`](/es/docs/stdlib/net/weft/overview). Este archivo es
la formalización en teoría de regiones que acompaña a aquellos — de modo que
los análisis, las pruebas y los pases de verificación personalizados puedan hablar sobre
regiones de forma programática.

### Dos cosas que reciben el nombre de «regiones» {#two-things-that-both-get-called-regions}

| Concepto | Dónde | Qué es |
|---|---|---|
| **Arena tipada por región** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool` | Un asignador de puntero incremental activo con invalidación masiva en O(1). Usado en tiempo de ejecución. |
| **Cálculo de regiones** | `core.security.regions` (este archivo) | Álgebra de Tofte-Talpin: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, comprobación de escape. Usado por el sistema de tipos, los pases de verificación y la metaprogramación. |

Si está escribiendo código de aplicación ordinario y desea un ámbito
asignado en arena, lo que necesita es el primero — lea la documentación de
[`mem`](/es/docs/stdlib/mem) y [Weft arena_pool](/es/docs/stdlib/net/weft/overview).

Si está construyendo una extensión del compilador, un analizador estático o
un pase de verificación que necesite razonar sobre valores tipados por región,
este módulo es su caja de herramientas.

## Cálculo de Tofte-Talpin — repaso de 30 segundos {#tofte-talpin-calculus-30-second-refresher}

Un cálculo de regiones otorga a cada asignación un *nombre* — una región — y
garantiza que las referencias nunca sobrevivan a su región. Originalmente
introducido por Tofte y Talpin (1997) para ML, es la base teórica
detrás del seguimiento de tiempos de vida de Verum.

```
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...usar x...
end   // la región ρ se desasigna aquí
```

El sistema de tipos necesita tres conceptos:

1. **Tiempos de vida** — nombres simbólicos para regiones (`ρ`, `σ`, …).
2. **Conjuntos de regiones** — las regiones de las que depende un tipo.
3. **Comprobación de escape** — una función que devuelve un valor con la región
   `ρ` debe llamarse desde un llamador cuyo ámbito incluya a `ρ`.

Este módulo le ofrece cada uno de ellos como tipos de datos de Verum.

---

## API {#api}

### Tiempos de vida y conjuntos de regiones {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// Una región abstracta — un tiempo de vida con nombre.
public type Lifetime is { name: Text };

/// Construye un tiempo de vida a partir de su nombre.
public fn region(name: Text) -> Lifetime;

/// Un conjunto de regiones — el ordenamiento determinista hace predecible
/// el hashing / la comparación.
public type LifetimeSet is { regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Entornos de tiempos de vida — «qué regiones están en el ámbito ahora mismo» {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Introduce una nueva región en el ámbito — modela la entrada a `letregion`.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Valores tipados por tiempo de vida {#lifetime-typed-values}

```verum
/// Un tipo emparejado con el conjunto de regiones del que depende.
/// `payload` es una representación imprimible ("List<Int>", "Tree"),
/// mantenida como Text porque este módulo es agnóstico al sistema de
/// tipos específico que se esté analizando.
public type LifetimeType is {
    payload: Text,
    regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Comprobación de escape — la puerta de solidez {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { region: Lifetime, returned_type: Text };

/// Devuelve Ok si y solo si cada región de la que depende el tipo está en
/// el entorno del llamador. Escape informa la región infractora y
/// el tipo que la sacaría fuera del ámbito.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

## Ejemplo rápido — modelado de una comprobación de escape `letregion` {#quick-example-modelling-a-letregion-escape-check}

```verum
mount core.security.regions.{
    region, region_set, region_env, region_type,
    check_no_escape, EscapeVerdict,
};

// El entorno del llamador contiene las regiones ρ y σ.
let env = region_env([
    region("ρ".into()),
    region("σ".into()),
]);

// El valor devuelto depende de la región τ — que NO está
// en el entorno del llamador.
let returned = region_type(
    "List<Int>".into(),
    region_set([region("τ".into())]),
);

match check_no_escape(returned, env) {
    EscapeVerdict.Ok =>
        print("safe: no escape"),
    EscapeVerdict.Escape { region: r, returned_type: t } =>
        print(f"ERROR: {t} would carry region {r.name} out of scope"),
}
// → ERROR: List<Int> would carry region τ out of scope
```

Combine `region_env_push` con `region_set_union` para modelar la entrada
y salida de ámbitos `letregion`, el conjunto de regiones de un tipo producto
(unión de las regiones de cada componente), etc.

---

## ¿Cuándo uso esto directamente? {#when-do-i-use-this-directly}

**Rara vez.** El código de aplicación no toca este módulo — usted usa
regiones a través de las construcciones del lenguaje `letregion` / `@lifetime`,
y el compilador llama internamente a `check_no_escape`.

Usos directos legítimos:

- **Escribir un pase de verificación** que razone sobre escapes de
  región — su pase calcula `LifetimeType`s y consulta
  `check_no_escape`.
- **Implementar un DSL** que incruste seguimiento de regiones en constructores de
  tipos personalizados.
- **Trabajo académico** — reproducir demostraciones de solidez de Tofte-Talpin
  en Verum.

Para la asignación cotidiana por ámbitos respaldada por arena, recurra a
[`core.mem.arena`](/es/docs/stdlib/mem) (el asignador real de puntero
incremental) o a [`core.net.weft.arena_pool`](/es/docs/stdlib/net/weft/overview)
(grupo de arenas por solicitud).

---

## Relación con CBGR y `@lifetime` {#relationship-to-cbgr-and-lifetime}

Verum cuenta con tres disciplinas de memoria complementarias:

| Disciplina | Costo por desreferencia | Garantía |
|---|---|---|
| [CBGR](/es/docs/language/cbgr) predeterminado | 1.2–1.7 ns (objetivo de diseño ≤ 15 ns) | Seguridad de referencias generacionales; maneja tiempos de vida heterogéneos |
| `@lifetime('r)` + regiones (este cálculo) | 0 ns | No escape en tiempo de compilación; tiempos de vida homogéneos |
| `&unsafe T` sin procesar | 0 ns | Seguridad bajo juramento del llamador; vía de escape |

El tiempo de ejecución nunca ve la región — la generación de código borra el cálculo
después de ejecutarse la comprobación de escape. Las regiones le ofrecen rendimiento de
puntero sin procesar **con** seguridad en tiempo de compilación, siempre que el
tiempo de vida de sus datos quepa en un ámbito.

En la práctica, las rutas por solicitud de Weft usan regiones; los objetos de negocio de
larga vida usan CBGR. Ambos interoperan.

---

## Perspectiva de seguridad — por qué las regiones viven en `core.security` {#security-angle-why-regions-live-in-core-security}

El cálculo sustenta la garantía en tiempo de compilación de que los datos sensibles
no pueden filtrarse *mediante la reutilización de memoria*:

1. **Borrado local al ámbito.** La arena de solicitud de Weft se reinicia al
   completar la solicitud; el cálculo de regiones demuestra que ninguna
   referencia a esa arena sobrevive más allá de la solicitud.
2. **Aislamiento.** Las referencias tipadas por región son *intransferibles a nivel
   de tipos* — un manejador no puede entregar un `&'req Token` a una
   tarea en segundo plano.
3. **Auditoría.** Cada parámetro tipado por región en la firma de una función
   es un contrato en tiempo de compilación sobre qué frontera de memoria
   respeta la función.

Piense en el cálculo de regiones como «la manifestación tipada del
ámbito de solicitud» — las arenas en tiempo de ejecución *implementan* los ámbitos, el cálculo
los *describe*.

---

## Disposición de archivos {#file-layout}

| Archivo | Función |
|---|---|
| `core/security/regions.vr` | Superficie del cálculo de Tofte-Talpin |

## Módulos relacionados {#related-modules}

- [`core.mem.arena`](/es/docs/stdlib/mem) — el asignador de puntero incremental
  en tiempo de ejecución que implementa regiones en memoria.
- [`core.net.weft.arena_pool`](/es/docs/stdlib/net/weft/overview) — grupo de arenas por
  solicitud sobre `GenerationalArena`.
- [`labels`](/es/docs/stdlib/security/labels) — etiquetas de clasificación en tiempo de
  ejecución y comparaciones explícitas de flujo, independientes de las regiones de memoria.
- [`language/cbgr`](/es/docs/language/cbgr) — el modelo de memoria
  predeterminado al que complementan las regiones.

## Referencias {#references}

- Tofte & Talpin, «Region-based memory management» (1997) — el
  artículo original.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, «Region-based
  memory management in Cyclone» (2002) — el sistema de regiones de Cyclone
  que influyó profundamente en el diseño de Verum.
- Tofte, Birkedal, Elsman, Hallenberg, «A retrospective on
  region-based memory management» (2004) — lecciones tras 30 años.
