import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';

export interface LlmResult<T> {
  ok: true;
  data: T;
  provider: string;
}

export interface LlmFailure {
  ok: false;
  reason: string;
  provider: string;
}

let cachedBedrockClient: BedrockRuntimeClient | null = null;
let cachedBedrockRegion = '';

function getBedrockClient(region: string): BedrockRuntimeClient {
  if (!cachedBedrockClient || cachedBedrockRegion !== region) {
    cachedBedrockClient = new BedrockRuntimeClient({ region });
    cachedBedrockRegion = region;
  }
  return cachedBedrockClient;
}

function parseJsonSafe<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }
    throw new Error('Model response was not valid JSON');
  }
}

export async function callLlmJson<T>(opts: {
  systemPrompt: string;
  userPrompt: string;
  forceFail?: boolean;
  timeoutMs?: number;
}): Promise<LlmResult<T> | LlmFailure> {
  const provider = (process.env.MODEL_PROVIDER || 'rules-only').toLowerCase();

  if (opts.forceFail) {
    return { ok: false, reason: 'Failure injection enabled (admin toggle)', provider };
  }

  if (provider === 'rules-only') {
    return { ok: false, reason: 'MODEL_PROVIDER set to rules-only', provider };
  }

  const timeoutMs = opts.timeoutMs ?? 8000;

  try {
    if (provider === 'bedrock') {
      const modelId = process.env.BEDROCK_MODEL_ID || 'apac.amazon.nova-lite-v1:0';
      const region = process.env.BEDROCK_REGION || process.env.AWS_REGION || 'ap-southeast-2';
      const client = getBedrockClient(region);

      const res = await client.send(
        new ConverseCommand({
          modelId,
          system: [{ text: opts.systemPrompt }],
          messages: [{ role: 'user', content: [{ text: opts.userPrompt }] }],
          inferenceConfig: {
            temperature: 0.2,
            maxTokens: 512
          }
        }),
        { abortSignal: AbortSignal.timeout(timeoutMs) }
      );

      const text = (res.output?.message?.content ?? [])
        .map((block) => ('text' in block && typeof block.text === 'string' ? block.text : ''))
        .join('\n')
        .trim();

      if (!text) return { ok: false, reason: 'Empty Bedrock response', provider };
      return { ok: true, data: parseJsonSafe<T>(text), provider };
    }

    if (provider === 'gemini') {
      const apiKey = process.env.GEMINI_API_KEY;
      const model = process.env.GEMINI_MODEL;
      if (!apiKey || !model) {
        return { ok: false, reason: 'Missing GEMINI_API_KEY or GEMINI_MODEL', provider };
      }

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(timeoutMs),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: opts.systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: opts.userPrompt }] }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json'
            }
          })
        }
      );

      if (!res.ok) {
        return { ok: false, reason: `Gemini HTTP ${res.status}`, provider };
      }

      const body = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) return { ok: false, reason: 'Empty Gemini response', provider };

      return { ok: true, data: parseJsonSafe<T>(text), provider };
    }

    if (provider === 'openai-compat') {
      const baseUrl = process.env.LLM_BASE_URL;
      const apiKey = process.env.LLM_API_KEY;
      const model = process.env.LLM_MODEL;
      if (!baseUrl || !apiKey || !model) {
        return { ok: false, reason: 'Missing LLM_BASE_URL, LLM_API_KEY, or LLM_MODEL', provider };
      }

      const res = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            { role: 'system', content: opts.systemPrompt },
            { role: 'user', content: opts.userPrompt }
          ]
        })
      });

      if (!res.ok) {
        return { ok: false, reason: `LLM HTTP ${res.status}`, provider };
      }

      const body = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = body.choices?.[0]?.message?.content;
      if (!text) return { ok: false, reason: 'Empty LLM response', provider };

      return { ok: true, data: parseJsonSafe<T>(text), provider };
    }

    return { ok: false, reason: `Unknown MODEL_PROVIDER: ${provider}`, provider };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown LLM error';
    return { ok: false, reason: message, provider };
  }
}