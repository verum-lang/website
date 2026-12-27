---
title: "Shared<T> y ruptura de ciclos con Weak<T>"
description: "Montículo multipropietario, conteo de referencias y ruptura de ciclos sin fugas."
locale: "es"
canonicalId: "cookbook/shared-ownership"
canonicalSha256: "7f4988af211e5d55"
slug: "/es/docs/cookbook/shared-ownership"
---

# `Shared<T>` + `Weak<T>` {#shared-weak}

`Heap<T>` representa propiedad única; `Shared<T>` representa múltiples
propietarios mediante conteo atómico de referencias. `Weak<T>` rompe ciclos.

## Inicio rápido {#quick-start}

Muta un `Shared<Int>` de propiedad única en su lugar mediante `get_mut()`, luego
clónalo para compartir la propiedad de solo lectura entre varios manejadores y
observa `strong_count()`:

```verum
fn main() {
    let mut s: Shared<Int> = Shared.new(42);
    assert_eq(s.strong_count(), 1);
    *s.get_mut().unwrap() += 1;
    assert_eq(*s, 43);

    let copy1 = s.clone();
    let copy2 = s.clone();
    assert_eq(s.strong_count(), 3);
    assert_eq(*copy1, 43);
    assert_eq(*copy2, 43);
    print(f"shared ok: count={s.strong_count()}, val={*s}");
}
```

### Cuándo recurrir a `Shared` {#when-to-reach-for-shared}

- Varias tareas necesitan los mismos datos.
- Quieres que los datos se liberen automáticamente cuando nadie los referencie.
- No puedes (o no quieres) imponer un único propietario.

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // sube el conteo fuerte a 2
let copy2 = config.clone();        // 3
config.strong_count();            // -> 3
```

Todos los clones apuntan a la misma carga útil. El último propietario fuerte
libera la carga útil. Los manejadores débiles pueden sobrevivirla y retener la
asignación utilizada para los contadores de referencias.

### Acceso exclusivo con `get_mut` {#exclusive-access-with-getmut}

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

Usa `borrow()` (o `get()`) para una lectura compartida. Una escritura mediante
`get_mut()` requiere un manejador mutable, un único propietario fuerte y cero
manejadores débiles. `is_unique()` comprueba únicamente el conteo fuerte.

Internamente en `core/base/memory.vr`, `get_mut()` adquiere un estado de bloqueo
atómico sobre la palabra del contador débil (`WEAK_COUNT_LOCKED`) mediante
*compare-and-swap* mientras comprueba `strong_count == 1`, serializándose frente
a llamadas concurrentes a `downgrade()`. Para mutación con copia al escribir
cuando `T: Clone`, usa `make_unique()`; para extraer `T` cuando eres el último
propietario fuerte, usa `try_unwrap()`. Para un valor actualizado
concurrentemente por varias tareas, comparte en su lugar un contador atómico o
un contenedor sincronizado.

### Los ciclos provocan fugas sin `Weak` {#cycles-leak-without-weak}

Hijos que apuntan a padres mediante `Shared` crean un ciclo de referencias que
ARC no puede romper:

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// El padre posee al hijo; el hijo posee al padre. Ningún contador llega a 0.
// Fuga de memoria.
```

### Romper con `Weak` {#break-with-weak}

Este boceto de declaración muestra aristas hijas con propiedad y enlaces al
padre débiles:

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // sin propiedad
    children: List<Shared<Node>>,
};

implement Node {
    fn new(value: Int) -> Shared<Node> {
        Shared.new(Node { value, parent: Maybe.None, children: List.new() })
    }

    fn parent(&self) -> Maybe<Shared<Node>> {
        self.parent.as_ref().and_then(Weak.upgrade)
    }
}
```

Actualizar un nodo compartido necesita una API explícita de mutación. La
topología de propiedad anterior no hace válida la mutación a través de un
manejador clonado; `clone().get_mut().unwrap()` no puede establecer acceso único
mientras el manejador fuerte original siga vivo.

- `s.downgrade() -> Weak<T>` — crea un manejador sin propiedad.
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — devuelve `Some` si el destino
  sigue vivo; `None` si se liberó el último `Shared`.
- `Weak` no mantiene viva la asignación; los ciclos que solo involucran
  `Shared` + `Weak` se liberan correctamente.

### Casos habituales {#typical-cases}

| Relación | Patrón |
|---|---|
| Árbol (los padres poseen a los hijos) | padres `Shared`, puntero inverso `Weak` en hijos |
| Observador | el sujeto guarda `List<Weak<Observer>>`; los observadores guardan `Shared<Subject>` (o nada) |
| Caché con referencias débiles a valores cargados | `Map<Key, Weak<Value>>` |
| Grafo con nodos compartidos | `Shared<Mutex<GraphData>>` — datos centrales, evita los ciclos por completo |

### Inspección de contadores {#count-inspection}

```verum
let strong = s.strong_count();      // número actual de clones Shared
let weak = s.weak_count();          // número actual de clones Weak
```

### Seguridad entre hilos {#thread-safety}

- `Shared<T>` es `Send` y `Sync` cuando `T: Send + Sync`.
- Clonar y liberar es atómico.
- **La mutación interior sigue necesitando sincronización** — envuelve en
  `Mutex<T>` / `RwLock<T>` o usa tipos atómicos (`AtomicInt`, `AtomicU64`,
  `AtomicBool`, `AtomicPtr<T>`) para escrituras multitarea.

### Trampa: construir un ciclo accidentalmente {#pitfall-accidentally-constructing-a-cycle}

Audita siempre *ambas direcciones*: si un `Shared<Parent>` guarda un
`List<Shared<Child>>` y `Shared<Child>` guarda un `Shared<Parent>`, tienes un
ciclo. Una de las dos flechas **debe** ser `Weak`.

### ¿Por qué no hay un `Rc<T>` monohilo separado? {#why-no-separate-single-threaded-rc}

Verum expone un único manejador con conteo de referencias, `Shared<T>`, con
contadores atómicos. El coste es un *atomic-fetch-add* en `.clone()` y un
*atomic-fetch-sub* al liberar — típicamente 1–2 ns en CPUs modernas, y las
operaciones atómicas sin contención en la misma línea de caché son casi
gratuitas en relación con el tráfico de memoria circundante.

Para el caso poco frecuente en que el coste atómico importe en un bucle
monohilo ajustado, prefiere las alternativas en línea: pasa referencias `&T`,
mantén la propiedad detrás de un `Heap<T>` padre o usa `Cow.Borrowed`. El
modelo de costes queda entonces explícito en el límite del tipo en lugar de
oculto detrás de un tipo paralelo con conteo de referencias.

### Véase también {#see-also}

- **[base → memory](/es/docs/stdlib/base#heap-shared-cow-pin)** —
  `Heap`, `Shared`, `Weak`.
- **[mem](/es/docs/stdlib/mem#shared-atomically-ref-counted)** —
  detalles de implementación.
- **[Estado compartido](/es/docs/cookbook/shared-state)** — patrones de mutación
  multitarea.
