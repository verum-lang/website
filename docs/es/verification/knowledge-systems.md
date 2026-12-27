---
sidebar_position: 5
title: Perfil de verificación para sistemas de conocimiento
description: Un perfil reproducible de términos de prueba y un contrato de integración explícito para Noesis y otros sistemas que gestionan teorías, suposiciones y evidencia de verificación.
locale: "es"
canonicalId: "verification/knowledge-systems"
canonicalSha256: "15687d25f755d284"
slug: "/es/docs/verification/knowledge-systems"
---

# Perfil de verificación para sistemas de conocimiento {#knowledge-system-verification-profile}

Un sistema de conocimiento necesita más que un campo booleano «verificado». Debe
conservar qué se verificó, bajo qué suposiciones, mediante qué mecanismo
y si esa verificación se completó. Esta página define un perfil de Verum
estricto y reproducible, y los requisitos de interfaz para usarlo en Noesis.
El verificador nativo portable y el elaborador de código fuente con alcance léxico están disponibles.
Noesis los integra mediante trabajadores acotados; los indicadores de éxito almacenados nunca
reemplazan la reproducción del artefacto exacto.

## Inicio rápido {#quick-start}

Modela el informe estructurado `Accepted` / `Rejected` devuelto al validar un enunciado cerrado de término de prueba:

```verum
/// Structured verdict envelope mirroring accepted vs rejected proof-term reports.
type KernelVerdict is Accepted | Rejected(Text);

fn check_nonempty(label: &Text) -> KernelVerdict {
    if label.is_empty() {
        KernelVerdict.Rejected("empty statement")
    } else {
        KernelVerdict.Accepted
    }
}

fn main() {
    let stmt = "Pi(Type_0, Pi(x: Var 0, Var 1))";
    let v = check_nonempty(&stmt);
    assert(v is KernelVerdict.Accepted);
    print("knowledge-systems verdict: Accepted");
}
```

## El perfil mínimo de términos de prueba {#the-minimal-proof-term-profile}

La entrada es un certificado JSON `.vproof` cerrado que contiene `term` y
`claimed_type`. La autoridad es
`verum_proof::proof_checker::Certificate::verify` (reexportado por
`verum_kernel`), expuesto mediante
`verum check-proof`. Su cálculo incluye funciones dependientes, pares
dependientes y tipos de identidad con inducción de identidad basada completa. No tiene constructores
arbitrarios de axiomas ni de testigos de solucionadores.

En el nivel de términos de prueba, las suposiciones soportadas pueden ser ligadores Π explícitos
en un teorema condicional. Un fundamento o una construcción no soportados requieren
un perfil de verificador declarado distinto; una etiqueta de fundamento no puede extender las
reglas de inferencia de este perfil.

### Perfil exacto de código fuente Verum {#exact-verum-source-profile}

`verum_source_proof` utiliza el FastParser de producción y una interpretación
lógica explícita, `verum-source-pi-id/1`. Conserva un contexto de ligadores ordenado
y tipado con identidades estables antes de descender a términos de de Bruijn nativos.
Los tipos, los valores, las premisas explícitas y los nombres de universos permanecen distintos. La
sentencia cerrada incluye **todos** los parámetros: aceptar `Π(h : P). P`
no establece `P` sin `h`.

El transporte es un envoltorio JSON estricto que contiene `profile`, `source` (texto
UTF-8 real de Verum) y `declaration` (la declaración de nivel superior seleccionada).
Este es un portador de código fuente, no un segundo lenguaje de teoremas. Un pequeño ejemplo:

```verum
public theorem composition(a: Type, b: Type, c: Type,
    f: fn(a) -> b, g: fn(b) -> c, x: a): c proof = g(f(x));
```

En este **perfil lógico**, los tipos de función denotan funciones dependientes totales.
Esto no certifica la terminación ni los contratos de funciones ejecutables arbitrarias.
El fragmento soportado incluye tipos/universos explícitos, familias de funciones
dependientes, hipótesis de leyes dependientes de rango 2 solo con metaparámetros
(`fn<i: meta X>() -> E(...)`, instanciadas directamente mediante aplicación
explícita de término `law(j)` sin un argumento ficticio en tiempo de ejecución y
elaboradas al mismo producto dependiente que `forall i: X. ...`), aplicación,
tipos de igualdad/identidad y constructores de prueba soportados. Por ejemplo:

```verum
theorem apply_even(
    X: Type,
    Y: Type,
    r: fn(X) -> X,
    w: fn(X) -> Y,
    E: fn(Y, Y) -> Type,
    even: fn<i: meta X>() -> E(w(r(i)), w(i)),
    j: X
): E(w(r(j)), w(j))
proof = even(j);
```

Los nombres desconocidos se rechazan; las importaciones y los axiomas de nivel superior no relacionados no se
admiten silenciosamente en el contexto del teorema seleccionado. Las importaciones de bibliotecas, efectos,
definiciones recursivas y sintaxis no soportada necesitan sus propias extensiones verificadas.

### Transporte de igualdad y tácticas con alcance {#equality-transport-and-scoped-tactics}

El perfil soporta `intro`, `rewrite`, `cases` e `induction` sobre identidad,
`exact`, `assumption`, `reflexivity` y composición secuencial con `;`. Cada prueba exitosa produce un
certificado nativo ordinario, verificado tanto por sustitución como por normalización mediante evaluación.
Por ejemplo, la igualdad de dos índices transporta un valor entre los tipos
correspondientes en una familia dependiente:

```verum
public theorem transport(a: Type, p: fn(a) -> Type,
    x: a, y: a, equality: Path<a>(x, y), value: p(x)): p(y)
proof by rewrite < equality; exact(value);
```

`rewrite(h)` reemplaza las ocurrencias del extremo izquierdo de `h` en el objetivo por
su extremo derecho; `rewrite < h` invierte esta dirección. El emparejamiento utiliza la
estructura de términos con alcance léxico, incluidas las identidades de los ligadores, en lugar del texto del identificador.
`intro(name)` introduce un ligador de función dependiente; `intro(x, y)` introduce
dos. Un `intro` sin nombre crea un ligador anónimo utilizable por `assumption`.
Las secuencias anidadas preservan este alcance. Una prueba debe cerrar su objetivo restante;
las secuencias sin terminar y las tácticas después de una prueba completada se rechazan.

Las anotaciones de cuantificadores comparten el analizador regular de tipos, incluidas familias
dependientes y tipos de identidad. Esto permite que una prueba introduzca una hipótesis de igualdad
directamente a partir de su enunciado cuantificado:

```verum
public theorem symmetry(a: Type, x: a):
    forall y: a. forall equality: Path<a>(x, y). y == x
proof by intro(y, equality); rewrite(equality); reflexivity;
```

Coloque paréntesis alrededor del enlace cuando su tipo contenga un nombre calificado: fuera de esos
paréntesis, el primer punto termina la anotación e inicia el cuerpo cuantificado.
Los puntos dentro de argumentos de tipo delimitados siguen siendo parte de sus nombres calificados.

La reescritura construye una familia de tipos y transporta la evidencia a través del eliminador
nativo de identidad. Los caminos inversos se derivan usando la misma regla, sin un
axioma de simetría. La familia construida debe estar bien tipada por sí misma: cambiar un
índice no puede retipar silenciosamente un valor local que depende del índice original.
Reescribir hipótesis con `at` y el emparejamiento implícito por conversión quedan fuera de
este perfil. Las comprobaciones finales del núcleo siguen usando igualdad definicional.

### Inducción de identidad dependiente de la prueba {#proof-dependent-identity-induction}

Una prueba de igualdad puede aparecer en la propiedad que se está demostrando. Para un camino
`path: Path<a>(x, y)`, la inducción de identidad basada comprueba una familia que depende tanto
del extremo `y` como del propio camino. La evidencia en el punto base, con
reflexividad, se extiende a todo extremo y camino:

```verum
public theorem identity_induction(a: Type, x: a,
    family: fn<y: meta a>(Path<a>(x, y)) -> Type,
    base: family(x, @builtin_refl(x)),
    y: a, path: Path<a>(x, y)): family(y, path)
proof by induction path; exact(base);
```

`@builtin_refl(x)` construye la prueba de reflexividad de `Path<a>(x, x)` en este
perfil lógico. No introduce ninguna suposición. `induction path` abstrae el
camino y su extremo derecho del objetivo y reduce la obligación restante
al caso reflexivo. Aquí `exact(base)` suministra esa evidencia. `cases path`
es equivalente para pruebas de identidad; ambos se componen con `intro` y otras tácticas
soportadas. La misma regla soporta familias en distintos universos explícitos.

El certificado nativo contiene `IdElim(motive, base, path)`. Su motivo tiene tipo
`Π(y : A). Π(p : Id(A, x, y)). Type(v)`, su base tiene tipo
`motive(x, Refl(x))` y su resultado tiene tipo `motive(y, path)`.
Se reduce a la base solo cuando el camino se reduce a reflexividad. El mero hecho de tener
extremos iguales no vuelve reflexiva una prueba neutral, y la regla no
afirma que todas las pruebas de una igualdad coincidan. El constructor de certificado `J` existente
conserva su semántica de transporte dependiente de extremos.

### Hipótesis locales dependientes {#dependent-local-hypotheses}

La inducción de identidad generaliza automáticamente las hipótesis locales cuyos tipos dependen
del extremo o de la prueba de igualdad, incluidos otros locales que dependen de esas
hipótesis. Esto funciona para parámetros de declaración y locales introducidos por `intro`,
incluso cuando un valor dependiente aparece antes del camino en la lista de parámetros:

```verum
public theorem transport_local(a: Type, p: fn(a) -> Type,
    x: a, y: a, value: p(y), path: Path<a>(x, y)): p(x)
proof by induction path; exact(value);
```

El motivo de inducción cuantifica `value` en cada extremo. En la rama reflexiva,
`value` tiene tipo `p(x)`, por lo que `exact(value)` completa esa rama. El certificado
generado abstrae el valor de la rama con una lambda, realiza inducción de identidad
y aplica la función resultante al `value: p(y)` original. El teorema
conserva todos sus parámetros y suposiciones originales; ningún valor existente se convierte
a un tipo diferente.

La generalización preserva el orden de dependencia, el sombreado léxico y los parámetros explícitos
de universo. También maneja hipótesis cuyos tipos mencionan la propia prueba de igualdad,
y se compone con inducciones de identidad posteriores. Los nombres locales se refieren a sus
valores de rama reintroducidos. Los parámetros de extremo y camino en sí mismos permanecen
disponibles con sus tipos originales; use `x` y `@builtin_refl(x)` al expresar
el extremo reflexivo y la prueba en un término de rama.

El portador del camino, el origen fijo y los parámetros que requieren permanecen fijos.
La abstracción del objetivo utiliza emparejamiento estructural con alcance y debe producir una familia
bien tipada para un extremo y un camino arbitrarios. Una familia mal tipada se rechaza;
la generalización no justifica la eliminación de bucles fijos ni identifica pruebas
arbitrarias. Reescribir una hipótesis nombrada con `rewrite ... at ...` sigue siendo una operación
separada y no soportada en este perfil. Tanto los verificadores nativos como la reproducción independiente
de certificados en Lean validan las funciones dependientes generadas y los eliminadores de identidad
utilizando sus reglas existentes.

Compile el trabajador anfitrión independiente sin LLVM:

```sh
VERUM_NO_AUTO_PRECOMPILE=1 cargo build -p verum_source_proof --bin verum-source-replay
```

Se requiere la cadena de herramientas Rust configurada del repositorio. Un anfitrión confiable ejecuta
`verum-source-replay --worker` con un envoltorio de código fuente en stdin, a través del
supervisor compartido `verum_proof::process::run_worker`. La ejecución del trabajador tiene
límites de entrada/salida, tiempo de reloj de pared, CPU, pila y memoria. El uso directo del trabajador
es una interfaz de bajo nivel; el supervisor anfitrión suministra el límite de tiempo de reloj de pared.

Un informe exitoso contiene el SHA-256 completo del código fuente, el intervalo de bytes y el resumen de la declaración,
la identidad del elaborador, el telescopio ordenado, la conclusión con alcance,
la correspondencia de universos y el juicio nativo. La identidad del elaborador cubre
la implementación del analizador y de la traducción; el verificador nativo tiene una identidad
separada. Tanto la reproducción por sustitución como la reproducción por normalización mediante evaluación deben coincidir
(bajo `verum-native/1` o el perfil seleccionado explícitamente `verum-native-funext/1`).
Los consumidores decodifican la salida del trabajador mediante `SourceReport::decode_bounded` o
`SourceReport::decode_for`, que aplican una comprobación iterativa de envoltura de contenedores JSON con pila `O(1)`
(`REPORT_JSON_NESTING_LIMIT`) junto con los límites estructurales de `AdmissionLimits`, de modo que los informes de prueba
válidos con más de 128 contenedores JSON se decodifican limpiamente en pilas de hilos ordinarias.
El hash del código fuente identifica la entrada; no demuestra que la traducción sea correcta.
Oráculos independientes de enunciados/términos y pruebas de alcance adversarias ejercitan esa
frontera adicional.

Noesis admite este portador como `application/vnd.verum.source+json`. Solo la configuración
de inicio confiable selecciona `--verum-source-checker /absolute/path`; el contenido del corpus
y las solicitudes remotas no pueden elegir un programa. El motor comprueba las identidades de código fuente
e intervalo, reconstruye el enunciado completo a partir del telescopio, verifica
su igualdad respecto al tipo reclamado del certificado y repite la reproducción nativa usando
su propio verificador instalado. Un desacuerdo entre elaborador y verificador nativo no es concluyente.

Las dependencias Exact Source preservan citas y revisiones de artículos. **No**
certifican la equivalencia semántica entre la prosa y la formalización. La restauración del archivo
preserva esos bytes y enlaces, y la verificación se ejecuta nuevamente.
Un informe para una revisión no puede certificar una prueba modificada ni una revisión futura
a través de una instantánea histórica.

### Localización de errores en el código fuente {#locating-source-errors}

Un informe de código fuente fallido puede incluir `diagnostic_span`: un rango de bytes UTF-8
semiabierto y el SHA-256 de ese fragmento exacto. El hash completo del código fuente y
la declaración seleccionada vinculan su contexto. El rango es independiente del intervalo de la
declaración seleccionada; un error de análisis del módulo puede ocurrir fuera de esa declaración.
Un rango vacío marca un punto de inserción, incluido el final de la entrada.

Un consumidor comprueba los límites, las fronteras UTF-8 y ambos hashes antes de resaltar.
Las áreas de texto utilizan coordenadas UTF-16 y pueden normalizar CRLF a LF: la navegación debe
tener en cuenta esa proyección sin cambiar el código fuente almacenado. Si el texto, la
declaración o la proyección ya no coinciden, el cliente solicita una nueva comprobación
en lugar de buscar una palabra similar en otra parte. Un inspector de grafos lee la revisión
exacta verificada, nunca sustituye silenciosamente por la más reciente.

El informe conserva el diagnóstico principal del analizador o el rango de elaboración conocido
más interno. No es una lista exhaustiva de errores. Los informes históricos sin este campo
opcional siguen siendo legibles; los informes exitosos lo omiten. Las coordenadas no
otorgan autoridad de prueba. Los paréntesis agrupan expresiones sin agregar una regla
lógica: el término encerrado debe pasar las mismas comprobaciones nativas.

### Frontera de código fuente a objetivo {#source-to-goal-boundary}

Una declaración de código fuente y un término de núcleo tipado correctamente son entradas diferentes.
El puente antiguo compilador/táctica es una API distinta del perfil con alcance de código fuente
anterior. Sus límites de admisión permanecen:

| Punto de entrada | Entrada aceptada o rechazo explícito |
|---|---|
| `from_theorem_decl` | Proposiciones de teoremas/lemas sin parámetros y sin premisas en el vocabulario de proposiciones soportado; los parámetros genéricos, parámetros de valor y cláusulas `requires` devuelven `UnsupportedExpression` |
| `elaborate_theorem` | Utiliza la misma conversión de objetivo y requiere un cuerpo de prueba soportado; una traducción de objetivo no soportada no produce certificado |
| `from_fn_decl` | La conversión de contratos de funciones de código fuente devuelve `UnsupportedExpression`; la firma, el resultado, la relación del cuerpo y la semántica de conectivos no son suministrados por este puente |
| `from_refined_type` | La conversión de refinamientos de código fuente devuelve `UnsupportedExpression`; su tipo base real y ligador no se reemplazan por `Universe(0)` |
| `VerificationGoal` / `from_refinement` | La construcción explícita de objetivos formales sigue disponible; `from_refinement` requiere un `Term` del núcleo suministrado por el llamador para el tipo base y un predicado/contexto soportado |

Las API de bajo nivel requieren entradas formales con alcance correcto. No
establecen la traducción de una declaración arbitraria de código fuente, y construir
un objetivo no lo demuestra. La comprobación de contratos en tiempo de ejecución y SMT orientada al compilador
son rutas separadas con su propia evidencia y fronteras de confianza.

Las proposiciones literales booleanas están fuera de la codificación soportada del traductor
de código fuente. La CLI informa la elaboración no soportada como `Skipped`; una ejecución en la
que todos los teoremas se omiten falla a menos que se solicite `--allow-empty`.
Un perfil de admisión no debe usar esa anulación para reclamar cobertura de pruebas.

Los átomos de proposición libres pueden generalizarse como parámetros formales opacos;
esto es distinto de traducir el tipo de un parámetro de código fuente declarado.
Noesis debe vincular el `claimed_type` formal exacto a su enunciado previsto.
Una etiqueta «verificado» de un productor no establece esa correspondencia. El
[exportador de pruebas externas](./proof-export.md) rechaza los objetivos de prueba hasta que pueda
preservar el enunciado de código fuente tipado exacto.

La frontera de código fuente está implementada en
[`verification_goal.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/verification_goal.rs)
y [`tactic_elaborator.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/tactic_elaborator.rs).

`Certificate.metadata` no se inspecciona para la aceptación lógica. Un nombre de teorema,
ruta de código fuente, etiqueta de fundamento o recuento de recursos reclamado colocado allí
no debe otorgar autoridad a un consumidor.

## Reproducir aceptación y rechazo {#reproduce-acceptance-and-rejection}

Desde una copia de trabajo del lenguaje Verum, seleccione el binario explícitamente:

```bash
VERUM_BIN="$(command -v verum)"
"$VERUM_BIN" --version
shasum -a 256 "$VERUM_BIN"
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/identity_at_universe_0.vproof
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/adversarial/reject_free_variable.vproof
```

El certificado de identidad debe ser aceptado. El certificado con variable libre
debe ser rechazado con un diagnóstico de variable no ligada. Un fallo de instalación,
análisis o proceso no es el resultado negativo esperado. Cuando se evalúa un
verificador recién compilado, establezca `VERUM_BIN` en ese binario exacto;
un ejecutable instalado globalmente no tiene por qué contener los cambios del código fuente.

Para la colección de certificados registrada y los mecanismos de comparación:

```bash
"$VERUM_BIN" audit --proof-term-library --format json
"$VERUM_BIN" audit --differential-kernel --format json
"$VERUM_BIN" audit --differential-lean-checker --format json
```

Estas son comprobaciones distintas. La auditoría de la biblioteca ejercita los certificados
conservados. La comparación en proceso incluye los algoritmos directo y NbE
y un envoltorio respaldado por manifiesto alrededor del algoritmo directo. La comparación en Lean
ejecuta el verificador de referencia de Verum escrito en Lean; no
demuestra cada teorema de Verum en la lógica objeto propia de Lean.
Las herramientas externas faltantes, las entradas omitidas y los desacuerdos del verificador deben permanecer
visibles en el informe. Noesis debe exigir que sus comprobaciones seleccionadas se completen
antes de publicar un recibo de aceptación.

Para la propiedad del código fuente y de las pruebas, consulte
[`check_proof.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/check_proof.rs),
[`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs)
y los [ejemplos canónicos](https://github.com/verum-lang/verum/tree/main/core/verify/proof_term_examples).

## Límites de la reconstrucción a partir de diagnósticos {#limits-of-reconstruction-from-diagnostics}

Si dos historias producen diagnósticos conservados idénticos pero requieren respuestas
diferentes a una consulta histórica, ningún decodificador total de esos diagnósticos puede responder
correctamente para ambas. Esto requiere igualdad de la representación conservada **completa**;
la igualdad de un subconjunto seleccionado de campos es insuficiente.
El resultado general se demuestra en `VerumExternalReplay.DiagnosticFactorization`
y se comprueba como certificados portables mediante
`verification/certificates/check_diagnostic_fibres.py`. Aplicarlo a una implementación de almacenamiento
o fusión requiere evidencia separada para la colisión de proyección
y las respuestas diferentes. No certifica esa implementación.

## Evidencia que Noesis debe conservar {#evidence-that-noesis-must-retain}

Lo siguiente es un contrato de consumidor, separado del formato de transmisión actual `.vproof`.
Puede implementarse sin depender de SYNARC.

| Registro | Significado requerido |
|---|---|
| Statement | Enunciado formal exacto, su codificación y un enlace estable a la afirmación legible por humanos |
| Environment | Suposiciones, definiciones, importaciones y sus identidades de contenido; el fundamento lógico seleccionado |
| Artifact | Bytes exactos del certificado y un hash de contenido; procedencia del productor |
| Checker profile | Identidad del ejecutable, versión del verificador/cálculo, política de decodificación e invocación |
| Resource policy | Límites declarados, uso observado cuando esté disponible, resultado de tiempo agotado o agotamiento |
| Result | Aceptado por este perfil, certificado rechazado o verificación incompleta/no disponible, con diagnósticos |
| Translation | Enunciados de origen/destino y la evidencia de que sus significados previstos corresponden |

Un certificado rechazado no demuestra la negación de su teorema reclamado.
Una comprobación incompleta no demuestra ni el teorema ni su negación. Una comprobación exitosa
demuestra el juicio formal bajo las suposiciones del perfil; no
verifica una glosa en lenguaje natural ni una afirmación empírica sobre el mundo.

Cada cambio de dependencia crea un nuevo contexto de verificación. Los resultados pueden
reutilizarse solo cuando todas las identidades del enunciado, del entorno y de la política siguen
coincidiendo, o cuando un transporte verificado establece la preservación requerida. Un
título de teorema o una cadena de cita idénticos son insuficientes. Conserve el
recibo anterior para su contexto anterior en lugar de reescribir silenciosamente su significado.

## Fundamentos y traducciones {#foundations-and-translations}

`foundation_profile::FoundationDistribution` clasifica las citas de marco
declaradas, informa los nombres no resueltos y comprueba una colección finita de
incompatibilidades conocidas. En particular, el conflicto UIP/univalencia debe
interpretarse en el mismo alcance de tipo/universo: UIP para una familia restringida
de conjuntos es diferente de afirmar UIP para todos los tipos en un universo
univalente. Una etiqueta de categoría por sí sola no puede zanjar esa distinción.

Noesis debe mantener separados los entornos de teorías y hacer explícitas las
interpretaciones. Para una traducción `T` de la teoría `A` a la teoría `B`, la preservación
de pruebas requiere un mapa justificado desde cada derivación fuente admitida
`A ⊢ p : P` hasta una derivación destino `B ⊢ T(p) : T(P)`, con las suposiciones traducidas
registradas. La fidelidad, la conservatividad y la equivalencia son
propiedades más fuertes y necesitan sus propios argumentos. Un archivo destino que
introduce `T(P)` como un axioma ha registrado una suposición, no ha transportado
su prueba fuente.

Por lo tanto, la [exportación de pruebas](./proof-export.md) y la
[reproducción en demostradores externos](../architecture/external-prover-verification.md)
deben clasificarse según el artefacto que realmente comprueban:
los andamios de enunciados, las derivaciones formales y las exportaciones condicionales
de metateoría tienen distinta fuerza probatoria.

## Disciplina de recursos {#resource-discipline}

La admisión de certificados nativos comprueba el alcance de los ligadores durante el recorrido estructural.
Una variable fuera de alcance produce `unbound_variable` en la etapa de `admission`,
incluidas las apariciones en argumentos descartados, campos de tipos de datos y ramas
de inducción. Una validación de alcance exitosa no implica una comprobación de tipos exitosa.

Un servicio de pruebas acepta artefactos no confiables. Los límites deben cubrir la decodificación,
el tamaño y la profundidad del término, la conversión, las asignaciones y el proceso externo. Un contador
de combustible en una rutina de reducción no acota toda la transacción de verificación
ni su pico de RAM. Utilice aislamiento de procesos y límites de recursos externos
cuando el verificador seleccionado no proporcione esas garantías.

El contrato previsto es monótono en evidencia: agotar un presupuesto no otorga
ninguna nueva autoridad lógica. Un servicio puede reintentar con un presupuesto mayor mientras
conserva el enunciado y el entorno. Su recibo debe distinguir un
intento acotado de un rechazo completado y no debe convertir una forma normal truncada
en una forma normal afirmada.

## Qué hace posible esta arquitectura {#what-this-architecture-makes-possible}

La dirección útil de Verum es una interfaz común e inspeccionable entre el
código ejecutable, los términos de prueba y las dependencias de teorías. Para Noesis, eso
respalda varias capacidades concretas:

- **Reutilización de conocimiento consciente de suposiciones:** preservar qué resultados siguen
  disponibles cuando cambia un fundamento, una definición o un teorema importado.
- **Trabajo entre teorías verificado:** separar las traducciones de vocabulario de las
  interpretaciones que preservan pruebas y conservar las obligaciones de cada puente.
- **Múltiples productores de pruebas:** humanos, tácticas, solucionadores y agentes cognitivos
  pueden proponer artefactos a través de la misma interfaz de admisión. Su identidad
  no altera el requisito de prueba.
- **Verificación acotada y revisable:** mantener el trabajo inacabado accionable,
  reproducible y distinto de las afirmaciones establecidas.

Estos son requisitos arquitectónicos con interfaces comprobables. Completarlos
significa que un adaptador real preserva estas distinciones a través de la importación, la verificación,
el almacenamiento y la recuperación. El perfil no presupone un decididor general de
consistencia, un fundamento universal ni una traducción automática de pruebas.