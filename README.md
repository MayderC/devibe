# DeVibe

**Vibe code checker.** DeVibe te ayuda a entender el código que generó tu IA y revisar los cambios desde tu repo local. Elige un punto de entrada, sigue sus llamadas y abre el fragmento que respalda cada relación.

[Sitio de DeVibe](https://devibe-xi.vercel.app/) · [Demo pública](https://devibe-xi.vercel.app/demo/)

## Probar la demo

Requiere Node.js 24 o posterior.

```sh
node bin/devibe.mjs demo
```

La demo de Support Desk compara dos versiones de `POST /tickets`. Un título de solo espacios pasa de guardarse a devolver `422`. Puedes ver el antes y el después, la línea que evita la escritura y el recorrido desde el mapa isométrico.

## Abrir un repositorio

Desde la carpeta del repo, con Git y la CLI de Graphify Labs disponibles:

```sh
node bin/devibe.mjs open .
```

DeVibe ejecuta Graphify con `--code-only` o puede reutilizar un grafo existente de la misma versión con `--graph graphify-out/graph.json`. **Entender** muestra las llamadas extraídas e inferidas con sus referencias cuando están disponibles. **Ver cambios** compara `HEAD` con el árbol de trabajo. Usa `--base <ref>` para elegir otra base y `--no-browser` para imprimir la URL sin abrir el navegador. [Graphify Labs](https://github.com/Graphify-Labs/graphify)

```sh
node bin/devibe.mjs open . --base main
```

DeVibe se sirve en `127.0.0.1`. Graphify y Git se ejecutan localmente. La demo funciona con Node.js y npm, y el análisis automático de un proyecto requiere Graphify. Para usar un ejecutable en otra ubicación, define `ATLAS_GRAPHIFY` con su ruta.

## Estado

La primera versión explora llamadas estáticas y cambios locales. El mapa isométrico está disponible en la demo de Support Desk. La agrupación automática y las explicaciones gráficas de funciones están en el plan de Learn.
