---
sidebar_position: 36
title: Recetas del linter
description: "Documentación de Verum: Recetas del linter."
locale: "es"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/es/docs/cookbook/linter-recipes"
---

# Recetas del linter {#linter-recipes}

Fragmentos listos para copiar y pegar que integran `verum lint` en el
flujo de trabajo diario del desarrollador. Para el esquema `[lint]`, véase
**[Referencia → Configuración del linter](/es/docs/reference/lint-configuration)**;
para la semántica individual de cada regla, véase
**[Referencia → Reglas del linter](/es/docs/reference/lint-rules)**.

## Inicio rápido {#quick-start}

Parte de un módulo Verum limpio para el linter que use refinamientos explícitos,
ramas exhaustivas y cero enlaces sin usar antes de ejecutar `verum lint`:

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## Diagnóstico local «qué falla ahora mismo» {#local-what-s-broken-right-now}

```bash
verum lint                        # Ejecuta todas las reglas integradas con la severidad predeterminada
verum lint --format human         # Subrayado de tramos, color, legible por humanos
verum lint --format json | jq .   # NDJSON para análisis ad hoc
verum lint --explain todo-in-code # Documentación completa de una regla
verum lint --explain todo-in-code --open  # Abrir la página de documentación en el navegador
verum lint --list-rules           # Todas las reglas que conoce el binario
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # Volver a analizar al guardar (con debounce de 300 ms)
```

El formato `--format human` es el que ya reconocen los usuarios de
Rust / Clippy / Ruff: código de regla entre corchetes, ruta de archivo
con `--> `, línea de código subrayada con acentos circunflejos y
sugerencia de ayuda. Establece `NO_COLOR=1` en los registros de CI.

## Adopción incremental del modo estricto con una línea base — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

Activar un preajuste de lint más estricto en un corpus que ya tiene 200
advertencias es el problema clásico de *«buena idea que nunca se aplica»*.
`--write-baseline` toma una instantánea del estado actual en un archivo
JSON versionado en el repositorio; las ejecuciones futuras solo fallan
ante problemas que *no* estén en la línea base.

```bash
# 1. Toma una instantánea de los N problemas actuales. Haz commit del archivo.
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. A partir de ahora, la CI falla solo con problemas NUEVOS. Las 200
#    advertencias existentes quedan silenciadas hasta que el equipo las aborde.
verum lint --severity warn --max-warnings 0
```

Cuando alguien corrige una advertencia antigua, la regla deja de
dispararse, por lo que la siguiente ejecución de `--write-baseline` la
elimina de la línea base (las entradas que no aparecen en la ejecución
actual se podan automáticamente).

Política de coincidencia:
- `(rule, file, message_hash)` deben coincidir exactamente.
- Se permite que el número de línea se desplace ±5: mover un comentario
  TODO tres líneas hacia abajo no anula la supresión. Más allá de ±5,
  el problema se trata como un hallazgo nuevo.

Opciones de CLI:

| Opción | Efecto |
|---|---|
| `--baseline FILE` | Lee las supresiones desde FILE (por defecto `.verum/lint-baseline.json` si existe). |
| `--no-baseline` | Desactiva la consulta de línea base en esta ejecución. |
| `--write-baseline` | Guarda el conjunto de problemas de la ejecución actual en FILE; sale con código 0 incluso si hay problemas. |

La ruta predeterminada de la línea base se detecta automáticamente: si
existe `.verum/lint-baseline.json`, se usa sin necesidad de pasar
ninguna opción. Así, `verum lint` tras inicializar una línea base ya
hace lo esperado.

## Hook de pre-commit {#pre-commit-hook}

La vía rápida — un solo comando, sin copiar ni pegar:

```bash
verum hooks install
```

Esto crea `.git/hooks/pre-commit`, que ejecuta
`verum lint --since HEAD --severity error` y `verum fmt --check`.
El script incluye un marcador de cabecera para que `verum hooks uninstall`
solo elimine los hooks generados por Verum: un hook escrito a mano nunca
se sobrescribe en silencio.

```bash
verum hooks status      # ¿Está instalado el hook? ¿Es nuestro?
verum hooks install --force   # Sobrescribe un hook existente
verum hooks uninstall   # Elimina el hook (solo si nos pertenece)
```

Cuando necesites un hook personalizado (comprobaciones adicionales o
puertas específicas del proyecto), aquí tienes la receta manual:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Salir con 0 rápido si no cambió ningún archivo .vr
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. Validación de esquema: fallar rápido ante un verum.toml incorrecto
verum lint --validate-config

# 2. Ejecutar el linter solo con severidad error: las advertencias / info
#    no bloquean los commits, pero sí aparecen en el editor.
verum lint --severity error

# 3. Opcional: presupuesto de advertencias para una limpieza gradual
verum lint --severity warn --max-warnings 50
```

Guárdalo como `.git/hooks/pre-commit` y dale permisos con `chmod +x`.

## Fijar un proyecto en modo «strict» {#pin-a-project-to-strict-mode}

`verum.toml`:

```toml
[lint]
extends = "strict"

# Permite un conjunto reducido de excepciones para patrones conocidos.
[lint.severity]
todo-in-code = "warn"        # no fallar la CI por comentarios TODO

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"` promueve a error toda advertencia de Seguridad /
Verificación. La anulación excluye `tests/` y `benches/` para que los
patrones exclusivos de pruebas no rompan la compilación.

## Notificación de problemas únicamente en el PR {#pr-only-issue-reporting}

`--since GIT_REF` analiza solo los archivos modificados desde REF, pero
informa *todos* los problemas de esos archivos — también aparecen los
problemas preexistentes. Para puertas de *«mantener limpio este PR»*,
normalmente solo interesan los problemas NUEVOS introducidos por el diff.
Eso es lo que hace `--new-only-since`:

```yaml
# .github/workflows/lint-pr.yml
- name: Lint NEW issues only
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

Cómo funciona:

1. Analiza HEAD (la rama del PR) → conjunto A.
2. Crea un `git worktree add --detach <REF>` en un directorio temporal y
   lo analiza → conjunto B.
3. Informa A − B (emparejados por regla, archivo, línea y hash de mensaje).
4. Limpia el worktree.

El enfoque con worktree garantiza que el índice o área de preparación del
usuario nunca se altere y que una edición concurrente en el árbol vivo
no pueda cambiar el resultado a mitad de la ejecución. Es mutuamente
excluyente con `--since`.

## Puerta de CI (GitHub Actions) {#ci-gate-github-actions}

```yaml
- name: Verify lint config
  run: verum lint --validate-config

- name: Run linter (annotations on PR)
  run: verum lint --format github-actions

- name: SARIF for code-scanning
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions` emite anotaciones `::error file=…,line=N,col=M,title=<rule>::<msg>`
que aparecen *en línea sobre el diff del PR* en la interfaz de GitHub —
no hace falta ningún paso adicional de reporte.

## Puerta de CI (GitLab) {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## Receta completa de CI (producción) {#comprehensive-ci-recipe-production}

Este flujo combina todas las opciones estables en el orden recomendado
para una CI de producción rigurosa:

```yaml
- name: Validate the lint config itself
  run: verum lint --validate-config

- name: PR-only gate — fail on NEW issues only
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: Full corpus warning budget
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: SARIF upload for code-scanning
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

Qué aporta cada paso:

- **validate-config** — fallo rápido ante un `verum.toml` mal formado. Es económico.
- **--new-only-since** — hace fallar el PR solo ante problemas NUEVOS para
  que la línea base de ruido heredado no bloquee cada cambio.
- **--max-warnings + --baseline** — comprobación de todo el corpus tras
  la puerta del PR. La línea base silencia las 200 advertencias heredadas;
  el presupuesto mantiene al equipo comprometido con no añadir más.
- **SARIF upload** — se ejecuta incluso en caso de fallo (`if: always()`)
  para que GitHub Code Scanning reciba el informe con independencia del
  resultado de la compilación.

## Migración de una base de código heredada {#migrating-a-legacy-codebase}

Paso 1 — comienza desde `minimal` para que solo afloren los errores graves:

```toml
[lint]
extends = "minimal"
```

Paso 2 — activa reglas una a una:

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import         = "warn"        # añadir cuando estés listo para corregir importaciones
deprecated-syntax     = "error"       # ya era error en minimal
empty-refinement-bound = "error"      # basado en el AST, cero falsos positivos
```

Paso 3 — una vez limpia la base de código, cambia a `recommended`:

```toml
[lint]
extends = "recommended"
```

## Corrección automática de los casos sencillos {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # aplica la sugerencia de cada regla corregible
verum lint --fix && git diff      # revisa el resultado
```

Por ejemplo, `--fix` puede reemplazar `Vec<T>` por `List<T>`. Para una
llamada de Rust `Box::new(x)`, el diagnóstico `deprecated-syntax` sugiere
la edición manual `Heap.new(x)`.

## Suprimir un problema puntual {#suppressing-one-issue}

Usa `@allow / @deny / @warn` en el código fuente para el caso puntual —
cuando la supresión pertenece *junto* al código que explica, no en un
archivo de configuración lejano:

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

El primer argumento es un **literal de cadena** (los nombres de regla
usan kebab-case, que no se analiza como un identificador de Verum). El
ámbito de supresión es el tramo fuente del elemento; en caso de
solapamiento prevalece la coincidencia más específica (la más pequeña);
los atributos en el código fuente siempre prevalecen sobre `[lint.severity]`
y las opciones de CLI.
Véase **[Referencia → Registro de atributos → Supresión de lint](/es/docs/reference/attribute-registry#lint-suppression-promotion)**.

También puedes suprimir a nivel de regla mediante configuración:

```toml
[lint.severity]
unused-import = "off"       # globalmente
```

…o por archivo, cuando el ruido se concentra en un conjunto conocido de
rutas (módulos heredados, código puente generado, pruebas de integración):

```toml
[lint.per_file_overrides]
"src/legacy/**"  = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"       = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

Los patrones glob entienden `**`, `**/`, `/**`, `*` (un solo segmento)
y un `*` genérico de subcadena. Cuando varios patrones coinciden con el
mismo archivo, gana el más específico (el más largo).

## Detectar trampas en tipos de refinamiento {#catching-refinement-type-traps}

Dos reglas basadas en el AST detectan errores que ningún otro linter ve:

```verum
type Always is Int{ true };                  // sugerencia: redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // ERROR: empty-refinement-bound
//                                              el rango `101..=49` está vacío
```

`Empty` es inconstruible — cada punto de llamada que creía tener un valor
de `Empty` es código muerto. Detectar esto en tiempo de lint es mucho
más económico que en tiempo de ejecución.

## Escribir una regla AST local al proyecto {#author-a-project-local-ast-rule}

¿Quieres prohibir `.unwrap()` en código de producción sin escribir una
pasada en Rust? `[lint.custom.ast_match]` describe la forma del AST de
manera declarativa:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

Otras formas disponibles listas para usar:

```toml
# Prohibir toda llamada directa a `panic(...)`.
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "panics belong behind a refinement-checked precondition"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# Sacar a la luz todo elemento `@deprecated` — útil antes de una publicación.
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "@deprecated items must be removed before release"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# Prohibir todo bloque `unsafe { ... }` en la capa de aplicación.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe is reserved for the runtime / FFI bridges"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Las reglas de patrón AST son estrictamente más precisas que las reglas
de expresiones regulares — recorren el módulo analizado mediante
`verum_ast::visitor::Visitor`, de modo que no se disparan sobre texto dentro de
literales de cadena o comentarios. Ten en cuenta que `paths` y `exclude` en
`[[lint.custom]]` coinciden con subcadenas literales de ruta (como `"src/"` o
`"src/legacy/"`), a diferencia de `[lint.per_file_overrides]`, que usa
patrones glob. Las reglas personalizadas participan en `[lint.severity]`, en
las anulaciones por archivo y en `@allow(...)` exactamente igual que las
reglas integradas.

## Leer la salida del linter de forma programática {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # recuento de errores
```

El esquema es estable entre versiones — véase la sección
[configuración del linter § formatos de salida](/es/docs/reference/lint-configuration#severity-output-fix-policy).

## Véase también {#see-also}

- **[Referencia → Configuración del linter](/es/docs/reference/lint-configuration)** — esquema completo.
- **[Referencia → Reglas del linter](/es/docs/reference/lint-rules)** — cada regla + ejemplo.
- **[Arquitectura → Motor de lint](/es/docs/architecture/lint-engine)** — detalles internos (escaneo de texto + AST).
- **[Herramientas → CLI](/es/docs/tooling/cli)** — referencia rápida de `verum lint`.
