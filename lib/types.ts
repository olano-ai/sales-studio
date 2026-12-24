export type View =
  | "today"
  | "leads"
  | "prepare"
  | "practice"
  | "followups"
  | "team"
  | "settings";
export type Member = {
  id: string;
  workspace_id: string;
  name: string;
  email: string;
  role: "manager" | "adviser";
  example: number;
};
export type Base = {
  id: string;
  memberId: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  example?: boolean;
};
export type Lead = Base & {
  kind: "lead";
  name: string;
  email: string;
  phone: string;
  age: number | null;
  income: number | null;
  budget: number | null;
  goals: string;
  existingCover: string;
  dependants: string;
  notes: string;
  stage: string;
  lastContact: string;
  nextMeeting: string;
  contactAllowed: boolean;
};
export type Slide = {
  title: string;
  subtitle?: string;
  bullets: string[];
  notes: string;
};
export type Prep = Base & {
  kind: "prep";
  leadId: string;
  title: string;
  goal: string;
  summary: string;
  questions: string[];
  slides: Slide[];
  missing: string[];
  method: "guided" | "ai";
  reviewed: boolean;
  productIds: string[];
};
export type Annotation = {
  start: number;
  end: number;
  label: string;
  quote: string;
  suggestion: string;
  type: "strength" | "improve";
};
export type Coaching = {
  method: "checklist" | "ai" | "example";
  score: number | null;
  dimensions: {
    label: string;
    score: number;
    reason: string;
  }[];
  summary: string;
  strengths: string[];
  improvements: string[];
  annotations: Annotation[];
  wordCount: number;
  wpm: number | null;
  fillerCount: number;
  questionCount: number;
  limitations: string[];
};
export type Session = Base & {
  kind: "session";
  leadId: string;
  prepId: string;
  title: string;
  mode: "practice" | "meeting";
  duration: number;
  transcript: string;
  transcriptSource: "manual" | "live" | "provider" | "example";
  segments: {
    text: string;
    start: number;
    end: number;
  }[];
  report: Coaching | null;
  status: "draft" | "uploading" | "saved" | "partial";
  mediaType: string;
  hasMedia: boolean;
  hasAudio: boolean;
  consent: boolean;
  consentName: string;
  consentAt: string;
  aiConsent: boolean;
  slideMarks: {
    slide: number;
    time: number;
  }[];
  notes: string;
  reviews: {
    text: string;
    author: string;
    date: string;
  }[];
};
export type Evidence = {
  id: string;
  key: string;
  mime: string;
};
export type Task = Base & {
  kind: "task";
  leadId: string;
  title: string;
  due: string;
  status: "open" | "done";
  channel: "WhatsApp" | "Email" | "Call" | "Meeting";
  context: string;
  draft: string;
  sentAt: string;
  evidence?: Evidence[];
};
export type Product = Base & {
  kind: "product";
  title: string;
  provider: string;
  facts: string;
  source: string;
  reviewed: boolean;
};
export type RecordItem = Lead | Prep | Session | Task | Product;
export type Kind = RecordItem["kind"];
export type RecordOf<K extends Kind> = Extract<RecordItem, { kind: K }>;
export type State = {
  user: Member;
  workspace: {
    id: string;
    name: string;
  };
  members: Member[];
  records: RecordItem[];
  aiEnabled: boolean;
  /**
   * The signed-in account, on a server where Sales Studio signs people in
   * itself. Null where the host does that.
   */
  account: {
    email: string;
    name: string;
    owner: boolean;
    /** For the owner: ids of the members whose access has been removed. */
    noAccess: string[];
  } | null;
};
export const STAGES = [
  "New",
  "Contacted",
  "Meeting booked",
  "Presented",
  "Following up",
  "Won",
  "Lost",
];
export function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
}
export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
