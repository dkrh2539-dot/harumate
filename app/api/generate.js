// Vercel 서버 함수: Claude가 새 영어 문장 10개와 단어 10개를 만들어 돌려줍니다.
// API 키는 여기에 쓰지 않습니다. Vercel 프로젝트 설정의 환경 변수 ANTHROPIC_API_KEY에서 읽습니다.
import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";

const client = new Anthropic();
const COUNT = 10;

// 아주 간단한 남용 방지: 같은 IP는 1시간에 30번까지만.
const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 30;
}

const SCHEMA = {
  type: "object",
  properties: {
    sentences: {
      type: "array",
      items: {
        type: "object",
        properties: {
          en: { type: "string", description: "natural English sentence for daily life" },
          ko: { type: "string", description: "natural Korean translation (반말)" },
        },
        required: ["en", "ko"],
        additionalProperties: false,
      },
    },
    words: {
      type: "array",
      items: {
        type: "object",
        properties: {
          word: { type: "string", description: "English word or phrasal verb" },
          ko: { type: "string", description: "short Korean meaning" },
          example: { type: "string", description: "one short English example sentence using the word" },
        },
        required: ["word", "ko", "example"],
        additionalProperties: false,
      },
    },
  },
  required: ["sentences", "words"],
  additionalProperties: false,
};

const clean = (s) => String(s).replace(/[\u0000-\u001f]/g, " ").slice(0, 160);

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (tooMany(ip)) return res.status(429).json({ error: "too many requests" });

  const body = typeof req.body === "object" && req.body ? req.body : {};
  const avoid = Array.isArray(body.avoid) ? body.avoid.slice(-80).map(clean) : [];

  const prompt = [
    `Make ${COUNT} new English sentences and ${COUNT} new English words for a Korean adult learner at an intermediate level.`,
    "Sentences: everyday situations (home, work, school, friends, money, health, travel). Use idioms, phrasal verbs, and conditionals sometimes. 8-16 words each. Give a natural Korean translation in casual speech (반말).",
    "Words: useful everyday words or phrasal verbs, not too basic. Give a short Korean meaning and one short example sentence.",
    "Do not repeat any of these items the learner has already seen:",
    avoid.length ? avoid.map((a) => `- ${a}`).join("\n") : "(none yet)",
  ].join("\n");

  try {
    const response = await client.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low", format: jsonSchemaOutputFormat(SCHEMA) },
      messages: [{ role: "user", content: prompt }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return res.status(502).json({ error: "no result" });
    }
    const { sentences, words } = response.parsed_output;
    return res.status(200).json({
      sentences: sentences.slice(0, COUNT).map((s) => [s.en, s.ko]),
      words: words.slice(0, COUNT).map((w) => [w.word, w.ko, w.example]),
    });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      console.error("ANTHROPIC_API_KEY is missing or invalid");
      return res.status(500).json({ error: "server key problem" });
    } else if (error instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ error: "AI is busy" });
    } else if (error instanceof Anthropic.APIError) {
      console.error(`API error ${error.status}:`, error.message);
      return res.status(502).json({ error: "AI error" });
    }
    console.error(error);
    return res.status(500).json({ error: "server error" });
  }
}
