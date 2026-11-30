export type Section =
  | "summary"
  | "transcript"
  | "decisions"
  | "action_items"
  | "open_questions"
  | "speakers";

export interface Meeting {
  id: string;
  filename: string;
  duration_seconds: number;
  uploaded_at: string;
  processed_at: string | null;
  processing_duration_s: number | null;
  status: string;
}

export interface Segment {
  id: string;
  speaker: string;
  start_time: number;
  end_time: number;
  text: string;
  is_edited: boolean;
}

export interface Summary {
  text: string;
  is_edited: boolean;
}

export interface Decision {
  id: string;
  text: string;
  is_edited: boolean;
}

export interface ActionItem {
  id: string;
  task: string;
  owner: string | null;
  deadline: string | null;
  status: string;
  is_edited: boolean;
}

export interface OpenQuestion {
  id: string;
  text: string;
  is_resolved: boolean;
  is_edited: boolean;
}