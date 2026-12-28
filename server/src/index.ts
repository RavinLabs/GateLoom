import { app } from './app.js';
import { getLlmMode } from './llm.js';

const port = Number(process.env.PORT ?? 8787);
app.listen(port, '0.0.0.0', () => {
  console.log(`GateLoom server listening on http://localhost:${port} (llmMode=${getLlmMode()})`);
});
