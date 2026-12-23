"use client";

import jsQR from "jsqr";
import { useEffect, useEffectEvent, useRef } from "react";

const EVERY = 150;
const SIDE = 640; // enough detail to read a code, small enough for an old phone

/** Explains why the camera can't be used, and what to do about it. */
function reason(e: unknown) {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "The camera is blocked. Allow it in your browser's site settings, then open this again.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera was found on this device.";
  if (name === "NotReadableError") return "Another app is using the camera. Close it, then open this again.";
  return "The camera couldn't start.";
}

/** The camera, reporting every QR code it sees. Nothing is recorded or sent anywhere. */
export function ScanCamera({ paused, onRead, onError }: { paused: boolean; onRead: (text: string) => void; onError: (why: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const read = useEffectEvent((text: string) => { if (!paused) onRead(text); });
  const fail = useEffectEvent(onError);
  const idle = useEffectEvent(() => paused);

  useEffect(() => {
    const view = video.current;
    if (!view) return;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const look = () => {
      if (idle() || !view.videoWidth) return;
      const scale = Math.min(1, SIDE / Math.max(view.videoWidth, view.videoHeight));
      canvas.width = Math.round(view.videoWidth * scale);
      canvas.height = Math.round(view.videoHeight * scale);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(view, 0, 0, canvas.width, canvas.height);
      const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" });
      if (code?.data) read(code.data);
    };
    const start = async () => {
      // Browsers hide the camera completely on pages that aren't https or localhost
      if (!navigator.mediaDevices?.getUserMedia) return fail("The camera only works on a secure (https) address.");
      try {
        const opened = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } } });
        if (stopped) return opened.getTracks().forEach((t) => t.stop());
        stream = opened;
        view.srcObject = opened;
        timer = setInterval(look, EVERY);
        await view.play();
      } catch (e) {
        if (!stopped) fail(reason(e));
      }
    };
    void start();
    return () => {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return <video ref={video} muted playsInline aria-label="Camera view" className="h-full w-full object-cover" />;
}
