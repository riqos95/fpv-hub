import {
  isAcceptedPostVideo,
  POST_MEDIA_LIMITS,
  scaleToFit,
  THUMBNAIL_LIMITS,
  videoExtension,
  videoNeedsCompression,
  videoTargetBitrate,
} from "@fpv/core";
import { encodeWithin, type EncodedImage } from "./media";

export type PreparedVideo = {
  blob: Blob;
  type: string;
  ext: string;
  width: number | null;
  height: number | null;
  /** true: plik został zmniejszony na urządzeniu. */
  compressed: boolean;
  /** Klatka z filmu jako miniaturka (WebP/JPEG, maks. 640 px); null, gdy nie udało się jej odczytać. */
  poster: EncodedImage | null;
};

type Mediabunny = typeof import("mediabunny");
type VideoTrack = NonNullable<Awaited<ReturnType<InstanceType<Mediabunny["Input"]>["getPrimaryVideoTrack"]>>>;

/** Klatka z ok. 1 s filmu (FPV: pierwsze klatki bywają czarne albo z OSD startu) zapisana jak miniatura zdjęcia. */
async function grabPoster(mb: Mediabunny, track: VideoTrack, duration: number): Promise<EncodedImage | null> {
  try {
    const size = scaleToFit(track.displayWidth, track.displayHeight, THUMBNAIL_LIMITS.maxSide);
    const sink = new mb.CanvasSink(track, { width: even(size.width), height: even(size.height), fit: "contain", poolSize: 1 });
    const start = await track.getFirstTimestamp();
    const offset = Number.isFinite(duration) && duration > 0 ? Math.min(1, duration / 3) : 0;
    const frame = (await sink.getCanvas(start + offset)) ?? (await sink.getCanvas(start));
    if (!frame) return null;
    const canvas = document.createElement("canvas");
    canvas.width = frame.canvas.width;
    canvas.height = frame.canvas.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(frame.canvas, 0, 0);
    return await encodeWithin(canvas, THUMBNAIL_LIMITS.quality, THUMBNAIL_LIMITS.maxUploadBytes);
  } catch {
    return null;
  }
}

/** Błąd z kluczem i18n, który formularz pokazuje użytkownikowi. */
class VideoError extends Error {}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

function originalIfAllowed(
  file: File,
  width: number | null,
  height: number | null,
  poster: EncodedImage | null,
): PreparedVideo | null {
  const ext = videoExtension(file.type);
  if (!ext || !isAcceptedPostVideo(file.type) || file.size > POST_MEDIA_LIMITS.videoMaxBytes) return null;
  return { blob: file, type: file.type, ext, width, height, compressed: false, poster };
}

/**
 * Przygotowuje film do wysyłki: sprawdza długość i — gdy plik jest duży albo w wysokiej rozdzielczości —
 * zmniejsza go w przeglądarce (WebCodecs, sprzętowy koder urządzenia) do MP4: maks. 1280 px, 30 kl./s,
 * bitrate dobrany tak, by całość zmieściła się w ~18 MB. Na serwer trafia tylko mniejszy plik.
 * Gdy przeglądarka nie umie zmniejszyć filmu, wysyła oryginał, o ile mieści się w limicie bucketu (20 MB).
 */
export async function prepareVideo(file: File, onProgress: (fraction: number) => void): Promise<PreparedVideo> {
  const mb = await import("mediabunny");
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  let width: number | null = null;
  let height: number | null = null;
  let poster: EncodedImage | null = null;
  try {
    const duration = await input.computeDuration();
    if (duration > POST_MEDIA_LIMITS.videoMaxSeconds) throw new VideoError("community.errors.videoTooLong");
    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack) throw new Error("no video track");
    width = videoTrack.displayWidth;
    height = videoTrack.displayHeight;
    poster = await grabPoster(mb, videoTrack, duration);

    if (!videoNeedsCompression(file.size, width, height)) {
      const original = originalIfAllowed(file, width, height, poster);
      if (original) return original;
    }

    const audioTrack = await input.getPrimaryAudioTrack();
    const audioCodec = audioTrack
      ? await mb.getFirstEncodableAudioCodec(["aac", "opus"], {
          numberOfChannels: Math.min(2, audioTrack.numberOfChannels),
          sampleRate: 48000,
          quality: new mb.Quality({ bitrate: POST_MEDIA_LIMITS.videoAudioBitrate }),
        })
      : null;
    const baseBitrate = videoTargetBitrate(duration, POST_MEDIA_LIMITS.videoTargetBytes, !!audioCodec);
    if (!baseBitrate) throw new VideoError("community.errors.videoTooLong");

    const size = scaleToFit(width, height, POST_MEDIA_LIMITS.videoMaxSide);
    const outW = even(size.width);
    const outH = even(size.height);
    const stats = await videoTrack.computePacketStats(120).catch(() => null);
    const fps = stats && Number.isFinite(stats.averagePacketRate) ? stats.averagePacketRate : 0;
    const frameRate = fps > POST_MEDIA_LIMITS.videoMaxFps + 1 ? POST_MEDIA_LIMITS.videoMaxFps : undefined;

    const videoCodec = await mb.getFirstEncodableVideoCodec(["avc", "vp9", "av1"], {
      width: outW,
      height: outH,
      quality: new mb.Quality({ bitrate: baseBitrate }),
    });
    if (!videoCodec) throw new Error("no encoder");

    // Druga próba z niższym bitrate, gdyby koder przekroczył cel.
    for (const factor of [1, 0.65]) {
      const output = new mb.Output({
        format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }),
        target: new mb.BufferTarget(),
      });
      const conversion = await mb.Conversion.init({
        input,
        output,
        tracks: "primary",
        showWarnings: false,
        video: {
          width: outW,
          height: outH,
          fit: "contain",
          codec: videoCodec,
          quality: new mb.Quality({ bitrate: Math.floor(baseBitrate * factor) }),
          frameRate,
          forceTranscode: true,
        },
        audio: audioCodec
          ? {
              codec: audioCodec,
              numberOfChannels: Math.min(2, audioTrack!.numberOfChannels),
              sampleRate: 48000,
              quality: new mb.Quality({ bitrate: POST_MEDIA_LIMITS.videoAudioBitrate }),
              forceTranscode: true,
            }
          : { discard: true },
      });
      if (!conversion.isValid || conversion.discardedTracks.some((d) => d.track.isVideoTrack())) {
        throw new Error("conversion invalid");
      }
      conversion.onProgress = (p) => onProgress(Math.min(1, Math.max(0, p)));
      await conversion.execute();
      const buffer = output.target.buffer;
      if (!buffer) throw new Error("empty output");
      const blob = new Blob([buffer], { type: "video/mp4" });
      if (blob.size <= POST_MEDIA_LIMITS.videoMaxBytes) {
        // Mały film, który po kompresji urósł: zostaje oryginał.
        if (file.size <= blob.size) {
          const original = originalIfAllowed(file, width, height, poster);
          if (original) return original;
        }
        return { blob, type: "video/mp4", ext: "mp4", width: outW, height: outH, compressed: true, poster };
      }
    }
    throw new Error("output too large");
  } catch (err) {
    if (err instanceof VideoError) throw new Error(err.message);
    const original = originalIfAllowed(file, width, height, poster);
    if (original) return original;
    throw new Error("community.errors.videoCompress");
  } finally {
    input.dispose();
  }
}
