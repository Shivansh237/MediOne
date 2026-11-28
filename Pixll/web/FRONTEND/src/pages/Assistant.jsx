import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Bot, ShieldCheck } from "lucide-react";

import ChatInput from "../components/assistant/ChatInput";
import ChatMessage from "../components/assistant/ChatMessage";
import { useToast } from "../components/ui/Toast";
import { useAuth } from "../context/AuthContext";
import { useElderId, useRefreshEverything } from "../hooks/useMedications";
import { medicationService as svc } from "../services/medicationService";
import { SUGGESTED_PROMPTS } from "../utils/constants";

const STORE = "medione-chat";

function loadChat() {
  try {
    return JSON.parse(sessionStorage.getItem(STORE)) || [];
  } catch {
    return [];
  }
}

function Assistant() {
  const { user } = useAuth();
  const elderId = useElderId();
  const toast = useToast();
  const refreshEverything = useRefreshEverything();
  const [params] = useSearchParams();
  const [messages, setMessages] = useState(loadChat);
  const [thinking, setThinking] = useState(false);
  const endRef = useRef(null);
  const language = user?.settings?.voiceLanguage || "en-IN";

  useEffect(() => {
    // Photos are not kept; only the text of the conversation.
    sessionStorage.setItem(STORE, JSON.stringify(messages.map(({ imageUrl: _photo, ...m }) => m)));
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, thinking]);

  const send = async ({ message, image }) => {
    const history = messages
      .filter((m) => m.content)
      .map((m) => ({ role: m.role, content: m.content }))
      .slice(-8);

    setMessages((list) => [
      ...list,
      { role: "user", content: message || "Please read this prescription.", imageUrl: image ? URL.createObjectURL(image) : null },
    ]);
    setThinking(true);

    const form = new FormData();
    form.append("message", message);
    form.append("history", JSON.stringify(history));
    if (image) form.append("prescription", image);

    try {
      const result = await svc.ask(elderId, form);
      setMessages((list) => [...list, { role: "assistant", content: result.reply, result }]);
    } catch (e) {
      setMessages((list) => [
        ...list,
        {
          role: "assistant",
          content: e.offline
            ? "I need the internet to answer. Your medicines and reminders still work offline."
            : e.message,
        },
      ]);
    } finally {
      setThinking(false);
    }
  };

  const draftApproved = async () => {
    await refreshEverything();
    toast({ message: "Schedule saved. Reminders are set on this phone.", tone: "success" });
  };

  return (
    <div className="assistant-page">
      <section className="welcome-section compact">
        <div>
          <p className="eyebrow">AI ASSISTANT</p>
          <h1>Ask about your medicines</h1>
          <p className="muted-text">
            Type, speak, or send a photo of your prescription. I can explain it and suggest a simple
            schedule for you to check.
          </p>
        </div>
      </section>

      <div className="chat-window" aria-live="polite">
        {messages.length === 0 && (
          <div className="chat-welcome">
            <Bot size={34} />
            <p>Try one of these:</p>
            <div className="prompt-chips">
              {SUGGESTED_PROMPTS.map((p) => (
                <button key={p} className="filter-chip" onClick={() => send({ message: p })} disabled={thinking}>
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <ChatMessage key={i} message={m} language={language} onDraftDone={draftApproved} />
        ))}

        {thinking && (
          <div className="chat-bubble assistant thinking">
            <span className="dots" aria-label="Thinking">
              <i /><i /><i />
            </span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <ChatInput onSend={send} disabled={thinking} language={language} startWithVoice={params.get("voice") === "1"} />

      <p className="safety-note">
        <ShieldCheck size={16} /> MediOne helps you organise medicines. It is not a doctor and cannot check
        if medicines are safe together. Ask your doctor or pharmacist before changing anything.
        {messages.length > 0 && (
          <button className="link-button" onClick={() => setMessages([])}>
            Start a new chat
          </button>
        )}
      </p>
    </div>
  );
}

export default Assistant;
