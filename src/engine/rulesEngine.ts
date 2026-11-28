import servicesData from '../data/services.json';
import districtsData from '../data/districts.json';
import grievanceDepartmentsData from '../data/grievanceDepartments.json';
import {
  ClarifySlotField,
  ExtractedSlots,
  GrievanceDepartment,
  GrievanceDraft,
  LanguageCode,
  PublicService,
  RuleEvaluationResult,
} from '../types';

export const SERVICES: PublicService[] = servicesData as PublicService[];
export const DISTRICTS = districtsData;
export const GRIEVANCE_DEPARTMENTS: GrievanceDepartment[] =
  grievanceDepartmentsData as GrievanceDepartment[];

export const EMPTY_SLOTS: ExtractedSlots = {
  serviceId: null,
  secondaryServiceIds: [],
  purpose: null,
  beneficiary: null,
  course: null,
  district: null,
  annualIncome: null,
  age: null,
  occupation: null,
};

export function getServiceById(id: string | null | undefined): PublicService | undefined {
  if (!id) return undefined;
  return SERVICES.find((s) => s.id === id);
}

/**
 * Redacts phone numbers and 12-digit Aadhaar-like numbers before logging or displaying in Debug panel.
 */
export function redactPii(text: string): string {
  if (!text) return '';
  return text
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED-ID]')
    .replace(/\b[6-9]\d{9}\b/g, '[REDACTED-PHONE]');
}

/**
 * Detects dominant language of an utterance from Unicode script + transliterated keywords.
 */
export function detectLanguageAndDialect(text: string): {
  language: LanguageCode;
  dialectHint: string;
} {
  const cleaned = text.trim();
  const teluguChars = (cleaned.match(/[\u0C00-\u0C7F]/g) || []).length;
  const devanagariChars = (cleaned.match(/[\u0900-\u097F]/g) || []).length;
  const latinChars = (cleaned.match(/[a-zA-Z]/g) || []).length;

  const lower = cleaned.toLowerCase();

  const rayalaseemaMarkers = [
    'అబ్బా',
    'గమ్మును',
    'ఏందిరా',
    'కావాల',
    'మా ఊరు',
    'అనంతపురం',
    'కడప',
    'కర్నూలు',
    'చిత్తూరు',
    'tirupati',
    'anantapur',
    'kadapa',
    'kurnool',
  ];
  const telanganaMarkers = ['ఏంది', 'గిట్ల', 'మస్తు', 'పింఛని', 'కావాలె', 'జల్దీ', 'గదే', 'ఇయ్యాల'];
  const translitTeluguMarkers = [
    'kavali',
    'avunu',
    'kaadu',
    'kadu',
    'naaku',
    'naku',
    'aadayam',
    'kulam',
    'biyyam',
    'kooturu',
    'kuthuru',
    'pinchani',
    'patram',
    'cheppandi',
    'namaskaram',
    'chaalu',
    'chalu',
    'entha',
  ];
  const translitHindiMarkers = [
    'chahiye',
    'mera',
    'meri',
    'haan',
    'nahi',
    'beti',
    'aay',
    'jati',
    'rashan',
    'kya',
    'hai',
    'namaste',
    'paisa',
    'bas',
    'kitna',
  ];

  if (teluguChars > 2) {
    let dialectHint = 'Coastal Andhra Telugu';
    if (rayalaseemaMarkers.some((m) => lower.includes(m))) {
      dialectHint = 'Rayalaseema Telugu';
    } else if (telanganaMarkers.some((m) => lower.includes(m))) {
      dialectHint = 'Telangana Telugu';
    } else if (latinChars > 4) {
      dialectHint = 'Mixed Telugu-English (Tenglish)';
    }
    return { language: 'te', dialectHint };
  }

  if (devanagariChars > 2) {
    return {
      language: 'hi',
      dialectHint: latinChars > 4 ? 'Mixed Hindi-English (Hinglish)' : 'Hindi',
    };
  }

  const teHits = translitTeluguMarkers.filter((w) => lower.includes(w)).length;
  const hiHits = translitHindiMarkers.filter((w) => lower.includes(w)).length;

  if (teHits > hiHits && teHits > 0) {
    return { language: 'te', dialectHint: 'Transliterated Telugu (Tenglish)' };
  }
  if (hiHits > teHits && hiHits > 0) {
    return { language: 'hi', dialectHint: 'Transliterated Hindi (Hinglish)' };
  }

  return { language: 'en', dialectHint: 'Indian English' };
}

/**
 * Parses Yes / No voice confirmations across Telugu, Hindi, and English.
 */
export function parseYesNo(text: string): 'yes' | 'no' | 'none' {
  const t = text.toLowerCase().trim();
  const yesWords = [
    'yes',
    'yeah',
    'yep',
    'correct',
    'right',
    'ok',
    'okay',
    'avunu',
    'avnu',
    'అవును',
    'సరే',
    'అవునండి',
    'haan',
    'han',
    'ha',
    'हाँ',
    'जी',
    'सही',
    'ठीक',
  ];
  const noWords = [
    'no',
    'nope',
    'wrong',
    'kaadu',
    'kadu',
    'కాదు',
    'వద్దు',
    'కాదండి',
    'nahi',
    'nahin',
    'नहीं',
    'गलत',
  ];

  const words = t.split(/[\s,।.!?-]+/).filter(Boolean);
  if (words.some((w) => noWords.includes(w))) return 'no';
  if (words.some((w) => yesWords.includes(w))) return 'yes';
  return 'none';
}

function similarity(a: string, b: string): number {
  const s1 = a.toLowerCase().trim();
  const s2 = b.toLowerCase().trim();
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  if (s1.includes(s2) || s2.includes(s1)) return 0.88;

  const matrix: number[][] = Array.from({ length: s1.length + 1 }, () =>
    Array(s2.length + 1).fill(0)
  );
  for (let i = 0; i <= s1.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= s2.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= s1.length; i++) {
    for (let j = 1; j <= s2.length; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  const maxLen = Math.max(s1.length, s2.length);
  return maxLen === 0 ? 1 : (maxLen - matrix[s1.length][s2.length]) / maxLen;
}

export function matchServicesDeterministic(transcript: string): Array<{
  service: PublicService;
  score: number;
}> {
  const lower = transcript.toLowerCase();
  const words = lower.split(/[\s,।.!?-]+/).filter((w) => w.length >= 2);

  return SERVICES.map((service) => {
    let best = 0;
    for (const syn of service.synonyms) {
      const sLower = syn.toLowerCase();
      if (lower.includes(sLower)) {
        const boost = sLower.includes(' ') ? 0.98 : 0.9;
        if (boost > best) best = boost;
      } else {
        for (const w of words) {
          const sim = similarity(w, sLower);
          if (sim >= 0.78 && sim * 0.85 > best) {
            best = sim * 0.85;
          }
        }
      }
    }
    return { service, score: Number(best.toFixed(2)) };
  })
    .filter((item) => item.score >= 0.55)
    .sort((a, b) => b.score - a.score);
}

/**
 * Parses spoken annual income in INR across English, Telugu, and Hindi phrases.
 * Preserves negative numbers if explicitly entered so invalid-input validation can flag them.
 */
export function parseAnnualIncome(text: string): number | null {
  const lower = text.toLowerCase().replace(/,/g, '');

  const negMatch = lower.match(/(-\d+(?:\.\d+)?)\s*(lakh|lakhs|lac|thousand|k|rupees|rs)?/i);
  if (negMatch) {
    const val = parseFloat(negMatch[1]);
    if (negMatch[2]?.startsWith('l')) return Math.round(val * 100000);
    if (negMatch[2]?.startsWith('t') || negMatch[2] === 'k') return Math.round(val * 1000);
    return Math.round(val);
  }

  const lakhMatch = lower.match(/(\d+(?:\.\d+)?)\s*(lakh|lakhs|lac|lacs|లక్ష|లక్షలు|లక్షల|लाख)/i);
  if (lakhMatch) {
    return Math.round(parseFloat(lakhMatch[1]) * 100000);
  }

  const thouMatch = lower.match(/(\d+(?:\.\d+)?)\s*(thousand|k|వేలు|వేల|हजार)/i);
  if (thouMatch) {
    return Math.round(parseFloat(thouMatch[1]) * 1000);
  }

  if (/లక్ష\s*ఎనభై|లక్షా\s*ఎనభై|one\s*lakh\s*eighty|एक\s*लाख\s*अस्सी/i.test(lower)) return 180000;
  if (/లక్ష\s*యాభై|లక్షా\s*యాభై|one\s*and\s*half\s*lakh|डेढ़\s*लाख/i.test(lower)) return 150000;
  if (/రెండు\s*న్నర|two\s*point\s*five|two\s*and\s*half\s*lakh|ढाई\s*लाख/i.test(lower)) return 250000;
  if (/రెండు\s*లక్ష|two\s*lakh|दो\s*लाख/i.test(lower)) return 200000;
  if (/మూడు\s*లక్ష|three\s*lakh|तीन\s*लाख/i.test(lower)) return 300000;
  if (/నాలుగు\s*లక్ష|four\s*lakh|चार\s*लाख/i.test(lower)) return 400000;
  if (/ఐదు\s*లక్ష|five\s*lakh|पांच\s*लाख/i.test(lower)) return 500000;
  if (/ఒక\s*లక్ష|లక్ష\s*రూపాయ|one\s*lakh|एक\s*लाख/i.test(lower)) return 100000;
  if (/ఎనభై\s*వేలు|eighty\s*thousand|अस्सी\s*हजार/i.test(lower)) return 80000;
  if (/యాభై\s*వేలు|fifty\s*thousand|पचास\s*हजार/i.test(lower)) return 50000;

  const rawNum = lower.match(/\b(\d{5,7})\b/);
  if (rawNum) {
    return parseInt(rawNum[1], 10);
  }
  return null;
}

/**
 * Extracts applicant age in years across Telugu, Hindi, and English.
 */
export function parseAge(text: string, expectAgeContext = false): number | null {
  const lower = text.toLowerCase();

  const explicit = lower.match(
    /(?:age\s*(?:is)?|i\s*am|she\s*is|he\s*is|వయసు|ఏళ్ళు|ఏళ్లు|సంవత్సరాలు|उम्र|साल)\s*(-?\d{1,3})\b|\b(-?\d{1,3})\s*(?:years?\s*old|yrs?|years?|ఏళ్ళు|ఏళ్లు|సంవత్సరాలు|साल)/i
  );
  if (explicit) {
    const val = parseInt(explicit[1] || explicit[2], 10);
    if (!Number.isNaN(val)) return val;
  }

  // Spoken Telugu / Hindi common senior ages
  if (/అరవై\s*ఐదు|sixty\s*five|पैंसठ/i.test(lower)) return 65;
  if (/అరవై\s*రెండు|sixty\s*two|बासठ/i.test(lower)) return 62;
  if (/అరవై|sixty|साठ/i.test(lower)) return 60;
  if (/యాభై\s*ఐదు|fifty\s*five|पचपन/i.test(lower)) return 55;
  if (/డెబ్బై|seventy|सत्तर/i.test(lower)) return 70;

  if (expectAgeContext) {
    const bare = lower.match(/(?:^|\s)(-?\d{1,3})(?:\s|$)/);
    if (bare) {
      const val = parseInt(bare[1], 10);
      if (!Number.isNaN(val)) return val;
    }
  }
  return null;
}

export function parseOccupation(text: string): string | null {
  const lower = text.toLowerCase();
  if (/farmer|agriculture|రైతు|వ్యవసాయం|किसान|खेती/i.test(lower)) return 'Farmer';
  if (/student|విద్యార్థి|చదువు|छात्र/i.test(lower)) return 'Student';
  if (/daily\s*wage|labour|coolie|కూలీ|మజ్దూర్|मजदूर/i.test(lower)) return 'Daily Wage Worker';
  if (/govt|government\s*employee|ప్రభుత్వ\s*ఉద్యోగి|सरकारी\s*कर्मचारी/i.test(lower)) return 'Government Employee';
  if (/weaver|handloom|చేనేత|बुनकर/i.test(lower)) return 'Handloom Weaver';
  if (/fisherman|మత్స్యకార|मछुआरा/i.test(lower)) return 'Fisherman';
  return null;
}

export function parseDistrict(text: string): string | null {
  const lower = text.toLowerCase();
  for (const d of DISTRICTS) {
    if (d.aliases.some((alias) => lower.includes(alias.toLowerCase()))) {
      return d.en;
    }
  }
  // Check explicit non-AP cities so deterministic rules can catch out-of-state requests
  const nonApPlaces = ['hyderabad', 'bengaluru', 'bangalore', 'chennai', 'mumbai', 'delhi', 'warangal', 'telangana', 'karnataka', 'tamil nadu'];
  for (const place of nonApPlaces) {
    if (lower.includes(place)) {
      return place.charAt(0).toUpperCase() + place.slice(1);
    }
  }
  return null;
}

export function parseCourse(text: string): string | null {
  const lower = text.toLowerCase();
  const courseMap: Array<[RegExp, string]> = [
    [/b\.?\s*tech|engineering|బి\.?\s*టెక్|బిటెక్|ఇంజనీరింగ్|बी\.?\s*टेक/i, 'B.Tech / Engineering'],
    [/polytechnic|diploma|పాలిటెక్నిక్|డిప్లొమా|पॉलिटेक्निक/i, 'Polytechnic / Diploma'],
    [/degree|b\.?\s*sc|b\.?\s*com|b\.?\s*a\b|డిగ్రీ|डिग्री/i, 'Degree (B.Sc / B.Com / B.A)'],
    [/iti|ఐటిఐ|ఐటీఐ|आईटीआई/i, 'ITI'],
    [/m\.?\s*tech|mba|mca|pg|post\s*grad|పిజి|పీజీ|ఎంసీఏ|ఎంబీఏ/i, 'Post-Graduation (PG / MBA / MCA)'],
    [/inter|intermediate|11th|12th|ఇంటర్|ఇంటర్మీడియట్|इंटर/i, 'Intermediate (11th / 12th)'],
    [/mbbs|medical|pharmacy|మెడికల్|ఫార్మసీ/i, 'Medical / Pharmacy'],
    [/school|10th|ssc|పాఠశాల|స్కూల్|स्कूल/i, 'School (1st–10th)'],
  ];

  for (const [regex, label] of courseMap) {
    if (regex.test(lower)) return label;
  }
  return null;
}

export function extractSlotsDeterministic(
  transcript: string,
  existing: ExtractedSlots,
  pendingField?: ClarifySlotField | null
): {
  slots: ExtractedSlots;
  rankedServices: Array<{ service: PublicService; score: number }>;
  detectedLanguage: LanguageCode;
  dialectHint: string;
  echoTelugu: string;
} {
  const { language, dialectHint } = detectLanguageAndDialect(transcript);
  const rankedServices = matchServicesDeterministic(transcript);
  const lower = transcript.toLowerCase();

  let serviceId = existing.serviceId;
  let secondaryServiceIds = [...existing.secondaryServiceIds];

  if (rankedServices.length > 0) {
    const hasIncome = rankedServices.find((r) => r.service.id === 'income_certificate');
    const hasJvd = rankedServices.find((r) => r.service.id === 'vidya_deevena');

    if (hasIncome && hasJvd) {
      serviceId = 'income_certificate';
      secondaryServiceIds = ['vidya_deevena'];
    } else if (!serviceId || rankedServices[0].score >= 0.88) {
      serviceId = rankedServices[0].service.id;
      secondaryServiceIds = rankedServices.slice(1, 3).map((r) => r.service.id);
    }
  }

  let beneficiary = existing.beneficiary;
  if (/daughter|కూతురు|కూతురి|అమ్మాయి|పాప|beti|बेटी/i.test(lower)) {
    beneficiary = 'Daughter (కూతురు)';
  } else if (/son|కొడుకు|అబ్బాయి|beta|बेटा/i.test(lower)) {
    beneficiary = 'Son (కొడుకు)';
  } else if (/mother|అమ్మ|తల్లి|maa|माँ/i.test(lower)) {
    beneficiary = 'Mother (తల్లి)';
  } else if (/father|నాన్న|తండ్రి|pita|पिता/i.test(lower)) {
    beneficiary = 'Father (తండ్రి)';
  } else if (/grandmother|grandfather|అవ్వ|తాత|నానమ్మ/i.test(lower)) {
    beneficiary = 'Elderly Parent (వృద్ధులు)';
  } else if (!beneficiary && serviceId) {
    beneficiary = 'Self / Family';
  }

  let purpose = existing.purpose;
  if (/scholarship|స్కాలర్|ఫీజు|vidya|छात्रवृत्ति|fee/i.test(lower)) {
    purpose = 'Scholarship (స్కాలర్‌షిప్)';
    if (serviceId === 'income_certificate' && !secondaryServiceIds.includes('vidya_deevena')) {
      secondaryServiceIds.push('vidya_deevena');
    }
  } else if (/widow|వితంతు|विधवा/i.test(lower)) {
    purpose = 'Widow Pension (వితంతు పెన్షన్)';
  } else if (/disab|sadarem|దివ్యాంగ|विकलांग/i.test(lower)) {
    purpose = 'Disability Pension (దివ్యాంగ పెన్షన్)';
  } else if (/old\s*age|vruddha|musali|వృద్ధాప్య|ముసలి|वृद्धावस्था/i.test(lower)) {
    purpose = 'Old Age Pension (వృద్ధాప్య పెన్షన్)';
  } else if (/hospital|treatment|surgery|ఆసుపత్రి|వైద్యం|अस्पताल/i.test(lower)) {
    purpose = 'Medical Treatment (వైద్య చికిత్స)';
  } else if (/college|admission|కాలేజీ|అడ్మిషన్/i.test(lower)) {
    purpose = 'College Admission (కాలేజీ అడ్మిషన్)';
  } else if (/pension|పెన్షన్|పింఛన్|पेंशन/i.test(lower)) {
    purpose = purpose || 'Monthly Pension (నెలవారీ పెన్షన్)';
  } else if (/ration|rice|బియ్యం|రేషన్|राशन/i.test(lower)) {
    purpose = 'Subsidized Ration & Welfare';
  }

  const course = parseCourse(transcript) || existing.course;
  const district = parseDistrict(transcript) || existing.district;
  const annualIncome = parseAnnualIncome(transcript) ?? existing.annualIncome;
  const age = parseAge(transcript, pendingField === 'age') ?? existing.age;
  const occupation = parseOccupation(transcript) || existing.occupation;

  const primaryService = getServiceById(serviceId);
  const serviceNameTe = primaryService ? primaryService.name.te : 'ప్రభుత్వ సేవ';
  const beneficiaryTe =
    beneficiary?.includes('Daughter')
      ? 'మీ కూతురి'
      : beneficiary?.includes('Son')
      ? 'మీ కొడుకు'
      : beneficiary?.includes('Mother')
      ? 'మీ తల్లి'
      : 'మీ';
  const purposeTe = purpose?.includes('Scholarship') ? 'స్కాలర్‌షిప్ కోసం ' : '';

  const echoTelugu = `మీరు ${beneficiaryTe} ${purposeTe}${serviceNameTe} గురించి అడిగారు. ఇది సరైనదేనా? అవును లేదా కాదు చెప్పండి.`;

  return {
    slots: {
      serviceId,
      secondaryServiceIds,
      purpose,
      beneficiary,
      course,
      district,
      annualIncome,
      age,
      occupation,
    },
    rankedServices,
    detectedLanguage: language,
    dialectHint,
    echoTelugu,
  };
}

/**
 * 100% DETERMINISTIC JSON-RULE ELIGIBILITY ENGINE
 * Evaluates AP district, age (including minAge for pensions), course, annual income,
 * and occupation exclusions. Distinguishes 4 clear verdicts:
 * likely_eligible | not_eligible | need_more_info | unable_to_verify
 */
export function evaluateEligibilityDeterministic(
  serviceId: string,
  slots: ExtractedSlots
): RuleEvaluationResult {
  const service = getServiceById(serviceId);
  if (!service) {
    return {
      serviceId,
      status: 'unable_to_verify',
      triggeredRuleId: 'UNKNOWN-SERVICE-RULE',
      matchedConditions: [],
      failedConditions: [],
      missingSlots: [],
      invalidInputs: [`Service "${serviceId}" is not in the local reference dataset.`],
      explanation: {
        te: 'ఈ సేవ నిబంధనలు మా స్థానిక డేటాబేస్‌లో లేవు. దయచేసి గ్రామ/వార్డు సచివాలయం లేదా 1902 లో నిర్ధారించుకోండి.',
        hi: 'इस सेवा के नियम हमारे स्थानीय डेटाबेस में नहीं हैं। कृपया सचिवालयम या 1902 पर जांच करें।',
        en: 'This service is not in our verified rule set. Please confirm eligibility at your nearest Sachivalayam or call 1902.',
      },
      documents: [],
    };
  }

  const rule = service.rules;
  const matchedConditions: string[] = [];
  const failedConditions: string[] = [];
  const missingSlots: ClarifySlotField[] = [];
  const invalidInputs: string[] = [];

  // 0. Validate impossible / contradictory inputs
  if (slots.annualIncome !== null && (slots.annualIncome < 0 || !Number.isFinite(slots.annualIncome))) {
    invalidInputs.push('Annual family income cannot be negative or invalid.');
  }
  if (slots.age !== null && (slots.age < 0 || slots.age > 120 || !Number.isFinite(slots.age))) {
    invalidInputs.push(`Age "${slots.age}" is outside valid range (0–120 years).`);
  }

  // 1. AP District check
  if (rule.requiresApDistrict) {
    if (!slots.district) {
      missingSlots.push('district');
    } else {
      const validAp = DISTRICTS.some(
        (d) => d.en.toLowerCase() === slots.district?.toLowerCase()
      );
      if (validAp) {
        matchedConditions.push(`Andhra Pradesh District: ${slots.district}`);
      } else {
        failedConditions.push(
          `District "${slots.district}" is outside Andhra Pradesh (AP state residency is required).`
        );
      }
    }
  }

  // 2. Age check (CRITICAL for Pension minAge: 60 unless Widow/Disability category)
  const isAgeExemptPension =
    service.id === 'pension' &&
    Boolean(slots.purpose && /widow|disability|వితంతు|దివ్యాంగ/i.test(slots.purpose));

  if (typeof rule.minAge === 'number' && !isAgeExemptPension) {
    if (slots.age === null || slots.age === undefined) {
      missingSlots.push('age');
    } else if (slots.age >= 0 && slots.age <= 120) {
      if (slots.age >= rule.minAge) {
        matchedConditions.push(`Applicant age ${slots.age} yrs ≥ minimum ${rule.minAge} yrs`);
      } else {
        failedConditions.push(
          `Applicant age ${slots.age} yrs is below the standard ${rule.minAge}-year Old Age Pension threshold (ST category is 50+; widow/disability categories have separate rules).`
        );
      }
    }
  }

  // 3. Course check (required for Vidya Deevena)
  if (rule.requiresCourse) {
    if (!slots.course) {
      missingSlots.push('course');
    } else {
      const courseLower = slots.course.toLowerCase();
      const isEligibleCourse = (rule.eligibleCourses || []).some((c) =>
        courseLower.includes(c)
      );
      if (isEligibleCourse) {
        matchedConditions.push(`Eligible Post-Matric Course: ${slots.course}`);
      } else {
        failedConditions.push(
          `Course "${slots.course}" is not in the post-matric Vidya Deevena list (ITI/Polytechnic/Degree/B.Tech/PG).`
        );
      }
    }
  }

  // 4. Occupation exclusion (Government employees for welfare schemes like Vidya Deevena / Pension / Ration)
  if (
    slots.occupation === 'Government Employee' &&
    ['vidya_deevena', 'ration_card', 'pension'].includes(service.id)
  ) {
    failedConditions.push(
      'Government employees are generally excluded under standard welfare scheme rules.'
    );
  }

  // 5. Annual Family Income ceiling check
  if (typeof rule.maxAnnualIncome === 'number') {
    if (slots.annualIncome === null || slots.annualIncome === undefined) {
      missingSlots.push('annualIncome');
    } else if (slots.annualIncome >= 0) {
      if (slots.annualIncome <= rule.maxAnnualIncome) {
        matchedConditions.push(
          `Annual Income ₹${slots.annualIncome.toLocaleString('en-IN')} ≤ limit ₹${rule.maxAnnualIncome.toLocaleString('en-IN')}`
        );
      } else {
        if (
          service.id === 'income_certificate' &&
          !slots.purpose?.toLowerCase().includes('scholarship')
        ) {
          matchedConditions.push(
            `General Income Certificate can be issued for declared income ₹${slots.annualIncome.toLocaleString('en-IN')} (above ₹2.5L BPL/scholarship threshold)`
          );
        } else {
          failedConditions.push(
            `Annual Income ₹${slots.annualIncome.toLocaleString('en-IN')} exceeds the reference ₹${rule.maxAnnualIncome.toLocaleString('en-IN')} threshold.`
          );
        }
      }
    }
  }

  // 6. Strict verdict precedence
  let status: RuleEvaluationResult['status'] = 'likely_eligible';
  let triggeredRuleId = rule.ruleId;

  if (invalidInputs.length > 0) {
    status = 'unable_to_verify';
    triggeredRuleId = `${rule.ruleId}-INVALID-INPUT`;
  } else if (failedConditions.length > 0) {
    status = 'not_eligible';
    triggeredRuleId = `${rule.ruleId}-FAIL`;
  } else if (missingSlots.length > 0) {
    status = 'need_more_info';
    triggeredRuleId = `${rule.ruleId}-NEED-INFO`;
  } else {
    status = 'likely_eligible';
    triggeredRuleId = `${rule.ruleId}-PASS`;
  }

  const incomeStr =
    slots.annualIncome !== null && slots.annualIncome >= 0
      ? `₹${slots.annualIncome.toLocaleString('en-IN')}`
      : '—';
  const limitStr = rule.maxAnnualIncome
    ? `₹${rule.maxAnnualIncome.toLocaleString('en-IN')}`
    : '';

  const missingLabelsEn: Record<ClarifySlotField, string> = {
    district: 'Andhra Pradesh district',
    annualIncome: 'annual family income',
    course: 'course name',
    age: 'applicant age',
  };
  const missingLabelsTe: Record<ClarifySlotField, string> = {
    district: 'జిల్లా',
    annualIncome: 'వార్షిక కుటుంబ ఆదాయం',
    course: 'కోర్సు',
    age: 'వయసు',
  };
  const missingLabelsHi: Record<ClarifySlotField, string> = {
    district: 'जिला',
    annualIncome: 'वार्षिक पारिवारिक आय',
    course: 'कोर्स',
    age: 'आयु',
  };

  const explanation =
    status === 'unable_to_verify'
      ? {
          te: `ఇచ్చిన వివరాలలో స్పష్టత లేదు (${invalidInputs.join(' ')}). దయచేసి సరైన వివరాలు చెప్పండి లేదా సచివాలయంలో నిర్ధారించుకోండి.`,
          hi: `दी गई जानकारी में विसंगति है (${invalidInputs.join(' ')})। कृपया सही विवरण बताएं या सचिवालयम में पुष्टि करें।`,
          en: `Unable to verify with the provided details (${invalidInputs.join(' ')}). Please correct the information or confirm at your nearest Sachivalayam.`,
        }
      : status === 'likely_eligible'
      ? {
          te: `${slots.district || 'ఆంధ్రప్రదేశ్'} నివాసిగా${slots.age ? `, వయసు ${slots.age} ఏళ్లు` : ''} మరియు వార్షిక ఆదాయం ${incomeStr} ఉన్నందున, అందుబాటులో ఉన్న నిబంధనల ప్రకారం ${service.name.te} కు మీరు అర్హులు అయ్యే అవకాశం ఉంది.${slots.course ? ` (${slots.course} కోర్సు సరిపోయింది.)` : ''}`,
          hi: `${slots.district || 'आंध्र प्रदेश'} निवासी${slots.age ? `, आयु ${slots.age} वर्ष` : ''} और वार्षिक आय ${incomeStr} के आधार पर आप उपलब्ध नियमों के अनुसार ${service.name.hi} के लिए संभवतः पात्र हैं।`,
          en: `Based on AP district (${slots.district || 'Andhra Pradesh'})${slots.age ? `, age ${slots.age}` : ''}, and annual income (${incomeStr}${limitStr ? ` within ${limitStr}` : ''}), you appear likely eligible for ${service.name.en}.`,
        }
      : status === 'need_more_info'
      ? {
          te: `ఖచ్చితమైన అర్హత తనిఖీ కోసం ఇంకా ఈ వివరాలు కావాలి: ${missingSlots.map((m) => missingLabelsTe[m]).join(', ')}.`,
          hi: `सटीक पात्रता जांच के लिए यह जानकारी आवश्यक है: ${missingSlots.map((m) => missingLabelsHi[m]).join(', ')}।`,
          en: `More information is required before checking eligibility (${rule.ruleId}): ${missingSlots.map((m) => missingLabelsEn[m]).join(', ')}.`,
        }
      : {
          te: `అందుబాటులో ఉన్న నిబంధన ${rule.ruleId} ప్రకారం అర్హత లేదు: ${failedConditions.join(' ')}`,
          hi: `उपलब्ध नियम ${rule.ruleId} के अनुसार पात्रता नहीं बनती: ${failedConditions.join(' ')}`,
          en: `According to available reference rule ${rule.ruleId}: ${failedConditions.join(' ')}`,
        };

  return {
    serviceId: service.id,
    status,
    triggeredRuleId,
    matchedConditions,
    failedConditions,
    missingSlots,
    invalidInputs,
    explanation,
    documents: service.documents,
  };
}

/**
 * Determines ONLY the relevant missing clarification questions for the selected service.
 */
export function getPendingClarificationQuestions(
  serviceId: string | null,
  slots: ExtractedSlots
): ClarifySlotField[] {
  const needed: ClarifySlotField[] = [];
  const service = getServiceById(serviceId);

  const isScholarshipFlow =
    serviceId === 'vidya_deevena' ||
    slots.purpose?.toLowerCase().includes('scholarship') ||
    slots.secondaryServiceIds.includes('vidya_deevena');

  const isAgeExemptPension =
    serviceId === 'pension' &&
    Boolean(slots.purpose && /widow|disability|వితంతు|దివ్యాంగ/i.test(slots.purpose));

  if (service?.rules.minAge && !isAgeExemptPension && slots.age === null) {
    needed.push('age');
  }
  if (isScholarshipFlow && !slots.course) {
    needed.push('course');
  }
  if (!slots.district) {
    needed.push('district');
  }
  if (
    (!service || typeof service.rules.maxAnnualIncome === 'number') &&
    slots.annualIncome === null
  ) {
    needed.push('annualIncome');
  }

  return needed.slice(0, 3);
}

export function formatDigitByDigitReadback(value: string, lang: LanguageCode): string {
  const digits = value.replace(/\D/g, '');
  if (!digits) return value;
  const spaced = digits.split('').join(' - ');
  if (lang === 'te') {
    return `నేను రాసుకున్న అంకెలు: ${spaced}. ఇది సరైనదేనా? అవును లేదా కాదు చెప్పండి.`;
  }
  if (lang === 'hi') {
    return `मैंने जो अंक दर्ज किए हैं वे हैं: ${spaced}। क्या यह सही है? हाँ या नहीं बोलें।`;
  }
  return `I recorded the digits: ${spaced}. Is this correct? Say Yes or No.`;
}

export function draftGrievanceDeterministic(
  complaint: string,
  lang: LanguageCode,
  districtInput?: string,
  applicantName?: string
): GrievanceDraft {
  const lower = complaint.toLowerCase();
  const detectedDistrict = districtInput || parseDistrict(complaint) || 'Andhra Pradesh';

  let matchedDept = GRIEVANCE_DEPARTMENTS[0];
  let bestHits = 0;

  for (const dept of GRIEVANCE_DEPARTMENTS) {
    const hits = dept.keywords.filter((k) => lower.includes(k.toLowerCase())).length;
    if (hits > bestHits) {
      bestHits = hits;
      matchedDept = dept;
    }
  }

  const name =
    applicantName?.trim() ||
    (lang === 'te' ? 'ఆంధ్రప్రదేశ్ పౌరుడు' : lang === 'hi' ? 'नागरिक' : 'AP Citizen');

  if (lang === 'te') {
    return {
      departmentId: matchedDept.id,
      departmentName: matchedDept.name,
      officerTitle: matchedDept.officerTitle,
      helpline: matchedDept.helpline,
      portal: matchedDept.portal,
      slaDays: matchedDept.slaDays,
      district: detectedDistrict,
      applicantName: name,
      language: 'te',
      rawComplaint: complaint,
      source: 'local-deterministic',
      subject: `${matchedDept.name.te} — ప్రజా ఫిర్యాదు వినతిపత్రం (${detectedDistrict})`,
      body: `${matchedDept.officerTitle.te},\nజిల్లా: ${detectedDistrict}\n\nఅయ్యా/అమ్మా,\nనేను ${name}, ${detectedDistrict} జిల్లా నివాసిని. నా సమస్యను మీ దృష్టికి తీసుకువస్తున్నాను:\n"${complaint}"\n\nదయచేసి పై సమస్యను పరిశీలించి త్వరగా పరిష్కారం చూపగలరని కోరుతున్నాను.\n\nఇట్లు,\n${name}`,
    };
  }

  if (lang === 'hi') {
    return {
      departmentId: matchedDept.id,
      departmentName: matchedDept.name,
      officerTitle: matchedDept.officerTitle,
      helpline: matchedDept.helpline,
      portal: matchedDept.portal,
      slaDays: matchedDept.slaDays,
      district: detectedDistrict,
      applicantName: name,
      language: 'hi',
      rawComplaint: complaint,
      source: 'local-deterministic',
      subject: `${matchedDept.name.hi} — जन शिकायत आवेदन (${detectedDistrict})`,
      body: `${matchedDept.officerTitle.hi},\nजिला: ${detectedDistrict}\n\nमहोदय/महोदया,\nमैं ${name}, जिला ${detectedDistrict} का निवासी हूँ। मेरी समस्या इस प्रकार है:\n"${complaint}"\n\nकृपया इस विषय पर शीघ्र जांच कर समाधान प्रदान करें।\n\nभवदीय,\n${name}`,
    };
  }

  return {
    departmentId: matchedDept.id,
    departmentName: matchedDept.name,
    officerTitle: matchedDept.officerTitle,
    helpline: matchedDept.helpline,
    portal: matchedDept.portal,
    slaDays: matchedDept.slaDays,
    district: detectedDistrict,
    applicantName: name,
    language: 'en',
    rawComplaint: complaint,
    source: 'local-deterministic',
    subject: `Public Grievance Request — ${matchedDept.name.en} (${detectedDistrict})`,
    body: `${matchedDept.officerTitle.en},\nDistrict: ${detectedDistrict}, Andhra Pradesh\n\nRespected Sir/Madam,\nI, ${name}, a resident of ${detectedDistrict}, respectfully submit the following grievance for your kind attention:\n"${complaint}"\n\nI kindly request your office to inspect this issue and resolve it at the earliest.\n\nSincerely,\n${name}`,
  };
}
