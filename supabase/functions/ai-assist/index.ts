// Supabase Edge Function: ai-assist
// Deploy:  supabase functions deploy ai-assist
// Secret (any ONE):  supabase secrets set ANTHROPIC_API_KEY=... 
//                    supabase secrets set OPENAI_API_KEY=...
//                    supabase secrets set GEMINI_API_KEY=...
// Optional model override: AI_MODEL=...
// The browser never sees the key. Only logged-in users may call it.

import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM =
  "You are an assistant for AMK Advisory Limited, a Bangladesh property valuation firm. " +
  "You help draft bank valuation reports. Be factual, never invent data. " +
  "Reply in English for report text unless asked otherwise.";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

async function callAI(prompt: string, imageDataUrl?: string): Promise<string> {
  const anthropic = Deno.env.get("ANTHROPIC_API_KEY");
  const openai = Deno.env.get("OPENAI_API_KEY");
  const gemini = Deno.env.get("GEMINI_API_KEY");
  const model = Deno.env.get("AI_MODEL");

  if (anthropic) {
    const content: unknown[] = [];
    if (imageDataUrl) {
      const m = /^data:(image\/\w+);base64,(.*)$/.exec(imageDataUrl);
      if (m) content.push({ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } });
    }
    content.push({ type: "text", text: prompt });
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": anthropic, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: model || "claude-sonnet-4-5",
        max_tokens: 1500,
        system: SYSTEM,
        messages: [{ role: "user", content }],
      }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d?.error?.message || "Anthropic API error");
    return (d.content || []).map((c: { text?: string }) => c.text || "").join("");
  }

  if (openai) {
    const content: unknown[] = [{ type: "text", text: prompt }];
    if (imageDataUrl) content.push({ type: "image_url", image_url: { url: imageDataUrl } });
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${openai}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: model || "gpt-4o-mini",
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content },
        ],
      }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d?.error?.message || "OpenAI API error");
    return d.choices?.[0]?.message?.content || "";
  }

  if (gemini) {
    const parts: unknown[] = [{ text: SYSTEM + "\n\n" + prompt }];
    if (imageDataUrl) {
      const m = /^data:(image\/\w+);base64,(.*)$/.exec(imageDataUrl);
      if (m) parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
    }
    const models = model ? [model] : ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.1-flash-lite"];
    let lastErr = "";
    for (const mName of models) {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${mName}:generateContent?key=${gemini}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ contents: [{ parts }] }),
          signal: AbortSignal.timeout(30000),
        },
      );
      const d = await r.json();
      if (r.ok) {
        return (d.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
      }
      lastErr = `${mName}: ${d?.error?.message || r.status}`;
      console.error("Gemini error", lastErr);
      if (r.status === 401 || r.status === 403) break; // bad key: no point trying other models
    }
    throw new Error("Gemini API error — " + lastErr);
  }

  throw new Error("No AI API key set. Run: supabase secrets set ANTHROPIC_API_KEY=... (or OPENAI_API_KEY / GEMINI_API_KEY)");
}

function parseJson(text: string): Record<string, unknown> {
  const m = /\{[\s\S]*\}/.exec(text);
  if (!m) return {};
  try { return JSON.parse(m[0]); } catch { return {}; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  // Require a logged-in user
  const authHeader = req.headers.get("Authorization") || "";
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: "Login required" }, 401);

  try {
    const { task, payload } = await req.json();

    if (task === "write") {
      const text = await callAI(
        `${payload.instruction} Output ONLY the section text itself — no preamble, no headings, no explanation.\n\nReport data (JSON):\n${JSON.stringify(payload.context).slice(0, 12000)}`,
      );
      return json({ text });
    }

    if (task === "extract") {
      const prompt =
        `Extract valuation-report fields from this Bangladesh land document (deed/khatian/mutation/NID). ` +
        `Return ONLY a JSON object with these keys (omit keys you cannot find, values as strings): ` +
        `${payload.fields.join(", ")}.\n` +
        (payload.text ? `\nDocument text:\n${payload.text}` : "Read the attached image.");
      const text = await callAI(prompt, payload.imageDataUrl || undefined);
      return json({ fields: parseJson(text) });
    }

    if (task === "caption") {
      const text = await callAI(
        "This is a photo for a property valuation report annexure. Give a short caption title only, " +
        "e.g. 'Front View of the Building', 'Interior View of Flat', 'Access Road', 'Vacant Land'. Max 6 words.",
        payload.imageDataUrl,
      );
      return json({ text: text.trim() });
    }

    if (task === "review") {
      const text = await callAI(
        `Review this valuation report data for inconsistencies, missing important information, ` +
        `unrealistic values or wording problems. Return ONLY JSON: {"issues": ["...", "..."]} ` +
        `with at most 8 short issues. If none, empty array.\n\n${JSON.stringify(payload.context).slice(0, 14000)}`,
      );
      const parsed = parseJson(text);
      return json({ issues: Array.isArray(parsed.issues) ? parsed.issues : [] });
    }

    if (task === "voice") {
      const text = await callAI(
        `A surveyor dictated this in Bangla/English: "${payload.transcript}"\n` +
        `Map it to these report fields and return ONLY a JSON object with matching keys: ` +
        `${JSON.stringify(payload.fields)}`,
      );
      return json({ fields: parseJson(text) });
    }

    return json({ error: "Unknown task: " + task }, 400);
  } catch (e) {
    console.error("ai-assist error:", (e as Error).message);
    return json({ error: (e as Error).message }, 500);
  }
});
