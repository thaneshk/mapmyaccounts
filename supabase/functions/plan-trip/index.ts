const allowedOrigins = new Set([
  "https://thaneshk.github.io",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
]);

function corsHeaders(request: Request) {
  const origin = request.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "https://thaneshk.github.io",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(request: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(request), "Content-Type": "application/json" },
  });
}

type Visit = { account?: unknown; address?: unknown; ad?: unknown };
type Day = { day?: unknown; city?: unknown; visits?: unknown };

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(request) });
  }
  if (request.method !== "POST") return json(request, { error: "Method not allowed." }, 405);
  const authHeader = request.headers.get("authorization") || "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (!authHeader) return json(request, { error: "Sign in before planning a trip." }, 401);
  const userCheck = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { "Authorization": authHeader, "apikey": anonKey },
  });
  if (!userCheck.ok) return json(request, { error: "Your session is not valid. Sign in again." }, 401);

  const groqKey = Deno.env.get("GROQ_API_KEY");
  if (!groqKey) return json(request, { error: "The travel planner is not configured yet." }, 503);

  try {
    const body = await request.json();
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, 1000) : "";
    const rawItinerary = Array.isArray(body?.itinerary) ? body.itinerary.slice(0, 10) as Day[] : [];
    if (!prompt || !rawItinerary.length) return json(request, { error: "A travel request and itinerary are required." }, 400);

    let visitCount = 0;
    const itinerary = rawItinerary.map((day, index) => {
      const visits = Array.isArray(day.visits) ? (day.visits as Visit[]).slice(0, 30).map((visit) => {
        visitCount += 1;
        return {
          account: String(visit.account || "").slice(0, 160),
          address: String(visit.address || "").slice(0, 300),
          ad: String(visit.ad || "").slice(0, 120),
        };
      }) : [];
      return {
        day: Number(day.day) || index + 1,
        city: String(day.city || `Day ${index + 1}`).slice(0, 120),
        visits,
      };
    });
    if (!visitCount) return json(request, { error: "No account visits were provided." }, 400);

    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${groqKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        temperature: 0.25,
        max_completion_tokens: 700,
        messages: [
          {
            role: "system",
            content: "You are a practical business travel planner. Use only supplied accounts and addresses. Never invent companies, addresses, flights, hotels, or confirmed meeting times.",
          },
          {
            role: "user",
            content: `Create a concise day-by-day visit schedule for this request: ${prompt}\n\nItinerary data: ${JSON.stringify(itinerary)}\n\nPreserve city order. Suggest sensible morning and afternoon sequencing, a lunch or buffer, and when to travel to the next city. Label travel-time estimates as approximate. Remind the traveler to confirm meetings and live traffic. Keep the response under 250 words.`,
          },
        ],
      }),
    });

    if (!groqResponse.ok) {
      const detail = await groqResponse.text();
      console.error("Groq request failed", groqResponse.status, detail.slice(0, 500));
      return json(request, { error: "The AI planner is temporarily unavailable." }, 502);
    }
    const groqData = await groqResponse.json();
    const plan = groqData?.choices?.[0]?.message?.content;
    if (typeof plan !== "string" || !plan.trim()) return json(request, { error: "The AI planner returned an empty response." }, 502);
    return json(request, { plan: plan.trim() });
  } catch (error) {
    console.error("plan-trip failed", error);
    return json(request, { error: "The travel plan could not be generated." }, 500);
  }
});
