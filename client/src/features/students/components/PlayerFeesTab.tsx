import React, { useMemo, useState } from "react";
import { Plus, Wallet, Lock } from "lucide-react";
import { toast } from "react-hot-toast";
import { Badge, Button, EmptyState, Skeleton } from "../../../components/ui";
import { useConfirm } from "../../../hooks/useConfirm";
import { useCurrency } from "../../../hooks/useCurrency";
import { formatCurrency } from "../../../utils/currency";
import {
  getFeeDisplayTitle,
  getFeeCategoryLabel,
  getInstallmentDisplayLabel,
  formatPlanTypeLabel,
} from "../../../utils/feeHelpers";
import {
  useListFeesQuery,
  useCreateFeeMutation,
  useUpdateFeeMutation,
  useDeleteFeeMutation,
  useUndoPaymentMutation,
  useSendInstallmentReminderMutation,
  type AdminFeeRecord,
  type FeeInstallment,
  type PaymentBreakdownItem,
} from "../../../store/api/adminFeesApi";
import { useGetStudentReportQuery } from "../../../store/api/studentsApi";
import {
  FeePlanDetailBlock,
  CreateFeeModal,
  RecordPaymentModal,
  EditPaymentModal,
  VerifyPaymentModal,
  STATUS_VARIANT,
} from "../../fees/FeesPage";
import { EditFeeScheduleModal } from "../../fees/components/EditFeeScheduleModal";
import { EditableReceiptModal } from "../../fees/components/EditableReceiptModal";

interface PlayerFeesTabProps {
  studentId: string;
  studentName: string;
  franchiseId?: string;
  academyName?: string;
  branchName?: string;
  canManageFinance: boolean;
  canViewReadOnly: boolean;
}

export const PlayerFeesTab: React.FC<PlayerFeesTabProps> = ({
  studentId,
  studentName,
  franchiseId,
  academyName,
  branchName,
  canManageFinance,
  canViewReadOnly,
}) => {
  const { currency, currencySymbol, format } = useCurrency();
  const { confirm, ConfirmDialog } = useConfirm();

  const {
    data: adminFees,
    isLoading: loadingAdminFees,
    isError: adminFeesError,
  } = useListFeesQuery(
    { franchiseId: franchiseId ?? "", studentId },
    { skip: !canManageFinance || !franchiseId || !studentId },
  );

  const {
    data: reportData,
    isLoading: loadingReport,
  } = useGetStudentReportQuery(studentId, {
    skip: canManageFinance || !canViewReadOnly || !studentId,
  });

  const [createFee, { isLoading: creating }] = useCreateFeeMutation();
  const [updateFee, { isLoading: updatingFee }] = useUpdateFeeMutation();
  const [deleteFee, { isLoading: deletingFee }] = useDeleteFeeMutation();
  const [undoPayment] = useUndoPaymentMutation();
  const [sendInstallmentReminder] = useSendInstallmentReminderMutation();

  const [showCreate, setShowCreate] = useState(false);
  const [remindingKey, setRemindingKey] = useState<string | null>(null);
  const [expandedAudits, setExpandedAudits] = useState<Set<string>>(new Set());
  const [payTarget, setPayTarget] = useState<{
    feeId: string;
    installmentNumber: number;
    amount: number;
    currency?: string;
  } | null>(null);
  const [editTarget, setEditTarget] = useState<{
    feeId: string;
    installmentNumber: number;
    amount: number;
    paymentMethod?: string;
    transactionId?: string;
    paymentBreakdown?: PaymentBreakdownItem[];
    currency?: string;
  } | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<{
    fee: AdminFeeRecord;
    installment: FeeInstallment;
  } | null>(null);
  const [editScheduleTarget, setEditScheduleTarget] = useState<AdminFeeRecord | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<{
    fee: AdminFeeRecord;
    installment: FeeInstallment;
    studentName: string;
  } | null>(null);

  const feesList: AdminFeeRecord[] = useMemo(() => {
    if (canManageFinance) return adminFees ?? [];
    if (canViewReadOnly && reportData?.fees) {
      return reportData.fees.map((f) => ({
        _id: f._id,
        studentId: { _id: studentId, firstName: studentName, lastName: "" },
        feeType: f.feeType,
        feeTitle: f.feeTitle,
        feeCategory: f.feeCategory,
        totalAmount: f.totalAmount ?? f.finalAmount,
        finalAmount: f.finalAmount,
        currency: f.currency,
        discount: f.discount,
        notes: f.notes,
        overallStatus: f.overallStatus,
        installments: f.installments.map((inst) => ({
          ...inst,
          paidAmount: inst.paidAmount || 0,
        })),
        createdAt: "",
      }));
    }
    return [];
  }, [canManageFinance, adminFees, canViewReadOnly, reportData, studentId, studentName]);

  const metrics = useMemo(() => {
    let invoiced = 0;
    let collected = 0;
    let overdue = 0;
    for (const f of feesList) {
      invoiced += f.finalAmount || 0;
      for (const inst of f.installments || []) {
        const paid = inst.paidAmount || 0;
        collected += paid;
        const unpaid = Math.max(0, inst.amount - paid);
        const isPastDue =
          new Date(inst.dueDate).getTime() < Date.now() &&
          inst.status !== "paid";
        if (inst.status === "overdue" || isPastDue) {
          overdue += unpaid;
        }
      }
    }
    const pending = Math.max(0, invoiced - collected);
    return { invoiced, collected, pending, overdue };
  }, [feesList]);

  const toggleAuditExpanded = (id: string) => {
    setExpandedAudits((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSendReminder = async (feeId: string, installmentNumber: number) => {
    const key = `${feeId}-${installmentNumber}`;
    setRemindingKey(key);
    try {
      const res = await sendInstallmentReminder({ feeId, installmentNumber }).unwrap();
      toast.success(res.message || "Payment alert & QR sent successfully");
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to send payment alert — try again");
    } finally {
      setRemindingKey(null);
    }
  };

  const handleUndoPayment = async (feeId: string, installmentNumber: number) => {
    const ok = await confirm({
      title: "Undo payment",
      message: "Undo this payment? This will reset the payment entry to unpaid/pending.",
      confirmLabel: "Undo payment",
      danger: true,
    });
    if (!ok) return;
    try {
      await undoPayment({ feeId, installmentNumber }).unwrap();
      toast.success("Payment reverted successfully");
    } catch (err: any) {
      toast.error(err?.data?.message || "Couldn't undo payment — try again");
    }
  };

  if (!canManageFinance && !canViewReadOnly) {
    return (
      <div className="card p-8 text-center space-y-2">
        <Lock size={24} className="mx-auto text-slate-400" />
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
          Finance Access Restricted
        </p>
        <p className="text-xs text-slate-500">
          You don&apos;t have permission to view fee details for this player.
        </p>
      </div>
    );
  }

  if ((canManageFinance && loadingAdminFees) || (!canManageFinance && loadingReport)) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-40 rounded-xl" />
      </div>
    );
  }

  if (canManageFinance && adminFeesError) {
    return (
      <EmptyState
        icon={<Wallet size={28} />}
        title="Couldn't load player fees"
        description="Please try again shortly."
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Schedule Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
            Player Fee Ledger
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Scheduled fees, payments, due dates, and receipts for {studentName}.
          </p>
        </div>
        {canManageFinance && franchiseId && (
          <Button
            size="sm"
            icon={<Plus size={14} />}
            onClick={() => setShowCreate(true)}
            className="w-full sm:w-auto justify-center"
          >
            Schedule fee
          </Button>
        )}
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-3.5">
          <p className="text-2xs font-semibold uppercase tracking-wider text-slate-400">
            Total Billed
          </p>
          <p className="text-lg font-black tabular-nums text-slate-900 dark:text-white mt-1">
            {format(metrics.invoiced)}
          </p>
        </div>
        <div className="card p-3.5">
          <p className="text-2xs font-semibold uppercase tracking-wider text-emerald-400">
            Total Paid
          </p>
          <p className="text-lg font-black tabular-nums text-emerald-400 mt-1">
            {format(metrics.collected)}
          </p>
        </div>
        <div className="card p-3.5">
          <p className="text-2xs font-semibold uppercase tracking-wider text-amber-400">
            Balance Due
          </p>
          <p className="text-lg font-black tabular-nums text-amber-400 mt-1">
            {format(metrics.pending)}
          </p>
        </div>
        <div className="card p-3.5">
          <p className="text-2xs font-semibold uppercase tracking-wider text-rose-400">
            Overdue
          </p>
          <p className="text-lg font-black tabular-nums text-rose-400 mt-1">
            {format(metrics.overdue)}
          </p>
        </div>
      </div>

      {/* Fee Plans List */}
      {feesList.length === 0 ? (
        <EmptyState
          icon={<Wallet size={28} />}
          title="No fees scheduled yet"
          description={
            canManageFinance
              ? `No fee schedules have been assigned to ${studentName} yet.`
              : `No fee records found for ${studentName}.`
          }
          action={
            canManageFinance && franchiseId ? (
              <Button onClick={() => setShowCreate(true)}>Schedule a fee</Button>
            ) : undefined
          }
        />
      ) : canManageFinance ? (
        <div className="space-y-4">
          {feesList.map((fee) => (
            <FeePlanDetailBlock
              key={fee._id}
              fee={fee}
              studentName={studentName}
              remindingKey={remindingKey}
              onSendReminder={handleSendReminder}
              onUndoPayment={handleUndoPayment}
              onRecordPayment={(target) => setPayTarget(target)}
              onEditPayment={(target) => setEditTarget(target)}
              onVerifyPayment={(target) => setVerifyTarget(target)}
              onOpenReceipt={(target) =>
                setReceiptTarget({
                  fee: target.fee,
                  installment: target.installment,
                  studentName: target.studentName || studentName,
                })
              }
              onEditSchedule={(f) => setEditScheduleTarget(f)}
              isAuditExpanded={expandedAudits.has(fee._id)}
              onToggleAudit={() => toggleAuditExpanded(fee._id)}
            />
          ))}
        </div>
      ) : (
        /* Read-only view for Coaches / Report viewers */
        <div className="space-y-4">
          {feesList.map((fee) => (
            <div
              key={fee._id}
              className="card p-4 space-y-3 border border-slate-200/80 dark:border-white/5"
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {getFeeDisplayTitle(fee)}
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                    {getFeeCategoryLabel(fee)}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    {formatPlanTypeLabel(fee.feeType)}
                  </span>
                  <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300">
                    · Total: {formatCurrency(fee.finalAmount, fee.currency)}
                  </span>
                </div>
                <Badge variant={STATUS_VARIANT[fee.overallStatus] ?? "gray"} size="sm">
                  {fee.overallStatus}
                </Badge>
              </div>
              {fee.notes && (
                <p className="text-2xs text-slate-500 italic">Notes: {fee.notes}</p>
              )}
              <div className="space-y-1.5">
                {fee.installments.map((inst) => (
                  <div
                    key={inst.installmentNumber}
                    className="flex items-center justify-between text-xs bg-slate-50 dark:bg-pitch-700/50 rounded-lg px-3 py-2 border border-slate-200/80 dark:border-white/5"
                  >
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {getInstallmentDisplayLabel(fee, inst)}
                      </span>
                      <span className="text-slate-500 ml-2">
                        · Due {new Date(inst.dueDate).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono">
                        <span className="text-emerald-400 font-semibold">
                          {formatCurrency(inst.paidAmount, fee.currency)}
                        </span>
                        <span className="text-slate-500"> / </span>
                        <span>{formatCurrency(inst.amount, fee.currency)}</span>
                      </span>
                      <Badge variant={STATUS_VARIANT[inst.status] ?? "gray"} size="sm">
                        {inst.status.replace("_", " ")}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modals for Finance Managers */}
      {canManageFinance && franchiseId && showCreate && (
        <CreateFeeModal
          franchiseId={franchiseId}
          initialStudentId={studentId}
          onClose={() => setShowCreate(false)}
          creating={creating}
          onCreate={async (body, targetStudentIds) => {
            try {
              if (targetStudentIds.length === 1) {
                await createFee({ ...body, studentId: targetStudentIds[0] }).unwrap();
                toast.success("Fee scheduled successfully");
              } else {
                let successCount = 0;
                for (const sid of targetStudentIds) {
                  try {
                    await createFee({ ...body, studentId: sid }).unwrap();
                    successCount++;
                  } catch {
                    // continue
                  }
                }
                toast.success(`Fee scheduled for ${successCount} players`);
              }
              setShowCreate(false);
            } catch (err: any) {
              toast.error(err?.data?.message || "Couldn't schedule fee — try again");
            }
          }}
        />
      )}

      {payTarget && (
        <RecordPaymentModal target={payTarget} onClose={() => setPayTarget(null)} />
      )}
      {editTarget && (
        <EditPaymentModal target={editTarget} onClose={() => setEditTarget(null)} />
      )}
      {verifyTarget && (
        <VerifyPaymentModal
          fee={verifyTarget.fee}
          installment={verifyTarget.installment}
          onClose={() => setVerifyTarget(null)}
        />
      )}
      {editScheduleTarget && (
        <EditFeeScheduleModal
          fee={editScheduleTarget}
          currencySymbol={currencySymbol}
          onClose={() => setEditScheduleTarget(null)}
          onUpdate={async (id, body) => {
            await updateFee({ id, body }).unwrap();
          }}
          onDelete={async (id) => {
            await deleteFee(id).unwrap();
          }}
          isLoading={updatingFee || deletingFee}
        />
      )}
      {receiptTarget && (
        <EditableReceiptModal
          academyName={academyName || "Noxphere Athletic Academy"}
          branchName={branchName}
          studentName={receiptTarget.studentName}
          feeType={receiptTarget.fee.feeType}
          feeTitle={getFeeDisplayTitle(receiptTarget.fee)}
          feeCategory={getFeeCategoryLabel(receiptTarget.fee)}
          itemLabel={getInstallmentDisplayLabel(receiptTarget.fee, receiptTarget.installment)}
          installmentNumber={receiptTarget.installment.installmentNumber}
          amountPaid={receiptTarget.installment.paidAmount || 0}
          totalAmount={receiptTarget.installment.amount}
          currency={receiptTarget.fee.currency || currency}
          paymentMethod={receiptTarget.installment.paymentMethod || "Cash"}
          transactionId={receiptTarget.installment.transactionId || ""}
          paymentBreakdown={receiptTarget.installment.paymentBreakdown}
          paidAt={receiptTarget.installment.paidAt}
          receiptNumber={
            receiptTarget.installment.receiptUrl
              ? undefined
              : `${String(receiptTarget.fee._id).slice(-8).toUpperCase()}-${receiptTarget.installment.installmentNumber}`
          }
          onClose={() => setReceiptTarget(null)}
        />
      )}
      {ConfirmDialog}
    </div>
  );
};
