import type { AppState, Chapter, ChapterTermOrigin, ExamBlueprint, Subject } from '../types';
import { autoScheduleChapters, getNextUpcomingDateISO, getTodayISO } from '../utils/scheduler';
import { ensureInitialPyqHotspots } from './pyqHotspots';

export const SUBJECT_COLORS = [
  '#6366f1', // Indigo
  '#06b6d4', // Cyan
  '#8b5cf6', // Violet
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#3b82f6', // Blue
  '#f97316', // Orange
  '#14b8a6', // Teal
  '#ef4444', // Rose
  '#a855f7', // Purple
  '#84cc16', // Lime
];

/**
 * Official Term-1 / Half-Yearly-only chapters from the DAV Class VII (2026-27) Syllabus PDF
 * that are NOT part of the Final (Annual) Exam — excluded so zero study time is wasted on them.
 */
export const EXCLUDED_TERM1_ONLY_CHAPTER_IDS = new Set<string>([
  // Mathematics — Computational Thinking entries removed (all 14 textbook chapters Ch 01–Ch 14 kept)
  'ch-math-ct01',
  'ch-math-ct02',
  'ch-math-ct03',
  'ch-math-ct04',
  'ch-math-ct05',
  'ch-math-ct06',
  'ch-math-ct07',
  'ch-math-ct08',
  // Science & Technology (Annual = Ch 2,3,4,6,9,10,12,13,14,15,17)
  'ch-sci-01',
  'ch-sci-05',
  'ch-sci-07',
  'ch-sci-08',
  'ch-sci-11',
  'ch-sci-16',
  // Social Science (Annual = Term-I: 3,9,12,19 + Term-II: 5,6,7,8,14,15,16,17,21,22,23)
  'ch-sst-01',
  'ch-sst-02',
  'ch-sst-04',
  'ch-sst-10',
  'ch-sst-11',
  'ch-sst-13',
  'ch-sst-18',
  'ch-sst-20',
  // English (Not in Annual / not tested in pen-paper exam)
  'ch-eng-05',
  'ch-eng-06',
  'ch-eng-07',
  // Hindi (Annual Term-I carryover = 1,4,8,12; Term-II = 13,15,16,17,18,19,20 + Grammar)
  'ch-hin-02',
  'ch-hin-03',
  'ch-hin-05',
  'ch-hin-06',
  'ch-hin-07',
  'ch-hin-09',
  'ch-hin-10',
  'ch-hin-11',
  'ch-hin-14',
  // Sanskrit (Annual Term-I carryover = 3, 5 + HY Grammar; Term-II = 6-10 + Grammar)
  'ch-skt-01',
  'ch-skt-02',
  'ch-skt-04',
  // Naitik Shiksha (Annual Term-I carryover = 2, 4, 6; Term-II = 8-13)
  'ch-ns-01',
  'ch-ns-03',
  'ch-ns-05',
  'ch-ns-07',
  // Computer & AI (Annual = Ch 1, 3, 5, 6, 7, 8)
  'ch-cs-02',
  'ch-cs-04',
  // General Knowledge (Annual = Term-II units 4, 5, 6)
  'ch-gk-01',
  'ch-gk-02',
  'ch-gk-03',
  // Health & Physical Education (Annual = Term-II modules 3, 4)
  'ch-hpe-01',
  'ch-hpe-02',
  // Fine Art (Annual = Term-II modules 3, 4)
  'ch-art-01',
  'ch-art-02',
]);

/**
 * Official 30 Term-1 / Half-Yearly chapters explicitly marked as INCLUDED in the
 * DAV Class VII Final (Annual) Exam syllabus (auto-tagged as 'Needs Revision' -> Phase 2 Final Revision Queue).
 */
export const OFFICIAL_FINAL_CARRYOVER_IDS = new Set<string>([
  // Mathematics (6 Term-1 book chapters)
  'ch-math-01',
  'ch-math-02',
  'ch-math-03',
  'ch-math-04',
  'ch-math-08',
  'ch-math-09',
  // Science & Technology (3)
  'ch-sci-02',
  'ch-sci-03',
  'ch-sci-17',
  // Social Science (4)
  'ch-sst-03',
  'ch-sst-09',
  'ch-sst-12',
  'ch-sst-19',
  // English (5)
  'ch-eng-01',
  'ch-eng-02',
  'ch-eng-03',
  'ch-eng-04',
  'ch-eng-13',
  // Hindi (4)
  'ch-hin-01',
  'ch-hin-04',
  'ch-hin-08',
  'ch-hin-12',
  // Sanskrit (3)
  'ch-skt-03',
  'ch-skt-05',
  'ch-skt-hy-gram',
  // Naitik Shiksha (3)
  'ch-ns-02',
  'ch-ns-04',
  'ch-ns-06',
  // Computer & AI (2)
  'ch-cs-01',
  'ch-cs-03',
]);

export const EXCLUDED_TERM1_OFFICIAL_COUNT = EXCLUDED_TERM1_ONLY_CHAPTER_IDS.size;

export function createDefaultBlueprint(): ExamBlueprint {
  return {
    examName: 'DAV Class VII Annual Examination (2026–27)',
    totalMarks: 70,
    durationMinutes: 180,
    sections: [
      {
        id: 'sec-a',
        name: 'Section A — Multiple Choice Questions (MCQ)',
        questionType: 'MCQ',
        count: 12,
        marksPerQuestion: 1,
        description: 'Competency, conceptual, and computational thinking MCQs (1 mark each).',
      },
      {
        id: 'sec-b',
        name: 'Section B — Assertion & Reason (A/R)',
        questionType: 'Assertion-Reason',
        count: 2,
        marksPerQuestion: 1,
        description: 'Cause-and-effect assertion and reasoning items aligned to DAV blueprints.',
      },
      {
        id: 'sec-c',
        name: 'Section C — Very Short Answer (VSA / SA-I)',
        questionType: 'Short Answer',
        count: 6,
        marksPerQuestion: 2,
        description: 'Direct 2-mark definitions, computations, and concise explanations.',
      },
      {
        id: 'sec-d',
        name: 'Section D — Short Answer (SA / SA-II)',
        questionType: 'Short Answer',
        count: 6,
        marksPerQuestion: 3,
        description: '3-mark analytical reasoning, multi-step problems, and structured answers.',
      },
      {
        id: 'sec-e',
        name: 'Section E — Case-Study / Source-Based (CBQ / SBQ)',
        questionType: 'Case-Study',
        count: 2,
        marksPerQuestion: 4,
        description: '4-mark competency and source-based passages testing real-world application.',
      },
      {
        id: 'sec-f',
        name: 'Section F — Long Answer Questions (LA)',
        questionType: 'Long Answer',
        count: 3,
        marksPerQuestion: 5,
        description: '5-mark comprehensive proofs, descriptive answers, and creative writing.',
      },
      {
        id: 'sec-g',
        name: 'Section G — Diagram / Map / Skill-Based',
        questionType: 'Short Answer',
        count: 1,
        marksPerQuestion: 3,
        description: '3-mark labelled scientific diagram, map work, or visual/data interpretation.',
      },
    ],
  };
}

interface ChapterSeed {
  id: string;
  title: string;
  marks: number;
  termOrigin: ChapterTermOrigin;
  notes: string;
}

function buildChapters(subjectId: string, items: ChapterSeed[]): Chapter[] {
  return items.map((item) => ({
    id: item.id,
    subjectId,
    title: item.title,
    marksWeightage: item.marks,
    status: item.termOrigin === 'Term-1 Carryover' ? 'Needs Revision' : 'Pending',
    termOrigin: item.termOrigin,
    youtubeUrl: '',
    driveAudioUrl: '',
    notes: item.notes,
    scheduledDate: '',
  }));
}

function buildOfficialFinalExamSubjects(): Subject[] {
  return [
    // 1. Mathematics — Tier 1 (Heavy), 70 Marks
    // Complete DAV Class VII Secondary Mathematics textbook: all 14 chapters (Ch 01–Ch 14)
    {
      id: 'sub-math',
      name: 'Mathematics',
      color: '#6366f1',
      tier: 1,
      totalMarks: 70,
      chapters: buildChapters('sub-math', [
        {
          id: 'ch-math-01',
          title: 'Ch 01: Rational Numbers',
          marks: 4,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I · Book Ch 01] Definition of rational numbers, standard form, absolute value, equivalent rational numbers, and representation/comparison on number line.',
        },
        {
          id: 'ch-math-02',
          title: 'Ch 02: Operations on Rational Numbers',
          marks: 5,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam Included] Addition, subtraction, multiplication, division of rational numbers, reciprocals, and closure/distributive properties.',
        },
        {
          id: 'ch-math-03',
          title: 'Ch 03: Rational Numbers as Decimals',
          marks: 4,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I · Book Ch 03] Terminating vs non-terminating repeating decimals, converting rational numbers to decimals and decimals back to p/q form.',
        },
        {
          id: 'ch-math-04',
          title: 'Ch 04: Exponents and Powers',
          marks: 5,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam Included] Laws of exponents (a^m × a^n, a^m ÷ a^n, (a^m)^n, a^0 = 1), negative exponents, and standard scientific notation.',
        },
        {
          id: 'ch-math-05',
          title: 'Ch 05: Application of Percentage',
          marks: 6,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Profit & loss %, discount, overhead expenses, and Simple Interest (SI = PRT/100) word problems.',
        },
        {
          id: 'ch-math-06',
          title: 'Ch 06: Algebraic Expressions',
          marks: 6,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Monomials, binomials, polynomials, like/unlike terms, addition/subtraction, and product of algebraic expressions.',
        },
        {
          id: 'ch-math-07',
          title: 'Ch 07: Linear Equations in One Variable',
          marks: 6,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Transposition method, fractional linear equations, and framing word problems on age, numbers, and geometry.',
        },
        {
          id: 'ch-math-08',
          title: 'Ch 08: Triangle and Its Properties',
          marks: 6,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam Included] Angle sum property (180°), exterior angle theorem, triangle inequality, and Pythagoras theorem & triplets.',
        },
        {
          id: 'ch-math-09',
          title: 'Ch 09: Congruent Triangles',
          marks: 5,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam Included] Congruence criteria: SSS, SAS, ASA, RHS; corresponding parts of congruent triangles (CPCTC) proofs.',
        },
        {
          id: 'ch-math-10',
          title: 'Ch 10: Construction of Triangles',
          marks: 4,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Book Ch 10] Compass and ruler constructions of triangles using SSS, SAS, ASA, and RHS criteria.',
        },
        {
          id: 'ch-math-11',
          title: 'Ch 11: Perimeter and Area',
          marks: 6,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Area of parallelogram, triangle, circle (πr²), circumference (2πr), and shaded path/border problems.',
        },
        {
          id: 'ch-math-12',
          title: 'Ch 12: Data Handling',
          marks: 5,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Arithmetic mean, median, mode, range, and double bar graph construction & interpretation.',
        },
        {
          id: 'ch-math-13',
          title: 'Ch 13: Symmetry',
          marks: 4,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Book Ch 13] Line symmetry in regular polygons and letters, rotational symmetry, order and angle of rotation.',
        },
        {
          id: 'ch-math-14',
          title: 'Ch 14: Visualising Solids',
          marks: 4,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] 3D nets, faces-edges-vertices (Euler’s formula F + V − E = 2), isometric sketches, and front/top/side views.',
        },
      ]),
    },

    // 2. Science & Technology — Tier 1 (Heavy), 70 Marks
    // PDF pp. 32 & 34: Exact Annual Blueprint = Ch 2, 3, 4, 6, 9, 10, 12, 13, 14, 15, 17
    {
      id: 'sub-sci',
      name: 'Science & Technology',
      color: '#06b6d4',
      tier: 1,
      totalMarks: 70,
      chapters: buildChapters('sub-sci', [
        // Term-1 Carryover INCLUDED in Final Exam (3 chapters -> Needs Revision)
        {
          id: 'ch-sci-02',
          title: 'Ch 02: Nutrition in Living Organisms — Animals and Man',
          marks: 5,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam 5M] Holozoic nutrition stages, human digestive system organs & enzymes, ruminants, and Amoeba feeding.',
        },
        {
          id: 'ch-sci-03',
          title: 'Ch 03: Chemical Substances and Processes',
          marks: 5,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam 5M] Elements, compounds, mixtures, chemical symbols & formulae, balancing simple equations, and reaction types.',
        },
        {
          id: 'ch-sci-17',
          title: 'Ch 17: Electric Current and Its Effects',
          marks: 7,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam 7M] Circuit symbols, heating effect (nichrome, fuse, MCB), magnetic effect, electromagnet, and electric bell diagram.',
        },
        // Fresh Term-2 Chapters INCLUDED in Final Exam (8 chapters -> Pending)
        {
          id: 'ch-sci-04',
          title: 'Ch 04: Acids, Bases and Salts',
          marks: 8,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 8M] Mineral vs organic acids, natural & synthetic indicators (litmus, turmeric, phenolphthalein), neutralisation reactions & salts.',
        },
        {
          id: 'ch-sci-06',
          title: 'Ch 06: Motion and Time',
          marks: 6,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 6M] Speed = Distance/Time, unit conversion (m/s ↔ km/h), simple pendulum time period, uniform/non-uniform distance-time graphs.',
        },
        {
          id: 'ch-sci-09',
          title: 'Ch 09: Reproduction in Plants',
          marks: 9,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 9M] Vegetative propagation, budding, fragmentation, spore formation, flower parts, self/cross pollination, fertilisation & seed dispersal.',
        },
        {
          id: 'ch-sci-10',
          title: 'Ch 10: Soil',
          marks: 5,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 5M] Weathering, soil profile horizons (A, B, C, bedrock), sandy/clayey/loamy percolation rate, soil erosion & conservation.',
        },
        {
          id: 'ch-sci-12',
          title: 'Ch 12: Light',
          marks: 8,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 8M] Rectilinear propagation, reflection laws, plane vs concave/convex mirrors, real & virtual images, lenses, and Newton’s prism spectrum.',
        },
        {
          id: 'ch-sci-13',
          title: 'Ch 13: Weather, Climate and Adaptation of Animals',
          marks: 5,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 5M] Weather elements vs climate, polar region adaptations (polar bear, penguin) vs tropical rainforest adaptations (red-eyed frog, toucan).',
        },
        {
          id: 'ch-sci-14',
          title: 'Ch 14: Fabric From Fibre',
          marks: 6,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 6M] Animal fibres: wool processing steps (shearing to spinning), silk moth life cycle, sericulture, and occupational hazards.',
        },
        {
          id: 'ch-sci-15',
          title: 'Ch 15: Forests',
          marks: 6,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 6M] Forest canopy layers, food webs & decomposers, forests as green lungs, water-cycle balance, deforestation & afforestation.',
        },
      ]),
    },

    // 3. Social Science — Tier 1 (Heavy), 70 Marks
    // PDF pp. 36, 48 & 49: Term-I Carryover = Ch 3, 9, 12, 19 | Term-II = Ch 5,6,7,8, 14,15,16,17, 21,22,23
    {
      id: 'sub-sst',
      name: 'Social Science',
      color: '#8b5cf6',
      tier: 1,
      totalMarks: 70,
      chapters: buildChapters('sub-sst', [
        // Term-1 Carryover INCLUDED in Final Exam (4 chapters -> Needs Revision)
        {
          id: 'ch-sst-03',
          title: 'Geo Ch 03: The Surface and Interior of the Earth',
          marks: 5,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam 5M] Crust, mantle, core layers; igneous, sedimentary, metamorphic rock cycle; earthquakes & Richter scale.',
        },
        {
          id: 'ch-sst-09',
          title: 'Hist Ch 09: Medieval Period',
          marks: 5,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam 5M] Early vs Late Medieval timeline in India, literary & archaeological sources, travellers’ accounts, and terminology.',
        },
        {
          id: 'ch-sst-12',
          title: 'Hist Ch 12: Turkish Invasions in North India',
          marks: 4,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam 4M] Mahmud of Ghazni raids, Muhammad Ghori, First & Second Battles of Tarain (1191–1192) with Prithviraj Chauhan.',
        },
        {
          id: 'ch-sst-19',
          title: 'Civ Ch 19: Our State Governments',
          marks: 5,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam 5M] Vidhan Sabha & Vidhan Parishad, Governor, Chief Minister, Council of Ministers, and state legislative powers.',
        },
        // Fresh Term-2 Chapters INCLUDED in Final Exam (11 chapters -> Pending)
        {
          id: 'ch-sst-05',
          title: 'Geo Ch 05: Water Surrounding the Earth',
          marks: 5,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 5M] Hydrological cycle, waves, spring/neap tides, warm & cold ocean currents, and marine conservation.',
        },
        {
          id: 'ch-sst-06',
          title: 'Geo Ch 06: Life on the Earth',
          marks: 5,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 5M] Natural vegetation biomes: tropical evergreen/deciduous, temperate, coniferous, grasslands, desert flora & wildlife.',
        },
        {
          id: 'ch-sst-07',
          title: 'Geo Ch 07: Human Environment — Settlement, Transport & Communication',
          marks: 4,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 4M] Rural vs urban settlements, roadways, railways, waterways, airways, and mass digital communication.',
        },
        {
          id: 'ch-sst-08',
          title: 'Geo Ch 08: Land and the People',
          marks: 5,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 5M] Life in Sahara & Ladakh deserts, Prairies & Velds grasslands, and Ganga-Brahmaputra & Amazon basins (map work!).',
        },
        {
          id: 'ch-sst-14',
          title: 'Hist Ch 14: Regional Powers',
          marks: 4,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 4M] Vijayanagar Empire (Krishnadevaraya), Bahmani Kingdom, Mewar, Marwar, Bengal, and Kashmir regional dynasties.',
        },
        {
          id: 'ch-sst-15',
          title: 'Hist Ch 15: The Mughal Empire',
          marks: 5,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 5M] Babur, Humayun, Akbar’s Mansabdari & Din-i-Ilahi, Jahangir, Shah Jahan’s architecture, Aurangzeb, and decline of Mughals.',
        },
        {
          id: 'ch-sst-16',
          title: 'Hist Ch 16: Emergence of Independent States',
          marks: 3,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 3M] Rise of Bengal, Awadh, Hyderabad, Sikhs under Ranjit Singh, Mysore (Hyder Ali & Tipu Sultan), and Marathas under Shivaji.',
        },
        {
          id: 'ch-sst-17',
          title: 'Hist Ch 17: Major Religions',
          marks: 3,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 3M] Bhakti Movement (Kabir, Mirabai, Guru Nanak, Chaitanya) and Sufi Movement (Nizamuddin Auliya, Moinuddin Chishti).',
        },
        {
          id: 'ch-sst-21',
          title: 'Civ Ch 21: Advertising and Democracy',
          marks: 6,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 6M] Commercial vs social advertising, branding impact on consumers, stereotyping, and consumerism in democracy.',
        },
        {
          id: 'ch-sst-22',
          title: 'Civ Ch 22: Unpacking Gender',
          marks: 5,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 5M] Gender stereotypes vs sex, invisibilisation of domestic labour, women’s education, and gender equality laws.',
        },
        {
          id: 'ch-sst-23',
          title: 'Civ Ch 23: Markets Around Us',
          marks: 6,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam 6M] Weekly markets, neighbourhood shops, wholesale mandis, malls, chain of markets, and equitable profit distribution.',
        },
      ]),
    },

    // 4. English — Tier 2 (Medium), 70 Marks
    // PDF pp. 10, 14 & 16: Term-1 30% Carryover = Lit Ch 1, 2, 3, 4 + Grammar Part I
    {
      id: 'sub-eng',
      name: 'English',
      color: '#10b981',
      tier: 2,
      totalMarks: 70,
      chapters: buildChapters('sub-eng', [
        // Term-1 Carryover INCLUDED in Final Exam (5 chapters -> Needs Revision)
        {
          id: 'ch-eng-01',
          title: 'Lit Ch 01: Monkey Trouble (Ruskin Bond)',
          marks: 2,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I 30% Carryover · Final Exam Included] Character sketch of Tutu, bazaar necklace incident, humour, and short/extract questions.',
        },
        {
          id: 'ch-eng-02',
          title: 'Lit Ch 02: Birdie, Will You Pet? (Poem)',
          marks: 2,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I 30% Carryover · Final Exam Included] William Allingham poem — theme of freedom vs captivity, rhyme scheme, and poetic devices.',
        },
        {
          id: 'ch-eng-03',
          title: 'Lit Ch 03: A Hero (R.K. Narayan)',
          marks: 2,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I 30% Carryover · Final Exam Included] Swami’s overnight challenge in father’s office, burglar capture, and true courage theme.',
        },
        {
          id: 'ch-eng-04',
          title: 'Lit Ch 04: Fight, Manju, Fight!',
          marks: 2,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I 30% Carryover · Final Exam Included] Manjula Parelkar’s perseverance against disability, Rich Belanger inspiration, and family support.',
        },
        {
          id: 'ch-eng-13',
          title: 'Grammar Part I (Term-1 Carryover): Articles, Sentences, Compound Sentences, Phrases & Clauses',
          marks: 6,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam Included] Articles (a/an/the), sentence types, compound sentences, phrases vs clauses, editing & omission.',
        },
        // Fresh Term-2 Chapters INCLUDED in Final Exam (7 chapters -> Pending)
        {
          id: 'ch-eng-08',
          title: 'Lit Ch 08: The Spider and the Fly (Poem)',
          marks: 4,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Mary Howitt poem — dangers of flattery, imagery, personification, and Annual extract-based comprehension.',
        },
        {
          id: 'ch-eng-09',
          title: 'Lit Ch 09: The Human Robot',
          marks: 3,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Prem Chopra & Ram Singh-070, robot ethics vs human greed, courtroom climax, and character analysis.',
        },
        {
          id: 'ch-eng-10',
          title: 'Lit Ch 10: Friends and Flatterers (Poem)',
          marks: 3,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] William Shakespeare — distinguishing true friends from fair-weather flatterers, contrast & poetic devices.',
        },
        {
          id: 'ch-eng-11',
          title: 'Lit Ch 11: Chocolates in Your Dream Too',
          marks: 4,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Play on healthy eating vs junk food, Gopa’s dream lesson, and value-based long answers.',
        },
        {
          id: 'ch-eng-12',
          title: 'Reader Units 5–6 & Unseen Comprehension (Prose 12M + Poem 8M)',
          marks: 20,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam Section A 20M] Unseen factual/discursive prose passage (12M) + unseen poem comprehension (8M), vocabulary & inference.',
        },
        {
          id: 'ch-eng-14',
          title: 'Grammar Part II (Term-2): Reported Speech, Future Time, Perfect Progressive & Linkers',
          marks: 8,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam Grammar] Direct-to-indirect speech rules, future time reference, perfect progressive tenses, linkers, jumbled sentences.',
        },
        {
          id: 'ch-eng-15',
          title: 'Writing Skills (Annual): Bio-Sketch (4M), Formal Letter (4M) & Speech/Description (6M)',
          marks: 14,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam Section B 14M] Formats, opening/closing conventions, coherence, and high-scoring templates for DAV Annual paper.',
        },
      ]),
    },

    // 5. Hindi (हिंदी) — Tier 2 (Medium), 70 Marks
    // PDF pp. 72–73: वार्षिक पाठ्यक्रम — Term-I 30% Carryover = पाठ 1, 4, 8, 12 | Term-II = पाठ 13, 15, 16, 17, 18, 19, 20 + व्याकरण
    {
      id: 'sub-hin',
      name: 'Hindi (हिंदी)',
      color: '#f59e0b',
      tier: 2,
      totalMarks: 70,
      chapters: buildChapters('sub-hin', [
        // Term-1 Carryover INCLUDED in Final Exam (4 chapters -> Needs Revision)
        {
          id: 'ch-hin-01',
          title: 'पाठ-01: बारहमासा (कविता)',
          marks: 3,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I 30% Carryover · वार्षिक परीक्षा] बारह हिंदी महीनों के प्राकृतिक सौंदर्य, ऋतु-परिवर्तन व काव्यांश प्रश्नोत्तर।',
        },
        {
          id: 'ch-hin-04',
          title: 'पाठ-04: बातूनी',
          marks: 3,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I 30% Carryover · वार्षिक परीक्षा] हरिशंकर परसाई का हास्य-व्यंग्य — चरित्र-चित्रण व लघु/दीर्घ प्रश्नोत्तर।',
        },
        {
          id: 'ch-hin-08',
          title: 'पाठ-08: एवरेस्ट की चुनौती',
          marks: 3,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I 30% Carryover · वार्षिक परीक्षा] पर्वतारोहण का साहस, कठिन परिस्थितियों पर विजय एवं प्रमुख घटनाक्रम।',
        },
        {
          id: 'ch-hin-12',
          title: 'पाठ-12: दोहे (रहीम व कबीर)',
          marks: 3,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I 30% Carryover · वार्षिक परीक्षा] नीतिपरक दोहों के भावार्थ, जीवन-मूल्य और शब्दार्थ।',
        },
        // Fresh Term-2 Chapters INCLUDED in Final Exam (8 chapters -> Pending)
        {
          id: 'ch-hin-13',
          title: 'पाठ-13: साहस को सलाम',
          marks: 3,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] विपरीत परिस्थितियों में अदम्य साहस और सकारात्मक दृष्टिकोण पर आधारित पाठ।',
        },
        {
          id: 'ch-hin-15',
          title: 'पाठ-15: अन्नदाता कृषक',
          marks: 3,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] भारतीय किसान का परिश्रम, त्याग और समाज में उसका महत्त्व।',
        },
        {
          id: 'ch-hin-16',
          title: 'पाठ-16: देशभक्त पुरु',
          marks: 3,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] ऐतिहासिक एकांकी — राजा पुरु और सिकंदर का संवाद, स्वाभिमान व राष्ट्रप्रेम।',
        },
        {
          id: 'ch-hin-17',
          title: 'पाठ-17: काकी',
          marks: 3,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] सियारामशरण गुप्त की मर्मस्पर्शी कहानी — बालक श्यामू का मातृ-प्रेम।',
        },
        {
          id: 'ch-hin-18',
          title: 'पाठ-18: बाललीला और कुण्डलियाँ',
          marks: 2,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] सूरदास की बाललीला एवं गिरिधर की कुण्डलियों का भावार्थ।',
        },
        {
          id: 'ch-hin-19',
          title: 'पाठ-19: गणेशोत्सव',
          marks: 2,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] लोकमान्य तिलक द्वारा सार्वजनिक गणेशोत्सव और राष्ट्रीय एकता का संदेश।',
        },
        {
          id: 'ch-hin-20',
          title: 'पाठ-20: कर्मवीर (कविता)',
          marks: 2,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] अयोध्यासिंह उपाध्याय ‘हरिऔध’ — कर्मशील व्यक्ति के गुण और प्रेरणा।',
        },
        {
          id: 'ch-hin-21',
          title: 'व्याकरण एवं रचनात्मक लेखन (अपठित 10M + व्याकरण 15M + लेखन 15M)',
          marks: 40,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा 40M] अपठित गद्यांश/काव्यांश, उपसर्ग-प्रत्यय, समास, संधि, विराम-चिह्न, मुहावरे, अनुच्छेद, पत्र, संवाद व सूचना लेखन।',
        },
      ]),
    },

    // 6. Sanskrit (संस्कृतम्) — Tier 2 (Medium), 70 Marks
    // PDF pp. 75–77: Half-Yearly Carryover = पाठ 3, पाठ 5 + सन्धि/प्रत्यय | Term-II = पाठ 6–10 + व्याकरण
    {
      id: 'sub-skt',
      name: 'Sanskrit (संस्कृतम्)',
      color: '#ec4899',
      tier: 2,
      totalMarks: 70,
      chapters: buildChapters('sub-skt', [
        // Term-1 Carryover INCLUDED in Final Exam (3 chapters -> Needs Revision)
        {
          id: 'ch-skt-03',
          title: 'पाठ-03: उपकारकाः वृक्षाः',
          marks: 4,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · वार्षिक परीक्षा] वृक्षों के परोपकार, शब्दार्थ, एकपदेन/पूर्णवाक्येन उत्तर एवं प्रश्ननिर्माण।',
        },
        {
          id: 'ch-skt-05',
          title: 'पाठ-05: सुवचनानि',
          marks: 4,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · वार्षिक परीक्षा] श्लोकों का अन्वय, भावार्थ और सूक्ति-आधारित प्रश्नोत्तर।',
        },
        {
          id: 'ch-skt-hy-gram',
          title: 'व्याकरण (अर्धवार्षिक आवृत्ति): सन्धि (दीर्घ, गुण) एवं प्रत्यय (क्त्वा, ल्यप्)',
          marks: 5,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · वार्षिक परीक्षा] दीर्घ व गुण स्वर सन्धि-विच्छेद तथा क्त्वा व ल्यप् प्रत्यय प्रयोग।',
        },
        // Fresh Term-2 Chapters INCLUDED in Final Exam (6 chapters -> Pending)
        {
          id: 'ch-skt-06',
          title: 'पाठ-06: यस्य बुद्धिः तस्य बलम्',
          marks: 4,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] पंचतंत्र कथा — बुद्धि की श्रेष्ठता, घटनाक्रम व पठित गद्यांश।',
        },
        {
          id: 'ch-skt-07',
          title: 'पाठ-07: बुद्धिः एव अस्माकं बलम्',
          marks: 4,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] चातुर्य कथा, लङ् लकार प्रयोग और पाठ-आधारित अभ्यास।',
        },
        {
          id: 'ch-skt-08',
          title: 'पाठ-08: अविवेकः परमापदां पदम्',
          marks: 4,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] बिना विचारे कार्य न करने की सीख, विशेषण-विशेष्य एवं प्रश्ननिर्माण।',
        },
        {
          id: 'ch-skt-09',
          title: 'पाठ-09: विश्वबन्धुत्वम्',
          marks: 4,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] वसुधैव कुटुम्बकम् भावना, उपपद विभक्ति व श्लोकार्थ।',
        },
        {
          id: 'ch-skt-10',
          title: 'पाठ-10: मधुराणि वचनानि',
          marks: 4,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] मधुर वचन व सद्गुणों के श्लोक, अन्वय व रिक्तस्थान।',
        },
        {
          id: 'ch-skt-11',
          title: 'व्याकरण एवं रचनात्मक कार्यम् (अपठित, पत्र, चित्रवर्णन, शब्दरूप, धातुरूप, संख्या)',
          marks: 37,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा 37M] अपठित गद्यांश, पत्र-लेखन, चित्रवर्णन, अव्यय, उपपद विभक्ति, लोट्/लृट्/लङ् धातुरूप, शब्दरूप व संख्यावाची (51–100)।',
        },
      ]),
    },

    // 7. Naitik Shiksha (नैतिक शिक्षा) — Tier 3 (Light), 70 Marks
    // PDF pp. 78–79: वार्षिक परीक्षा हेतु अर्धवार्षिक से लिये गये पाठ = 2, 4, 6 | Term-II = 8–13
    {
      id: 'sub-ns',
      name: 'Naitik Shiksha (नैतिक शिक्षा)',
      color: '#3b82f6',
      tier: 3,
      totalMarks: 70,
      chapters: buildChapters('sub-ns', [
        // Term-1 Carryover INCLUDED in Final Exam (3 chapters -> Needs Revision)
        {
          id: 'ch-ns-02',
          title: 'पाठ-02: आर्य कौन हैं?',
          marks: 7,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · वार्षिक परीक्षा] श्रेष्ठ गुण, सत्यनिष्ठा, आर्य समाज के सिद्धांत व नैतिक आचरण।',
        },
        {
          id: 'ch-ns-04',
          title: 'पाठ-04: ये कैसा परिश्रम...!',
          marks: 7,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · वार्षिक परीक्षा] सही दिशा में परिश्रम, उद्देश्यपूर्ण प्रयास और आलस्य का त्याग।',
        },
        {
          id: 'ch-ns-06',
          title: 'पाठ-06: क्या तुम्हें पता है?',
          marks: 7,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · वार्षिक परीक्षा] भारतीय संस्कृति, महापुरुषों व वेद-ज्ञान से जुड़े रोचक तथ्य।',
        },
        // Fresh Term-2 Chapters INCLUDED in Final Exam (6 chapters -> Pending)
        {
          id: 'ch-ns-08',
          title: 'पाठ-08: सच्चे मित्र की पहचान',
          marks: 8,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] सच्ची मित्रता के गुण, सत्संगति का महत्त्व व संकट में साथ।',
        },
        {
          id: 'ch-ns-09',
          title: 'पाठ-09: स्वामी दयानन्द और राष्ट्रनिर्माण',
          marks: 8,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] महर्षि दयानन्द सरस्वती के समाज सुधार, स्वदेशी व शिक्षा के योगदान।',
        },
        {
          id: 'ch-ns-10',
          title: 'पाठ-10: महात्मा हंसराज का त्याग',
          marks: 8,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] डी.ए.वी. संस्थाओं की स्थापना व महात्मा हंसराज का निःस्वार्थ जीवन।',
        },
        {
          id: 'ch-ns-11',
          title: 'पाठ-11: पर्यावरण संरक्षण और हमारी संस्कृति',
          marks: 8,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] प्रकृति-पूजन, यज्ञ का वैज्ञानिक महत्त्व और पर्यावरण रक्षा के कर्तव्य।',
        },
        {
          id: 'ch-ns-12',
          title: 'पाठ-12: अनुशासन और समय का सदुपयोग',
          marks: 8,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] विद्यार्थी जीवन में आत्म-अनुशासन, दिनचर्या व समय प्रबंधन।',
        },
        {
          id: 'ch-ns-13',
          title: 'पाठ-13: आर्य समाज के नियम (6 से 10) एवं प्रेरक प्रसंग',
          marks: 9,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · वार्षिक परीक्षा] आर्य समाज के नियम 6–10 का कंठस्थीकरण, अर्थ व जीवन में उपयोग।',
        },
      ]),
    },

    // 8. Computer & AI — Tier 3 (Light), 50 Marks
    // PDF pp. 79–83: Annual = CH 1, 3 (Term-1 Carryover) + CH 5, 6, 7, 8 (Term-2)
    {
      id: 'sub-cs',
      name: 'Computer & AI',
      color: '#f97316',
      tier: 3,
      totalMarks: 50,
      chapters: buildChapters('sub-cs', [
        // Term-1 Carryover INCLUDED in Final Exam (2 chapters -> Needs Revision)
        {
          id: 'ch-cs-01',
          title: 'Ch 01: Evolution of Computers & Number System',
          marks: 8,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam Included] Generations of computers, binary/decimal/octal conversions, and binary arithmetic.',
        },
        {
          id: 'ch-cs-03',
          title: 'Ch 03: GIMP — Image Editing & Layers',
          marks: 8,
          termOrigin: 'Term-1 Carryover',
          notes:
            '[Term-I Carryover · Final Exam Included] GIMP toolbox, selection/retouching tools, layers, masks, and filters.',
        },
        // Fresh Term-2 Chapters INCLUDED in Final Exam (4 chapters -> Pending)
        {
          id: 'ch-cs-05',
          title: 'Ch 05: HTML5 — Lists, Tables & Hyperlinks',
          marks: 8,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Ordered/unordered/definition lists, <table>/<tr>/<td>/<th> attributes, rowspan/colspan, and anchor hyperlinks.',
        },
        {
          id: 'ch-cs-06',
          title: 'Ch 06: CSS3 Styling & Forms in HTML5',
          marks: 8,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Inline/internal/external CSS selectors, box model properties, and HTML5 form input controls.',
        },
        {
          id: 'ch-cs-07',
          title: 'Ch 07: Python Programming Fundamentals',
          marks: 9,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Variables, data types, operators, input()/print(), if-elif-else conditionals, and simple loops.',
        },
        {
          id: 'ch-cs-08',
          title: 'Ch 08: Artificial Intelligence & Cyber Safety',
          marks: 9,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] AI domains (Data, CV, NLP), smart applications, ethical AI, digital footprint, phishing & cyber hygiene.',
        },
      ]),
    },

    // 9. General Knowledge — Tier 3 (Light), 50 Marks (Term-2 Annual Units Only — PDF p. 84)
    {
      id: 'sub-gk',
      name: 'General Knowledge',
      color: '#14b8a6',
      tier: 3,
      totalMarks: 50,
      chapters: buildChapters('sub-gk', [
        {
          id: 'ch-gk-04',
          title: 'Unit 4: Art & Culture (Term-II)',
          marks: 17,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Indian classical dances, folk music, UNESCO heritage monuments, architecture, and festivals.',
        },
        {
          id: 'ch-gk-05',
          title: 'Unit 5: Math Magic & Logical Reasoning (Term-II)',
          marks: 17,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Number series, coding-decoding, blood relations, visual patterns, and mental aptitude.',
        },
        {
          id: 'ch-gk-06',
          title: 'Unit 6: Sports & Games + Current Affairs (Term-II)',
          marks: 16,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Olympics, Commonwealth/Asian Games, trophies, Indian sports icons, and latest current affairs.',
        },
      ]),
    },

    // 10. Health & Physical Education — Tier 3 (Light), 50 Marks (Term-2 Modules Only — PDF p. 84)
    {
      id: 'sub-hpe',
      name: 'Health & Physical Education',
      color: '#ef4444',
      tier: 3,
      totalMarks: 50,
      chapters: buildChapters('sub-hpe', [
        {
          id: 'ch-hpe-03',
          title: 'Module 3: Athletics, Track & Field & Yoga Asanas (Oct–Nov)',
          marks: 25,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Sprints, relays, long jump, shot put fundamentals, and 12-step Surya Namaskar & asanas.',
        },
        {
          id: 'ch-hpe-04',
          title: 'Module 4: First Aid & Sports Rules — Kabaddi, Kho-Kho, Volleyball (Dec–Feb)',
          marks: 25,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] First aid kit & injury response, court dimensions, scoring rules, and team tactics.',
        },
      ]),
    },

    // 11. Fine Art — Tier 3 (Light), 50 Marks (Term-2 Modules Only — PDF p. 85)
    {
      id: 'sub-art',
      name: 'Fine Art',
      color: '#a855f7',
      tier: 3,
      totalMarks: 50,
      chapters: buildChapters('sub-art', [
        {
          id: 'ch-art-03',
          title: 'Module 3: One-Point Perspective, Vehicles & Compositions (Oct–Dec)',
          marks: 25,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Vanishing point, horizon line, architectural/street perspective, vehicles, and balanced scene compositions.',
        },
        {
          id: 'ch-art-04',
          title: 'Module 4: Poster Design, Madhubani/Warli Folk Art, Rangoli & Calligraphy (Jan–Feb)',
          marks: 25,
          termOrigin: 'Term-2',
          notes:
            '[Term-II · Final Exam] Social awareness posters, traditional Indian folk art motifs (Madhubani & Warli), festival rangoli, and lettering.',
        },
      ]),
    },
  ];
}

/**
 * Safely migrates an existing saved DAV Class VII syllabus to the Smart Final-Exam Revision Filter:
 * - Removes all 51 Term-1-only chapters excluded from the Final Exam (so zero time is wasted).
 * - Preserves user's Completed statuses, custom notes, YouTube/Drive links, DPP scores, AI podcasts,
 *   and any user-created custom subjects or custom chapters.
 * - Auto-tags the 30 official Final-Exam Term-1 Carryover chapters as 'Needs Revision' (unless already Completed).
 * - Updates official chapter marks & termOrigin metadata cleanly.
 */
export function migrateToFinalExamFilter(
  existingSubjects: Subject[],
  examDateISO: string
): {
  subjects: Subject[];
  removedCount: number;
  carryoverTaggedCount: number;
} {
  const officialSubjects = buildOfficialFinalExamSubjects();
  const officialSubjectMap = new Map<string, Subject>();
  const officialChapterMap = new Map<string, Chapter>();

  officialSubjects.forEach((s) => {
    officialSubjectMap.set(s.id, s);
    s.chapters.forEach((c) => officialChapterMap.set(c.id, c));
  });

  let removedCount = 0;
  let carryoverTaggedCount = 0;

  const migratedSubjects: Subject[] = existingSubjects.map((sub) => {
    const officialSub = officialSubjectMap.get(sub.id);

    // Filter out non-final Term-1-only default chapters
    const keptChapters: Chapter[] = [];
    const seenIds = new Set<string>();

    for (const ch of sub.chapters) {
      if (EXCLUDED_TERM1_ONLY_CHAPTER_IDS.has(ch.id)) {
        removedCount++;
        continue;
      }
      seenIds.add(ch.id);

      const officialCh = officialChapterMap.get(ch.id);
      if (officialCh) {
        const isCarryover = OFFICIAL_FINAL_CARRYOVER_IDS.has(ch.id);
        const nextStatus =
          ch.status === 'Completed'
            ? 'Completed'
            : isCarryover
              ? 'Needs Revision'
              : ch.status;

        if (isCarryover && nextStatus === 'Needs Revision') {
          carryoverTaggedCount++;
        }

        keptChapters.push({
          ...ch,
          title: ch.title || officialCh.title,
          marksWeightage: officialCh.marksWeightage,
          termOrigin: officialCh.termOrigin,
          status: nextStatus,
          notes: ch.notes?.trim() ? ch.notes : officialCh.notes,
        });
      } else {
        // Custom chapter created by user — keep intact
        keptChapters.push(ch);
      }
    }

    // Ensure official Final Exam carryover chapters (e.g. Sanskrit HY Grammar) are present for default subjects
    if (officialSub) {
      for (const officialCh of officialSub.chapters) {
        if (!seenIds.has(officialCh.id) && OFFICIAL_FINAL_CARRYOVER_IDS.has(officialCh.id)) {
          keptChapters.unshift({ ...officialCh });
          carryoverTaggedCount++;
        }
      }
    }

    return {
      ...sub,
      totalMarks: officialSub ? officialSub.totalMarks : sub.totalMarks,
      chapters: keptChapters,
    };
  });

  const rescheduled = autoScheduleChapters(migratedSubjects, examDateISO, {
    includeBacklog: true,
  });

  return {
    subjects: rescheduled,
    removedCount,
    carryoverTaggedCount,
  };
}

/**
 * One-time sync for saved DAV Class VII states so Mathematics has all 14 book chapters (Ch 01–Ch 14),
 * no Computational Thinking entries, exact textbook order, and all user progress/videos preserved.
 */
export function syncAll14MathsChapters(
  existingSubjects: Subject[],
  examDateISO: string
): Subject[] {
  const officialMath = buildOfficialFinalExamSubjects().find((s) => s.id === 'sub-math');
  if (!officialMath) return existingSubjects;

  let changed = false;
  const updated = existingSubjects.map((sub) => {
    if (sub.id !== 'sub-math') return sub;

    const existingMap = new Map<string, Chapter>();
    const customChapters: Chapter[] = [];
    const officialIdSet = new Set(officialMath.chapters.map((c) => c.id));

    for (const ch of sub.chapters) {
      if (/^ch-math-ct/i.test(ch.id) || /^CT\s+Ch\b/i.test(ch.title)) {
        changed = true;
        continue;
      }
      if (officialIdSet.has(ch.id)) {
        existingMap.set(ch.id, ch);
      } else {
        customChapters.push(ch);
      }
    }

    const orderedOfficial = officialMath.chapters.map((officialCh) => {
      const prev = existingMap.get(officialCh.id);
      if (prev) {
        return {
          ...prev,
          marksWeightage: officialCh.marksWeightage,
        };
      }
      changed = true;
      return { ...officialCh };
    });

    if (
      sub.name !== 'Mathematics' ||
      orderedOfficial.length + customChapters.length !== sub.chapters.length
    ) {
      changed = true;
    }

    return {
      ...sub,
      name: 'Mathematics',
      totalMarks: officialMath.totalMarks,
      chapters: [...orderedOfficial, ...customChapters],
    };
  });

  if (!changed) return existingSubjects;
  return autoScheduleChapters(updated, examDateISO, { includeBacklog: false });
}

export function createSampleClass7State(currentTheme: 'dark' | 'light' = 'dark'): AppState {
  const today = getTodayISO();
  // PT-4 Examination starts 18 January; Full-syllabus completion goal is 31 January (before 1 Feb)
  const pt3ExamDate = getNextUpcomingDateISO(1, 18, today);
  const examDate = getNextUpcomingDateISO(1, 31, today);

  const rawSubjects = buildOfficialFinalExamSubjects();

  // Two-Phase Auto-Scheduler:
  // - Phase 1 schedules ONLY fresh Term-2 'Pending' chapters on weekdays.
  // - Phase 2 schedules ONLY Term-1 Carryover 'Needs Revision' chapters on Weekends & Feb.
  const scheduledSubjects = autoScheduleChapters(rawSubjects, examDate, {
    includeBacklog: false,
    startDateISO: today,
  });

  return {
    version: 3,
    theme: currentTheme,
    examTitle: 'DAV Class VII — Full Syllabus Target (Before 1 Feb)',
    examDate,
    pt3ExamTitle: 'PT-4 Examination',
    pt3ExamDate,
    subjects: scheduledSubjects,
    blueprint: createDefaultBlueprint(),
    revisionQueue: [],
    mockHistory: [],
    pyqHotspotsData: ensureInitialPyqHotspots(null),
    aiStudyAnalysis: null,
    finalExamFiltered: true,
    maths14Synced: true,
  };
}

export function createInitialAppState(): AppState {
  return createSampleClass7State('dark');
}
