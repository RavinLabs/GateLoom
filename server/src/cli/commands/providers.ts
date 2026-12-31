export interface CliProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
}

/** Official OpenAI-compatible provider catalog shared by GateLoom terminal TUI & CLI. */
export const CLI_PROVIDERS: CliProviderPreset[] = [
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1' },
  { id: 'gemini', label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' },
  { id: 'anthropic', label: 'Anthropic Claude', baseUrl: 'https://api.anthropic.com/v1' },
  { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' },
  { id: 'github-models', label: 'GitHub Models', baseUrl: 'https://models.github.ai/inference' },
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1' },
  { id: 'xai', label: 'xAI (Grok)', baseUrl: 'https://api.x.ai/v1' },
  { id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1' },
  { id: 'cerebras', label: 'Cerebras', baseUrl: 'https://api.cerebras.ai/v1' },
  { id: 'sambanova', label: 'SambaNova', baseUrl: 'https://api.sambanova.ai/v1' },
  { id: 'nvidia', label: 'NVIDIA NIM', baseUrl: 'https://integrate.api.nvidia.com/v1' },
  { id: 'mistral', label: 'Mistral AI', baseUrl: 'https://api.mistral.ai/v1' },
  { id: 'together', label: 'Together AI', baseUrl: 'https://api.together.xyz/v1' },
  { id: 'fireworks', label: 'Fireworks AI', baseUrl: 'https://api.fireworks.ai/inference/v1' },
  { id: 'cohere', label: 'Cohere', baseUrl: 'https://api.cohere.com/compatibility/v1' },
  { id: 'perplexity', label: 'Perplexity', baseUrl: 'https://api.perplexity.ai/v1' },
  { id: 'huggingface', label: 'Hugging Face', baseUrl: 'https://router.huggingface.co/v1' },
  { id: 'deepinfra', label: 'DeepInfra', baseUrl: 'https://api.deepinfra.com/v1/openai' },
  { id: 'nebius', label: 'Nebius AI Studio', baseUrl: 'https://api.studio.nebius.com/v1' },
  { id: 'novita', label: 'Novita AI', baseUrl: 'https://api.novita.ai/v3/openai' },
  { id: 'siliconflow', label: 'SiliconFlow', baseUrl: 'https://api.siliconflow.com/v1' },
  { id: 'qwen', label: 'Qwen (DashScope)', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
  { id: 'moonshot', label: 'Moonshot (Kimi)', baseUrl: 'https://api.moonshot.ai/v1' },
  { id: 'zhipu', label: 'Z.AI / GLM (Zhipu)', baseUrl: 'https://api.z.ai/api/paas/v4' },
  { id: 'minimax', label: 'MiniMax', baseUrl: 'https://api.minimax.io/v1' },
  { id: 'azure', label: 'Azure OpenAI', baseUrl: '' },
  { id: 'ollama', label: 'Ollama (local)', baseUrl: 'http://localhost:11434' },
  { id: 'lmstudio', label: 'LM Studio (local)', baseUrl: 'http://localhost:1234/v1' },
  { id: 'vllm', label: 'vLLM (local)', baseUrl: 'http://localhost:8000/v1' },
  { id: 'llamacpp', label: 'llama.cpp (local)', baseUrl: 'http://localhost:8080/v1' },
  { id: 'custom', label: 'Custom (OpenAI-compatible)', baseUrl: '' },
];
