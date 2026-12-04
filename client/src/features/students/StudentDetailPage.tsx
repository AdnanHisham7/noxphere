// src/features/students/StudentDetailPage.tsx
import React, { useRef, useState, useMemo, useEffect } from "react";
import { useParams, Link, Navigate, useSearchParams } from "react-router-dom";
import { useHighlightEffect } from "../../hooks/useEntityHighlight";
import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { clsx } from "clsx";
import {
  Repeat2,
  Mail,
  Pencil,
  ArrowLeftRight,
  History,
  FileText,
  Camera,
  Loader2,
  Calendar,
  Clock,
  MapPin,
  User,
  Video,
  Eye,
  Check,
  TrendingUp,
  FolderOpen,
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Star,
  Award,
  Target,
  Zap,
  SlidersHorizontal,
  Plus,
  MoreVertical,
  BarChart3,
  Archive,
  RotateCcw,
  Trash2,
  Sparkles,
  PauseCircle,
} from "lucide-react";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import {
  Button,
  Badge,
  Avatar,
  Modal,
  Skeleton,
  EmptyState,
  Input,
  Select,
  DocumentUploadField,
} from "../../components/ui";
import { toast } from "react-hot-toast";
import { useTransferWallEnabled } from "../../hooks/useTransferWallEnabled";
import { useConfirm } from "../../hooks/useConfirm";
import { useCurrentAcademyId } from "../../hooks/useCurrentAcademyId";
import { useCurrency } from "../../hooks/useCurrency";
import { SubscriptionModal } from "../subscription/SubscriptionModal";
import mannequinPng from "../../assets/players/mannequin.png";
import { PlayerPlaceholder } from "@/components/ui/PlayerPlaceholder";
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import QRCode from "react-qr-code";
import {
  useGetPlayerCardQuery,
  useUpdateStudentPhotoMutation,
  useUpdateStudentMutation,
  useUpdateStudentStatusMutation,
  useTransferStudentFranchiseMutation,
  useGetTransferHistoryQuery,
  useAddCoachRemarkMutation,
  useRestoreStudentMutation,
  useDeleteStudentMutation,
  type Student,
  type StudentStatus,
} from "../../store/api/studentsApi";
import {
  useGetFranchiseByIdQuery,
  useGetFranchisesQuery,
} from "../../store/api/franchiseApi";
import { useListTeamsQuery } from "../../store/api/teamsApi";
import { academyApi } from "../../store/api/academyApi";
import { useListPlayerMutation } from "../../store/api/transferApi";
import { useUploadImageMutation } from "../../store/api/uploadApi";
import { PlayerAiPromptModal } from "./PlayerAiPromptModal";
import { PlayerFeesTab } from "./components/PlayerFeesTab";
import { computeMajorAndSubmetricSkills } from "./skillMetricsHelper";
import { NATIONALITIES } from "../../utils/nationalities";

const getRatingColor = (r: number) =>
  r >= 9
    ? "text-volt-400"
    : r >= 8
      ? "text-field-400"
      : r >= 7
        ? "text-ice-400"
        : "text-slate-400";

const getRatingTier = (score: number) => {
  if (score >= 9)
    return {
      label: "Elite",
      color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
    };
  if (score >= 8)
    return {
      label: "Strong",
      color: "text-volt-400 bg-volt-400/10 border-volt-400/30",
    };
  if (score >= 7)
    return {
      label: "Good",
      color: "text-amber-400 bg-amber-400/10 border-amber-400/30",
    };
  return {
    label: "Developing",
    color: "text-rose-400 bg-rose-500/10 border-rose-500/30",
  };
};

const attendanceColors: Record<string, string> = {
  present: "bg-field-400",
  absent: "bg-ember-400",
  late: "bg-volt-400",
  excused: "bg-ice-400",
};

const attendanceTextColors: Record<string, string> = {
  present: "text-field-400",
  absent: "text-ember-400",
  late: "text-volt-400",
  excused: "text-ice-400",
};

const isImage = (url: string) => {
  return /\.(jpg|jpeg|png|webp|gif|svg)($|\?)/i.test(url);
};

const isPdf = (url: string) => {
  return /\.pdf($|\?)/i.test(url);
};

const StudentDetailPage: React.FC = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get("highlightId");
  const queryTab = searchParams.get("tab") as
    | "overview"
    | "attendance"
    | "performance"
    | "fees"
    | "info"
    | null;
  const [activeTab, setActiveTab] = useState<
    "overview" | "attendance" | "performance" | "fees" | "info"
  >(
    queryTab && ["overview", "attendance", "performance", "fees", "info"].includes(queryTab)
      ? queryTab
      : "overview",
  );

  useEffect(() => {
    const t = searchParams.get("tab") as any;
    if (t && ["overview", "attendance", "performance", "fees", "info"].includes(t)) {
      setActiveTab(t);
    }
  }, [searchParams]);

  useHighlightEffect();
  const [transferModal, setTransferModal] = useState(false);
  const [franchiseTransferModal, setFranchiseTransferModal] = useState(false);
  const [editModal, setEditModal] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const { user } = useSelector((s: RootState) => s.auth);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState<string>("");
  const { confirm, ConfirmDialog } = useConfirm();
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const actionsMenuRef = useRef<HTMLDivElement>(null);
  const [studentPhotoError, setStudentPhotoError] = useState(false);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        actionsMenuRef.current &&
        !actionsMenuRef.current.contains(event.target as Node)
      ) {
        setActionsMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActionsMenuOpen(false);
      }
    };

    if (actionsMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [actionsMenuOpen]);

  // Performance Tab State
  const [performanceChartView, setPerformanceChartView] = useState<
    "trend" | "radar"
  >("trend");
  const [sessionRatingFilter, setSessionRatingFilter] = useState<
    "all" | "high" | "low"
  >("all");
  const [expandedSessionIds, setExpandedSessionIds] = useState<
    Record<string, boolean>
  >({});
  const [isNotesOpen, setIsNotesOpen] = useState(false);

  const {
    data: card,
    isLoading,
    isError,
    refetch,
  } = useGetPlayerCardQuery(id ?? "", { skip: !id });
  const [listPlayer, { isLoading: listing }] = useListPlayerMutation();
  const [uploadImage, { isLoading: uploadingPhoto }] = useUploadImageMutation();
  const [updateStudentPhoto] = useUpdateStudentPhotoMutation();
  const [updateStudentStatus, { isLoading: statusUpdating }] =
    useUpdateStudentStatusMutation();
  const [transferFranchise, { isLoading: transferringFranchise }] =
    useTransferStudentFranchiseMutation();
  const transferWallEnabled = useTransferWallEnabled();
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [aiPromptOpen, setAiPromptOpen] = useState(false);

  // Only Head Office (an academy-owner manager, operational_manager, or super_admin) may move a
  // player between franchises — matches the backend authorization check.
  const canTransferFranchise =
    user?.role === "super_admin" ||
    ((user?.role === "manager" || user?.role === "operational_manager") &&
      !user?.franchiseId);
  const canEditStatus =
    user?.role === "manager" ||
    user?.role === "operational_manager" ||
    user?.role === "super_admin";
  const canManagePerformance =
    user?.role === "super_admin" ||
    user?.role === "manager" ||
    user?.role === "operational_manager" ||
    user?.role === "coach" ||
    !!user?.permissions?.canManagePerformance;
  const canManageSquad =
    user?.role === "manager" ||
    user?.role === "operational_manager" ||
    user?.role === "super_admin";
  const canManageFinance =
    user?.role === "super_admin" ||
    user?.role === "manager" ||
    user?.role === "operational_manager" ||
    !!user?.permissions?.canManageFinance;
  const canViewFeesReadOnly =
    !canManageFinance &&
    (user?.role === "coach" || !!user?.permissions?.canViewReports);
  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const academyId = useCurrentAcademyId();
  const { data: academyData } = academyApi.useGetAcademyByIdQuery(
    academyId ?? "",
    { skip: !academyId },
  );
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    new Set(["Technical", "Physical", "Tactical", "Mental", "Match"]),
  );
  const toggleCategory = (cat: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };
  const [restoreStudent, { isLoading: isRestoring }] =
    useRestoreStudentMutation();
  const [deleteStudent, { isLoading: isDeleting }] = useDeleteStudentMutation();

  const [newRemarkText, setNewRemarkText] = useState("");
  const [addCoachRemark, { isLoading: isAddingRemark }] =
    useAddCoachRemarkMutation();

  const handleAddRemark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRemarkText.trim() || !id) return;
    try {
      await addCoachRemark({
        id,
        data: { text: newRemarkText.trim() },
      }).unwrap();
      toast.success("Note added successfully");
      setNewRemarkText("");
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to add note");
    }
  };

  const handleStatusChange = async (status: StudentStatus) => {
    if (!id) return;
    if (status === "dropped_out") {
      const ok = await confirm({
        title: "Mark player as Dropped Out",
        message: `Mark ${student?.firstName ?? "this player"} as Dropped Out? This will move them to the Archived Players section and release 1 player slot immediately. Their full match, attendance, and fee history are preserved.`,
        confirmLabel: "Confirm Drop Out",
        danger: true,
      });
      if (!ok) return;
    } else if (status !== "active") {
      const ok = await confirm({
        title: "Change player status",
        message: `Mark this player as "${status.replace("_", " ")}"? This is visible across the roster and to guardians.`,
        confirmLabel: "Change status",
      });
      if (!ok) return;
    }
    try {
      await updateStudentStatus({ id, status }).unwrap();
      toast.success(
        status === "dropped_out"
          ? "Player marked as dropped out and archived"
          : "Player status updated",
      );
    } catch (err: any) {
      toast.error(err?.data?.message || "Couldn't update status — try again");
    }
  };

  const handlePhotoChange = async (file: File | undefined) => {
    if (!file || !id) return;
    if (
      !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(
        file.type,
      )
    ) {
      toast.error("Only JPEG, PNG, WEBP or GIF images are allowed");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image is too large — the limit is 5MB");
      return;
    }
    try {
      const result = await uploadImage({
        file,
        category: "player_photo",
      }).unwrap();
      await updateStudentPhoto({ id, photo: result.url }).unwrap();
      toast.success("Photo updated");
    } catch (err: any) {
      toast.error(err?.data?.message || "Couldn't update photo — try again");
    }
  };

  const tabs = ["overview", "attendance", "performance", "fees", "info"] as const;

  const performances = card?.performances ?? [];
  const attendance = card?.attendance ?? [];
  const remarks = card?.remarks ?? [];

  useEffect(() => {
    if (!highlightId || !performances.length) return;
    const match = performances.find(
      (p) =>
        p._id === highlightId ||
        (typeof p.sessionId === "object" &&
          (p.sessionId?._id === highlightId || p.sessionId?.id === highlightId)) ||
        p.sessionId === highlightId,
    );
    if (match) {
      setExpandedSessionIds((prev) => ({ ...prev, [match._id]: true }));
    }
  }, [highlightId, performances]);
  const student = card?.student;
  const { data: squadTeams } = useListTeamsQuery(
    { franchiseId: student?.franchiseId },
    { skip: !student?.franchiseId },
  );
  const studentTeamNames = useMemo(() => {
    if (!squadTeams || !student) return [];
    const ids = new Set([
      ...(student.teamId ? [student.teamId] : []),
      ...((student as any).teamIds || []),
    ]);
    return squadTeams.filter((t) => ids.has(t.id)).map((t) => t.name);
  }, [squadTeams, student]);
  const studentTeamName = studentTeamNames.join(" · ") || undefined;
  const { data: franchise } = useGetFranchiseByIdQuery(
    student?.franchiseId ?? "",
    {
      skip: !student?.franchiseId,
    },
  );
  const isArchived = Boolean(
    student?.deletedAt ||
    student?.status === "archived" ||
    student?.status === "dropped_out",
  );

  const handleRestoreStudent = async () => {
    if (!student) return;
    const ok = await confirm({
      title: "Restore player to branch",
      message: `Restore ${student.firstName} ${student.lastName} back to active players? This will occupy 1 player capacity slot in your subscription plan.`,
      confirmLabel: "Restore Player",
    });
    if (!ok) return;
    try {
      await restoreStudent(student.id).unwrap();
      toast.success(
        `${student.firstName} ${student.lastName} restored to active players!`,
      );
    } catch (err: any) {
      const msg =
        err?.data?.message ||
        "Failed to restore player. Check subscription capacity.";
      toast.error(msg);
      if (
        err?.data?.code === "SUBSCRIPTION_CAPACITY_EXCEEDED" ||
        err?.data?.code === "SUBSCRIPTION_REQUIRED"
      ) {
        setSubscriptionModalOpen(true);
      }
    }
  };

  const handleDeleteStudent = async () => {
    if (!student) return;
    const ok = await confirm({
      title: "Archive Player & Release Slot",
      message: `Remove ${student.firstName} ${student.lastName} from the active branch players? This will release 1 player subscription slot immediately. The player's profile and historical stats are safely archived and can be restored anytime from the Archived tab.`,
      confirmLabel: "Archive Player",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteStudent(student.id).unwrap();
      toast.success(
        `${student.firstName} ${student.lastName} archived and subscription slot released`,
      );
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to remove player — try again");
    }
  };

  // Compute major skill category rollups and granular submetrics
  const { majorSkills: majorSkillScores, allSubmetrics: submetricScores } =
    useMemo(
      () =>
        computeMajorAndSubmetricSkills(
          performances,
          academyData?.sessionTypes,
        ),
      [performances, academyData?.sessionTypes],
    );

  // skillScores for RadarChart and high-level athletic profile defaults to major skill categories
  const skillScores =
    majorSkillScores.length > 0 ? majorSkillScores : submetricScores;

  // Session history for the trend line, oldest → newest
  const sessionHistory = [...performances]
    .sort(
      (a, b) =>
        new Date(a.sessionDate).getTime() - new Date(b.sessionDate).getTime(),
    )
    .map((p) => ({
      session: new Date(p.sessionDate).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      }),
      score: p.overallScore,
    }));

  const attendanceCounts = {
    present: attendance.filter((a) => a.status === "present").length,
    late: attendance.filter((a) => a.status === "late").length,
    absent: attendance.filter((a) => a.status === "absent").length,
    excused: attendance.filter((a) => a.status === "excused").length,
  };

  // Performance analytics calculations
  const performanceStats = useMemo(() => {
    if (!performances || performances.length === 0) {
      return {
        avgScore: 0,
        highestSkill: null as { parameter: string; score: number } | null,
        lowestSkill: null as { parameter: string; score: number } | null,
        totalSessions: 0,
        peakScore: 0,
        latestDate: null as string | null,
      };
    }

    const total = performances.reduce(
      (acc, p) => acc + (p.overallScore || 0),
      0,
    );
    const avg = total / performances.length;
    const peak = Math.max(...performances.map((p) => p.overallScore || 0));

    // Sort skills by average score
    const sortedSkills = [...skillScores].sort((a, b) => b.score - a.score);
    const highestSkill = sortedSkills.length > 0 ? sortedSkills[0] : null;
    const lowestSkill =
      sortedSkills.length > 0 ? sortedSkills[sortedSkills.length - 1] : null;

    const sortedByDate = [...performances].sort(
      (a, b) =>
        new Date(b.sessionDate).getTime() - new Date(a.sessionDate).getTime(),
    );
    const latestDate = sortedByDate[0]?.sessionDate
      ? new Date(sortedByDate[0].sessionDate).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : null;

    return {
      avgScore: Math.round(avg * 10) / 10,
      highestSkill,
      lowestSkill,
      totalSessions: performances.length,
      peakScore: Math.round(peak * 10) / 10,
      latestDate,
    };
  }, [performances, skillScores]);

  const filteredSessions = useMemo(() => {
    const list = [...performances].sort(
      (a, b) =>
        new Date(b.sessionDate).getTime() - new Date(a.sessionDate).getTime(),
    );
    if (sessionRatingFilter === "high") {
      return list.filter((s) => (s.overallScore || 0) >= 8);
    }
    if (sessionRatingFilter === "low") {
      return list.filter((s) => (s.overallScore || 0) < 7);
    }
    return list;
  }, [performances, sessionRatingFilter]);

  if (!id) return <Navigate to="/players" replace />;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 rounded-lg" />
        <Skeleton className="h-96 rounded-lg" />
      </div>
    );
  }

  if (isError || !card || !student) {
    return (
      <EmptyState
        title="Player not found"
        description="This player may have been removed, or you don't have access."
        action={
          <Link
            to="/players"
            className="inline-flex items-center gap-1.5 text-volt-400 hover:underline text-sm"
          >
            <ArrowLeft size={14} /> Back to Players
          </Link>
        }
      />
    );
  }

  const toggleSessionExpand = (sessionId: string) => {
    setExpandedSessionIds((prev) => ({
      ...prev,
      [sessionId]: !prev[sessionId],
    }));
  };

  const handleDownloadCard = async () => {
    if (!cardRef.current) return;
    setIsDownloading(true);
    const toastId = toast.loading("Generating High-Res Card...");

    try {
      const pdf = new jsPDF("p", "px", [800, 1130]);
      const sections = cardRef.current.querySelectorAll(".card-page");

      for (let i = 0; i < sections.length; i++) {
        const canvas = await html2canvas(sections[i] as HTMLElement, {
          scale: 3,
          useCORS: true,
          backgroundColor: "#0f172a",
        });

        const imgData = canvas.toDataURL("image/png");
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

        if (i > 0) pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);
      }

      pdf.save(`${student.firstName}_${student.lastName}_Card.pdf`);
      toast.success("Card Downloaded!", { id: toastId });
    } catch {
      toast.error("Failed to generate PDF", { id: toastId });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleListOnTransfer = async (price: number, note: string) => {
    try {
      await listPlayer({
        studentId: student.id,
        data: { price, note: note || undefined },
      }).unwrap();
      toast.success("Player listed on Transfer Wall!");
      setTransferModal(false);
    } catch (err: any) {
      toast.error(err?.data?.message || "Couldn't list player — try again");
    }
  };

  // Only ever points at the real public player page once the guardian
  // has opted in (see Student.publicProfileEnabled / the toggle in
  // GuardianChildDetailPage) — printing a QR code for a page that isn't
  // public yet would just print a 404.
  const publicProfileUrl =
    student.publicProfileEnabled && student.publicProfileToken
      ? `${window.location.origin}/players/${student.publicProfileToken}`
      : null;

  return (
    <div className="space-y-3.5 sm:space-y-4 animate-fade-in">
      {/* Top Utility Bar: Breadcrumb & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <Link
            to="/players"
            className="hover:text-volt-400 transition-colors"
          >
            Players
          </Link>
          <span>›</span>
          {isArchived && (
            <>
              <span className="text-rose-500 font-semibold uppercase tracking-wider text-[11px]">
                Archived
              </span>
              <span>›</span>
            </>
          )}
          <span className="text-slate-900 dark:text-white font-medium">
            {student.firstName} {student.lastName}
          </span>
        </div>

        {/* Quick Actions & Actions Dropdown Menu */}
        <div
          className="flex items-center gap-1.5 sm:gap-2 relative"
          ref={actionsMenuRef}
        >
          {isArchived && canManageSquad && (
            <Button
              size="sm"
              variant="primary"
              icon={
                isRestoring ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <RotateCcw size={13} />
                )
              }
              onClick={handleRestoreStudent}
              disabled={isRestoring}
              className="!py-1 !px-2.5 text-xs bg-volt-400 text-pitch-900 hover:bg-volt-300 font-semibold shadow-sm"
            >
              Restore
            </Button>
          )}

          <Button
            size="sm"
            variant="secondary"
            icon={
              isDownloading ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <FileText size={13} />
              )
            }
            onClick={handleDownloadCard}
            disabled={isDownloading}
            className="!py-1 !px-2.5 text-xs hidden sm:inline-flex"
          >
            {isDownloading ? "Generating..." : "Card PDF"}
          </Button>

          <Button
            size="sm"
            variant="secondary"
            icon={<Pencil size={13} />}
            onClick={() => setEditModal(true)}
            className="!py-1 !px-2.5 text-xs hidden sm:inline-flex"
          >
            Edit
          </Button>

          {/* Actions Dropdown Button */}
          <button
            type="button"
            onClick={() => setActionsMenuOpen((prev) => !prev)}
            className={clsx(
              "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border shadow-sm transition-all duration-200 select-none",
              actionsMenuOpen
                ? "bg-slate-200 dark:bg-pitch-700 text-slate-900 dark:text-white border-volt-400/60 ring-2 ring-volt-400/20"
                : "bg-white hover:bg-slate-100 dark:bg-pitch-800 dark:hover:bg-pitch-700 text-slate-700 dark:text-slate-100 border-slate-200 dark:border-white/15",
            )}
            aria-haspopup="true"
            aria-expanded={actionsMenuOpen}
            title="Player actions"
          >
            <MoreVertical size={14} className="text-volt-500 shrink-0" />
            <span className="font-display font-bold uppercase tracking-wider text-[11px]">
              Actions
            </span>
            <ChevronDown
              size={12}
              className={clsx(
                "text-slate-400 transition-transform duration-200",
                actionsMenuOpen && "rotate-180 text-volt-500",
              )}
            />
          </button>

          {actionsMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-pitch-800 border border-slate-200 dark:border-white/15 shadow-2xl dark:shadow-[0_20px_50px_rgba(0,0,0,0.85)] z-50 p-1.5 animate-fade-in divide-y divide-slate-100 dark:divide-white/10">
              <div className="px-2.5 py-1.5 mb-0.5">
                <span className="text-3xs font-mono font-bold uppercase tracking-widest text-slate-400 dark:text-slate-400 block">
                  Player Actions
                </span>
              </div>

              <div className="py-1 space-y-0.5">
                {isArchived && canManageSquad && (
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={() => {
                      setActionsMenuOpen(false);
                      handleRestoreStudent();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors group"
                  >
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      {isRestoring ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <RotateCcw size={14} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="font-semibold block truncate">
                        Restore to Branch
                      </span>
                      <span className="text-[10px] text-emerald-600/70 dark:text-emerald-400/70 font-normal block truncate">
                        Re-add to active roster
                      </span>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={() => {
                    setActionsMenuOpen(false);
                    handleDownloadCard();
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-pitch-700 hover:text-slate-900 dark:hover:text-white transition-colors disabled:opacity-50 group"
                >
                  <div className="w-7 h-7 rounded-lg bg-volt-400/10 dark:bg-volt-400/15 text-volt-600 dark:text-volt-400 flex items-center justify-center shrink-0">
                    {isDownloading ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <FileText size={14} />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="font-semibold block truncate text-slate-900 dark:text-white">
                      {isDownloading ? "Generating..." : "Download Card PDF"}
                    </span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-400 font-normal block truncate">
                      High-res printable scout card
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    setEditModal(true);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-pitch-700 hover:text-slate-900 dark:hover:text-white transition-colors group"
                >
                  <div className="w-7 h-7 rounded-lg bg-blue-500/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Pencil size={14} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="font-semibold block truncate text-slate-900 dark:text-white">
                      Edit Details
                    </span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-400 font-normal block truncate">
                      Update squad & profile data
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    setReportModalOpen(true);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-pitch-700 hover:text-slate-900 dark:hover:text-white transition-colors group"
                >
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <FileText size={14} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="font-semibold block truncate text-slate-900 dark:text-white">
                      Generate Report
                    </span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-400 font-normal block truncate">
                      Comprehensive progress dossier
                    </span>
                  </div>
                </button>

                {canTransferFranchise && !isArchived && (
                  <button
                    type="button"
                    onClick={() => {
                      setActionsMenuOpen(false);
                      setFranchiseTransferModal(true);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-pitch-700 hover:text-slate-900 dark:hover:text-white transition-colors group"
                  >
                    <div className="w-7 h-7 rounded-lg bg-amber-500/10 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <ArrowLeftRight size={14} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="font-semibold block truncate text-slate-900 dark:text-white">
                        Transfer Branch
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-400 font-normal block truncate">
                        Move to another branch
                      </span>
                    </div>
                  </button>
                )}

                {!isArchived &&
                  student.transferStatus !== "listed" &&
                  student.transferStatus !== "sold" &&
                  transferWallEnabled && (
                    <button
                      type="button"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        setTransferModal(true);
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-pitch-700 hover:text-slate-900 dark:hover:text-white transition-colors group"
                    >
                      <div className="w-7 h-7 rounded-lg bg-ice-400/10 dark:bg-ice-400/15 text-ice-500 dark:text-ice-400 flex items-center justify-center shrink-0">
                        <Repeat2 size={14} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="font-semibold block truncate text-slate-900 dark:text-white">
                          List on Transfer Wall
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-400 font-normal block truncate">
                          Publish to recruitment market
                        </span>
                      </div>
                    </button>
                  )}

                <a
                  href={`mailto:${student.guardian.email}`}
                  onClick={() => setActionsMenuOpen(false)}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-pitch-700 hover:text-slate-900 dark:hover:text-white transition-colors group"
                >
                  <div className="w-7 h-7 rounded-lg bg-rose-500/10 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <Mail size={14} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="font-semibold block truncate text-slate-900 dark:text-white">
                      Message Guardian
                    </span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-400 font-normal block truncate">
                      {student.guardian.email}
                    </span>
                  </div>
                </a>

                {canManageSquad && !isArchived && (
                  <>
                    <div className="border-t border-slate-100 dark:border-white/5 my-1" />
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => {
                        setActionsMenuOpen(false);
                        handleDeleteStudent();
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 transition-colors group"
                    >
                      <div className="w-7 h-7 rounded-lg bg-rose-500/10 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                        {isDeleting ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Trash2 size={14} />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="font-semibold block truncate">
                          Archive / Remove Player
                        </span>
                        <span className="text-[10px] text-rose-500/80 dark:text-rose-400/70 font-normal block truncate">
                          Release slot & move to archived
                        </span>
                      </div>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Prominent Archived & Soft-Deleted Player Banner (Compact) */}
      {isArchived && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 dark:bg-rose-950/40 p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 backdrop-blur-sm shadow-sm animate-fade-in">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 ring-1 ring-rose-500/30">
              <Archive size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wide">
                  {student.status === "dropped_out"
                    ? "Dropped Out & Archived Player"
                    : "Archived & Soft-Deleted Player"}
                </h3>
                <Badge
                  variant="red"
                  className="font-bold text-[10px] uppercase tracking-wider"
                >
                  {student.status === "dropped_out"
                    ? "Dropped Out"
                    : "Off-Squad"}
                </Badge>
                {student.deletedAt && (
                  <span className="text-xs text-rose-600/80 dark:text-rose-400/70 font-mono">
                    Archived on{" "}
                    {new Date(student.deletedAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                )}
              </div>
              <p className="text-xs text-rose-600/90 dark:text-rose-300/80 mt-0.5">
                {student.status === "dropped_out"
                  ? "This player has dropped out. Slot released, while performance, attendance, notes, and fees are preserved."
                  : "Removed from active squad. Slot released, but historical records are fully preserved."}
              </p>
            </div>
          </div>
          {canManageSquad && (
            <Button
              size="sm"
              variant="primary"
              icon={
                isRestoring ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <RotateCcw size={13} />
                )
              }
              onClick={handleRestoreStudent}
              disabled={isRestoring}
              className="shrink-0 bg-rose-600 hover:bg-rose-500 text-white border-0 shadow-lg shadow-rose-600/20 font-semibold !py-1 !px-3 text-xs"
            >
              {isRestoring ? "Restoring..." : "Restore to Squad"}
            </Button>
          )}
        </div>
      )}

      {/* Executive Athlete Hero Section: Left-Anchored Showcase + Horizontal Telemetry */}
      <div className="card overflow-hidden relative shadow-lg border-slate-200 dark:border-white/10 bg-white dark:bg-pitch-900">
        <div className="p-3.5 sm:p-4.5 lg:p-5 relative">
          <div className="flex flex-col md:flex-row items-center md:items-stretch gap-4 sm:gap-6">
            {/* LEFT: Athlete Stage (Clean outer wrapper, filled inner card container) */}
            <div className="relative shrink-0 flex flex-col items-center justify-center">
              {/* Inner Athlete Capsule: Holds the filled visual and the #0 MIDFIELDER U-15 section */}
              <div className="relative w-44 sm:w-48 lg:w-52 rounded-2xl bg-slate-100 dark:bg-pitch-950 shadow-md flex flex-col items-center overflow-hidden">
                {/* Athlete Visual Stage (z-10, filled image flush to edges and dome) */}
                <div className="relative z-10 flex items-end justify-center w-full h-44 sm:h-48 overflow-hidden">
                  {student.photo && !studentPhotoError ? (
                    <img
                      src={student.photo}
                      alt={`${student.firstName} ${student.lastName}`}
                      onError={() => setStudentPhotoError(true)}
                      className="h-full w-full object-cover object-top select-none pointer-events-none relative z-10"
                    />
                  ) : (
                    <div className="w-full h-full flex items-end justify-center">
                      <PlayerPlaceholder
                        image={mannequinPng}
                        name={`${student.firstName} ${student.lastName}`}
                        number={student.jerseyNumber ?? 0}
                        nameTop="25%"
                        numberTop="35%"
                        nameSize="12px"
                        numberSize="64px"
                        nameWidth="80%"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  {/* Jersey Badge Overlay */}
                  {student.jerseyNumber !== undefined && (
                    <div className="absolute top-2 left-2 z-30 px-2 py-0.5 rounded-md bg-pitch-950/85 text-volt-400 font-display font-black text-2xs sm:text-xs border border-volt-400/40 backdrop-blur-md shadow-md">
                      #{student.jerseyNumber}
                    </div>
                  )}

                  {/* Top-Right Card Actions: Archived Badge, AI Prompt Generator & Photo Upload */}
                  <div className="absolute top-2 right-2 z-30 flex items-center gap-1.5">
                    {isArchived && (
                      <div className="px-1.5 py-0.5 rounded-md bg-rose-950/90 text-rose-300 font-display font-bold text-3xs border border-rose-500/40 uppercase tracking-wider backdrop-blur-md shadow-md">
                        {student.status === "dropped_out"
                          ? "Dropped"
                          : "Archived"}
                      </div>
                    )}

                    {/* AI Photo Prompt Helper Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setAiPromptOpen(true);
                      }}
                      className="bg-pitch-900/90 hover:bg-volt-400 hover:text-pitch-900 text-volt-400 border border-volt-400/40 rounded-full p-1.5 transition-all shadow-md hover:scale-105 active:scale-95 cursor-pointer"
                      aria-label="Generate AI photo prompt"
                      title="Generate AI photo prompt"
                    >
                      <Sparkles size={12} />
                    </button>

                    {/* Photo Upload Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        photoInputRef.current?.click();
                      }}
                      disabled={uploadingPhoto}
                      className="bg-pitch-900/90 hover:bg-volt-400 hover:text-pitch-900 text-white border border-white/20 rounded-full p-1.5 transition-all shadow-md disabled:opacity-60 hover:scale-105 active:scale-95 cursor-pointer"
                      aria-label="Change photo"
                      title="Upload player photo"
                    >
                      {uploadingPhoto ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Camera size={12} />
                      )}
                    </button>
                  </div>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => handlePhotoChange(e.target.files?.[0])}
                  />
                </div>

                {/* Stadium Hemisphere Podium Pedestal (z-20, bottom of player tucks behind) */}
                <div className="relative w-full -mt-5 sm:-mt-6 z-20 flex flex-col items-center">
                  <div className="w-full overflow-visible leading-none">
                    <svg
                      viewBox="0 0 300 45"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-full h-6 sm:h-7 block -mb-[1px] overflow-visible"
                      preserveAspectRatio="none"
                    >
                      <defs>
                        <linearGradient
                          id="domeRimGlow"
                          x1="0%"
                          y1="0%"
                          x2="100%"
                          y2="0%"
                        >
                          <stop
                            offset="0%"
                            stopColor="#ccff00"
                            stopOpacity="0"
                          />
                          <stop
                            offset="25%"
                            stopColor="#ccff00"
                            stopOpacity="0.6"
                          />
                          <stop
                            offset="50%"
                            stopColor="#ccff00"
                            stopOpacity="1"
                          />
                          <stop
                            offset="75%"
                            stopColor="#ccff00"
                            stopOpacity="0.6"
                          />
                          <stop
                            offset="100%"
                            stopColor="#ccff00"
                            stopOpacity="0"
                          />
                        </linearGradient>
                      </defs>

                      {/* Smooth Dome Crest Solid Surface */}
                      <path
                        d="M 0,45 Q 150,5 300,45 L 300,45 L 0,45 Z"
                        className="fill-slate-100 dark:fill-pitch-950"
                      />

                      {/* Glowing Volt Horizon Arc Line */}
                      <path
                        d="M 0,45 Q 150,5 300,45"
                        stroke="url(#domeRimGlow)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />

                      {/* Technical Horizon Coordinate Markings */}
                      <path
                        d="M 0,45 Q 150,5 300,45"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeDasharray="2 12"
                        className="text-volt-400/40"
                      />
                    </svg>
                  </div>

                  {/* Pedestal Console Bar: #0 MIDFIELDER U-15 */}
                  <div className="w-full bg-slate-100 dark:bg-pitch-950 px-2.5 py-1.5 text-center">
                    <div className="flex items-center justify-between text-3xs font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <span className="text-volt-600 dark:text-volt-400">
                        #{student.jerseyNumber ?? 0}
                      </span>
                      <span>{student.position || "Player"}</span>
                      <span>{student.ageGroup || "All"}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT: Executive Profile Information & Key KPI Tiles */}
            <div className="flex-1 min-w-0 flex flex-col justify-between gap-3 sm:gap-4">
              {/* Header: Player Name, Position, Squad, Status & Badges */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-slate-200/80 dark:border-white/10">
                <div>
                  <h1 className="font-display font-black text-xl sm:text-2xl lg:text-3xl uppercase tracking-tight text-slate-900 dark:text-white leading-tight">
                    {student.firstName}{" "}
                    <span className="text-volt-600 dark:text-volt-400">
                      {student.lastName}
                    </span>
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5 flex items-center gap-2 flex-wrap">
                    <span className="text-slate-800 dark:text-slate-200 font-bold uppercase">
                      {student.position || "Player"}
                    </span>
                    <span>•</span>
                    <span>{student.ageGroup || "All"} Division</span>
                    {student.nationality && (
                      <>
                        <span>•</span>
                        <span>{student.nationality}</span>
                      </>
                    )}
                    <span>•</span>
                    <span className="text-volt-600 dark:text-volt-400 font-semibold">
                      {studentTeamName || "Unassigned Squad"}
                    </span>
                  </p>
                </div>

                {/* Status Selector & Badges Row */}
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Status Dropdown / Badge */}
                  {isArchived ? (
                    <span className="inline-flex items-center px-2 py-1 rounded-lg text-3xs font-mono font-bold text-rose-500 uppercase bg-rose-500/10 border border-rose-500/25">
                      {student.status === "dropped_out"
                        ? "Dropped"
                        : "Archived"}
                    </span>
                  ) : canEditStatus ? (
                    <div className="inline-block relative">
                      <Select
                        value={student.status}
                        disabled={statusUpdating}
                        onChange={(e) =>
                          handleStatusChange(e.target.value as StudentStatus)
                        }
                        className={clsx(
                          "!py-1 !px-2.5 !text-xs font-bold uppercase tracking-wider border rounded-xl inline-block h-[30px] cursor-pointer leading-none shadow-xs",
                          student.status === "active"
                            ? "text-field-500 dark:text-field-400 border-field-400/30 bg-field-400/10"
                            : student.status === "inactive"
                              ? "text-amber-600 dark:text-amber-400 border-amber-400/30 bg-amber-400/10"
                              : "text-ember-500 dark:text-ember-400 border-ember-400/30 bg-ember-400/10",
                        )}
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive (Paused)</option>
                        <option value="on_leave">On Leave</option>
                        <option value="graduated">Graduated</option>
                        <option value="dropped_out">Dropped</option>
                      </Select>
                    </div>
                  ) : (
                    <span className="inline-flex items-center px-2 py-1 rounded-xl text-xs font-mono font-bold text-field-500 uppercase bg-field-400/10 border border-field-400/25">
                      {student.status.replace("_", " ")}
                    </span>
                  )}

                  {/* Selection Status Badge */}
                  {student.selectionStatus && (
                    <Badge
                      variant={
                        student.selectionStatus === "selected"
                          ? "green"
                          : student.selectionStatus === "shortlisted"
                            ? "blue"
                            : "gray"
                      }
                      className="!text-xs uppercase font-bold !py-1 !px-2.5 rounded-xl"
                    >
                      {student.selectionStatus.replace("_", " ")}
                    </Badge>
                  )}

                  {/* Transfer Status Badges */}
                  {student.transferStatus === "listed" && (
                    <Badge
                      variant="blue"
                      className="!text-xs !py-1 !px-2.5 rounded-xl"
                    >
                      ↔ Transfer Wall
                    </Badge>
                  )}
                  {student.transferStatus === "sold" && (
                    <Badge
                      variant="green"
                      className="!text-xs !py-1 !px-2.5 rounded-xl"
                    >
                      Transferred
                    </Badge>
                  )}
                </div>
              </div>

              {/* Inactive Player Notice Banner */}
              {student.status === "inactive" && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-700 dark:text-amber-300">
                  <div className="flex items-start gap-2.5">
                    <PauseCircle size={18} className="text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Player is currently Inactive (Training Paused)</p>
                      <p className="text-[11px] text-amber-600/80 dark:text-amber-300/80 mt-0.5">
                        This player is paused and excluded from training attendance and match sheets. They remain enrolled on the squad roster. To release a subscription slot, archive the player.
                      </p>
                    </div>
                  </div>
                  {canEditStatus && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleStatusChange("active")}
                      className="bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 dark:text-amber-200 border-amber-500/30 shrink-0"
                    >
                      Set to Active
                    </Button>
                  )}
                </div>
              )}

              {/* 3 Executive KPI Cards Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 items-stretch">
                {/* KPI 1: Overall Rating (OVR) */}
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-pitch-950/70 border border-slate-200/80 dark:border-white/10 shadow-xs flex flex-col justify-between hover:border-volt-400/40 dark:hover:border-volt-400/30 transition-all">
                  <div className="flex items-center justify-between mb-1">
                    <span className="flex items-center gap-1.5 text-3xs font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Star size={12} className="text-volt-500 fill-volt-500" />{" "}
                      Overall Rating
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-3xs font-mono font-bold uppercase tracking-wider bg-volt-400/10 text-volt-600 dark:text-volt-400 border border-volt-400/20">
                      {student.overallRating >= 8.5
                        ? "Elite"
                        : student.overallRating >= 7
                          ? "Standout"
                          : "Dev"}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-1.5 my-1">
                    <span
                      className={clsx(
                        "font-display font-black text-2xl sm:text-3xl tabular-nums leading-none tracking-tight",
                        getRatingColor(student.overallRating),
                      )}
                    >
                      {student.overallRating.toFixed(1)}
                    </span>
                    <span className="text-3xs text-slate-400 font-mono">
                      / 10.0 OVR
                    </span>
                  </div>

                  <div>
                    <div className="w-full bg-slate-200 dark:bg-pitch-800 h-1.5 rounded-full overflow-hidden mb-1">
                      <div
                        className="h-full bg-gradient-to-r from-volt-500 to-volt-400 rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, (student.overallRating / 10) * 100)}%`,
                        }}
                      />
                    </div>
                    <span className="text-3xs font-mono text-slate-400 block truncate">
                      {performances.length} Evaluations Logged
                    </span>
                  </div>
                </div>

                {/* KPI 2: Attendance & Reliability */}
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-pitch-950/70 border border-slate-200/80 dark:border-white/10 shadow-xs flex flex-col justify-between hover:border-field-400/40 dark:hover:border-field-400/30 transition-all">
                  <div className="flex items-center justify-between mb-1">
                    <span className="flex items-center gap-1.5 text-3xs font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Check size={12} className="text-field-500" /> Attendance
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-3xs font-mono font-bold uppercase tracking-wider bg-field-400/10 text-field-600 dark:text-field-400 border border-field-400/20">
                      Reliable
                    </span>
                  </div>

                  <div className="flex items-baseline gap-1.5 my-1">
                    <span className="font-display font-black text-2xl sm:text-3xl text-field-500 dark:text-field-400 tabular-nums leading-none tracking-tight">
                      {student.attendancePercentage}%
                    </span>
                    <span className="text-3xs text-slate-400 font-mono">
                      Reliability
                    </span>
                  </div>

                  <div>
                    <div className="w-full bg-slate-200 dark:bg-pitch-800 h-1.5 rounded-full overflow-hidden mb-1">
                      <div
                        className="h-full bg-gradient-to-r from-field-500 to-field-400 rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, student.attendancePercentage)}%`,
                        }}
                      />
                    </div>
                    <span className="text-3xs font-mono text-slate-400 block truncate">
                      {attendance.length} Total Sessions
                    </span>
                  </div>
                </div>

                {/* KPI 3: Branch & Squad Roster */}
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-pitch-950/70 border border-slate-200/80 dark:border-white/10 shadow-xs flex flex-col justify-between hover:border-volt-400/40 dark:hover:border-volt-400/30 transition-all">
                  <div className="flex items-center justify-between mb-1">
                    <span className="flex items-center gap-1.5 text-3xs font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <MapPin size={12} className="text-volt-500" /> Club &
                      Branch
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-3xs font-mono font-bold uppercase tracking-wider bg-volt-400/10 text-volt-600 dark:text-volt-400 border border-volt-400/20">
                      Branch
                    </span>
                  </div>

                  <div className="my-1">
                    <p className="font-display font-black text-base sm:text-lg text-slate-900 dark:text-white truncate">
                      {franchise?.name || "Main Academy"}
                    </p>
                    <p className="text-3xs text-slate-500 dark:text-slate-400 font-mono truncate">
                      Squad:{" "}
                      <span className="text-slate-800 dark:text-slate-200 font-semibold">
                        {studentTeamName || "Unassigned"}
                      </span>
                    </p>
                  </div>

                  <div className="pt-1 border-t border-slate-200/60 dark:border-white/5">
                    <span className="text-3xs font-mono text-slate-400 block truncate">
                      Phase:{" "}
                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                        {student.selectionPhase ||
                          student.selectionStatus.replace("_", " ")}
                      </span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* HIDDEN CARD TEMPLATE FOR PDF */}
          <div className="fixed left-[-9999px] top-0 bg-black">
            <div ref={cardRef} className="w-[800px] font-display">
              {/* FRONT OF CARD: ELITE PERFORMANCE VIEW */}
              <div
                className="card-page bg-[#050505] w-[800px] h-[1130px] relative overflow-hidden flex flex-col items-center border-[20px] border-volt-400 p-12"
                style={{ pageBreakAfter: "always", breakAfter: "page" }}
              >
                <div
                  className="absolute inset-0 opacity-10"
                  style={{
                    backgroundImage:
                      "radial-gradient(#ccff00 0.5px, transparent 0.5px)",
                    backgroundSize: "24px 24px",
                  }}
                />
                <div className="absolute top-[-10%] right-[-10%] w-[600px] h-[600px] bg-volt-400/20 rounded-full blur-[120px]" />

                <div className="z-20 w-full flex justify-between items-start mb-6">
                  <div className="bg-volt-400 h-12 px-6 flex items-center justify-center">
                    <span className="text-black font-black italic text-2xl leading-none relative top-[1px]">
                      ELITE SERIES
                    </span>
                  </div>
                  <div className="text-right">
                    <p className="text-volt-400 font-black text-6xl leading-none">
                      {student.overallRating.toFixed(1)}
                    </p>
                    <p className="text-white/50 text-lg uppercase tracking-widest font-thin mt-1">
                      OVR Rating
                    </p>
                  </div>
                </div>

                <div className="relative flex-1 flex items-center justify-center w-full">
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-[420px] font-900 text-white/[0.03] italic leading-none select-none">
                      {student.jerseyNumber ?? ""}
                    </span>
                  </div>
                  <div className="relative z-10 p-2">
                    <div className="absolute inset-0 border-2 border-volt-400/30 skew-x-[-3deg] scale-105" />
                    <div className="absolute inset-0 border border-volt-400 skew-x-[3deg] scale-100" />
                    <div className="relative bg-gradient-to-b from-white/5 to-transparent p-1 backdrop-blur-sm overflow-hidden">
                      <img
                        src={student.photo ?? mannequinPng}
                        crossOrigin="anonymous"
                        className="h-[550px] relative z-10 drop-shadow-[0_20px_40px_rgba(0,0,0,0.8)] object-contain"
                        alt="Player"
                      />
                    </div>
                  </div>
                </div>

                <div className="w-full z-20 text-center pb-10">
                  <h1 className="text-8xl font-900 text-white uppercase tracking-tighter leading-none mb-2">
                    {student.lastName}
                  </h1>
                  <p className="text-volt-400 font-900 text-3xl uppercase italic tracking-widest mb-6">
                    {student.firstName}
                  </p>
                  <div className="flex justify-center gap-16">
                    <div className="text-center">
                      <p className="text-white font-900 text-2xl uppercase italic">
                        {student.position ?? "—"}
                      </p>
                      <p className="text-white/40 text-[10px] uppercase font-bold tracking-[0.3em]">
                        Position
                      </p>
                    </div>
                    <div className="text-center">
                      <p className="text-white font-900 text-2xl uppercase italic">
                        #{student.jerseyNumber ?? "—"}
                      </p>
                      <p className="text-white/40 text-[10px] uppercase font-bold tracking-[0.3em]">
                        Squad No
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* BACK OF CARD: ANALYTICS VIEW */}
              <div
                className="card-page bg-[#0a0a0a] w-[800px] h-[1130px] relative overflow-hidden flex flex-col border-[20px] border-white/10 p-12"
                style={{ pageBreakBefore: "always", breakBefore: "page" }}
              >
                <div className="flex justify-between items-end border-b-2 border-white/10 pb-8">
                  <div>
                    <h3 className="text-5xl text-white font-900 uppercase tracking-tighter leading-none">
                      Technical <span className="text-volt-400">Breakdown</span>
                    </h3>
                    <p className="text-white/30 font-bold uppercase tracking-[0.4em] mt-2 text-[10px]">
                      Verified Branch Data • {new Date().getFullYear()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-volt-400 font-mono text-xl">
                      ID-{student.id.slice(-6).toUpperCase()}
                    </p>
                  </div>
                </div>

                <div className="mt-12 space-y-8">
                  {skillScores.length === 0 && (
                    <p className="text-white/30 text-lg italic">
                      No performance data logged yet.
                    </p>
                  )}
                  {skillScores.map((skill) => (
                    <div key={skill.parameter} className="group">
                      <div className="flex justify-between items-end mb-2">
                        <span className="text-white font-900 uppercase tracking-widest text-lg">
                          {skill.parameter}
                        </span>
                        <span className="text-volt-400 font-900 text-2xl italic">
                          {Math.round(skill.score * 10)}
                        </span>
                      </div>
                      <div className="h-4 bg-white/5 rounded-full overflow-hidden flex">
                        <div
                          className="h-full bg-volt-400 shadow-[0_0_15px_rgba(204,255,0,0.5)]"
                          style={{ width: `${skill.score * 10}%` }}
                        />
                        <div className="h-full bg-white/10 flex-1" />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-auto grid grid-cols-12 gap-8 pt-12 border-t border-white/10">
                  <div className="col-span-8 grid grid-cols-2 gap-6">
                    <div>
                      <p className="text-white/20 text-[10px] uppercase font-black tracking-widest mb-1">
                        Guardian
                      </p>
                      <p className="text-white font-bold text-lg">
                        {student.guardian.name}
                      </p>
                      <p className="text-volt-400 font-mono text-sm">
                        {student.guardian.phone}
                      </p>
                    </div>
                    <div>
                      <p className="text-white/20 text-[10px] uppercase font-black tracking-widest mb-1">
                        Bio Metrics
                      </p>
                      <p className="text-white font-bold text-lg">
                        Group: {student.medicalInfo.bloodGroup ?? "N/A"}
                      </p>
                      <p className="text-white/40 text-sm italic">
                        {student.ageGroup} Division
                      </p>
                    </div>
                  </div>
                  <div className="col-span-4 flex flex-col items-end">
                    {publicProfileUrl ? (
                      <>
                        <div className="bg-white p-2 rounded-xl">
                          <QRCode
                            value={publicProfileUrl}
                            size={110}
                            level="H"
                            bgColor="#FFFFFF"
                            fgColor="#000000"
                          />
                        </div>
                        <p className="text-white/30 text-[9px] uppercase font-black mt-3 tracking-tighter text-right">
                          Scan for player profile
                        </p>
                      </>
                    ) : (
                      <div className="border border-dashed border-white/15 rounded-xl px-3 py-4 w-[130px] text-center">
                        <p className="text-white/30 text-[8px] uppercase font-black tracking-tighter leading-relaxed">
                          Public page not yet enabled by guardian
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 opacity-10">
                  <p className="text-[8px] font-black uppercase tracking-[1em] text-white whitespace-nowrap">
                    AUTHENTIC SCOUT CARD
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-pitch-800 p-1 rounded border border-slate-200 dark:border-white/5 w-max">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={clsx(
                "px-3.5 sm:px-4 py-1.5 rounded text-xs font-display font-bold uppercase tracking-wide transition-all duration-150 whitespace-nowrap",
                activeTab === tab
                  ? "bg-volt-400 text-pitch-900 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white",
              )}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Overview tab */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card p-5">
            <p className="section-title mb-4">Skill Profile</p>
            {skillScores.length === 0 ? (
              <EmptyState
                title="No performance data yet"
                description="Skill scores appear once a coach logs a session."
              />
            ) : (
              <>
                <ResponsiveContainer width="100%" height={200}>
                  <RadarChart data={skillScores}>
                    <PolarGrid stroke="rgba(100,116,139,0.2)" />
                    <PolarAngleAxis
                      dataKey="parameter"
                      tick={{ fill: "#64748b", fontSize: 10 }}
                    />
                    <Radar
                      dataKey="score"
                      stroke="#ccff00"
                      fill="#ccff00"
                      fillOpacity={0.12}
                      strokeWidth={2}
                      dot={{ fill: "#ccff00", r: 3, strokeWidth: 0 }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
                <div className="space-y-2 mt-4">
                  {skillScores.map((s) => (
                    <div key={s.parameter} className="flex items-center gap-2">
                      <span className="text-2xs text-slate-500 w-24">
                        {s.parameter}
                      </span>
                      <div className="flex-1 h-1.5 bg-slate-200 dark:bg-pitch-600 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-volt-400 transition-all duration-500"
                          style={{ width: `${s.score * 10}%` }}
                        />
                      </div>
                      <span className="font-display font-bold text-xs text-volt-400 w-6 text-right">
                        {s.score}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="card p-5">
            <p className="section-title mb-4">Performance Trend</p>
            {sessionHistory.length === 0 ? (
              <EmptyState
                title="No sessions logged yet"
                description="Trend appears once performance is recorded."
              />
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={sessionHistory}>
                  <CartesianGrid
                    stroke="rgba(100,116,139,0.15)"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="session"
                    tick={{ fill: "#64748b", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 10]}
                    tick={{ fill: "#64748b", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#0f172a",
                      border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: 6,
                      fontSize: 12,
                      color: "#fff",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="score"
                    stroke="#16a34a"
                    activeDot={{ r: 6 }}
                    strokeWidth={2}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}

            <div className="mt-4 space-y-2">
              <p className="section-title">Recent Remarks</p>
              {remarks.length === 0 && (
                <p className="text-xs text-slate-500">No coach remarks yet.</p>
              )}
              {remarks.slice(0, 5).map((r) => (
                <div
                  key={r._id}
                  className="bg-slate-50 dark:bg-pitch-700 border border-slate-200 dark:border-white/5 rounded p-3 border-l-2 border-volt-400"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-2xs text-volt-500 dark:text-volt-400 font-semibold">
                      {r.coachId
                        ? `${r.coachId.firstName} ${r.coachId.lastName}`
                        : "Coach"}
                    </span>
                    <span className="text-2xs text-slate-500 dark:text-slate-600">
                      {new Date(r.date).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 italic">
                    "{r.text}"
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Attendance tab */}
      {activeTab === "attendance" && (
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <p className="section-title">Attendance History</p>
            <span className="font-display font-extrabold text-field-400 text-2xl">
              {student.attendancePercentage}%
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-2">
            {[
              {
                label: "Present",
                value: attendanceCounts.present,
                color: "text-field-400",
              },
              {
                label: "Late",
                value: attendanceCounts.late,
                color: "text-volt-400",
              },
              {
                label: "Absent",
                value: attendanceCounts.absent,
                color: "text-ember-400",
              },
              {
                label: "Excused",
                value: attendanceCounts.excused,
                color: "text-ice-400",
              },
            ].map((s) => (
              <div key={s.label} className="card p-3 text-center">
                <p className={clsx("font-display font-900 text-2xl", s.color)}>
                  {s.value}
                </p>
                <p className="text-2xs text-slate-500 uppercase tracking-wide mt-0.5">
                  {s.label}
                </p>
              </div>
            ))}
          </div>
          {attendance.length === 0 ? (
            <EmptyState title="No attendance recorded yet" />
          ) : (
            <div className="space-y-2">
              {attendance.map((entry, i) => (
                <div
                  key={i}
                  id={`entity-${(entry as any).sessionId || (entry as any)._id || i}`}
                  data-highlight-id={(entry as any).sessionId || (entry as any)._id}
                  className="flex items-center gap-3 py-2 border-b border-white/4"
                >
                  <div
                    className={clsx(
                      "w-2 h-2 rounded-full",
                      attendanceColors[entry.status],
                    )}
                  />
                  <span className="text-sm text-slate-300 flex-1">
                    {new Date(entry.sessionDate).toLocaleDateString("en-IN", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                  <span
                    className={clsx(
                      "text-xs font-semibold uppercase",
                      attendanceTextColors[entry.status],
                    )}
                  >
                    {entry.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Performance tab - Simplified & Analytical View */}
      {activeTab === "performance" && (
        <div className="space-y-6">
          {/* 1. Executive Performance Analytics Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* OVR Rating Card */}
            <div className="card p-4 bg-white dark:bg-gradient-to-br dark:from-pitch-800 dark:to-pitch-900/90 border border-slate-200 dark:border-white/10 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-2xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Average Rating
                </span>
                <span className="w-7 h-7 rounded-lg bg-volt-400/10 text-volt-500 dark:text-volt-400 flex items-center justify-center">
                  <Star
                    size={14}
                    className="fill-volt-400/30 text-volt-500 dark:text-volt-400"
                  />
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span
                  className={clsx(
                    "font-display font-black text-3xl",
                    getRatingColor(performanceStats.avgScore),
                  )}
                >
                  {performanceStats.avgScore > 0
                    ? performanceStats.avgScore.toFixed(1)
                    : "—"}
                </span>
                <span className="text-xs text-slate-500 font-mono">/ 10</span>
                {performanceStats.avgScore > 0 && (
                  <span
                    className={clsx(
                      "text-2xs font-bold px-2 py-0.5 rounded-full border ml-auto",
                      getRatingTier(performanceStats.avgScore).color,
                    )}
                  >
                    {getRatingTier(performanceStats.avgScore).label}
                  </span>
                )}
              </div>
              <p className="text-2xs text-slate-500 mt-1 font-mono">
                {performanceStats.totalSessions > 0
                  ? `Peak: ${performanceStats.peakScore.toFixed(1)} / 10 across ${performanceStats.totalSessions} sessions`
                  : "No sessions evaluated"}
              </p>
            </div>

            {/* Key Strength Card */}
            <div className="card p-4 bg-white dark:bg-gradient-to-br dark:from-pitch-800 dark:to-pitch-900/90 border border-slate-200 dark:border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-2xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Top Strength
                </span>
                <span className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 flex items-center justify-center">
                  <Zap size={14} />
                </span>
              </div>
              <div className="mt-2">
                <div className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                  {performanceStats.highestSkill?.parameter ?? "—"}
                </div>
                <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">
                  {performanceStats.highestSkill
                    ? `${performanceStats.highestSkill.score.toFixed(1)} / 10 Avg`
                    : "Awaiting evaluations"}
                </div>
              </div>
              <p className="text-2xs text-slate-500 mt-1">
                Player's highest-rated technical skill
              </p>
            </div>

            {/* Development Focus Card */}
            <div className="card p-4 bg-white dark:bg-gradient-to-br dark:from-pitch-800 dark:to-pitch-900/90 border border-slate-200 dark:border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-2xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Growth Focus
                </span>
                <span className="w-7 h-7 rounded-lg bg-amber-400/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Target size={14} />
                </span>
              </div>
              <div className="mt-2">
                <div className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                  {performanceStats.lowestSkill?.parameter ?? "—"}
                </div>
                <div className="text-xs font-mono text-amber-600 dark:text-amber-400 font-bold mt-0.5">
                  {performanceStats.lowestSkill
                    ? `${performanceStats.lowestSkill.score.toFixed(1)} / 10 Avg`
                    : "Awaiting evaluations"}
                </div>
              </div>
              <p className="text-2xs text-slate-500 mt-1">
                Key area for coaching development
              </p>
            </div>

            {/* Total Evaluations Card */}
            <div className="card p-4 bg-white dark:bg-gradient-to-br dark:from-pitch-800 dark:to-pitch-900/90 border border-slate-200 dark:border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-2xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Track Record
                </span>
                <span className="w-7 h-7 rounded-lg bg-sky-500/10 text-sky-600 dark:text-ice-400 flex items-center justify-center">
                  <Award size={14} />
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                  {performanceStats.totalSessions}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Sessions
                </span>
              </div>
              <p className="text-2xs text-slate-500 mt-1 font-mono truncate">
                {performanceStats.latestDate
                  ? `Latest: ${performanceStats.latestDate}`
                  : "No evaluations on file"}
              </p>
            </div>
          </div>

          {/* 2. Visual Skill Profile & Progression Trend (2 Columns) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Skill Mastery Breakdown */}
            <div className="card p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-white/5 pb-3">
                <div>
                  <h3 className="section-title text-slate-900 dark:text-white flex items-center gap-2">
                    <SlidersHorizontal size={15} className="text-volt-400" />
                    Skill Mastery Breakdown
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Category rollups with expandable drill submetrics for staff.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {majorSkillScores.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (expandedCategories.size > 0) {
                          setExpandedCategories(new Set());
                        } else {
                          setExpandedCategories(
                            new Set(majorSkillScores.map((c) => c.category)),
                          );
                        }
                      }}
                      className="text-2xs font-semibold text-volt-400 hover:text-volt-300 transition-colors uppercase tracking-wider px-2 py-0.5 rounded bg-volt-400/10 border border-volt-400/20"
                    >
                      {expandedCategories.size > 0 ? "Collapse All" : "Expand Submetrics"}
                    </button>
                  )}
                  <span className="text-2xs font-mono text-slate-500 uppercase">
                    {majorSkillScores.length > 0
                      ? `${majorSkillScores.length} Categories`
                      : `${skillScores.length} Skills`}
                  </span>
                </div>
              </div>

              {skillScores.length === 0 ? (
                <EmptyState
                  title="No skill data yet"
                  description="Ratings will aggregate here as coaches log session evaluations."
                />
              ) : majorSkillScores.length > 0 ? (
                <div className="space-y-3 pt-1">
                  {majorSkillScores.map((cat) => {
                    const ratingTier = getRatingTier(cat.score);
                    const isExpanded = expandedCategories.has(cat.category);
                    return (
                      <div
                        key={cat.category}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-pitch-900/40 border border-slate-200/80 dark:border-white/5 space-y-2 transition-all"
                      >
                        <div
                          onClick={() => toggleCategory(cat.category)}
                          className="flex items-center justify-between text-xs cursor-pointer select-none group"
                        >
                          <div className="flex items-center gap-2">
                            {cat.submetrics && cat.submetrics.length > 0 && (
                              <ChevronDown
                                size={14}
                                className={clsx(
                                  "text-slate-400 group-hover:text-volt-400 transition-transform duration-200",
                                  isExpanded ? "rotate-180" : "",
                                )}
                              />
                            )}
                            <span className="text-slate-900 dark:text-white font-bold text-sm">
                              {cat.category}
                            </span>
                            {cat.submetrics && cat.submetrics.length > 0 && (
                              <span className="text-2xs text-slate-400 font-mono">
                                ({cat.submetrics.length} metrics)
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={clsx(
                                "text-2xs font-bold px-1.5 py-0.5 rounded border",
                                ratingTier.color,
                              )}
                            >
                              {ratingTier.label}
                            </span>
                            <span className="font-mono font-bold text-volt-400 w-12 text-right">
                              {cat.score.toFixed(1)}{" "}
                              <span className="text-slate-500 text-2xs font-normal">
                                /10
                              </span>
                            </span>
                          </div>
                        </div>

                        <div className="h-2 w-full bg-slate-200 dark:bg-pitch-900 rounded-full overflow-hidden border border-slate-300 dark:border-white/5">
                          <div
                            className={clsx(
                              "h-full transition-all duration-500 rounded-full",
                              cat.score >= 8.5
                                ? "bg-emerald-400"
                                : cat.score >= 7.0
                                  ? "bg-volt-400"
                                  : cat.score >= 5.5
                                    ? "bg-amber-400"
                                    : "bg-rose-500",
                            )}
                            style={{
                              width: `${Math.min(100, Math.max(0, (cat.score / 10) * 100))}%`,
                            }}
                          />
                        </div>

                        {/* Expandable submetrics breakdown for coaches and managers */}
                        {isExpanded && cat.submetrics && cat.submetrics.length > 0 && (
                          <div className="mt-2.5 pt-2 border-t border-slate-200/80 dark:border-white/5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {cat.submetrics.map((sub) => {
                              const subTier = getRatingTier(sub.score);
                              return (
                                <div
                                  key={sub.parameter}
                                  className="p-2 rounded-lg bg-white/70 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/5 flex flex-col justify-between gap-1"
                                >
                                  <div className="flex items-center justify-between text-2xs">
                                    <span className="text-slate-700 dark:text-slate-300 font-medium">
                                      {sub.parameter}
                                    </span>
                                    <span className="font-mono font-bold text-volt-400">
                                      {sub.score.toFixed(1)} / 10
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full bg-slate-200 dark:bg-pitch-950 rounded-full overflow-hidden">
                                    <div
                                      className={clsx(
                                        "h-full rounded-full",
                                        sub.score >= 8.5
                                          ? "bg-emerald-400"
                                          : sub.score >= 7.0
                                            ? "bg-volt-400"
                                            : sub.score >= 5.5
                                              ? "bg-amber-400"
                                              : "bg-rose-500",
                                      )}
                                      style={{
                                        width: `${Math.min(100, Math.max(0, (sub.score / 10) * 100))}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  {skillScores.map((s) => {
                    const ratingTier = getRatingTier(s.score);
                    return (
                      <div key={s.parameter} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-700 dark:text-slate-300 font-medium">
                            {s.parameter}
                          </span>
                          <div className="flex items-center gap-2">
                            <span
                              className={clsx(
                                "text-2xs font-bold px-1.5 py-0.5 rounded border",
                                ratingTier.color,
                              )}
                            >
                              {ratingTier.label}
                            </span>
                            <span className="font-mono font-bold text-volt-400 w-12 text-right">
                              {s.score.toFixed(1)}{" "}
                              <span className="text-slate-500 text-2xs font-normal">
                                /10
                              </span>
                            </span>
                          </div>
                        </div>
                        <div className="h-2 w-full bg-slate-200 dark:bg-pitch-900 rounded-full overflow-hidden border border-slate-300 dark:border-white/5">
                          <div
                            className={clsx(
                              "h-full transition-all duration-500 rounded-full",
                              s.score >= 8.5
                                ? "bg-emerald-400"
                                : s.score >= 7.0
                                  ? "bg-volt-400"
                                  : s.score >= 5.5
                                    ? "bg-amber-400"
                                    : "bg-rose-500",
                            )}
                            style={{
                              width: `${Math.min(100, Math.max(0, (s.score / 10) * 100))}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Visual Chart Card with Interactive Toggle */}
            <div className="card p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-white/5 pb-3">
                <div>
                  <h3 className="section-title text-slate-900 dark:text-white flex items-center gap-2">
                    <TrendingUp size={15} className="text-volt-400" />
                    Performance Visualizer
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Analyze player growth trajectory and skill balance.
                  </p>
                </div>
                <div className="flex items-center bg-slate-100 dark:bg-pitch-900 p-0.5 rounded-lg border border-slate-200 dark:border-white/10 text-2xs">
                  <button
                    type="button"
                    onClick={() => setPerformanceChartView("trend")}
                    className={clsx(
                      "px-2.5 py-1 rounded font-semibold transition-all",
                      performanceChartView === "trend"
                        ? "bg-volt-400 text-pitch-900 font-bold"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
                    )}
                  >
                    Progression
                  </button>
                  <button
                    type="button"
                    onClick={() => setPerformanceChartView("radar")}
                    className={clsx(
                      "px-2.5 py-1 rounded font-semibold transition-all",
                      performanceChartView === "radar"
                        ? "bg-volt-400 text-pitch-900 font-bold"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
                    )}
                  >
                    Radar
                  </button>
                </div>
              </div>

              {sessionHistory.length === 0 ? (
                <EmptyState
                  title="No trend data yet"
                  description="Visual insights appear once session ratings are recorded."
                />
              ) : performanceChartView === "trend" ? (
                <div className="pt-2">
                  <div className="text-2xs font-mono text-slate-400 flex items-center justify-between mb-2">
                    <span>Session Rating Timeline (Oldest → Latest)</span>
                    <span className="text-volt-400 font-bold">1–10 Scale</span>
                  </div>
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart
                      data={sessionHistory}
                      margin={{ top: 10, right: 10, bottom: 5, left: -20 }}
                    >
                      <CartesianGrid
                        stroke="rgba(255,255,255,0.05)"
                        strokeDasharray="3 3"
                      />
                      <XAxis
                        dataKey="session"
                        tick={{ fill: "#94a3b8", fontSize: 10 }}
                        axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 10]}
                        tick={{ fill: "#94a3b8", fontSize: 10 }}
                        axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
                        tickLine={false}
                        ticks={[0, 2, 4, 6, 8, 10]}
                      />
                      <Tooltip
                        contentStyle={{
                          background: "#09090b",
                          border: "1px solid rgba(255,255,255,0.15)",
                          borderRadius: 8,
                          fontSize: 12,
                          color: "#fff",
                        }}
                        formatter={(val: any) => [
                          `${val} / 10`,
                          "Overall Rating",
                        ]}
                      />
                      <Line
                        type="monotone"
                        dataKey="score"
                        stroke="#ccff00"
                        strokeWidth={2.5}
                        dot={{ fill: "#ccff00", r: 4, strokeWidth: 0 }}
                        activeDot={{
                          fill: "#ffffff",
                          r: 6,
                          stroke: "#ccff00",
                          strokeWidth: 2,
                        }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="pt-2">
                  <div className="text-2xs font-mono text-slate-400 text-center mb-2">
                    Technical Attribute Distribution
                  </div>
                  <ResponsiveContainer width="100%" height={220}>
                    <RadarChart data={skillScores}>
                      <PolarGrid stroke="rgba(255,255,255,0.08)" />
                      <PolarAngleAxis
                        dataKey="parameter"
                        tick={{ fill: "#94a3b8", fontSize: 10 }}
                      />
                      <Radar
                        dataKey="score"
                        stroke="#ccff00"
                        fill="#ccff00"
                        fillOpacity={0.15}
                        strokeWidth={2}
                        dot={{ fill: "#ccff00", r: 3, strokeWidth: 0 }}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* 3. Streamlined Session Evaluations Log */}
          <div className="card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-white/5 pb-3">
              <div>
                <h3 className="section-title text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar size={15} className="text-volt-400" />
                  Session Performance Log
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Compact session history with expandable granular skill
                  breakdowns.
                </p>
              </div>

              {/* Rating Filter Tabs */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-2xs text-slate-500 font-mono mr-1">
                  Filter:
                </span>
                {[
                  { id: "all", label: `All (${performances.length})` },
                  { id: "high", label: `Top Rated (8+)` },
                  { id: "low", label: `Needs Focus (<7)` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSessionRatingFilter(f.id as any)}
                    className={clsx(
                      "px-2.5 py-1 rounded text-2xs font-mono font-semibold transition-all border",
                      sessionRatingFilter === f.id
                        ? "bg-volt-400 text-pitch-900 border-volt-400 font-bold"
                        : "bg-slate-100 dark:bg-pitch-900/60 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10 hover:text-slate-900 dark:hover:text-white",
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredSessions.length === 0 ? (
              <EmptyState
                title="No matching sessions"
                description={
                  sessionRatingFilter !== "all"
                    ? "No sessions match the selected filter. Try switching back to 'All Sessions'."
                    : "No session performance evaluations have been logged for this athlete yet."
                }
              />
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5">
                {filteredSessions.map((session) => {
                  const isExpanded = !!expandedSessionIds[session._id];
                  const sessionObj =
                    typeof session.sessionId === "object"
                      ? session.sessionId
                      : null;
                  const sessionTitle =
                    sessionObj?.title ||
                    `${sessionObj?.type ? sessionObj.type.toUpperCase() : "Training"} Session`;
                  const coachName =
                    session.coachId && typeof session.coachId === "object"
                      ? `${session.coachId.firstName} ${session.coachId.lastName}`
                      : "Evaluator";

                  // Extract top 2 skills for this session
                  const sortedSessionSkills = session.skillScores
                    ? [...session.skillScores].sort((a, b) => b.score - a.score)
                    : [];
                  const topHighlights = sortedSessionSkills.slice(0, 2);

                  const tier = getRatingTier(session.overallScore);
                  const targetHighlightId =
                    session._id ||
                    (typeof session.sessionId === "object"
                      ? session.sessionId?._id || session.sessionId?.id
                      : session.sessionId);

                  return (
                    <div
                      key={session._id}
                      id={`entity-${targetHighlightId}`}
                      data-highlight-id={targetHighlightId}
                      className="bg-slate-50 dark:bg-pitch-900/40 hover:bg-slate-100 dark:hover:bg-pitch-900/70 transition-colors"
                    >
                      {/* Compact Primary Row */}
                      <div
                        onClick={() => toggleSessionExpand(session._id)}
                        className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer select-none"
                      >
                        {/* Session Identity */}
                        <div className="space-y-1 min-w-[200px]">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-display font-bold text-slate-900 dark:text-white text-sm">
                              {sessionTitle}
                            </span>
                            {(session.sessionType || sessionObj?.type) && (
                              <span className="text-3xs uppercase font-mono font-bold px-1.5 py-0.5 rounded bg-volt-400/10 text-volt-400 border border-volt-400/20">
                                {session.sessionType || sessionObj?.type}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5 text-2xs text-slate-400 font-mono">
                            <span>
                              {new Date(session.sessionDate).toLocaleDateString(
                                "en-IN",
                                {
                                  weekday: "short",
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                },
                              )}
                            </span>
                            <span>•</span>
                            <span className="text-slate-300">{coachName}</span>
                          </div>
                        </div>

                        {/* Middle: Highlights Pills */}
                        <div className="hidden md:flex items-center gap-1.5 flex-wrap flex-1 max-w-sm">
                          {topHighlights.map((sk) => (
                            <span
                              key={sk.parameter}
                              className="text-2xs px-2 py-0.5 rounded bg-white/5 border border-white/5 text-slate-300 font-mono"
                            >
                              {sk.parameter}:{" "}
                              <strong className="text-volt-400">
                                {sk.score}
                              </strong>
                            </span>
                          ))}
                          {session.remarks && (
                            <span
                              className="text-2xs text-slate-400 truncate max-w-[120px] italic"
                              title={session.remarks}
                            >
                              "{session.remarks}"
                            </span>
                          )}
                        </div>

                        {/* Right: Score & Expand Toggle */}
                        <div className="flex items-center gap-3 self-end sm:self-center">
                          <div className="text-right">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={clsx(
                                  "font-display font-black text-lg",
                                  getRatingColor(session.overallScore),
                                )}
                              >
                                {session.overallScore.toFixed(1)}
                              </span>
                              <span className="text-3xs text-slate-500 font-mono">
                                /10
                              </span>
                              <span
                                className={clsx(
                                  "text-3xs font-bold px-1.5 py-0.5 rounded border ml-1",
                                  tier.color,
                                )}
                              >
                                {tier.label}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            className="p-1 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                            aria-label={
                              isExpanded
                                ? "Collapse session details"
                                : "Expand session details"
                            }
                          >
                            {isExpanded ? (
                              <ChevronUp size={16} />
                            ) : (
                              <ChevronDown size={16} />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Expandable Granular Breakdown */}
                      {isExpanded && (
                        <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-white/5 bg-slate-100/70 dark:bg-pitch-950/60 space-y-3 animate-fade-in">
                          {/* Granular Parameter Badges */}
                          {session.skillScores &&
                            session.skillScores.length > 0 && (
                              <div>
                                <span className="text-3xs uppercase tracking-wider text-slate-400 font-mono block mb-2">
                                  Technical Evaluation Details:
                                </span>
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                                  {session.skillScores.map((skill) => (
                                    <div
                                      key={skill.parameter}
                                      className="p-2 rounded-lg bg-white dark:bg-pitch-900/80 border border-slate-200 dark:border-white/5 text-center"
                                    >
                                      <span className="text-3xs text-slate-500 dark:text-slate-400 block truncate font-medium">
                                        {skill.parameter}
                                      </span>
                                      <span
                                        className={clsx(
                                          "font-mono font-black text-sm",
                                          getRatingColor(skill.score),
                                        )}
                                      >
                                        {skill.score}{" "}
                                        <span className="text-3xs text-slate-400 dark:text-slate-600 font-normal">
                                          /10
                                        </span>
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                          {/* Coach Note & Video Link */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs pt-1">
                            {session.remarks ? (
                              <p className="text-slate-700 dark:text-slate-300 text-xs italic bg-slate-100 dark:bg-white/[0.02] p-2 rounded-lg border border-slate-200 dark:border-white/5 flex-1">
                                <span className="text-volt-400 font-semibold not-italic text-2xs font-mono mr-1.5">
                                  Coach Remark:
                                </span>
                                "{session.remarks}"
                              </p>
                            ) : (
                              <span className="text-2xs text-slate-500 italic">
                                No written remarks for this session.
                              </span>
                            )}

                            {session.videoUrl && (
                              <a
                                href={session.videoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-volt-400 hover:underline inline-flex items-center gap-1.5 font-medium shrink-0 ml-auto"
                              >
                                <Video size={13} className="text-volt-400" />
                                Drill Video
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 4. Coach & Staff Notes Accordion */}
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="section-title text-volt-400 flex items-center gap-2">
                  <FileText size={15} className="text-volt-400" />
                  Staff Developmental Notes &amp; Observations
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  General coaching notes, scouting reports, and developmental
                  recommendations.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-slate-500">
                  {remarks.length} note{remarks.length === 1 ? "" : "s"}
                </span>
                {canManagePerformance && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setIsNotesOpen((v) => !v)}
                    className="text-xs"
                    icon={<Plus size={13} />}
                  >
                    {isNotesOpen ? "Close Form" : "Add Note"}
                  </Button>
                )}
              </div>
            </div>

            {/* Note Composer Form (Collapsible) */}
            {canManagePerformance && isNotesOpen && (
              <form
                onSubmit={handleAddRemark}
                className="space-y-3 bg-slate-50 dark:bg-pitch-900/50 p-4 rounded-xl border border-slate-200 dark:border-white/5 animate-fade-in"
              >
                <textarea
                  value={newRemarkText}
                  onChange={(e) => setNewRemarkText(e.target.value)}
                  placeholder="Write an evaluator note for this player (e.g. key areas to improve, match feedback, tactical discipline)..."
                  className="input min-h-20 w-full resize-none text-xs"
                  rows={3}
                />
                <div className="flex items-center justify-between">
                  <span className="text-2xs text-slate-500">
                    Visible to academy coaches, staff, and in official reports.
                  </span>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isAddingRemark || !newRemarkText.trim()}
                    className="bg-volt-400 text-pitch-900 font-bold hover:bg-volt-300"
                  >
                    {isAddingRemark ? "Saving Note..." : "Save Note"}
                  </Button>
                </div>
              </form>
            )}

            {/* Notes List */}
            <div className="space-y-2">
              {remarks.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-1">
                  No staff notes or remarks recorded yet.
                </p>
              ) : (
                remarks.map((r) => {
                  const coachName =
                    r.coachId && typeof r.coachId === "object"
                      ? `${r.coachId.firstName} ${r.coachId.lastName}`
                      : "Coach / Evaluator";
                  return (
                    <div
                      key={r._id}
                      className="bg-slate-50 dark:bg-pitch-800/60 rounded-xl p-3.5 border-l-2 border-volt-400 space-y-1 border border-slate-200 dark:border-transparent"
                    >
                      <div className="flex items-center justify-between text-2xs">
                        <span className="text-volt-400 font-bold">
                          {coachName}
                        </span>
                        <span className="text-slate-500 font-mono">
                          {new Date(r.date).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed italic">
                        "{r.text}"
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fees tab */}
      {activeTab === "fees" && (
        <PlayerFeesTab
          studentId={student.id}
          studentName={`${student.firstName} ${student.lastName}`.trim()}
          franchiseId={student.franchiseId}
          academyName={academyData?.name}
          branchName={franchise?.name}
          canManageFinance={canManageFinance}
          canViewReadOnly={canViewFeesReadOnly}
        />
      )}

      {/* Info tab */}
      {activeTab === "info" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                label: "Date of Birth",
                value: new Date(student.dateOfBirth).toLocaleDateString(
                  "en-IN",
                ),
              },
              {
                label: "Nationality",
                value: student.nationality || "Not on file",
              },
              {
                label: "Enrolled",
                value: new Date(student.enrollmentDate).toLocaleDateString(
                  "en-IN",
                ),
              },
              {
                label: "Blood Group",
                value: student.medicalInfo.bloodGroup || "Not on file",
              },
              {
                label: "Emergency Contact",
                value: `${student.medicalInfo.emergencyContactName} — ${student.medicalInfo.emergencyContactPhone}`,
              },
              { label: "Guardian", value: student.guardian.name },
              { label: "Guardian Phone", value: student.guardian.phone },
              { label: "Guardian Email", value: student.guardian.email },
              {
                label: "Allergies",
                value: student.medicalInfo.allergies?.length
                  ? student.medicalInfo.allergies.join(", ")
                  : "None",
              },
              {
                label: "Medical Conditions",
                value: student.medicalInfo.medicalConditions?.length
                  ? student.medicalInfo.medicalConditions.join(", ")
                  : "None",
              },
              {
                label: "Jersey Size",
                value: student.jerseySize || "Not on file",
              },
            ].map((item) => (
              <div key={item.label} className="card p-4">
                <p className="section-title mb-1">{item.label}</p>
                <p className="text-sm text-slate-200">{item.value}</p>
              </div>
            ))}
          </div>

          {/* Franchise Transfer History */}
          <FranchiseTransferHistoryCard studentId={student.id} />

          {/* Uploaded Documents Section */}
          {(user?.role === "super_admin" ||
            user?.role === "manager" ||
            user?.role === "coach") && (
            <div className="card p-5 space-y-4">
              <p className="section-title text-volt-400">Uploaded Documents</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    label: "Medical Report",
                    url: student.medicalInfo?.medicalReportUrl,
                  },
                  {
                    label: "Medical Certificate",
                    url: student.medicalInfo?.medicalCertificateUrl,
                  },
                  {
                    label: "Scan Report",
                    url: student.medicalInfo?.scanReportUrl,
                  },
                  {
                    label: "PDF Attachment",
                    url: student.medicalInfo?.pdfAttachmentUrl,
                  },
                  {
                    label: "Image Attachment",
                    url: student.medicalInfo?.imageAttachmentUrl,
                  },
                  {
                    label: "Document Attachment",
                    url: student.medicalInfo?.docAttachmentUrl,
                  },
                ]
                  .filter((doc) => !!doc.url)
                  .map((doc) => (
                    <div
                      key={doc.label}
                      className="p-4 bg-white/[0.02] border border-white/10 rounded-lg hover:border-volt-400 hover:bg-white/[0.04] transition-all cursor-pointer flex flex-col justify-between h-28"
                      onClick={() => {
                        setPreviewUrl(doc.url!);
                        setPreviewName(doc.label);
                      }}
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                          {doc.label}
                        </p>
                        <p className="text-2xs text-slate-500 mt-1 truncate">
                          {doc.url?.split("/").pop() || "view-document"}
                        </p>
                      </div>
                      <span className="text-2xs font-bold text-volt-400 uppercase tracking-wider flex items-center gap-1.5 mt-3">
                        <Eye size={13} /> View Document
                      </span>
                    </div>
                  ))}
                {![
                  student.medicalInfo?.medicalReportUrl,
                  student.medicalInfo?.medicalCertificateUrl,
                  student.medicalInfo?.scanReportUrl,
                  student.medicalInfo?.pdfAttachmentUrl,
                  student.medicalInfo?.imageAttachmentUrl,
                  student.medicalInfo?.docAttachmentUrl,
                ].some(Boolean) && (
                  <p className="text-xs text-slate-500 italic col-span-3">
                    No documents uploaded for this player.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Transfer Wall modal */}
      <TransferListingModal
        isOpen={transferModal}
        onClose={() => setTransferModal(false)}
        studentName={`${student.firstName} ${student.lastName}`}
        position={student.position}
        rating={student.overallRating}
        listing={listing}
        onSubmit={handleListOnTransfer}
      />

      {editModal && (
        <EditStudentModal
          student={student}
          onClose={() => setEditModal(false)}
        />
      )}

      {franchiseTransferModal && (
        <FranchiseTransferModal
          student={student}
          transferring={transferringFranchise}
          onClose={() => setFranchiseTransferModal(false)}
          onSubmit={async (toFranchiseId, reason) => {
            const ok = await confirm({
              title: "Transfer player",
              message: `Move ${student.firstName} ${student.lastName} to the selected franchise? Their team and coach assignment will be cleared, and a record of this transfer will be kept on their profile.`,
              confirmLabel: "Transfer player",
              danger: true,
            });
            if (!ok) return;
            try {
              await transferFranchise({
                id: student.id,
                toFranchiseId,
                reason,
              }).unwrap();
              toast.success("Player transferred to new branch");
              setFranchiseTransferModal(false);
            } catch (err: any) {
              toast.error(
                err?.data?.message || "Couldn't transfer player — try again",
              );
            }
          }}
        />
      )}

      {ConfirmDialog}

      {previewUrl && (
        <Modal
          isOpen={true}
          onClose={() => {
            setPreviewUrl(null);
            setPreviewName("");
          }}
          title={previewName}
          size="xl"
        >
          <div className="flex flex-col items-center justify-center p-2 min-h-[50vh]">
            {isImage(previewUrl) ? (
              <img
                src={previewUrl}
                alt={previewName}
                className="max-w-full max-h-[75vh] object-contain rounded-lg border border-white/10"
              />
            ) : isPdf(previewUrl) ? (
              <iframe
                src={previewUrl}
                className="w-full h-[75vh] border-0 rounded-lg bg-white"
                title={previewName}
              />
            ) : (
              <div className="text-center p-6 space-y-4">
                <div className="flex justify-center">
                  <FolderOpen className="w-12 h-12 text-slate-400" />
                </div>
                <p className="text-sm text-slate-300">
                  This document format cannot be previewed directly in the
                  browser.
                </p>
                <div className="flex justify-center gap-3">
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 bg-volt-400 hover:bg-volt-300 text-pitch-900 rounded font-semibold text-xs transition-colors flex items-center justify-center"
                  >
                    Open in New Tab
                  </a>
                  <a
                    href={previewUrl}
                    download
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded font-semibold text-xs border border-white/10 transition-colors flex items-center justify-center"
                  >
                    Download File
                  </a>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {reportModalOpen && (
        <ReportSelectionModal
          isOpen={reportModalOpen}
          onClose={() => setReportModalOpen(false)}
          studentId={student.id}
          studentName={`${student.firstName} ${student.lastName}`}
        />
      )}

      {subscriptionModalOpen && academyId && (
        <SubscriptionModal
          academyId={academyId}
          onClose={() => setSubscriptionModalOpen(false)}
          mode="upgrade"
        />
      )}

      {aiPromptOpen && student && (
        <PlayerAiPromptModal
          isOpen={aiPromptOpen}
          onClose={() => setAiPromptOpen(false)}
          playerName={`${student.firstName} ${student.lastName}`}
          ageGroup={student.ageGroup}
          position={student.position}
          teamName={studentTeamName}
          jerseyNumber={student.jerseyNumber}
        />
      )}

      {ConfirmDialog}
    </div>
  );
};

const TransferListingModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  studentName: string;
  position?: string;
  rating: number;
  listing: boolean;
  onSubmit: (price: number, note: string) => void;
}> = ({
  isOpen,
  onClose,
  studentName,
  position,
  rating,
  listing,
  onSubmit,
}) => {
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const { currencySymbol } = useCurrency();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="List on Transfer Wall"
      size="md"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 bg-pitch-700 rounded p-3">
          <Avatar name={studentName} size="md" />
          <div>
            <p className="font-display font-bold text-slate-900 dark:text-white">
              {studentName}
            </p>
            <p className="text-xs text-slate-500">
              {position ?? "—"} · Rating {rating.toFixed(1)}
            </p>
          </div>
        </div>
        <div>
          <label className="label">Transfer Price ({currencySymbol})</label>
          <input
            type="number"
            className="input"
            placeholder="15000"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
        <div>
          <label className="label">Coach Note (for buyers)</label>
          <textarea
            className="input min-h-20 resize-none"
            placeholder="Describe the player's strengths and achievements..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2 p-3 bg-ice-400/5 border border-ice-400/15 rounded">
          <span className="text-ice-400 text-sm">↔</span>
          <p className="text-xs text-ice-400">
            This player will be visible on the public Transfer Wall portal
          </p>
        </div>
        <div className="flex gap-3">
          <Button
            className="flex-1"
            loading={listing}
            onClick={() => {
              const p = parseFloat(price);
              if (!p || p <= 0) {
                toast.error("Enter a valid transfer price");
                return;
              }
              onSubmit(p, note);
            }}
          >
            List on Transfer Wall
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
};

const FranchiseTransferHistoryCard: React.FC<{ studentId: string }> = ({
  studentId,
}) => {
  const { data: history, isLoading } = useGetTransferHistoryQuery(studentId);

  if (isLoading) {
    return (
      <div className="card p-5 space-y-3">
        <p className="section-title text-volt-400">
          Branch Transfer History
        </p>
        <Skeleton className="h-10 rounded" />
      </div>
    );
  }

  if (!history || history.length === 0) return null;

  return (
    <div className="card p-5 space-y-4">
      <p className="section-title text-volt-400">Branch Transfer History</p>
      <div className="space-y-3">
        {history.map((h) => (
          <div
            key={h.id}
            className="flex items-start gap-3 p-3 bg-white/[0.02] border border-white/5 rounded-lg"
          >
            <ArrowLeftRight
              size={14}
              className="text-ice-400 mt-0.5 flex-shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm text-slate-200">
                <span className="font-semibold">
                  {h.fromFranchise?.name ?? "Unknown"}
                </span>
                {" → "}
                <span className="font-semibold">
                  {h.toFranchise?.name ?? "Unknown"}
                </span>
              </p>
              <p className="text-2xs text-slate-500 mt-1">
                {new Date(h.transferredAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
                {h.transferredBy?.name ? ` · by ${h.transferredBy.name}` : ""}
              </p>
              {h.reason && (
                <p className="text-xs text-slate-400 mt-1 italic">
                  "{h.reason}"
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const ReportSelectionModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  studentId: string;
  studentName: string;
}> = ({ isOpen, onClose, studentId, studentName }) => {
  const [selectedPeriod, setSelectedPeriod] = useState<
    "daily" | "monthly" | "yearly" | "all"
  >("monthly");

  if (!isOpen) return null;

  const handleGenerate = () => {
    onClose();
    window.open(
      `/players/${studentId}/report?period=${selectedPeriod}`,
      "_blank",
    );
  };

  const options = [
    {
      id: "daily",
      title: "Daily Match & Session Report",
      badge: "Session Level",
      desc: "Focused evaluation on the most recent session, attendance record, drill attributes, and coach remarks.",
      icon: Calendar,
    },
    {
      id: "monthly",
      title: "Monthly Developmental Progress",
      badge: "Recommended",
      desc: "30-day performance curve, monthly attendance rate, skill attribute radar, and active fee records.",
      icon: Clock,
    },
    {
      id: "yearly",
      title: "Annual Season Evaluation",
      badge: "Season Review",
      desc: "Full season athletic trajectory over 12 months, continuous skill ratings, attendance consistency, and financial totals.",
      icon: BarChart3,
    },
    {
      id: "all",
      title: "Comprehensive Career Dossier",
      badge: "All-Time",
      desc: "All historical sessions, career skill ratings, lifetime attendance logs, complete fee ledger, and milestones.",
      icon: FileText,
    },
  ] as const;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Generate Player Report"
      size="md"
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Choose an evaluation timeframe for{" "}
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {studentName}
          </span>
          . The generated report includes interactive analytics graphs,
          attendance metrics, and print-ready formatting.
        </p>

        <div className="grid grid-cols-1 gap-2.5">
          {options.map((opt) => {
            const isSelected = selectedPeriod === opt.id;
            const Icon = opt.icon;
            return (
              <div
                key={opt.id}
                onClick={() => setSelectedPeriod(opt.id as any)}
                className={clsx(
                  "p-3.5 rounded-xl border cursor-pointer transition-all duration-150 flex items-start gap-3.5",
                  isSelected
                    ? "border-volt-500 bg-volt-500/5 dark:bg-volt-400/10 ring-1 ring-volt-500/30"
                    : "border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-pitch-950/40 hover:border-slate-300 dark:hover:border-white/20",
                )}
              >
                <div
                  className={clsx(
                    "w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5",
                    isSelected
                      ? "bg-volt-400 text-pitch-950 font-bold"
                      : "bg-slate-200/70 dark:bg-white/5 text-slate-600 dark:text-slate-400",
                  )}
                >
                  <Icon size={18} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs text-slate-900 dark:text-white">
                      {opt.title}
                    </span>
                    <span
                      className={clsx(
                        "px-2 py-0.5 rounded text-3xs font-mono font-bold uppercase",
                        isSelected
                          ? "bg-volt-400 text-pitch-950"
                          : "bg-slate-100 dark:bg-pitch-800 text-slate-500 dark:text-slate-400",
                      )}
                    >
                      {opt.badge}
                    </span>
                  </div>
                  <p className="text-2xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {opt.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-white/5">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleGenerate}
            icon={<FileText size={14} />}
          >
            Generate & Open Report
          </Button>
        </div>
      </div>
    </Modal>
  );
};

const FranchiseTransferModal: React.FC<{
  student: Student;
  transferring: boolean;
  onClose: () => void;
  onSubmit: (toFranchiseId: string, reason?: string) => void;
}> = ({ student, transferring, onClose, onSubmit }) => {
  const { data: currentFranchise } = useGetFranchiseByIdQuery(
    student.franchiseId,
    { skip: !student.franchiseId },
  );
  const { data: franchises } = useGetFranchisesQuery(
    currentFranchise
      ? { academyId: currentFranchise.academyId, isActive: true }
      : undefined,
    { skip: !currentFranchise },
  );
  const destinationOptions = (franchises ?? []).filter(
    (f) => f.id !== student.franchiseId,
  );
  const [toFranchiseId, setToFranchiseId] = useState("");
  const [reason, setReason] = useState("");

  return (
    <Modal isOpen={true} onClose={onClose} title="Transfer Branch" size="sm">
      <div className="space-y-4">
        <div>
          <label className="label">Current Branch</label>
          <p className="text-sm text-slate-300">
            {currentFranchise?.name ?? "—"}
          </p>
        </div>
        <Select
          label="Move to"
          value={toFranchiseId}
          onChange={(e) => setToFranchiseId(e.target.value)}
          helperText={
            destinationOptions.length === 0
              ? "No other active branches in this academy to transfer into."
              : undefined
          }
        >
          <option value="">Select destination branch…</option>
          {destinationOptions.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </Select>
        <div>
          <label className="label">Reason (optional)</label>
          <textarea
            className="input min-h-16 resize-none"
            placeholder="e.g. Family relocation, closer to new branch"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2.5 p-3 bg-ember-400/5 border border-ember-400/15 rounded">
          <AlertTriangle className="h-4 w-4 text-ember-400 shrink-0" />
          <p className="text-xs text-ember-400">
            Their current team and coach assignment will be cleared as part of
            the move.
          </p>
        </div>
        <div className="flex gap-3">
          <Button
            className="flex-1"
            loading={transferring}
            disabled={!toFranchiseId}
            onClick={() => onSubmit(toFranchiseId, reason.trim() || undefined)}
          >
            Transfer Player
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default StudentDetailPage;

const POSITIONS = [
  "Goalkeeper",
  "Sweeper Keeper",
  "Center Back",
  "Left Back",
  "Right Back",
  "Wing Back",
  "Defensive Midfielder",
  "Central Midfielder",
  "Attacking Midfielder",
  "Left Midfielder",
  "Right Midfielder",
  "Left Winger",
  "Right Winger",
  "Center Forward",
  "Striker",
  "Second Striker",
  "False 9",
];

const calculateAgeCategory = (dobString: string): string => {
  if (!dobString) return "U-13";
  const dobDate = new Date(dobString);
  const today = new Date();
  let age = today.getFullYear() - dobDate.getFullYear();
  const m = today.getMonth() - dobDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dobDate.getDate())) {
    age--;
  }
  const categoryNum = Math.max(5, Math.min(25, age + 1));
  return `U-${categoryNum}`;
};

const EditStudentModal: React.FC<{ student: Student; onClose: () => void }> = ({
  student,
  onClose,
}) => {
  const [updateStudent, { isLoading: saving }] = useUpdateStudentMutation();
  const { data: franchise } = useGetFranchiseByIdQuery(student.franchiseId, {
    skip: !student.franchiseId,
  });
  const { data: academy } = academyApi.useGetAcademyByIdQuery(
    franchise?.academyId ?? "",
    {
      skip: !franchise?.academyId,
    },
  );
  const categories = academy?.ageGroups ?? [];
  // Team assignment is scoped to the player's current franchise — franchise
  // reassignment is a separate, confirmed action (see "Transfer Franchise"
  // above), not something this form edits, since changing it here without
  // also moving the team/coach assignment would leave the player pointing
  // at a team from a different franchise.
  const { data: teams } = useListTeamsQuery(
    { franchiseId: student.franchiseId },
    { skip: !student.franchiseId },
  );

  const [firstName, setFirstName] = useState(student.firstName);
  const [lastName, setLastName] = useState(student.lastName);
  const [dob, setDob] = useState(
    student.dateOfBirth
      ? new Date(student.dateOfBirth).toISOString().split("T")[0]
      : "",
  );
  const [nationality, setNationality] = useState(student.nationality ?? "");
  const [ageGroup, setAgeGroup] = useState(student.ageGroup);
  const initialTeamIds = useMemo(() => {
    const set = new Set<string>();
    if (student.teamId) set.add(student.teamId);
    if (Array.isArray((student as any).teamIds)) {
      (student as any).teamIds.forEach((id: string) => set.add(id));
    }
    return Array.from(set);
  }, [student]);
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>(initialTeamIds);
  const [positions, setPositions] = useState<string[]>(
    student.positions || (student.position ? [student.position] : []),
  );
  const [jerseyNumber, setJerseyNumber] = useState(
    student.jerseyNumber ? String(student.jerseyNumber) : "",
  );
  const [jerseySize, setJerseySize] = useState(student.jerseySize ?? "");

  // Guardian details state
  const [guardianName, setGuardianName] = useState(
    student.guardian?.name ?? "",
  );
  const [guardianPhone, setGuardianPhone] = useState(
    student.guardian?.phone ?? "",
  );
  const [guardianEmail, setGuardianEmail] = useState(
    student.guardian?.email ?? "",
  );

  // Medical info state
  const [bloodGroup, setBloodGroup] = useState(
    student.medicalInfo?.bloodGroup ?? "",
  );
  const [allergies, setAllergies] = useState(
    student.medicalInfo?.allergies?.join(", ") ?? "",
  );
  const [medicalConditions, setMedicalConditions] = useState(
    student.medicalInfo?.medicalConditions?.join(", ") ?? "",
  );
  const [emergencyContactName, setEmergencyContactName] = useState(
    student.medicalInfo?.emergencyContactName ?? "",
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    student.medicalInfo?.emergencyContactPhone ?? "",
  );
  const [medicalCondition, setMedicalCondition] = useState(
    student.medicalInfo?.medicalCondition ?? "",
  );
  const [medicalNotes, setMedicalNotes] = useState(
    student.medicalInfo?.medicalNotes ?? "",
  );
  const [medicalReportUrl, setMedicalReportUrl] = useState(
    student.medicalInfo?.medicalReportUrl,
  );
  const [medicalCertificateUrl, setMedicalCertificateUrl] = useState(
    student.medicalInfo?.medicalCertificateUrl,
  );
  const [scanReportUrl, setScanReportUrl] = useState(
    student.medicalInfo?.scanReportUrl,
  );

  const handleDobChange = (value: string) => {
    setDob(value);
    if (value) {
      setAgeGroup(calculateAgeCategory(value));
    }
  };

  const handleSave = async () => {
    if (!firstName.trim() || !lastName.trim()) {
      toast.error("First and last name are required");
      return;
    }
    if (!ageGroup) {
      toast.error("Select an age category");
      return;
    }
    if (
      !guardianName.trim() ||
      !guardianPhone.trim() ||
      !guardianEmail.trim()
    ) {
      toast.error("Guardian contact details are required");
      return;
    }
    if (!emergencyContactName.trim() || !emergencyContactPhone.trim()) {
      toast.error("Emergency contact details are required");
      return;
    }
    try {
      await updateStudent({
        id: student.id,
        data: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          dateOfBirth: new Date(dob).toISOString(),
          nationality: nationality || undefined,
          ageGroup,
          teamId: selectedTeamIds[0] || null,
          teamIds: selectedTeamIds,
          position: positions[0] || "Forward",
          positions: positions,
          jerseyNumber: jerseyNumber ? parseInt(jerseyNumber, 10) : undefined,
          jerseySize: jerseySize || undefined,
          guardian: {
            name: guardianName.trim(),
            phone: guardianPhone.trim(),
            email: guardianEmail.trim(),
          },
          medicalInfo: {
            bloodGroup: bloodGroup || undefined,
            allergies: allergies
              ? allergies
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [],
            medicalConditions: medicalConditions
              ? medicalConditions
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [],
            emergencyContactName: emergencyContactName.trim(),
            emergencyContactPhone: emergencyContactPhone.trim(),
            medicalCondition: medicalCondition.trim() || undefined,
            medicalNotes: medicalNotes.trim() || undefined,
            medicalReportUrl: medicalReportUrl || undefined,
            medicalCertificateUrl: medicalCertificateUrl || undefined,
            scanReportUrl: scanReportUrl || undefined,
          },
        },
      }).unwrap();
      toast.success("Player details updated");
      onClose();
    } catch (err: any) {
      toast.error(err?.data?.message || "Couldn't update player — try again");
    }
  };

  const categoriesList = Array.from({ length: 21 }, (_, i) => `U-${i + 5}`);
  const allCategories = Array.from(
    new Set([...categories, ...categoriesList]),
  ).sort(
    (a, b) => parseInt(a.replace("U-", "")) - parseInt(b.replace("U-", "")),
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Edit ${student.firstName} ${student.lastName}`}
      size="xl"
    >
      <div className="space-y-6">
        {/* Responsive Content Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 items-start max-h-[60vh] overflow-y-auto pr-2 no-scrollbar">
          {/* COLUMN 1: Player Info & Guardian Details */}
          <div className="space-y-4">
            <div>
              <p className="section-title mb-3 text-volt-400">Player Info</p>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="First name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
                <Input
                  label="Last name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Date of Birth"
                type="date"
                value={dob}
                onChange={(e) => handleDobChange(e.target.value)}
                required
              />
              <Select
                label="Age group"
                value={ageGroup}
                onChange={(e) => setAgeGroup(e.target.value)}
                options={allCategories}
              />
              <Select
                label="Nationality"
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
              >
                <option value="">Select nationality</option>
                {nationality && !NATIONALITIES.includes(nationality) && (
                  <option value={nationality}>{nationality}</option>
                )}
                {NATIONALITIES.map((nat) => (
                  <option key={nat} value={nat}>
                    {nat}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="label">
                Playing Positions (Select all that apply)
              </label>
              <div className="flex flex-wrap gap-1.5 mt-1 border border-white/10 rounded p-2 max-h-32 overflow-y-auto bg-pitch-900">
                {POSITIONS.map((pos) => {
                  const isSelected = positions.includes(pos);
                  return (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          setPositions(positions.filter((p) => p !== pos));
                        } else {
                          setPositions([...positions, pos]);
                        }
                      }}
                      className={clsx(
                        "px-2 py-0.5 rounded text-[10px] font-semibold uppercase border transition-all duration-150",
                        isSelected
                          ? "bg-volt-400 border-volt-400 text-pitch-900 font-extrabold"
                          : "bg-slate-100 dark:bg-pitch-800 border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white",
                      )}
                    >
                      {pos}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Jersey number"
                type="number"
                min={0}
                value={jerseyNumber}
                onChange={(e) => setJerseyNumber(e.target.value)}
              />
              <Input
                label="Jersey size"
                value={jerseySize}
                onChange={(e) => setJerseySize(e.target.value)}
                placeholder="e.g. M"
              />
            </div>

            <div>
              <label className="label">Branch</label>
              <div className="input !w-full flex items-center justify-between text-slate-400 cursor-not-allowed">
                <span>{franchise?.name ?? "—"}</span>
                <span className="text-2xs uppercase tracking-wide text-slate-600">
                  Use Transfer Branch to move this player
                </span>
              </div>
            </div>

            <div>
              <label className="label">
                Squad / Team Assignments (Can select multiple)
              </label>
              <div className="flex flex-wrap gap-1.5 mt-1 border border-slate-200 dark:border-white/10 rounded-xl p-2.5 max-h-36 overflow-y-auto bg-slate-50 dark:bg-pitch-900">
                {(!teams || teams.length === 0) ? (
                  <span className="text-2xs text-slate-500">No teams registered in this branch.</span>
                ) : (
                  teams.map((t) => {
                    const isAssigned = selectedTeamIds.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          if (isAssigned) {
                            setSelectedTeamIds(selectedTeamIds.filter((id) => id !== t.id));
                          } else {
                            setSelectedTeamIds([...selectedTeamIds, t.id]);
                          }
                        }}
                        className={clsx(
                          "px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer",
                          isAssigned
                            ? "bg-volt-400 border-volt-400 text-pitch-950 font-bold shadow-xs"
                            : "bg-white dark:bg-pitch-800 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-volt-400/50",
                        )}
                      >
                        {isAssigned && <Check size={12} className="stroke-[3]" />}
                        <span>{t.name}</span>
                        <span className="text-2xs font-mono opacity-70">({t.ageGroup})</span>
                      </button>
                    );
                  })
                )}
              </div>
              <p className="text-2xs text-slate-400 mt-1">
                {selectedTeamIds.length > 0
                  ? `Assigned to ${selectedTeamIds.length} squad${selectedTeamIds.length === 1 ? "" : "s"}.`
                  : "Player is currently not assigned to any team squad."}
              </p>
            </div>

            <div className="border-t border-white/5 pt-4 mt-2">
              <p className="section-title mb-3 text-volt-400">
                Guardian Details
              </p>
              <div className="space-y-3">
                <Input
                  label="Guardian name"
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  required
                />
                <Input
                  label="Guardian phone"
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  required
                />
                <Input
                  label="Guardian email"
                  value={guardianEmail}
                  onChange={(e) => setGuardianEmail(e.target.value)}
                  required
                />
              </div>
            </div>
          </div>

          {/* COLUMN 2: Emergency & Medical details */}
          <div className="space-y-4 md:border-l md:border-white/5 md:pl-6 h-full">
            <div>
              <p className="section-title mb-3 text-volt-400">
                Emergency & Medical
              </p>
              <div className="space-y-3">
                <Input
                  label="Emergency contact name"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  required
                />
                <Input
                  label="Emergency contact phone"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  required
                />
                <Input
                  label="Blood group"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  placeholder="O+"
                />
                <Input
                  label="Allergies (comma separated)"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="Peanuts, Dust"
                />
                <Input
                  label="Medical conditions (comma separated)"
                  value={medicalConditions}
                  onChange={(e) => setMedicalConditions(e.target.value)}
                  placeholder="Asthma"
                />
                <Input
                  label="Medical Condition Detail"
                  value={medicalCondition}
                  onChange={(e) => setMedicalCondition(e.target.value)}
                  placeholder="Describe any current conditions"
                />
                <div>
                  <label className="label">Medical Notes</label>
                  <textarea
                    className="input w-full min-h-[60px] text-xs py-2"
                    value={medicalNotes}
                    onChange={(e) => setMedicalNotes(e.target.value)}
                    placeholder="Any notes for coaches..."
                  />
                </div>
                <div className="space-y-3 pt-2">
                  <DocumentUploadField
                    label="Medical Report (PDF/Word)"
                    category="notification_document"
                    value={
                      medicalReportUrl
                        ? {
                            url: medicalReportUrl,
                            filename: "medical-report.pdf",
                          }
                        : undefined
                    }
                    onChange={(file) => setMedicalReportUrl(file?.url)}
                  />
                  <DocumentUploadField
                    label="Medical Certificate (PDF/Word)"
                    category="notification_document"
                    value={
                      medicalCertificateUrl
                        ? {
                            url: medicalCertificateUrl,
                            filename: "medical-certificate.pdf",
                          }
                        : undefined
                    }
                    onChange={(file) => setMedicalCertificateUrl(file?.url)}
                  />
                  <DocumentUploadField
                    label="Scan Report (PDF/Word)"
                    category="notification_document"
                    value={
                      scanReportUrl
                        ? { url: scanReportUrl, filename: "scan-report.pdf" }
                        : undefined
                    }
                    onChange={(file) => setScanReportUrl(file?.url)}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex gap-3 pt-4 border-t border-white/5 justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            className="px-5"
          >
            Cancel
          </Button>
          <Button
            loading={saving}
            onClick={handleSave}
            className="px-8 bg-volt-400 text-pitch-900 font-bold hover:bg-volt-300"
          >
            Save changes
          </Button>
        </div>
      </div>
    </Modal>
  );
};
