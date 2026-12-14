import type { Tool } from "../tool.js";
import { estado } from "./estado.js";
import { respuestasFormularios, tests, linksUtm, estadoPaginas } from "./brujula.js";

export const TOOLS: Tool[] = [estado, respuestasFormularios, tests, linksUtm, estadoPaginas];
