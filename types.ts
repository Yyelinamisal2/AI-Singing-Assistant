export interface User {
  id: number;
  name: string;
  email: string;
  voiceGoal: string;
  createdAt: string;
}

export interface DetectedNote {
  note: string;
  count: number;
  avgHz: number;
}

export interface UnstableSection {
  startSec: number;
  endSec: number;
  issue: string;
}

export interface PitchContourPoint {
  timeSec: number;
  hz: number | null;
  note: string | null;
  cents: number | null;
  rmsDb: number;
}

export interface CoachFeedback {
  headline: string;
  summary: string;
  encouragement: string;
  strengths: string[];
  improvements: string[];
  practiceSuggestions: string[];
  dailyExercises: Array<{
    id: string;
    name: string;
    reason: string;
  }>;
}

export interface VocalAnalysis {
  id: number;
  userId: number;
  title: string;
  sourceType: 'recording' | 'upload' | 'sample';
  durationSec: number;
  overallScore: number;
  pitchConsistencyScore: number;
  volumeScore: number;
  stabilityScore: number;
  lowestNote: string;
  highestNote: string;
  lowestHz: number;
  highestHz: number;
  vocalRange: string;
  avgRmsDb: number;
  detectedNotes: DetectedNote[];
  unstableSections: UnstableSection[];
  waveform: number[];
  pitchContour: PitchContourPoint[];
  coachFeedback: CoachFeedback;
  createdAt: string;
}

export interface AnalysisSummaryItem {
  id: number;
  title: string;
  sourceType: string;
  durationSec: number;
  overallScore: number;
  pitchConsistencyScore: number;
  stabilityScore: number;
  volumeScore: number;
  vocalRange: string;
  lowestNote: string;
  highestNote: string;
  avgRmsDb: number;
  createdAt: string;
}

export interface PracticeSessionItem {
  id: number;
  exerciseId: string;
  exerciseName: string;
  durationSec: number;
  completedAt: string;
}

export interface ProgressSummary {
  totalAnalyses: number;
  totalPracticeSessions: number;
  totalPracticeSeconds: number;
  bestScore: number;
  latestScore: number;
  averageScore: number;
  improvementDelta: number;
  completedExerciseIds: string[];
  history: AnalysisSummaryItem[];
  recentPractice: PracticeSessionItem[];
}

export interface ExerciseDefinition {
  id: string;
  name: string;
  focus: string;
  recommendedSec: number;
  instructions: string[];
  referenceNotes?: Array<{ label: string; hz: number }>;
}
