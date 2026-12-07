# POS Multiverso · Cybertech

Punto de venta web, 100% gratuito, accesible desde cualquier lugar, para **dos negocios**
que comparten local:

- **Multiverso — Boneless and Food** (canales Sitio, Uber Eats, Didi Food, Rappi)
- **Cybertech — Tecnología e Impresión 3D** (venta en mostrador)

Un botón arriba de la barra lateral cambia entre negocios. Cada uno tiene **sus propios**
artículos, pedidos (con su propio folio), insumos, gastos, categorías, reportes y
configuración. Los usuarios son los mismos para los dos.

**Stack:**
- **Frontend:** React + Vite + Tailwind (hospedado gratis en Netlify)
- **Base de datos + usuarios:** Firebase (Firestore + Authentication, plan gratis Spark).
  A diferencia de Supabase, **no se pausa ni se borra por inactividad**.

**Módulos:** Dashboard (con alertas de stock bajo y servicios pendientes) · Pedidos con
ticket imprimible y folio, buscador, descuentos ($ o %), método de pago y cálculo de
cambio · **Órdenes de servicio** (solo Cybertech) · **Corte de caja** diario · Reportes con
exportación CSV · **Resumen general** de ambos negocios · Artículos con foto, costo,
precio por canal y control de inventario opcional · Insumos · Gastos/Egresos (cada gasto
se carga a un negocio o se divide 50/50, útil para renta, luz, agua, internet) ·
Usuarios con roles · Configuración con respaldo descargable.

Cada negocio tiene su propio tema: Multiverso estilo **retro arcade** y Cybertech estilo
**cyberpunk**. El POS se puede **instalar como app** (PWA) en el celular o la computadora.

---

## 1. Crear el proyecto en Firebase (gratis)

1. Entra a <https://console.firebase.google.com> → **Crear proyecto** (ej. `pos-multiverso`).
   Puedes desactivar Google Analytics. Se queda en el plan **Spark (gratis)**.
2. **Authentication → Comenzar → Sign-in method → Correo electrónico/contraseña → Habilitar.**
3. **Firestore Database → Crear base de datos** → modo **producción** → ubicación
   `nam5 (us-central)` o la más cercana.
4. **Firestore Database → Reglas:** borra lo que haya, pega TODO el contenido de
   [`firestore.rules`](firestore.rules) y da **Publicar**.
5. **Configuración del proyecto (engrane) → General → Tus apps → icono `</>` (Web)** →
   registra la app (sin Hosting). Te muestra un `firebaseConfig`; copia `apiKey`,
   `authDomain`, `projectId` y `appId`.

## 2. Probar en tu computadora

```powershell
copy .env.example .env
# Edita .env y pega los 4 valores de Firebase (VITE_FIREBASE_...)
npm install
npm run dev
```

Abre <http://localhost:5173>.

**Tu primera cuenta:** en Firebase → **Authentication → Users → Agregar usuario**, pon tu
correo y una contraseña. Entra al POS con ella: **el primer usuario que entra queda
como administrador** automáticamente. A partir de ahí das de alta a los demás desde la
sección **Usuarios** del POS.

## 3. Traer los datos de la versión anterior (Supabase)

1. Si tu proyecto de Supabase está pausado, entra a <https://supabase.com/dashboard> y
   dale **Restore project** (espera a que diga "Active").
2. Deja en tu `.env` las variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` que ya
   tenías (o pégalas en el formulario).
3. En el POS entra como administrador → **Configuración → "Importar datos antiguos"**
   (ruta `/migrar`), pon tu correo y contraseña **de la versión anterior** y da
   **Importar datos**.

Se copian artículos (con fotos), pedidos con sus folios, insumos, gastos, categorías y
configuración al negocio **Multiverso**. Puedes correrlo más de una vez: no duplica.
Revisa que todo cuadre (Reportes de un mes conocido) antes de olvidarte de Supabase.

## 4. Publicar en Netlify

En **Site configuration → Environment variables** cambia las variables:

- Agrega `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
  `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
- Deja `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` solo mientras migras; después se
  pueden borrar.

Luego **Deploys → Trigger deploy** (o haz push a GitHub si está conectado).

Por último, en Firebase → **Authentication → Settings → Dominios autorizados** agrega el
dominio de Netlify (ej. `multiverso-pos.netlify.app`).

## 5. Uso diario

- **Cambiar de negocio:** botón Multiverso / Cybertech arriba de la barra lateral (en
  celular, en la barra superior). El POS recuerda el último que usaste.
- **Pedidos:** eliges canal (solo Multiverso), tocas los artículos y registras. Con
  **"+ Concepto libre"** agregas algo con precio y costo a mano (reparación, impresión 3D
  personalizada, etc.). Puedes aplicar descuento en $ o %, elegir efectivo / tarjeta /
  transferencia y, en efectivo, escribir con cuánto paga el cliente para ver el cambio.
  Borrar o editar un pedido regresa o ajusta el inventario.
- **Artículos:** foto opcional (se comprime y se guarda junto con el artículo), costo y
  precio por canal. Activa **"Controlar inventario"** para llevar existencias: cada venta
  descuenta piezas y el Dashboard avisa cuando algo baja del mínimo.
- **Órdenes de servicio (Cybertech):** registra el equipo que recibes (cliente, teléfono,
  falla, presupuesto, fecha promesa), cobra anticipos y el saldo al entregar. Cada cobro
  entra como pedido, así que cuenta en ventas, corte y reportes. Imprime el comprobante y
  avisa al cliente por WhatsApp con un botón.
- **Corte de caja:** al cerrar el día pon el fondo inicial, las salidas y el efectivo
  contado; el POS calcula el esperado y te dice si sobra o falta. Se guarda uno por día y
  se puede imprimir.
- **Resumen general:** ventas, costos, gastos y utilidad del mes de los dos negocios lado
  a lado, más una gráfica de los últimos 6 meses.
- **Instalar como app:** en Chrome (celular o PC) menú ⋮ → *Instalar app* / *Agregar a
  pantalla de inicio*.
- **Gastos:** en "Cargar a" eliges Multiverso, Cybertech o **Dividir 50/50** (crea medio
  gasto en cada negocio). Cada negocio solo ve y descuenta sus propios gastos.
- **Usuarios:** "Agregar usuario" crea la cuenta con una contraseña inicial y el rol.
  *Administrador* captura; *Solo lectura* consulta; *Sin acceso* no ve nada.
  Si alguien se registra por fuera, aparece como "Sin acceso" hasta que lo apruebes.
- **Configuración:** datos del ticket, comisión de plataformas (Multiverso) y categorías,
  por negocio. **"Descargar respaldo"** baja un archivo JSON con todo (ambos negocios y
  usuarios); conviene hacerlo cada mes.

## Límites del plan gratis de Firebase (Spark)

- Firestore: 1 GB guardado, 50,000 lecturas y 20,000 escrituras **por día**. El Dashboard
  usa sumas en el servidor (cuestan ~1 lectura cada una), así que un POS pequeño queda muy
  por debajo del límite. Si un día se pasa, deja de responder hasta el día siguiente;
  no se borra nada.
- Los proyectos Spark **no se pausan por inactividad**.
- Netlify Free: 100 GB de tráfico/mes.
