---
sidebar_position: 13
title: "regions — cálculo de regiones de Tofte-Talpin"
description: "Tipos de datos algebraicos y funciones de comprobación de escape para modelar regiones de Tofte-Talpin, entornos de tiempo de vida y conjuntos de regiones."
status: partial
status_detail: "Anillo 5 (dominio). core-tests/security/regions pasa bajo el intérprete; las arenas generacionales en tiempo de ejecución residen en core.mem.arena, y la paridad con AOT nativo se sigue por separado."
locale: "es"
canonicalId: "stdlib/security/regions"
canonicalSha256: "fd5b0fb16dc1ee2c"
slug: "/es/docs/stdlib/security/regions"
---

# `core.security.regions` — cálculo de regiones {#core-security-regions-region-calculus}

**Anillo 5 (`domain`) — Modelo algebraico del cálculo de regiones de Tofte-Talpin**

## ¿Qué es realmente este módulo? {#what-is-this-module-really}

Este módulo **no** es un asignador de regiones en tiempo de ejecución y **no** es
un pase automático del compilador. Es un **conjunto de herramientas algebraico**
independiente de tipos de datos ordinarios de Verum y funciones puras que le permiten
*modelar* tiempos de vida de Tofte-Talpin, conjuntos de regiones, entornos de tiempo
de vida y la comprobación de solidez de escape de forma programática.

El asignador real de puntero incremental en tiempo de ejecución vive en
**[`core.mem.arena`](/es/docs/stdlib/mem)** (`GenerationalArena`), y el grupo de
arenas por solicitud de Weft vive en
[`core.net.weft.arena_pool`](/es/docs/stdlib/net/weft/overview) (`ArenaPool`).
`core.security.regions` es el modelo algebraico complementario — útil para análisis,
pruebas, DSL y herramientas personalizadas de verificación que razonan sobre
conjuntos de regiones como valores explícitos.

### Dos cosas que reciben el nombre de «regiones» {#two-things-that-both-get-called-regions}

| Concepto | Dónde | Qué es |
|---|---|---|
| **Arena generacional en tiempo de ejecución** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | Un asignador de puntero incremental activo con invalidación masiva en O(1) mediante incremento de generación. Usado en tiempo de ejecución. |
| **Modelo de cálculo de regiones** | `core.security.regions` (este módulo) | Álgebra de Tofte-Talpin como tipos de datos ordinarios en tiempo de ejecución: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict` y `check_no_escape`. |

Si está escribiendo código de aplicación ordinario y desea un ámbito
asignado en arena, utilice los asignadores en tiempo de ejecución de
[`core.mem.arena`](/es/docs/stdlib/mem) o
[`arena_pool` de Weft](/es/docs/stdlib/net/weft/overview).

Si está construyendo un analizador estático, un DSL o un banco de pruebas que
modele valores tipados por región y compruebe condiciones de escape de forma explícita,
este módulo proporciona esas estructuras de datos.

## Inicio rápido {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // El entorno del llamador comienza con las regiones ρ y σ, y luego entra en la región interna τ.
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // Un valor compuesto depende tanto de ρ como de τ.
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // Seguro dentro de inner_env (τ sigue viva), pero rechazado al devolverse a outer_env.
    let val = region_type("List<Int>", combined);
    assert(check_no_escape(val, inner_env) is EscapeVerdict.Ok);

    let outer_check = region_env([region("ρ"), region("σ")]);
    let escaped = region_type("List<Int>", region_set([region("τ")]));
    match check_no_escape(escaped, outer_check) {
        EscapeVerdict.Ok => panic("expected escape rejection"),
        EscapeVerdict.Escape { region: _, returned_type } => {
            assert_eq(returned_type, "List<Int>");
            print(f"escape blocked for {returned_type}\n");
        }
    }
}
```

## Cálculo de Tofte-Talpin — repaso de 30 segundos {#tofte-talpin-calculus-30-second-refresher}

En un cálculo de regiones, cada asignación se etiqueta con un nombre de *región*
y las referencias nunca pueden sobrevivir a la región propietaria de su destino.
Introducido originalmente por Tofte y Talpin (1997) para ML, el cálculo clásico
se centra en tres conceptos:

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // region ρ is deallocated here
```

1. **Tiempos de vida** — nombres simbólicos para regiones (`ρ`, `σ`, …).
2. **Conjuntos de regiones** — las regiones de las que depende un tipo.
3. **Comprobación de escape** — un valor devuelto cuyo tipo depende de la región `ρ`
   solo es válido cuando el entorno del llamador incluye a `ρ`.

`core.security.regions` representa cada uno de estos conceptos como tipos ordinarios
de Verum. El propio Verum **no** expone una sintaxis `letregion` ni un pase de
regiones `@lifetime` aplicado por el compilador; las llamadas a `check_no_escape`
son llamadas explícitas de biblioteca que realiza su código de análisis.

---

## API {#api}

Los cuatro tipos de registro (`Lifetime`, `LifetimeSet`, `LifetimeEnv` y
`LifetimeType`) y `EscapeVerdict.Escape` exponen sus campos como `public`,
junto con los constructores y ayudantes de operaciones de conjuntos a continuación.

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
public type Lifetime is { public name: Text };

/// Construye un tiempo de vida a partir de su nombre.
public fn region(name: Text) -> Lifetime;

/// Un conjunto de regiones respaldado por un List<Lifetime>.
/// `region_set_union` y `region_env_push` conservan el orden de inserción y deduplican por nombre.
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Entornos de tiempos de vida — «qué regiones están en el ámbito ahora mismo» {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Introduce una nueva región en el ámbito — modela la entrada a un ámbito de región.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Valores tipados por tiempo de vida {#lifetime-typed-values}

```verum
/// Un tipo emparejado con el conjunto de regiones del que depende.
/// `payload` es una representación imprimible ("List<Int>", "Tree"),
/// mantenida como Text para que el modelo sea agnóstico al sistema de
/// tipos analizado.
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Comprobación de escape — la puerta de solidez {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// Devuelve Ok si y solo si cada región de la que depende el tipo está en
/// el entorno del llamador. Escape informa la región infractora y
/// el tipo que la sacaría fuera del ámbito.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

Combine `region_env_push` con `region_set_union` (como se muestra en [Inicio rápido](#quick-start)) para modelar la entrada y salida de ámbitos anidados, o calcule el conjunto de regiones de un tipo producto como la unión de los conjuntos de regiones de sus componentes.

---

## ¿Cuándo uso esto directamente? {#when-do-i-use-this-directly}

El código de aplicación rara vez llama directamente a `core.security.regions`.
Los usos directos legítimos incluyen:

- **Escribir una herramienta de análisis o verificación** que modele escapes de
  región — calcule valores `LifetimeType` y consulte `check_no_escape`.
- **Implementar un DSL** que rastree ámbitos de regiones abstractas en el espacio
  de usuario.
- **Trabajo educativo o de métodos formales** — experimentar con predicados de
  escape de Tofte-Talpin en Verum.

Para la asignación cotidiana por ámbitos respaldada por arena, utilice
[`core.mem.arena`](/es/docs/stdlib/mem) (`GenerationalArena`) o
[`core.net.weft.arena_pool`](/es/docs/stdlib/net/weft/overview)
(`ArenaPool`).

---

## Relación con CBGR y las arenas de memoria {#relationship-to-cbgr-and-memory-arenas}

Las disciplinas activas de seguridad de memoria de Verum son los tres niveles de
referencias de CBGR más las arenas generacionales en tiempo de ejecución — independientes
de este módulo algebraico:

| Mecanismo | Costo por desreferencia | Garantía |
|---|---|---|
| [CBGR](/es/docs/language/cbgr) predeterminado (`&T`) | < 15 ns de presupuesto de diseño (típicamente 1–2 ns) | Seguridad de generación+época en tiempo de ejecución entre tiempos de vida arbitrarios |
| `&checked T` promovida | 0 ns | No escape en tiempo de compilación demostrado por el análisis de escape |
| `&unsafe T` sin procesar | 0 ns | Seguridad bajo juramento del llamador; vía de escape explícita |
| `core.mem.arena.GenerationalArena` | Reinicio masivo en O(1) | Arena de puntero incremental con comprobación generacional en tiempo de ejecución |
| `core.security.regions` (este módulo) | Llamada explícita | Modelo de datos de Tofte-Talpin a nivel de biblioteca; no se aplica implícitamente por el compilador |

Los tokens de tiempo de vida como `'a` se analizan sintácticamente en las firmas de
funciones por legibilidad o migración, pero el compilador los descarta y no
activan la comprobación de regiones. No confíe únicamente en la sintaxis de tiempos
de vida ni en los tipos de `core.security.regions` para prevenir referencias colgantes:
confíe en `&T`, `&checked T` y las arenas generacionales.

---

## Perspectiva de seguridad — por qué las regiones viven en `core.security` {#security-angle-why-regions-live-in-core-security}

Las arenas con ámbito y el razonamiento sobre escapes abordan una clase recurrente
de fugas por reutilización de memoria:

1. **Borrado local al ámbito.** Reiniciar una `GenerationalArena` por solicitud
   avanza su generación de modo que los manejadores obsoletos fallan las comprobaciones
   de generación en lugar de leer la memoria de otra solicitud.
2. **Modelado explícito de escapes.** Las herramientas construidas sobre `core.security.regions`
   pueden comprobar si un valor etiquetado con regiones con ámbito de solicitud
   cruzaría hacia un entorno de mayor duración antes de admitir el flujo.
3. **Separación clara de responsabilidades.** Las arenas en tiempo de ejecución realizan
   la asignación y la invalidación; `core.security.regions` proporciona el predicado
   abstracto de escape junto con [`core.security.labels`](/es/docs/stdlib/security/labels).

---

## Disposición de archivos {#file-layout}

| Archivo | Función |
|---|---|
| `core/security/regions.vr` | Modelo algebraico de Tofte-Talpin (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, `check_no_escape`) |

## Módulos relacionados {#related-modules}

- [`core.mem.arena`](/es/docs/stdlib/mem) — el asignador de puntero incremental
  en tiempo de ejecución (`GenerationalArena`).
- [`core.net.weft.arena_pool`](/es/docs/stdlib/net/weft/overview) — grupo de arenas por
  solicitud sobre `GenerationalArena`.
- [`labels`](/es/docs/stdlib/security/labels) — etiquetas de clasificación en tiempo de
  ejecución y comparaciones explícitas de flujo, independientes de las regiones de memoria.
- [`language/cbgr`](/es/docs/language/cbgr) — el modelo de seguridad de referencias
  de tres niveles.

## Referencias {#references}

- Tofte & Talpin, «Region-based memory management» (1997) — el
  artículo original.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, «Region-based
  memory management in Cyclone» (2002) — el sistema de regiones de Cyclone.
- Tofte, Birkedal, Elsman, Hallenberg, «A retrospective on
  region-based memory management» (2004).
