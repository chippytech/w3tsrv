export default {
  async fetch(request, env, ctx) {
    const allowedOrigins = [
      "https://calmhostacct.github.io",
      "https://what3topics.pages.dev",
      "https://w3t.chippytime.com"
    ];

    const allowedReferrers = [
      "https://calmhostacct.github.io/what3topics/",
      "https://what3topics.pages.dev/",
      "https://w3t.chippytime.com/"
    ];

    const origin = request.headers.get("Origin");
    const referrer = request.headers.get("Referer") || "";

    const isAllowedOrigin = allowedOrigins.includes(origin);
    const hasValidReferrer = allowedReferrers.some(r => referrer.startsWith(r));

    const corsHeaders = {
      "Access-Control-Allow-Origin": isAllowedOrigin ? origin : "null",
      "Access-Control-Allow-Methods": "GET,HEAD,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
    };

    // Handle preflight
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    // Only allow POST
    if (request.method !== "POST") {
      return new Response("Method not allowed", { status: 405, headers: corsHeaders });
    }

    // Enforce valid referrer
    if (!hasValidReferrer) {
      return new Response(
        JSON.stringify({ error: "Forbidden: invalid or missing referrer." }),
        { status: 403, headers: corsHeaders }
      );
    }

    try {
      const body = await request.json();

      // Validate messages array
      if (!body.messages || !Array.isArray(body.messages)) {
        return new Response(
          JSON.stringify({ error: "Invalid request: missing 'messages' array." }),
          { status: 400, headers: corsHeaders }
        );
      }

      // ✅ Allow any message (system or user) to contain What3Topics
      const hasWhat3Topics = body.messages.some(
        msg =>
          typeof msg.content === "string" &&
          msg.content.toLowerCase().includes("what3topics")
      );

      if (!hasWhat3Topics) {
        return new Response(
          JSON.stringify({
            error: "Forbidden: missing 'What3Topics' identifier in messages."
          }),
          { status: 403, headers: corsHeaders }
        );
      }

      // Enforce model lock (if frontend tries to override)
      const enforcedBody = {
        ...body,
        model: "meta-llama/llama-3.3-70b-instruct:free",
        max_tokens: 614
      };

      // Use env variable in production
      const apiKey = "REPLACE_WITH_YOUR_APIKEY";
      if (!apiKey) {
        return new Response(
          JSON.stringify({ error: "Server misconfiguration: missing API key." }),
          { status: 500, headers: corsHeaders }
        );
      }

      // Forward request to OpenRouter
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(enforcedBody),
      });

      // Return OpenRouter’s response to the browser
      return new Response(response.body, {
        status: response.status,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      });

    } catch (err) {
      return new Response(
        JSON.stringify({ error: err.message || "Internal Server Error" }),
        { status: 500, headers: corsHeaders }
      );
    }
  }
};
