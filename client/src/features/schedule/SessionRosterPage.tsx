import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useParams, Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, CalendarDays, Save, Zap, Star, AlertTriangle, AlertCircle, LayoutList, LayoutGrid, ChevronLeft, ChevronRight, ArrowRight, CheckCircle2, MapPin, ExternalLink } from "lucide-react";
import { toast } from "react-hot-toast";
import clsx from "clsx";
import {
  Button,
  Badge,
  Avatar,
  Skeleton,
  EmptyState,
  Modal,
  getMapsLink,
} from "../../components/ui";
import {
  useGetSessionRosterQuery,
  useMarkSessionAttendanceMutation,
  useLogSessionPerformanceMutation,
  type RosterPlayer,
} from "../../store/api/scheduleApi";

const ATTENDANCE_OPTIONS = [
  {
    value: "present",
    label: "P",
    fullLabel: "Present",
    activeBg: "bg-emerald-500 text-pitch-900 font-bold",
  },
  {
    value: "late",
    label: "L",
    fullLabel: "Late",
    activeBg: "bg-amber-400 text-pitch-900 font-bold",
  },
  {
    value: "absent",
    label: "A",
    fullLabel: "Absent",
    activeBg: "bg-ember-500 text-white font-bold",
  },
  {
    value: "excused",
    label: "E",
    fullLabel: "Excused",
    activeBg: "bg-ice-400 text-pitch-900 font-bold",
  },
] as const;

const SCORE_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const getScoreBadgeStyle = (score?: number) => {
  if (score === undefined || score === null) {
    return "bg-slate-50 dark:bg-pitch-900 border-slate-200 dark:border-white/10 text-slate-400";
  }
  if (score >= 9)
    return "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400";
  if (score >= 7)
    return "bg-volt-400/10 border-volt-400/30 text-volt-600 dark:text-volt-400";
  if (score >= 5)
    return "bg-amber-400/10 border-amber-400/30 text-amber-600 dark:text-amber-400";
  return "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400";
};

const getOverallScoreBadgeStyle = (score: number) => {
  if (score >= 8.5)
    return "bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400";
  if (score >= 7.0)
    return "bg-volt-400/15 border-volt-400/30 text-volt-600 dark:text-volt-400";
  if (score >= 5.0)
    return "bg-amber-400/15 border-amber-400/30 text-amber-600 dark:text-amber-400";
  return "bg-rose-500/15 border-rose-500/30 text-rose-600 dark:text-rose-400";
};

const SessionRosterPage: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  // 1. ALL HOOKS MUST BE DECLARED FIRST
  const { data, isLoading, isError } = useGetSessionRosterQuery(
    sessionId ?? "",
    { skip: !sessionId },
  );
  const [markAttendance, { isLoading: savingAttendance }] =
    useMarkSessionAttendanceMutation();
  const [logPerformance, { isLoading: savingPerformance }] =
    useLogSessionPerformanceMutation();

  const [attendancePending, setAttendancePending] = useState<
    Record<string, string>
  >({});
  const [scoresPending, setScoresPending] = useState<
    Record<string, Record<string, number>>
  >({});
  const [remarksPending, setRemarksPending] = useState<Record<string, string>>(
    {},
  );

  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [pendingNavigationPath, setPendingNavigationPath] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "grid">(() => {
    if (typeof window !== "undefined") {
      return window.innerWidth < 768 ? "grid" : "list";
    }
    return "list";
  });

  const [activeSwipePlayerIndex, setActiveSwipePlayerIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchEndX, setTouchEndX] = useState<number | null>(null);

  const minSwipeDistance = 45;

  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEndX(null);
    setTouchStartX(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    setTouchEndX(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (touchStartX === null || touchEndX === null) return;
    const distance = touchStartX - touchEndX;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;
    const rosterLen = data?.roster?.length ?? 0;
    if (isLeftSwipe && activeSwipePlayerIndex < rosterLen - 1) {
      setActiveSwipePlayerIndex((prev) => prev + 1);
    }
    if (isRightSwipe && activeSwipePlayerIndex > 0) {
      setActiveSwipePlayerIndex((prev) => prev - 1);
    }
  };

  useEffect(() => {
    if (!data) return;
    setScoresPending((prev) => {
      const next = { ...prev };
      for (const p of data.roster) {
        if (next[p.studentId]) continue;
        if (p.skillScores && p.skillScores.length > 0) {
          next[p.studentId] = Object.fromEntries(
            p.skillScores.map((s) => [s.parameter, s.score]),
          );
        }
      }
      return next;
    });
  }, [data]);

  // Safe fallback arrays before checks
  const roster = data?.roster ?? [];
  const skillParameters = data?.skillParameters ?? [];

  // attendanceMetrics hook moved BEFORE any early returns
  const attendanceMetrics = useMemo(() => {
    let present = 0,
      late = 0,
      absent = 0,
      excused = 0,
      unmarked = 0;

    roster.forEach((p) => {
      const status = attendancePending[p.studentId] ?? p.attendanceStatus ?? "";
      if (status === "present") present++;
      else if (status === "late") late++;
      else if (status === "absent") absent++;
      else if (status === "excused") excused++;
      else unmarked++;
    });

    return { present, late, absent, excused, unmarked };
  }, [roster, attendancePending]);

  // Track if any changes were made that are unsaved
  const hasUnsavedAttendance = useMemo(() => {
    return roster.some((p) => {
      const pending = attendancePending[p.studentId];
      const original = p.attendanceStatus ?? "";
      return pending !== undefined && pending !== original;
    });
  }, [roster, attendancePending]);

  const hasUnsavedRemarks = useMemo(() => {
    return roster.some((p) => {
      const pending = remarksPending[p.studentId];
      const original = p.performanceRemarks ?? p.attendanceRemarks ?? "";
      return pending !== undefined && pending !== original;
    });
  }, [roster, remarksPending]);

  const hasUnsavedScores = useMemo(() => {
    return roster.some((p) => {
      const pendingScores = scoresPending[p.studentId];
      if (!pendingScores) return false;
      const originalScores = p.skillScores
        ? Object.fromEntries(p.skillScores.map((s) => [s.parameter, s.score]))
        : {};
      return skillParameters.some((param) => {
        const pendingVal = pendingScores[param];
        const origVal = originalScores[param];
        return pendingVal !== undefined && pendingVal !== origVal;
      });
    });
  }, [roster, scoresPending, skillParameters]);

  const hasUnsavedChanges = hasUnsavedAttendance || hasUnsavedRemarks || hasUnsavedScores;

  // Browser tab close / reload protection
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Browser back button (popstate) protection
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    window.history.pushState({ rosterGuard: true }, "", window.location.href);

    const handlePopState = () => {
      if (hasUnsavedChanges) {
        window.history.pushState({ rosterGuard: true }, "", window.location.href);
        setPendingNavigationPath("/schedule");
        setShowUnsavedModal(true);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [hasUnsavedChanges]);

  // Helper functions
  const getAttendanceStatus = (p: RosterPlayer) =>
    attendancePending[p.studentId] ?? p.attendanceStatus ?? "";

  const setScore = (studentId: string, parameter: string, value: number) => {
    setScoresPending((prev) => {
      const current =
        prev[studentId] ??
        Object.fromEntries(skillParameters.map((p) => [p, 5]));
      return {
        ...prev,
        [studentId]: {
          ...current,
          [parameter]: value,
        },
      };
    });
  };

  const handleQuickSetPlayerScores = (studentId: string, value: number) => {
    setScoresPending((prev) => ({
      ...prev,
      [studentId]: Object.fromEntries(skillParameters.map((p) => [p, value])),
    }));
  };

  const handleBulkSetAllScores = (value: number) => {
    setScoresPending((prev) => {
      const next = { ...prev };
      roster.forEach((p) => {
        const status = getAttendanceStatus(p);
        if (status === "present" || status === "late" || !status) {
          next[p.studentId] = Object.fromEntries(
            skillParameters.map((param) => [param, value]),
          );
        }
      });
      return next;
    });
    toast.success(`Set active athletes' skills to ${value}/10`);
  };

  const getPlayerOverallScore = (studentId: string): number | null => {
    const scores = scoresPending[studentId];
    if (scores && skillParameters.length > 0) {
      const values = skillParameters
        .map((p) => scores[p])
        .filter((v) => typeof v === "number");
      if (values.length > 0) {
        const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
        return Math.round(avg * 10) / 10;
      }
    }
    const player = roster.find((p) => p.studentId === studentId);
    return player?.overallScore ?? null;
  };

  const averageRosterScore = useMemo(() => {
    const scored = roster
      .map((p) => getPlayerOverallScore(p.studentId))
      .filter((s): s is number => s !== null);
    if (scored.length === 0) return null;
    const avg = scored.reduce((a, b) => a + b, 0) / scored.length;
    return Math.round(avg * 10) / 10;
  }, [roster, scoresPending, skillParameters]);

  // Bulk operation: Mark all unmarked as Present
  const handleMarkAllPresent = () => {
    const updated = { ...attendancePending };
    roster.forEach((p) => {
      if (!getAttendanceStatus(p)) {
        updated[p.studentId] = "present";
      }
    });
    setAttendancePending(updated);
    toast.success("Marked all unmarked athletes as Present");
  };

  // Unified Save Workflow - Attendance is mandatory for all roster athletes before saving
  const handleSaveAll = async (): Promise<boolean> => {
    if (!sessionId) return false;

    // 1. Mandatory Attendance Validation
    if (roster.length > 0 && attendanceMetrics.unmarked > 0) {
      toast.error(
        `Attendance is mandatory for all athletes before saving. Please mark attendance for the ${attendanceMetrics.unmarked} remaining athlete${attendanceMetrics.unmarked === 1 ? "" : "s"}.`,
        { duration: 5000 }
      );
      return false;
    }

    try {
      // 1. Submit Attendance
      const attendanceRecords = roster.map((p) => ({
        studentId: p.studentId,
        status: getAttendanceStatus(p) as "present" | "absent" | "late" | "excused",
        remarks: remarksPending[p.studentId] || undefined,
      }));

      if (attendanceRecords.length > 0) {
        await markAttendance({
          id: sessionId,
          records: attendanceRecords,
        }).unwrap();
      }

      // 2. Submit Performance Evaluation
      const performanceRecords = roster
        .filter((p) => scoresPending[p.studentId])
        .map((p) => ({
          studentId: p.studentId,
          skillScores: skillParameters.map((parameter) => ({
            parameter,
            score: scoresPending[p.studentId][parameter] ?? 5,
          })),
          remarks: remarksPending[p.studentId] || undefined,
        }));

      if (performanceRecords.length > 0) {
        await logPerformance({
          id: sessionId,
          records: performanceRecords,
        }).unwrap();
      }

      // Reset dirty tracking states upon successful save
      setAttendancePending({});
      setRemarksPending({});

      toast.success("Attendance saved and session completed successfully!");
      return true;
    } catch (err: any) {
      toast.error(
        err?.data?.message || "Couldn't save roster changes — try again",
      );
      return false;
    }
  };

  // Confirmation modal handlers
  const handleBackClick = () => {
    if (hasUnsavedChanges) {
      setPendingNavigationPath("/schedule");
      setShowUnsavedModal(true);
    } else {
      navigate("/schedule");
    }
  };

  const handleConfirmSaveAndLeave = async () => {
    const success = await handleSaveAll();
    if (success) {
      setShowUnsavedModal(false);
      navigate(pendingNavigationPath || "/schedule");
    } else {
      setShowUnsavedModal(false);
    }
  };

  const handleConfirmDiscardAndLeave = () => {
    setAttendancePending({});
    setRemarksPending({});
    setScoresPending({});
    setShowUnsavedModal(false);
    navigate(pendingNavigationPath || "/schedule");
  };

  const handleCancelLeave = () => {
    setShowUnsavedModal(false);
    setPendingNavigationPath(null);
  };

  // 2. EARLY RETURNS ARE SAFELY PLACED NOW
  if (!sessionId) return <Navigate to="/schedule" replace />;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <EmptyState
        icon={<CalendarDays size={28} />}
        title="Session not found"
        description="This session may have been removed or relocated."
        action={
          <button
            type="button"
            onClick={handleBackClick}
            className="text-volt-400 hover:underline text-xs inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft size={13} />
            Return to Schedule
          </button>
        }
      />
    );
  }

  const { session } = data;
  const isCancelled = session.status === "cancelled";

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100">
      {/* Header Context */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-4">
        <div>
          <button
            type="button"
            onClick={handleBackClick}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors mb-2 cursor-pointer"
          >
            <ArrowLeft size={14} /> Back to Schedule
          </button>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-display font-bold text-xl text-slate-900 dark:text-white uppercase tracking-wide">
              {session.targetType === "category"
                ? session.categories && session.categories.length > 0
                  ? session.categories.join(", ")
                  : (session.category ?? "Category")
                : (session.teamName ?? "Team")}
            </h1>
            <Badge variant="blue" size="sm" className="capitalize">
              {data.sessionType || session.type}
            </Badge>
            <Badge
              variant={
                session.status === "completed"
                  ? "green"
                  : session.status === "cancelled"
                    ? "red"
                    : "blue"
              }
              size="sm"
            >
              {session.status}
            </Badge>
            {hasUnsavedChanges && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-2xs font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                Unsaved changes
              </span>
            )}
          </div>
          <p className="text-2xs text-slate-500 dark:text-slate-400 font-mono mt-1">
            {session.startDate &&
            session.endDate &&
            session.startDate !== session.endDate
              ? `${new Date(session.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${new Date(session.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`
              : new Date(session.date).toLocaleDateString("en-IN", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
            {" · "}
            {session.dailyStartTime || session.startTime}–
            {session.dailyEndTime || session.endTime}
            {" · "}
            <span className="inline-flex items-center gap-1">
              <MapPin size={12} className="text-slate-400 shrink-0" />
              <span>{session.location}</span>
              {(() => {
                const mapsUrl = getMapsLink({
                  googleMapsUrl: session.googleMapsUrl,
                  latitude: session.latitude,
                  longitude: session.longitude,
                  location: session.location,
                  fieldNumber: session.fieldNumber,
                });
                return mapsUrl ? (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 text-volt-600 dark:text-volt-400 hover:underline font-semibold ml-0.5"
                    title="Open venue in Google Maps"
                  >
                    <span>Maps</span>
                    <ExternalLink size={10} />
                  </a>
                ) : null;
              })()}
            </span>
            {session.coaches &&
              session.coaches.length > 0 &&
              ` · Coaches: ${session.coaches.join(", ")}`}
          </p>
        </div>

        {!isCancelled && (
          <Button
            loading={savingAttendance || savingPerformance}
            onClick={handleSaveAll}
            icon={<Save size={15} />}
            className={`text-xs font-semibold w-full sm:w-auto justify-center transition-all ${
              attendanceMetrics.unmarked > 0
                ? "bg-slate-700 hover:bg-slate-600 text-white dark:bg-slate-700 dark:hover:bg-slate-600"
                : "bg-emerald-500 hover:bg-emerald-600 text-pitch-900"
            }`}
            title={
              attendanceMetrics.unmarked > 0
                ? `Attendance is mandatory for all athletes (${attendanceMetrics.unmarked} remaining)`
                : "Save attendance and complete session"
            }
          >
            Save All Updates {attendanceMetrics.unmarked > 0 ? `(${attendanceMetrics.unmarked} unmarked)` : ""}
          </Button>
        )}
      </div>

      {isCancelled ? (
        <EmptyState
          title="Session Cancelled"
          description="Attendance and skill evaluations are locked for cancelled operational sessions."
        />
      ) : roster.length === 0 ? (
        <EmptyState
          title="No athletes assigned"
          description="Assign players to this team to log roster operational data."
        />
      ) : (
        <>
          {/* Operational Metrics & Quick Actions Bar */}
          <div className="p-3.5 rounded-xl bg-white dark:bg-pitch-800 border border-slate-200 dark:border-white/10 shadow-sm dark:shadow-none flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 sm:gap-4 font-mono flex-wrap">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                P: {attendanceMetrics.present}
              </span>
              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                L: {attendanceMetrics.late}
              </span>
              <span className="text-ember-600 dark:text-ember-400 font-semibold">
                A: {attendanceMetrics.absent}
              </span>
              <span className="text-cyan-600 dark:text-ice-400 font-semibold">
                E: {attendanceMetrics.excused}
              </span>
              {attendanceMetrics.unmarked > 0 ? (
                <span className="px-2 py-0.5 rounded-md bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 font-semibold inline-flex items-center gap-1 font-mono text-2xs">
                  <AlertTriangle size={11} /> Unmarked: {attendanceMetrics.unmarked} (Mandatory)
                </span>
              ) : (
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold font-mono text-2xs">
                  All Marked ✓
                </span>
              )}
              {averageRosterScore !== null && (
                <span className="text-volt-600 dark:text-volt-400 font-bold border-l border-slate-200 dark:border-white/10 pl-3 sm:pl-4 inline-flex items-center gap-1">
                  <Star size={12} className="fill-current" /> Avg Rating: {averageRosterScore.toFixed(1)}/10
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* View Switcher: List vs Grid */}
              <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-pitch-900 border border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={clsx(
                    "flex items-center gap-1.5 px-2.5 py-1 rounded text-2xs font-semibold transition-all",
                    viewMode === "list"
                      ? "bg-white dark:bg-pitch-800 text-slate-900 dark:text-white shadow-xs font-bold"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  )}
                  title="List Table View"
                >
                  <LayoutList size={13} />
                  <span>List</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  className={clsx(
                    "flex items-center gap-1.5 px-2.5 py-1 rounded text-2xs font-semibold transition-all",
                    viewMode === "grid"
                      ? "bg-white dark:bg-pitch-800 text-slate-900 dark:text-white shadow-xs font-bold"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  )}
                  title="Athlete Grid Cards View"
                >
                  <LayoutGrid size={13} />
                  <span>Grid</span>
                </button>
              </div>

              {skillParameters.length > 0 && (
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-2xs">
                  <span className="hidden sm:inline">Bulk Rating:</span>
                  {[5, 6, 7, 8, 9].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => handleBulkSetAllScores(val)}
                      className="px-2 py-1 rounded bg-slate-100 dark:bg-pitch-900 hover:bg-volt-400/20 hover:text-volt-600 dark:hover:text-volt-400 font-mono text-2xs font-semibold border border-slate-200 dark:border-white/10 transition-all"
                      title={`Set all active athletes to ${val}/10`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={handleMarkAllPresent}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-volt-400/10 hover:bg-volt-400/20 text-volt-600 dark:text-volt-400 font-semibold border border-volt-400/20 transition-all text-xs"
              >
                <Zap size={14} /> Quick Mark Present
              </button>
            </div>
          </div>

          {viewMode === "grid" ? (
            <>
              {/* MOBILE SCREEN: Swipable Single Player Card Deck */}
              <div className="md:hidden space-y-3">
                {roster.length > 0 && (() => {
                  const safeIndex = Math.min(activeSwipePlayerIndex, roster.length - 1);
                  const player = roster[safeIndex];
                  const currentStatus = getAttendanceStatus(player);
                  const isAbsentOrExcused = currentStatus === "absent" || currentStatus === "excused";
                  const playerScores = scoresPending[player.studentId] || {};
                  const overallScore = getPlayerOverallScore(player.studentId);
                  const isUnmarked = !currentStatus;

                  return (
                    <>
                      {/* Top Swiper Navigation & Progress */}
                      <div className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-pitch-800 border border-slate-200 dark:border-white/10 shadow-xs">
                        <button
                          type="button"
                          onClick={() => setActiveSwipePlayerIndex((i) => Math.max(0, i - 1))}
                          disabled={safeIndex === 0}
                          className="w-9 h-9 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-pitch-900 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                          aria-label="Previous player"
                        >
                          <ChevronLeft size={18} />
                        </button>

                        <div className="flex flex-col items-center gap-1">
                          <span className="text-2xs font-mono font-bold text-slate-900 dark:text-white">
                            Athlete {safeIndex + 1} of {roster.length}
                          </span>
                          <div className="w-28 bg-slate-100 dark:bg-pitch-900 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-volt-400 h-full rounded-full transition-all duration-300"
                              style={{ width: `${((safeIndex + 1) / roster.length) * 100}%` }}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setActiveSwipePlayerIndex((i) => Math.min(roster.length - 1, i + 1))}
                          disabled={safeIndex === roster.length - 1}
                          className="w-9 h-9 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-pitch-900 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                          aria-label="Next player"
                        >
                          <ChevronRight size={18} />
                        </button>
                      </div>

                      {/* Quick Player Jump Chips */}
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                        {roster.map((p, idx) => {
                          const status = getAttendanceStatus(p);
                          const isCurrent = idx === safeIndex;
                          return (
                            <button
                              key={p.studentId}
                              type="button"
                              onClick={() => setActiveSwipePlayerIndex(idx)}
                              className={clsx(
                                "px-2.5 py-1 rounded-lg text-2xs font-mono font-semibold shrink-0 transition-all border flex items-center gap-1",
                                isCurrent
                                  ? "bg-slate-900 dark:bg-white text-white dark:text-pitch-950 border-slate-900 dark:border-white shadow-xs font-bold"
                                  : "bg-white dark:bg-pitch-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10"
                              )}
                            >
                              <span>#{p.jerseyNumber ?? idx + 1}</span>
                              <span
                                className={clsx(
                                  "w-1.5 h-1.5 rounded-full shrink-0",
                                  status === "present"
                                    ? "bg-emerald-500"
                                    : status === "late"
                                    ? "bg-amber-400"
                                    : status === "absent"
                                    ? "bg-rose-500"
                                    : status === "excused"
                                    ? "bg-cyan-400"
                                    : "bg-slate-300 dark:bg-slate-600"
                                )}
                              />
                            </button>
                          );
                        })}
                      </div>

                      {/* Swipable Card Container */}
                      <div
                        onTouchStart={onTouchStart}
                        onTouchMove={onTouchMove}
                        onTouchEnd={onTouchEnd}
                        className="touch-pan-y select-none transition-all duration-200"
                      >
                        <div
                          className={clsx(
                            "card p-4 space-y-4 border transition-all duration-200 relative overflow-hidden shadow-sm",
                            isUnmarked
                              ? "border-rose-400/40 bg-rose-50/20 dark:bg-rose-950/10"
                              : currentStatus === "present"
                              ? "border-emerald-400/30 bg-white dark:bg-pitch-800/95"
                              : currentStatus === "late"
                              ? "border-amber-400/30 bg-white dark:bg-pitch-800/95"
                              : "border-slate-200 dark:border-white/10 opacity-75 bg-slate-50/50 dark:bg-pitch-900/40"
                          )}
                        >
                          {/* Header: Avatar, Name, Jersey, Pos, and Rating Badge */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar
                                name={`${player.firstName} ${player.lastName}`}
                                src={player.photo}
                                size="md"
                              />
                              <div className="min-w-0">
                                <p className="text-base font-bold text-slate-900 dark:text-white truncate">
                                  {player.firstName} {player.lastName}
                                </p>
                                <div className="flex items-center gap-2 text-2xs font-mono text-slate-500 mt-0.5">
                                  <span className="font-semibold text-volt-600 dark:text-volt-400">
                                    #{player.jerseyNumber ?? "—"}
                                  </span>
                                  <span>•</span>
                                  <span className="truncate">{player.position || "Athlete"}</span>
                                </div>
                              </div>
                            </div>

                            {/* Overall Rating Badge */}
                            <div className="text-right shrink-0">
                              {overallScore !== null ? (
                                <div
                                  className={clsx(
                                    "inline-flex flex-col items-center px-2 py-1 rounded-lg border",
                                    getOverallScoreBadgeStyle(overallScore)
                                  )}
                                >
                                  <span className="text-2xs font-mono font-bold leading-none">OVR</span>
                                  <span className="text-base font-display font-black leading-tight">
                                    {overallScore.toFixed(1)}
                                  </span>
                                </div>
                              ) : (
                                <span className="inline-block px-2 py-1 rounded text-2xs font-mono text-slate-400 bg-slate-100 dark:bg-pitch-900 border border-slate-200 dark:border-white/5">
                                  NR
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Attendance Selector Buttons */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-2xs">
                              <span className="font-mono text-slate-400 uppercase tracking-wider font-semibold">
                                Attendance {isUnmarked && <span className="text-rose-500 font-bold">* Required</span>}
                              </span>
                              {currentStatus && (
                                <span className="font-mono font-semibold capitalize text-slate-600 dark:text-slate-300">
                                  {currentStatus}
                                </span>
                              )}
                            </div>
                            <div className="grid grid-cols-4 gap-2">
                              {ATTENDANCE_OPTIONS.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() =>
                                    setAttendancePending((p) => ({
                                      ...p,
                                      [player.studentId]: opt.value,
                                    }))
                                  }
                                  className={clsx(
                                    "py-2.5 px-2 rounded-xl text-xs font-bold transition-all border flex flex-col items-center justify-center gap-0.5",
                                    currentStatus === opt.value
                                      ? `${opt.activeBg} border-transparent shadow-xs scale-102`
                                      : "bg-slate-100 dark:bg-pitch-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10 active:scale-95"
                                  )}
                                >
                                  <span className="text-sm">{opt.label}</span>
                                  <span className="text-[10px] font-normal">{opt.fullLabel}</span>
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Technical Attributes Grid */}
                          {skillParameters.length > 0 && !isAbsentOrExcused && (
                            <div className="pt-2 border-t border-slate-100 dark:border-white/5 space-y-2">
                              <div className="flex items-center justify-between text-2xs text-slate-400">
                                <span className="font-mono uppercase tracking-wider font-semibold">
                                  Technical Attributes
                                </span>
                                <div className="flex items-center gap-1">
                                  {[5, 6, 7, 8, 9].map((qVal) => (
                                    <button
                                      key={qVal}
                                      type="button"
                                      onClick={() => handleQuickSetPlayerScores(player.studentId, qVal)}
                                      className="px-1.5 py-0.5 rounded text-3xs font-mono bg-slate-100 dark:bg-pitch-900 hover:bg-volt-400 hover:text-pitch-950 text-slate-500 transition-colors"
                                      title={`Set all attributes to ${qVal}`}
                                    >
                                      {qVal}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                {skillParameters.map((param) => {
                                  const currentScore = playerScores[param] ?? 5;
                                  return (
                                    <div
                                      key={param}
                                      className="p-2 rounded-lg bg-slate-50 dark:bg-pitch-900/60 border border-slate-200/60 dark:border-white/5 space-y-1"
                                    >
                                      <div className="flex items-center justify-between">
                                        <span className="text-2xs font-semibold text-slate-700 dark:text-slate-300 truncate" title={param}>
                                          {param}
                                        </span>
                                        <span
                                          className={clsx(
                                            "px-1.5 py-0.2 rounded text-2xs font-mono font-bold border",
                                            getScoreBadgeStyle(currentScore)
                                          )}
                                        >
                                          {currentScore}/10
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                                          <button
                                            key={num}
                                            type="button"
                                            onClick={() => setScore(player.studentId, param, num)}
                                            className={clsx(
                                              "flex-1 h-6 rounded text-[10px] font-mono font-bold transition-all",
                                              currentScore === num
                                                ? "bg-volt-400 text-pitch-950 shadow-xs"
                                                : "bg-white dark:bg-pitch-800 text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200/50 dark:border-white/5"
                                            )}
                                          >
                                            {num}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Session Notes / Remarks */}
                          <div className="pt-2 border-t border-slate-100 dark:border-white/5">
                            <input
                              type="text"
                              value={
                                remarksPending[player.studentId] ??
                                player.performanceRemarks ??
                                player.attendanceRemarks ??
                                ""
                              }
                              onChange={(e) =>
                                setRemarksPending((r) => ({
                                  ...r,
                                  [player.studentId]: e.target.value,
                                }))
                              }
                              placeholder="Session notes (e.g. Sharp on wing, tactical awareness)..."
                              className="w-full text-xs py-2 px-2.5 rounded-lg bg-slate-50 dark:bg-pitch-900/60 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-volt-400"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Mobile Card Bottom Navigation */}
                      <div className="space-y-2 pt-1">
                        {safeIndex < roster.length - 1 ? (
                          <button
                            type="button"
                            onClick={() => setActiveSwipePlayerIndex((i) => i + 1)}
                            className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-pitch-950 font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-sm active:scale-98"
                          >
                            <span>Mark Next Athlete</span>
                            <ArrowRight size={14} />
                          </button>
                        ) : (
                          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center justify-center gap-2">
                            <CheckCircle2 size={16} />
                            <span>All athletes reviewed</span>
                          </div>
                        )}
                        <p className="text-center text-3xs font-mono text-slate-400 dark:text-slate-500">
                          👈 Swipe card left or right to switch athletes 👉
                        </p>
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* DESKTOP SCREEN: Multi-column Grid Cards */}
              <div className="hidden md:grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                {roster.map((player) => {
                  const currentStatus = getAttendanceStatus(player);
                  const isAbsentOrExcused =
                    currentStatus === "absent" || currentStatus === "excused";
                  const playerScores = scoresPending[player.studentId] || {};
                  const overallScore = getPlayerOverallScore(player.studentId);
                  const isUnmarked = !currentStatus;

                  return (
                    <div
                      key={player.studentId}
                      className={clsx(
                        "card p-4 space-y-3.5 border transition-all duration-200 relative overflow-hidden",
                        isUnmarked
                          ? "border-rose-400/40 bg-rose-50/20 dark:bg-rose-950/10 shadow-xs"
                          : currentStatus === "present"
                            ? "border-emerald-400/30 bg-white dark:bg-pitch-800/90"
                            : currentStatus === "late"
                              ? "border-amber-400/30 bg-white dark:bg-pitch-800/90"
                              : "border-slate-200 dark:border-white/10 opacity-70 bg-slate-50/50 dark:bg-pitch-900/40"
                      )}
                    >
                      {/* Header: Avatar, Name, Jersey, Pos, and Rating Badge */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar
                            name={`${player.firstName} ${player.lastName}`}
                            src={player.photo}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {player.firstName} {player.lastName}
                            </p>
                            <div className="flex items-center gap-2 text-2xs font-mono text-slate-500 mt-0.5">
                              <span className="font-semibold text-volt-600 dark:text-volt-400">
                                #{player.jerseyNumber ?? "—"}
                              </span>
                              <span>•</span>
                              <span className="truncate">{player.position || "Athlete"}</span>
                            </div>
                          </div>
                        </div>

                        {/* Overall Rating Badge */}
                        <div className="text-right shrink-0">
                          {overallScore !== null ? (
                            <div
                              className={clsx(
                                "inline-flex flex-col items-center px-2 py-1 rounded-lg border",
                                getOverallScoreBadgeStyle(overallScore)
                              )}
                            >
                              <span className="text-2xs font-mono font-bold leading-none">OVR</span>
                              <span className="text-base font-display font-black leading-tight">
                                {overallScore.toFixed(1)}
                              </span>
                            </div>
                          ) : (
                            <span className="inline-block px-2 py-1 rounded text-2xs font-mono text-slate-400 bg-slate-100 dark:bg-pitch-900 border border-slate-200 dark:border-white/5">
                              NR
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Attendance Selector Buttons */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-2xs">
                          <span className="font-mono text-slate-400 uppercase tracking-wider font-semibold">
                            Attendance {isUnmarked && <span className="text-rose-500 font-bold">* Required</span>}
                          </span>
                          {currentStatus && (
                            <span className="font-mono font-semibold capitalize text-slate-600 dark:text-slate-300">
                              {currentStatus}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {ATTENDANCE_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                setAttendancePending((p) => ({
                                  ...p,
                                  [player.studentId]: opt.value,
                                }))
                              }
                              className={clsx(
                                "py-1.5 px-2 rounded-lg text-xs font-bold transition-all border flex items-center justify-center gap-1",
                                currentStatus === opt.value
                                  ? `${opt.activeBg} border-transparent shadow-xs`
                                  : "bg-slate-100 dark:bg-pitch-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20"
                              )}
                            >
                              <span>{opt.label}</span>
                              <span className="hidden sm:inline text-2xs font-normal">
                                {opt.fullLabel}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Technical Attributes Grid */}
                      {skillParameters.length > 0 && !isAbsentOrExcused && (
                        <div className="pt-2 border-t border-slate-100 dark:border-white/5 space-y-2">
                          <div className="flex items-center justify-between text-2xs text-slate-400">
                            <span className="font-mono uppercase tracking-wider font-semibold">
                              Technical Attributes
                            </span>
                            <div className="flex items-center gap-1">
                              {[5, 6, 7, 8, 9].map((qVal) => (
                                <button
                                  key={qVal}
                                  type="button"
                                  onClick={() => handleQuickSetPlayerScores(player.studentId, qVal)}
                                  className="px-1.5 py-0.5 rounded text-3xs font-mono bg-slate-100 dark:bg-pitch-900 hover:bg-volt-400 hover:text-pitch-950 text-slate-500 transition-colors"
                                  title={`Set all attributes to ${qVal}`}
                                >
                                  {qVal}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            {skillParameters.map((param) => {
                              const currentScore = playerScores[param] ?? 5;
                              return (
                                <div
                                  key={param}
                                  className="p-2 rounded-lg bg-slate-50 dark:bg-pitch-900/60 border border-slate-200/60 dark:border-white/5 space-y-1"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="text-2xs font-semibold text-slate-700 dark:text-slate-300 truncate" title={param}>
                                      {param}
                                    </span>
                                    <span
                                      className={clsx(
                                        "px-1.5 py-0.2 rounded text-2xs font-mono font-bold border",
                                        getScoreBadgeStyle(currentScore)
                                      )}
                                    >
                                      {currentScore}/10
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                                      <button
                                        key={num}
                                        type="button"
                                        onClick={() => setScore(player.studentId, param, num)}
                                        className={clsx(
                                          "flex-1 h-5 rounded text-[10px] font-mono font-bold transition-all",
                                          currentScore === num
                                            ? "bg-volt-400 text-pitch-950 shadow-xs"
                                            : "bg-white dark:bg-pitch-800 text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200/50 dark:border-white/5"
                                        )}
                                      >
                                        {num}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Session Notes / Remarks */}
                      <div className="pt-2 border-t border-slate-100 dark:border-white/5">
                        <input
                          type="text"
                          value={
                            remarksPending[player.studentId] ??
                            player.performanceRemarks ??
                            player.attendanceRemarks ??
                            ""
                          }
                          onChange={(e) =>
                            setRemarksPending((r) => ({
                              ...r,
                              [player.studentId]: e.target.value,
                            }))
                          }
                          placeholder="Session notes (e.g. Sharp on wing, tactical awareness)..."
                          className="w-full text-xs py-1.5 px-2.5 rounded-lg bg-slate-50 dark:bg-pitch-900/60 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-volt-400"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* Unified Operational Grid - Spreadsheet Matrix */
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-pitch-800/50 shadow-sm dark:shadow-none overflow-hidden">
              <div className="table-responsive max-w-full">
                <table className="w-full min-w-[720px] text-left text-xs border-collapse">
                <thead className="bg-slate-50 dark:bg-pitch-900/80 border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 font-mono uppercase text-2xs tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 sticky left-0 z-20 bg-slate-50 dark:bg-pitch-900 shadow-[1px_0_0_0_rgba(0,0,0,0.05)] dark:shadow-[1px_0_0_0_rgba(255,255,255,0.05)] min-w-[170px]">
                      Athlete Details
                    </th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[125px]">
                      Attendance <span className="text-rose-500 font-bold" title="Attendance is mandatory for all athletes">*</span>
                    </th>
                    {skillParameters.map((param) => (
                      <th
                        key={param}
                        className="py-2.5 px-2 text-center whitespace-nowrap min-w-[68px]"
                        title={param}
                      >
                        <span className="truncate max-w-[85px] inline-block font-mono text-2xs">
                          {param}
                        </span>
                      </th>
                    ))}
                    <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[130px]">
                      Overall (1–10)
                    </th>
                    <th className="py-2.5 px-3 text-left whitespace-nowrap min-w-[160px]">
                      Session Notes
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                  {roster.map((player) => {
                    const currentStatus = getAttendanceStatus(player);
                    const isAbsentOrExcused =
                      currentStatus === "absent" || currentStatus === "excused";
                    const playerScores = scoresPending[player.studentId];
                    const overallScore = getPlayerOverallScore(player.studentId);

                    return (
                      <tr
                        key={player.studentId}
                        className={`hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors ${
                          isAbsentOrExcused ? "opacity-60 bg-slate-50/30 dark:bg-pitch-900/20" : ""
                        }`}
                      >
                        {/* Athlete Identification (Sticky Left) */}
                        <td className="py-2 px-3 whitespace-nowrap sticky left-0 z-10 bg-white dark:bg-pitch-800 shadow-[1px_0_0_0_rgba(0,0,0,0.05)] dark:shadow-[1px_0_0_0_rgba(255,255,255,0.05)]">
                          <div className="flex items-center gap-2.5">
                            <Avatar
                              name={`${player.firstName} ${player.lastName}`}
                              src={player.photo}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {player.firstName} {player.lastName}
                              </p>
                              <p className="text-2xs font-mono text-slate-400 dark:text-slate-500 truncate">
                                #{player.jerseyNumber || "—"} ·{" "}
                                {player.position || "Athlete"}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* High-Touch Attendance Toggles */}
                        <td className="py-2 px-3 whitespace-nowrap text-center">
                          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-pitch-900 p-0.5 border border-slate-200 dark:border-white/10 gap-0.5">
                            {ATTENDANCE_OPTIONS.map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() =>
                                  setAttendancePending((p) => ({
                                    ...p,
                                    [player.studentId]: opt.value,
                                  }))
                                }
                                className={`w-6 h-6 rounded text-2xs font-semibold transition-all ${
                                  currentStatus === opt.value
                                    ? opt.activeBg
                                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5"
                                }`}
                                title={opt.fullLabel}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </td>

                        {/* Dynamic Skill Columns (1-10 Dropdown Selectors) */}
                        {skillParameters.map((param) => {
                          const val = playerScores?.[param];
                          return (
                            <td
                              key={param}
                              className="py-2 px-2 text-center whitespace-nowrap"
                            >
                              <select
                                value={val ?? ""}
                                onChange={(e) =>
                                  setScore(
                                    player.studentId,
                                    param,
                                    Number(e.target.value),
                                  )
                                }
                                disabled={isAbsentOrExcused}
                                className={`w-12 h-7 text-xs font-mono font-bold text-center rounded-md border transition-all cursor-pointer focus:outline-none focus:ring-1 focus:ring-volt-400 ${getScoreBadgeStyle(val)}`}
                                title={`${param} rating (1-10)`}
                              >
                                <option
                                  value=""
                                  disabled
                                  className="bg-white dark:bg-pitch-900 text-slate-400"
                                >
                                  —
                                </option>
                                {SCORE_OPTIONS.map((scoreVal) => (
                                  <option
                                    key={scoreVal}
                                    value={scoreVal}
                                    className="bg-white dark:bg-pitch-900 text-slate-900 dark:text-white font-mono"
                                  >
                                    {scoreVal}
                                  </option>
                                ))}
                              </select>
                            </td>
                          );
                        })}

                        {/* Calculated Overall Performance Score (1-10) + Quick Set */}
                        <td className="py-2 px-3 whitespace-nowrap text-center">
                          <div className="inline-flex items-center justify-center gap-1.5">
                            {overallScore !== null ? (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-mono font-bold border ${getOverallScoreBadgeStyle(overallScore)}`}
                                title={`Calculated Average: ${overallScore.toFixed(1)} / 10`}
                              >
                                <Star size={11} className="fill-current" />
                                {overallScore.toFixed(1)}
                              </span>
                            ) : (
                              <span className="text-2xs font-mono text-slate-400 dark:text-slate-500 italic">
                                Unrated
                              </span>
                            )}

                            {/* Quick-Set all skills for this player */}
                            {skillParameters.length > 0 && !isAbsentOrExcused && (
                              <select
                                title="Quick-set all skills for player"
                                defaultValue=""
                                onChange={(e) => {
                                  if (e.target.value) {
                                    handleQuickSetPlayerScores(
                                      player.studentId,
                                      Number(e.target.value),
                                    );
                                    e.target.value = "";
                                  }
                                }}
                                className="w-5 h-6 text-2xs rounded bg-slate-100 dark:bg-pitch-900 border border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer px-0.5"
                              >
                                <option value="" disabled>—</option>
                                {SCORE_OPTIONS.map((val) => (
                                  <option
                                    key={val}
                                    value={val}
                                    className="bg-white dark:bg-pitch-900 text-slate-900 dark:text-white font-mono"
                                  >
                                    Set all: {val}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </td>

                        {/* Operational Remarks */}
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={
                              remarksPending[player.studentId] ??
                              player.performanceRemarks ??
                              ""
                            }
                            onChange={(e) =>
                              setRemarksPending((r) => ({
                                ...r,
                                [player.studentId]: e.target.value,
                              }))
                            }
                            placeholder="Optional notes..."
                            className="w-full min-w-[130px] h-7 px-2.5 rounded-md bg-slate-50 dark:bg-pitch-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-volt-400"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
        </>
      )}

      {/* Unsaved Changes Confirmation Modal */}
      <Modal
        isOpen={showUnsavedModal}
        onClose={handleCancelLeave}
        title="Unsaved Changes"
        size="md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0 border border-amber-500/20">
              <AlertTriangle size={20} />
            </div>
            <div className="space-y-1">
              <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
                You have unsaved changes
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                You have modified attendance records or player evaluations that have not been saved yet. Would you like to save your updates before leaving, or discard them?
              </p>
            </div>
          </div>

          {attendanceMetrics.unmarked > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertCircle size={15} className="flex-shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <span className="font-semibold">Attendance is mandatory: </span>
                There {attendanceMetrics.unmarked === 1 ? "is" : "are"} still {attendanceMetrics.unmarked} athlete{attendanceMetrics.unmarked === 1 ? "" : "s"} unmarked. All athletes must have an attendance status marked before the session can be saved and completed.
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-4 border-t border-slate-200 dark:border-white/10">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleCancelLeave}
              className="w-full sm:w-auto text-xs order-3 sm:order-1"
            >
              Keep Editing
            </Button>
            <div className="flex items-center gap-2 w-full sm:w-auto order-1 sm:order-2">
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={handleConfirmDiscardAndLeave}
                className="w-full sm:w-auto text-xs"
              >
                Discard Changes
              </Button>
              <Button
                type="button"
                size="sm"
                loading={savingAttendance || savingPerformance}
                onClick={handleConfirmSaveAndLeave}
                className="w-full sm:w-auto text-xs font-semibold bg-emerald-500 hover:bg-emerald-600 text-pitch-900"
              >
                Save & Exit
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default SessionRosterPage;
