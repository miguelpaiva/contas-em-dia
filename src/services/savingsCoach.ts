import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  buildCoachUserContent,
  buildLocalSavingsMessage,
  openRouterErrorMessage,
  parseOpenRouterMessage,
  type CoachFacts,
} from '@/utils/savingsRules';

const SECRET_KEY = '@contasemdia/coach_secret_v1';
const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

export const DEFAULT_OPENROUTER_MODEL = 'openrouter/free';

export interface CoachSecrets {
  apiKey: string;
  model: string;
}

export const EMPTY_COACH_SECRETS: CoachSecrets = {
  apiKey: '',
  model: DEFAULT_OPENROUTER_MODEL,
};

const SYSTEM_PROMPT = [
  'Você ajuda uma pessoa a guardar dinheiro no dia a dia, em português simples do Brasil.',
  'Escreva 2 ou 3 frases curtas.',
  'Use somente os números que vierem na mensagem.',
  'Não invente taxa de juros. Se selicAoAno vier vazio, não cite porcentagem de rendimento.',
  'Não indique comprar um produto, ação ou título como ordem.',
  'Não peça dados pessoais e não repita nomes de contas.',
].join(' ');

export async function loadCoachSecrets(): Promise<CoachSecrets> {
  try {
    const raw = await AsyncStorage.getItem(SECRET_KEY);
    if (!raw) return { ...EMPTY_COACH_SECRETS };
    const parsed = JSON.parse(raw) as Partial<CoachSecrets>;
    return {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model:
        typeof parsed.model === 'string' && parsed.model.trim()
          ? parsed.model.trim()
          : DEFAULT_OPENROUTER_MODEL,
    };
  } catch {
    return { ...EMPTY_COACH_SECRETS };
  }
}

export async function saveCoachSecrets(next: CoachSecrets): Promise<void> {
  const stored: CoachSecrets = {
    apiKey: next.apiKey.trim(),
    model: next.model.trim() || DEFAULT_OPENROUTER_MODEL,
  };
  await AsyncStorage.setItem(SECRET_KEY, JSON.stringify(stored));
}

export async function hasCoachKey(): Promise<boolean> {
  const secrets = await loadCoachSecrets();
  return secrets.apiKey.length > 0;
}

async function completeOpenRouter(secrets: CoachSecrets, userContent: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secrets.apiKey.trim()}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://contas-em-dia.local',
        'X-Title': 'Contas em Dia',
      },
      body: JSON.stringify({
        model: secrets.model.trim() || DEFAULT_OPENROUTER_MODEL,
        max_tokens: 180,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContent },
        ],
      }),
    });
  } catch {
    throw new Error('Sem internet para falar com a OpenRouter.');
  }

  if (!response.ok) {
    throw new Error(openRouterErrorMessage(response.status));
  }

  const text = parseOpenRouterMessage(await response.json());
  if (!text) throw new Error('A OpenRouter respondeu sem texto.');
  return text;
}

/** Texto de incentivo. Sem chave ou se a rede falhar, fica a frase calculada no aparelho. */
export async function explainSavings(
  facts: CoachFacts
): Promise<{ text: string; fromModel: boolean }> {
  const local = buildLocalSavingsMessage(facts);
  const secrets = await loadCoachSecrets();
  if (!secrets.apiKey.trim()) return { text: local, fromModel: false };

  try {
    const text = await completeOpenRouter(secrets, buildCoachUserContent(facts));
    return { text, fromModel: true };
  } catch {
    return { text: local, fromModel: false };
  }
}

/** Chamada curta para a área Avançado mostrar 401, 404 ou o texto de volta. */
export async function testOpenRouterConnection(): Promise<string> {
  const secrets = await loadCoachSecrets();
  if (!secrets.apiKey.trim()) {
    throw new Error('Cole a chave da OpenRouter antes de testar.');
  }
  return completeOpenRouter(secrets, 'Responda somente a palavra: ok');
}
