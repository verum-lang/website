---
sidebar_position: 10
title: Seguridad de memoria (CBGR)
description: Construir una lista doblemente enlazada de tres maneras para comprender las referencias de Nivel 0, Nivel 1 y Nivel 2.
locale: "es"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "7d29e3f09f590e5c"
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
| 0     | `&T`            | 1.2–1.7 ns (objetivo de diseño ≤ 15 ns)   | Contador de generaciones CBGR     |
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
    value: T,
    next:  Maybe<Heap<Node<T>>>,
    prev:  Maybe<Heap<Node<T>>>,
};

public type DllT0<T> is {       // nivel 0 — &T estándar en todo el tipo
    head: Maybe<Heap<Node<T>>>,
    tail: Maybe<Heap<Node<T>>>,
    len:  Int,
};
```

Una lista doblemente enlazada tiene *dos* punteros por nodo (hacia delante y
hacia atrás): un ejemplo clásico donde la propiedad resulta ambigua.

## Paso 2 — Nivel 0: la DLL gestionada {#step-2-tier-0-the-managed-dll}

Implementa el tipo predeterminado `DllT0`:

```verum
// src/t0.vr
mount .self.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { head: Maybe.None, tail: Maybe.None, len: 0 }
    }

    public fn push_front(&mut self, value: T) {
        let new_node = Heap.new(Node {
            value,
            next: self.head.clone(),
            prev: Maybe.None,
        });

        if let Maybe.Some(old_head) = &self.head {
            old_head.as_mut().prev = Maybe.Some(new_node.clone());
        } else {
            self.tail = Maybe.Some(new_node.clone());
        }
        self.head = Maybe.Some(new_node);
        self.len += 1;
    }

    public fn iter(&self) -> impl Iterator<Item = &T> {
        gen{
            node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head.as_ref();
        while let Maybe.Some(n) = current {
            let node = n.as_ref();
            yield node;
            current = node.next.as_ref();
        }
    }
}
```

Ejecución:

```bash
$ verum run
```

Cada `&self` y cada `&Node<T>` en `node_iter` es una **referencia de
Nivel 0** — 1.2–1.7 ns por desreferencia. Para recorrer una DLL, esto está
muy bien: la comprobación generacional te protege frente a *use-after-free* y
mutaciones durante la iteración.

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
public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for &v in list.iter() {
        total += v;
    }
    total
}
```

`&checked DllT0<Int>` obliga al compilador a demostrar que la referencia
no puede escapar. Si el análisis de escape falla, se espera que la compilación
falle con un diagnóstico — la transcripción de esta página para ese caso fue
eliminada en lugar de corregirse: cada transcripción `error[V####]: ...
--> file:line:col` revisada en otras partes de este sitio
resultó tener una forma inventada (la salida real de `verum verify` es un
informe por función con un contraejemplo sin formato, no un diagnóstico
anclado al código fuente — consulta [tooling → LSP](/es/docs/tooling/lsp#diagnostics) para ver un
ejemplo capturado), y este caso concreto no fue reproducido de forma
independiente antes de detectar ese patrón.

## Paso 4 — Nivel 2: `&unsafe` para la ruta sin envoltorios {#step-4-tier-2-unsafe-for-the-raw-path}

Para una implementación de DLL que compile a una estructura compatible con la ABI de C,
desciende al Nivel 2:

```verum
// src/t2.vr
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
        Self { head: null_mut(), tail: null_mut(), len: 0 }
    }

    // SAFETY: `value` debe ser válido para lectura; se invoca solo en modo de acceso
    //         exclusivo; no existen referencias externas a `self.head`.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let new_node: *mut RawNode<T> = alloc(layout) as *mut _;
        *new_node = RawNode { value, next: self.head, prev: null_mut() };

        if !self.head.is_null() {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}
```

Las referencias `&unsafe mut` no realizan comprobaciones en tiempo de ejecución. Toda
desreferencia debe estar dentro de un bloque `unsafe`, y documentas la
invariante de seguridad con comentarios `// SAFETY:`.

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

Configura tres compilaciones:

```toml
# verum.toml
[profile.managed]
runtime.cbgr_mode = "managed"     # todas las refs permanecen en Nivel 0

[profile.checked]
runtime.cbgr_mode = "checked"     # promocionar agresivamente

[profile.mixed]
runtime.cbgr_mode = "mixed"       # predeterminado
```

```bash
$ verum build --profile managed --release
$ verum bench
   dll-push-front/managed  11.8 ns/op
   dll-push-front/mixed     7.4 ns/op
   dll-push-front/checked   4.2 ns/op
```

Las cifras anteriores corresponden a `push_front` completo, no a una comprobación
de referencia aislada — esta cuesta 1.2–1.7 ns, y 15 ns
es el TECHO de diseño más que el costo real. El perfil `managed` siempre
ejecuta la comprobación; `mixed` elimina
la comprobación donde es demostrablemente segura (el predeterminado); `checked` obliga al
compilador a demostrar segura cada `&T` o fallar.

## Lo que has aprendido {#what-you-learned}

- **Nivel 0** (`&T`) es el predeterminado: una comprobación de seguridad de 1.2–1.7 ns,
  adecuada para todo por defecto.
- **Nivel 1** (`&checked T`) es aquello a lo que **compila** el Nivel 0 cuando
  el análisis de escape tiene éxito. Usa la forma explícita cuando quieras
  garantizar que la firma de una función tiene costo cero.
- **Nivel 2** (`&unsafe T`) es para FFI y código de bajo nivel que asume
  su propia obligación de demostración de seguridad.
- El **paso CBGR** del compilador promociona donde es seguro e informa del
  resultado mediante `verum analyze --escape`.
- El campo `[runtime].cbgr_mode` del manifiesto te permite elegir la
  política por perfil.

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
- **[cookbook/arenas](/es/docs/cookbook/arenas)** — arenas tipadas, la
  alternativa habitual a las DLL.
- **[cookbook/shared-ownership](/es/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.
