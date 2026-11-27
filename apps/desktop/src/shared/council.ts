export const groqModels = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"] as const;
export const providers = ["ChatGPT", "Claude", "Gemini", "Grok", "Groq"] as const;
export type Provider = (typeof providers)[number];
export interface CouncilBrief {
  realm: string;
  tick: number;
  population: number;
  food: number;
  land: number;
  otherPopulation: number;
  otherFood: number;
  open: boolean;
  policy: number;
}
export interface Decision {
  allocation: number;
  reason: string;
}
export interface CouncilHost {
  configure(
    provider: Provider,
    model: string,
    sessionKey: string,
  ): Promise<void>;
  status(): Promise<Record<Provider, { ready: boolean; model: string }>>;
  decide(provider: Provider, brief: CouncilBrief): Promise<Decision>;
}
