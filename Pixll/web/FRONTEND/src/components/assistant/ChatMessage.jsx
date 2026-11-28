import { Volume2, AlertTriangle, Info, CircleHelp, ShieldAlert, MessageSquareText, HeartPulse, Stethoscope } from "lucide-react";
import DraftReview from "./DraftReview";
import { readAloud } from "../../services/native/speech";

const CONFIDENCE = {
  clear: { label: "Clear", tone: "good" },
  uncertain: { label: "Not sure", tone: "warn" },
  unreadable: { label: "Can't read", tone: "bad" },
  not_available: { label: "Not written", tone: "muted" },
};

const WARNING_ICON = {
  urgent_symptom: ShieldAlert,
  potential_interaction_review: AlertTriangle,
  prescription_uncertainty: CircleHelp,
};

function ExtractedMedicines({ medicines }) {
  if (!medicines?.length) return null;
  return (
    <div className="ai-block">
      <h4>What I could read</h4>
      <ul className="extracted">
        {medicines.map((m, i) => {
          const c = CONFIDENCE[m.confidence] ?? CONFIDENCE.uncertain;
          return (
            <li key={`${m.name}-${i}`}>
              <div className="extracted-head">
                <strong>
                  {m.name || "Unknown name"} {m.strength && <span className="strength">{m.strength}</span>}
                </strong>
                <span className={`chip ${c.tone}`}>{c.label}</span>
              </div>
              <p>{[m.dosage, m.frequency, m.timing, m.duration].filter(Boolean).join(" · ") || "No dose details written."}</p>
              {m.sourceEvidence && <p className="evidence">Written as: “{m.sourceEvidence}”</p>}
            </li>
          );
        })}
      </ul>
      <p className="muted-text small">Please check these against your paper prescription.</p>
    </div>
  );
}

function Warnings({ warnings }) {
  if (!warnings?.length) return null;
  return (
    <div className="ai-block">
      <h4>Please note</h4>
      <ul className="warnings">
        {warnings.map((w, i) => {
          const Icon = WARNING_ICON[w.category] ?? Info;
          return (
            <li key={i} className={w.category === "urgent_symptom" ? "urgent" : ""}>
              <Icon size={18} aria-hidden="true" />
              <div>
                <p>{w.message}</p>
                {w.recommendedAction && <p className="muted-text">{w.recommendedAction}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// The reply laid out as: what we understood, what may help, when to see a doctor.
function AnswerSections({ sections }) {
  return (
    <div className="answer">
      <div className="answer-part">
        <h4>
          <MessageSquareText size={17} aria-hidden="true" /> What I understood
        </h4>
        <p>{sections.summary}</p>
      </div>
      {sections.care.length > 0 && (
        <div className="answer-part">
          <h4>
            <HeartPulse size={17} aria-hidden="true" /> What may help
          </h4>
          <ul>
            {sections.care.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {sections.doctor.length > 0 && (
        <div className="answer-part doctor">
          <h4>
            <Stethoscope size={17} aria-hidden="true" /> See a doctor if
          </h4>
          <ul>
            {sections.doctor.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {sections.more.length > 0 && <p className="reply">{sections.more.join("\n")}</p>}
    </div>
  );
}

function ChatMessage({ message, language, onDraftDone }) {
  if (message.role === "user") {
    return (
      <div className="chat-bubble user">
        {message.imageUrl && <img src={message.imageUrl} alt="Prescription you sent" className="sent-image" />}
        {message.content && <p>{message.content}</p>}
      </div>
    );
  }

  const r = message.result;
  const s = r?.sections;
  return (
    <div className="chat-bubble assistant">
      {s ? <AnswerSections sections={s} /> : <p className="reply">{message.content}</p>}
      <button className="read-aloud" onClick={() => readAloud(message.content, language)}>
        <Volume2 size={16} /> Read aloud
      </button>

      {r && (
        <>
          <ExtractedMedicines medicines={r.medicines} />
          <Warnings warnings={r.warnings} />
          {r.missingInformation?.length > 0 && (
            <div className="ai-block">
              <h4>I still need to know</h4>
              <ul className="missing">
                {r.missingInformation.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          {r.draft && <DraftReview draft={r.draft} onDone={onDraftDone} />}
        </>
      )}
    </div>
  );
}

export default ChatMessage;
