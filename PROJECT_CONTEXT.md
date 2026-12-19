# PROJECT CONTEXT — Iván Capi Lightpainting

## Nueva rama de recuperación del código inicial para fidelidad de trazas (19-12-2026)

Rama activa de esta línea de trabajo: `lightpainting/recuperada-inicial-trazas`, creada desde el commit inicial `97e283bba51c0c27a6532a32dd6db653ebb03685`. La rama `lightpainting/initial-baseline-97e283` permanece como referencia limpia e inmutable; `main` y la rama previa `lightpainting/fondo-fijo-video` no se modifican.

En esta rama se recupera el `app.js`, `index.html`, `styles.css` y `service-worker.js` del inicio. Se han reincorporado a `index.html` y `styles.css` la intro animada de marca y la pantalla de bienvenida del trabajo posterior, manteniendo el flujo original de controles de cámara/grabación. Así se conserva la identidad y el primer inicio de la aplicación sin sustituir el motor original por la arquitectura posterior.

El detector inicial (`detectLights`) no se considera aceptable sin cambios: aplica un umbral de brillo, altera alfa según brillo, añade un resplandor desenfocado y acumula con `lighter`. Esos pasos pueden alterar la intensidad, el grosor, los bordes y la mezcla cromática de la traza. La mejora debe partir del código inicial y sustituir únicamente la extracción/acumulación de luz después de diseñar pruebas que demuestren que no se acumula la mano/cuerpo sin luz nueva y que sí se conservan las reflexiones auténticas.

Objetivo técnico de la nueva rama: registrar todas las muestras luminosas reales que pasan por delante de la cámara conservando RGB, intensidad, tamaño, grosor, forma, degradado y continuidad; no fabricar geometría ni interpolar trazas. Mantener el comportamiento de vídeo con artista visible en el fotograma actual y luz persistente; la foto final debe seguir siendo el primer fotograma más la luz acumulada.

Estado: recuperación del código inicial completada; intro y bienvenida reincorporadas. Aún no se ha cambiado el detector ni se ha declarado resuelta la fidelidad de las trazas. No dar OK para prueba física Android, no empaquetar y no fusionar.

## Inicio de la aplicación y de cada toma

- Mantener la intro animada del logotipo original, con opción ENTRAR y respeto a movimiento reducido.
- Mantener la pantalla de bienvenida del primer inicio, con botón COMENZAR y persistencia de que ya se mostró.
- Al iniciar una toma, ejecutar el temporizador y capturar el escenario vacío antes de que Iván entre. Ese fotograma es el fondo fijo de la fotografía final.
- En el vídeo, Iván debe permanecer visible en el fotograma actual; sus posiciones anteriores no se acumulan. Solo las aportaciones reales de luz persisten.

## Criterios de aceptación de las trazas

1. Registrar todas las trazas, no solo una fuente o un punto central.
2. Conservar color RGB, intensidad y variaciones, grosor, tamaño, forma, gradaciones, textura, recorrido y continuidad.
3. No crear líneas, puntos, círculos, interpolaciones ni resplandores geométricos que no procedan de muestras reales.
4. Una mano, cara, cuerpo u objeto que pase sin recibir luz nueva no debe dejar silueta acumulada.
5. Los reflejos auténticos de luz sobre manos, piel, ropa, herramientas y objetos sí se conservan.
6. La máscara semántica, si se evalúa, sirve para localizar movimiento/persona; nunca debe borrar sin más los píxeles iluminados.
7. Validar por separado foto final y vídeo, además de secuencias sintéticas. No afirmar prueba de cámara física por superar pruebas automatizadas.

## Secuencia de validación

- Crear fixtures repetibles de mano sin luz nueva, reflejo auténtico en mano/ropa, varias fuentes, trazas finas y anchas, pausas, movimientos rápidos y retirada de la herramienta.
- Medir falsos positivos (fantasmas) y falsos negativos (luz real perdida), además de latencia y memoria.
- Repetir fallos, corregir y volver a ejecutar.
- Solo tras superar las pruebas automatizadas se dará el OK para prueba real Android.
- iOS requiere evidencia específica Safari/WebKit y, cuando sea posible, dispositivo real. Android no certifica iOS.
- No empaquetar APK/IPA hasta tener validación suficiente de Android e iOS y conformidad del usuario. No fusionar a main antes de autorización.


## Primera intervención acotada al capturador de trazas (19-12-2026)

Se ha modificado exclusivamente la etapa de detección/acumulación de luz en `app.js` y se ha añadido el módulo puro `light-capture.js`:

- La muestra se procesa al tamaño de los lienzos de salida, eliminando la reducción fija a 480×270.
- Se conserva el RGB original de cada píxel elegible; el umbral solo decide si la muestra entra o no (alfa 255/0). Ya no se modula alfa en función del brillo.
- Se elimina el desenfoque artificial de 9 px y la acumulación aditiva del propio detector. Cada muestra real sustituye el píxel correspondiente en la capa persistente, sin fabricar geometría ni sumar exposiciones.
- Se procesa cada nuevo `video.currentTime`, en lugar de limitar la detección a 20 fps, para reducir saltos de muestras.
- No se ha modificado `drawRecordingFrame()`, `saveFinalPhoto()`, el temporizador, la cámara, la interfaz ni la composición de vídeo/foto. Se carga el nuevo módulo antes de `app.js` y se incluye en la caché PWA.

Se añadieron pruebas unitarias deterministas para conservación exacta de RGB, intensidad, umbral, ausencia de píxeles inventados y validación de entrada, junto con un workflow Node 20. Estas pruebas verifican el filtro de muestras, no prueban por sí solas el comportamiento de una cámara real ni la separación mano/luz. El umbral de brillo sigue siendo el criterio de elegibilidad heredado; habrá que comprobar con secuencias reales que no se pierda la llama y que la mano sin luz no se acumule.

Estado: primer cambio técnico aplicado en la rama de recuperación. Pendiente resultado de CI y pruebas de integración/browser. No es un OK para Android ni para empaquetar.


## Ajustes de interfaz, bienvenida y muestreo de fotogramas (19-12-2026)

- Se corrigió una duplicación accidental en `index.html`: había dos pantallas de bienvenida con los mismos IDs y dos controladores de intro. Ahora queda una única pantalla de bienvenida y un único controlador de animación.
- Se pulió `styles.css`: se definió el color dorado usado por la bienvenida, se mejoró el contraste de controles, foco visible, respuesta táctil, panel de ajustes y tamaños de botones en pantallas estrechas. Se respeta movimiento reducido.
- En `app.js`, la captura usa `requestVideoFrameCallback` cuando está disponible para procesar cada fotograma presentado por la cámara, con respaldo al bucle de animación en navegadores que no lo implementen. Se reinicia el reloj de muestreo al abrir cámara y se cancela el callback al cerrar o abandonar la página.
- La composición del vídeo y la fotografía, el temporizador, la cámara y el flujo de grabación no se han rediseñado. Este cambio de muestreo reduce el riesgo de perder muestras entre repintados, pero no demuestra por sí solo continuidad perfecta ni separación de mano/luz.
- La captura actual mantiene umbral de brillo por píxel y RGB original de los píxeles aceptados. No se afirma todavía que registre todas las trazas correctamente: faltan pruebas de secuencias representativas y evidencia de cámara física. No dar OK Android, no empaquetar y no fusionar.

## Captura de intensidad por muestra (19-12-2026)

- Se ha sustituido el alfa binario del umbral por un alfa proporcional a la intensidad de cada muestra que supera la sensibilidad: los píxeles por debajo o iguales al umbral siguen transparentes; los superiores conservan sus RGB originales y reciben una transparencia creciente hasta el máximo.
- Motivo: el alfa binario convertía cualquier píxel aceptado en totalmente opaco, perdiendo gradaciones de intensidad de la luz. La nueva respuesta conserva una escala tonal sin añadir glow, suavizado espacial, interpolación ni geometría inventada.
- La captura sigue trabajando con muestras de fotograma y conserva la composición existente de vídeo y fotografía; no se ha cambiado el flujo de cámara, temporizador, composición ni guardado.
- Tests añadidos para gradaciones de intensidad, RGB exacto y límites del umbral. CI disparada para el commit de tests: run 50436087130; estaba en cola en la última consulta.
- Esta mejora es una hipótesis técnica que debe validarse con secuencias reales y comparaciones visuales: no demuestra todavía que se recojan todas las trazas ni certifica Android/iOS. No dar OK de prueba Android ni empaquetar por este cambio.


## Referencia artística y fidelidad de trazas (19-12-2026)

El vídeo aportado `snapgram.io_of68gqtygqh5(2).mp4` queda como referencia artística: trazas multicolor, curvas y espirales, variación real de grosor y tamaño, puntos/detalles pequeños, zonas de distinta intensidad y gradaciones. El vídeo de la aplicación inicial sigue siendo la referencia funcional: mantener intactos el comportamiento de cámara, la presencia del artista en el vídeo y la fotografía final.

La etapa `LightCapture.applyThreshold` conserva los valores RGB de cada muestra elegible y asigna alfa proporcional a su brillo por encima del umbral. La máscara de reemplazo marca las posiciones que superan el umbral en el fotograma actual; la composición elimina la muestra persistente anterior solo en esas posiciones y coloca la muestra actual. Esto evita que repetir el mismo píxel luminoso aumente indefinidamente su opacidad, mientras las posiciones anteriores de una traza permanecen acumuladas.

Se añadió una prueba sintética de una traza curva multicolor con intensidades diferentes: comprueba que la etapa de umbral no desplaza ni inventa posiciones, mantiene el RGB de cada muestra y conserva diferencias de alfa. Es una prueba del filtro por píxel, no una prueba visual de la cámara, del compositor Canvas ni del vídeo final.

Limitaciones pendientes: el criterio de elegibilidad sigue siendo un umbral de brillo por píxel, no una comparación temporal/espacial completa que identifique por sí sola toda luz nueva. La resolución de procesado sigue siendo la del lienzo de salida; aún debe medirse si limita trazas muy finas. Hay que validar el compositor final y secuencias reales antes de aceptar fidelidad artística. No dar OK Android, no empaquetar y no fusionar.


## Verificación de la prueba de traza curva (19-12-2026)

La primera versión de la nueva prueba de traza curva falló por el orden esperado de los índices: el test comparaba los píxeles en el orden de dibujo, pero la lectura del lienzo recorre filas de arriba abajo. Se corrigió el test para comparar los índices en el orden de lectura del lienzo; no se modificó el algoritmo de captura para hacer pasar la prueba.

La ejecución GitHub Actions run 50437045841 (commit `fe3752bae3736a3981338b5b0fb125184119dc4d`) terminó en `success`: comprobación sintáctica de `app.js` y `light-capture.js`, más 8 pruebas Node. La ejecución previa run 50436898552 falló solo en esa aserción de orden; las otras 7 pruebas pasaron.

Esta validación confirma el comportamiento del filtro puro con muestras sintéticas, no el resultado final del compositor Canvas ni la captura de una cámara real. El detector sigue usando umbral de brillo por píxel y la resolución de procesamiento es la del lienzo de salida; ambos límites siguen abiertos para evaluación. La intro y la bienvenida están presentes una sola vez; la intro tiene prioridad visual (z-index 60) sobre la bienvenida (z-index 30), de modo que se reproduce primero la animación y después aparece la bienvenida en el primer inicio.

No se ha hecho prueba física Android/iOS, no se ha empaquetado y no se ha fusionado a `main`.


## Alineación geométrica y resolución de captura (19-12-2026)

- Se detectó una diferencia importante: la vista de cámara usa `object-fit: cover`, pero el muestreo del vídeo dibujaba el fotograma completo estirado al lienzo. Eso podía hacer que la traza capturada no coincidiera exactamente con la zona y proporción que el artista veía en pantalla.
- Se añadió `LightCapture.getCoverCrop()` y ahora la captura de luz, el primer fotograma y el fotograma de cámara del vídeo usan el mismo recorte central equivalente a `object-fit: cover`. Se mantiene el flujo de vídeo/foto, pero se unifica la geometría para que las trazas caigan donde realmente aparece la luz en la vista.
- Los lienzos internos trabajan hasta 2× la densidad de pantalla, con límite de 1280 píxeles en el lado mayor. El tamaño CSS visible no cambia; se aumenta el muestreo espacial para retener más detalle fino sin procesar sin límite la resolución completa del sensor.
- Se añadieron pruebas de recorte vertical, horizontal y dimensiones inválidas. Se verificaron en ejecución aislada la sintaxis de `app.js`, la gradación RGB/alfa y ambos recortes geométricos. Esta verificación aislada no sustituye la ejecución completa de `npm test` en GitHub Actions.
- La elegibilidad sigue dependiendo del umbral de brillo. El recorte alineado y el mayor muestreo mejoran geometría y detalle, pero no prueban todavía que todas las intensidades débiles de cualquier fuente se capturen. Queda pendiente medir el resultado visual con secuencias reales y en dispositivos.
- Se incrementa la caché PWA a v4 para distribuir los cambios de captura y recorte.
- No se ha empaquetado, no se ha fusionado a `main` y no se concede aún el OK para la prueba física Android.


## Corrección de intensidad: RGB de cámara sin doble atenuación (19-12-2026)

La revisión de la composición detectó que el alfa proporcional multiplicaba por segunda vez la intensidad: la cámara ya entrega el brillo en los canales RGB y, al asignar además un alfa bajo, Canvas volvía a atenuar la muestra al componerla. Esto podía hacer casi invisibles los trazos suaves que precisamente queremos conservar.

Se corrige el criterio: el umbral decide si una muestra entra; si entra, se conserva su RGB exacto y alfa 255. Las diferencias de intensidad y color permanecen en los valores RGB originales, sin aplicarles una segunda curva de atenuación. La máscara de reemplazo sigue siendo binaria y solo evita que fotogramas repetidos eleven la opacidad. Se actualizan las pruebas para exigir RGB exacto y alfa completo en todas las muestras admitidas, con intensidades RGB diferentes.

Esta corrección es más fiel a los datos del sensor que el alfa proporcional. No demuestra por sí sola el resultado visual final: el compositor de vídeo/foto usa mezcla aditiva sobre la escena y habrá que verificar con capturas reales que las trazas débiles y las intensas se reproduzcan como espera el artista.


## Validación de captura RGB y geometría (19-12-2026)

GitHub Actions run 50437496839 (commit `725cd6e8127ea822cb0f3a8301182f6c06f0aaa2`) finalizó en `success`: sintaxis de `app.js` y `light-capture.js` correcta y 11/11 pruebas Node aprobadas. Las pruebas cubren RGB exacto, intensidad mantenida en RGB sin atenuación doble por alfa, umbral, colores, máscara de reemplazo, traza curva sintética y recorte `object-fit: cover` vertical/horizontal.

La ejecución anterior run 50437492038 falló porque el commit del algoritmo llegó antes que el commit que actualizaba las dos aserciones antiguas de alfa proporcional; el commit posterior actualizó las expectativas al criterio correcto y el run 50437496839 pasó completo.

Este CI valida el módulo de píxeles y la geometría del recorte en Node. No ejecuta una cámara física ni demuestra todavía el rendimiento sostenido de lienzos de alta densidad, la fidelidad del compositor final ni el resultado artístico de una sesión real. Android/iOS físico siguen pendientes; no hay OK de prueba Android, empaquetado ni merge.


## Extracción de aportación luminosa respecto al fotograma base (19-12-2026)

La auditoría detectó que un umbral de brillo absoluto no distingue una fuente luminosa nueva de un objeto brillante que ya estaba en el escenario. Se añadió una etapa temporal que compara cada fotograma con el fotograma base capturado al comenzar la toma. Por canal calcula la contribución positiva (RGB actual menos RGB base, limitado a cero); solo acepta píxeles cuya contribución máxima supera la sensibilidad. La capa persistente almacena esa contribución RGB, no el color preexistente del fondo. La máscara de reemplazo solo marca píxeles aceptados, por lo que un objeto brillante estático ya presente no borra trazas acumuladas.

Se mantiene la cámara, la composición del vídeo (fotograma actual + luz acumulada), la fotografía final (fondo inicial + luz acumulada), la intro y la interfaz. El fondo base se captura una vez por toma y se usa para la extracción de cada muestra.

Pruebas nuevas: escenario brillante sin cambios (cero píxeles), aportación RGB positiva, canales que disminuyen (no generan color negativo/ficticio), umbral de contribución y validación de dimensiones.

Limitaciones: esta resta RGB es una estimación de la luz añadida en el espacio de color de la cámara, no una medición radiométrica calibrada. Los cambios de exposición/balance de blancos de la cámara pueden alterar muchos píxeles; si el autoajuste cambia durante la toma, la estimación puede degradarse. La prueba sintética no demuestra separación perfecta de una mano iluminada frente a luz proyectada: esa distinción requiere validar secuencias reales. No se declara fidelidad total ni se autoriza aún Android o empaquetado.


## Acumulación exacta en memoria, sin composición Canvas por píxel (19-12-2026)

Se ha sustituido la máscara dibujada con `destination-out` y la posterior mezcla `source-over` por una acumulación directa en `ImageData`. Cuando el fotograma contiene una contribución luminosa nueva, el RGB de ese píxel sustituye exactamente el valor acumulado; cuando no contiene muestra nueva, el píxel previo permanece. Así se elimina el posible reescalado/interpolación de la máscara y cualquier mezcla alfa accidental en la capa persistente. Se conserva el RGB de la aportación calculada respecto al fotograma base.

Se añadieron pruebas de repetición (la misma muestra dos veces no eleva intensidad), desplazamiento (la muestra anterior permanece y se añade la nueva) y tamaños incompatibles. La capa se mantiene en memoria con las mismas dimensiones del lienzo y se pinta con `putImageData`.

Esta etapa define de forma determinista la persistencia de las muestras, pero no puede garantizar por sí sola que el umbral seleccione todas las luces visibles en cualquier cámara. El umbral actual se aplica a la contribución RGB sobre el fondo, y su ajuste óptimo depende de la exposición y sensibilidad real del dispositivo. Pendiente validar cámara física y compositor de salida.


## Pruebas de navegador real (Chromium y WebKit) (19-12-2026)

Se añade una prueba de integración ejecutada en motores de navegador, no solo en Node. GitHub Actions instala Playwright y los navegadores Chromium y WebKit; la prueba carga el módulo real `light-capture.js` en ambos motores, procesa una escena base con píxeles brillantes estáticos y aportaciones nuevas de color, acumula las muestras, las escribe en Canvas y comprueba que la lectura posterior conserva los bytes RGB/alpha exactos y el recorte vertical.

Estas pruebas comprueban el motor de píxeles y la ida/vuelta real por Canvas en Chromium/WebKit. No abren cámara física ni simulan que se haya validado un iPhone o Android real. Son una capa adicional antes de las pruebas con dispositivos.


La primera ejecución de la matriz Playwright falló antes de descargar los navegadores porque `ubuntu-latest` resolvió a Ubuntu 26.04, todavía no soportado por Playwright 1.58. Se fija el runner en Ubuntu 24.04, plataforma soportada, para repetir Chromium y WebKit. No fue un fallo de las pruebas de captura; el paso Node unitario sí terminó correctamente.

## Ajuste de escala de sensibilidad de luz nueva (19-12-2026)

La auditoría encontró un desacople entre la interfaz heredada y el nuevo detector: el control de sensibilidad (10–250, valor inicial 90) se estaba interpretando como una diferencia RGB literal respecto al fondo. Eso exigía una aportación superior a 90 niveles en el canal más alto, descartando gran parte de los bordes suaves y gradaciones de trazas.

Se corrige la interpretación sin alterar las muestras: el control pasa por una escala explícita de umbral de contribución, de 18 niveles en sensibilidad mínima a 2 en máxima; el valor inicial 90 corresponde a 13. El umbral solo decide si se admite la muestra; los canales RGB aceptados siguen siendo la diferencia positiva exacta respecto al fotograma base. No se dibujan ni interpolan píxeles.

Se añaden pruebas de los tres puntos de la escala y de una traza con aportaciones débiles y graduales. Esto reduce un descarte excesivo conocido, pero un umbral más sensible puede admitir ruido de sensor o variaciones automáticas de exposición; esa compensación debe medirse con vídeo real. No se declara fidelidad total ni se autoriza todavía la prueba Android o el empaquetado.

## Revisión de sensibilidad y pruebas de navegador (19-12-2026)

Se corrigió la interpretación del control heredado de sensibilidad. Antes, el valor inicial 90 se aplicaba como delta RGB literal sobre el fotograma base, de modo que solo se aceptaban aportaciones superiores a 90 niveles. Ahora se transforma en un umbral de contribución de 13 niveles; el rango del control corresponde a 18 niveles en sensibilidad mínima y 2 en máxima. Las muestras admitidas mantienen su diferencia RGB positiva exacta y no se interpolan.

Las primeras ejecuciones CI (#47–#50) fallaron por fixtures de límite que todavía suponían la escala antigua o no coincidían con el nuevo umbral calculado. Se corrigieron los valores de prueba para situarlos exactamente en o por debajo del umbral; no se modificó el algoritmo para ocultar el fallo.

GitHub Actions run 50438582181 (#51), commit `c90593651f3365d710e987a684dc56732a38d488`, terminó en `success`: sintaxis, 19 pruebas Node y pruebas de navegador en Chromium y WebKit. En ambos motores se verificó la conservación RGB en Canvas, el recorte cover y la carga del DOM de la aplicación sin errores JavaScript.

Se amplió además `tests/browser-light-capture.cjs` para verificar en ambos motores una aportación luminosa débil (RGB diferencial 16, 6, 2) junto a otra por debajo del umbral. Esa ejecución está en GitHub Actions run 50438613573 (#52), aún pendiente en la última consulta.

Estas pruebas siguen siendo sintéticas: no validan la respuesta de una cámara física, exposición automática, ruido real del sensor, continuidad sostenida a 30 fps ni fidelidad artística final. La reducción del umbral puede admitir más ruido y debe calibrarse con muestras reales. No se concede OK Android, no se empaqueta ni se fusiona a `main`.

## Referencia Virtual.ink y estabilización de cámara (19-12-2026)

Se revisó la documentación oficial de Virtual.ink Mobile y su motor Refine. La referencia confirma tres ideas relevantes: el modo Live acumula luz mientras mantiene la imagen de cámara actual; los objetos brillantes estáticos no deberían repintarse continuamente; y la app ofrece control manual de obturación/ISO y balance de blancos solo cuando la cámara y el sistema lo exponen. Su documentación también advierte que los huecos de trazas causados por el rolling shutter/intervalo entre fotogramas son una limitación física de captura, no algo que deba rellenarse inventando píxeles.

Adaptación aplicada a Iván Capi:

- Se añadió `LightCapture.getCameraStabilizationConstraints()`, que construye solicitudes manuales únicamente cuando las capacidades del dispositivo anuncian modo manual y existen valores actuales válidos de exposición/ISO o temperatura de color. No inventa valores ni fuerza controles no soportados.
- Al iniciar la cámara, se muestrea el encuadre a 32×32 y se espera a que la media RGB permanezca estable durante tres comparaciones consecutivas (con límite de 1,8 s); después se intenta fijar exposición y balance de blancos en los valores actuales, se espera 250 ms y solo entonces se captura el fotograma base. Así el fondo inicial se toma después del ajuste, no durante el primer salto de exposición.
- Si el navegador/dispositivo no ofrece controles manuales o rechaza alguna restricción, la app continúa con el modo automático y registra el ajuste efectivo disponible. No se bloquea el uso de cámara.
- Se evita que `resizeCanvases()` capture prematuramente el fondo antes de completar la estabilización. Si el lienzo cambia de tamaño, el detector vuelve a capturar la base al necesitarla.
- Se añadieron tres pruebas unitarias para exposición manual, balance de blancos y fallback sin capacidades.
- Se incrementó la caché PWA a v5 para que los móviles no sigan sirviendo los scripts anteriores.

No se ha copiado la separación por efectos, las paletas, la simetría ni la generación de trazas de Virtual.ink. Se mantiene la resta RGB positiva contra el fondo inicial y el RGB real de cada muestra: no se mezclan canales de muestras distintas, no se interpolan huecos y no se acumula la silueta de Iván. Tampoco se fuerza una obturación larga: podría emborronar al artista en el vídeo, que debe mostrar cada fotograma actual.

La mejora está implementada en la rama `lightpainting/recuperada-inicial-trazas`. Queda pendiente ejecutar CI sobre estos últimos commits y comprobar qué controles anuncia cada móvil real. Los tests unitarios/sintéticos no demuestran que un dispositivo exponga el modo manual ni que la captura artística ya sea correcta. No hay OK para prueba física Android, no se empaqueta y no se fusiona a `main`.


## Resultado de batería automatizada tras estabilización de cámara (19-12-2026)

Ejecución confirmada en GitHub Actions sobre el commit `baf7dc36d738fc2263f95fe24fbfbb536ed6d74e`, run `50439509168` (#60), job `155632123459`, estado `completed / success`.

Pasos ejecutados y aprobados:
- `node --check app.js && node --check light-capture.js`.
- `npm test`: 24 pruebas, 24 aprobadas, 0 fallidas. Incluye las tres pruebas nuevas de selección de capacidades de exposición y balance de blancos, más las pruebas RGB, umbral, gradaciones suaves, trazas curvas, recorte, acumulación, muestras repetidas y luces estáticas.
- Instalación de Playwright 1.58.0 y de Chromium/WebKit.
- `node tests/browser-light-capture.cjs`: Chromium y WebKit aprobaron la extracción RGB sintética, conservación de muestra débil, ida/vuelta por Canvas, recorte cover, carga del DOM de la app y ausencia de errores JS durante la carga.

Mensajes de navegador confirmados en logs: `Chromium: captura RGB, Canvas e inicio de aplicación OK` y `WebKit: captura RGB, Canvas e inicio de aplicación OK`.

Alcance y límites: el test de navegador actual no concede permisos ni usa una cámara física; tampoco simula una grabación completa de MediaRecorder, interrupciones reales, exportación de foto/vídeo, rotación durante la toma o comportamiento PWA instalada. Las pruebas nuevas de estabilización verifican la construcción de constraints, no que un navegador/dispositivo real las acepte ni que la exposición óptica quede bloqueada. No se ha certificado Safari/iOS en un iPhone, ni Chrome/Android en un teléfono. La ejecución de la rama anterior `lightpainting/fondo-fijo-video` (run `50433234843`) no se cuenta como validación de esta rama porque su composición de vídeo no corresponde al requisito actual de vídeo con cámara en directo e Iván visible.

Resultado: batería automatizada definida para esta rama aprobada. **No equivale a aceptación artística ni a validación física multiplataforma.** Sigue pendiente la prueba real Android y la evidencia iOS; no se concede todavía el OK para probar Android, no se empaqueta y no se fusiona a `main`.


## Auditoría de interfaz y alcance de pruebas (19-12-2026)

Se inspeccionó la rama `lightpainting/recuperada-inicial-trazas` directamente en GitHub. La intro SVG y la bienvenida existen una sola vez; la intro está por encima de la bienvenida, permite saltar la animación y contempla `prefers-reduced-motion`. El flujo visual está presente, pero la prueba anterior solo comprobaba existencia de nodos y ausencia de errores JS al cargar; no verificaba distribución de controles en tamaños móviles.

Hallazgo corregido en CSS: en pantallas de hasta 380 px, cabecera y barra inferior tenían offsets laterales además de `width:100%`, lo que podía extender sus cajas fuera del viewport. Se cambia a `width:auto` en ese breakpoint. Se amplía la prueba Playwright para comprobar cabecera, controles y botones en 320×640, 360×800, 390×844 y 844×390 tanto en Chromium como en WebKit.

Hallazgos funcionales pendientes, no ocultar ni dar por aprobados:
- Los selectores `trailMode` y `captureMode` se consultan al obtener el DOM, pero no se leen ni aplican en el motor. La interfaz ofrece opciones sin efecto observable.
- `resizeCanvases()` borra la capa acumulada y pone a null el fotograma inicial al cambiar las dimensiones. Durante una rotación, el detector puede capturar como nueva base un fotograma posterior con el artista ya presente; además se pierden trazas previas. La rotación durante una toma no está resuelta.
- El ciclo de temporizador/grabación no está probado. `startRecording()` espera el temporizador sin bloquear el botón ni cancelar la espera si la cámara se cierra; pueden quedar preparaciones concurrentes o continuar después de detener cámara.
- No existe aún prueba de integración que ejercite MediaRecorder, evento final de datos, guardado de vídeo, exportación JPEG, permisos denegados, cámara ausente, interrupción/pagehide o liberación de todos los tracks.
- La resta RGB contra el fotograma base detecta cualquier aumento de píxel, no solo luz emitida/proyectada. Puede aceptar cambios de apariencia del artista como contribución; no hay una separación de persona validada. Resolverlo requiere una estrategia explícita de separación y pruebas con secuencias reales, sin borrar reflejos auténticos ni fabricar trazas.

Ejecución CI verificada durante la auditoría: run `50439841373` (#61), commit `343dd4f477ab9e75995abb57b4534dd8504693c1`, éxito; `npm test` 24/24 y Playwright Chromium/WebKit. Esa ejecución es anterior a la ampliación de pruebas de layout y no cubre los hallazgos funcionales anteriores. No se concede OK Android, no se empaqueta ni se fusiona.


## Conservación de capas y ciclo de grabación (19-12-2026)

- Se corrige el redimensionado de lienzos: antes de cambiar tamaño se conserva una copia de la capa de luz, del primer fotograma y de la referencia RGB; al cambiar orientación se reencuadran con el mismo criterio cover y se reconstruye la referencia desde el fondo original. La rotación ya no debe borrar trazas ni convertir un fotograma posterior con Iván presente en el nuevo fondo.
- El temporizador de grabación ahora bloquea el botón para impedir preparaciones duplicadas. Cerrar la cámara o abandonar la página cancela la cuenta atrás; la grabación no debe arrancar después de cancelarse.
- La finalización de MediaRecorder deja que llegue el evento final de datos antes de liberar las pistas de captura del canvas y generar los archivos.
- Se retiraron los selectores «Modo de estela» y «Captura de luz» porque no estaban conectados al motor y ofrecían elecciones sin efecto. La interfaz ahora describe el criterio real: muestras luminosas y reflejos auténticos, sin interpolar trazas.
- Caché PWA incrementada a v6.

Estos cambios aún necesitan CI y pruebas de integración dedicadas. La conservación cover al rotar puede recortar una parte de la composición al cambiar la relación de aspecto; mantiene la referencia y la capa alineadas, pero no equivale a conservar píxeles fuera del nuevo encuadre. No se afirma todavía que MediaRecorder/exportación o interrupciones físicas estén completamente validados. La detección sigue basada en diferencia RGB frente al fondo inicial; no se ha demostrado una separación perfecta entre una aportación luminosa y cualquier cambio no luminoso. No se aplica máscara de persona ni se descartan reflejos sobre el artista u objetos. Sin OK Android, sin empaquetado y sin merge.


### Ajuste adicional del temporizador

La cancelación de la cuenta atrás ahora resuelve también la promesa pendiente, además de limpiar el intervalo. Así la preparación asíncrona termina con resultado cancelado y no queda suspendida si se cierra la cámara durante el temporizador. Esta ruta necesita aún prueba automatizada de integración; el CI #63 no incluye estos cambios posteriores.


## Recuperación del detector temporal de luz de la app inicial (19-12-2026)

Se revisó únicamente el código de captación de la versión inicial en `main`, sin tocar ni revalidar sus funciones de cámara, grabación o guardado. Esa versión utilizaba una referencia del fotograma inmediatamente anterior, no una resta contra el fondo inicial. El detector pedía simultáneamente brillo alto, cambio RGB entre fotogramas y color suficientemente saturado (o blanco/neutro muy intenso), y rechazaba ruido aislado salvo destellos muy intensos. La resta RGB contra el fondo que se había introducido en la rama recuperada era demasiado permisiva: un cuerpo u objeto que entraba en escena podía diferir del fondo y convertirse en falsa aportación luminosa.

Se traslada ese criterio de captación a `LightCapture.extractNewLightFromPreviousFrame()` y se conecta exclusivamente a `detectLights()`:
- Referencia temporal del fotograma anterior; el fondo inicial deja de ser la máscara de detección.
- Umbral de brillo heredado de la app inicial, ajustado por el control de sensibilidad (105–225; valor inicial 90 equivale aproximadamente a 144).
- Exigencia de cambio RGB temporal y color saturado, o blanco/neutro de intensidad muy alta.
- Limpieza de ruido aislado, conservando líneas de dos o más píxeles y destellos individuales muy intensos.
- Se mantiene la resolución completa del lienzo actual, no se recupera el análisis reducido 480×360 de la versión inicial. El RGB aceptado es el del fotograma real, sin interpolación, reconstrucción ni atenuación.
- La referencia temporal se reinicia al capturar el fondo de una toma y cuando cambia el tamaño del lienzo.

Se añadieron cinco pruebas dirigidas: objeto oscuro que cruza la escena, elemento brillante fijo, traza coloreada fina, destello blanco aislado y cambio de color insuficientemente brillante. Estas pruebas verifican reglas sintéticas, no certifican aún una sesión real. Un objeto no luminoso que sea muy brillante, saturado y cambie entre fotogramas todavía puede parecer una fuente luminosa a un detector RGB de una sola cámara; separar todos esos casos sin descartar reflejos reales requiere evidencia visual real y ajuste, no una promesa absoluta.

Alcance estricto: no se modifican cámara, vídeo, guardado iOS/Android, temporizador, interfaz, intro ni saludo en esta tarea. No se toca `main`; no se empaqueta ni se fusiona.


## Ajuste de fidelidad de muestras y composición (19-12-2026)

Se han corregido dos pérdidas de fidelidad dentro del único alcance de esta tanda (captación de luces):

- El detector temporal ya no elimina píxeles cromáticos aislados por una regla espacial de vecindad. Una muestra de un solo píxel puede pertenecer a un destello o a una traza extremadamente fina; se conserva si cumple los criterios temporales de brillo y cambio RGB. No se engrosa, interpola ni rellena.
- Las capas de muestra se componen con `source-over`, no con `lighter`. El detector almacena el RGB completo real de cada píxel admitido, no un incremento de luz aislado. La suma aditiva volvía a sumar el fondo y podía saturar o alterar el color de la muestra. La composición ahora conserva el RGB capturado en el vídeo y en la foto final.

Se añadieron pruebas unitarias para una muestra cromática aislada de un píxel y para una gradación RGB de cuatro muestras contiguas. La ejecución CI previa (run 50441010020, commit 1789fb46376710b60d161877c0efe5e18a42c004) aprobó la versión anterior del detector; **no valida estos cambios posteriores**. La rama debe volver a ejecutar CI y las secuencias reales deben revisarse visualmente. No se toca cámara, grabación, guardado, interfaz, temporizador, intro ni saludo; no se fusiona ni se empaqueta.


## Estimación de aportación luminosa por diferencia temporal lineal (19-12-2026)

Esta sección supersede la descripción anterior que decía que el detector almacenaba el RGB completo del fotograma admitido. Se detectó que esa estrategia podía volver a sumar el color de la superficie y aumentar artificialmente la intensidad al repetirse una muestra.

- Se añade `extractLightContributionFromPreviousFrame()`, conectada a `detectLights()`.
- La diferencia entre fotograma actual y anterior se calcula canal a canal en RGB lineal, no directamente en sRGB. Solo se conservan diferencias positivas; un canal que baja no crea energía negativa ni color artificial.
- La contribución estimada se convierte de nuevo a sRGB para alimentar el acumulador lineal.
- Se conserva el umbral de brillo de escena heredado (ajustado por sensibilidad), además del umbral mínimo de contribución y el filtro cromático/blanco. Los objetos oscuros en movimiento siguen rechazándose en las pruebas.
- El acumulador Float32 suma las aportaciones estimadas por canal y conserva valores internos por encima de 1; la salida de 8 bits puede saturarse.
- Nuevas pruebas unitarias: diferencia positiva lineal, canal descendente, píxel sin cambio, objeto oscuro en movimiento y validación de dimensiones. Prueba de navegador añadida para Chromium/WebKit con píxel sin cambio y destello blanco.

Límites: esto estima una contribución, no mide radiometría calibrada. Los cambios de exposición/balance de blancos pueden introducir falsos incrementos o reducir señales reales. Un objeto brillante, coloreado y móvil puede superar los umbrales y confundirse con luz. Los reflejos auténticos se conservan cuando generan diferencia positiva suficiente, pero aún no se ha validado con los vídeos reales de Iván. La salida visual de 8 bits puede saturarse aunque el acumulador mantenga la energía.

CI del commit actual en curso al escribir esta nota: run 50444066024 (#93). Sintaxis y `npm test` completados correctamente; instalación de Chromium/WebKit y prueba de navegador pendientes. No tocar cámara, grabación, guardado iOS/Android, UI, intro, temporizador ni saludo. No modificar main, no empaquetar ni fusionar.


## Ajuste conservador para trazas cromáticas de menor intensidad (19-12-2026)

Se revisó el vídeo artístico aportado (80,63 s, 720×1280, 30 fps). En las secuencias donde crecen las trazas aparecen cambios cromáticos con intensidades variadas; el umbral absoluto anterior del estimador (aprox. 144 con sensibilidad 90) podía descartar aportaciones tenues aunque su incremento RGB lineal superara el umbral de contribución. Se ha reducido únicamente la curva de brillo absoluto del estimador: con sensibilidad 90 pasa a 125 y conserva el mínimo de 105 en sensibilidad alta. El umbral de contribución RGB lineal y la composición/acumulación no cambian.

Se añadió una prueba sintética para una aportación cromática de menor intensidad y se mantiene la prueba que rechaza el objeto oscuro en movimiento (nivel 92). El vídeo aportado es una referencia artística ya procesada, no el vídeo crudo de cámara; por tanto este ajuste es una mejora dirigida por la referencia, pero no demuestra todavía la separación perfecta entre reflejos tenues y objetos brillantes en movimiento. No se han tocado cámara, vídeo, guardado, temporizador ni interfaz. No fusionar ni empaquetar.

### Composición aditiva de trazas sobre escena (19-12-2026)
- En `app.js`, `drawRecordingFrame()` dibuja el fotograma vivo y compone encima `trailCanvas` con `globalCompositeOperation = "lighter"`, para sumar las muestras de luz sin reemplazar los detalles del sujeto y del entorno.
- En `saveFinalPhoto()`, se aplica la misma composición aditiva sobre `firstFrame`, manteniendo el fondo inicial y añadiendo las aportaciones acumuladas.
- La prueba de navegador `tests/browser-light-capture.cjs` comprueba la suma RGB sobre un fondo oscuro en Chromium y WebKit.
- Commit de implementación: `2f6514ffae50fb3b0803b00bf31f019da7f734ba`; prueba: `a138f9692ad6e13acb970d9b8bc2eb2b53b4c5c9`.
- CI para la prueba de composición: ejecución `50494079348`, todos los pasos completados correctamente, incluyendo `npm test` y Playwright en Chromium/WebKit.
- Pendiente: validación visual de trazas reales en Android. El test de composición verifica la mezcla de capas, no la fidelidad del detector con una sesión real de lightpainting.
