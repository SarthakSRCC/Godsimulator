import { describe, test, expect, vi } from "vitest";
import { configureCouncil, requestCouncil } from "../../src/main/council";
import { providers } from "../../src/shared/council";
const brief = {
  realm: "Island",
  tick: 8,
  population: 30,
  food: 42,
  otherPopulation: 24,
  otherFood: 46,
  land: 6,
  policy: 0.5,
  open: true,
};
describe("provider councils", () => {
  for (const provider of providers)
    test(
      provider +
        " sends only the decision brief and parses the provider's response",
      async () => {
        const model = provider === "Groq" ? "openai/gpt-oss-120b" : "test-model";
        configureCouncil(provider, model, "test-secret");
        const answer = JSON.stringify({
          allocation: 0.75,
          reason: "Supplies support settlement.",
        });
        const result =
          provider === "Claude"
            ? { content: [{ type: "text", text: answer }] }
            : provider === "Gemini"
              ? { candidates: [{ content: { parts: [{ text: answer }] } }] }
              : { choices: [{ message: { content: answer } }] };
        const transport = vi.fn(
          async () => new Response(JSON.stringify(result)),
        );
        expect(await requestCouncil(provider, brief, transport)).toEqual(
          JSON.parse(answer),
        );
        const [url, init] = transport.mock.calls[0] as unknown as [
          string,
          RequestInit,
        ];
        expect(new URL(url).hostname).toBe(
          {
            ChatGPT: "api.openai.com",
            Groq: "api.groq.com",
            Grok: "api.x.ai",
            Gemini: "generativelanguage.googleapis.com",
            Claude: "api.anthropic.com",
          }[provider],
        );
        if (provider === "Gemini") expect(new URL(url).pathname).toContain("/models/" + model + ":generateContent");
        else expect(JSON.parse(String(init.body)).model).toBe(model);
        if (provider === "Groq") expect(new URL(url).pathname).toBe("/openai/v1/chat/completions");
        expect(init.body).toContain("Island");
        expect(init.body).not.toContain("test-secret");
      },
    );
  test("rejects provider errors and out-of-range actions", async () => {
    configureCouncil("ChatGPT", "test", "fake");
    await expect(
      requestCouncil(
        "ChatGPT",
        brief,
        async () => new Response("", { status: 429 }),
      ),
    ).rejects.toThrow(/429/);
    await expect(
      requestCouncil("ChatGPT", brief, async () =>
        Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({ allocation: 9, reason: "bad" }),
              },
            },
          ],
        }),
      ),
    ).rejects.toThrow(/invalid council/);
  });
});
