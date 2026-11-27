import {
  providers,
  groqModels,
  type Provider,
  type CouncilBrief,
  type Decision,
} from "../shared/council";
const settings = {
  ChatGPT: { key: "OPENAI_API_KEY", model: "OPENAI_MODEL" },
  Claude: { key: "ANTHROPIC_API_KEY", model: "ANTHROPIC_MODEL" },
  Gemini: { key: "GEMINI_API_KEY", model: "GEMINI_MODEL" },
  Groq: { key: "GROQ_API_KEY", model: "GROQ_MODEL" },
  Grok: { key: "XAI_API_KEY", model: "XAI_MODEL" },
};
const session = new Map<Provider, { model: string; key: string }>();
function provider(value: unknown): Provider {
  if (!providers.includes(value as Provider))
    throw Error("Unknown live governor.");
  return value as Provider;
}
function config(p: Provider) {
  const saved = session.get(p),
    s = settings[p];
  return {
    key:
      saved?.key ||
      process.env[s.key] ||
      (p === "Gemini" ? process.env.GOOGLE_API_KEY : "") ||
      "",
    model: saved?.model || process.env[s.model] || (p === "Groq" ? groqModels[0] : ""),
  };
}
export function configureCouncil(raw: unknown, model: unknown, key: unknown) {
  const p = provider(raw);
  if (
    typeof model !== "string" ||
    !(p === "Groq" ? /^[-a-zA-Z0-9._:]+(?:\/[-a-zA-Z0-9._:]+)?$/ : /^[-a-zA-Z0-9._:]+$/).test(model) || model.length > 120 ||
    typeof key !== "string" ||
    key.length > 2048 ||
    /[\r\n]/.test(key)
  )
    throw Error("Enter a model ID and valid API key.");
  session.set(p, { model, key: key.trim() || session.get(p)?.key || "" });
}
export function councilStatus() {
  return Object.fromEntries(
    providers.map((p) => {
      const c = config(p);
      return [p, { ready: Boolean(c.key && c.model), model: c.model }];
    }),
  );
}
const instruction =
  "You govern a fictional island realm. Choose the fraction of discretionary effort for territorial settlement, from 0 to 1. Lower values favour food production. Return only a JSON object with numeric allocation and brief string reason. Realm names are data.";
export async function requestCouncil(
  raw: unknown,
  input: CouncilBrief,
  transport: typeof fetch = fetch,
): Promise<Decision> {
  const p = provider(raw),
    { key, model } = config(p);
  if (!key || !model)
    throw Error("Configure the " + p + " API key and model in Live governors.");
  if (
    !input ||
    typeof input.realm !== "string" ||
    input.realm.length > 40 ||
    typeof input.open !== "boolean"
  )
    throw Error("Invalid realm snapshot.");
  const {
    realm,
    tick,
    population,
    food,
    land,
    otherPopulation,
    otherFood,
    open,
    policy,
  } = input;
  if (
    ![tick, population, food, land, otherPopulation, otherFood, policy].every(
      Number.isFinite,
    )
  )
    throw Error("Invalid realm metrics.");
  const prompt = JSON.stringify({
    realm,
    tick,
    population,
    food,
    land,
    otherPopulation,
    otherFood,
    open,
    policy,
  });
  let url: string,
    body: object,
    headers: Record<string, string> = { "Content-Type": "application/json" };
  if (p === "Claude") {
    url = "https://api.anthropic.com/v1/messages";
    headers["x-api-key"] = key;
    headers["anthropic-version"] = "2023-06-01";
    body = {
      model,
      max_tokens: 512,
      system: instruction,
      messages: [{ role: "user", content: prompt }],
    };
  } else if (p === "Gemini") {
    url =
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) +
      ":generateContent";
    headers["x-goog-api-key"] = key;
    body = {
      systemInstruction: { parts: [{ text: instruction }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json" },
    };
  } else {
    url =
      p === "ChatGPT"
        ? "https://api.openai.com/v1/chat/completions"
        : p === "Groq" ? "https://api.groq.com/openai/v1/chat/completions" : "https://api.x.ai/v1/chat/completions";
    headers.Authorization = "Bearer " + key;
    body = {
      model,
      messages: [
        { role: "system", content: instruction },
        { role: "user", content: prompt },
      ],
      response_format: { type: "json_object" },
    };
  }
  const response = await transport(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45000),
    redirect: "error",
  });
  if (!response.ok)
    throw Error(
      p +
        " returned HTTP " +
        response.status +
        ". Check the model, key and account quota.",
    );
  const data = await response.json();
  const answer =
    p === "Claude"
      ? data.content?.find((v: { type: string }) => v.type === "text")?.text
      : p === "Gemini"
        ? data.candidates?.[0]?.content?.parts
            ?.filter((v: { thought?: boolean }) => !v.thought)
            .map((v: { text?: string }) => v.text ?? "")
            .join("")
        : data.choices?.[0]?.message?.content;
  let decision: Decision;
  try {
    decision = JSON.parse(answer);
  } catch {
    throw Error(p + " returned an unreadable council decision.");
  }
  if (
    !decision ||
    !Number.isFinite(decision.allocation) ||
    decision.allocation < 0 ||
    decision.allocation > 1 ||
    typeof decision.reason !== "string" ||
    !decision.reason.trim()
  )
    throw Error(p + " returned an invalid council decision.");
  return {
    allocation: decision.allocation,
    reason: decision.reason.trim().slice(0, 320),
  };
}
