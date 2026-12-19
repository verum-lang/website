---
sidebar_position: 1
title: Cómo contribuir
description: Cómo proponer cambios, abrir incidencias y enviar pull requests.
locale: "es"
canonicalId: "community/contributing"
canonicalSha256: "a3e7e883368e78a5"
slug: "/es/docs/community/contributing"
---

# Cómo contribuir a Verum {#contributing-to-verum}

Gracias por querer ayudar. El proyecto Verum ha crecido gracias a
contribuciones de todo tipo: correcciones en la documentación, reportes de
errores, implementaciones de funcionalidades importantes y prototipos de investigación.

## Por dónde empezar {#where-to-start}

### Si usas Verum y encontraste un error {#using-verum-and-found-a-bug}

Abre una incidencia en el repositorio del proyecto con:
- La salida de `verum --version`.
- Un ejemplo mínimo reproducible (menor a 20 líneas si es posible).
- Lo que esperabas frente a lo que ocurrió.
- El comando de compilación, sistema operativo y arquitectura de CPU.

Las plantillas de etiquetas en la raíz del repositorio automatizan el resto.

**Si el compilador mismo falló (pánico o `segmentation fault`),**
la cadena de herramientas ya escribió un informe estructurado en
`~/.verum/crashes/`. Adjúntalo con:

```bash
verum diagnose bundle --scrub-paths     # archivo tar.gz seguro para compartir
# o, si el CLI `gh` está configurado:
verum diagnose submit --dry-run         # vista previa; luego omite --dry-run
```

El informe contiene la fase en la que se encontraba el compilador, una traza
de pila (*backtrace*), el comando exacto y un entorno filtrado (las variables
de entorno con aspecto de secreto se redactan automáticamente; `--scrub-paths`
también reemplaza `$HOME` por `~` y el nombre de usuario por `<user>`). Consulta
**[Herramientas → Diagnóstico de fallos](/es/docs/tooling/diagnostics)** para ver el
flujo de trabajo completo.

### Si quieres proponer una funcionalidad {#want-to-suggest-a-feature}

Adiciones pequeñas: abre una incidencia describiendo el caso de uso.

Cualquier cambio que afecte la superficie del lenguaje, el sistema de tipos o la
ABI de la biblioteca estándar: **escribe primero un RFC**. Plantilla:
`docs/rfcs/TEMPLATE.md` (aún no está disponible; redacta el RFC en formato libre
hasta que se incorpore).

Los RFC pasan por un **período de comentarios de dos semanas** antes de fusionarse. Los más grandes
(cambios en el sistema de tipos o el modelo de verificación) pueden llevar más tiempo.

### Si quieres implementar algo {#want-to-implement-something}

1. **Revisa el [rastreador de incidencias](https://github.com/verum-lang/verum/issues)** para ver el trabajo activo y comentar prioridades con los mantenedores.
2. **Reclámalo en una incidencia** antes de empezar; así evitas trabajo duplicado.
3. **Abre un PR en borrador (*draft*) pronto**: marca «WIP» en el título, sube el trabajo inicial
   y recibe comentarios antes de pulirlo.
4. **Pruebas y documentación** obligatorias para cualquier cambio no trivial.

## Configuración del entorno de desarrollo {#development-setup}

```bash
git clone <repository-url>
cd verum
./scripts/bootstrap.sh           # instala Rust 1.82+, LLVM 21 y solucionadores SMT incluidos
cargo build --release -p verum_cli
./target/release/verum --version
```

La configuración inicial (*bootstrap*) tarda entre 20 y 40 minutos en la primera ejecución
(predomina la compilación de LLVM).

### Trabajo en el compilador {#working-on-the-compiler}

```bash
cargo build -p verum_compiler
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench smt_obligations
```

Mapa de crates:
- `verum_lexer`, `verum_fast_parser`, `verum_ast`, `verum_types`,
  `verum_cbgr`, `verum_smt`, `verum_vbc`, `verum_codegen`,
  `verum_verification`, `verum_compiler`, `verum_cli`, `verum_lsp`,
  `verum_workbench`.

Consulta [Arquitectura → Mapa de crates](/es/docs/architecture/crate-map) para saber
qué hace cada uno.

### Trabajo en la biblioteca estándar {#working-on-the-stdlib}

```bash
cd core
# archivos .vr; edítalos directamente
cd ..
cargo test -p verum_compiler --test stdlib
```

### Trabajo en el sitio de documentación {#working-on-the-docs-site}

La documentación reside en el repositorio del sitio web
(un repositorio separado). El sitio es un proyecto de Docusaurus:

```bash
cd website
npm ci
npm run start
```

Consulta el README del sitio web.

## Estándares de código {#code-standards}

### Rust (código del compilador) {#rust-compiler-code}

- **Formato**: ejecuta `cargo fmt` antes de hacer commit. La CI lo exige.
- **Lints**: `cargo clippy --all-targets --all-features -- -D warnings`
  debe pasar sin errores.
- **Pruebas**: pruebas unitarias dentro del archivo con `#[cfg(test)]`; pruebas de integración
  en `tests/`. Cada nueva `pub fn` requiere un comentario de rustdoc con un
  ejemplo.
- **Política de pánicos**: los crates de biblioteca **no deben** entrar en pánico ante entradas del usuario
  (propaga `Result`). Los crates binarios (`verum_cli`) pueden entrar en pánico ante
  errores irrecuperables del sistema con un mensaje claro.
- **Código inseguro (`unsafe`)**: acompañado de un comentario `// SAFETY:` que justifique el
  invariante.

### Verum (biblioteca estándar + pruebas) {#verum-stdlib-tests}

- **`verum fmt`** antes de hacer commit.
- **`verum lint --strict`** debe pasar sin errores.
- **Tipos de refinamiento** siempre que el invariante sea fundamental.
- **`@verify(static)`** es el valor predeterminado; pasa a `@verify(formal)` en
  funciones críticas para la seguridad.

### Mensajes de commit {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

Tipos: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`. Ejemplo:

```
feat(smt): add SyGuS adapter integration

Route synthesis obligations (@verify(synthesize)) to a SyGuS-capable
adapter. The default adapter doesn't support SyGuS; the router now
checks the obligation kind at classification time and dispatches
accordingly.

Closes #1234.
```

### Flujo de pull requests {#pull-request-flow}

1. Haz un fork del repositorio.
2. Crea una rama: `feat/short-description` o `fix/short-description`.
3. Sube los cambios pronto y márcalo como borrador (*draft*).
4. Atiende los comentarios de revisión en commits adicionales; deja que los revisores
   vean la progresión.
5. Cuando esté aprobado, el mantenedor hace squash y fusiona (*merge*).

**No** hagas `force-push` a las ramas de un PR durante la revisión; se pierde el
contexto de la discusión. Se prefieren commits adicionales; el squash ocurre
al fusionar.

### Lista de verificación para revisión {#review-checklist}

Antes de solicitar una revisión:

- [ ] `cargo fmt` sin cambios pendientes.
- [ ] `cargo clippy -- -D warnings` sin advertencias ni errores.
- [ ] `cargo test --workspace` pasa completo.
- [ ] Los mensajes de commit siguen el formato.
- [ ] El nuevo comportamiento cuenta con pruebas.
- [ ] Los cambios en la API pública están documentados (rustdoc o documentación del sitio web).

## Licencias {#licensing}

Verum tiene doble licencia bajo **Apache-2.0 OR MIT**. Tus
contribuciones se aceptan bajo los mismos términos. Al enviar un PR
certificas el cumplimiento del Certificado de Origen del Desarrollador (*Developer Certificate of Origin*).

## Comunicación {#communication}

- **GitHub**: incidencias y PRs.
- **Discussions**: para preguntas abiertas que no sean reportes de errores.
- **Matrix**: `#verum:matrix.org`.
- **Horas de oficina semanales**: jueves a las 18:00 UTC en Matrix.
- **Seguridad**: `security@verum-lang.org` — clave PGP en `SECURITY.md`.

## Compatibilidad hacia atrás {#backwards-compatibility}

### Antes de la versión 1.0 {#before-1-0}

Verum se encuentra en fase previa a la 1.0. **Ocurren cambios incompatibles (*breaking changes*).** Intentamos minimizarlos
y los anunciamos en las notas de lanzamiento; no puede confiarse en la estabilidad de semver
durante el período previo a la 1.0.

### Después de la versión 1.0 {#after-1-0}

Semver estable. `1.x` no romperá los contratos de API de `1.x-1` sin una
ruta de obsolescencia de al menos una versión menor.

## Proceso de decisión del equipo central {#core-team-decision-process}

- **Consenso pasivo (*lazy consensus*)** para cambios no controvertidos. Deja el PR abierto
  durante 48 horas; si no hay objeciones → se fusiona.
- **Voto mayoritario** entre los mantenedores principales para cambios en el lenguaje o la
  ABI de la biblioteca estándar.
- **Aprobación de RFC** obligatoria para cualquier cambio en la gramática,
  el sistema de tipos, el modelo de verificación o el conjunto de códigos de operación de VBC (Verum Bytecode).

## Expectativas {#expectations}

- **Responde a las revisiones**: dentro de una semana si el cambio está bajo
  revisión activa.
- **Da seguimiento a las incidencias que abras**: cierra las incidencias puntualmente cuando se resuelvan;
  actualiza su estado si dejaste de trabajar en ellas.
- **Da la bienvenida a quienes recién llegan**: cada ingeniero de Verum fue alguna vez
  colaborador por primera vez.

## Reconocimiento {#recognition}

Las contribuciones se registran en las notas de lanzamiento y en el archivo
AUTHORS.
Las contribuciones destacadas —especialmente el esfuerzo sostenido en módulos
de la biblioteca estándar o nuevos backends de verificación— se agradecen en las
publicaciones del blog de lanzamiento.

## Temas relacionados {#related}

- **[Código de conducta](/es/docs/community/code-of-conduct)** — normas
  que asumimos mutuamente.
- **[Arquitectura → Mapa de crates](/es/docs/architecture/crate-map)** —
  qué hace cada crate.
