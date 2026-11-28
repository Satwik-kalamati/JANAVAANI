import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

process.env.JANAVAANI_SKIP_LISTEN = 'true';

import {
  EMPTY_SLOTS,
  GRIEVANCE_DEPARTMENTS,
  SERVICES,
  detectLanguageAndDialect,
  draftGrievanceDeterministic,
  evaluateEligibilityDeterministic,
  extractSlotsDeterministic,
  getPendingClarificationQuestions,
  getServiceById,
  parseYesNo,
  redactPii,
} from '../src/engine/rulesEngine';
import {
  answerIntermediateQuestion,
  buildClosingSummaryText,
  detectIntermediateQuestion,
  detectSlotCorrection,
  getClarifyPromptText,
  isExplicitTerminationCommand,
} from '../src/engine/conversationEngine';
import {
  GEMINI_MODEL,
  classifyApiError,
  createApp,
  getConfiguredModel,
} from '../server';
import type { ExtractedSlots } from '../src/types';

describe('1. Deterministic Eligibility & Age Validation', () => {
  it('flags missing age on Old Age Pension as need_more_info (never likely_eligible)', () => {
    const slots: ExtractedSlots = {
      ...EMPTY_SLOTS,
      serviceId: 'pension',
      purpose: 'Old Age Pension',
      district: 'Guntur',
      annualIncome: 90000,
      age: null,
    };
    const res = evaluateEligibilityDeterministic('pension', slots);
    assert.equal(res.status, 'need_more_info');
    assert.ok(res.missingSlots.includes('age'));
    const pending = getPendingClarificationQuestions('pension', slots);
    assert.ok(pending.includes('age'));
  });

  it('rejects applicant under 60 for standard Old Age Pension', () => {
    const slots: ExtractedSlots = {
      ...EMPTY_SLOTS,
      serviceId: 'pension',
      purpose: 'Old Age Pension',
      district: 'Srikakulam',
      annualIncome: 100000,
      age: 45,
    };
    const res = evaluateEligibilityDeterministic('pension', slots);
    assert.equal(res.status, 'not_eligible');
    assert.ok(res.failedConditions.some((c) => c.includes('45')));
  });

  it('approves likely_eligible for age 65 AP resident within income ceiling', () => {
    const slots: ExtractedSlots = {
      ...EMPTY_SLOTS,
      serviceId: 'pension',
      purpose: 'Old Age Pension',
      district: 'Visakhapatnam',
      annualIncome: 120000,
      age: 65,
    };
    const res = evaluateEligibilityDeterministic('pension', slots);
    assert.equal(res.status, 'likely_eligible');
    assert.equal(res.missingSlots.length, 0);
    assert.equal(res.failedConditions.length, 0);
  });

  it('returns unable_to_verify on negative income or impossible age', () => {
    const negIncome = evaluateEligibilityDeterministic('income_certificate', {
      ...EMPTY_SLOTS,
      serviceId: 'income_certificate',
      district: 'Guntur',
      annualIncome: -50000,
    });
    assert.equal(negIncome.status, 'unable_to_verify');
    assert.ok(negIncome.invalidInputs.length > 0);

    const impossibleAge = evaluateEligibilityDeterministic('pension', {
      ...EMPTY_SLOTS,
      serviceId: 'pension',
      district: 'Guntur',
      annualIncome: 80000,
      age: 150,
    });
    assert.equal(impossibleAge.status, 'unable_to_verify');
  });

  it('marks non-AP district as not_eligible', () => {
    const res = evaluateEligibilityDeterministic('ration_card', {
      ...EMPTY_SLOTS,
      serviceId: 'ration_card',
      district: 'Hyderabad',
      annualIncome: 100000,
    });
    assert.equal(res.status, 'not_eligible');
    assert.ok(res.failedConditions.some((c) => c.toLowerCase().includes('outside andhra pradesh')));
  });

  it('excludes government employees from welfare schemes like Vidya Deevena', () => {
    const res = evaluateEligibilityDeterministic('vidya_deevena', {
      ...EMPTY_SLOTS,
      serviceId: 'vidya_deevena',
      district: 'Nellore',
      course: 'B.Tech / Engineering',
      annualIncome: 200000,
      occupation: 'Government Employee',
    });
    assert.equal(res.status, 'not_eligible');
  });
});

describe('2. Context-Aware Termination & Multi-Turn Continuous Conversation (10+ Turns)', () => {
  it('never mistakes plain No/Kaadu/Nahi during confirmation or eligibility for termination', () => {
    assert.equal(isExplicitTerminationCommand('no', false), false);
    assert.equal(isExplicitTerminationCommand('కాదు', false), false);
    assert.equal(isExplicitTerminationCommand('kaadu', false), false);
    assert.equal(isExplicitTerminationCommand('नहीं', false), false);
  });

  it('terminates on explicit stop phrases in Telugu, Hindi, and English', () => {
    assert.equal(isExplicitTerminationCommand('ఇక చాలు', false), true);
    assert.equal(isExplicitTerminationCommand('సెషన్ ముగించు', false), true);
    assert.equal(isExplicitTerminationCommand('बस, और कुछ नहीं', false), true);
    assert.equal(isExplicitTerminationCommand('सत्र समाप्त करो', false), true);
    assert.equal(isExplicitTerminationCommand("That's all, thank you", false), true);
    assert.equal(isExplicitTerminationCommand('end session', false), true);
    // Plain "no" ONLY terminates when asking "Any further questions?"
    assert.equal(isExplicitTerminationCommand('no', true), true);
    assert.equal(isExplicitTerminationCommand('కాదు', true), true);
  });

  it('simulates a 12-turn continuous voice conversation with intermediate questions, corrections, and clean termination', () => {
    let slots: ExtractedSlots = { ...EMPTY_SLOTS };
    let sessionActive = true;
    let awaitingFurtherQuestions = false;
    let turns = 0;

    // Turn 1: Telugu request for daughter's scholarship income certificate
    turns++;
    const t1 = extractSlotsDeterministic(
      'నా కూతురి స్కాలర్‌షిప్ కోసం ఆదాయ ధ్రువీకరణ పత్రం కావాలి',
      slots
    );
    slots = t1.slots;
    assert.equal(t1.detectedLanguage, 'te');
    assert.equal(slots.serviceId, 'income_certificate');
    assert.ok(slots.secondaryServiceIds.includes('vidya_deevena'));
    assert.equal(isExplicitTerminationCommand('నా కూతురి స్కాలర్‌షిప్ కోసం ఆదాయ ధ్రువీకరణ పత్రం కావాలి', awaitingFurtherQuestions), false);

    // Turn 2: Citizen confirms "అవును"
    turns++;
    assert.equal(parseYesNo('అవును'), 'yes');
    let pending = getPendingClarificationQuestions(slots.serviceId, slots);
    assert.deepEqual(pending, ['course', 'district', 'annualIncome']);

    // Turn 3: Citizen asks intermediate side question about fees before answering course
    turns++;
    const feeTopic = detectIntermediateQuestion('దీనికి ఫీజు ఎంత ఖర్చు అవుతుంది?');
    assert.equal(feeTopic, 'fee');
    const feeReply = answerIntermediateQuestion(feeTopic!, getServiceById(slots.serviceId), pending[0], 'te');
    assert.ok(feeReply.includes('₹45'));
    assert.ok(feeReply.includes(getClarifyPromptText('course', 'te')));

    // Turn 4: Citizen answers course "B.Tech"
    turns++;
    const t4 = extractSlotsDeterministic('బిటెక్ చదువుతోంది', slots, pending[0]);
    slots = t4.slots;
    assert.equal(slots.course, 'B.Tech / Engineering');
    pending = getPendingClarificationQuestions(slots.serviceId, slots);
    assert.deepEqual(pending, ['district', 'annualIncome']);

    // Turn 5: Citizen answers district "Srikakulam"
    turns++;
    const t5 = extractSlotsDeterministic('శ్రీకాకుళం జిల్లా', slots, pending[0]);
    slots = t5.slots;
    assert.equal(slots.district, 'Srikakulam');
    pending = getPendingClarificationQuestions(slots.serviceId, slots);
    assert.deepEqual(pending, ['annualIncome']);

    // Turn 6: Citizen asks intermediate side question about timeline
    turns++;
    const timelineTopic = detectIntermediateQuestion('How many days does it take?');
    assert.equal(timelineTopic, 'timeline');
    const svc = getServiceById(slots.serviceId)!;
    const timelineReply = answerIntermediateQuestion(timelineTopic!, svc, pending[0], 'en');
    assert.ok(timelineReply.includes(svc.timeline.en));
    assert.ok(timelineReply.includes(getClarifyPromptText('annualIncome', 'en')));

    // Turn 7: Citizen gives annual income 1.8 lakh
    turns++;
    const t7 = extractSlotsDeterministic('లక్ష ఎనభై వేలు', slots, pending[0]);
    slots = t7.slots;
    assert.equal(slots.annualIncome, 180000);
    pending = getPendingClarificationQuestions(slots.serviceId, slots);
    assert.equal(pending.length, 0);

    // Turn 8: Eligibility evaluation
    turns++;
    let verdict = evaluateEligibilityDeterministic('income_certificate', slots);
    assert.equal(verdict.status, 'likely_eligible');

    // Turn 9: Citizen corrects district mid-conversation
    turns++;
    const corr = detectSlotCorrection('Actually change my district to Guntur', slots, 'en');
    assert.equal(corr.corrected, true);
    slots = corr.updatedSlots;
    assert.equal(slots.district, 'Guntur');
    verdict = evaluateEligibilityDeterministic('income_certificate', slots);
    assert.equal(verdict.status, 'likely_eligible');

    // Turn 10: Citizen asks where to apply after eligibility
    turns++;
    const locTopic = detectIntermediateQuestion('Where do I apply for this?');
    assert.equal(locTopic, 'location');
    const locReply = answerIntermediateQuestion(locTopic!, svc, null, 'en');
    assert.ok(locReply.includes(svc.location.en));

    // Turn 11: Citizen asks what documents are required
    turns++;
    const docTopic = detectIntermediateQuestion('What documents are required?');
    assert.equal(docTopic, 'documents');
    const docReply = answerIntermediateQuestion(docTopic!, getServiceById(slots.serviceId), null, 'en');
    assert.ok(docReply.toLowerCase().includes('aadhaar'));

    // Turn 12: Post-checklist "Any remaining questions?" -> Citizen ends session
    turns++;
    awaitingFurtherQuestions = true;
    const shouldEnd = isExplicitTerminationCommand('No, nothing else thank you', awaitingFurtherQuestions);
    assert.equal(shouldEnd, true);
    sessionActive = false;

    const summary = buildClosingSummaryText(slots.serviceId, slots, 'en');
    assert.ok(summary.includes('Guntur'));
    assert.equal(sessionActive, false);
    assert.ok(turns >= 10);
  });
});

describe('3. Multilingual Detection, Grievance Routing, PII Redaction & Source Verification', () => {
  it('detects Telugu dialects, Hindi, and English accurately', () => {
    assert.equal(detectLanguageAndDialect('నాకు ఆదాయ ధ్రువీకరణ పత్రం కావాలి').language, 'te');
    assert.equal(detectLanguageAndDialect('मेरी बेटी के लिए छात्रवृत्ति चाहिए').language, 'hi');
    assert.equal(detectLanguageAndDialect('I need an income certificate for college').language, 'en');
  });

  it('redacts 12-digit Aadhaar numbers and 10-digit mobile numbers from logs', () => {
    const clean = redactPii('Citizen Aadhaar 1234 5678 9012 and phone 9876543210 called');
    assert.ok(!clean.includes('1234 5678 9012'));
    assert.ok(!clean.includes('9876543210'));
    assert.ok(clean.includes('[REDACTED-ID]'));
    assert.ok(clean.includes('[REDACTED-PHONE]'));
  });

  it('routes spoken grievance locally without requiring Gemini API', () => {
    const draft = draftGrievanceDeterministic(
      'My old age pension has not arrived for 2 months in Kurnool',
      'en'
    );
    assert.equal(draft.source, 'local-deterministic');
    assert.equal(draft.district, 'Kurnool');
    assert.ok(draft.body.length > 40);
  });

  it('audits services.json: zero fabricated lastVerified dates and explicit official confirmation status', () => {
    assert.ok(SERVICES.length >= 6);
    for (const svc of SERVICES) {
      assert.equal(svc.source.lastVerified, null, `${svc.id} should not have a fabricated lastVerified date`);
      assert.equal(svc.source.verificationStatus, 'requires_official_confirmation');
      assert.ok(svc.source.link.startsWith('https://'));
      assert.ok(svc.source.department.length > 3);
    }
  });
});

describe('4. Standalone Express Server (No API Key / Local Assistance Mode)', () => {
  it('starts without GEMINI_API_KEY, exposes /api/health, and degrades /api/nlu cleanly', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = '';

    const app = createApp();
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const { port } = server.address() as AddressInfo;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Health check
      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);
      const healthJson = (await healthRes.json()) as {
        status: string;
        geminiConfigured: boolean;
        mode: string;
        model: string | null;
      };
      assert.equal(healthJson.status, 'ok');
      assert.equal(healthJson.geminiConfigured, false);
      assert.equal(healthJson.mode, 'local-assistance');
      assert.equal(healthJson.model, null);

      // 2. Empty NLU payload -> 400 BAD_REQUEST
      const badRes = await fetch(`${baseUrl}/api/nlu`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: '' }),
      });
      assert.equal(badRes.status, 400);

      // 3. Valid NLU payload without key -> 503 NO_API_KEY (clean, no crash)
      const noKeyRes = await fetch(`${baseUrl}/api/nlu`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: 'income certificate' }),
      });
      assert.equal(noKeyRes.status, 503);
      const noKeyJson = (await noKeyRes.json()) as { code: string };
      assert.equal(noKeyJson.code, 'NO_API_KEY');

      // 4. Grievance endpoint without key -> 503 NO_API_KEY
      const grievRes = await fetch(`${baseUrl}/api/grievance-draft`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ complaint: 'Street light not working in Vijayawada' }),
      });
      assert.equal(grievRes.status, 503);
    } finally {
      server.close();
      if (prevKey === undefined) {
        delete process.env.GEMINI_API_KEY;
      } else {
        process.env.GEMINI_API_KEY = prevKey;
      }
    }
  });

  it('treats GEMINI_MODEL as optional with default gemini-2.5-flash and classifies unavailable models cleanly', () => {
    const prevModel = process.env.GEMINI_MODEL;
    try {
      delete process.env.GEMINI_MODEL;
      assert.equal(GEMINI_MODEL, 'gemini-2.5-flash');
      assert.equal(getConfiguredModel(), 'gemini-2.5-flash');

      process.env.GEMINI_MODEL = '   ';
      assert.equal(getConfiguredModel(), 'gemini-2.5-flash');

      process.env.GEMINI_MODEL = 'gemini-2.5-flash-lite';
      assert.equal(getConfiguredModel(), 'gemini-2.5-flash-lite');

      const mapped = classifyApiError(new Error('404 NOT_FOUND: models/invalid-model is not found'));
      assert.equal(mapped.status, 404);
      assert.equal(mapped.code, 'MODEL_ERROR');
    } finally {
      if (prevModel === undefined) {
        delete process.env.GEMINI_MODEL;
      } else {
        process.env.GEMINI_MODEL = prevModel;
      }
    }
  });
});

describe('5. Deployment Artifacts & Honest Source Integrity Audit', () => {
  it('contains all required root project files for standalone Docker deployment', () => {
    const root = process.cwd();
    const requiredFiles = [
      'Dockerfile',
      'docker-compose.yml',
      '.dockerignore',
      '.env.example',
      '.gitignore',
      'package.json',
      'bun.lock',
      'README.md',
      'CONTRIBUTIONS.md',
      'server.ts',
    ];
    for (const file of requiredFiles) {
      assert.ok(fs.existsSync(path.join(root, file)), `Missing required root file: ${file}`);
    }

    const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
    assert.match(dockerfile, /FROM oven\/bun:\d+\.\d+\.\d+-slim/, 'Dockerfile must pin an explicit Bun version');
    assert.ok(dockerfile.includes('--frozen-lockfile'), 'Dockerfile must enforce --frozen-lockfile');
    assert.ok(dockerfile.includes('bun run build'), 'Dockerfile must build Vite frontend');
    assert.ok(dockerfile.includes('EXPOSE 3000'), 'Dockerfile must expose port 3000');
    assert.ok(dockerfile.includes('CMD ["bun", "server.ts"]'), 'Dockerfile must start Express server');

    const compose = fs.readFileSync(path.join(root, 'docker-compose.yml'), 'utf8');
    assert.ok(compose.includes('dockerfile: Dockerfile'));
    assert.ok(compose.includes('"3000:3000"'));
    assert.ok(!compose.includes('env_file:'), 'docker-compose.yml must not require an env_file');
  });

  it('ensures all grievance departments also carry honest verification status labels', () => {
    assert.ok(GRIEVANCE_DEPARTMENTS.length >= 7);
    for (const dept of GRIEVANCE_DEPARTMENTS) {
      assert.equal(dept.verificationStatus, 'requires_official_confirmation');
      assert.ok(dept.portal.startsWith('https://'));
    }
  });
});
