"use client";

import { useState, useRef, useEffect, useCallback } from "react";

export default function Home() {
  const [company, setCompany] = useState("");
  const [output, setOutput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const outputRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Auto-scroll as content streams in
  useEffect(() => {
    if (isGenerating && outputRef.current) {
      outputRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [output, isGenerating]);

  const generate = useCallback(async () => {
    const trimmed = company.trim();
    if (!trimmed || isGenerating) return;

    setIsGenerating(true);
    setOutput("");
    setIsDone(false);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company: trimmed }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        setOutput(
          `Noe gikk galt. ${errorData.error || "Prøv igjen."}`
        );
        setIsGenerating(false);
        setIsDone(true);
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) {
        setOutput("Streaming ikke støttet i denne nettleseren.");
        setIsGenerating(false);
        setIsDone(true);
        return;
      }

      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setOutput(accumulated);
      }

      setIsGenerating(false);
      setIsDone(true);
    } catch {
      setOutput("Nettverksfeil. Sjekk tilkoblingen og prøv igjen.");
      setIsGenerating(false);
      setIsDone(true);
    }
  }, [company, isGenerating]);

  const reset = useCallback(() => {
    setCompany("");
    setOutput("");
    setIsDone(false);
    setIsGenerating(false);
    setTimeout(() => inputRef.current?.focus(), 50);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      generate();
    }
  };

  return (
    <main className="flex flex-col min-h-dvh">
      {/* Hero section */}
      <section className="flex flex-col items-center justify-center px-6 pt-20 pb-12 md:pt-32 md:pb-16">
        <h1
          className="text-4xl md:text-6xl lg:text-7xl font-bold tracking-tight text-center leading-tight"
          style={{ fontFamily: "var(--font-heading)" }}
        >
          Din markedsavdeling
          <br />
          <span style={{ color: "var(--gold)" }}>på 15 sekunder</span>
        </h1>
        <p className="mt-4 md:mt-6 text-lg md:text-xl text-center max-w-lg" style={{ color: "var(--gray)" }}>
          Skriv inn bedriftsnavnet ditt. AI gjør resten.
        </p>
      </section>

      {/* Input section */}
      <section className="flex flex-col items-center px-6 pb-8">
        <div className="w-full max-w-xl flex flex-col sm:flex-row gap-3">
          <input
            ref={inputRef}
            type="text"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Bedriftsnavn..."
            disabled={isGenerating}
            className="flex-1 px-5 py-4 rounded-lg text-white text-base md:text-lg placeholder-gray-500 transition-all duration-200 disabled:opacity-50"
            style={{
              background: "#111",
              border: "1px solid #333",
              ...(company.trim() ? { borderColor: "var(--gold-dim)" } : {}),
            }}
          />
          <button
            onClick={generate}
            disabled={!company.trim() || isGenerating}
            className="px-6 py-4 rounded-lg font-semibold text-base md:text-lg text-black transition-all duration-200 disabled:opacity-30 disabled:cursor-not-allowed hover:brightness-110 active:scale-[0.98]"
            style={{
              background: "var(--gold)",
              fontFamily: "var(--font-heading)",
            }}
          >
            {isGenerating ? "Genererer..." : "Generer"}
          </button>
        </div>
      </section>

      {/* Loading state */}
      {isGenerating && !output && (
        <section className="flex flex-col items-center px-6 py-12">
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5">
              <span
                className="w-2 h-2 rounded-full pulse-gold"
                style={{ background: "var(--gold)", animationDelay: "0s" }}
              />
              <span
                className="w-2 h-2 rounded-full pulse-gold"
                style={{ background: "var(--gold)", animationDelay: "0.3s" }}
              />
              <span
                className="w-2 h-2 rounded-full pulse-gold"
                style={{ background: "var(--gold)", animationDelay: "0.6s" }}
              />
            </div>
            <span style={{ color: "var(--gray)" }}>
              Analyserer bedriften...
            </span>
          </div>
        </section>
      )}

      {/* Output section */}
      {output && (
        <section className="flex flex-col items-center px-6 pb-8 fade-in">
          <div
            ref={outputRef}
            className="w-full max-w-2xl rounded-xl p-6 md:p-8"
            style={{
              background: "#0a0a0a",
              border: "1px solid #1a1a1a",
            }}
          >
            <div className="space-y-1">
              {output.split("\n").map((line, i) => {
                // Section headers (## lines)
                if (line.startsWith("## ")) {
                  return (
                    <h2
                      key={i}
                      className="text-sm uppercase tracking-widest pt-6 pb-2 first:pt-0"
                      style={{
                        color: "var(--gold)",
                        fontFamily: "var(--font-heading)",
                        letterSpacing: "0.15em",
                      }}
                    >
                      {line.replace("## ", "")}
                    </h2>
                  );
                }
                // Bold text (**...**)
                if (line.startsWith("**") && line.endsWith("**")) {
                  return (
                    <p
                      key={i}
                      className="text-xl md:text-2xl font-bold leading-snug"
                      style={{ fontFamily: "var(--font-heading)" }}
                    >
                      {line.replace(/\*\*/g, "")}
                    </p>
                  );
                }
                // Empty lines
                if (line.trim() === "") {
                  return <div key={i} className="h-3" />;
                }
                // Regular text
                return (
                  <p
                    key={i}
                    className="text-base md:text-lg leading-relaxed"
                    style={{ color: "#ccc" }}
                  >
                    {line}
                  </p>
                );
              })}
              {isGenerating && <span className="cursor-blink" />}
            </div>
          </div>

          {/* Generate new button */}
          {isDone && (
            <button
              onClick={reset}
              className="mt-6 px-6 py-3 rounded-lg font-medium text-base transition-all duration-200 hover:brightness-125 active:scale-[0.98]"
              style={{
                color: "var(--gold)",
                border: "1px solid var(--gold-dim)",
                background: "transparent",
                fontFamily: "var(--font-heading)",
              }}
            >
              Generer ny
            </button>
          )}
        </section>
      )}

      {/* Spacer */}
      <div className="flex-1" />

      {/* Footer */}
      <footer className="px-6 py-8 text-center">
        <p className="text-xs md:text-sm" style={{ color: "#555" }}>
          Bygget med Claude Code — demonstrert live på First Tuesday Bergen, 14. april 2026
        </p>
      </footer>
    </main>
  );
}
