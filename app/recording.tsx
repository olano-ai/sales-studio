"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Video,
  Mic,
  Upload,
  Square,
  Play,
  Check,
  FileText,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Trash2,
  ShieldCheck,
  MessageSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { Picker, Field, Busy, Badge, Empty, Confirm, type Mutate } from "./ui";
import { SlideCard } from "./preparation";
import {
  clock,
  type State,
  type Lead,
  type Prep,
  type Session,
} from "@/lib/types";
// The Web Speech API is not in TypeScript's DOM library yet; this is the part
// of it the live captions use.
type Recogniser = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult:
    | ((event: {
        resultIndex: number;
        results: SpeechRecognitionResultList;
      }) => void)
    | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recogniser;
  webkitSpeechRecognition?: new () => Recogniser;
};
export default function Recording({
  state,
  mutate,
  initialPrep,
  initialLead,
  initialSession,
  onActive,
}: {
  state: State;
  mutate: Mutate;
  initialPrep: string;
  initialLead: string;
  initialSession: string;
  onActive: (v: boolean) => void;
}) {
  const leads = state.records.filter((r) => r.kind === "lead") as Lead[],
    preps = state.records.filter((r) => r.kind === "prep") as Prep[],
    sessions = state.records.filter((r) => r.kind === "session") as Session[];
  const [leadId, setLeadId] = useState(
      initialLead || preps.find((p) => p.id === initialPrep)?.leadId || "",
    ),
    [prepId, setPrepId] = useState(initialPrep),
    [mode, setMode] = useState<"practice" | "meeting">("practice"),
    [title, setTitle] = useState("My practice session"),
    [audioOnly, setAudioOnly] = useState(false),
    [consent, setConsent] = useState(false),
    [consentName, setConsentName] = useState(""),
    [aiConsent, setAiConsent] = useState(false),
    [liveText, setLiveText] = useState(false),
    [recording, setRecording] = useState(false),
    [duration, setDuration] = useState(0),
    [blob, setBlob] = useState<Blob | null>(null),
    [audioBlob, setAudioBlob] = useState<Blob | null>(null),
    [preview, setPreview] = useState(""),
    [busy, setBusy] = useState(false),
    [upload, setUpload] = useState(0),
    [selected, setSelected] = useState(initialSession),
    [slide, setSlide] = useState(0),
    [partial, setPartial] = useState(false),
    [level, setLevel] = useState(0),
    [captureId, setCaptureId] = useState(""),
    [capturedText, setCapturedText] = useState("");
  const video = useRef<HTMLVideoElement>(null),
    recorders = useRef<MediaRecorder[]>([]),
    streams = useRef<MediaStream[]>([]),
    chunks = useRef<Blob[]>([]),
    audioChunks = useRef<Blob[]>([]),
    started = useRef(0),
    timer = useRef<ReturnType<typeof setInterval> | null>(null),
    recognition = useRef<Recogniser | null>(null),
    segments = useRef<Session["segments"]>([]),
    marks = useRef<
      {
        slide: number;
        time: number;
      }[]
    >([]),
    audioContext = useRef<AudioContext | null>(null),
    transcript = useRef(""),
    durationRef = useRef(0),
    activeRef = useRef(false),
    partialRef = useRef(false),
    previewUrl = useRef(""),
    fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    onActive(recording || !!blob || busy);
    return () => onActive(false);
  }, [recording, blob, busy, onActive]);
  const prep = preps.find((p) => p.id === prepId),
    session = sessions.find((s) => s.id === selected);
  useEffect(
    () => () => {
      recorders.current.forEach((r) => {
        if (r.state !== "inactive") r.stop();
      });
      streams.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
      recognition.current?.stop();
      if (timer.current) clearInterval(timer.current);
      if (audioContext.current?.state !== "closed")
        void audioContext.current?.close();
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    },
    [],
  );
  // Sets or clears the recording that is waiting to be saved together with the
  // object URL that previews it, and releases the previous URL. Doing this in
  // the handlers that change the recording keeps the two in step without an
  // effect that sets state.
  function keep(next: Blob | null) {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = next ? URL.createObjectURL(next) : "";
    setBlob(next);
    setPreview(previewUrl.current);
  }
  const stopCapture = useCallback(() => {
    if (!activeRef.current) return;
    activeRef.current = false;
    durationRef.current = Math.round((Date.now() - started.current) / 1000);
    setDuration(durationRef.current);
    recorders.current.forEach((r) => {
      if (r.state !== "inactive") r.stop();
    });
    recognition.current?.stop();
    if (timer.current) clearInterval(timer.current);
    streams.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    if (audioContext.current?.state !== "closed")
      void audioContext.current?.close();
    setRecording(false);
    onActive(false);
    if (video.current) video.current.srcObject = null;
  }, [onActive]);
  useEffect(() => {
    function hidden() {
      if (document.hidden && activeRef.current) {
        partialRef.current = true;
        setPartial(true);
        stopCapture();
        toast(
          "Recording stopped when the page was hidden. Review the saved part before uploading.",
        );
      }
    }
    function unload(e: BeforeUnloadEvent) {
      if (activeRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("beforeunload", unload);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("beforeunload", unload);
    };
  }, [stopCapture]);
  async function newSession() {
    return mutate<Session>({
      action: "create_session",
      data: {
        leadId,
        prepId,
        title,
        mode,
        consent,
        consentName: mode === "practice" ? state.user.name : consentName,
        aiConsent,
      },
    });
  }
  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      toast.error(
        "This browser cannot record here. Upload a recording instead.",
      );
      return;
    }
    setBusy(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: audioOnly
          ? false
          : {
              width: { ideal: 1280 },
              height: { ideal: 720 },
              facingMode: "user",
            },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streams.current = [stream];
      const s = await newSession();
      setCaptureId(s.id);
      setSelected("");
      chunks.current = [];
      audioChunks.current = [];
      segments.current = [];
      marks.current = [{ slide: 0, time: 0 }];
      transcript.current = "";
      setCapturedText("");
      keep(null);
      setAudioBlob(null);
      partialRef.current = false;
      setPartial(false);
      setSlide(0);
      setDuration(0);
      const types = audioOnly
        ? ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"]
        : ["video/webm;codecs=vp8,opus", "video/mp4", "video/webm"];
      const mime = types.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = new MediaRecorder(stream, {
        ...(mime ? { mimeType: mime } : {}),
        videoBitsPerSecond: 650000,
        audioBitsPerSecond: 48000,
      });
      recorders.current = [recorder];
      let size = 0;
      recorder.ondataavailable = (e) => {
        if (e.data.size) {
          chunks.current.push(e.data);
          size += e.data.size;
          if (size > 100 * 1024 * 1024) {
            partialRef.current = true;
            setPartial(true);
            stopCapture();
          }
        }
      };
      recorder.onstop = () =>
        keep(
          new Blob(chunks.current, {
            type: recorder.mimeType || mime || "video/webm",
          }),
        );
      if (!audioOnly) {
        const audioStream = new MediaStream(
          stream.getAudioTracks().map((t) => t.clone()),
        );
        streams.current.push(audioStream);
        const audioMime = ["audio/webm;codecs=opus", "audio/mp4"].find((t) =>
          MediaRecorder.isTypeSupported(t),
        );
        if (audioMime) {
          const ar = new MediaRecorder(audioStream, {
            mimeType: audioMime,
            audioBitsPerSecond: 48000,
          });
          recorders.current.push(ar);
          ar.ondataavailable = (e) => {
            if (e.data.size) audioChunks.current.push(e.data);
          };
          ar.onstop = () =>
            setAudioBlob(new Blob(audioChunks.current, { type: ar.mimeType }));
          ar.start(1000);
        }
      }
      if (video.current) {
        video.current.srcObject = stream;
        video.current.muted = true;
        void video.current.play().catch(() => {});
      }
      started.current = Date.now();
      activeRef.current = true;
      onActive(true);
      setRecording(true);
      recorder.start(1000);
      try {
        const ac = new AudioContext();
        audioContext.current = ac;
        const analyser = ac.createAnalyser();
        analyser.fftSize = 256;
        ac.createMediaStreamSource(stream).connect(analyser);
        const levels = new Uint8Array(analyser.frequencyBinCount);
        timer.current = setInterval(() => {
          const elapsed = Math.floor((Date.now() - started.current) / 1000);
          durationRef.current = elapsed;
          setDuration(elapsed);
          analyser.getByteFrequencyData(levels);
          setLevel(
            Math.min(
              100,
              Math.round(
                (levels.reduce((a, x) => a + x, 0) / levels.length) * 2,
              ),
            ),
          );
          if (elapsed >= 1200) stopCapture();
        }, 250);
      } catch {
        timer.current = setInterval(() => {
          const t = Math.floor((Date.now() - started.current) / 1000);
          durationRef.current = t;
          setDuration(t);
          if (t >= 1200) stopCapture();
        }, 500);
      }
      if (liveText) {
        const SR =
          (window as SpeechWindow).SpeechRecognition ||
          (window as SpeechWindow).webkitSpeechRecognition;
        if (SR) {
          const sr = new SR();
          recognition.current = sr;
          sr.continuous = true;
          sr.interimResults = false;
          sr.lang = "en-SG";
          let previous = 0;
          sr.onresult = (event) => {
            for (let i = event.resultIndex; i < event.results.length; i++) {
              if (event.results[i].isFinal) {
                const text = event.results[i][0].transcript;
                const end = (Date.now() - started.current) / 1000;
                segments.current.push({ text, start: previous, end });
                previous = end;
                transcript.current += text + " ";
                setCapturedText(transcript.current);
              }
            }
          };
          sr.onerror = () =>
            toast(
              "Live captions are unavailable. Your recording is still running.",
            );
          sr.start();
        } else
          toast(
            "This browser does not support live captions. Add a transcript after recording.",
          );
      }
    } catch (error) {
      stopCapture();
      streams.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
      toast.error(
        error instanceof Error
          ? error.message
          : "Camera or microphone access was not granted.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function chooseFile(file: File) {
    if (file.size > 100 * 1024 * 1024) {
      toast.error("Choose a recording under 100MB.");
      return;
    }
    if (!/^(video|audio)\//.test(file.type)) {
      toast.error("Choose a video or audio file.");
      return;
    }
    transcript.current = "";
    segments.current = [];
    marks.current = [];
    durationRef.current = 0;
    setDuration(0);
    setCapturedText("");
    keep(file);
    setAudioBlob(null);
    setCaptureId("");
    setPartial(false);
    setSelected("");
    setTitle(file.name.replace(/\.[^.]+$/, "").slice(0, 150));
    const url = URL.createObjectURL(file);
    const media = document.createElement("video");
    media.preload = "metadata";
    media.src = url;
    media.onloadedmetadata = () => {
      const d = Number.isFinite(media.duration)
        ? Math.round(media.duration)
        : 0;
      setDuration(d);
      durationRef.current = d;
      URL.revokeObjectURL(url);
    };
    media.onerror = () => {
      URL.revokeObjectURL(url);
      toast(
        "We could not read the duration. You can still save the recording.",
      );
    };
  }
  async function uploadFile(
    recordId: string,
    file: Blob,
    channel: string,
    base: number,
    total: number,
  ) {
    const partSize = 4 * 1024 * 1024;
    let count = 0;
    for (let from = 0; from < file.size; from += partSize) {
      const slice = file.slice(from, Math.min(from + partSize, file.size));
      const r = await fetch(
        `/api/media/${recordId}?channel=${channel}&part=${count}`,
        {
          method: "PUT",
          headers: { "Content-Type": file.type || "video/webm" },
          body: slice,
        },
      );
      const result: { error?: string } = await r.json();
      if (!r.ok)
        throw new Error(
          result.error || "Upload interrupted. Try again from this tab.",
        );
      count++;
      setUpload(
        Math.round(
          ((base + Math.min(from + partSize, file.size)) / total) * 100,
        ),
      );
    }
    return count;
  }
  async function save() {
    setBusy(true);
    setUpload(0);
    try {
      let sid = captureId;
      if (!sid) {
        const s = await newSession();
        sid = s.id;
        setCaptureId(sid);
      }
      let videoParts = 0,
        audioParts = 0;
      if (blob) {
        const total = blob.size + (audioBlob?.size || 0);
        videoParts = await uploadFile(sid, blob, "video", 0, total);
        if (audioBlob)
          audioParts = await uploadFile(
            sid,
            audioBlob,
            "audio",
            blob.size,
            total,
          );
      }
      await mutate({
        action: "finish_session",
        id: sid,
        duration: blob ? durationRef.current || duration : 0,
        videoParts,
        audioParts,
        partial,
        slideMarks: blob ? marks.current : [],
      });
      if (blob && transcript.current.trim())
        await mutate({
          action: "save_transcript",
          id: sid,
          transcript: transcript.current,
          source: "live",
          segments: segments.current,
        });
      setSelected(sid);
      keep(null);
      setAudioBlob(null);
      setCaptureId("");
      transcript.current = "";
      segments.current = [];
      marks.current = [];
      setCapturedText("");
      setDuration(0);
      durationRef.current = 0;
      toast.success(
        "Session saved. Add or review the transcript to get coaching.",
      );
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Upload failed. Keep this tab open and retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  function moveSlide(n: number) {
    setSlide(n);
    if (recording)
      marks.current.push({
        slide: n,
        time: (Date.now() - started.current) / 1000,
      });
  }
  return (
    <div>
      <div className="page-heading">
        <div className="eyebrow">PRACTISE. REFLECT. IMPROVE.</div>
        <div className="heading-line">
          <div>
            <h1>
              {session
                ? "Every conversation teaches you something."
                : "Your next pitch, a little better."}
            </h1>
            <p>
              Record a practice or customer meeting. Keep the feedback with the
              conversation.
            </p>
          </div>
          {session && (
            <Button variant="outline" onClick={() => setSelected("")}>
              <Video size={16} />
              New session
            </Button>
          )}
        </div>
      </div>
      {session ? (
        <SessionReview
          key={session.id}
          session={session}
          state={state}
          mutate={mutate}
          close={() => setSelected("")}
        />
      ) : (
        <div className="record-layout">
          <section className="panel record-setup">
            <h2>Set up your session</h2>
            <Field label="Session type">
              <Picker
                label="Session type"
                value={mode}
                disabled={recording || !!captureId}
                onChange={(v) => {
                  setMode(v === "meeting" ? "meeting" : "practice");
                  setTitle(
                    v === "meeting"
                      ? "Customer meeting"
                      : "My practice session",
                  );
                }}
                options={[
                  { value: "practice", label: "Practice pitch" },
                  { value: "meeting", label: "Customer meeting" },
                ]}
              />
            </Field>
            <Field label="Lead or customer">
              <Picker
                disabled={recording || !!captureId}
                label="Lead or customer"
                value={leadId}
                onChange={(v) => {
                  setLeadId(v);
                  setPrepId("");
                }}
                options={[
                  {
                    value: "",
                    label:
                      mode === "meeting"
                        ? "Choose a customer"
                        : "General practice",
                  },
                  ...leads.map((l) => ({ value: l.id, label: l.name })),
                ]}
              />
            </Field>
            <Field label="Presentation">
              <Picker
                disabled={recording || !!captureId}
                label="Presentation"
                value={prepId}
                onChange={setPrepId}
                options={[
                  { value: "", label: "No presentation" },
                  ...preps
                    .filter((p) => p.leadId === leadId)
                    .map((p) => ({ value: p.id, label: p.title })),
                ]}
              />
            </Field>
            <Field label="Session name">
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={recording || !!captureId}
              />
            </Field>
            <label className="check-line">
              <Checkbox
                disabled={recording}
                checked={audioOnly}
                onCheckedChange={(v) => setAudioOnly(!!v)}
              />
              <span>Microphone only</span>
            </label>
            <label className="check-line">
              <Checkbox
                disabled={recording}
                checked={liveText}
                onCheckedChange={(v) => setLiveText(!!v)}
              />
              <span>Use browser live captions</span>
            </label>
            {liveText && (
              <p className="helper-text">
                Your browser may send audio to its speech service. Availability
                and timing vary.
              </p>
            )}
            <div className="consent-panel">
              <ShieldCheck size={18} />
              <strong>Before you record</strong>
              <label className="check-line">
                <Checkbox
                  checked={consent}
                  onCheckedChange={(v) => setConsent(!!v)}
                  disabled={recording || !!captureId}
                />
                <span>
                  {mode === "meeting"
                    ? "All participants agreed to recording and team review."
                    : "I agree to save this session for me and my team manager."}
                </span>
              </label>
              {mode === "meeting" && (
                <Field label="Participant names / permission reference">
                  <Input
                    value={consentName}
                    onChange={(e) => setConsentName(e.target.value)}
                    disabled={recording || !!captureId}
                    placeholder="Names and how permission was confirmed"
                  />
                </Field>
              )}
              <label className="check-line">
                <Checkbox
                  checked={aiConsent}
                  onCheckedChange={(v) => setAiConsent(!!v)}
                  disabled={recording || !!captureId}
                />
                <span>AI transcription and coaching are also permitted.</span>
              </label>
            </div>
            <p className="helper-text">
              Keep this page open while recording and uploading. This prototype
              records up to 20 minutes. Locking your phone can interrupt
              capture.
            </p>
          </section>
          <section className="capture-workspace">
            {prep && (
              <div className="record-slide">
                <SlideCard
                  slide={prep.slides[Math.min(slide, prep.slides.length - 1)]}
                  index={slide}
                  total={prep.slides.length}
                  customer={leads.find((l) => l.id === leadId)?.name || ""}
                />
                <div className="slide-controls">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={!slide}
                    onClick={() => moveSlide(slide - 1)}
                  >
                    <ChevronLeft />
                  </Button>
                  <span>
                    {slide + 1} / {prep.slides.length}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={slide >= prep.slides.length - 1}
                    onClick={() => moveSlide(slide + 1)}
                  >
                    <ChevronRight />
                  </Button>
                </div>
              </div>
            )}
            <div className={`camera-stage ${prep ? "compact" : ""}`}>
              <video
                ref={video}
                playsInline
                muted={recording}
                controls={!recording && !!preview}
                src={!recording && preview ? preview : undefined}
                className={recording || preview ? "" : "hidden"}
              />
              {!recording && !preview && (
                <div className="camera-placeholder">
                  <div>
                    {audioOnly ? <Mic size={32} /> : <Video size={32} />}
                  </div>
                  <h3>Your space to practise.</h3>
                  <p>Take a breath. You don&apos;t need to get it perfect.</p>
                  <span>Your camera starts only when you choose Record.</span>
                </div>
              )}
              {recording && audioOnly && (
                <div className="camera-placeholder">
                  <Mic size={40} />
                  <h3>Recording your voice</h3>
                </div>
              )}
              {recording && (
                <div className="record-indicator">
                  <span />
                  REC {clock(duration)}
                </div>
              )}
            </div>
            <div className="recorder-controls">
              <div className="mic-level">
                <Mic size={16} />
                <Progress
                  value={recording ? level : 0}
                  aria-label="Microphone volume"
                />
                <span>{clock(duration)}</span>
              </div>
              <div className="flex gap-2">
                {recording ? (
                  <Button className="stop-button" onClick={stopCapture}>
                    <Square size={15} />
                    Stop recording
                  </Button>
                ) : (
                  <>
                    <input
                      ref={fileInput}
                      type="file"
                      accept="video/mp4,video/webm,audio/*"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.[0])
                          void chooseFile(e.target.files[0]);
                      }}
                    />
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => fileInput.current?.click()}
                    >
                      <Upload size={16} />
                      Upload
                    </Button>
                    <Busy
                      busy={busy}
                      disabled={
                        !consent ||
                        !title.trim() ||
                        (mode === "meeting" &&
                          (!leadId || !consentName.trim())) ||
                        !!blob
                      }
                      onClick={() => void start()}
                    >
                      <span className="record-dot" />
                      Record
                    </Busy>
                  </>
                )}
              </div>
            </div>
            {blob && (
              <div className="save-recording">
                <div>
                  <Badge tone={partial ? "orange" : "green"}>
                    {partial ? "Interrupted recording" : "Ready to save"}
                  </Badge>
                  <p>
                    {clock(duration)} · {(blob.size / 1024 / 1024).toFixed(1)}{" "}
                    MB. Review it, then save your session.
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      keep(null);
                      setAudioBlob(null);
                      setCaptureId("");
                      setDuration(0);
                      transcript.current = "";
                      setCapturedText("");
                      toast(
                        "Unsaved recording discarded. Any draft session can be removed from history.",
                      );
                    }}
                  >
                    Discard recording
                  </Button>
                </div>
                <Busy
                  busy={busy}
                  disabled={
                    !consent ||
                    (mode === "meeting" && (!leadId || !consentName.trim()))
                  }
                  onClick={() => void save()}
                >
                  <Upload size={16} />
                  {busy ? `Saving ${upload}%` : "Save session"}
                </Busy>
              </div>
            )}
            {busy && upload > 0 && (
              <Progress value={upload} aria-label="Recording upload progress" />
            )}
            {capturedText && (
              <div className="live-transcript">
                <span className="eyebrow">LIVE CAPTIONS</span>
                <p>{capturedText}</p>
              </div>
            )}
            <div className="transcript-fallback">
              <FileText size={17} />
              <div>
                <strong>Already have the spoken text?</strong>
                <p>
                  Save a notes-only session, paste the transcript, and review
                  your conversation.
                </p>
              </div>
              <Button
                variant="ghost"
                disabled={
                  busy ||
                  recording ||
                  !!blob ||
                  !consent ||
                  (mode === "meeting" && (!leadId || !consentName.trim()))
                }
                onClick={() => void save()}
              >
                Use a transcript
                <ChevronRight size={16} />
              </Button>
            </div>
          </section>
        </div>
      )}
      <div className="section-heading lower">
        <h2>Session history</h2>
        <span>{sessions.length} saved sessions</span>
      </div>
      <div className="session-grid">
        {sessions.map((s) => (
          <button
            className={`session-card ${selected === s.id ? "selected" : ""}`}
            onClick={() => {
              if (recording || blob || busy) {
                toast(
                  "Save or discard the current recording before opening another session.",
                );
                return;
              }
              setSelected(s.id);
            }}
            key={s.id}
          >
            <div className="flex items-center justify-between">
              <span className="session-type-icon">
                {s.mode === "meeting" ? (
                  <MessageSquare size={18} />
                ) : (
                  <Video size={18} />
                )}
              </span>
              <Badge
                tone={
                  s.example
                    ? "neutral"
                    : s.mode === "meeting"
                      ? "green"
                      : "orange"
                }
              >
                {s.example
                  ? "Example"
                  : s.mode === "meeting"
                    ? "Meeting"
                    : "Practice"}
              </Badge>
            </div>
            <h3>{s.title}</h3>
            <p>
              {leads.find((l) => l.id === s.leadId)?.name || "General practice"}
            </p>
            <footer>
              <span>
                {new Date(s.createdAt).toLocaleDateString("en-SG", {
                  day: "numeric",
                  month: "short",
                })}{" "}
                · {clock(s.duration)}
              </span>
              <strong>
                {s.report?.score !== null && s.report
                  ? `${s.report.score}/100`
                  : "Not reviewed"}
              </strong>
            </footer>
          </button>
        ))}
      </div>
    </div>
  );
}
function SessionReview({
  session,
  state,
  mutate,
  close,
}: {
  session: Session;
  state: State;
  mutate: Mutate;
  close: () => void;
}) {
  const [text, setText] = useState(session.transcript),
    [savedText, setSavedText] = useState(session.transcript),
    [notes, setNotes] = useState(session.notes),
    [busy, setBusy] = useState(false),
    [comment, setComment] = useState("");
  const player = useRef<HTMLVideoElement>(null);
  const report = session.report;
  // When the saved transcript changes (a save, or a new transcription), show it
  // in the editor. Comparing while rendering, rather than in an effect, means
  // the editor never paints the previous text against the new transcript.
  if (savedText !== session.transcript) {
    setSavedText(session.transcript);
    setText(session.transcript);
  }
  async function act(body: Record<string, unknown>, ai = false) {
    setBusy(true);
    try {
      await mutate(body, ai);
    } finally {
      setBusy(false);
    }
  }
  const changed = text !== session.transcript;
  return (
    <div className="review-layout">
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <Badge tone={session.mode === "meeting" ? "green" : "orange"}>
              {session.mode === "meeting" ? "Customer meeting" : "Practice"}
            </Badge>
            {session.example && <Badge>Fictional example</Badge>}
          </div>
          <Confirm
            title="Delete this session?"
            description="This removes the recording, transcript, and report. This cannot be undone."
            trigger={
              <Button variant="ghost" size="sm">
                <Trash2 size={16} />
                Delete
              </Button>
            }
            onConfirm={() => {
              void mutate({ action: "delete_session", id: session.id }).then(
                close,
              );
            }}
          />
        </div>
        <h2 className="session-title">{session.title}</h2>
        {session.hasMedia && session.consent ? (
          <video
            ref={player}
            controls
            playsInline
            preload="metadata"
            src={`/api/media/${session.id}`}
            className="review-video"
          />
        ) : (
          <div className="no-media">
            <FileText size={27} />
            <p>
              {session.example
                ? "Example transcript. No real recording."
                : !session.consent
                  ? "Recording permission was withdrawn."
                  : "Transcript-only session"}
            </p>
          </div>
        )}
        <Tabs defaultValue="transcript">
          <TabsList variant="line">
            <TabsTrigger value="transcript">Transcript</TabsTrigger>
            <TabsTrigger value="notes">Meeting notes</TabsTrigger>
            <TabsTrigger value="coach">Team feedback</TabsTrigger>
          </TabsList>
          <TabsContent value="transcript">
            <div className="panel transcript-panel">
              <div className="section-heading">
                <h3>What was said</h3>
                <Badge>
                  {session.transcriptSource === "provider"
                    ? "Transcribed"
                    : session.transcriptSource === "live"
                      ? "Browser captions"
                      : session.example
                        ? "Example"
                        : "Manual transcript"}
                </Badge>
              </div>
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={12}
                placeholder="Paste the words spoken in this session. Keep speaker labels if more than one person spoke."
              />
              <p className="helper-text">
                Correct the text before reviewing it. Saving changes clears the
                previous rating.
              </p>
              <div className="flex flex-wrap gap-2">
                <Busy
                  busy={busy}
                  disabled={!changed}
                  onClick={() =>
                    void act({
                      action: "save_transcript",
                      id: session.id,
                      revision: session.revision,
                      transcript: text,
                      source: "manual",
                    })
                  }
                >
                  Save transcript
                </Busy>
                {state.aiEnabled && session.hasMedia && (
                  <Busy
                    busy={busy}
                    variant="outline"
                    disabled={!session.aiConsent || !session.consent}
                    onClick={() =>
                      void act({ action: "transcribe", id: session.id }, true)
                    }
                  >
                    <Sparkles size={15} />
                    Transcribe recording
                  </Busy>
                )}
              </div>
              {state.aiEnabled &&
                session.hasMedia &&
                session.segments.length > 0 && (
                  <p className="helper-text transcribe-warning">
                    Transcribing the recording replaces this text, removes its
                    timed moments and clears the current review.
                  </p>
                )}
            </div>
          </TabsContent>
          <TabsContent value="notes">
            <div className="panel">
              <Field label="Questions, decisions, and agreed next steps">
                <Textarea
                  rows={10}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </Field>
              <Busy
                busy={busy}
                onClick={() =>
                  void act({
                    action: "session_note",
                    id: session.id,
                    notes,
                    revision: session.revision,
                  })
                }
              >
                Save notes
              </Busy>
            </div>
          </TabsContent>
          <TabsContent value="coach">
            <div className="panel">
              {session.reviews.length ? (
                session.reviews.map((r, i) => (
                  <div className="coach-comment" key={i}>
                    <strong>{r.author}</strong>
                    <small>{new Date(r.date).toLocaleDateString()}</small>
                    <p>{r.text}</p>
                  </div>
                ))
              ) : (
                <p className="muted">
                  Your manager can leave specific feedback here.
                </p>
              )}
              {state.user.role === "manager" && (
                <>
                  <Textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    rows={3}
                    placeholder="One thing that worked, and one thing to practise..."
                    className="mt-4"
                  />
                  <Busy
                    busy={busy}
                    disabled={!comment.trim()}
                    onClick={() =>
                      void act({
                        action: "coach_comment",
                        id: session.id,
                        text: comment,
                      }).then(() => setComment(""))
                    }
                    className="mt-3"
                  >
                    Add coaching note
                  </Busy>
                </>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </section>
      <aside className="panel feedback-panel">
        <div className="section-heading">
          <h2>Your coaching review</h2>
          <Sparkles size={18} />
        </div>
        <div className="flex flex-wrap gap-2 mb-4">
          <Busy
            busy={busy}
            disabled={!session.transcript.trim() || changed || !session.consent}
            onClick={() => void act({ action: "analyse", id: session.id })}
          >
            Review transcript
          </Busy>
          {state.aiEnabled && (
            <Busy
              busy={busy}
              variant="outline"
              disabled={
                !session.aiConsent ||
                changed ||
                !session.transcript.trim() ||
                !session.consent
              }
              onClick={() =>
                void act({ action: "coach", id: session.id }, true)
              }
            >
              AI coach
            </Busy>
          )}
        </div>
        {changed && (
          <p className="notice-text">
            Save your transcript before generating a new review.
          </p>
        )}
        {report ? (
          <>
            <div className="score-summary">
              <div className="score-number">
                {report.score ?? "--"}
                <small>/100</small>
              </div>
              <div>
                <strong>
                  {report.method === "example"
                    ? "Example score"
                    : report.method === "ai"
                      ? "AI coaching estimate"
                      : "Conversation checklist"}
                </strong>
                <p>
                  {report.method === "checklist"
                    ? "Five phrase checks, with room for your judgement."
                    : "Review the evidence, then choose what to practise."}
                </p>
              </div>
            </div>
            <p className="report-summary">{report.summary}</p>
            <div className="dimension-list">
              {report.dimensions.map((d) => (
                <div key={d.label}>
                  <div>
                    <span>{d.label}</span>
                    <strong>{d.score}</strong>
                  </div>
                  <Progress value={d.score} />
                  <p>{d.reason}</p>
                </div>
              ))}
            </div>
            <div className="feedback-block strengths">
              <h3>
                <Check size={17} />
                Keep doing this
              </h3>
              {report.strengths.length ? (
                report.strengths.map((s, i) => <p key={i}>{s}</p>)
              ) : (
                <p>Your next attempt will give us more to work with.</p>
              )}
            </div>
            <div className="feedback-block">
              <h3>
                <ArrowIcon />
                Try this next
              </h3>
              {report.improvements.map((s, i) => (
                <p key={i}>
                  <span>{i + 1}</span>
                  {s}
                </p>
              ))}
            </div>
            {report.annotations.length > 0 && (
              <div className="annotation-list">
                <h3>Moments to review</h3>
                {report.annotations.map((a, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      if (player.current) {
                        player.current.currentTime = a.start;
                        void player.current.play();
                      }
                    }}
                  >
                    <span>{clock(a.start)}</span>
                    <div>
                      <strong>{a.label}</strong>
                      <p>“{a.quote}”</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
            <div className="speech-stats">
              <div>
                <strong>{report.wordCount}</strong>
                <small>Words</small>
              </div>
              <div>
                <strong>{report.wpm ?? "--"}</strong>
                <small>Est. words/min</small>
              </div>
              <div>
                <strong>{report.questionCount}</strong>
                <small>Questions</small>
              </div>
            </div>
            <details className="report-limits">
              <summary>How to read this rating</summary>
              {report.limitations.map((l, i) => (
                <p key={i}>{l}</p>
              ))}
            </details>
          </>
        ) : (
          <Empty
            icon={<FileText size={29} />}
            heading="Feedback starts with the words."
            text="Add a transcript and review it for a practical rating and specific suggestions. The recording remains available for you and your manager."
          />
        )}
        {!state.aiEnabled && (
          <p className="helper-text">
            Checklist reviews work now. Automatic transcription and AI coaching
            need the workspace AI connection.
          </p>
        )}
        {session.consent && !session.example && (
          <Confirm
            title="Withdraw processing permission?"
            description="This blocks playback and new analysis and removes the current report. Delete the session separately to remove the saved files."
            trigger={
              <Button size="sm" variant="ghost" className="mt-4">
                Withdraw recording permission
              </Button>
            }
            onConfirm={() =>
              void act({ action: "withdraw_session", id: session.id })
            }
          />
        )}
      </aside>
    </div>
  );
}
function ArrowIcon() {
  return <Play size={14} />;
}
