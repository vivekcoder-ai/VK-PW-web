import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(
      new Error('Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Settings > Secrets.'),
      { statusCode: 503 }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: number }).status)
          : 0;
      const isTransient = status === 429 || status === 503 || status === 500;
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delay = Math.min(1000 * Math.pow(2, attempt), 4000);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

function sendGeminiError(res: Response, err: unknown, fallbackMessage: string): void {
  console.error('[Gemini API Error]', err);
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : fallbackMessage;

  let statusCode = 500;
  if (typeof err === 'object' && err !== null) {
    const maybeStatus =
      ('statusCode' in err && Number((err as { statusCode?: number }).statusCode)) ||
      ('status' in err && Number((err as { status?: number }).status)) ||
      0;
    if (maybeStatus >= 400 && maybeStatus < 600) {
      statusCode = maybeStatus;
    }
  }

  let friendly = message || fallbackMessage;
  if (statusCode === 429 || /RESOURCE_EXHAUSTED|quota/i.test(friendly)) {
    statusCode = 429;
    friendly = 'Gemini API rate limit or quota reached. Please wait a moment and try again, or check your quota in Settings > Secrets.';
  } else if (statusCode === 403 || statusCode === 401 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(friendly)) {
    statusCode = 403;
    friendly = 'Gemini API authentication failed. Please verify your GEMINI_API_KEY in Settings > Secrets.';
  }

  res.status(statusCode).json({ error: friendly });
}

function parseJsonSafe<T>(rawText: string | undefined, fallbackError: string): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) {
    throw new Error(fallbackError);
  }
  return JSON.parse(cleaned) as T;
}

const app = express();
app.use(express.json({ limit: '30mb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, model: MODEL_NAME, configured: Boolean(process.env.GEMINI_API_KEY) });
});

// 1. Parse DAV Syllabus & Exam Blueprint PDF (text or raw PDF inlineData fallback)
app.post('/api/gemini/parse-syllabus', async (req: Request, res: Response) => {
  try {
    const { extractedText, pdfBase64, fileName } = req.body as {
      extractedText?: string;
      pdfBase64?: string;
      fileName?: string;
    };

    if (!extractedText && !pdfBase64) {
      res.status(400).json({ error: 'No PDF text or binary content provided.' });
      return;
    }

    const ai = getAiClient();

    const prompt = `You are an expert Indian CBSE / DAV Public School curriculum and Final (Annual) Exam blueprint parser.
Analyze the uploaded syllabus/blueprint document (${fileName || 'syllabus.pdf'}) CAREFULLY for the FINAL / ANNUAL EXAMINATION.

CRITICAL SMART FINAL-EXAM REVISION FILTER RULES:
1. EXCLUDE / IGNORE non-Final Term-1 chapters:
   - Carefully identify which Term-1 / Half-Yearly (HY) chapters are ONLY tested in Half-Yearly and NOT included in the Final (Annual) Exam.
   - DO NOT include excluded Term-1-only chapters in the returned "subjects[].chapters" array so zero student time is wasted on them.
   - Count how many Term-1-only chapters you excluded and report that number in "excludedTerm1Count" (and a short 1-sentence note in "excludedSummary").
2. AUTO-TAG Final-Exam Term-1 Carryover chapters:
   - Identify EVERY Term-1 / Half-Yearly chapter explicitly marked as INCLUDED in the Final / Annual Exam (e.g., "30% of Term-I", "Annual Syllabus: Ch...", "Term-I Chapter included in Annual", "वार्षिक परीक्षा हेतु अर्धवार्षिक से लिये गये पाठ").
   - Include ONLY those Final-Exam-included Term-1 chapters and set:
     * termOrigin: "Term-1 Carryover"
     * recommendedStatus: "Needs Revision"
     * notes: A concise 1-line note mentioning "[Term-I Carryover · Final Exam Included]" plus the key topics.
3. FRESH TERM-2 FINAL EXAM CHAPTERS:
   - Include ALL fresh Term-2 / Post-HY chapters that are part of the Final (Annual) Exam and set:
     * termOrigin: "Term-2"
     * recommendedStatus: "Pending"
     * notes: A concise 1-line note mentioning "[Term-II · Final Exam]" plus key syllabus topics.
4. If the uploaded syllabus has no Term-1 vs Term-2 split (single-term syllabus), include all Final Exam chapters with termOrigin: "Term-2" and recommendedStatus: "Pending", and set excludedTerm1Count: 0.
5. Extract exact marksWeightage (numeric) for each included chapter and totalMarks for each subject. If chapter marks are not explicitly stated, divide the subject's total marks realistically across its Final Exam chapters.
6. Auto-assign subject priority tier:
   - tier: 1 (Heavy Weightage / Core high-marks subjects like Maths, Science, Social Science)
   - tier: 2 (Medium Weightage / Languages like English, Hindi, Sanskrit)
   - tier: 3 (Light Weightage / Smaller syllabus or lower marks subjects like Computer, GK, Naitik Shiksha, Art, HPE)
7. Extract exact Annual Exam Blueprint sections (MCQ, Assertion-Reason, Case-Study, Fill-in-the-Blank, Short Answer, Long Answer) with count and marksPerQuestion.
8. Return strictly valid JSON matching the schema.`;

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

    if (pdfBase64) {
      parts.push({
        inlineData: {
          mimeType: 'application/pdf',
          data: pdfBase64,
        },
      });
    }
    if (extractedText && extractedText.trim().length > 0) {
      parts.push({
        text: `Extracted PDF text content:\n\n${extractedText.slice(0, 120000)}`,
      });
    }
    parts.push({ text: prompt });

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              examName: { type: Type.STRING, description: 'Detected exam title, e.g., DAV Class 7 Annual Exam' },
              totalMarks: { type: Type.NUMBER, description: 'Total marks per full exam paper (e.g., 70 or 80)' },
              durationMinutes: { type: Type.NUMBER, description: 'Standard exam duration in minutes (e.g., 180)' },
              excludedTerm1Count: {
                type: Type.INTEGER,
                description: 'Number of Term-1/HY-only chapters excluded because they are NOT in the Final Exam syllabus',
              },
              excludedSummary: {
                type: Type.STRING,
                description: 'Short summary of excluded non-final Term-1 chapters filtered out',
              },
              subjects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    totalMarks: { type: Type.NUMBER },
                    tier: { type: Type.INTEGER, description: '1 for Heavy, 2 for Medium, 3 for Light' },
                    chapters: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          title: { type: Type.STRING },
                          marksWeightage: { type: Type.NUMBER },
                          termOrigin: {
                            type: Type.STRING,
                            description: 'Must be "Term-1 Carryover" if studied in Term-1/HY and explicitly included in Final Exam, or "Term-2" for fresh Term-2 Final Exam chapters',
                          },
                          recommendedStatus: {
                            type: Type.STRING,
                            description: 'Must be "Needs Revision" for Term-1 Carryover chapters, or "Pending" for fresh Term-2 chapters',
                          },
                          notes: {
                            type: Type.STRING,
                            description: 'Short 1-line summary of chapter scope and Final Exam inclusion tag',
                          },
                        },
                        required: ['title', 'marksWeightage', 'termOrigin', 'recommendedStatus'],
                      },
                    },
                  },
                  required: ['name', 'totalMarks', 'tier', 'chapters'],
                },
              },
              blueprintSections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING, description: 'e.g., Section A — Multiple Choice Questions' },
                    questionType: {
                      type: Type.STRING,
                      description: 'One of: MCQ, Assertion-Reason, Case-Study, Fill-in-the-Blank, Short Answer, Long Answer',
                    },
                    count: { type: Type.INTEGER },
                    marksPerQuestion: { type: Type.NUMBER },
                    description: { type: Type.STRING },
                  },
                  required: ['name', 'questionType', 'count', 'marksPerQuestion', 'description'],
                },
              },
            },
            required: ['examName', 'totalMarks', 'durationMinutes', 'subjects', 'blueprintSections'],
          },
        },
      })
    );

    const parsed = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Gemini returned an empty response while parsing the PDF.'
    );
    res.json(parsed);
  } catch (err) {
    sendGeminiError(res, err, 'Failed to parse syllabus PDF with Gemini.');
  }
});

// 2. Generate AI Short Notes
app.post('/api/gemini/short-notes', async (req: Request, res: Response) => {
  try {
    const { subjectName, chapterTitle, existingNotes, marksWeightage, examName } = req.body as {
      subjectName?: string;
      chapterTitle?: string;
      existingNotes?: string;
      marksWeightage?: number;
      examName?: string;
    };

    if (!subjectName || !chapterTitle) {
      res.status(400).json({ error: 'Subject name and chapter title are required.' });
      return;
    }

    const ai = getAiClient();
    const hasExisting = Boolean(existingNotes && existingNotes.trim().length > 20);
    const prompt = `You are a top DAV/CBSE faculty member creating high-scoring revision short notes for "${examName || 'DAV Annual Exam'}".

Subject: ${subjectName}
Chapter: ${chapterTitle}
Weightage: ${marksWeightage ?? 'Standard'} marks
${hasExisting ? `Existing Student Notes (complement and summarize without repeating verbatim, focus on high-yield exam formulas, definitions, and missed exam traps):\n${existingNotes?.slice(0, 10000)}` : 'Student has no notes yet — generate complete, crisp revision short notes.'}

Format cleanly using plain readable headings and bullet points (no HTML):
1. Core Concepts & Definitions
2. Key Formulas / Rules / Dates (if applicable)
3. High-Yield Exam Traps & Assertion-Reason Pointers
4. 3-Line Quick Recap before the Exam

Keep it concise, accurate, and directly useful for scoring full marks.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
      })
    );

    const notesText = (response.text ?? '').trim();
    if (!notesText) {
      throw new Error('Gemini returned empty short notes.');
    }
    res.json({ notes: notesText });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to generate AI short notes.');
  }
});

// 4. Generate 10-Question Blueprint-Aligned & DAV PYQ-Calibrated AI DPP
app.post('/api/gemini/generate-dpp', async (req: Request, res: Response) => {
  try {
    const {
      subjectName,
      chapterTitle,
      marksWeightage,
      notes,
      blueprint,
      pyqSubjectPattern,
      pyqChapterHotspot,
      chapterBlueprintAnalysis,
    } = req.body as {
      subjectName?: string;
      chapterTitle?: string;
      marksWeightage?: number;
      notes?: string;
      blueprint?: {
        examName?: string;
        totalMarks?: number;
        sections?: Array<{
          name: string;
          questionType: string;
          count: number;
          marksPerQuestion: number;
          description?: string;
        }>;
      };
      pyqSubjectPattern?: {
        fullMarks?: number;
        difficultyLevel?: string;
        sections?: Array<{
          section: string;
          questionTypes: string;
          countAndMarks: string;
          totalMarks: number;
        }>;
        dppStyleRules?: string[];
      } | null;
      pyqChapterHotspot?: {
        hotspotLevel?: string;
        totalPyqMarksSeen?: number;
        appearancesCount?: number;
        questionFormatsSeen?: string[];
        frequentlyAskedConcepts?: string[];
        sampleQuestions?: Array<{
          questionNumber?: string;
          questionType: string;
          marks: number;
          questionText: string;
          examYear?: string;
        }>;
        dppFocusTips?: string[];
      } | null;
      chapterBlueprintAnalysis?: {
        examLabel?: string;
        blueprintMarks?: number;
        priorityTier?: string;
        questionSplit?: Array<{
          questionType: string;
          count: number;
          marksPerQuestion: number;
          totalMarks: number;
        }>;
        pyqAlignmentNote?: string;
        studyFocusTip?: string;
      } | null;
    };

    if (!subjectName || !chapterTitle) {
      res.status(400).json({ error: 'Subject and chapter details are required.' });
      return;
    }

    const ai = getAiClient();
    const blueprintSummary =
      blueprint?.sections && blueprint.sections.length > 0
        ? blueprint.sections
            .map((s) => `- ${s.name}: ${s.questionType} (${s.count} Qs × ${s.marksPerQuestion}M) ${s.description || ''}`)
            .join('\n')
        : `- Section A: MCQ (4 Qs × 1M)\n- Section B: Assertion-Reason (2 Qs × 1M)\n- Section C: Short Answer (2 Qs × 2M)\n- Section D: Case-Study (1 Q × 4M)\n- Section E: Long Answer (1 Q × 5M)`;

    const chapterBlueprintBlock = chapterBlueprintAnalysis
      ? `\nMANDATORY CHAPTER-WISE BLUEPRINT BREAKDOWN (${chapterBlueprintAnalysis.examLabel || 'Upcoming Exam'} · ${chapterBlueprintAnalysis.blueprintMarks ?? marksWeightage ?? 6}M · Priority: ${chapterBlueprintAnalysis.priorityTier || 'High-ROI'}):
Exact Expected Question-Type Split for THIS Chapter:
${(chapterBlueprintAnalysis.questionSplit || [])
  .map((s) => `- ${s.count} × ${s.marksPerQuestion}M ${s.questionType} (= ${s.totalMarks}M)`)
  .join('\n') || '- Mixed DAV exam formats'}
Blueprint vs PYQ Note: ${chapterBlueprintAnalysis.pyqAlignmentNote || 'Align strictly with official chapter marks.'}
Chapter Blueprint Focus Tip: ${chapterBlueprintAnalysis.studyFocusTip || 'Match the exact question types listed above.'}`
      : '';

    const pyqPatternBlock = pyqSubjectPattern
      ? `\nREAL ANALYZED DAV CLASS 7 PAPER PATTERN (${subjectName} · ${pyqSubjectPattern.fullMarks ?? 70}M · Difficulty: ${pyqSubjectPattern.difficultyLevel || 'Easy to Moderate'}):
${(pyqSubjectPattern.sections || [])
  .map((s) => `- ${s.section}: ${s.questionTypes} (${s.countAndMarks} = ${s.totalMarks}M)`)
  .join('\n')}
Mandatory DAV Style Rules:
${(pyqSubjectPattern.dppStyleRules || []).map((r) => `- ${r}`).join('\n')}`
      : '';

    const pyqHotspotBlock = pyqChapterHotspot
      ? `\nCHAPTER PYQ / EXAM HOTSPOT DATA (${pyqChapterHotspot.hotspotLevel || 'High'} Priority · ${pyqChapterHotspot.totalPyqMarksSeen ?? 0}M seen across ${pyqChapterHotspot.appearancesCount ?? 1} paper(s)):
Formats Seen in Actual DAV Papers: ${(pyqChapterHotspot.questionFormatsSeen || []).join(', ') || 'Mixed'}
Frequently Asked Concepts:
${(pyqChapterHotspot.frequentlyAskedConcepts || []).map((c) => `- ${c}`).join('\n')}
Actual PYQ Reference Questions (create fresh, exam-equivalent DAV Class 7 variations — never copy blindly, preserve exact difficulty & phrasing style):
${(pyqChapterHotspot.sampleQuestions || [])
  .slice(0, 6)
  .map((q) => `- [${q.questionType}, ${q.marks}M${q.questionNumber ? `, ${q.questionNumber}` : ''}] ${q.questionText}`)
  .join('\n')}
Targeted DPP Focus Tips:
${(pyqChapterHotspot.dppFocusTips || []).map((t) => `- ${t}`).join('\n')}`
      : '';

    const prompt = `Generate a strict, high-quality 10-question Daily Practice Problem (DPP) sheet calibrated strictly to REAL D.A.V. Public Schools Class 7 Annual Examination papers for "${blueprint?.examName || 'DAV Class 7 Examination'}".

Subject: ${subjectName}
Chapter: ${chapterTitle}
Chapter Marks Weightage: ${chapterBlueprintAnalysis?.blueprintMarks ?? marksWeightage ?? 6} marks
Master Notes / Study Guide:
${notes?.trim() ? notes.slice(0, 12000) : 'Use standard NCERT / DAV Class 7 syllabus coverage for this chapter.'}

Active Exam Blueprint Rules:
${blueprintSummary}
${chapterBlueprintBlock}
${pyqPatternBlock}
${pyqHotspotBlock}

CRITICAL RULES:
- Generate EXACTLY 10 questions (id "q1" through "q10") that strictly match the exact DAV Class 7 question style, language, and difficulty level seen in the analyzed DAV question papers AND the Chapter-Wise Blueprint Split above.
- If a Chapter-Wise Blueprint Split is provided, make sure every question type listed in that chapter's split is prominently represented in the 10-question DPP!
- If this chapter has PYQ Hotspot data, ensure at least 6 of the 10 questions directly drill its Frequently Asked Concepts and question formats (with fresh numbers/scenarios/angles so the student genuinely practices for the exam).
- Distribute the 10 questions proportionally across the blueprint & DAV subject pattern (MCQs, Assertion-Reason, Case-Study / Source-Based, Fill-in-the-Blank, Short Answer 2M/3M, and Long Answer 5M; for Hindi/Sanskrit write questions in Devanagari matching DAV ज्ञान सागर/सुरभिः style).
- For MCQ and Assertion-Reason questions, ALWAYS provide exactly 4 clear options in "options" array (for Assertion-Reason, use standard A/B/C/D options: "Both A and R are true and R is the correct explanation of A", etc., and place Assertion & Reason clearly inside "question").
- For Case-Study questions, put the short realistic case passage in "passage" and the question in "question". If objective, include 4 options; if competency-based subjective, set options to empty array [].
- For subjective questions (Fill-in-the-Blank, Short Answer, Long Answer), set "options" to empty array [].
- Always include concise "expectedKeyPoints" for accurate step-marking grading.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              totalMarks: { type: Type.NUMBER },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    sectionName: { type: Type.STRING },
                    questionType: {
                      type: Type.STRING,
                      description: 'MCQ, Assertion-Reason, Case-Study, Fill-in-the-Blank, Short Answer, or Long Answer',
                    },
                    marks: { type: Type.NUMBER },
                    passage: { type: Type.STRING, description: 'Optional case-study passage; empty string if not applicable' },
                    question: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    expectedKeyPoints: { type: Type.STRING },
                    conceptTag: { type: Type.STRING },
                  },
                  required: ['id', 'sectionName', 'questionType', 'marks', 'question', 'options', 'expectedKeyPoints', 'conceptTag'],
                },
              },
            },
            required: ['title', 'totalMarks', 'questions'],
          },
        },
      })
    );

    const parsed = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Failed to generate AI DPP questions.'
    );
    res.json(parsed);
  } catch (err) {
    sendGeminiError(res, err, 'Failed to generate blueprint-aligned AI DPP.');
  }
});

// 5. Generate 20-Question AITS Sunday Mock Test
app.post('/api/gemini/generate-mock', async (req: Request, res: Response) => {
  try {
    const { examName, chapters, blueprint } = req.body as {
      examName?: string;
      chapters?: Array<{
        subjectName: string;
        chapterTitle: string;
        marksWeightage?: number;
        notes?: string;
      }>;
      blueprint?: {
        examName?: string;
        totalMarks?: number;
        durationMinutes?: number;
        sections?: Array<{
          name: string;
          questionType: string;
          count: number;
          marksPerQuestion: number;
          description?: string;
        }>;
      };
    };

    if (!chapters || chapters.length === 0) {
      res.status(400).json({ error: 'Select at least one chapter to generate the Sunday Mock Test.' });
      return;
    }

    const ai = getAiClient();
    const chapterContext = chapters
      .map(
        (c, idx) =>
          `${idx + 1}. [${c.subjectName}] ${c.chapterTitle} (Weightage: ${c.marksWeightage ?? 5}M)${c.notes ? `\n   Key Notes: ${c.notes.slice(0, 600)}` : ''}`
      )
      .join('\n');

    const blueprintSummary =
      blueprint?.sections && blueprint.sections.length > 0
        ? blueprint.sections
            .map((s) => `- ${s.name}: ${s.questionType} (${s.count} Qs × ${s.marksPerQuestion}M) ${s.description || ''}`)
            .join('\n')
        : `- Section A: MCQ (8 Qs × 1M)\n- Section B: Assertion-Reason (3 Qs × 1M)\n- Section C: Short Answer (4 Qs × 2M)\n- Section D: Case-Study (2 Qs × 4M)\n- Section E: Long Answer (3 Qs × 5M)`;

    const prompt = `You are designing an All-India Test Series (AITS) Sunday Mock Test for "${examName || blueprint?.examName || 'DAV Annual Examination'}".

Chapters Included (distribute the 20 questions fairly according to chapter weightage):
${chapterContext}

Active Exam Blueprint Rules (strictly follow these sections, question formats, and marks per question):
${blueprintSummary}

CRITICAL RULES:
- Generate EXACTLY 20 mixed questions (id "m1" through "m20"), grouped cleanly by blueprint section order.
- Every question MUST tag its "subjectName", "chapterTitle", "sectionName", "questionType", "marks", and "conceptTag".
- For MCQ and Assertion-Reason questions, ALWAYS provide exactly 4 options in "options".
- For Case-Study questions, include a realistic scenario in "passage".
- For Short Answer, Long Answer, or Fill-in-the-Blank questions, pass an empty array [] for "options".
- Keep questions exam-authentic, clear, and strictly aligned to the provided chapters and DAV/CBSE level.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              totalMarks: { type: Type.NUMBER },
              durationMinutes: { type: Type.NUMBER },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    sectionName: { type: Type.STRING },
                    subjectName: { type: Type.STRING },
                    chapterTitle: { type: Type.STRING },
                    questionType: { type: Type.STRING },
                    marks: { type: Type.NUMBER },
                    passage: { type: Type.STRING },
                    question: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    expectedKeyPoints: { type: Type.STRING },
                    conceptTag: { type: Type.STRING },
                  },
                  required: [
                    'id',
                    'sectionName',
                    'subjectName',
                    'chapterTitle',
                    'questionType',
                    'marks',
                    'question',
                    'options',
                    'expectedKeyPoints',
                    'conceptTag',
                  ],
                },
              },
            },
            required: ['title', 'totalMarks', 'durationMinutes', 'questions'],
          },
        },
      })
    );

    const parsed = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Failed to generate Sunday Mock Test.'
    );
    res.json(parsed);
  } catch (err) {
    sendGeminiError(res, err, 'Failed to generate Sunday Mock Test.');
  }
});

// 6. Auto-Grader for DPP & Sunday Mock Test
app.post('/api/gemini/grade-assessment', async (req: Request, res: Response) => {
  try {
    const { assessmentType, title, defaultSubject, defaultChapter, questions, userAnswers } = req.body as {
      assessmentType?: 'DPP' | 'MOCK';
      title?: string;
      defaultSubject?: string;
      defaultChapter?: string;
      questions?: Array<{
        id: string;
        sectionName: string;
        subjectName?: string;
        chapterTitle?: string;
        questionType: string;
        marks: number;
        passage?: string;
        question: string;
        options?: string[];
        expectedKeyPoints?: string;
        conceptTag?: string;
      }>;
      userAnswers?: Record<string, string>;
    };

    if (!questions || questions.length === 0) {
      res.status(400).json({ error: 'No questions supplied for grading.' });
      return;
    }

    const ai = getAiClient();
    const submissionPayload = questions.map((q) => ({
      id: q.id,
      sectionName: q.sectionName,
      subjectName: q.subjectName || defaultSubject || 'General',
      chapterTitle: q.chapterTitle || defaultChapter || 'General',
      questionType: q.questionType,
      maxMarks: q.marks,
      conceptTag: q.conceptTag || q.chapterTitle || 'Core Concept',
      question: q.question,
      options: q.options || [],
      expectedKeyPoints: q.expectedKeyPoints || '',
      studentAnswer: (userAnswers?.[q.id] ?? '').trim() || '(Unattempted)',
    }));

    const prompt = `You are a strict yet encouraging DAV / CBSE senior board examiner grading a student's ${assessmentType || 'DPP'} submission: "${title || 'Assessment'}".

Evaluate EVERY question fairly using official step-marking guidelines:
- For MCQ / Assertion-Reason: full marks if exact option matches the correct answer; 0 if wrong or unattempted.
- For Fill-in-the-Blank / Short Answer / Case-Study / Long Answer: award partial step marks (e.g. 0.5, 1, 2, etc.) if the student demonstrates partial conceptual understanding; 0 if unattempted or conceptually wrong.
- Provide a clear, concise step-by-step marking-scheme explanation and the ideal correctAnswer for EVERY question.
- Identify weak concepts for every question where the student scored less than 70% of maxMarks (include subjectName, chapterTitle, concept, and a 1-line reason to revise).

Questions & Student Answers:
${JSON.stringify(submissionPayload, null, 2)}`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              scoredMarks: { type: Type.NUMBER },
              totalMarks: { type: Type.NUMBER },
              percentage: { type: Type.NUMBER },
              overallFeedback: { type: Type.STRING },
              results: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    questionId: { type: Type.STRING },
                    marksAwarded: { type: Type.NUMBER },
                    maxMarks: { type: Type.NUMBER },
                    status: { type: Type.STRING, description: 'Correct, Partial, or Incorrect' },
                    correctAnswer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['questionId', 'marksAwarded', 'maxMarks', 'status', 'correctAnswer', 'explanation'],
                },
              },
              weakConcepts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    subjectName: { type: Type.STRING },
                    chapterTitle: { type: Type.STRING },
                    concept: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: ['subjectName', 'chapterTitle', 'concept', 'reason'],
                },
              },
            },
            required: ['scoredMarks', 'totalMarks', 'percentage', 'overallFeedback', 'results', 'weakConcepts'],
          },
        },
      })
    );

    const parsed = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Failed to grade assessment.'
    );
    res.json(parsed);
  } catch (err) {
    sendGeminiError(res, err, 'Failed to auto-grade assessment.');
  }
});

// 7. Re-Analyze Remaining Syllabus Progress (PT-4 & Pre-Feb 1 Goal Strategist)
app.post('/api/gemini/analyze-progress', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      todayISO?: string;
      pt3ExamTitle?: string;
      pt3ExamDate?: string;
      syllabusGoalTitle?: string;
      syllabusGoalDate?: string;
      daysUntilPt3?: number;
      daysUntilGoal?: number;
      studyDaysUntilGoal?: number;
      totalChapters?: number;
      completedChaptersCount?: number;
      pendingChaptersCount?: number;
      needsRevisionChaptersCount?: number;
      remainingChaptersCount?: number;
      backlogCount?: number;
      subjectsSummary?: Array<{
        name: string;
        tier: number;
        totalMarks: number;
        totalChapters: number;
        completedChapters: number;
        remainingChapters: Array<{
          title: string;
          marksWeightage: number;
          status: string;
          scheduledDate: string;
          notesSnippet: string;
        }>;
      }>;
      activeRevisionConcepts?: Array<{
        subjectName: string;
        chapterTitle: string;
        concept: string;
      }>;
    };

    if (!body.subjectsSummary || body.subjectsSummary.length === 0) {
      res.status(400).json({ error: 'No subjects available to analyze.' });
      return;
    }

    const ai = getAiClient();

    const compactSubjects = body.subjectsSummary.map((s) => ({
      subject: s.name,
      tier: s.tier === 1 ? 'Tier 1 Heavy' : s.tier === 2 ? 'Tier 2 Medium' : 'Tier 3 Light',
      totalMarks: s.totalMarks,
      done: `${s.completedChapters}/${s.totalChapters}`,
      remainingCount: s.remainingChapters.length,
      remainingMarksTotal: s.remainingChapters.reduce((sum, c) => sum + (c.marksWeightage || 0), 0),
      // Keep prompt crisp while preserving exact titles, status (Pending vs Needs Revision), & weightages
      remainingChapters: s.remainingChapters.slice(0, 26).map((c) => ({
        title: c.title,
        marks: c.marksWeightage,
        status: c.status,
        note: c.notesSnippet.slice(0, 90),
      })),
    }));

    const prompt = `You are a sharp, encouraging PW-style academic mentor and DAV Class VII exam strategist analyzing a student's real-time two-phase syllabus status.

CURRENT TIMELINE:
- Today: ${body.todayISO || 'Today'}
- Checkpoint 1 (${body.pt3ExamTitle || 'PT-4 Examination'}): ${body.pt3ExamDate || '18 Jan'} (${body.daysUntilPt3 ?? 30} days left)
- Checkpoint 2 (${body.syllabusGoalTitle || 'Full Syllabus Target — Before 1 Feb'}): ${body.syllabusGoalDate || '31 Jan'} (${body.daysUntilGoal ?? 45} calendar days / ${body.studyDaysUntilGoal ?? 38} non-Sunday study days left)

TWO-PHASE PROGRESS SNAPSHOT:
- Completed Chapters: ${body.completedChaptersCount ?? 0} / ${body.totalChapters ?? 0}
- Phase 1 Fresh Untouched (Pending): ${body.pendingChaptersCount ?? body.remainingChaptersCount ?? 0} (highest priority for weekday study!)
- Phase 2 HY Studied (Needs Revision): ${body.needsRevisionChaptersCount ?? 0} (already learned once up to Half-Yearly — needs fast Notes/Podcast/DPP revision on weekends & post-Phase-1!)
- Active Overdue Backlogs: ${body.backlogCount ?? 0}
- Weak Concepts in Revision Queue: ${(body.activeRevisionConcepts || []).slice(0, 12).map((r) => `${r.subjectName}: ${r.concept}`).join('; ') || 'None yet'}

SUBJECT-BY-SUBJECT REMAINING SYLLABUS:
${JSON.stringify(compactSubjects, null, 2)}

INSTRUCTIONS:
1. Evaluate realistic feasibility honestly using the TWO-PHASE split:
   - paceStatus must be one of: "On Track", "Focused Sprint", or "High-Intensity".
   - dailyPaceSummary: Separate Phase 1 fresh chapters/day (for untouched Pending chapters up to ${body.syllabusGoalDate}) from Phase 2 fast HY weekend revision pace! Keep it crisp (1–2 sentences).
   - pt3ReadinessNote: 1–2 sentences focused specifically on what to lock down before ${body.pt3ExamDate} (prioritize high-marks Pending chapters first, plus quick DPP revision for HY carryover chapters).
2. priorityChapters: Pick the TOP 6 highest-ROI REMAINING chapters from the list above (prioritizing untouched "Pending" chapters first, plus any high-weightage HY carryover "Needs Revision" chapter critical for PT-4).
   - CRITICAL: Copy "subjectName" and "chapterTitle" EXACTLY as provided in the input so the UI can link directly to the Lecture Room.
   - Tag each targetWindow as "Before PT-4" or "Before Feb 1".
   - Give a crisp 1-sentence reason mentioning blueprint marks and whether it needs fresh learning or quick HY revision.
   - If 0 remaining chapters exist, return an empty array [] and celebrate full syllabus completion!
3. pt3Strategy: Provide 4 crisp, practical, student-friendly action tactics tailored to their Phase 1 vs Phase 2 split and DAV blueprint (no generic fluff).
4. subjectWatchlist: List the top 4 subjects with the biggest remaining workload or marks gap, with exact remainingChapters, remainingMarks, and a 1-line actionTip.
5. Keep tone energetic, practical, clear English (suitable for an Indian DAV Class 7 student). Return strictly valid JSON.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              paceStatus: {
                type: Type.STRING,
                description: 'One of: On Track, Focused Sprint, High-Intensity',
              },
              headline: {
                type: Type.STRING,
                description: 'Concise 1-sentence strategic verdict for the student',
              },
              dailyPaceSummary: {
                type: Type.STRING,
                description: 'Exact chapters/day pace guidance for PT-4 (Jan 18) and Full Syllabus (Jan 31)',
              },
              pt3ReadinessNote: {
                type: Type.STRING,
                description: 'Focused 1-2 sentence guidance for PT-4 exam starting 18 January',
              },
              priorityChapters: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    subjectName: { type: Type.STRING },
                    chapterTitle: { type: Type.STRING },
                    marksWeightage: { type: Type.NUMBER },
                    targetWindow: { type: Type.STRING, description: 'Before PT-4 or Before Feb 1' },
                    reason: { type: Type.STRING },
                  },
                  required: ['subjectName', 'chapterTitle', 'marksWeightage', 'targetWindow', 'reason'],
                },
              },
              pt3Strategy: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              subjectWatchlist: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    subjectName: { type: Type.STRING },
                    remainingChapters: { type: Type.INTEGER },
                    remainingMarks: { type: Type.NUMBER },
                    actionTip: { type: Type.STRING },
                  },
                  required: ['subjectName', 'remainingChapters', 'remainingMarks', 'actionTip'],
                },
              },
            },
            required: [
              'paceStatus',
              'headline',
              'dailyPaceSummary',
              'pt3ReadinessNote',
              'priorityChapters',
              'pt3Strategy',
              'subjectWatchlist',
            ],
          },
        },
      })
    );

    const parsed = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Gemini returned an empty study analysis.'
    );
    res.json(parsed);
  } catch (err) {
    sendGeminiError(res, err, 'Failed to analyze remaining syllabus with Gemini.');
  }
});

// 8. Subject YouTube Playlist Auto-Mapper (Multi-Part Grouping + Missing Video Report)
const STRICT_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const STRICT_PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,64}$/;

interface RawPlaylistVideo {
  videoId: string;
  title: string;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .trim();
}

function extractStrictPlaylistId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  if (STRICT_PLAYLIST_ID_RE.test(trimmed) && !trimmed.includes('/') && !trimmed.includes('.')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    const allowedHost =
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be' ||
      host === 'youtube-nocookie.com' ||
      host.endsWith('.youtube-nocookie.com');
    if (!allowedHost) return null;

    const listParam = parsed.searchParams.get('list');
    if (listParam && STRICT_PLAYLIST_ID_RE.test(listParam)) {
      return listParam;
    }
  } catch {
    const match = trimmed.match(/[?&]list=([a-zA-Z0-9_-]{10,64})/);
    if (match?.[1] && STRICT_PLAYLIST_ID_RE.test(match[1])) {
      return match[1];
    }
  }

  return null;
}

function extractJsonObjectAfterMarker(html: string, marker: string): unknown | null {
  const markerIdx = html.indexOf(marker);
  if (markerIdx < 0) return null;

  const startBrace = html.indexOf('{', markerIdx + marker.length);
  if (startBrace < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startBrace; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(startBrace, i + 1));
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

function collectPlaylistRenderers(
  node: unknown,
  results: RawPlaylistVideo[],
  seen: Set<string>,
  meta: { playlistTitle?: string }
): void {
  if (!node || typeof node !== 'object') return;

  if (Array.isArray(node)) {
    for (const item of node) {
      collectPlaylistRenderers(item, results, seen, meta);
    }
    return;
  }

  const obj = node as Record<string, unknown>;

  if (
    !meta.playlistTitle &&
    obj.playlistMetadataRenderer &&
    typeof obj.playlistMetadataRenderer === 'object'
  ) {
    const titleVal = (obj.playlistMetadataRenderer as Record<string, unknown>).title;
    if (typeof titleVal === 'string' && titleVal.trim()) {
      meta.playlistTitle = titleVal.trim();
    }
  }

  const renderer = (obj.playlistVideoRenderer ||
    obj.playlistPanelVideoRenderer) as Record<string, unknown> | undefined;

  if (renderer && typeof renderer === 'object') {
    const vid = typeof renderer.videoId === 'string' ? renderer.videoId.trim() : '';
    if (STRICT_VIDEO_ID_RE.test(vid) && !seen.has(vid)) {
      let title = '';
      const titleObj = renderer.title as Record<string, unknown> | undefined;
      if (titleObj) {
        if (typeof titleObj.simpleText === 'string') {
          title = titleObj.simpleText.trim();
        } else if (Array.isArray(titleObj.runs)) {
          title = titleObj.runs
            .map((r) => (r && typeof r === 'object' ? String((r as Record<string, unknown>).text || '') : ''))
            .join('')
            .trim();
        }
      }
      if (title && !/^\[(deleted|private) video\]$/i.test(title)) {
        seen.add(vid);
        results.push({ videoId: vid, title });
      }
    }
    return;
  }

  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      collectPlaylistRenderers(val, results, seen, meta);
    }
  }
}

async function fetchYouTubePlaylistVideos(
  playlistId: string
): Promise<{ playlistTitle: string; videos: RawPlaylistVideo[]; source: 'html' | 'rss' }> {
  const safeId = encodeURIComponent(playlistId);
  const videos: RawPlaylistVideo[] = [];
  const seen = new Set<string>();
  const meta: { playlistTitle?: string } = {};

  // Primary: Official YouTube playlist page ytInitialData (up to 100+ items)
  try {
    const pageUrl = `https://www.youtube.com/playlist?list=${safeId}&hl=en`;
    const res = await fetch(pageUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(12000),
    });

    if (res.ok) {
      const html = await res.text();
      const markers = ['var ytInitialData =', 'window["ytInitialData"] =', 'ytInitialData ='];
      for (const marker of markers) {
        const data = extractJsonObjectAfterMarker(html, marker);
        if (data) {
          collectPlaylistRenderers(data, videos, seen, meta);
          if (videos.length > 0) break;
        }
      }
    }
  } catch (err) {
    console.warn('YouTube HTML playlist fetch fallback triggered:', err instanceof Error ? err.message : err);
  }

  if (videos.length > 0) {
    return {
      playlistTitle: meta.playlistTitle || `YouTube Playlist (${playlistId})`,
      videos,
      source: 'html',
    };
  }

  // Fallback: Official YouTube Atom RSS feed for playlist
  try {
    const rssUrl = `https://www.youtube.com/feeds/videos.xml?playlist_id=${safeId}`;
    const res = await fetch(rssUrl, {
      headers: {
        'User-Agent': 'aistudio-build',
        Accept: 'application/atom+xml, application/xml, text/xml',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (res.ok) {
      const xml = await res.text();
      const feedTitleMatch = xml.match(/<title>([\s\S]*?)<\/title>/i);
      const feedTitle = feedTitleMatch ? decodeXmlEntities(feedTitleMatch[1]) : '';

      const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
      let match: RegExpExecArray | null;
      while ((match = entryRegex.exec(xml)) !== null) {
        const entry = match[1];
        const vidMatch = entry.match(/<yt:videoId>([a-zA-Z0-9_-]{11})<\/yt:videoId>/i);
        const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/i);
        if (vidMatch?.[1] && STRICT_VIDEO_ID_RE.test(vidMatch[1]) && !seen.has(vidMatch[1])) {
          seen.add(vidMatch[1]);
          videos.push({
            videoId: vidMatch[1],
            title: titleMatch?.[1] ? decodeXmlEntities(titleMatch[1]) : `Video ${videos.length + 1}`,
          });
        }
      }

      if (videos.length > 0) {
        return {
          playlistTitle: feedTitle || `YouTube Playlist (${playlistId})`,
          videos,
          source: 'rss',
        };
      }
    }
  } catch (err) {
    console.warn('YouTube RSS playlist fetch failed:', err instanceof Error ? err.message : err);
  }

  return {
    playlistTitle: meta.playlistTitle || `YouTube Playlist (${playlistId})`,
    videos: [],
    source: 'html',
  };
}

function parseManualVideoLines(rawText: string): RawPlaylistVideo[] {
  const lines = (rawText || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const videos: RawPlaylistVideo[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const match = line.match(
      /(?:v=|youtu\.be\/|embed\/|shorts\/|^|\s|\|)([a-zA-Z0-9_-]{11})(?:$|[&#?\s|])/
    );
    const vid = match?.[1];
    if (!vid || !STRICT_VIDEO_ID_RE.test(vid) || seen.has(vid)) continue;
    seen.add(vid);

    const cleanedTitle = line
      .replace(/https?:\/\/\S+/gi, '')
      .replace(vid, '')
      .replace(/^[\s|\-–—:]+|[\s|\-–—:]+$/g, '')
      .trim();

    videos.push({
      videoId: vid,
      title: cleanedTitle || `Lecture Video ${videos.length + 1}`,
    });
  }

  return videos;
}

app.post('/api/youtube/import-playlist', async (req: Request, res: Response) => {
  try {
    const { playlistUrl, manualVideoLines, subjectName, chapters } = req.body as {
      playlistUrl?: string;
      manualVideoLines?: string;
      subjectName?: string;
      chapters?: Array<{ id: string; title: string }>;
    };

    if (!subjectName || !Array.isArray(chapters) || chapters.length === 0) {
      res.status(400).json({ error: 'Please select a subject with at least one chapter.' });
      return;
    }

    const sanitizedChapters = chapters
      .filter((c) => c && typeof c.id === 'string' && typeof c.title === 'string')
      .slice(0, 120);

    let playlistTitle = `${subjectName} Video List`;
    let extractedVideos: RawPlaylistVideo[] = [];

    if (playlistUrl && playlistUrl.trim()) {
      const playlistId = extractStrictPlaylistId(playlistUrl);
      if (!playlistId) {
        res.status(400).json({
          error:
            'Invalid YouTube Playlist URL. Please paste a valid youtube.com playlist link containing "list=..." (e.g., https://www.youtube.com/playlist?list=PL...).',
        });
        return;
      }

      const fetched = await fetchYouTubePlaylistVideos(playlistId);
      playlistTitle = fetched.playlistTitle;
      extractedVideos = fetched.videos;
    }

    if (extractedVideos.length === 0 && manualVideoLines && manualVideoLines.trim()) {
      extractedVideos = parseManualVideoLines(manualVideoLines);
    }

    if (extractedVideos.length === 0) {
      res.status(422).json({
        error:
          'Could not extract videos from this YouTube playlist (it may be private, empty, or temporarily blocked). Make sure the playlist is Public/Unlisted, or expand the "Manual Video List Fallback" option to paste video links & titles.',
      });
      return;
    }

    const cappedVideos = extractedVideos.slice(0, 200);
    const videoLookup = new Map<string, RawPlaylistVideo>();
    cappedVideos.forEach((v) => videoLookup.set(v.videoId, v));

    const chapterLookup = new Map<string, { id: string; title: string }>();
    sanitizedChapters.forEach((c) => chapterLookup.set(c.id, c));

    const ai = getAiClient();
    const prompt = `You are a precision Indian DAV Class 7 YouTube Lecture Playlist Mapper.
Map the extracted YouTube playlist videos to the exact syllabus chapters of "${subjectName}".

RULES:
1. MULTI-PART GROUPING: Multiple videos often belong to the SAME chapter (e.g., "Part 1", "Part 2", "Part 3", "Lecture 1", "Lecture 2", "Worksheet 1", "Worksheet 2", "Brain Teasers", "Exercise", "Solutions", "Q&A", "Explanation", "Summary"). Group ALL videos for the same chapter into that chapter's ordered "videos" array!
2. ORDERING: Order parts logically inside each chapter (Part 1 -> Part 2 -> Part 3 -> Worksheet/Exercise -> Brain Teasers/Q&A/Solutions).
3. TAB LABELS: Give every video a crisp, short UI tab label (max 16 chars), like "Part 1", "Part 2", "Part 3", "Worksheet 1", "Exercise", "Q&A", "Solutions", or "Full Lecture" if only 1 video matches.
4. STRICT VERIFICATION:
   - ONLY use exact "chapterId" values from the provided SYLLABUS CHAPTERS list.
   - ONLY use exact 11-character "videoId" values from the provided PLAYLIST VIDEOS list. NEVER invent, alter, or guess a videoId.
   - Match by chapter number AND/OR topic name (e.g., "Ch 5 Percentage", "Chapter 5 Application of Percentage", "Exponents", "पाठ 13 साहस को सलाम", Hindi/English transliterations).
   - If a playlist video belongs to a chapter NOT in the syllabus list (e.g., an excluded Term-1 chapter or a different class), DO NOT force-map it to the wrong chapter — omit it from mappings.
   - If a syllabus chapter has NO matching video in the playlist, DO NOT include it in mappings (so it appears cleanly in Missing Videos).

SYLLABUS CHAPTERS (${sanitizedChapters.length}):
${sanitizedChapters.map((c, i) => `${i + 1}. chapterId="${c.id}" | title="${c.title}"`).join('\n')}

PLAYLIST VIDEOS (${cappedVideos.length}):
${cappedVideos.map((v, i) => `${i + 1}. videoId="${v.videoId}" | title="${v.title}"`).join('\n')}

Return strictly valid JSON matching the schema.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mappings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    chapterId: { type: Type.STRING },
                    videos: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          videoId: { type: Type.STRING },
                          label: { type: Type.STRING },
                        },
                        required: ['videoId', 'label'],
                      },
                    },
                  },
                  required: ['chapterId', 'videos'],
                },
              },
            },
            required: ['mappings'],
          },
        },
      })
    );

    const parsed = parseJsonSafe<{
      mappings?: Array<{
        chapterId: string;
        videos: Array<{ videoId: string; label: string }>;
      }>;
    }>(response.text, 'Gemini returned an empty playlist mapping.');

    // Deterministic server-side verification & deduplication
    const matchedByChapter = new Map<
      string,
      Array<{ videoId: string; title: string; label: string }>
    >();
    const usedVideoIds = new Set<string>();

    for (const entry of parsed.mappings || []) {
      if (!entry || !chapterLookup.has(entry.chapterId)) continue;
      const existing = matchedByChapter.get(entry.chapterId) || [];
      const seenInChapter = new Set(existing.map((x) => x.videoId));

      for (const item of entry.videos || []) {
        const cleanId = (item.videoId || '').trim();
        const rawVid = videoLookup.get(cleanId);
        if (!rawVid || seenInChapter.has(cleanId)) continue;

        seenInChapter.add(cleanId);
        usedVideoIds.add(cleanId);
        existing.push({
          videoId: cleanId,
          title: rawVid.title,
          label: (item.label || `Part ${existing.length + 1}`).trim().slice(0, 22),
        });
      }

      if (existing.length > 0) {
        matchedByChapter.set(entry.chapterId, existing);
      }
    }

    const matchedChapters = sanitizedChapters
      .filter((c) => matchedByChapter.has(c.id))
      .map((c) => {
        const parts = matchedByChapter.get(c.id)!;
        // Normalize labels if there's 1 part vs multiple parts
        const normalizedParts = parts.map((p, idx) => ({
          videoId: p.videoId,
          title: p.title,
          label: p.label || (parts.length === 1 ? 'Full Lecture' : `Part ${idx + 1}`),
        }));
        return {
          chapterId: c.id,
          chapterTitle: c.title,
          videos: normalizedParts,
        };
      });

    const missingChapters = sanitizedChapters
      .filter((c) => !matchedByChapter.has(c.id))
      .map((c) => ({
        chapterId: c.id,
        chapterTitle: c.title,
      }));

    const unmatchedVideos = cappedVideos.filter((v) => !usedVideoIds.has(v.videoId));

    res.json({
      playlistTitle,
      totalVideosExtracted: cappedVideos.length,
      totalVideosMapped: usedVideoIds.size,
      matchedChapters,
      missingChapters,
      unmatchedVideos,
    });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to import and map YouTube playlist.');
  }
});

// 9. Incremental PYQ Question Paper Video / PDF Analyzer (Non-Destructive Batch Merger)
function extractStrictYouTubeVideoId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  if (STRICT_VIDEO_ID_RE.test(trimmed) && !trimmed.includes('/') && !trimmed.includes('.')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    const allowedHost =
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be' ||
      host === 'youtube-nocookie.com' ||
      host.endsWith('.youtube-nocookie.com');
    if (!allowedHost) return null;

    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return STRICT_VIDEO_ID_RE.test(seg) ? seg : null;
    }
    const vParam = parsed.searchParams.get('v');
    if (vParam && STRICT_VIDEO_ID_RE.test(vParam)) return vParam;

    const parts = parsed.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
      return STRICT_VIDEO_ID_RE.test(parts[1]) ? parts[1] : null;
    }
  } catch {
    return null;
  }
  return null;
}

app.post('/api/gemini/analyze-pyq-paper', async (req: Request, res: Response) => {
  try {
    const {
      subjectId,
      subjectName,
      chapters,
      autoDetectSubject,
      allSubjects,
      youtubeUrl,
      pdfBase64,
      fileName,
      fileSizeBytes,
      sourceIdOverride,
      examYearHint,
    } = req.body as {
      subjectId?: string;
      subjectName?: string;
      chapters?: Array<{ id: string; title: string }>;
      autoDetectSubject?: boolean;
      allSubjects?: Array<{
        id: string;
        name: string;
        chapters: Array<{ id: string; title: string }>;
      }>;
      youtubeUrl?: string;
      pdfBase64?: string;
      fileName?: string;
      fileSizeBytes?: number;
      sourceIdOverride?: string;
      examYearHint?: string;
    };

    const sanitizedAllSubjects = Array.isArray(allSubjects)
      ? allSubjects
          .filter(
            (s) =>
              s &&
              typeof s.id === 'string' &&
              typeof s.name === 'string' &&
              Array.isArray(s.chapters) &&
              s.chapters.length > 0
          )
          .slice(0, 12)
          .map((s) => ({
            id: s.id,
            name: s.name,
            chapters: s.chapters
              .filter((c) => c && typeof c.id === 'string' && typeof c.title === 'string')
              .slice(0, 40),
          }))
      : [];

    const useAutoDetect = Boolean(autoDetectSubject && sanitizedAllSubjects.length > 0);

    if (!useAutoDetect) {
      if (!subjectId || !subjectName || !Array.isArray(chapters) || chapters.length === 0) {
        res.status(400).json({
          error: 'Please select a target subject with chapters (or enable Auto-Detect Subject) before analyzing.',
        });
        return;
      }
    }

    if (!youtubeUrl?.trim() && !pdfBase64?.trim()) {
      res.status(400).json({ error: 'Provide a valid YouTube question paper URL or upload a PDF paper.' });
      return;
    }

    let videoId: string | null = null;
    if (youtubeUrl?.trim()) {
      videoId = extractStrictYouTubeVideoId(youtubeUrl);
      if (!videoId) {
        res.status(400).json({
          error: 'Invalid YouTube video URL. Please paste a valid youtube.com/watch?v=... or youtu.be/... link.',
        });
        return;
      }
    }

    const sanitizedChapters = !useAutoDetect
      ? (chapters || [])
          .filter((c) => c && typeof c.id === 'string' && typeof c.title === 'string')
          .slice(0, 80)
      : [];

    const ai = getAiClient();
    const parts: Array<
      | { text: string }
      | { fileData: { fileUri: string } }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    if (videoId) {
      parts.push({ fileData: { fileUri: `https://www.youtube.com/watch?v=${videoId}` } });
    } else if (pdfBase64) {
      parts.push({
        inlineData: {
          mimeType: 'application/pdf',
          data: pdfBase64,
        },
      });
    }

    const syllabusBlock = useAutoDetect
      ? `AVAILABLE SUBJECTS & CHAPTERS (FIRST detect which SINGLE subject this paper belongs to and set detectedSubjectId to its exact subjectId; THEN ONLY map chapterHotspots using chapterId values from THAT detected subject):
${sanitizedAllSubjects
  .map(
    (sub) =>
      `### subjectId: "${sub.id}" | subjectName: "${sub.name}"\n${sub.chapters
        .map((c) => `  - chapterId: "${c.id}" | title: "${c.title}"`)
        .join('\n')}`
  )
  .join('\n\n')}`
      : `EXACT SYLLABUS CHAPTERS FOR "${subjectName}" (set detectedSubjectId to "${subjectId}" and ONLY use chapterId values from this exact list):
${sanitizedChapters.map((c) => `- chapterId: "${c.id}" | title: "${c.title}"`).join('\n')}`;

    const prompt = `You are a precision DAV Class 7 Previous Year Question Paper (PYQ) analyzer.
Analyze the attached ${videoId ? 'YouTube question paper video' : `PDF question paper (${fileName || 'paper.pdf'})`}${useAutoDetect ? '' : ` for "${subjectName}"`}.

${syllabusBlock}

EXTRACT AND RETURN STRICT JSON:
1. detectedSubjectId: exact subjectId string from the syllabus above.
2. Exam metadata: title, examBoard, examYear (hint: "${examYearHint || 'Detect from paper'}"), fullMarks, durationMinutes, difficultyLevel.
3. Exact section-by-section marking scheme (sections[] with section, questionTypes, countAndMarks, totalMarks).
4. 2-4 crisp dppStyleRules describing the exact question phrasing, difficulty, and format seen in this paper for calibrating the AI DPP generator.
5. chapterHotspots[]: Map EVERY question seen in the paper to its matching chapterId from the detected subject's list above. For each matched chapter, provide:
   - chapterId (exact string from list above)
   - totalMarksInPaper (sum of marks from this chapter in this paper)
   - questionFormatsSeen (e.g., "MCQ (1M)", "Assertion-Reason (1M)", "Case-Study (4M)", "Short Answer (3M)", "Long Answer (5M)")
   - frequentlyAskedConcepts (2-4 crisp bullet points of key exam concepts tested)
   - sampleQuestions (exact/concise questions from the paper with questionNumber, questionType, marks, questionText)
   - dppFocusTips (1-2 specific tips for generating DAV-style DPP questions for this chapter)
6. A crisp 1-2 sentence summary of what was extracted (board, year, total marks, and top high-weightage chapters).`;

    parts.push({ text: prompt });

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedSubjectId: { type: Type.STRING },
              summary: { type: Type.STRING },
              title: { type: Type.STRING },
              examBoard: { type: Type.STRING },
              examYear: { type: Type.STRING },
              fullMarks: { type: Type.NUMBER },
              durationMinutes: { type: Type.NUMBER },
              difficultyLevel: { type: Type.STRING },
              sections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    section: { type: Type.STRING },
                    questionTypes: { type: Type.STRING },
                    countAndMarks: { type: Type.STRING },
                    totalMarks: { type: Type.NUMBER },
                  },
                  required: ['section', 'questionTypes', 'countAndMarks', 'totalMarks'],
                },
              },
              dppStyleRules: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              chapterHotspots: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    chapterId: { type: Type.STRING },
                    totalMarksInPaper: { type: Type.NUMBER },
                    questionFormatsSeen: { type: Type.ARRAY, items: { type: Type.STRING } },
                    frequentlyAskedConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
                    dppFocusTips: { type: Type.ARRAY, items: { type: Type.STRING } },
                    sampleQuestions: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          questionNumber: { type: Type.STRING },
                          questionType: { type: Type.STRING },
                          marks: { type: Type.NUMBER },
                          questionText: { type: Type.STRING },
                        },
                        required: ['questionType', 'marks', 'questionText'],
                      },
                    },
                  },
                  required: [
                    'chapterId',
                    'totalMarksInPaper',
                    'questionFormatsSeen',
                    'frequentlyAskedConcepts',
                    'sampleQuestions',
                  ],
                },
              },
            },
            required: [
              'detectedSubjectId',
              'summary',
              'title',
              'examBoard',
              'examYear',
              'fullMarks',
              'difficultyLevel',
              'sections',
              'dppStyleRules',
              'chapterHotspots',
            ],
          },
        },
      })
    );

    const parsed = parseJsonSafe<{
      detectedSubjectId?: string;
      summary: string;
      title: string;
      examBoard: string;
      examYear: string;
      fullMarks: number;
      durationMinutes?: number;
      difficultyLevel: string;
      sections: Array<{ section: string; questionTypes: string; countAndMarks: string; totalMarks: number }>;
      dppStyleRules: string[];
      chapterHotspots: Array<{
        chapterId: string;
        totalMarksInPaper: number;
        questionFormatsSeen: string[];
        frequentlyAskedConcepts: string[];
        dppFocusTips?: string[];
        sampleQuestions: Array<{
          questionNumber?: string;
          questionType: string;
          marks: number;
          questionText: string;
        }>;
      }>;
    }>(response.text, 'Gemini returned an empty response while analyzing the question paper.');

    // Resolve final subject & chapter lookup
    let resolvedSubjectId = subjectId || '';
    let resolvedSubjectName = subjectName || '';
    let resolvedChapters = sanitizedChapters;

    if (useAutoDetect) {
      const matchedSub =
        sanitizedAllSubjects.find((s) => s.id === parsed.detectedSubjectId) ||
        sanitizedAllSubjects.find(
          (s) =>
            parsed.title &&
            s.name &&
            parsed.title.toLowerCase().includes(s.name.toLowerCase().split(' ')[0])
        ) ||
        sanitizedAllSubjects[0];
      resolvedSubjectId = matchedSub.id;
      resolvedSubjectName = matchedSub.name;
      resolvedChapters = matchedSub.chapters;
    }

    const chapterLookup = new Map(resolvedChapters.map((c) => [c.id, c]));

    const nowIso = new Date().toISOString();
    const safeOverride =
      typeof sourceIdOverride === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(sourceIdOverride)
        ? sourceIdOverride
        : null;
    const sourceId =
      safeOverride ||
      (videoId
        ? `yt-${videoId}`
        : `pdf-${resolvedSubjectId}-${Date.now().toString(36)}`);

    const byChapter: Record<string, unknown> = {};
    let extractedQuestionsCount = 0;

    for (const item of parsed.chapterHotspots || []) {
      const targetChapter = chapterLookup.get(item.chapterId);
      if (!targetChapter) continue;

      const marks = Math.max(1, Number(item.totalMarksInPaper) || 1);
      const samples = (item.sampleQuestions || [])
        .filter((q) => q && q.questionText?.trim())
        .map((q, idx) => ({
          id: `${sourceId}-${targetChapter.id}-q${idx + 1}`,
          questionNumber: q.questionNumber || undefined,
          questionType: q.questionType || 'Short Answer',
          marks: Math.max(1, Number(q.marks) || 1),
          questionText: q.questionText.trim(),
          sourceId,
          examYear: parsed.examYear || examYearHint || 'PYQ Paper',
        }));
      extractedQuestionsCount += samples.length;

      byChapter[targetChapter.id] = {
        chapterId: targetChapter.id,
        subjectId: resolvedSubjectId,
        chapterTitle: targetChapter.title,
        hotspotLevel: marks >= 5 ? 'High' : marks >= 3 ? 'Medium' : 'Recurring',
        totalPyqMarksSeen: marks,
        appearancesCount: 1,
        questionFormatsSeen: item.questionFormatsSeen || [],
        frequentlyAskedConcepts: item.frequentlyAskedConcepts || [],
        sampleQuestions: samples,
        dppFocusTips: item.dppFocusTips || [],
        sourceIds: [sourceId],
      };
    }

    const matchedChaptersCount = Object.keys(byChapter).length;
    const finalSummary =
      parsed.summary ||
      `Extracted ${matchedChaptersCount} hotspot chapters (${extractedQuestionsCount} questions) from ${parsed.title || fileName || resolvedSubjectName}.`;

    const source = {
      id: sourceId,
      subjectId: resolvedSubjectId,
      subjectName: resolvedSubjectName,
      title: parsed.title || fileName || `${resolvedSubjectName} Question Paper`,
      sourceType: (videoId ? 'youtube' : 'pdf') as 'youtube' | 'pdf',
      sourceUrl: videoId ? `https://youtu.be/${videoId}` : undefined,
      videoId: videoId || undefined,
      fileName: !videoId && fileName ? fileName : undefined,
      fileSizeBytes: !videoId && typeof fileSizeBytes === 'number' ? fileSizeBytes : undefined,
      analysisSummary: finalSummary,
      matchedChaptersCount,
      extractedQuestionsCount,
      examBoard: parsed.examBoard || 'D.A.V. Public Schools',
      examYear: parsed.examYear || examYearHint || 'PYQ Paper',
      fullMarks: Number(parsed.fullMarks) || 70,
      durationMinutes: Number(parsed.durationMinutes) || 180,
      difficultyLevel: parsed.difficultyLevel || 'Moderate',
      analyzedAt: nowIso,
    };

    const incomingPyqData = {
      schemaVersion: 1,
      lastUpdatedAt: nowIso,
      analyzedSources: [source],
      bySubject: {
        [resolvedSubjectId]: {
          subjectId: resolvedSubjectId,
          subjectName: resolvedSubjectName,
          fullMarks: source.fullMarks,
          durationMinutes: source.durationMinutes,
          difficultyLevel: source.difficultyLevel,
          sections: parsed.sections || [],
          dppStyleRules: parsed.dppStyleRules || [],
          sourceIds: [sourceId],
        },
      },
      byChapter,
    };

    res.json({
      sourceId,
      detectedSubjectId: resolvedSubjectId,
      detectedSubjectName: resolvedSubjectName,
      summary: finalSummary,
      matchedChaptersCount,
      extractedQuestionsCount,
      incomingPyqData,
    });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to analyze question paper with Gemini.');
  }
});

// 10. Mandatory Chapter-Wise DAV Exam Blueprint Analyzer (PDF, Image, Pasted Text, or Full-Syllabus Audit)
const ALLOWED_BLUEPRINT_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

app.post('/api/gemini/analyze-blueprint', async (req: Request, res: Response) => {
  try {
    const {
      examLabel,
      targetSubjectId,
      allSubjects,
      fileBase64,
      mimeType,
      fileName,
      blueprintText,
      auditMissingMode,
      pyqSummaryBySubject,
    } = req.body as {
      examLabel?: string;
      targetSubjectId?: string;
      allSubjects?: Array<{
        id: string;
        name: string;
        totalMarks: number;
        chapters: Array<{ id: string; title: string; marksWeightage: number }>;
      }>;
      fileBase64?: string;
      mimeType?: string;
      fileName?: string;
      blueprintText?: string;
      auditMissingMode?: boolean;
      pyqSummaryBySubject?: Record<string, string>;
    };

    const sanitizedSubjects = Array.isArray(allSubjects)
      ? allSubjects
          .filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string')
          .slice(0, 12)
          .map((s) => ({
            id: s.id,
            name: s.name,
            totalMarks: Number(s.totalMarks) || 70,
            chapters: (Array.isArray(s.chapters) ? s.chapters : [])
              .filter((c) => c && typeof c.id === 'string' && typeof c.title === 'string')
              .slice(0, 45),
          }))
      : [];

    if (sanitizedSubjects.length === 0) {
      res.status(400).json({ error: 'Load your syllabus subjects first before analyzing a blueprint.' });
      return;
    }

    const isAudit = Boolean(auditMissingMode);
    if (!isAudit && !fileBase64?.trim() && !blueprintText?.trim()) {
      res.status(400).json({
        error: 'Upload a DAV Blueprint PDF/image or paste the blueprint text to analyze.',
      });
      return;
    }

    if (fileBase64?.trim()) {
      const normalizedMime = (mimeType || 'application/pdf').toLowerCase();
      if (!ALLOWED_BLUEPRINT_MIMES.has(normalizedMime)) {
        res.status(400).json({
          error: 'Unsupported blueprint file type. Upload a PDF, PNG, JPG, or WEBP file.',
        });
        return;
      }
    }

    const scopeSubjects =
      targetSubjectId && targetSubjectId !== 'auto'
        ? sanitizedSubjects.filter((s) => s.id === targetSubjectId)
        : sanitizedSubjects;

    if (scopeSubjects.length === 0) {
      res.status(400).json({ error: 'Selected target subject was not found in your syllabus.' });
      return;
    }

    const ai = getAiClient();
    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    if (!isAudit && fileBase64?.trim()) {
      const resolvedMime =
        (mimeType || 'application/pdf').toLowerCase() === 'image/jpg'
          ? 'image/jpeg'
          : (mimeType || 'application/pdf').toLowerCase();
      parts.push({
        inlineData: {
          mimeType: resolvedMime,
          data: fileBase64,
        },
      });
    }

    const syllabusContext = scopeSubjects
      .map((sub) => {
        const pyqNote = pyqSummaryBySubject?.[sub.id]
          ? `\n  Vault PYQ Pattern Reference: ${pyqSummaryBySubject[sub.id]}`
          : '';
        return `### subjectId: "${sub.id}" | subjectName: "${sub.name}" (Total: ${sub.totalMarks}M)${pyqNote}\n${sub.chapters
          .map((c) => `  - chapterId: "${c.id}" | title: "${c.title}" | currentMarks: ${c.marksWeightage}M`)
          .join('\n')}`;
      })
      .join('\n\n');

    const prompt = isAudit
      ? `You are a precision DAV Class 7 Exam Blueprint Strategist running a MANDATORY FULL-SYLLABUS CHAPTER BLUEPRINT AUDIT.
Ensure EVERY SINGLE CHAPTER listed below receives an accurate DAV exam blueprint analysis based on its weightage and Vault PYQ patterns.

Exam Label: "${examLabel || 'DAV Upcoming Exam Blueprint'}"

CURRENT SYLLABUS CHAPTERS TO ANALYZE (Return EVERY chapter with its exact matchedChapterId):
${syllabusContext}

MANDATORY RULES:
1. Return an entry inside subjects[] for EVERY subject listed above and EVERY chapter inside it (use the exact subjectId and matchedChapterId).
2. For EVERY chapter, compute:
   - includedInUpcoming: true
   - blueprintMarks: realistic DAV marks weightage (preserve currentMarks unless clearly 0)
   - questionSplit: array of { questionType, count, marksPerQuestion, totalMarks } whose totalMarks sum to blueprintMarks (using realistic DAV formats: MCQ, Assertion-Reason, Case-Study, Short Answer, Long Answer, Diagram/Map/Grammar)
   - priorityTier: "Must-Master" (7M+ or major long-answer chapter), "High-ROI" (4-6M), or "Standard" (1-3M)
   - studyFocusTip: 1 crisp, practical exam-prep tip tailored to the exact question split for this chapter.
3. Return strictly valid JSON.`
      : `You are a precision DAV Class 7 Official Exam Blueprint Analyzer.
Analyze the attached ${fileBase64 ? `blueprint file (${fileName || 'blueprint'})` : 'pasted DAV blueprint text'} carefully.
CRITICAL: Chapters for upcoming exams (PT-4, Half-Yearly, Annual) CAN CHANGE compared to the student's current syllabus!

Exam Label Hint: "${examLabel || 'Detect exact exam name & year from blueprint'}"

STUDENT'S CURRENT SYLLABUS (Match existing chapters to their exact subjectId & chapterId whenever they refer to the same chapter; if the blueprint introduces a BRAND-NEW chapter not in this list, set matchedChapterId to "" so the app previews adding it!):
${syllabusContext}
${blueprintText?.trim() ? `\nPASTED BLUEPRINT CONTENT:\n${blueprintText.slice(0, 20000)}` : ''}

MANDATORY EXTRACTION RULES:
1. ONLY include subjects in subjects[] that are ACTUALLY covered in this uploaded blueprint. Match each subject to its exact subjectId from the list above.
2. Within every covered subject, list EVERY chapter mentioned in the blueprint:
   - If it matches an existing chapter in that subject, set matchedChapterId to its exact chapterId.
   - If it is a NEW chapter introduced by this upcoming blueprint, set matchedChapterId to "" and provide its clean chapterTitle (e.g., "Ch 09: Congruent Triangles").
   - If the blueprint explicitly marks a chapter as Excluded / Deleted / Not Included, set includedInUpcoming: false and blueprintMarks: 0.
   - For every included chapter, ALWAYS provide its exact blueprintMarks AND a complete questionSplit[] ({ questionType, count, marksPerQuestion, totalMarks }). If the blueprint only gives total chapter marks without a question-type table, derive a realistic DAV Class 7 question split summing exactly to blueprintMarks using the subject's Vault PYQ pattern!
   - Assign priorityTier: "Must-Master", "High-ROI", "Standard", or "Excluded".
   - Provide a crisp 1-sentence studyFocusTip per chapter.
3. Provide a concise 1-2 sentence summary highlighting exam name, covered subjects, and any added/changed/dropped chapters detected.
Return strictly valid JSON.`;

    parts.push({ text: prompt });

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              examLabel: { type: Type.STRING },
              summary: { type: Type.STRING },
              subjects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    subjectId: { type: Type.STRING },
                    subjectName: { type: Type.STRING },
                    totalBlueprintMarks: { type: Type.NUMBER },
                    chapters: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          matchedChapterId: { type: Type.STRING },
                          chapterTitle: { type: Type.STRING },
                          includedInUpcoming: { type: Type.BOOLEAN },
                          blueprintMarks: { type: Type.NUMBER },
                          priorityTier: { type: Type.STRING },
                          termOrigin: { type: Type.STRING },
                          studyFocusTip: { type: Type.STRING },
                          questionSplit: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                questionType: { type: Type.STRING },
                                count: { type: Type.INTEGER },
                                marksPerQuestion: { type: Type.NUMBER },
                                totalMarks: { type: Type.NUMBER },
                              },
                              required: ['questionType', 'count', 'marksPerQuestion', 'totalMarks'],
                            },
                          },
                        },
                        required: [
                          'chapterTitle',
                          'includedInUpcoming',
                          'blueprintMarks',
                          'questionSplit',
                          'studyFocusTip',
                        ],
                      },
                    },
                  },
                  required: ['subjectId', 'subjectName', 'totalBlueprintMarks', 'chapters'],
                },
              },
            },
            required: ['title', 'examLabel', 'summary', 'subjects'],
          },
        },
      })
    );

    const parsed = parseJsonSafe<{
      title: string;
      examLabel: string;
      summary: string;
      subjects: Array<{
        subjectId: string;
        subjectName: string;
        totalBlueprintMarks: number;
        chapters: Array<{
          matchedChapterId?: string;
          chapterTitle: string;
          includedInUpcoming: boolean;
          blueprintMarks: number;
          priorityTier?: string;
          termOrigin?: string;
          studyFocusTip: string;
          questionSplit: Array<{
            questionType: string;
            count: number;
            marksPerQuestion: number;
            totalMarks: number;
          }>;
        }>;
      }>;
    }>(response.text, 'Gemini returned an empty response while analyzing the DAV blueprint.');

    // Validate subject IDs strictly against scopeSubjects (fuzzy fallback by subjectName)
    const subjectById = new Map(scopeSubjects.map((s) => [s.id, s]));
    const normalizedGroups = (parsed.subjects || [])
      .map((grp) => {
        const direct = subjectById.get(grp.subjectId);
        const byName =
          direct ||
          scopeSubjects.find(
            (s) =>
              grp.subjectName &&
              (s.name.toLowerCase().includes(grp.subjectName.toLowerCase().split(' ')[0]) ||
                grp.subjectName.toLowerCase().includes(s.name.toLowerCase().split(' ')[0]))
          );
        if (!byName) return null;

        const validChapterIds = new Set(byName.chapters.map((c) => c.id));
        const normalizedChapters = (grp.chapters || []).map((ch) => ({
          matchedChapterId:
            ch.matchedChapterId && validChapterIds.has(ch.matchedChapterId)
              ? ch.matchedChapterId
              : null,
          chapterTitle: (ch.chapterTitle || '').trim(),
          includedInUpcoming: Boolean(ch.includedInUpcoming),
          blueprintMarks: Math.max(0, Number(ch.blueprintMarks) || 0),
          priorityTier:
            ch.priorityTier === 'Must-Master' ||
            ch.priorityTier === 'High-ROI' ||
            ch.priorityTier === 'Standard' ||
            ch.priorityTier === 'Excluded'
              ? ch.priorityTier
              : undefined,
          termOrigin:
            ch.termOrigin === 'Term-1 Carryover' ? ('Term-1 Carryover' as const) : ('Term-2' as const),
          studyFocusTip: (ch.studyFocusTip || '').trim(),
          questionSplit: Array.isArray(ch.questionSplit) ? ch.questionSplit : [],
        }));

        return {
          subjectId: byName.id,
          subjectName: byName.name,
          examLabel: parsed.examLabel || examLabel || 'DAV Exam Blueprint',
          totalBlueprintMarks: Number(grp.totalBlueprintMarks) || byName.totalMarks,
          chapters: normalizedChapters.filter((c) => c.chapterTitle),
        };
      })
      .filter((g): g is NonNullable<typeof g> => g !== null && g.chapters.length > 0);

    if (normalizedGroups.length === 0) {
      res.status(422).json({
        error:
          'Could not match any chapters from this blueprint to your subjects. Try selecting the specific subject or pasting the blueprint text clearly.',
      });
      return;
    }

    const blueprintId = `bp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

    res.json({
      blueprintId,
      title: parsed.title || fileName || `${parsed.examLabel || examLabel || 'DAV Blueprint'}`,
      examLabel: parsed.examLabel || examLabel || 'DAV Exam Blueprint',
      summary:
        parsed.summary ||
        `Analyzed ${normalizedGroups.reduce((s, g) => s + g.chapters.length, 0)} chapters across ${normalizedGroups.length} subject(s).`,
      subjects: normalizedGroups,
    });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to analyze DAV exam blueprint with Gemini.');
  }
});

// 11. Smart-parse partial PT-4 portion text (WhatsApp message, teacher note, partial syllabus) into exact syllabus chapters
app.post('/api/gemini/parse-pt3-portion', async (req: Request, res: Response) => {
  try {
    const { rawText, allSubjects, referenceYear } = req.body as {
      rawText?: string;
      allSubjects?: Array<{
        id: string;
        name: string;
        chapters: Array<{ id: string; title: string }>;
      }>;
      referenceYear?: number;
    };

    if (!rawText || rawText.trim().length < 3) {
      res.status(400).json({ error: 'Please paste or type at least one PT-4 subject or chapter note.' });
      return;
    }
    if (!Array.isArray(allSubjects) || allSubjects.length === 0) {
      res.status(400).json({ error: 'No syllabus subjects loaded to match against.' });
      return;
    }

    const ai = getAiClient();
    const syllabusCatalog = allSubjects
      .map(
        (s) =>
          `SUBJECT: ${s.name} (subjectId: "${s.id}")\n` +
          s.chapters.map((c) => `  - [${c.id}] ${c.title}`).join('\n')
      )
      .join('\n\n');

    const prompt = `You are a DAV Class 7 academic assistant parsing a student's partial PT-4 (Periodic Test 4) syllabus note.
The student may only have partial info right now (e.g., WhatsApp message from school, some subjects confirmed, some partial, some "TBD / not told yet").

STUDENT'S RAW PT-4 PORTION NOTE:
"""
${rawText.slice(0, 12000)}
"""

EXISTING SYLLABUS CATALOG (use exact subjectId and exact chapterId whenever a chapter matches):
${syllabusCatalog}

RULES:
1. Only output entries for subjects actually mentioned in the student's note (leave unmentioned subjects untouched).
2. Match chapter numbers or chapter names carefully to exact \`chapterId\` values from the catalog above.
3. Any extra topic/grammar/unlisted item not matching an existing chapter ID (e.g., "Grammar: Tenses", "Letter Writing", "Map work") goes into \`customTopics\`.
4. Set \`status\`:
   - "confirmed" if the subject's PT-4 portion looks complete/finalized
   - "partial" if the note says "more coming", "so far", "maybe", or seems incomplete
   - "tbd" if the note says "not announced yet", "abhi nahi bataya", "TBD", etc.
5. If a specific exam date is mentioned for a subject, format it as YYYY-MM-DD (using year ${referenceYear || new Date().getFullYear()} or next occurrence in Jan/Feb). Otherwise leave \`examDate\` empty string "".
6. Keep \`notes\` concise (any caveat the student mentioned for that subject).
7. Return strictly valid JSON matching the schema.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              subjects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    subjectId: { type: Type.STRING },
                    status: {
                      type: Type.STRING,
                      description: 'Must be one of: confirmed, partial, tbd',
                    },
                    examDate: {
                      type: Type.STRING,
                      description: 'YYYY-MM-DD if explicitly mentioned, else empty string',
                    },
                    matchedChapterIds: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    customTopics: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    notes: { type: Type.STRING },
                  },
                  required: ['subjectId', 'status', 'matchedChapterIds', 'customTopics'],
                },
              },
            },
            required: ['summary', 'subjects'],
          },
        },
      })
    );

    const parsed = parseJsonSafe<{
      summary?: string;
      subjects?: Array<{
        subjectId: string;
        status: string;
        examDate?: string;
        matchedChapterIds: string[];
        customTopics: string[];
        notes?: string;
      }>;
    }>(response.text, 'Gemini returned an empty response while parsing PT-4 text.');

    const validSubjectMap = new Map(allSubjects.map((s) => [s.id, s]));
    const cleanedSubjects = (parsed.subjects || [])
      .map((item) => {
        const sub = validSubjectMap.get(item.subjectId);
        if (!sub) return null;
        const validChapterIds = new Set(sub.chapters.map((c) => c.id));
        const safeChapterIds = Array.from(
          new Set((item.matchedChapterIds || []).filter((id) => validChapterIds.has(id)))
        );
        const safeStatus =
          item.status === 'confirmed' || item.status === 'partial' || item.status === 'tbd'
            ? item.status
            : safeChapterIds.length > 0 || (item.customTopics || []).length > 0
              ? 'partial'
              : 'tbd';
        const safeDate =
          item.examDate && /^\d{4}-\d{2}-\d{2}$/.test(item.examDate.trim())
            ? item.examDate.trim()
            : '';
        return {
          subjectId: sub.id,
          status: safeStatus as 'confirmed' | 'partial' | 'tbd',
          examDate: safeDate,
          chapterIds: safeChapterIds,
          customTopics: (item.customTopics || []).map((t) => t.trim()).filter(Boolean),
          notes: (item.notes || '').trim(),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    res.json({
      summary:
        parsed.summary ||
        `Matched PT-4 portion across ${cleanedSubjects.length} subject(s). You can edit anything anytime.`,
      subjects: cleanedSubjects,
    });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to parse PT-4 portion note with Gemini.');
  }
});

// 12. AI PT-4 Smart Rescheduler & Complete Study Plan Generator
app.post('/api/gemini/reschedule-pt3', async (req: Request, res: Response) => {
  try {
    const {
      todayISO,
      pt3ExamTitle,
      pt3ExamDate,
      fullSyllabusGoalDate,
      dailyTargetChapters,
      pt3Subjects,
      otherPendingChapters,
    } = req.body as {
      todayISO?: string;
      pt3ExamTitle?: string;
      pt3ExamDate?: string;
      fullSyllabusGoalDate?: string;
      dailyTargetChapters?: number;
      pt3Subjects?: Array<{
        subjectId: string;
        subjectName: string;
        tier: number;
        status: 'confirmed' | 'partial' | 'tbd';
        examDate?: string;
        notes?: string;
        customTopics: string[];
        chapters: Array<{
          id: string;
          title: string;
          status: string;
          marksWeightage: number;
          priorityTier?: string;
          questionSplitSummary?: string;
          isPyqHotspot?: boolean;
        }>;
      }>;
      otherPendingChapters?: Array<{
        id: string;
        subjectId: string;
        subjectName: string;
        tier: number;
        title: string;
        marksWeightage: number;
        status: string;
      }>;
    };

    if (!todayISO || !pt3ExamDate || !Array.isArray(pt3Subjects)) {
      res.status(400).json({ error: 'Missing PT-4 dates or subject portion data.' });
      return;
    }

    const totalSelectedChapters = pt3Subjects.reduce((sum, s) => sum + (s.chapters?.length || 0), 0);
    const totalCustomTopics = pt3Subjects.reduce((sum, s) => sum + (s.customTopics?.length || 0), 0);
    if (totalSelectedChapters === 0 && totalCustomTopics === 0) {
      res.status(400).json({
        error: 'Add at least one PT-4 chapter or topic first before running AI Reschedule.',
      });
      return;
    }

    const ai = getAiClient();
    const targetPace = Math.max(1, Math.min(6, Number(dailyTargetChapters) || 2));

    const prompt = `You are an elite DAV Class 7 Academic Strategist & Exam Scheduler.
A student has entered their CURRENT (possibly partial) PT-4 exam portion and wants you to RESCHEDULE their syllabus and build a complete, realistic PT-4 sprint plan.

DATES & CONSTRAINTS:
- Today: ${todayISO}
- Overall PT-4 Start Date (${pt3ExamTitle || 'PT-4 Examination'}): ${pt3ExamDate}
- Full Annual Syllabus Target Date: ${fullSyllabusGoalDate || pt3ExamDate}
- Preferred Daily Pace: ~${targetPace} chapters/day (can slightly flex if exam is very close)

PT-4 PORTION ENTERED SO FAR (subjects may be "confirmed", "partial", or "tbd"):
${JSON.stringify(pt3Subjects, null, 2)}

REMAINING NON-PT-4 FINAL EXAM CHAPTERS (to schedule AFTER PT-4 or in light overflow slots so Annual Exam target stays on track):
${JSON.stringify((otherPendingChapters || []).slice(0, 60), null, 2)}

CRITICAL SCHEDULING & STRATEGY RULES:
1. PT-4 PRIORITY FIRST: Every incomplete PT-4 chapter (status Pending, Backlog, or Needs Revision) MUST be assigned a \`scheduledDate\` (YYYY-MM-DD) between ${todayISO} and AT LEAST 1 day BEFORE its subject's \`examDate\` (or before ${pt3ExamDate} if no subject-specific date is set).
2. COMPLETED PT-4 CHAPTERS: Do NOT move already Completed chapters backward into heavy fresh study; instead include a brief "PYQ & DPP Drill" or "Fast Revision" task in \`dailyPlan\` 1–2 days before the exam!
3. RESPECT SUBJECT-SPECIFIC EXAM DATES: If Science is on an earlier date than Hindi, finish Science PT-4 chapters first.
4. INTERLEAVING & WEIGHTAGE: Pair heavy Tier-1 (Maths/Science/SST) chapters with lighter/language chapters on the same day. Put Must-Master blueprint & PYQ hotspot chapters earlier so the student has revision time.
5. PARTIAL / TBD SUBJECTS: Keep 1–2 smart buffer slots before PT-4 (and explain in \`unannouncedSubjectsAdvice\`) so if teachers announce remaining chapters later, the student can plug them in and re-run without falling behind.
6. POST-PT-4 FULL SYLLABUS SAFETY: For \`otherPendingChapters\` (non-PT-4 Final Exam chapters), assign them \`scheduledDate\` values AFTER ${pt3ExamDate} up to ${fullSyllabusGoalDate || pt3ExamDate} in \`chapterScheduleUpdates\` so the student's Today's Class stays laser-focused on PT-4 right now!
7. \`dailyPlan\`: Return a clear, day-by-day plan from ${todayISO} up to ${pt3ExamDate} (max 18 days; if more days remain, group the immediate next 14 days + final pre-exam revision days). Every task linked to a syllabus chapter MUST include its exact \`chapterId\` and \`subjectId\`. Include \`customTopics\` as tasks too (with empty \`chapterId: ""\`).
8. Return strictly valid JSON matching the schema.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              readinessHeadline: { type: Type.STRING },
              strategySummary: { type: Type.STRING },
              unannouncedSubjectsAdvice: { type: Type.STRING },
              chapterScheduleUpdates: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    chapterId: { type: Type.STRING },
                    scheduledDate: {
                      type: Type.STRING,
                      description: 'Exact YYYY-MM-DD date',
                    },
                  },
                  required: ['chapterId', 'scheduledDate'],
                },
              },
              dailyPlan: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    date: { type: Type.STRING, description: 'YYYY-MM-DD' },
                    dayLabel: { type: Type.STRING, description: 'e.g., Day 1 · Sun, 13 Dec' },
                    focusTitle: { type: Type.STRING },
                    tasks: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          subjectId: { type: Type.STRING },
                          subjectName: { type: Type.STRING },
                          chapterId: { type: Type.STRING },
                          chapterTitle: { type: Type.STRING },
                          taskType: {
                            type: Type.STRING,
                            description: 'One of: Fresh Study, Fast Revision, PYQ & DPP Drill, Mock & Buffer',
                          },
                          reason: { type: Type.STRING },
                        },
                        required: ['subjectId', 'subjectName', 'chapterTitle', 'taskType', 'reason'],
                      },
                    },
                  },
                  required: ['date', 'dayLabel', 'focusTitle', 'tasks'],
                },
              },
              subjectTips: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    subjectName: { type: Type.STRING },
                    statusNote: { type: Type.STRING },
                    priorityTip: { type: Type.STRING },
                  },
                  required: ['subjectName', 'statusNote', 'priorityTip'],
                },
              },
            },
            required: [
              'readinessHeadline',
              'strategySummary',
              'unannouncedSubjectsAdvice',
              'chapterScheduleUpdates',
              'dailyPlan',
              'subjectTips',
            ],
          },
        },
      })
    );

    const parsed = parseJsonSafe<{
      readinessHeadline?: string;
      strategySummary?: string;
      unannouncedSubjectsAdvice?: string;
      chapterScheduleUpdates?: Array<{ chapterId: string; scheduledDate: string }>;
      dailyPlan?: Array<{
        date: string;
        dayLabel: string;
        focusTitle: string;
        tasks: Array<{
          subjectId: string;
          subjectName: string;
          chapterId?: string;
          chapterTitle: string;
          taskType: string;
          reason: string;
        }>;
      }>;
      subjectTips?: Array<{
        subjectName: string;
        statusNote: string;
        priorityTip: string;
      }>;
    }>(response.text, 'Gemini returned an empty response while rescheduling PT-4.');

    const cleanUpdates = (parsed.chapterScheduleUpdates || []).filter(
      (u) => u && u.chapterId && /^\d{4}-\d{2}-\d{2}$/.test((u.scheduledDate || '').trim())
    );

    res.json({
      readinessHeadline:
        parsed.readinessHeadline || 'PT-4 Priority Schedule Ready',
      strategySummary:
        parsed.strategySummary ||
        'All entered PT-4 chapters have been moved ahead of your PT-4 exam date with revision buffers.',
      unannouncedSubjectsAdvice:
        parsed.unannouncedSubjectsAdvice ||
        'Buffer slots are preserved for unannounced subjects — add new chapters anytime and click AI Reschedule again.',
      chapterScheduleUpdates: cleanUpdates,
      dailyPlan: Array.isArray(parsed.dailyPlan) ? parsed.dailyPlan : [],
      subjectTips: Array.isArray(parsed.subjectTips) ? parsed.subjectTips : [],
    });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to reschedule PT-4 portion with Gemini.');
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`VK-PW Topper Engine running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
