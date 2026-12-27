---
sidebar_position: 16
title: Importación de sistemas externos
description: "Documentación de Verum: Importación de sistemas externos."
locale: "es"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/es/docs/tooling/foreign-import"
---

# `verum foreign-import` — Lectura de teoremas de Coq / Lean 4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import` lee un archivo fuente de Coq, Lean 4, Mizar o Isabelle y
emite un esqueleto de declaración `.vr` de Verum para cada enunciado extraído,
atribuido de vuelta al archivo fuente y línea originales mediante
`@framework(<tag>, "<source>:<line>")`.

Los esqueletos de teoremas, lemas y corolarios se emiten con un cuerpo
marcador de posición `proof by axiom;`. Luego traduces cada enunciado externo
(conservado como comentarios) a una proposición de Verum y reemplazas
`proof by axiom;` por una prueba de Verum — o dejas la declaración admitida y
tratas al sistema externo como la frontera de confianza. De cualquier manera, se
**preserva la cadena de citas**: `verum audit --framework-axioms` expone cada
declaración atribuida externamente en el corpus.

## Inicio rápido {#quick-start}

Define una estructura de cabecera `@repr(C)` compatible con la ABI de C con campos sin signo
de ancho fijo (`UInt32`) y valida los valores de su disposición directamente en Verum:

```verum
@repr(C)
type CHeader is {
    magic: UInt32,
    length: UInt32,
};

fn is_valid_header(h: &CHeader) -> Bool {
    h.magic == 0x56455255_u32 && h.length > 0_u32
}

fn main() {
    let hdr = CHeader { magic: 0x56455255_u32, length: 64_u32 };
    assert(is_valid_header(&hdr));
    print(f"foreign-import ok: len={hdr.length}");
}
```

## Modelo mental {#mental-model}

Un corpus de Verum y un corpus externo describen los mismos teoremas desde
distintos enfoques fundacionales. Importar hace que un inventario de teoremas
externo sea **accesible desde el código fuente de Verum**: un archivo
`Mathlib.Algebra.Group.Basic` de Lean 4 se convierte en un archivo `.vr` con un
esqueleto de declaración de Verum por cada teorema de Lean extraído, listo para
ser (a) traducido y descargado con una prueba de Verum, o (b) conservado como
una admisión atribuida externamente con Lean como frontera de confianza explícita.

## Subcomando {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Etiqueta de sistema `--from` {#from-system-tag}

Nombres canónicos, alias aceptados y etiquetas `@framework` emitidas:

| Canónico | Alias | Extensión de origen | Etiqueta `@framework` emitida |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

Solo estos cuatro sistemas incluyen un importador de enunciados
(`verum foreign-import` no importa archivos fuente de Agda, Dedukti ni
Metamath).

### `--format` {#format}

| Formato | Salida |
|---|---|
| `skeleton` (por defecto) | Un código fuente `.vr` completo que puede copiar en su proyecto. |
| `json` | Carga estructurada para herramientas — cada teorema importado listado con `name`, `kind`, `line`, `statement`, `framework_citation`. |
| `summary` | Conteo legible por humanos + lista de nombres. |

### `--out` {#out}

Sin `--out`, la salida se dirige a `stdout`. Con `--out <PATH>`, se
escribe en disco.

## Ejemplos {#examples}

### Importación de un archivo de Coq {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted. Translate each statement and
// replace `proof by axiom;` with a Verum proof to discharge
// each citation.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: translate the foreign statement above */ true;
```

:::warning{title="Edición de declaraciones axiom importadas"}
En la gramática de Verum (`axiom_decl`), una declaración `axiom` termina
directamente con `;` y **no** admite una cláusula `proof by` (solo las
declaraciones `theorem`, `lemma` y `corollary` admiten cuerpos de prueba).
El emisor de esqueletos actual añade `proof by axiom;` de forma uniforme a todas
las declaraciones emitidas —incluidos los esqueletos `public axiom`— y hace
referencia a `@axiom` en su comentario de cabecera generado (Verum no tiene
ningún atributo `@axiom`; `axiom` es una palabra clave de declaración sin
prefijo). Al compilar un archivo importado que contenga entradas `public axiom`,
elimina la cláusula final `proof by axiom;` para que cada `axiom` termine
con `;`.
:::

Luego traduces los enunciados originales de Coq (conservados como comentarios)
a proposiciones de Verum y reemplazas `proof by axiom;` en teoremas y lemas
por un cuerpo de tácticas de Verum.

### Importación de un archivo de Lean 4 / Mathlib {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr contiene ahora un esqueleto de declaración
# de Verum por cada elemento de Mathlib extraído, atribuido mediante
# @framework(lean_mathlib4, "<source>:<line>").
```

### Salida JSON para herramientas {#json-output-for-tooling}

```bash
$ verum foreign-import --from lean4 src.lean --format json
{
  "schema_version": 1,
  "system": "lean4",
  "source": "src.lean",
  "count": 1,
  "theorems": [
    { "name": "add_comm", "kind": "theorem", "line": 1,
      "statement": "∀ a b : Nat, a + b = b + a",
      "framework_citation": "src.lean:1" }
  ]
}
```

### Salida de resumen {#summary-output}

```bash
$ verum foreign-import --from coq algebra.v --format summary
Imported 3 declaration(s) from coq source `algebra.v`:

  By kind:
    axiom        1
    lemma        1
    theorem      1

  Names:
    algebra.v:1  add_comm
    algebra.v:4  succ_pos
    algebra.v:7  choice
```

## Contrato de extracción por sistema {#per-system-extraction-contract}

Los importadores extraen **enunciados** (tipo de declaración, nombre, ruta de
ámbito, línea de origen y texto literal del enunciado externo); los cuerpos de
prueba no se traducen y se emiten como marcadores de posición `proof by axiom;`
(mapeando los elementos `Definition` / `def` a esqueletos `axiom` opacos). La
extracción a nivel de enunciado puebla un corpus de Verum con el inventario de
teoremas externos; la traducción completa de términos de prueba aún no está
implementada.

### Coq {#coq}

Reconoce las palabras clave de nivel superior `Theorem` / `Lemma` / `Corollary` /
`Axiom` / `Definition`. El enunciado abarca desde el `:` posterior al nombre
hasta el `.` terminal (el terminador de enunciados de Coq). Los comentarios `(* ... *)`
se eliminan antes de la extracción.

### Lean 4 {#lean-4}

Reconoce `theorem` / `lemma` / `axiom` / `def`. El enunciado abarca
desde `:` posterior al nombre hasta `:=` (el separador de prueba). Se detiene al
final de la línea si no hay `:=` (axiomas). Los comentarios de línea `-- ...`
se eliminan antes de la extracción.

### Mizar {#mizar}

Reconoce `theorem` / `definition`. El enunciado se extiende hasta el siguiente
`;` (el terminador de enunciados de Mizar). Los comentarios de línea `:: ...` se
eliminan antes de la extracción.

### Isabelle/HOL {#isabelle-hol}

Reconoce `theorem` / `lemma` / `axiomatization`. El enunciado
se extiende hasta la siguiente palabra clave `proof` / `by` / `apply` (donde comienza el
cuerpo de la prueba). Los comentarios de bloque `(* ... *)` se eliminan antes de
la extracción.

## Contrato de validación — `verum foreign-import` {#validation-contract}

| Regla | Error |
|---|---|
| `--from` no está en la lista canónica / de alias | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` no es `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| El archivo fuente no existe | Error de E/S reportado en stderr, salida distinta de cero. |

## Envolvente de reproducibilidad {#reproducibility-envelope}

La atribución `@framework(<system>, "<source>:<line>")` sobrevive
hasta el pipeline de auditoría de Verum: `verum audit --framework-axioms` lista
cada teorema importado agrupado por sistema de origen, de modo que los revisores ven
exactamente qué teoremas está delegando Verum a qué fundamento
externo. Combinado con el generador automático de artículos (*auto-paper*), los artefactos
publicados citan la fuente del sistema externo como una frontera de confianza
de primer nivel.

## Relación con `verum export` {#relationship-to-verum-export}

`verum foreign-import` es un **flujo de trabajo unidireccional de importación de
enunciados** desde archivos externos de Coq, Lean 4, Mizar e Isabelle hacia
esqueletos `.vr` de Verum:

```text
   fuente externa                 corpus de Verum                 comprobación nativa en Verum
   (Coq / Lean 4 /                (esqueleto .vr con              (verum verify /
    Mizar / Isabelle)              atribución @framework)          reproducción nativa de pruebas)
       │                              │                                │
       │  verum foreign-import        │  traducir enunciado y          │
       └────────────────────────────► │  reemplazar `proof by axiom;` ► │
```

Actualmente **no** forma un ciclo bidireccional de ida y vuelta con
`verum export`. `verum export` habilita `typed-ir` y `owl2-fs` y **rechaza**
los destinos de prueba externos (`coq`, `lean`, `dedukti`, `agda` y `metamath`)
antes de crear archivos de salida porque aún no se implementa una traducción de
pruebas exacta que preserve los enunciados hacia esos destinos. Consulta
**[Verificación → exportación de pruebas](/es/docs/verification/proof-export)**
para los límites de exportación y
**[Reproducción nativa de pruebas](/es/docs/tooling/native-proof-replay)** para
volver a comprobar las pruebas traducidas de forma nativa en Verum.

## Uso en CI {#ci-usage}

```bash
# Importación diaria de Mathlib: obtener lo último de Mathlib, regenerar los
# esqueletos de axiomas de Verum y ejecutar `verum audit --framework-axioms` para ver el
# delta respecto a la importación de ayer.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## Referencias cruzadas {#cross-references}

- **[Verificación → exportación de pruebas](/es/docs/verification/proof-export)**
  — límites actuales de exportación (`verum export` habilita `typed-ir` y
  `owl2-fs` y rechaza los destinos de prueba externos `coq`, `lean`, `dedukti`,
  `agda` y `metamath` antes de escribir).
- **[Verificación → axiomas de marco](/es/docs/verification/framework-axioms)**
  — qué significa la atribución `@framework(...)` y cómo la consumen las
  superficies de auditoría.
- **[Generador automático de artículos](/es/docs/tooling/auto-paper)** — cada
  teorema importado aparece en el artículo generado con su
  atribución al sistema de origen.
- **[Verificación → corpus de pruebas](/es/docs/verification/proof-corpora)**
  — convenciones a nivel de corpus (disposición de archivos, atribución, higiene).
