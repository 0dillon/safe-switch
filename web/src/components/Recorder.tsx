"use client";

import { useEffect, useRef, useState } from "react";

const LIMIT_SECONDS = { audio: 120, video: 60 };

/** Records a voice or video note in the browser. The recording is only uploaded after encryption. */
export function Recorder({ kind, onChange }: { kind: "audio" | "video"; onChange: (blob: Blob | null) => void }) {
  const [recording, setRecording] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const preview = useRef<HTMLVideoElement>(null);

  useEffect(
    () => () => {
      const r = recorder.current;
      if (r && r.state !== "inactive") r.stop();
      r?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  async function start() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: kind === "video" ? { width: 480, height: 360 } : false,
      });
      if (preview.current) preview.current.srcObject = stream;
      const chunks: Blob[] = [];
      const r = new MediaRecorder(stream, { videoBitsPerSecond: 500_000, audioBitsPerSecond: 64_000 });
      const stopTimer = setTimeout(() => r.state === "recording" && r.stop(), LIMIT_SECONDS[kind] * 1000);
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        clearTimeout(stopTimer);
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: r.mimeType });
        setUrl(URL.createObjectURL(blob));
        setRecording(false);
        onChange(blob);
      };
      recorder.current = r;
      r.start();
      setUrl(null);
      onChange(null);
      setRecording(true);
    } catch (e) {
      setError(`Can't record: ${(e as Error).message}`);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {recording ? (
          <button type="button" className="btn-danger" onClick={() => recorder.current?.stop()}>
            Stop recording
          </button>
        ) : (
          <button type="button" className="btn-ghost" onClick={start}>
            {kind === "audio" ? "Record voice note" : "Record short video"}
          </button>
        )}
        {url && !recording && <span className="text-xs font-medium text-emerald-700">Recorded</span>}
        <span className="text-xs text-neutral-500">max {LIMIT_SECONDS[kind]}s</span>
      </div>
      {kind === "video" && (
        <video ref={preview} autoPlay muted playsInline className={recording ? "w-64 border border-neutral-200" : "hidden"} />
      )}
      {url && (kind === "audio" ? <audio controls src={url} /> : <video controls src={url} className="w-64 border border-neutral-200" />)}
      {error && <p className="text-xs text-rose-700">{error}</p>}
    </div>
  );
}
