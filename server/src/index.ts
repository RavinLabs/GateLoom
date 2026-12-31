import './env.js';
import { app } from './app.js';
import { resolveProviderConfig, resolveServerConfig } from './config.js';
import { startAutoCatalogSync } from './llm/modelMetadataCatalog.js';
const { port } = resolveServerConfig();
const server = app.listen(port, '0.0.0.0', () => {
  startAutoCatalogSync();
  console.log(`GateLoom server listening on http://localhost:${port} (llmMode=${resolveProviderConfig().mode})`);
});

function shutdown(signal: string) {
  console.log(`GateLoom received ${signal}, draining active connections...`);
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
