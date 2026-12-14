import type { Tool } from "../tool.js";
import { estado } from "./estado.js";
import { respuestasFormularios, tests, linksUtm, estadoPaginas } from "./brujula.js";
import { consumoPauta } from "./pulso.js";
import { crmClientes, crmRespuestasFormularios, crmResumen, crmFrescuraMiembros } from "./crm.js";

export const TOOLS: Tool[] = [estado, respuestasFormularios, tests, linksUtm, estadoPaginas, crmClientes, crmRespuestasFormularios, crmResumen, crmFrescuraMiembros, consumoPauta];
