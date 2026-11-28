import { SpeechRecognition } from '@capgo/capacitor-speech-recognition';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { isNative } from './platform';

// Voice input: the native plugin inside the app (the WebView has no speech
// API), the browser's Web Speech API on the website.
const WebSpeech =
  typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

export function voiceSupported() {
  return isNative || Boolean(WebSpeech);
}

// Starts listening. Calls onText(text, isFinal) as words come in.
// Returns a stop() function.
export async function listen({ language = 'en-IN', onText, onEnd, onError }) {
  if (isNative) {
    const { available } = await SpeechRecognition.available();
    if (!available) throw new Error('Voice input is not available on this phone.');
    const permission = await SpeechRecognition.requestPermissions();
    if (permission.speechRecognition !== 'granted') {
      throw new Error('Please allow microphone access to use voice.');
    }

    let latest = '';
    await SpeechRecognition.removeAllListeners();
    await SpeechRecognition.addListener('partialResults', ({ matches, accumulatedText }) => {
      latest = accumulatedText || matches?.[0] || latest;
      onText?.(latest, false);
    });
    await SpeechRecognition.addListener('listeningState', ({ state, status }) => {
      if (state === 'stopped' || status === 'stopped') {
        onText?.(latest, true);
        onEnd?.();
      }
    });
    await SpeechRecognition.addListener('error', (event) => onError?.(event));
    await SpeechRecognition.start({ language, partialResults: true, popup: false, addPunctuation: true });
    return () => SpeechRecognition.stop();
  }

  if (!WebSpeech) throw new Error('Voice input is not supported in this browser. Try Chrome.');
  const recognition = new WebSpeech();
  recognition.lang = language;
  recognition.interimResults = true;
  recognition.continuous = false;
  let latest = '';
  recognition.onresult = (event) => {
    latest = Array.from(event.results).map((r) => r[0].transcript).join(' ');
    const last = event.results[event.results.length - 1];
    onText?.(latest, last.isFinal);
  };
  recognition.onerror = (event) => onError?.(event);
  recognition.onend = () => onEnd?.();
  recognition.start();
  return () => recognition.stop();
}

export async function readAloud(text, language = 'en-IN') {
  if (!text) return;
  if (isNative) {
    await TextToSpeech.stop().catch(() => {});
    await TextToSpeech.speak({ text, lang: language, rate: 0.9 });
    return;
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  }
}

export function stopReading() {
  if (isNative) TextToSpeech.stop().catch(() => {});
  else if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}
