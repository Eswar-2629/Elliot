import { useCallback, useEffect, useRef, useState } from "react";
import { splitSpeechText, toSpeechText } from "./speechText.js";

const STORAGE_KEY = "elliot-voice-output-enabled";

function readPreference() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function chooseVoice(voices, language) {
  const wanted = language?.toLowerCase();
  if (!wanted || wanted === "auto") return voices.find((voice) => voice.default) || null;

  const matching = voices.filter((voice) => voice.lang.toLowerCase().startsWith(wanted));
  return matching.find((voice) => voice.localService) || matching[0] || null;
}

export default function useSpeechOutput() {
  const supported = typeof window !== "undefined"
    && "speechSynthesis" in window
    && "SpeechSynthesisUtterance" in window;
  const [enabled, setEnabled] = useState(() => (
    typeof window !== "undefined" ? readPreference() : false
  ));
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState("");
  const generationRef = useRef(0);
  const speakingRef = useRef(false);
  const onStateRef = useRef(null);

  const setActive = useCallback((active) => {
    speakingRef.current = active;
    setSpeaking(active);
  }, []);

  const stop = useCallback(() => {
    generationRef.current += 1;
    if (supported) window.speechSynthesis.cancel();
    if (speakingRef.current) onStateRef.current?.("interrupted");
    setActive(false);
  }, [setActive, supported]);

  const speak = useCallback((markdown, language, onState) => {
    if (!supported || !enabled) return;

    const text = toSpeechText(markdown);
    const chunks = splitSpeechText(text);
    if (chunks.length === 0) return;

    stop();
    setError("");
    onStateRef.current = onState;
    const generation = generationRef.current;
    const synthesis = window.speechSynthesis;
    const voices = synthesis.getVoices();
    const voice = chooseVoice(voices, language);
    let index = 0;
    let announcedStart = false;

    const speakNext = () => {
      if (generation !== generationRef.current || index >= chunks.length) {
        if (generation === generationRef.current) {
          setActive(false);
          onStateRef.current?.("ended");
        }
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.lang = language && language.toLowerCase() !== "auto" ? language : "en-US";
      if (voice) utterance.voice = voice;
      utterance.onstart = () => {
        if (generation !== generationRef.current) return;
        setActive(true);
        if (!announcedStart) {
          announcedStart = true;
          onStateRef.current?.("started");
        }
      };
      utterance.onend = () => {
        if (generation !== generationRef.current) return;
        index += 1;
        speakNext();
      };
      utterance.onerror = (event) => {
        if (generation !== generationRef.current) return;
        setActive(false);
        if (event.error === "canceled" || event.error === "interrupted") {
          onStateRef.current?.("ended");
          return;
        }
        setError("Speech playback failed. Check your browser or operating-system voice settings.");
        onStateRef.current?.("error");
      };

      try {
        synthesis.speak(utterance);
      } catch {
        setActive(false);
        setError("Speech playback could not start in this browser.");
        onStateRef.current?.("error");
      }
    };

    speakNext();
  }, [enabled, setActive, stop, supported]);

  const toggle = useCallback(() => {
    if (!supported) return;
    setError("");
    if (enabled) {
      stop();
      setEnabled(false);
    } else {
      setEnabled(true);
    }
  }, [enabled, stop, supported]);

  useEffect(() => {
    if (!supported) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch {
      setError("Voice output works for this session, but its preference could not be saved.");
    }
  }, [enabled, supported]);

  useEffect(() => {
    if (!supported) return undefined;
    const interruptWhenHidden = () => {
      if (document.visibilityState === "hidden") stop();
    };
    document.addEventListener("visibilitychange", interruptWhenHidden);
    return () => document.removeEventListener("visibilitychange", interruptWhenHidden);
  }, [stop, supported]);

  useEffect(() => {
    const interruptWithEscape = (event) => {
      if (event.key === "Escape" && speakingRef.current) {
        event.preventDefault();
        stop();
      }
    };
    window.addEventListener("keydown", interruptWithEscape);
    return () => window.removeEventListener("keydown", interruptWithEscape);
  }, [stop]);

  useEffect(() => () => {
    generationRef.current += 1;
    if (supported) window.speechSynthesis.cancel();
  }, [supported]);

  return { supported, enabled, speaking, error, speak, stop, toggle };
}
