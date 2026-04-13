import Anthropic from "@anthropic-ai/sdk";

export const runtime = "nodejs";
export const maxDuration = 30;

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

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      console.error("ANTHROPIC_API_KEY is not set");
      return Response.json(
        { error: "API-nøkkel mangler. Kontakt administrator." },
        { status: 500 }
      );
    }

    const client = new Anthropic({ apiKey });

    const response = await client.messages.create({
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

    const readableStream = new ReadableStream({
      async start(controller) {
        try {
          for await (const event of response) {
            if (
              event.type === "content_block_delta" &&
              event.delta.type === "text_delta"
            ) {
              controller.enqueue(encoder.encode(event.delta.text));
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
    const name = err instanceof Error ? err.name : "Unknown";
    console.error("API error:", name, message, err);
    return Response.json(
      { error: `Feil: ${name} - ${message}` },
      { status: 500 }
    );
  }
}
