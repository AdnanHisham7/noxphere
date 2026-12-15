// src/features/students/StudentsPage.tsx
import React, { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { clsx } from "clsx";
import { useHighlightEffect } from "../../hooks/useEntityHighlight";
import {
  Shuffle,
  Users,
  Trash2,
  Search,
  SearchX,
  Link2,
  UserPlus,
  Inbox,
  CreditCard,
  LayoutGrid,
  List,
  Archive,
  RotateCcw,
  Eye,
  AlertTriangle,
  Sparkles,
  PauseCircle,
  Loader2,
} from "lucide-react";
import {
  Button,
  Input,
  Badge,
  Avatar,
  EmptyState,
  Modal,
  Skeleton,
  ImageUploadField,
  DocumentUploadField,
  PageHeader,
  Select,
} from "../../components/ui";
import { toast } from "react-hot-toast";
import mannequinPng from "../../assets/players/mannequin.png";
import { PlayerPlaceholder } from "@/components/ui/PlayerPlaceholder";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "../../store";
import { useCurrentFranchiseId } from "../../hooks/useCurrentFranchiseId";
import { useCurrentAcademyId } from "../../hooks/useCurrentAcademyId";
import { useConfirm } from "../../hooks/useConfirm";
import { useListTeamsQuery } from "../../store/api/teamsApi";
import { useGetFranchisesQuery } from "../../store/api/franchiseApi";
import { setActiveFranchise } from "../../store/slices/uiSlice";
import { SubscriptionModal } from "../subscription/SubscriptionModal";
import { useGetFranchiseConsentStatusQuery } from "../../store/api/consentApi";
import { ShareRegistrationLinkModal } from "./ShareRegistrationLinkModal";
import { RegistrationRequestsTab } from "./RegistrationRequestsTab";
import { InviteUnattachedStudentModal } from "./ClaimUnattachedStudentModal";
import { PlayerAiPromptModal } from "./PlayerAiPromptModal";
import {
  useGetStudentsQuery,
  useCreateStudentMutation,
  useDeleteStudentMutation,
  useRestoreStudentMutation,
  useGetRegistrationRequestsQuery,
  type Student,
  type SelectionStatus,
} from "../../store/api/studentsApi";
import { useLazyCheckAvailabilityQuery } from "@/store/api/authApi";
import { calculateAgeCategory, categoriesList } from "@/utils/ageCategory";
import { NATIONALITIES } from "@/utils/nationalities";

interface PlayerCardContentProps {
  student: Student;

  teamName: string;
  getRatingColor: (r: number) => string;
  selectionBadge: typeof selectionBadge;
  hasConsent?: boolean;
}

const PlayerCardContent: React.FC<PlayerCardContentProps> = ({
  student,
  teamName,
  getRatingColor,
  selectionBadge,
  hasConsent,
}) => {
  return (
    <>
      {/* Top subtle vignette for header text legibility */}
      <div className="absolute top-0 inset-x-0 h-28 bg-gradient-to-b from-white/40 via-white/10 to-transparent dark:from-black/65 dark:via-black/40 dark:to-transparent z-10 pointer-events-none" />

      {/* Bottom gradient for footer legibility */}
      <div className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-white via-white/85 to-transparent dark:from-black dark:via-black/80 dark:to-transparent z-10 pointer-events-none" />

      <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex items-start justify-between">
        <div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[9px] uppercase tracking-[0.5px] text-slate-500 dark:text-white/50 font-bold">
              {student.position ?? "—"}
            </span>
            {student.transferStatus === "listed" && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider bg-sky-500 text-white shadow-xs drop-shadow-xs">
                ↔ LISTED
              </span>
            )}
            {student.status === "inactive" && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider bg-amber-500 text-pitch-950 shadow-xs drop-shadow-xs">
                <PauseCircle size={9} className="stroke-[3]" />
                <span>PAUSED</span>
              </span>
            )}
          </div>
          <h3 className="font-display font-black uppercase leading-none text-slate-900 dark:text-white text-base mt-1 drop-shadow-xs">
            {student.firstName}
            <br />
            {student.lastName}
          </h3>
        </div>

        <div className="text-right">
          <p className="text-[9px] text-slate-400 dark:text-white/40 uppercase tracking-wider font-semibold">
            Rating
          </p>
          <div
            className={clsx(
              "font-display text-3xl font-black leading-none drop-shadow-xs",
              getRatingColor(student.overallRating),
            )}
          >
            {student.overallRating.toFixed(1)}
          </div>
        </div>
      </div>

      <div className="absolute bottom-0 left-0 right-0 z-20 p-2.5">
        <div className="mb-2">
          <div className="flex items-center justify-between text-[9px] mb-1">
            <span className="text-slate-500 dark:text-white/45 uppercase tracking-wider font-medium">
              Attendance
            </span>
            <span
              className={clsx(
                "font-bold",
                student.attendancePercentage >= 90
                  ? "text-emerald-600 dark:text-field-400"
                  : student.attendancePercentage >= 75
                    ? "text-amber-600 dark:text-volt-400"
                    : "text-rose-600 dark:text-ember-400",
              )}
            >
              {student.attendancePercentage}%
            </span>
          </div>
          <div className="h-1 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div
              className={clsx(
                "h-full rounded-full",
                student.attendancePercentage >= 90
                  ? "bg-emerald-500 dark:bg-field-400"
                  : student.attendancePercentage >= 75
                    ? "bg-amber-500 dark:bg-volt-400"
                    : "bg-rose-500 dark:bg-ember-400",
              )}
              style={{ width: `${student.attendancePercentage}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge
              variant={selectionBadge[student.selectionStatus]?.variant}
              size="sm"
            >
              {selectionBadge[student.selectionStatus]?.label}
            </Badge>
            {student.status === "inactive" ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-tight bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30 shrink-0">
                <PauseCircle size={9} className="text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Inactive</span>
              </span>
            ) : student.status !== "active" ? (
              <Badge variant="gray" size="sm">
                {student.status.replace("_", " ")}
              </Badge>
            ) : null}
            {hasConsent === false && (
              <span
                title="Guardian consent pending"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-tight bg-amber-400/20 text-amber-800 dark:text-amber-300 border border-amber-400/30 shrink-0"
              >
                <AlertTriangle size={9} className="text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Consent</span>
              </span>
            )}
          </div>

          <div className="text-right">
            <p className="text-[9px] text-slate-400 dark:text-white/40 uppercase font-medium">
              Team
            </p>
            <p className="text-xs text-slate-800 dark:text-white font-semibold truncate max-w-[90px]">
              {teamName}
            </p>
          </div>
        </div>
      </div>
    </>
  );
};

const selectionBadge: Record<
  SelectionStatus,
  { label: string; variant: "green" | "blue" | "yellow" | "gray" | "red" }
> = {
  selected: { label: "Selected", variant: "green" },
  shortlisted: { label: "Shortlisted", variant: "blue" },
  pending: { label: "Pending", variant: "gray" },
  on_hold: { label: "On Hold", variant: "yellow" },
  not_selected: { label: "Not Selected", variant: "red" },
  released: { label: "Released", variant: "gray" },
};

const getRatingColor = (r: number) =>
  r >= 9
    ? "text-amber-500 dark:text-volt-400"
    : r >= 8
      ? "text-emerald-600 dark:text-field-400"
      : r >= 7
        ? "text-sky-600 dark:text-ice-400"
        : "text-slate-600 dark:text-slate-400";

type ViewMode = "grid" | "list";

const emptyGuardian = { name: "", phone: "", email: "" };
const emptyMedical = {
  emergencyContactName: "",
  emergencyContactPhone: "",
  bloodGroup: "",
  allergies: "",
  medicalConditions: "",
  medicalCondition: "",
  medicalNotes: "",
  medicalReportUrl: undefined as string | undefined,
  medicalCertificateUrl: undefined as string | undefined,
  scanReportUrl: undefined as string | undefined,
};

const StudentsPage: React.FC = () => {
  const dispatch = useDispatch();
  const franchiseId = useCurrentFranchiseId();
  const academyId = useCurrentAcademyId();
  const { user } = useSelector((s: RootState) => s.auth);
  const canAccessAll =
    user?.role === "manager" ||
    user?.role === "operational_manager" ||
    user?.role === "super_admin" ||
    !!user?.canAccessAllFranchises;

  const isCoach = user?.role === "coach";
  const canManageSquad =
    user?.role === "manager" ||
    user?.role === "operational_manager" ||
    user?.role === "super_admin" ||
    !!user?.permissions?.canManageFranchises;

  const { data: franchises } = useGetFranchisesQuery(
    academyId ? { academyId, isActive: true } : undefined,
    { skip: !academyId },
  );
  const currentFranchise = franchises?.find((f) => f.id === franchiseId);

  const filterStorageKey = "nox_players_filters";
  const readStoredFilters = () => {
    try {
      const raw = sessionStorage.getItem(filterStorageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed;
    } catch {
      return null;
    }
  };
  const initialStored = React.useMemo(() => {
    const stored = readStoredFilters();
    if (stored && (stored.franchiseId ?? null) === (franchiseId ?? null)) {
      return stored;
    }
    return null;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [search, setSearch] = useState<string>(initialStored?.search ?? "");
  const [debouncedSearch, setDebouncedSearch] = useState<string>(initialStored?.search ?? "");
  const [filterTeam, setFilterTeam] = useState<string>(initialStored?.filterTeam ?? "");
  const [filterAge, setFilterAge] = useState<string>(initialStored?.filterAge ?? "");
  const [filterPlayerStatus, setFilterPlayerStatus] = useState<string>(initialStored?.filterPlayerStatus ?? "");
  const [filterSelectionStatus, setFilterSelectionStatus] = useState<string>(initialStored?.filterSelectionStatus ?? "");
  const [viewMode, setViewMode] = useState<ViewMode>(
    readStoredFilters()?.viewMode === "list" ? "list" : "grid",
  );
  const [showPhotoCards, setShowPhotoCards] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const prevFranchiseIdRef = React.useRef(franchiseId);
  useEffect(() => {
    if (prevFranchiseIdRef.current !== franchiseId) {
      prevFranchiseIdRef.current = franchiseId;
      setSearch("");
      setDebouncedSearch("");
      setFilterTeam("");
      setFilterAge("");
      setFilterPlayerStatus("");
      setFilterSelectionStatus("");
    }
  }, [franchiseId]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        filterStorageKey,
        JSON.stringify({
          franchiseId: franchiseId ?? null,
          search,
          filterTeam,
          filterAge,
          filterPlayerStatus,
          filterSelectionStatus,
          viewMode,
        }),
      );
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [
    franchiseId,
    search,
    filterTeam,
    filterAge,
    filterPlayerStatus,
    filterSelectionStatus,
    viewMode,
  ]);

  const { data: teams } = useListTeamsQuery(
    franchiseId ? { franchiseId } : { academyId: academyId ?? "" },
    { skip: !franchiseId && (!canAccessAll || !academyId) },
  );
  const teamNameOf = (teamId?: string) =>
    teams?.find((t) => t.id === teamId)?.name ?? "Unassigned";

  const { data, isLoading, isFetching, isError } = useGetStudentsQuery(
    {
      franchiseId: franchiseId || undefined,
      academyId: !franchiseId ? (academyId ?? undefined) : undefined,
      search: debouncedSearch || undefined,
      teamId: filterTeam || undefined,
      ageGroup: filterAge || undefined,
      status: filterPlayerStatus || undefined,
      selectionStatus: filterSelectionStatus || undefined,
      limit: 100,
    },
    { skip: !franchiseId && (!canAccessAll || !academyId) },
  );
  const students = data?.items ?? [];
  const isUpdating = isLoading || isFetching || search !== debouncedSearch;
  const { data: consentStatus } = useGetFranchiseConsentStatusQuery(
    franchiseId ?? "",
    { skip: !franchiseId },
  );

  const [createStudent, { isLoading: creating }] = useCreateStudentMutation();
  const [deleteStudent] = useDeleteStudentMutation();
  const [restoreStudent, { isLoading: restoring }] = useRestoreStudentMutation();
  const { confirm, ConfirmDialog } = useConfirm();
  const [subscriptionModalMode, setSubscriptionModalMode] = useState<
    "subscribe" | "upgrade" | null
  >(null);

  const [searchParams] = useSearchParams();
  const queryTab = searchParams.get("tab") as
    | "squad"
    | "requests"
    | "archived"
    | null;
  const [activeTab, setActiveTab] = useState<"squad" | "requests" | "archived">(
    queryTab && ["squad", "requests", "archived"].includes(queryTab)
      ? queryTab
      : "squad",
  );

  useEffect(() => {
    const t = searchParams.get("tab") as any;
    if (t && ["squad", "requests", "archived"].includes(t)) {
      setActiveTab(t);
    }
  }, [searchParams]);

  useHighlightEffect();

  const [showShareLinkModal, setShowShareLinkModal] = useState(false);
  const [showClaimModal, setShowClaimModal] = useState(false);

  const { data: pendingRequestsData, refetch: refetchRequests } =
    useGetRegistrationRequestsQuery(
      { academyId: academyId ?? undefined, status: "pending" },
      { skip: !academyId || isCoach || !canManageSquad },
    );
  const pendingRequestsCount = pendingRequestsData?.requests?.length ?? 0;

  const {
    data: archivedData,
    isLoading: archivedLoading,
  } = useGetStudentsQuery(
    {
      franchiseId: franchiseId ?? "",
      deleted: true,
      search: search || undefined,
      limit: 100,
    },
    { skip: !franchiseId || activeTab !== "archived" },
  );
  const archivedStudents = archivedData?.items ?? [];

  useEffect(() => {
    if ((isCoach || !canManageSquad) && activeTab !== "squad") {
      setActiveTab("squad");
    }
  }, [isCoach, canManageSquad, activeTab]);

  // Check for any pending player creation from previous subscription flow
  useEffect(() => {
    const raw = sessionStorage.getItem("noxphere_pending_student_creation");
    if (!raw) return;
    try {
      const pending = JSON.parse(raw);
      if (pending && franchiseId && pending.franchiseId === franchiseId) {
        sessionStorage.removeItem("noxphere_pending_student_creation");
        createStudent(pending)
          .unwrap()
          .then(() => {
            toast.success(
              `Subscription active: Player ${pending.firstName} ${pending.lastName} enrolled successfully!`,
              {
                duration: 5000,
              },
            );
          })
          .catch((err: any) => {
            console.warn("Auto-enroll error on Squad page:", err);
            const code = err?.data?.code;
            if (
              code === "SUBSCRIPTION_REQUIRED" ||
              code === "SUBSCRIPTION_CAPACITY_EXCEEDED"
            ) {
              sessionStorage.setItem("noxphere_pending_student_creation", raw);
            } else {
              toast.error(
                err?.data?.message || "Failed to auto-enroll pending player.",
              );
            }
          });
      }
    } catch {
      sessionStorage.removeItem("noxphere_pending_student_creation");
    }
  }, [franchiseId, createStudent]);

  const handleDelete = async (id: string, name: string) => {
    const ok = await confirm({
      title: "Remove player from roster",
      message: `Remove ${name} from the active branch players? This will release 1 player subscription slot immediately. The player's profile and historical stats are safely archived and can be restored anytime from the Archived tab.`,
      confirmLabel: "Archive Player",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteStudent(id).unwrap();
      toast.success("Player archived and slot released");
    } catch {
      toast.error("Couldn't remove player — try again");
    }
  };

  const handleRestore = async (id: string, name: string) => {
    const ok = await confirm({
      title: "Restore player to branch",
      message: `Restore ${name} back to active players? This will occupy 1 player capacity slot in your subscription plan.`,
      confirmLabel: "Restore Player",
    });
    if (!ok) return;
    try {
      await restoreStudent(id).unwrap();
      toast.success(`${name} restored to active players!`);
    } catch (err: any) {
      const msg = err?.data?.message || "Failed to restore player. Check subscription capacity.";
      toast.error(msg);
      if (err?.data?.code === "SUBSCRIPTION_CAPACITY_EXCEEDED" || err?.data?.code === "SUBSCRIPTION_REQUIRED") {
        setSubscriptionModalMode("upgrade");
      }
    }
  };

  if (!franchiseId && !canAccessAll) {
    return (
      <EmptyState
        icon={<Users size={28} />}
        title="No branch selected"
        description="Select a branch from the top bar to manage its players."
        action={
          franchises && franchises.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
              {franchises.map((f) => (
                <Button
                  key={f.id}
                  size="sm"
                  variant="secondary"
                  onClick={() => dispatch(setActiveFranchise(f.id))}
                >
                  {f.name}
                </Button>
              ))}
            </div>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <PageHeader
        eyebrow="Management"
        title={currentFranchise ? `${currentFranchise.name} Players` : "All Academy Players"}
        subtitle={isUpdating ? "Loading players…" : `${data?.total ?? 0} players enrolled${!franchiseId ? " across all branches" : ""}`}
        actions={
          canManageSquad ? (
            <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
              {academyId && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Link2 size={14} />}
                  onClick={() => setShowShareLinkModal(true)}
                  className="text-xs flex-1 sm:flex-none justify-center"
                >
                  Registration Link
                </Button>
              )}
              {/* NFC Cards button - desktop only */}
              <Link to="/nfc-cards" className="hidden md:inline-flex">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<CreditCard size={14} />}
                  className="text-xs justify-center"
                >
                  NFC Cards
                </Button>
              </Link>
              <Button
                size="sm"
                variant="secondary"
                icon={<UserPlus size={14} />}
                onClick={() => setShowClaimModal(true)}
                className="text-xs flex-1 sm:flex-none justify-center"
              >
                Free Agents
              </Button>
              <Button
                size="sm"
                icon={<span>+</span>}
                onClick={() => setShowAddModal(true)}
                className="text-xs flex-1 sm:flex-none justify-center"
              >
                Add Player
              </Button>
            </div>
          ) : undefined
        }
      />

      {/* Navigation Tabs */}
      {canManageSquad && (
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-1 overflow-x-auto no-scrollbar flex-nowrap -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
          <button
            type="button"
            onClick={() => setActiveTab("squad")}
            className={clsx(
              "px-3.5 sm:px-4 py-2 text-xs font-display uppercase tracking-wider font-bold rounded-t-lg transition-colors whitespace-nowrap shrink-0",
              activeTab === "squad"
                ? "bg-slate-200 dark:bg-pitch-800 text-slate-900 dark:text-volt-400 border-b-2 border-volt-400"
                : "text-slate-500 hover:text-slate-900 dark:hover:text-white",
            )}
          >
            All Players ({data?.total ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("requests")}
            className={clsx(
              "px-3.5 sm:px-4 py-2 text-xs font-display uppercase tracking-wider font-bold rounded-t-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0",
              activeTab === "requests"
                ? "bg-slate-200 dark:bg-pitch-800 text-slate-900 dark:text-volt-400 border-b-2 border-volt-400"
                : "text-slate-500 hover:text-slate-900 dark:hover:text-white",
            )}
          >
            <span>Registration Requests</span>
            {pendingRequestsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-ember-500 text-white font-mono text-2xs animate-pulse">
                {pendingRequestsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("archived")}
            className={clsx(
              "px-3.5 sm:px-4 py-2 text-xs font-display uppercase tracking-wider font-bold rounded-t-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0",
              activeTab === "archived"
                ? "bg-slate-200 dark:bg-pitch-800 text-slate-900 dark:text-volt-400 border-b-2 border-volt-400"
                : "text-slate-500 hover:text-slate-900 dark:hover:text-white",
            )}
          >
            <Archive size={13} />
            <span>Archived Players</span>
            {archivedData?.total !== undefined && archivedData.total > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-slate-500/20 text-slate-700 dark:text-slate-300 font-mono text-2xs">
                {archivedData.total}
              </span>
            )}
          </button>
        </div>
      )}

      {canManageSquad && activeTab === "requests" ? (
        <RegistrationRequestsTab
          academyId={academyId ?? ""}
          franchiseId={franchiseId ?? undefined}
          teams={teams ?? []}
          onApprovedStudent={() => {
            refetchRequests();
          }}
        />
      ) : canManageSquad && activeTab === "archived" ? (
        <div className="space-y-4">
          <div className="card p-3.5 sm:p-4 bg-slate-50 dark:bg-pitch-900/40 border border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Archive size={16} className="text-volt-400" />
                Archived & Dropped-Out Players
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Archived players do not occupy student slots in your subscription plan. Their profiles and match records are preserved and can be restored back to the active squad whenever capacity allows.
              </p>
            </div>
            <div className="w-full sm:w-64">
              <Input
                placeholder="Search archived..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                icon={<Search className="h-4 w-4 text-muted-foreground" />}
              />
            </div>
          </div>

          {archivedLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="card p-4 flex items-center gap-4">
                  <Skeleton className="w-12 h-12 rounded-full" />
                  <div className="space-y-2 flex-1">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-32" />
                  </div>
                  <Skeleton className="h-8 w-24 rounded-lg" />
                </div>
              ))}
            </div>
          ) : archivedStudents.length === 0 ? (
            <EmptyState
              icon={<Archive size={28} />}
              title="No archived players"
              description="No deleted or archived players found for this branch."
            />
          ) : (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/10 text-2xs uppercase tracking-wider text-slate-400">
                      <th className="px-4 py-3">Player</th>
                      <th className="px-4 py-3 hidden sm:table-cell">Position</th>
                      <th className="px-4 py-3 hidden md:table-cell">Age Group</th>
                      <th className="px-4 py-3 hidden lg:table-cell">Guardian Contact</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {archivedStudents.map((student) => (
                      <tr key={student.id} className="hover:bg-slate-50 dark:hover:bg-pitch-800/50 transition-colors">
                        <td className="px-4 py-3">
                          <Link
                            to={`/players/${student.id}`}
                            className="flex items-center gap-3 group"
                          >
                            <Avatar
                              name={`${student.firstName} ${student.lastName}`}
                              src={student.photo}
                              size="sm"
                            />
                            <div>
                              <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-volt-400 transition-colors">
                                {student.firstName} {student.lastName}
                              </p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <Badge variant="red" className="!py-0 !px-1.5 text-[9px] uppercase tracking-wider font-bold">
                                  Archived
                                </Badge>
                                {student.jerseyNumber !== undefined && (
                                  <span className="text-2xs text-slate-500 font-mono">
                                    #{student.jerseyNumber}
                                  </span>
                                )}
                              </div>
                            </div>
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400 hidden sm:table-cell">
                          {student.position ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400 hidden md:table-cell">
                          <Badge variant="gray">{student.ageGroup}</Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 hidden lg:table-cell">
                          {student.guardian?.name ? (
                            <div>
                              <p className="font-medium text-slate-700 dark:text-slate-300">{student.guardian.name}</p>
                              <p className="text-2xs">{student.guardian.phone || student.guardian.email || "No phone"}</p>
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              to={`/players/${student.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-pitch-800 transition-colors border border-slate-200 dark:border-white/10"
                              title="View full player profile and history"
                            >
                              <Eye size={13} className="text-volt-400" />
                              <span className="hidden sm:inline">View Profile</span>
                            </Link>
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={<RotateCcw size={13} className="text-volt-400" />}
                              onClick={() => handleRestore(student.id, `${student.firstName} ${student.lastName}`)}
                              disabled={restoring}
                              className="text-xs"
                            >
                              Restore to Squad
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Filters + view toggle */}
          <div className="card p-3 sm:p-4 space-y-2 sm:space-y-0 sm:flex sm:flex-row sm:flex-wrap sm:gap-3 sm:items-end">
            <div className="w-full sm:flex-1 sm:min-w-48">
              <Input
                placeholder="Search players..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                icon={<Search className="h-4 w-4 text-muted-foreground" />}
              />
            </div>

            {/* Mobile 2x2 grid / desktop flex row */}
            <div className="grid grid-cols-2 sm:flex sm:w-auto sm:gap-2.5 w-full sm:w-auto gap-2">
              <div className="w-full sm:w-auto sm:min-w-32">
                <Select
                  value={filterTeam}
                  onChange={(e) => setFilterTeam(e.target.value)}
                  className="!text-xs !py-2 !px-2 truncate"
                >
                  <option value="">All Teams</option>
                  {(teams ?? []).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-full sm:w-auto sm:min-w-28">
                <Select
                  value={filterAge}
                  onChange={(e) => setFilterAge(e.target.value)}
                  className="!text-xs !py-2 !px-2 truncate"
                >
                  <option value="">All Ages</option>
                  {categoriesList.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </Select>
              </div>
              <div className="w-full sm:w-auto sm:min-w-36">
                <Select
                  value={filterPlayerStatus}
                  onChange={(e) => setFilterPlayerStatus(e.target.value)}
                  className="!text-xs !py-2 !px-2 truncate"
                >
                  <option value="">Roster: All</option>
                  <option value="active">Active Squad</option>
                  <option value="inactive">Inactive (Paused)</option>
                  <option value="on_leave">On Leave</option>
                  <option value="graduated">Graduated</option>
                </Select>
              </div>
              <div className="w-full sm:w-auto sm:min-w-36">
                <Select
                  value={filterSelectionStatus}
                  onChange={(e) => setFilterSelectionStatus(e.target.value)}
                  className="!text-xs !py-2 !px-2 truncate"
                >
                  <option value="">Selection: All</option>
                  <option value="selected">Selected</option>
                  <option value="shortlisted">Shortlisted</option>
                  <option value="pending">Pending</option>
                  <option value="on_hold">On Hold</option>
                  <option value="not_selected">Not Selected</option>
                </Select>
              </div>
            </div>

            <div className="w-full sm:w-auto sm:ml-auto flex items-center justify-between sm:justify-start gap-2 pt-0.5 sm:pt-0">
              <button
                onClick={() => setShowPhotoCards((prev) => !prev)}
                className="h-10 w-10 flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-pitch-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-volt-500 dark:hover:border-volt-400/30 hover:bg-slate-50 dark:hover:bg-pitch-600 transition-all duration-300 shadow-xs"
                title={
                  showPhotoCards
                    ? "Show placeholder cards"
                    : "Show player photos"
                }
              >
                <Shuffle className="h-4 w-4" />
              </button>

              <div className="flex items-center bg-slate-100 dark:bg-pitch-700 rounded-lg border border-slate-200 dark:border-white/10 overflow-hidden shadow-xs">
                <button
                  onClick={() => setViewMode("grid")}
                  className={clsx(
                    "px-2.5 py-2 text-xs transition-colors flex items-center justify-center",
                    viewMode === "grid"
                      ? "bg-volt-400 text-pitch-900 font-bold"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
                  )}
                  title="Grid view"
                  aria-label="Grid view"
                >
                  <LayoutGrid size={15} />
                </button>
                <button
                  onClick={() => setViewMode("list")}
                  className={clsx(
                    "px-2.5 py-2 text-xs transition-colors flex items-center justify-center",
                    viewMode === "list"
                      ? "bg-volt-400 text-pitch-900 font-bold"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
                  )}
                  title="List view"
                  aria-label="List view"
                >
                  <List size={15} />
                </button>
              </div>
            </div>
          </div>

          {/* Results count */}
          <div className="flex items-center justify-between">
            {isUpdating ? (
              <p className="inline-flex items-center gap-1.5 text-xs text-volt-600 dark:text-volt-400 font-medium">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Updating players…</span>
              </p>
            ) : (
              <p className="text-xs text-slate-500">
                {students.length} player{students.length !== 1 ? "s" : ""} found
              </p>
            )}
            {(search || filterTeam || filterAge || filterPlayerStatus || filterSelectionStatus) && (
              <button
                onClick={() => {
                  setSearch("");
                  setDebouncedSearch("");
                  setFilterTeam("");
                  setFilterAge("");
                  setFilterPlayerStatus("");
                  setFilterSelectionStatus("");
                }}
                className="text-xs text-volt-600 dark:text-volt-400 font-medium hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>

          {filterPlayerStatus === "inactive" && (
            <div className="card p-3 sm:p-4 bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 rounded-2xl">
              <PauseCircle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-700 dark:text-slate-300">
                <p className="font-semibold text-amber-800 dark:text-amber-400">
                  Viewing Inactive (Paused) Players
                </p>
                <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                  Inactive players have their training paused (e.g. for injury, exam break, or pending fees). They remain enrolled on the squad roster and consume a subscription slot, but are excluded from training attendance rolls and match sheets. To permanently release a subscription slot, archive the player.
                </p>
              </div>
            </div>
          )}

          {isUpdating && viewMode === "grid" && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
              {Array.from({ length: 10 }).map((_, i) => (
                <Skeleton key={i} className="aspect-[2/3] rounded-3xl" />
              ))}
            </div>
          )}

          {isUpdating && viewMode === "list" && (
            <div className="card overflow-hidden border border-slate-200 dark:border-white/5 bg-white dark:bg-pitch-900 shadow-sm p-4 space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          )}

          {!isUpdating && isError && (
            <EmptyState
              title="Couldn't load the squad"
              description="Please try again shortly."
            />
          )}

          {!isUpdating && !isError && students.length === 0 && (
            <EmptyState
              icon={<SearchX className="h-10 w-10 text-slate-600" />}
              title="No players found"
              description={
                search || filterTeam || filterAge || filterPlayerStatus || filterSelectionStatus
                  ? "Try adjusting your filters"
                  : isCoach
                    ? "No players assigned to your squad yet"
                    : "Add your first player to get started"
              }
              action={
                !isCoach && canManageSquad && !search && !filterTeam && !filterAge && !filterPlayerStatus && !filterSelectionStatus ? (
                  <Button onClick={() => setShowAddModal(true)}>
                    Add Player
                  </Button>
                ) : undefined
              }
            />
          )}

          {/* Grid view */}
          {!isUpdating && viewMode === "grid" && students.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
              {students.map((student) => (
                <div
                  key={student.id}
                  id={`entity-${student.id}`}
                  data-highlight-id={student.id}
                  className="relative group/card"
                >
                  <Link
                    to={`/players/${student.id}`}
                    className={clsx(
                      "block relative aspect-[2/3] [perspective:2000px] overflow-hidden rounded-3xl border group transition-all duration-300 hover:-translate-y-1 shadow-sm hover:shadow-xl dark:shadow-none dark:hover:shadow-2xl",
                      student.status === "inactive"
                        ? "border-amber-500/40 bg-amber-950/10 dark:bg-amber-950/20 opacity-90 hover:opacity-100 hover:border-amber-400"
                        : "border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-pitch-950 hover:border-volt-500 dark:hover:border-volt-400/30 dark:hover:shadow-volt-400/10",
                    )}
                  >
                    <div
                      className="relative h-full w-full [transform-style:preserve-3d] transition-transform duration-700"
                      style={{
                        transform: showPhotoCards
                          ? "rotateY(0deg)"
                          : "rotateY(180deg)",
                      }}
                    >
                      <div className="absolute inset-0 rounded-3xl overflow-hidden [backface-visibility:hidden] bg-gradient-to-b from-slate-100 via-white to-slate-100 dark:from-pitch-900 dark:via-pitch-950 dark:to-black">
                        <div className="absolute inset-0">
                          {student.photo ? (
                            <img
                              src={student.photo}
                              alt={`${student.firstName} ${student.lastName}`}
                              className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                            />
                          ) : (
                            <PlayerPlaceholder
                              image={mannequinPng}
                              name={`${student.firstName} ${student.lastName}`}
                              number={student.jerseyNumber ?? 0}
                              className="h-full w-full px-6 pb-14"
                              nameTop="28%"
                              numberTop="34%"
                              nameSize="11px"
                              numberSize="55px"
                              nameWidth="75%"
                            />
                          )}
                        </div>
                        <PlayerCardContent
                          student={student}
                          teamName={teamNameOf(student.teamId)}
                          getRatingColor={getRatingColor}
                          selectionBadge={selectionBadge}
                          hasConsent={consentStatus?.[student.id]}
                        />
                      </div>

                      <div className="absolute inset-0 rounded-3xl overflow-hidden [transform:rotateY(180deg)] [backface-visibility:hidden] bg-gradient-to-b from-slate-100 via-white to-slate-100 dark:from-pitch-900 dark:via-pitch-950 dark:to-black">
                        <div className="absolute inset-0">
                          <PlayerPlaceholder
                            image={mannequinPng}
                            name={`${student.firstName} ${student.lastName}`}
                            number={student.jerseyNumber ?? 0}
                            className="h-full w-full px-6 pb-14"
                            nameTop="28%"
                            numberTop="34%"
                            nameSize="11px"
                            numberSize="55px"
                            nameWidth="75%"
                          />
                        </div>
                        <PlayerCardContent
                          student={student}
                          teamName={teamNameOf(student.teamId)}
                          getRatingColor={getRatingColor}
                          selectionBadge={selectionBadge}
                          hasConsent={consentStatus?.[student.id]}
                        />
                      </div>
                    </div>
                  </Link>

                  {canManageSquad && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleDelete(
                          student.id,
                          `${student.firstName} ${student.lastName}`,
                        );
                      }}
                      className="absolute top-12 right-2.5 z-30 opacity-0 group-hover/card:opacity-100 p-1.5 rounded-lg bg-pitch-950/85 hover:bg-rose-600 text-slate-300 hover:text-white transition-all shadow-md border border-white/15 backdrop-blur-sm"
                      title="Archive player & release roster slot"
                      aria-label="Archive player"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* List view */}
          {!isUpdating && viewMode === "list" && students.length > 0 && (
            <div className="card overflow-hidden table-responsive border border-slate-200 dark:border-white/5 bg-white dark:bg-pitch-900 shadow-sm">
              <table className="w-full min-w-[640px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/5 bg-slate-50/50 dark:bg-white/[0.02]">
                    <th className="text-left px-4 py-3 section-title text-slate-600 dark:text-slate-400">
                      Player
                    </th>
                    <th className="text-left px-4 py-3 section-title text-slate-600 dark:text-slate-400">
                      DOB
                    </th>
                    <th className="text-left px-4 py-3 section-title text-slate-600 dark:text-slate-400 hidden sm:table-cell">
                      Position
                    </th>
                    <th className="text-left px-4 py-3 section-title text-slate-600 dark:text-slate-400 hidden md:table-cell">
                      Team
                    </th>
                    <th className="text-center px-4 py-3 section-title text-slate-600 dark:text-slate-400">
                      Rating
                    </th>
                    <th className="text-center px-4 py-3 section-title text-slate-600 dark:text-slate-400 hidden lg:table-cell">
                      Attendance
                    </th>
                    <th className="text-left px-4 py-3 section-title text-slate-600 dark:text-slate-400 hidden xl:table-cell">
                      Status
                    </th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {students.map((student, i) => (
                    <tr
                      key={student.id}
                      id={`entity-${student.id}`}
                      data-highlight-id={student.id}
                      className={clsx(
                        "border-b border-slate-100 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors",
                        i % 2 === 0 && "bg-slate-50/30 dark:bg-white/[0.01]",
                      )}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar
                            name={`${student.firstName} ${student.lastName}`}
                            src={student.photo}
                            size="sm"
                          />
                          <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">
                              {student.firstName} {student.lastName}
                            </p>
                            <p className="text-2xs text-slate-500">
                              #{student.jerseyNumber ?? "—"} ·{" "}
                              {student.ageGroup}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {student.dateOfBirth && !isNaN(new Date(student.dateOfBirth).getTime())
                          ? new Date(student.dateOfBirth).toLocaleDateString(undefined, {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400 hidden sm:table-cell">
                        {student.position ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400 hidden md:table-cell">
                        {teamNameOf(student.teamId)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={clsx(
                            "font-display font-extrabold text-lg",
                            getRatingColor(student.overallRating),
                          )}
                        >
                          {student.overallRating.toFixed(1)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center hidden lg:table-cell">
                        <span
                          className={clsx(
                            "text-sm font-semibold",
                            student.attendancePercentage >= 90
                              ? "text-emerald-600 dark:text-field-400"
                              : student.attendancePercentage >= 75
                                ? "text-amber-600 dark:text-volt-400"
                                : "text-rose-600 dark:text-ember-400",
                          )}
                        >
                          {student.attendancePercentage}%
                        </span>
                      </td>
                      <td className="px-4 py-3 hidden xl:table-cell">
                        <div className="flex flex-col gap-1 items-start">
                          <Badge
                            variant={
                              selectionBadge[student.selectionStatus]?.variant
                            }
                          >
                            {selectionBadge[student.selectionStatus]?.label}
                          </Badge>
                          {student.status === "inactive" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                              <PauseCircle size={11} className="text-amber-500 shrink-0" />
                              <span>Inactive (Paused)</span>
                            </span>
                          ) : student.status !== "active" ? (
                            <Badge variant="gray">
                              {student.status.replace("_", " ")}
                            </Badge>
                          ) : null}
                          {consentStatus?.[student.id] === false && (
                            <Badge variant="yellow">Consent pending</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-3">
                          <Link
                            to={`/players/${student.id}`}
                            className="text-xs font-semibold text-volt-600 dark:text-volt-400 hover:underline"
                          >
                            View →
                          </Link>
                          {canManageSquad && (
                            <button
                              onClick={() =>
                                handleDelete(
                                  student.id,
                                  `${student.firstName} ${student.lastName}`,
                                )
                              }
                              className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 dark:text-slate-500 dark:hover:text-ember-400 transition-colors"
                              aria-label="Archive player"
                              title="Archive player & release roster slot"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Add Student Modal */}
      {canManageSquad && (
        <AddPlayerModal
          franchiseId={franchiseId ?? ""}
          teams={teams ?? []}
          isOpen={showAddModal}
          onClose={() => setShowAddModal(false)}
          onCreate={async (body) => {
            try {
              await createStudent(body).unwrap();
              toast.success("Player enrolled successfully!");
              setShowAddModal(false);
              return true;
            } catch (err: any) {
              const code = err?.data?.code;
              if (
                code === "SUBSCRIPTION_REQUIRED" ||
                code === "SUBSCRIPTION_CAPACITY_EXCEEDED"
              ) {
                sessionStorage.setItem(
                  "noxphere_pending_student_creation",
                  JSON.stringify(body),
                );
                setShowAddModal(false);
                setSubscriptionModalMode(
                  code === "SUBSCRIPTION_REQUIRED" ? "subscribe" : "upgrade",
                );
                toast.success(
                  `Player details for ${body.firstName} ${body.lastName} saved! They will be automatically enrolled once payment is complete.`,
                  { duration: 6000 },
                );
                return true;
              } else {
                toast.error(
                  err?.data?.message || "Couldn't enroll player — try again",
                );
                return false;
              }
            }
          }}
          creating={creating}
        />
      )}
      {canManageSquad && subscriptionModalMode && academyId && (
        <SubscriptionModal
          academyId={academyId}
          mode={subscriptionModalMode}
          onSuccess={async () => {
            const raw = sessionStorage.getItem(
              "noxphere_pending_student_creation",
            );
            if (raw) {
              try {
                const pending = JSON.parse(raw);
                sessionStorage.removeItem("noxphere_pending_student_creation");
                await createStudent(pending).unwrap();
                toast.success(
                  `Subscription active: Player ${pending.firstName} ${pending.lastName} enrolled successfully!`,
                );
              } catch (e: any) {
                console.error("Auto-enroll error on upgrade:", e);
                toast.error(
                  e?.data?.message ||
                    "Failed to auto-enroll player after upgrade. Please try adding them again.",
                );
              }
            }
          }}
          onClose={() => setSubscriptionModalMode(null)}
        />
      )}

      {/* Share Registration Link Modal */}
      {canManageSquad && academyId && (
        <ShareRegistrationLinkModal
          isOpen={showShareLinkModal}
          onClose={() => setShowShareLinkModal(false)}
          academyId={academyId}
        />
      )}

      {/* Invite Free Agent Player Modal */}
      {canManageSquad && (
        <InviteUnattachedStudentModal
          isOpen={showClaimModal}
          onClose={() => setShowClaimModal(false)}
          franchiseId={franchiseId ?? ""}
          teams={teams ?? []}
          onInvited={() => {
            refetchRequests();
          }}
        />
      )}

      {ConfirmDialog}
    </div>
  );
};

const defaultPositions = [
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

const AddPlayerModal: React.FC<{
  franchiseId: string;
  teams: { id: string; name: string }[];
  isOpen: boolean;
  onClose: () => void;
  onCreate: (body: any) => Promise<boolean | void> | boolean | void;
  creating: boolean;
}> = ({ franchiseId, teams, isOpen, onClose, onCreate, creating }) => {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [dob, setDob] = useState("");
  const [nationality, setNationality] = useState("");
  const [ageGroup, setAgeGroup] = useState("U-13");
  const [positions, setPositions] = useState<string[]>([]);
  const [jerseyNumber, setJerseyNumber] = useState("");
  const [teamId, setTeamId] = useState("");
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const [guardian, setGuardian] = useState(emptyGuardian);
  const [medical, setMedical] = useState(emptyMedical);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [showAiPrompt, setShowAiPrompt] = useState(false);
  const [checkAvailability, { isFetching: checkingAvailability }] =
    useLazyCheckAvailabilityQuery();

  const reset = () => {
    setFirstName("");
    setLastName("");
    setDob("");
    setNationality("");
    setAgeGroup("U-13");
    setPositions([]);
    setJerseyNumber("");
    setTeamId("");
    setPhoto(undefined);
    setGuardian(emptyGuardian);
    setMedical(emptyMedical);
    setStep(1);
  };

  const validateStep1 = () => {
    if (!firstName.trim() || !lastName.trim()) {
      toast.error("Please enter player first and last name");
      return false;
    }
    if (!dob) {
      toast.error("Please enter player date of birth");
      return false;
    }
    const dobDate = new Date(dob);
    if (isNaN(dobDate.getTime()) || dobDate >= new Date()) {
      toast.error("Please select a valid past date of birth");
      return false;
    }
    return true;
  };

  const validateStep2 = async () => {
    if (jerseyNumber) {
      const jNum = Number(jerseyNumber);
      if (isNaN(jNum) || jNum < 1 || jNum > 99) {
        toast.error("Jersey number must be between 1 and 99");
        return false;
      }
    }
    if (!guardian.name.trim()) {
      toast.error("Please enter guardian full name");
      return false;
    }
    if (!guardian.phone.trim()) {
      toast.error("Please enter guardian phone number");
      return false;
    }
    const cleanPhone = guardian.phone.replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      toast.error("Guardian phone number must have at least 10 digits");
      return false;
    }
    if (!guardian.email.trim()) {
      toast.error("Please enter guardian email address");
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(guardian.email.trim())) {
      toast.error("Please enter a valid guardian email address");
      return false;
    }

    try {
      const checkRes = await checkAvailability({
        email: guardian.email.trim().toLowerCase(),
        phone: guardian.phone.trim(),
        purpose: "guardian",
      }).unwrap();

      if (checkRes && !checkRes.available) {
        toast.error(
          checkRes.message ||
            "Guardian email or phone number is already registered under another account.",
        );
        return false;
      }
    } catch (err: any) {
      const msg = err?.data?.message || err?.message;
      if (msg) {
        toast.error(msg);
        return false;
      }
    }
    return true;
  };

  const handleDobChange = (value: string) => {
    setDob(value);
    if (value) {
      setAgeGroup(calculateAgeCategory(value));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !firstName ||
      !lastName ||
      !dob ||
      !guardian.name ||
      !guardian.phone ||
      !guardian.email ||
      !medical.emergencyContactName ||
      !medical.emergencyContactPhone
    ) {
      toast.error("Fill in all required fields");
      return;
    }
    const cleanEmergency = medical.emergencyContactPhone.replace(/\D/g, "");
    if (cleanEmergency.length < 10) {
      toast.error(
        "Emergency contact phone number must have at least 10 digits",
      );
      return;
    }
    const success = await onCreate({
      email: guardian.email,
      firstName,
      lastName,
      dateOfBirth: new Date(dob).toISOString(),
      nationality: nationality || undefined,
      ageGroup,
      franchiseId,
      teamId: teamId || undefined,
      jerseyNumber: jerseyNumber ? parseInt(jerseyNumber, 10) : undefined,
      position: positions[0] || "Forward",
      positions: positions,
      photo,
      guardian,
      medicalInfo: {
        bloodGroup: medical.bloodGroup || undefined,
        allergies: medical.allergies
          ? medical.allergies
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
        medicalConditions: medical.medicalConditions
          ? medical.medicalConditions
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
        emergencyContactName: medical.emergencyContactName,
        emergencyContactPhone: medical.emergencyContactPhone,
        medicalCondition: medical.medicalCondition || undefined,
        medicalNotes: medical.medicalNotes || undefined,
        medicalReportUrl: medical.medicalReportUrl || undefined,
        medicalCertificateUrl: medical.medicalCertificateUrl || undefined,
        scanReportUrl: medical.scanReportUrl || undefined,
      },
    });
    if (success !== false) {
      reset();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Enroll New Player"
      size="lg"
    >
      <div className="flex flex-col h-full space-y-5">
        {/* Step Progress Bar */}
        <div className="grid grid-cols-3 gap-2 pb-3 border-b border-white/5">
          {[
            { s: 1, label: "Player Profile" },
            { s: 2, label: "Squad & Guardian" },
            { s: 3, label: "Emergency & Medical" },
          ].map((item) => (
            <div
              key={item.s}
              className={clsx(
                "flex items-center gap-2 p-2 rounded-lg border text-xs transition-colors",
                step === item.s
                  ? "border-volt-400 bg-volt-400/10 text-slate-900 dark:text-white font-bold"
                  : step > item.s
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                    : "border-white/5 text-slate-500",
              )}
            >
              <div
                className={clsx(
                  "w-5 h-5 rounded-full flex items-center justify-center text-2xs font-bold",
                  step === item.s
                    ? "bg-volt-400 text-pitch-900"
                    : step > item.s
                      ? "bg-emerald-500 text-white"
                      : "bg-pitch-800 text-slate-500",
                )}
              >
                {step > item.s ? "✓" : item.s}
              </div>
              <span className="truncate hidden sm:inline">{item.label}</span>
            </div>
          ))}
        </div>

        {/* STEP 1: Player Profile */}
        {step === 1 && (
          <div className="space-y-4 animate-fade-in">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-400 uppercase tracking-wide">
                  Player Photo (optional)
                </span>
                <button
                  type="button"
                  onClick={() => setShowAiPrompt(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-volt-600 dark:text-volt-400 bg-volt-400/10 hover:bg-volt-400/20 border border-volt-400/25 transition-all self-start sm:self-auto cursor-pointer"
                >
                  <Sparkles size={12} />
                  <span>AI Photo Prompt Helper</span>
                </button>
              </div>
              <ImageUploadField
                label=""
                category="player_photo"
                value={photo}
                onChange={setPhoto}
                shape="circle"
                helperText="Shown on the player's card throughout the app. Can be added later too."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="First Name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Arjun"
                required
              />
              <Input
                label="Last Name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Mehta"
                required
              />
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
                label="Age Group"
                value={ageGroup}
                onChange={(e) => setAgeGroup(e.target.value)}
                options={categoriesList}
              />
              <Select
                label="Nationality (optional)"
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
              >
                <option value="">Select nationality</option>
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
                {defaultPositions.map((pos) => {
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

            <div className="flex justify-between items-center pt-4 border-t border-white/5">
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => {
                  if (validateStep1()) setStep(2);
                }}
                className="bg-volt-400 text-pitch-900 font-bold hover:bg-volt-300"
              >
                Next: Squad & Guardian &rarr;
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: Squad & Guardian */}
        {step === 2 && (
          <div className="space-y-4 animate-fade-in">
            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Team / Squad (optional)"
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
              >
                <option value="">Assign later</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
              <Input
                label="Jersey Number (optional)"
                type="number"
                min={1}
                max={99}
                value={jerseyNumber}
                onChange={(e) => setJerseyNumber(e.target.value)}
                placeholder="9"
              />
            </div>

            <div className="border-t border-white/5 pt-3">
              <p className="section-title mb-3 text-volt-400">
                Parent / Guardian Contact
              </p>
              <div className="space-y-3">
                <Input
                  label="Guardian Name"
                  value={guardian.name}
                  onChange={(e) =>
                    setGuardian({ ...guardian, name: e.target.value })
                  }
                  placeholder="Parent full name"
                  required
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Guardian Phone"
                    type="tel"
                    value={guardian.phone}
                    onChange={(e) =>
                      setGuardian({ ...guardian, phone: e.target.value })
                    }
                    required
                  />
                  <Input
                    label="Guardian Email"
                    type="email"
                    value={guardian.email}
                    onChange={(e) =>
                      setGuardian({ ...guardian, email: e.target.value })
                    }
                    placeholder="parent@email.com"
                    required
                  />
                </div>
                <p className="text-[10px] text-slate-500">
                  A guardian portal login will be automatically generated (or
                  linked to an existing guardian account if this email is
                  already registered) upon enrollment.
                </p>
              </div>
            </div>

            <div className="flex justify-between items-center pt-4 border-t border-white/5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setStep(1)}
              >
                &larr; Back
              </Button>
              <Button
                type="button"
                disabled={checkingAvailability}
                onClick={async () => {
                  if (await validateStep2()) setStep(3);
                }}
                className="bg-volt-400 text-pitch-900 font-bold hover:bg-volt-300 disabled:opacity-50"
              >
                {checkingAvailability
                  ? "Checking..."
                  : "Next: Emergency & Medical \u2192"}
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3: Emergency & Medical Details */}
        {step === 3 && (
          <form onSubmit={handleSubmit} className="space-y-4 animate-fade-in">
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Emergency Contact Name"
                value={medical.emergencyContactName}
                onChange={(e) =>
                  setMedical({
                    ...medical,
                    emergencyContactName: e.target.value,
                  })
                }
                required
              />
              <Input
                label="Emergency Contact Phone"
                type="tel"
                value={medical.emergencyContactPhone}
                onChange={(e) =>
                  setMedical({
                    ...medical,
                    emergencyContactPhone: e.target.value,
                  })
                }
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Blood Group (optional)"
                value={medical.bloodGroup}
                onChange={(e) =>
                  setMedical({ ...medical, bloodGroup: e.target.value })
                }
                placeholder="O+"
              />
              <Input
                label="Allergies (comma separated)"
                value={medical.allergies}
                onChange={(e) =>
                  setMedical({ ...medical, allergies: e.target.value })
                }
                placeholder="Peanuts, Dust"
              />
            </div>

            <Input
              label="Medical Conditions (comma separated)"
              value={medical.medicalConditions}
              onChange={(e) =>
                setMedical({ ...medical, medicalConditions: e.target.value })
              }
              placeholder="Asthma"
            />

            <div>
              <label className="label">Medical Notes</label>
              <textarea
                className="input w-full min-h-[50px] text-xs py-2"
                value={medical.medicalNotes}
                onChange={(e) =>
                  setMedical({ ...medical, medicalNotes: e.target.value })
                }
                placeholder="Any health notes for coaches..."
              />
            </div>

            <div className="space-y-2 pt-1">
              <p className="text-2xs font-mono uppercase text-slate-400 font-semibold">
                Supporting Health Documents (Optional)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <DocumentUploadField
                  label="Medical Report"
                  category="notification_document"
                  value={
                    medical.medicalReportUrl
                      ? {
                          url: medical.medicalReportUrl,
                          filename: "medical-report.pdf",
                        }
                      : undefined
                  }
                  onChange={(file) =>
                    setMedical({ ...medical, medicalReportUrl: file?.url })
                  }
                />
                <DocumentUploadField
                  label="Medical Certificate"
                  category="notification_document"
                  value={
                    medical.medicalCertificateUrl
                      ? {
                          url: medical.medicalCertificateUrl,
                          filename: "medical-certificate.pdf",
                        }
                      : undefined
                  }
                  onChange={(file) =>
                    setMedical({ ...medical, medicalCertificateUrl: file?.url })
                  }
                />
                <DocumentUploadField
                  label="Scan Report"
                  category="notification_document"
                  value={
                    medical.scanReportUrl
                      ? {
                          url: medical.scanReportUrl,
                          filename: "scan-report.pdf",
                        }
                      : undefined
                  }
                  onChange={(file) =>
                    setMedical({ ...medical, scanReportUrl: file?.url })
                  }
                />
              </div>
            </div>

            <div className="flex justify-between items-center pt-4 border-t border-white/5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setStep(2)}
              >
                &larr; Back
              </Button>
              <Button
                type="submit"
                loading={creating}
                className="px-8 bg-volt-400 text-pitch-900 font-bold hover:bg-volt-300"
              >
                Enroll Player Now
              </Button>
            </div>
          </form>
        )}
      </div>

      <PlayerAiPromptModal
        isOpen={showAiPrompt}
        onClose={() => setShowAiPrompt(false)}
        playerName={`${firstName} ${lastName}`}
        ageGroup={ageGroup}
        position={positions.join(", ") || "Player"}
        teamName={teams.find((t) => t.id === teamId)?.name}
        jerseyNumber={jerseyNumber}
      />
    </Modal>
  );
};

export default StudentsPage;
