import {
  ClarifySlotField,
  ExtractedSlots,
  LanguageCode,
  PublicService,
} from '../types';
import {
  getServiceById,
  parseAge,
  parseAnnualIncome,
  parseCourse,
  parseDistrict,
  parseYesNo,
} from './rulesEngine';

export type IntermediateQuestionTopic =
  | 'fee'
  | 'timeline'
  | 'location'
  | 'documents'
  | 'helpline'
  | 'source'
  | null;

/**
 * Context-aware detection of explicit session termination commands in Telugu, Hindi, and English.
 * IMPORTANT: Plain "no" / "kaadu" / "nahi" is NEVER treated as termination while answering an
 * eligibility or confirmation question; it only ends the session when `awaitingFurtherQuestions` is true.
 */
export function isExplicitTerminationCommand(
  text: string,
  awaitingFurtherQuestions: boolean
): boolean {
  const lower = text.toLowerCase().trim();
  if (!lower) return false;

  const explicitPatterns: RegExp[] = [
    /\b(stop|end\s*session|quit|exit|close\s*session|bye|goodbye)\b/i,
    /\b(that'?s\s*all|nothing\s*else|no\s*more\s*questions?|i\s*don'?t\s*need\s*anything\s*else|all\s*done|done\s*thank\s*you)\b/i,
    /(ఇక\s*చాలు|ఇంతే|నాకు\s*ఇంకేమీ\s*అవసరం\s*లేదు|ఇంకేమీ\s*వద్దు|సెషన్\s*ఆపండి|సెషన్\s*ముగించు|ఆపేయండి|ధన్యవాదాలు\s*చాలు)/i,
    /\b(ika\s*chaalu|ika\s*chalu|inkemi\s*avasaram\s*ledu|inkemi\s*vaddu)\b/i,
    /(बस\s*,?\s*और\s*कुछ\s*नहीं|और\s*कोई\s*सवाल\s*नहीं|सेशन\s*बंद|सत्र\s*समाप्त|अब\s*कुछ\s*नहीं\s*चाहिए|धन्यवाद\s*बस)/i,
    /\b(bas\s*aur\s*kuch\s*nahi|aur\s*kuch\s*nahi)\b/i,
  ];

  if (explicitPatterns.some((rx) => rx.test(lower))) {
    return true;
  }

  // Only treat plain "no / kaadu / nahi" as closing confirmation when asking "Any more questions?"
  if (awaitingFurtherQuestions && parseYesNo(lower) === 'no') {
    return true;
  }

  return false;
}

/**
 * Detects if a citizen is asking an intermediate side-question (e.g., fee, processing time,
 * where to apply, documents needed) while in the middle of eligibility clarification.
 */
export function detectIntermediateQuestion(text: string): IntermediateQuestionTopic {
  const lower = text.toLowerCase();

  if (
    /\b(cost|fee|fees|charges?|how\s*much|rupees?\s*to\s*apply|free)\b/i.test(lower) ||
    /(ఫీజు|రుసుము|ఎంత\s*ఖర్చు|డబ్బులు\s*ఎంత|शुल्क|फीस|कितना\s*पैसा|खर्च)/i.test(lower)
  ) {
    // Avoid mistaking "my income is 2 lakh" for a fee question
    if (!/(income|salary|ఆదాయం|సంపాదన|आय|आमदनी)/i.test(lower)) {
      return 'fee';
    }
  }

  if (
    /\b(how\s*long|how\s*many\s*days|timeline|time\s*take|when\s*will\s*i\s*get)\b/i.test(lower) ||
    /(ఎన్ని\s*రోజులు|ఎంత\s*సమయం|ఎప్పుడు\s*వస్తుంది|कितने\s*दिन|कितना\s*समय)/i.test(lower)
  ) {
    return 'timeline';
  }

  if (
    /\b(where\s*(?:do\s*i|to)\s*apply|which\s*office|location|meeseva\s*or\s*sachivalayam)\b/i.test(lower) ||
    /(ఎక్కడ\s*దరఖాస్తు|ఎక్కడ\s*వెళ్ళాలి|ఎక్కడ\s*అప్లై|कहाँ\s*आवेदन|कहां\s*जाना)/i.test(lower)
  ) {
    return 'location';
  }

  if (
    /\b(what\s*documents|which\s*documents|papers?\s*needed|documents?\s*required)\b/i.test(lower) ||
    /(ఏ\s*పత్రాలు|ఏం\s*డాక్యుమెంట్లు|పత్రాలు\s*కావాలి|कौन\s*से\s*दस्तावेज़|क्या\s*कागज)/i.test(lower)
  ) {
    return 'documents';
  }

  if (/\b(helpline|phone\s*number|call\s*number|1902|104)\b/i.test(lower) || /(హెల్ప్‌లైన్|ఫోన్\s*నంబర్|हेल्पलाइन)/i.test(lower)) {
    return 'helpline';
  }

  if (/\b(official\s*website|source|portal|link|government\s*order)\b/i.test(lower) || /(వెబ్‌సైట్|పోర్టల్|आधिकारिक\s*वेबसाइट)/i.test(lower)) {
    return 'source';
  }

  return null;
}

/**
 * Generates a verified answer for an intermediate side-question using local service data,
 * and appends the pending follow-up question so the continuous conversation resumes smoothly.
 */
export function answerIntermediateQuestion(
  topic: Exclude<IntermediateQuestionTopic, null>,
  service: PublicService | undefined,
  pendingField: ClarifySlotField | null,
  lang: LanguageCode
): string {
  let answer = '';

  if (!service) {
    answer =
      lang === 'te'
        ? 'ముందుగా మీకు ఏ సేవ కావాలో చెబితే ఖచ్చితమైన వివరాలు చెప్తాను.'
        : lang === 'hi'
        ? 'पहले कृपया बताएं कि आपको कौन सी सेवा चाहिए, फिर मैं सही जानकारी दूँगा।'
        : 'Please tell me which service you need first so I can share accurate details.';
  } else if (topic === 'fee') {
    answer =
      lang === 'te'
        ? `${service.name.te} రుసుము: ${service.fee.te}.`
        : lang === 'hi'
        ? `${service.name.hi} का शुल्क: ${service.fee.hi}।`
        : `For ${service.name.en}, the reference fee is: ${service.fee.en}.`;
  } else if (topic === 'timeline') {
    answer =
      lang === 'te'
        ? `${service.name.te} సాధారణ సమయం: ${service.timeline.te}.`
        : lang === 'hi'
        ? `${service.name.hi} का अनुमानित समय: ${service.timeline.hi}।`
        : `For ${service.name.en}, expected processing time is: ${service.timeline.en}.`;
  } else if (topic === 'location') {
    answer =
      lang === 'te'
        ? `మీరు ${service.location.te} లో దరఖాస్తు చేసుకోవచ్చు.`
        : lang === 'hi'
        ? `आप ${service.location.hi} में आवेदन कर सकते हैं।`
        : `You can apply at: ${service.location.en}.`;
  } else if (topic === 'documents') {
    const docList = service.documents
      .slice(0, 4)
      .map((d) => d.name[lang])
      .join(', ');
    answer =
      lang === 'te'
        ? `${service.name.te} కోసం ప్రధాన పత్రాలు: ${docList}.`
        : lang === 'hi'
        ? `${service.name.hi} के लिए मुख्य दस्तावेज़: ${docList}।`
        : `Key documents for ${service.name.en}: ${docList}.`;
  } else if (topic === 'helpline') {
    answer =
      lang === 'te'
        ? 'ఆంధ్రప్రదేశ్ పౌర సేవల కోసం 1902 కు, వైద్య సహాయం కోసం 104 కు కాల్ చేయవచ్చు.'
        : lang === 'hi'
        ? 'आंध्र प्रदेश नागरिक सेवाओं के लिए 1902 और स्वास्थ्य सहायता के लिए 104 पर कॉल कर सकते हैं।'
        : 'You can call the Andhra Pradesh citizen helpline 1902 (or 104 for health services).';
  } else if (topic === 'source') {
    answer =
      lang === 'te'
        ? `అధికారిక సూచన పోర్టల్: ${service.source.link} (${service.source.department}).`
        : lang === 'hi'
        ? `आधिकारिक संदर्भ पोर्टल: ${service.source.link} (${service.source.department})।`
        : `Official portal reference: ${service.source.link} (${service.source.department}).`;
  }

  if (pendingField) {
    const resumeLead =
      lang === 'te'
        ? ' ఇప్పుడు తిరిగి మీ అర్హత పరిశీలనకు వెళ్దాం: '
        : lang === 'hi'
        ? ' अब आपकी पात्रता जांच जारी रखते हैं: '
        : ' Now returning to your eligibility check: ';
    return `${answer}${resumeLead}${getClarifyPromptText(pendingField, lang)}`;
  }

  return answer;
}

/**
 * Detects natural citizen corrections to previously provided slots at any point in the conversation.
 */
export function detectSlotCorrection(
  text: string,
  currentSlots: ExtractedSlots,
  lang: LanguageCode
): {
  corrected: boolean;
  updatedSlots: ExtractedSlots;
  summaryMessage: string;
} {
  const lower = text.toLowerCase();
  const isCorrectionCue =
    /\b(actually|sorry|change|correct|update|not\s+\w+|instead|make\s*it|wrong)\b/i.test(lower) ||
    /(కాదు|మార్చండి|తప్పు|అసలు|నిజానికి|బదులుగా|गलत|बदल|नहीं\s+मेरा|सुधार)/i.test(lower);

  const newDistrict = parseDistrict(text);
  const newIncome = parseAnnualIncome(text);
  const newCourse = parseCourse(text);
  const newAge = parseAge(text, false);

  const updated: ExtractedSlots = { ...currentSlots };
  const changes: string[] = [];

  if (newDistrict && newDistrict !== currentSlots.district && (isCorrectionCue || currentSlots.district !== null)) {
    updated.district = newDistrict;
    changes.push(
      lang === 'te'
        ? `జిల్లా: ${newDistrict}`
        : lang === 'hi'
        ? `जिला: ${newDistrict}`
        : `District updated to ${newDistrict}`
    );
  }
  if (newIncome !== null && newIncome !== currentSlots.annualIncome && (isCorrectionCue || currentSlots.annualIncome !== null)) {
    updated.annualIncome = newIncome;
    changes.push(
      lang === 'te'
        ? `వార్షిక ఆదాయం: ₹${newIncome.toLocaleString('en-IN')}`
        : lang === 'hi'
        ? `वार्षिक आय: ₹${newIncome.toLocaleString('en-IN')}`
        : `Annual income updated to ₹${newIncome.toLocaleString('en-IN')}`
    );
  }
  if (newCourse && newCourse !== currentSlots.course && (isCorrectionCue || currentSlots.course !== null)) {
    updated.course = newCourse;
    changes.push(
      lang === 'te'
        ? `కోర్సు: ${newCourse}`
        : lang === 'hi'
        ? `कोर्स: ${newCourse}`
        : `Course updated to ${newCourse}`
    );
  }
  if (newAge !== null && newAge !== currentSlots.age && (isCorrectionCue || currentSlots.age !== null)) {
    updated.age = newAge;
    changes.push(
      lang === 'te'
        ? `వయసు: ${newAge}`
        : lang === 'hi'
        ? `आयु: ${newAge}`
        : `Age updated to ${newAge}`
    );
  }

  if (changes.length === 0) {
    return { corrected: false, updatedSlots: currentSlots, summaryMessage: '' };
  }

  const prefix =
    lang === 'te'
      ? 'సరే, మీ వివరాలు సవరించాము: '
      : lang === 'hi'
      ? 'ठीक है, आपकी जानकारी अपडेट कर दी गई है: '
      : 'Got it, I updated your details: ';

  return {
    corrected: true,
    updatedSlots: updated,
    summaryMessage: `${prefix}${changes.join(', ')}.`,
  };
}

export function getClarifyPromptText(field: ClarifySlotField, lang: LanguageCode): string {
  if (field === 'age') {
    if (lang === 'te') return 'దరఖాస్తుదారు వయసు ఎంత సంవత్సరాలు?';
    if (lang === 'hi') return 'आवेदक की आयु कितने वर्ष है?';
    return "What is the applicant's age in years?";
  }
  if (field === 'course') {
    if (lang === 'te') return 'విద్యార్థి ఏ కోర్సు చదువుతున్నారు? ఉదాహరణకు బిటెక్, డిగ్రీ లేదా పాలిటెక్నిక్?';
    if (lang === 'hi') return 'छात्र कौन सा कोर्स पढ़ रहे हैं? जैसे बी.टेक, डिग्री या पॉलिटेक्निक?';
    return 'Which course is the student studying? For example, B.Tech, Degree, or Polytechnic?';
  }
  if (field === 'district') {
    if (lang === 'te') return 'మీరు ఆంధ్రప్రదేశ్‌లో ఏ జిల్లాలో నివసిస్తున్నారు?';
    if (lang === 'hi') return 'आप आंध्र प्रदेश के किस जिले में रहते हैं?';
    return 'Which Andhra Pradesh district do you live in?';
  }
  if (lang === 'te') return 'మీ కుటుంబ వార్షిక ఆదాయం సుమారు ఎంత రూపాయలు?';
  if (lang === 'hi') return 'आपके परिवार की वार्षिक आय लगभग कितनी है?';
  return 'What is your approximate annual family income?';
}

export function buildClosingSummaryText(
  serviceId: string | null,
  slots: ExtractedSlots,
  lang: LanguageCode
): string {
  const svc = getServiceById(serviceId);
  if (!svc) {
    return lang === 'te'
      ? 'మీ వాయిస్ సెషన్ ముగిసింది. ఎప్పుడైనా మళ్ళీ కొత్త సెషన్ ప్రారంభించవచ్చు.'
      : lang === 'hi'
      ? 'आपका वॉइस सेशन समाप्त हो गया है। आप कभी भी नया सेशन शुरू कर सकते हैं।'
      : 'Your voice session has ended. Start a new session anytime.';
  }

  if (lang === 'te') {
    return `${svc.name.te} (${slots.district || 'ఆంధ్రప్రదేశ్'}) కోసం మీ మార్గదర్శక సారాంశం సిద్ధంగా ఉంది. అవసరమైతే PDF డౌన్‌లోడ్ చేసుకోండి.`;
  }
  if (lang === 'hi') {
    return `${svc.name.hi} (${slots.district || 'आंध्र प्रदेश'}) के लिए आपका मार्गदर्शन सारांश तैयार है। चाहें तो PDF डाउनलोड करें।`;
  }
  return `Your guidance summary for ${svc.name.en} (${slots.district || 'Andhra Pradesh'}) is ready. You can download your PDF checklist below.`;
}
