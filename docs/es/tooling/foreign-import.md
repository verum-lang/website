---
sidebar_position: 16
title: Importación de sistemas externos
description: "Documentación de Verum: Importación de sistemas externos."
locale: "es"
canonicalId: "tooling/foreign-import"
canonicalSha256: "f0fa73c56dc9f6be"
slug: "/es/docs/tooling/foreign-import"
---

# `verum foreign-import` — Lectura de teoremas de Coq / Lean4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import` es la **operación inversa a la exportación entre formatos**.
Lee un archivo fuente de Coq / Lean4 / Mizar / Isabelle y emite un
esqueleto `.vr` de Verum con una declaración con cuerpo `@axiom` por cada
teorema importado, atribuido de vuelta a la fuente original mediante
`@framework(<system>, "<source>:<line>")`.

El usuario o la táctica de LLM rellena entonces el cuerpo de la prueba con tácticas
de Verum, o conserva el `@axiom` y trata al sistema externo como la
frontera de confianza. De cualquier manera, se **preserva la cadena de citas**:
`verum audit --framework-axioms` expone cada teorema atribuido externamente
en el corpus.

## Modelo mental {#mental-model}

Un corpus de Verum y un corpus externo describen los mismos teoremas desde
distintos enfoques fundacionales. Importar hace que el corpus externo sea
**accesible desde el código fuente de Verum**: un archivo `Mathlib.Algebra.Group.Basic` de Lean4
se convierte en un archivo `.vr` con un esqueleto de teorema de Verum por cada teorema de Lean,
listo para ser (a) descargado con una táctica de Verum, o (b)
admitido mediante `@axiom` manteniendo a Lean como frontera de confianza.

## Subcomando {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Etiqueta de sistema `--from` {#from-system-tag}

Nombres canónicos y alias:

| Canónico | Alias | Extensión de origen |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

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
// 3 declaration(s) extracted.  Proof bodies admitted as
// `@axiom`; replace with a Verum proof to discharge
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
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;
```

Luego traduce los enunciados originales de Coq (conservados como
comentarios) a proposiciones de Verum y reemplaza `proof by axiom`
por un cuerpo de tácticas de Verum.

### Importación de un archivo de Lean4 / Mathlib {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr contiene ahora una declaración de Verum
# con cuerpo `@axiom` por cada teorema de Mathlib, atribuida de vuelta a los
# números de línea originales.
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

Los importadores V0 extraen **enunciados** (signatura + proposición);
los cuerpos de prueba se admiten como `@axiom`. La extracción a nivel de enunciado
es suficiente para poblar un corpus de Verum con el inventario de teoremas
externos; la traducción completa de términos de prueba es una etapa posterior.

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

## Reproducibilidad bidireccional {#bidirectional-reproducibility}

Junto con `verum export`, este comando cierra el
ciclo neutral respecto a fundamentos:

```text
   fuente externa                 corpus de Verum                destino externo
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  Cuerpo de prueba en Verum
                                      │  (o conservado como @axiom)
```

Un teorema demostrado en Verum puede exportarse a Lean; un teorema demostrado
en Lean puede importarse a Verum y ser (re)demostrado por el núcleo de Verum.
Un desacuerdo en cualquier paso es un error en algún punto de la cadena: la
**comprobación de consistencia entre sistemas** utiliza la identidad de ida y vuelta para
detectar errores en el núcleo de cualquiera de los dos sistemas.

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
  — la dirección inversa (Verum → externo).
- **[Verificación → axiomas de marco](/es/docs/verification/framework-axioms)**
  — qué significa la atribución `@framework(...)` y cómo la consumen las
  superficies de auditoría.
- **[Generador automático de artículos](/es/docs/tooling/auto-paper)** — cada
  teorema importado aparece en el artículo generado con su
  atribución al sistema de origen.
- **[Verificación → corpus de pruebas](/es/docs/verification/proof-corpora)**
  — convenciones a nivel de corpus (disposición de archivos, atribución, higiene).
