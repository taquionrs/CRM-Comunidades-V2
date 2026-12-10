// Cliente de Supabase del CRM: el único lugar donde se crea. Lee la configuración que genera scripts/generate-config.js.
// null si falta la configuración (el panel muestra entonces el aviso de configuración). Módulo nativo (PR 4).
import { createClient } from '../../vendor/supabase-js.mjs';

export const cfg = (typeof window !== 'undefined' && window.CRM_COMUNIDADES_V2_CONFIG) || {};
export const supabase = (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY)
  ? createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { db: { schema: 'crm_comunidades_v2' } })
  : null;
