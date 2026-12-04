# DeVibe

**Vibe code checker.** Entiende qué escribió tu IA y revisa sus cambios en tu repo local. Elige un punto de entrada, sigue el recorrido y abre el fragmento que explica cada paso.

[Sitio de DeVibe](https://devibe-xi.vercel.app/) · [Demo pública](https://devibe-xi.vercel.app/demo/) · [Paquete en npm](https://www.npmjs.com/package/@mayder/devibe)

## Probar la demo

Requiere Node.js 24 o posterior.

```sh
npx @mayder/devibe demo
```

La demo de Support Desk compara dos versiones de `POST /tickets`. Un título de solo espacios pasa de guardarse a devolver `422`. Puedes ver el antes y el después, la línea que evita la escritura y el recorrido desde el mapa isométrico.

## Así se ve

**Entender** muestra la acción, las piezas del recorrido y el código que respalda el paso seleccionado.

![Vista Entender de DeVibe en modo claro, con el mapa isométrico y el código de la validación](https://raw.githubusercontent.com/MayderC/devibe/main/docs/learn.png)

**Ver cambios** sitúa el código anterior y el actual junto al efecto observado.

![Vista Ver cambios de DeVibe en modo oscuro, con la condición nueva y el código resaltado](https://raw.githubusercontent.com/MayderC/devibe/main/docs/diff.png)

## Abrir un repositorio

Desde la carpeta del repo, con Git y la CLI de Graphify Labs disponibles:

```sh
npx @mayder/devibe open .
```

DeVibe ejecuta Graphify con `--code-only` o puede reutilizar un grafo existente de la misma versión con `--graph graphify-out/graph.json`. **Entender** muestra las llamadas extraídas e inferidas con sus referencias cuando están disponibles. **Ver cambios** abre por defecto `HEAD → Cambios locales`. Usa **Base** y **Comparar con** para elegir ramas o commits. **Anterior** y **Siguiente** recorren el historial de `HEAD`. También puedes iniciar con `--base <ref>` y usar `--no-browser` para imprimir la URL. [Graphify Labs](https://github.com/Graphify-Labs/graphify) · [Probar el comparador](https://devibe-xi.vercel.app/demo/?view=diff)

```sh
npx @mayder/devibe open . --base main
```

DeVibe se sirve en `127.0.0.1`. Graphify y Git se ejecutan localmente. La demo funciona con Node.js y npm, y el análisis automático de un proyecto requiere Graphify. Para usar un ejecutable en otra ubicación, define `ATLAS_GRAPHIFY` con su ruta.

El visor ofrece tema claro verde lima y tema oscuro. El tema de código **DeVibe** viene seleccionado y se puede cambiar por un tema claro u oscuro. El resaltado funciona localmente en fragmentos y diffs. [Highlight.js](https://highlightjs.org/)

## Estado

DeVibe explora llamadas estáticas y cambios locales. En un repo abierto con Graphify puedes alternar entre **Isométrico**, **Anatomy** y **Pasos**. Las explicaciones de funciones con IA siguen en el plan de Learn.
