import { DocumentCheckResult, DocumentReadinessIssue } from '../types';

/**
 * Performs honest, client-side visual readiness checks on uploaded photos or PDFs.
 * Evaluates file type, file size, image resolution, brightness/glare readability,
 * and edge sharpness (blur proxy) without ever claiming official authenticity.
 */
export async function analyzeDocumentReadiness(
  file: File,
  docId: string
): Promise<DocumentCheckResult> {
  const checks: DocumentReadinessIssue[] = [];
  const fileSizeKb = Math.max(1, Math.round(file.size / 1024));
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const isImage = file.type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
  const isPdf = file.type === 'application/pdf' || ext === 'pdf';

  // 1. File type check
  if (isImage || isPdf) {
    checks.push({
      code: 'FILE_TYPE_OK',
      severity: 'ok',
      message: {
        te: `ఫైల్ రకం సరిగ్గా ఉంది (${isPdf ? 'PDF' : file.type || ext.toUpperCase()}).`,
        hi: `फाइल प्रकार सही है (${isPdf ? 'PDF' : file.type || ext.toUpperCase()})।`,
        en: `Accepted file format (${isPdf ? 'PDF' : file.type || ext.toUpperCase()}).`,
      },
    });
  } else {
    checks.push({
      code: 'UNSUPPORTED_TYPE',
      severity: 'issue',
      message: {
        te: 'ఈ ఫైల్ రకం సపోర్ట్ లేదు. దయచేసి JPG, PNG ఫోటో లేదా PDF అప్‌లోడ్ చేయండి.',
        hi: 'यह फाइल प्रकार समर्थित नहीं है। कृपया JPG, PNG फोटो या PDF अपलोड करें।',
        en: 'Unsupported file type. Please upload a clear JPG/PNG photo or PDF.',
      },
    });
  }

  // 2. Size / missing pages heuristic
  if (fileSizeKb < 18) {
    checks.push({
      code: 'LOW_SIZE_MISSING_DATA',
      severity: 'warning',
      message: {
        te: 'ఫైల్ సైజు చాలా చిన్నదిగా ఉంది — పేజీ కట్ అయి ఉండవచ్చు లేదా అక్షరాలు స్పష్టంగా లేకపోవచ్చు.',
        hi: 'फाइल का आकार बहुत छोटा है — पेज कटा हुआ या अक्षर अस्पष्ट हो सकते हैं।',
        en: 'Very small file size — part of the page or fields may be cropped or unreadable.',
      },
    });
  } else if (fileSizeKb > 8192) {
    checks.push({
      code: 'FILE_TOO_LARGE',
      severity: 'warning',
      message: {
        te: 'ఫైల్ 8 MB కంటే పెద్దది. మీసేవ పోర్టల్‌లో అప్‌లోడ్ చేయడానికి చిన్న ఫోటో తీయండి.',
        hi: 'फाइल 8 MB से बड़ी है। मीसेवा अपलोड के लिए छोटी फोटो लें।',
        en: 'File exceeds 8 MB. MeeSeva portals usually prefer files under 2 MB.',
      },
    });
  } else {
    checks.push({
      code: 'SIZE_OK',
      severity: 'ok',
      message: {
        te: `ఫైల్ సైజు బాగుంది (${fileSizeKb} KB).`,
        hi: `फाइल आकार ठीक है (${fileSizeKb} KB)।`,
        en: `File size is good for portal upload (${fileSizeKb} KB).`,
      },
    });
  }

  let previewUrl: string | undefined;

  // 3. Real canvas blur & brightness analysis for image uploads
  if (isImage) {
    try {
      previewUrl = URL.createObjectURL(file);
      const metrics = await inspectImageCanvas(previewUrl);

      // Resolution check
      if (metrics.width < 450 || metrics.height < 350) {
        checks.push({
          code: 'LOW_RESOLUTION',
          severity: 'issue',
          message: {
            te: `ఫోటో రిజల్యూషన్ తక్కువగా ఉంది (${metrics.width}×${metrics.height}). దగ్గరగా స్పష్టమైన ఫోటో తీయండి.`,
            hi: `फोटो का रिज़ॉल्यूशन कम है (${metrics.width}×${metrics.height})। पास से साफ फोटो लें।`,
            en: `Low photo resolution (${metrics.width}×${metrics.height}px). Retake closer so all fields are readable.`,
          },
        });
      }

      // Brightness / lighting readability check
      if (metrics.avgBrightness < 55) {
        checks.push({
          code: 'TOO_DARK',
          severity: 'issue',
          message: {
            te: 'ఫోటో చీకటిగా ఉంది. వెలుతురు ఉన్న చోట మళ్ళీ ఫోటో తీయండి.',
            hi: 'फोटो बहुत अंधेरी है। अच्छी रोशनी में दोबारा फोटो लें।',
            en: 'Photo is too dark to read clearly. Retake in brighter daylight.',
          },
        });
      } else if (metrics.avgBrightness > 235) {
        checks.push({
          code: 'OVEREXPOSED_GLARE',
          severity: 'warning',
          message: {
            te: 'లైట్ రిఫ్లెక్షన్ / గ్లేర్ ఎక్కువగా ఉంది. పేరు మరియు నంబర్ స్పష్టంగా కనిపిస్తున్నాయో చూసుకోండి.',
            hi: 'फोटो पर चमक (ग्लेयर) अधिक है। नाम और नंबर साफ दिख रहे हैं या नहीं जांचें।',
            en: 'Bright glare detected — verify that printed names and numbers are not washed out.',
          },
        });
      } else {
        checks.push({
          code: 'LIGHTING_OK',
          severity: 'ok',
          message: {
            te: 'వెలుతురు మరియు చదవడానికి స్పష్టత బాగుంది.',
            hi: 'रोशनी और पठनीयता अच्छी है।',
            en: 'Lighting and contrast look readable.',
          },
        });
      }

      // Edge sharpness / blur check
      if (metrics.sharpnessScore < 9) {
        checks.push({
          code: 'BLUR_DETECTED',
          severity: 'issue',
          message: {
            te: 'ఫోటో కొంచెం బ్లర్ (మసక) గా ఉంది. చేయి కదలకుండా పట్టి మళ్ళీ ఫోటో తీయండి.',
            hi: 'फोटो थोड़ी धुंधली (ब्लर) है। फोन स्थिर रखकर दोबारा फोटो लें।',
            en: 'Possible blur detected. Hold the phone steady and retake so text edges are sharp.',
          },
        });
      } else {
        checks.push({
          code: 'SHARPNESS_OK',
          severity: 'ok',
          message: {
            te: 'అక్షరాల స్పష్టత (Sharpness) బాగుంది.',
            hi: 'अक्षरों की स्पष्टता ठीक है।',
            en: 'Text edges look reasonably sharp.',
          },
        });
      }

      // Missing page / back side reminder for Aadhaar / Ration card
      if (docId === 'aadhaar' || docId === 'rice_card') {
        checks.push({
          code: 'BOTH_SIDES_REMINDER',
          severity: 'warning',
          message: {
            te: 'గమనిక: ఆధార్/రైస్ కార్డు ముందు మరియు వెనుక (చిరునామా & కుటుంబ సభ్యులు) రెండు వైపులా స్పష్టంగా ఉండాలి.',
            hi: 'ध्यान दें: आधार/राइस कार्ड के आगे और पीछे दोनों हिस्से साफ होने चाहिए।',
            en: 'Reminder: Make sure both front and back pages (address & family details) are included.',
          },
        });
      }
    } catch {
      checks.push({
        code: 'PREVIEW_FAILED',
        severity: 'warning',
        message: {
          te: 'ఫోటో ప్రివ్యూ చదవలేకపోయాము. ఫైల్ సరిగ్గా ఉందో ఒకసారి పరిశీలించండి.',
          hi: 'फोटो प्रीव्यू नहीं पढ़ा जा सका। कृपया फाइल जांचें।',
          en: 'Could not scan image pixels. Please visually confirm the document is clear.',
        },
      });
    }
  } else if (isPdf) {
    checks.push({
      code: 'PDF_FIELDS_REMINDER',
      severity: 'warning',
      message: {
        te: 'PDF ఫైల్ అప్‌లోడ్ అయింది — అన్ని పేజీలు, సంతకం మరియు తేదీ స్పష్టంగా ఉన్నాయో చూసుకోండి.',
        hi: 'PDF फाइल अपलोड हो गई — कृपया सभी पेज, हस्ताक्षर और तारीख जांच लें।',
        en: 'PDF uploaded — please verify all pages, signatures, and required fields are intact.',
      },
    });
  }

  const hasIssue = checks.some((c) => c.severity === 'issue');

  return {
    id: `${docId}-${Date.now()}`,
    docId,
    fileName: file.name,
    fileType: file.type || ext,
    fileSizeKb,
    previewUrl,
    overallStatus: hasIssue ? 'needs_attention' : 'ready',
    checks,
  };
}

function inspectImageCanvas(
  objectUrl: string
): Promise<{ width: number; height: number; avgBrightness: number; sharpnessScore: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const sampleW = Math.min(240, img.naturalWidth);
      const sampleH = Math.min(240, img.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = sampleW;
      canvas.height = sampleH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('No 2D context'));
        return;
      }
      ctx.drawImage(img, 0, 0, sampleW, sampleH);
      const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

      const gray = new Float32Array(sampleW * sampleH);
      let brightnessSum = 0;
      for (let i = 0; i < sampleW * sampleH; i++) {
        const idx = i * 4;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        gray[i] = lum;
        brightnessSum += lum;
      }

      // Compute average horizontal + vertical gradient magnitude as sharpness proxy
      let edgeSum = 0;
      let edgeCount = 0;
      for (let y = 1; y < sampleH - 1; y++) {
        for (let x = 1; x < sampleW - 1; x++) {
          const i = y * sampleW + x;
          const gx = Math.abs(gray[i + 1] - gray[i - 1]);
          const gy = Math.abs(gray[i + sampleW] - gray[i - sampleW]);
          edgeSum += (gx + gy) * 0.5;
          edgeCount++;
        }
      }

      resolve({
        width: img.naturalWidth,
        height: img.naturalHeight,
        avgBrightness: brightnessSum / (sampleW * sampleH),
        sharpnessScore: edgeCount > 0 ? edgeSum / edgeCount : 0,
      });
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = objectUrl;
  });
}
