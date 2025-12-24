
import { GoogleGenAI, Type } from "@google/genai";
import { MatrixData, Question, QuestionType, CognitiveLevel } from "./types";

const MODEL_NAME = 'gemini-3-flash-preview';

export async function analyzeMatrixImage(fileData: { data: string, mimeType: string, name: string, text?: string }): Promise<MatrixData> {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const prompt = `
    Phân tích nội dung ma trận và bảng đặc tả đề kiểm tra này.
    Hãy trích xuất thông tin chi tiết về cấu trúc đề thi bao gồm:
    1. Chủ đề/Chương (topic)
    2. Yêu cầu cần đạt (requirement)
    3. Dạng thức câu hỏi (Trắc nghiệm nhiều lựa chọn, Trắc nghiệm Đúng/Sai, Trả lời ngắn, Tự luận)
    4. Mức độ tư duy (Biết, Hiểu, Vận dụng)
    5. Số lượng câu hỏi (Lưu ý: Với Đúng/Sai, số lượng này là số LỆNH HỎI/Ý NHỎ).

    Lưu ý quan trọng về Dạng thức:
    - "Trắc nghiệm nhiều lựa chọn"
    - "Trắc nghiệm Đúng/Sai"
    - "Trả lời ngắn"
    - "Tự luận"

    Trả về kết quả dưới định dạng JSON chính xác.
  `;

  const parts: any[] = [{ text: prompt }];

  if (fileData.text) {
    parts.push({ text: `Nội dung văn bản: ${fileData.text}` });
  } else {
    parts.push({ 
      inlineData: { 
        data: fileData.data.split(',')[1], 
        mimeType: fileData.mimeType 
      } 
    });
  }

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [{ parts }],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          parts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                topic: { type: Type.STRING },
                requirement: { type: Type.STRING },
                type: { type: Type.STRING, enum: Object.values(QuestionType) },
                level: { type: Type.STRING, enum: Object.values(CognitiveLevel) },
                count: { type: Type.NUMBER }
              },
              required: ["topic", "requirement", "type", "level", "count"]
            }
          }
        },
        required: ["parts"]
      }
    }
  });

  try {
    return JSON.parse(response.text || "{}");
  } catch (e) {
    throw new Error("Không thể phân tích dữ liệu. Vui lòng kiểm tra lại tệp tin.");
  }
}

export async function generateExamFromMatrix(matrix: MatrixData): Promise<Question[]> {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const prompt = `
    Dựa trên ma trận sau, hãy tạo bộ câu hỏi chi tiết bám sát đặc tả và các quy tắc chuyên môn nghiêm ngặt của Bộ GD&ĐT (định dạng đề 2025).
    Ma trận: ${JSON.stringify(matrix)}

    QUY TẮC GOM NHÓM VÀ SỐ LƯỢNG (CỰC KỲ QUAN TRỌNG):
    1. TRẮC NGHIỆM ĐÚNG/SAI (PHẦN II): 
       - Trong ma trận, "count" của loại này là số LỆNH HỎI (ý a, b, c, d).
       - BẮT BUỘC gom 4 lệnh hỏi vào 1 câu hỏi duy nhất (có chung bối cảnh).
       - Ví dụ: Nếu ma trận ghi 8 lệnh Đúng/Sai -> Bạn phải tạo ra CHÍNH XÁC 2 câu hỏi (mỗi câu có subQuestions a, b, c, d).
       - Ví dụ: Nếu ma trận ghi 12 lệnh Đúng/Sai -> Bạn phải tạo ra CHÍNH XÁC 3 câu hỏi.
       - Tuyệt đối không để lẻ lệnh hỏi. Mỗi Question object loại này PHẢI có đủ 4 ý a, b, c, d.

    2. BỐI CẢNH CÂU HỎI: Mọi câu hỏi phải có bối cảnh (context) thực tế hoặc khoa học. Không đặt câu hỏi lý thuyết suông.
    
    3. TRẮC NGHIỆM TRẢ LỜI NGẮN (PHẦN III):
       - Đáp án PHẢI là số (nguyên hoặc thập phân). Dùng dấu phẩy cho số thập phân (VD: 1,5). Không kèm đơn vị hay chữ cái.

    4. ĐÁP ÁN PHẦN II (ĐÚNG/SAI):
       - Ghi rõ định dạng: "a: Đúng, b: Sai, c: Đúng, d: Sai" trong trường answer.

    Trả về danh sách các Question object dưới định dạng JSON.
  `;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [{ text: prompt }],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            type: { type: Type.STRING, enum: Object.values(QuestionType) },
            level: { type: Type.STRING, enum: Object.values(CognitiveLevel) },
            topic: { type: Type.STRING },
            context: { type: Type.STRING },
            questionText: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING }, description: "4 phương án cho Trắc nghiệm nhiều lựa chọn" },
            subQuestions: {
              type: Type.OBJECT,
              properties: {
                a: { type: Type.STRING },
                b: { type: Type.STRING },
                c: { type: Type.STRING },
                d: { type: Type.STRING }
              },
              description: "Bắt buộc cho Đúng/Sai"
            },
            answer: { type: Type.STRING },
            rubric: { type: Type.STRING, description: "Hướng dẫn chấm/Giải thích" }
          },
          required: ["id", "type", "level", "topic", "context", "questionText", "answer"]
        }
      }
    }
  });

  try {
    return JSON.parse(response.text || "[]");
  } catch (e) {
    throw new Error("Lỗi khi soạn thảo đề thi. AI không thể định dạng đúng yêu cầu. Vui lòng thử lại.");
  }
}
