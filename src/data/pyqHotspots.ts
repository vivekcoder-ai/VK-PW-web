import type {
  Chapter,
  PyqChapterHotspot,
  PyqHotspotLevel,
  PyqHotspotsData,
  PyqPaperSource,
  PyqQuestionSample,
  PyqSubjectPattern,
  Subject,
} from '../types';

const BATCH_1_DATE = '2026-01-10T00:00:00.000Z';

/**
 * Initial PYQ Hotspots & Exam Pattern Knowledge Base extracted directly from
 * the 6 attached DAV Class VII Annual Question Paper (2025–26, Bihar Zone) YouTube videos:
 *  - SST:   https://youtu.be/AxWpao_iDFM
 *  - SCI:   https://youtu.be/iLo2Lh8pt6o
 *  - MATHS: https://youtu.be/vTAL70OXfYk
 *  - SANS:  https://youtu.be/faB0f69AAb0
 *  - HINDI: https://youtu.be/bXZuzOfl1mA
 *  - ENG:   https://youtu.be/xgxp9mA5dJI
 *
 * Designed for non-destructive incremental merging via `mergePyqHotspotsData()`
 * whenever additional YouTube paper batches or PDFs are added later.
 */
export const INITIAL_PYQ_HOTSPOTS_DATA: PyqHotspotsData = {
  schemaVersion: 1,
  lastUpdatedAt: BATCH_1_DATE,
  analyzedSources: [
    {
      id: 'yt-AxWpao_iDFM',
      subjectId: 'sub-sst',
      subjectName: 'Social Science',
      title: 'DAV Class 7 Social Science Annual Question Paper (2025–26)',
      sourceType: 'youtube',
      sourceUrl: 'https://youtu.be/AxWpao_iDFM',
      videoId: 'AxWpao_iDFM',
      examBoard: 'D.A.V. Public Schools (Bihar Zone)',
      examYear: 'Annual Exam 2025–26',
      fullMarks: 70,
      durationMinutes: 180,
      difficultyLevel: 'Moderate (Concept + Map/Diagram)',
      analyzedAt: BATCH_1_DATE,
    },
    {
      id: 'yt-iLo2Lh8pt6o',
      subjectId: 'sub-sci',
      subjectName: 'Science & Technology',
      title: 'DAV Class 7 Science Annual Question Paper (2025–26)',
      sourceType: 'youtube',
      sourceUrl: 'https://youtu.be/iLo2Lh8pt6o',
      videoId: 'iLo2Lh8pt6o',
      examBoard: 'D.A.V. Public Schools (Bihar Zone)',
      examYear: 'Annual Exam 2025–26',
      fullMarks: 70,
      durationMinutes: 180,
      difficultyLevel: 'Easy to Moderate (Experiments + Diagrams)',
      analyzedAt: BATCH_1_DATE,
    },
    {
      id: 'yt-vTAL70OXfYk',
      subjectId: 'sub-math',
      subjectName: 'Mathematics',
      title: 'DAV Class 7 Mathematics Annual Question Paper (2025–26)',
      sourceType: 'youtube',
      sourceUrl: 'https://youtu.be/vTAL70OXfYk',
      videoId: 'vTAL70OXfYk',
      examBoard: 'D.A.V. Public Schools (Bihar Zone)',
      examYear: 'Annual Exam 2025–26',
      fullMarks: 70,
      durationMinutes: 180,
      difficultyLevel: 'Moderate / Standard (Proofs + Word Problems)',
      analyzedAt: BATCH_1_DATE,
    },
    {
      id: 'yt-faB0f69AAb0',
      subjectId: 'sub-skt',
      subjectName: 'Sanskrit (संस्कृतम्)',
      title: 'DAV Class 7 Sanskrit Annual Question Paper (2025–26)',
      sourceType: 'youtube',
      sourceUrl: 'https://youtu.be/faB0f69AAb0',
      videoId: 'faB0f69AAb0',
      examBoard: 'D.A.V. Public Schools (Bihar Zone)',
      examYear: 'Annual Exam 2025–26',
      fullMarks: 70,
      durationMinutes: 180,
      difficultyLevel: 'Easy to Moderate (मञ्जूषा + Grammar Heavy)',
      analyzedAt: BATCH_1_DATE,
    },
    {
      id: 'yt-bXZuzOfl1mA',
      subjectId: 'sub-hin',
      subjectName: 'Hindi (हिंदी)',
      title: 'DAV Class 7 Hindi Annual Question Paper (2025–26)',
      sourceType: 'youtube',
      sourceUrl: 'https://youtu.be/bXZuzOfl1mA',
      videoId: 'bXZuzOfl1mA',
      examBoard: 'D.A.V. Public Schools (Bihar Zone)',
      examYear: 'Annual Exam 2025–26',
      fullMarks: 70,
      durationMinutes: 180,
      difficultyLevel: 'Easy to Moderate (ज्ञान सागर + अभ्यास सागर)',
      analyzedAt: BATCH_1_DATE,
    },
    {
      id: 'yt-xgxp9mA5dJI',
      subjectId: 'sub-eng',
      subjectName: 'English',
      title: 'DAV Class 7 English Annual Question Paper (2025–26)',
      sourceType: 'youtube',
      sourceUrl: 'https://youtu.be/xgxp9mA5dJI',
      videoId: 'xgxp9mA5dJI',
      examBoard: 'D.A.V. Public Schools (Bihar Zone)',
      examYear: 'Annual Exam 2025–26',
      fullMarks: 70,
      durationMinutes: 180,
      difficultyLevel: 'Easy to Moderate (Reading + Grammar + Lit)',
      analyzedAt: BATCH_1_DATE,
    },
  ],

  bySubject: {
    'sub-math': {
      subjectId: 'sub-math',
      subjectName: 'Mathematics',
      fullMarks: 70,
      durationMinutes: 180,
      difficultyLevel: 'Moderate / Standard',
      sections: [
        { section: 'Section I', questionTypes: 'MCQs (10) + Assertion-Reason (2)', countAndMarks: '12 × 1M', totalMarks: 12 },
        { section: 'Section II', questionTypes: 'Case-Study Based (1+1+2M each)', countAndMarks: '2 × 4M', totalMarks: 8 },
        { section: 'Section III', questionTypes: 'Short Answer Type I', countAndMarks: '7 × 2M', totalMarks: 14 },
        { section: 'Section IV', questionTypes: 'Short Answer Type II', countAndMarks: '7 × 3M', totalMarks: 21 },
        { section: 'Section V', questionTypes: 'Long Answer (Proofs / Mensuration / Age Word Problems)', countAndMarks: '3 × 5M', totalMarks: 15 },
      ],
      dppStyleRules: [
        'Mirror DAV Class 7 Maths paper balance: direct 1M concept MCQs, 1M Assertion-Reason on geometric/algebraic properties, realistic 4M Case-Study with (1+1+2M) sub-parts, 2M/3M step-marking numericals, and a 5M proof or multi-step word problem.',
        'Include "Solve and check your answer" fractional equations, algebraic factorization by grouping, wire-moulding/ungrazed area mensuration, and SAS/SSS triangle congruence proofs.',
        'Keep numericals clean and Class 7 DAV Secondary Mathematics level (no Class 9/10 trigonometry or quadratics).',
      ],
      sourceIds: ['yt-vTAL70OXfYk'],
    },

    'sub-sci': {
      subjectId: 'sub-sci',
      subjectName: 'Science & Technology',
      fullMarks: 70,
      durationMinutes: 180,
      difficultyLevel: 'Easy to Moderate',
      sections: [
        { section: 'Section A (Obj)', questionTypes: 'MCQs (10) + Assertion-Reason (3)', countAndMarks: '13 × 1M', totalMarks: 13 },
        { section: 'Section A (CBQ)', questionTypes: 'Case-Based Questions (1+1+2M each)', countAndMarks: '3 × 4M', totalMarks: 12 },
        { section: 'Section B', questionTypes: 'Short Answer Type I (Give Reason / Uses / Formulae)', countAndMarks: '6 × 2M', totalMarks: 12 },
        { section: 'Section C', questionTypes: 'Short Answer Type II (Ray Diagrams / Classify Salts / Explain)', countAndMarks: '6 × 3M', totalMarks: 18 },
        { section: 'Section D', questionTypes: 'Long Answer (Experiment + Diagram / Neutralization / Flower)', countAndMarks: '3 × 5M', totalMarks: 15 },
      ],
      dppStyleRules: [
        'Strictly match DAV Class 7 Science style: textbook-direct 1M MCQs, cause-and-effect Assertion-Reason, 4M Case-Study (1+1+2M) involving graphs/real-life processes, 2M "Give Reason" questions, 3M chemical classification/ray diagram questions, and 5M experiment-with-diagram long questions.',
        'Emphasize chemical formulae & equations, labelled diagram questions (electromagnet, flower, concave mirror ray diagram), and practical safety/everyday reasoning.',
        'Keep language crisp and aligned strictly to DAV The Living World Class 7 textbook.',
      ],
      sourceIds: ['yt-iLo2Lh8pt6o'],
    },

    'sub-sst': {
      subjectId: 'sub-sst',
      subjectName: 'Social Science',
      fullMarks: 70,
      durationMinutes: 180,
      difficultyLevel: 'Moderate',
      sections: [
        { section: 'Section A', questionTypes: 'MCQs (10) + One-Word / One-Sentence (11)', countAndMarks: '21 × 1M', totalMarks: 21 },
        { section: 'Section B', questionTypes: 'Short Answer Questions (3-point answers)', countAndMarks: '5 × 3M', totalMarks: 15 },
        { section: 'Section C', questionTypes: 'Long Answer Questions (Attempt Any 4 of 6)', countAndMarks: '4 × 5M', totalMarks: 20 },
        { section: 'Section D', questionTypes: 'Assertion-Reason Questions', countAndMarks: '2 × 1M', totalMarks: 2 },
        { section: 'Section E', questionTypes: 'Case-Study Passage (3 × 1M sub-questions)', countAndMarks: '3 × 1M', totalMarks: 3 },
        { section: 'Section F', questionTypes: 'Diagram Drawing (4M) + World Political Map Work (5M)', countAndMarks: '4M + 5M', totalMarks: 9 },
      ],
      dppStyleRules: [
        'Mirror DAV Class 7 SST pattern: crisp 1M factual MCQs and 1-sentence definitions, 3M "Differentiate between / Mention three functions" questions, 5M structured 5-point answers (comparisons, causes of decline, democratic impact), 1M Assertion-Reason, and real-life Civics Case-Study.',
        'Include diagram/map-work identification prompts wherever Geography or Communication chapters are tested.',
        'Keep strictly aligned to DAV We and Our World Class 7 textbook facts and terminology.',
      ],
      sourceIds: ['yt-AxWpao_iDFM'],
    },

    'sub-eng': {
      subjectId: 'sub-eng',
      subjectName: 'English',
      fullMarks: 70,
      durationMinutes: 180,
      difficultyLevel: 'Easy to Moderate',
      sections: [
        { section: 'Section A (Reading)', questionTypes: 'Unseen Prose (12M MCQs) + Unseen Poem (8M)', countAndMarks: '12M + 8M', totalMarks: 20 },
        { section: 'Section B (Writing)', questionTypes: 'Notice/Dialogue (4M) + Message/Postcard (4M) + Email/Speech (6M)', countAndMarks: '4 + 4 + 6M', totalMarks: 14 },
        { section: 'Section B (Grammar)', questionTypes: 'Articles (3), Transitive/Intransitive (3), Modals/Linkers (4), Indirect Speech (3), Error Editing (3)', countAndMarks: '16 × 1M', totalMarks: 16 },
        { section: 'Section C (Literature)', questionTypes: 'Poetry Extract MCQs (4M) + 5 Short Qs (5×2M) + 1 Value-Based Long Q (6M)', countAndMarks: '4 + 10 + 6M', totalMarks: 20 },
      ],
      dppStyleRules: [
        'Mirror DAV Class 7 English Literature & Practice Book style: extract-based MCQs testing poetic devices/vocabulary, concise 2M text-specific short questions, 6M value-based narrative/character questions, and Grammar tasks (Articles, Transitive/Intransitive, Indirect Speech, Error Editing).',
        'For Writing Skills chapters, ask exact DAV formats: Notice, Dialogue, Message, Postcard, Informal Email, or Morning Assembly Speech with word limits.',
      ],
      sourceIds: ['yt-xgxp9mA5dJI'],
    },

    'sub-hin': {
      subjectId: 'sub-hin',
      subjectName: 'Hindi (हिंदी)',
      fullMarks: 70,
      durationMinutes: 180,
      difficultyLevel: 'Easy to Moderate',
      sections: [
        { section: 'खंड-क (अपठित)', questionTypes: 'अपठित गद्यांश एवं काव्यांश (5 + 5M)', countAndMarks: '10 × 1M', totalMarks: 10 },
        { section: 'खंड-ख (व्याकरण)', questionTypes: 'संज्ञा/सर्वनाम/विशेषण, संयुक्त व्यंजन/अनुनासिक, तत्सम-तद्भव, उपसर्ग-प्रत्यय, काल, रंजक क्रिया, मुहावरे', countAndMarks: '1M & 2M', totalMarks: 18 },
        { section: 'खंड-ग (ज्ञान सागर)', questionTypes: 'अति-लघु (2M), लघु (3M), मूल्यपरक (2–4M), पद्यांश भावार्थ (4M), किसने-किससे कहा (2M)', countAndMarks: 'Mixed', totalMarks: 27 },
        { section: 'खंड-घ (रचनात्मक)', questionTypes: 'अनुच्छेद (5M) + औपचारिक/अनौपचारिक पत्र (5M) + विज्ञापन/पोस्टर (5M)', countAndMarks: '5 + 5 + 5M', totalMarks: 15 },
      ],
      dppStyleRules: [
        'Write Hindi DPP questions in clear, standard Devanagari Hindi matching DAV ज्ञान सागर & अभ्यास सागर Class 7 style.',
        'Include 2M पाठ-आधारित लघु प्रश्न, 3M व्याख्यात्मक प्रश्न, "किसने किससे कहा" (2M), पद्यांश भावार्थ (4M), मूल्यपरक प्रश्न, and exact अभ्यास सागर grammar drills (संज्ञा/सर्वनाम/विशेषण, तत्सम-तद्भव, उपसर्ग-प्रत्यय, रंजक क्रिया, मुहावरे).',
      ],
      sourceIds: ['yt-bXZuzOfl1mA'],
    },

    'sub-skt': {
      subjectId: 'sub-skt',
      subjectName: 'Sanskrit (संस्कृतम्)',
      fullMarks: 70,
      durationMinutes: 180,
      difficultyLevel: 'Easy to Moderate',
      sections: [
        { section: 'खण्डः क (अपठित)', questionTypes: 'अपठित गद्यांश: एकपदेन (2M), पूर्णवाक्येन (4M), भाषिककार्यम् MCQs (4M)', countAndMarks: '2 + 4 + 4M', totalMarks: 10 },
        { section: 'खण्डः ख (रचनात्मक)', questionTypes: 'अवकाश प्रार्थनापत्र मञ्जूषा (5M) + चित्रवर्णन (5M) + अनुवाद/अनुच्छेद (5M)', countAndMarks: '5 + 5 + 5M', totalMarks: 15 },
        { section: 'खण्डः ग (व्याकरणम्)', questionTypes: 'सन्धि (3), शब्दरूप (3), धातुरूप (3), उपपद विभक्ति (3), प्रत्यय (2), उपसर्ग (2), अव्यय (2), संख्या (2)', countAndMarks: '20M Total', totalMarks: 20 },
        { section: 'खण्डः घ (पठित)', questionTypes: 'पठित गद्यांश (5M), पद्यांश (5M), अन्वय (2M), प्रश्ननिर्माणम् (4M), पर्यायवाची मेलनम् (5M), कथा-पूर्तिः (4M)', countAndMarks: '25M Total', totalMarks: 25 },
      ],
      dppStyleRules: [
        'Frame Sanskrit DPP questions in DAV सुरभिः (Surabhi) Class 7 format using Devanagari Sanskrit with helpful मञ्जूषा (word-bank) options where appropriate.',
        'Include एकपदेन उत्तरत, पूर्णवाक्येन उत्तरत, रेखांकितपदमाधृत्य प्रश्ननिर्माणम्, श्लोक-अन्वयः, पर्यायवाची-मेलनम्, सन्धि-विच्छेद, उपपद-विभक्ति, and क्त्वा/तुमुन् प्रत्यय drills.',
      ],
      sourceIds: ['yt-faB0f69AAb0'],
    },
  },

  byChapter: {
    // ===================== MATHEMATICS (12 PYQ-Mapped Chapters) =====================
    'ch-math-11': {
      chapterId: 'ch-math-11',
      subjectId: 'sub-math',
      chapterTitle: 'Ch 11: Perimeter and Area',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 13,
      appearancesCount: 1,
      questionFormatsSeen: ['Case-Study (4M)', 'Short Answer (2M)', 'Long Answer (5M)'],
      frequentlyAskedConcepts: [
        '#1 Highest-weightage Maths chapter in DAV 2025–26 Annual Paper (13 Marks across 3 sections)',
        'Ungrazed / shaded region area when animals are tethered at corners of a square field (4 quadrants = 1 full circle)',
        'Wire remoulded from circle to square (same perimeter/circumference) — ratio of areas',
        'Rhombus altitude from area and perimeter (side = perimeter ÷ 4, area = base × altitude)',
      ],
      sampleQuestions: [
        {
          id: 'math-25-q14',
          questionNumber: 'Q.14',
          questionType: 'Case-Study',
          marks: 4,
          questionText:
            'Four cows are tethered at the four corners of a 70 m square field so each reaches halfway. Find (i) area of square field, (ii) perimeter, (iii) ungrazed area (OR % grazed area).',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'math-25-q21',
          questionNumber: 'Q.21',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'The area of a rhombus is 119 cm² and its perimeter is 56 cm. Find its altitude.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'math-25-q31',
          questionNumber: 'Q.31',
          questionType: 'Long Answer',
          marks: 5,
          questionText:
            'A wire of length 440 m is moulded into a circle and a square turn by turn. Find the ratio of the area of the circle to that of the square.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include a 4M tethered-corner/shaded-path Case-Study and a 5M wire-remoulding ratio problem.',
        'Test rhombus/parallelogram altitude-from-perimeter formula in 2M SA-I.',
      ],
      sourceIds: ['yt-vTAL70OXfYk'],
    },

    'ch-math-07': {
      chapterId: 'ch-math-07',
      subjectId: 'sub-math',
      chapterTitle: 'Ch 07: Linear Equations in One Variable',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 11,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Short Answer (3M)', 'Long Answer (5M)'],
      frequentlyAskedConcepts: [
        'Second highest weightage in DAV Maths (11 Marks) — guaranteed 5M Age Ratio Word Problem',
        'Solving fractional linear equations and verifying LHS = RHS ("Solve and check")',
        'Substitution after solving (e.g., find 3x − 5 given 4x − 3 = 21)',
      ],
      sampleQuestions: [
        {
          id: 'math-25-q8',
          questionNumber: 'Q.8',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'If 4x − 3 = 21, then find the value of (3x − 5).',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'math-25-q27',
          questionNumber: 'Q.27',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Solve and check your answer: 2x − 3 = (3/10)(5x − 12).',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'math-25-q30',
          questionNumber: 'Q.30',
          questionType: 'Long Answer',
          marks: 5,
          questionText:
            'The present ages of Leena and Heena are in the ratio 7:5. Ten years hence, the ratio of their ages will be 9:7. Find their present ages.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include one "Solve and check" fractional equation (3M) and one ratio-based age word problem (5M).',
      ],
      sourceIds: ['yt-vTAL70OXfYk'],
    },

    'ch-math-08': {
      chapterId: 'ch-math-08',
      subjectId: 'sub-math',
      chapterTitle: 'Ch 08: Triangle and Its Properties',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 8,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Assertion-Reason (1M)', 'Short Answer (3M)'],
      frequentlyAskedConcepts: [
        'Pythagoras theorem word problems (distance between tops of two vertical poles of unequal heights)',
        'Triangle inequality test in Assertion-Reason (sum of two sides must be strictly > third side)',
        'Centroid property (divides each median in 2:1 ratio) & right isosceles triangle (2a² = hyp²)',
      ],
      sampleQuestions: [
        {
          id: 'math-25-q5',
          questionNumber: 'Q.5',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'The centroid of a triangle divides each median in what ratio?',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'math-25-q11',
          questionNumber: 'Q.11',
          questionType: 'Assertion-Reason',
          marks: 1,
          questionText: 'Assertion-Reason testing whether a triangle with sides 6 cm, 4 cm, and 10 cm is possible.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'math-25-q23',
          questionNumber: 'Q.23',
          questionType: 'Short Answer',
          marks: 3,
          questionText:
            'Two poles of heights 6 m and 11 m stand upright on a plane ground 12 m apart. Find the distance between their tops.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include a triangle inequality Assertion-Reason question and a 3M Pythagoras pole/ladder word problem.',
      ],
      sourceIds: ['yt-vTAL70OXfYk'],
    },

    'ch-math-09': {
      chapterId: 'ch-math-09',
      subjectId: 'sub-math',
      chapterTitle: 'Ch 09: Congruent Triangles',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 8,
      appearancesCount: 1,
      questionFormatsSeen: ['Short Answer (3M)', 'Long Answer (5M)'],
      frequentlyAskedConcepts: [
        'Formal geometric proofs using SAS / SSS / ASA / RHS congruence and CPCTC',
        'Isosceles triangle theorem proof (angles opposite equal sides are equal) & segments on equal sides',
        'Always write Given, To Prove, and 3-condition Proof with Criterion stated clearly for full marks',
      ],
      sampleQuestions: [
        {
          id: 'math-25-q24',
          questionNumber: 'Q.24',
          questionType: 'Short Answer',
          marks: 3,
          questionText:
            'P and Q are points on equal sides AB and AC of an isosceles △ABC such that AP = AQ. Prove that BQ = CP.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'math-25-q29',
          questionNumber: 'Q.29',
          questionType: 'Long Answer',
          marks: 5,
          questionText:
            'In △ABC, AB = AC and D, E are points on BC such that BD = EC. Prove that △ABE ≅ △ACD and AD = AE (OR prove angles opposite equal sides of an isosceles triangle are equal).',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include step-by-step congruence proof questions (3M & 5M) explicitly requiring CPCTC.',
      ],
      sourceIds: ['yt-vTAL70OXfYk'],
    },

    'ch-math-12': {
      chapterId: 'ch-math-12',
      subjectId: 'sub-math',
      chapterTitle: 'Ch 12: Data Handling',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 7,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Short Answer (2M)', 'Case-Study (4M)'],
      frequentlyAskedConcepts: [
        'Case-Study data table asking Range (Max − Min), Mode (most frequent), Mean, and Median',
        'Median of odd/even ungrouped observations (must sort in ascending order first!)',
        'Mean of first n odd/even/prime numbers in 1M MCQs',
      ],
      sampleQuestions: [
        {
          id: 'math-25-q10',
          questionNumber: 'Q.10',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'Find the arithmetic mean of the first ten odd natural numbers.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'math-25-q13',
          questionNumber: 'Q.13',
          questionType: 'Case-Study',
          marks: 4,
          questionText:
            'Donation amounts of 10 students are given. Find (i) Range, (ii) Mode, and (iii) Mean (OR Median) of the data.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'math-25-q18',
          questionNumber: 'Q.18',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'Find the median of: 46, 64, 87, 41, 58, 77, 35, 90, 55, 92, 33.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include a 4M ungrouped-data Case Study computing Range, Mode, Mean, and Median.',
      ],
      sourceIds: ['yt-vTAL70OXfYk'],
    },

    'ch-math-05': {
      chapterId: 'ch-math-05',
      subjectId: 'sub-math',
      chapterTitle: 'Ch 05: Application of Percentage',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 6,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Short Answer (3M)'],
      frequentlyAskedConcepts: [
        'Successive profit/loss chain transactions (A sells to B at x% gain, B sells to C at y% loss — find A’s CP)',
        'Quick reverse-percentage MCQs (e.g., 50% of a number whose 200% is 20)',
        'Simple Interest (SI = PRT/100) and Discount/Overhead CP problems',
      ],
      sampleQuestions: [
        {
          id: 'math-25-q3',
          questionNumber: 'Q.3',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'What is 50% of a number whose 200% is 20?',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'math-25-q26',
          questionNumber: 'Q.26',
          questionType: 'Short Answer',
          marks: 3,
          questionText:
            'Rahul sold a watch to Sohan at a gain of 10% and Sohan sold it to Mohan at a loss of 10%. If Mohan paid ₹990 for it, find the cost price for Rahul.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include a chain profit-and-loss word problem (3M) and a Simple Interest problem.',
      ],
      sourceIds: ['yt-vTAL70OXfYk'],
    },

    'ch-math-06': {
      chapterId: 'ch-math-06',
      subjectId: 'sub-math',
      chapterTitle: 'Ch 06: Algebraic Expressions',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 6,
      appearancesCount: 1,
      questionFormatsSeen: ['Short Answer (2M)', 'Short Answer (3M)'],
      frequentlyAskedConcepts: [
        'Factorization by regrouping terms (e.g., ab² − bc² − ab + c² and 1 + x + xy + x²y)',
        'Expansion and simplification of polynomial products combining like terms',
        'Evaluating algebraic expressions for given variable values',
      ],
      sampleQuestions: [
        {
          id: 'math-25-q19',
          questionNumber: 'Q.19',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'Simplify: ab(a² − b²) + b³(a − 2b).',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'math-25-q25',
          questionNumber: 'Q.25',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Factorise by regrouping: (a) ab² − bc² − ab + c²   (b) 1 + x + xy + x²y.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include 4-term factorization by regrouping (3M) and polynomial simplification (2M).',
      ],
      sourceIds: ['yt-vTAL70OXfYk'],
    },

    'ch-math-01': {
      chapterId: 'ch-math-01',
      subjectId: 'sub-math',
      chapterTitle: 'Ch 01: Rational Numbers',
      hotspotLevel: 'Medium',
      totalPyqMarksSeen: 3,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Short Answer (2M)'],
      frequentlyAskedConcepts: [
        'Expressing a rational number in equivalent form with a specified numerator or denominator',
        'Ordering/comparing negative rational numbers and standard form reduction',
      ],
      sampleQuestions: [
        {
          id: 'math-25-q2',
          questionNumber: 'Q.2',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'Identify the greatest negative rational number among the given options.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'math-25-q15',
          questionNumber: 'Q.15',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'Express 90/216 as a rational number with numerator 5.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include equivalent rational number conversion and negative comparison MCQs.'],
      sourceIds: ['yt-vTAL70OXfYk'],
    },

    'ch-math-04': {
      chapterId: 'ch-math-04',
      subjectId: 'sub-math',
      chapterTitle: 'Ch 04: Exponents and Powers',
      hotspotLevel: 'Medium',
      totalPyqMarksSeen: 3,
      appearancesCount: 1,
      questionFormatsSeen: ['Short Answer (3M)'],
      frequentlyAskedConcepts: [
        'Exponential equations solved by equating powers of the same base (e.g., 2^(2x−3) = 64^x)',
        'Laws of exponents with negative powers and scientific notation',
      ],
      sampleQuestions: [
        {
          id: 'math-25-q22',
          questionNumber: 'Q.22',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Find the value of x if 2^(2x − 3) = (64)^x.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include "Find x" exponential equations using base conversion (3M).'],
      sourceIds: ['yt-vTAL70OXfYk'],
    },

    'ch-math-10': {
      chapterId: 'ch-math-10',
      subjectId: 'sub-math',
      chapterTitle: 'Ch 10: Construction of Triangles',
      hotspotLevel: 'Medium',
      totalPyqMarksSeen: 3,
      appearancesCount: 1,
      questionFormatsSeen: ['Short Answer (3M)'],
      frequentlyAskedConcepts: [
        'Compass-and-ruler construction of a right triangle using angle-sum property first (e.g., ∠C = 90°, ∠A = 45°, BC = 5 cm → compute ∠B = 45°)',
        'SSS triangle construction with clear steps of construction',
      ],
      sampleQuestions: [
        {
          id: 'math-25-q28',
          questionNumber: 'Q.28',
          questionType: 'Short Answer',
          marks: 3,
          questionText:
            'Construct △ABC in which ∠C = 90°, ∠A = 45° and BC = 5 cm (OR construct △LMN given all three sides).',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include angle-sum-before-construction and SSS step-writing questions.'],
      sourceIds: ['yt-vTAL70OXfYk'],
    },

    'ch-math-02': {
      chapterId: 'ch-math-02',
      subjectId: 'sub-math',
      chapterTitle: 'Ch 02: Operations on Rational Numbers',
      hotspotLevel: 'Recurring',
      totalPyqMarksSeen: 1,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)'],
      frequentlyAskedConcepts: [
        'Identity elements (additive identity 0, multiplicative identity 1, non-existence for subtraction)',
        'Reciprocal, closure, commutative, and distributive verification',
      ],
      sampleQuestions: [
        {
          id: 'math-25-q1',
          questionNumber: 'Q.1',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'Identify whether an identity element exists for subtraction of rational numbers.',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include property-based MCQs on identity, inverse, and distributive law.'],
      sourceIds: ['yt-vTAL70OXfYk'],
    },

    'ch-math-14': {
      chapterId: 'ch-math-14',
      subjectId: 'sub-math',
      chapterTitle: 'Ch 14: Visualising Solids',
      hotspotLevel: 'Recurring',
      totalPyqMarksSeen: 1,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)'],
      frequentlyAskedConcepts: [
        'Faces, Edges, and Vertices count of Tetrahedron, Pyramid, Prism, Cube, Cuboid',
        'Euler’s Formula verification: F + V − E = 2',
      ],
      sampleQuestions: [
        {
          id: 'math-25-q7',
          questionNumber: 'Q.7',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'How many vertices does a tetrahedron have?',
          sourceId: 'yt-vTAL70OXfYk',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include F, V, E counting and Euler’s formula questions.'],
      sourceIds: ['yt-vTAL70OXfYk'],
    },

    // ===================== SCIENCE & TECHNOLOGY (9 PYQ-Mapped Chapters) =====================
    'ch-sci-17': {
      chapterId: 'ch-sci-17',
      subjectId: 'sub-sci',
      chapterTitle: 'Ch 17: Electric Current and Its Effects',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 11,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Short Answer (2M)', 'Short Answer (3M)', 'Long Answer (5M)'],
      frequentlyAskedConcepts: [
        '#1 Highest-weightage Science chapter (11 Marks) — guaranteed 5M Electromagnet Experiment + Diagram!',
        'Why pure/distilled water does not conduct electricity (absence of free ions/dissolved salts)',
        'Electrical safety outdoors during heavy downpour (rainwater contains dissolved impurities → conductor → shock risk)',
        'Conductors vs insulators & increasing electromagnet strength (more coil turns / higher current)',
      ],
      sampleQuestions: [
        {
          id: 'sci-25-q2',
          questionNumber: 'Q.2',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'Which of the following is an insulator of electricity?',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q18',
          questionNumber: 'Q.18',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'Why does pure water not conduct electricity?',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q24',
          questionNumber: 'Q.24',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Is it safe for an electrician to carry out electrical repairs outdoors during heavy downpour? Explain.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q29',
          questionNumber: 'Q.29',
          questionType: 'Long Answer',
          marks: 5,
          questionText: 'Write an experiment to make an electromagnet. Also draw its labelled diagram.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include an electromagnet experiment & labelled diagram question (5M) and safety/pure-water reasoning (2M/3M).',
      ],
      sourceIds: ['yt-iLo2Lh8pt6o'],
    },

    'ch-sci-14': {
      chapterId: 'ch-sci-14',
      subjectId: 'sub-sci',
      chapterTitle: 'Ch 14: Fabric From Fibre',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 10,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Assertion-Reason (1M)', 'Short Answer (2M)', 'Case-Study (4M)'],
      frequentlyAskedConcepts: [
        'Second highest weightage Science chapter (10 Marks across 6 questions!)',
        'Wool processing sequence: Shearing → Scouring (hot water + detergent) → Sorting → Dyeing → Spinning',
        'Occupational hazard: Sorter’s disease caused by bacterium Anthrax (Bacillus anthracis)',
        'Silk protein composition, sericulture steps (reeling/throwing), and practical uses of long vs short wool threads',
      ],
      sampleQuestions: [
        {
          id: 'sci-25-q7',
          questionNumber: 'Q.7',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'Name the bacterium that causes Sorter’s disease in wool industry workers.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q12',
          questionNumber: 'Q.12',
          questionType: 'Assertion-Reason',
          marks: 1,
          questionText: 'Assertion-Reason on scouring of sheared fleece in tanks with hot water and detergent.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q15',
          questionNumber: 'Q.15',
          questionType: 'Case-Study',
          marks: 4,
          questionText: 'Case-Study on making yarn from fibres: define shearing, name wool steps, and explain making silk cloth from cocoons.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q20',
          questionNumber: 'Q.20',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'State the practical uses of the (a) long threads and (b) short threads obtained during wool making.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Test shearing/scouring/reeling definitions, Anthrax Sorter’s disease MCQ, and long vs short wool thread uses.',
      ],
      sourceIds: ['yt-iLo2Lh8pt6o'],
    },

    'ch-sci-04': {
      chapterId: 'ch-sci-04',
      subjectId: 'sub-sci',
      chapterTitle: 'Ch 04: Acids, Bases and Salts',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 9,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Short Answer (3M)', 'Long Answer (5M)'],
      frequentlyAskedConcepts: [
        'Neutralization reaction (Acid + Base → Salt + Water + Heat) with balanced chemical equation (e.g., HCl + NaOH → NaCl + H₂O)',
        'Classifying salts as Neutral (KCl, NaCl), Acidic (NH₄Cl), or Basic (Na₂CO₃, CH₃COONa)',
        'Natural organic acids table (Vinegar = Acetic acid, Tamarind = Tartaric acid, Lemon = Citric acid)',
        'Indicator colour changes in acidic vs basic solutions (litmus, turmeric, phenolphthalein, China rose)',
      ],
      sampleQuestions: [
        {
          id: 'sci-25-q6',
          questionNumber: 'Q.6',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'Which indicator turns red in an acidic solution?',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q25',
          questionNumber: 'Q.25',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Classify and name the following salts as neutral, acidic, or basic: (i) KCl, (ii) NH₄Cl, (iii) Na₂CO₃.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q30',
          questionNumber: 'Q.30',
          questionType: 'Long Answer',
          marks: 5,
          questionText: 'Explain neutralization reaction with a chemical equation. Write two properties of salts. Name the acid present in (i) Vinegar and (ii) Tamarind.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include salt classification (acidic/basic/neutral) in 3M and neutralization equation + organic acids in 5M.',
      ],
      sourceIds: ['yt-iLo2Lh8pt6o'],
    },

    'ch-sci-09': {
      chapterId: 'ch-sci-09',
      subjectId: 'sub-sci',
      chapterTitle: 'Ch 09: Reproduction in Plants',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 8,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Short Answer (2M)', 'Long Answer (5M)'],
      frequentlyAskedConcepts: [
        'Guaranteed 5M Labelled Diagram of a Complete Flower (pistil/carpel, stamen, petals, sepals)',
        'Artificial methods of vegetative propagation from stem (cutting, layering, grafting)',
        'Modes of asexual reproduction (budding in yeast, fragmentation in Spirogyra, spore formation in ferns/moss)',
      ],
      sampleQuestions: [
        {
          id: 'sci-25-q9',
          questionNumber: 'Q.9',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'Asexual reproduction takes place through budding in ______ (Yeast).',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q21',
          questionNumber: 'Q.21',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'Name two artificial methods of vegetative propagation from stem.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q31',
          questionNumber: 'Q.31',
          questionType: 'Long Answer',
          marks: 5,
          questionText: 'Draw a neat diagram of a flower and label: (a) female reproductive part, (b) brightly coloured petals, (c) bud-protecting sepals.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include flower structure/labelling (5M) and vegetative propagation methods (2M).',
      ],
      sourceIds: ['yt-iLo2Lh8pt6o'],
    },

    'ch-sci-15': {
      chapterId: 'ch-sci-15',
      subjectId: 'sub-sci',
      chapterTitle: 'Ch 15: Forests',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 8,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Assertion-Reason (1M)', 'Short Answer (3M)'],
      frequentlyAskedConcepts: [
        'Why forests are called "green lungs of the earth" (O₂–CO₂ balance via photosynthesis & transpiration)',
        'Consequences of deforestation (soil erosion, floods, global warming, habitat loss, lowered water table)',
        'Role of decomposers (bacteria & fungi) in recycling nutrients into humus/soil',
      ],
      sampleQuestions: [
        {
          id: 'sci-25-q10',
          questionNumber: 'Q.10',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'Which component of a forest helps recycle nutrients from dead plants and animals back into the soil?',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q27',
          questionNumber: 'Q.27',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Why are forests known as the "lungs of the earth"?',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q28',
          questionNumber: 'Q.28',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Write down the major consequences of deforestation.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include "lungs of the earth" (3M), consequences of deforestation (3M), and decomposer MCQ.',
      ],
      sourceIds: ['yt-iLo2Lh8pt6o'],
    },

    'ch-sci-06': {
      chapterId: 'ch-sci-06',
      subjectId: 'sub-sci',
      chapterTitle: 'Ch 06: Motion and Time',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 5,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Case-Study (4M)'],
      frequentlyAskedConcepts: [
        'Distance–Time graph interpretation (horizontal straight line = stationary/waiting; sloped line = uniform speed)',
        'Speed = Distance ÷ Time with unit conversions (km/min → km/h or m/s)',
        'Function of Odometer (distance) vs Speedometer (instantaneous speed)',
      ],
      sampleQuestions: [
        {
          id: 'sci-25-q1',
          questionNumber: 'Q.1',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'A scooterist covers 3 km in 5 minutes. Calculate his speed.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q14',
          questionNumber: 'Q.14',
          questionType: 'Case-Study',
          marks: 4,
          questionText: 'Case-Study on a taxi trip (600 km in 6 hrs): (i) state odometer function, (ii) calculate average speed, (iii) draw the distance–time graph while the taxi is waiting at rest.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include a 4M taxi/train Case-Study combining odometer, average speed numerical, and distance-time graph shape.',
      ],
      sourceIds: ['yt-iLo2Lh8pt6o'],
    },

    'ch-sci-12': {
      chapterId: 'ch-sci-12',
      subjectId: 'sub-sci',
      chapterTitle: 'Ch 12: Light',
      hotspotLevel: 'Medium',
      totalPyqMarksSeen: 4,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Short Answer (3M)'],
      frequentlyAskedConcepts: [
        'Concave mirror ray diagram when object is between Pole (P) and Focus (F) → Virtual, Erect, Magnified image behind mirror',
        'Focal length & radius of curvature relation: f = R / 2',
      ],
      sampleQuestions: [
        {
          id: 'sci-25-q3',
          questionNumber: 'Q.3',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'For a concave mirror, which relation between focal length (f) and radius of curvature (R) is correct? (f = R/2)',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q23',
          questionNumber: 'Q.23',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Draw a ray diagram and state the nature of image formed when an object is placed between the pole and focus of a concave mirror.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include concave mirror ray-diagram image characteristics (3M) and f = R/2 MCQ.'],
      sourceIds: ['yt-iLo2Lh8pt6o'],
    },

    'ch-sci-03': {
      chapterId: 'ch-sci-03',
      subjectId: 'sub-sci',
      chapterTitle: 'Ch 03: Chemical Substances and Processes',
      hotspotLevel: 'Medium',
      totalPyqMarksSeen: 3,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Short Answer (2M)'],
      frequentlyAskedConcepts: [
        'Writing chemical formulae using valency criss-cross (Calcium oxide CaO, Aluminium sulphate Al₂(SO₄)₃)',
        'Identifying chemical changes (rusting of iron, burning) vs physical changes',
      ],
      sampleQuestions: [
        {
          id: 'sci-25-q8',
          questionNumber: 'Q.8',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'Identify the chemical change among the given options (rusting of iron).',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sci-25-q19',
          questionNumber: 'Q.19',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'Write the chemical formulae of: (a) Calcium oxide and (b) Aluminium sulphate.',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Test criss-cross chemical formulae writing (2M) and chemical vs physical change MCQs.'],
      sourceIds: ['yt-iLo2Lh8pt6o'],
    },

    'ch-sci-02': {
      chapterId: 'ch-sci-02',
      subjectId: 'sub-sci',
      chapterTitle: 'Ch 02: Nutrition in Living Organisms — Animals and Man',
      hotspotLevel: 'Recurring',
      totalPyqMarksSeen: 2,
      appearancesCount: 1,
      questionFormatsSeen: ['Short Answer (2M)'],
      frequentlyAskedConcepts: [
        'Cellulose-digesting bacteria in the caecum/rumen of ruminants (cows, buffaloes)',
        'Human digestive organs, enzymes, and Amoeba pseudopodia feeding',
      ],
      sampleQuestions: [
        {
          id: 'sci-25-q22',
          questionNumber: 'Q.22',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'Why are bacteria present in the caecum of ruminants?',
          sourceId: 'yt-iLo2Lh8pt6o',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include ruminant cellulose digestion and human digestive enzyme questions.'],
      sourceIds: ['yt-iLo2Lh8pt6o'],
    },

    // ===================== SOCIAL SCIENCE (11 PYQ-Mapped Chapters) =====================
    'ch-sst-07': {
      chapterId: 'ch-sst-07',
      subjectId: 'sub-sst',
      chapterTitle: 'Geo Ch 07: Human Environment — Settlement, Transport & Communication',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 13,
      appearancesCount: 1,
      questionFormatsSeen: ['Assertion-Reason (1M)', 'Short Answer (3M)', 'Diagram (4M)', 'Long Answer (5M)'],
      frequentlyAskedConcepts: [
        '#1 Highest-weightage SST chapter in 2025–26 paper (13 Marks across 4 sections!)',
        'Five factors responsible for permanent settlements (fertile soil, water availability, flat land, mild climate, security)',
        'Drawing 4 means of mass communication (4M Diagram question)',
        'Roadways door-to-door service (Assertion-Reason) & means of transportation (3M)',
      ],
      sampleQuestions: [
        {
          id: 'sst-25-q4',
          questionNumber: 'Q.4',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Explain the term transportation. Name the various means of transportation.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sst-25-q13',
          questionNumber: 'Q.13',
          questionType: 'Long Answer',
          marks: 5,
          questionText: 'What are the various factors responsible for permanent settlements? Explain them.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sst-25-q15',
          questionNumber: 'Q.15',
          questionType: 'Assertion-Reason',
          marks: 1,
          questionText: 'Assertion: Roadways are the most commonly used means of transport in India. Reason: Roadways provide door-to-door service.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sst-25-q19',
          questionNumber: 'Q.19',
          questionType: 'Short Answer',
          marks: 4,
          questionText: 'Draw any four means of mass communication.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include permanent settlement factors (5M), roadways Assertion-Reason (1M), and mass communication examples.',
      ],
      sourceIds: ['yt-AxWpao_iDFM'],
    },

    'ch-sst-06': {
      chapterId: 'ch-sst-06',
      subjectId: 'sub-sst',
      chapterTitle: 'Geo Ch 06: Life on the Earth',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 11,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'One-Word (1M)', 'Long Answer (5M)', 'World Map Work (4M)'],
      frequentlyAskedConcepts: [
        'Guaranteed 5M Comparison: Tropical Evergreen Forests vs Tropical Deciduous Forests',
        'World Political Map Hotspot (4 of 5 map points!): Tropical Evergreen, Tropical Deciduous, Coniferous Forests, Hot Desert',
        'Temperate grassland names (Prairies = North America, Velds = South Africa) & Evergreen latitudinal extent',
      ],
      sampleQuestions: [
        {
          id: 'sst-25-q1vii',
          questionNumber: 'Q.1(vii)',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'The temperate grassland of North America is called the ______ (Prairies).',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sst-25-q8',
          questionNumber: 'Q.8',
          questionType: 'Long Answer',
          marks: 5,
          questionText: 'Differentiate between Tropical Evergreen Forests and Tropical Deciduous Forests.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sst-25-q20',
          questionNumber: 'Q.20',
          questionType: 'Short Answer',
          marks: 4,
          questionText: 'World Political Map Work: Mark and label (i) Tropical Evergreen Forest, (ii) Tropical Deciduous Forest, (iii) Coniferous Forests, (iv) Hot Desert.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: [
        'Include Evergreen vs Deciduous 5-point comparison (5M), grassland MCQs, and World Map region identification.',
      ],
      sourceIds: ['yt-AxWpao_iDFM'],
    },

    'ch-sst-15': {
      chapterId: 'ch-sst-15',
      subjectId: 'sub-sst',
      chapterTitle: 'Hist Ch 15: The Mughal Empire',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 9,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)', 'Short Answer (3M)', 'Long Answer (5M)'],
      frequentlyAskedConcepts: [
        'Top History Long Q (5M): Five factors responsible for the decline of the Mughal Empire',
        'Social condition during the Mughal period (3M Short Answer)',
        'Akbar’s Ibadat Khana (religious discussions), Mansabdari system, and architectural achievements',
      ],
      sampleQuestions: [
        {
          id: 'sst-25-q1x',
          questionNumber: 'Q.1(x)',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'Akbar’s religious discussions took place at the ______ (Ibadat Khana).',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sst-25-q5',
          questionNumber: 'Q.5',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Explain the social condition of the Mughal period.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sst-25-q9',
          questionNumber: 'Q.9',
          questionType: 'Long Answer',
          marks: 5,
          questionText: 'List any five factors responsible for the decline of the Mughal Empire.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include 5 reasons for Mughal decline (5M) and Mughal society (3M).'],
      sourceIds: ['yt-AxWpao_iDFM'],
    },

    'ch-sst-22': {
      chapterId: 'ch-sst-22',
      subjectId: 'sub-sst',
      chapterTitle: 'Civ Ch 22: Unpacking Gender',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 8,
      appearancesCount: 1,
      questionFormatsSeen: ['Case-Study (3M)', 'Long Answer (5M)'],
      frequentlyAskedConcepts: [
        'Case-Study Hotspot: Real-life story of gender stereotyping in sports/careers (e.g., football vs cooking) and why children should choose by interest',
        'How gender equality strengthens a democratic country (5M Long Answer)',
      ],
      sampleQuestions: [
        {
          id: 'sst-25-q12',
          questionNumber: 'Q.12',
          questionType: 'Long Answer',
          marks: 5,
          questionText: 'How does gender equality help a democratic country?',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sst-25-q16',
          questionNumber: 'Q.16–18',
          questionType: 'Case-Study',
          marks: 3,
          questionText: 'Case Study: Riya is told football is a boys’ game and Rohit is laughed at for wanting to be a chef. Identify the stereotypes, explain why they are unfair, and why children should choose by interest.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include a realistic gender-stereotype Case Study and a 5M democratic impact question.'],
      sourceIds: ['yt-AxWpao_iDFM'],
    },

    'ch-sst-19': {
      chapterId: 'ch-sst-19',
      subjectId: 'sub-sst',
      chapterTitle: 'Civ Ch 19: Our State Governments',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 7,
      appearancesCount: 1,
      questionFormatsSeen: ['One-Word (1M × 3)', 'Assertion-Reason (1M)', 'Short Answer (3M)'],
      frequentlyAskedConcepts: [
        'Heavily tested in 1M factual Qs: Proposed law = Bill, Governor appointed by President, MLA minimum age = 25 years',
        'Three functions of the Council of Ministers (3M Short Answer)',
        'State Government welfare schemes for health, education & transport (Assertion-Reason)',
      ],
      sampleQuestions: [
        {
          id: 'sst-25-q2iv',
          questionNumber: 'Q.2(ii, iv, vii)',
          questionType: 'Fill-in-the-Blank',
          marks: 3,
          questionText: '(a) A proposed law is called a ____. (b) Who appoints the Governor of a state? (c) Minimum age to be an MLA?',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sst-25-q7',
          questionNumber: 'Q.7',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Mention three functions of the Council of Ministers.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sst-25-q14',
          questionNumber: 'Q.14',
          questionType: 'Assertion-Reason',
          marks: 1,
          questionText: 'Assertion-Reason on State Government working for people’s welfare by framing schemes for health, education, and transport.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Test Bill/Governor/MLA age 1M facts, Council of Ministers functions (3M), and welfare Assertion-Reason.'],
      sourceIds: ['yt-AxWpao_iDFM'],
    },

    'ch-sst-17': {
      chapterId: 'ch-sst-17',
      subjectId: 'sub-sst',
      chapterTitle: 'Hist Ch 17: Major Religions',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 6,
      appearancesCount: 1,
      questionFormatsSeen: ['One-Word (1M)', 'Long Answer (5M)'],
      frequentlyAskedConcepts: [
        'Five core teachings / principles of Islam (5M Long Answer)',
        'Origin of the word "Sufi" ("suf" meaning coarse woollen coat) & Bhakti/Sufi saints',
      ],
      sampleQuestions: [
        {
          id: 'sst-25-q2x',
          questionNumber: 'Q.2(x)',
          questionType: 'Fill-in-the-Blank',
          marks: 1,
          questionText: 'The word Sufi is derived from ______ as these mystics wore a long woollen coat.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sst-25-q10',
          questionNumber: 'Q.10',
          questionType: 'Long Answer',
          marks: 5,
          questionText: 'Explain the teachings of Islam with special reference to its five principles.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include teachings/principles of Islam & Bhakti/Sufi movement comparisons.'],
      sourceIds: ['yt-AxWpao_iDFM'],
    },

    'ch-sst-03': {
      chapterId: 'ch-sst-03',
      subjectId: 'sub-sst',
      chapterTitle: 'Geo Ch 03: The Surface and Interior of the Earth',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 5,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M × 2)', 'Short Answer (3M)'],
      frequentlyAskedConcepts: [
        'Differentiate between P-waves (Primary) and S-waves (Secondary) — 3M Short Answer',
        'Earth’s core thickness (km), crust/mantle/core layers, and residual soil formation',
      ],
      sampleQuestions: [
        {
          id: 'sst-25-q1iii',
          questionNumber: 'Q.1(iii)',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'The core of the Earth has a thickness of ______ km.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sst-25-q3',
          questionNumber: 'Q.3',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Differentiate between P-wave and S-wave.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include P-wave vs S-wave comparison (3M) and Earth interior layer dimensions (1M).'],
      sourceIds: ['yt-AxWpao_iDFM'],
    },

    'ch-sst-05': {
      chapterId: 'ch-sst-05',
      subjectId: 'sub-sst',
      chapterTitle: 'Geo Ch 05: Water Surrounding the Earth',
      hotspotLevel: 'Medium',
      totalPyqMarksSeen: 3,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M × 2)', 'World Map Work (1M)'],
      frequentlyAskedConcepts: [
        'Warm & cold ocean currents (Gulf Stream tested directly on World Map!)',
        'Water distribution percentage in Southern Hemisphere & marine Planktons',
      ],
      sampleQuestions: [
        {
          id: 'sst-25-q1i',
          questionNumber: 'Q.1(i & vi)',
          questionType: 'MCQ',
          marks: 2,
          questionText: '(a) Percentage of water in Southern Hemisphere. (b) Microscopic organisms drifting in upper sea water (Plankton).',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'sst-25-q20gulf',
          questionNumber: 'Q.20(iii)',
          questionType: 'Short Answer',
          marks: 1,
          questionText: 'Mark and label the Gulf Stream on the Political Map of the World.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Test Gulf Stream / warm vs cold currents and Southern Hemisphere water distribution.'],
      sourceIds: ['yt-AxWpao_iDFM'],
    },

    'ch-sst-16': {
      chapterId: 'ch-sst-16',
      subjectId: 'sub-sst',
      chapterTitle: 'Hist Ch 16: Emergence of Independent States',
      hotspotLevel: 'Medium',
      totalPyqMarksSeen: 3,
      appearancesCount: 1,
      questionFormatsSeen: ['Short Answer (3M)'],
      frequentlyAskedConcepts: [
        'Steps taken by Tipu Sultan (Mysore) to challenge British authority (modernised army, French alliance, trade control)',
      ],
      sampleQuestions: [
        {
          id: 'sst-25-q6',
          questionNumber: 'Q.6',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Mention the steps taken by Tipu Sultan to challenge the authority of the British.',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include Tipu Sultan, Shivaji, and Ranjit Singh administrative/military reforms.'],
      sourceIds: ['yt-AxWpao_iDFM'],
    },

    'ch-sst-14': {
      chapterId: 'ch-sst-14',
      subjectId: 'sub-sst',
      chapterTitle: 'Hist Ch 14: Regional Powers',
      hotspotLevel: 'Recurring',
      totalPyqMarksSeen: 1,
      appearancesCount: 1,
      questionFormatsSeen: ['MCQ (1M)'],
      frequentlyAskedConcepts: [
        'Key regional monuments & rulers (Kirti Stambh at Chittor built by Rana Kumbha; Vijayanagar & Bahmani)',
      ],
      sampleQuestions: [
        {
          id: 'sst-25-q1ix',
          questionNumber: 'Q.1(ix)',
          questionType: 'MCQ',
          marks: 1,
          questionText: 'Who constructed the Kirti Stambh at Chittor?',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include ruler–monument–kingdom factual MCQs.'],
      sourceIds: ['yt-AxWpao_iDFM'],
    },

    'ch-sst-21': {
      chapterId: 'ch-sst-21',
      subjectId: 'sub-sst',
      chapterTitle: 'Civ Ch 21: Advertising and Democracy',
      hotspotLevel: 'Recurring',
      totalPyqMarksSeen: 1,
      appearancesCount: 1,
      questionFormatsSeen: ['One-Word (1M)'],
      frequentlyAskedConcepts: [
        'Social Advertising vs Commercial Advertising (promoting public health, literacy, and social causes)',
      ],
      sampleQuestions: [
        {
          id: 'sst-25-q2vi',
          questionNumber: 'Q.2(vi)',
          questionType: 'Fill-in-the-Blank',
          marks: 1,
          questionText: 'The advertisement that applies marketing principles to promote health and social issues is called ______ (Social Advertising).',
          sourceId: 'yt-AxWpao_iDFM',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include Commercial vs Social advertising definitions and consumer impact.'],
      sourceIds: ['yt-AxWpao_iDFM'],
    },

    // ===================== ENGLISH (10 PYQ-Mapped Chapters) =====================
    'ch-eng-12': {
      chapterId: 'ch-eng-12',
      subjectId: 'sub-eng',
      chapterTitle: 'Reader Units 5–6 & Unseen Comprehension (Prose 12M + Poem 8M)',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 20,
      appearancesCount: 1,
      questionFormatsSeen: ['Unseen Prose MCQs (12M)', 'Unseen Poem (8M)'],
      frequentlyAskedConcepts: [
        'Section A carries 20/70 Marks: 12M factual + synonym/antonym MCQs on an Unseen Prose passage',
        '8M Unseen Nature Poem testing imagery, tone, theme, and rhyme scheme identification',
      ],
      sampleQuestions: [
        {
          id: 'eng-25-q1',
          questionNumber: 'Q.1–Q.2',
          questionType: 'Case-Study',
          marks: 20,
          questionText: 'Q1 (12M): Unseen Prose passage MCQs on factual recall, synonyms/antonyms (e.g., essential/protect), and main idea. Q2 (8M): Nature Poem imagery, tone, and rhyme scheme.',
          sourceId: 'yt-xgxp9mA5dJI',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include a short prose passage with synonym/antonym MCQs and a stanza with rhyme-scheme questions.'],
      sourceIds: ['yt-xgxp9mA5dJI'],
    },

    'ch-eng-15': {
      chapterId: 'ch-eng-15',
      subjectId: 'sub-eng',
      chapterTitle: 'Writing Skills (Annual): Bio-Sketch (4M), Formal Letter (4M) & Speech/Description (6M)',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 14,
      appearancesCount: 1,
      questionFormatsSeen: ['Notice / Dialogue (4M)', 'Message / Postcard (4M)', 'Email / Speech (6M)'],
      frequentlyAskedConcepts: [
        'Exact 14M Writing Breakdown: Q3 Notice (cultural program) OR Doctor–Patient Dialogue (4M)',
        'Q4 Message (PTM to father) OR Postcard (school picnic to friend) (4M)',
        'Q5 Email (annual exam preparation to father) OR Morning Assembly Speech ("Save Water Save Life") (6M)',
      ],
      sampleQuestions: [
        {
          id: 'eng-25-q3',
          questionNumber: 'Q.3–Q.5',
          questionType: 'Long Answer',
          marks: 14,
          questionText: 'Q3 (4M): Notice as Head Boy/Girl for a cultural program OR Dialogue. Q4 (4M): Message on PTM OR Postcard on picnic. Q5 (6M): Email on annual exam prep OR Speech on "Save Water Save Life".',
          sourceId: 'yt-xgxp9mA5dJI',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Test exact box/header formats for Notice, Message, Postcard, Informal Email, and Assembly Speech.'],
      sourceIds: ['yt-xgxp9mA5dJI'],
    },

    'ch-eng-10': {
      chapterId: 'ch-eng-10',
      subjectId: 'sub-eng',
      chapterTitle: 'Lit Ch 10: Friends and Flatterers (Poem)',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 10,
      appearancesCount: 1,
      questionFormatsSeen: ['Poetry Extract MCQs (4M)', 'Value-Based Long Answer (6M)'],
      frequentlyAskedConcepts: [
        '#1 Highest-weightage Literature Chapter (10 Marks — both Q11 Extract AND Q13 6M Long Question!)',
        'Extract: "Every man will be thy friend / Whilst thou hast wherewith to spend..." — fair-weather flatterers vs true friends',
        'Value-based 6M narrative essay on true friendship helping in time of need',
      ],
      sampleQuestions: [
        {
          id: 'eng-25-q11',
          questionNumber: 'Q.11',
          questionType: 'Case-Study',
          marks: 4,
          questionText: 'Extract: "Every man will be thy friend, / Whilst thou hast wherewith to spend..." — 4 MCQs on friendship, wealth scarcity, and poetic contrast.',
          sourceId: 'yt-xgxp9mA5dJI',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'eng-25-q13',
          questionNumber: 'Q.13',
          questionType: 'Long Answer',
          marks: 6,
          questionText: '"True friends are the greatest asset." Narrate an incident when your friend helped you in the time of need.',
          sourceId: 'yt-xgxp9mA5dJI',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include a 4M stanza extract MCQ and a 6M value-based friendship narrative question.'],
      sourceIds: ['yt-xgxp9mA5dJI'],
    },

    'ch-eng-14': {
      chapterId: 'ch-eng-14',
      subjectId: 'sub-eng',
      chapterTitle: 'Grammar Part II (Term-2): Reported Speech, Future Time, Perfect Progressive & Linkers',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 10,
      appearancesCount: 1,
      questionFormatsSeen: ['Do as Directed (4M)', 'Indirect Speech (3M)', 'Error Editing (3M)'],
      frequentlyAskedConcepts: [
        'Direct-to-Indirect Speech (interrogative & assertive sentences, e.g., He said to me, "Are you going to Patna?")',
        'Modals (should/must), Linkers, and Subject–Verb Agreement (4M)',
        'Line-by-line Error Finding and Correction table (3M)',
      ],
      sampleQuestions: [
        {
          id: 'eng-25-q9',
          questionNumber: 'Q.9',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Change into Indirect Speech: He said to me, "Are you going to Patna?"',
          sourceId: 'yt-xgxp9mA5dJI',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'eng-25-q10',
          questionNumber: 'Q.10',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'Find the error in each line of the passage and write the incorrect and correct word.',
          sourceId: 'yt-xgxp9mA5dJI',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include interrogative indirect speech conversion, modals/linkers, and error-editing drills.'],
      sourceIds: ['yt-xgxp9mA5dJI'],
    },

    'ch-eng-13': {
      chapterId: 'ch-eng-13',
      subjectId: 'sub-eng',
      chapterTitle: 'Grammar Part I (Term-1 Carryover): Articles, Sentences, Compound Sentences, Phrases & Clauses',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 6,
      appearancesCount: 1,
      questionFormatsSeen: ['Fill-in-the-Blank (3M)', 'Identification (3M)'],
      frequentlyAskedConcepts: [
        'Articles (a, an, the) fill-in-the-blanks in context (3M)',
        'Identifying Transitive vs Intransitive verbs (e.g., "He speaks slowly" vs "She broke a glass") (3M)',
      ],
      sampleQuestions: [
        {
          id: 'eng-25-q6',
          questionNumber: 'Q.6–Q.7',
          questionType: 'Fill-in-the-Blank',
          marks: 6,
          questionText: 'Q6 (3M): Fill suitable articles (a/an/the). Q7 (3M): Identify Transitive/Intransitive verbs in "He speaks slowly" and "She broke a glass".',
          sourceId: 'yt-xgxp9mA5dJI',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Test articles omission/fillers and transitive vs intransitive verb identification.'],
      sourceIds: ['yt-xgxp9mA5dJI'],
    },

    'ch-eng-03': {
      chapterId: 'ch-eng-03',
      subjectId: 'sub-eng',
      chapterTitle: 'Lit Ch 03: A Hero (R.K. Narayan)',
      hotspotLevel: 'Recurring',
      totalPyqMarksSeen: 2,
      appearancesCount: 1,
      questionFormatsSeen: ['Short Answer (2M)'],
      frequentlyAskedConcepts: ['How Swami caught the notorious housebreaker by biting his ankle in his father’s office'],
      sampleQuestions: [
        {
          id: 'eng-25-q12ii',
          questionNumber: 'Q.12(ii)',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'How did Swami catch the burglar?',
          sourceId: 'yt-xgxp9mA5dJI',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include Swami’s courage theme and office-room incident 2M questions.'],
      sourceIds: ['yt-xgxp9mA5dJI'],
    },

    'ch-eng-04': {
      chapterId: 'ch-eng-04',
      subjectId: 'sub-eng',
      chapterTitle: 'Lit Ch 04: Fight, Manju, Fight!',
      hotspotLevel: 'Recurring',
      totalPyqMarksSeen: 2,
      appearancesCount: 1,
      questionFormatsSeen: ['Short Answer (2M)'],
      frequentlyAskedConcepts: ['Manjula’s physical deformity (claw-like fingers & feet causing ill-fitting shoes) & Rich Belanger’s inspiration'],
      sampleQuestions: [
        {
          id: 'eng-25-q12i',
          questionNumber: 'Q.12(i)',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'Why did Manjula wear wrong shoes most of the times?',
          sourceId: 'yt-xgxp9mA5dJI',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include Manjula’s perseverance and Rich Belanger’s story questions.'],
      sourceIds: ['yt-xgxp9mA5dJI'],
    },

    'ch-eng-08': {
      chapterId: 'ch-eng-08',
      subjectId: 'sub-eng',
      chapterTitle: 'Lit Ch 08: The Spider and the Fly (Poem)',
      hotspotLevel: 'Recurring',
      totalPyqMarksSeen: 2,
      appearancesCount: 1,
      questionFormatsSeen: ['Short Answer (2M)'],
      frequentlyAskedConcepts: ['Spider’s cunning flattery calling the fly "witty and wise" with gauzy wings and brilliant eyes'],
      sampleQuestions: [
        {
          id: 'eng-25-q12v',
          questionNumber: 'Q.12(v)',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'Why did the spider call the fly a witty and wise creature?',
          sourceId: 'yt-xgxp9mA5dJI',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Test flattery theme, personification, and warning moral of the poem.'],
      sourceIds: ['yt-xgxp9mA5dJI'],
    },

    'ch-eng-09': {
      chapterId: 'ch-eng-09',
      subjectId: 'sub-eng',
      chapterTitle: 'Lit Ch 09: The Human Robot',
      hotspotLevel: 'Recurring',
      totalPyqMarksSeen: 2,
      appearancesCount: 1,
      questionFormatsSeen: ['Short Answer (2M)'],
      frequentlyAskedConcepts: ['Capabilities of Ram Singh-070 & conflict between obeying master vs not harming humans'],
      sampleQuestions: [
        {
          id: 'eng-25-q12iv',
          questionNumber: 'Q.12(iv)',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'What all could Ram Singh do?',
          sourceId: 'yt-xgxp9mA5dJI',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Test Ram Singh-070’s three robotics principles and courtroom climax.'],
      sourceIds: ['yt-xgxp9mA5dJI'],
    },

    'ch-eng-11': {
      chapterId: 'ch-eng-11',
      subjectId: 'sub-eng',
      chapterTitle: 'Lit Ch 11: Chocolates in Your Dream Too',
      hotspotLevel: 'Recurring',
      totalPyqMarksSeen: 2,
      appearancesCount: 1,
      questionFormatsSeen: ['Short Answer (2M)'],
      frequentlyAskedConcepts: ['Gopa’s unhealthy habits (junk food, excessive chocolates, late TV, avoiding exercise) & dream lesson'],
      sampleQuestions: [
        {
          id: 'eng-25-q12vi',
          questionNumber: 'Q.12(vi)',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'What are the bad habits of Gopa?',
          sourceId: 'yt-xgxp9mA5dJI',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Test Gopa’s habits and healthy-living message from the play.'],
      sourceIds: ['yt-xgxp9mA5dJI'],
    },

    // ===================== HINDI (8 PYQ-Mapped Chapters) =====================
    'ch-hin-21': {
      chapterId: 'ch-hin-21',
      subjectId: 'sub-hin',
      chapterTitle: 'व्याकरण एवं रचनात्मक लेखन (अपठित 10M + व्याकरण 18M + लेखन 15M)',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 43,
      appearancesCount: 1,
      questionFormatsSeen: ['अपठित (10M)', 'व्याकरण (18M)', 'अनुच्छेद/पत्र/विज्ञापन (15M)'],
      frequentlyAskedConcepts: [
        'व्याकरण (18M): संज्ञा/सर्वनाम/विशेषण भेद, संयुक्त व्यंजन व अनुनासिक, रूढ़/यौगिक शब्द, तत्सम-तद्भव, उपसर्ग-प्रत्यय, काल, रंजक क्रिया, मुहावरे',
        'रचनात्मक लेखन (15M): अनुच्छेद (समय का महत्व / जल है तो कल है), औपचारिक/अनौपचारिक पत्र, विज्ञापन / पोस्टर निर्माण',
      ],
      sampleQuestions: [
        {
          id: 'hin-25-q9',
          questionNumber: 'Q.9–Q.15',
          questionType: 'Short Answer',
          marks: 6,
          questionText: 'Q9: "धनवान" से प्रत्यय व "विजय" से उपसर्ग अलग करें। Q13: रंजक क्रिया छाँटें ("भोंपू अपने आप बज उठा")। Q14: "रात्रि" का तद्भव। Q15: मुहावरे ("नौ दो ग्यारह होना", "हाथ मलना")।',
          sourceId: 'yt-bXZuzOfl1mA',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'hin-25-q22',
          questionNumber: 'Q.22–Q.24',
          questionType: 'Long Answer',
          marks: 15,
          questionText: 'Q22 (5M): अनुच्छेद — समय का महत्व / जल है तो कल है। Q23 (5M): पतंग उड़ाने की सावधानी पत्र OR स्वास्थ्य अधिकारी को पत्र। Q24 (5M): स्वच्छता विज्ञापन OR दीपावली पोस्टर।',
          sourceId: 'yt-bXZuzOfl1mA',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Test संज्ञा/सर्वनाम/विशेषण, तत्सम-तद्भव, उपसर्ग-प्रत्यय, रंजक क्रिया, मुहावरे, and विज्ञापन/पत्र formats in Devanagari Hindi.'],
      sourceIds: ['yt-bXZuzOfl1mA'],
    },

    'ch-hin-19': {
      chapterId: 'ch-hin-19',
      subjectId: 'sub-hin',
      chapterTitle: 'पाठ-19: गणेशोत्सव',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 7,
      appearancesCount: 1,
      questionFormatsSeen: ['लघु प्रश्न (3M)', 'दीर्घ मूल्यपरक प्रश्न (4M)'],
      frequentlyAskedConcepts: [
        'गणेश चतुर्थी के अन्य नाम, लोकमान्य तिलक द्वारा सार्वजनिक उत्सव की शुरुआत, और प्रिय त्योहार पर मूल्यपरक वर्णन',
      ],
      sampleQuestions: [
        {
          id: 'hin-25-q17g',
          questionNumber: 'Q.17(ग)',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'गणेश चतुर्थी को अन्य किस नाम से पुकारा जाता है?',
          sourceId: 'yt-bXZuzOfl1mA',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'hin-25-q19',
          questionNumber: 'Q.19',
          questionType: 'Long Answer',
          marks: 4,
          questionText: 'अपने प्रिय त्योहार, उससे मिलने वाली प्रेरणा और मनाने के तरीके का वर्णन करें।',
          sourceId: 'yt-bXZuzOfl1mA',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include गणेशोत्सव historical context and festival value-based question.'],
      sourceIds: ['yt-bXZuzOfl1mA'],
    },

    'ch-hin-16': {
      chapterId: 'ch-hin-16',
      subjectId: 'sub-hin',
      chapterTitle: 'पाठ-16: देशभक्त पुरु',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 5,
      appearancesCount: 1,
      questionFormatsSeen: ['लघु प्रश्न (3M)', 'किसने किससे कहा (2M)', 'मूल्यपरक (2M)'],
      frequentlyAskedConcepts: [
        'सिकंदर के दूत द्वारा पुरु को दी गई सलाह व पुरु का स्वाभिमानी उत्तर (3M)',
        'एकांकी संवाद — "किसने किससे कहा" (2M guaranteed format!)',
        'सच्चे देशभक्त की दो विशेषताएँ',
      ],
      sampleQuestions: [
        {
          id: 'hin-25-q17kh',
          questionNumber: 'Q.17(ख)',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'सिकंदर के दूत ने पुरु को क्या सलाह दी?',
          sourceId: 'yt-bXZuzOfl1mA',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'hin-25-q21',
          questionNumber: 'Q.21',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'किसने कहा, किससे कहा: (क) "हमारे जवान पुरु के हाथियों से घबराए हुए हैं।" (ख) "अपने सम्राट से कहना कि हम उसे हारना सिखा देंगे।"',
          sourceId: 'yt-bXZuzOfl1mA',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Always include a "किसने किससे कहा" dialogue question and a character/patriotism short answer.'],
      sourceIds: ['yt-bXZuzOfl1mA'],
    },

    'ch-hin-15': {
      chapterId: 'ch-hin-15',
      subjectId: 'sub-hin',
      chapterTitle: 'पाठ-15: अन्नदाता कृषक',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 5,
      appearancesCount: 1,
      questionFormatsSeen: ['लघु प्रश्न (3M)', 'मूल्यपरक (2M)'],
      frequentlyAskedConcepts: [
        'सुबह की हवा का रूप व किसान को जगाने का संदेश (3M)',
        'किसान का कर्मक्षेत्र (खेत) और विद्यार्थी के कर्मक्षेत्र पर मूल्यपरक प्रश्न (2M)',
      ],
      sampleQuestions: [
        {
          id: 'hin-25-q17gh',
          questionNumber: 'Q.17(घ)',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'सुबह की हवा कैसी होती है? वह किसान को क्या कहकर जगाती है?',
          sourceId: 'yt-bXZuzOfl1mA',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'hin-25-q18',
          questionNumber: 'Q.18',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'किसान का कर्मक्षेत्र है उसका खेत, आपका कर्मक्षेत्र क्या है?',
          sourceId: 'yt-bXZuzOfl1mA',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include value-based कर्मक्षेत्र question and poem/prose comprehension.'],
      sourceIds: ['yt-bXZuzOfl1mA'],
    },

    'ch-hin-08': {
      chapterId: 'ch-hin-08',
      subjectId: 'sub-hin',
      chapterTitle: 'पाठ-08: एवरेस्ट की चुनौती',
      hotspotLevel: 'Medium',
      totalPyqMarksSeen: 4,
      appearancesCount: 1,
      questionFormatsSeen: ['अति-लघु प्रश्न (2M × 2)'],
      frequentlyAskedConcepts: ['ऊँचाई पर ऑक्सीजन की कमी से साँस लेने में कठिनाई व पर्वतारोहण के साथी/सामान'],
      sampleQuestions: [
        {
          id: 'hin-25-q16g',
          questionNumber: 'Q.16(ग–घ)',
          questionType: 'Short Answer',
          marks: 4,
          questionText: '(ग) लेखक को साँस लेने में कठिनाई क्यों होने लगी? (घ) लेखक को अपने साथ किसे और क्यों ले जाना पड़ा?',
          sourceId: 'yt-bXZuzOfl1mA',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Test mountain climbing challenges and factual sequence from the chapter.'],
      sourceIds: ['yt-bXZuzOfl1mA'],
    },

    'ch-hin-20': {
      chapterId: 'ch-hin-20',
      subjectId: 'sub-hin',
      chapterTitle: 'पाठ-20: कर्मवीर (कविता)',
      hotspotLevel: 'Medium',
      totalPyqMarksSeen: 4,
      appearancesCount: 1,
      questionFormatsSeen: ['पद्यांश भावार्थ (4M)'],
      frequentlyAskedConcepts: ['काव्य पंक्तियों का सप्रसंग भावार्थ — कर्मशील मनुष्य के आगे पर्वत व बाधाएँ भी झुक जाती हैं'],
      sampleQuestions: [
        {
          id: 'hin-25-q20',
          questionNumber: 'Q.20',
          questionType: 'Long Answer',
          marks: 4,
          questionText: 'पद्यांश का भावार्थ लिखें: "है कौन विघ्न ऐसा जग में, टिक सके आदमी के मग में? ... मानव जब जोर लगाता है, पत्थर पानी बन जाता है।"',
          sourceId: 'yt-bXZuzOfl1mA',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include a 4M stanza भावार्थ (meaning/explanation) question.'],
      sourceIds: ['yt-bXZuzOfl1mA'],
    },

    'ch-hin-17': {
      chapterId: 'ch-hin-17',
      subjectId: 'sub-hin',
      chapterTitle: 'पाठ-17: काकी',
      hotspotLevel: 'Medium',
      totalPyqMarksSeen: 3,
      appearancesCount: 1,
      questionFormatsSeen: ['लघु प्रश्न (3M)'],
      frequentlyAskedConcepts: ['बालक श्यामू का मातृ-प्रेम, सवेरे उठकर देखा गया दृश्य और पतंग-डोर की घटना'],
      sampleQuestions: [
        {
          id: 'hin-25-q17k',
          questionNumber: 'Q.17(क)',
          questionType: 'Short Answer',
          marks: 3,
          questionText: 'बड़े सवेरे उठते ही श्यामू ने क्या देखा?',
          sourceId: 'yt-bXZuzOfl1mA',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include character-emotion short answers about Shyamu and Bhola.'],
      sourceIds: ['yt-bXZuzOfl1mA'],
    },

    'ch-hin-01': {
      chapterId: 'ch-hin-01',
      subjectId: 'sub-hin',
      chapterTitle: 'पाठ-01: बारहमासा (कविता)',
      hotspotLevel: 'Recurring',
      totalPyqMarksSeen: 2,
      appearancesCount: 1,
      questionFormatsSeen: ['अति-लघु प्रश्न (2M)'],
      frequentlyAskedConcepts: ['वर्षा ऋतु (सावन-भादों) व बारह हिंदी महीनों के प्राकृतिक परिवर्तन'],
      sampleQuestions: [
        {
          id: 'hin-25-q16k',
          questionNumber: 'Q.16(क)',
          questionType: 'Short Answer',
          marks: 2,
          questionText: 'वर्षा ऋतु में क्या-क्या होता है?',
          sourceId: 'yt-bXZuzOfl1mA',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Test seasonal descriptions across Hindi months (चैत, सावन, भादों, पूस, फागुन).'],
      sourceIds: ['yt-bXZuzOfl1mA'],
    },

    // ===================== SANSKRIT (8 PYQ-Mapped Chapters) =====================
    'ch-skt-11': {
      chapterId: 'ch-skt-11',
      subjectId: 'sub-skt',
      chapterTitle: 'व्याकरण एवं रचनात्मक कार्यम् (अपठित, पत्र, चित्रवर्णन, शब्दरूप, धातुरूप, संख्या)',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 40,
      appearancesCount: 1,
      questionFormatsSeen: ['अपठित (10M)', 'पत्र/चित्रवर्णन/अनुवाद (15M)', 'व्याकरण (15M)'],
      frequentlyAskedConcepts: [
        'अपठित गद्यांश (10M): एकपदेन + पूर्णवाक्येन + कर्तृपद/क्रियापद/विशेषण/विलोम MCQs',
        'मञ्जूषा आधारित अवकाश प्रार्थनापत्र (5M) व उद्यान चित्रवर्णन (5M)',
        'शब्दरूप (साधु, नदी, अस्मद्), धातुरूप (कृ, वस्, लभ्), उपपद-विभक्ति (पुरतः, परितः, बहिः), उपसर्ग, अव्यय व संख्यावाची (1–100)',
      ],
      sampleQuestions: [
        {
          id: 'skt-25-q6',
          questionNumber: 'Q.6–Q.12',
          questionType: 'Fill-in-the-Blank',
          marks: 15,
          questionText: 'उपपद-विभक्ति: गृहस्य पुरतः, मन्दिरं परितः, ग्रामात् बहिः। उपसर्ग: वि+स्मरति, आ+नयति। संख्या: द्वौ (2), पञ्च (5), चत्वारि (4), एका (1)।',
          sourceId: 'yt-faB0f69AAb0',
          examYear: 'Annual Exam 2025–26',
        },
        {
          id: 'skt-25-q2',
          questionNumber: 'Q.2–Q.4',
          questionType: 'Long Answer',
          marks: 15,
          questionText: 'Q2 (5M): तीव्रज्वर अवकाश प्रार्थनापत्र (मञ्जूषा)। Q3 (5M): उद्यान चित्रवर्णन। Q4 (5M): लट् लकार अनुवाद OR परोपकारकाः वृक्षाः / स्वामी दयानन्दः अनुच्छेद।',
          sourceId: 'yt-faB0f69AAb0',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include मञ्जूषा fill-in-the-blanks for उपपद-विभक्ति, शब्दरूप/धातुरूप, अव्यय, and संस्कृत संख्या.'],
      sourceIds: ['yt-faB0f69AAb0'],
    },

    'ch-skt-05': {
      chapterId: 'ch-skt-05',
      subjectId: 'sub-skt',
      chapterTitle: 'पाठ-05: सुवचनानि',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 7,
      appearancesCount: 1,
      questionFormatsSeen: ['पठित पद्यांश (5M)', 'श्लोक-अन्वयः (2M)'],
      frequentlyAskedConcepts: [
        'श्लोक पठित अवबोधनम् ("हस्तस्य भूषणं दानं सत्यं कण्ठस्य भूषणम्...") + पर्यायवाची (कर्णस्य = श्रोत्रस्य)',
        'मञ्जूषा आधारित श्लोक-अन्वयः ("विद्या ददाति विनयं...")',
      ],
      sampleQuestions: [
        {
          id: 'skt-25-q14',
          questionNumber: 'Q.14–Q.15',
          questionType: 'Case-Study',
          marks: 7,
          questionText: 'Q14 (5M): पद्यांश "हस्तस्य भूषणं दानं..." (एकपदेन, पूर्णवाक्येन, पर्यायवाची)। Q15 (2M): "विद्या ददाति विनयं..." का अन्वय-पूर्तिः।',
          sourceId: 'yt-faB0f69AAb0',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include श्लोक comprehension (एकपदेन/पूर्णवाक्येन) and मञ्जूषा अन्वय completion.'],
      sourceIds: ['yt-faB0f69AAb0'],
    },

    'ch-skt-06': {
      chapterId: 'ch-skt-06',
      subjectId: 'sub-skt',
      chapterTitle: 'पाठ-06: यस्य बुद्धिः तस्य बलम्',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 6,
      appearancesCount: 1,
      questionFormatsSeen: ['पठित गद्यांश (5M)', 'प्रश्ननिर्माणम् (1M)'],
      frequentlyAskedConcepts: [
        'पठित गद्यांश पर आधारित एकपदेन, पूर्णवाक्येन व कर्तृ/क्रियापद पहचान',
        'रेखांकितपदमाधृत्य प्रश्ननिर्माणम् (किम् शब्द रूप)',
      ],
      sampleQuestions: [
        {
          id: 'skt-25-q13',
          questionNumber: 'Q.13 & Q.16(iv)',
          questionType: 'Case-Study',
          marks: 6,
          questionText: 'Q13 (5M): पठित गद्यांश "एकस्मिन् नगरे एकः चतुरः नरः आसीत्..." (एकपदेन, पूर्णवाक्येन, क्रियापदम्)। Q16(iv): "जनाः अपूर्वां कथां अश्रावयन्" प्रश्ननिर्माणम्।',
          sourceId: 'yt-faB0f69AAb0',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include a seen-prose passage with एकपदेन, पूर्णवाक्येन, क्रियापद identification, and प्रश्ननिर्माणम्.'],
      sourceIds: ['yt-faB0f69AAb0'],
    },

    'ch-skt-07': {
      chapterId: 'ch-skt-07',
      subjectId: 'sub-skt',
      chapterTitle: 'पाठ-07: बुद्धिः एव अस्माकं बलम्',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 6,
      appearancesCount: 1,
      questionFormatsSeen: ['समुचित-मेलनम् / पर्यायवाची (5M)', 'प्रश्ननिर्माणम् (1M)'],
      frequentlyAskedConcepts: [
        'पर्यायवाची समुचित-मेलनम् (प्रज्ञा–बुद्धिः, आभरणम्–आभूषणम्, नूनम्–अवश्यम्, मत्स्यः–मीनः, वारि–जलम्)',
        'सरोवर व मत्स्यजीवी कथा पर आधारित प्रश्ननिर्माणम्',
      ],
      sampleQuestions: [
        {
          id: 'skt-25-q17',
          questionNumber: 'Q.17 & Q.16(iii)',
          questionType: 'Short Answer',
          marks: 6,
          questionText: 'Q17 (5M): पर्यायवाची मेलनम् (प्रज्ञा–बुद्धिः, मत्स्यः–मीनः, वारि–जलम् आदि)। Q16(iii): "मत्स्यजीविनः सरोवरस्य तीरे अगच्छन्" प्रश्ननिर्माणम्।',
          sourceId: 'yt-faB0f69AAb0',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include पर्यायवाची matching and प्रश्ननिर्माणम् drills.'],
      sourceIds: ['yt-faB0f69AAb0'],
    },

    'ch-skt-08': {
      chapterId: 'ch-skt-08',
      subjectId: 'sub-skt',
      chapterTitle: 'पाठ-08: अविवेकः परमापदां पदम्',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 5,
      appearancesCount: 1,
      questionFormatsSeen: ['कथा-पूर्तिः (4M)', 'प्रश्ननिर्माणम् (1M)'],
      frequentlyAskedConcepts: [
        'मञ्जूषा आधारित कथा-पूर्तिः (चित्रकार व गोपालक कथा — पर्वतस्य, धेनूः, जीवनं)',
        'रेखांकितपदमाधृत्य प्रश्ननिर्माणम्',
      ],
      sampleQuestions: [
        {
          id: 'skt-25-q18',
          questionNumber: 'Q.18 & Q.16(i)',
          questionType: 'Fill-in-the-Blank',
          marks: 5,
          questionText: 'Q18 (4M): कथा-पूर्तिः "एकदा एकः चित्रकारः आसीत्..." (मञ्जूषा द्वारा रिक्तस्थान)। Q16(i): "चित्रकारः पर्वतस्य कोणे आसीत्" प्रश्ननिर्माणम्।',
          sourceId: 'yt-faB0f69AAb0',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include मञ्जूषा story-completion (कथा-पूर्तिः) and प्रश्ननिर्माणम्.'],
      sourceIds: ['yt-faB0f69AAb0'],
    },

    'ch-skt-03': {
      chapterId: 'ch-skt-03',
      subjectId: 'sub-skt',
      chapterTitle: 'पाठ-03: उपकारकाः वृक्षाः',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 5,
      appearancesCount: 1,
      questionFormatsSeen: ['अनुच्छेद लेखन (5M)'],
      frequentlyAskedConcepts: ['"परोपकारकाः वृक्षाः" विषय पर 5 सरल संस्कृत वाक्यों में अनुच्छेद लेखन (5M)'],
      sampleQuestions: [
        {
          id: 'skt-25-q4or',
          questionNumber: 'Q.4 (OR)',
          questionType: 'Long Answer',
          marks: 5,
          questionText: '"परोपकारकाः वृक्षाः" विषय पर 50 शब्दों में संस्कृत अनुच्छेद लिखें।',
          sourceId: 'yt-faB0f69AAb0',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include 5-sentence Sanskrit paragraph writing on परोपकारकाः वृक्षाः.'],
      sourceIds: ['yt-faB0f69AAb0'],
    },

    'ch-skt-hy-gram': {
      chapterId: 'ch-skt-hy-gram',
      subjectId: 'sub-skt',
      chapterTitle: 'व्याकरण (अर्धवार्षिक आवृत्ति): सन्धि (दीर्घ, गुण) एवं प्रत्यय (क्त्वा, ल्यप्)',
      hotspotLevel: 'High',
      totalPyqMarksSeen: 5,
      appearancesCount: 1,
      questionFormatsSeen: ['सन्धिः/विच्छेदः (3M)', 'प्रत्ययाः (2M)'],
      frequentlyAskedConcepts: [
        'दीर्घ, गुण व वृद्धि सन्धि-विच्छेद: पुस्तक+आलयं, गङ्गा+ईशः (गणेशः), सदा+एव (सदैव)',
        'क्त्वा, ल्यप् व तुमुन् प्रत्यय संयोजन/विभाजन: गम्+क्त्वा (गत्वा), पठ्+तुमुन् (पठितुम्)',
      ],
      sampleQuestions: [
        {
          id: 'skt-25-q5',
          questionNumber: 'Q.5 & Q.9',
          questionType: 'Short Answer',
          marks: 5,
          questionText: 'Q5 (3M): सन्धि करें — पुस्तक+आलयं, गङ्गा+ईशः, सदा+एव। Q9 (2M): प्रत्यय जोड़ें — गम्+क्त्वा (गत्वा), पठ्+तुमुन् (पठितुम्)।',
          sourceId: 'yt-faB0f69AAb0',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Test दीर्घ/गुण/वृद्धि सन्धि and क्त्वा/ल्यप्/तुमुन् प्रत्यय directly in MCQ & fill-in-the-blank format.'],
      sourceIds: ['yt-faB0f69AAb0'],
    },

    'ch-skt-10': {
      chapterId: 'ch-skt-10',
      subjectId: 'sub-skt',
      chapterTitle: 'पाठ-10: मधुराणि वचनानि',
      hotspotLevel: 'Medium',
      totalPyqMarksSeen: 3,
      appearancesCount: 1,
      questionFormatsSeen: ['प्रश्ननिर्माणम् (1M)', 'श्लोक अन्वय (2M)'],
      frequentlyAskedConcepts: ['मधुर वचन व सद्गुण श्लोकों पर आधारित प्रश्ननिर्माणम् व अन्वय अभ्यास'],
      sampleQuestions: [
        {
          id: 'skt-25-q16ii',
          questionNumber: 'Q.16(ii)',
          questionType: 'Short Answer',
          marks: 1,
          questionText: 'रेखांकितपदमाधृत्य प्रश्ननिर्माणम् कुरुत — "रूपस्य आभूषणं गुणः भवति।"',
          sourceId: 'yt-faB0f69AAb0',
          examYear: 'Annual Exam 2025–26',
        },
      ],
      dppFocusTips: ['Include श्लोक प्रश्ननिर्माणम् and मधुरवचन अन्वय questions.'],
      sourceIds: ['yt-faB0f69AAb0'],
    },
  },
};

function dedupeStrings(existing: string[], incoming: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of [...existing, ...incoming]) {
    const trimmed = (raw || '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase().replace(/\s+/g, ' ');
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

function dedupeQuestions(
  existing: PyqQuestionSample[],
  incoming: PyqQuestionSample[]
): PyqQuestionSample[] {
  const seenIds = new Set<string>();
  const seenText = new Set<string>();
  const result: PyqQuestionSample[] = [];

  for (const q of [...existing, ...incoming]) {
    if (!q || !q.questionText?.trim()) continue;
    const normText = q.questionText.toLowerCase().replace(/\s+/g, ' ').slice(0, 120);
    if (seenIds.has(q.id) || seenText.has(normText)) continue;
    seenIds.add(q.id);
    seenText.add(normText);
    result.push(q);
  }
  return result;
}

function computeHotspotLevel(totalMarks: number, appearances: number): PyqHotspotLevel {
  if (totalMarks >= 5 || appearances >= 2) return 'High';
  if (totalMarks >= 3) return 'Medium';
  return 'Recurring';
}

/**
 * Non-destructive deep merger for `pyqHotspotsData`.
 * Appends/merges new YouTube question paper videos or PDFs into existing PYQ insights
 * without overwriting or losing insights extracted from earlier paper batches.
 */
export function mergePyqHotspotsData(
  base: PyqHotspotsData | undefined | null,
  incoming: Partial<PyqHotspotsData>
): PyqHotspotsData {
  const safeBase: PyqHotspotsData = base && typeof base === 'object'
    ? {
        schemaVersion: base.schemaVersion || 1,
        lastUpdatedAt: base.lastUpdatedAt || new Date().toISOString(),
        analyzedSources: Array.isArray(base.analyzedSources) ? [...base.analyzedSources] : [],
        bySubject: { ...(base.bySubject || {}) },
        byChapter: { ...(base.byChapter || {}) },
      }
    : {
        schemaVersion: 1,
        lastUpdatedAt: new Date().toISOString(),
        analyzedSources: [],
        bySubject: {},
        byChapter: {},
      };

  // 1. Merge analyzedSources (deduplicated by id)
  const sourceMap = new Map<string, PyqPaperSource>();
  for (const s of safeBase.analyzedSources) {
    sourceMap.set(s.id, s);
  }
  for (const s of incoming.analyzedSources || []) {
    if (s && s.id) {
      sourceMap.set(s.id, { ...(sourceMap.get(s.id) || {}), ...s });
    }
  }

  // 2. Merge bySubject patterns
  const mergedBySubject: Record<string, PyqSubjectPattern> = { ...safeBase.bySubject };
  for (const [subKey, incSub] of Object.entries(incoming.bySubject || {})) {
    const prev = mergedBySubject[subKey];
    if (!prev) {
      mergedBySubject[subKey] = {
        ...incSub,
        sections: [...(incSub.sections || [])],
        dppStyleRules: dedupeStrings([], incSub.dppStyleRules || []),
        sourceIds: dedupeStrings([], incSub.sourceIds || []),
      };
    } else {
      mergedBySubject[subKey] = {
        ...prev,
        fullMarks: incSub.fullMarks || prev.fullMarks,
        durationMinutes: incSub.durationMinutes || prev.durationMinutes,
        difficultyLevel: incSub.difficultyLevel || prev.difficultyLevel,
        sections: incSub.sections?.length ? incSub.sections : prev.sections,
        dppStyleRules: dedupeStrings(prev.dppStyleRules || [], incSub.dppStyleRules || []),
        sourceIds: dedupeStrings(prev.sourceIds || [], incSub.sourceIds || []),
      };
    }
  }

  // 3. Merge byChapter hotspots non-destructively
  const mergedByChapter: Record<string, PyqChapterHotspot> = { ...safeBase.byChapter };
  for (const [chKey, incCh] of Object.entries(incoming.byChapter || {})) {
    const prev = mergedByChapter[chKey];
    if (!prev) {
      mergedByChapter[chKey] = {
        ...incCh,
        questionFormatsSeen: dedupeStrings([], incCh.questionFormatsSeen || []),
        frequentlyAskedConcepts: dedupeStrings([], incCh.frequentlyAskedConcepts || []),
        sampleQuestions: dedupeQuestions([], incCh.sampleQuestions || []),
        dppFocusTips: dedupeStrings([], incCh.dppFocusTips || []),
        sourceIds: dedupeStrings([], incCh.sourceIds || []),
      };
    } else {
      const prevSourceSet = new Set(prev.sourceIds || []);
      const newSourceIds = (incCh.sourceIds || []).filter((id) => !prevSourceSet.has(id));
      const nextSourceIds = dedupeStrings(prev.sourceIds || [], incCh.sourceIds || []);
      const nextAppearances =
        newSourceIds.length > 0
          ? (prev.appearancesCount || 1) + newSourceIds.length
          : Math.max(prev.appearancesCount || 1, incCh.appearancesCount || 1);
      const nextMarks =
        newSourceIds.length > 0
          ? (prev.totalPyqMarksSeen || 0) + (incCh.totalPyqMarksSeen || 0)
          : Math.max(prev.totalPyqMarksSeen || 0, incCh.totalPyqMarksSeen || 0);

      mergedByChapter[chKey] = {
        ...prev,
        chapterTitle: prev.chapterTitle || incCh.chapterTitle,
        totalPyqMarksSeen: nextMarks,
        appearancesCount: nextAppearances,
        hotspotLevel: computeHotspotLevel(nextMarks, nextAppearances),
        questionFormatsSeen: dedupeStrings(
          prev.questionFormatsSeen || [],
          incCh.questionFormatsSeen || []
        ),
        frequentlyAskedConcepts: dedupeStrings(
          prev.frequentlyAskedConcepts || [],
          incCh.frequentlyAskedConcepts || []
        ),
        sampleQuestions: dedupeQuestions(prev.sampleQuestions || [], incCh.sampleQuestions || []),
        dppFocusTips: dedupeStrings(prev.dppFocusTips || [], incCh.dppFocusTips || []),
        sourceIds: nextSourceIds,
      };
    }
  }

  return {
    schemaVersion: Math.max(safeBase.schemaVersion || 1, incoming.schemaVersion || 1),
    lastUpdatedAt: new Date().toISOString(),
    analyzedSources: Array.from(sourceMap.values()),
    bySubject: mergedBySubject,
    byChapter: mergedByChapter,
  };
}

export const BUILT_IN_PYQ_SOURCE_IDS = new Set(
  INITIAL_PYQ_HOTSPOTS_DATA.analyzedSources.map((s) => s.id)
);

/**
 * Removes a user-uploaded paper source from `pyqHotspotsData`, pruning its sample questions
 * and source references cleanly while preserving all other analyzed papers.
 */
export function removePyqSource(
  base: PyqHotspotsData,
  sourceId: string
): PyqHotspotsData {
  const nextSources = base.analyzedSources.filter((s) => s.id !== sourceId);

  const nextBySubject: Record<string, PyqSubjectPattern> = {};
  for (const [subKey, pat] of Object.entries(base.bySubject || {})) {
    const remainingIds = (pat.sourceIds || []).filter((id) => id !== sourceId);
    if (remainingIds.length > 0) {
      nextBySubject[subKey] = { ...pat, sourceIds: remainingIds };
    }
  }

  const nextByChapter: Record<string, PyqChapterHotspot> = {};
  for (const [chKey, hs] of Object.entries(base.byChapter || {})) {
    const remainingSourceIds = (hs.sourceIds || []).filter((id) => id !== sourceId);
    if (remainingSourceIds.length === 0) continue;

    const remainingSamples = (hs.sampleQuestions || []).filter((q) => q.sourceId !== sourceId);
    const removedSamplesMarks = (hs.sampleQuestions || [])
      .filter((q) => q.sourceId === sourceId)
      .reduce((sum, q) => sum + (q.marks || 0), 0);
    const hadSource = (hs.sourceIds || []).includes(sourceId);
    const nextAppearances = Math.max(1, remainingSourceIds.length);
    const nextMarks = hadSource
      ? Math.max(
          remainingSamples.reduce((sum, q) => sum + (q.marks || 0), 0) || 1,
          (hs.totalPyqMarksSeen || 0) - removedSamplesMarks
        )
      : hs.totalPyqMarksSeen;

    nextByChapter[chKey] = {
      ...hs,
      sourceIds: remainingSourceIds,
      appearancesCount: nextAppearances,
      totalPyqMarksSeen: nextMarks,
      hotspotLevel: computeHotspotLevel(nextMarks, nextAppearances),
      sampleQuestions: remainingSamples,
    };
  }

  return {
    ...base,
    lastUpdatedAt: new Date().toISOString(),
    analyzedSources: nextSources,
    bySubject: nextBySubject,
    byChapter: nextByChapter,
  };
}

/**
 * Ensures the initial 6 analyzed DAV Question Paper videos are always seeded into
 * `pyqHotspotsData` without erasing any future paper batches the user has added.
 */
export function ensureInitialPyqHotspots(
  existing: PyqHotspotsData | undefined | null
): PyqHotspotsData {
  if (!existing || !Array.isArray(existing.analyzedSources)) {
    return mergePyqHotspotsData(null, INITIAL_PYQ_HOTSPOTS_DATA);
  }
  return mergePyqHotspotsData(existing, INITIAL_PYQ_HOTSPOTS_DATA);
}

function normalizeTitle(t: string): string {
  return (t || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .trim();
}

/**
 * Resolves a subject's PYQ exam pattern by subject ID or fuzzy subject name.
 */
export function findSubjectPyqPattern(
  pyqData: PyqHotspotsData | undefined | null,
  subject: Pick<Subject, 'id' | 'name'>
): PyqSubjectPattern | null {
  if (!pyqData?.bySubject) return null;
  if (pyqData.bySubject[subject.id]) return pyqData.bySubject[subject.id];

  const normName = normalizeTitle(subject.name);
  for (const pat of Object.values(pyqData.bySubject)) {
    const pNorm = normalizeTitle(pat.subjectName);
    if (pNorm === normName || normName.includes(pNorm) || pNorm.includes(normName)) {
      return pat;
    }
  }
  return null;
}

/**
 * Resolves a chapter's PYQ hotspot by chapter ID first, with smart fallback matching
 * on chapter title inside the same subject (so custom-imported PDF chapters still match).
 */
export function findChapterPyqHotspot(
  pyqData: PyqHotspotsData | undefined | null,
  chapter: Pick<Chapter, 'id' | 'subjectId' | 'title'>,
  subject?: Pick<Subject, 'id' | 'name'>
): PyqChapterHotspot | null {
  if (!pyqData?.byChapter) return null;
  if (pyqData.byChapter[chapter.id]) return pyqData.byChapter[chapter.id];

  const targetNorm = normalizeTitle(chapter.title);
  if (!targetNorm) return null;

  const subjectPat = subject ? findSubjectPyqPattern(pyqData, subject) : null;
  const resolvedSubId = subjectPat?.subjectId || chapter.subjectId;

  for (const hotspot of Object.values(pyqData.byChapter)) {
    if (hotspot.subjectId !== resolvedSubId) continue;
    const hNorm = normalizeTitle(hotspot.chapterTitle);
    if (hNorm === targetNorm || (hNorm.length > 8 && targetNorm.includes(hNorm)) || (targetNorm.length > 8 && hNorm.includes(targetNorm))) {
      return hotspot;
    }
  }
  return null;
}
