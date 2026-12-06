import { useSelector, useDispatch } from "react-redux";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Building2, ChevronDown, Check, Bell, Repeat2, Menu, FileText, Download, Globe, Users } from "lucide-react";
import logoSrc from "../../assets/logo.png";
import { GeoRestrictionBanner } from "./GeoRestrictionBanner";
import { getNotificationTarget } from "../../utils/notificationRouter";
import {
  setNotifications,
  markOneRead,
  markAllRead,
} from "../../store/slices/notificationSlice";
import {
  setActiveFranchise,
  clearActiveFranchise,
  setActiveTeam,
  clearActiveTeam,
  toggleMobileSidebar,
} from "../../store/slices/uiSlice";
import { Avatar } from "../ui";
import { useState, useEffect, useRef, useMemo } from "react";
import clsx from "clsx";
import { RootState } from "../../store";
import { useCurrentFranchiseId, isNoFranchiseSwitchPage } from "../../hooks/useCurrentFranchiseId";
import { useClickOutside } from "../../hooks/useClickOutside";
import {
  useGetFranchiseByIdQuery,
  useGetFranchisesQuery,
} from "../../store/api/franchiseApi";
import { useListTeamsQuery, useGetTeamByIdQuery } from "../../store/api/teamsApi";
import { useGetMyFranchisesQuery } from "../../store/api/coachPortalApi";
import { useTransferWallEnabled } from "../../hooks/useTransferWallEnabled";
import { ThemeToggle } from "../common/ThemeToggle";
import {
  useGetMyNotificationsQuery,
  useMarkMyNotificationReadMutation,
  useMarkAllMyNotificationsReadMutation,
} from "../../store/api/myNotificationsApi";

const FranchiseSwitcher: React.FC = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const isSchedulePage = location.pathname.startsWith("/schedule");
  const currentFranchiseId = useCurrentFranchiseId();
  const activeTeamId = useSelector((s: RootState) => s.ui.activeTeamId);
  const [open, setOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);
  useClickOutside(switcherRef, () => setOpen(false), open);
  const { user } = useSelector((s: RootState) => s.auth);
  const isFranchiseManager = (user?.role === "manager" || user?.role === "operational_manager" || user?.role === "employee") && !!user?.franchiseId;

  // Resolve the current franchise's academy, then list sibling franchises
  // under that same academy so a manager/coach can switch between them.
  const { data: currentFranchise } = useGetFranchiseByIdQuery(
    currentFranchiseId ?? "",
    {
      skip: !currentFranchiseId,
    },
  );

  const activeAcademyId = user?.academyId || currentFranchise?.academyId;

  const { data: franchises } = useGetFranchisesQuery(
    activeAcademyId
      ? { academyId: activeAcademyId, isActive: true }
      : undefined,
    { skip: !activeAcademyId || isFranchiseManager },
  );

  // Fetch teams for the academy / franchise when on schedule page
  const { data: teams } = useListTeamsQuery(
    isSchedulePage && (activeAcademyId || currentFranchiseId)
      ? { academyId: activeAcademyId, franchiseId: isFranchiseManager ? currentFranchiseId : undefined }
      : (undefined as any),
    { skip: !isSchedulePage || (!activeAcademyId && !currentFranchiseId) },
  );

  const { data: fetchedTeam } = useGetTeamByIdQuery(activeTeamId ?? "", { skip: !activeTeamId });
  const currentTeam = teams?.find((t) => t.id === activeTeamId) ?? fetchedTeam;

  // Clear active team if navigating away from schedule page
  useEffect(() => {
    if (!isSchedulePage && activeTeamId) {
      dispatch(clearActiveTeam());
    }
  }, [isSchedulePage, activeTeamId, dispatch]);

  useEffect(() => {
    if (isFranchiseManager || !franchises || franchises.length === 0) return;
    const userWantsOverview = typeof window !== "undefined" && sessionStorage.getItem("overview_selected") === "true";
    if (!currentFranchiseId) {
      if (!userWantsOverview) {
        // Auto-select the first franchise on initial load
        dispatch(setActiveFranchise(franchises[0].id));
      }
      return;
    }
    const stillValid = franchises.some((f) => f.id === currentFranchiseId);
    if (!stillValid) {
      dispatch(setActiveFranchise(franchises[0].id));
    }
  }, [franchises, currentFranchiseId, isFranchiseManager, dispatch]);

  const matchedFranchise = franchises?.find((f) => f.id === currentFranchiseId);
  const activeBranchName = matchedFranchise?.name || currentFranchise?.name;

  if (isFranchiseManager && !isSchedulePage) {
    return (
      <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-100 border border-slate-200 text-slate-700 dark:bg-pitch-800 dark:border-white/10 dark:text-slate-300 rounded px-2 sm:px-3 py-1.5 max-w-[110px] sm:max-w-xs">
        <Building2 size={13} className="text-volt-600 dark:text-volt-400 shrink-0" />
        <span className="text-xs font-medium truncate">
          {activeBranchName ?? "Loading…"}
        </span>
      </div>
    );
  }

  let buttonIcon = <Building2 size={13} className="text-volt-600 dark:text-volt-400 shrink-0" />;
  let buttonLabel = "Academy Overview";

  if (activeTeamId) {
    buttonIcon = <Users size={13} className="text-volt-600 dark:text-volt-400 shrink-0" />;
    buttonLabel = currentTeam ? `${currentTeam.name} (${currentTeam.ageGroup})` : "Team Schedule";
  } else if (currentFranchiseId) {
    buttonIcon = <Building2 size={13} className="text-volt-600 dark:text-volt-400 shrink-0" />;
    buttonLabel = activeBranchName ?? "Loading…";
  }

  return (
    <div className="relative" ref={switcherRef}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 sm:gap-2 bg-slate-100 border border-slate-200 text-slate-700 hover:border-slate-300 dark:bg-pitch-800 dark:border-white/10 dark:text-slate-300 dark:hover:border-white/20 rounded px-2 sm:px-3 py-1.5 transition-colors max-w-[140px] sm:max-w-xs"
      >
        {buttonIcon}
        <span className="text-xs font-medium truncate">
          {buttonLabel}
        </span>
        <ChevronDown size={12} className="text-slate-500 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 top-11 w-64 max-h-[80vh] overflow-y-auto card shadow-panel z-50 animate-slide-up py-1.5">
          <p className="px-3 py-1.5 section-title">Branches</p>

          {!isFranchiseManager && (
            <button
              onClick={() => {
                sessionStorage.setItem("overview_selected", "true");
                dispatch(clearActiveTeam());
                dispatch(clearActiveFranchise());
                if (isSchedulePage) {
                  navigate("/schedule");
                }
                setOpen(false);
              }}
              className={clsx(
                "w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-100 dark:hover:bg-pitch-700/80 dark:hover:text-white dark:hover:bg-white/10 transition-colors",
                !currentFranchiseId && !activeTeamId
                  ? "text-volt-600 dark:text-volt-400 font-semibold bg-slate-50 dark:bg-white/5"
                  : "text-slate-700 dark:text-slate-300",
              )}
            >
              <span>Academy Overview (All Branches)</span>
              {!currentFranchiseId && !activeTeamId && <Check size={13} />}
            </button>
          )}

          {isFranchiseManager && currentFranchise && (
            <button
              onClick={() => {
                dispatch(clearActiveTeam());
                dispatch(setActiveFranchise(currentFranchise.id));
                if (isSchedulePage) {
                  navigate("/schedule");
                }
                setOpen(false);
              }}
              className={clsx(
                "w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-100 dark:hover:bg-pitch-700/80 dark:hover:text-white dark:hover:bg-white/10 transition-colors",
                !activeTeamId && currentFranchiseId === currentFranchise.id
                  ? "text-volt-600 dark:text-volt-400 font-semibold bg-slate-50 dark:bg-white/5"
                  : "text-slate-700 dark:text-slate-300",
              )}
            >
              <span className="truncate">{currentFranchise.name}</span>
              {!activeTeamId && currentFranchiseId === currentFranchise.id && <Check size={13} />}
            </button>
          )}

          {!isFranchiseManager &&
            franchises &&
            franchises.map((f) => (
              <button
                key={f.id}
                onClick={() => {
                  sessionStorage.removeItem("overview_selected");
                  dispatch(clearActiveTeam());
                  dispatch(setActiveFranchise(f.id));
                  if (isSchedulePage) {
                    navigate("/schedule");
                  }
                  setOpen(false);
                }}
                className={clsx(
                  "w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-100 dark:hover:bg-pitch-700/80 dark:hover:text-white dark:hover:bg-white/10 transition-colors",
                  !activeTeamId && f.id === currentFranchiseId
                    ? "text-volt-600 dark:text-volt-400 font-semibold bg-slate-50 dark:bg-white/5"
                    : "text-slate-700 dark:text-slate-300",
                )}
              >
                <span className="truncate">{f.name}</span>
                {!activeTeamId && f.id === currentFranchiseId && <Check size={13} />}
              </button>
            ))}

          {isSchedulePage && teams && teams.length > 0 && (
            <>
              <div className="border-t border-slate-200 dark:border-white/10 my-1" />
              <p className="px-3 py-1.5 section-title">Teams / Squads</p>
              {teams.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    const franchiseTarget = t.franchiseId || (t.franchise as any)?.id;
                    if (franchiseTarget) {
                      dispatch(setActiveFranchise(franchiseTarget));
                    }
                    dispatch(setActiveTeam(t.id));
                    if (isSchedulePage) {
                      navigate(`/schedule?teamId=${t.id}`);
                    }
                    setOpen(false);
                  }}
                  className={clsx(
                    "w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-100 dark:hover:bg-pitch-700/80 dark:hover:text-white dark:hover:bg-white/10 transition-colors",
                    activeTeamId === t.id
                      ? "text-volt-600 dark:text-volt-400 font-semibold bg-slate-50 dark:bg-white/5"
                      : "text-slate-700 dark:text-slate-300",
                  )}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <Users size={12} className="shrink-0 text-slate-400" />
                    <span className="truncate font-medium">{t.name}</span>
                    <span className="text-2xs text-slate-400">({t.ageGroup})</span>
                  </div>
                  {activeTeamId === t.id && <Check size={13} className="shrink-0 ml-1.5" />}
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
};

// A coach can now operate in any franchise of their academy where they
// have an assigned team or session — this list comes straight from
// /coach/franchises, so it can never show (or let them switch into) a
// franchise they don't actually have anything in. If nothing is active
// yet (fresh login, or a stale selection from a franchise they've since
// lost access to), the first result is auto-selected.
const CoachFranchiseSwitcher: React.FC = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const isSchedulePage = location.pathname.startsWith("/schedule");
  const currentFranchiseId = useCurrentFranchiseId();
  const activeTeamId = useSelector((s: RootState) => s.ui.activeTeamId);
  const { user } = useSelector((s: RootState) => s.auth);
  const [open, setOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);
  useClickOutside(switcherRef, () => setOpen(false), open);
  const { data: franchises } = useGetMyFranchisesQuery();
  const { data: teams } = useListTeamsQuery(
    isSchedulePage ? {} : (undefined as any),
    { skip: !isSchedulePage },
  );
  const { data: fetchedTeam } = useGetTeamByIdQuery(activeTeamId ?? "", { skip: !activeTeamId });

  // A coach only sees their own assigned squads/teams in their topbar switcher
  const myAssignedTeams = useMemo(() => {
    return (teams ?? []).filter((t) => {
      const cId = (t.coach as any)?._id?.toString() || (t.coach as any)?.id?.toString() || (t as any).coachId?.toString();
      return cId === user?.id;
    });
  }, [teams, user?.id]);

  useEffect(() => {
    if (!franchises || franchises.length === 0) return;
    if (user?.canAccessAllFranchises && currentFranchiseId === null) return;
    const stillValid = franchises.some((f) => f.id === currentFranchiseId);
    if (!stillValid) {
      if (user?.canAccessAllFranchises) {
        // Leave currentFranchiseId as null if coach prefers All Branches
      } else {
        dispatch(setActiveFranchise(franchises[0].id));
      }
    }
  }, [franchises, currentFranchiseId, user?.canAccessAllFranchises, dispatch]);

  // Clear active team if navigating away from schedule page
  useEffect(() => {
    if (!isSchedulePage && activeTeamId) {
      dispatch(clearActiveTeam());
    }
  }, [isSchedulePage, activeTeamId, dispatch]);

  const currentFranchise = franchises?.find((f) => f.id === currentFranchiseId);
  const currentTeam = myAssignedTeams?.find((t) => t.id === activeTeamId) ?? fetchedTeam;

  if ((!franchises || franchises.length === 0) && (!myAssignedTeams || myAssignedTeams.length === 0)) {
    return (
      <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-100 border border-slate-200 text-slate-700 dark:bg-pitch-800 dark:border-white/10 dark:text-slate-300 rounded px-2.5 sm:px-3 py-1.5">
        <Building2 size={13} className="text-volt-600 dark:text-volt-400 shrink-0" />
        <span className="text-xs text-slate-500 font-medium truncate max-w-[120px] sm:max-w-none">
          No branch assigned yet
        </span>
      </div>
    );
  }

  let buttonIcon = <Building2 size={13} className="text-volt-600 dark:text-volt-400 shrink-0" />;
  let buttonLabel = currentFranchise?.name ?? "Loading…";

  if (activeTeamId) {
    buttonIcon = <Users size={13} className="text-volt-600 dark:text-volt-400 shrink-0" />;
    buttonLabel = currentTeam ? `${currentTeam.name} (${currentTeam.ageGroup})` : "Team Schedule";
  } else if (currentFranchiseId === null && user?.canAccessAllFranchises) {
    buttonIcon = <Globe size={13} className="text-cyan-400 shrink-0" />;
    buttonLabel = "All Branches";
  }

  return (
    <div className="relative" ref={switcherRef}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 sm:gap-2 bg-slate-100 border border-slate-200 text-slate-700 hover:border-slate-300 dark:bg-pitch-800 dark:border-white/10 dark:text-slate-300 dark:hover:border-white/20 rounded px-2.5 sm:px-3 py-1.5 transition-colors max-w-[140px] sm:max-w-xs"
      >
        {buttonIcon}
        <span className="text-xs font-medium max-w-[120px] sm:max-w-40 truncate">
          {buttonLabel}
        </span>
        <ChevronDown size={12} className="text-slate-500 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 top-11 w-64 max-h-[80vh] overflow-y-auto max-w-[85vw] card shadow-panel z-50 animate-slide-up py-1.5">
          {user?.canAccessAllFranchises && (
            <button
              onClick={() => {
                dispatch(clearActiveTeam());
                dispatch(clearActiveFranchise());
                if (isSchedulePage) {
                  navigate("/schedule");
                }
                setOpen(false);
              }}
              className={clsx(
                "w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-100 dark:hover:bg-pitch-700/80 dark:hover:text-white dark:hover:bg-white/10 transition-colors",
                !activeTeamId && currentFranchiseId === null
                  ? "text-volt-600 dark:text-volt-400 font-semibold bg-slate-50 dark:bg-white/5"
                  : "text-slate-700 dark:text-slate-300",
              )}
            >
              <div className="flex items-center gap-1.5 truncate">
                <Globe size={12} className="shrink-0 text-slate-400" />
                <span className="truncate">All Branches</span>
              </div>
              {!activeTeamId && currentFranchiseId === null && <Check size={13} />}
            </button>
          )}

          {franchises && franchises.length > 0 && (
            <>
              <p className="px-3 py-1.5 section-title">Branches</p>
              {franchises.map((f) => (
                <button
                  key={f.id}
                  onClick={() => {
                    dispatch(clearActiveTeam());
                    dispatch(setActiveFranchise(f.id));
                    if (isSchedulePage) {
                      navigate("/schedule");
                    }
                    setOpen(false);
                  }}
                  className={clsx(
                    "w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-100 dark:hover:bg-pitch-700/80 dark:hover:text-white dark:hover:bg-white/10 transition-colors",
                    !activeTeamId && f.id === currentFranchiseId
                      ? "text-volt-600 dark:text-volt-400 font-semibold bg-slate-50 dark:bg-white/5"
                      : "text-slate-700 dark:text-slate-300",
                  )}
                >
                  <span className="truncate">{f.name}</span>
                  {!activeTeamId && f.id === currentFranchiseId && <Check size={13} />}
                </button>
              ))}
            </>
          )}

          {isSchedulePage && myAssignedTeams && myAssignedTeams.length > 0 && (
            <>
              <div className="border-t border-slate-200 dark:border-white/10 my-1" />
              <p className="px-3 py-1.5 section-title">My Teams / Squads</p>
              {myAssignedTeams.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    const franchiseTarget = t.franchiseId || (t.franchise as any)?.id;
                    if (franchiseTarget) {
                      dispatch(setActiveFranchise(franchiseTarget));
                    }
                    dispatch(setActiveTeam(t.id));
                    if (isSchedulePage) {
                      navigate(`/schedule?teamId=${t.id}`);
                    }
                    setOpen(false);
                  }}
                  className={clsx(
                    "w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-100 dark:hover:bg-pitch-700/80 dark:hover:text-white dark:hover:bg-white/10 transition-colors",
                    activeTeamId === t.id
                      ? "text-volt-600 dark:text-volt-400 font-semibold bg-slate-50 dark:bg-white/5"
                      : "text-slate-700 dark:text-slate-300",
                  )}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <Users size={12} className="shrink-0 text-slate-400" />
                    <span className="truncate font-medium">{t.name}</span>
                    <span className="text-2xs text-slate-400">({t.ageGroup})</span>
                  </div>
                  {activeTeamId === t.id && <Check size={13} className="shrink-0 ml-1.5" />}
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export const TopBar: React.FC = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const { user, isAuthenticated, geoRestriction: geo } = useSelector((s: RootState) => s.auth);
  const { unreadCount, items: notifications } = useSelector(
    (s: RootState) => s.notifications,
  );
  const currentFranchiseId = useCurrentFranchiseId();
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  useClickOutside(notifRef, () => setNotifOpen(false), notifOpen);
  const transferWallEnabled = useTransferWallEnabled();
  const showTransferWallLink = (user?.role === "manager" || user?.role === "operational_manager") && transferWallEnabled;

  const isAcademyOwner = (user?.role === "manager" || user?.role === "operational_manager") && !user?.franchiseId;
  const hideFranchiseSwitcher = isNoFranchiseSwitchPage(location.pathname);

  // If a page doesn't need franchise switching, automatically set the franchise
  // to Academy Overview (null activeFranchiseId) for academy owners.
  useEffect(() => {
    if (!isAcademyOwner) return;
    if (hideFranchiseSwitcher && currentFranchiseId !== null) {
      dispatch(clearActiveFranchise());
    }
  }, [location.pathname, hideFranchiseSwitcher, isAcademyOwner, currentFranchiseId, dispatch]);

  // Close notifications dropdown on navigation
  useEffect(() => {
    setNotifOpen(false);
  }, [location.pathname]);

  // Hydrate the bell from the server on load/login — previously this only
  // ever reflected whatever arrived over a live socket connection during
  // the current tab, so it always started empty on refresh.
  const { data: myNotifications } = useGetMyNotificationsQuery(
    { limit: 20 },
    { skip: !isAuthenticated },
  );
  useEffect(() => {
    if (myNotifications) dispatch(setNotifications(myNotifications.items));
  }, [myNotifications, dispatch]);

  const navigate = useNavigate();
  const [markOneReadOnServer] = useMarkMyNotificationReadMutation();
  const [markAllReadOnServer] = useMarkAllMyNotificationsReadMutation();

  const handleNotificationClick = (n: any) => {
    if (!n.isRead) {
      dispatch(markOneRead(n.id));
      markOneReadOnServer(n.id).catch(() => undefined);
    }
    setNotifOpen(false);

    const target = getNotificationTarget(n, user?.role);
    if (target?.url) {
      if (target.url.startsWith("http")) {
        window.open(target.url, "_blank");
      } else {
        navigate(target.url);
      }
    }
  };

  const handleMarkOneReadExplicit = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    dispatch(markOneRead(id));
    markOneReadOnServer(id).catch(() => undefined);
  };

  const handleMarkAllRead = () => {
    dispatch(markAllRead());
    markAllReadOnServer().catch(() => undefined);
  };

  return (
    <div className="sticky top-0 z-40">
      <GeoRestrictionBanner />
      <header className="h-16 bg-white/90 dark:bg-pitch-900/80 backdrop-blur-sm border-b border-slate-200 dark:border-white/5 flex items-center justify-between px-2.5 sm:px-6 transition-colors duration-200">
        {/* Left: Mobile hamburger menu + Mobile logo + Franchise selector / breadcrumb + Geo Badge */}
        <div className="flex items-center gap-1.5 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => dispatch(toggleMobileSidebar())}
            className="md:hidden flex items-center justify-center w-9 h-9 rounded-lg bg-slate-100 dark:bg-pitch-800 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white shrink-0 transition-colors"
            aria-label="Toggle Navigation Menu"
          >
            <Menu size={18} />
          </button>

          <Link to="/" className="md:hidden flex items-center shrink-0">
            <img src={logoSrc} alt="Noxphere" className="h-7 w-auto object-contain" />
          </Link>

          {user?.role === "coach" ? (
            !hideFranchiseSwitcher && <CoachFranchiseSwitcher />
          ) : (
            user?.role !== "super_admin" &&
            !hideFranchiseSwitcher && <FranchiseSwitcher />
          )}

          {geo?.isRestricted && (
            <div
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-2xs font-bold bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 shrink-0 select-none shadow-2xs"
              title={`Viewing in Read-Only mode from ${geo.detectedCountryName || geo.detectedCountry} (Operations restricted to ${geo.allowedCountryName || geo.requiredCountry})`}
            >
              <Globe size={11} className="text-amber-500 animate-pulse shrink-0" />
              <span className="hidden sm:inline">Read-Only</span>
              <span className="font-mono">({geo.detectedCountry})</span>
            </div>
          )}
        </div>

      {/* Right: Theme Toggle + Notifications + Profile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Transfer Wall quick link — manager only, and only while the
            academy hasn't disabled it */}
        {showTransferWallLink && (
          <Link
            to="/transfer-wall"
            className="hidden md:flex items-center gap-1.5 text-xs text-ice-600 dark:text-ice-400 border border-ice-400/30 dark:border-ice-400/20 rounded px-3 py-1.5 hover:bg-ice-400/10 transition-colors"
          >
            <Repeat2 size={13} />
            <span className="uppercase tracking-wide font-semibold">
              Transfer Wall
            </span>
          </Link>
        )}

        {/* Theme Mode Switch */}
        <ThemeToggle size="md" />

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setNotifOpen(!notifOpen)}
            className="relative w-9 h-9 flex items-center justify-center rounded bg-slate-100 dark:bg-pitch-800 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/15 transition-colors"
          >
            <Bell size={16} />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-ember-500 rounded-full text-2xs text-white font-bold flex items-center justify-center">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-auto sm:right-0 sm:top-12 sm:w-80 max-w-sm card shadow-2xl z-50 animate-slide-up max-h-[75vh] flex flex-col overflow-hidden">
                <div className="flex items-center justify-between p-3.5 sm:p-4 border-b border-slate-200 dark:border-white/5 shrink-0 bg-slate-50/50 dark:bg-pitch-900/50">
                  <span className="section-title">Alerts</span>
                  <button
                    onClick={handleMarkAllRead}
                    className="text-2xs font-semibold text-volt-600 dark:text-volt-400 hover:underline"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="overflow-y-auto min-h-0 flex-1 divide-y divide-slate-100 dark:divide-white/5 custom-scrollbar">
                  {notifications.length === 0 ? (
                    <p className="text-center text-slate-500 text-sm py-8">
                      No notifications
                    </p>
                  ) : (
                    notifications.slice(0, 15).map((n) => (
                      <div
                        key={n.id}
                        onClick={() => handleNotificationClick(n)}
                        className={clsx(
                          "w-full text-left p-3.5 sm:p-4 border-b border-slate-100 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer group flex items-start justify-between gap-2.5",
                          !n.isRead && "bg-volt-400/10",
                        )}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            {n.title}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">
                            {n.body}
                          </p>
                          {n.data?.imageUrl && (
                            <img
                              src={n.data.imageUrl}
                              alt=""
                              className="mt-1.5 max-h-24 w-full rounded object-cover border border-slate-200 dark:border-white/10"
                            />
                          )}
                          {/* Attachments */}
                          {(() => {
                            let atts: { name: string; url: string }[] = [];
                            if (Array.isArray(n.data?.attachments)) {
                              atts = [...n.data.attachments];
                            } else if (typeof n.data?.attachments === "string") {
                              try {
                                const p = JSON.parse(n.data.attachments);
                                if (Array.isArray(p)) atts = [...p];
                              } catch {}
                            }
                            if (atts.length === 0 && n.data?.documentUrl) {
                              atts.push({
                                name: (n.data.documentFilename as string) || "Attached Document",
                                url: n.data.documentUrl as string,
                              });
                            }
                            if (atts.length === 0) return null;
                            return (
                              <div
                                className="mt-1.5 flex flex-wrap gap-1.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {atts.map((at, idx) => (
                                  <a
                                    key={idx}
                                    href={at.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    download
                                    className="inline-flex items-center gap-1 text-[11px] text-volt-700 dark:text-volt-400 bg-volt-400/10 border border-volt-400/20 px-2 py-0.5 rounded font-medium hover:underline"
                                  >
                                    <Download size={11} />
                                    <span className="truncate max-w-[140px]">{at.name}</span>
                                  </a>
                                ))}
                              </div>
                            );
                          })()}
                          <p className="text-2xs text-slate-400 dark:text-slate-500 mt-1">
                            {new Date(n.createdAt).toLocaleString()}
                          </p>
                        </div>

                        {/* Separate Tick Button to mark as read without navigating */}
                        {!n.isRead && (
                          <button
                            type="button"
                            title="Mark as read"
                            aria-label="Mark as read"
                            onClick={(e) => handleMarkOneReadExplicit(n.id, e)}
                            className="shrink-0 p-1.5 rounded-md border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-pitch-800 text-slate-400 hover:text-volt-600 dark:hover:text-volt-400 hover:border-volt-400/40 hover:bg-volt-400/10 transition-all cursor-pointer shadow-2xs mt-0.5"
                          >
                            <Check size={13} strokeWidth={2.5} />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
                <div className="p-3 border-t border-slate-200 dark:border-white/5 shrink-0 bg-slate-50/30 dark:bg-pitch-900/30">
                  <Link
                    to="/notifications"
                    className="block text-center text-xs font-semibold text-volt-600 dark:text-volt-400 hover:underline"
                    onClick={() => setNotifOpen(false)}
                  >
                    View all alerts
                  </Link>
                </div>
              </div>
          )}
        </div>

        {/* Avatar / Profile */}
        <Link
          to="/profile"
          className="rounded-full ring-2 ring-transparent hover:ring-volt-400/50 transition-all cursor-pointer p-0.5"
          title="View profile"
        >
          <Avatar
            name={`${user?.firstName ?? ""} ${user?.lastName ?? ""}`}
            src={user?.avatar}
            size="sm"
          />
        </Link>
      </div>
    </header>
  </div>
  );
};
