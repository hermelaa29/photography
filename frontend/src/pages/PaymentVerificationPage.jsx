import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API, { BACKEND_URL } from '../lib/api';
import {
  isUsableQrPayload,
  decodeQrFromCanvas,
  canvasToResizedProof,
  extractDetailsFromQrPayload,
  extractReceiptFromImageFile,
  extractReceiptFromPdfFile,
} from '../lib/receiptExtractor';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  CheckCircle2,
  Clock,
  XCircle,
  Upload,
  QrCode,
  Hash,
  Camera,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
  ShieldCheck,
  Loader2,
  StopCircle,
} from 'lucide-react';

const RESULT_BADGE_STYLES = {
  PAID: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30',
  PENDING_REVIEW: 'bg-amber-500/10 text-amber-500 border-amber-500/30',
  FAILED: 'bg-red-500/10 text-red-400 border-red-500/30',
};

const RESULT_LABELS = {
  PAID: 'Verified / Paid',
  PENDING_REVIEW: 'Pending Manual Review',
  FAILED: 'Verification Rejected',
};

function formatResultCodeLabel(resultCode) {
  const code = String(resultCode || '').trim().toLowerCase();
  if (code === 'bank_unavailable') return 'Bank Unavailable';
  if (code === 'needs_manual_review') return 'Manual Review';
  if (code === 'verified') return 'Verified';
  return resultCode || 'Pending';
}

/**
 * Normalizes a provider's requires_extra value into a clear, human-readable label and hint.
 * Never displays raw "true" or "unknown".
 */
function getExtraFieldMeta(provider) {
  if (!provider) return null;
  const raw = provider.requires_extra;
  if (
    raw === false ||
    raw === null ||
    raw === undefined ||
    String(raw).trim() === '' ||
    String(raw).trim().toLowerCase() === 'false' ||
    String(raw).trim().toLowerCase() === 'none'
  ) {
    return null;
  }

  const key = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const pid = String(provider.id || '').toLowerCase();

  if (provider.extra_label || provider.extra_description || provider.extra_hint) {
    return {
      label: provider.extra_label || 'Additional Account Info',
      hint: provider.extra_description || provider.extra_hint || '',
      placeholder: provider.extra_placeholder || 'Enter required digits or account info',
    };
  }

  if (key === 'last_5_digits' || (pid === 'boa' && (raw === true || key === 'true' || key === 'unknown'))) {
    return {
      label: 'Last 5 Digits of BOA Account',
      hint: 'Enter the last 5 digits of the Bank of Abyssinia account number shown on the receipt.',
      placeholder: 'e.g. 12345',
    };
  }

  if (
    key === 'last_8_digits' ||
    key === 'account_suffix' ||
    key === 'suffix' ||
    ((pid.startsWith('cbe') && pid !== 'cbe_birr') && (raw === true || key === 'true' || key === 'unknown' || key === 'extra'))
  ) {
    return {
      label: 'Last 8 Digits of CBE Account',
      hint: 'Enter the last 8 digits of the CBE receiver account (printed after the FT reference on the receipt).',
      placeholder: 'e.g. 12345678',
    };
  }

  if (key.includes('phone') || key.includes('mobile')) {
    return {
      label: 'Payer Mobile Number',
      hint: 'Enter the phone number associated with this mobile-money transfer.',
      placeholder: 'e.g. 0911223344',
    };
  }

  if (raw === true || key === 'true' || key === 'unknown' || key === 'extra') {
    return {
      label: `${provider.display_name || 'Bank'} Account Verification Digits`,
      hint: 'Enter the account suffix / trailing digits required by this bank to look up the receipt.',
      placeholder: 'Enter required account digits',
    };
  }

  const formatted = String(raw)
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

  return {
    label: formatted,
    hint: `Required by ${provider.display_name || provider.id} to verify this receipt.`,
    placeholder: `Enter ${formatted.toLowerCase()}`,
  };
}

export default function PaymentVerificationPage() {
  const { isAdmin } = useAuth();
  const [searchParams] = useSearchParams();

  const initialBookingId = searchParams.get('bookingId') || '';
  const initialCollectionId = searchParams.get('collectionId') || '';
  const initialOrderId = searchParams.get('orderId') || '';
  const initialAmount = searchParams.get('amount') || '';

  // Provider state
  const [providers, setProviders] = useState([]);
  const [configured, setConfigured] = useState(true);
  const [providersLoading, setProvidersLoading] = useState(true);
  const [providersError, setProvidersError] = useState('');

  // Admin quick-link targets
  const [bookings, setBookings] = useState([]);
  const [collections, setCollections] = useState([]);

  // 4 modes (ABOVE): 'upload' | 'camera' | 'qr_scan' | 'manual'
  const [proofMode, setProofMode] = useState('upload');
  const [manualType, setManualType] = useState('reference'); // 'reference' | 'url' | 'qr'
  const [manualInput, setManualInput] = useState('');

  // Below fields (auto-updated by extraction above)
  const [targetType, setTargetType] = useState(
    initialBookingId ? 'booking' : initialCollectionId ? 'collection' : 'custom'
  );
  const [bookingId, setBookingId] = useState(initialBookingId);
  const [collectionId, setCollectionId] = useState(initialCollectionId);
  const [orderId, setOrderId] = useState(initialOrderId);
  const [bankId, setBankId] = useState('');
  const [expectedAmount, setExpectedAmount] = useState(initialAmount);
  const [extraValue, setExtraValue] = useState('');

  // Automatic extraction state (for upload / camera / qr_scan)
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractionProgress, setExtractionProgress] = useState('');
  const [extractedProof, setExtractedProof] = useState(null);
  const [needsManualFallback, setNeedsManualFallback] = useState(false);
  const [fallbackInput, setFallbackInput] = useState('');

  // Camera & QR scanner refs
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraWarning, setCameraWarning] = useState('');

  // Action & result states
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [verificationResult, setVerificationResult] = useState(null);
  const [serverRequestedExtra, setServerRequestedExtra] = useState(false);

  // History state (Admin)
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dbWarning, setDbWarning] = useState('');
  const [remoteWarning, setRemoteWarning] = useState('');
  const [selectedHistoryItem, setSelectedHistoryItem] = useState(null);
  const [refreshingDetail, setRefreshingDetail] = useState(false);

  const selectedProvider = useMemo(
    () => providers.find((p) => p.id === bankId) || null,
    [providers, bankId]
  );

  const extraFieldMeta = useMemo(() => getExtraFieldMeta(selectedProvider), [selectedProvider]);

  const isQrOrUrlActive = useMemo(() => {
    if (proofMode === 'qr_scan') return true;
    if (extractedProof?.inputType === 'qr' || extractedProof?.inputType === 'url') return true;
    if (proofMode === 'manual') {
      return (
        manualType === 'qr' ||
        manualType === 'url' ||
        /^https?:\/\//i.test(manualInput.trim())
      );
    }
    return false;
  }, [proofMode, extractedProof, manualType, manualInput]);

  // Hide extra field for QR/URL inputs (which already embed receipt URLs) unless Simba explicitly asks for it
  const showExtraField = Boolean(extraFieldMeta) && (!isQrOrUrlActive || serverRequestedExtra);

  const handleBankChange = useCallback(
    (nextBankId) => {
      setBankId(nextBankId);
      setServerRequestedExtra(false);
      const nextProvider = providers.find((p) => p.id === nextBankId);
      if (!getExtraFieldMeta(nextProvider)) {
        setExtraValue('');
      }
    },
    [providers]
  );

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const fetchProviders = useCallback(async () => {
    setProvidersLoading(true);
    setProvidersError('');
    try {
      const res = await API.get('/payments/providers');
      setConfigured(res.data.configured !== false);
      const list = Array.isArray(res.data.providers) ? res.data.providers : [];
      setProviders(list);
    } catch (err) {
      setProvidersError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Unable to load payment providers.'
      );
    } finally {
      setProvidersLoading(false);
    }
  }, []);

  const fetchHistory = useCallback(async () => {
    if (!isAdmin) return;
    setHistoryLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('include_remote', 'true');
      params.set('limit', '50');
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      const res = await API.get(`/payments/verifications?${params.toString()}`);
      const nextList = res.data.verifications || [];
      setHistory((prev) => {
        if (nextList.length === 0 && prev.length > 0 && statusFilter === 'ALL') {
          return prev;
        }
        const seen = new Set(nextList.map((i) => i.simbaVerificationId || i.id));
        const extraLocal =
          statusFilter === 'ALL'
            ? prev.filter((p) => !seen.has(p.simbaVerificationId || p.id))
            : [];
        return [...nextList, ...extraLocal];
      });
      setDbWarning(res.data.dbWarning || '');
      setRemoteWarning(res.data.remoteWarning || '');
    } catch (err) {
      console.error('Failed to load verification history:', err);
      setRemoteWarning(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Failed to load verification history.'
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [isAdmin, statusFilter]);

  useEffect(() => {
    let active = true;
    API.get('/payments/providers')
      .then((res) => {
        if (!active) return;
        setConfigured(res.data.configured !== false);
        const list = Array.isArray(res.data.providers) ? res.data.providers : [];
        setProviders(list);
      })
      .catch((err) => {
        if (!active) return;
        setProvidersError(
          err.response?.data?.error?.message ||
            err.response?.data?.message ||
            'Unable to load payment providers.'
        );
      })
      .finally(() => {
        if (active) setProvidersLoading(false);
      });

    if (isAdmin) {
      API.get('/bookings').then((res) => active && setBookings(res.data || [])).catch(() => {});
      API.get('/collections').then((res) => active && setCollections(res.data || [])).catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const params = new URLSearchParams();
    params.set('include_remote', 'true');
    params.set('limit', '50');
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    API.get(`/payments/verifications?${params.toString()}`)
      .then((res) => {
        if (active) {
          setHistory(res.data.verifications || []);
          setDbWarning(res.data.dbWarning || '');
          setRemoteWarning(res.data.remoteWarning || '');
        }
      })
      .catch((err) => {
        console.error('Failed to load verification history:', err);
        if (active) {
          setRemoteWarning(
            err.response?.data?.error?.message ||
              err.response?.data?.message ||
              'Failed to load verification history.'
          );
        }
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, statusFilter]);

  const handleCollectionSelect = (nextId) => {
    setCollectionId(nextId);
    const found = collections.find((c) => String(c.id) === String(nextId));
    if (found?.price) {
      setExpectedAmount(String(found.price));
    }
  };

  const submitVerification = useCallback(
    async ({
      resolvedBankId,
      resolvedAmount,
      resolvedInput,
      resolvedInputType,
      resolvedExtra,
      proofPayload,
    }) => {
      setFormError('');
      setVerificationResult(null);

      if (!resolvedBankId) {
        setFormError('Please select a bank or mobile money provider below.');
        return;
      }

      const parsedAmount = Number(resolvedAmount);
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        setFormError('Expected amount must be greater than 0.00 ETB.');
        return;
      }

      const activeProvider = providers.find((p) => p.id === resolvedBankId);
      const providerExtraMeta = getExtraFieldMeta(activeProvider);
      const isQrOrUrl = resolvedInputType === 'qr' || resolvedInputType === 'url';
      const requiresExtraNow = Boolean(providerExtraMeta) && (!isQrOrUrl || serverRequestedExtra);

      if (requiresExtraNow && !String(resolvedExtra || '').trim()) {
        setFormError(
          `Please enter "${providerExtraMeta.label}" required by ${activeProvider.display_name}. ${providerExtraMeta.hint}`
        );
        return;
      }

      if (!String(resolvedInput || '').trim()) {
        setFormError('Could not detect a valid payment reference or QR payload.');
        return;
      }

      setSubmitting(true);
      try {
        const payload = {
          bank_id: resolvedBankId,
          expected_amount: parsedAmount.toFixed(2),
          input: String(resolvedInput).trim(),
          input_type: resolvedInputType,
        };

        if (providerExtraMeta && String(resolvedExtra || '').trim()) {
          payload.extra = String(resolvedExtra).trim();
        }

        if (targetType === 'booking' && bookingId) {
          payload.booking_id = Number(bookingId);
          payload.order_id = `booking:${bookingId}`;
        } else if (targetType === 'collection' && collectionId) {
          payload.collection_id = Number(collectionId);
          payload.order_id = `collection:${collectionId}`;
        } else if (orderId.trim()) {
          payload.order_id = orderId.trim();
        }

        if (proofPayload) {
          payload.proof_file_name = proofPayload.proof_file_name;
          payload.proof_mime_type = proofPayload.proof_mime_type;
          payload.proof_data_base64 = proofPayload.proof_data_base64;
        }

        const res = await API.post('/payments/verify', payload);
        const data = res.data;
        setVerificationResult(data);
        if (data.dbWarning) {
          setDbWarning(data.dbWarning);
        }

        if (data.unlockToken && data.verification?.collectionId) {
          localStorage.setItem(
            `unlocked_collection_${data.verification.collectionId}`,
            data.unlockToken
          );
        }

        if (isAdmin) {
          if (data.verification) {
            setHistory((prev) => {
              const key = data.verification.simbaVerificationId || data.verification.id;
              const filtered = prev.filter((item) => (item.simbaVerificationId || item.id) !== key);
              return [data.verification, ...filtered];
            });
          }
          fetchHistory();
        }
      } catch (err) {
        const errMsg =
          err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Payment verification failed. Please check the extracted details below and try again.';
        if (/extra|digit|suffix|account/i.test(errMsg) && providerExtraMeta) {
          setServerRequestedExtra(true);
          setFormError(`${errMsg} — Please enter "${providerExtraMeta.label}" below (${providerExtraMeta.hint})`);
        } else {
          setFormError(errMsg);
        }
      } finally {
        setSubmitting(false);
      }
    },
    [providers, serverRequestedExtra, targetType, bookingId, collectionId, orderId, isAdmin, fetchHistory]
  );

  /**
   * Applies extracted bank_id, amount, and extra to the fields below and auto-verifies when ready.
   */
  const applyExtractedAndMaybeVerify = useCallback(
    async (extracted) => {
      const nextBankId = extracted.bankId || bankId;
      const nextProvider = providers.find((p) => p.id === nextBankId);
      const nextExtraMeta = getExtraFieldMeta(nextProvider);
      const isQrOrUrl = extracted.inputType === 'qr' || extracted.inputType === 'url';

      setServerRequestedExtra(false);

      if (extracted.bankId) {
        setBankId(extracted.bankId);
        if (!nextExtraMeta) {
          setExtraValue('');
        }
      }

      const nextAmount = extracted.amount
        ? String(extracted.amount)
        : expectedAmount;
      if (extracted.amount) {
        setExpectedAmount(String(extracted.amount));
      }

      let nextExtra = '';
      if (nextExtraMeta) {
        nextExtra = extracted.extra ? String(extracted.extra) : extraValue;
        if (extracted.extra) {
          setExtraValue(String(extracted.extra));
        }
      } else {
        setExtraValue('');
      }

      setExtractedProof(extracted);

      if (!extracted.input) {
        setNeedsManualFallback(true);
        return;
      }

      const missingExtra = Boolean(nextExtraMeta) && !isQrOrUrl && !String(nextExtra || '').trim();
      const validAmount = Number.isFinite(Number(nextAmount)) && Number(nextAmount) > 0;

      if (nextBankId && validAmount && !missingExtra) {
        await submitVerification({
          resolvedBankId: nextBankId,
          resolvedAmount: nextAmount,
          resolvedInput: extracted.input,
          resolvedInputType: extracted.inputType,
          resolvedExtra: nextExtra,
          proofPayload: extracted.proof,
        });
      }
    },
    [bankId, expectedAmount, extraValue, providers, submitVerification]
  );

  const processReceiptFile = useCallback(
    async (file) => {
      if (!file) return;
      setFormError('');
      setVerificationResult(null);
      setNeedsManualFallback(false);
      setFallbackInput('');
      setExtractedProof(null);
      setSelectedFileName(file.name);
      setExtracting(true);
      setExtractionProgress('Preparing receipt...');

      try {
        const isPdf =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        const extracted = isPdf
          ? await extractReceiptFromPdfFile(file, {
              apiClient: API,
              providers,
              onProgress: setExtractionProgress,
            })
          : await extractReceiptFromImageFile(file, {
              apiClient: API,
              providers,
              onProgress: setExtractionProgress,
            });

        setExtractionProgress('');
        await applyExtractedAndMaybeVerify(extracted);
      } catch (err) {
        setFormError(err.message || 'Failed to read receipt file.');
        setNeedsManualFallback(true);
      } finally {
        setExtracting(false);
        setExtractionProgress('');
      }
    },
    [providers, applyExtractedAndMaybeVerify]
  );

  const processLiveQr = useCallback(
    async (usableQr, qrProof = null) => {
      setExtracting(true);
      setExtractionProgress('Extracting bank & amount from QR code...');
      setNeedsManualFallback(false);
      setFormError('');

      try {
        const qrDetails = await extractDetailsFromQrPayload(usableQr, {
          apiClient: API,
          providers,
        });

        const extracted = {
          input: usableQr,
          inputType: 'qr',
          referenceDisplay: qrDetails.reference || usableQr,
          bankId: qrDetails.bankId,
          extra: qrDetails.extra,
          amount: qrDetails.amount,
          proof: qrProof,
          source: 'live_qr',
        };

        setExtractionProgress('');
        await applyExtractedAndMaybeVerify(extracted);
      } catch (err) {
        setFormError(err.message || 'Failed to process QR code.');
      } finally {
        setExtracting(false);
        setExtractionProgress('');
      }
    },
    [providers, applyExtractedAndMaybeVerify]
  );

  const startCamera = useCallback(
    async (mode) => {
      stopCamera();
      setCameraWarning('');
      setFormError('');

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraWarning('Camera access is not supported in this browser. Use Upload Receipt instead.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);

        if (mode === 'qr_scan') {
          const scanCanvas = document.createElement('canvas');
          const scanTick = () => {
            const video = videoRef.current;
            if (!video || !streamRef.current) return;
            if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
              scanCanvas.width = video.videoWidth;
              scanCanvas.height = video.videoHeight;
              const ctx = scanCanvas.getContext('2d', { willReadFrequently: true });
              ctx.drawImage(video, 0, 0, scanCanvas.width, scanCanvas.height);
              const { rawQr, usableQr } = decodeQrFromCanvas(scanCanvas);

              if (rawQr && !usableQr) {
                setCameraWarning(
                  'Encrypted app-only QR code detected (not directly verifiable). Switch to Take Photo or Upload Receipt for OCR verification.'
                );
              } else if (usableQr) {
                const qrSnapshot = canvasToResizedProof(
                  scanCanvas,
                  `qr_scan_${Date.now()}.jpg`
                );
                stopCamera();
                processLiveQr(usableQr, qrSnapshot);
                return;
              }
            }
            rafRef.current = requestAnimationFrame(scanTick);
          };
          rafRef.current = requestAnimationFrame(scanTick);
        }
      } catch (err) {
        setCameraWarning(`Could not open camera: ${err.message}`);
      }
    },
    [stopCamera, processLiveQr]
  );

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    stopCamera();

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `camera_receipt_${Date.now()}.jpg`, { type: 'image/jpeg' });
        processReceiptFile(file);
      },
      'image/jpeg',
      0.9
    );
  };

  const handleModeChange = (nextMode) => {
    stopCamera();
    setProofMode(nextMode);
    setFormError('');
    setCameraWarning('');
    setServerRequestedExtra(false);
  };

  const handleManualInputChange = async (value) => {
    setManualInput(value);
    const trimmed = value.trim();
    if (manualType === 'qr' && trimmed && isUsableQrPayload(trimmed)) {
      const qrDetails = await extractDetailsFromQrPayload(trimmed, {
        apiClient: API,
        providers,
      });
      if (qrDetails.bankId) handleBankChange(qrDetails.bankId);
      if (qrDetails.amount) setExpectedAmount(String(qrDetails.amount));
      if (qrDetails.extra) setExtraValue(String(qrDetails.extra));
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();

    if (proofMode === 'manual') {
      const trimmed = manualInput.trim();
      const resolvedType =
        manualType === 'qr'
          ? 'qr'
          : manualType === 'url' || /^https?:\/\//i.test(trimmed)
          ? 'url'
          : 'reference';

      if (resolvedType === 'qr' && !isUsableQrPayload(trimmed)) {
        setFormError(
          'This QR payload is an app-only encrypted token and cannot be verified directly. Use Upload Receipt or Take Photo instead.'
        );
        return;
      }

      await submitVerification({
        resolvedBankId: bankId,
        resolvedAmount: expectedAmount,
        resolvedInput: trimmed,
        resolvedInputType: resolvedType,
        resolvedExtra: extraValue,
        proofPayload: null,
      });
      return;
    }

    if (!extractedProof) {
      setFormError(
        proofMode === 'qr_scan'
          ? 'Please scan a QR code above first.'
          : 'Please upload or capture a receipt photo/PDF above first.'
      );
      return;
    }

    const finalInput = extractedProof.input || fallbackInput.trim();
    const finalInputType = extractedProof.input ? extractedProof.inputType : 'reference';

    await submitVerification({
      resolvedBankId: bankId,
      resolvedAmount: expectedAmount,
      resolvedInput: finalInput,
      resolvedInputType: finalInputType,
      resolvedExtra: extraValue,
      proofPayload: extractedProof.proof,
    });
  };

  const verification = verificationResult?.verification;

  return (
    <div className="min-h-screen pt-28 pb-20 px-6 bg-background text-foreground">
      <div className="max-w-6xl mx-auto animate-fade-in">
        {/* Header */}
        <div className="mb-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-2">
              Simba Verify Integration
            </p>
            <h1 className="font-serif text-4xl md:text-5xl font-light text-foreground">
              Payment Verification
            </h1>
            <p className="text-xs text-muted-foreground font-sans tracking-wide mt-2 max-w-2xl">
              Upload a receipt photo or PDF, take a camera photo, or scan a QR code above — the bank, amount, and required details below are filled automatically.
            </p>
            <div className="w-12 h-px bg-primary mt-5" />
          </div>

          {isAdmin && (
            <Link
              to="/admin"
              className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground hover:text-primary transition-colors"
            >
              ← Back to Admin Dashboard
            </Link>
          )}
        </div>

        {/* Configuration Notice */}
        {!providersLoading && !configured && (
          <div className="mb-8 p-5 border border-amber-500/40 bg-amber-500/10 rounded-sm flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="text-xs font-sans space-y-1">
              <p className="font-semibold text-foreground uppercase tracking-wider">
                Simba Verify API Key Not Configured
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Add <code className="px-1.5 py-0.5 bg-background border border-border rounded">SIMBATECH_API_KEY</code>{' '}
                to <code className="px-1.5 py-0.5 bg-background border border-border rounded">backend/.env</code> and restart the backend server to load live providers.
              </p>
            </div>
          </div>
        )}

        {providersError && (
          <div className="mb-8 p-4 border border-red-500/30 bg-red-500/10 text-red-400 text-xs font-sans rounded-sm flex items-center justify-between gap-4">
            <span>{providersError}</span>
            <Button variant="outline" size="sm" onClick={fetchProviders} className="text-xs h-7">
              Retry
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Verification Form */}
          <div className="lg:col-span-7 bg-card/40 backdrop-blur-md border border-border p-6 md:p-8 rounded-sm">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-serif text-2xl font-light text-foreground flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                Verify Client Payment
              </h2>
              <button
                type="button"
                onClick={fetchProviders}
                className="text-[11px] font-sans uppercase tracking-wider text-muted-foreground hover:text-primary flex items-center gap-1"
              >
                <RefreshCw className={`h-3 w-3 ${providersLoading ? 'animate-spin' : ''}`} />
                Refresh Banks
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-6">
              {/* ABOVE: Step 1 — 4 Seamless Proof Submission Modes */}
              <div className="space-y-3 pb-6 border-b border-border/60">
                <Label className="text-xs tracking-[0.15em] uppercase text-muted-foreground">
                  1. Upload Receipt, Take Photo, or Scan QR *
                </Label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'upload', label: 'Upload Receipt', Icon: Upload },
                    { id: 'camera', label: 'Take Photo', Icon: Camera },
                    { id: 'qr_scan', label: 'Scan QR', Icon: QrCode },
                    { id: 'manual', label: 'Manual Ref', Icon: Hash },
                  ].map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleModeChange(id)}
                      className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 text-[11px] font-sans uppercase tracking-wider border rounded-sm transition-colors ${
                        proofMode === id
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>

                {/* Mode 1: Upload Receipt (Photo or PDF) */}
                {proofMode === 'upload' && (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      const file = e.dataTransfer?.files?.[0];
                      if (file) processReceiptFile(file);
                    }}
                    className={`space-y-3 p-5 border border-dashed rounded-sm transition-colors ${
                      isDragging
                        ? 'border-primary bg-primary/10'
                        : 'border-border bg-background/40'
                    }`}
                  >
                    <p className="text-xs font-sans text-muted-foreground">
                      Drag &amp; drop or choose a <strong>receipt photo (PNG/JPG)</strong> or{' '}
                      <strong>PDF</strong>. Bank, amount &amp; reference below fill automatically.
                    </p>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) processReceiptFile(file);
                      }}
                      className="w-full text-xs font-sans text-muted-foreground file:mr-4 file:py-2 file:px-4 file:border file:border-border file:bg-secondary file:text-foreground file:text-xs file:cursor-pointer file:tracking-wider file:uppercase"
                    />
                    {selectedFileName && (
                      <p className="text-xs font-sans text-foreground/90">
                        Selected: <strong>{selectedFileName}</strong>
                      </p>
                    )}
                  </div>
                )}

                {/* Mode 2: Take Photo (Camera) */}
                {proofMode === 'camera' && (
                  <div className="space-y-3 p-4 border border-border rounded-sm bg-background/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-sans text-muted-foreground">
                        Capture a receipt photo to automatically fill the bank, amount, and reference below.
                      </p>
                      <div className="flex items-center gap-2">
                        {!cameraActive ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => startCamera('camera')}
                            className="h-8 text-xs gap-1.5"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            Start Camera
                          </Button>
                        ) : (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              onClick={handleCapturePhoto}
                              className="h-8 text-xs bg-primary text-primary-foreground gap-1.5"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              Capture Receipt Photo
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={stopCamera}
                              className="h-8 text-xs gap-1"
                            >
                              <StopCircle className="h-3.5 w-3.5" />
                              Stop
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`w-full max-h-64 bg-black rounded-sm object-contain ${
                        cameraActive ? 'block' : 'hidden'
                      }`}
                    />

                    <div className="pt-2 border-t border-border/50">
                      <label className="block text-[11px] font-sans text-muted-foreground mb-1.5">
                        Or capture directly using device camera picker:
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) processReceiptFile(file);
                        }}
                        className="w-full text-xs font-sans text-muted-foreground file:mr-4 file:py-1.5 file:px-3 file:border file:border-border file:bg-secondary file:text-foreground file:text-xs file:cursor-pointer"
                      />
                    </div>
                  </div>
                )}

                {/* Mode 3: Scan QR Code (Live Camera) */}
                {proofMode === 'qr_scan' && (
                  <div className="space-y-3 p-4 border border-border rounded-sm bg-background/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-sans text-muted-foreground">
                        Scan a payment QR code to automatically detect bank, amount, and verify.
                      </p>
                      {!cameraActive ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => startCamera('qr_scan')}
                          className="h-8 text-xs gap-1.5"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          Start QR Scanner
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={stopCamera}
                          className="h-8 text-xs gap-1"
                        >
                          <StopCircle className="h-3.5 w-3.5" />
                          Stop Scanner
                        </Button>
                      )}
                    </div>

                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`w-full max-h-64 bg-black rounded-sm object-contain ${
                        cameraActive ? 'block' : 'hidden'
                      }`}
                    />
                  </div>
                )}

                {/* Mode 4: Manual Reference / Link (Fallback) */}
                {proofMode === 'manual' && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-4 text-xs font-sans">
                      {[
                        { id: 'reference', label: 'Reference ID' },
                        { id: 'url', label: 'Receipt URL' },
                        { id: 'qr', label: 'QR Text' },
                      ].map((opt) => (
                        <label key={opt.id} className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="manualType"
                            checked={manualType === opt.id}
                            onChange={() => setManualType(opt.id)}
                            className="accent-primary"
                          />
                          {opt.label}
                        </label>
                      ))}
                    </div>
                    <Input
                      id="payment-input"
                      type="text"
                      value={manualInput}
                      onChange={(e) => handleManualInputChange(e.target.value)}
                      placeholder={
                        manualType === 'url'
                          ? 'https://apps.cbe.com.et:100/?id=FT...'
                          : manualType === 'qr'
                          ? 'Paste decoded QR payload...'
                          : 'e.g. FT24312ABCD123 or Telebirr Transaction ID'
                      }
                    />
                    {selectedProvider?.ref_pattern && (
                      <p className="text-[11px] text-muted-foreground font-sans">
                        Ref format: <code className="text-foreground/80">{selectedProvider.ref_pattern}</code>
                      </p>
                    )}
                  </div>
                )}

                {/* Extraction Progress Indicator */}
                {extracting && (
                  <div className="p-3.5 border border-primary/30 bg-primary/5 rounded-sm flex items-center gap-2.5 text-xs font-sans text-primary">
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                    <span>{extractionProgress || 'Reading QR / Extracting text from receipt...'}</span>
                  </div>
                )}

                {/* Camera / QR Warning */}
                {cameraWarning && (
                  <div className="p-3 border border-amber-500/30 bg-amber-500/10 text-amber-500 text-xs font-sans rounded-sm">
                    {cameraWarning}
                  </div>
                )}

                {/* Extracted Summary Banner */}
                {!extracting && extractedProof?.input && proofMode !== 'manual' && (
                  <div className="p-3.5 border border-emerald-500/30 bg-emerald-500/10 rounded-sm text-xs font-sans space-y-1">
                    <p className="font-medium text-emerald-500 uppercase tracking-wider text-[11px]">
                      Auto-Extracted Payment Details
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-foreground">
                      <span>
                        Method: <strong className="uppercase">{extractedProof.inputType}</strong>
                      </span>
                      {(extractedProof.bankId || bankId) && (
                        <span>
                          Bank: <strong className="uppercase">{extractedProof.bankId || bankId}</strong>
                        </span>
                      )}
                      {extractedProof.amount && (
                        <span>
                          Amount: <strong>{extractedProof.amount} ETB</strong>
                        </span>
                      )}
                      <span>
                        Detected:{' '}
                        <code className="px-1 py-0.5 bg-background rounded">
                          {extractedProof.referenceDisplay || extractedProof.input}
                        </code>
                      </span>
                    </div>
                  </div>
                )}

                {/* Manual fallback ONLY if OCR/QR/PDF genuinely detected nothing */}
                {!extracting && needsManualFallback && proofMode !== 'manual' && (
                  <div className="p-4 border border-amber-500/40 bg-amber-500/10 rounded-sm space-y-2">
                    <p className="text-xs font-sans text-amber-500 font-medium">
                      Could not automatically detect a reference from this blurry or unsupported receipt. Enter the reference manually below or upload a clearer photo:
                    </p>
                    <Input
                      type="text"
                      value={fallbackInput}
                      onChange={(e) => setFallbackInput(e.target.value)}
                      placeholder="Enter transaction reference from receipt..."
                    />
                  </div>
                )}
              </div>

              {/* BELOW: Step 2 — Auto-populated Bank, Amount, Required Extra & Target */}
              <div className="space-y-5">
                <Label className="block text-xs tracking-[0.15em] uppercase text-muted-foreground">
                  2. Payment Details (Auto-Filled From Receipt / QR)
                </Label>

                {/* Bank / Wallet Provider + Expected Amount */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="bank-select" className="text-xs tracking-[0.15em] uppercase text-muted-foreground">
                      Bank / Mobile Wallet *
                    </Label>
                    <select
                      id="bank-select"
                      value={bankId}
                      onChange={(e) => handleBankChange(e.target.value)}
                      required
                      disabled={providersLoading || providers.length === 0}
                      className="w-full bg-background border border-border px-3 py-2.5 text-sm font-sans text-foreground focus:outline-none focus:border-primary rounded-sm disabled:opacity-60"
                    >
                      <option value="">
                        {providersLoading ? 'Loading providers...' : 'Select provider (or upload/scan above)...'}
                      </option>
                      {providers.map((provider) => (
                        <option
                          key={provider.id}
                          value={provider.id}
                          disabled={provider.enabled === false}
                        >
                          {provider.display_name || provider.id}
                          {provider.health_status === 'degraded' || provider.health_status === 'down'
                            ? ` (${provider.health_status})`
                            : ''}
                          {provider.enabled === false ? ' [Disabled]' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="expected-amount" className="text-xs tracking-[0.15em] uppercase text-muted-foreground">
                      Expected Amount (ETB) *
                    </Label>
                    <Input
                      id="expected-amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={expectedAmount}
                      onChange={(e) => setExpectedAmount(e.target.value)}
                      placeholder="e.g. 250.00"
                    />
                  </div>
                </div>

                {/* Only shown when genuinely required by the selected bank (hidden for Awash and for QR/URL inputs unless requested) */}
                {showExtraField && extraFieldMeta && (
                  <div className="space-y-2 p-4 bg-background/60 border border-primary/30 rounded-sm">
                    <Label htmlFor="extra-input" className="text-xs tracking-[0.15em] uppercase text-primary">
                      {extraFieldMeta.label} *
                    </Label>
                    <Input
                      id="extra-input"
                      type="text"
                      required
                      value={extraValue}
                      onChange={(e) => setExtraValue(e.target.value)}
                      placeholder={extraFieldMeta.placeholder}
                    />
                    {extraFieldMeta.hint && (
                      <p className="text-[11px] text-muted-foreground font-sans">{extraFieldMeta.hint}</p>
                    )}
                  </div>
                )}

                {/* Link To Booking / Collection / Invoice */}
                <div className="space-y-3 pt-1">
                  <Label className="text-xs tracking-[0.15em] uppercase text-muted-foreground">
                    Link To Booking / Collection / Invoice (Optional)
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'booking', label: 'Booking' },
                      { id: 'collection', label: 'Collection' },
                      { id: 'custom', label: 'Invoice / Ref' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTargetType(opt.id)}
                        className={`py-2 px-3 text-xs font-sans uppercase tracking-wider border rounded-sm transition-colors ${
                          targetType === opt.id
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {targetType === 'booking' && (
                    <div>
                      {isAdmin && bookings.length > 0 ? (
                        <select
                          value={bookingId}
                          onChange={(e) => setBookingId(e.target.value)}
                          className="w-full bg-background border border-border px-3 py-2.5 text-sm font-sans text-foreground focus:outline-none focus:border-primary rounded-sm"
                        >
                          <option value="">— Select Booking —</option>
                          {bookings.map((b) => (
                            <option key={b.id} value={b.id}>
                              #{b.id} · {b.clientName} ({b.service?.name || 'Service'}) · {b.paymentStatus || 'UNPAID'}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Input
                          type="number"
                          min="1"
                          value={bookingId}
                          onChange={(e) => setBookingId(e.target.value)}
                          placeholder="Booking ID (e.g. 12)"
                        />
                      )}
                    </div>
                  )}

                  {targetType === 'collection' && (
                    <div>
                      {isAdmin && collections.length > 0 ? (
                        <select
                          value={collectionId}
                          onChange={(e) => handleCollectionSelect(e.target.value)}
                          className="w-full bg-background border border-border px-3 py-2.5 text-sm font-sans text-foreground focus:outline-none focus:border-primary rounded-sm"
                        >
                          <option value="">— Select Paid Collection —</option>
                          {collections.map((c) => (
                            <option key={c.id} value={c.id}>
                              #{c.id} · {c.name} {c.price ? `(${c.price} ETB)` : ''} {c.isPaid ? '[Premium]' : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Input
                          type="number"
                          min="1"
                          value={collectionId}
                          onChange={(e) => setCollectionId(e.target.value)}
                          placeholder="Collection ID (e.g. 5)"
                        />
                      )}
                    </div>
                  )}

                  {targetType === 'custom' && (
                    <Input
                      type="text"
                      value={orderId}
                      onChange={(e) => setOrderId(e.target.value)}
                      placeholder="Optional Invoice / Package / Order ID (e.g. INV-2026-001)"
                    />
                  )}
                </div>
              </div>

              {formError && (
                <div className="p-3.5 border border-red-500/30 bg-red-500/10 text-red-400 text-xs font-sans rounded-sm">
                  {formError}
                </div>
              )}

              <Button
                type="submit"
                disabled={submitting || extracting || (!configured && providers.length === 0)}
                className="w-full py-5 bg-primary hover:bg-primary/90 text-primary-foreground font-sans text-xs tracking-[0.2em] uppercase"
              >
                {extracting
                  ? 'Reading Receipt...'
                  : submitting
                  ? 'Verifying with Simba Verify...'
                  : 'Verify Payment'}
              </Button>
            </form>
          </div>

          {/* Right: Live Verification Outcome & Provider Status */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-card/40 backdrop-blur-md border border-border p-6 rounded-sm">
              <h2 className="font-serif text-2xl font-light text-foreground mb-4">
                Verification Outcome
              </h2>

              {!verification ? (
                <div className="py-10 text-center border border-dashed border-border/60 rounded-sm">
                  <p className="text-xs font-sans uppercase tracking-widest text-muted-foreground">
                    Upload a receipt or scan QR to verify
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-sans uppercase tracking-wider border rounded-sm ${
                        RESULT_BADGE_STYLES[verification.status] || RESULT_BADGE_STYLES.PENDING_REVIEW
                      }`}
                    >
                      {verification.status === 'PAID' && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {verification.status === 'PENDING_REVIEW' && <Clock className="h-3.5 w-3.5" />}
                      {verification.status === 'FAILED' && <XCircle className="h-3.5 w-3.5" />}
                      {RESULT_LABELS[verification.status] || verification.status}
                    </span>

                    <span className="text-[11px] font-mono px-2 py-0.5 bg-background border border-border rounded text-muted-foreground">
                      {formatResultCodeLabel(verification.resultCode)}
                    </span>
                  </div>

                  {verification.resultCode === 'bank_unavailable' && (
                    <div className="p-3.5 border border-amber-500/40 bg-amber-500/10 rounded-sm text-xs font-sans text-amber-500 space-y-1">
                      <p className="font-semibold uppercase tracking-wider text-[11px]">
                        Saved in System — Provider Temporarily Degraded
                      </p>
                      <p className="text-foreground/90">
                        Your receipt has been saved in the system. The bank/provider is currently degraded or unavailable, and we will update you with the final result automatically via webhook once it recovers.
                      </p>
                    </div>
                  )}

                  {verification.proofUrl && (
                    <div className="p-3 bg-background/60 border border-border rounded-sm flex items-center justify-between gap-3 text-xs font-sans">
                      <span className="text-muted-foreground truncate">
                        Saved Proof: <strong className="text-foreground">{verification.proofFileName || 'Receipt Resource'}</strong>
                      </span>
                      <a
                        href={`${BACKEND_URL}${verification.proofUrl}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline inline-flex items-center gap-1 shrink-0 font-medium"
                      >
                        View Proof <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 p-3.5 bg-background/60 border border-border/60 rounded-sm text-xs font-sans">
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
                        Expected Amount
                      </span>
                      <span className="text-sm font-semibold text-foreground">
                        {Number(verification.expectedAmount).toFixed(2)} {verification.currency || 'ETB'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
                        Paid Amount
                      </span>
                      <span className="text-sm font-semibold text-foreground">
                        {verification.paidAmount !== null && verification.paidAmount !== undefined
                          ? `${Number(verification.paidAmount).toFixed(2)} ${verification.currency || 'ETB'}`
                          : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
                        Payer Name
                      </span>
                      <span className="text-foreground">{verification.payerName || '—'}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
                        Payment Time
                      </span>
                      <span className="text-foreground">
                        {verification.paymentTime
                          ? new Date(verification.paymentTime).toLocaleString()
                          : '—'}
                      </span>
                    </div>
                  </div>

                  {verification.decisionReason && (
                    <div className="p-3 bg-background/60 border border-border rounded-sm text-xs font-sans">
                      <span className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
                        Decision Reason
                      </span>
                      <p className="text-foreground/90">{verification.decisionReason}</p>
                    </div>
                  )}

                  {verificationResult?.booking && (
                    <div className="p-3 border border-primary/30 bg-primary/5 rounded-sm flex items-center justify-between gap-2 text-xs font-sans">
                      <div>
                        <p className="font-medium text-foreground">
                          Booking #{verificationResult.booking.id} · {verificationResult.booking.clientName}
                        </p>
                        <p className="text-muted-foreground">
                          Booking Status: <strong>{verificationResult.booking.status}</strong> · Payment:{' '}
                          <strong>{verificationResult.booking.paymentStatus}</strong>
                        </p>
                      </div>
                      {isAdmin && (
                        <Link
                          to={`/admin/booking/${verificationResult.booking.id}`}
                          className="text-primary hover:underline inline-flex items-center gap-1 shrink-0"
                        >
                          View <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  )}

                  {verificationResult?.unlockToken && verification.collectionId && (
                    <div className="p-3 border border-emerald-500/30 bg-emerald-500/10 rounded-sm flex items-center justify-between gap-2 text-xs font-sans">
                      <span className="text-emerald-400 font-medium">
                        Premium Collection #{verification.collectionId} unlocked!
                      </span>
                      <Link
                        to="/collections"
                        className="text-emerald-400 underline font-semibold shrink-0"
                      >
                        Open Collections →
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>

            {providers.length > 0 && (
              <div className="bg-card/40 backdrop-blur-md border border-border p-6 rounded-sm">
                <h3 className="font-serif text-lg font-light text-foreground mb-3">
                  Available Providers ({providers.length})
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {providers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => p.enabled !== false && handleBankChange(p.id)}
                      disabled={p.enabled === false}
                      className={`text-left p-2.5 border rounded-sm text-xs font-sans transition-colors ${
                        bankId === p.id
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border/70 bg-background/40 text-muted-foreground hover:text-foreground'
                      } disabled:opacity-45`}
                    >
                      <div className="font-medium truncate">{p.display_name || p.id}</div>
                      <div className="text-[10px] flex items-center justify-between mt-0.5">
                        <span className="uppercase">{p.id}</span>
                        <span
                          className={
                            p.health_status === 'down'
                              ? 'text-red-400'
                              : p.health_status === 'degraded'
                              ? 'text-amber-400'
                              : 'text-emerald-500'
                          }
                        >
                          {p.health_status || 'healthy'}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Accountant Verification History Table */}
        {!isAdmin ? (
          <div className="mt-12 bg-card/40 backdrop-blur-md border border-border p-6 md:p-8 rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-serif text-2xl font-light text-foreground">
                Accountant Verification History
              </h2>
              <p className="text-xs text-muted-foreground font-sans mt-1">
                Sign in with your studio admin account to view all Simba Verify history records. (If you were previously logged in, your session expired.)
              </p>
            </div>
            <Link
              to="/login"
              className="px-5 py-2.5 border border-primary text-primary hover:bg-primary hover:text-primary-foreground transition-colors font-sans text-xs tracking-[0.2em] uppercase rounded-sm shrink-0 text-center"
            >
              Sign In as Admin →
            </Link>
          </div>
        ) : (
          <div className="mt-12 bg-card/40 backdrop-blur-md border border-border p-6 md:p-8 rounded-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="font-serif text-2xl font-light text-foreground">
                  Accountant Verification History
                </h2>
                <p className="text-xs text-muted-foreground font-sans mt-1">
                  Synced with Simba Verify API and updated automatically via webhook.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {['ALL', 'PAID', 'PENDING_REVIEW', 'FAILED'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 text-[11px] font-sans uppercase tracking-wider border rounded-sm transition-colors ${
                      statusFilter === st
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
                <Button variant="outline" size="sm" onClick={fetchHistory} className="h-8 text-xs">
                  <RefreshCw className={`h-3.5 w-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
                </Button>
              </div>
            </div>

            {dbWarning && (
              <div className="mb-4 p-3 border border-amber-500/30 bg-amber-500/10 text-amber-500 text-xs font-sans rounded-sm">
                {dbWarning}
              </div>
            )}

            {remoteWarning && (
              <div className="mb-4 p-3 border border-red-500/30 bg-red-500/10 text-red-400 text-xs font-sans rounded-sm">
                {remoteWarning}
              </div>
            )}

            {historyLoading ? (
              <p className="text-xs text-muted-foreground font-sans uppercase tracking-widest py-6">
                Loading verification history...
              </p>
            ) : history.length === 0 ? (
              <p className="text-xs text-muted-foreground font-sans py-6">
                No payment verifications recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-sans">
                  <thead>
                    <tr className="border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground">
                      <th className="py-3 pr-4">Date</th>
                      <th className="py-3 pr-4">Target</th>
                      <th className="py-3 pr-4">Provider</th>
                      <th className="py-3 pr-4">Reference / Proof</th>
                      <th className="py-3 pr-4">Expected / Paid</th>
                      <th className="py-3 pr-4">Payer</th>
                      <th className="py-3 pr-4">Outcome</th>
                      <th className="py-3 pr-4">Proof</th>
                      <th className="py-3 pr-4">Reason</th>
                      <th className="py-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {history.map((item) => (
                      <tr key={`${item.source || 'local'}-${item.id}`} className="hover:bg-background/40 transition-colors">
                        <td className="py-3 pr-4 whitespace-nowrap text-muted-foreground">
                          {new Date(item.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {item.booking ? (
                            <Link
                              to={`/admin/booking/${item.booking.id}`}
                              className="text-primary hover:underline"
                            >
                              Booking #{item.booking.id}
                            </Link>
                          ) : item.collection ? (
                            <span>Collection #{item.collection.id}</span>
                          ) : (
                            <span>{item.orderReference || '—'}</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 uppercase font-medium">{item.bankId}</td>
                        <td className="py-3 pr-4 max-w-[180px] truncate" title={item.input}>
                          <span className="text-[10px] uppercase text-muted-foreground mr-1">
                            [{item.inputType}]
                          </span>
                          {item.input}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {Number(item.expectedAmount).toFixed(2)} /{' '}
                          {item.paidAmount !== null && item.paidAmount !== undefined
                            ? Number(item.paidAmount).toFixed(2)
                            : '—'}{' '}
                          {item.currency}
                        </td>
                        <td className="py-3 pr-4">{item.payerName || '—'}</td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 text-[10px] uppercase tracking-wider border rounded-sm ${
                              RESULT_BADGE_STYLES[item.status] || RESULT_BADGE_STYLES.PENDING_REVIEW
                            }`}
                          >
                            {formatResultCodeLabel(item.resultCode)}
                          </span>
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {item.proofUrl ? (
                            <a
                              href={`${BACKEND_URL}${item.proofUrl}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-primary hover:underline inline-flex items-center gap-1"
                            >
                              View <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 max-w-[220px] truncate text-muted-foreground" title={item.decisionReason || ''}>
                          {item.decisionReason || '—'}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2.5 text-[11px]"
                            onClick={() => setSelectedHistoryItem(item)}
                          >
                            Inspect
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Verification Detail Modal */}
        <Dialog
          open={Boolean(selectedHistoryItem)}
          onOpenChange={(open) => {
            if (!open) setSelectedHistoryItem(null);
          }}
        >
          <DialogContent className="sm:max-w-[520px]">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl font-light">
                Verification Details
              </DialogTitle>
              <DialogDescription className="text-xs font-sans">
                {selectedHistoryItem?.simbaVerificationId
                  ? `Simba ID: ${selectedHistoryItem.simbaVerificationId}`
                  : 'Verification record details'}
              </DialogDescription>
            </DialogHeader>
            {selectedHistoryItem && (
              <div className="space-y-4 text-xs font-sans py-2">
                <div className="grid grid-cols-2 gap-3 p-3 bg-muted/30 border border-border rounded-sm">
                  <div>
                    <span className="block text-[10px] uppercase text-muted-foreground">Status / Result</span>
                    <span className="font-semibold">{formatResultCodeLabel(selectedHistoryItem.resultCode)}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-muted-foreground">Bank / Wallet</span>
                    <span className="uppercase font-semibold">{selectedHistoryItem.bankId}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-muted-foreground">Expected Amount</span>
                    <span>{Number(selectedHistoryItem.expectedAmount).toFixed(2)} {selectedHistoryItem.currency || 'ETB'}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-muted-foreground">Paid Amount</span>
                    <span>
                      {selectedHistoryItem.paidAmount !== null && selectedHistoryItem.paidAmount !== undefined
                        ? `${Number(selectedHistoryItem.paidAmount).toFixed(2)} ${selectedHistoryItem.currency || 'ETB'}`
                        : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-muted-foreground">Payer</span>
                    <span>{selectedHistoryItem.payerName || '—'}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-muted-foreground">Receiver</span>
                    <span>{selectedHistoryItem.receiverName || '—'}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="block text-[10px] uppercase text-muted-foreground">Input / Reference</span>
                    <span className="break-all">{selectedHistoryItem.input}</span>
                  </div>
                  {selectedHistoryItem.decisionReason && (
                    <div className="col-span-2">
                      <span className="block text-[10px] uppercase text-muted-foreground">Decision Reason</span>
                      <span>{selectedHistoryItem.decisionReason}</span>
                    </div>
                  )}
                </div>

                {selectedHistoryItem.proofUrl && (
                  <div className="p-3 bg-muted/20 border border-border rounded-sm space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase text-muted-foreground">
                        Saved Receipt Resource ({selectedHistoryItem.proofFileName || 'Proof'})
                      </span>
                      <a
                        href={`${BACKEND_URL}${selectedHistoryItem.proofUrl}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline inline-flex items-center gap-1"
                      >
                        Open Full File <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    {/\.(jpg|jpeg|png|webp|gif)$/i.test(selectedHistoryItem.proofUrl) && (
                      <img
                        src={`${BACKEND_URL}${selectedHistoryItem.proofUrl}`}
                        alt="Saved payment proof"
                        className="max-h-56 w-full object-contain rounded border border-border/50 bg-black/20"
                      />
                    )}
                  </div>
                )}

                {(selectedHistoryItem.simbaVerificationId || selectedHistoryItem.id) && (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={refreshingDetail}
                      onClick={async () => {
                        const lookupId = selectedHistoryItem.simbaVerificationId || selectedHistoryItem.id;
                        setRefreshingDetail(true);
                        try {
                          const res = await API.get(`/payments/verifications/${encodeURIComponent(lookupId)}?refresh=true`);
                          if (res.data?.verification) {
                            setSelectedHistoryItem(res.data.verification);
                            fetchHistory();
                          }
                        } catch (err) {
                          console.error('Refresh failed:', err);
                        } finally {
                          setRefreshingDetail(false);
                        }
                      }}
                      className="text-xs gap-1.5"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${refreshingDetail ? 'animate-spin' : ''}`} />
                      {refreshingDetail ? 'Refreshing...' : 'Refresh from Simba Verify'}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
