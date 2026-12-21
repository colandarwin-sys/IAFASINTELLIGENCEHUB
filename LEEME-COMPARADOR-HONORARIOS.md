# Comparador de Honorarios — PROFAT / NOMENCLADOR / SEGUS

- Una búsqueda inicia en PROFAT y vincula por códigos registrados, sin homologar por nombre.
- Cada fuente usa exclusivamente sus unidades y el mismo factor PROFAT de IAFA.
- TAR A/B/C de SEGUS se ignoran; no se leen ni muestran ni forman parte del cálculo.
- El desglose para las tres fuentes proviene del único motor `honComputeBreakdown` y utiliza las condiciones del caso.
- Si faltan unidades, factor o los códigos de equivalencia son contradictorios, el cálculo comparativo no inventa importes.
- En consultas, el modelo usa unidades × factor cuando existen unidades; si no, muestra un dato no calculable.
- Los conceptos de distintas fuentes no se suman.
- Esta edición es para pruebas locales; no valida condiciones contractuales individuales ni corrige pendientes de publicación institucional.
