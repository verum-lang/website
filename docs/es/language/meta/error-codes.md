---
sidebar_position: 9
title: Diagnósticos meta
description: "Categorías de diagnóstico emitidas por el subsistema de metaprogramación: errores estructurados, advertencias del linter y formato de cada mensaje."
locale: "es"
canonicalId: "language/meta/error-codes"
canonicalSha256: "1e4f447d05b12fbc"
slug: "/es/docs/language/meta/error-codes"
---

# Diagnósticos del subsistema meta {#meta-subsystem-diagnostics}

El subsistema de metaprogramación emite diagnósticos en el mismo formato
que el resto del compilador: severidad, mensaje, un tramo primario (*primary span*)
con un extracto fuente etiquetado, cero o más tramos secundarios y una
forma JSON procesable por máquina cuando se pasa `--format json`.

Esta página cataloga las **categorías de diagnóstico** — las formas de
error y advertencia que el subsistema meta puede producir. Los códigos de error
específicos y su redacción son estables entre versiones menores, pero no entre
versiones mayores; cuando un código cambia, las notas de la versión lo indican.

## Categorías de diagnóstico {#diagnostic-categories}

Los diagnósticos meta se agrupan en cinco clases estructuradas, cada una
representada internamente por un tipo de error distinto:

| Clase                   | Producida por                                                 |
|-------------------------|---------------------------------------------------------------|
| `ParseError`            | Cita mal formada, inserción desbalanceada, `$` suelto fuera de una cita |
| `MacroError`            | Fallo en tiempo de expansión — formas incompatibles, argumentos inválidos |
| `SandboxError`          | Intento de una operación prohibida dentro de una función meta |
| `TypeError` (meta)      | Una expresión insertada falla la verificación de tipos en el sitio de inserción |
| `InterpreterError`      | Violación de límite de recursos o de no determinismo durante la expansión |

Las cinco se integran con la canalización estándar de diagnósticos:
aparecen en `verum build`, el LSP las muestra en línea y CI puede
filtrarlas por nombre de clase.

## `ParseError` — sintaxis de cita / inserción {#parseerror-quote-splice-syntax}

Se produce cuando el analizador sintáctico del subsistema meta rechaza un cuerpo de cita o una
forma de inserción (*splice*). Desencadenantes típicos:

- Llaves desbalanceadas dentro de `quote { ... }`.
- Un `$ident` o `${expr}` fuera de cualquier `quote` envolvente.
- Iteración mal formada: `$[for x in xs { ... ]` sin el `]` de cierre,
  o una discordancia entre separador y repetición.
- Un especificador de etapa inválido: `quote(abc)` o `$(stage bad){ expr }`.
- Un árbol de tokens que contiene caracteres desconocidos tras la tokenización.

El diagnóstico siempre etiqueta el carácter infractor y, cuando el
contexto lo permite, sugiere la forma correcta:

```
error: unbalanced quote body
  --> src/macros.vr:24:12
   |
24 |     quote { let x = 1 ;
   |            ^ opening `{` is never closed
   |
   = help: add `}` at the end of the quote body, or use `$[for …]` for
           iteration that produces multiple statements.
```

## `MacroError` — fallo en tiempo de expansión {#macroerror-expansion-time-failure}

Se produce cuando una macro se expande pero la salida no tiene la forma que esperaba el
sitio de inserción. Desencadenantes típicos:

- El sitio de inserción es una posición de expresión y la macro produjo
  un elemento, o viceversa.
- La cláusula `using [...]` de una macro omite un contexto meta requerido.
- Una macro analiza un argumento que debería ser un literal de cadena y
  recibe un árbol de tokens no literal.
- Una macro de derivación se ejecuta sobre un tipo que no puede manejar (un tipo protocolo,
  un tipo sin campos, un tipo cuyos genéricos no pueden acotarse).
- Una rama guiada por `TypeInfo` de una macro emite un diagnóstico mediante
  `CompileDiag.emit_error(...)` y luego devuelve un flujo que el
  sitio de inserción no puede usar.

El diagnóstico normalmente lleva dos tramos: la invocación de la macro
y la construcción infractora dentro de la salida generada.

## `SandboxError` — operación prohibida en tiempo de compilación {#sandboxerror-forbidden-compile-time-operation}

Se produce cuando el cuerpo de una función meta referencia una operación que el
entorno aislado se niega a permitir. Las operaciones prohibidas y sus
alternativas autorizadas se enumeran en
[Modelo de compilación → entorno aislado meta](./compilation-model#the-meta-sandbox);
la lista breve:

- Reloj del sistema (`Clock.*`, `Time.*`) — prohibido. Usa
  `ProjectInfo.build_id()` si necesitas un marcador determinista.
- Aleatoriedad (`Random.*`) — prohibida. Si necesitas un identificador determinista
  por invocación, usa `Hygiene.gensym(...)`.
- E/S de red (`Http`, `tcp_*`, `udp_*`) — prohibida en cualquier etapa.
  Los datos externos deben fluir a través del sistema de compilación.
- Sistema de archivos (general) — prohibido fuera de `BuildAssets` y solo
  dentro de las raíces de activos declaradas del proyecto.
- Lanzamiento de procesos — prohibido por completo.

Cada mensaje de `SandboxError` termina con una línea **help** que apunta a
la alternativa autorizada, cuando existe una.

## `TypeError` (en el sitio de inserción) {#typeerror-at-splice-site}

Se produce cuando el código generado por una macro alcanza el verificador de tipos de la Pasada 3
y el verificador lo rechaza. Estos son los errores más comunes
en derivaciones y macros de atributos nuevas. Formas típicas:

- Una llamada generada pasa el número incorrecto de argumentos (a menudo un
  error en un `$[for ...]` que omite o duplica una entrada).
- Una expresión generada tiene el tipo incorrecto (a menudo por aplicar `lift` a
  un valor cuya implementación de `Quotable` emite un tipo que el sitio de
  inserción no espera).
- Una función generada referencia un identificador que no está en
  ámbito en el sitio de inserción — ya sea porque el modelo de higiene
  rechazó la captura o porque el identificador se insertó con
  el contexto incorrecto.

El tramo primario del diagnóstico es **el sitio de inserción**, no la
cita que produjo el código erróneo. Un tramo secundario apunta de vuelta a
la cita. Esto importa: el error suele estar en la macro, pero el
fallo se manifiesta en el archivo del usuario. Ambos tramos en la salida hacen
evidente esa relación.

## `InterpreterError` — límites de recursos {#interpretererror-resource-limits}

Se produce cuando una macro excede uno de sus presupuestos:

- **Límite de recursión** — 256 llamadas anidadas por defecto.
- **Límite de tiempo** — 10 segundos por invocación por defecto.
- **Límite de memoria** — 256 MB por invocación por defecto.
- **Disparo por no determinismo** — la caché incremental observó
  salidas divergentes para entradas idénticas. Debería ser imposible;
  indica un error del compilador.

Los cuatro pueden relajarse (para una función meta específica) con los
atributos `@meta[recursion_limit = N]`, `@meta[timeout = N]`,
`@meta[memory = N]` aplicados a la declaración de la función.

## Severidad {#severity}

Cada diagnóstico meta tiene una de cuatro severidades, heredadas del
sistema general de diagnósticos:

| Severidad | Comportamiento                                                 |
|-----------|----------------------------------------------------------------|
| `error`   | Falla la compilación. La expansión aborta y no se produce salida. |
| `warning` | Se imprime pero no falla la compilación. Configurable vía `[lint]` |
| `note`    | Se emite junto a un mensaje primario; aporta solo contexto.    |
| `help`    | Apunta a la corrección autorizada. Siempre opcional.           |

Los autores de macros emiten estos diagnósticos mediante el contexto `CompileDiag`:

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

No existe `abort`. Una macro que no puede continuar emite su
diagnóstico y devuelve `TokenStream.empty()`; la compilación falla
porque se emitió un error. `CompileDiag.has_errors()`,
`.error_count()` y `.warning_count()` permiten a una macro ver lo que
ya ha reportado.

O, para un diagnóstico completamente estructurado con múltiples tramos, toma un
constructor (*builder*) del contexto — cada método lo devuelve, y `emit`
lo consume:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "but the derive only handles records")
    .help("convert the variant to a record, or add `@derive(ClonePartial)`")
    .emit();
```

## Avisos del linter (advertencias por defecto) {#linter-advisories-warnings-by-default}

Más allá de los errores estrictos, una pasada de análisis estático emite avisos para
patrones permitidos pero sospechosos. Categorías representativas:

- **Macros recursivas sin un caso base visible.**
- **Salida de macro que referencia un contexto solo de tiempo de ejecución desde dentro
  de una cita** — el sitio de inserción no tendrá acceso a ese contexto.
- **Contexto meta declarado sin usar** — la macro solicitó una
  capacidad que nunca utilizó.
- **Bloque `implement` vacío** emitido por una derivación.
- **Manejador de interpolación sin un atributo de seguridad** — el
  manejador emite texto controlado por el usuario sin declarar su comportamiento
  de escape; el proyecto puede elevar esto a error mediante
  `[lint.require_interpolation_safety = "error"]`.
- **Dependencias cíclicas de derivación** — `@derive(A)` requiere B, que
  requiere A.
- **Inconsistencia en el orden de atributos** — p. ej. `@verify` aplicado
  después de `@derive` cuando la convención habitual es `@verify` primero.

Cada aviso puede silenciarse individualmente, degradarse a nota o
elevarse a error bajo `[lint]` en `verum.toml`:

```toml
[lint]
meta = "warn"                              # predeterminado
"meta.recursive_macro" = "error"
"meta.unused_context" = "allow"
"meta.interpolation_safety_missing" = "error"
```

## Lectura de un diagnóstico {#reading-a-diagnostic}

Cada diagnóstico meta tiene una forma consistente:

```
error: hygiene violation — accidental capture
  --> src/macros.vr:24:21
   |
24 |         let y = x + 1;
   |                 ^ this identifier resolves to the caller's `x`
   |
   = help: receive `x` as a parameter to the macro and splice it with `${x}`,
           or apply `@capture(x)` to the meta function to inherit the
           caller's binding explicitly.
   = note: see https://verum-lang.org/docs/language/meta/quote-and-hygiene
```

Los cuatro componentes obligatorios:

1. **Severidad** (`error`) y **mensaje** (el resumen legible por
   humanos).
2. **Tramo primario** (`--> file:line:col`) — dónde colocar el cursor.
3. **Línea fuente etiquetada** — la construcción infractora resaltada.
4. **Línea de ayuda** — la corrección autorizada, o un enlace a una
   explicación más profunda.

Cuando es pertinente, los diagnósticos incluyen **tramos secundarios** (ubicaciones
relacionadas: la declaración de tipo que forzó la derivación, el parámetro
incompatible, etc.) y **notas** que enlazan de vuelta a esta
documentación.

## Salida JSON {#json-output}

`verum build --format json` emite un objeto JSON por cada diagnóstico:

```json
{
  "level": "error",
  "class": "MacroError",
  "message": "hygiene violation — accidental capture",
  "primary_span": {
    "file": "src/macros.vr",
    "start_line": 24, "start_col": 21,
    "end_line": 24,   "end_col": 22
  },
  "secondary_spans": [],
  "help": [
    "receive `x` as a parameter to the macro and splice it with `${x}`"
  ],
  "notes": [
    "see https://verum-lang.org/docs/language/meta/quote-and-hygiene"
  ]
}
```

Adecuado para alimentar complementos de editores, paneles de CI o arneses de
pruebas personalizados.

## Véase también {#see-also}

- **[Modelo de compilación](./compilation-model)** — dónde se originan estos
  diagnósticos en la canalización.
- **[Quote e higiene](./quote-and-hygiene)** — la fuente de la mayoría de
  los diagnósticos `MacroError` / relacionados con la higiene.
- **[Tipos de macros](./macro-kinds)** — las cuatro formas de macros y los
  diagnósticos que cada una tiende a producir.
- **[stdlib → meta → `CompileDiag`](/es/docs/stdlib/meta)** — la API que
  usan los autores de macros para emitir diagnósticos.
