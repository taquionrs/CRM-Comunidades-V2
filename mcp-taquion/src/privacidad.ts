// Por defecto los datos personales salen enmascarados. Se pide el dato completo solo con completo=true.
const EMAIL = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const TEL = /(\+?\d[\d\s().-]{7,}\d)/g;

export function enmascararTexto(s: string): string {
  return s
    .replace(EMAIL, (_m, a: string, d: string) => `${a}***@${d}`)
    .replace(TEL, (m) => { const dig = m.replace(/\D/g, ""); return dig.length >= 8 ? `***${dig.slice(-3)}` : m; });
}

export function enmascarar<T>(valor: T): T {
  if (typeof valor === "string") return enmascararTexto(valor) as T;
  if (Array.isArray(valor)) return valor.map(enmascarar) as T;
  if (valor && typeof valor === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor)) o[k] = enmascarar(v);
    return o as T;
  }
  return valor;
}
