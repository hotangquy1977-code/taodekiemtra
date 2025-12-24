
export enum CognitiveLevel {
  KNOW = "Biết",
  UNDERSTAND = "Hiểu",
  APPLY = "Vận dụng"
}

export enum QuestionType {
  MULTIPLE_CHOICE = "Trắc nghiệm nhiều lựa chọn",
  TRUE_FALSE = "Trắc nghiệm Đúng/Sai",
  SHORT_ANSWER = "Trả lời ngắn",
  ESSAY = "Tự luận"
}

export interface ExamPart {
  topic: string;
  requirement: string;
  type: QuestionType;
  level: CognitiveLevel;
  count: number;
}

export interface MatrixData {
  title?: string;
  parts: ExamPart[];
}

export interface Question {
  id: string;
  type: QuestionType;
  level: CognitiveLevel;
  topic: string;
  context: string;
  questionText: string;
  options?: string[]; // For Multiple Choice
  subQuestions?: { // For True/False
    a: string;
    b: string;
    c: string;
    d: string;
  };
  answer: string;
  rubric?: string; // For Essay
}

export interface ExamResult {
  matrix: MatrixData;
  questions: Question[];
}

export interface SavedExam {
  id: string;
  timestamp: number;
  title: string;
  matrixData: MatrixData;
  questions: Question[];
}
