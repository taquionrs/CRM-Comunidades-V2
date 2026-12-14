# Tutorial: conectarlo y hacer tu primera consulta

Al terminar, Claude Desktop va a poder contestarte con datos reales de las tres herramientas.

1. **Armá el programa** (una sola vez, en la carpeta `mcp-taquion`):
   ```powershell
   npm install
   npm run build
   ```
2. **Cargá las claves**: copiá `.env.ejemplo` a `C:\Users\<tu usuario>\.taquion-mcp\.env` (carpeta nueva, fuera de cualquier repo) y completá los tres valores. No los pegues en el chat.
3. **Conectalo a Claude Desktop**: en *Configuración → Desarrollador → Editar configuración* sumá:
   ```json
   {
     "mcpServers": {
       "taquion": {
         "command": "C:\\Program Files\\nodejs\\node.exe",
         "args": ["C:\\ruta\\a\\crm-comunidades-v2\\mcp-taquion\\dist\\src\\index.js"]
       }
     }
   }
   ```
   Reiniciá Claude Desktop.
4. **Primera consulta**: escribile a Claude *"usá taquion_estado"*. Tiene que mostrar las tres claves en `true` y Supabase y Windsor con `ok: true`. Si algo dice `false`, ahí está lo que falta.
