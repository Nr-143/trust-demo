import { useEffect, useMemo, useState } from 'react';
import * as QRCodeModule from 'qrcode';
import {
  Check,
  Copy,
  ExternalLink,
  Heart,
  QrCode,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  MAX_DONATION_AMOUNT,
  MIN_DONATION_AMOUNT,
  NGO_DONATION_PURPOSE,
  NGO_PAYEE_NAME,
  NGO_UPI_ID,
  UPI_PRESET_AMOUNTS,
  buildUpiPaymentUri,
  isMobileDevice,
  isUpiIdConfigured,
  validateDonationAmount,
} from '../../config/upiConfig';
import { formatCurrency } from '../../utils/helpers';

const QRCode = QRCodeModule.default || QRCodeModule;

export default function UpiDonationModal({ isOpen, onClose }) {
  const [selectedPreset, setSelectedPreset] = useState(500);
  const [customAmount, setCustomAmount] = useState('500');
  const [isMobile, setIsMobile] = useState(false);
  const [showMobileQrFallback, setShowMobileQrFallback] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState('');
  const [copied, setCopied] = useState(false);

  const upiConfigured = isUpiIdConfigured();

  // Detect mobile vs desktop on open and resize
  useEffect(() => {
    if (!isOpen) return undefined;
    const updateDevice = () => setIsMobile(isMobileDevice());
    updateDevice();
    window.addEventListener('resize', updateDevice);
    return () => window.removeEventListener('resize', updateDevice);
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const amountValidation = useMemo(() => {
    if (customAmount.trim() === '') {
      return { valid: false, amount: 0, error: 'Please enter a donation amount.' };
    }
    return validateDonationAmount(customAmount);
  }, [customAmount]);

  const upiPaymentUri = useMemo(() => {
    if (!amountValidation.valid) return '';
    return buildUpiPaymentUri(amountValidation.amount);
  }, [amountValidation.valid, amountValidation.amount]);

  // Dynamically regenerate QR code whenever the validated UPI URI changes
  const shouldGenerateQr = isOpen && amountValidation.valid && (!isMobile || showMobileQrFallback);

  useEffect(() => {
    let active = true;
    if (!shouldGenerateQr || !upiPaymentUri) {
      setQrDataUrl('');
      setQrError('');
      return () => {
        active = false;
      };
    }

    QRCode.toDataURL(upiPaymentUri, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 240,
      color: { dark: '#173B2A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) {
          setQrDataUrl(url);
          setQrError('');
        }
      })
      .catch((err) => {
        console.error('[UpiDonationModal] QR generation failed:', err);
        if (active) {
          setQrDataUrl('');
          setQrError('Unable to generate QR code. You can copy the UPI ID below.');
        }
      });

    return () => {
      active = false;
    };
  }, [shouldGenerateQr, upiPaymentUri]);

  const handleSelectPreset = (amount) => {
    setSelectedPreset(amount);
    setCustomAmount(String(amount));
  };

  const handleCustomAmountChange = (event) => {
    const val = event.target.value;
    setCustomAmount(val);
    const num = Number(val);
    setSelectedPreset(UPI_PRESET_AMOUNTS.includes(num) ? num : null);
  };

  const handleCopyUpiId = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(NGO_UPI_ID);
      } else {
        const temp = document.createElement('textarea');
        temp.value = NGO_UPI_ID;
        temp.setAttribute('readonly', '');
        temp.style.position = 'absolute';
        temp.style.left = '-9999px';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch (err) {
      console.error('[UpiDonationModal] Copy failed:', err);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative bg-white rounded-3xl max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-stone-200 animate-fadeIn"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upi-donation-modal-title"
      >
        {/* Header */}
        <div className="relative shrink-0 bg-[#173B2A] text-white p-5 sm:p-6">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
            aria-label="Close donation modal"
          >
            <X size={18} />
          </button>

          <div className="flex items-center gap-2.5 mb-1.5 pr-10">
            <span className="p-1.5 rounded-xl bg-[#FF9800] text-[#173B2A]">
              <Heart size={16} className="fill-current" />
            </span>
            <span className="text-xs font-semibold text-[#FF9800] uppercase tracking-wider">
              Direct UPI Contribution
            </span>
          </div>

          <h2 id="upi-donation-modal-title" className="text-lg sm:text-2xl font-extrabold text-white pr-8">
            {NGO_PAYEE_NAME}
          </h2>
          <p className="text-xs text-white/80 mt-1 leading-relaxed">
            {NGO_DONATION_PURPOSE}
          </p>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {/* Amount Selection */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="upi-custom-amount"
                className="block text-xs font-bold text-stone-700 uppercase tracking-wider"
              >
                Select Donation Amount (INR)
              </label>
              {amountValidation.valid && (
                <span className="text-xs font-extrabold text-[#176B36]">
                  Selected: {formatCurrency(amountValidation.amount)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2 mb-2.5">
              {UPI_PRESET_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => handleSelectPreset(amt)}
                  className={`py-2.5 text-xs sm:text-sm font-bold rounded-xl border transition-all cursor-pointer ${
                    selectedPreset === amt
                      ? 'bg-[#176B36] text-white border-[#176B36] shadow-xs'
                      : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
                  }`}
                >
                  {formatCurrency(amt)}
                </button>
              ))}
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-stone-400">
                ₹
              </span>
              <input
                id="upi-custom-amount"
                type="number"
                inputMode="numeric"
                min={MIN_DONATION_AMOUNT}
                max={MAX_DONATION_AMOUNT}
                step="1"
                value={customAmount}
                onChange={handleCustomAmountChange}
                placeholder={`Enter custom amount (₹${MIN_DONATION_AMOUNT} – ₹1,00,000)`}
                className="w-full pl-8 pr-3.5 py-2.5 text-sm font-semibold text-stone-800 border border-stone-300 rounded-xl focus:ring-2 focus:ring-[#176B36]/30 focus:border-[#176B36] focus:outline-none"
                aria-invalid={!amountValidation.valid}
              />
            </div>

            {!amountValidation.valid && (
              <p role="alert" className="text-xs text-red-600 font-medium mt-1.5">
                {amountValidation.error}
              </p>
            )}
          </div>

          {/* Selected Summary Banner */}
          <div className="rounded-2xl bg-[#FAF8F2] border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                Paying To
              </p>
              <p className="text-sm font-bold text-[#173B2A]">{NGO_PAYEE_NAME}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                Donation Amount
              </p>
              <p className="text-xl font-extrabold text-[#176B36]">
                {amountValidation.valid ? formatCurrency(amountValidation.amount) : '—'}
              </p>
            </div>
          </div>

          {/* Placeholder warning if NGO UPI ID not yet replaced */}
          {!upiConfigured && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <strong>Configuration Notice:</strong> Placeholder UPI ID is currently active. Set{' '}
              <code className="font-mono font-semibold">VITE_NGO_UPI_ID</code> in{' '}
              <code className="font-mono">.env</code> (or update{' '}
              <code className="font-mono">src/config/upiConfig.js</code>) with the verified NGO UPI ID.
            </div>
          )}

          {/* Device-specific UPI Payment Section */}
          {isMobile ? (
            <div className="space-y-3">
              {amountValidation.valid ? (
                <a
                  href={upiPaymentUri}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-[#FF9800] hover:bg-amber-600 active:bg-amber-700 text-white font-bold text-sm shadow-sm transition-colors"
                >
                  <Smartphone size={18} />
                  <span>Pay with UPI ({formatCurrency(amountValidation.amount)})</span>
                  <ExternalLink size={15} />
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-stone-200 text-stone-500 font-bold text-sm cursor-not-allowed"
                >
                  <Smartphone size={18} />
                  <span>Enter a valid amount to Pay with UPI</span>
                </button>
              )}

              <p className="text-[11px] text-stone-500 text-center">
                Opens Google Pay, PhonePe, Paytm, or your installed UPI app to complete the transfer.
              </p>

              {/* Fallback QR Code toggle on mobile */}
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setShowMobileQrFallback((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B36] hover:text-[#173B2A] underline underline-offset-2 cursor-pointer"
                >
                  <QrCode size={14} />
                  <span>
                    {showMobileQrFallback
                      ? 'Hide QR Code'
                      : "UPI app didn't open? Show QR Code instead"}
                  </span>
                </button>
              </div>

              {showMobileQrFallback && amountValidation.valid && (
                <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 flex flex-col items-center text-center space-y-2.5">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt={`UPI QR code for ${formatCurrency(amountValidation.amount)} to ${NGO_PAYEE_NAME}`}
                      className="w-44 h-44 bg-white p-2 rounded-xl border border-stone-200 shadow-2xs"
                    />
                  )}
                  {qrError && (
                    <p role="alert" className="text-xs text-red-600">
                      {qrError}
                    </p>
                  )}
                  <p className="text-xs text-stone-600">
                    Scan this QR code using any UPI app on another device or save/scan from gallery.
                  </p>
                </div>
              )}
            </div>
          ) : (
            /* Desktop Flow: Dynamic QR Code beside NGO Name & Amount */
            <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4 sm:p-5">
              {amountValidation.valid ? (
                <div className="flex flex-col sm:flex-row items-center gap-5">
                  <div className="shrink-0 bg-white p-2.5 rounded-2xl border border-stone-200 shadow-2xs">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`UPI QR code for ${formatCurrency(amountValidation.amount)} to ${NGO_PAYEE_NAME}`}
                        className="w-44 h-44 object-contain"
                      />
                    ) : (
                      <div className="w-44 h-44 flex items-center justify-center text-xs text-stone-400">
                        Generating QR...
                      </div>
                    )}
                  </div>

                  <div className="flex-1 text-center sm:text-left space-y-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-[#173B2A]">
                      <QrCode size={13} />
                      <span>Dynamic UPI QR Code</span>
                    </span>

                    <div>
                      <p className="text-xs text-stone-500">Beneficiary</p>
                      <p className="text-sm font-bold text-[#173B2A]">{NGO_PAYEE_NAME}</p>
                    </div>

                    <div>
                      <p className="text-xs text-stone-500">Amount</p>
                      <p className="text-2xl font-extrabold text-[#176B36]">
                        {formatCurrency(amountValidation.amount)}
                      </p>
                    </div>

                    <p className="text-xs text-stone-700 font-medium leading-relaxed">
                      Scan this QR code using any UPI app on your mobile phone.
                    </p>
                    {qrError && (
                      <p role="alert" className="text-xs text-red-600">
                        {qrError}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-stone-500 text-center py-6">
                  Enter a valid amount between ₹{MIN_DONATION_AMOUNT} and ₹1,00,000 to generate the UPI QR code.
                </p>
              )}
            </div>
          )}

          {/* Copy UPI ID Box */}
          <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                Official UPI ID
              </p>
              <p className="text-xs sm:text-sm font-mono font-bold text-stone-800 truncate">
                {NGO_UPI_ID}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyUpiId}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold transition-colors cursor-pointer shrink-0"
              aria-label="Copy UPI ID"
            >
              {copied ? (
                <>
                  <Check size={14} className="text-[#176B36]" />
                  <span className="text-[#176B36]">Copied!</span>
                </>
              ) : (
                <>
                  <Copy size={14} />
                  <span>Copy UPI ID</span>
                </>
              )}
            </button>
          </div>

          {/* Payment Disclaimer */}
          <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-[11px] text-stone-600 flex items-start gap-2 leading-relaxed">
            <ShieldCheck size={15} className="text-[#176B36] shrink-0 mt-0.5" />
            <span>
              <strong>Payment Disclaimer:</strong> Payments are completed directly through your own UPI app. Please verify the recipient name ({NGO_PAYEE_NAME}) and amount before authorizing the transaction. This website does not store card/bank credentials or auto-confirm payment status.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
