---
sidebar_position: 21
title: Reproducción nativa de pruebas
description: "Documentación de Verum: Reproducción nativa de pruebas."
locale: "es"
canonicalId: "tooling/native-proof-replay"
canonicalSha256: "ef1fabdbd9761853"
slug: "/es/docs/tooling/native-proof-replay"
---

# Reproducción nativa de pruebas {#native-proof-replay}

`verum_proof` es la implementación portable del verificador nativo de términos de Verum. El núcleo del compilador reexporta esta implementación, de modo que las integraciones embebidas y los consumidores del compilador aplican las mismas reglas. El paquete no requiere el compilador, LLVM ni un solucionador SMT.

## Inicio rápido {#quick-start}

Ejecuta la contraparte ejecutable en Verum del juicio de identidad polimórfica comprobado por `verum_proof` bajo `verum-native/1`:

```verum
/// Polymorphic identity — the executable counterpart to the `verum-native/1`
/// judgment `Pi(Type_0, Pi(x: Var 0, Var 1))`.
fn identity<A>(x: A) -> A {
    x
}

theorem additive_identity_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn main() {
    assert_eq(identity(42), 42);
    assert_eq(identity("verum-native/1"), "verum-native/1");
    print(f"native proof term identity(42) = {identity(42)}");
}
```

## Juicio exacto {#exact-judgment}

El perfil `verum-native/1` admite un juicio cerrado `term : statement`. Sus términos admiten funciones dependientes, pares dependientes, universos y tipos identidad con eliminación. Las variables utilizan índices de de Bruijn. Las variables de universo con nombre son parámetros formales; no se importan axiomas de términos arbitrarios desde los metadatos.

Un juicio contiene un `statement` suministrado de forma independiente y un `certificate` con `term`, `claimed_type` y `metadata` inertes. El `statement` debe coincidir exactamente con el tipo declarado decodificado. Tanto el verificador por sustitución como el verificador por normalización mediante evaluación deben aceptarlo. La verificación incluye la buena formación del tipo declarado, no solo la comparación con el tipo inferido.

Este ejemplo completo demuestra que todo tipo en el primer universo posee una función identidad:

```json
{
  "profile": "verum-native/1",
  "statement": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
  "certificate": {
    "term": {"Lam": [{"Universe": 0}, {"Lam": [{"Var": 0}, {"Var": 0}]}]},
    "claimed_type": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
    "metadata": {}
  }
}
```

Guárdelo como `identity.json` y luego ejecute desde el árbol de código fuente de Verum:

```sh
cargo run -p verum_proof --features process --bin verum-proof < identity.json
```

El proceso emite un único informe JSON. Un informe exitoso incluye `outcome: "accepted"`, `accepted: true`, `diagnostic: null`, el perfil lógico y una identidad derivada de los archivos fuente exactos de verificación. Los informes también registran los límites de admisión seleccionados y, para la reproducción aislada, la política de proceso solicitada y los topes instalados del sistema operativo. Un fallo finaliza con código de salida distinto de cero. La identidad del verificador respalda la reproducibilidad; no constituye una firma digital ni una prueba de corrección lógica del verificador.

## Igualdad definicional {#definitional-equality}

Para una función dependiente, la conversión compara ambos lados en el mismo argumento ligado fresco. Por ejemplo, si `g c` es una función, entonces `λx. g ((λy. c) x) x` y `g c` son definicionalmente iguales. La aplicación interna se reduce a `c`. Reemplazarla por `x` preserva una dependencia real, por lo que la reflexividad por sí sola no puede establecer esa igualdad para un `g` arbitrario. El perfil intensional admite la primera igualdad por reflexividad.

Los parámetros de universo varían independientemente sobre los números naturales. Dos expresiones de nivel son iguales exactamente cuando toda asignación les otorga el mismo valor. Por ejemplo, `max(u, u + 1)` equivale a `u + 1`. Las expresiones `max(u, v)` y `u` difieren cuando `v > u`. Los desplazamientos compactos conservan su valor matemático a través de la frontera de enteros del formato de intercambio.

## Extensionalidad funcional {#function-extensionality}

El perfil separado `verum-native-funext/1` añade la extensionalidad de funciones
dependientes. Un término `FunExt` proporciona `function_type`, `lhs`, `rhs` y
`pointwise`. Para un tipo función Π(x : A). B(x), el verificador exige que ambas
funciones tengan ese tipo y una prueba de Id(B(x), lhs(x), rhs(x)) para todo x.
Entonces produce Id(Π(x : A). B(x), lhs, rhs). Se admiten dominios arbitrarios y
familias de codominios dependientes; probar una cantidad finita de entradas no
puede aportar esta premisa.

El verificador debe seleccionar explícitamente el fundamento, y el juicio debe
nombrar ese perfil exacto:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --foundation function-extensionality < extensional-judgment.json
```

Los invocadores embebidos seleccionan `Foundation::FunctionExtensionality`
mediante `process::replay_with_foundation`. Las API predeterminadas de
reproducción y certificados siguen siendo intensionales. Los metadatos y un
nombre de perfil enviado no pueden habilitar el principio adicional por sí solos.
Un informe exitoso registra el perfil seleccionado.

Las pruebas de extensionalidad permanecen opacas: no se reducen a reflexividad,
incluso para extremos idénticos. La regla no añade ni reflexión de igualdad ni
irrelevancia de pruebas. Tanto los algoritmos nativos como el verificador
independiente de Lean validan la premisa dependiente. La formulación directa en
Lean utiliza `funext`, cuya auditoría de fundamentos reporta `Quot.sound`. Esta
es una suposición fundacional explícita, no un axioma específico del proyecto ni
una prueba de corrección de todo el verificador. La elaboración de código fuente
bajo `verum-source-pi-id/1` sigue siendo intensional; esta capacidad nativa no
añade una táctica `funext` en el lenguaje fuente.

## Contratos finitos de funciones fuente {#finite-source-function-contracts}

El perfil explícito `verum-source-finite/1` conecta los cuerpos de funciones
ordinarias con sus cláusulas `requires` y `ensures`. Admite valores booleanos y
tipos de variantes cerrados sin campos, variables locales inmutables, expresiones
`match` completas sin guardas, condicionales y llamadas acíclicas a funciones
auxiliares locales, incluidas auxiliares con contrato. Los constructores deben
estar cualificados por su tipo declarante. Los operadores de igualdad en este
perfil comparan valores booleanos; las relaciones entre variantes pueden usar
coincidencia de patrones.

Por ejemplo, la rama en `publish` establece el requisito de `finish`:

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn publish(ready: Bool, accepted: Bool) -> Bool
    ensures result == (ready && accepted)
{
    if ready { finish(ready, accepted) } else { false }
}
```

El productor traduce cada cuerpo real de función y vincula su valor calculado a
`result` en sus postcondiciones. Para cada función con contrato construye una
prueba de que, para toda combinación de constructores de entrada, la conjunción
de las precondiciones implica la conjunción de las postcondiciones. Cada llamada
a una función auxiliar con precondición aporta una prueba separada de que el
requisito se cumple siempre que se ejecuta dicha llamada. Estas obligaciones
incluyen tanto las llamadas en contratos como las llamadas en cuerpos de
funciones.

Las obligaciones siguen la evaluación: `if`, `match`, `&&` y `||` resguardan las
ramas que seleccionan; los argumentos de función y los inicializadores locales
siguen siendo ansiosos aunque sus valores no se utilicen. Las cláusulas de
contrato forman una conjunción ordenada con evaluación en cortocircuito. Una
llamada usada para evaluar una precondición no puede asumir esa precondición ni
una cláusula posterior. Una función auxiliar sin `requires` debe justificar sus
propias llamadas para toda entrada, incluso cuando su invocador suministra un
argumento constante.

La inducción dependiente completa proporciona todos los casos de entrada; ambos
verificadores nativos validan las hojas por reducción. Los contratos de
funciones auxiliares, los requisitos de llamada y el contrato de la función
seleccionada forman un único paquete equilibrado de pruebas mediante pares
dependientes. Cada componente debe verificarse: `ensures true` no puede ocultar
una llamada inválida ni una promesa falsa de una función auxiliar. Ni un
resultado booleano del anfitrión ni un campo de estado de obligación sustituye a
la evidencia. La reproducción independiente en Lean verifica el mismo certificado,
y la traducción directa a Lean verifica los términos de prueba emitidos.

Envíe el ejemplo completo como `source` en una solicitud con
`"profile": "verum-source-finite/1"` y `"declaration": "publish"`:

```sh
cargo build --locked -p verum_source_proof --bin verum-source-replay
target/debug/verum-source-replay --worker < request.json
```

Para comprobar si las precondiciones admiten alguna entrada, ejecute `verum-source-replay --check-requires < request.json` con una versión que admita esta opción. Seleccione `finish` en el ejemplo anterior. Todo testigo debe cumplir `ready = true`. El campo `implementation.requires_evidence.status` ofrece un resultado independiente del veredicto del contrato. El valor `inhabited` incluye una tupla verificada, `empty` demuestra que ninguna tupla cumple las condiciones e `inconclusive` deja la cuestión abierta. Para `publish` el resultado es `unconditional` porque la función carece de precondiciones.

Un informe exitoso incluye el juicio cerrado, la función traducida y su tipo,
los hashes exactos de la fuente y de la declaración, y los hashes de las
declaraciones de auxiliares y tipos utilizadas por la prueba. Sus entradas
`implementation.obligations` ubican cada componente del paquete por propietario,
clase y, para obligaciones de llamada, rango exacto de llamada y función
invocada. Un componente fallido identifica la llamada o el contrato de función en
el rango fuente del diagnóstico. La función seleccionada debe tener una
postcondición explícita. Las construcciones no admitidas se rechazan incluso en
argumentos sin uso o en ramas inalcanzables. Agotar un presupuesto de entrada,
prueba, proceso o salida es inconcluso; nunca establece una prueba ni un
contraejemplo.

Ejecute `verum-source-replay --supervised < request.json` para supervisar el tiempo transcurrido y la memoria residente del proceso hijo. Use `--supervised --check-requires` para comprobar también las precondiciones. El comprobante `verum-source-supervised/1` recoge los límites solicitados en `worker.requested` y los límites confirmados del sistema operativo en `worker.installed`. Si falta la confirmación, `worker.installed` vale `null`.

Consulte primero el resultado global `outcome`. El supervisor distingue entre el agotamiento de recursos (`resource_exhausted`), el rechazo (`rejected`) y la falta de soporte (`unsupported`). Una comprobación incompleta de las precondiciones impide obtener `accepted`, aunque se haya demostrado el contrato. El campo `report` contiene el resultado directo cuando está disponible. La comprobación nativa se ejecuta en el proceso que verifica el código fuente, por lo que `report.native.worker` vale `null`. Para obtener un comprobante nativo aparte, envíe `report.judgment` a `verum-proof`.

El [fixture de transición](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/finite_transition.vr)
expresa la preservación de invariantes y el refinamiento puntual como funciones
ordinarias de Verum. El [fixture de llamadas con contrato](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)
añade auxiliares anidadas y llamadas resguardadas. Ambos incluyen comprobaciones
ejecutables sobre todas las entradas que satisfacen las precondiciones de su
punto de entrada.

La prueba establece los contratos fuente traducidos bajo precondiciones
explícitas. No establece que esas precondiciones sean satisfacibles ni que los
contratos capturen todo requisito previsto. Las definiciones auxiliares
permanecen en el cómputo traducido; esto no es reutilización de pruebas de
módulos opacos. El elaborador de código fuente forma parte del límite de
confianza; el descenso del compilador, el comportamiento ejecutable, la propiedad
en el montículo, la planificación y la vivacidad requieren argumentos de
correspondencia separados. El perfil rechaza aritmética, mutación, recursión,
llamadas externas y declaraciones con atributos o dependientes de contextos. Las
especificaciones circulares se rechazan junto con los cuerpos recursivos. En
Verum Studio, abra **Execution options**, seleccione **Finite function contract**
en **Proof scope** e introduzca el nombre de la función en **Proof declaration**.
**Check a declaration** utiliza ese perfil exacto; **Logical theorem** selecciona
el perfil intensional separado para teoremas. Las herramientas de agente
revisadas aceptan la misma selección explícita mediante `proof_profile`.

## Observaciones y lecturas reversibles {#reversible-observations-and-readouts}

La batería de reproducción `verification/certificates/check_adaptive_observation.py`
verifica leyes universales para añadir una observación XOR conservando su fuente,
recuperar el estado original aplicando la elevación dos veces y transportar una
lectura a través de un refinamiento demostrado. Las lecturas parciales preservan
el valor `Option` completo, incluida la ausencia. Un teorema de fibras separadas
demuestra por qué una observación que fusiona objetivos distintos no puede
reconstruir ambos.

Estas pruebas cuantifican sobre tipos y funciones arbitrarios con niveles de
universo independientes. Las leyes de elevación con valor de función utilizan el
fundamento extensional explícito; las demás leyes permanecen intensionales. Los
controles rechazan borrar la fuente, reconstruir bits arbitrarios mediante una
lectura constante y omitir evidencia requerida. La fuente equivalente en Lean es
`VerumExternalReplay/AdaptiveObservation.lean`. Ninguna reproducción establece
una traducción de código en tiempo de ejecución, un registro físico finito, el
costo de ejecución ni garantías de riesgo estadístico.

## Factores observacionales condicionados por acciones {#action-conditioned-observational-factors}

El módulo de reproducción en Lean [ActionQuotient](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionQuotient.lean)
verifica una proyección de estados concretos a estados abstractos. Su contrato
`Factor` preserva el resultado de cada acción y de cada consulta, incluida la
indefinición semántica. Estas leyes de un solo paso preservan el comportamiento
bajo toda secuencia finita de acciones. Los estados concretos pueden ser
infinitos: una proyección de contador demostrada universalmente puede seguir
teniendo un espacio de estados abstractos finito.

`check_sound` exige cobertura completa de los estados concretos, acciones y
consultas. Una verificación exitosa sobre filas muestreadas no aporta esa
cobertura. Para un dominio infinito, el contrato necesita una prueba universal o
una restricción justificada a un invariante cerrado. El agotamiento del
verificador y la suspensión por recursos siguen siendo inconclusos; no pueden
ocupar el lugar de la indefinición semántica.

Un espacio de estados finito no implica un reloj finito autónomo. Un transductor
de un solo estado puede reflejar una edad externa no acotada. `Separating` exige
además que los estados abstractos distintos tengan un comportamiento futuro
distinguible; identifica clases de comportamiento en la imagen de la proyección,
sin demostrar la alcanzabilidad de todos los estados abstractos. La divisibilidad
del reloj necesita una acción de fase conmutativa y un reloj mundial cerrado
demostrado. Relacionar su período con el orden de un grupo de unidades requiere
un argumento separado de teoría de grupos y de correspondencia de implementación.

[WorldDescent](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WorldDescent.lean)
incluye el entorno fuente en el estado concreto. Un testigo requiere cobertura
del mundo declarado, concordancia de las acciones completadas con sus
transiciones y preservación de cada lectura. Por lo tanto, transporta todas las
relaciones de acción del mundo, incluidas las acciones identidad, hacia el
observador. La dependencia de entradas externas puede ser válida cuando dichas
entradas respetan este contrato. Una lectura de edad absoluta no puede descender
a una fase repetitiva si dos edades con esa fase tienen valores de lectura
distintos. La divisibilidad del reloj exige además un incremento de fase
demostrado y el cierre real del mundo; un ciclo interno del programa por sí solo
no aporta ninguno de los dos.

Estas son pruebas sobre modelos en Lean. No certifican un ejecutable arbitrario,
una representación aprendida, la adquisición dentro de un presupuesto ni la
correspondencia con un mundo externo. No son tácticas adicionales de prueba sobre
código fuente ni una pasada automática de verificación de Rust a Verum.

## Reutilización de evidencia de ejecución {#reusing-execution-evidence}

El módulo de Lean [ReadEvidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadEvidence.lean)
demuestra la concordancia completa de informes para el modelo existente de
ejecución finita de primitivas y llamadas. Con código, semántica de primitivas,
límites y uso inicial idénticos, las entradas solo necesitan coincidir en la
huella conservadora de entrada del modelo. Esa huella incluye los operandos de
entrada de cada instrucción, incluidas las llamadas ansiosas y las instrucciones
cuyos resultados no se utilizan. Las entradas ausentes siguen siendo distintas de
los valores presentes. El teorema preserva las detenciones, todos los registros
retenidos, el uso y los diagnósticos, no solo la salida seleccionada.

El modelo utiliza su medidor acotado especificado y no cubre instrucciones
nativas de bifurcación ni de plegado. Una traza en tiempo de ejecución que
registra todo el entorno de entrada necesita una concordancia más fuerte que la
que proporciona esta huella. La reutilización nativa también requiere propiedad
semántica inmutable, comprobaciones de interfaz y ciclo de vida específicas del
destinatario, y una selección exitosa de la raíz. Reutilizar evidencia de
ejecución histórica no equivale a ejecutar el programa de nuevo: un adaptador
debe contabilizar por separado la ejecución compartida real y el trabajo de
admisión del destinatario. Estas pruebas no instalan una caché en tiempo de
ejecución ni certifican un adaptador externo arbitrario.

[ReadReuse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadReuse.lean)
conecta esta huella con la semántica existente de vinculación de entradas. Su
certificado calculado puede excluir estado o puertos externos seleccionados solo
cuando ningún operando de entrada ejecutado de forma ansiosa hace referencia a
ellos. Una instrucción no utilizada que puede fallar sigue contribuyendo a la
huella. Una lectura en un corte y consulta fijos puede conservar su valor
mientras cambia un puerto excluido del prefijo revelado; las lecturas
dependientes del prefijo no satisfacen ese certificado. Las ranuras de
vinculación válidas por constructor y el ancho de entrada verificado implican una
vinculación exitosa en el modelo puro de valores; el éxito de la vinculación no
necesita asumirse por separado. Todos los puertos relevantes deben coincidir,
incluido si hay un valor presente. Con anchos de entrada iguales, la misma
interfaz y el mismo presupuesto inicial, el modelo también preserva el resultado
completo de admisión, el informe de ejecución y el presupuesto resultante,
incluidos los rechazos. La finalización exitosa y la salida seleccionada
demuestran entonces el mismo valor en el descenso tipado puro existente.

Este modelo de vinculación proyecta valores; no ejecuta código externo de
clonación. Una implementación nativa puede clonar cada ranura de vinculación,
incluidos los puertos no utilizados. Una implementación arbitraria de `Clone` en
Rust puede entrar en pánico o modificar estado observable, y una cota `Copy` por
sí sola no impide una implementación personalizada de `Clone`. Por lo tanto, la
independencia de instrucciones no establece la independencia completa de
llamadas nativas. La clonación, la comparación de interfaces, la asignación de
memoria y las trazas capturadas requieren su propia correspondencia de
implementación.

Esto permite razonar sobre compartir un valor de lectura exitoso entre distintos
candidatos de observador. Cada candidato conserva su propio dominio de
actualización, corte, nombre, precio y evidencia. Valores de lectura iguales no
transfieren una capacidad `Reading` entre cortes, y un fallo posterior de
actualización pertenece a su propio candidato. El rechazo por recursos no puede
almacenarse en caché como indefinición semántica. El teorema no aporta ninguna
caché en tiempo de ejecución ni permiso para omitir la admisión del
destinatario; implementar la reutilización sigue exigiendo propiedad nativa y
correspondencia contable.

## Soporte de dominio y recorridos retenidos {#domain-support-and-retained-scans}

[DomainSupport](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainSupport.lean)
separa las leyes generales de soporte de un modelo finito exportado de
transiciones memorizadas. Las leyes generales preservan el soporte bajo salidas
iguales punto a punto, combinan predicados de caso separados mediante conjunción
y componen un recorrido parcialmente acumulado con su sufijo restante. La
reutilización exige una clave de dominio exacta y una entrada retenida cuyo
valor sea el soporte de las mismas salidas hijas inmutables.

Intersecar **soportes de caso** es distinto de intersecar conjuntos de bits de
dominio. Un conjunto de bits de salida de `3` interseca tanto al dominio `1` como
al dominio `2`, mientras que esos dos dominios tienen intersección vacía.
Reemplazar las dos comprobaciones de soporte por una única comprobación sobre
el dominio intersecado descartaría un caso válido.

La reproducción congelada `synarc-domain-support-native-v1` verifica pasos
memorizados unarios capturados, cambios locales de conteo de celdas, rechazos
cobrados y estados de continuación. Conserva el alcance de ese formato de
exportación; no certifica diseños alternativos de productor. Los totales para
carriles de productor no registrados se verifican en cuanto a consistencia
aritmética, no se reconstruyen a partir de la ejecución. Su control de
propietario externo concierne al límite de aplanamiento existente. Estas
observaciones finitas y leyes algebraicas generales no establecen la
planificación, el comportamiento de asignación ni un refinamiento universal de
código Rust.

El adaptador `synarc-domain-incidence-native-v2` verifica una representación
diferente: grupos inmutables de posiciones de constructor originales, indexados
por dominio exacto de argumento. [DomainIncidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainIncidence.lean)
demuestra que el agrupamiento preserva cada posición indexada y su multiplicidad.
El plan capturado debe ser igual al agrupamiento canónico de las posiciones
originales consumidas, incluido su orden. La reproducción de expansión verifica
máscaras de casos parciales y completas, omisión de grupos vacíos,
continuaciones hijas en propiedad, rechazos cobrados y cambios locales de celdas
retenidas.

Esta exportación describe constructores unarios. Registra cursores de expansión y
conteos de celdas, pero no el contenido del bloque anexado por Rust. Por lo
tanto, esas observaciones no demuestran la escritura de publicación, el
comportamiento de aridad superior ni implementaciones sustitutas del productor.
Las leyes generales de agrupamiento y las observaciones nativas finitas
conservan estos alcances diferenciados.

## Compromiso de adición y observaciones de traspaso {#append-commitment-and-handoff-observations}

El [adaptador de traspaso de adición](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_append_handoff_export.py)
verifica los formatos explícitos de observación `synarc-causal-constructor-native-v4`
y `synarc-causal-constructor-native-v5`. Verifica que el índice del catálogo
esté comprometido antes de entregar una expresión, que una transacción pendiente
conserve su identidad y cursores ordinarios de planificación, y que los pasos
rechazados preserven cada campo de instantánea registrado. El propietario y las
salidas emitidos deben coincidir con la misma llegada observada previamente por
el indexador. La igualdad de instantáneas utiliza datos exactos, no igualdad de
resúmenes criptográficos ni un indicador de éxito suministrado por el productor.

Las [leyes generales de traspaso](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/AppendHandoff.lean)
establecen las condiciones de la función de traspaso proyectada. El formato
anterior registra un indicador `append_ready` sin el cursor necesario para
derivarlo. El formato más reciente exporta tanto el cursor de despertar sin
procesar como el propietario pendiente del catálogo. Su [modelo de despertar](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WakeHandoff.lean)
deriva la disponibilidad a partir del índice pendiente, la longitud del catálogo
comprometido y el recorrido completo del constructor. La reproducción verifica el
reinicio del cursor al comprometer, cada visita pagada y actualización de
constructor, y la secuencia completa y ordenada de visitas antes del traspaso.
La inducción demuestra que una secuencia completada visita exactamente los
índices de constructor en orden, sin visitas omitidas ni repetidas.

El propietario pendiente debe concordar con la misma llegada indexada y el
propietario emitido. Durante la indexación, la publicación mostrada de un
constructor puede cambiar porque es una búsqueda en el banco creciente de
publicaciones. La reproducción verifica esa búsqueda frente al banco registrado
por separado de los campos retenidos del constructor.

Ambos formatos describen observaciones finitas congeladas. La reproducción
conserva las identidades de fuente, binario, exportación y recibo, y verifica
controles independientes de mutación. Ni produce un certificado nativo de Verum
ni demuestra ejecuciones arbitrarias de Rust. El estado oculto en tiempo de
ejecución, el comportamiento de asignación, la semántica de expresiones y la
correspondencia universal de implementación requieren evidencia adicional. El
éxito en esta exportación acotada no implica que otras pruebas del mismo
productor pasen. Las implementaciones modificadas del productor siguen siendo
objetivos de verificación separados.

La [prueba de fusión derivada del código fuente](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/check_constructor_merge.py)
va más allá de estas observaciones para el método `merge` real del constructor.
Compila declaraciones de método y de tipo sin modificar a partir de las fuentes
nativas retenidas. Los metadatos de rustdoc se verifican frente a testigos
exhaustivos de campos y variantes compilados con la configuración nativa de MIR:
el `cfg(doc)` implícito de rustdoc no debe cambiar la disposición admitida en
memoria. El MIR del método seleccionado debe permanecer idéntico cuando estos
testigos están presentes. Lean verifica la igualdad completa de registros para
entradas y campos retenidos arbitrarios. El mismo modelo de despertar acepta un
marco retenido arbitrario, por lo que la prueba conecta el reinicio de la
implementación con el modelo cuando se cumple su condición habilitante. Ninguna
premisa asume que los campos no tocados se preservaron.

El perfil de ticket de nacimiento también extrae el descriptor real compartido
`idle`. Su resultado es el indicador explícito de reposo; un nombre de fase por
sí solo no establece la elegibilidad. La prueba compone ese descriptor con el
reinicio y preserva el marco completo de ticket en construcción, ticket
admitido, ticket activo, montículo y tupla. Este es un resultado de primitiva por
visita. La finalización del bucle de despertar de Rust circundante sigue siendo
una obligación de correspondencia separada.

Los campos con propiedad siguen siendo valores arbitrarios, en lugar de
sustitutos de contenedores vacíos. La interfaz frontal rechaza operaciones sobre
campos no interpretados y retiene escrituras anteriores a un pánico por
aritmética verificada. Las mutaciones semánticas compiladas deben producir
contraejemplos. Esta prueba de primitiva asume una referencia exclusiva válida y
confía en la selección de fuentes revisada, el compilador de Rust y el traductor
MIR, incluidas sus comprobaciones nativas de metadatos. Este adaptador
experimental de extracción es herramental de verificación externo, no el núcleo
de pruebas de Verum ni un certificado nativo de Verum. Todavía no demuestra la
indexación del montículo circundante, el conteo de referencias, el bucle de
despertar, el planificador ni el código máquina. Las comprobaciones de asignación
nativa son controles finitos separados; no establecen esas afirmaciones
universales.

## Valores compartidos en exportaciones externas {#shared-values-in-foreign-exports}

El [códec de observador adquirido](https://github.com/verum-lang/verum/blob/main/verification/external/lean/acquired_export_codec.py)
acepta árboles históricos de valores y el formato explícito de grafo
`synarc.value-dag.v1`. Un `ValueDag` tiene raíz cero y una tabla de nodos no
vacía. Los hijos de pares hacen referencia a índices enteros locales de nodo;
otros nodos usan los códecs estrictos existentes para hojas. Todo nodo debe ser
alcanzable. Se rechazan los ciclos, los índices externos, los índices booleanos,
los nodos de grafo anidados y los campos inesperados. Las referencias hacia
adelante y hacia atrás son válidas cuando el grafo es acíclico.

La extracción utiliza un recorrido iterativo y emite una vinculación compartida
de Lean por nodo, evitando la expansión hacia un árbol exponencialmente más
grande. Los índices de nodo y el compartimiento de asignaciones no son
identidades semánticas: compartir una hoja y asignar dos hojas iguales puede
representar el mismo valor. La igualdad de valores se verifica en el modelo de
Lean, no se infiere de la igualdad en JSON. La extracción compacta no acota el
costo de las pruebas posteriores de normalización o igualdad. En particular, un
grafo compartido profundo puede pasar la validación estructural mientras su
definición emitida en Lean supera el presupuesto de recursión o memoria. Una
reproducción así es inconclusa: la aceptación estructural, la reexportación
idéntica byte a byte y las pruebas de igualdad exitosas más pequeñas no pueden
sustituir la comprobación semántica inconclusa.

El verificador periódico de límites del titular valida la codificación de
valores de cada corte mientras comprueba su proyección de límites y propiedad.
No reproduce las transiciones de valores de la máquina virtual. Por lo tanto,
una comprobación estructural exitosa no aporta ninguna prueba de esas
transiciones ni de la implementación nativa completa.

## Continuación exacta de bancos de conteo {#exact-count-bank-continuation}

El módulo de Lean [CountBank](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBank.lean)
demuestra que añadir filas aceptadas concuerda con sumar sus bancos de conteo
etiquetados. Conecta esos bancos con el evaluador categórico existente, de modo
que puntuar conteos fusionados concuerda con puntuar las filas concatenadas. Un
censo completo de celdas puede cambiar de orden; las etiquetas, multiplicidades
y el alfabeto declarado deben permanecer exactos. El soporte de celdas
distintas se combina mediante unión de conjuntos, no sumando cardinalidades.

Las proporciones finales son insuficientes para la continuación: dos prefijos
con la misma puntuación pueden puntuar de manera diferente tras la misma
observación siguiente. El modelo incluye contraejemplos para identidades de
celda perdidas, evidencia duplicada y predictores reiniciados de forma
independiente. Su teorema de correspondencia de paso exitoso acepta cualquier
representación de almacenamiento que demuestre la ley de consulta y actualización.

[CountBankOwnership](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBankOwnership.lean)
añade una unión verificada para resúmenes de intervalos físicos de observación.
Ambos resúmenes deben tener el mismo propietario, que identifica un registro
inmutable de entradas y una revisión compatible de partición/clasificador. Todos
los intervalos deben ser disjuntos, incluidos los intervalos ya presentes
dentro de cualquiera de las entradas. Dos ramas que contengan el mismo prefijo
no vacío se rechazan; valores iguales en posiciones físicas distintas siguen
contribuyendo por separado. Las divisiones verificadas rechazan cortes fuera del
intervalo original, y unir bancos válidos de prefijo y delta recupera el banco
sin dividir.

El teorema de unión aceptada preserva los conteos exactos y la multiplicidad de
observación física cuando los resúmenes de entrada corresponden a ese registro y
clasificador. La unión conserva el orden de intervalos suministrado; la
equivalencia de tablas de conteo no autoriza reordenar eventos físicos ni tratar
la reproducción como ejecución original. Un adaptador externo debe establecer la
identidad real del propietario, la correspondencia de entradas, el manejo de
desbordamiento de contadores finitos, la precedencia de asignación y rechazo, y
el tiempo de vida de la evidencia. El estado de ejecución pendiente sigue siendo
una obligación separada. Estas son leyes de reproducción en Lean, no tácticas
adicionales de prueba de código fuente de Verum ni una caché en tiempo de
ejecución.

Para obtener un máximo exacto sobre particiones que preserven un histograma
completo de resultados, consulte
[Máximo KT de conteo fijo](../architecture/verification-pipeline.md#fixed-count-kt-maximum).
Sus certificados nativos universales y la reproducción independiente de términos
en Lean son distintos de las comprobaciones finitas de exportaciones congeladas y
de las pruebas de implementaciones externas.

## Actualizaciones exactas de puntuación en línea {#online-exact-score-updates}

[OnlineScore](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/OnlineScore.lean)
demuestra las actualizaciones incrementales directamente a partir del evaluador
categórico finito existente. Para un alfabeto fijo de tamaño `K`, un total de
contexto anterior `N` y un conteo anterior del símbolo seleccionado `n`, el
multiplicador KT es `(2n + 1) / (2N + K)`. El multiplicador empírico de
verosimilitud del padre es
`((n + 1)^(n + 1) / n^n) × (N^N / (N + 1)^(N + 1))`, con `0^0 = 1`. En
consecuencia, una primera observación tiene un multiplicador de verosimilitud del
padre igual a uno y un multiplicador KT igual a `1 / K`.

El mismo multiplicador puede factorizarse como `(n + 1) / (N + 1)` por
`((n + 1) / n)^n` por `(N / (N + 1))^N`. Se demuestran la igualdad exacta y la
positividad de sus etapas. Un exponente cero omite su etapa antes de construir
la base: de otro modo `n = 0` crearía un denominador cero y `N = 0` un numerador
cero que un cursor de razón positiva debe rechazar. La factorización especifica
un valor, no una cota de trabajo aritmético ni de almacenamiento.

Ambas puntuaciones conservan el factor KT del hijo en el numerador. La
compresión multiplica por el factor KT del hijo seleccionado dividido por el
factor KT de su padre; la puntuación predictiva divide en cambio por el factor
de verosimilitud del padre. Los conteos seleccionados se leen antes de
incrementarse. El teorema del banco completo preserva todas las demás celdas, y
un hijo vacío recién asignado aporta uno antes de su primera observación. Una
ley multifila transporta la correspondencia a través de una actualización
admitida existente, preservando denominadores positivos. Los rechazos siguen
siendo persistentes a través de la semántica de continuación compartida;
descartar una fila rechazada no puede producir una puntuación exitosa.

Estas leyes racionales exactas permiten que una implementación nativa evite
copiar todo el banco simplemente para recalcular una puntuación. No eliminan los
conteos retenidos, ni establecen una cota de memoria ni certifican una migración
nativa. Un adaptador debe preservar el alfabeto congelado, la asociación de hijo
a padre, los conteos anteriores, la multiplicidad de muestras y el
comportamiento de admisión. El desbordamiento de enteros de máquina, los costos
de aritmética de tamaño arbitrario, la suspensión y la asignación siguen siendo
obligaciones separadas. El comparador finito sigue siendo un oráculo de
validación independiente.

[ExactPackets](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ExactPackets.lean)
demuestra que las multiplicidades completas de factores pueden agruparse en
potencias racionales exactas. El reagrupamiento debe preservar cada factor
original y su multiplicidad. Los exponentes comunes pueden cancelarse en un
cociente cuando el factor compartido es estrictamente positivo; las
probabilidades absolutas permanecen separadas. Estas leyes asumen un único modelo
fijo durante todo el cálculo. Factores de probabilidad iguales no hacen
intercambiables las posiciones de observación: las actualizaciones de bancos de
conteo deben conservar sus claves completas. La enumeración nativa, los límites
de enteros, los costos de ejecución y la publicación tras una finalización
exitosa requieren comprobaciones de correspondencia separadas.

## Traducción de programas y presupuestos de recursos {#program-translation-and-resource-budgets}

`verification/certificates/check_resource_transfer.py` verifica traducciones exactas
entre semánticas parciales de programas. Las incrustaciones de programa, entrada
y salida tienen tipos independientes. La composición preserva la ausencia
semántica y los resultados exitosos; reflejar un valor exitoso particular
requiere una incrustación de salida inyectiva. La ausencia semántica es distinta
de la suspensión operacional.

Un mapa monótono de presupuestos transporta una cota explícita de costo. Los
mapas escalares de presupuestos se componen solo cuando ambos contratos usan la
misma semántica de costo acumulado, incluidos los cargos declarados de
traducción, búsqueda, adquisición de bibliotecas y ejecución. Un mapa que
encoge no puede justificar descartar trabajo ya pagado.

El modelo separado de trabajo pagado porta un par `(A, B)`: el trabajo de
adquisición ya pagado y el presupuesto restante de ejecución. Pasos sucesivos con
sobrecargas `a`, `b` y mapas de ejecución `f`, `g` producen
`(A + a + b, g(f(B)))`. El trabajo pagado nunca disminuye, y la ejecución dentro
del presupuesto final proporciona una cota de tiempo de vida de
`A + a + b + g(f(B))`. Esta contabilidad aditiva no describe la memoria pico;
cada dimensión de recurso necesita su propia ley de composición.

Tanto los verificadores nativos como la reproducción independiente en Lean
verifican los términos. La fuente equivalente es
`VerumExternalReplay/ResourceTransfer.lean`. El transporte puntual de pérdidas
requiere pérdidas compatibles en resultados terminales exactos. Una agregación
fija de esas pérdidas se preserva bajo el fundamento explícito de
extensionalidad funcional. Estos contratos no establecen mediciones de costo en
tiempo de ejecución, búsqueda óptima, aproximación probabilística ni validez
estadística. Los controles de corrupción rechazan la sobrecarga borrada, el
trabajo pagado descartado y la sustitución de ausencia por éxito.

## Propiedad compartida de asignaciones {#shared-allocation-ownership}

`VerumExternalReplay/ResourceLedger.lean` es un modelo externo en Lean de
contabilidad compartida de asignaciones. Una ranura denota una asignación; los
alias modifican su conteo de referencias sin duplicar su cargo en bytes. La
liberación final elimina el cargo. El almacenamiento de reemplazo coexiste con la
asignación antigua hasta la liberación, de modo que la reversión preserva el
pico registrado. El envenenamiento bloquea nuevas admisiones mientras conserva
la autoridad existente de alias y liberación. La reanudación preserva la
identidad de cómputo suministrada cuando se cumplen sus condiciones de cuenta y
capacidad.

`VerumExternalReplay/ResourceWake.lean` modela el consumo de una espera elegible
antes del trabajo reanudado. Cambios posteriores de capacidad no pueden
reactivar esa compuerta consumida. Las esperas de asignación que siguen
bloqueadas y los límites inalterados de solo evidencia permanecen bloqueados. La
disponibilidad no reserva capacidad ni garantiza progreso: otro propietario o la
continuación reanudada puede consumirla, exigiendo un nuevo rechazo.

`VerumExternalReplay/AdmissionRound.lean` separa las visitas en cola de la
ranura activa. Su deuda matemática exacta puede superar una palabra de máquina en
uno sin desbordar con envoltura los contadores almacenados. Las pruebas
establecen la contabilidad de visitas y sumas diagnósticas verificadas; la
cobertura FIFO de propietarios sigue siendo una obligación separada del
invocador.

`VerumExternalReplay/PaidPrefix.lean` rastrea la siguiente identidad exacta en
un prefijo congelado de miembros de solo adición. La finalización implica una
visita con pago positivo a cada identidad capturada. Las visitas no pagadas,
duplicadas y fuera de orden no pueden descargar identidades no visitadas. El
invocador nativo debe preservar esas identidades y suministrar despachos reales
pagados; la prueba no implica progreso semántico ni que el planificador vaya a
despachar eventualmente a cada miembro.

El modelo mantiene explícito el máximo representable en bytes. El adaptador de
exportación nativa `verification/external/lean/check_resource_ledger_export.py`
compara instantáneas de cuentas congeladas con operaciones demostradas de
reserva, concesión, alias y liberación. Verifica cuota, bytes retenidos, pico,
cargos por clase y conteo de reservas, conservando el máximo exacto sin signo
de 64 bits. La puerta de regresión recompila el modelo de forma aislada, audita
los axiomas de los teoremas y exige el rechazo semántico de observaciones
alteradas. El agotamiento del verificador no cuenta como una afirmación falsa
rechazada.

Estas son leyes de modelo y comprobaciones finitas de correspondencia, no
certificados nativos portables de Verum ni una prueba de toda la implementación
externa. Los contadores diagnósticos de rechazo, los metadatos del asignador, el
almacenamiento de cargas útiles anidadas, la memoria total del proceso y la
vivacidad del planificador quedan fuera de esta proyección contable. El
desempaquetado describe la carga útil después de que retorna su predicado de
disponibilidad; no asume pureza en la función de retorno. Los nuevos cambios en
tiempo de ejecución requieren nuevas exportaciones vinculadas a las fuentes antes
de afirmar correspondencia.

## Acotación de información a partir de una partición binaria finita {#bounding-information-from-a-finite-binary-partition}

`VerumExternalReplay/BinaryPartitionKT.lean` modela la predicción binaria fija
de Krichevsky–Trofimov con probabilidades racionales exactas. Para cualquier
partición finita de observaciones, demuestra que la verosimilitud condicional
dividida por la verosimilitud del padre es como máximo el coeficiente binomial
`C(n, k)`, donde `n` cuenta todas las observaciones y `k` cuenta los resultados
positivos. Separar los resultados en celdas puras alcanza la cota. El modelo
también demuestra la recurrencia de predicción y la positividad de la
probabilidad del padre.

Los resultados positivos por sí solos no acotan la ganancia de información.
Cuatro observaciones positivas y cuatro negativas divididas en celdas puras dan
una razón de verosimilitud de 70; mezclar los mismos conteos en dos celdas
equilibradas da 18/35. Los costos de nombrado siguen siendo parte de la
comparación: multiplicar un factor de precio de 20 por ocho nombres lo eleva por
encima de 70. Contraejemplos exactos y controles de rechazo semántico verifican
estas distinciones sin logaritmos en punto flotante.

Estas son pruebas de modelos matemáticos finitos verificadas por Lean. No
demuestran una garantía estadística en todo momento, la correspondencia con un
evaluador nativo ni la adquisición exitosa a partir de una traza en tiempo de
ejecución cuyos conteos reales no hayan sido exportados. La ejecución nativa y
los términos de prueba portables de Verum tienen requisitos de evidencia
separados.

## Construcción de números sin literales {#constructing-numbers-without-literals}

`verification/certificates/check_numeral_programs.py` verifica la iteración
parcial: cero iteraciones preservan el resultado inicial, otra iteración aplica
el sucesor parcial y un resultado indefinido permanece indefinido. La inducción
demuestra que cero seguido de sucesores expresa todo número natural matemático.
Tanto los verificadores nativos como la reproducción independiente en Lean
verifican este núcleo estructural.

`VerumExternalReplay/NumeralPrograms.lean` conecta el resultado con los programas
de registros intrínsecamente tipados existentes y su teorema de composición. El
programa cerrado no tiene entradas y su tipo de literales está vacío. Una
interpretación acotada separada devuelve un número exactamente cuando cabe en el
rango declarado; el sucesor en el máximo es indefinido. Para un rango sin signo
de 64 bits esto significa que el desbordamiento se rechaza, en lugar de volver a
cero o producir un valor no acotado. La conexión con programas tipados y la
aritmética acotada son teoremas de Lean, no primitivas nativas adicionales ni una
prueba de que un enumerador en tiempo de ejecución emita cada programa de ese
tipo en tiempo o memoria finitos. `VerumExternalReplay/CheckedNumerals.lean`
conecta el sucesor verificado del modelo de VM de observador con esa
interpretación acotada, incluida la clasificación de desbordamiento, aridad y
errores de tipo. El decodificador extendido de exportaciones en tiempo de
ejecución admite esta instrucción explícitamente; el decodificador heredado
conserva su vocabulario original.

`verification/external/lean/check_numeral_export.py` verifica programas
numerales nativos congelados, llamadas anidadas e informes de ejecución de
frontera frente al modelo de VM. La comparación incluye cada registro retenido,
contadores de despacho y llamada, finalización o rechazo, y la ubicación y razón
precisas de detención. También comprueba que los árboles de programa originales
exportados y decodificados coincidan. Los ejemplos congelados cubren numerales
cerrados, el mayor sucesor representable, desbordamiento, aridad incorrecta y
tipo de argumento incorrecto; los informes alterados deben fallar la verificación
del núcleo. Estas son comprobaciones finitas de correspondencia. La
decodificación portable de bytes, la vinculación y contabilidad de celdas
sintácticas, el comportamiento de asignación y la completitud de la enumeración
en tiempo de ejecución requieren evidencia separada.

## Historias físicas y planificación {#physical-histories-and-scheduling}

`verification/certificates/check_physical_transducers.py` verifica leyes
universales para una máquina de estados cuyas observaciones físicas actualizan
el estado y cuyos eventos de servicio lo dejan sin cambios. Borrar eventos de
servicio preserva el estado final completo. Dos historias con las mismas
observaciones físicas ordenadas, iniciadas desde el mismo estado, producen por
tanto el mismo resultado. Las cargas útiles de observación pueden conservar
identidades fuente e identificadores de eventos físicos; ni el orden ni la
identidad de la carga útil se descartan.

Los términos cuantifican sobre tipos arbitrarios de estado, observación y
servicio en niveles de universo independientes. Tanto los verificadores nativos
como la reproducción independiente en Lean validan las pruebas inductivas. Los
controles rechazan cambiar el estado durante el servicio, borrar una observación
e intercambiar observaciones. La fuente equivalente es
`VerumExternalReplay/PhysicalTransducers.lean`. El tartamudeo de servicio forma
parte de este modelo matemático: aplicar el teorema a un entorno de ejecución
requiere evidencia separada de sus transiciones reales, incluidos el
comportamiento de capacidad, desbordamiento y rechazo. No certifica un algoritmo
de calibración ni una garantía estadística.

## Tiempo físico en propiedad y reinicio {#owned-physical-time-and-restart}

`VerumExternalReplay/PhysicalClock.lean` modela un reloj de despacho con fases
listo, en vuelo y terminal pendiente. Un recibo debe coincidir con el origen, el
episodio y la edad previa a la acción del reloj. Un paso observado o rechazo
avanza la edad una vez; un terminal reinicia la edad mientras retiene el
episodio antiguo hasta el cierre terminal. Una entrega desconocida deja la
propiedad pendiente. Publicar una entrada de diario no hace desechable su recibo
de tiempo sin comprometer, y un despacho no rastreado sigue bloqueando el
reinicio mientras esté pendiente. Un reinicio rechazado preserva el reloj y el
estado local al episodio del invocador. El agotamiento verificado de episodios
nunca vuelve a cero.

`verification/external/lean/check_physical_clock_export.py` compara traspasos
nativos congelados frente a estas operaciones. Verifica la continuidad de estado,
los recibos retenidos, el consumo, los orígenes frescos de reinicio y el estado
proyectado de reinicio. El corpus retenido incluye ejecución ordinaria y límites
aritméticos inyectados explícitamente etiquetados en el límite exacto sin signo
de 64 bits. Las regresiones de pruebas auditan axiomas y exigen el rechazo
semántico de observaciones alteradas.

El exportador de Lean proporciona evidencia finita de correspondencia nativa.
Comprobaciones complementarias de Rust vinculadas a las fuentes ejecutan los
métodos de reloj de producción mediante
[Kani](https://model-checking.github.io/kani/usage.html), utilizando enteros
simbólicos de ancho completo e identidades reales `Arc` de la biblioteca
estándar. Verifican propiedad de primitivas, preservación de reinicio rechazado,
orígenes frescos, recibos rechazados retenidos y desbordamiento terminal a lo
largo de las entradas admitidas por sus arneses. Los casos de alcanzabilidad
requeridos ejercitan fronteras aritméticas y ramas de rechazo; guardas
deliberadamente rotas, comprobaciones de origen y comportamiento de
desbordamiento deben producir contraejemplos.

La [regresión ejecutable de reloj nativo](https://github.com/verum-lang/verum/blob/main/verification/external/kani/check_native_clock.py)
también verifica que el consumo exitoso conserve la arista exacta en `Applied`,
que la evidencia terminal no pueda producir un sucesor de pulso y que un
reinicio admitido invalide los puntos retenidos del origen antiguo. Sus bytes de
código fuente de producción coinciden con el mismo recibo de compilación nativa
utilizado por el corpus de trazas.

`verification/external/kani/rust_replay.py` conserva bytes exactos de código
fuente, selecciones explícitas de fuentes, arneses, identidades de cadena de
herramientas y resultados brutos de verificación. Rechaza obligaciones faltantes,
aserciones de contrato inalcanzables y coberturas requeridas no satisfechas. Este
resultado simbólico externo está separado de un certificado del núcleo de Verum
o de Lean. La selección de fuentes y las suposiciones del arnés siguen siendo
partes revisables del contrato; un hash de código fuente no demuestra que una
especificación sea adecuada.

Estas comprobaciones de primitivas utilizan semántica secuencial de Rust y
confían en el compilador, el modelo de biblioteca estándar/asignador y el
solucionador. No verifican entrelazados concurrentes, la composición completa del
invocador del organismo ni la autenticidad de captura. La disciplina afín de la
API privada de recibos es impuesta por el verificador de tipos de Rust. Una nueva
ejecución declarada no certifica que el mundo externo se haya reiniciado, y estas
leyes no establecen ni un período finito ni una representación de factor finito
de ese mundo.

## Ciclos de observadores a través de transiciones físicas {#observer-cycles-across-physical-transitions}

[SourceCycle](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/SourceCycle.lean)
conecta los modelos de propiedad de observador y de reloj físico. Un factor de
fase finito debe avanzar en cada actualización admitida dentro de su invariante
y determinar las lecturas para cada consulta. Hacer eco de una edad de consulta
externa no satisface este contrato de autonomía. El factor no necesita tener un
período mínimo ni aceptar toda entrada posible.

Un paso emparejado vincula ambos recibos a una identidad de despacho retenida, la
entrada real, el corte exacto de observador y la transición física
comprometida. Un pulso preserva el desplazamiento de fase relativo respecto al
estado y la edad retenidos del ancla. La edad física no necesita igualar la fase
del observador módulo el período. Un paso terminal sigue comprometiendo la
actualización del observador y luego invalida el ancla de edad. Una nueva
ejecución admitida cambia el origen del reloj e invalida ese ancla mientras
retiene el estado del observador; un reinicio rechazado preserva ambos. El
reanclaje usa la fase real del estado retenido y no puede fabricar fase cero.

Estas son leyes universales condicionales de modelo, con controles de rechazo
semántico para sucesores falsificados, despachos externos, asignaciones obsoletas
y reinicios inventados. El adaptador nativo debe establecer que las identidades
privadas de despacho autentican ambos recibos y su entrada, y que la evaluación
real del observador implementa el factor de fase. Los ejemplos congelados por sí
solos no pueden descargar esas obligaciones. Las leyes no establecen ni un
período del mundo físico ni el descubrimiento automático de un factor adecuado.

`verification/external/lean/check_source_cycle_export.py` une los recibos
nativos de preparación y confirmación de la VM con el despacho capturado, el
recibo físico consumido y la transición de reloj aplicada. Verifica valores
completos de portador e informes de ejecución, identidades exactas de
asignación, inspección pública, mitades pendientes y preservación de reinicio.
Una acción incorrecta no puede convertirse en un par válido simplemente porque
una actualización autónoma produzca el mismo valor sucesor.

Para programas admitidos de primitivas y llamadas léxicas, el adaptador verifica
de forma independiente toda la huella ansiosa de entrada y demuestra la
concordancia de ejecución bajo cambios en entradas externas excluidas. Una
lectura externa no utilizada sigue impidiendo este certificado. El indicador de
autonomía exportado por sí solo no aporta ninguna prueba. El argumento usa
semántica fija de primitivas y vinculaciones válidas de forma independiente; los
efectos externos, la autenticidad de captura y la cobertura completa del
invocador siguen siendo obligaciones de implementación.

La reproducción de membresía diferida deriva actualizaciones transcurridas a
partir de la cadena de confirmaciones registrada y verifica su resumen acotado y
el índice final de portador. No infiere historia a partir del resumen. Los
recibos nativos de trabajo deben conservar su concesión; los informes de
ejecución usan presupuestos explícitos de verificación, sin pretender reconstruir
el débito nativo de recursos. Los prefijos omitidos y los controles sintéticos
siguen siendo alcances explícitos de evidencia.

[BoundedLasso](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/BoundedLasso.lean)
demuestra cómo un resultado de membresía diferida puede seguir un grafo de
transición determinista cerrado con una ruta inicial y un ciclo repetitivo. Para
un portador de tamaño `N` cuyo estado final regresa al índice `c`, representa
cualquier número `k` de actualizaciones con `min(k, N)` y `k mod (N - c)`. La
ley de transporte preserva la ruta inicial antes de aplicar el módulo del ciclo,
funciona desde cualquier índice de portador y demuestra composición incremental
exacta. La aritmética resguardada acota los valores almacenados y evita sumar
dos residuos de ancho completo.

Este resumen representa una función de transición, no una historia única ni un
conteo único de confirmaciones: vueltas completas de ciclo pueden tener el mismo
resumen. Las comprobaciones reales de propiedad y revisión deben seguir
exigiendo un incremento por cada actualización comprometida. La prueba aporta un
contrato aritmético para transportar análisis diferidos; no establece progreso de
planificación nativa, correspondencia de implementación ni un ciclo del mundo
físico.

La [reproducción aritmética respaldada por compilador](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/README.md)
conecta una implementación nativa congelada de transporte con este modelo.
Compila la fuente de Rust seleccionada real a MIR, traduce sus operaciones sin
signo y flujo de control admitidos, y verifica la aritmética resultante con
Lean. La prueba cubre todos los estados de 64 bits que satisfacen el invariante
del lazo y conteos lógicos transcurridos arbitrarios. Las guardas de
desbordamiento, comprobaciones de división por cero y el fallo original de
membresía siguen siendo explícitos. Las comprobaciones nativas de frontera y las
mutaciones semánticas compiladas por separado complementan la prueba universal.

Este adaptador admite un subconjunto escalar acíclico restringido y rechaza
instrucciones no admitidas. El compilador de Rust, la selección de fuentes
revisada y el traductor MIR siguen siendo componentes frontales confiables; el
núcleo de Lean verifica la prueba traducida. Este resultado complementario aún no
tiene un certificado nativo de Verum. No certifica código máquina de Rust,
programas externos generales ni a los invocadores que avanzan y consumen el
resumen. Los tiempos de espera agotados y los fallos de herramientas siguen
siendo inconclusos, y no pueden satisfacer un control de rechazo semántico.

## Particiones canónicas de construcción {#canonical-construction-partitions}

`VerumExternalReplay/ArrivalSlabs.lean` particiona cada tupla finita no vacía de
ID de llegada de hijos según su ID máximo y la primera posición que alcanza ese
máximo. Las posiciones anteriores al ancla varían estrictamente por debajo del
máximo; las posiciones posteriores pueden igualar al máximo. El selector
constructivo demuestra cobertura completa y disjunción para aridad arbitraria,
incluidos máximos repetidos.

Un predicado exacto de admisión, como una cota de tamaño de árbol, preserva esta
partición única para tuplas admitidas. Esto permite planificar regiones
cartesianas finitas de manera incremental sin requerir primero una capa de
tamaño completa. Las leyes conciernen a ID inmutables y a la partición
matemática; no establecen el manejo nativo de desbordamiento, la equidad del
planificador, las cotas de recursos ni la corrección de los programas generados.
Las tuplas vacías requieren un caso separado de constructor nulitario.

[WeightedOrdinals](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WeightedOrdinals.lean)
demuestra rangos para bloques alternativos ordenados y palabras cartesianas de
instrucción. Una alternativa ocupa `pool^arity × product(child cardinalities)`
nombres. Las alternativas primitivas y de llamadas ya capturadas tienen peso
de hijo uno; una familia de hijos vacía deja vacío todo su bloque alternativo.
Seleccionar solo un subconjunto plano conserva los radices ponderados completos
del catálogo original.

Las leyes establecen cobertura, inyectividad y cotas de rango, el paso aritmético
`rank′ = rank × radix + digit`, y bloques de longitud acumulada disjuntos,
incluida la selección de salida. Las direcciones precedentes no necesitan
enumerarse. Los conteos de hijos deben ser exactos: las cotas inferiores
saturadas no determinan un ordinal. Aplicar estas leyes a un entorno de
ejecución exige además el mismo catálogo inmutable, propiedad de factores y
ordenamiento que su enumeración y codificación nativas.

## Servicio FIFO con trabajo reanudable {#fifo-service-with-resumable-work}

`VerumExternalReplay/ResumableFifo.lean` extiende el modelo compartido de
servicio FIFO con micropasos de cabeza retenida. Las llegadas se añaden al final
mientras el propietario seleccionado permanece en la cabeza; un cuanto completado
elimina a ese propietario o lo vuelve a encolar después de las llegadas ya
admitidas. El rechazo por trabajo o almacenamiento preserva la cola y no cuenta
como servicio completado.

Un propietario ya presente en una cola finita recibe servicio completado en un
plazo de un cuanto por cada predecesor inicial más el suyo propio, siempre que
cada cuanto intermedio tenga un testigo de finalización finita. Aplicar esta
premisa exige almacenamiento retenido, concesiones de trabajo y almacenamiento
eventualmente utilizables, entradas finitas congeladas y funciones de retorno
primitivas que terminen. Los prefijos de pausa arbitraria no ofrecen garantía de
servicio. La cota cuenta cuantos completados; no proporciona latencia fija,
aceptación garantizada de candidatos, retención no acotada en memoria fija ni
refinamiento de Rust.

`VerumExternalReplay/WorkDrain.lean` demuestra la contabilidad de una visita
externa de servicio utilizando la concesión de trabajo existente de la función de
retorno. Una concesión positiva se pasa sin cambios a la función de retorno; su
trabajo restante no debe aumentar. Si no gasta nada, el traspaso consume una
unidad. En caso contrario no hay cargo adicional. El costo exacto de la visita es
`max(1, native work spent)`, con un resto no negativo estrictamente menor. Este
cargo externo no vuelve a facturar cambios de fase no pagados dentro de una
función de retorno.

Para cualquier secuencia finita admitida, los costos de visita más el resto
final igualan la concesión original. Tanto su suma como el número de visitas
están acotados por esa concesión; adjuntar rondas preserva la igualdad. Las
concesiones nulas no admiten visitas. La sobrecarga administrativa puede variar
según el particionamiento de la concesión. Estas leyes aritméticas no establecen
la terminación de la función de retorno, la preservación de propiedad ni la
correspondencia de implementación nativa.

## Reserva de evidencia antes del cómputo {#reserving-evidence-before-computation}

Un cómputo diferido debe conservar la declaración que determinó su presupuesto
de evidencia. `verification/certificates/check_predeclared_evidence.py` verifica
leyes de modelo para índices de reserva crecientes e inyectivos, reservas sin
cambios al finalizar y rechazo sin reembolsar un índice. La declaración es un
valor inmutable: puede contener la fuente, el origen, el fin de calibración, la
firma, la dirección de familia y el criterio. Completar cómputos en un orden
diferente no les asigna nuevos índices de reserva.

Los búferes ordenados conservan su reserva y secuencia exacta de filas. Añadir
lotes se compone por concatenación; pausar deja el prefijo sin cambios y la
transferencia retiene ese prefijo. Un búfer de validación separado comienza vacío
en una frontera de selección suministrada. Estas leyes estructurales tienen
términos de prueba portables verificados tanto por los verificadores nativos
como por la reproducción independiente en Lean.

`VerumExternalReplay/PredeclaredEvidence.lean` también demuestra leyes exactas de
admisión y contabilidad de riesgos. Su transición vinculada a la fuente rechaza
fuentes externas, ordinales de fila no crecientes y capacidad agotada. La
calibración registra la última fila consumida, por lo que las filas de ensayo
deben tener ordinales estrictamente mayores. La selección registra el siguiente
ordinal físico: la validación admite ese ordinal y los posteriores, manteniendo
las mismas comprobaciones de fuente, orden y capacidad. La asignación racional
`1 / ((j + 1) * (j + 2))` tiene masa total de prefijo finito de a lo sumo uno,
incluidos los prefijos con reservas omitidas. Estas extensiones aritméticas y de
admisión son pruebas de Lean; no son primitivas aritméticas adicionales en el
verificador nativo de términos.

`verification/external/lean/check_predeclared_export.py` verifica instantáneas
congeladas de declaración y selección frente a estas leyes. Compara la identidad
de declaración, ordinales nativos pagados, fuente y origen retenidos, prefijos
ordenados de muestra, capacidad, entradas en caché frente a entradas derivadas de
forma independiente y admisión de validación. Para una fila de preselección
rechazada comprueba que las guardas ordinarias de fuente, orden y capacidad la
admitirían, mientras que la frontera de selección la rechaza y preserva el
búfer. La primera fila fresca debe pasar las mismas guardas con la frontera
aplicada. Una firma faltante sigue faltando; campos nulos coincidentes no pueden
establecer una firma. El informe enumera obligaciones no verificadas, incluido
el texto de diagnóstico de rechazo, fuentes de reemplazo entre épocas, semántica
de criterio y cardinalidad exacta de la gramática.

Aplicar el modelo a un programa requiere testigos exportados para la declaración
congelada real, la procedencia de filas, los rechazos de recursos y la frontera
de selección. El modelo por sí solo no establece el consumo único de un recurso
en tiempo de ejecución, la independencia estadística ni que la validación haya
comenzado después de la selección física.

## Entradas no confiables y límites {#untrusted-inputs-and-limits}

Utilice el adaptador de proceso para artefactos no confiables. Inicia un proceso
hijo limpio antes de analizar términos, limpia las variables de entorno heredadas
y recolecta el proceso hijo al finalizar, fallar o agotar el tiempo. El proceso
padre valida el perfil lógico del trabajador, la identidad del verificador, la
política de recursos y la coherencia del resultado. Los metadatos de prueba no
pueden seleccionar ni ampliar el presupuesto del verificador.

La política de admisión predeterminada permite 1 MiB de entrada, 65,536 nodos
de término y universo, y profundidad estructural lógica 128. Una comprobación
iterativa de envoltura JSON acota el anidamiento físico antes de decodificar;
los límites lógicos se comprueban por separado. `verum_source_proof` aplica la
misma comprobación iterativa de envoltura JSON con pila `O(1)`
(`REPORT_JSON_NESTING_LIMIT` / `RECEIPT_JSON_NESTING_LIMIT`) junto con los
límites estructurales de `AdmissionLimits` en `SourceReport::decode_bounded` y
`SourceReport::decode_for`, de modo que los informes de prueba serializados
válidos y los recibos persistidos de Studio con más de 128 contenedores JSON se
decodifican sin problemas sobre pilas ordinarias sin topar con un tope fijo de
128 contenedores del analizador. La política predeterminada del
trabajador permite cinco segundos de tiempo de reloj, tres segundos de tiempo de
CPU, una pila de 16 MiB, 64 KiB de salida y un umbral de terminación por
memoria de 512 MiB. Estos son valores predeterminados del verificador, no
límites sobre el tamaño de los teoremas matemáticos.

Los invocadores seleccionan una política explícitamente. Para el ejemplo de
identidad anterior:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --max-nodes 4096 --wall-ms 2000 < identity.json
```

La CLI también acepta `--max-bytes`, `--max-depth`, `--cpu-seconds`,
`--memory-bytes`, `--stack-bytes` y `--output-bytes`. Las integraciones
embebidas usan `process::replay_with_limits` con un valor
`limits::ReplayLimits`. La reproducción confiable directa usa
`admission::replay_with_limits` con `limits::AdmissionLimits`. Las políticas
explícitas no se recortan silenciosamente a los valores predeterminados. Los
límites heredados del sistema operativo pueden imponer topes más estrictos, que
el trabajador registra. Las configuraciones de límites de proceso no admitidas
no recurren a reproducción sin límites.

Los informes distinguen `accepted`, `rejected`, `unsupported`,
`resource_exhausted` e `inconclusive`. Un agotamiento estructural o conocido de
presupuesto del proceso es `resource_exhausted`; un trabajador no disponible, un
cierre inesperado o una respuesta inválida del trabajador es `inconclusive`. Los
códigos de salida son 0 para aceptación, 1 para rechazo, 2 para una solicitud no
admitida o error de uso, 3 para agotamiento de recursos y 4 para un resultado
inconcluso. Ni el agotamiento ni un resultado inconcluso establece que el
teorema sea falso. Aumentar un presupuesto autoriza más trabajo de verificación;
no aporta evidencia de prueba faltante.

Los sistemas Unix que admiten límites de espacio de direcciones hacen cumplir la
cota seleccionada. macOS utiliza monitoreo muestreado de memoria residente: el
umbral puede superarse entre muestras y no es una garantía instantánea de
asignación. Los despliegues que requieren una frontera estricta de memoria
agregada deben restringir adicionalmente el servicio trabajador a nivel del
sistema operativo o del contenedor.

La reproducción nativa verifica primero un juicio mediante sustitución
explícita, y luego mediante normalización por evaluación. Cada algoritmo rastrea
las premisas de tipado que aún necesita establecer en una pila explícita de
trabajo. Si una derivación agota su presupuesto de premisas, el informe lleva
`resource_exhausted` con código de diagnóstico `derivation_limit`. El
verificador por sustitución informa por separado `normalization_limit` cuando la
reducción de cabeza débil agota los pasos. Ambos resultados dejan abierto el
juicio.

La reproducción independiente en Lean ejecuta sus propias reglas de tipado e
informa sus propios límites de recursos. Su presupuesto de profundidad de
recursión y los presupuestos de premisas y reducción de los verificadores
nativos cuentan operaciones distintas. Utilice reproducción aislada para entradas
no confiables a fin de acotar también el tiempo de CPU y la memoria.

Los controles portables de certificados requieren veredictos semánticos
completados tanto de la verificación nativa como de la independiente. Las
baterías vacías, los resultados no admitidos, las comprobaciones agotadas y los
informes inconsistentes fallan la puerta. Las campañas diferenciales también
requieren trabajo no vacío y al menos dos verificadores distintos registrados. La
concordancia entre algoritmos es evidencia de regresión, no una prueba de
corrección del núcleo.

Los recibos portables de reproducción vinculan un UUID de invocación fresco con
la batería exacta, resultados esperados, fundamentos, fuentes de productor y
hashes ejecutables de verificador. Utilice `--run-id` con un UUID fresco
generado por el invocador para flujos automatizados; nunca lo reutilice en un
reintento. La publicación utiliza reemplazo atómico. El trabajo interrumpido
permanece en `running` o `failed`, y los recibos por ejecución residen junto al
informe en su directorio `.runs`. Los consumidores usan
`certificate_runner.require_replay_report` con el ID de ejecución esperado, el
manifiesto de solicitud y el código de salida del proceso. La comparación de
solicitudes preserva valores JSON exactos en cada profundidad: `true`, `1` y
`1.0` no pueden sustituirse entre sí. Una ruta, un recibo antiguo o un código de
salida por sí solos no pueden establecer que la reproducción solicitada se
completó.

Los artefactos heredados de auditoría de CLI no tienen dicha vinculación de
entrada/ejecución. `verum audit --bundle` registra el estado actual de ejecución
de puertas y la identidad del ejecutable, y no carga esos archivos como
evidencia. Su campo `checks_passed` describe la ejecución de puertas configurada;
`l4_load_bearing` es falso. La admisión independiente de pruebas sigue
requiriendo un enunciado exacto, suposiciones y un certificado verificado.

Los niveles de universo usan enteros acotados para serialización compacta y
sucesores estructurados para valores mayores. El ancho del entero no limita la
jerarquía de universos. Tanto los algoritmos nativos como la reproducción
independiente en Lean verifican la formación ordinaria en estos niveles,
incluida la clase del tipo declarado, sin exenciones de desbordamiento. El
teorema de sucesor de Lean demuestra incremento exacto y crecimiento estricto.
La implementación real de desplazamiento compacto es estructuralmente total;
Lean demuestra denotación exacta, preservación de literales acotados de formato
de intercambio y cancelación de un desplazamiento común bajo las condiciones
declaradas de dominio de intercambio. La extracción y eliminación de prefijos son
también estructuralmente totales. Lean demuestra que eliminar un prefijo
disponible resta exactamente esa cantidad, preserva literales válidos de
intercambio y restaura la denotación original cuando el prefijo se vuelve a
añadir. La condición de disponibilidad es esencial: la eliminación en exceso no
está justificada por una resta truncada de números naturales. El aplanamiento y
el reensamblaje de máximos son funciones totales en el verificador de Lean. Sus
pruebas preservan el máximo finito completo, incluida la entrada vacía y la
eliminación de ceros, y conservan sintaxis válida de intercambio bajo
condiciones de entrada válida. Estas leyes no establecen la corrección lógica de
todo el normalizador de niveles ni del verificador de tipos.

## Alcance de la evidencia {#scope-of-the-evidence}

La aceptación concierne exactamente al juicio formal suministrado. No certifica
que un teorema en prosa se haya traducido correctamente, que un programa en
tiempo de ejecución implemente un modelo matemático ni que citas externas y
aristas de grafo sean premisas válidas. La elaboración de código fuente y las
teorías importadas requieren contratos y evidencia separados.

Un sistema de conocimiento debe vincular los resultados de reproducción al
artefacto fuente exacto, a la revisión y al verificador. Bytes modificados
requieren otra reproducción. Un JSON importado que afirme una verificación
exitosa nunca debe ser confiado en lugar de ejecutar el verificador. La vigencia
de dependencias y la validez de pruebas son propiedades separadas: una prueba
de un enunciado exacto no justifica uno editado.
