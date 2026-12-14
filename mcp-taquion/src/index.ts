#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { loadConfig } from "./config.js";
import { formatear } from "./tool.js";
import { TOOLS } from "./tools/index.js";

const ctx = { config: loadConfig(), fetch: globalThis.fetch };
const server = new McpServer({ name: "taquion", version: "0.1.0" });

for (const t of TOOLS) {
  const shape = t.personal ? { ...t.shape, completo: z.boolean().optional().describe("true = mostrar correos y teléfonos completos (por defecto salen enmascarados)") } : t.shape;
  server.registerTool(t.name, { description: t.description, inputSchema: shape, annotations: { readOnlyHint: true, destructiveHint: false } }, async (args: any) => {
    try {
      const datos = await t.run(args, ctx);
      return { content: [{ type: "text" as const, text: formatear(datos, !!t.personal, !!args.completo) }] };
    } catch (e) {
      return { isError: true, content: [{ type: "text" as const, text: `No se pudo: ${e instanceof Error ? e.message : String(e)}` }] };
    }
  });
}

await server.connect(new StdioServerTransport());
