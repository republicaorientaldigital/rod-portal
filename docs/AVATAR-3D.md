# ROD · Avatares 3D — auditoría, arquitectura y etapas

Implementación del «Brief de implementación: avatares 3D estilo videojuego» (diciembre 2026).

## 1. Auditoría (estado real del proyecto, 15/12/2026)

| Pieza | Qué es realmente |
|---|---|
| Web | Sitio estático en **GitHub Pages** (`republicaorientaldigital/rod-portal`, rama `main`). Sin build: `index.html` + `pod.js` + `rod2.js` + `rod3d.js` + `map-data.js`. Tailwind por CDN. |
| Base de datos | **Supabase** (Postgres, plan gratuito), proyecto `rfwrhoktawwtrjioaqiu`. La web usa solo la clave pública `sb_publishable_…`. |
| Ciudadanos | Tabla `citizens` (lectura pública, alta pública, sin edición). 151 registros al 15/12. |
| “Cuenta” del ciudadano | No hay usuario/contraseña: cada ciudadano tiene una **clave de billetera** (token de 64 caracteres) guardada en su navegador. En la base solo se guarda su hash SHA-256 (`pod_wallets.token_hash`). |
| POD | `pod_wallets` (saldo), `pod_movements` (historial auditable), cerradas al público; todo cambio pasa por funciones `security definer` que validan el token. |
| Inventario / personaje | `rod_items` (catálogo, 51 prendas), `rod_inventory` (propiedad), `rod_characters` (configuración del personaje, **privada**), `rod_profiles`. Cerradas al público. |
| Admin | Clave de panel con hash en `pod_config`; las funciones `*_admin_*` la verifican en el servidor. |

**Riesgos detectados**

- La billetera vive en el navegador: si el ciudadano borra datos del navegador necesita su clave (o que la administración genere una nueva). Es el diseño actual; no se cambió.
- Supabase gratuito pausa el proyecto tras 7 días sin uso.
- Las tablas privadas (billeteras, movimientos, inventarios, personajes) **no se pueden respaldar desde la web** (por diseño). Respaldo recomendado: Supabase → *Database → Backups* o `pg_dump`. Los datos públicos se respaldaron en `Downloads/rod-respaldos/2026-12-15/`.
- Economía actual: bienvenida 100 POD, video 10 POD (máx. 10/día), comentario 5, desafío 20. Lo máximo ganado en actividades es 50 POD. Los precios iniciales del catálogo (200–4.000) quedan altos: ver propuesta en `supabase-avatar-precios.sql` (opcional, solo cambia precios del catálogo; no toca saldos).

## 2. Arquitectura elegida (la más simple y gratuita)

```
Blender (script)  ──►  avatar/rod-avatar.glb  ──►  rod3d.js (three.js)  ──►  rod2.js (vestidor, tienda)
 build_avatar.py        cuerpo + rig + ropa         carga bajo demanda        guarda con rod_save_character
                        + animaciones (Draco)       colorea por rol           compra con rod_buy_item
```

- **Modelo propio** generado por código en Blender (`avatar/build/build_avatar.py`): humanoide estilizado con esqueleto de 21 huesos, pesos de piel suaves, y **toda la ropa generada a partir del cuerpo y desplazada sobre la piel**, con los mismos pesos → comparte el rig, acompaña cada movimiento y no atraviesa el cuerpo. Sombreros, pelo, calzado y accesorios van atados al hueso correspondiente.
- **Animaciones originales** (no Mixamo ni Epic): `idle`, `walk`, `wave`, `dance`, `jump`, `pose_cintura`, `pose_festejo`.
- **Un solo GLB** comprimido con Draco; los colores de cada prenda se aplican en la web según el rol del material (`primary`, `secondary`, `skin`, `hair`, `metal`, `glow`…), así un mismo modelo sirve para todas las variantes del catálogo.
- **Módulo independiente**: `rod3d.js` no se carga en la portada; se importa recién al abrir *Mi personaje* o la *Tienda*. Si no hay WebGL o el ciudadano elige «Sin 3D», se usa el dibujo plano.
- **Sin cambios de esquema**: la configuración se guarda en `rod_characters.data` (jsonb) que ya existía, con `model: "rod-humano"` y `version: 1`.

## 3. Datos guardados por ciudadano

`rod_characters.data` (solo lectura/escritura con la clave de la billetera del dueño):

```json
{ "model": "rod-humano", "version": 1,
  "skin": "s3", "hair": "corto", "hairColor": "h1", "eyes": "normal", "mouth": "sonrisa", "beard": "none",
  "height": "medio", "build": "medio", "bg": "cielo", "pose": "parado", "anim": "none",
  "equip": { "torso": "camiseta_celeste", "piernas": "free:jean", "pies": "championes_rod" } }
```

El inventario sigue en `rod_inventory`. `rod_save_character` rechaza prendas que no estén en el inventario (`prenda_no_comprada`).

## 4. Seguridad y privacidad

- Ninguna función pública devuelve `rod_characters`; solo `rod_me(p_token)` devuelve el personaje **del dueño del token**. El panel admin muestra solo cuántos personajes hay.
- Compras: `rod_buy_item` bloquea la billetera (`FOR UPDATE`), inserta en `rod_inventory` (clave primaria ciudadano+prenda → un segundo clic falla con `ya_lo_tenes`) y descuenta con `_pod_credit`, que registra el movimiento. Todo en una transacción: o se hace completo o nada. El botón además se deshabilita al primer clic.
- No se guardan contraseñas. No hay servicios pagos.

## 5. Etapas

| Etapa | Estado | Dónde |
|---|---|---|
| 1. Auditoría | ✅ | este documento |
| 2. Prototipo aislado | ✅ | `avatar/prototipo.html` (sin POD ni base) |
| 3. Animaciones | ✅ | idle, caminar, saludar, bailar, saltar, girar |
| 4. Vestidor | ✅ | *Mi personaje*: apariencia, cuerpo, ropa, deshacer/descartar antes de guardar |
| 5. Cuenta privada | ✅ | guardar/cargar con `rod_save_character` / `rod_me` |
| 6. POD e inventario | ✅ | tienda con vista 3D, compra segura existente |
| 7. Publicación | ✅ gradual | calidad automática/alta/baja/sin 3D; precios nuevos opcionales |

## 6. Cómo probar

1. Prototipo: abrir `/avatar/prototipo.html` → girar, botones de animación, cambiar pelo, colores y ropa.
2. Portal: `#personaje` → editar, **↶** deshace el último cambio, **Descartar** vuelve a lo guardado, **Guardar** lo sube a tu cuenta. Recargar: vuelve igual.
3. Privacidad: con otra billetera (u otro navegador) el personaje no aparece; `rod_me` con otra clave devuelve otro ciudadano.
4. Celular: elegir calidad «Baja» o «Sin 3D» si va lento.

## 7. Regenerar el modelo

```
blender -b --factory-startup -P avatar/build/build_avatar.py -- avatar/rod-avatar.glb
```

Después subir el número de versión en `MODEL_URL` de `rod3d.js` (`?v=…`) para que los navegadores bajen el nuevo.

## 8. Licencias

- three.js (MIT), decodificador Draco (Apache 2.0), RoomEnvironment de three.js (MIT).
- Blender (GPL) solo como herramienta: los modelos creados con él son propios de ROD.
- No se usan modelos, texturas, animaciones ni logos de terceros (ni de Epic Games / Fortnite).

## 9. Reversión

- Web: volver al commit anterior en GitHub (`git revert`).
- Base: no hubo migraciones para el avatar. La propuesta de precios guarda una copia (`rod_items_precios_backup`) y trae el SQL para volver atrás.

---
**26/12/2026:** el personaje pasó a estilo bloques, dibujado por código en `rod3d.js` (sin modelo GLB). Mantiene los mismos estilos, colores y datos guardados. Lo de arriba queda como historial.
