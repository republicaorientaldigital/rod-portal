# R.O.D. · Portal Oficial Ficticio (GitHub Pages)

Web **estática, gratuita y sin dominio propio**, inspirada en el portal adjunto. Se publica con GitHub Pages en:

```
https://<tu-usuario>.github.io/rod-portal/
```

> **Aviso:** La República Oriental Digital es un proyecto ficticio de entretenimiento y simulación política. No es un Estado ni una institución pública. No solicita datos personales reales. El padrón ficticio (apodo, departamento y afiliación) es público y se guarda en Supabase.

## Funciones

- **Menú de 5 grupos con pestañas** (`NAV_GROUPS` en index.html): Inicio · Mi ciudadanía (cédula, pasaporte, personaje, mundo) · Gobierno (autoridades, comunicados, partidos, cabildo, constitución) · POD y premios (videos, billetera, tienda) · ROD GAME. Los enlaces `#sección` anteriores siguen funcionando.
- **Comunicados:** array `COMUNICADOS` de `oficial.js` (el más nuevo primero). **Pasaporte de juego:** `pasaporte.js`, sin base de datos.
- **Aviso legal permanente** arriba y abajo, con política de privacidad.
- **Registro ficticio** con apodo, los 19 departamentos y afiliación política simulada.
- **Número correlativo** `ROD-000001`, `ROD-000002`, … en orden de registro.
- **Contador** que aumenta con cada registro (meta simbólica de 100 para la primera elección).
- **Cédula digital** en pantalla y **descarga PNG** con número, apodo, departamento, afiliación y sello de documento ficticio.
- **Mini Departamento Digital con mapa geográfico de Uruguay:** los 19 departamentos son un SVG interactivo. Cada persona registrada aparece como un punto dorado en el departamento que eligió, y ese departamento se ilumina con su nivel de ocupación. Al tocar un departamento del mapa se selecciona automáticamente en el formulario.
- **Padrón de ciudadanos** buscable; al hacer clic en un ciudadano se muestra su cédula.
- Diseño responsive, menú móvil y avisos tipo toast.

## Publicar gratis (sin dominio)

1. Crea un repositorio **público** en GitHub, por ejemplo `rod-portal`.
2. Sube `index.html`, `map-data.js` y `README.md` a la rama `main`.
3. En **Settings → Pages**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main`
   - **Folder:** `/ (root)`
   - Guarda.
4. En 1–2 minutos estará en `https://<tu-usuario>.github.io/rod-portal/`.

Si el repositorio se llama `<tu-usuario>.github.io`, la URL será `https://<tu-usuario>.github.io/`.

## Probar en local

```bash
python -m http.server 8000
```

Abre `http://localhost:8000`.

## Crédito del mapa

La geometría de los 19 departamentos se adaptó de **“Uruguay departments.svg”** (NielsF, Wikimedia Commons), bajo licencia **CC BY-SA 3.0 / GFDL**. El archivo `map-data.js` contiene los trazados SVG; el resto del diseño y la lógica son propios del proyecto ROD.

## Padrón público compartido (Supabase)

Los registros se guardan en una base de datos gratuita de **Supabase**, así que el contador, el padrón, el mapa y los departamentos son **los mismos para todos los visitantes** y se actualizan en vivo.

- La tabla y sus reglas están en [`supabase-setup.sql`](supabase-setup.sql) (se ejecuta una vez en Supabase → SQL Editor).
- Los visitantes solo pueden **leer** el padrón y **registrarse**; no pueden editar ni borrar registros.
- La página usa solo la clave pública (`sb_publishable_…`). **Nunca** pongas la clave `sb_secret_…` en el código.
- El número `ROD-000001`, `ROD-000002`, … sigue el orden de registro.
- Para borrar registros (por ejemplo, apodos ofensivos), usa Supabase → Table Editor → `citizens`.
- Supabase pausa los proyectos gratuitos tras 7 días sin actividad; se reactivan desde el panel.

Las leyes del Parlamento siguen guardándose solo en el navegador de cada visitante (`localStorage`).

## Sistema POD: videos, billetera, movimientos y tienda

Implementa la propuesta «Videos, participación y economía virtual» y su anexo «Tienda de premios ROD».

**Secciones nuevas:** `#videos` (YouTube y TikTok, comentarios y desafíos), `#billetera` (saldo, movimientos, premios y ranking), `#tienda` (catálogo canjeable con POD) y `#admin` (panel administrativo, enlazado en el pie de página).

### Instalación (una sola vez)

1. Supabase → **SQL Editor** → pegar y ejecutar [`supabase-pod.sql`](supabase-pod.sql).
2. En el mismo editor, definir la clave del panel (mínimo 12 caracteres, no la publiques):
   ```sql
   update public.pod_config set admin_key_hash = public._pod_hash('TU-CLAVE-LARGA') where id = 1;
   ```
3. Entrar a `…/rod-portal/#admin` con esa clave y publicar los primeros videos y actividades.

Mientras el paso 1 no esté hecho, la web funciona igual que antes y las secciones nuevas muestran «En instalación».

### Cómo funciona

- **Identidad sin datos personales:** al registrarse, cada ciudadano recibe una *clave de billetera* (se guarda en su navegador y puede copiarla para usarla en otro dispositivo). Los ciudadanos registrados antes del sistema activan su billetera con su apodo. Si alguien pierde la clave o un apodo fue activado por otra persona, el panel genera una clave nueva conservando el saldo.
- **Saldo solo en el servidor:** las tablas `pod_*` están cerradas al público; todo cambio pasa por funciones `security definer` que registran cada movimiento (saldo = suma de movimientos). No se puede modificar el saldo desde el navegador.
- **Videos de YouTube y TikTok:** el botón «Ver en YouTube/TikTok» abre el video en la plataforma y el servidor registra la hora. Al volver, el ciudadano toca «Cobrar»: se acepta solo si pasó el 90 % de la duración cargada por el admin y, si la actividad tiene código, si escribe el código que aparece en el video. Una vez por video y con límite diario configurable.
- **Comentarios (5 POD) y desafíos (20 POD):** el ciudadano envía su usuario externo y el código publicado junto al video; la administración aprueba o rechaza.
- **Tienda:** catálogo inicial del anexo (insignia 100, marco 150, diploma 200, bandera 250, VIP 30 días 400, trofeo 500) y premios físicos de evento cargados como ocultos y sin stock. Cada canje descuenta en el servidor; cancelar un canje desde el panel reembolsa los POD.
- **Panel:** publicar/editar actividades, revisar participaciones, editar catálogo y stock, gestionar canjes, ajustar saldos, generar claves nuevas y cambiar saldo inicial y límite diario.

Los POD son puntos ficticios de juego: no se venden, no se retiran, no se cambian por dinero y no son inversión ni medio de pago.

## ROD 2.0: etapas, partidos, perfiles, vestimenta, personaje y modo admin

Implementa el «Plan actualizado ROD 2.0» (`rod2.js` + [`supabase-rod2.sql`](supabase-rod2.sql)).

### Instalación (una sola vez)

Supabase → **SQL Editor** → pegar y ejecutar [`supabase-rod2.sql`](supabase-rod2.sql) (después de los dos SQL anteriores). No borra ni modifica ciudadanos, billeteras ni movimientos; se puede volver a ejecutar. Hasta que se ejecute, las partes nuevas que dependen del servidor muestran «en instalación» y el resto de la web funciona igual.

### Qué incluye

- **Etapas de crecimiento** (Fundación → Meta histórica de 3.000.000) con progreso y estadísticas públicas en Inicio.
- **Partidos:** cerrados hasta 250 ciudadanos (con barra de progreso). Desde 250: solicitud con nombre, sigla, logo, color, ideología, programa y autoridades; 3 fundadores + 10 adherentes; revisión de la administración (aprobar, pedir corrección o rechazar con motivo); directorio y afiliación.
- **Perfil público** con marco redondeado o circular, nivel, logros, insignias, fecha de ingreso y saldo opcional. Nunca muestra claves ni datos privados.
- **Tienda de vestimenta** (Gaucha, Celeste, Tradicional, Urbana ROD, Carnaval, Montevideo, Tacuarembó, Turismo y marcos): previsualizar, comprar con POD en el servidor y guardar para siempre en el inventario.
- **Camiseta y marco Fundador** gratis y automáticos para los primeros 100 ciudadanos.
- **Personaje privado** (sección `#personaje`): piel, cabello, cara, barba, ropa, accesorios, fondos, poses y animaciones. Niveles por XP (1 POD ganado en actividades = 1 XP): nivel 5 prendas, 10 accesorios, 20 animaciones, 30 ropa especial, 50 legendarios. Solo lo ve su dueño (con su billetera); el panel admin no lo muestra.
- **Boletín oficial** en Inicio.
- **Modo administrador en la misma página:** botón «🔐 Admin» del menú → contraseña (la misma del panel POD). Con la sesión abierta aparece una barra de admin y herramientas en toda la web: editar/borrar ciudadanos desde el padrón, sumar/quitar POD, nueva clave de billetera, regalar prendas, publicar noticias, revisar partidos, y en el panel las pestañas Padrón, Partidos, Vestimenta, Noticias y Resumen. La sesión dura hasta salir o cerrar la pestaña.

### Avatar 3D (rod3d.js + avatar/rod-avatar.glb)

Humanoide 3D propio generado en Blender por código (`avatar/build/build_avatar.py`): esqueleto de 19 huesos, ropa que comparte el esqueleto (acompaña cada movimiento), animaciones originales (idle, caminar, saludar, bailar, saltar y poses) y un único GLB comprimido (~0,5 MB). El visor se carga solo al abrir *Mi personaje* o la *Tienda*; tiene calidad automática/alta/baja y modo sin 3D. Prototipo aislado: `avatar/prototipo.html`. Auditoría, arquitectura, pruebas y reversión: [`docs/AVATAR-3D.md`](docs/AVATAR-3D.md).
