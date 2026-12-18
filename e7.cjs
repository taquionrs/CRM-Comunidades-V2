module.exports = [
{ file: "docs/index.md", from: `- [Configurar Activación (Email)](how-to/configurar-activacion-email.md)
`, to: `- [Configurar Activación (Email)](how-to/configurar-activacion-email.md)
- [Configurar pulso-lectura (Vista general de Pulso)](how-to/configurar-pulso-lectura.md)
` },
{ file: "docs/index.md", from: `- [Contrato JSON de panel-data](reference/contrato-json-panel-data.md)
`, to: `- [Contrato JSON de panel-data](reference/contrato-json-panel-data.md)
- [Contrato JSON de pulso-lectura](reference/contrato-json-pulso-lectura.md)
` },
{ file: "docs/reference/variables-de-entorno.md", from: `| \`MANYCHAT_API_KEY\` | \`nominacion-sync\` | 501 explícito |
`, to: `| \`MANYCHAT_API_KEY\` | \`nominacion-sync\` | 501 explícito |
| \`PULSO_LECTURA_TOKEN\` | \`pulso-lectura\` | La función queda cerrada (503). Es el token de solo lectura que usa Pulso (en Pulso se llama \`CRM_PULSO_TOKEN\`); **credencial**, ver [configurar pulso-lectura](../how-to/configurar-pulso-lectura.md) |
` },
{ file: "docs/explanation/arquitectura.md", from: `| \`panel-data\` | Arma el JSON consolidado (Sección 4.C) | Ninguna — siempre responde, con ceros si no hay datos |
`, to: `| \`panel-data\` | Arma el JSON consolidado (Sección 4.C) | Ninguna — siempre responde, con ceros si no hay datos |
| \`pulso-lectura\` | Lectura de solo lectura para la Vista general de Pulso (semáforo, video, embudo, eventos) | \`PULSO_LECTURA_TOKEN\` — 503 (cerrada) |
` },
];
