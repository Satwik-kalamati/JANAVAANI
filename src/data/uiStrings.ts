import { LanguageCode, VoiceSessionState } from '../types';

export interface UiCopy {
  brandTitle: string;
  tagline: string;
  civicNotice: string;
  greetingSpoken: string;
  greetingHeading: string;
  greetingSub: string;
  startSession: string;
  endSession: string;
  pauseSession: string;
  resumeSession: string;
  interruptAndSpeak: string;
  startNewSession: string;
  tapToSpeak: string;
  listeningNow: string;
  stopListening: string;
  speakAgain: string;
  readAloud: string;
  stopAudio: string;
  yesLabel: string;
  noLabel: string;
  yesVoiceHint: string;
  noVoiceHint: string;
  silenceMessage: string;
  inactivityPausedMsg: string;
  micPermissionDenied: string;
  lowConfidenceTitle: string;
  lowConfidenceSub: string;
  unknownServiceTitle: string;
  unknownServiceBody: string;
  threeFailuresBanner: string;
  enableVoiceAgain: string;
  offlineBanner: string;
  noSpeechWarning: string;
  localModeBanner: string;
  externalAiPrivacyNote: string;
  guidanceDisclaimer: string;
  readinessDisclaimer: string;
  deleteDataBtn: string;
  deletedToast: string;
  debugBtn: string;
  highContrastBtn: string;
  demoBtn: string;
  demoRunning: string;
  editTranscript: string;
  saveTranscript: string;
  typeFallbackPlaceholder: string;
  sendTextBtn: string;
  sessionStates: Record<VoiceSessionState, string>;
  sessionSummaryTitle: string;
  closingSpoken: string;
  anyMoreQuestionsPrompt: string;
  tabs: {
    services: string;
    forms: string;
    grievance: string;
  };
  steps: {
    understand: string;
    clarify: string;
    discover: string;
    verify: string;
    assist: string;
    readiness: string;
    prepare: string;
  };
  eligibility: {
    likely_eligible: string;
    need_more_info: string;
    not_eligible: string;
    unable_to_verify: string;
  };
  checklist: {
    have: string;
    missing: string;
    downloadPdf: string;
    shareChecklist: string;
    voiceCorrectionHint: string;
  };
}

export const UI_STRINGS: Record<LanguageCode, UiCopy> = {
  te: {
    brandTitle: 'జనవాణి',
    tagline: 'మీ గొంతే మీ ఫారం. మీ భాషే మీ హక్కు.',
    civicNotice: 'స్వతంత్ర పౌర సహాయక ప్రోటోటైప్ — ఇది ఆంధ్రప్రదేశ్ ప్రభుత్వ అధికారిక పోర్టల్ కాదు.',
    greetingSpoken: 'నమస్కారం! నేను జనవాణి. మీకు ఏ ప్రభుత్వ సేవ కావాలి? మీరు ఒక్కసారి మైక్ ఆన్ చేస్తే చాలు, పూర్తిగా మాట్లాడుకోవచ్చు.',
    greetingHeading: 'నమస్కారం! మీకు ఏ సేవ కావాలి?',
    greetingSub: 'ఒక్కసారి మైక్ నొక్కండి — పూర్తి సంభాషణ అంతా వాయిస్ సెషన్ కొనసాగుతుంది.',
    startSession: 'వాయిస్ సెషన్ ప్రారంభించండి',
    endSession: 'సెషన్ ముగించండి',
    pauseSession: 'తాత్కాలిక విరామం',
    resumeSession: 'మళ్ళీ కొనసాగించండి',
    interruptAndSpeak: 'ఆపి మాట్లాడండి',
    startNewSession: 'కొత్త సెషన్ ప్రారంభించండి',
    tapToSpeak: 'మాట్లాడటానికి నొక్కండి',
    listeningNow: 'వింటున్నాను... స్పష్టంగా మాట్లాడండి',
    stopListening: 'ఆపండి',
    speakAgain: 'మళ్ళీ మాట్లాడండి',
    readAloud: 'బిగ్గరగా చదవండి',
    stopAudio: 'వినడం ఆపండి',
    yesLabel: 'అవును (Yes)',
    noLabel: 'కాదు (No)',
    yesVoiceHint: '"అవును" అనండి లేదా నొక్కండి',
    noVoiceHint: '"కాదు" అనండి లేదా నొక్కండి',
    silenceMessage: 'నాకు సరిగా వినిపించలేదు. నేను ఇంకా ఇక్కడే ఉన్నాను — ఫోన్ దగ్గరగా పెట్టి మాట్లాడండి లేదా కింది సేవను ఎంచుకోండి.',
    inactivityPausedMsg: 'కొంతసేపు శబ్దం లేకపోవడంతో మైక్ తాత్కాలికంగా ఆపాము. కొనసాగించడానికి "మళ్ళీ కొనసాగించండి" నొక్కండి.',
    micPermissionDenied: 'మైక్రోఫోన్ అనుమతి నిరాకరించబడింది. బ్రౌజర్ సెట్టింగ్స్‌లో అనుమతి ఇవ్వండి లేదా కింది టెక్స్ట్ & బటన్లను వాడండి.',
    lowConfidenceTitle: 'మీరు ఏ సేవ గురించి అడిగారు?',
    lowConfidenceSub: 'స్పష్టత కోసం సరైనదాన్ని ఎంచుకోండి (ఊహించి చెప్పడం లేదు):',
    unknownServiceTitle: 'ఈ సేవ సమాచారం నా వద్ద లేదు',
    unknownServiceBody: 'తప్పుడు సమాచారం ఇవ్వడం నాకు ఇష్టం లేదు. దయచేసి దగ్గరలోని మీసేవ కేంద్రం, గ్రామ/వార్డు సచివాలయం లేదా ఆంధ్రప్రదేశ్ హెల్ప్‌లైన్ 1902 కు కాల్ చేయండి.',
    threeFailuresBanner: 'శబ్దం ఎక్కువగా ఉంది — సులభమైన బటన్ మార్గదర్శిని ప్రారంభించాము.',
    enableVoiceAgain: 'మైక్ మళ్ళీ ఆన్ చేయండి',
    offlineBanner: 'ఇంటర్నెట్ లేదు — స్థానికంగా సేవ్ చేసిన చెక్‌లిస్ట్‌లు చూపిస్తున్నాము (బ్రౌజర్ వాయిస్ గుర్తింపు ఆఫ్‌లైన్‌లో పని చేయకపోవచ్చు).',
    noSpeechWarning: 'ఈ బ్రౌజర్‌లో వాయిస్ గుర్తింపు సపోర్ట్ లేదు. కింది పెద్ద బటన్లు లేదా టెక్స్ట్ బాక్స్ వాడండి.',
    localModeBanner: 'AI API key not configured. JANAVAANI is running in local assistance mode.',
    externalAiPrivacyNote: 'ఐచ్ఛిక AI సహాయం యాక్టివ్‌లో ఉంది — మీ వాయిస్ టెక్స్ట్ మాత్రమే అర్థం చేసుకోవడానికి పంపబడుతుంది. ఫోటోలు ఎప్పుడూ పంపబడవు.',
    guidanceDisclaimer: 'ఇది మార్గదర్శక సమాచారం మాత్రమే. తుది నిర్ణయం సంబంధిత అధికారిదే.',
    readinessDisclaimer: 'ఇది ప్రాథమిక స్పష్టత తనిఖీ మాత్రమే — పత్రం అసలైనదో కాదో ధృవీకరించదు.',
    deleteDataBtn: 'నా డేటా తొలగించు',
    deletedToast: 'ఈ సెషన్‌లోని మీ వివరాలు అన్నీ తొలగించబడ్డాయి.',
    debugBtn: 'డీబగ్',
    highContrastBtn: 'హై కాంట్రాస్ట్',
    demoBtn: 'తెలుగు డెమో: కూతురి స్కాలర్‌షిప్',
    demoRunning: 'డెమో నడుస్తోంది...',
    editTranscript: 'సవరించు',
    saveTranscript: 'నిర్ధారించు',
    typeFallbackPlaceholder: 'మాట్లాడలేకపోతే ఇక్కడ టైప్ చేయండి...',
    sendTextBtn: 'పంపు',
    sessionStates: {
      idle: 'సిద్ధంగా ఉంది',
      listening: 'వింటున్నాను',
      processing: 'విశ్లేషిస్తున్నాను',
      speaking: 'మాట్లాడుతున్నాను',
      waiting_clarification: 'మీ సమాధానం కోసం వేచి ఉన్నాను',
      paused: 'తాత్కాలిక విరామం',
      completed: 'సెషన్ ముగిసింది',
      error: 'మైక్ లోపం'
    },
    sessionSummaryTitle: 'సెషన్ సారాంశం పూర్తయింది',
    closingSpoken: 'ధన్యవాదాలు! జనవాణిని ఉపయోగించినందుకు సంతోషం. మీకు మళ్ళీ సహాయం కావాలంటే ఎప్పుడైనా కొత్త సెషన్ ప్రారంభించండి. నమస్కారం!',
    anyMoreQuestionsPrompt: 'మీకు ఇంకా ఏమైనా సందేహాలు లేదా ప్రశ్నలు ఉన్నాయా? లేకపోతే "ఇక చాలు" అనండి.',
    tabs: {
      services: 'సేవలు',
      forms: 'ఫారం సహాయం',
      grievance: 'ఫిర్యాదు'
    },
    steps: {
      understand: 'నిర్ధారణ',
      clarify: 'వివరాలు',
      discover: 'సేవలు',
      verify: 'అర్హత',
      assist: 'దరఖాస్తు',
      readiness: 'పత్రాల తనిఖీ',
      prepare: 'చెక్‌లిస్ట్'
    },
    eligibility: {
      likely_eligible: 'అర్హత ఉండే అవకాశం ఉంది',
      need_more_info: 'మరింత సమాచారం కావాలి',
      not_eligible: 'అందుబాటులో ఉన్న నిబంధనల ప్రకారం అర్హత లేదు',
      unable_to_verify: 'ధృవీకరించలేకపోయాము — అధికారిక కేంద్రంలో నిర్ధారించండి'
    },
    checklist: {
      have: 'నా వద్ద ఉంది',
      missing: 'ఇంకా లేదు',
      downloadPdf: 'PDF డౌన్‌లోడ్',
      shareChecklist: 'షేర్ చేయండి',
      voiceCorrectionHint: 'వాయిస్‌తో మార్చండి: "నా వద్ద ఆధార్ ఉంది" లేదా "రైస్ కార్డు లేదు"'
    }
  },
  hi: {
    brandTitle: 'जनवाणी',
    tagline: 'आपकी आवाज़ ही आपका फॉर्म है। आपकी भाषा ही आपका अधिकार है।',
    civicNotice: 'स्वतंत्र नागरिक सहायता प्रोटोटाइप — यह आंध्र प्रदेश सरकार का आधिकारिक पोर्टल नहीं है।',
    greetingSpoken: 'नमस्कार! मैं जनवाणी हूँ। आपको कौन सी सरकारी सेवा चाहिए? एक बार माइक चालू करने पर पूरी बातचीत जारी रहेगी।',
    greetingHeading: 'नमस्कार! आपको कौन सी सेवा चाहिए?',
    greetingSub: 'एक बार माइक दबाएं — पूरी बातचीत के दौरान वॉइस सेशन सक्रिय रहेगा।',
    startSession: 'वॉइस सेशन शुरू करें',
    endSession: 'सेशन समाप्त करें',
    pauseSession: 'रोकें (Pause)',
    resumeSession: 'फिर शुरू करें',
    interruptAndSpeak: 'रोककर बोलें',
    startNewSession: 'नया सेशन शुरू करें',
    tapToSpeak: 'बोलने के लिए दबाएं',
    listeningNow: 'सुन रहा हूँ... साफ बोलिए',
    stopListening: 'रोकें',
    speakAgain: 'फिर से बोलें',
    readAloud: 'सुनें',
    stopAudio: 'आवाज़ रोकें',
    yesLabel: 'हाँ (Yes)',
    noLabel: 'नहीं (No)',
    yesVoiceHint: '"हाँ" बोलें या दबाएं',
    noVoiceHint: '"नहीं" बोलें या दबाएं',
    silenceMessage: 'मुझे ठीक से सुनाई नहीं दिया। मैं यहीं हूँ — कृपया फोन के पास बोलें या नीचे दी गई सेवा चुनें।',
    inactivityPausedMsg: 'कुछ समय तक कोई आवाज़ न आने पर माइक रोका गया है। आगे बढ़ने के लिए "फिर शुरू करें" दबाएं।',
    micPermissionDenied: 'माइक्रोफोन अनुमति नहीं मिली। कृपया ब्राउज़र सेटिंग में अनुमति दें या नीचे टाइपिंग और बटन का उपयोग करें।',
    lowConfidenceTitle: 'आपने किस सेवा के बारे में पूछा?',
    lowConfidenceSub: 'पुष्टि के लिए सही विकल्प चुनें (हम अनुमान नहीं लगाते):',
    unknownServiceTitle: 'इस सेवा की सत्यापित जानकारी उपलब्ध नहीं है',
    unknownServiceBody: 'मैं गलत जानकारी नहीं दूँगा। कृपया नजदीकी मीसेवा केंद्र, ग्राम/वार्ड सचिवालयम या आंध्र प्रदेश हेल्पलाइन 1902 पर संपर्क करें।',
    threeFailuresBanner: 'शोर अधिक है — अब आसान बटन मार्गदर्शन चालू है।',
    enableVoiceAgain: 'माइक फिर से चालू करें',
    offlineBanner: 'इंटरनेट बंद है — स्थानीय चेकलिस्ट दिखा रहे हैं (ब्राउज़र वॉइस पहचान ऑफलाइन काम नहीं कर सकती)।',
    noSpeechWarning: 'इस ब्राउज़र में वॉइस पहचान उपलब्ध नहीं है। कृपया नीचे बड़े बटन या टाइपिंग का उपयोग करें।',
    localModeBanner: 'AI API key not configured. JANAVAANI is running in local assistance mode.',
    externalAiPrivacyNote: 'वैकल्पिक AI सहायता सक्रिय है — केवल आपका बोला गया पाठ भेजा जाता है। दस्तावेज़ फोटो केवल आपके डिवाइस पर जांचे जाते हैं।',
    guidanceDisclaimer: 'यह केवल मार्गदर्शन है। अंतिम निर्णय संबंधित अधिकारी का होगा।',
    readinessDisclaimer: 'यह केवल प्रारंभिक गुणवत्ता जांच है — दस्तावेज़ की प्रामाणिकता प्रमाणित नहीं करती।',
    deleteDataBtn: 'मेरा डेटा मिटाएं',
    deletedToast: 'इस सत्र का आपका सारा डेटा हटा दिया गया है।',
    debugBtn: 'डीबग',
    highContrastBtn: 'हाई कॉन्ट्रास्ट',
    demoBtn: 'तेलुगु डेमो: बेटी की छात्रवृत्ति',
    demoRunning: 'डेमो चल रहा है...',
    editTranscript: 'सुधारें',
    saveTranscript: 'पुष्टि करें',
    typeFallbackPlaceholder: 'यदि बोल न सकें तो यहाँ लिखें...',
    sendTextBtn: 'भेजें',
    sessionStates: {
      idle: 'तैयार',
      listening: 'सुन रहा हूँ',
      processing: 'समझ रहा हूँ',
      speaking: 'बोल रहा हूँ',
      waiting_clarification: 'आपके उत्तर की प्रतीक्षा',
      paused: 'अस्थायी रूप से रुका',
      completed: 'सेशन पूरा हुआ',
      error: 'माइक त्रुटि'
    },
    sessionSummaryTitle: 'सेशन सारांश पूरा हुआ',
    closingSpoken: 'धन्यवाद! जनवाणी का उपयोग करने के लिए शुक्रिया। जब भी सहायता चाहिए, नया सेशन शुरू करें। नमस्कार!',
    anyMoreQuestionsPrompt: 'क्या आपका कोई और प्रश्न है? यदि नहीं, तो "बस, और कुछ नहीं" बोलें।',
    tabs: {
      services: 'सेवाएं',
      forms: 'फॉर्म सहायक',
      grievance: 'शिकायत'
    },
    steps: {
      understand: 'पुष्टि',
      clarify: 'जानकारी',
      discover: 'सेवाएं',
      verify: 'पात्रता',
      assist: 'प्रक्रिया',
      readiness: 'दस्तावेज़ जांच',
      prepare: 'चेकलिस्ट'
    },
    eligibility: {
      likely_eligible: 'संभवतः पात्र हैं',
      need_more_info: 'अधिक जानकारी चाहिए',
      not_eligible: 'उपलब्ध नियमों के अनुसार पात्र नहीं',
      unable_to_verify: 'सत्यापन संभव नहीं — आधिकारिक केंद्र पर जांचें'
    },
    checklist: {
      have: 'मेरे पास है',
      missing: 'नहीं है',
      downloadPdf: 'PDF डाउनलोड',
      shareChecklist: 'शेयर करें',
      voiceCorrectionHint: 'आवाज़ से बदलें: "मेरे पास आधार है" या "राशन कार्ड नहीं है"'
    }
  },
  en: {
    brandTitle: 'JANAVAANI',
    tagline: 'Your voice is your form. Your language is your access.',
    civicNotice: 'Independent civic assistance prototype — not an official Government of Andhra Pradesh portal.',
    greetingSpoken: 'నమస్కారం! Hello, I am Janavaani. Which Andhra Pradesh service do you need? Tap once and keep speaking naturally.',
    greetingHeading: 'నమస్కారం! Which service do you need?',
    greetingSub: 'Start the voice session once — listening automatically resumes after each answer.',
    startSession: 'Start Voice Session',
    endSession: 'End Session',
    pauseSession: 'Pause',
    resumeSession: 'Resume',
    interruptAndSpeak: 'Interrupt & Speak',
    startNewSession: 'Start New Session',
    tapToSpeak: 'Tap to Start Voice Session',
    listeningNow: 'Listening continuously... speak clearly',
    stopListening: 'Stop',
    speakAgain: 'Speak again',
    readAloud: 'Read aloud',
    stopAudio: 'Stop reading',
    yesLabel: 'Yes / అవును',
    noLabel: 'No / కాదు',
    yesVoiceHint: 'Say "Avunu" or "Yes"',
    noVoiceHint: 'Say "Kaadu" or "No"',
    silenceMessage: "I couldn't hear you clearly. I'm still listening — speak closer, or tap a service below.",
    inactivityPausedMsg: 'Voice session paused after extended inactivity. Tap "Resume" whenever you are ready.',
    micPermissionDenied: 'Microphone permission was denied. Allow microphone access in browser settings, or use the large buttons and text box below.',
    lowConfidenceTitle: 'Which service did you mean?',
    lowConfidenceSub: 'Confidence is below 70%. Please confirm — I never guess:',
    unknownServiceTitle: 'Service not in reference list',
    unknownServiceBody: 'I never invent government rules. Please visit your nearest MeeSeva Centre, Grama/Ward Sachivalayam, or call the AP Citizen Helpline 1902.',
    threeFailuresBanner: 'Noisy environment detected — switched to Button-Only Guidance.',
    enableVoiceAgain: 'Turn Mic Back On',
    offlineBanner: 'You are offline — showing local cached checklists (browser speech recognition may require connectivity).',
    noSpeechWarning: 'Speech recognition is not supported in this browser. Use the large buttons or text box below.',
    localModeBanner: 'AI API key not configured. JANAVAANI is running in local assistance mode.',
    externalAiPrivacyNote: 'Optional AI language helper is active — only spoken text is sent for intent extraction. Document photos stay on your device.',
    guidanceDisclaimer: 'This is guidance only, not official approval. Final decision rests with the competent authority.',
    readinessDisclaimer: 'Visual readiness check only — does not claim or verify document authenticity.',
    deleteDataBtn: 'Delete my data',
    deletedToast: 'All your session data has been permanently cleared.',
    debugBtn: 'Debug',
    highContrastBtn: 'High Contrast',
    demoBtn: "Telugu Demo: Daughter's Scholarship",
    demoRunning: 'Demo active...',
    editTranscript: 'Edit',
    saveTranscript: 'Confirm',
    typeFallbackPlaceholder: 'Or type your request here...',
    sendTextBtn: 'Send',
    sessionStates: {
      idle: 'Ready',
      listening: 'Listening',
      processing: 'Understanding',
      speaking: 'Speaking',
      waiting_clarification: 'Waiting for answer',
      paused: 'Paused',
      completed: 'Session Complete',
      error: 'Mic Error'
    },
    sessionSummaryTitle: 'Voice Session Summary',
    closingSpoken: 'Thank you for using Janavaani. Your voice session has ended. Tap Start New Session anytime you need help again.',
    anyMoreQuestionsPrompt: 'Do you have any remaining questions? Say "No more questions" or "That\'s all" to finish.',
    tabs: {
      services: 'Services',
      forms: 'Form Helper',
      grievance: 'Grievance'
    },
    steps: {
      understand: 'Confirm',
      clarify: 'Details',
      discover: 'Services',
      verify: 'Eligibility',
      assist: 'Steps',
      readiness: 'Doc Check',
      prepare: 'Checklist'
    },
    eligibility: {
      likely_eligible: 'Likely eligible',
      need_more_info: 'More information required',
      not_eligible: 'Not eligible according to available rules',
      unable_to_verify: 'Unable to verify — confirm at official centre'
    },
    checklist: {
      have: 'Have it',
      missing: 'Missing',
      downloadPdf: 'Download PDF',
      shareChecklist: 'Share',
      voiceCorrectionHint: 'Speak to update: "I have Aadhaar" or "Missing Rice Card"'
    }
  }
};
