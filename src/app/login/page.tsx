"use client";

import { useState } from "react";
import { api } from "@/lib/api";

export default function LoginPage() {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api.sendCode(email);
      setStep("code");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Noe gikk galt");
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api.verifyCode(email, code);
      // AppProvider sender oss videre når innloggingen er registrert
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Noe gikk galt");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-10">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-600 text-3xl text-white shadow-lg">
          kr
        </div>
        <h1 className="text-2xl font-bold">Delekassa</h1>
        <p className="mt-1 text-slate-500">Felles utgifter i husholdningen</p>
      </div>

      {api.demo && (
        <p className="mb-4 rounded-xl bg-amber-100 p-3 text-sm text-amber-900">
          Demomodus: Supabase er ikke konfigurert. Skriv inn hva som helst for å prøve appen.
        </p>
      )}

      {step === "email" ? (
        <form onSubmit={send} className="space-y-3">
          <label className="label" htmlFor="email">
            E-postadresse
          </label>
          <input
            id="email"
            className="input"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="navn@eksempel.no"
          />
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? "Sender …" : "Send innloggingskode"}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-3">
          <p className="text-sm text-slate-600">
            Vi har sendt en e-post til <b>{email}</b>. Skriv inn koden her, eller trykk på lenken i e-posten:
          </p>
          <input
            className="input text-center text-2xl tracking-[0.4em]"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6,10}"
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="••••••"
            aria-label="Innloggingskode"
          />
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? "Logger inn …" : "Logg inn"}
          </button>
          <button
            type="button"
            className="w-full py-2 text-sm text-slate-500"
            onClick={() => {
              setStep("email");
              setCode("");
              setErr(null);
            }}
          >
            Bruk en annen e-post
          </button>
        </form>
      )}

      {err && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}

      <p className="mt-10 text-center text-xs text-slate-400">
        Kun for inviterte medlemmer av husholdningen.
      </p>
    </div>
  );
}
