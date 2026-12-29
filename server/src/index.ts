import './env.js';
import { app } from './app.js';
import { resolveProviderConfig, resolveServerConfig } from './config.js';
const { port } = resolveServerConfig();
app.listen(port, '0.0.0.0', () => {
  console.log(`GateLoom server listening on http://localhost:${port} (llmMode=${resolveProviderConfig().mode})`);
});
