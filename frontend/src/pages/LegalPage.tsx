import { Link, useParams } from "react-router-dom";
import { Card } from "@/components/ui/primitives";
import { EmptyState } from "@/components/common";
import { useDocumentTitle } from "@/hooks";

interface Doc {
  title: string;
  updated: string;
  sections: { h: string; p: string[] }[];
}

const NOTICE =
  "Mientras se constituye y define jurídicamente la entidad que recibirá y administrará los fondos, Croquetas Club opera en modo de prueba: los pagos son simulados y no se cobra dinero real.";

const DOCS: Record<string, Doc> = {
  privacidad: {
    title: "Aviso de privacidad",
    updated: "2 de diciembre de 2026",
    sections: [
      { h: "Responsable", p: ["Croquetas Club (en proceso de constitución) es responsable del tratamiento de tus datos personales conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP) y su Reglamento. Los datos del responsable definitivo se publicarán antes de activar pagos reales."] },
      { h: "Datos que recabamos", p: ["Cuenta: correo, nombre para mostrar, contraseña (almacenada cifrada con hash). Perfil opcional: foto, ciudad y biografía.", "Alimentadores: nombre completo, teléfono, ciudad y zona general donde alimentan, para su verificación.", "Pagos: monto, destino y estado. Los datos de tarjeta los procesa directamente la pasarela de pago; Croquetas Club no los recibe ni almacena.", "Datos técnicos: dirección IP y registros de seguridad para prevenir fraude."] },
      { h: "Finalidades", p: ["Primarias: crear y administrar tu cuenta, procesar aportaciones, mostrar transparencia financiera, verificar alimentadores, prevenir fraude y cumplir obligaciones legales.", "Secundarias (puedes oponerte desde Configuración): mostrar tu nombre como padrino o madrina y enviarte notificaciones."] },
      { h: "Transferencias", p: ["Solo compartimos datos con proveedores necesarios para operar (pasarela de pago, almacenamiento en la nube, correo) y con autoridades cuando la ley lo exija. No vendemos tus datos."] },
      { h: "Derechos ARCO", p: ["Puedes acceder, rectificar, cancelar u oponerte al tratamiento de tus datos, así como revocar tu consentimiento, escribiendo al correo de privacidad que se publicará junto con los datos del responsable. Responderemos en los plazos que marca la ley."] },
      { h: "Ubicación de los animales", p: ["Nunca publicamos ni almacenamos la ubicación exacta de los animales: solo una zona aproximada de alrededor de un kilómetro."] },
    ],
  },
  terminos: {
    title: "Términos y condiciones",
    updated: "2 de diciembre de 2026",
    sections: [
      { h: "Qué es Croquetas Club", p: ["Una plataforma digital para financiar exclusivamente la alimentación de perros y gatos en situación de calle. No es refugio, casa de ayuda, asociación de rescate, centro de adopción ni clínica veterinaria.", NOTICE] },
      { h: "Alcance de las aportaciones", p: ["Las aportaciones se destinan únicamente a alimento (croquetas, alimento húmedo, comida casera y agua). No se permiten campañas para tratamientos médicos, cirugías, rescates, adopciones ni alojamiento. El contenido que las promueva será ocultado."] },
      { h: "Cuentas", p: ["Debes proporcionar información veraz y mantener tu contraseña segura. Podemos suspender cuentas que incurran en fraude, abuso o uso indebido."] },
      { h: "Alimentadores", p: ["Las personas alimentadoras deben ser verificadas por Croquetas Club, documentar las comidas con evidencia y comprobar los gastos con ticket o factura. Los fondos se entregan por decisión de administración y quedan registrados en el libro público."] },
      { h: "Contenido", p: ["Quien publica conserva sus derechos y concede a Croquetas Club una licencia para mostrar el contenido en la plataforma. Está prohibido publicar maltrato, datos personales de terceros o la ubicación exacta de los animales."] },
      { h: "Responsabilidad", p: ["Croquetas Club no es propietario ni responsable legal de los animales. Hacemos esfuerzos razonables de verificación, pero no garantizamos la información publicada por terceros."] },
      { h: "Legislación", p: ["Estos términos se rigen por las leyes de los Estados Unidos Mexicanos."] },
    ],
  },
  donaciones: {
    title: "Política de donaciones y reembolsos",
    updated: "2 de diciembre de 2026",
    sections: [
      { h: "Estado actual", p: [NOTICE] },
      { h: "Deducibilidad", p: ["Croquetas Club no es donataria autorizada por el SAT. Las aportaciones no son deducibles de impuestos y no se emiten recibos deducibles."] },
      { h: "Confirmación de pagos", p: ["Una aportación se considera recibida solo cuando la pasarela de pago la confirma directamente a nuestros servidores. Hasta entonces aparece como pendiente."] },
      { h: "Destino de los fondos", p: ["Las aportaciones a un animal se acreditan a su fondo de alimentación. Las aportaciones al fondo general se asignan a los animales que más lo necesiten. Cada movimiento queda registrado en un libro contable público que no puede editarse."] },
      { h: "Patrocinios recurrentes", p: ["Puedes cancelar un patrocinio semanal o mensual en cualquier momento desde tu panel; no se generarán más cobros."] },
      { h: "Reembolsos", p: ["Puedes solicitar el reembolso de una aportación dentro de los 30 días siguientes si fue un error o un cargo no reconocido. El reembolso se registra en el libro como un movimiento nuevo. No es posible reembolsar montos ya desembolsados y comprobados en alimento."] },
      { h: "Prevención de fraude", p: ["Podemos retener o cancelar aportaciones con señales de fraude y reportarlas a la pasarela y, en su caso, a las autoridades."] },
    ],
  },
};

export default function LegalPage() {
  const { doc = "" } = useParams();
  const d = DOCS[doc];
  useDocumentTitle(d?.title ?? "Legal");
  if (!d) return <div className="mx-auto max-w-3xl px-4 py-12"><EmptyState title="Documento no encontrado" /></div>;
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <nav className="mb-6 flex flex-wrap gap-2 text-sm font-bold" aria-label="Documentos legales">
        {Object.entries(DOCS).map(([k, v]) => (
          <Link key={k} to={`/legal/${k}`} className={`rounded-full px-3 py-1.5 ${k === doc ? "bg-primary/25" : "text-muted hover:text-ink"}`}>{v.title}</Link>
        ))}
      </nav>
      <Card className="space-y-6 p-6 sm:p-10">
        <header>
          <h1 className="text-3xl font-semibold">{d.title}</h1>
          <p className="mt-1 text-sm text-muted">Última actualización: {d.updated} · Versión preliminar sujeta a revisión legal.</p>
        </header>
        {d.sections.map((s) => (
          <section key={s.h} className="space-y-2">
            <h2 className="text-xl font-semibold">{s.h}</h2>
            {s.p.map((p, i) => <p key={i} className="leading-relaxed text-ink/85">{p}</p>)}
          </section>
        ))}
      </Card>
    </div>
  );
}
