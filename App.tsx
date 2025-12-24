
import React, { useState, useRef, useEffect } from 'react';
import { 
  Upload, 
  FileText, 
  CheckCircle, 
  AlertCircle, 
  Loader2, 
  Download, 
  Eye, 
  Trash2, 
  ChevronRight, 
  File as FileIcon, 
  HelpCircle, 
  Award, 
  ClipboardList, 
  History, 
  Save, 
  Clock, 
  ExternalLink, 
  Search, 
  Printer,
  Table as TableIcon,
  BookOpen
} from 'lucide-react';
import { MatrixData, Question, QuestionType, CognitiveLevel, SavedExam } from './types';
import { analyzeMatrixImage, generateExamFromMatrix } from './geminiService';

const MAMMOTH_URL = "https://esm.sh/mammoth@1.6.0";
const STORAGE_KEY = "matrix2exam_history";

const App: React.FC = () => {
  const [fileData, setFileData] = useState<{ data: string, mimeType: string, name: string, text?: string } | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [matrixData, setMatrixData] = useState<MatrixData | null>(null);
  const [examQuestions, setExamQuestions] = useState<Question[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<SavedExam[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch (e) {
        console.error("Lỗi khi tải lịch sử:", e);
      }
    }
  }, []);

  const saveToHistory = (data: SavedExam[]) => {
    setHistory(data);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setError(null);
      setMatrixData(null);
      setExamQuestions(null);
      
      const mimeType = file.type;
      const isDocx = file.name.endsWith('.docx');

      if (isDocx) {
        try {
          const mammoth = await import(MAMMOTH_URL);
          const arrayBuffer = await file.arrayBuffer();
          const result = await mammoth.extractRawText({ arrayBuffer });
          setFileData({ 
            data: "", 
            mimeType: "text/plain", 
            name: file.name, 
            text: result.value 
          });
        } catch (err) {
          setError("Không thể đọc tệp .docx.");
        }
      } else {
        const reader = new FileReader();
        reader.onloadend = () => {
          setFileData({ 
            data: reader.result as string, 
            mimeType: mimeType || "application/octet-stream", 
            name: file.name 
          });
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const handleAnalyze = async () => {
    if (!fileData) return;
    setIsAnalyzing(true);
    setError(null);
    try {
      const result = await analyzeMatrixImage(fileData);
      setMatrixData(result);
    } catch (err: any) {
      setError(err.message || "Đã xảy ra lỗi khi phân tích.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleGenerateExam = async () => {
    if (!matrixData) return;
    setIsGenerating(true);
    setError(null);
    try {
      const questions = await generateExamFromMatrix(matrixData);
      setExamQuestions(questions);
    } catch (err: any) {
      setError(err.message || "Đã xảy ra lỗi khi soạn đề.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveExam = () => {
    if (!matrixData || !examQuestions) return;
    
    const newSavedExam: SavedExam = {
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      title: matrixData.parts[0]?.topic || "Đề thi không tên",
      matrixData,
      questions: examQuestions
    };

    const updatedHistory = [newSavedExam, ...history];
    saveToHistory(updatedHistory);
  };

  const deleteSavedExam = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = history.filter(item => item.id !== id);
    saveToHistory(updated);
  };

  const loadSavedExam = (exam: SavedExam) => {
    setMatrixData(exam.matrixData);
    setExamQuestions(exam.questions);
    setFileData(null); 
    setShowHistory(false);
  };

  const constructExamHTML = (isForPrint: boolean = false) => {
    if (!examQuestions) return "";
    
    const mc = examQuestions.filter(q => q.type === QuestionType.MULTIPLE_CHOICE);
    const tf = examQuestions.filter(q => q.type === QuestionType.TRUE_FALSE);
    const sa = examQuestions.filter(q => q.type === QuestionType.SHORT_ANSWER);
    const es = examQuestions.filter(q => q.type === QuestionType.ESSAY);

    let body = "";

    // Dòng chữ thương hiệu cho file Word
    body += `<div style='text-align: right; font-size: 10pt; font-weight: bold; margin-bottom: 20px; font-style: italic;'>ỨNG DỤNG CỦA THẦY HỒ CANG-THPT CHU VĂN AN</div>`;

    if (mc.length > 0) {
      body += `<div class='section-title'>PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn. Thí sinh trả lời từ câu 1 đến câu ${mc.length}. Mỗi câu hỏi thí sinh chỉ chọn một phương án.</div>`;
      mc.forEach((q, idx) => {
        body += `<div class='question'><strong>Câu ${idx + 1}.</strong> ${q.context ? q.context + ' ' : ''}${q.questionText}</div>`;
        if (q.options) {
          body += `<div class='options'>`;
          q.options.forEach((opt, oIdx) => {
            body += `<div class='option'>${String.fromCharCode(65 + oIdx)}. ${opt}</div>`;
          });
          body += `</div>`;
        }
      });
    }

    if (tf.length > 0) {
      body += `<div class='section-title'>PHẦN II. Câu trắc nghiệm đúng sai. Thí sinh trả lời từ câu 1 đến câu ${tf.length}. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.</div>`;
      tf.forEach((q, idx) => {
        body += `<div class='question'><strong>Câu ${idx + 1}.</strong> ${q.context ? q.context + ' ' : ''}${q.questionText}</div>`;
        if (q.subQuestions) {
          body += `<div class='sub-q'>a) ${q.subQuestions.a}</div>`;
          body += `<div class='sub-q'>b) ${q.subQuestions.b}</div>`;
          body += `<div class='sub-q'>c) ${q.subQuestions.c}</div>`;
          body += `<div class='sub-q'>d) ${q.subQuestions.d}</div>`;
        }
      });
    }

    if (sa.length > 0) {
      body += `<div class='section-title'>PHẦN III. Câu trắc nghiệm trả lời ngắn. Thí sinh trả lời từ câu 1 đến câu ${sa.length}.</div>`;
      sa.forEach((q, idx) => {
        body += `<div class='question'><strong>Câu ${idx + 1}.</strong> ${q.context ? q.context + ' ' : ''}${q.questionText}</div>`;
      });
    }

    if (es.length > 0) {
      body += `<div class='section-title'>PHẦN IV. Tự luận.</div>`;
      es.forEach((q, idx) => {
        body += `<div class='question'><strong>Câu ${idx + 1}.</strong> ${q.context ? q.context + ' ' : ''}${q.questionText}</div>`;
      });
    }

    const printStyles = isForPrint ? `
      @media print {
        @page { margin: 2cm; }
        body { font-size: 12pt; }
        .section-title { page-break-after: avoid; }
        .question { page-break-inside: avoid; }
      }
    ` : "";

    return `
      <html>
        <head>
          <meta charset='utf-8'>
          <title>Đề Kiểm Tra</title>
          <style>
            body { font-family: 'Times New Roman', Times, serif; line-height: 1.4; padding: ${isForPrint ? '0' : '40px'}; color: black; background: white; }
            h2 { text-align: center; text-transform: uppercase; margin-bottom: 5px; }
            .header-info { text-align: center; margin-bottom: 30px; }
            .section-title { font-weight: bold; margin-top: 25px; margin-bottom: 10px; text-align: justify; }
            .question { margin-top: 15px; margin-bottom: 10px; text-align: justify; }
            .options { display: flex; flex-wrap: wrap; margin-left: 20px; }
            .option { width: 48%; margin-bottom: 4px; }
            .sub-q { margin-left: 20px; margin-bottom: 2px; }
            ${printStyles}
          </style>
        </head>
        <body>
          <div class="header-info">
            <h2>ĐỀ KIỂM TRA ĐỊNH KỲ</h2>
            <p>Môn: ........................................... - Thời gian làm bài: 90 phút</p>
            <p>(Đề thi có ${examQuestions.length} câu lớn)</p>
          </div>
          ${body}
          <div style="margin-top: 40px; text-align: center; font-style: italic;">--- HẾT ---</div>
        </body>
      </html>
    `;
  };

  const handlePrintExam = () => {
    const html = constructExamHTML(true);
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
        printWindow.close();
      }, 500);
    }
  };

  const handleExportExam = () => {
    const html = constructExamHTML(false);
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = "De_Kiem_Tra.doc";
    link.click();
  };

  const handleExportAnswerKey = () => {
    if (!examQuestions) return;
    const header = `
      <html>
        <head>
          <meta charset='utf-8'>
          <style>
            body { font-family: 'Times New Roman', Times, serif; padding: 40px; color: black; background: white; }
            h2 { text-align: center; text-transform: uppercase; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
            th, td { border: 1px solid black; padding: 8px; text-align: center; }
            .section-title { font-weight: bold; margin-top: 20px; }
            .item { margin-bottom: 10px; }
          </style>
        </head>
        <body>
          <div style='text-align: right; font-size: 10pt; font-weight: bold; margin-bottom: 20px; font-style: italic;'>ỨNG DỤNG CỦA THẦY HỒ CANG-THPT CHU VĂN AN</div>
          <h2>ĐÁP ÁN ĐỀ KIỂM TRA</h2>
    `;

    let body = "";
    const mc = examQuestions.filter(q => q.type === QuestionType.MULTIPLE_CHOICE);
    const tf = examQuestions.filter(q => q.type === QuestionType.TRUE_FALSE);
    const sa = examQuestions.filter(q => q.type === QuestionType.SHORT_ANSWER);
    const es = examQuestions.filter(q => q.type === QuestionType.ESSAY);

    if (mc.length > 0) {
      body += `<div class='section-title'>PHẦN I (Trắc nghiệm nhiều lựa chọn)</div>`;
      body += `<table><tr><th>Câu</th><th>Đáp án</th></tr>`;
      mc.forEach((q, idx) => {
        body += `<tr><td>${idx + 1}</td><td>${q.answer}</td></tr>`;
      });
      body += `</table>`;
    }

    if (tf.length > 0) {
      body += `<div class='section-title'>PHẦN II (Trắc nghiệm Đúng/Sai)</div>`;
      tf.forEach((q, idx) => {
        body += `<tr><td>${idx + 1}</td><td>${q.answer}</td></tr>`;
      });
    }

    if (sa.length > 0) {
      body += `<div class='section-title'>PHẦN III (Trả lời ngắn)</div>`;
      sa.forEach((q, idx) => {
        body += `<div class='item'>Câu ${idx + 1}: ${q.answer}</div>`;
      });
    }

    if (es.length > 0) {
      body += `<div class='section-title'>PHẦN IV (Tự luận)</div>`;
      es.forEach((q, idx) => {
        body += `<div class='item'><strong>Câu ${idx + 1}:</strong><br>${q.rubric || q.answer}</div>`;
      });
    }

    const blob = new Blob(['\ufeff', header + body + "</body></html>"], { type: 'application/msword' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = "Dap_An.doc";
    link.click();
  };

  const resetAll = () => {
    setFileData(null);
    setMatrixData(null);
    setExamQuestions(null);
    setError(null);
  };

  return (
    <div className="min-h-screen text-white">
      <nav className="bg-hue-purple shadow-2xl px-6 py-4 flex flex-row items-center justify-between sticky top-0 z-50 border-b border-gold/30">
        <div className="flex items-center gap-3 shrink-0">
          <div className="bg-gold p-2 rounded-lg shadow-lg">
            <Award className="text-hue-purple w-5 h-5 md:w-6 md:h-6" />
          </div>
        </div>

        <div className="flex-1 text-center px-4 overflow-hidden">
          <h2 className="text-sm sm:text-lg md:text-xl lg:text-2xl font-black text-white uppercase tracking-normal drop-shadow-lg whitespace-nowrap overflow-hidden text-ellipsis leading-relaxed">
            THẦY HỒ CANG - GV HOÁ - THPT CHU VĂN AN
          </h2>
        </div>

        <div className="shrink-0">
          <button 
            onClick={() => setShowHistory(!showHistory)}
            className="flex items-center gap-2 px-3 py-2 md:px-4 md:py-2 bg-white/10 hover:bg-white/20 rounded-xl font-bold text-xs md:text-sm transition-all border border-white/10 whitespace-nowrap"
          >
            <History className="w-4 h-4 text-gold" />
            <span className="hidden sm:inline">Lịch sử đề thi</span>
          </button>
        </div>
      </nav>

      {showHistory && (
        <div className="fixed inset-0 z-[100] flex justify-end">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowHistory(false)}></div>
          <div className="relative w-full max-w-md h-full bg-[#1e293b] shadow-2xl border-l border-white/10 flex flex-col animate-in slide-in-from-right duration-300">
            <div className="p-6 border-b border-white/10 flex justify-between items-center">
              <h3 className="text-xl font-black flex items-center gap-3">
                <History className="text-gold" /> LỊCH SỬ ĐỀ THI
              </h3>
              <button onClick={() => setShowHistory(false)} className="p-2 hover:bg-white/10 rounded-full">
                <Trash2 className="w-5 h-5 text-white/50" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-military">
              {history.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center opacity-30 gap-4">
                  <Search className="w-16 h-16" />
                  <p className="font-bold uppercase tracking-widest text-sm">Chưa có đề thi nào được lưu</p>
                </div>
              ) : (
                history.map((exam) => (
                  <div 
                    key={exam.id}
                    onClick={() => loadSavedExam(exam)}
                    className="group bg-white/5 border border-white/10 p-5 rounded-2xl hover:bg-white/10 hover:border-gold/50 cursor-pointer transition-all relative"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-xs font-bold text-gold flex items-center gap-1 uppercase">
                        <Clock className="w-3 h-3" />
                        {new Date(exam.timestamp).toLocaleDateString('vi-VN')}
                      </span>
                      <button 
                        onClick={(e) => deleteSavedExam(exam.id, e)}
                        className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-royal-red rounded-lg text-white/50 hover:text-white transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <h4 className="font-bold text-white mb-2 line-clamp-1 group-hover:text-gold transition-colors">{exam.title}</h4>
                    <div className="flex gap-2">
                      <span className="text-[10px] bg-white/10 px-2 py-0.5 rounded text-white/70">{exam.questions.length} câu hỏi</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 py-10 space-y-10">
        <section className="text-center space-y-4">
          <h2 className="text-4xl font-black text-white drop-shadow-md uppercase tracking-tight">
            Hệ Thống Phân Tích & Soạn Đề Thông Minh
          </h2>
          <p className="text-white/90 max-w-3xl mx-auto text-lg leading-relaxed font-medium">
            Phân tích Ma Trận & Đặc Tả để tạo đề chuẩn cấu trúc Bộ GD&ĐT 2025.
          </p>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4 space-y-8">
            <div className="glass-panel p-8 rounded-3xl shadow-2xl space-y-6">
              <h3 className="text-xl font-bold text-gold flex items-center gap-3">
                <Upload className="w-6 h-6" /> Tải Ma Trận & Đặc Tả
              </h3>
              
              {!fileData ? (
                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-white/40 rounded-2xl p-12 flex flex-col items-center justify-center gap-4 cursor-pointer hover:border-gold hover:bg-white/10 transition-all group"
                >
                  <div className="w-20 h-20 bg-gold/10 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Upload className="text-gold w-10 h-10" />
                  </div>
                  <div className="text-center">
                    <p className="text-white font-bold text-lg">Kéo thả hoặc Click để chọn tệp</p>
                    <p className="text-white/70 text-sm mt-1">PDF, DOCX, JPG, PNG</p>
                  </div>
                </div>
              ) : (
                <div className="relative group rounded-2xl overflow-hidden border border-white/20 bg-black/20 p-6">
                  {fileData.mimeType.startsWith('image/') ? (
                    <img src={fileData.data} alt="Preview" className="w-full object-contain max-h-72 rounded-lg" />
                  ) : (
                    <div className="h-48 flex flex-col items-center justify-center gap-3 text-gold">
                      <FileIcon className="w-20 h-20 opacity-90" />
                      <span className="font-bold text-white text-center break-all">{fileData.name}</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <button onClick={resetAll} className="p-4 bg-royal-red rounded-full text-white hover:scale-110 transition-transform shadow-xl">
                      <Trash2 className="w-8 h-8" />
                    </button>
                  </div>
                </div>
              )}
              <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" />

              {fileData && !matrixData && (
                <button 
                  onClick={handleAnalyze}
                  disabled={isAnalyzing}
                  className="w-full bg-gold hover:bg-gold/90 text-hue-purple font-black py-4 rounded-2xl flex items-center justify-center gap-3 disabled:opacity-50 transition-all uppercase"
                >
                  {isAnalyzing ? <Loader2 className="w-6 h-6 animate-spin" /> : "phân tích ma trận"}
                </button>
              )}
            </div>

            {matrixData && (
              <div className="glass-panel p-8 rounded-3xl shadow-2xl space-y-6 border-l-8 border-royal-green">
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <CheckCircle className="text-royal-green" /> Xác nhận Cấu trúc
                </h3>
                <div className="max-h-[400px] overflow-y-auto space-y-4 pr-3 scrollbar-military">
                  {matrixData.parts.map((part, idx) => (
                    <div key={idx} className="bg-black/40 p-5 rounded-2xl border border-white/10">
                      <div className="flex justify-between items-start mb-2">
                        <span className="font-bold text-gold">{part.topic}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-black text-white ${
                          part.level === CognitiveLevel.KNOW ? 'bg-royal-green' : 
                          part.level === CognitiveLevel.UNDERSTAND ? 'bg-blue-600' : 'bg-orange-600'
                        }`}>{part.level}</span>
                      </div>
                      <div className="mt-3 flex justify-between text-sm font-bold">
                        <span className="text-white/60 text-xs">{part.type}</span>
                        <span className="text-gold">
                          {part.type === QuestionType.TRUE_FALSE ? `${part.count} lệnh` : `x${part.count}`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <button 
                  onClick={handleGenerateExam}
                  disabled={isGenerating}
                  className="w-full bg-royal-green hover:bg-royal-green/90 text-white font-black py-4 rounded-2xl flex items-center justify-center gap-3 transition-all"
                >
                  {isGenerating ? <Loader2 className="w-5 h-5 animate-spin" /> : "SOẠN ĐỀ KIỂM TRA"}
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-8">
            {isGenerating ? (
              <div className="h-full min-h-[600px] flex flex-col items-center justify-center glass-panel rounded-3xl">
                <Loader2 className="w-16 h-16 text-gold animate-spin mb-4" />
                <p className="text-xl font-bold">AI đang soạn thảo đề thi...</p>
                <p className="text-sm text-white/60">Đang đồng bộ hóa nội dung với bảng đặc tả...</p>
              </div>
            ) : examQuestions ? (
              <div className="glass-panel-light p-8 rounded-3xl shadow-2xl space-y-8 animate-in fade-in duration-500 overflow-hidden">
                <div className="flex flex-wrap justify-between items-center border-b border-slate-200 pb-6 gap-4">
                  <h3 className="text-2xl font-black text-slate-800 uppercase flex items-center gap-2">
                    <FileText className="w-6 h-6 text-hue-purple" /> Xem trước đề thi
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={handleSaveExam} className="btn-secondary flex items-center gap-2 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold text-xs transition-all">
                      <Save className="w-4 h-4 text-royal-green" /> Lưu trữ
                    </button>
                    <button onClick={handlePrintExam} className="btn-primary flex items-center gap-2 px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-bold text-xs transition-all">
                      <Printer className="w-4 h-4 text-gold" /> In Đề
                    </button>
                    <button onClick={handleExportExam} className="btn-purple flex items-center gap-2 px-3 py-2 bg-hue-purple text-white rounded-lg font-bold text-xs transition-all">
                      <Download className="w-4 h-4" /> Word
                    </button>
                    <button onClick={handleExportAnswerKey} className="btn-gold flex items-center gap-2 px-3 py-2 bg-gold text-hue-purple rounded-lg font-bold text-xs transition-all">
                      <ClipboardList className="w-4 h-4" /> Đáp Án
                    </button>
                  </div>
                </div>

                {/* BẢNG ĐẶC TẢ CHI TIẾT */}
                {matrixData && (
                  <div className="bg-white border-2 border-hue-purple/20 rounded-2xl overflow-hidden shadow-sm">
                    <div className="bg-hue-purple/5 px-6 py-4 border-b-2 border-hue-purple/10 flex items-center gap-3">
                       <TableIcon className="w-5 h-5 text-hue-purple" />
                       <h4 className="font-black text-hue-purple uppercase text-sm tracking-wide">Bảng Đặc Tả Đề Kiểm Tra Đối Chiếu</h4>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px] md:text-xs text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200">
                            <th className="p-3 font-black text-slate-800 uppercase border-r border-slate-200 w-[20%]">Chủ đề / Đơn vị kiến thức</th>
                            <th className="p-3 font-black text-slate-800 uppercase border-r border-slate-200 w-[40%]">Yêu cầu cần đạt (Đặc tả)</th>
                            <th className="p-3 font-black text-slate-800 uppercase border-r border-slate-200">Dạng câu hỏi</th>
                            <th className="p-3 font-black text-slate-800 uppercase border-r border-slate-200 text-center">Mức độ</th>
                            <th className="p-3 font-black text-slate-800 uppercase text-center">Số lượng</th>
                          </tr>
                        </thead>
                        <tbody>
                          {matrixData.parts.map((p, i) => (
                            <tr key={i} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                              <td className="p-3 font-bold text-slate-900 border-r border-slate-100">{p.topic}</td>
                              <td className="p-3 italic text-slate-600 leading-relaxed border-r border-slate-100">{p.requirement}</td>
                              <td className="p-3 text-slate-700 border-r border-slate-100">{p.type}</td>
                              <td className="p-3 text-center border-r border-slate-100">
                                 <span className={`px-2 py-0.5 rounded-full text-[9px] font-black text-white ${
                                   p.level === CognitiveLevel.KNOW ? 'bg-royal-green' : 
                                   p.level === CognitiveLevel.UNDERSTAND ? 'bg-blue-600' : 'bg-orange-600'
                                 }`}>
                                   {p.level}
                                 </span>
                              </td>
                              <td className="p-3 text-center font-black text-hue-purple">
                                {p.type === QuestionType.TRUE_FALSE ? `${p.count} lệnh` : `x${p.count}`}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="space-y-12 max-h-[800px] overflow-y-auto pr-4 scrollbar-military">
                  {/* PHẦN I */}
                  {examQuestions.some(q => q.type === QuestionType.MULTIPLE_CHOICE) && (
                    <div className="space-y-6">
                       <h4 className="font-black text-hue-purple border-b-2 border-hue-purple/20 pb-2 flex items-center gap-2">
                         <ChevronRight className="w-5 h-5" /> PHẦN I. TRẮC NGHIỆM NHIỀU LỰA CHỌN
                       </h4>
                       <div className="grid grid-cols-1 gap-6">
                        {examQuestions.filter(q => q.type === QuestionType.MULTIPLE_CHOICE).map((q, idx) => (
                          <div 
                            key={q.id} 
                            className="group relative pl-12 border-l-2 border-slate-100 ml-4 pb-4 transition-all duration-300 ease-out hover:scale-[1.01] hover:shadow-xl hover:bg-slate-50 hover:rounded-xl hover:border-hue-purple/30 p-2 -m-2 cursor-default"
                          >
                              <span className="absolute -left-4 top-2 bg-hue-purple text-white px-2 py-0.5 rounded-lg text-[10px] font-black shadow-md transition-transform group-hover:scale-110">Câu {idx + 1}</span>
                              <div className="text-slate-800 font-bold mb-3 leading-relaxed text-sm group-hover:text-hue-purple transition-colors">{q.context} {q.questionText}</div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {q.options?.map((opt, oIdx) => (
                                  <div key={oIdx} className="text-xs p-3 bg-white rounded-xl border border-slate-200 shadow-sm flex items-start gap-2 hover:border-gold transition-colors">
                                    <span className="font-black text-hue-purple">{String.fromCharCode(65 + oIdx)}.</span>
                                    <span className="text-slate-700">{opt}</span>
                                  </div>
                                ))}
                              </div>
                          </div>
                        ))}
                       </div>
                    </div>
                  )}

                  {/* PHẦN II */}
                  {examQuestions.some(q => q.type === QuestionType.TRUE_FALSE) && (
                    <div className="space-y-6">
                       <h4 className="font-black text-hue-purple border-b-2 border-hue-purple/20 pb-2 flex items-center gap-2">
                         <ChevronRight className="w-5 h-5" /> PHẦN II. TRẮC NGHIỆM ĐÚNG SAI
                       </h4>
                       <div className="grid grid-cols-1 gap-6">
                        {examQuestions.filter(q => q.type === QuestionType.TRUE_FALSE).map((q, idx) => (
                          <div 
                            key={q.id} 
                            className="group relative pl-12 border-l-2 border-slate-100 ml-4 pb-4 transition-all duration-300 ease-out hover:scale-[1.01] hover:shadow-xl hover:bg-slate-50 hover:rounded-xl hover:border-hue-purple/30 p-2 -m-2 cursor-default"
                          >
                              <span className="absolute -left-4 top-2 bg-hue-purple text-white px-2 py-0.5 rounded-lg text-[10px] font-black shadow-md transition-transform group-hover:scale-110">Câu {idx + 1}</span>
                              <div className="text-slate-800 font-bold mb-4 leading-relaxed text-sm group-hover:text-hue-purple transition-colors">{q.context} {q.questionText}</div>
                              <div className="space-y-2 bg-slate-50 p-4 rounded-2xl border border-slate-100 shadow-inner group-hover:bg-white transition-colors">
                                <div className="text-xs flex gap-3 text-slate-700 hover:text-hue-purple transition-colors"><span className="font-black text-hue-purple min-w-[20px]">a)</span> {q.subQuestions?.a}</div>
                                <div className="text-xs flex gap-3 text-slate-700 hover:text-hue-purple transition-colors"><span className="font-black text-hue-purple min-w-[20px]">b)</span> {q.subQuestions?.b}</div>
                                <div className="text-xs flex gap-3 text-slate-700 hover:text-hue-purple transition-colors"><span className="font-black text-hue-purple min-w-[20px]">c)</span> {q.subQuestions?.c}</div>
                                <div className="text-xs flex gap-3 text-slate-700 hover:text-hue-purple transition-colors"><span className="font-black text-hue-purple min-w-[20px]">d)</span> {q.subQuestions?.d}</div>
                              </div>
                          </div>
                        ))}
                       </div>
                    </div>
                  )}

                  {/* PHẦN III */}
                  {examQuestions.some(q => q.type === QuestionType.SHORT_ANSWER) && (
                    <div className="space-y-6">
                       <h4 className="font-black text-hue-purple border-b-2 border-hue-purple/20 pb-2 flex items-center gap-2">
                         <ChevronRight className="w-5 h-5" /> PHẦN III. TRẮC NGHIỆM TRẢ LỜI NGẮN
                       </h4>
                       <div className="grid grid-cols-1 gap-6">
                        {examQuestions.filter(q => q.type === QuestionType.SHORT_ANSWER).map((q, idx) => (
                          <div 
                            key={q.id} 
                            className="group relative pl-12 border-l-2 border-slate-100 ml-4 pb-4 transition-all duration-300 ease-out hover:scale-[1.01] hover:shadow-xl hover:bg-slate-50 hover:rounded-xl hover:border-hue-purple/30 p-2 -m-2 cursor-default"
                          >
                              <span className="absolute -left-4 top-2 bg-hue-purple text-white px-2 py-0.5 rounded-lg text-[10px] font-black shadow-md transition-transform group-hover:scale-110">Câu {idx + 1}</span>
                              <div className="text-slate-800 font-bold leading-relaxed text-sm group-hover:text-hue-purple transition-colors">{q.context} {q.questionText}</div>
                              <div className="mt-3 w-32 border-b-2 border-dashed border-slate-300 py-2 text-slate-400 text-xs italic group-hover:border-hue-purple transition-colors">
                                Đáp án: ...........
                              </div>
                          </div>
                        ))}
                       </div>
                    </div>
                  )}

                  {/* PHẦN IV - TỰ LUẬN */}
                  {examQuestions.some(q => q.type === QuestionType.ESSAY) && (
                    <div className="space-y-6">
                       <h4 className="font-black text-hue-purple border-b-2 border-hue-purple/20 pb-2 flex items-center gap-2">
                         <ChevronRight className="w-5 h-5" /> PHẦN IV. TỰ LUẬN
                       </h4>
                       <div className="grid grid-cols-1 gap-8">
                        {examQuestions.filter(q => q.type === QuestionType.ESSAY).map((q, idx) => (
                          <div 
                            key={q.id} 
                            className="group relative pl-12 border-l-2 border-slate-100 ml-4 pb-4 transition-all duration-300 ease-out hover:scale-[1.01] hover:shadow-xl hover:bg-slate-50 hover:rounded-xl hover:border-hue-purple/30 p-2 -m-2 cursor-default"
                          >
                              <span className="absolute -left-4 top-2 bg-hue-purple text-white px-2 py-0.5 rounded-lg text-[10px] font-black shadow-md transition-transform group-hover:scale-110">Câu {idx + 1}</span>
                              <div className="text-slate-800 font-bold leading-relaxed text-sm mb-4">
                                {q.context && <span className="text-hue-purple italic block mb-2">{q.context}</span>}
                                {q.questionText}
                              </div>
                              <div className="mt-4 p-4 bg-white border border-slate-200 rounded-xl min-h-[150px] relative group-hover:shadow-inner transition-shadow">
                                <span className="absolute right-4 bottom-4 text-[10px] text-slate-300 uppercase font-black italic">Phần trả lời của thí sinh</span>
                              </div>
                              {q.rubric && (
                                <div className="mt-4 p-3 bg-gold/5 border border-gold/20 rounded-lg text-xs text-slate-600 transition-colors group-hover:bg-white">
                                  <div className="flex items-center gap-2 mb-1 font-black text-gold uppercase text-[10px]">
                                    <BookOpen className="w-3 h-3" /> Hướng dẫn chấm / Gợi ý
                                  </div>
                                  <div className="italic leading-relaxed">{q.rubric}</div>
                                </div>
                              )}
                          </div>
                        ))}
                       </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="h-full min-h-[600px] flex flex-col items-center justify-center glass-panel rounded-3xl opacity-50">
                <HelpCircle className="w-20 h-20 text-white/20 mb-4" />
                <p className="font-bold uppercase tracking-widest text-white/30 text-center px-10">
                  Phân tích ma trận để xem trước đề thi chi tiết tại đây
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      {error && (
        <div className="fixed bottom-10 right-10 bg-white border-l-8 border-royal-red p-6 shadow-2xl rounded-2xl animate-in slide-in-from-right-10 max-w-sm z-[100]">
          <div className="flex items-center gap-4 text-slate-800">
            <AlertCircle className="text-royal-red w-8 h-8" />
            <div>
              <h4 className="font-black text-royal-red">LỖI HỆ THỐNG</h4>
              <p className="text-sm font-medium">{error}</p>
              <button onClick={() => setError(null)} className="mt-2 text-xs font-black text-slate-400 uppercase underline transition-colors hover:text-royal-red">Đóng</button>
            </div>
          </div>
        </div>
      )}

      <footer className="py-10 border-t border-white/5 text-center text-[10px] font-black tracking-[0.2em] uppercase opacity-40 text-gold transition-opacity hover:opacity-100">
        Hệ thống được phát triển bởi Thầy Hồ Cang - GV Hoá - THPT Chu Văn An
      </footer>
    </div>
  );
};

export default App;
