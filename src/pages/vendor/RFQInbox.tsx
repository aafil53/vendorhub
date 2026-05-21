import { useState, useEffect } from 'react';
import {
  Search, FileText, Eye, MoreVertical, AlertCircle, Loader2, RefreshCw,
  Zap, Calendar, Building2, Package, ArrowRight, ShieldCheck, Mail,
  Sparkles, TrendingUp, Inbox,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { useSocket } from '@/hooks/useSocket';
import { BidResponseModal } from '@/components/bidding/BidResponseModal';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface ActiveRFQ {
  id: number;
  equipmentId: number;
  equipmentName: string;
  equipmentCategory: string | null;
  equipmentSpecs: string | null;
  clientName: string;
  clientEmail: string | null;
  status: 'open';
  createdAt: string;
  deadline: string | null;
  acceptedVendors: number[];
  myBid: {
    id: number;
    status: 'accepted' | 'declined';
    price: number;
    declineReason?: string | null;
  } | null;
}

interface DeclineReason {
  value: string;
  label: string;
}

const DECLINE_REASONS: DeclineReason[] = [
  { value: 'stock_unavailable', label: 'Stock unavailable' },
  { value: 'lead_time_incompatible', label: 'Lead time incompatible' },
  { value: 'pricing_not_feasible', label: 'Pricing not feasible' },
  { value: 'compliance_mismatch', label: 'Compliance/Certification mismatch' },
  { value: 'other', label: 'Other reason' },
];

// Maps availability dropdown tokens → real ISO date strings for the backend
const AVAILABILITY_DATE_MAP: Record<string, string> = {
  'immediate': new Date().toISOString().split('T')[0],
  '1-week':    new Date(Date.now() + 7  * 86400000).toISOString().split('T')[0],
  '2-weeks':   new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
  '3-weeks':   new Date(Date.now() + 21 * 86400000).toISOString().split('T')[0],
  '1-month':   new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
  'custom':    new Date().toISOString().split('T')[0],
};

function formatDeadlineCountdown(deadline: string | null): { text: string; status: 'urgent' | 'normal' | 'expired' } {
  if (!deadline) return { text: 'No deadline', status: 'normal' };

  const now = new Date();
  const deadlineDate = new Date(deadline);
  const diffMs = deadlineDate.getTime() - now.getTime();

  if (diffMs < 0) {
    return { text: 'Expired', status: 'expired' };
  }

  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays > 0) {
    return { 
      text: `${diffDays} day${diffDays > 1 ? 's' : ''} remaining`,
      status: diffDays <= 2 ? 'urgent' : 'normal'
    };
  }

  return { 
    text: `${diffHours} hour${diffHours > 1 ? 's' : ''} remaining`,
    status: 'urgent'
  };
}

function isNewToday(createdAt: string) {
  const created = new Date(createdAt);
  const now = new Date();
  return created.toDateString() === now.toDateString();
}

function StatusChip({ rfq }: { rfq: ActiveRFQ }) {
  // Show bid status if vendor has taken action
  if (rfq.myBid?.status === 'accepted') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-green-50 text-green-700 ring-1 ring-inset ring-green-200">
        <ShieldCheck className="w-3 h-3" /> Accepted
      </span>
    );
  }
  if (rfq.myBid?.status === 'declined') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-red-50 text-red-700 ring-1 ring-inset ring-red-200">
        Declined
      </span>
    );
  }

  // Show deadline status if no bid yet
  const c = formatDeadlineCountdown(rfq.deadline);
  if (c.status === 'expired') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-red-50 text-red-700 ring-1 ring-inset ring-red-200">
        Expired
      </span>
    );
  }
  if (c.status === 'urgent') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200">
        <AlertCircle className="w-3 h-3" /> Closing Soon
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Active
    </span>
  );
}

function KpiCard({ label, value, icon: Icon, tone }: {
  label: string; value: number; icon: any;
  tone: 'blue' | 'amber' | 'rose' | 'emerald';
}) {
  const tones: Record<string, string> = {
    blue: 'from-blue-500/10 to-blue-500/0 text-blue-600 ring-blue-100',
    amber:  'from-amber-500/10  to-amber-500/0  text-amber-600  ring-amber-100',
    rose:   'from-rose-500/10   to-rose-500/0   text-rose-600   ring-rose-100',
    emerald:'from-emerald-500/10 to-emerald-500/0 text-emerald-600 ring-emerald-100',
  };
  return (
    <div className="group relative overflow-hidden rounded-2xl bg-white ring-1 ring-gray-200/80 p-5 hover:ring-gray-300 transition-all">
      <div className={cn('absolute inset-0 bg-gradient-to-br opacity-60', tones[tone].split(' ').slice(0,2).join(' '))} />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">{label}</p>
          <p className="text-3xl font-bold text-gray-900 mt-2 tabular-nums">{value}</p>
        </div>
        <div className={cn('w-9 h-9 rounded-xl bg-white ring-1 flex items-center justify-center', tones[tone].split(' ').slice(2).join(' '))}>
          <Icon className="w-4.5 h-4.5" />
        </div>
      </div>
    </div>
  );
}

function RFQTableRow({ rfq, onOpenDetail, onDecline, onAccept, acceptingId }: {
  rfq: ActiveRFQ;
  onOpenDetail: (rfq: ActiveRFQ) => void;
  onDecline: (rfq: ActiveRFQ) => void;
  onAccept: (rfq: ActiveRFQ) => void;
  acceptingId: number | null;
}) {
  const countdown = formatDeadlineCountdown(rfq.deadline);
  const deadlineExpired = countdown.status === 'expired';
  const fresh = isNewToday(rfq.createdAt);
  const isAccepting = acceptingId === rfq.id;

  return (
    <tr className="border-b border-gray-100 hover:bg-gray-50/50 transition-colors">
      <td className="px-6 py-4">
        <span className="text-sm font-bold text-blue-600">
          RFQ-{String(rfq.id).padStart(4, '0')}
        </span>
      </td>
      <td className="px-6 py-4">
        <span className="text-sm text-gray-700">
          {new Date(rfq.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
        </span>
      </td>
      <td className="px-6 py-4">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-gray-900 truncate">{rfq.equipmentName}</h4>
          {rfq.equipmentCategory && (
            <p className="text-xs text-gray-500 truncate">{rfq.equipmentCategory}</p>
          )}
        </div>
      </td>
      <td className="px-6 py-4">
        <span className="text-sm text-gray-700">{rfq.clientName}</span>
      </td>
      <td className="px-6 py-4">
        <span className={cn(
          'text-sm font-medium',
          deadlineExpired ? 'text-red-700' :
            countdown.status === 'urgent' ? 'text-amber-700' : 'text-gray-700',
        )}>
          {countdown.text}
        </span>
      </td>
      <td className="px-6 py-4">
        <div className="flex items-center gap-2">
          {fresh && (
            <span className="inline-flex items-center px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded-full bg-blue-100 text-blue-700">
              New
            </span>
          )}
          <StatusChip rfq={rfq} />
        </div>
      </td>
      <td className="px-6 py-4">
        <div className="flex items-center gap-2">
          {!rfq.myBid || rfq.myBid.status === 'declined' ? (
            // No bid or declined - show Accept/Reject buttons
            <>
              <Button
                onClick={() => onAccept(rfq)}
                disabled={deadlineExpired || isAccepting}
                className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg"
              >
                {isAccepting ? (
                  <>
                    <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                    Accepting...
                  </>
                ) : (
                  'Accept'
                )}
              </Button>
              <Button
                onClick={() => onDecline(rfq)}
                disabled={deadlineExpired}
                variant="outline"
                className="px-3 py-1.5 text-xs font-semibold border-red-200 text-red-600 hover:bg-red-50 rounded-lg"
              >
                Reject
              </Button>
            </>
          ) : rfq.myBid.status === 'accepted' ? (
            // Accepted - show Submit Bid button
            <Button
              onClick={() => onOpenDetail(rfq)}
              disabled={deadlineExpired}
              className="px-3 py-1.5 text-xs font-semibold bg-green-600 hover:bg-green-700 text-white rounded-lg"
            >
              <Zap className="w-3 h-3 mr-1" />
              Submit Bid
            </Button>
          ) : null}
          <Button
            onClick={() => onOpenDetail(rfq)}
            disabled={deadlineExpired}
            className="px-3 py-1.5 text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg"
          >
            Open RFQ
          </Button>
        </div>
      </td>
    </tr>
  );
}

function RFQCardSkeleton() {
  return (
    <tr className="border-b border-gray-100">
      <td className="px-6 py-4"><Skeleton className="h-4 w-20" /></td>
      <td className="px-6 py-4"><Skeleton className="h-4 w-16" /></td>
      <td className="px-6 py-4"><Skeleton className="h-4 w-32" /></td>
      <td className="px-6 py-4"><Skeleton className="h-4 w-24" /></td>
      <td className="px-6 py-4"><Skeleton className="h-4 w-20" /></td>
      <td className="px-6 py-4"><Skeleton className="h-5 w-16 rounded-full" /></td>
      <td className="px-6 py-4 flex gap-2"><Skeleton className="h-8 w-16" /><Skeleton className="h-8 w-16" /></td>
    </tr>
  );
}

export default function RFQInbox() {
  const queryClient = useQueryClient();
  const { socket } = useSocket();

  const [search, setSearch] = useState('');
  const [filterDeadline, setFilterDeadline] = useState('all');
  const [selectedRFQ, setSelectedRFQ] = useState<ActiveRFQ | null>(null);
  const [bidModalOpen, setBidModalOpen] = useState(false);
  const [bidModalRFQ, setBidModalRFQ] = useState<{ id: number; equipmentName: string; clientName: string; clientEmail?: string; deadline?: string } | null>(null);
  const [showDeclineModal, setShowDeclineModal] = useState(false);
  const [declineRFQ, setDeclineRFQ] = useState<ActiveRFQ | null>(null);
  const [declineReasonValue, setDeclineReasonValue] = useState('');
  const [declineCustomReason, setDeclineCustomReason] = useState('');
  const [declineLoading, setDeclineLoading] = useState(false);
  const [acceptingRFQId, setAcceptingRFQId] = useState<number | null>(null);

  // Socket updates
  useEffect(() => {
    if (!socket) return;
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['vendor-rfqs'] });
    socket.on('notification:new', refresh);
    socket.on('rfq:expired', refresh);
    return () => {
      socket.off('notification:new', refresh);
      socket.off('rfq:expired', refresh);
    };
  }, [socket, queryClient]);

  // Fetch active RFQs
  const { data: rfqs = [], isLoading, isRefetching } = useQuery({
    queryKey: ['vendor-rfqs'],
    queryFn: async () => {
      const { data } = await api.get('/rfq/vendor-rfqs');
      return data as ActiveRFQ[];
    },
    refetchInterval: 30_000,
  });

  // Filter logic
  const filtered = rfqs.filter((rfq) => {
    const matchSearch =
      !search ||
      String(rfq.id).includes(search) ||
      rfq.equipmentName?.toLowerCase().includes(search.toLowerCase()) ||
      rfq.clientName?.toLowerCase().includes(search.toLowerCase());

    const countdown = formatDeadlineCountdown(rfq.deadline);
    let matchDeadline = true;
    if (filterDeadline === 'today') {
      matchDeadline = countdown.text.includes('hour');
    } else if (filterDeadline === 'week') {
      matchDeadline = countdown.text.includes('day') && countdown.status === 'normal';
    } else if (filterDeadline === 'urgent') {
      matchDeadline = countdown.status === 'urgent';
    }

    return matchSearch && matchDeadline;
  });

  const stats = {
    total: rfqs.length,
    urgent: rfqs.filter(r => formatDeadlineCountdown(r.deadline).status === 'urgent').length,
    active: rfqs.filter(r => formatDeadlineCountdown(r.deadline).status === 'normal').length,
    closingSoon: rfqs.filter(r => {
      if (!r.deadline) return false;
      const diff = new Date(r.deadline).getTime() - Date.now();
      return diff > 0 && diff <= 3 * 86400000;
    }).length,
    newToday: rfqs.filter(r => isNewToday(r.createdAt)).length,
  };

  // Handle accept
  const handleAccept = async (rfq: ActiveRFQ) => {
    setAcceptingRFQId(rfq.id);
    try {
      await api.post(`/bids/new/accept`, {
        rfqId: rfq.id,
      });

      toast.success(`RFQ accepted successfully`);
      queryClient.invalidateQueries({ queryKey: ['vendor-rfqs'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to accept RFQ');
    } finally {
      setAcceptingRFQId(null);
    }
  };

  // Handle decline
  const handleDecline = async () => {
    if (!declineRFQ) return;

    setDeclineLoading(true);
    try {
      const reason = declineReasonValue === 'other' ? declineCustomReason : declineReasonValue;
      if (!reason) {
        toast.error('Please select or enter a decline reason');
        setDeclineLoading(false);
        return;
      }

      // ✅ /bids/new/decline is correct — backend treats "new" as :id param
      // and creates a fresh decline bid when id === 'new'
      await api.post(`/bids/new/decline`, {
        rfqId: declineRFQ.id,
        declineReason: reason,
      });

      toast.success(`RFQ declined successfully`);
      setShowDeclineModal(false);
      setDeclineRFQ(null);
      setDeclineReasonValue('');
      setDeclineCustomReason('');
      
      queryClient.invalidateQueries({ queryKey: ['vendor-rfqs'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to decline RFQ');
    } finally {
      setDeclineLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto">
      {/* Premium Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-gray-900 via-gray-900 to-indigo-950 p-6 sm:p-8 ring-1 ring-gray-900/5">
        <div
          className="absolute inset-0 opacity-[0.15] pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.6) 1px, transparent 0)',
            backgroundSize: '24px 24px',
          }}
        />
        <div className="absolute -top-24 -right-24 w-80 h-80 bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative flex items-start justify-between flex-wrap gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 ring-1 ring-white/15 backdrop-blur">
              <Sparkles className="w-3 h-3 text-blue-300" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-100">RFQ Inbox</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white mt-3 tracking-tight">
              Active Opportunities
            </h1>
            <p className="text-sm text-gray-300 mt-1.5 max-w-xl">
              Open RFQ invitations from verified buyers. Respond fast to win more contracts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 ring-1 ring-white/15 backdrop-blur">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              <span className="text-xs font-medium text-white">Verified Buyers</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 bg-white/10 border-white/20 text-white hover:bg-white/20 hover:text-white backdrop-blur"
              onClick={() => queryClient.invalidateQueries({ queryKey: ['vendor-rfqs'] })}
              disabled={isRefetching}
            >
              <RefreshCw className={cn('w-3.5 h-3.5', isRefetching && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiCard label="Open RFQs"     value={stats.total}       icon={Inbox}       tone="blue" />
        <KpiCard label="Urgent"        value={stats.urgent}      icon={AlertCircle} tone="rose" />
        <KpiCard label="Closing Soon"  value={stats.closingSoon} icon={Calendar}    tone="amber" />
        <KpiCard label="New Today"     value={stats.newToday}    icon={TrendingUp}  tone="emerald" />
      </div>

      {/* Filters & Search */}
      <div className="rounded-2xl bg-white ring-1 ring-gray-200/80 p-3 sm:p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search RFQ ID, equipment, or buyer…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search RFQs"
            className="w-full pl-10 pr-4 h-10 text-sm bg-gray-50 border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:border-transparent transition"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { v: 'all',    label: 'All' },
            { v: 'urgent', label: 'Urgent' },
            { v: 'week',   label: 'This Week' },
            { v: 'today',  label: 'Today' },
          ].map(opt => (
            <button
              key={opt.v}
              onClick={() => setFilterDeadline(opt.v)}
              className={cn(
                'px-3 h-9 text-xs font-semibold rounded-full ring-1 transition',
                filterDeadline === opt.v
                  ? 'bg-gray-900 text-white ring-gray-900'
                  : 'bg-white text-gray-700 ring-gray-200 hover:ring-gray-300 hover:bg-gray-50',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* RFQ Table */}
      {isLoading ? (
        <div className="rounded-2xl bg-white ring-1 ring-gray-200/80 overflow-hidden">
          <table className="w-full">
            <thead className="border-b border-gray-200">
              <tr className="bg-gray-50">
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">RFQ ID</th>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">DATE</th>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">TITLE</th>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">BUYER</th>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">DEADLINE</th>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">STATUS</th>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {[...Array(6)].map((_, i) => <RFQCardSkeleton key={i} />)}
            </tbody>
          </table>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white ring-1 ring-gray-200/80 py-20 px-6 text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-indigo-50 to-indigo-100 flex items-center justify-center mb-5">
            <FileText className="w-7 h-7 text-indigo-500" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-1.5">
            {rfqs.length === 0 ? 'No active RFQs yet' : 'No RFQs match your filters'}
          </h3>
          <p className="text-sm text-gray-500 max-w-sm mx-auto">
            {rfqs.length === 0
              ? "We'll notify you the moment a buyer sends a matching invitation."
              : 'Try adjusting your search or selecting a different filter.'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white ring-1 ring-gray-200/80 overflow-hidden">
          <table className="w-full">
            <thead className="border-b border-gray-200">
              <tr className="bg-gray-50">
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">RFQ ID</th>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">DATE</th>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">TITLE</th>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">BUYER</th>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">DEADLINE</th>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">STATUS</th>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((rfq) => (
                <RFQTableRow
                  key={rfq.id}
                  rfq={rfq}
                  onOpenDetail={setSelectedRFQ}
                  onDecline={(r) => {
                    setDeclineRFQ(r);
                    setShowDeclineModal(true);
                  }}
                  onAccept={handleAccept}
                  acceptingId={acceptingRFQId}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* RFQ Detail Dialog */}
      <Dialog open={!!selectedRFQ} onOpenChange={(open) => !open && setSelectedRFQ(null)}>
        <DialogContent className="sm:max-w-xl p-0 overflow-hidden gap-0">
          {selectedRFQ && (
            <>
              {/* Top banner */}
              <div className="relative px-6 pt-6 pb-5 bg-gradient-to-br from-indigo-50 via-white to-white border-b border-gray-100">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold tracking-wider text-indigo-600">
                      RFQ-{String(selectedRFQ.id).padStart(4, '0')}
                    </span>
                    <span className="w-1 h-1 rounded-full bg-gray-300" />
                    <span className="text-[11px] font-medium text-gray-500">
                      Posted {new Date(selectedRFQ.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </span>
                  </div>
                  <StatusChip rfq={selectedRFQ} />
                </div>
                <DialogHeader className="mt-3">
                  <DialogTitle className="text-2xl font-bold tracking-tight text-gray-900">
                    {selectedRFQ.equipmentName}
                  </DialogTitle>
                </DialogHeader>
                {selectedRFQ.equipmentCategory && (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-gray-500">
                    <Package className="w-3.5 h-3.5" />
                    {selectedRFQ.equipmentCategory}
                  </p>
                )}
              </div>

              <div className="px-6 py-5 space-y-4 max-h-[55vh] overflow-y-auto">
                {selectedRFQ.equipmentSpecs && (
                  <section className="rounded-xl ring-1 ring-gray-200/80 p-4">
                    <h4 className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                      Specifications
                    </h4>
                    <p className="text-sm text-gray-700 leading-relaxed">{selectedRFQ.equipmentSpecs}</p>
                  </section>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <section className="rounded-xl ring-1 ring-gray-200/80 p-4">
                    <h4 className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1">
                      <Building2 className="w-3 h-3" /> Buyer
                    </h4>
                    <p className="text-sm font-semibold text-gray-900">{selectedRFQ.clientName}</p>
                    {selectedRFQ.clientEmail && (
                      <p className="text-xs text-gray-500 mt-1 flex items-center gap-1 truncate">
                        <Mail className="w-3 h-3" /> {selectedRFQ.clientEmail}
                      </p>
                    )}
                  </section>
                  <section className="rounded-xl ring-1 ring-gray-200/80 p-4">
                    <h4 className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Deadline
                    </h4>
                    <p className="text-sm font-semibold text-gray-900">
                      {formatDeadlineCountdown(selectedRFQ.deadline).text}
                    </p>
                    {selectedRFQ.deadline && (
                      <p className="text-xs text-gray-500 mt-1">
                        {new Date(selectedRFQ.deadline).toLocaleDateString('en-GB', {
                          day: '2-digit', month: 'short', year: 'numeric',
                          hour: '2-digit', minute: '2-digit',
                        })}
                      </p>
                    )}
                  </section>
                </div>

                <div className="rounded-xl bg-emerald-50/60 ring-1 ring-emerald-100 p-3 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
                  <p className="text-xs text-emerald-900 leading-relaxed">
                    Verified buyer. Your bid is private and shared only with this buyer.
                  </p>
                </div>
              </div>

              <DialogFooter className="px-6 py-4 bg-gray-50/70 border-t border-gray-100 gap-2 sm:gap-2">
                <Button variant="outline" onClick={() => setSelectedRFQ(null)} className="border-gray-200">
                  Close
                </Button>
                <Button
                  className="bg-blue-600 hover:bg-blue-700 text-white gap-2 font-semibold shadow-sm shadow-blue-600/20"
                  onClick={() => {
                if (selectedRFQ) {
                  setBidModalRFQ({
                    id: selectedRFQ.id,
                    equipmentName: selectedRFQ.equipmentName,
                    clientName: selectedRFQ.clientName,
                    clientEmail: selectedRFQ.clientEmail || undefined,
                    deadline: selectedRFQ.deadline || undefined,
                  });
                  setBidModalOpen(true);
                  setSelectedRFQ(null);
                }
                  }}
                >
                  <Zap className="w-4 h-4" />
                  Start Bidding
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Decline Modal */}
      <Dialog open={showDeclineModal} onOpenChange={setShowDeclineModal}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Decline RFQ</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <p className="text-sm font-semibold text-gray-700 mb-2">
                {declineRFQ?.equipmentName}
              </p>
              <p className="text-xs text-gray-500">
                RFQ-{declineRFQ && String(declineRFQ.id).padStart(4, '0')}
              </p>
            </div>

            <div>
              <label className="text-sm font-semibold text-gray-700 mb-2 block">
                Reason for declining
              </label>
              <Select value={declineReasonValue} onValueChange={setDeclineReasonValue}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a reason" />
                </SelectTrigger>
                <SelectContent>
                  {DECLINE_REASONS.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {declineReasonValue === 'other' && (
              <div>
                <label className="text-sm font-semibold text-gray-700 mb-2 block">
                  Please specify
                </label>
                <textarea
                  value={declineCustomReason}
                  onChange={(e) => setDeclineCustomReason(e.target.value)}
                  placeholder="Enter your reason…"
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  rows={3}
                />
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setShowDeclineModal(false)}
              disabled={declineLoading}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDecline}
              disabled={declineLoading}
            >
              {declineLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Decline RFQ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bid Modal */}
      <BidResponseModal
        open={bidModalOpen}
        rfq={bidModalRFQ}
        onClose={() => {
          setBidModalOpen(false);
          setBidModalRFQ(null);
          queryClient.invalidateQueries({ queryKey: ['vendor-rfqs'] });
        }}
        onSubmit={async (data) => {
          if (!bidModalRFQ) return;
          // ✅ FIXED: was '/bids/new/submit' → correct route is '/bids/submit'
          // ✅ FIXED: was FormData + multipart → backend uses req.body (plain JSON)
          // ✅ FIXED: map availability token (e.g. "1-week") → real ISO date for DB
          await api.post('/bids/submit', {
            rfqId:        bidModalRFQ.id,
            price:        data.price ?? 0,
            availability: AVAILABILITY_DATE_MAP[data.availability] ?? data.availability,
            certFile:     null,
          });
          queryClient.invalidateQueries({ queryKey: ['vendor-rfqs'] });
        }}
        onSaveDraft={async (data) => {
          if (!bidModalRFQ) return;
          // ✅ FIXED: was '/bids/new/draft' → correct route is '/bids/draft'
          // ✅ FIXED: was FormData + multipart → backend uses req.body (plain JSON)
          // ✅ FIXED: map availability token → real ISO date for DB
          await api.post('/bids/draft', {
            rfqId:        bidModalRFQ.id,
            price:        data.price ?? 0,
            availability: AVAILABILITY_DATE_MAP[data.availability] ?? data.availability,
            certFile:     null,
          });
        }}
      />
    </div>
  );
}