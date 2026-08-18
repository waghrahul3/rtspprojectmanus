import Hls from "hls.js";
import { Aperture, LoaderCircle, MonitorPlay } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function HlsPreview({ manifestUrl, status, name, showControls = true }: { manifestUrl: string | null; status: "idle" | "connecting" | "live" | "error"; name: string; showControls?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playbackError, setPlaybackError] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !manifestUrl) return;
    setPlaybackError(false);
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = manifestUrl;
      return;
    }
    if (!Hls.isSupported()) {
      setPlaybackError(true);
      return;
    }
    const hls = new Hls({ lowLatencyMode: true, backBufferLength: 30 });
    hls.loadSource(manifestUrl);
    hls.attachMedia(video);
    hls.on(Hls.Events.ERROR, (_, data) => {
      if (data.fatal) setPlaybackError(true);
    });
    return () => hls.destroy();
  }, [manifestUrl]);

  if (status === "live" && manifestUrl && !playbackError) {
    return <video ref={videoRef} className="h-full w-full object-cover" autoPlay muted playsInline controls={showControls} controlsList={showControls ? undefined : "nodownload noremoteplayback"} disablePictureInPicture={!showControls} aria-label={`Live preview for ${name}`} />;
  }

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_35%,rgba(43,183,163,0.16),transparent_32%),linear-gradient(145deg,#111c24,#0a1117)] text-center">
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:18px_18px]" />
      <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] shadow-2xl">
        {status === "connecting" ? <LoaderCircle className="h-5 w-5 animate-spin text-emerald-300" /> : status === "error" ? <Aperture className="h-5 w-5 text-rose-300" /> : <MonitorPlay className="h-5 w-5 text-slate-300" />}
      </div>
      <p className="relative mt-3 text-sm font-medium text-slate-100">{status === "connecting" ? "Negotiating stream" : status === "error" ? "Preview unavailable" : "Preview ready when streaming"}</p>
      <p className="relative mt-1 max-w-[16rem] text-xs leading-5 text-slate-400">{playbackError ? "Your browser could not initialize this HLS stream." : "RTSP stays private; only protected HLS reaches this player."}</p>
    </div>
  );
}
