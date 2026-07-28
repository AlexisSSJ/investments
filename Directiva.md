# Directiva Técnica: Proyecto Espresso ☕✨

## 1. Configuración del Agente y Flujo de Trabajo
**Meta-instrucción:** El agente debe operar bajo el protocolo de la skill **Superpowers**: *Clarificar → Especificar → Planificar → Ejecutar → Revisar*.

### 📜 Política de Commits (Obligatorio)
Siguiendo la filosofía "Git-first", el agente debe tratar cada cambio funcional como una unidad atómica de trabajo:
*   **Commit por tarea:** El agente **debe realizar un commit de los cambios** inmediatamente después de completar cada paso del plan de implementación.
*   **Mensajes descriptivos:** Los mensajes de commit deben seguir el estándar de *Conventional Commits* (ej: `feat(ui): implement bento grid layout for dashboard`).
*   **Verificación previa:** Antes de cada commit, el agente debe ejecutar la secuencia de "Quality Gates": `Typecheck → Lint → Test`. No se permite commitear código que rompa el build.

## 2. Stack Tecnológico y Despliegue
*   **Frontend:** Next.js 14+ (App Router) y Tailwind CSS.
*   **Backend/DB:** Supabase (PostgreSQL) con **Realtime enabled** para sincronización instantánea entre parejas.
*   **Infraestructura:** Despliegue automático en **Railway** conectado a la rama `main` de GitHub.

## 3. Arquitectura de Datos: Modelo Híbrido Espresso
El agente debe implementar un esquema que equilibre la **transparencia compartida** con la **autonomía individual**:

```sql
-- Estructura simplificada para el agente
CREATE TABLE spaces (
  id uuid PRIMARY KEY,
  name text, -- Ej: "Nuestro Hogar"
  is_shared boolean DEFAULT false
);

CREATE TABLE accounts (
  id uuid PRIMARY KEY,
  space_id uuid REFERENCES spaces(id),
  name text, -- Ej: "Tarjeta Coffee"
  balance decimal
);

CREATE TABLE transactions (
  id uuid PRIMARY KEY,
  account_id uuid REFERENCES accounts(id),
  amount decimal,
  category text,
  is_private boolean DEFAULT false, -- Privacidad individual en espacios compartidos
  created_at timestamp
);
```

## 4. Sistema de Diseño: Tech-Cozy
El agente debe evitar el "AI slop" (interfaces genéricas) usando la skill `frontend-design`:
*   **Paleta:** Fondo Cream (`#F5F5F0`), elementos de acción Coffee (`#2C1B18`), y acentos de éxito en verde salvia suave (`#9DBE94`) [Basado en refs visuales 22, 549].
*   **Layout:** **Bento Grid** con bordes extremadamente redondeados (`rounded-3xl`) para una respuesta móvil extrema.
*   **Tipografía:** Prohibido usar Inter o Roboto. El agente debe proponer una combinación de fuentes con carácter editorial.

## 5. Funcionalidades de Alta Prioridad
1.  **Registro "Espresso" (Ultra-Simple):** Un botón de acción rápida que abra un *drawer* minimalista. El teclado numérico debe ser el foco inicial para registrar gastos en <5 segundos.
2.  **Sincronización de Parejas:** Implementar suscripciones de Supabase para que, si un usuario marca una meta (ej: "Ahorro para café premium"), el progreso se actualice en tiempo real en el dispositivo de su pareja.
3.  **Carrusel de Cuentas:** Vista horizontal de tarjetas bancarias que permita ver balances individuales y colectivos con un deslizamiento.

## 6. Mantenimiento y Calidad del Código
*   **Karpathy Guidelines:** El agente debe "pensar antes de codificar", priorizar la simplicidad y realizar cambios quirúrgicos.
*   **Compresión de Contexto:** Al alcanzar el 50% de uso del contexto, el agente debe ejecutar `/compact` o generar un documento de **Handoff** para mantener la eficiencia.
*   **Simplificación:** Tras cada característica mayor, ejecutar la skill `code-simplifier` para limpiar la lógica sin cambiar el comportamiento.

 