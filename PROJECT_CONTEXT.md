# Iván Capi Lightpainting — continuidad del proyecto

## Objetivo
Construir una PWA de lightpainting que permita a Iván enseñar y demostrar la técnica con resultados fieles a la luz capturada, manteniendo la aplicación y sus funciones actuales.

## Requisitos fundamentales
1. Al comenzar una toma, capturar el primer fotograma y usarlo como fondo fijo.
2. Bloquear exposición y otros parámetros de cámara cuando el dispositivo y el navegador lo permitan. No afirmar que el bloqueo está garantizado en todos los equipos.
3. Acumular las fuentes luminosas reales que se mueven delante de la cámara.
4. Conservar píxeles y muestras RGB completos: forma, anchura, longitud, diámetro, color, intensidad, gradaciones y textura. No sustituir la luz por puntos, centros, líneas, círculos ni geometría artificial.
5. Evitar pérdidas cuando la luz se mueve rápido o se detiene.
6. Excluir manos, brazos, personas, herramientas y objetos manipuladores del resultado. La exclusión existente se considera una función protegida: no alterar sus filtros sin entenderlos y validar el efecto.
7. Producir dos salidas independientes:
   - Vídeo del proceso: fotograma inicial fijo y aparición progresiva de la luz acumulada. No debe mostrar la cámara en directo ni a las personas que manipulan la luz.
   - Fotografía final: fondo inicial intacto más la totalidad de la luz acumulada.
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
2. Resolver la persistencia temporal: no depender únicamente del cambio entre fotogramas consecutivos; estudiar la comparación con el fondo inicial y cómo evitar incorporar iluminación ambiental o reflejos no deseados. Preservar el filtro existente mientras se estudia.
3. Investigar resolución de captura y análisis, manteniendo las mismas dimensiones y coordenadas para fondo, máscaras y acumulación, y midiendo el coste de rendimiento.
4. Inspeccionar cuidadosamente la lógica existente de exclusión. No degradarla ni sustituirla sin pruebas comparativas.
5. Revisar exposición, captura inicial, redimensionado, exportación JPEG y sincronía del vídeo progresivo.
6. Probar primero en la rama de trabajo con cámara real y escenas controladas; documentar qué funciona, qué falla y en qué dispositivos.
7. Solo después de validar, actualizar el PR y considerar integrar en `main`.

## Regla de continuidad
Este documento es la referencia del proyecto entre conversaciones. Antes de continuar, leer este archivo y revisar el estado real de la rama/PR. Actualizar este documento después de cada cambio significativo, indicando archivos, commits, pruebas ejecutadas y resultados. No pedir al usuario que repita requisitos ya documentados.
