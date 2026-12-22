"use client";

// The contact form: posts to the site's own Worker, which stores the message in D1.

import { useState } from "react";

export function ContactForm() {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setStatus("Sending…");
    try {
      const data = new FormData(form);
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(data.get("name") ?? ""),
          email: String(data.get("email") ?? ""),
          message: String(data.get("message") ?? ""),
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (response.ok && body.ok) {
        setDone(true);
        setStatus("Message received — we read every one and reply by email.");
        form.reset();
      } else {
        setStatus(body.error || "The message could not be stored. Try again in a moment.");
      }
    } catch {
      setStatus("The message could not be sent — check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ss-contact" data-shipsite-contact onSubmit={submit}>
      <div className="sa-field">
        <label className="sa-label" htmlFor="contact-name">Your name</label>
        <input className="sa-input" id="contact-name" name="name" type="text" autoComplete="name" />
      </div>
      <div className="sa-field">
        <label className="sa-label" htmlFor="contact-email">Email</label>
        <input className="sa-input" id="contact-email" name="email" type="email" required autoComplete="email" />
      </div>
      <div className="sa-field">
        <label className="sa-label" htmlFor="contact-message">Message</label>
        <textarea className="sa-input" id="contact-message" name="message" rows={6} required />
      </div>
      <button className="ss-primary" type="submit" disabled={busy} aria-busy={busy}>
        {busy ? "Sending…" : "Send the message"}
      </button>
      <p className="ss-hint" data-shipsite-status role="status" aria-live="polite">
        {done ? status : status || "We reply by email, usually within two working days."}
      </p>
    </form>
  );
}
