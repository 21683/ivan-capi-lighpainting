# Iván Capi Lightpainting — continuidad del proyecto

## Objetivo
Construir una PWA de lightpainting que permita a Iván enseñar y demostrar la técnica con resultados fieles a la luz capturada, manteniendo la aplicación y sus funciones actuales.

## Requisitos fundamentales
1. Al comenzar una toma, capturar el primer fotograma y usarlo como fondo fijo.
2. Bloquear exposición y otros parámetros de cámara cuando el dispositivo y el navegador lo permitan. No afirmar que el bloqueo está garantizado en todos los equipos.
3. Acumular la luz nueva real que aparece después de la primera captura, incluidos los reflejos auténticos sobre manos, artista, herramientas u objetos; no acumular el mero movimiento ni las siluetas que este deja.
4. Conservar píxeles y muestras RGB completos: forma, anchura, longitud, diámetro, color, intensidad, gradaciones y textura. No sustituir la luz por puntos, centros, líneas, círculos ni geometría artificial.
5. Evitar pérdidas cuando la luz se mueve rápido o se detiene.
6. No acumular manos, brazos, personas, herramientas u objetos por el mero hecho de moverse delante de la cámara cuando no reciben luz nueva. Si una luz real incide y se refleja en ellos, conservar ese reflejo: es parte de la luz creada y de la escena. No aplicar filtros semánticos ni reglas por tono de piel/forma que puedan borrar reflejos o trazas auténticas.
7. Producir dos salidas independientes con reglas distintas:
   - Primera imagen: capturar la escena con la iluminación que ya existe, antes de que Iván entre. Esa imagen queda fija e inalterable como fondo.
   - Durante la toma, la cámara continúa capturando fotogramas de trabajo en los que Iván sí es visible mientras entra, se mueve y crea la pintura de luz. Esos fotogramas alimentan el análisis y también el vídeo de salida, pero cada uno aparece solo en su instante: nunca se acumulan temporalmente como imagen.
   - Acumulación: extraer y sumar únicamente las aportaciones nuevas de luz creadas durante el trabajo, conservando también los reflejos luminosos auténticos sobre Iván, sus manos, herramientas y objetos. Descartar su presencia, movimiento y cualquier otro cambio que no aporte luz.
   - Vídeo de salida: debe mostrar el fotograma actual de cámara en cada instante, con Iván visible y moviéndose con normalidad. Su imagen aparece una sola vez en su posición actual; los fotogramas anteriores de su cuerpo, manos y herramientas nunca se acumulan. Encima se conserva la capa independiente de luz nueva acumulada. No debe convertirse en un vídeo de fondo fijo sin Iván.
   - Fotografía final: fondo inicial intacto más la totalidad de la luz nueva acumulada; sin Iván ni otros elementos que no hayan aportado luz nueva.
   - Principio rector: el vídeo muestra a Iván en movimiento una sola vez por fotograma, mientras solo la luz persiste y se acumula. La fotografía final no muestra a Iván: conserva exclusivamente el fondo inicial y la luz creada.
8. No inventar trazos ni interpolar posiciones ausentes.
9. Preservar diseño, controles, PWA y comportamiento existente. No rehacer la aplicación.
10. No integrar cambios en `main` hasta revisar y validar la rama de trabajo.

## Límites técnicos que no se deben ocultar
- Una cámara RGB convencional no siempre permite distinguir perfectamente una fuente emisora de la luz reflejada en la mano u objeto que la maneja; a veces la imagen no contiene información suficiente.
- El bloqueo de exposición depende de las capacidades reales del hardware y del navegador.
- Una mejora de código no equivale a una prueba real. No declarar validación de cámara/navegador sin haberla ejecutado.
- El detector actual trabaja con umbrales y cambios de píxel; no debe describirse como un clasificador semántico de personas.

## Estado confirmado en GitHub
- Repositorio: `21683/ivan-capi-lighpainting`
- Rama de trabajo: `lightpainting/fondo-fijo-video`
- Rama principal `main`: no modificada por este trabajo.
- PR en borrador: https://github.com/21683/ivan-capi-lighpainting/pull/1
- Rama: https://github.com/21683/ivan-capi-lighpainting/tree/lightpainting/fondo-fijo-video
- Última actualización de `app.js`: commit `4d39c92b3178367890780d2f25a582494e7869ff` (fondo inicial a resolución nativa del recorte de cámara y escalado coherente de la capa de luz en vídeo/foto).
- Se verificó por lectura del archivo en GitHub que el buffer de acumulación y su borrado están presentes; no se ha ejecutado prueba real con cámara ni se ha integrado el PR.

### Cambios presentes en la rama
- El vídeo del proceso compone el fotograma inicial fijo con la capa de trazas, en lugar de dibujar el vídeo en directo.
- Caché del service worker incrementada de v8 a v9.
- Anchura de análisis cambiada de 480 a 640 píxeles.
- Se probó `lighten`, pero se sustituyó en la última actualización por acumulación explícita de muestras RGB completas. Se añadió `accumulationCanvas`: por cada píxel se conserva la muestra detectada con mayor valor de canal (R, G o B), copiando juntos sus tres canales y alfa. La capa de trazas se reconstruye desde ese buffer; vídeo y foto la componen con `source-over` para no recombinar canales. El criterio de selección y la conservación de gradaciones aún requieren validación visual y pueden mejorarse.
- El selector `captureMode` existe en HTML, pero no se conecta ni se utiliza desde JavaScript.
- El detector fuerza actualmente alfa a 255 en los píxeles aceptados, por lo que pierde parte de la gradación de intensidad.
- La detección depende en parte del cambio respecto al fotograma anterior; puede perder una luz detenida o muy rápida.
- El análisis se ejecuta aproximadamente cada 33 ms y el vídeo de proceso se captura a 20 fps.
- La captura del fondo usa las dimensiones del canvas, que pueden ser inferiores a la resolución nativa del vídeo.


- Ajuste posterior: la comparación entre muestra nueva y muestra acumulada usa luminancia sRGB aproximada (0.2126 R + 0.7152 G + 0.0722 B), en lugar del máximo de canal. Se copian juntos R, G y B de la muestra ganadora. Este ajuste no cambia el detector ni sus umbrales; necesita validación con luces de colores e intensidades distintas.


- Comprobación de exposición: después de solicitar `exposureMode: locked`, el código consulta `track.getSettings().exposureMode` y solo considera confirmado el bloqueo si el valor efectivo coincide. Al iniciar la grabación informa si se pudo confirmar. Si el navegador no expone ese ajuste, el mensaje indica que no se pudo confirmar; no afirma que la cámara necesariamente haya fallado.
- Revisión de controles: `captureMode` está en `index.html` con las opciones `source` y `environment`, pero no se lee ni se usa en `app.js`. No conectarlo hasta definir y probar exactamente qué significa cada modo para la separación de luz directa y luz proyectada.


- Alineación geométrica: se añadió `drawVideoCover()` para aplicar el mismo recorte centrado que CSS `object-fit: cover` al fotograma de análisis, a la referencia temporal y al fondo inicial. La altura del análisis se calcula ahora con la proporción del área visible. Esto evita que el análisis estire la imagen completa mientras la vista previa recorta laterales. Pendiente comprobar orientación, relación de aspecto y zoom digital en móviles reales.


- Resolución de salida: el fondo inicial se captura ahora al máximo tamaño que permite el fotograma de cámara, conservando la proporción del área visible. La capa de trazas se escala explícitamente a las dimensiones de salida tanto en el vídeo como en la fotografía. Es una mejora de resolución del fondo, no del detalle de luz: el detector continúa trabajando a 640 píxeles de ancho. Pendiente comprobar orientación, zoom, recorte y alineación con cámara real; vigilar memoria y rendimiento en móviles.
- Zoom digital: se unificó como recorte de la imagen fuente en `drawVideoCover()`. La vista previa amplía el vídeo, mientras el lienzo de luz ya no recibe una segunda transformación CSS; análisis, fondo fijo y exportación usan el mismo factor de recorte. El zoom óptico sigue aplicándose mediante constraints de cámara. Pendiente validar físicamente en móviles y comprobar los límites de zoom de distintos navegadores.

## Próximos pasos técnicos — orden conservador
1. Revisar la acumulación RGB recién añadida y ajustar el criterio de selección: ahora compara el máximo canal, que es una aproximación de brillo, y debe evaluarse frente a luminancia/intensidad y gradaciones reales.
2. Prioridad absoluta: fidelidad de las trazas reales del artista (puntos, destellos, líneas finas, barras largas, RGB, intensidad, grosor, gradaciones, continuidad y acumulación sin píxeles inventados). No dedicar trabajo a cambios amplios de iluminación ambiental: si ocurren, se inicia una nueva fotografía, según el flujo acordado.
3. Investigar resolución de captura y análisis, manteniendo las mismas dimensiones y coordenadas para fondo, máscaras y acumulación, y midiendo el coste de rendimiento.
4. Inspeccionar cuidadosamente la lógica existente de exclusión. No degradarla ni sustituirla sin pruebas comparativas.
5. Revisar exposición, captura inicial, redimensionado, exportación JPEG y sincronía del vídeo progresivo.
6. Probar primero en la rama de trabajo con cámara real y escenas controladas; documentar qué funciona, qué falla y en qué dispositivos.
7. Solo después de validar, actualizar el PR y considerar integrar en `main`.

## Regla de continuidad
Este documento es la referencia del proyecto entre conversaciones. Antes de continuar, leer este archivo y revisar el estado real de la rama/PR. Actualizar este documento después de cada cambio significativo, indicando archivos, commits, pruebas ejecutadas y resultados. No pedir al usuario que repita requisitos ya documentados.


## Revisión posterior de encuadre y orientación (18-12-2026)
- Se revisaron de nuevo `index.html`, `styles.css`, `app.js` y `service-worker.js` directamente en la rama. El CSS confirma que la vista previa usa `object-fit: cover` y ocupa el viewport.
- Los commits más recientes ya presentes en la rama son `188cd4f` (fondo a resolución del recorte nativo), `4d39c92` (escalado de trazas a salida), `f36c2d0` (documentación), `754bc10` (recorte de zoom digital compartido) y `8a7218f` (documentación del zoom).
- Revisión geométrica: `drawVideoCover()` aplica un recorte centrado a partir del tamaño objetivo; el zoom digital se aplica al recorte de fuente. El vídeo de vista previa se amplía con `transform: scale()`, que también escala alrededor del centro. Para el encuadre inicial y durante una sesión sin cambios de orientación, las transformaciones están planteadas para coincidir.
- Hallazgo pendiente: durante la grabación, `resizeCanvases()` retorna sin redimensionar y el listener de `resize` solo llama a `updateAnalysisSize()`/ `resizeCanvases()` cuando `!isRecording`. Por tanto, si el dispositivo gira durante la toma, los lienzos de salida y la proporción del análisis permanecen con la geometría de inicio, mientras que la vista previa CSS se adapta al nuevo viewport. El fondo y las trazas exportados mantienen entre sí el encuadre inicial, pero la vista previa podría mostrar un recorte distinto tras el giro. No se ha cambiado el comportamiento: hace falta decidir si la orientación debe bloquearse visualmente durante una toma o si se debe adaptar la previsualización sin alterar el sistema de coordenadas ya capturado.
- No se modificó `app.js` en esta revisión; tampoco se tocaron los umbrales, máscaras ni reglas de exclusión de personas/manos/herramientas.
- Se consultó el estado de CI para el commit `8a7218f07b84ddfd156477b13dcafbaecff02c39`: GitHub no devuelve estados ni ejecuciones de Actions para ese commit. Esto no equivale a una prueba superada.
- Comparación confirmada: rama `lightpainting/fondo-fijo-video` está 18 commits por delante y 0 por detrás de `main`. `main` permanece intacta. No se ha probado en cámara física.


## Requisito multiplataforma obligatorio: Android + iOS
La aplicación completa debe diseñarse, implementarse y validarse para funcionar tanto en Android como en iOS. Ninguna función se considerará terminada por funcionar únicamente en Android, ni se aceptarán soluciones que dependan de capacidades exclusivas de un solo sistema.

- Tratar ambos sistemas como plataformas de primera clase desde el diseño, incluyendo navegador y PWA instalada cuando corresponda. Comprobar las diferencias reales entre Chrome/otros navegadores compatibles en Android y Safari/PWA en iOS.
- Usar detección de capacidades (*feature detection*) para cámara, resolución, zoom, exposición, captura de vídeo, orientación, almacenamiento y exportación. No asumir que una API o constraint está disponible porque exista en otro navegador.
- Cuando una capacidad no esté disponible, ofrecer una degradación controlada y explicar qué función no se pudo aplicar; nunca simular que se ha aplicado (en particular, el bloqueo de exposición).
- Verificar permisos y ciclo de vida de cámara, reproducción de vídeo, grabación, pausa/reanudación, cambios de pestaña, bloqueo de pantalla y recuperación tras interrupciones en ambos sistemas.
- Mantener coherentes el encuadre, el recorte, el zoom, la orientación vertical/horizontal y las coordenadas de análisis/acumulación/exportación. Un cambio de orientación durante una toma no debe desalinear el fondo, la luz acumulada, el vídeo y la fotografía.
- Comprobar rendimiento, memoria y estabilidad con resoluciones y duraciones realistas en dispositivos de ambas plataformas.
- Verificar que la fotografía y el vídeo exportados se generan correctamente, conservan color/calidad y se pueden abrir/compartir en Android e iOS.
- La detección y acumulación deben mantener el criterio artístico en ambos sistemas: el movimiento no iluminado no debe dejar siluetas residuales; la luz nueva reflejada sobre manos, artista, herramientas u objetos sí debe conservarse. No usar filtros por piel/forma ni borrar reflejos auténticos.
- Antes de declarar una función validada, probarla en dispositivos físicos Android e iOS y registrar modelo/dispositivo, versión del sistema, navegador/PWA, pasos y resultado. Si solo se ha revisado el código o probado en una plataforma, indicarlo expresamente como pendiente de validación multiplataforma.

Este requisito se aplica a todos los cambios presentes y futuros. No integrar en `main` ni marcar el proyecto como terminado mientras falte la validación real en cualquiera de las dos plataformas.


## Ajuste de compatibilidad de grabación entre navegadores (18-12-2026)
- En `app.js`, `getVideoFormat()` ahora comprueba que `MediaRecorder.isTypeSupported` exista antes de invocarlo y captura errores al consultar cada MIME. Si el navegador no ofrece esa consulta, deja que `MediaRecorder` elija su formato predeterminado en lugar de fallar antes de iniciar la grabación.
- En `finishRecording()`, el tipo MIME del vídeo ahora se obtiene primero de `recorder.mimeType` y, si está vacío, del primer fragmento grabado que informe `chunk.type`. Se mantiene el fallback anterior como último recurso.
- Este ajuste es una defensa de compatibilidad basada en APIs; no acredita funcionamiento en dispositivos físicos Android o iOS. Hay que probar la creación, reproducción y extensión del archivo exportado en ambos sistemas.
- No se modificaron el detector, sus umbrales, la acumulación RGB ni las reglas de exclusión de personas/manos/herramientas.
- Revisión de orientación sigue pendiente: durante una grabación los lienzos mantienen el tamaño inicial mientras el CSS de la vista previa responde a cambios de viewport. Debe resolverse sin alterar las coordenadas del fondo y de la luz ni depender de una API de bloqueo de orientación que no está disponible de forma uniforme en iOS.


## Infraestructura inicial de pruebas automatizadas (18-12-2026)
- Se añadió `tests/smoke-check.mjs`: comprobaciones estáticas de elementos principales de la interfaz, manifiesto PWA e iconos, referencias a recursos, detección de cámara, defensas de selección MIME y composición del vídeo de proceso (fotograma actual de cámara con Iván visible + capa persistente de luz; la foto final usa el fondo inicial + luz).
- Se añadió `.github/workflows/cross-platform-baseline.yml`: matriz GitHub Actions prevista para Ubuntu y macOS con Node 20 y 22; ejecuta `node --check app.js` y el smoke check.
- Los archivos se volvieron a leer desde la rama después de crearlos. La rama está 24 commits por delante de `main` y 0 por detrás.
- En la consulta posterior a la creación todavía no aparecía ninguna ejecución asociada al commit del workflow. Por tanto, estos tests están añadidos pero NO hay resultado de CI que permita decir que han pasado. El intento de ejecutarlos localmente tampoco pudo descargar los archivos por falta de resolución de red del entorno.
- Alcance limitado: son pruebas estáticas de humo, no pruebas de navegador real, cámara, permisos, grabación, reproducción, exportación ni rendimiento. No prueban el algoritmo de detección ni la exclusión de personas/manos/herramientas.
- Próximos niveles de validación: (1) conseguir que el workflow ejecute y corregir cualquier fallo; (2) añadir pruebas de navegador automatizadas con cámara simulada y escenarios de orientación/viewport; (3) pruebas manuales en dispositivos físicos Android e iOS para cámara, permisos, lifecycle, grabación y archivos exportados. Ningún cambio se considera validado en ambos sistemas hasta completar el tercer nivel.


## Configuración E2E ejecutable añadida (18-12-2026)
- Se confirmó que `tests/e2e/app.spec.js` ya existía en la rama, pero faltaban `package.json` y `playwright.config.js`; por ello todavía no era ejecutable como suite Playwright.
- Se añadieron `package.json` con scripts `test`, `test:smoke` y `test:e2e`, dependencias de Playwright y servidor estático; y `playwright.config.js` con servidor local y Chromium.
- Se actualizó el workflow para instalar dependencias con `npm install` (no `npm ci`, porque no se ha incorporado un lockfile) e instalar Chromium antes de ejecutar la suite E2E.
- Se ajustó la aserción del estado de cámara denegada para esperar el cambio asíncrono de la interfaz.
- Los E2E cubren carga de interfaz, denegación simulada de permiso, panel de ajustes, recursos PWA y adaptación de viewport. No validan hardware ni el detector artístico.
- Pendiente: verificar resultado real del nuevo workflow y corregir fallos que reporte. Las pruebas físicas en Android e iOS siguen siendo obligatorias. No se ha tocado el detector ni la exclusión.


## Primer resultado CI de la suite E2E y corrección (18-12-2026)
- La ejecución GitHub Actions `50392861470` confirmó que los dos smoke checks Ubuntu (Node 20 y Node 22) finalizaron correctamente.
- El trabajo Chromium falló antes de instalar dependencias: `actions/setup-node` con `cache: npm` exige un archivo lock npm que el repositorio todavía no tiene. Los tests E2E no llegaron a ejecutarse.
- Se corrigió el workflow retirando la caché npm, manteniendo `npm install` y la instalación explícita de Chromium. Esta corrección elimina la dependencia de un lockfile inexistente; no equivale a una suite E2E superada.
- Dos trabajos macOS de esa ejecución seguían en cola al revisar el estado. Hay que volver a consultar la ejecución posterior a esta corrección.


## Primera suite E2E ejecutada correctamente (18-12-2026)
- Ejecución GitHub Actions `50393080660`: el trabajo `Chromium browser tests` terminó con conclusión `success`.
- El registro del trabajo confirma **4 pruebas pasadas**: carga y degradación ante permiso de cámara denegado (simulado), apertura/cierre de ajustes, disponibilidad de manifiesto/recursos PWA y adaptación de viewport vertical/horizontal.
- En la misma ejecución, los smoke checks de Ubuntu con Node 20 y Node 22 terminaron correctamente.
- Los dos trabajos macOS estaban todavía en cola al consultar; no se registran como superados.
- Alcance: Chromium en entorno CI con cámara denegada simulada. No acredita cámara física, grabación real, calidad del lightpainting, exclusión artística, Safari/iOS ni dispositivos Android/iOS físicos.


## Cobertura adicional del motor WebKit (18-12-2026)
- Se amplió Playwright para ejecutar la misma batería E2E en Chromium y WebKit (proyecto Desktop Safari).
- GitHub Actions instala ambos motores antes de ejecutar la suite. WebKit aporta cobertura adicional del motor usado por Safari, pero es una ejecución de escritorio en CI: no equivale a Safari real en iPhone/iPad ni prueba permisos/cámara/hardware iOS.
- Se conserva el simulacro de cámara denegada en ambos motores; los tests verifican la degradación de interfaz, ajustes, recursos PWA y cambios de viewport.
- Pendiente validar la nueva ejecución CI, especialmente compatibilidad de los mocks de permisos en WebKit. No se toca el detector ni la exclusión.

## Resultado confirmado de la batería Chromium + WebKit (18-12-2026)
- Ejecución GitHub Actions `50393423728`: el trabajo de navegador terminó correctamente. Su registro confirma **8 de 8 pruebas pasadas**: 4 en Chromium y las mismas 4 en WebKit (Playwright Desktop Safari).
- En ambos motores pasaron carga/degradación con permiso de cámara denegado de forma simulada, apertura/cierre de ajustes, disponibilidad del manifiesto y recursos PWA, y adaptación de viewport vertical/horizontal.
- Los smoke checks Ubuntu con Node 20 y Node 22 también terminaron correctamente en esa ejecución.
- Los dos smoke checks macOS (Node 20 y Node 22) permanecían en cola al consultar; no se anotan como superados.
- Esta cobertura confirma compatibilidad básica de interfaz en Chromium y WebKit de escritorio. No prueba cámara física, MediaRecorder real, grabación/exportación real, calidad del detector/exclusión, Safari en iPhone/iPad ni Android/iOS físicos. Esas validaciones siguen pendientes y obligatorias.
- Se actualizó el nombre del job a `Browser tests (Chromium + WebKit)` y el paso de instalación a `Install Chromium and WebKit` para reflejar exactamente la cobertura. La suite no modifica el detector ni la exclusión.


## Pruebas E2E de negociación MIME de vídeo (18-12-2026)
- Se añadieron dos pruebas Playwright que verifican la selección del primer MIME que el navegador declara compatible y el fallback a formato predeterminado cuando la consulta MIME lanza una excepción.
- Las pruebas simulan la API MediaRecorder.isTypeSupported; no realizan una grabación ni validan códecs, reproducción, tamaño o descarga de un archivo real.
- Se ejecutan en los proyectos Chromium y WebKit configurados. Pendiente comprobar el resultado CI de este nuevo commit.
- No se modificó app.js, el detector de luz, la acumulación RGB ni la exclusión de personas/manos/herramientas.

## Resultado de MIME y prueba de composición añadida (18-12-2026)
- Ejecución GitHub Actions `50394012768`: el trabajo `Browser tests (Chromium + WebKit)` terminó con éxito. El log confirma **12/12 pruebas E2E pasadas**: 6 en Chromium y 6 en WebKit. Incluye las cuatro comprobaciones de interfaz/PWA/viewport y las dos pruebas de negociación MIME en cada motor.
- En esa misma ejecución, los smoke checks Ubuntu Node 20 y Node 22 terminaron correctamente. Los dos jobs macOS seguían en cola al consultar; no se anotan como superados.
- Se añadió después una prueba E2E adicional en `tests/e2e/app.spec.js` (commit `bab68d7b99655a0929fc3d4cfad5d66165c6cab0`). Usa lienzos sintéticos con fondo azul y muestra de luz roja para verificar que `drawRecordingFrame()` compone el fondo fijo con la capa de luz y que `createFinalPhoto()` genera un Blob JPEG no vacío.
- Esta nueva prueba aún debe ejecutarse en CI. Es una prueba de composición de píxeles sintéticos; no simula ni acredita cámara real, grabación MediaRecorder, reproducción del vídeo, descarga, calidad artística ni exclusión de personas/manos/herramientas.
- No se ha modificado `app.js`, el detector, la acumulación RGB ni las reglas de exclusión. Android/iOS físicos siguen pendientes de validación.

## Pruebas ampliadas de composición y ciclo de parada (18-12-2026)
- Ejecución GitHub Actions `50394262785` (PR #1): el job de navegador terminó con éxito y el log registra **14/14 pruebas pasadas**, 7 en Chromium y 7 en WebKit. Incluye la prueba de composición con lienzos sintéticos, comprobación de píxeles de fondo/luz en el JPEG y empaquetado del Blob de vídeo a partir de fragmentos simulados.
- Los smoke checks Ubuntu Node 20 y Node 22 también terminaron correctamente en esa ejecución. Los dos jobs macOS Node 20/22 seguían en cola al consultar; no se anotan como superados.
- Después de esa ejecución se identificó un posible problema de ciclo de vida: `stopRecording()` detenía las pistas del canvas inmediatamente después de llamar a `MediaRecorder.stop()`. Como el evento `stop` y el último `dataavailable` son asíncronos, ahora las pistas se liberan dentro de `finishRecording()`, cuando ya se ha recibido `onstop`. También se añade limpieza de las pistas del stream si falla el inicio de grabación.
- Se corrigió además la limpieza de cámara: si `getUserMedia()` entrega un stream pero falla `video.play()` o la preparación posterior, el bloque `catch` detiene las pistas adquiridas y limpia `video.srcObject`, evitando dejar la cámara activa tras un inicio fallido.
- Se añadió una prueba E2E que simula un evento `stop` asíncrono y verifica que las pistas del canvas no se cierran antes de recibirlo y sí se liberan después. Commits de implementación y prueba: `20e8f7c589803867c8e8aff9cfe9da8e3a91ac0c` y `0fa2401fb329640812c60d21039270bd3f94985e`.
- Estas dos correcciones y la prueba nueva están pendientes de ejecución CI en el commit actualizado. Las pruebas siguen usando APIs/streams simulados; no acreditan grabación real, cámara física ni funcionamiento en Safari/iOS o Android físicos.
- Se mantiene intacta la detección de luz, la acumulación RGB y la exclusión de personas/manos/herramientas.

## Prueba de limpieza ante fallo de reproducción de cámara (18-12-2026)
- Se añadió una prueba E2E que sustituye la adquisición de cámara por un MediaStream simulado, fuerza el rechazo de `video.play()` y comprueba que la función devuelve fallo, detiene las pistas obtenidas, limpia `video.srcObject` y muestra el estado `SIN CAMARA`.
- Commit de la prueba: `56250ce50a5d7164fd6bd18bdbc554dfd3dbc323`. Está pendiente de ejecución CI.
- La ejecución anterior `50395760978` corresponde al cambio de ciclo de parada y a la limpieza de streams de cámara, pero todavía no se había consultado su resultado final al añadir esta prueba. No declarar superada esa batería hasta revisar sus logs.


## Ajustes de pruebas tras fallos de CI (18-12-2026)
- Las ejecuciones `50395760978`, `50395837301` y `50395785372` detectaron dos fallos en los escenarios E2E añadidos: el test de parada no activaba el estado `isRecording` antes de llamar a `stopRecording()` (por lo que la función retornaba sin actuar), y la comprobación JPEG leía un píxel de esquina demasiado sensible a la compresión con un lienzo diminuto.
- Se amplió el lienzo sintético de composición de 4×4 a 32×32 y la muestra roja a una región 8×8; la comprobación del fondo JPEG se desplaza a un píxel interior. Esto mejora la validez de la prueba sin cambiar la composición de la aplicación.
- Se corrigió el escenario de parada para activar `isRecording` y se añadió una marca explícita que confirma que el evento simulado `stop` llegó. Commits de ajustes: `528d076f4a931e015a90246ad3289065d528df21` y `97005bedeffe7713ebf11cb7be7fd148eb676f52`.
- En esas ejecuciones, los smoke checks Ubuntu Node 20/22 pasaron, pero el job Chromium + WebKit falló por las dos pruebas descritas. Los jobs macOS seguían en cola al consultar. La nueva versión de las pruebas está pendiente de una ejecución CI posterior; no se declara resuelta hasta ver los resultados.
- La prueba de fallo de `video.play()` también forma parte de la nueva batería, pero aún no se ha confirmado su resultado en una ejecución completa.
- No se ha modificado la lógica de detección/acumulación ni la exclusión de personas, manos o herramientas. La rama de trabajo sigue separada de `main`; no integrar hasta validar.


## Recuperación de cámara al salir y volver a la PWA (18-12-2026)
- Se detectó que el listener `pagehide` detenía las pistas, pero dejaba `cameraStream` apuntando al stream ya detenido. Si Safari/iOS restauraba la página desde bfcache, `startCamera()` podía interpretar esa referencia como cámara activa y no solicitar un stream nuevo.
- Se ajustó `pagehide` para guardar el stream localmente, limpiar `cameraStream` y `video.srcObject`, detener las pistas y cancelar/poner a cero el identificador de animación. Se añadió `pageshow` condicionado a `event.persisted` para reabrir la cámara al restaurar una página suspendida, respetando el flujo normal de permisos en la carga inicial.
- Commits: app `a7376fdaac3fb68d41e820287f0d1c3cefbe7281`; prueba E2E `0df810c860d08887aea27fc52224ec6ee15f7816`. La prueba simula el evento `pagehide` y verifica liberación de pista, limpieza de referencias y reinicio del estado de animación.
- Pendiente de CI. Esta simulación no demuestra el comportamiento de bfcache real de Safari en iOS ni la recuperación de cámara en dispositivos físicos. No se ha tocado el detector ni la exclusión de personas/manos/herramientas.


## Resultado de la batería E2E previa a la recuperación bfcache (18-12-2026)
- En la ejecución `50396168062`, el job `Browser tests (Chromium + WebKit)` terminó correctamente. El log registra **18/18 pruebas pasadas**: 9 Chromium y 9 WebKit. Incluye la composición sintética de fondo/luz, cierre asíncrono de MediaRecorder y limpieza de cámara si falla `video.play()`.
- Los smoke checks Ubuntu Node 20 y Node 22 también terminaron correctamente. Los jobs macOS Node 20/22 seguían en cola al consultar; no se consideran aprobados.
- Esa ejecución corresponde al commit `97005bedeffe7713ebf11cb7be7fd148eb676f52`, anterior a la corrección bfcache. La nueva prueba `pagehide`/limpieza se incorporó después y está en la ejecución `50396320408`, todavía en cola/en curso al documentar este resultado.
- La batería de Chromium/WebKit es de navegador de escritorio y utiliza cámara denegada o APIs simuladas en los tests pertinentes; no sustituye pruebas de cámara real, iPhone/iPad ni Android físicos.


## Resultado CI — recuperación de cámara y ciclo de vida (18-12-2026, actualización)
- Ejecución GitHub Actions: https://github.com/21683/ivan-capi-lighpainting/actions/runs/50396320408
- El trabajo `Browser tests (Chromium + WebKit)` terminó correctamente: **20/20 pruebas E2E**, 10 en Chromium y 10 en WebKit.
- Incluye los escenarios de negociación MIME, composición sintética de fondo fijo + luz, cierre asíncrono de MediaRecorder, liberación de pistas cuando falla `video.play()` y limpieza del stream al dispararse `pagehide`.
- Los chequeos estáticos `node --check app.js` y `tests/smoke-check.mjs` pasaron en Ubuntu con Node 20 y Node 22.
- En la última consulta, los dos trabajos estáticos de macOS (Node 20 y Node 22) seguían en cola; no se registran como superados.
- Alcance: las pruebas de navegador usan mocks y píxeles sintéticos. No validan cámara física, grabación MediaRecorder real, Safari en iPhone/iPad ni dispositivos Android reales. La validación multiplataforma física sigue pendiente.
- Comparación confirmada de rama: 57 commits por delante de `main`, 0 por detrás. `main` permanece intacta.


## Protección del ciclo de vida durante suspensión de página (18-12-2026)
- Se reforzó `pagehide`: invalida operaciones de arranque asíncronas, solicita detener una grabación activa mediante `stopRecording()` antes de liberar la cámara, cancela el estado de arranque y después libera las pistas de cámara. El stream del canvas sigue liberándose en `finishRecording()`, tras el evento `stop`, para no truncar el último fragmento.
- `startRecording()` comprueba una versión de ciclo de vida después de las esperas y operaciones asíncronas; si la página se ha suspendido, no continúa capturando.
- `startCamera()` comprueba también la versión después de `getUserMedia()`, `video.play()` y la espera de metadatos. Un stream que llega después de `pagehide` se detiene y no se vuelve a asociar al vídeo.
- Se añadieron dos pruebas E2E: cancelación de un `getUserMedia()` tardío y solicitud de parada de MediaRecorder antes de liberar la cámara. Estas pruebas están pendientes de ejecución CI en Chromium y WebKit.
- Límite: el navegador/sistema operativo puede suspender o terminar el proceso antes de entregar todos los eventos de MediaRecorder; no se puede garantizar que una grabación interrumpida por el sistema sea recuperable. La validación en Safari/iPhone y Android físicos sigue pendiente.

- Revisión adicional de arranques asíncronos: también se comprueba la versión de ciclo de vida tras la preparación del zoom y tras la espera breve previa a crear el grabador. Esto evita que un flujo que estaba en pausa de preparación arranque la grabación después de `pagehide`.
- Último cambio de código de esta revisión: `93a8b71c71da75be08d9fba992b0d0510d04a7ba`. La ejecución CI disparada por la prueba anterior no debe considerarse validación de este último commit; se espera una ejecución nueva.


## CI de protecciones de suspensión — resultado (18-12-2026)
- Ejecución: https://github.com/21683/ivan-capi-lighpainting/actions/runs/50396925204
- En el commit de código `93a8b71c71da75be08d9fba992b0d0510d04a7ba`, Chromium + WebKit finalizaron correctamente: **24/24 pruebas E2E**, 12 por motor.
- Las dos pruebas nuevas pasaron en ambos motores: descarte de un stream que llega tarde tras `pagehide` y solicitud de parada del grabador antes de liberar la cámara.
- También pasaron los chequeos estáticos de Ubuntu con Node 20 y Node 22.
- En la última consulta, los dos trabajos de macOS (Node 20 y 22) seguían en cola; no se consideran validados.
- Las pruebas E2E son automatizadas con cámara/streams simulados. No prueban suspensión real del sistema operativo ni garantizan que el navegador entregue el último fragmento de una grabación si el proceso es terminado abruptamente. Se requiere validación física en iPhone/iPad y Android.


## Protección del encuadre ante cambio de orientación durante una toma (18-12-2026)
- Se registra la orientación (vertical/horizontal) al iniciar la grabación.
- Si el viewport cambia de tamaño dentro de la misma orientación, la toma continúa.
- Si cambia de vertical a horizontal o viceversa durante la grabación, se solicita la parada de MediaRecorder y se informa al usuario. Esto evita combinar en una misma toma un fondo y una geometría de análisis fijados con recortes incompatibles.
- Prueba E2E añadida: confirma que un cambio de tamaño sin cambio de orientación no detiene la toma y que un cambio real de orientación sí solicita una única parada.
- Esta es una protección conservadora, no una adaptación continua del encuadre durante la toma. El usuario debe iniciar una nueva toma tras girar el dispositivo.
- Pendiente validar en dispositivos físicos Android e iOS, incluyendo comportamiento real de resize/orientationchange, eventos de ciclo de vida y finalización de MediaRecorder.


## Corrección adicional: congelar geometría hasta completar el cierre de la grabación (18-12-2026)
- Revisión del nuevo control de orientación encontró una carrera: el evento `resize` podía detener la toma y, en el mismo evento, redimensionar los lienzos antes de que `MediaRecorder` emitiera el último fragmento y `finishRecording()` compusiera la foto.
- Se añadió el estado `isFinalizing`. Mientras la grabación finaliza, `resizeCanvases()` conserva dimensiones y `startRecording()` no acepta una nueva toma.
- El manejador de orientación retorna inmediatamente tras solicitar la parada, evitando redimensionar los lienzos en ese mismo evento.
- Una vez recibido `onstop`, cerradas las pistas del canvas y creada la foto final, se libera el estado de finalización y se actualizan las dimensiones para la siguiente toma.
- La prueba de orientación comprueba que las dimensiones de los lienzos no cambian durante el cierre.
- Pendiente CI. Este control no sustituye pruebas físicas de rotación y grabación en Android/iOS.


## Referencia inmutable de la escena inicial para detectar luz nueva (18-12-2026)
- Se añadió `baselineCanvas` como copia de análisis de la primera fotografía, creada inmediatamente después de `captureFirstFrame()`. Esta referencia no se actualiza con los fotogramas posteriores.
- El detector conserva su filtro temporal existente y añade una condición adicional: cada píxel candidato debe diferir de la referencia inicial por encima del umbral RGB. Así, una zona brillante que ya estaba presente en la primera captura no se incorpora como traza por el mero hecho de seguir siendo brillante.
- La comparación se realiza por píxel y por máxima diferencia entre canales, sin combinar RGB por separado. La acumulación y la composición final siguen utilizando muestras RGB completas.
- Se añadieron pruebas E2E para la comparación contra la referencia, la permanencia inmutable de sus píxeles y el rechazo de un píxel idéntico a la escena inicial; también se añadieron guardas estáticas en `tests/smoke-check.mjs`.
- Commits: app `8d585fc1da5f88f1939881881d8d4a06247237a2`; E2E `62a6eb05dbed56b9b66c5dc487718b801c7bcd99`; smoke `b714c0f6ddce0b7723207ea4bb412a9eac832db6`.
- Alcance y límites: esta condición reduce la aceptación de iluminación preexistente, pero no identifica por sí sola al artista ni distingue de forma universal una fuente emisora de un reflejo, un cambio ambiental o un objeto brillante que entra en escena. Se conserva el filtro temporal existente y no se declara resuelta la exclusión artística. Las pruebas nuevas requieren ejecución CI; no son pruebas con cámara física ni acreditan fidelidad artística.
- Pendiente prioritario: ejecutar CI, revisar el comportamiento del detector con secuencias temporales controladas (escena estática, luz nueva, luz quieta, luz rápida, luz que se apaga, movimiento del artista y reflejos), y validar en dispositivos físicos Android e iOS. `main` permanece intacta y no se debe integrar hasta completar la validación.


## Luz nueva que permanece quieta (18-12-2026)
- Revisión del detector tras añadir baseline inmutable: se detectó que exigir siempre cambio respecto al fotograma anterior podía registrar solo el primer instante de una luz que luego permanecía quieta.
- Ajuste conservador: un píxel suficientemente brillante que sigue siendo distinto de la primera fotografía continúa siendo candidato aunque su delta temporal con el fotograma inmediatamente anterior sea cero. Se mantienen los umbrales de brillo/color, filtro espacial, acumulación RGB y composición existentes.
- Pruebas añadidas: caso E2E para una luz constante distinta del baseline y guarda estática que exige mantener activa esa diferencia. No es una prueba de calidad visual ni de exclusión del artista.
- Commits: app `d68749afa9844059d17b0723f34104acabc9fc96`; E2E `d13348a45d16f661ee9e1072dd14b7d79e042040`; smoke corregido `40fe5ff3fb108a8539d1190a58f45aa607ab3e5a`.
- Riesgo pendiente: una diferencia persistente respecto al baseline también puede deberse a cambios de iluminación ambiental, reflejos o elementos brillantes que entran en escena. La cámara RGB no permite separar universalmente esas causas. Hay que medir falsos positivos antes de considerar resuelto el detector.


## Clasificador de píxel aislado para pruebas deterministas
- Se extrajo la decisión de elegibilidad de un píxel a `isEligibleLightPixel()`, una función pura usada por el detector real.
- La extracción conserva los mismos umbrales de brillo, saturación, diferencia temporal y diferencia frente a la primera fotografía; no cambia el filtro espacial 3×3 ni la acumulación RGB.
- Las pruebas E2E llaman ahora al clasificador que usa el detector con valores RGB controlados: luz de color estacionaria, píxel idéntico al fondo, píxel oscuro, cambio neutro débil y luz neutra intensa.
- Esto prueba la clasificación real por píxel, pero no sustituye una prueba completa de secuencias de imagen con Canvas ni la validación artística con cámara física. Tampoco demuestra por sí solo la exclusión perfecta de manos, herramientas o reflejos.


## Regla de acumulación RGB aislada y secuencia de luz
- Se extrajo `shouldReplaceAccumulatedPixel()` para probar la misma regla que usa el búfer persistente: una muestra solo sustituye a la guardada si el píxel estaba vacío o su luminancia perceptual es mayor.
- Los canales R, G y B se mantienen unidos; no se maximizan por separado. La regla de sustitución no cambia el criterio artístico ya existente.
- Se añadió una prueba determinista de secuencia: aparición de luz, luz quieta, apagado y persistencia de la muestra acumulada; también se comprueba la selección de una muestra más luminosa sin mezclar canales.
- El smoke check verifica que el detector y el búfer real usan las funciones puras cubiertas por las pruebas.
- La extracción y las pruebas siguen siendo pruebas de lógica, no validación con frames de cámara físicos. Los reflejos y cambios ambientales persistentes siguen siendo un riesgo conocido; no se ha afirmado que la exclusión de personas/herramientas sea perfecta.


## Recuperación ante fallos al finalizar una toma
- Se reforzó stopRecording() para capturar excepciones síncronas de MediaRecorder.stop(), liberar las pistas del canvas y devolver la aplicación a un estado en el que pueda intentarse otra toma.
- finishRecording() ahora usa try/catch/finally: el estado isFinalizing se libera siempre, incluso si falla la generación de la fotografía. Si el vídeo ya está disponible, se conserva y se permite guardarlo aunque la foto haya fallado.
- Se añadieron pruebas E2E para simular un fallo de exportación de foto y una excepción al detener MediaRecorder; el smoke check verifica las guardas de recuperación.
- Estos tests simulan fallos de software en navegador; no prueban errores reales de hardware, Safari/iOS físico ni la exportación en todos los dispositivos.


## MediaRecorder ya inactivo al solicitar parada
- Si stopRecording() encuentra MediaRecorder en estado inactive, llama directamente al cierre común en lugar de esperar un evento stop adicional que no se producirá.
- Se añade una prueba E2E que simula ese estado y comprueba que la finalización termina y presenta los archivos.
- Es una prueba de control de flujo simulado; la secuencia exacta de eventos debe verificarse también en Safari/iOS y Android físicos.


## Pruebas del detector con secuencias completas en Canvas
- Se añadió un harness E2E que inyecta fotogramas sintéticos en el camino real de detectAndPaintAllLight() y usa los lienzos reales de análisis, referencia previa, baseline, máscara y acumulación.
- Secuencia cubierta: escena base, aparición de luz rosa, desplazamiento, permanencia quieta y apagado. Se comprueba que las posiciones anteriores y nuevas permanecen acumuladas y que el fondo no las borra.
- Se añade un caso de píxel aislado débil para proteger el filtro espacial existente.
- El smoke check verifica que el detector sigue usando el clasificador y que la regla de vecindad de píxeles aislados no ha cambiado accidentalmente.
- Estas pruebas usan Canvas y fotogramas sintéticos en navegador; no prueban sensores reales, exclusión física de manos/herramientas, rendimiento sostenido en móvil ni cámaras Android/iOS.

- Ajuste del harness: la altura de análisis se fija también a 160 px durante la prueba, de modo que el tamaño de los lienzos coincide con la dimensión que usa el detector al leer y escribir ImageData.


## Ajuste de la prueba de píxel aislado
- La primera ejecución real de Chromium y WebKit detectó que el fixture etiquetado como débil usaba RGB(238,34,174), cuyo canal máximo activa correctamente la excepción existente para puntos de brillo >= 238.
- Se corrigió el fixture débil a RGB(180,34,130), manteniendo el detector intacto, y se añadió una comprobación complementaria: el punto aislado intenso RGB(238,34,174) sí debe conservarse.
- La prueba diferencia ahora explícitamente el rechazo de ruido débil y la conservación de puntos luminosos finos. La ejecución CI posterior debe confirmar el arreglo.


## Cobertura adicional de movimiento rápido y muestras reales
- Se añadió una secuencia sintética en Canvas con dos posiciones de una luz separadas por un desplazamiento rápido. La prueba exige conservar las dos posiciones muestreadas y no inventar píxeles en el trayecto intermedio.
- Esta prueba hace explícito un límite: el muestreo temporal no reconstruye por sí solo todos los puntos recorridos entre fotogramas. No se interpolan trazos artificiales para ocultarlo.
- Ambas pruebas usan fotogramas sintéticos inyectados en el detector Canvas real. No miden el muestreo efectivo de una cámara móvil ni sustituyen pruebas físicas Android/iOS.


## Recuperación ante errores de MediaRecorder
- El manejador de error ahora solicita un cierre ordenado cuando la grabación sigue activa, para intentar recoger los fragmentos ya emitidos y liberar el stream del canvas.
- Se añadió una prueba E2E con MediaRecorder simulado en estado inactivo y un fragmento disponible; verifica liberación de estados, cierre del stream y disponibilidad de los archivos.
- La prueba no garantiza que todos los navegadores entreguen fragmentos recuperables después de un error real de hardware o codificación. Esa recuperación requiere validación física en Android e iOS.


## Validación CI y conservación de gradientes (18-12-2026)
- La ejecución GitHub Actions #159 (commit `60d6eb282da154352a47c570da10ca4cd8b1b3ef`) completó correctamente los 50 tests de navegador: Chromium y WebKit, 50/50 aprobados. Los smoke checks estáticos de Ubuntu Node 20 y Node 22 también terminaron correctamente.
- En el momento de esta actualización, los dos trabajos estáticos de macOS (Node 20 y 22) seguían en cola; no se consideran aprobados.
- Después de esa ejecución se añadió una prueba adicional con una banda de luz sintética de 6x4 píxeles. Comprueba que se conservan muestras RGB exactas a lo largo de un gradiente de color y que el grosor de cuatro píxeles no se altera en la acumulación.
- Esta nueva prueba aún necesita su propia ejecución CI; no debe contarse entre los 50 tests ya aprobados.
- Sigue siendo una prueba de fotogramas sintéticos en Chromium/WebKit. No demuestra reproducción exacta de gradientes de cámara en dispositivos físicos, exclusión perfecta de reflejos ni rendimiento móvil.


### Prueba adicional de composición progresiva del vídeo
- Se añadió una prueba E2E que compone dos instantes sucesivos: verifica que el fondo de la primera captura permanece idéntico, la primera traza no desaparece y una traza nueva aparece en el siguiente fotograma.
- La prueba usa píxeles sintéticos y `drawRecordingFrame()` real; no sustituye una grabación con cámara física ni valida la calidad de MediaRecorder en móviles.

### Validación del contenedor real en la exportación
- `finishRecording()` inspecciona el MIME declarado por el recorder y los fragmentos `dataavailable`. Si ambos declaran contenedores distintos, rechaza la exportación en lugar de etiquetar un flujo dudoso.
- En iOS/iPadOS, rechaza expresamente cualquier fragmento cuyo MIME real no sea MP4, incluso si el recorder había declarado MP4.
- Las pruebas E2E cubren discrepancia general, fragmentos WebM en iOS y liberación del estado de finalización tras el error.

### Requisito de formato de vídeo por plataforma
- iOS/iPadOS: se solicita `video/mp4` cuando el navegador lo anuncia. Si la consulta MIME no está disponible o falla, se conserva el formato predeterminado del navegador, como hacía la versión de referencia que ya exportaba MP4 en iOS. No se solicita WebM explícitamente en iOS; antes de exportar se valida el MIME real de los fragmentos y se rechaza un contenedor que no sea MP4.
- Android y otras plataformas: se prioriza WebM (VP9, VP8 o WebM) y MP4 queda como alternativa compatible.
- La extensión del archivo guardado se deriva del MIME real de los fragmentos. La selección está cubierta por pruebas simuladas; la disponibilidad real de MP4/H.264 y el flujo de guardado de Safari en iPhone/iPad requieren validación física posterior.

### Validación final de contenedor y MIME
- Se añadieron comprobaciones estáticas para impedir regresiones: política iOS sin fallback WebM y rechazo de discrepancias entre el MIME solicitado y el entregado en los fragmentos.


## Muestreo adaptativo de las trazas
- El intervalo de análisis deja de ser fijo: se adapta al control «Frecuencia de análisis».
- En el extremo lento analiza como máximo cada 33 ms; en el punto medio cada 29 ms; y en el extremo rápido cada 24 ms (aprox. 41,7 muestras/s como máximo teórico).
- La frecuencia efectiva sigue limitada por los fotogramas que entregue la cámara, la frecuencia de refresco y la carga del dispositivo. No se interpola el recorrido entre muestras ni se inventan píxeles.
- Se conserva el mismo detector, umbrales, filtro espacial y regla de acumulación RGB; este cambio solo modifica cuándo se ejecuta el análisis.
- Se añade una prueba E2E para los tres valores del control y una comprobación estática. Son pruebas de lógica de navegador, no mediciones de rendimiento en móviles físicos.


## Actualización RGB por muestra temporal
- Se ha sustituido el criterio anterior de «guardar solo la muestra de mayor luminancia» por «guardar la última muestra RGB válida detectada en cada píxel».
- Motivo: si la herramienta cambia de color o intensidad mientras permanece en una posición, el criterio anterior podía conservar indefinidamente el color más brillante y descartar cambios reales posteriores. La nueva regla conserva el RGB completo de la observación más reciente; no mezcla canales ni calcula colores intermedios.
- Cuando la luz deja de detectarse al apagarse, no se escribe el fondo sobre la traza: permanece la última muestra real observada.
- La regla de detección, umbrales, comparación con la primera escena y filtro espacial de exclusión no se han modificado.
- Se amplió la prueba E2E del detector Canvas para verificar un cambio de rosa a verde menos luminoso en la misma posición y que ese último color persiste después de apagar la fuente. También se actualizaron las pruebas unitarias de la regla RGB.
- Esta mejora aún necesita revisión visual con herramientas reales y luces de distintos colores/intensidades. Las pruebas sintéticas no certifican la fidelidad artística ni la exclusión universal de reflejos.

## Fidelidad geométrica de barras y trazos largos
- Se añadió una prueba E2E del detector Canvas real con una barra luminosa sintética de 120 × 4 píxeles de análisis.
- La prueba comprueba la caja exacta de píxeles detectados, el número total de píxeles (sin huecos ni crecimiento lateral) y el RGB capturado. Así se vigila que el detector no reduzca una barra larga a un punto, no acorte sus extremos ni engorde/afine la forma en la resolución de análisis.
- Los 120 píxeles son una dimensión de fixture, no una equivalencia universal con un metro físico. La longitud métrica real depende de distancia, perspectiva, focal y calibración; la app debe conservar la proyección capturada por la cámara, no inventar una escala métrica.
- La prueba sintética no demuestra todavía la conservación de una barra física de un metro en Android/iPhone reales. La resolución de análisis, el reescalado de salida y la óptica pueden afectar al detalle fino; se requiere validación visual y física posterior.

### Verificación geométrica tras el escalado de salida

Se añadió una prueba E2E que toma la barra sintética de 120 × 4 píxeles detectada a 640 × 160 y la escala a una capa de salida de 1280 × 320. Comprueba en la capa compuesta de luz que la barra ocupa exactamente 240 × 8 píxeles (1.920 píxeles), con límites duplicados proporcionalmente y sin alterar el RGB. Esta comprobación cubre el escalado de la capa de trazas; no constituye una calibración física de un metro ni sustituye la validación en cámaras Android/iOS reales.

### Conservación de píxeles al ampliar la capa de luz

La prueba de escalado detectó que el suavizado bilineal de Canvas interpolaba los bordes de la barra y reducía su caja de píxeles de color exacto (aunque el detector conservaba la barra completa en la resolución de análisis). Se desactivó `imageSmoothingEnabled` únicamente al ampliar `accumulationCanvas` hacia `trailCanvas`, para usar muestreo de vecino más cercano y conservar los límites y el RGB observado sin inventar tonos intermedios. La prueba E2E de escalado debe confirmar el efecto en Chromium y WebKit. Esto no sustituye pruebas con relaciones de escala no enteras ni cámaras físicas Android/iOS.

## Bienvenida personalizada y empaquetado instalable

- Se incorporó una pantalla de bienvenida de primer inicio para Iván con la dedicatoria: «Iván, esta herramienta es para que sigas haciendo magia con la luz. La hemos preparado con toda la ilusión del mundo, pensando en ti y en todo lo que eres capaz de crear. Del colega y José Ramón, con todo nuestro cariño. ¡Disfrútala, artista!».
- La pantalla aparece al primer arranque de la PWA y se cierra con «COMENZAR». La preferencia se guarda en `localStorage` para no repetir la bienvenida en cada apertura. No es el diálogo del sistema operativo durante la instalación ni una pantalla nativa de instalación: es una bienvenida dentro de la app después de abrirla por primera vez.
- Se añadió una prueba E2E que comprueba texto, primer inicio, cierre y persistencia tras recargar. Los demás tests fijan el estado «bienvenida ya vista» para que el modal no interfiera con sus interacciones.
- El service worker pasa a caché v10 para que las instalaciones existentes reciban los nuevos recursos.
- La PWA ya cuenta con manifiesto y metadatos iOS. Próxima fase de distribución: evaluar Capacitor como contenedor común para generar proyecto Android (APK/AAB) y proyecto iOS (IPA), manteniendo una sola base de código. La compilación iOS y la distribución firmada requieren macOS/Xcode y credenciales/certificados de Apple; Google Play requiere su proceso de firma y publicación. No se debe prometer una IPA instalable universalmente sin firma ni perfil de distribución.
- Antes de declarar la versión instalable lista, validar cámara, grabación, reproducción, exportación MP4, permisos y ciclo de vida en dispositivos Android e iPhone físicos. La PWA/WebKit automatizada no sustituye esas pruebas.


## Verificación de destellos puntuales en la fotografía final

Se añadió una prueba E2E que recorre el detector Canvas real con dos destellos de un píxel en posiciones distintas y en muestras consecutivas. El primer destello se apaga antes de aparecer el segundo; ambos deben permanecer en la acumulación con sus RGB originales. Después se compone la fotografía final sobre un fondo fijo y se comprueba que:
- ambos puntos aparecen en su posición escalada y mantienen sus colores;
- no se añade un halo artificial alrededor del primer destello;
- los píxeles no iluminados y el fondo inicial permanecen intactos.

La prueba usa fotogramas sintéticos y valida la ruta de composición, no sustituye la comprobación con luces, cámara y dispositivos físicos. Tampoco demuestra que cualquier destello de cualquier intensidad vaya a superar el umbral de detección; esa sensibilidad debe evaluarse sin sacrificar el rechazo de ruido.


## Verificación del PNG exportado tras decodificarlo

Se añadió una prueba E2E que genera la fotografía mediante `createFinalPhoto()` y usa el Blob PNG real producido por Canvas, sin sustituir ni simular `toBlob()`. La prueba decodifica ese mismo Blob con `createImageBitmap()`, vuelve a leer sus píxeles y comprueba el tipo MIME, dimensiones, dos destellos puntuales RGB y un píxel de fondo intacto. Así se verifica la ruta de codificación y decodificación PNG, no solo el contenido del lienzo antes de exportar. La prueba automatizada debe pasar en Chromium y WebKit; aun así, no sustituye la validación de guardado y apertura en móviles físicos Android/iOS.


## Revisión de interfaz y controles visibles (19-12-2026)

Se ha realizado una primera limpieza de la interfaz, sin alterar el motor de captura:

- La acción principal se identifica como **Grabar**; durante la toma el mismo control cambia a **Detener grabación** y actualiza también su etiqueta accesible.
- Se retiró el selector de archivos: únicamente abría el selector del sistema y mostraba un aviso de selección, sin importar ni procesar esos archivos. No tenía una función útil dentro del flujo actual.
- El acceso **Ajustes** sustituye a la etiqueta opaca «FN».
- Se ha retirado el selector «Captura de luz», que aparecía en pantalla pero no tenía conexión con el código de captura.
- El ajuste se denomina **Frecuencia de análisis** y describe con precisión el intervalo real de análisis; no se presenta como velocidad física del trazo.
- Se retiraron del HTML los botones duplicados de grabar/parar que permanecían ocultos y el selector de archivos sin función real. Queda un único botón principal que alterna entre iniciar y detener, junto a Borrar y Ajustes.
- Se ha renovado la hoja de estilos con una estética de estudio fotográfico oscuro, jerarquía visual, panel inferior translúcido, botones táctiles, estados visibles, foco accesible y ajustes específicos para móvil estrecho y horizontal.
- Se añadió una prueba E2E que comprueba etiquetas, controles obsoletos ausentes, tamaño táctil mínimo y ausencia de solapamiento a 320 px.

Esta revisión visual todavía no equivale a aprobación final de diseño: falta revisar capturas reales en Android y Safari/iOS, y verificar que los paneles no tapan información ni controles en dispositivos físicos.

**Criterio artístico aclarado:** el artista o una mano que pasan sin recibir luz nueva no deben dejar una silueta acumulada; si un reflejo auténtico ilumina esa mano, herramienta u objeto, el reflejo sí se conserva. No se aplicarán filtros por tono de piel, forma o etiqueta semántica que puedan borrar luz real. El detector actual es por píxel y no puede distinguir de forma universal, en todos los fondos y exposiciones, piel iluminada por ambiente de una fuente luminosa: hay que probar casos representativos, documentar límites y no prometer una separación perfecta que la imagen RGB no permita.


### Función de cada control principal

- **Grabar / Detener:** inicia la toma y termina la grabación; el mismo botón cambia de estado.
- **Borrar:** limpia únicamente las trazas acumuladas de la toma actual.
- **Ajustes:** abre los controles que sí intervienen en el proceso: modo de estela, sensibilidad, frecuencia de análisis y temporizador.
- **Zoom:** ajusta el encuadre y aplica el mismo recorte al análisis y a la composición final.

La galería interna ya dispone de acceso directo funcional, vista previa, exportación y borrado de elementos guardados. No equivale a la galería del sistema: conserva archivos en IndexedDB del navegador y permite exportarlos al dispositivo.


## Guardado explícito y galería interna (19-12-2026)

- Al finalizar una captura, la app presenta una elección explícita: guardar vídeo y fotografía, guardar solo vídeo, guardar solo fotografía o descartar la toma. No se guarda silenciosamente ni se obliga a conservar ambos archivos.
- Los archivos elegidos se guardan en una galería privada de la propia aplicación mediante IndexedDB, para que sigan disponibles al cerrar y volver a abrir la PWA en el mismo navegador y perfil.
- El acceso «Galería» queda en la barra superior, separado de los controles de captura para no ocupar el dock inferior ni tapar la escena. Se ajusta la cabecera en anchuras de 320 px y se comprueba por E2E que marca, acceso y estado no se solapan. El acceso a galería se desactiva durante grabación y finalización para que no cubra la escena ni interrumpa la toma. El panel muestra una vista previa de cada fotografía y un reproductor de vídeo, permite abrir cada archivo, exportarlo al dispositivo o borrarlo de la galería.
- Además de la copia interna, se mantiene la exportación habitual del navegador mediante descarga. Los clics de descarga se disparan sincrónicamente durante la pulsación de la opción de guardado, antes de esperar a IndexedDB, para conservar la activación del usuario que Safari/iOS puede exigir. La galería interna y la carpeta/galería del sistema operativo no son lo mismo: una PWA no puede escribir silenciosamente en Fotos/Galería ni garantizar una carpeta de destino común en Android e iOS. El usuario confirma la descarga/guardado según el navegador y el sistema.
- Si IndexedDB no está disponible o se queda sin cuota, la app intenta igualmente iniciar la descarga y avisa de que la copia interna no se pudo guardar.
- La preparación de foto y vídeo es independiente: si el navegador iOS no produce MP4 válido, no se ofrece ese vídeo, pero la fotografía PNG sigue disponible para guardar. Del mismo modo, un fallo al generar la foto no invalida el vídeo que sí se haya grabado.
- El service worker incrementa la caché a v11 para que las PWA instaladas reciban la nueva interfaz y el código de galería.
- Se añadieron pruebas E2E de persistencia IndexedDB, estado vacío de galería, visualización del contenido guardado, las cuatro decisiones de fin de toma, exportación simultánea de foto PNG y vídeo MP4 y el inicio de descargas dentro del gesto del usuario (protección frente a bloqueos de Safari/iOS), y el guardado independiente de la foto cuando el vídeo no es compatible, la recuperación de exportación si IndexedDB falla sin duplicar descargas y el rechazo de confirmaciones vacías cuando no existe ningún archivo. Son pruebas de navegador automatizadas; todavía falta verificar el flujo real de descarga y almacenamiento en Android y Safari/iOS físicos.


## Incidencias detectadas al validar guardado y galería

- En la ejecución CI 50418842693, Chromium/WebKit terminó con 92 pruebas correctas y 4 fallidas. Los fallos afectaban a la comprobación de nombre MP4 y a la persistencia de registros multimedia en WebKit; no se ocultaron ni se marcaron como aceptados.
- La prueba MP4 observó que la descarga se disparaba después de esperar IndexedDB y por eso no capturaba el nombre durante el gesto original. Se corrigió el orden: iniciar la descarga sincrónicamente al pulsar la opción, y guardar la copia interna en segundo plano. Se añadió una prueba que verifica el orden.
- WebKit falló al persistir directamente los objetos Blob de las fixtures en IndexedDB. La galería ahora serializa el contenido como ArrayBuffer y conserva el MIME por separado; al leerlo reconstruye el Blob. Se mantiene compatibilidad de lectura con entradas Blob guardadas por la versión anterior.
- La preparación final de vídeo y foto ahora es independiente. Si iOS devuelve un contenedor no MP4, la app no ofrece ese vídeo, pero sí permite guardar la fotografía si se generó correctamente.
- Si IndexedDB falla, la exportación al dispositivo ya se ha iniciado y no se repite, evitando descargas duplicadas.
- Se añadieron pruebas E2E para estos caminos y para el espacio de la cabecera en 320 px. Los smoke checks estáticos también exigen la galería, la serialización IndexedDB, el orden de exportación dentro del gesto del usuario y los fallbacks. La corrección aún requiere una nueva ejecución CI satisfactoria en Chromium, WebKit y macOS antes de considerarla validada.


## Animación de apertura con el logotipo original (19-12-2026)

- El usuario ha vuelto a adjuntar el archivo original del logotipo en WebP. Se ha comprobado que se decodifica correctamente como imagen RGB de 1080 × 1080.
- Se ha sustituido el recurso incrustado truncado por una versión WebP optimizada del mismo logotipo (300 × 300) para la pantalla de apertura. La imagen auténtica es la textura que se revela; no se han vuelto a dibujar ni sustituir las letras.
- Se eliminó por completo la órbita circular anterior. La nueva apertura usa una máscara SVG con 14 recorridos secuenciados, alineados visualmente sobre los trazos del logotipo. Las trayectorias van revelando progresivamente los píxeles de la fotografía original; al final se completa suavemente la imagen entera para que no quede ninguna zona del logo oculta.
- La leyenda LIGHTPAINTING aparece de forma discreta mientras se forma la firma. La apertura dura aproximadamente 6,5 segundos, termina con el logotipo completo y permite entrar antes con el botón ENTRAR.
- Se conserva el tratamiento de movimiento reducido: no fuerza la animación si el sistema solicita reducir movimiento y presenta directamente la marca completa.
- Se actualizó la caché del service worker a v13 para renovar los recursos de la PWA.
- La prueba E2E ahora comprueba que la imagen WebP incrustada se decodifica (300 × 300), que existen los 14 recorridos de traza y el revelado final, que aparece LIGHTPAINTING, que no queda ninguna órbita y que el usuario puede saltar la apertura.
- Pendiente de validar en CI Chromium/WebKit y de inspección visual real en Android y Safari iOS. Los recorridos son una máscara de revelado superpuesta a la imagen original, no un archivo vectorial de los trazos originales ni una reconstrucción de su orden físico de ejecución. La fotografía final sí conserva el logotipo original completo. Esta apertura no modifica el motor de captura ni la acumulación de luz.

## Objetivo de producto y posible publicación pública

La aplicación se prepara como regalo para Iván Capi. En el momento de la entrega, Iván será quien decida sobre su uso, evolución, distribución y posible publicación. Si decide publicarla en Google Play y en la App Store, el proyecto deberá estar preparado para una presentación profesional y una revisión real de los requisitos de ambas tiendas; no basta con que funcione como PWA en un navegador.

Criterios de calidad para esa posible publicación:
- Experiencia visual y de uso memorable, coherente con la identidad artística real de Iván y con la apertura de logotipo dibujado mediante sus trazas luminosas.
- Funciones completas, controles claros, accesibilidad, rendimiento, estabilidad, gestión de errores y comportamiento consistente en dispositivos compatibles.
- Validación específica en Android e iOS, incluidos cámara, permisos, grabación, reproducción, exportación, almacenamiento, orientación y ciclo de vida.
- Preparar, cuando Iván lo decida, los elementos de publicación: política de privacidad y tratamiento de datos, declaraciones de permisos, fichas de tienda, iconos, capturas, descripción, soporte, firma, identificadores y builds nativos/PWA según la vía elegida.
- Revisar los requisitos vigentes de Google Play y Apple App Store en el momento de publicar. No afirmar que la app está aprobada ni que cumple una política sin comprobarla.
- La decisión de publicar, las cuentas de desarrollador, la titularidad y las credenciales corresponderán a Iván. No publicar, transferir ni incurrir en costes sin su autorización expresa.

La posible publicación no altera el orden de trabajo acordado: primero pruebas automatizadas y correcciones; después OK para prueba física Android; validación iOS con el nivel de evidencia documentado; y solo tras conformidad, preparar empaquetado y, si Iván lo decide, el proceso de publicación. La calidad objetivo es la de un producto que pueda presentarse con orgullo, no una demo que solo impresione en una captura de pantalla.


## Revisión de fallos CI de guardado y exportación (19-12-2026)

- La ejecución de navegador del commit de corrección de smoke checks (run 50422375206) completó 102 pruebas correctas y dejó 6 fallidas, todas relacionadas con tres pruebas del flujo de guardado/exportación (cada una falló en Chromium y WebKit).
- La causa inmediata observada en los registros es que las pruebas intentaban pulsar opciones del diálogo mientras el diálogo seguía oculto. En la aplicación real, `finishRecording()` añade la clase `visible` después de generar los archivos. Las pruebas no reproducían ese paso.
- Se corrigió el montaje de las tres pruebas para mostrar el diálogo antes de pulsar: guardar ambos archivos, iniciar exportaciones durante el gesto y fallback cuando IndexedDB falla. Esto corrige el montaje de pruebas, no se considera validación hasta que la nueva CI termine en Chromium y WebKit.
- Los dos chequeos estáticos Ubuntu Node20/22 de aquella ejecución pasaron. Los dos jobs macOS Node20/22 seguían en cola; no se declara matriz completa.
- Auditoría del recurso de apertura: la cadena WebP incrustada en `index.html` declara 7.256 bytes en su cabecera RIFF, pero el contenido codificado solo representa aproximadamente 5.868 bytes. El recurso está truncado y no se debe considerar un logotipo válido ni dar por buena la animación.
- La animación acordada sigue pendiente de rehacerse con el archivo original íntegro: el logotipo debe dibujarse mediante trazas que sigan sus formas auténticas, sin órbita circular ni sustitución del diseño. El archivo original no está disponible como recurso binario accesible en el repositorio ni en el entorno de trabajo de esta revisión; no se inventará ni se reconstruirá a ojo.


## Corrección de caché PWA tras la apertura animada (19-12-2026)

- La ejecución CI `50426428993` validó correctamente las pruebas de navegador en Chromium y WebKit.
- Los chequeos estáticos de Ubuntu (Node 20 y Node 22) fallaron por una aserción obsoleta en `tests/smoke-check.mjs`: esperaba `ivan-capi-lightpainting-v12`, mientras que `service-worker.js` ya declara `ivan-capi-lightpainting-v13`.
- El error no señala un fallo de la apertura ni de la aplicación; es una discrepancia entre la versión real de caché y el valor esperado por el test.
- Corregida la aserción para comprobar v13 en el commit `cd3a61e9a7e53a670655cac8bfdcb727d929eda1`.
- Pendiente: ejecutar de nuevo CI y confirmar Ubuntu/macOS completos. La validación de navegador por sí sola no cierra esta incidencia.


## Criterio de movimiento no iluminado y reflejos auténticos (19-12-2026)

La primera fotografía es la referencia fija e inalterable. A partir de ella se añade únicamente luz nueva real:

- Si el artista, una mano o una herramienta pasan sin recibir luz nueva, su movimiento no debe quedar registrado como una silueta o estela.
- Si una fuente de luz rebota en la mano, el artista, una herramienta o cualquier objeto, ese reflejo sí se conserva con su color, forma, intensidad y textura capturados. No es un artefacto que haya que borrar: es luz real de la escena.
- No se permiten filtros por tono de piel, color cálido, forma o clasificación semántica que puedan eliminar reflejos o trazas auténticas.
- Se añadió una prueba E2E sintética con una silueta neutra en movimiento y un reflejo cálido real. Comprueba que la muestra neutra no se acumula y que el reflejo conserva sus RGB. Es una prueba acotada del comportamiento del detector, no demuestra que cualquier mano de cualquier tono o iluminación vaya a rechazarse.
- Si una prueba no representa el caso artístico real, se revisa el escenario y se repite; no se fuerza una conclusión para hacerla pasar. Si el código falla, se corrige y se repite la batería. Los resultados se registran tal como son.
- Límite conocido: una cámara RGB no siempre puede inferir si un píxel cálido/brillante procede de piel bajo luz ambiente o de luz reflejada. Los casos ambiguos requieren pruebas visuales controladas y, si la información capturada no basta, deben documentarse como limitación en vez de ocultarse con filtros destructivos.



## Diagnóstico adicional: mano sin luz nueva (19-12-2026)

Se añadió un escenario E2E explícito con un bloque de tono piel (RGB 198,145,112) que atraviesa un fondo oscuro sin que se añada iluminación. El objetivo es comprobar la limitación del clasificador actual: como decide por brillo, saturación y diferencia frente al fondo inicial, puede clasificar esos píxeles de piel como si fueran luz nueva. La prueba registra ese comportamiento actual como diagnóstico; que pase no significa que el requisito artístico esté satisfecho.

No se ha introducido un filtro de tono de piel ni una exclusión por forma: ambas soluciones podrían borrar reflejos cálidos reales y trazas del artista. El problema requiere una estrategia que use información temporal/espacial adicional y que se contraste con escenas representativas. Si no existe información suficiente en los fotogramas RGB para distinguir una mano iluminada por el ambiente de un reflejo real, se documentará esa ambigüedad en vez de falsear una garantía.

La prueba anterior de silueta gris neutra y reflejo cálido tampoco cubre por sí sola el caso de piel. Los escenarios se mantienen separados para no confundir el rechazo de movimiento neutro con la preservación de luz reflejada.


## Aclaración definitiva del flujo artístico: Iván visible, pero no acumulado (19-12-2026)

La primera imagen captura la escena tal como está iluminada antes de que Iván entre y queda fija como fondo para la fotografía final. A partir de ahí, la cámara sigue capturando los fotogramas de trabajo: Iván se ve mientras entra, se mueve y crea la pintura de luz. El vídeo final sí debe mostrar esa grabación de Iván trabajando, con su movimiento normal y sin acumular su imagen entre fotogramas: Iván aparece una sola vez en cada instante, sin estelas ni fantasmas producidos por la acumulación. En paralelo, la aplicación extrae de esos fotogramas únicamente las aportaciones nuevas de luz, incluidos los reflejos auténticos sobre Iván, sus manos, herramientas u objetos, y las acumula en una capa independiente. Esa capa de luz se incorpora progresivamente al vídeo de trabajo. El movimiento, cuerpo, manos y herramientas no se acumulan por sí mismos. La fotografía final es distinta: fondo inicial fijo más toda la luz acumulada, sin Iván ni otros elementos que no hayan aportado luz nueva. Fórmula de producto: el vídeo muestra a Iván trabajando, pero solo suma la luz; la fotografía final conserva el entorno inicial y la luz, no la imagen de Iván.


## Corrección de composición del vídeo de proceso (19-12-2026)
- La revisión del vídeo de referencia y del código encontró una discrepancia: la función `drawRecordingFrame()` componía el vídeo de salida con `firstFrame` fijo y la capa de trazas, por lo que Iván no podía aparecer en el vídeo exportado. Eso no cumple el requisito artístico.
- Se ha cambiado la composición para dibujar el fotograma actual de cámara (con el mismo recorte y zoom que usa el análisis) y, encima, la capa persistente de luz. De esta forma Iván aparece en su posición actual, pero no se arrastran sus posiciones anteriores. La foto final sigue componiéndose solo con `firstFrame` + luz acumulada.
- Se añaden pruebas sintéticas que comprueban que el artista aparece en el fotograma actual del vídeo, no aparece en la foto final, su posición anterior desaparece al moverse y las trazas sí permanecen.
- Estas pruebas comprueban la composición de lienzos, no la separación real entre piel/cuerpo y luz reflejada. La limitación del detector de píxeles RGB sigue abierta y no se considera resuelta.
- La revisión del vídeo adjunto (36,8 s, 384×722, aprox. 10,7 fps) sirve como referencia visual del flujo de trabajo, pero no certifica el nuevo comportamiento ni la fidelidad del detector.


## Investigación de segmentación de artista para separar movimiento y luz (19-12-2026)
- Se revisó la documentación actual de MediaPipe Image Segmenter y TensorFlow.js Body Segmentation.
- MediaPipe Image Segmenter ofrece modelos de persona/fondo y de partes (pelo, cara, piel, ropa y accesorios), tanto para imagen como para flujo de vídeo. Es una opción de investigación, no una solución automática al problema de lightpainting.
- La referencia de Google publica una latencia orientativa de 34,19 ms CPU / 33,55 ms GPU para SelfieSegmenter Landscape en Pixel 6. Esto ya supera el presupuesto de 24–33 ms que usa actualmente nuestro muestreo de trazas, antes de contar el análisis RGB y la composición. Se debe medir en los dispositivos objetivo y estudiar inferencia asíncrona/reducida, no asumir tiempo real suficiente.
- TensorFlow.js ofrece MediaPipe SelfieSegmentation y BodyPix. SelfieSegmentation está orientado a una persona prominente y cercana; BodyPix puede segmentar varias personas y partes del cuerpo, pero su coste y resolución deben evaluarse.
- La máscara semántica puede ayudar a localizar al artista, pero NO debe usarse como borrador binario de luz: borraría reflejos auténticos sobre piel, ropa, manos y herramientas. La máscara tampoco determina si un cambio de color/brillo dentro del cuerpo es luz reflejada o apariencia propia.
- No se incorpora aún ninguna dependencia ni modelo al producto. Primero se prepararán fixtures controlados que incluyan persona en movimiento sin iluminación nueva, luz de distintos colores sobre ropa/piel/manos, reflejos suaves, herramientas luminosas, oclusiones, movimiento rápido y varios fondos. Se medirán falsos positivos (fantasmas) y falsos negativos (reflejos/trazas perdidas), además de latencia, memoria, temperatura y compatibilidad Safari iOS / Chrome Android.
- Las pruebas actuales de composición sintética no equivalen a pruebas del detector con personas reales. El diagnóstico existente confirma que la piel simulada puede ser confundida con luz por el clasificador RGB actual; no se debe ocultar ese fallo con un test de aceptación.
- Referencias técnicas consultadas:
  - MediaPipe Image Segmenter: https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter
  - TensorFlow.js Body Segmentation: https://github.com/tensorflow/tfjs-models/tree/master/body-segmentation
  - W3C MediaStreamTrackProcessor: https://www.w3.org/TR/mediacapture-transform/


## Auditoría de fidelidad del flujo de captura y detector (19-12-2026)

Revisión directa de `app.js`, `tests/e2e/app.spec.js` y de la ejecución CI `50430781770`. Esta auditoría no cambia el motor ni altera los resultados de las pruebas.

### Flujo de exposición y primera imagen
- `startRecording()` vuelve a solicitar exposición continua, espera 2,5 s para medir la escena, solicita `exposureMode: locked`, comprueba `track.getSettings().exposureMode` y después captura `firstFrame`. Por orden de ejecución, el fondo se captura después del intento de bloqueo.
- La comprobación es realista: solo declara bloqueo confirmado si el ajuste efectivo devuelto por el navegador es `locked`. Sin embargo, si no se confirma, la aplicación continúa y graba con un aviso. Por tanto, en esos dispositivos no se garantiza que la exposición permanezca fija. No debe describirse como una toma con exposición bloqueada.
- El fondo y la referencia inicial se mantienen fijos durante la toma. La comparación contra esa referencia no se adapta a cambios posteriores.
- El bloqueo de exposición no convierte por sí solo el detector en un detector de fuentes emisoras: únicamente reduce una causa de variación global de la imagen.

### Qué hace realmente el detector actual
- No identifica fuentes luminosas ni distingue semánticamente objetos. Evalúa cada píxel por brillo, saturación, diferencia RGB respecto al fotograma anterior y diferencia RGB respecto al fondo inicial.
- La máscara espacial conserva una muestra si tiene al menos un vecino activo o si alcanza brillo 238. Esto elimina parte del ruido, pero también puede descartar luz tenue o aislada.
- Los píxeles aceptados se escriben con alfa 255. Se conserva el RGB observado, pero no la transparencia/gradación alfa original del píxel.
- La acumulación guarda la última muestra RGB aceptada en cada posición. No inventa canales ni interpola trayectorias, pero la selección por umbrales no equivale a conservar toda la luz real: puede perder muestras débiles y aceptar cambios que no son luz nueva.
- Por tanto, la descripción correcta hoy es «detector de cambios RGB brillantes frente al fondo fijo», no «separador fiable de luz y objetos».

### Pruebas que delimitan el estado real
- La prueba de silueta gris neutra y reflejo cálido pasa en el fixture sintético: rechaza el gris y conserva el RGB del reflejo cálido.
- La prueba diagnóstica de mano RGB (198, 145, 112) sobre fondo oscuro confirma el falso positivo: el detector la acumula aun cuando el escenario declara que no recibe luz nueva. La prueba está correctamente marcada como diagnóstico, no como aceptación.
- Esa limitación bloquea el OK para la prueba física Android. No se debe cambiar la expectativa del test para hacerlo pasar ni añadir una máscara de piel/persona que borre reflejos auténticos.
- La ambigüedad no se resuelve con una regla de color: una muestra RGB de piel sin iluminación nueva puede coincidir con una muestra RGB de una superficie iluminada. Una máscara de persona tampoco informa de si el cambio dentro de esa región es luz real; usarla como borrador destruiría reflejos que deben conservarse.
- No se ha demostrado todavía un método que, usando únicamente los fotogramas RGB disponibles, separe de forma fiable todas las superficies en movimiento no iluminadas de los reflejos reales sobre esas mismas superficies. Si la información capturada no basta, se debe declarar el límite, no simular precisión.

### Composición y estado de validación
- El vídeo de proceso dibuja el fotograma actual de cámara y encima la capa persistente de luz. La fotografía final dibuja el fondo inicial y encima la misma capa. Esta separación de salidas coincide con el flujo artístico especificado.
- CI del commit `505ce67a6933b46c6bc051e9c255a6c5d18789f1`, run `50430781770`: completado con éxito. Los cinco trabajos terminaron correctamente: navegador Chromium + WebKit; smoke checks Ubuntu Node 20 y 22; smoke checks macOS Node 20 y 22. El log WebKit registra 112 pruebas pasadas. Son pruebas automatizadas de navegador y estáticas, no pruebas con cámara física ni escenas ópticas reales.
- No se ha probado físicamente Android ni iOS. No se autoriza el OK Android ni el empaquetado.
- Decisión de esta auditoría: no introducir máscaras, segmentación ni cambios de umbral sin una hipótesis comprobable y pruebas de aceptación que cubran simultáneamente (a) mano/cara/cuerpo/herramienta sin luz nueva: cero acumulación, y (b) reflejo auténtico sobre esas mismas superficies: conservar la muestra real. Si no puede demostrarse sin falsear la escena, se documentará como limitación y se explicará antes de decidir cómo continuar.


## Comparación histórica tras la observación del usuario: versión anterior filtraba la mano (19-12-2026)

El usuario recuerda y afirma que una versión inicial de la aplicación detectaba la mano y no la acumulaba. Esta observación debe tratarse como evidencia funcional relevante y obliga a priorizar la recuperación/comparación histórica antes de diseñar un detector nuevo.

Se inspeccionó el historial de app.js:
- Commit inicial `97e283bba51c0c27a6532a32dd6db653ebb03685`: detector básico por umbral de brillo, sin referencia temporal ni separación explícita de persona.
- Commits `48f9ee1a37b4703199cabaf1dcd26e95a09933cf`, `1f27e199b26c85a06d8dc42f055deb5a948e135a`, `32fcee6a4568150a986ae70dea307408025f673d` y revisiones relacionadas: se sustituyó el detector por un sistema de candidatos de luz y seguimiento de emisor.
  - `findLightCandidates(current, previous)` compara brillo/saturación y aumento de brillo entre fotogramas.
  - Agrupa píxeles conectados en componentes y descarta componentes demasiado grandes (área >700 o caja >65 px), demasiado poco compactos (<0.08), además de exigir coloración/salto de brillo o brillo blanco muy alto.
  - `chooseTrackedLight` sigue un candidato por proximidad, tamaño y color al emisor anterior.
  - `detectLightSource` solo dibuja el candidato seleccionado, no todos los píxeles brillantes de la escena.
- Este algoritmo histórico no contiene una máscara semántica explícita de mano/persona. Sin embargo, sí tiene una selección de fuentes mucho más restrictiva que el detector actual, que puede explicar que una mano no se registrase mientras una fuente compacta de luz sí. No se debe afirmar todavía que el algoritmo histórico distinguía manos de forma fiable ni que conservaba todas las trazas.
- En `facaa6e7fa4247327fcb1883fa94c4917d1c5347` aparece el detector posterior de región luminosa por píxel que se fue ampliando hasta el detector actual. La regresión potencial a investigar es el cambio de «candidatos/componentes + seguimiento de un emisor» a «acumular todos los píxeles elegibles».
- La versión de candidatos también tiene riesgos para el objetivo artístico: selecciona un solo emisor, descarta componentes grandes y puede representar la traza mediante centroide/tamaño/seguimiento en vez de conservar cada muestra RGB de toda la región. No debe restaurarse sin pruebas de fidelidad de trazas múltiples, barras largas, puntos, gradientes y movimiento rápido.

### Próxima investigación obligatoria
1. Reconstruir con fixtures la conducta del detector histórico de candidatos y compararla con el actual usando exactamente las mismas secuencias: mano no iluminada, mano con reflejo auténtico, fuente de luz puntual, herramienta luminosa, barra larga y varias fuentes simultáneas.
2. Identificar qué regla histórica impedía que la mano entrara como candidato y si la exclusión se debía solo a tamaño/compactness/color/incremento, no a identificación semántica.
3. Diseñar una evolución que conserve el rechazo demostrado de la mano sin luz, pero no herede la limitación de seguir una sola fuente ni descarte trazas reales grandes/múltiples.
4. Mantener el criterio de fidelidad: no máscaras que borren reflejos auténticos, no trazas inventadas y no cambiar pruebas para simular éxito.
5. No dar OK Android ni empaquetar hasta que las pruebas de aceptación nuevas pasen. La `main` permanece intacta.
## Aclaración de objetivo y comparación funcional de detectores (19-12-2026)

El usuario precisa que el detector inicial ya resolvía razonablemente la no acumulación de la mano/persona, pero fallaba en la representación de la luz: no registraba las nuevas luces con fidelidad y, cuando perdía la fuente, podía fabricar segmentos y formas. Por tanto, el objetivo NO es restaurar aquel detector completo ni sustituir la arquitectura de vídeo/foto actual.

### Separación de responsabilidades que debe conservarse
- Mantener la composición de vídeo actual: fotograma de cámara en vivo en cada instante (Iván visible en su posición actual) + capa persistente independiente de luz.
- Mantener la fotografía final actual: primer fotograma de fondo fijo + capa persistente de luz, sin Iván.
- Rehacer/mejorar únicamente la extracción y acumulación de luz para que guarde muestras reales de cámara y no genere geometría inexistente.
- Una mano/cara/cuerpo/herramienta que se mueve sin recibir luz nueva no debe dejar rastro. Un reflejo auténtico nuevo sobre cualquiera de esas superficies sí debe conservarse.

### Comparación histórica confirmada en código
- Detector antiguo (commit 48f9ee1): encuentra componentes conectados, filtra por área/caja/compactación y sigue una única fuente. Esto puede explicar por qué rechazaba algunos cambios grandes de la mano, pero NO es reconocimiento explícito de manos/personas.
- Su representación de trazas no es fiel: drawTrackedLight() suaviza posición y color entre muestras, dibuja segmentos interpolados entre centros, genera círculos/puntos alrededor del centro y aplica composición lighter. Esas operaciones fabrican píxeles y geometría que no son muestras RGB originales de la cámara; además, seguir una sola fuente limita escenas con varias luces y trazos grandes.
- Detector actual: conserva muestras RGB por píxel y evita la geometría artificial del anterior, pero su clasificación por umbrales RGB puede aceptar como luz una superficie de tono piel que se mueve sin iluminación nueva. Este falso positivo es un defecto abierto, no una prueba superada.
- La composición actual de vídeo y foto está separada correctamente en funciones distintas (drawRecordingFrame() y createFinalPhoto()); no reemplazarla al investigar el detector.

### Decisión técnica
No copiar ninguno de los dos detectores tal cual. Diseñar y probar una extracción que combine el rechazo de movimiento no luminoso que el usuario observó en la versión inicial con la fidelidad por muestra RGB del sistema actual. No interpolar ni dibujar centros, círculos, líneas o estelas. La prueba debe verificar a la vez:
1. mano/cara sin luz nueva: cero acumulación;
2. reflejo auténtico sobre mano/cara/ropa/herramienta: conservar la muestra real;
3. una y varias fuentes, trazos finos, barras largas, puntos, pausas y movimiento rápido: conservar forma, color RGB e intensidad sin inventar muestras;
4. vídeo: Iván visible solo en el fotograma actual; foto: fondo inicial + luz acumulada.

No modificar el código de producción ni convertir el test diagnóstico de piel en aceptación hasta que exista una solución demostrada con fixtures pareados (superficie sin luz y la misma superficie con reflejo auténtico). No dar OK para prueba Android ni empaquetar mientras falle el requisito de mano/cara sin iluminación. main permanece intacta.
## Vídeo de referencia del comportamiento inicial aportado por el usuario (19-12-2026)

Archivo: WhatsApp Video 2026-12-07 at 21.27.31.mp4 (15,3 s; 375 × 691; 4,70 fps). El usuario confirma que este vídeo muestra lo que hacía el código inicial recibido.

Observación directa de fotogramas: primero aparece el fondo sin artista; después entra una mano con un encendedor y se mueve mientras dibuja; la traza luminosa queda persistente; al final la mano deja de estar en escena y el dibujo permanece sin que se vea una silueta acumulada de la mano.

Este vídeo es evidencia de referencia del comportamiento visual de la versión inicial: la separación entre movimiento de la mano y luz persistente ya funcionaba en esta escena. No demuestra por sí solo el comportamiento ante todas las personas, tonos de piel, reflejos, herramientas, múltiples fuentes o condiciones de cámara; tampoco certifica fidelidad píxel a píxel de la traza.

Requisito de regresión: cualquier evolución del detector debe conservar el comportamiento mostrado en este vídeo (mano/encendedor visibles en el fotograma actual del vídeo, sin acumular su silueta; luz dibujada persistente), mientras corrige el defecto que el usuario identifica en la versión inicial: trazas incompletas/no fieles y geometría inventada cuando el detector pierde la fuente. No sacrificar la separación artista/luz para mejorar la traza, ni sacrificar la traza auténtica para suprimir la mano.
### Aclaración del objetivo principal de la referencia (19-12-2026)

El usuario precisa que el vídeo de referencia muestra un comportamiento correcto y que el objetivo NO es rediseñar ni mejorar la aparición del artista en el vídeo. El defecto que se quiere resolver es que la captura no refleja fielmente todas las trazas de luz que Iván crea.

Prioridad principal: registrar todas las trazas reales con fidelidad a la captura: color RGB, intensidad y sus variaciones, grosor, tamaño, forma, degradados, matices, textura, recorrido y continuidad. No limitarse a una única fuente o centroide, no perder partes tenues o brillantes y no modificar la apariencia original mediante suavizados o mezclas que alteren la traza.

Prohibido inventar geometría: no dibujar líneas interpoladas, círculos, puntos, segmentos o extensiones que no estén presentes en las muestras reales de cámara. La traza persistente debe proceder de las aportaciones luminosas auténticas captadas.

El comportamiento artista/luz demostrado por el vídeo es la referencia que debe conservarse: el artista aparece en el fotograma actual del vídeo, pero su movimiento no se acumula como silueta; la luz sí permanece. La mejora buscada es la fidelidad y exhaustividad de la luz registrada, no cambiar ese comportamiento visual correcto.
## Recuperación de la versión inicial como referencia de trabajo (19-12-2026)

- Se recuperó el primer commit del proyecto: `97e283bba51c0c27a6532a32dd6db653ebb03685` (7-12-2026). Se creó la rama de referencia inmutable `lightpainting/initial-baseline-97e283` apuntando exactamente a ese commit. No se modifica `main` ni se reemplaza a ciegas la rama de trabajo actual.
- El `app.js` inicial conserva el flujo funcional de cámara, temporizador, primer fotograma, vídeo con imagen de cámara en directo más estelas y fotografía final sobre el primer fotograma. Su detector, sin embargo, aplica umbral de brillo, modifica alfa y añade desenfoque/resplandor con composición aditiva; esto puede alterar color, intensidad, grosor y contorno de las trazas. Por tanto, recuperar el código inicial significa usarlo como referencia de comportamiento y flujo, no restaurar sin cambios su detector defectuoso.
- La versión inicial de `index.html` no contiene la intro animada de marca ni la pantalla de bienvenida incorporadas posteriormente. Se deben conservar ambas en la rama de trabajo: intro `brandIntro` (con opción ENTRAR y respeto a movimiento reducido) y bienvenida `welcomeScreen` de primer inicio (botón COMENZAR y persistencia de que ya se mostró). No eliminar, saltar ni romper esta secuencia al trabajar en el motor.
- También se debe conservar el inicio de cada toma: al pulsar Grabar, abrir cámara si hace falta, respetar el temporizador, preparar/medir la escena y capturar el primer fotograma antes de que Iván entre a dibujar. Ese fotograma constituye el fondo fijo de la fotografía final. Durante el vídeo, Iván debe seguir apareciendo en el fotograma actual mientras solo las trazas persisten.
- La implementación actual de `startRecording()` hace temporizador, limpia trazas, vuelve a exposición continua, espera la medición de escena, intenta bloquear exposición y captura `firstFrame` antes de activar `MediaRecorder`. Este orden se debe revisar y probar, pero no eliminar: el fondo inicial debe representar la escena vacía, antes de que el artista entre.
- Plan de trabajo: mantener la rama `lightpainting/fondo-fijo-video` como rama de desarrollo con los avances y pruebas actuales; consultar la rama `lightpainting/initial-baseline-97e283` para comparar el comportamiento inicial; conservar la experiencia de inicio y el flujo de primera captura; rediseñar únicamente la extracción/acumulación de luz para fidelidad completa, sin trazos inventados ni pérdida de muestras.
