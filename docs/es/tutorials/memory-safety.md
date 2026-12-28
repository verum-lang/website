---
sidebar_position: 10
title: Seguridad de memoria (CBGR)
description: Construir una lista doblemente enlazada de tres maneras para comprender las referencias de Nivel 0, Nivel 1 y Nivel 2.
locale: "es"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
slug: "/es/docs/tutorials/memory-safety"
---

# Tutorial: Seguridad de memoria con CBGR {#tutorial-memory-safety-with-cbgr}

CBGR — referencias generacionales basadas en capacidades (Capability-Based Generational References) — es el sistema de seguridad
de memoria de Verum. En lugar de un único modelo de propiedad (como Rust) o un
recolector de basura (como Go), CBGR ofrece **tres niveles de referencia**
con distintos compromisos entre costo y seguridad.

Este tutorial recorre un pequeño proyecto: **una lista doblemente enlazada
(DLL)** implementada de tres maneras, una por cada nivel. Al final verás
cuándo resulta apropiado cada nivel y cómo el compilador promociona entre
ellos de forma automática.

**Tiempo: 45 minutos.**

**Requisitos previos:** [Hola, Mundo](/es/docs/getting-started/hello-world),
familiaridad básica con `&T`.

## Los niveles de referencia de un vistazo {#the-reference-tiers-at-a-glance}

| Nivel | Sintaxis        | Costo en tiempo de ejecución              | Invariante garantizada por        |
|-------|-----------------|-------------------------------------------|-----------------------------------|
| 0     | `&T`            | objetivo de diseño < 15 ns                | Contador de generaciones CBGR     |
| 1     | `&checked T`    | 0 ns                                      | Análisis de escape del compilador |
| 2     | `&unsafe T`     | 0 ns                                      | Tú, con `// SAFETY: …`            |

Consulta [language/references](/es/docs/language/references) para ver la
referencia normativa.

## Paso 1 — Configurar el proyecto {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

Crea `src/lib.vr`:

```verum
public type Node<T> is {
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // nivel 0 — &T estándar en todo el tipo
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

Una lista doblemente enlazada tiene *dos* enlaces por nodo (hacia delante y
hacia atrás): un ejemplo clásico donde los grafos de punteros con un único
propietario resultan incómodos. Almacenar los nodos en una `List<Node<T>>` de
respaldo con enlaces por índice mantiene la propiedad única y sin ambigüedades,
mientras cada recorrido entrega referencias estándar de Nivel 0 `&Node<T>` y
`&T`.

## Paso 2 — Nivel 0: la DLL gestionada {#step-2-tier-0-the-managed-dll}

Implementa el tipo predeterminado `DllT0` en `src/t0.vr`:

```verum
// src/t0.vr
mount cog.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { nodes: List.new(), head: Maybe.None, tail: Maybe.None }
    }

    public fn len(&self) -> Int {
        self.nodes.len()
    }

    public fn push_front(&mut self, value: T) {
        let idx = self.nodes.len();
        self.nodes.push(Node {
            value,
            next: self.head,
            prev: Maybe.None,
        });

        match self.head {
            Maybe.Some(old_head) => {
                self.nodes[old_head].prev = Maybe.Some(idx);
            }
            Maybe.None => {
                self.tail = Maybe.Some(idx);
            }
        }
        self.head = Maybe.Some(idx);
    }

    public fn iter(&self) -> implement Iterator<Item = &T> {
        gen{
            &node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head;
        while let Maybe.Some(idx) = current {
            let node = &self.nodes[idx];
            yield node;
            current = node.next;
        }
    }
}
```

Conecta los módulos en `src/main.vr` para que el proyecto compile y se ejecute:

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;

fn sum(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}

fn main() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(10);
    list.push_front(20);
    list.push_front(30);
    print(f"len = {list.len()}, sum = {sum(&list)}");
}
```

Ejecución:

```bash
$ verum run
len = 3, sum = 60
```

Cada `&self` y cada `&Node<T>` en `node_iter` es una **referencia de
Nivel 0**, protegida por una comprobación CBGR de generación y época (con un
objetivo de diseño < 15 ns). Para recorrer una DLL, esto te protege frente a
*use-after-free* e invalidación sin necesidad de anotaciones manuales de tiempo
de vida.

### Inspeccionar el código generado {#check-the-generated-code}

```bash
$ verum analyze --escape
  -> Promotion Opportunities:
  -> push_front (main.vr)
    1 of 2 refs promoted to &checked T (0ns)
    Promotion rate: 50.0%
  -> sum (main.vr)
    1 of 3 refs promoted to &checked T (0ns)
    Promotion rate: 33.3%

  ! References Kept at Tier 0 (~1.5ns CBGR):
  ! sum (main.vr)
    2 ref(s) at Tier 0
      - Escapes scope: 2
```

Cada referencia que el análisis puede demostrar local se **promociona a Nivel 1**
sin costo alguno; las que mantiene en Nivel 0 incluyen la razón por la que no pudo
hacerlo — aquí, escapan del ámbito. El informe es por función, y se ejecuta
sobre un proyecto, no sobre un archivo individual.

## Paso 3 — Nivel 1: `&checked` explícito {#step-3-tier-1-explicit-checked}

A veces quieres afirmar el Nivel 1 explícitamente, para hacer visible el
análisis de escape:

```verum
// src/t1.vr
mount cog.lib.DllT0;
mount cog.t0.*;

public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}
```

`&checked DllT0<Int>` exige que el análisis de escape del compilador demuestre
que la referencia no puede escapar de su ámbito. Si el análisis de escape no
puede demostrar la localidad, la compilación falla con un diagnóstico; ejecuta
`verum analyze --escape` para inspeccionar por qué una referencia permaneció en
Nivel 0.

## Paso 4 — Nivel 2: `&unsafe` y punteros en crudo para la ruta de ABI de C {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

Para una disposición de DLL que compile a una estructura compatible con la ABI
de C, desciende a punteros en crudo (`*mut T`) y referencias de Nivel 2
`&unsafe`:

```verum
// src/t2.vr
mount core.base.protocols.Drop;
mount core.intrinsics.memory.{null_ptr_mut, ptr_is_null, ptr_read, ptr_write};
mount core.mem.{Layout, cbgr_alloc, cbgr_dealloc};

@repr(C)
public type RawNode<T> is {
    value: T,
    next:  *mut RawNode<T>,
    prev:  *mut RawNode<T>,
};

@repr(C)
public type RawDll<T> is {
    head: *mut RawNode<T>,
    tail: *mut RawNode<T>,
    len:  Int,
};

implement<T> RawDll<T> {
    public fn new() -> Self {
        Self {
            head: null_ptr_mut<RawNode<T>>(),
            tail: null_ptr_mut<RawNode<T>>(),
            len: 0,
        }
    }

    public fn len(&self) -> Int {
        self.len
    }

    // SAFETY: se invoca con acceso exclusivo a `self`; ningún puntero externo
    //         aliasa `self.head`; los nodos asignados se reclaman en `Drop` vía `cbgr_dealloc`.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let (raw, _, _) = cbgr_alloc(layout.size(), layout.align()).unwrap();
        let new_node: *mut RawNode<T> = raw as *mut RawNode<T>;
        ptr_write(new_node, RawNode {
            value,
            next: self.head,
            prev: null_ptr_mut<RawNode<T>>(),
        });

        if !ptr_is_null(self.head as *const RawNode<T>) {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}

implement<T> Drop for RawDll<T> {
    fn drop(&mut self) {
        let mut cur = self.head;
        while !ptr_is_null(cur as *const RawNode<T>) {
            // SAFETY: cada nodo de la lista fue asignado mediante `cbgr_alloc` e
            //         inicializado con `ptr_write`; `RawDll` posee cada nodo de forma
            //         exclusiva, por lo que leerlo ejecuta el destructor de `T` antes
            //         de liberar el bloque de respaldo con `cbgr_dealloc`.
            unsafe {
                let node = ptr_read(cur as *const RawNode<T>);
                let next = node.next;
                let _ = cbgr_dealloc(cur as &unsafe Byte);
                cur = next;
            }
        }
        self.head = null_ptr_mut<RawNode<T>>();
        self.tail = null_ptr_mut<RawNode<T>>();
        self.len = 0;
    }
}
```

Las referencias de Nivel 2 `&unsafe T` / `&unsafe mut T` y los punteros en crudo
`*const T` / `*mut T` no realizan ninguna comprobación CBGR en tiempo de
ejecución. Toda desreferencia exige un bloque `unsafe` o una `unsafe fn`, y
documentas la invariante de seguridad con comentarios `// SAFETY:`.

Usa Nivel 2 cuando:

- Necesites una disposición de memoria específica (`@repr(C)`) para FFI.
- Estés implementando una estructura de datos de bajo nivel (p. ej., una cola
  libre de bloqueos) donde la comprobación de CBGR es precisamente lo que intentas *reemplazar*.
- Seas responsable de la demostración de seguridad y puedas articularla.

## Paso 5 — Cuándo promociona el compilador automáticamente {#step-5-when-the-compiler-promotes-automatically}

El paso CBGR de Verum ejecuta análisis de escape sobre cada `&T`. Si la
referencia no puede escapar del ámbito de su función contenedora, se
promociona silenciosamente a Nivel 1:

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // automáticamente Nivel 1
    *r
}                            // r no puede escapar — 0 ns
```

frente a:

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // escapa — pero mediante movimiento, no préstamo
}
```

o:

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // RECHAZADO — &x escapa, x se destruye
}                            // el compilador detecta esto
```

El compilador imprime los motivos de promoción o rechazo mediante
`verum analyze --escape`.

## Paso 6 — Compilar y medir rendimiento {#step-6-build-and-benchmark}

Conecta los tres niveles en `src/main.vr` junto con una prueba unitaria y un
benchmark para que `verum run`, `verum test` y `verum bench` ejerciten el
Nivel 0, el Nivel 1 (`sum_t1`) y el Nivel 2 (`RawDll`):

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;
mount cog.t1.sum_t1;
mount cog.t2.RawDll;

fn sum_t0(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() { total += *v; }
    total
}

fn main() {
    let mut managed: DllT0<Int> = DllT0.new();
    managed.push_front(10);
    managed.push_front(20);
    managed.push_front(30);

    let mut raw: RawDll<Int> = RawDll.new();
    // SAFETY: `raw` pertenece exclusivamente a `main`; `Drop` reclama los nodos.
    unsafe { raw.push_front(10); raw.push_front(20); raw.push_front(30); }

    print(f"t0={sum_t0(&managed)}, t1={sum_t1(&checked managed)}, t2_len={raw.len()}");
}

@test
fn all_three_tiers_agree() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(7);
    list.push_front(35);
    assert_eq(sum_t0(&list), 42);
    assert_eq(sum_t1(&checked list), 42);
}

@bench
fn bench_sum_dll() {
    let mut list: DllT0<Int> = DllT0.new();
    for i in 0..1_000 { list.push_front(i); }
    let _ = sum_t0(&list);
}
```

Configura la política CBGR del proyecto en `verum.toml` bajo `[runtime]`, o
anúlala desde la CLI con `--refs` / `--cbgr`:

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

Compara los tres modos seguros con `verum build` y `verum bench`:

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` mantiene cada `&T` en Nivel 0 con validación CBGR en tiempo de
  ejecución (diseñada con un techo de comprobación < 15 ns).
- `mixed` (el valor predeterminado) promociona automáticamente a Nivel 1
  (`0 ns`) las referencias que se demuestran sin escape, manteniendo en Nivel 0
  las referencias que escapan.
- `checked` exige que el análisis de escape demuestre segura cada `&T` en
  tiempo de compilación y rechaza las referencias que no puedan promocionarse.

## Lo que has aprendido {#what-you-learned}

- **Nivel 0** (`&T`) es el predeterminado: validación CBGR de generación y
  época en tiempo de ejecución (objetivo de diseño < 15 ns), adecuada para
  código general sin anotaciones manuales de tiempo de vida.
- **Nivel 1** (`&checked T`) es aquello a lo que **compila** el Nivel 0 cuando
  el análisis de escape tiene éxito. Usa la forma explícita cuando quieras
  garantizar que la firma de una función tiene costo cero.
- **Nivel 2** (`&unsafe T`) y los punteros en crudo (`*const T` / `*mut T`) son
  para FFI y código de bajo nivel que asume su propia demostración de seguridad.
- El **paso CBGR** del compilador promociona donde es seguro e informa del
  resultado mediante `verum analyze --escape`.
- El campo `[runtime].cbgr_mode` del manifiesto y los indicadores de CLI
  `--refs` / `--cbgr` seleccionan la política para cada compilación o ejecución
  de benchmark.

## Lecturas adicionales {#further-reading}

- **[language/memory-model](/es/docs/language/memory-model)** — el modelo
  de propiedad.
- **[language/references](/es/docs/language/references)** — la gramática y
  semántica completas de las referencias.
- **[language/cbgr](/es/docs/language/cbgr)** — el mecanismo CBGR.
- **[architecture/cbgr-internals](/es/docs/architecture/cbgr-internals)** —
  disposición de `ThinRef` / `FatRef`, semántica del contador de generaciones.
- **[cookbook/references](/es/docs/cookbook/references)** — recetas orientadas
  a tareas sobre referencias.
- **[cookbook/arenas](/es/docs/cookbook/arenas)** — arenas lineales sobre bytes
  con crecimiento por bloques fijos y reinicio generacional en O(1), una
  alternativa a la asignación en el montón por nodo.
- **[cookbook/shared-ownership](/es/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.
