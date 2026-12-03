import { useEffect, useRef, useState } from "react";
import { websocketUrl } from "./api.js";
const SILENCE_MS = Math.max(300, Number(import.meta.env.VITE_VOICE_SILENCE_MS) || 1200);
const VAD_THRESHOLD = Math.max(0.001, Number(import.meta.env.VITE_VOICE_VAD_THRESHOLD) || 0.02);
const MAX_RECORDING_MS = 60000;

function stopTracks(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

export default function VoiceCapture({ language, onLanguageChange, onTranscript, onVoiceState }) {
  const [phase, setPhase] = useState("idle");
  const [captureMode, setCaptureMode] = useState("auto");
  const [error, setError] = useState("");
  const [autoStopAvailable, setAutoStopAvailable] = useState(true);
  const socketRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const audioContextRef = useRef(null);
  const animationFrameRef = useRef(null);
  const maximumDurationRef = useRef(null);
  const speechDetectedRef = useRef(false);
  const lastSoundAtRef = useRef(0);
  const finishRequestedRef = useRef(false);
  const pttHeldRef = useRef(false);
  const phaseRef = useRef(phase);

  function updatePhase(nextPhase) {
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
    onVoiceState(nextPhase);
  }

  function releaseCapture() {
    window.clearTimeout(maximumDurationRef.current);
    if (animationFrameRef.current != null) {
      window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    stopTracks(streamRef.current);
    streamRef.current = null;
    const context = audioContextRef.current;
    audioContextRef.current = null;
    if (context && context.state !== "closed") {
      context.close().catch(() => {});
    }
    recorderRef.current = null;
  }

  function stopAndTranscribe() {
    if (finishRequestedRef.current) return;
    finishRequestedRef.current = true;
    window.clearTimeout(maximumDurationRef.current);
    if (animationFrameRef.current != null) {
      window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") {
      recorder.stop();
    } else {
      releaseCapture();
      socketRef.current?.close();
      updatePhase("idle");
    }
  }

  function failCapture(message) {
    setError(message);
    releaseCapture();
    const socket = socketRef.current;
    socketRef.current = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
    updatePhase("error");
  }

  function monitorSilence(analyser) {
    const samples = new Float32Array(analyser.fftSize);
    const check = () => {
      if (finishRequestedRef.current) return;
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      const rms = Math.sqrt(sum / samples.length);
      const now = performance.now();
      if (rms >= VAD_THRESHOLD) {
        speechDetectedRef.current = true;
        lastSoundAtRef.current = now;
      }
      if (speechDetectedRef.current && now - lastSoundAtRef.current >= SILENCE_MS) {
        stopAndTranscribe();
        return;
      }
      animationFrameRef.current = window.requestAnimationFrame(check);
    };
    animationFrameRef.current = window.requestAnimationFrame(check);
  }

  async function startCapture() {
    setError("");
    if (!/^(?:[a-z]{2,3}(?:-[a-z0-9]{2,8})?|auto)$/i.test(language.trim())) {
      failCapture("Enter a language code such as en, hi, ta, or auto.");
      return;
    }
    updatePhase("requesting");
    finishRequestedRef.current = false;
    speechDetectedRef.current = false;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        throw new Error("Microphone recording is not supported by this browser. Try a current version of Chrome, Edge, or Firefox.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const socketUrl = websocketUrl("/ws/voice");
      const socket = new WebSocket(socketUrl);
      socketRef.current = socket;

      await new Promise((resolve, reject) => {
        socket.onopen = resolve;
        socket.onerror = () => reject(new Error("Could not connect to local transcription. Check that the backend is running."));
      });
      const ready = new Promise((resolve, reject) => {
        socket.onmessage = (event) => {
          let data;
          try {
            data = JSON.parse(event.data);
          } catch {
            reject(new Error("The transcription service returned an unreadable response."));
            return;
          }
          if (data.type === "ready") {
            resolve();
          } else if (data.type === "error") {
            const messageText = data.message || "Transcription service error.";
            if (phaseRef.current === "listening" || phaseRef.current === "transcribing") {
              failCapture(messageText);
            } else {
              reject(new Error(messageText));
            }
          } else if (data.type === "transcript") {
            updatePhase("idle");
            if (data.text?.trim()) {
              onTranscript(data);
            } else {
              setError("No speech was recognized. Try speaking closer to the microphone.");
            }
            socket.close();
            socketRef.current = null;
          }
        };
        socket.onclose = () => {
          if (phaseRef.current === "listening" || phaseRef.current === "transcribing") {
            failCapture("Transcription connection closed before a result was received.");
          }
        };
        socket.send(JSON.stringify({ type: "start", language: language.trim() || "auto" }));
      });

      await ready;
      if (socket.readyState !== WebSocket.OPEN) {
        throw new Error("The transcription connection closed before recording started.");
      }

      const preferredMimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]
        .find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = preferredMimeType
        ? new MediaRecorder(stream, { mimeType: preferredMimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size && socket.readyState === WebSocket.OPEN) socket.send(event.data);
      };
      recorder.onerror = () => failCapture("The browser could not record microphone audio.");
      recorder.onstop = () => {
        releaseCapture();
        if (socket.readyState === WebSocket.OPEN) {
          updatePhase("transcribing");
          socket.send(JSON.stringify({ type: "stop" }));
        } else {
          failCapture("Transcription connection closed while recording.");
        }
      };
      recorder.start(250);

      if (captureMode === "auto") {
        try {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (!AudioContextClass) throw new Error("Audio level monitoring is unavailable.");
          const audioContext = new AudioContextClass();
          audioContextRef.current = audioContext;
          const analyser = audioContext.createAnalyser();
          analyser.fftSize = 1024;
          audioContext.createMediaStreamSource(stream).connect(analyser);
          await audioContext.resume();
          setAutoStopAvailable(true);
          lastSoundAtRef.current = performance.now();
          monitorSilence(analyser);
        } catch {
          setAutoStopAvailable(false);
        }
      }

      updatePhase("listening");
      maximumDurationRef.current = window.setTimeout(stopAndTranscribe, MAX_RECORDING_MS);
      if (captureMode === "ptt" && !pttHeldRef.current) stopAndTranscribe();
    } catch (captureError) {
      if (captureError.name === "NotAllowedError" || captureError.name === "PermissionDeniedError") {
        failCapture("Microphone access was denied. Allow microphone access in your browser settings, then try again.");
      } else if (captureError.name === "NotFoundError" || captureError.name === "DevicesNotFoundError") {
        failCapture("No microphone was found. Connect a microphone and try again.");
      } else {
        failCapture(captureError.message || "Could not start microphone capture.");
      }
    }
  }

  useEffect(() => () => {
    window.clearTimeout(maximumDurationRef.current);
    if (animationFrameRef.current != null) window.cancelAnimationFrame(animationFrameRef.current);
    stopTracks(streamRef.current);
    const context = audioContextRef.current;
    if (context && context.state !== "closed") context.close().catch(() => {});
    const socket = socketRef.current;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
  }, []);

  const active = phase === "listening";
  const disabled = phase === "requesting" || phase === "transcribing";
  const label = {
    idle: "Mic",
    requesting: "Connecting…",
    listening: captureMode === "ptt" ? "Release to transcribe" : "Stop & transcribe",
    transcribing: "Transcribing…",
    error: "Try mic again",
  }[phase];

  return (
    <div className="voice-capture-control">
      <div className="voice-mode-switch" role="group" aria-label="Recording mode">
        <button type="button" aria-pressed={captureMode === "auto"} disabled={active || disabled} onClick={() => setCaptureMode("auto")}>Auto-stop</button>
        <button type="button" aria-pressed={captureMode === "ptt"} disabled={active || disabled} onClick={() => setCaptureMode("ptt")}>Push-to-talk</button>
      </div>
      <label className="voice-language">
        <span className="sr-only">Transcription language</span>
        <input
          aria-label="Transcription language code"
          value={language}
          onChange={(event) => onLanguageChange(event.target.value)}
          maxLength={16}
          title="Language code: en, hi, ta, or auto"
          disabled={active || disabled}
        />
      </label>
      <button
        type="button"
        className={`mic-button ${active ? "is-listening" : ""}`}
        disabled={disabled}
        aria-pressed={active}
        aria-label={active ? "Stop recording and transcribe" : "Start microphone recording"}
        title={active ? "Recording; stops after silence or on click" : "Record locally; audio is transcribed on this backend"}
        onPointerDown={(event) => {
          if (captureMode === "ptt") {
            event.preventDefault();
            pttHeldRef.current = true;
            if (!disabled && !active) startCapture();
          }
        }}
        onPointerUp={() => {
          if (captureMode === "ptt") {
            pttHeldRef.current = false;
            if (active) stopAndTranscribe();
          }
        }}
        onPointerLeave={() => {
          if (captureMode === "ptt") {
            pttHeldRef.current = false;
            if (active) stopAndTranscribe();
          }
        }}
        onKeyDown={(event) => {
          if (captureMode === "ptt" && (event.key === " " || event.key === "Enter")) {
            event.preventDefault();
            pttHeldRef.current = true;
            if (!disabled && !active) startCapture();
          }
        }}
        onKeyUp={(event) => {
          if (captureMode === "ptt" && (event.key === " " || event.key === "Enter")) {
            event.preventDefault();
            pttHeldRef.current = false;
            if (active) stopAndTranscribe();
          }
        }}
        onClick={() => {
          if (captureMode !== "ptt") {
            if (active) stopAndTranscribe();
            else if (!disabled) startCapture();
          }
        }}
      >
        {label}
      </button>
      <span className={`voice-capture-state ${active ? "is-active" : ""}`} role="status" aria-live="polite">
        {active ? `MIC ACTIVE${captureMode === "ptt" ? " · HOLD" : autoStopAvailable ? " · AUTO-STOP" : " · CLICK TO STOP"}` : phase === "transcribing" ? "TRANSCRIBING LOCALLY" : ""}
      </span>
      <small className="voice-privacy-note">Audio is held in memory and sent to the configured backend; this feature does not save it.</small>
      {error && <span className="voice-capture-error" role="alert">{error}</span>}
    </div>
  );
}
