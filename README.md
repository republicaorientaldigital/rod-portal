# R.O.D. · Portal Oficial Ficticio (GitHub Pages)

Web **estática, gratuita y sin dominio propio**, inspirada en el portal adjunto. Se publica con GitHub Pages en:

```
https://<tu-usuario>.github.io/rod-portal/
```

> **Aviso:** La República Oriental Digital es un proyecto ficticio de entretenimiento y simulación política. No es un Estado ni una institución pública. No solicita datos personales reales. El padrón ficticio (apodo, departamento y afiliación) es público y se guarda en Supabase.

## Funciones

- **6 secciones SPA:** Inicio, Ciudadanía y Cédula, Gobierno y Deptos., Parlamento y Elecciones, Economía (POD) y Constitución.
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
