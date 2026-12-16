export type FaqItem = {
  q: string;
  a: string;
};

export const FAQ_ITEMS: FaqItem[] = [
  {
    q: "¿Para quién es Konti?",
    a: "Para personas naturales en Perú: si trabajas en planilla, por tu cuenta o haces ambas cosas, Konti te ayuda a entender tus gastos a partir de tus comprobantes. No es un sistema contable para empresas.",
  },
  {
    q: "¿Konti calcula mis impuestos?",
    a: "No. Konti prepara tu mes para que lo revises con tu contador.",
  },
  {
    q: "¿Qué recibe mi contador?",
    a: "Un ZIP con los originales y un CSV de los comprobantes confirmados.",
  },
  {
    q: "¿Y si mi comprobante no tiene QR?",
    a: "Konti también puede leer el texto de la foto. Apunta la cámara a una boleta, factura o recibo legible: no necesitas que tenga un QR.",
  },
  {
    q: "¿Cuánto cuesta?",
    a: "La versión base será gratuita. Podrás empezar a organizar tus comprobantes sin pagar.",
  },
  {
    q: "¿Cuándo podré descargarla?",
    a: "Konti está en la fase final de publicación para Android. Activaremos la descarga cuando esté disponible en Google Play.",
  },
];
