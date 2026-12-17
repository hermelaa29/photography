import jsQR from 'jsqr';
import Tesseract from 'tesseract.js';
import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

/**
 * Rejects app-only encrypted QR payloads (e.g. superappreceipt_... or binary Base64 like BOA QR).
 */
export function isUsableQrPayload(qr) {
  if (!qr || typeof qr !== 'string') return false;
  const trimmed = qr.trim();
  if (!trimmed) return false;
  if (/^superappreceipt_/i.test(trimmed)) return false;
  if (/[^\x20-\x7E]/.test(trimmed)) return false;

  const looksLikeBase64 =
    !trimmed.includes('://') &&
    !trimmed.startsWith('{') &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(trimmed) &&
    trimmed.length >= 24 &&
    (trimmed.includes('+') || trimmed.includes('/') || trimmed.endsWith('=') || trimmed.length > 24);

  if (looksLikeBase64) {
    try {
      const binary = atob(trimmed);
      for (let i = 0; i < binary.length; i += 1) {
        const code = binary.charCodeAt(i);
        if ((code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) || code > 0x7e) {
          return false;
        }
      }
    } catch {
      return false;
    }
  }

  return true;
}

/**
 * Resolves a detected bank hint (e.g. "cbe", "awash", "boa") to an actual provider ID from /v1/providers.
 */
export function resolveProviderId(detectedBank, providers = []) {
  if (!detectedBank || !Array.isArray(providers) || providers.length === 0) {
    return detectedBank || null;
  }

  const norm = String(detectedBank).trim().toLowerCase();
  const exact = providers.find((p) => p.id.toLowerCase() === norm && p.enabled !== false);
  if (exact) return exact.id;

  const exactAny = providers.find((p) => p.id.toLowerCase() === norm);
  if (exactAny) return exactAny.id;

  const aliasGroups = {
    cbe: ['cbe_new', 'cbe', 'cbe_legacy'],
    cbe_new: ['cbe_new', 'cbe', 'cbe_legacy'],
    cbebirr: ['cbe_birr'],
    cbe_birr: ['cbe_birr'],
    awash: ['awash'],
    awashbirr: ['awash'],
    boa: ['boa'],
    abyssinia: ['boa'],
    telebirr: ['telebirr'],
    dashen: ['dashen'],
    mpesa: ['mpesa'],
    zamzam: ['zamzam'],
    abay: ['abay'],
    siinqee: ['siinqee'],
  };

  const candidates = aliasGroups[norm] || [norm];
  for (const cand of candidates) {
    const match = providers.find((p) => p.id.toLowerCase() === cand && p.enabled !== false);
    if (match) return match.id;
  }

  const fuzzy = providers.find(
    (p) =>
      p.enabled !== false &&
      ((p.display_name || '').toLowerCase().includes(norm) || p.id.toLowerCase().includes(norm))
  );
  return fuzzy ? fuzzy.id : detectedBank;
}

/**
 * Infers bank_id, amount, reference, and extra directly from QR URL/JSON/text patterns.
 */
export function inferBankAndFieldsFromQr(qrText, providers = []) {
  const trimmed = String(qrText || '').trim();
  const lower = trimmed.toLowerCase();

  let rawBank = null;
  let amount = null;
  let reference = null;
  let extra = null;

  // 1. JSON QR payload
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed);
      rawBank = obj.bank_id || obj.bank || obj.provider || null;
      amount = obj.amount ?? obj.expected_amount ?? obj.paid_amount ?? null;
      reference = obj.reference || obj.ref || obj.txn_id || obj.transaction_id || obj.id || null;
      extra = obj.extra || obj.last_5_digits || null;
    } catch {
      // Not valid JSON
    }
  }

  // 2. URL QR payload
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const host = url.hostname.toLowerCase();
      if (!rawBank) {
        if (host.includes('awash')) rawBank = 'awash';
        else if (host.includes('cbe.com.et')) rawBank = 'cbe_new';
        else if (host.includes('cbebirr')) rawBank = 'cbe_birr';
        else if (host.includes('ethiotelecom') || host.includes('telebirr')) rawBank = 'telebirr';
        else if (host.includes('bankofabyssinia') || host.includes('boa')) rawBank = 'boa';
        else if (host.includes('dashen')) rawBank = 'dashen';
        else if (host.includes('mpesa') || host.includes('safaricom')) rawBank = 'mpesa';
        else if (host.includes('zamzam')) rawBank = 'zamzam';
      }

      const qAmount =
        url.searchParams.get('amount') ||
        url.searchParams.get('amt') ||
        url.searchParams.get('total');
      if (!amount && qAmount && Number(qAmount) > 0) {
        amount = qAmount;
      }

      const qRef =
        url.searchParams.get('id') ||
        url.searchParams.get('ref') ||
        url.searchParams.get('reference') ||
        url.searchParams.get('trx');
      if (!reference && qRef) {
        reference = qRef;
      }
    } catch {
      // Ignore URL parse error
    }
  }

  // 3. Keyword fallback inside QR payload
  if (!rawBank) {
    if (lower.includes('awash')) rawBank = 'awash';
    else if (lower.includes('telebirr') || lower.includes('ethiotelecom')) rawBank = 'telebirr';
    else if (lower.includes('dashen')) rawBank = 'dashen';
    else if (lower.includes('mpesa')) rawBank = 'mpesa';
    else if (lower.includes('cbebirr')) rawBank = 'cbe_birr';
    else if (lower.includes('abyssinia') || /\bboa\b/.test(lower)) rawBank = 'boa';
    else if (lower.includes('cbe')) rawBank = 'cbe_new';
    else if (lower.includes('zamzam')) rawBank = 'zamzam';
  }

  return {
    bankId: rawBank ? resolveProviderId(rawBank, providers) : null,
    amount: amount !== null && amount !== undefined && Number(amount) > 0 ? String(amount) : null,
    reference,
    extra,
  };
}

/**
 * Calls /api/payments/extract-proof with a decoded QR payload and merges with pattern inference
 * so bankId, amount, and extra auto-populate cleanly.
 */
export async function extractDetailsFromQrPayload(usableQr, { apiClient, providers = [] } = {}) {
  const inferred = inferBankAndFieldsFromQr(usableQr, providers);
  let apiExtracted = {};

  if (apiClient) {
    try {
      const res = await apiClient.post('/payments/extract-proof', { text: usableQr });
      apiExtracted = res.data?.data || res.data || {};
    } catch {
      apiExtracted = {};
    }
  }

  const rawApiBank = apiExtracted.bank_id || apiExtracted.provider || apiExtracted.bank || null;
  const resolvedApiBank = rawApiBank ? resolveProviderId(rawApiBank, providers) : null;
  const apiAmount = apiExtracted.amount ?? apiExtracted.expected_amount ?? null;

  return {
    bankId: resolvedApiBank || inferred.bankId || null,
    reference: apiExtracted.reference || inferred.reference || null,
    amount:
      apiAmount !== null && apiAmount !== undefined && Number(apiAmount) > 0
        ? String(apiAmount)
        : inferred.amount || null,
    extra: apiExtracted.extra || inferred.extra || null,
  };
}

export function decodeQrFromCanvas(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { rawQr: null, usableQr: null };
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const result = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  if (!result?.data) {
    return { rawQr: null, usableQr: null };
  }
  const rawQr = result.data.trim();
  return {
    rawQr,
    usableQr: isUsableQrPayload(rawQr) ? rawQr : null,
  };
}

function loadImageElement(fileOrBlob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image for processing'));
    };
    img.src = url;
  });
}

export function canvasToResizedProof(sourceCanvas, fileName = 'receipt.jpg', maxDimension = 1600) {
  const scale = Math.min(1, maxDimension / Math.max(sourceCanvas.width, sourceCanvas.height));
  const targetCanvas = document.createElement('canvas');
  targetCanvas.width = Math.max(1, Math.round(sourceCanvas.width * scale));
  targetCanvas.height = Math.max(1, Math.round(sourceCanvas.height * scale));
  const ctx = targetCanvas.getContext('2d');
  ctx.drawImage(sourceCanvas, 0, 0, targetCanvas.width, targetCanvas.height);

  const dataUrl = targetCanvas.toDataURL('image/jpeg', 0.82);
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const normalizedName = fileName.replace(/\.[^.]+$/, '') + '.jpg';

  return {
    proof_file_name: normalizedName,
    proof_mime_type: 'image/jpeg',
    proof_data_base64: base64,
  };
}

export async function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export async function runOcrOnCanvas(canvas, onProgress) {
  const result = await Tesseract.recognize(canvas, 'eng', {
    logger: (msg) => {
      if (onProgress && msg?.status === 'recognizing text') {
        const pct = Math.round((msg.progress || 0) * 100);
        onProgress(`Running OCR on receipt (${pct}%)...`);
      }
    },
  });
  return (result?.data?.text || '').trim();
}

export async function renderPdfFirstPageToCanvas(file) {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 2.0 });

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas;
}

export function inferBankAndFieldsFromText(text, providers = []) {
  const raw = String(text || '');
  const lower = raw.toLowerCase();

  let rawBank = null;
  if (
    lower.includes('telebirr') ||
    lower.includes('ethio telecom') ||
    lower.includes('ethiotelecom')
  ) {
    rawBank = 'telebirr';
  } else if (lower.includes('cbe birr') || lower.includes('cbebirr')) {
    rawBank = 'cbe_birr';
  } else if (
    lower.includes('commercial bank of ethiopia') ||
    lower.includes('apps.cbe.com.et') ||
    /\bcbe\b/i.test(raw)
  ) {
    rawBank = 'cbe_new';
  } else if (lower.includes('bank of abyssinia') || lower.includes('abyssinia') || /\bboa\b/i.test(raw)) {
    rawBank = 'boa';
  } else if (lower.includes('awash')) {
    rawBank = 'awash';
  } else if (lower.includes('dashen')) {
    rawBank = 'dashen';
  } else if (lower.includes('m-pesa') || lower.includes('mpesa') || lower.includes('safaricom')) {
    rawBank = 'mpesa';
  } else if (lower.includes('zamzam')) {
    rawBank = 'zamzam';
  } else if (lower.includes('abay')) {
    rawBank = 'abay';
  } else if (lower.includes('siinqee')) {
    rawBank = 'siinqee';
  }

  let amount = null;
  const amountPatterns = [
    /(?:settled|total|paid|transfer(?:red)?|transaction)?\s*amount\s*[:-]?\s*(?:etb|birr)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
    /([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:etb|birr)\b/i,
    /(?:etb|birr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
  ];
  for (const re of amountPatterns) {
    const match = raw.match(re);
    if (match?.[1]) {
      const cleaned = match[1].replace(/,/g, '');
      const num = Number(cleaned);
      if (Number.isFinite(num) && num > 0 && num < 100000000) {
        amount = num.toFixed(2);
        break;
      }
    }
  }

  let reference = null;
  const urlMatch = raw.match(/https?:\/\/[^\s]+/i);
  if (urlMatch) {
    reference = urlMatch[0].replace(/[),.;]+$/, '');
  }
  if (!reference) {
    const refPatterns = [
      /(?:transaction\s*(?:id|no|number|ref)|receipt\s*(?:no|number|id)|ref(?:erence)?\s*(?:id|no|number)?)\s*[:#-]\s*([A-Za-z0-9]{6,28})/i,
      /(?:transaction\s*(?:id|no|number|ref)|receipt\s*(?:no|number|id)|ref(?:erence)?\s*(?:id|no|number)?)\s*([A-Za-z0-9]{6,28})/i,
      /\b(FT\d{2}[A-Za-z0-9]{6,20})\b/,
    ];
    for (const re of refPatterns) {
      const match = raw.match(re);
      if (match?.[1]) {
        reference = match[1].trim();
        break;
      }
    }
  }

  return {
    bankId: rawBank ? resolveProviderId(rawBank, providers) : null,
    amount,
    reference,
  };
}

async function extractFromOcrText(ocrText, apiClient, providers = []) {
  if (!ocrText || !ocrText.trim()) {
    return { bank_id: null, reference: null, extra: null, amount: null };
  }
  const inferred = inferBankAndFieldsFromText(ocrText, providers);
  let data;
  try {
    const res = await apiClient.post('/payments/extract-proof', { text: ocrText });
    data = res.data?.data || res.data || {};
  } catch {
    data = {};
  }
  const rawBank = data.bank_id || data.provider || data.bank || null;
  const resolvedBank = rawBank ? resolveProviderId(rawBank, providers) : null;
  const apiAmount = data.amount ?? data.expected_amount ?? null;

  return {
    ...data,
    bank_id: resolvedBank || inferred.bankId || null,
    reference: data.reference || inferred.reference || null,
    amount:
      apiAmount !== null && apiAmount !== undefined && Number(apiAmount) > 0
        ? String(apiAmount)
        : inferred.amount || null,
  };
}

export async function extractReceiptFromImageFile(file, { apiClient, providers = [], onProgress } = {}) {
  onProgress?.('Loading receipt image...');
  const img = await loadImageElement(file);

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);

  const proof = canvasToResizedProof(canvas, file.name || 'receipt.jpg');

  // Step A: Try QR decode first, then extract bank/amount/extra from QR payload
  onProgress?.('Scanning image for payment QR code...');
  const { rawQr, usableQr } = decodeQrFromCanvas(canvas);
  if (usableQr) {
    onProgress?.('Extracting bank & amount from QR code...');
    const qrDetails = await extractDetailsFromQrPayload(usableQr, { apiClient, providers });
    return {
      input: usableQr,
      inputType: 'qr',
      referenceDisplay: qrDetails.reference || usableQr,
      bankId: qrDetails.bankId,
      extra: qrDetails.extra,
      amount: qrDetails.amount,
      ocrText: '',
      rawQr,
      proof,
      source: 'image_qr',
    };
  }

  // Step B: Run browser OCR -> send text to /api/payments/extract-proof
  onProgress?.('Reading receipt text (OCR)...');
  const ocrText = await runOcrOnCanvas(canvas, onProgress);

  let extracted = {};
  if (ocrText) {
    onProgress?.('Matching bank, amount, and transaction reference...');
    extracted = await extractFromOcrText(ocrText, apiClient, providers);
  }

  return {
    input: extracted.reference || '',
    inputType: 'screenshot_text',
    referenceDisplay: extracted.reference || '',
    bankId: extracted.bank_id || null,
    extra: extracted.extra || null,
    amount: extracted.amount ? String(extracted.amount) : null,
    ocrText,
    rawQr,
    proof,
    source: 'image_ocr',
  };
}

export async function extractReceiptFromPdfFile(file, { apiClient, providers = [], onProgress } = {}) {
  onProgress?.('Extracting payment details from PDF...');
  const formData = new FormData();
  formData.append('file', file);

  const pdfBase64 = await fileToBase64(file);
  const pdfProof = {
    proof_file_name: file.name || 'receipt.pdf',
    proof_mime_type: file.type || 'application/pdf',
    proof_data_base64: pdfBase64,
  };

  let extracted;
  try {
    const res = await apiClient.post('/payments/extract-proof', formData);
    extracted = res.data?.data || res.data || {};
  } catch {
    extracted = {};
  }

  const rawPdfBank = extracted.bank_id || extracted.provider || extracted.bank || null;
  const pdfInferred = inferBankAndFieldsFromText(
    `${file.name || ''} ${extracted.reference || ''}`,
    providers
  );
  const resolvedPdfBank =
    (rawPdfBank ? resolveProviderId(rawPdfBank, providers) : null) || pdfInferred.bankId;
  const resolvedPdfAmount = extracted.amount
    ? String(extracted.amount)
    : pdfInferred.amount || null;

  if (extracted?.reference) {
    return {
      input: extracted.reference,
      inputType: 'reference',
      referenceDisplay: extracted.reference,
      bankId: resolvedPdfBank,
      extra: extracted.extra || null,
      amount: resolvedPdfAmount,
      ocrText: '',
      proof: pdfProof,
      source: 'pdf_text',
    };
  }

  // Image-only PDF fallback (e.g. Dashen SuperApp PDF): render page 1 -> QR -> OCR
  onProgress?.('PDF has no embedded text; rendering page 1 for QR/OCR...');
  const canvas = await renderPdfFirstPageToCanvas(file);
  const { rawQr, usableQr } = decodeQrFromCanvas(canvas);
  if (usableQr) {
    onProgress?.('Extracting bank & amount from PDF QR code...');
    const qrDetails = await extractDetailsFromQrPayload(usableQr, { apiClient, providers });
    return {
      input: usableQr,
      inputType: 'qr',
      referenceDisplay: qrDetails.reference || usableQr,
      bankId: qrDetails.bankId || resolvedPdfBank || null,
      extra: qrDetails.extra || extracted.extra || null,
      amount: qrDetails.amount || (extracted.amount ? String(extracted.amount) : null),
      ocrText: '',
      rawQr,
      proof: pdfProof,
      source: 'pdf_qr',
    };
  }

  onProgress?.('Running OCR on rendered PDF page...');
  const ocrText = await runOcrOnCanvas(canvas, onProgress);
  let ocrExtracted = {};
  if (ocrText) {
    onProgress?.('Matching bank, amount, and transaction reference...');
    ocrExtracted = await extractFromOcrText(ocrText, apiClient, providers);
  }

  return {
    input: ocrExtracted.reference || '',
    inputType: 'screenshot_text',
    referenceDisplay: ocrExtracted.reference || '',
    bankId: ocrExtracted.bank_id || resolvedPdfBank || null,
    extra: ocrExtracted.extra || extracted.extra || null,
    amount:
      ocrExtracted.amount
        ? String(ocrExtracted.amount)
        : extracted.amount
        ? String(extracted.amount)
        : null,
    ocrText,
    rawQr,
    proof: pdfProof,
    source: 'pdf_ocr',
  };
}
