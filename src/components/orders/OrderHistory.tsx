'use client';

import { useState } from 'react';
import {
  Package, Clock, CheckCircle2, DollarSign,
  Loader2, CheckCheck, Ban, FileText,
  CircleDot, Lock, ChevronDown, ChevronUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/lib/api';
import { jwtDecode } from 'jwt-decode';
import { InvoiceModal } from '@/components/invoices/InvoiceModal';

// ─── Types ───────────────────────────────────────────────────────────────────

interface Order {
  id: number;
  status: 'pending' | 'completed' | 'cancelled';
  contractStage: ContractStage; // returned by backend
  createdAt: string;
  invoice?: { id: number } | null;
  poDetails?: { poNumber?: string };
  bid?: {
    price?: number;
    rfq?: { equipment?: { name?: string } };
    vendor?: { companyName?: string; user?: { name?: string } };
  };
}

type ContractStage =
  | 'awarded'
  | 'contract_generated'
  | 'vendor_accepted'
  | 'work_in_progress'
  | 'deliverables_submitted'
  | 'client_approved'
  | 'invoice_submitted'
  | 'finance_approved'
  | 'payment_released'
  | 'contract_closed';

// ─── Constants ───────────────────────────────────────────────────────────────

const STAGES: { key: ContractStage; label: string }[] = [
  { key: 'awarded',                label: 'Awarded'               },
  { key: 'contract_generated',     label: 'Contract Generated'    },
  { key: 'vendor_accepted',        label: 'Vendor Accepted'       },
  { key: 'work_in_progress',       label: 'Work In Progress'      },
  { key: 'deliverables_submitted', label: 'Deliverables Submitted'},
  { key: 'client_approved',        label: 'Client Approved'       },
  { key: 'invoice_submitted',      label: 'Invoice Submitted'     },
  { key: 'finance_approved',       label: 'Finance Approved'      },
  { key: 'payment_released',       label: 'Payment Released'      },
  { key: 'contract_closed',        label: 'Contract Closed'       },
];

const STAGE_INDEX: Record<ContractStage, number> = Object.fromEntries(
  STAGES.map((s, i) => [s.key, i])
) as Record<ContractStage, number>;

// Stages that must be complete before payment is allowed
const PAYMENT_UNLOCK_STAGE: ContractStage = 'finance_approved';

const ORDER_STATUS_MAP = {
  pending:   { label: 'Pending',   dot: 'bg-amber-400',   text: 'text-amber-700',   bg: 'bg-amber-50'   },
  completed: { label: 'Completed', dot: 'bg-emerald-500', text: 'text-emerald-700', bg: 'bg-emerald-50' },
  cancelled: { label: 'Cancelled', dot: 'bg-red-400',     text: 'text-red-700',     bg: 'bg-red-50'     },
} as const;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getUserRole(): string {
  try {
    const token = localStorage.getItem('token');
    if (!token) return 'client';
    const decoded: any = jwtDecode(token);
    return decoded.role || 'client';
  } catch {
    return 'client';
  }
}

function getStageIndex(order: Order): number {
  // Use contractStage from backend if present
  if (order.contractStage && order.contractStage in STAGE_INDEX) {
    return STAGE_INDEX[order.contractStage];
  }
  // Fallback: infer from order.status
  if (order.status === 'completed') return STAGE_INDEX['contract_closed'];
  if (order.status === 'cancelled') return STAGE_INDEX['awarded'];
  return STAGE_INDEX['work_in_progress'];
}

function getPaymentReadiness(order: Order) {
  const stageIdx   = getStageIndex(order);
  const unlockIdx  = STAGE_INDEX[PAYMENT_UNLOCK_STAGE];
  const stagesMet  = stageIdx >= unlockIdx;
  const hasInvoice = !!order.invoice;
  return {
    stagesMet,
    hasInvoice,
    canRelease: stagesMet && hasInvoice,
    reason: !stagesMet
      ? `${unlockIdx - stageIdx} stage(s) remaining`
      : !hasInvoice
      ? 'Invoice not yet submitted'
      : 'Ready to release',
  };
}

// ─── Sub-component: Contract Stage Tracker ───────────────────────────────────

function StageTracker({ order }: { order: Order }) {
  const [expanded, setExpanded] = useState(false);
  const currentIdx   = getStageIndex(order);
  const progress     = Math.round(((currentIdx + 1) / STAGES.length) * 100);
  const currentStage = STAGES[currentIdx];
  const payment      = getPaymentReadiness(order);

  if (order.status === 'cancelled') {
    return <span className="text-[12px] text-slate-300">Cancelled</span>;
  }

  return (
    <div className="space-y-2 min-w-[260px]">
      {/* Summary row */}
      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span className="font-semibold text-slate-700">{currentStage.label}</span>
        <span>{progress}%</span>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-500',
            progress === 100 ? 'bg-emerald-500' : 'bg-blue-500'
          )}
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Payment eligibility pill */}
      <div className={cn(
        'inline-flex items-center gap-1 text-[11px] rounded-md px-2 py-0.5 font-medium',
        payment.canRelease
          ? 'bg-emerald-50 text-emerald-700'
          : 'bg-slate-50 text-slate-500'
      )}>
        {payment.canRelease
          ? <CircleDot className="h-3 w-3" />
          : <Lock className="h-3 w-3" />
        }
        {payment.reason}
      </div>

      {/* Expand/collapse stage dots */}
      <button
        onClick={() => setExpanded(v => !v)}
        className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-blue-600 transition-colors"
      >
        {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        {expanded ? 'Hide stages' : 'View all stages'}
      </button>

      {expanded && (
        <ol className="space-y-1 pt-1">
          {STAGES.map((stage, idx) => {
            const done    = idx < currentIdx;
            const active  = idx === currentIdx;
            const locked  = idx > currentIdx;
            return (
              <li key={stage.key} className="flex items-center gap-2">
                <span className={cn(
                  'h-2 w-2 rounded-full shrink-0',
                  done   && 'bg-emerald-500',
                  active && 'bg-blue-500 ring-2 ring-blue-200',
                  locked && 'bg-slate-200',
                )} />
                <span className={cn(
                  'text-[11px]',
                  done   && 'text-slate-400 line-through',
                  active && 'text-blue-700 font-semibold',
                  locked && 'text-slate-300',
                )}>
                  {stage.label}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function OrderHistory() {
  const queryClient = useQueryClient();
  const userRole    = getUserRole();

  const [invoiceOrderId,     setInvoiceOrderId]     = useState<number | null>(null);
  const [invoiceOrderStatus, setInvoiceOrderStatus] = useState<string>('');

  const openInvoice  = (order: Order) => { setInvoiceOrderId(order.id); setInvoiceOrderStatus(order.status); };
  const closeInvoice = ()             => { setInvoiceOrderId(null); setInvoiceOrderStatus(''); };

  const { data: orders = [], isLoading } = useQuery<Order[]>({
    queryKey: ['orders'],
    queryFn: async () => {
      const { data } = await api.get('/orders/history');
      return data;
    },
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['orders'] });
    queryClient.invalidateQueries({ queryKey: ['rfqs'] });
  };

  const completeMutation = useMutation({
    mutationFn: async (orderId: number) => {
      const { data } = await api.patch(`/orders/${orderId}/complete`);
      return data;
    },
    onSuccess: () => { toast.success('Order marked as completed'); invalidate(); },
    onError: (err: any) => toast.error(err?.message || 'Failed to complete order'),
  });

  const cancelMutation = useMutation({
    mutationFn: async (orderId: number) => {
      const { data } = await api.patch(`/orders/${orderId}/cancel`);
      return data;
    },
    onSuccess: () => { toast.success('Order cancelled'); invalidate(); },
    onError: (err: any) => toast.error(err?.message || 'Failed to cancel order'),
  });

  // Advance contract stage (client action)
  const advanceStageMutation = useMutation({
    mutationFn: async (orderId: number) => {
      const { data } = await api.patch(`/orders/${orderId}/advance-stage`);
      return data;
    },
    onSuccess: () => { toast.success('Contract stage advanced'); invalidate(); },
    onError: (err: any) => toast.error(err?.message || 'Failed to advance stage'),
  });

  const releasePaymentMutation = useMutation({
    mutationFn: async (orderId: number) => {
      const { data } = await api.patch(`/orders/${orderId}/release-payment`);
      return data;
    },
    onSuccess: () => { toast.success('Payment released successfully'); invalidate(); },
    onError: (err: any) => toast.error(err?.message || 'Failed to release payment'),
  });

  // KPI computations
  const totalValue  = orders.reduce((s, o) => s + (Number(o.bid?.price) || 0), 0);
  const pending     = orders.filter(o => o.status === 'pending').length;
  const completed   = orders.filter(o => o.status === 'completed').length;
  const isAnyBusy   = completeMutation.isPending || cancelMutation.isPending || advanceStageMutation.isPending;

  const showActions = userRole !== 'vendor';
  const colCount    = showActions ? 9 : 8;

  return (
    <div className="space-y-6">

      {/* ── KPI Strip ──────────────────────────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Orders', value: orders.length,                     accent: '#3b82f6', icon: Package      },
          { label: 'Pending',      value: pending,                           accent: '#f59e0b', icon: Clock        },
          { label: 'Completed',    value: completed,                         accent: '#10b981', icon: CheckCircle2 },
          { label: 'Total Value',  value: `$${totalValue.toLocaleString()}`, accent: '#8b5cf6', icon: DollarSign   },
        ].map(s => (
          <div
            key={s.label}
            className="bg-white rounded-xl border border-slate-200 shadow-xs flex items-stretch overflow-hidden"
          >
            <div className="w-1 shrink-0" style={{ backgroundColor: s.accent }} />
            <div className="flex items-center gap-3 px-4 py-3.5 flex-1">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: s.accent + '18' }}
              >
                <s.icon className="h-5 w-5" style={{ color: s.accent }} />
              </div>
              <div>
                <p className="text-[11px] text-slate-400 font-medium uppercase tracking-wide">{s.label}</p>
                <p className="text-[24px] font-bold text-slate-900 leading-tight">{s.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ── Table ──────────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">

        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900">Purchase Orders</h3>
            <p className="text-[12px] text-slate-400 mt-0.5">
              {isLoading ? 'Loading…' : `${orders.length} total orders`}
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-50 bg-slate-50/50">
                  {[
                    'PO Number', 'Equipment', 'Vendor', 'Value', 'Date',
                    'Status', 'Execution', 'Invoice',
                    ...(showActions ? ['Actions'] : []),
                  ].map(h => (
                    <th
                      key={h}
                      className={cn(
                        'px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400 text-left whitespace-nowrap',
                        h === 'Actions' && 'text-right'
                      )}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={colCount} className="text-center py-16">
                      <div className="flex flex-col items-center gap-2">
                        <div className="h-12 w-12 rounded-xl bg-slate-50 flex items-center justify-center">
                          <Package className="h-6 w-6 text-slate-300" />
                        </div>
                        <p className="text-sm font-medium text-slate-400">No orders yet</p>
                        <p className="text-xs text-slate-400">Orders appear here once you award a bid.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  orders.map(order => {
                    const sc               = ORDER_STATUS_MAP[order.status] ?? ORDER_STATUS_MAP.pending;
                    const payment          = getPaymentReadiness(order);
                    const isPending        = order.status === 'pending';
                    const isCancelled      = order.status === 'cancelled';
                    const isCompleted      = order.status === 'completed';
                    const isThisCompleting = completeMutation.isPending && completeMutation.variables === order.id;
                    const isThisCancelling = cancelMutation.isPending   && cancelMutation.variables   === order.id;

                    return (
                      <tr
                        key={order.id}
                        className={cn(
                          'group transition-colors',
                          isCompleted ? 'bg-emerald-50/20' : 'hover:bg-slate-50/50'
                        )}
                      >
                        {/* PO Number */}
                        <td className="px-4 py-3.5">
                          <span className="font-mono text-[12px] font-semibold text-blue-600">
                            {order.poDetails?.poNumber || `PO-${String(order.id).padStart(4, '0')}`}
                          </span>
                        </td>

                        {/* Equipment */}
                        <td className="px-4 py-3.5">
                          <p className="text-[13.5px] font-semibold text-slate-800 group-hover:text-blue-700 transition-colors">
                            {order.bid?.rfq?.equipment?.name || '—'}
                          </p>
                        </td>

                        {/* Vendor */}
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <div className="h-7 w-7 rounded-full bg-blue-50 flex items-center justify-center text-[10px] font-bold text-blue-600 shrink-0">
                              {(order.bid?.vendor?.companyName || order.bid?.vendor?.user?.name || '?')
                                .slice(0, 2).toUpperCase()}
                            </div>
                            <span className="text-[13px] text-slate-700">
                              {order.bid?.vendor?.companyName || order.bid?.vendor?.user?.name || '—'}
                            </span>
                          </div>
                        </td>

                        {/* Value */}
                        <td className="px-4 py-3.5">
                          <span className="text-[13.5px] font-bold text-slate-900">
                            ${Number(order.bid?.price || 0).toLocaleString()}
                          </span>
                        </td>

                        {/* Date */}
                        <td className="px-4 py-3.5 text-[12px] text-slate-400 whitespace-nowrap">
                          {new Date(order.createdAt).toLocaleDateString('en-GB', {
                            day: '2-digit', month: 'short', year: '2-digit',
                          })}
                        </td>

                        {/* Order Status */}
                        <td className="px-4 py-3.5">
                          <span className={cn(
                            'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold',
                            sc.bg, sc.text
                          )}>
                            <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', sc.dot)} />
                            {sc.label}
                          </span>
                        </td>

                        {/* Contract Execution Tracker */}
                        <td className="px-4 py-3.5">
                          <StageTracker order={order} />
                        </td>

                        {/* Invoice + Payment Release */}
                        <td className="px-4 py-3.5">
                          {isCancelled ? (
                            <span className="text-[12px] text-slate-300">—</span>
                          ) : (
                            <div className="flex flex-col gap-1.5">
                              {/* Invoice button — always visible */}
                              <button
                                onClick={() => openInvoice(order)}
                                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-100 text-[12px] font-semibold transition-all"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                Invoice
                              </button>

                              {/* Release Payment — gated */}
                              {userRole === 'client' && (
                                <button
                                  disabled={!payment.canRelease || releasePaymentMutation.isPending}
                                  onClick={() => releasePaymentMutation.mutate(order.id)}
                                  title={payment.reason}
                                  className={cn(
                                    'inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border text-[12px] font-semibold transition-all',
                                    payment.canRelease
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                      : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed opacity-60'
                                  )}
                                >
                                  {releasePaymentMutation.isPending && releasePaymentMutation.variables === order.id
                                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    : payment.canRelease
                                      ? <CircleDot className="h-3.5 w-3.5" />
                                      : <Lock className="h-3.5 w-3.5" />
                                  }
                                  Release Payment
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Actions (client only) */}
                        {showActions && (
                          <td className="px-4 py-3.5 text-right">
                            {userRole === 'client' && isPending ? (
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => advanceStageMutation.mutate(order.id)}
                                  disabled={isAnyBusy}
                                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold shadow-xs transition-all disabled:opacity-50"
                                  title="Advance to next contract stage"
                                >
                                  {advanceStageMutation.isPending && advanceStageMutation.variables === order.id
                                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    : <CircleDot className="h-3.5 w-3.5" />
                                  }
                                  Advance
                                </button>
                                <button
                                  onClick={() => completeMutation.mutate(order.id)}
                                  disabled={isAnyBusy}
                                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold shadow-xs transition-all disabled:opacity-50"
                                >
                                  {isThisCompleting
                                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    : <CheckCheck className="h-3.5 w-3.5" />
                                  }
                                  Complete
                                </button>
                                <button
                                  onClick={() => {
                                    if (confirm(`Cancel order ${order.poDetails?.poNumber}? This cannot be undone.`))
                                      cancelMutation.mutate(order.id);
                                  }}
                                  disabled={isAnyBusy}
                                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-red-600 hover:bg-red-50 text-[12px] font-semibold transition-all disabled:opacity-50"
                                >
                                  {isThisCancelling
                                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    : <Ban className="h-3.5 w-3.5" />
                                  }
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <span className="text-[12px] text-slate-300">—</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Invoice Modal ───────────────────────────────────────────────────── */}
      {invoiceOrderId !== null && (
        <InvoiceModal
          orderId={invoiceOrderId}
          orderStatus={invoiceOrderStatus}
          onClose={closeInvoice}
        />
      )}
    </div>
  );
}
