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
- No se ha realizado prueba real con cámara ni se ha integrado el PR.

### Cambios presentes en la rama
- El vídeo del proceso compone el fotograma inicial fijo con la capa de trazas, en lugar de dibujar el vídeo en directo.
- Caché del service worker incrementada de v8 a v9.
- Anchura de análisis cambiada de 480 a 640 píxeles.
- Se cambió la composición de acumulación de `lighter` a `lighten` en la capa de trazas, vídeo y foto. Este cambio es experimental y NO está aprobado como solución final: puede combinar máximos de canales RGB procedentes de instantes distintos y crear colores que nunca emitió la fuente.
- El selector `captureMode` existe en HTML, pero no se conecta ni se utiliza desde JavaScript.
- El detector fuerza actualmente alfa a 255 en los píxeles aceptados, por lo que pierde parte de la gradación de intensidad.
- La detección depende en parte del cambio respecto al fotograma anterior; puede perder una luz detenida o muy rápida.
- El análisis se ejecuta aproximadamente cada 33 ms y el vídeo de proceso se captura a 20 fps.
- La captura del fondo usa las dimensiones del canvas, que pueden ser inferiores a la resolución nativa del vídeo.

## Próximos pasos técnicos — orden conservador
1. Revisar la rama y el detector actual antes de modificar filtros de exclusión.
2. Sustituir la mezcla experimental por una acumulación que conserve una muestra RGB indivisible por píxel (los tres canales de la misma muestra, nunca máximos independientes por canal). Evaluar un criterio de selección de muestra que conserve intensidad y gradaciones sin sumar ni inventar color.
3. Resolver la persistencia temporal: no depender únicamente del cambio entre fotogramas consecutivos; estudiar la comparación con el fondo inicial y cómo evitar incorporar iluminación ambiental o reflejos no deseados.
4. Investigar resolución de captura y análisis, manteniendo las mismas dimensiones y coordenadas para fondo, máscaras y acumulación, y midiendo el coste de rendimiento.
5. Inspeccionar cuidadosamente la lógica existente de exclusión. No degradarla ni sustituirla sin pruebas comparativas.
6. Revisar exposición, captura inicial, redimensionado, exportación JPEG y sincronía del vídeo progresivo.
7. Probar primero en la rama de trabajo con cámara real y escenas controladas; documentar qué funciona, qué falla y en qué dispositivos.
8. Solo después de validar, actualizar el PR y considerar integrar en `main`.

## Regla de continuidad
Este documento es la referencia del proyecto entre conversaciones. Antes de continuar, leer este archivo y revisar el estado real de la rama/PR. Actualizar este documento después de cada cambio significativo, indicando archivos, commits, pruebas ejecutadas y resultados. No pedir al usuario que repita requisitos ya documentados.
