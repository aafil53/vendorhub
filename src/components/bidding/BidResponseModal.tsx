import { useState, useEffect } from 'react';
import {
  Loader2, Check, Upload, ArrowLeft, ShieldCheck, Clock,
  Building2, Mail, Package, ArrowRight, Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface RFQDetails {
  id: number;
  equipmentName: string;
  clientName: string;
  clientEmail?: string;
  deadline?: string;
}

interface BidData {
  price: number | null;
  availability: string;
  certFile: File | null;
  termsConfirmed: boolean;
}

// ── Completeness Checklist ─────────────────────────────────────────────────────

interface CompletenessChecklistProps {
  bidData: BidData;
}

function CompletenessChecklist({ bidData }: CompletenessChecklistProps) {
  const items = [
    { key: 'price',        label: 'Price entered',        done: bidData.price !== null && bidData.price > 0 },
    { key: 'availability', label: 'Availability selected', done: !!bidData.availability },
    { key: 'cert',         label: 'Certification uploaded', done: !!bidData.certFile },
    { key: 'terms',        label: 'Terms confirmed',       done: bidData.termsConfirmed },
  ];

  const completedCount  = items.filter(i => i.done).length;
  const progressPercent = Math.round((completedCount / items.length) * 100);

  return (
    <div className="space-y-3">
      <div>
        <h4 className="text-sm font-bold text-gray-900 mb-2">Bid Response Checklist</h4>
        <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
          <div
            className="bg-indigo-600 h-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <p className="text-xs text-gray-500 mt-1">{completedCount}/{items.length} complete</p>
      </div>

      <div className="space-y-2">
        {items.map(item => (
          <div
            key={item.key}
            className={cn(
              'flex items-center gap-2 p-2.5 rounded-lg transition-colors',
              item.done
                ? 'bg-green-50 border border-green-200'
                : 'bg-gray-50 border border-gray-200',
            )}
          >
            {item.done ? (
              <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
            ) : (
              <div className="w-4 h-4 rounded border border-gray-300 flex-shrink-0" />
            )}
            <span className={cn(
              'text-sm font-medium',
              item.done ? 'text-green-700' : 'text-gray-600',
            )}>
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Modal ──────────────────────────────────────────────────────────────────────

interface BidResponseModalProps {
  open: boolean;
  rfq: RFQDetails | null;
  draftBidData?: Partial<BidData>;
  onClose: () => void;
  onSubmit: (data: BidData) => Promise<void>;
  onSaveDraft: (data: BidData) => Promise<void>;
}

export function BidResponseModal({
  open,
  rfq,
  draftBidData,
  onClose,
  onSubmit,
  onSaveDraft,
}: BidResponseModalProps) {
  const [step, setStep]           = useState<'accept' | 'bid'>('accept');
  const [submitting, setSubmitting] = useState(false);
  const [saving, setSaving]       = useState(false);
  const [certFileName, setCertFileName] = useState<string | null>(
    draftBidData?.certFile instanceof File ? draftBidData.certFile.name : null,
  );

  const [bidData, setBidData] = useState<BidData>({
    price:          draftBidData?.price          ?? null,
    availability:   draftBidData?.availability   ?? '',
    certFile:       draftBidData?.certFile       ?? null,
    termsConfirmed: draftBidData?.termsConfirmed ?? false,
  });

  // Reset every time the modal is opened (or the RFQ changes)
  useEffect(() => {
    if (open) {
      setStep('accept');
      setSubmitting(false);
      setSaving(false);
      if (!draftBidData) {
        setBidData({ price: null, availability: '', certFile: null, termsConfirmed: false });
        setCertFileName(null);
      }
    }
  }, [open, rfq]); // intentionally omit draftBidData to avoid loop

  // ── Derived ────────────────────────────────────────────────────────────────

  const isComplete =
    bidData.price !== null &&
    bidData.price > 0 &&
    !!bidData.availability &&
    bidData.termsConfirmed;

  // ── Handlers ───────────────────────────────────────────────────────────────

  /** Step 1 → Step 2. No API call — acceptance is recorded on bid submit. */
  const handleAccept = () => setStep('bid');

  const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setBidData(prev => ({ ...prev, price: raw === '' ? null : parseFloat(raw) }));
  };

  const handleAvailabilityChange = (value: string) => {
    setBidData(prev => ({ ...prev, availability: value }));
  };

  const handleCertFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('File size must be less than 5MB');
      return;
    }
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'application/msword',
                     'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!allowed.includes(file.type)) {
      toast.error('Only PDF, JPG, PNG, and DOC files are allowed');
      return;
    }

    setBidData(prev => ({ ...prev, certFile: file }));
    setCertFileName(file.name);
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      await onSaveDraft({
        ...bidData,
        price:        bidData.price ?? 0,           // never send null to FormData
        availability: bidData.availability || 'immediate',
      });
      toast.success('Bid saved as draft');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || 'Failed to save draft');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    if (!isComplete) {
      toast.error('Please complete all required fields and confirm terms');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(bidData);
      toast.success('Bid submitted successfully to the buyer!');
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || 'Failed to submit bid');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  if (!rfq) return null;

  const formattedDeadline = rfq.deadline
    ? new Date(rfq.deadline).toLocaleDateString('en-GB', {
        day: '2-digit', month: 'short', year: 'numeric',
      })
    : null;

  return (
    <Dialog open={open} onOpenChange={(newOpen) => !newOpen && onClose()}>
      <DialogContent className={cn(
        step === 'accept' ? 'sm:max-w-lg p-0 gap-0 overflow-hidden max-h-[92vh]' :
          'sm:max-w-2xl max-h-[90vh] overflow-y-auto',
      )}>
        {step === 'bid' && (
          <DialogHeader>
            <DialogTitle>
              Submit Bid
              <p className="text-sm text-gray-500 font-normal mt-1">
                RFQ-{String(rfq.id).padStart(4, '0')} • {rfq.equipmentName}
              </p>
            </DialogTitle>
          </DialogHeader>
        )}

        {/* ── STEP 1: Accept ── */}
        {step === 'accept' && (
          <div className="flex flex-col max-h-[92vh]">
            {/* Premium header banner */}
            <div className="relative px-6 pt-6 pb-5 bg-gradient-to-br from-indigo-50 via-white to-white border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold tracking-wider uppercase">
                  <Sparkles className="w-3 h-3" /> Invitation
                </span>
                <span className="text-[11px] font-bold tracking-wider text-gray-500">
                  RFQ-{String(rfq.id).padStart(4, '0')}
                </span>
              </div>
              <DialogHeader className="mt-3">
                <DialogTitle className="text-2xl font-bold tracking-tight text-gray-900">
                  Accept RFQ Invitation
                </DialogTitle>
              </DialogHeader>
              <p className="text-sm text-gray-600 mt-1.5">
                Confirm interest in this opportunity to unlock the bid form.
              </p>
            </div>

            {/* Scrollable body */}
            <div className="px-6 py-5 space-y-4 overflow-y-auto">
              {/* Equipment card */}
              <section className="rounded-xl ring-1 ring-gray-200/80 p-4">
                <h4 className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5 flex items-center gap-1">
                  <Package className="w-3 h-3" /> Equipment
                </h4>
                <p className="text-lg font-bold text-gray-900 leading-tight">{rfq.equipmentName}</p>
              </section>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <section className="rounded-xl ring-1 ring-gray-200/80 p-4">
                  <h4 className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1">
                    <Building2 className="w-3 h-3" /> Buyer
                  </h4>
                  <p className="text-sm font-semibold text-gray-900 truncate">{rfq.clientName}</p>
                  {rfq.clientEmail && (
                    <p className="text-xs text-gray-500 mt-1 flex items-center gap-1 truncate">
                      <Mail className="w-3 h-3" /> {rfq.clientEmail}
                    </p>
                  )}
                </section>
                <section className="rounded-xl ring-1 ring-gray-200/80 p-4">
                  <h4 className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Deadline
                  </h4>
                  <p className="text-sm font-semibold text-gray-900">
                    {formattedDeadline ?? 'No deadline'}
                  </p>
                </section>
              </div>

              {/* Trust */}
              <div className="rounded-xl bg-emerald-50/60 ring-1 ring-emerald-100 p-3.5 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-emerald-900">Your bid stays private</p>
                  <p className="text-xs text-emerald-800/80 mt-0.5 leading-relaxed">
                    Pricing and certifications are visible only to this buyer. No commitment yet — you'll
                    review details before submitting.
                  </p>
                </div>
              </div>
            </div>

            {/* Sticky footer */}
            <DialogFooter className="px-6 py-4 bg-gray-50/70 border-t border-gray-100 gap-2 sm:gap-2">
              <Button variant="outline" onClick={onClose} className="border-gray-200">
                Not now
              </Button>
              <Button
                onClick={handleAccept}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 font-semibold shadow-sm shadow-emerald-600/20"
              >
                Accept &amp; Continue
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* ── STEP 2: Bid Form ── */}
        {step === 'bid' && (
          <div className="space-y-4">
            {/* Back */}
            <button
              onClick={() => setStep('accept')}
              className="flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

              {/* Left: Checklist */}
              <div className="md:col-span-1">
                <CompletenessChecklist bidData={bidData} />
              </div>

              {/* Right: Form */}
              <div className="md:col-span-2 space-y-4">

                {/* RFQ recap */}
                <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg space-y-1.5">
                  <p className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">RFQ Details</p>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-indigo-600 font-medium">Buyer</p>
                      <p className="font-semibold text-gray-900">{rfq.clientName}</p>
                    </div>
                    {formattedDeadline && (
                      <div>
                        <p className="text-xs text-indigo-600 font-medium">Deadline</p>
                        <p className="font-semibold text-gray-900">{formattedDeadline}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Price */}
                <div>
                  <Label htmlFor="price" className="text-sm font-semibold text-gray-700">
                    Price <span className="text-red-500">*</span>
                  </Label>
                  <div className="relative mt-1.5">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 font-semibold">$</span>
                    <Input
                      id="price"
                      type="number"
                      placeholder="0.00"
                      value={bidData.price ?? ''}
                      onChange={handlePriceChange}
                      className="pl-7 text-lg font-semibold"
                      min="0"
                      step="0.01"
                    />
                  </div>
                </div>

                {/* Availability */}
                <div>
                  <Label htmlFor="availability" className="text-sm font-semibold text-gray-700">
                    Availability <span className="text-red-500">*</span>
                  </Label>
                  <Select value={bidData.availability} onValueChange={handleAvailabilityChange}>
                    <SelectTrigger id="availability" className="mt-1.5">
                      <SelectValue placeholder="Select availability" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="immediate">Immediate</SelectItem>
                      <SelectItem value="1-week">1 week</SelectItem>
                      <SelectItem value="2-weeks">2 weeks</SelectItem>
                      <SelectItem value="3-weeks">3 weeks</SelectItem>
                      <SelectItem value="1-month">1 month</SelectItem>
                      <SelectItem value="custom">Custom</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Certification upload */}
                <div>
                  <Label htmlFor="cert" className="text-sm font-semibold text-gray-700">
                    Certification Document
                  </Label>
                  <div
                    className="mt-1.5 border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-indigo-500 transition-colors cursor-pointer"
                    onClick={() => document.getElementById('cert-input')?.click()}
                  >
                    <Upload className="w-6 h-6 text-gray-400 mx-auto mb-2" />
                    {certFileName ? (
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{certFileName}</p>
                        <p className="text-xs text-gray-500 mt-1">Click to replace</p>
                      </div>
                    ) : (
                      <div>
                        <p className="text-sm font-semibold text-gray-700">Drag &amp; drop or click to upload</p>
                        <p className="text-xs text-gray-500 mt-1">PDF, JPG, PNG, DOC (max 5MB)</p>
                      </div>
                    )}
                    <input
                      id="cert-input"
                      type="file"
                      hidden
                      onChange={handleCertFileChange}
                      accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                    />
                  </div>
                </div>

                {/* Terms */}
                <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                  <input
                    type="checkbox"
                    id="terms"
                    checked={bidData.termsConfirmed}
                    onChange={(e) =>
                      setBidData(prev => ({ ...prev, termsConfirmed: e.target.checked }))
                    }
                    className="mt-0.5 w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <label htmlFor="terms" className="text-sm text-gray-700">
                    I confirm this bid is valid for{' '}
                    <span className="font-semibold">30 days</span> and accept the standard terms and
                    conditions.
                    <span className="text-red-500 ml-0.5">*</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Footer */}
            <DialogFooter className="gap-2 pt-4">
              <Button
                variant="outline"
                onClick={onClose}
                disabled={submitting || saving}
              >
                Cancel
              </Button>
              <Button
                variant="secondary"
                onClick={handleSaveDraft}
                disabled={submitting || saving}
              >
                {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Save Draft
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={!isComplete || submitting || saving}
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Submit Bid to Buyer
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}