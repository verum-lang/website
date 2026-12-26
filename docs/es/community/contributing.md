---
sidebar_position: 1
title: Cómo contribuir
description: Cómo proponer cambios, abrir issues y enviar pull requests.
locale: "es"
canonicalId: "community/contributing"
canonicalSha256: "3b6f45d07563e925"
slug: "/es/docs/community/contributing"
---

# Contribuir a Verum {#contributing-to-verum}

Gracias por querer ayudar. El proyecto Verum crece gracias a
contribuciones de todos los tamaños — correcciones de documentación,
informes de errores, pruebas de conformidad, implementaciones del
compilador y la biblioteca estándar, y prototipos de investigación.

## Por dónde empezar {#where-to-start}

### Usas Verum y encontraste un error {#using-verum-and-found-a-bug}

Abre un issue en el repositorio del proyecto con:

- La salida de `verum --version`.
- Un reproductor mínimo (a ser posible, de menos de 20 líneas).
- Qué esperabas frente a lo que ocurrió.
- Comando de compilación, sistema operativo y arquitectura de CPU.

**Si el propio compilador falló abruptamente (pánico o
`segmentation fault`),** la cadena de herramientas ya escribió un
informe estructurado en `~/.verum/crashes/`. Adjúntalo con:

```bash
verum diagnose bundle --scrub-paths     # tar.gz seguro para compartir
# o, si la CLI `gh` está configurada:
verum diagnose submit --dry-run         # vista previa; luego quita --dry-run
```

El informe contiene la fase activa del compilador, la traza de pila, el
comando exacto y un entorno filtrado (las variables con aspecto de
secretos se redactan automáticamente; `--scrub-paths` además sustituye
`$HOME` por `~` y el nombre de usuario por `<user>`). Consulta
**[Herramientas → Diagnóstico de fallos](/es/docs/tooling/diagnostics)**
para el flujo completo.

### Quieres sugerir una funcionalidad {#want-to-suggest-a-feature}

Pequeñas adiciones: abre un issue describiendo el caso de uso.

Cualquier cambio que afecte a la superficie del lenguaje, el sistema de
tipos, el modelo de verificación o la ABI de la biblioteca estándar:
**propón primero un RFC** como issue de diseño o pull request que
explique la motivación, el impacto en la gramática, las reglas del
sistema de tipos y las alternativas.

Los RFC pasan por un **periodo de comentarios de dos semanas** antes de
integrarse. Las propuestas grandes (cambios del sistema de tipos o del
modelo de verificación) pueden llevar más tiempo.

### Quieres implementar algo {#want-to-implement-something}

1. **Revisa el [gestor de issues](https://github.com/verum-lang/verum/issues)** para ver trabajos activos y acordar prioridades con los mantenedores.
2. **Reclámalo en un issue** antes de empezar — evita trabajo duplicado.
3. **Abre un PR en borrador pronto** — marca «WIP» en el título, sube el avance inicial y recibe comentarios antes de pulir.
4. **Pruebas y documentación** son obligatorias para cualquier cambio no trivial.

## Configuración del entorno de desarrollo {#development-setup}

Requisitos previos:

- **Cadena de herramientas Rust**: fijada en `rust-toolchain.toml` (edición Rust 2024; `rustup` instala automáticamente el canal nightly fijado al ejecutar `cargo`).
- **LLVM 23.1.8**: compilado localmente en `llvm/install/` con `./llvm/build.sh` (`verum_llvm_sys` y `verum_codegen` enlazan contra él).
- La compilación predeterminada genera Z3 5.5.0 a partir de `vendor/z3`. El motor opcional cvc5 requiere la versión 1.5.0.
- **Sistema operativo anfitrión**: macOS o Linux de forma nativa; Windows es compatible mediante MSVC o WSL2.

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# Opcional: si trabajas en el backend cvc5, inicializa también su submódulo:
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # compila LLVM 23.1.8 local en llvm/install/
cargo build --release -p verum_cli
./target/release/verum --version
```

Para mantener las fuentes, los archivos de compilación y la instalación de LLVM fuera del repositorio, asigna a `VERUM_LLVM_BUILD_ROOT` una ruta absoluta antes de compilar. Usa un directorio nuevo al cambiar de versión del SDK.

### Trabajar en el compilador {#working-on-the-compiler}

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

Entre los crates principales figuran `verum_common`, `verum_lexer`,
`verum_fast_parser`, `verum_parser`, `verum_ast`, `verum_types`,
`verum_cbgr`, `verum_smt`, `verum_kernel`, `verum_vbc`, `verum_codegen`,
`verum_verification`, `verum_modules`, `verum_compiler`, `verum_cli`,
`verum_lsp`, `verum_dap` y `verum_workbench`.

Consulta [Arquitectura → Mapa de crates](/es/docs/architecture/crate-map)
para ver el mapa completo del espacio de trabajo y qué posee cada crate.

### Trabajar en la biblioteca estándar y la suite de conformidad {#working-on-the-stdlib-and-conformance-suite}

Los fuentes de la biblioteca estándar viven en `core/` y sus suites de
conformidad viven en `core-tests/` y `vcs/specs/`:

```bash
# Validar contratos de core/ desde la suite de pruebas del compilador
cargo test -p verum_compiler --test core_stdlib_validation_test

# Ejecutar la Verum Conformance Suite (VCS)
cd vcs
make test-l0 test-l1
```

### Trabajar en el sitio de documentación {#working-on-the-docs-site}

La documentación pública vive en el repositorio separado `website`,
construido con **Omnitron Lumen** y **Prism** con Node 24 y `pnpm`:

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # servidor de desarrollo Lumen con recarga en vivo
pnpm check           # portones de corpus, traducciones y conformidad de Lumen
pnpm build           # compilación completa de producción verificada
```

Consulta el `README.md` del repositorio `website` para la configuración
del registro y los portones de verificación de publicación.

## Estándares de código {#code-standards}

### Rust (código del compilador) {#rust-compiler-code}

- **Formato**: `cargo fmt --all` antes de hacer commit.
- **Advertencias y lints**: `RUSTFLAGS="-D warnings" cargo build --workspace --locked`
  y `cargo clippy --workspace --all-targets` deben pasar limpios.
- **Pruebas**: coloca las pruebas en `tests/` (no en bloques `#[cfg(test)]`
  en línea). Cada nueva `pub fn` requiere documentación rustdoc.
- **Tipos semánticos**: usa `verum_common::{List, Text, Map, Set, Maybe, Shared}`
  en las fronteras orientadas a Verum en lugar de colecciones estándar
  crudas de Rust.
- **Recorrido acotado**: no utilices bibliotecas de crecimiento de pila ni
  aumentes el tamaño de la pila de hilos para sortear recursiones
  profundas; usa colas explícitas acotadas y operaciones estructuralmente
  acotadas.
- **Intrínsecos VBC**: implementa las primitivas del lenguaje y de la
  biblioteca estándar como intrínsecos VBC bajados directamente en el
  intérprete y en el backend nativo — nunca mediante capas C/C++ propias
  del proyecto.
- **Política de pánicos**: los crates de biblioteca **no deben** entrar
  en pánico ante entradas de usuario (propaga `Result`). Los crates
  binarios (`verum_cli`) pueden informar errores irrecuperables del
  sistema con un mensaje claro.
- **Unsafe**: todo bloque `unsafe` debe llevar un comentario
  `// SAFETY:` que justifique el invariante.

### Verum (biblioteca estándar + pruebas) {#verum-stdlib-tests}

- **Gramática**: sigue estrictamente `grammar/verum.ebnf`
  (`type Name is ...`, `implement`, `mount`, `Heap`, `List`, `Text`,
  `f"..."`, `@macro(...)`, sin sintaxis de macros `!` al estilo Rust).
- **`verum fmt`** antes de hacer commit.
- **`verum lint --deny-warnings`** debe pasar sin errores.
- **Tipos de refinamiento** allí donde el invariante sea portante.
- **Anotaciones de verificación**: los perfiles de proyecto toman por defecto
  `runtime` (`application` y `systems`) o `formal` / `certified` (`research`), y
  `[verify].default_strategy` toma por defecto `"formal"`; anota explícitamente
  las funciones críticas de la biblioteca estándar con `@verify(formal)` (o
  superior).

### Mensajes de commit {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

Tipos: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`, `ci`. Ejemplo:

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### Flujo de pull requests {#pull-request-flow}

1. Haz fork del repositorio.
2. Crea una rama: `feat/descripcion-breve` o `fix/descripcion-breve`.
3. Sube pronto y márcalo como borrador.
4. Responde a la revisión con commits adicionales para que los revisores
   vean la evolución.
5. Redacta mensajes de commit claros y autosuficientes para el historial
   a largo plazo del repositorio.

**No** hagas force-push a ramas de PR durante la revisión — destruye el
contexto de la discusión.

### Lista de comprobación antes de revisión {#review-checklist}

Antes de solicitar revisión:

- [ ] `cargo fmt --all -- --check` limpio.
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked` limpio.
- [ ] `cargo clippy --workspace --all-targets` limpio.
- [ ] `cargo test --workspace --lib --bins` pasa.
- [ ] `cd vcs && make test-l0 test-l1` pasa para cambios del lenguaje o la biblioteca estándar.
- [ ] Los mensajes de commit siguen el formato.
- [ ] El nuevo comportamiento tiene pruebas.
- [ ] Los cambios de API pública están documentados (rustdoc y documentación web).

## Licencia {#licensing}

Verum es software de código abierto (consulta el archivo `LICENSE` del
repositorio y el manifiesto `Cargo.toml` del espacio de trabajo para los
términos MIT / Apache-2.0). Al enviar un PR certificas el cumplimiento
del Developer Certificate of Origin y aceptas licenciar tu contribución
bajo la licencia del proyecto.

## Comunicación {#communication}

- **GitHub**: issues, pull requests y Discussions para preguntas abiertas.
- **Zulip**: `verum-lang.zulipchat.com` para el debate técnico diario y las horas de consulta.
- **Seguridad**: informa vulnerabilidades de forma privada a `security@verum-lang.org` en lugar de abrir un issue público.

## Compatibilidad hacia atrás {#backwards-compatibility}

### Antes de 1.0 {#before-1-0}

Verum es anterior a la versión 1.0. **Pueden producirse cambios
incompatibles.** Intentamos minimizarlos y anunciarlos en las notas de
versión; durante la etapa previa a 1.0 no debe dependerse de semver.

### Después de 1.0 {#after-1-0}

Semver estable. `1.x` no romperá contratos de API de `1.x-1` sin una
ruta de obsolescencia de al menos una versión menor.

## Proceso de decisión del equipo central {#core-team-decision-process}

- **Consenso tácito** para cambios sin controversia. Deja el PR abierto
  48 horas; sin objeciones → integración.
- **Voto mayoritario** entre los mantenedores principales para cambios
  en el lenguaje o la ABI de la biblioteca estándar.
- **Aprobación de RFC** obligatoria para cualquier cambio en la
  gramática, el sistema de tipos, el modelo de verificación o el
  conjunto de opcodes VBC.

## Expectativas {#expectations}

- **Responder a revisiones**: en el plazo de una semana si el cambio
  está bajo revisión activa.
- **Hacer seguimiento a tus issues**: cierra con prontitud los issues
  resueltos; actualiza el estado si cambias de foco.
- **Acoger a los nuevos**: todo ingeniero de Verum fue alguna vez
  colaborador primerizo.

## Reconocimiento {#recognition}

Las contribuciones quedan registradas en el historial de commits y en
las notas de versión. Las contribuciones destacadas — en especial el
esfuerzo sostenido en módulos de la biblioteca estándar o en la
infraestructura de verificación — se reconocen en las publicaciones de
lanzamiento del blog.

## Relacionado {#related}

- **[Código de conducta](/es/docs/community/code-of-conduct)** — las
  normas por las que nos regimos.
- **[Arquitectura → Mapa de crates](/es/docs/architecture/crate-map)** —
  qué hace cada crate.
