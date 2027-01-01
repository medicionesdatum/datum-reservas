export const site = {
  name: "DATUM Mediciones",
  legalName: "DOGROUP STUDIO SL",
  taxId: "B26992560",
  url: "https://medicionesdatum.es",
  description:
    "DATUM documenta la realidad exacta de inmuebles mediante escaneado láser 3D, nubes de puntos, planos 2D y modelos 3D precisos para proyectar, reformar, construir o analizar con una base técnica fiable.",
  /** Frase de posicionamiento única: pie, /servicios, metadatos y textos para asistentes. */
  positioning:
    "DATUM Mediciones: medición, estado actual y levantamiento 2D y 3D de inmuebles en Madrid con escaneo láser 3D. Nube de puntos, planos 2D y modelo 3D en Revit para arquitectos, interioristas e inmobiliarias.",
  email: "info@medicionesdatum.es",
  phones: ["+34 613 676 524", "+34 915 271 501"],
  address: {
    streetAddress: "Calle de Tarragona 20",
    addressLocality: "Madrid",
    postalCode: "28045",
    addressRegion: "Madrid",
    addressCountry: "ES"
  },
  sameAs: [
    "https://www.linkedin.com/company/medicionesdatum/",
    "https://www.instagram.com/datum.mediciones",
    "https://www.tiktok.com/@datum.mediciones",
    "https://www.youtube.com/@datum.mediciones",
    "https://maps.app.goo.gl/TPdNU1ojywR3xpkq5"
  ],
  hours: [
    "Lunes a jueves: 08:30-17:00",
    "Viernes: 08:30-14:30"
  ]
} as const;

// lastModified: fecha real del último cambio de contenido de cada página (se usa en sitemap.xml).
// Actualízala cuando cambie el contenido de la página; /blog usa además la fecha del último artículo.
export const publicPages = [
  {
    path: "/",
    lastModified: "2027-01-01",
    title: "Reservas DATUM",
    description: "Cotización y reserva online de mediciones láser 3D."
  },
  {
    path: "/servicios",
    lastModified: "2027-01-01",
    title: "Información y servicios",
    description:
      "Servicios, proceso, especificaciones técnicas y preguntas frecuentes de DATUM Mediciones."
  },
  {
    path: "/escaneado-laser-madrid",
    lastModified: "2026-11-25",
    title: "Escaneado láser 3D en Madrid",
    description:
      "Escaneado láser 3D y levantamientos de planos en Madrid: qué recibes, plazos, para quién es y cómo reservar."
  },
  {
    path: "/planos-ite-licencia-madrid",
    lastModified: "2026-12-15",
    title: "Planos para ITE y licencia en Madrid",
    description:
      "Planos del estado actual de edificios, viviendas y locales en Madrid para tu técnico: qué recibes, plazos, alcance y cómo reservar."
  },
  {
    path: "/levantamiento-planos-vivienda-reforma-madrid",
    lastModified: "2026-12-15",
    title: "Planos de tu vivienda para reformar en Madrid",
    description:
      "Levantamiento de planos de tu piso o casa en Madrid para reformar: qué recibes, plazos, cómo elegir y cómo reservar."
  },
  {
    path: "/planos-local-comercial-madrid",
    lastModified: "2026-12-16",
    title: "Planos de tu local comercial en Madrid",
    description:
      "Planos del estado actual de tu local comercial en Madrid: qué recibes, plazos, cómo es la visita y cómo reservar."
  },
  {
    path: "/como-trabajamos",
    lastModified: "2026-11-25",
    title: "Cómo trabajamos",
    description:
      "Cómo trabaja DATUM Mediciones: reserva online, escaneado, procesado y entrega de la documentación."
  },
  {
    path: "/sobre-datum",
    lastModified: "2026-11-24",
    title: "Sobre DATUM",
    description: "Qué es DATUM y cómo trabaja DATUM Mediciones."
  },
  {
    path: "/blog",
    lastModified: "2026-10-27",
    title: "Blog",
    description:
      "Guías e innovación sobre escaneado láser 3D, nubes de puntos, planos 2D y modelos Revit."
  },
  {
    path: "/contacto",
    lastModified: "2026-11-24",
    title: "Contacto",
    description: "Datos de contacto y atención de DATUM Mediciones."
  },
  {
    path: "/privacidad",
    lastModified: "2026-11-18",
    title: "Privacidad",
    description: "Información básica sobre el tratamiento de datos personales."
  },
  {
    path: "/terminos",
    lastModified: "2026-11-18",
    title: "Términos y condiciones",
    description: "Condiciones de uso de la plataforma de reservas."
  },
  {
    path: "/politica-cancelacion",
    lastModified: "2026-10-22",
    title: "Política de cancelación",
    description: "Cambios de fecha, cancelaciones y coordinación de visitas."
  }
] as const;

export const servicesForAgents = [
  {
    name: "Planos Básicos",
    summary:
      "Plano de planta acotado, sin detalle, con superficie útil por estancia, total útil y construida, cotas generales y altura por estancia. Entrega en PDF y AutoCAD (DWG). Para inmuebles en Madrid ciudad de hasta 500 m².",
    delivery: "al día siguiente de la visita"
  },
  {
    name: "Nube de Puntos 3D",
    summary:
      "Nube de puntos sin procesar en formato E57 universal y RCP Recap, compatible con Revit y AutoCAD. Ideal para estudios que modelan internamente.",
    delivery: "1-2 días hábiles"
  },
  {
    name: "Planos 2D solo planta",
    summary:
      "Nube de puntos E57 y RCP y planta acotada con superficies por estancia. Entrega en DXF/DWG editable y PDF. No incluye sección ni alzado.",
    delivery: "2-3 días hábiles"
  },
  {
    name: "Solo fachadas",
    summary:
      "Nube de puntos E57 y RCP y alzado acotado de la fachada, con precio por superficie equivalente. Entrega en DXF/DWG editable y PDF. No incluye plantas ni secciones.",
    delivery: "2-3 días hábiles"
  },
  {
    name: "Planos 2D completos",
    summary:
      "Nube de puntos E57 y RCP, plantas acotadas con superficies por estancia, secciones y alzados. Entrega en DXF/DWG editable y PDF.",
    delivery: "2-3 días hábiles"
  },
  {
    name: "Modelo 3D Revit",
    summary:
      "Nube de puntos E57 y RCP, modelo 3D en Revit con elementos medidos, áreas y volúmenes. Entrega en RVT/IFC, DXF/DWG y PDF.",
    delivery: "3-5 días hábiles"
  }
] as const;

export const serviceDetails = [
  {
    id: "point-cloud",
    name: "Nube de Puntos 3D",
    summary:
      "Procesamos la captura realizada con Leica BLK2GO para obtener una nube de puntos precisa y trazable. Es la opción adecuada cuando tu equipo modela internamente y necesita una base fiable del estado real.",
    formats: "E57 · RCP",
    delivery: "1-2 días hábiles",
    scope:
      "Incluye el registro y procesado de la captura. No incluye planos 2D ni modelo 3D."
  },
  {
    id: "plans-floor",
    name: "Planos 2D solo planta",
    summary:
      "Delineamos la planta acotada con superficies por estancia, en DXF/DWG editable y PDF, junto con la nube de puntos. Es la opción adecuada cuando solo necesitas la planta del estado actual.",
    formats: "E57 · RCP · DXF/DWG · PDF",
    delivery: "2-3 días hábiles",
    scope:
      "Incluye la nube de puntos y una planta acotada con superficies por estancia. No incluye sección ni alzado. Se pueden añadir plantas adicionales durante la reserva."
  },
  {
    id: "facades",
    name: "Solo fachadas",
    summary:
      "Levantamos el alzado acotado de la fachada en DXF/DWG editable y PDF, junto con la nube de puntos E57/RCP. Es la opción adecuada para rehabilitación de fachadas, SATE y proyectos de envolvente.",
    formats: "E57 · RCP · DXF/DWG · PDF",
    delivery: "2-3 días hábiles",
    scope:
      "El precio se calcula por superficie equivalente: se suma la superficie de cada módulo de fachada distinto (planta baja, primera, segunda…). Las plantas que repiten exactamente el mismo despiece que otra ya contada no suman. No incluye plantas ni secciones."
  },
  {
    id: "plans-2d",
    name: "Planos 2D completos",
    summary:
      "Delineamos plantas acotadas con superficies por estancia, secciones y alzados de fachada. Está pensado para proyectos, licencias y reformas que necesitan documentación fiable del estado actual.",
    formats: "E57 · RCP · DXF/DWG · PDF",
    delivery: "2-3 días hábiles",
    scope:
      "Incluye la nube de puntos, una planta, una sección y un alzado de fachada. Se pueden añadir representaciones adicionales durante la reserva."
  },
  {
    id: "revit-3d",
    name: "Modelo 3D Revit",
    summary:
      "Levantamiento 3D del inmueble: creamos un modelo 3D en Revit con elementos medidos, áreas y volúmenes, listo para trabajar sobre una base digital del inmueble existente.",
    formats: "E57 · RCP · RVT/IFC · DXF/DWG · PDF",
    delivery: "3-5 días hábiles",
    scope:
      "Incluye los elementos constructivos visibles para el escáner. No incluye instalaciones empotradas ni elementos ocultos."
  }
] as const;

export const faqItems = [
  {
    question: "¿Qué incluye una medición con DATUM?",
    answer:
      "Escaneamos el inmueble completo con tecnología láser 3D Leica BLK2GO y entregamos la nube de puntos en formatos E57 y RCP. Según el servicio elegido, también incluimos planos 2D en DXF/DWG y PDF o un modelo 3D en Revit."
  },
  {
    question: "¿Cuánto tarda una medición?",
    answer:
      "La visita de escaneado suele completarse en poco tiempo y está planteada para interferir lo mínimo posible en la actividad del espacio. La nube de puntos se entrega en 1-2 días hábiles, los planos 2D en 2-3 días hábiles y el modelo 3D completo en 3-5 días hábiles."
  },
  {
    question: "¿Necesito estar presente durante el escaneado?",
    answer:
      "No es imprescindible, pero necesitamos que una persona pueda facilitar el acceso al inmueble y resolver dudas puntuales durante la visita."
  },
  {
    question: "¿En qué formatos se entrega la documentación?",
    answer:
      "Entregamos la nube de puntos en E57 y RCP, compatibles con Revit y AutoCAD; los planos en DXF/DWG editable y PDF; y los modelos 3D en RVT/IFC, además de DXF/DWG y PDF, según el servicio contratado."
  },
  {
    question: "¿DATUM trabaja fuera de Madrid ciudad?",
    answer:
      "Sí. Los inmuebles fuera de Madrid ciudad se valoran mediante un presupuesto personalizado: pídelo en el formulario de reserva eligiendo tu zona, sin pago. Si lo prefieres, también puedes escribirnos a info@medicionesdatum.es con la dirección, la superficie aproximada y el servicio que necesitas."
  },
  {
    question: "¿Qué precisión tiene el escaneado?",
    answer:
      "El Leica BLK2GO ofrece en interiores una precisión aproximada de ±10 mm, adecuada para documentar el estado actual de inmuebles, preparar proyectos, tramitar licencias y planificar reformas."
  }
] as const;

export function absoluteUrl(path = "/") {
  return `${site.url}${path}`;
}
