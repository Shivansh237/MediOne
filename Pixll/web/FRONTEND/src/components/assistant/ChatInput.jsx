import { useEffect, useMemo, useRef, useState } from "react";
import { Send, Mic, Square, ImagePlus, X } from "lucide-react";
import { listen, voiceSupported } from "../../services/native/speech";

const MAX_MB = 5;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

function ChatInput({ onSend, disabled, language = "en-IN", startWithVoice = false }) {
  const [text, setText] = useState("");
  const [image, setImage] = useState(null);
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState("");
  const stopRef = useRef(null);
  const fileRef = useRef(null);
  const preview = useMemo(() => (image ? URL.createObjectURL(image) : null), [image]);

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const send = (message = text) => {
    if (disabled || (!message.trim() && !image)) return;
    onSend({ message: message.trim(), image });
    setText("");
    setImage(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const startVoice = async () => {
    setProblem("");
    try {
      setListening(true);
      stopRef.current = await listen({
        language,
        onText: (words, isFinal) => {
          setText(words);
          if (isFinal && words.trim()) {
            setListening(false);
            send(words);
          }
        },
        onEnd: () => setListening(false),
        onError: () => {
          setListening(false);
          setProblem("I couldn't hear that. Please try again, or type instead.");
        },
      });
    } catch (e) {
      setListening(false);
      setProblem(e.message);
    }
  };

  const stopVoice = () => {
    stopRef.current?.();
    setListening(false);
  };

  useEffect(() => {
    if (startWithVoice && voiceSupported()) startVoice();
    // only on first open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickImage = (file) => {
    setProblem("");
    if (!file) return;
    if (!TYPES.includes(file.type)) return setProblem("Please choose a JPG, PNG or WEBP photo.");
    if (file.size > MAX_MB * 1024 * 1024) return setProblem(`The photo must be smaller than ${MAX_MB} MB.`);
    setImage(file);
  };

  return (
    <div className="chat-input">
      {image && (
        <div className="image-preview">
          <img src={preview} alt="Prescription to send" />
          <span>{image.name}</span>
          <button onClick={() => setImage(null)} aria-label="Remove photo">
            <X size={16} />
          </button>
        </div>
      )}
      {listening && <p className="listening">Listening… speak now.</p>}
      {problem && <p className="field-error" role="alert">{problem}</p>}

      <form
        className="chat-input-row"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <label className="icon-button" title="Add a prescription photo">
          <ImagePlus size={22} />
          <span className="sr-only">Add a prescription photo</span>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            hidden
            onChange={(e) => pickImage(e.target.files?.[0])}
          />
        </label>

        <textarea
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={image ? "Add a note, or just send the photo" : "Type your question…"}
          aria-label="Your message"
          maxLength={3000}
        />

        {voiceSupported() &&
          (listening ? (
            <button type="button" className="icon-button recording" onClick={stopVoice} aria-label="Stop listening">
              <Square size={20} />
            </button>
          ) : (
            <button type="button" className="icon-button" onClick={startVoice} aria-label="Speak your question" disabled={disabled}>
              <Mic size={22} />
            </button>
          ))}

        <button type="submit" className="send-button" disabled={disabled || (!text.trim() && !image)} aria-label="Send">
          <Send size={20} />
        </button>
      </form>
    </div>
  );
}

export default ChatInput;
