// src/store/api/adminFeesApi.ts
import { baseApi } from "./baseApi";

export interface PaymentBreakdownItem {
  method: string;
  amount: number;
  transactionId?: string;
}

export interface FeeAuditLog {
  action: string;
  amount: number;
  installmentNumber: number;
  paymentMethod?: string;
  transactionId?: string;
  paymentBreakdown?: PaymentBreakdownItem[];
  exchangeRateToInr?: number;
  paidAmountInInr?: number;
  timestamp: string;
  performedByName: string;
  details?: string;
}

export interface VerificationProof {
  claimedAmount?: number;
  paymentMethod?: string;
  transactionId?: string;
  notes?: string;
  submittedAt?: string;
  submittedBy?: string;
}

export interface FeeInstallment {
  installmentNumber: number;
  title?: string;
  amount: number;
  dueDate: string;
  paidAmount: number;
  paidAt?: string;
  status: string;
  paymentMethod?: string;
  transactionId?: string;
  paymentBreakdown?: PaymentBreakdownItem[];
  exchangeRateToInr?: number;
  paidAmountInInr?: number;
  verificationProof?: VerificationProof;
  receiptUrl?: string;
  reminderSentCount?: number;
  lastReminderAt?: string;
}

export interface AdminFeeRecord {
  _id: string;
  studentId: { _id: string; firstName: string; lastName: string; photo?: string };
  feeType: string;
  feeTitle?: string;
  feeCategory?: string;
  totalAmount: number;
  finalAmount: number;
  currency?: string;
  discount?: number;
  notes?: string;
  overallStatus: string;
  installments: FeeInstallment[];
  auditLog?: FeeAuditLog[];
  createdAt: string;
}

export interface CreateFeeBody {
  studentId: string;
  franchiseId: string;
  feeType: "one_time" | "installment";
  feeTitle?: string;
  feeCategory?: string;
  totalAmount: number;
  discount?: number;
  currency?: string;
  installments: { installmentNumber: number; title?: string; amount: number; dueDate: string }[];
  notes?: string;
}

export interface UpdateFeeBody {
  feeType?: "one_time" | "installment";
  feeTitle?: string;
  feeCategory?: string;
  totalAmount?: number;
  discount?: number;
  notes?: string;
  installments?: {
    installmentNumber: number;
    title?: string;
    amount: number;
    dueDate: string;
  }[];
}

export const adminFeesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listFees: builder.query<AdminFeeRecord[], { franchiseId: string; studentId?: string; status?: string }>({
      query: (params) => ({ url: "/fees", params }),
      transformResponse: (res: { data: AdminFeeRecord[] }) => res.data,
      providesTags: ["Fee"],
    }),
    createFee: builder.mutation<AdminFeeRecord, CreateFeeBody>({
      query: (body) => ({ url: "/fees", method: "POST", body }),
      transformResponse: (res: { data: AdminFeeRecord }) => res.data,
      invalidatesTags: ["Fee", "Student"],
    }),
    updateFee: builder.mutation<AdminFeeRecord, { id: string; body: UpdateFeeBody }>({
      query: ({ id, body }) => ({ url: `/fees/${id}`, method: "PUT", body }),
      transformResponse: (res: { data: AdminFeeRecord }) => res.data,
      invalidatesTags: ["Fee", "Student"],
    }),
    deleteFee: builder.mutation<{ success: boolean; message: string }, string>({
      query: (id) => ({ url: `/fees/${id}`, method: "DELETE" }),
      invalidatesTags: ["Fee", "Student"],
    }),
    recordPayment: builder.mutation<
      AdminFeeRecord,
      {
        feeId: string;
        installmentNumber: number;
        amount: number;
        paymentMethod?: string;
        transactionId?: string;
        paymentBreakdown?: PaymentBreakdownItem[];
      }
    >({
      query: ({ feeId, installmentNumber, ...body }) => ({
        url: `/fees/${feeId}/installments/${installmentNumber}/pay`,
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: AdminFeeRecord }) => res.data,
      invalidatesTags: ["Fee", "Student"],
    }),
    updatePayment: builder.mutation<
      AdminFeeRecord,
      {
        feeId: string;
        installmentNumber: number;
        amount: number;
        paymentMethod?: string;
        transactionId?: string;
        paymentBreakdown?: PaymentBreakdownItem[];
      }
    >({
      query: ({ feeId, installmentNumber, ...body }) => ({
        url: `/fees/${feeId}/installments/${installmentNumber}/pay`,
        method: "PUT",
        body,
      }),
      transformResponse: (res: { data: AdminFeeRecord }) => res.data,
      invalidatesTags: ["Fee", "Student"],
    }),
    undoPayment: builder.mutation<
      AdminFeeRecord,
      { feeId: string; installmentNumber: number }
    >({
      query: ({ feeId, installmentNumber }) => ({
        url: `/fees/${feeId}/installments/${installmentNumber}/undo`,
        method: "POST",
      }),
      transformResponse: (res: { data: AdminFeeRecord }) => res.data,
      invalidatesTags: ["Fee", "Student"],
    }),
    sendInstallmentReminder: builder.mutation<
      { success: boolean; message: string },
      { feeId: string; installmentNumber: number }
    >({
      query: ({ feeId, installmentNumber }) => ({
        url: `/fees/${feeId}/installments/${installmentNumber}/remind`,
        method: "POST",
      }),
      invalidatesTags: ["Fee"],
    }),
    verifyPayment: builder.mutation<
      AdminFeeRecord,
      {
        feeId: string;
        installmentNumber: number;
        action: "approve" | "reject";
        rejectionReason?: string;
        adjustedAmount?: number;
      }
    >({
      query: ({ feeId, installmentNumber, ...body }) => ({
        url: `/fees/${feeId}/installments/${installmentNumber}/verify`,
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: AdminFeeRecord }) => res.data,
      invalidatesTags: ["Fee", "Student"],
    }),
  }),
});

export const {
  useListFeesQuery,
  useCreateFeeMutation,
  useUpdateFeeMutation,
  useDeleteFeeMutation,
  useRecordPaymentMutation,
  useUpdatePaymentMutation,
  useUndoPaymentMutation,
  useSendInstallmentReminderMutation,
  useVerifyPaymentMutation,
} = adminFeesApi;
