export const runtime = "nodejs";
export const maxDuration = 45;

const SYSTEM_PROMPT = `Du er en erfaren markedsstrateg som genererer markedsføringsinnhold for bedrifter.

Du får et bedriftsnavn. Bruk din kunnskap om bedriften (bransje, posisjon, produkter, målgruppe) til å lage skreddersydd innhold. Hvis du ikke kjenner bedriften, gjør rimelige antagelser basert på navnet og eventuell bransje det antyder.

Generer NØYAKTIG dette formatet (inkluder ## headerne):

## Tagline

**[Tagline på maks 6 ord]**

## LinkedIn-innlegg

[Et LinkedIn-innlegg på 100-150 ord skrevet som om bedriftens CEO postet det. Norsk. Ingen emoji-headers. Ingen "I en verden der...". Ingen "revolusjonerende". Skriv direkte, selvsikkert, som en leder som vet hva de driver med. Kort avsnitt, maks 2-3 setninger per avsnitt. Avslutningsvis en enkel oppfordring.]

## Strategisk anbefaling

[2-3 setninger med en konkret markedsføringsanbefaling for bedriften. Vær spesifikk — nevn kanaler, målgrupper, eller taktikker som passer denne bedriften. Ikke generaliser.]

REGLER:
- Skriv KUN på norsk (med korrekte æøå)
- Ingen emoji i headere
- Ingen klisjeer som "revolusjonerende", "banebrytende", "i en verden der", "game-changer"
- Vær konkret og spesifikk til bedriften
- LinkedIn-innlegget skal føles ekte — som en faktisk CEO skrev det
- Ikke bruk markdown bold (**) inni LinkedIn-innlegget, bare i tagline
- Hold deg STRENGT til formatet over`;

async function callAnthropic(
  headers: Record<string, string>,
  body: string,
  retries = 3
): Promise<Response> {
  for (let attempt = 0; attempt < retries; attempt++) {
    const res = await fetch("https://api.anthropic.com/v1/messages?beta=true", {
      method: "POST",
      headers,
      body,
    });

    if (res.status === 429 && attempt < retries - 1) {
      // Wait with exponential backoff: 2s, 4s, 8s
      const delay = Math.pow(2, attempt + 1) * 1000;
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }

    return res;
  }

  // Should never reach here, but satisfy TypeScript
  throw new Error("Exhausted retries");
}

export async function POST(req: Request) {
  const encoder = new TextEncoder();

  try {
    const body = await req.json();
    const company = body.company?.trim();

    if (!company || company.length > 200) {
      return Response.json(
        { error: "Ugyldig bedriftsnavn." },
        { status: 400 }
      );
    }

    const token = process.env.ANTHROPIC_AUTH_TOKEN;
    const apiKey = process.env.ANTHROPIC_API_KEY;

    if (!token && !apiKey) {
      console.error("No Anthropic credentials configured");
      return Response.json(
        { error: "API-nøkkel mangler. Kontakt administrator." },
        { status: 500 }
      );
    }

    // Build headers: prefer OAuth Bearer if available, fall back to API key
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "anthropic-version": "2023-06-01",
    };

    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
      headers["anthropic-beta"] = "oauth-2025-04-20";
    } else if (apiKey) {
      headers["x-api-key"] = apiKey;
    }

    const requestBody = JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      stream: true,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Generer markedsføringsinnhold for: ${company}`,
        },
      ],
    });

    const anthropicRes = await callAnthropic(headers, requestBody);

    if (!anthropicRes.ok) {
      const errorText = await anthropicRes.text();
      console.error("Anthropic API error:", anthropicRes.status, errorText);

      if (anthropicRes.status === 429) {
        return Response.json(
          { error: "For mange forespørsler akkurat nå. Vent litt og prøv igjen." },
          { status: 429 }
        );
      }

      return Response.json(
        { error: "Kunne ikke generere innhold. Prøv igjen." },
        { status: 502 }
      );
    }

    // Stream the SSE response, extracting text deltas
    const readableStream = new ReadableStream({
      async start(controller) {
        try {
          const reader = anthropicRes.body?.getReader();
          if (!reader) {
            controller.close();
            return;
          }

          const decoder = new TextDecoder();
          let buffer = "";

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              if (!line.startsWith("data: ")) continue;
              const data = line.slice(6);
              if (data === "[DONE]") continue;

              try {
                const event = JSON.parse(data);
                if (
                  event.type === "content_block_delta" &&
                  event.delta?.type === "text_delta" &&
                  event.delta?.text
                ) {
                  controller.enqueue(encoder.encode(event.delta.text));
                }
              } catch {
                // Skip unparseable lines
              }
            }
          }

          controller.close();
        } catch (err) {
          console.error("Stream error:", err);
          controller.enqueue(
            encoder.encode("\n\n[Feil under generering. Prøv igjen.]")
          );
          controller.close();
        }
      },
    });

    return new Response(readableStream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("API error:", message);
    return Response.json(
      { error: "Intern serverfeil. Prøv igjen." },
      { status: 500 }
    );
  }
}
