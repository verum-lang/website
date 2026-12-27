---
sidebar_position: 7
title: Glosario
description: "Documentación de Verum: Glosario."
locale: "es"
canonicalId: "reference/glossary"
canonicalSha256: "5308b8cb49b0c233"
slug: "/es/docs/reference/glossary"
---

# Glosario {#glossary}

Términos que aparecen a lo largo de la documentación de Verum, con sus
significados precisos.

## Inicio rápido {#quick-start}

Vea cuatro términos fundamentales de Verum juntos en un fragmento ejecutable: un tipo
de refinamiento (`Score`), un tipo suma (`Outcome`), prueba de patrones (`is`) y un
evaluador puro:

```verum
type Score is Int { 0 <= self && self <= 100 };

type Outcome is Pass(Score) | Retry;

fn evaluate(raw: Score) -> Outcome {
    if raw >= 60 { Outcome.Pass(raw) } else { Outcome.Retry }
}

fn main() {
    let s: Score = 88;
    assert(evaluate(s) is Outcome.Pass(_));
    let low: Score = 40;
    assert(evaluate(low) is Outcome.Retry);
    print(f"glossary ok: score={s}");
}
```

## A {#a}

**Tipo afín** — Un tipo cuyos valores pueden usarse como máximo una vez; el
compilador prohíbe la duplicación, pero permite descartarlos. Se declara con
`type affine T is ...`.

**AOT** — Compilación anticipada (*Ahead-of-Time*). El backend LLVM de Verum que
produce binarios nativos. Nivel 1 del modelo de ejecución de dos niveles.

**Aliasing** — Múltiples referencias al mismo valor. Reglas de Verum:
cualquier cantidad de referencias inmutables (`&T`), o exactamente una mutable (`&mut T`).

**Atributo** — Una anotación en tiempo de compilación escrita con el prefijo `@`,
como `@derive(Clone)` o `@verify(formal)`.

## C {#c}

**Capacidad** — (1) En el sistema de contextos, una dependencia o permiso
en tiempo de ejecución declarado (como `Database` o `Database with [Read]`)
proporcionado mediante `provide` y solicitado mediante `using [...]`. (2) En CBGR,
uno de los ocho bits que indican las operaciones permitidas de una referencia
(`READ`, `WRITE`, `EXECUTE`, `DELEGATE`, `REVOKE`, `BORROWED`, `MUTABLE`,
`NO_ESCAPE`), sujeto a atenuación monótona.

**CBGR** — Referencias generacionales basadas en capacidades (*Capability-Based Generational References*).
El mecanismo de seguridad de memoria predeterminado de Verum, cuyo objetivo es una
sobrecarga en tiempo de ejecución de `< 15 ns` por desreferencia.

**Cog** — Un paquete de Verum. Archivo distribuible que contiene VBC,
metadatos y certificados de prueba opcionales.

**Propiedad computacional** — Una clasificación de efectos secundarios en tiempo de
compilación inferida por el comprobador de tipos (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`, `Divergent`) con sobrecarga cero en tiempo de ejecución.
Distinta de los contextos en tiempo de ejecución (`using [...]`); Verum no tiene
efectos algebraicos.

**Contexto** — Una interfaz de dependencia en tiempo de ejecución declarada
solicitada mediante `using [...]` y proporcionada mediante `provide`. Reemplaza
las variables globales y locales de hilo.

**Contrato** — Una especificación de función o de bucle: `requires`, `ensures`
(o `where ensures`), `invariant` de bucle y `decreases`.

**Cúbica (teoría de tipos)** — Teoría de tipos cúbica. El fundamento de Verum
para tipos de camino y tipos inductivos superiores con univalencia computacional.

## D {#d}

**Tipo dependiente** — Un tipo que depende de un valor. Tipos Π (tipos de
función cuyo retorno depende de un argumento), tipos Σ (pares cuyo
segundo elemento depende del primero) y tipos de camino.

**Derive** — Generación automática de implementaciones de protocolos mediante
`@derive(P)`.

## E {#e}

**Época** — Una versión adicional verificada contra los metadatos de asignación
en las instantáneas de referencia de CBGR. Las épocas avanzan mediante operaciones
explícitas, no mediante un reloj periódico. El agotamiento de la generación de
asignación se gestiona por separado. Véase [Gestión de memoria](/es/docs/stdlib/mem).

**Análisis de escape** — Inferencia en tiempo de compilación sobre si una
referencia puede sobrevivir al ámbito que la produjo. Se usa para promover
`&T` a `&checked T`.

**Modo de ejecución** — Intérprete (interpretación directa de VBC, inicio
instantáneo) o AOT (VBC reducido mediante LLVM para CPU, o MLIR para código
`@device(gpu)`). Verum no tiene un nivel JIT.
Véase **[Niveles de ejecución](/es/docs/architecture/runtime-tiers)**.

**Nivel de ejecución** — Uno de los dos niveles de compilación y ejecución de Verum:
**Nivel 0** (intérprete directo de bytecode VBC) y **Nivel 1** (compilación
nativa AOT mediante LLVM). Independiente del nivel de referencia. Véase
**[Niveles de ejecución](/es/docs/architecture/runtime-tiers)**.

## F {#f}

**FatRef** — Referencia de 32 bytes para tipos sin tamaño fijo (slices, `dyn`).

**FFI** — Interfaz de funciones foráneas (*Foreign Function Interface*). Bloques
`ffi Name { ... }` con contratos y declaraciones `@extern(...)` que admiten las
convenciones de llamada `"C"`, `"stdcall"`, `"fastcall"`, `"sysv64"`, `"system"`,
`"interrupt"` y `"naked"`. Véase **[Lenguaje → FFI](/es/docs/language/ffi)**.

## G {#g}

**Generación** — Un contador de 32 bits en la cabecera CBGR de una asignación,
incrementado al liberar. Una referencia con una generación obsoleta es rechazada.

**Genérico** — Un tipo o función parametrizado por tipos, valores constantes,
tiempos de vida, *kinds* o contextos.

## H {#h}

**HIT** — Tipo inductivo superior (*Higher-Inductive Type*). Un tipo suma con
constructores de camino, es decir, constructores que producen igualdades, no solo valores.

**HoTT** — Teoría de tipos homotópica (*Homotopy Type Theory*). La familia de
teorías de tipos en las que los tipos de camino y la univalencia son ciudadanos de
primera clase. Verum implementa un fragmento cúbico.

## I {#i}

**Compilación incremental** — Recompilar únicamente las funciones cuyo código
fuente o dependencias hayan cambiado. Es el modo predeterminado de Verum.

**Invariante** — Una propiedad que se cumple en cada iteración de un bucle,
declarada con la cláusula `invariant`.

**`is`** — Palabra clave reservada. Se usa en `type T is ...` y como operador de
patrón / comprobación de tipo.

## L {#l}

**Tipo lineal** — Un tipo cuyos valores deben usarse exactamente una vez.
Más estricto que el tipo afín.

**LSP** — Protocolo de servidor de lenguaje (*Language Server Protocol*). `verum lsp` implementa LSP 3.17.

## M {#m}

**Metafunción** — `meta fn` — una función que se ejecuta en tiempo de compilación.

**Módulo** — Un archivo `.vr` o un directorio con `mod.vr`. Se importa con
`mount`.

## N {#n}

**Nursery** — Un ámbito de concurrencia estructurada. Posee un conjunto de tareas;
no retorna hasta que todas hayan sido unidas o canceladas.

## O {#o}

**Obligación** — Un requisito de prueba generado por el verificador, como
«demostrar que `xs[i]` está dentro de los límites» o «demostrar que se cumple la poscondición».

**Regla de huérfanos** — Coherencia de implementación de protocolos entre cogs:
un `implement P for T` solo es válido si `P` o `T` pertenece al cog que lo define.

## P {#p}

**Tipo de camino** — `Path<A>(a, b)` — una prueba de que `a` y `b` son iguales
en el tipo `A`, tratada como dato que puede transportarse.

**Portafolio (verificación)** — Ejecutar múltiples adaptadores de solucionadores en
paralelo sobre la misma obligación y realizar validación cruzada.

**Protocolo** — El nombre de Verum para lo que otros lenguajes llaman *trait*
o interfaz. Se declara como `type P is protocol { ... };`.

## R {#r}

**Nivel de referencia** — Uno de los tres niveles de seguridad de referencias CBGR
de Verum: **Nivel 0** (`&T` / `&mut T`, referencia gestionada CBGR predeterminada
con objetivo de validación `< 15 ns`), **Nivel 1** (`&checked T` / `&checked mut T`,
referencia demostrada segura frente a escapes por el compilador con comprobación en
tiempo de ejecución de `0 ns`) y **Nivel 2** (`&unsafe T` / `&unsafe mut T`,
referencia sin comprobación con sobrecarga de `0 ns` que requiere una prueba manual
de seguridad). Independiente del nivel de ejecución.

**Tipo de refinamiento** — Un tipo más un predicado que todo valor debe
satisfacer: `Int { self > 0 }`.

**Reflexión de refinamiento** — Ampliar el vocabulario de refinamientos haciendo
que los predicados puros de usuario estén disponibles como definiciones SMT.

## S {#s}

**Honestidad semántica** — La regla de Verum según la cual los nombres de tipos
describen el significado, no la implementación: `List` (no `Vec`), `Text` (no `String`).

**SMT** — Satisfacibilidad módulo teorías (*Satisfiability Modulo Theories*). La
clase de solucionadores a los que delega el backend de verificación de Verum.
A nivel de lenguaje, Verum no se compromete con un solucionador SMT específico;
la implementación despacha las obligaciones a adaptadores de solucionadores
detrás del enrutador de capacidades.

**SSA** — Forma de asignación única estática (*Static Single Assignment*). Utilizada
por el análisis de CBGR.

**Concurrencia estructurada** — Concurrencia organizada en ámbitos léxicos
(*nurseries*) que poseen los tiempos de vida de sus tareas.

## T {#t}

**Tarea** — Una unidad de ejecución asíncrona. Se lanza con `spawn`; se une mediante
un `JoinHandle`.

**Teorema** — Una afirmación demostrada declarada con la palabra clave `theorem`.

**Interoperabilidad de teorías** — `core.theory_interop`, el módulo de la
biblioteca estándar orientado a investigación que organiza teorías representadas
formalmente como objetos en un ∞-topos, traduce entre ellas mediante extensiones
de Kan y audita la coherencia mediante condiciones de descenso.

**ThinRef** — Referencia de 16 bytes para tipos con tamaño conocido.

**Nivel** — Véase «Nivel de ejecución» y «Nivel de referencia».

**Transporte** — Mover un valor a lo largo de un camino a nivel de tipo. Operación
clave en la teoría de tipos cúbica.

## U {#u}

**Univalencia** — El axioma «la equivalencia de tipos es igualdad de tipos». Verum
lo implementa computacionalmente en su fragmento cúbico.

## V {#v}

**V-LLSI** — Interfaz de sistema de bajo nivel de Verum (*Verum Low-Level System Interface*).
Capa del núcleo sin FFI.

**VBC** — Verum ByteCode. La representación intermedia unificada del compilador.
Todos los niveles se ejecutan sobre VBC.

**VCS** — Verum Conformance Suite. La suite integral de pruebas de conformidad del
lenguaje en `vcs/`.
