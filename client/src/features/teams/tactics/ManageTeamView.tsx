// src/features/teams/tactics/ManageTeamView.tsx
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useBlocker } from "react-router-dom";
import { toast } from "react-hot-toast";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Sparkles,
  X,
  Palette,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Trash2,
  UserMinus,
  Users,
  Building2,
  Plus,
  GripHorizontal,
  ZoomIn,
  ZoomOut,
  Maximize2,
  LayoutGrid,
  Hand,
  MousePointer,
  Save,
  Split,
} from "lucide-react";
import {
  Player,
  FormationType,
  TeamFormat,
  TacticalGroup,
  GroupSplitSpec,
  FORMATION_PRESETS,
  FORMATIONS_BY_FORMAT,
  GROUP_PITCH_WIDTH,
  GROUP_PITCH_GAP,
  getFormatForFormation,
  getGroupLetter,
  autopickSquad,
  splitPlayersIntoGroups,
  getAptitudeMultiplier,
  SavedFormation,
} from "./types";
import { TacticalCard } from "./TacticalCard";
import { Avatar, Select, Modal, Button } from "../../../components/ui";
import { useConfirm } from "../../../hooks/useConfirm";
import { PlayerPlaceholder } from "../../../components/ui/PlayerPlaceholder";
import mannequinPng from "../../../assets/players/mannequin.png";
import {
  useSaveFormationPresetMutation,
  useDeleteFormationPresetMutation,
  useSaveTacticalGroupsMutation,
} from "../../../store/api/teamsApi";

interface ManageTeamViewProps {
  teamId: string;
  teamName: string;
  branchName?: string;
  players: Player[];
  coach?: { firstName: string; lastName: string } | null;
  primaryColor: string;
  secondaryColor: string;
  onBack: () => void;
  onEditColors: () => void;
  onGenerateReport?: () => void;
  onManageRoster?: () => void;
  initialFormationPresets?: SavedFormation[];
  initialTacticalGroups?: TacticalGroup[];
  initialTeamFormat?: TeamFormat;
}

const getFirstName = (player: Player) =>
  player.firstName || player.name.split(" ")[0] || player.name;

const getRatingColor = (r: number) =>
  r >= 85 ? "text-volt-400" : r >= 70 ? "text-field-400" : "text-ice-400";

function normalizeGroupFromDb(
  raw: any,
  index: number,
  fallbackFormat: TeamFormat,
): TacticalGroup {
  const fmt = (raw.teamFormat as TeamFormat) || fallbackFormat;
  const formation =
    (raw.formationType as FormationType) ||
    FORMATIONS_BY_FORMAT[fmt]?.defaultFormation ||
    "4-2-3-1";
  const col = index % 3;
  const row = Math.floor(index / 3);
  return {
    id: String(raw.id || `grp-${Date.now()}-${index}`),
    name: String(raw.name || `Group ${getGroupLetter(index)}`),
    teamFormat: fmt,
    formationType: formation,
    squad:
      raw.squad && typeof raw.squad === "object" ? { ...raw.squad } : {},
    subs: Array.isArray(raw.subs) ? raw.subs.map(String) : [],
    x:
      typeof raw.x === "number"
        ? raw.x
        : 40 + col * (GROUP_PITCH_WIDTH + GROUP_PITCH_GAP),
    y: typeof raw.y === "number" ? raw.y : 40 + row * 680,
  };
}

export const ManageTeamView: React.FC<ManageTeamViewProps> = ({
  teamId,
  teamName,
  branchName,
  players,
  coach,
  primaryColor,
  secondaryColor,
  onBack,
  onEditColors,
  onGenerateReport,
  onManageRoster,
  initialFormationPresets = [],
  initialTacticalGroups = [],
  initialTeamFormat = "11s",
}) => {
  const buildInitialGroups = useCallback((): TacticalGroup[] => {
    if (initialTacticalGroups && initialTacticalGroups.length > 0) {
      return initialTacticalGroups.map((g, idx) =>
        normalizeGroupFromDb(g, idx, initialTeamFormat),
      );
    }
    const defaultFormation =
      FORMATIONS_BY_FORMAT[initialTeamFormat]?.defaultFormation || "4-2-3-1";
    const starterSquad = autopickSquad(defaultFormation, players);
    const starterIds = new Set(Object.values(starterSquad).filter(Boolean));
    const initialSubs = players
      .filter((p) => !starterIds.has(p.id))
      .map((p) => p.id);

    return [
      {
        id: "group-a",
        name: "Group A",
        teamFormat: initialTeamFormat,
        formationType: defaultFormation,
        squad: starterSquad,
        subs: initialSubs,
        x: 40,
        y: 40,
      },
    ];
  }, [initialTacticalGroups, initialTeamFormat, players]);

  const [groups, setGroups] = useState<TacticalGroup[]>(buildInitialGroups);
  const [activeGroupId, setActiveGroupId] = useState<string>(
    () => groups[0]?.id || "group-a",
  );
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [savedFormations, setSavedFormations] = useState<SavedFormation[]>(
    initialFormationPresets,
  );
  const [labelInput, setLabelInput] = useState("Friendly Match");
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Split squad modal
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);
  const [splitSpecs, setSplitSpecs] = useState<GroupSplitSpec[]>([
    { name: "Group A", teamFormat: "7s", formationType: "2-3-1" },
    { name: "Group B", teamFormat: "7s", formationType: "2-3-1" },
  ]);

  // Figma-like canvas state
  const canvasRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<{
    panX: number;
    panY: number;
    zoom: number;
  }>({ panX: 24, panY: 24, zoom: 0.85 });
  const { panX, panY, zoom } = viewport;
  const [canvasTool, setCanvasTool] = useState<"select" | "pan">("select");
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isPanningCanvas, setIsPanningCanvas] = useState(false);
  const [draggingGroupId, setDraggingGroupId] = useState<string | null>(null);
  const hasInitialFitRef = useRef(false);

  const panDragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const groupDragRef = useRef<{
    groupId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    zoom: number;
  } | null>(null);

  const [savePresetToDb, { isLoading: isSavingPreset }] =
    useSaveFormationPresetMutation();
  const [deletePresetFromDb] = useDeleteFormationPresetMutation();
  const [saveGroupsToDb, { isLoading: isSavingBoard }] =
    useSaveTacticalGroupsMutation();

  const { confirm, ConfirmDialog } = useConfirm();
  const allowNavigationRef = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasUnsavedChanges &&
      !allowNavigationRef.current &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );

  useEffect(() => {
    if (blocker.state === "unblocked") {
      allowNavigationRef.current = false;
    }
  }, [blocker.state]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Sync saved presets from DB
  useEffect(() => {
    setSavedFormations(initialFormationPresets);
  }, [initialFormationPresets]);

  // Keep activeGroupId valid
  useEffect(() => {
    if (!groups.some((g) => g.id === activeGroupId) && groups.length > 0) {
      setActiveGroupId(groups[0].id);
    }
  }, [groups, activeGroupId]);

  // Keyboard shortcuts for Figma-like spacebar pan
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          target.tagName === "TEXTAREA")
      ) {
        return;
      }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        setIsSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setIsSpacePressed(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) || groups[0],
    [groups, activeGroupId],
  );

  // Track which players are assigned across ALL groups (pitch slots + subs benches)
  const playerMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players],
  );

  const assignedIds = useMemo(() => {
    const set = new Set<string>();
    for (const g of groups) {
      Object.values(g.squad).forEach((pid) => {
        if (pid && playerMap.has(pid)) set.add(pid);
      });
      g.subs.forEach((pid) => {
        if (pid && playerMap.has(pid)) set.add(pid);
      });
    }
    return set;
  }, [groups, playerMap]);

  const unassignedPlayers = useMemo(
    () => players.filter((p) => !assignedIds.has(p.id)),
    [players, assignedIds],
  );

  const cardBackground: React.CSSProperties = {
    backgroundImage: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
  };

  const computeGroupStrength = (grp: TacticalGroup) =>
    Math.round(
      Object.entries(grp.squad).reduce((sum, [slotId, playerId]) => {
        if (!playerId) return sum;
        const player = playerMap.get(playerId);
        const slot = (FORMATION_PRESETS[grp.formationType] || []).find(
          (s) => s.id === slotId,
        );
        if (!player || !slot) return sum;
        return (
          sum + player.rating * getAptitudeMultiplier(player.position, slot.role)
        );
      }, 0),
    );

  // ── Canvas Panning & Pitch Frame Moving ────────────────────────────────────
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-canvas-toolbar]")) return;

    const isMiddleClick = e.button === 1;
    const isPanIntent = canvasTool === "pan" || isSpacePressed || isMiddleClick;
    const clickedInsideBoard = !!target.closest("[data-group-board]");

    if (!isPanIntent && clickedInsideBoard) return;
    if (e.button !== 0 && !isMiddleClick) return;

    e.preventDefault();
    setIsPanningCanvas(true);
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origPanX: panX,
      origPanY: panY,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleGroupHeaderPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    group: TacticalGroup,
  ) => {
    // Allow inputs/buttons inside header to work normally unless panning canvas
    const target = e.target as HTMLElement;
    if (
      canvasTool === "pan" ||
      isSpacePressed ||
      e.button === 1 ||
      target.closest("button, select, input")
    ) {
      return;
    }
    if (e.button !== 0) return;

    e.stopPropagation();
    e.preventDefault();
    setActiveGroupId(group.id);
    setDraggingGroupId(group.id);
    groupDragRef.current = {
      groupId: group.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: group.x,
      origY: group.y,
      zoom,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleGlobalPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panDragRef.current) {
      const dx = e.clientX - panDragRef.current.startX;
      const dy = e.clientY - panDragRef.current.startY;
      const { origPanX, origPanY } = panDragRef.current;
      setViewport((prev) => ({
        ...prev,
        panX: origPanX + dx,
        panY: origPanY + dy,
      }));
      return;
    }

    if (groupDragRef.current) {
      const { groupId, startX, startY, origX, origY, zoom: dragZoom } =
        groupDragRef.current;
      const dx = (e.clientX - startX) / dragZoom;
      const dy = (e.clientY - startY) / dragZoom;
      const nextX = Math.round(origX + dx);
      const nextY = Math.round(origY + dy);
      if (nextX === origX && nextY === origY) return;
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId ? { ...g, x: nextX, y: nextY } : g,
        ),
      );
      setHasUnsavedChanges(true);
    }
  };

  const handleGlobalPointerUp = () => {
    panDragRef.current = null;
    groupDragRef.current = null;
    setIsPanningCanvas(false);
    setDraggingGroupId(null);
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const delta = -e.deltaY * 0.0018;

      setViewport((prev) => {
        const nextZoom = Math.min(
          1.6,
          Math.max(0.2, +(prev.zoom + delta).toFixed(3)),
        );
        const scaleRatio = nextZoom / prev.zoom;
        return {
          zoom: nextZoom,
          panX: cursorX - (cursorX - prev.panX) * scaleRatio,
          panY: cursorY - (cursorY - prev.panY) * scaleRatio,
        };
      });
    } else {
      // Smooth Figma-style wheel/trackpad pan
      setViewport((prev) => ({
        ...prev,
        panX: prev.panX - e.deltaX,
        panY: prev.panY - e.deltaY,
      }));
    }
  };

  const zoomAroundCenter = useCallback((targetZoom: number) => {
    const clamped = Math.min(1.6, Math.max(0.2, +targetZoom.toFixed(2)));
    const rect = canvasRef.current?.getBoundingClientRect();
    setViewport((prev) => {
      if (!rect || rect.width === 0 || rect.height === 0) {
        return { ...prev, zoom: clamped };
      }
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const scaleRatio = clamped / prev.zoom;
      return {
        zoom: clamped,
        panX: centerX - (centerX - prev.panX) * scaleRatio,
        panY: centerY - (centerY - prev.panY) * scaleRatio,
      };
    });
  }, []);

  const getGroupBoardSizes = useCallback(() => {
    const sizes = new Map<string, { width: number; height: number }>();
    canvasRef.current
      ?.querySelectorAll<HTMLElement>("[data-group-board]")
      .forEach((el) => {
        const gid = el.dataset.groupBoard;
        if (gid) {
          sizes.set(gid, {
            width: el.offsetWidth || GROUP_PITCH_WIDTH,
            height: el.offsetHeight || 600,
          });
        }
      });
    return sizes;
  }, []);

  const fitCanvasToGroups = useCallback(
    (targetGroups: TacticalGroup[] = groups) => {
      if (!canvasRef.current || targetGroups.length === 0) return;
      const rect = canvasRef.current.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const sizes = getGroupBoardSizes();
      const minX = Math.min(...targetGroups.map((g) => g.x));
      const minY = Math.min(...targetGroups.map((g) => g.y));
      const maxX = Math.max(
        ...targetGroups.map(
          (g) => g.x + (sizes.get(g.id)?.width ?? GROUP_PITCH_WIDTH),
        ),
      );
      const maxY = Math.max(
        ...targetGroups.map((g) => g.y + (sizes.get(g.id)?.height ?? 600)),
      );

      const contentW = Math.max(200, maxX - minX);
      const contentH = Math.max(200, maxY - minY);
      const padX = 28;
      const padTop = 44;
      const padBottom = 64;
      const availW = Math.max(120, rect.width - padX * 2);
      const availH = Math.max(120, rect.height - padTop - padBottom);

      const scaleX = availW / contentW;
      const scaleY = availH / contentH;
      const nextZoom = Math.min(1.05, Math.max(0.2, Math.min(scaleX, scaleY)));

      const centerX = rect.width / 2;
      const centerY = padTop + availH / 2;
      const contentCenterX = (minX + maxX) / 2;
      const contentCenterY = (minY + maxY) / 2;

      setViewport({
        zoom: nextZoom,
        panX: centerX - contentCenterX * nextZoom,
        panY: centerY - contentCenterY * nextZoom,
      });
    },
    [groups, getGroupBoardSizes],
  );

  // Frame pitches properly on initial mount once canvas has measurable dimensions
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const tryInitialFit = () => {
      if (hasInitialFitRef.current) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        hasInitialFitRef.current = true;
        fitCanvasToGroups(groups);
      }
    };

    const raf = requestAnimationFrame(tryInitialFit);
    const ro = new ResizeObserver(tryInitialFit);
    ro.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [fitCanvasToGroups, groups]);

  const handleTidyLayout = () => {
    const sizes = getGroupBoardSizes();
    const cols = 3;
    const rowTops: number[] = [40];
    const totalRows = Math.ceil(groups.length / cols);

    for (let r = 0; r < totalRows - 1; r++) {
      const rowGroups = groups.slice(r * cols, (r + 1) * cols);
      const maxRowH = Math.max(
        600,
        ...rowGroups.map((g) => sizes.get(g.id)?.height ?? 600),
      );
      rowTops.push(rowTops[r] + maxRowH + GROUP_PITCH_GAP);
    }

    const arranged = groups.map((g, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      return {
        ...g,
        x: 40 + col * (GROUP_PITCH_WIDTH + GROUP_PITCH_GAP),
        y: rowTops[row],
      };
    });

    const moved = arranged.some(
      (g, idx) => g.x !== groups[idx].x || g.y !== groups[idx].y,
    );
    setGroups(arranged);
    if (moved) setHasUnsavedChanges(true);
    requestAnimationFrame(() => fitCanvasToGroups(arranged));
    toast.success("Arranged pitches on canvas");
  };

  const focusGroupOnCanvas = useCallback(
    (group: TacticalGroup) => {
      setActiveGroupId(group.id);
      if (!canvasRef.current) return;
      const rect = canvasRef.current.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const sizes = getGroupBoardSizes();
      const dims = sizes.get(group.id) ?? {
        width: GROUP_PITCH_WIDTH,
        height: 600,
      };

      const padX = 28;
      const padTop = 44;
      const padBottom = 64;
      const availW = Math.max(120, rect.width - padX * 2);
      const availH = Math.max(120, rect.height - padTop - padBottom);

      const fitZoom = Math.min(availW / dims.width, availH / dims.height);
      const targetZoom = Math.min(1, Math.max(0.35, fitZoom));

      const centerX = rect.width / 2;
      const centerY = padTop + availH / 2;

      setViewport({
        zoom: targetZoom,
        panX: centerX - (group.x + dims.width / 2) * targetZoom,
        panY: centerY - (group.y + dims.height / 2) * targetZoom,
      });
    },
    [getGroupBoardSizes],
  );

  // ── Player Drag & Drop Handlers (Across Pitches, Slots, Group Subs, Pool) ─
  const handleDragStart = (
    e: React.DragEvent,
    payload: {
      sourceType: "pitch" | "sub" | "pool";
      playerId: string;
      sourceGroupId?: string;
      sourceSlotId?: string;
    },
  ) => {
    e.stopPropagation();
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "move";
  };

  const parseDragPayload = (e: React.DragEvent) => {
    const raw = e.dataTransfer.getData("application/json");
    if (!raw) return null;
    try {
      return JSON.parse(raw) as {
        sourceType: "pitch" | "sub" | "pool";
        playerId: string;
        sourceGroupId?: string;
        sourceSlotId?: string;
      };
    } catch {
      return null;
    }
  };

  const handleDropOnPitchSlot = (
    e: React.DragEvent,
    targetGroupId: string,
    targetSlotId: string,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const data = parseDragPayload(e);
    if (!data || !data.playerId) return;

    const { sourceType, playerId, sourceGroupId, sourceSlotId } = data;
    if (
      sourceType === "pitch" &&
      sourceGroupId === targetGroupId &&
      sourceSlotId === targetSlotId
    ) {
      return;
    }

    setGroups((prev) => {
      const next = prev.map((g) => ({
        ...g,
        squad: { ...g.squad },
        subs: [...g.subs],
      }));
      const targetGroup = next.find((g) => g.id === targetGroupId);
      if (!targetGroup) return prev;

      const displacedPlayerId = targetGroup.squad[targetSlotId];

      if (sourceType === "pitch" && sourceGroupId && sourceSlotId) {
        const sourceGroup = next.find((g) => g.id === sourceGroupId);
        if (!sourceGroup) return prev;
        if (displacedPlayerId) {
          sourceGroup.squad[sourceSlotId] = displacedPlayerId;
        } else {
          delete sourceGroup.squad[sourceSlotId];
        }
        targetGroup.squad[targetSlotId] = playerId;
      } else if (sourceType === "sub" && sourceGroupId) {
        const sourceGroup = next.find((g) => g.id === sourceGroupId);
        if (sourceGroup) {
          sourceGroup.subs = sourceGroup.subs.filter((id) => id !== playerId);
        }
        targetGroup.squad[targetSlotId] = playerId;
        if (displacedPlayerId) {
          const benchTarget = sourceGroup || targetGroup;
          if (!benchTarget.subs.includes(displacedPlayerId)) {
            benchTarget.subs.push(displacedPlayerId);
          }
        }
      } else if (sourceType === "pool") {
        // Ensure player isn't lingering in any group
        for (const g of next) {
          for (const [k, v] of Object.entries(g.squad)) {
            if (v === playerId) delete g.squad[k];
          }
          g.subs = g.subs.filter((id) => id !== playerId);
        }
        targetGroup.squad[targetSlotId] = playerId;
        if (displacedPlayerId && !targetGroup.subs.includes(displacedPlayerId)) {
          targetGroup.subs.push(displacedPlayerId);
        }
      }

      return next;
    });

    setActiveGroupId(targetGroupId);
    setHasUnsavedChanges(true);
    toast.success(
      sourceType === "pitch"
        ? "Positions swapped"
        : "Player placed on pitch",
    );
  };

  const handleDropOnGroupSubs = (e: React.DragEvent, targetGroupId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const data = parseDragPayload(e);
    if (!data || !data.playerId) return;

    const { sourceType, playerId, sourceGroupId, sourceSlotId } = data;
    if (sourceType === "sub" && sourceGroupId === targetGroupId) return;

    setGroups((prev) => {
      const next = prev.map((g) => ({
        ...g,
        squad: { ...g.squad },
        subs: [...g.subs],
      }));
      const targetGroup = next.find((g) => g.id === targetGroupId);
      if (!targetGroup) return prev;

      if (sourceType === "pitch" && sourceGroupId && sourceSlotId) {
        const sourceGroup = next.find((g) => g.id === sourceGroupId);
        if (sourceGroup) {
          delete sourceGroup.squad[sourceSlotId];
        }
      } else if (sourceType === "sub" && sourceGroupId) {
        const sourceGroup = next.find((g) => g.id === sourceGroupId);
        if (sourceGroup) {
          sourceGroup.subs = sourceGroup.subs.filter((id) => id !== playerId);
        }
      } else if (sourceType === "pool") {
        for (const g of next) {
          for (const [k, v] of Object.entries(g.squad)) {
            if (v === playerId) delete g.squad[k];
          }
          g.subs = g.subs.filter((id) => id !== playerId);
        }
      }

      if (!targetGroup.subs.includes(playerId)) {
        targetGroup.subs.push(playerId);
      }
      return next;
    });

    setActiveGroupId(targetGroupId);
    setHasUnsavedChanges(true);
    toast.success("Moved to group substitutes");
  };

  const handleDropOnPool = (e: React.DragEvent) => {
    e.preventDefault();
    const data = parseDragPayload(e);
    if (!data || !data.playerId || data.sourceType === "pool") return;

    const { sourceType, playerId, sourceGroupId, sourceSlotId } = data;
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== sourceGroupId) return g;
        const nextSquad = { ...g.squad };
        if (sourceType === "pitch" && sourceSlotId) {
          delete nextSquad[sourceSlotId];
        }
        return {
          ...g,
          squad: nextSquad,
          subs: g.subs.filter((id) => id !== playerId),
        };
      }),
    );
    setHasUnsavedChanges(true);
    toast.success("Player moved to unassigned pool");
  };

  // ── Group Operations ───────────────────────────────────────────────────────
  const handleAddGroup = () => {
    const idx = groups.length;
    const defaultFmt: TeamFormat = activeGroup?.teamFormat || initialTeamFormat || "7s";
    const defaultFormation =
      FORMATIONS_BY_FORMAT[defaultFmt]?.defaultFormation || "2-3-1";
    const maxRight =
      groups.length > 0
        ? Math.max(...groups.map((g) => g.x)) + GROUP_PITCH_WIDTH + GROUP_PITCH_GAP
        : 40;
    const firstRowY = groups[0]?.y ?? 40;

    const newGroup: TacticalGroup = {
      id: `grp-${Date.now()}`,
      name: `Group ${getGroupLetter(idx)}`,
      teamFormat: defaultFmt,
      formationType: defaultFormation,
      squad: {},
      subs: [],
      x: maxRight,
      y: firstRowY,
    };

    const next = [...groups, newGroup];
    setGroups(next);
    setActiveGroupId(newGroup.id);
    setHasUnsavedChanges(true);
    requestAnimationFrame(() => focusGroupOnCanvas(newGroup));
    toast.success(`Added ${newGroup.name} (${defaultFmt})`);
  };

  const handleDeleteGroup = async (groupId: string) => {
    if (groups.length <= 1) {
      toast.error("At least one group pitch is required");
      return;
    }
    const target = groups.find((g) => g.id === groupId);
    if (!target) return;

    const ok = await confirm({
      title: "Delete Group",
      message: `Are you sure you want to delete "${target.name}"? Any players assigned to its pitch or substitutes bench will be moved back to the unassigned pool.`,
      confirmLabel: "Delete Group",
      danger: true,
    });
    if (!ok) return;

    const next = groups.filter((g) => g.id !== groupId);
    setGroups(next);
    if (activeGroupId === groupId && next[0]) {
      setActiveGroupId(next[0].id);
      requestAnimationFrame(() => focusGroupOnCanvas(next[0]));
    }
    setHasUnsavedChanges(true);
    toast.success(`Removed ${target.name}`);
  };

  const handleGroupFormatChange = (groupId: string, fmt: TeamFormat) => {
    const defaultFormation =
      FORMATIONS_BY_FORMAT[fmt]?.defaultFormation || "4-2-3-1";
    const layoutSlots = FORMATION_PRESETS[defaultFormation] || [];

    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== groupId) return g;
        const currentlyAssigned = Object.values(g.squad).filter(Boolean);
        const updatedSquad: Record<string, string> = {};
        const overflowToSubs: string[] = [];

        currentlyAssigned.forEach((pid, index) => {
          if (layoutSlots[index]) {
            updatedSquad[layoutSlots[index].id] = pid;
          } else {
            overflowToSubs.push(pid);
          }
        });

        const nextSubs = Array.from(new Set([...g.subs, ...overflowToSubs]));
        return {
          ...g,
          teamFormat: fmt,
          formationType: defaultFormation,
          squad: updatedSquad,
          subs: nextSubs,
        };
      }),
    );
    setHasUnsavedChanges(true);
    toast.success(`Switched to ${FORMATIONS_BY_FORMAT[fmt]?.label || fmt}`);
  };

  const handleGroupFormationChange = (
    groupId: string,
    type: FormationType,
  ) => {
    const layoutSlots = FORMATION_PRESETS[type] || [];
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== groupId) return g;
        const currentlyAssigned = Object.values(g.squad).filter(Boolean);
        const updatedSquad: Record<string, string> = {};
        currentlyAssigned.forEach((pid, index) => {
          if (layoutSlots[index]) {
            updatedSquad[layoutSlots[index].id] = pid;
          }
        });
        return {
          ...g,
          formationType: type,
          squad: updatedSquad,
        };
      }),
    );
    setHasUnsavedChanges(true);
  };

  const handleGroupRename = (groupId: string, name: string) => {
    setGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, name } : g)),
    );
    setHasUnsavedChanges(true);
  };

  const handleClearGroup = (groupId: string) => {
    setGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, squad: {}, subs: [] } : g)),
    );
    setHasUnsavedChanges(true);
    toast.success("Group pitch and bench cleared");
  };

  const handleAutopickGroup = (groupId: string) => {
    const target = groups.find((g) => g.id === groupId);
    if (!target) return;

    // Pool of players available to this group = unassigned + currently in this group
    const otherAssignedIds = new Set<string>();
    groups.forEach((g) => {
      if (g.id === groupId) return;
      Object.values(g.squad).forEach((pid) => pid && otherAssignedIds.add(pid));
      g.subs.forEach((pid) => pid && otherAssignedIds.add(pid));
    });
    const eligiblePlayers = players.filter((p) => !otherAssignedIds.has(p.id));
    const newSquad = autopickSquad(target.formationType, eligiblePlayers);
    const starterSet = new Set(Object.values(newSquad).filter(Boolean));
    // Keep any non-starter eligible players that were already in this group as subs
    const groupOwnedIds = new Set([
      ...Object.values(target.squad),
      ...target.subs,
    ]);
    const newSubs = eligiblePlayers
      .filter((p) => !starterSet.has(p.id) && groupOwnedIds.has(p.id))
      .map((p) => p.id);

    setGroups((prev) =>
      prev.map((g) =>
        g.id === groupId ? { ...g, squad: newSquad, subs: newSubs } : g,
      ),
    );
    setHasUnsavedChanges(true);
    toast.success(`${target.name} optimized`, {
      icon: <Sparkles size={16} className="text-volt-400" />,
    });
  };

  // ── Split Squad Modal Handlers ─────────────────────────────────────────────
  const openSplitModal = () => {
    if (groups.length > 1) {
      setSplitSpecs(
        groups.map((g) => ({
          name: g.name,
          teamFormat: g.teamFormat,
          formationType: g.formationType,
        })),
      );
    } else {
      // Suggest sensible split based on squad size
      const count = players.length;
      if (count >= 18) {
        setSplitSpecs([
          { name: "Group A", teamFormat: "11s", formationType: "4-2-3-1" },
          { name: "Group B", teamFormat: "7s", formationType: "2-3-1" },
        ]);
      } else if (count >= 12) {
        setSplitSpecs([
          { name: "Group A", teamFormat: "7s", formationType: "2-3-1" },
          { name: "Group B", teamFormat: "7s", formationType: "2-3-1" },
        ]);
      } else {
        setSplitSpecs([
          { name: "Group A", teamFormat: "5s", formationType: "1-2-1" },
          { name: "Group B", teamFormat: "5s", formationType: "1-2-1" },
        ]);
      }
    }
    setIsSplitModalOpen(true);
  };

  const applyQuickSplitByFormat = (fmt: TeamFormat) => {
    const perGroup = FORMATIONS_BY_FORMAT[fmt]?.playerCount || 7;
    const numGroups = Math.max(2, Math.floor(players.length / perGroup) || 2);
    const capped = Math.min(numGroups, 6);
    const defaultForm = FORMATIONS_BY_FORMAT[fmt]?.defaultFormation || "2-3-1";
    setSplitSpecs(
      Array.from({ length: capped }, (_, idx) => ({
        name: `Group ${getGroupLetter(idx)}`,
        teamFormat: fmt,
        formationType: defaultForm,
      })),
    );
  };

  const handleConfirmSplit = () => {
    if (splitSpecs.length === 0) return;
    const newGroups = splitPlayersIntoGroups(players, splitSpecs);
    setGroups(newGroups);
    if (newGroups[0]) setActiveGroupId(newGroups[0].id);
    setHasUnsavedChanges(true);
    setIsSplitModalOpen(false);
    requestAnimationFrame(() => fitCanvasToGroups(newGroups));
    toast.success(
      `Squad split across ${newGroups.length} group${newGroups.length > 1 ? "s" : ""}`,
    );
  };

  // ── Persistence: Save Tactical Board & Presets ─────────────────────────────
  const handleSaveBoard = async () => {
    try {
      await saveGroupsToDb({ teamId, groups }).unwrap();
      setHasUnsavedChanges(false);
      toast.success("Tactical board & groups saved");
    } catch {
      toast.error("Couldn't save tactical board — try again");
    }
  };

  const handleDiscardAndExit = () => {
    allowNavigationRef.current = true;
    setHasUnsavedChanges(false);
    blocker.proceed?.();
  };

  const handleSaveAndExit = async () => {
    try {
      await saveGroupsToDb({ teamId, groups }).unwrap();
      allowNavigationRef.current = true;
      setHasUnsavedChanges(false);
      toast.success("Tactical board & groups saved");
      blocker.proceed?.();
    } catch {
      toast.error("Couldn't save tactical board — try again");
    }
  };

  const saveFormationPreset = async () => {
    if (!activeGroup) return;
    const preset: SavedFormation = {
      id: Date.now().toString(),
      label: labelInput,
      formationType: activeGroup.formationType,
      teamFormat: activeGroup.teamFormat,
      squad: { ...activeGroup.squad },
      groups: groups.map((g) => ({
        ...g,
        squad: { ...g.squad },
        subs: [...g.subs],
      })),
    };
    try {
      await savePresetToDb({ teamId, preset: preset as any }).unwrap();
      setSavedFormations((prev) => [...prev, preset]);
      toast.success(
        `Saved: ${labelInput} (${groups.length} ${groups.length === 1 ? "group" : "groups"})`,
      );
    } catch {
      toast.error("Couldn't save formation — try again");
    }
  };

  const deleteFormationPreset = async (presetId: string) => {
    try {
      await deletePresetFromDb({ teamId, presetId }).unwrap();
      setSavedFormations((prev) => prev.filter((sf) => sf.id !== presetId));
      toast.success("Formation deleted");
    } catch {
      toast.error("Couldn't delete formation — try again");
    }
  };

  const applyPreset = (preset: SavedFormation) => {
    if (preset.groups && preset.groups.length > 0) {
      const loaded = preset.groups.map((g, idx) =>
        normalizeGroupFromDb(g, idx, initialTeamFormat),
      );
      setGroups(loaded);
      if (loaded[0]) setActiveGroupId(loaded[0].id);
      setHasUnsavedChanges(true);
      requestAnimationFrame(() => fitCanvasToGroups(loaded));
      toast.success(`Loaded: ${preset.label} (${loaded.length} groups)`);
    } else if (activeGroup) {
      const fmt =
        preset.teamFormat || getFormatForFormation(preset.formationType);
      setGroups((prev) =>
        prev.map((g) =>
          g.id === activeGroup.id
            ? {
                ...g,
                teamFormat: fmt,
                formationType: preset.formationType,
                squad: { ...preset.squad },
              }
            : g,
        ),
      );
      setHasUnsavedChanges(true);
      toast.success(
        `Loaded into ${activeGroup.name}: ${preset.label} (${fmt} ${preset.formationType})`,
      );
    }
  };

  const removePlayerFromAnyGroup = (playerId: string) => {
    setGroups((prev) =>
      prev.map((g) => {
        const nextSquad = { ...g.squad };
        for (const [k, v] of Object.entries(nextSquad)) {
          if (v === playerId) delete nextSquad[k];
        }
        return {
          ...g,
          squad: nextSquad,
          subs: g.subs.filter((id) => id !== playerId),
        };
      }),
    );
    setHasUnsavedChanges(true);
    toast.success("Player moved to unassigned pool");
  };

  const movePitchPlayerToGroupSubs = (
    groupId: string,
    slotId: string,
    playerId: string,
  ) => {
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== groupId) return g;
        const nextSquad = { ...g.squad };
        delete nextSquad[slotId];
        const nextSubs = g.subs.includes(playerId)
          ? g.subs
          : [...g.subs, playerId];
        return { ...g, squad: nextSquad, subs: nextSubs };
      }),
    );
    setHasUnsavedChanges(true);
    toast.success("Moved player to group substitutes");
  };

  // Locate selected player's current assignment for Player Inspector
  const selectedPlayerLocation = useMemo(() => {
    if (!selectedPlayer) return null;
    for (const g of groups) {
      const slotEntry = Object.entries(g.squad).find(
        ([, pid]) => pid === selectedPlayer.id,
      );
      if (slotEntry) {
        return {
          type: "pitch" as const,
          group: g,
          slotId: slotEntry[0],
        };
      }
      if (g.subs.includes(selectedPlayer.id)) {
        return {
          type: "sub" as const,
          group: g,
        };
      }
    }
    return { type: "pool" as const };
  }, [selectedPlayer, groups]);

  return (
    <div className="h-full text-slate-800 dark:text-slate-100 font-sans relative flex flex-col gap-3">
      {/* ── Top bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 pb-3 z-10">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            onClick={onBack}
            className="bg-white dark:bg-pitch-900 border border-slate-200 dark:border-white/10 text-xs font-display font-bold text-slate-700 dark:text-slate-200 hover:text-pitch-950 dark:hover:text-volt-400 hover:bg-slate-100 dark:hover:bg-pitch-800 uppercase tracking-wider px-3 py-1.5 rounded-xl transition-all shadow-xs flex items-center gap-1.5 shrink-0"
          >
            <ArrowLeft size={13} /> Back
          </button>
          <h2
            className="text-base sm:text-lg font-display font-black uppercase text-slate-900 dark:text-white tracking-wide truncate min-w-0 flex items-center gap-2 flex-wrap"
            title={`${teamName} Management Console`}
          >
            <span className="truncate">{teamName}</span>
            {branchName && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0 inline-flex items-center gap-1">
                <Building2 size={10} />
                {branchName}
              </span>
            )}
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-volt-400/15 text-volt-700 dark:text-volt-400 border border-volt-400/25 shrink-0">
              {groups.length} {groups.length === 1 ? "Group" : "Groups"} ·{" "}
              {players.length} Players
            </span>
          </h2>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={openSplitModal}
            className="bg-white dark:bg-pitch-900 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-pitch-950 dark:hover:text-volt-400 hover:bg-slate-100 dark:hover:bg-pitch-800 uppercase px-2.5 sm:px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-xs transition-colors"
            title="Split squad into Group A, Group B, etc."
          >
            <Split size={13} className="text-volt-600 dark:text-volt-400" />
            <span className="hidden sm:inline">Split Squad</span>
          </button>

          <button
            type="button"
            onClick={handleAddGroup}
            className="bg-white dark:bg-pitch-900 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-pitch-950 dark:hover:text-volt-400 hover:bg-slate-100 dark:hover:bg-pitch-800 uppercase px-2.5 sm:px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-xs transition-colors"
            title="Add another group pitch to canvas"
          >
            <Plus size={13} className="text-volt-600 dark:text-volt-400" />
            <span>Add Group</span>
          </button>

          <button
            type="button"
            onClick={handleSaveBoard}
            disabled={isSavingBoard}
            className={`font-display font-bold text-xs uppercase px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-xs transition-all ${
              hasUnsavedChanges
                ? "bg-volt-400 hover:bg-volt-500 text-pitch-950 ring-2 ring-volt-400/30"
                : "bg-white dark:bg-pitch-900 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-pitch-800"
            }`}
            title="Save all groups, formations, and canvas positions"
          >
            <Save size={13} />
            <span>{isSavingBoard ? "Saving..." : "Save Board"}</span>
          </button>

          {onManageRoster && (
            <button
              onClick={onManageRoster}
              className="bg-white dark:bg-pitch-900 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-pitch-950 dark:hover:text-volt-400 hover:bg-slate-100 dark:hover:bg-pitch-800 uppercase px-2.5 sm:px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-xs transition-colors"
              title="Manage Squad Roster & Recruit Players Across Branches"
            >
              <Users size={13} className="text-volt-600 dark:text-volt-400" />
              <span className="hidden md:inline">Squad Roster</span>
            </button>
          )}

          {/* Sidebar toggle — mobile only */}
          <button
            onClick={() => setIsSidebarOpen((v) => !v)}
            className="lg:hidden bg-white dark:bg-pitch-900 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase px-2.5 py-1.5 rounded-xl flex items-center gap-1 shadow-xs transition-colors"
          >
            {isSidebarOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            Controls
          </button>

          {/* Unassigned Pool drawer trigger */}
          <button
            onClick={() => setIsDrawerOpen(true)}
            className="bg-pitch-900 hover:bg-pitch-800 dark:bg-volt-400 dark:hover:bg-volt-500 text-white dark:text-pitch-950 font-display font-bold text-xs uppercase px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-all"
            title="View unassigned squad players"
          >
            <ArrowLeftRight size={13} /> Pool ({unassignedPlayers.length})
          </button>

          {onGenerateReport && (
            <button
              onClick={onGenerateReport}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-xs uppercase px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-sm shadow-emerald-900/20 transition-all"
              title="Generate Team Report and Export PDF"
            >
              <FileSpreadsheet size={13} />
              <span className="hidden sm:inline">Report</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Main layout ── */}
      <div className="flex flex-col lg:grid lg:grid-cols-12 gap-3 flex-1 min-h-0 overflow-auto lg:overflow-hidden">
        {/* ── Left sidebar (Controls for active group) ── */}
        <div
          className={`lg:col-span-3 flex-col gap-3 overflow-y-auto pr-0.5 ${isSidebarOpen ? "flex" : "hidden lg:flex"}`}
        >
          {/* Groups Navigator */}
          <div className="bg-white dark:bg-pitch-900 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                Team Groups ({groups.length})
              </span>
              <button
                type="button"
                onClick={handleAddGroup}
                className="text-[10px] font-mono font-bold text-volt-600 dark:text-volt-400 hover:underline flex items-center gap-0.5"
              >
                <Plus size={11} /> Add
              </button>
            </div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
              {groups.map((g) => {
                const isSelected = g.id === activeGroup?.id;
                const starterCount = Object.values(g.squad).filter((pid) =>
                  pid && playerMap.has(pid),
                ).length;
                const subCount = g.subs.filter((pid) =>
                  playerMap.has(pid),
                ).length;
                return (
                  <div
                    key={g.id}
                    onClick={() => focusGroupOnCanvas(g)}
                    className={`flex items-center justify-between px-2.5 py-2 rounded-xl border text-xs cursor-pointer transition-all ${
                      isSelected
                        ? "bg-volt-400/10 border-volt-400/50 text-slate-900 dark:text-white font-bold shadow-xs"
                        : "bg-slate-50 dark:bg-pitch-950 border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-volt-400/30"
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-black ${
                          isSelected
                            ? "bg-volt-400 text-pitch-950"
                            : "bg-slate-200 dark:bg-pitch-800 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {g.teamFormat}
                      </span>
                      <span className="truncate">{g.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-mono text-slate-400">
                        {starterCount}+{subCount}
                      </span>
                      {groups.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteGroup(g.id);
                          }}
                          className="text-slate-400 hover:text-rose-500 p-0.5 rounded transition-colors"
                          title={`Delete ${g.name}`}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {activeGroup && (
            <div className="bg-white dark:bg-pitch-900 border border-slate-200 dark:border-white/10 rounded-2xl p-4 flex flex-col gap-3.5 shadow-sm">
              {/* Group Name */}
              <div>
                <label className="text-[10px] font-mono font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-1">
                  Editing Group Name
                </label>
                <input
                  type="text"
                  value={activeGroup.name}
                  onChange={(e) =>
                    handleGroupRename(activeGroup.id, e.target.value)
                  }
                  className="input !py-1.5 !text-xs font-bold"
                  placeholder="Group A"
                />
              </div>

              {/* Team Format Switcher for Active Group */}
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-[10px] font-mono font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                    Pitch Format
                  </label>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-volt-400/10 text-volt-600 dark:text-volt-400 border border-volt-400/20">
                    {FORMATIONS_BY_FORMAT[activeGroup.teamFormat]?.playerCount}{" "}
                    Players
                  </span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1">
                  {(
                    ["5s", "6s", "7s", "8s", "9s", "10s", "11s"] as TeamFormat[]
                  ).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() =>
                        handleGroupFormatChange(activeGroup.id, fmt)
                      }
                      className={`py-1 px-1 rounded-lg text-2xs font-bold font-mono transition-all text-center ${
                        activeGroup.teamFormat === fmt
                          ? "bg-volt-400 text-pitch-950 font-display font-black shadow-xs ring-1 ring-volt-400/40"
                          : "bg-slate-100 dark:bg-pitch-950 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-pitch-800 hover:text-slate-900 dark:hover:text-white border border-slate-200/60 dark:border-white/5"
                      }`}
                      title={FORMATIONS_BY_FORMAT[fmt].label}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Formation selector for Active Group */}
              <div>
                <div className="flex justify-between items-end mb-1.5">
                  <label className="text-[10px] font-mono font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                    Formation ({activeGroup.teamFormat})
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleClearGroup(activeGroup.id)}
                      className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 transition-colors bg-slate-100 dark:bg-pitch-950 px-2 py-0.5 rounded-md border border-slate-200 dark:border-white/10"
                      title="Clear this group's pitch & bench"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAutopickGroup(activeGroup.id)}
                      className="text-[10px] font-mono font-bold text-volt-600 dark:text-volt-400 hover:text-volt-500 transition-colors bg-volt-400/10 hover:bg-volt-400/20 px-2.5 py-0.5 rounded-md border border-volt-400/25"
                      title="Auto-fill slots with available players"
                    >
                      Autopick
                    </button>
                  </div>
                </div>
                <Select
                  value={activeGroup.formationType}
                  onChange={(e) =>
                    handleGroupFormationChange(
                      activeGroup.id,
                      e.target.value as FormationType,
                    )
                  }
                  className="font-mono text-xs"
                >
                  {FORMATIONS_BY_FORMAT[activeGroup.teamFormat]?.formations.map(
                    (f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ),
                  )}
                </Select>
              </div>

              {/* Save formation preset */}
              <div className="border-t border-slate-200/80 dark:border-white/10 pt-3">
                <label className="block text-[10px] font-mono font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-2">
                  Save tactical preset
                </label>
                <div className="flex gap-1.5 mb-2.5">
                  <Select
                    value={labelInput}
                    onChange={(e) => setLabelInput(e.target.value)}
                    className="text-xs"
                    wrapperClassName="flex-1"
                  >
                    <option value="Friendly Match">Friendly Match</option>
                    <option value="Tournament Run">Tournament Run</option>
                    <option value="Local Derby">Local Derby</option>
                    <option value="Championship Final">Championship Final</option>
                    <option value="Training Match">Training Match</option>
                  </Select>
                  <button
                    onClick={saveFormationPreset}
                    disabled={isSavingPreset}
                    className="bg-volt-400 hover:bg-volt-500 disabled:opacity-50 text-pitch-950 font-display font-black px-3 py-1.5 rounded-lg text-2xs uppercase tracking-wider transition-all shadow-xs"
                  >
                    {isSavingPreset ? "..." : "Save"}
                  </button>
                </div>

                <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                  {savedFormations.length === 0 && (
                    <p className="text-2xs text-slate-400 dark:text-slate-500 font-mono">
                      No saved presets yet.
                    </p>
                  )}
                  {savedFormations.map((sf) => (
                    <div
                      key={sf.id}
                      className="flex justify-between items-center bg-slate-50 dark:bg-pitch-950 p-2 rounded-xl border border-slate-200 dark:border-white/10 text-2xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 dark:text-white leading-tight truncate">
                            {sf.label}
                          </span>
                          {sf.groups && sf.groups.length > 0 ? (
                            <span className="px-1.5 py-0.5 bg-volt-400/15 text-volt-600 dark:text-volt-400 rounded font-mono font-bold text-[9px]">
                              {sf.groups.length}G
                            </span>
                          ) : sf.teamFormat ? (
                            <span className="px-1.5 py-0.5 bg-slate-200/80 dark:bg-pitch-800 text-slate-700 dark:text-slate-300 rounded font-mono font-bold text-[9px]">
                              {sf.teamFormat}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                          {sf.groups && sf.groups.length > 0
                            ? sf.groups.map((g) => `${g.name}(${g.teamFormat})`).join(", ")
                            : sf.formationType}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => applyPreset(sf)}
                          className="text-[10px] font-mono font-bold text-volt-700 dark:text-volt-400 bg-volt-400/10 hover:bg-volt-400/20 px-2 py-1 rounded-md border border-volt-400/25 transition-colors"
                        >
                          Load
                        </button>
                        <button
                          onClick={() => deleteFormationPreset(sf.id)}
                          className="text-[10px] text-slate-400 hover:text-rose-500 p-1 rounded-md transition-colors"
                          title="Delete preset"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Coach card */}
              <div className="bg-slate-50 dark:bg-pitch-950 p-3 rounded-xl border border-slate-200 dark:border-white/10 flex items-center gap-3">
                <Avatar
                  name={coach ? `${coach.firstName} ${coach.lastName}` : "?"}
                  size="sm"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {coach
                      ? `${coach.firstName} ${coach.lastName}`
                      : "No coach assigned"}
                  </p>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                    Head Coach
                  </p>
                </div>
                <button
                  onClick={onEditColors}
                  className="w-8 h-8 bg-white dark:bg-pitch-900 hover:bg-slate-100 dark:hover:bg-pitch-800 border border-slate-200 dark:border-white/15 rounded-xl flex items-center justify-center transition-all shadow-xs shrink-0"
                  title="Edit team colors"
                >
                  <Palette size={14} className="text-slate-600 dark:text-slate-300" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ── Center: Figma-like Infinite Interactive Canvas ── */}
        <div className="lg:col-span-6 relative min-h-[540px] lg:min-h-0 flex flex-col">
          <div
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleGlobalPointerMove}
            onPointerUp={handleGlobalPointerUp}
            onPointerCancel={handleGlobalPointerUp}
            onWheel={handleCanvasWheel}
            className={`relative flex-1 overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-pitch-950 select-none shadow-inner ${
              isPanningCanvas
                ? "cursor-grabbing"
                : canvasTool === "pan" || isSpacePressed
                  ? "cursor-grab"
                  : "cursor-default"
            }`}
            style={{
              backgroundImage: `radial-gradient(rgba(148, 163, 184, 0.32) ${Math.max(1, zoom * 1.1)}px, transparent 0)`,
              backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
              backgroundPosition: `${panX}px ${panY}px`,
            }}
          >
            {/* Top-left subtle canvas hint */}
            <div className="absolute top-3 left-3 z-20 pointer-events-none flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-white/90 dark:bg-pitch-900/90 backdrop-blur-md border border-slate-200 dark:border-white/10 text-[10px] font-mono text-slate-500 dark:text-slate-400 shadow-xs">
                Drag background to pan · Ctrl+Scroll to zoom · Drag group header to move pitch
              </span>
            </div>

            {/* Transformed Canvas World */}
            <div
              className="absolute top-0 left-0"
              style={{
                transform: `translate(${panX}px, ${panY}px) scale(${zoom})`,
                transformOrigin: "0 0",
              }}
            >
              {groups.map((group) => {
                const isSelected = group.id === activeGroup?.id;
                const isDraggingThis = draggingGroupId === group.id;
                const strength = computeGroupStrength(group);
                const groupSubs = group.subs
                  .map((pid) => playerMap.get(pid))
                  .filter((p): p is Player => Boolean(p));
                const slots = FORMATION_PRESETS[group.formationType] || [];
                const filledSlots = slots.filter(
                  (s) => group.squad[s.id] && playerMap.has(group.squad[s.id]),
                ).length;

                return (
                  <div
                    key={group.id}
                    data-group-board={group.id}
                    onMouseDown={() => setActiveGroupId(group.id)}
                    style={{
                      left: `${group.x}px`,
                      top: `${group.y}px`,
                      width: `${GROUP_PITCH_WIDTH}px`,
                    }}
                    className={`absolute rounded-2xl bg-white/95 dark:bg-pitch-900/95 backdrop-blur-md border-2 transition-shadow ${
                      isSelected
                        ? "border-volt-400 shadow-2xl shadow-volt-400/15 z-10"
                        : "border-slate-200 dark:border-white/15 shadow-xl z-0 hover:border-slate-300 dark:hover:border-white/25"
                    } ${isDraggingThis ? "ring-4 ring-volt-400/20" : ""}`}
                  >
                    {/* Figma-style Draggable Frame Header */}
                    <div
                      onPointerDown={(e) => handleGroupHeaderPointerDown(e, group)}
                      className={`px-3 py-2 rounded-t-xl border-b flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing ${
                        isSelected
                          ? "bg-volt-400/10 border-volt-400/30"
                          : "bg-slate-50 dark:bg-pitch-800/70 border-slate-200 dark:border-white/10"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <GripHorizontal
                          size={14}
                          className="text-slate-400 shrink-0"
                        />
                        <span className="font-display font-black text-xs uppercase tracking-wide text-slate-900 dark:text-white truncate">
                          {group.name}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-volt-400 text-pitch-950 font-mono font-black text-[10px] shrink-0">
                          {group.teamFormat}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                          {group.formationType}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className="text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-pitch-950 px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/10"
                          title="Starters / Required"
                        >
                          {filledSlots}/{slots.length}
                        </span>
                        <span
                          className="text-[10px] font-mono font-bold text-volt-600 dark:text-volt-400 bg-volt-400/10 px-1.5 py-0.5 rounded border border-volt-400/25"
                          title="Collective Strength"
                        >
                          ⚡{strength}
                        </span>
                        {groups.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteGroup(group.id);
                            }}
                            className="p-1 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title={`Delete ${group.name}`}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Pitch Surface */}
                    <div className="p-2.5">
                      <div className="relative w-full aspect-[4/5] bg-emerald-950 border-[3px] border-emerald-700/60 dark:border-white/20 rounded-xl shadow-inner overflow-hidden bg-gradient-to-b from-emerald-800 via-emerald-900 to-emerald-950">
                        <div className="absolute inset-x-0 top-0 h-1/2 border-b border-white/15 pointer-events-none" />
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 border border-white/15 rounded-full pointer-events-none" />
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-44 h-16 border-b border-x border-white/15 pointer-events-none" />
                        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-44 h-16 border-t border-x border-white/15 pointer-events-none" />
                        <div className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-24 h-2.5 bg-pitch-950/80 border-t border-x border-white/30 z-10 pointer-events-none" />

                        {slots.map((slot) => {
                          const assignedPlayerId = group.squad[slot.id];
                          const playerObj = assignedPlayerId
                            ? playerMap.get(assignedPlayerId)
                            : undefined;
                          return (
                            <TacticalCard
                              key={slot.id}
                              slotId={slot.id}
                              positionLabel={slot.role}
                              top={slot.top}
                              left={slot.left}
                              player={playerObj}
                              cardBackground={cardBackground}
                              onDragStart={(e) => {
                                if (!playerObj) return;
                                handleDragStart(e, {
                                  sourceType: "pitch",
                                  playerId: playerObj.id,
                                  sourceGroupId: group.id,
                                  sourceSlotId: slot.id,
                                });
                              }}
                              onDrop={(e, targetSlotId) =>
                                handleDropOnPitchSlot(e, group.id, targetSlotId)
                              }
                              onViewDetails={(p) => {
                                setActiveGroupId(group.id);
                                setSelectedPlayer(p);
                              }}
                            />
                          );
                        })}
                      </div>
                    </div>

                    {/* Group Substitutes Strip */}
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => handleDropOnGroupSubs(e, group.id)}
                      className="mx-2.5 mb-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-pitch-950/90 border border-dashed border-slate-300 dark:border-white/15 hover:border-volt-400/60 transition-colors"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                          {group.name} Substitutes ({groupSubs.length})
                        </span>
                        <span className="text-[9px] font-mono text-slate-400">
                          Drop player here
                        </span>
                      </div>

                      {groupSubs.length === 0 ? (
                        <div className="py-2 text-center text-[10px] font-mono text-slate-400 dark:text-slate-500">
                          No substitutes assigned to {group.name} yet
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {groupSubs.map((sub) => (
                            <div
                              key={sub.id}
                              draggable
                              onDragStart={(e) =>
                                handleDragStart(e, {
                                  sourceType: "sub",
                                  playerId: sub.id,
                                  sourceGroupId: group.id,
                                })
                              }
                              onClick={() => {
                                setActiveGroupId(group.id);
                                setSelectedPlayer(sub);
                              }}
                              className="group/sub relative flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-lg bg-white dark:bg-pitch-800 border border-slate-200 dark:border-white/10 hover:border-volt-400 cursor-grab active:cursor-grabbing shadow-2xs transition-all"
                              title={`${sub.name} (${sub.position}) — drag onto a pitch slot`}
                            >
                              <div
                                className="w-6 h-6 rounded-md overflow-hidden shrink-0 border border-white/15"
                                style={cardBackground}
                              >
                                {sub.photo ? (
                                  <img
                                    src={sub.photo}
                                    alt={getFirstName(sub)}
                                    className="w-full h-full object-cover object-top"
                                  />
                                ) : (
                                  <span className="w-full h-full flex items-center justify-center text-[9px] font-mono font-bold text-white">
                                    #{sub.squadNumber}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-[10px] font-bold text-slate-900 dark:text-white leading-none truncate max-w-[66px]">
                                  {getFirstName(sub)}
                                </p>
                                <p className="text-[8px] font-mono text-slate-400 leading-tight">
                                  {sub.position} ·{" "}
                                  <span className={getRatingColor(sub.rating)}>
                                    {sub.rating}
                                  </span>
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removePlayerFromAnyGroup(sub.id);
                                }}
                                className="opacity-0 group-hover/sub:opacity-100 text-slate-400 hover:text-rose-500 transition-opacity ml-0.5"
                                title="Move to unassigned pool"
                              >
                                <X size={10} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Floating Figma-style Bottom Canvas Toolbar */}
            <div
              data-canvas-toolbar="true"
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-1.5 rounded-2xl bg-white/95 dark:bg-pitch-900/95 backdrop-blur-md border border-slate-200 dark:border-white/15 shadow-xl"
            >
              <button
                type="button"
                onClick={() => setCanvasTool("select")}
                className={`p-1.5 rounded-lg text-xs transition-colors ${
                  canvasTool === "select" && !isSpacePressed
                    ? "bg-volt-400 text-pitch-950 font-bold"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
                title="Select & Move Pitches"
              >
                <MousePointer size={14} />
              </button>
              <button
                type="button"
                onClick={() => setCanvasTool("pan")}
                className={`p-1.5 rounded-lg text-xs transition-colors ${
                  canvasTool === "pan" || isSpacePressed
                    ? "bg-volt-400 text-pitch-950 font-bold"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
                title="Hand / Pan Canvas (or hold Space)"
              >
                <Hand size={14} />
              </button>

              <div className="w-px h-4 bg-slate-200 dark:bg-white/10 mx-1" />

              <button
                type="button"
                onClick={() => zoomAroundCenter(zoom - 0.1)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
                title="Zoom Out"
              >
                <ZoomOut size={14} />
              </button>
              <button
                type="button"
                onClick={() => zoomAroundCenter(1)}
                className="px-2 py-1 rounded-lg text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-pitch-800 transition-colors min-w-[46px] text-center"
                title="Reset zoom to 100%"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => zoomAroundCenter(zoom + 0.1)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
                title="Zoom In"
              >
                <ZoomIn size={14} />
              </button>

              <div className="w-px h-4 bg-slate-200 dark:bg-white/10 mx-1" />

              <button
                type="button"
                onClick={() => fitCanvasToGroups()}
                className="px-2 py-1 rounded-lg text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-pitch-800 transition-colors flex items-center gap-1"
                title="Fit all pitches in view"
              >
                <Maximize2 size={12} />
                <span className="hidden sm:inline">Fit</span>
              </button>
              <button
                type="button"
                onClick={handleTidyLayout}
                className="px-2 py-1 rounded-lg text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-pitch-800 transition-colors flex items-center gap-1"
                title="Align all pitches neatly in a grid"
              >
                <LayoutGrid size={12} />
                <span className="hidden sm:inline">Tidy</span>
              </button>
            </div>
          </div>
        </div>

        {/* ── Right: Strength + Inspector ── */}
        <div className="lg:col-span-3 flex flex-row lg:flex-col gap-3 overflow-y-auto">
          {/* Active Group Strength */}
          <div className="flex-1 lg:flex-none bg-white dark:bg-pitch-900 border border-slate-200 dark:border-white/10 rounded-2xl p-4 text-center shadow-sm">
            <h4 className="text-[10px] font-mono font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">
              {activeGroup?.name || "Group"} Strength
            </h4>
            <p className="text-3xl font-mono font-black text-volt-600 dark:text-volt-400 tracking-tight">
              {activeGroup ? computeGroupStrength(activeGroup) : 0}
            </p>
            <p className="text-[10px] font-mono text-slate-400 mt-1">
              {assignedIds.size}/{players.length} squad assigned ·{" "}
              {unassignedPlayers.length} in pool
            </p>
          </div>

          {/* Player Inspector */}
          <div className="flex-1 lg:flex-none bg-white dark:bg-pitch-900 border border-slate-200 dark:border-white/10 rounded-2xl p-4 flex flex-col shadow-sm">
            <h4 className="text-[10px] font-mono font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">
              Player Inspector
            </h4>
            {selectedPlayer ? (
              <div className="space-y-3 flex-1">
                <div
                  className="relative aspect-[2/3] w-full max-w-[140px] mx-auto rounded-2xl overflow-hidden border border-white/15 bg-black shadow-2xl"
                  style={cardBackground}
                >
                  <div className="absolute inset-0">
                    {selectedPlayer.photo ? (
                      <img
                        src={selectedPlayer.photo}
                        className="h-full w-full object-cover object-top"
                        alt=""
                      />
                    ) : (
                      <PlayerPlaceholder
                        image={mannequinPng}
                        name={selectedPlayer.name}
                        number={selectedPlayer.squadNumber}
                        nameTop="44%"
                        numberTop="47%"
                        numberSize="80px"
                        className="h-full w-full px-4"
                      />
                    )}
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent z-10" />
                  <div className="absolute top-3 left-3 z-20">
                    <p className="text-[10px] text-white/50 font-bold uppercase tracking-widest">
                      {selectedPlayer.position}
                    </p>
                    <h3 className="text-base font-black text-white leading-none mt-1 uppercase">
                      {selectedPlayer.name.split(" ")[0]}
                      <br />
                      {selectedPlayer.name.split(" ").slice(1).join(" ")}
                    </h3>
                  </div>
                  <div className="absolute top-3 right-3 text-right z-20">
                    <span className="text-2xl font-display font-black text-volt-400">
                      {selectedPlayer.rating}
                    </span>
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-pitch-950 p-3 rounded-xl border border-slate-200 dark:border-white/10 space-y-2">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 italic leading-relaxed">
                    Role: {selectedPlayer.position} specialist <br />
                    Squad number: #{selectedPlayer.squadNumber}
                    {selectedPlayer.branchName && (
                      <>
                        <br />
                        Branch:{" "}
                        <span className="font-semibold text-volt-600 dark:text-volt-400">
                          {selectedPlayer.branchName}
                        </span>
                      </>
                    )}
                    {selectedPlayerLocation && (
                      <>
                        <br />
                        Assignment:{" "}
                        <span className="font-semibold text-slate-700 dark:text-slate-200 not-italic">
                          {selectedPlayerLocation.type === "pitch"
                            ? `${selectedPlayerLocation.group.name} (On Pitch)`
                            : selectedPlayerLocation.type === "sub"
                              ? `${selectedPlayerLocation.group.name} (Substitute)`
                              : "Unassigned Pool"}
                        </span>
                      </>
                    )}
                  </p>

                  {selectedPlayerLocation?.type === "pitch" && (
                    <button
                      type="button"
                      onClick={() =>
                        movePitchPlayerToGroupSubs(
                          selectedPlayerLocation.group.id,
                          selectedPlayerLocation.slotId,
                          selectedPlayer.id,
                        )
                      }
                      className="w-full text-2xs font-mono font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 bg-amber-500/10 border border-amber-500/25 rounded-lg py-1.5 transition flex items-center justify-center gap-1.5 uppercase"
                    >
                      <ArrowLeftRight size={12} />
                      <span>Move to {selectedPlayerLocation.group.name} Subs</span>
                    </button>
                  )}

                  {selectedPlayerLocation &&
                    selectedPlayerLocation.type !== "pool" && (
                      <button
                        type="button"
                        onClick={() => {
                          removePlayerFromAnyGroup(selectedPlayer.id);
                        }}
                        className="w-full text-2xs font-mono font-bold text-rose-500 dark:text-rose-400 hover:text-rose-600 dark:hover:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 rounded-lg py-1.5 transition flex items-center justify-center gap-1.5 uppercase"
                      >
                        <UserMinus size={12} />
                        <span>Remove to Pool</span>
                      </button>
                    )}
                </div>
              </div>
            ) : (
              <div className="h-full min-h-[100px] flex items-center justify-center border-2 border-dashed border-slate-200 dark:border-white/10 rounded-2xl p-6 text-center">
                <p className="text-xs text-slate-400 dark:text-slate-500 font-medium">
                  Tap any player card on a pitch or bench to inspect
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Unassigned Pool Drawer (slide-in) ── */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:bg-transparent lg:pointer-events-none"
          onClick={() => setIsDrawerOpen(false)}
        />
      )}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDropOnPool}
        className={`fixed inset-y-0 right-0 w-72 sm:w-80 bg-white dark:bg-pitch-900 border-l border-slate-200 dark:border-white/10 shadow-2xl z-50 transform ${isDrawerOpen ? "translate-x-0" : "translate-x-full"} transition-transform duration-300 ease-in-out p-4 sm:p-5 flex flex-col`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3 mb-4">
          <div>
            <h3 className="text-sm font-display font-black uppercase text-slate-900 dark:text-white tracking-wide">
              Unassigned Squad Pool
            </h3>
            <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 font-mono">
              Drag onto any group pitch or bench
            </p>
          </div>
          <button
            onClick={() => setIsDrawerOpen(false)}
            className="text-slate-500 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-pitch-950 p-1.5 rounded-lg border border-slate-200 dark:border-white/10 transition-colors"
          >
            <X size={14} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto grid grid-cols-3 gap-3 content-start pr-1">
          {unassignedPlayers.length === 0 && (
            <p className="col-span-3 text-2xs text-slate-400 dark:text-slate-500 text-center pt-6 font-mono">
              Every squad player is assigned to a group pitch or substitutes bench.
            </p>
          )}
          {unassignedPlayers.map((player) => (
            <div
              key={player.id}
              draggable
              onDragStart={(e) =>
                handleDragStart(e, {
                  sourceType: "pool",
                  playerId: player.id,
                })
              }
              onClick={() => {
                setSelectedPlayer(player);
                setIsDrawerOpen(false);
              }}
              className="relative aspect-[2/3] rounded-xl border border-white/10 bg-black overflow-hidden group cursor-grab hover:border-volt-400 transition-all shadow-lg hover:scale-[1.03]"
              style={cardBackground}
            >
              <div className="absolute inset-0">
                {player.photo ? (
                  <img
                    src={player.photo}
                    alt={player.name}
                    className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-110"
                  />
                ) : (
                  <PlayerPlaceholder
                    image={mannequinPng}
                    name={player.name}
                    number={player.squadNumber}
                    nameSize="0px"
                    numberSize="32px"
                    numberTop="40%"
                    className="h-full w-full p-2 opacity-60"
                  />
                )}
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent z-10" />
              <div className="absolute top-1.5 left-1.5 right-1.5 z-20 flex justify-between items-center">
                <div className="bg-black/70 backdrop-blur-sm text-[6px] px-1 py-0.5 rounded border border-white/10 text-white font-bold uppercase tracking-tighter">
                  {player.position}
                </div>
                <div
                  className={`font-display font-black text-[11px] leading-none drop-shadow-md ${getRatingColor(player.rating)}`}
                >
                  {player.rating}
                </div>
              </div>
              <div className="absolute bottom-1 inset-x-0 px-1 z-20 text-center">
                <p className="text-[8px] font-black text-white truncate uppercase tracking-tight drop-shadow-lg">
                  {getFirstName(player)}
                </p>
              </div>
              <div className="absolute inset-0 border-2 border-volt-400/0 group-hover:border-volt-400/30 rounded-xl transition-all pointer-events-none" />
            </div>
          ))}
        </div>
      </div>

      {/* ── Split Squad into Multiple Groups Modal ── */}
      <Modal
        isOpen={isSplitModalOpen}
        onClose={() => setIsSplitModalOpen(false)}
        title={`Split ${teamName} Squad into Groups`}
        size="lg"
      >
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-pitch-950 border border-slate-200 dark:border-white/10 text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              Total squad size:{" "}
              <strong className="text-volt-600 dark:text-volt-400 font-mono">
                {players.length} players
              </strong>
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-slate-400 text-[11px] font-mono">
                Quick split:
              </span>
              {(["5s", "7s", "9s", "11s"] as TeamFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => applyQuickSplitByFormat(fmt)}
                  className="px-2 py-0.5 rounded-md bg-white dark:bg-pitch-800 border border-slate-200 dark:border-white/10 hover:border-volt-400 text-[11px] font-mono font-bold transition-colors"
                >
                  Auto {fmt}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {splitSpecs.map((spec, idx) => {
              const fmtMeta = FORMATIONS_BY_FORMAT[spec.teamFormat];
              return (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-slate-50 dark:bg-pitch-900 border border-slate-200 dark:border-white/10"
                >
                  <div className="col-span-4">
                    <input
                      type="text"
                      value={spec.name || ""}
                      onChange={(e) =>
                        setSplitSpecs((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item,
                          ),
                        )
                      }
                      placeholder={`Group ${getGroupLetter(idx)}`}
                      className="input !py-1.5 !text-xs font-bold"
                    />
                  </div>
                  <div className="col-span-3">
                    <Select
                      value={spec.teamFormat}
                      onChange={(e) => {
                        const fmt = e.target.value as TeamFormat;
                        const defForm =
                          FORMATIONS_BY_FORMAT[fmt]?.defaultFormation ||
                          "4-2-3-1";
                        setSplitSpecs((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  teamFormat: fmt,
                                  formationType: defForm,
                                }
                              : item,
                          ),
                        );
                      }}
                      className="!py-1.5 !text-xs font-mono"
                    >
                      {(
                        ["5s", "6s", "7s", "8s", "9s", "10s", "11s"] as TeamFormat[]
                      ).map((fmt) => (
                        <option key={fmt} value={fmt}>
                          {fmt} ({FORMATIONS_BY_FORMAT[fmt].playerCount})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="col-span-4">
                    <Select
                      value={
                        spec.formationType || fmtMeta?.defaultFormation || "4-2-3-1"
                      }
                      onChange={(e) =>
                        setSplitSpecs((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  formationType: e.target.value as FormationType,
                                }
                              : item,
                          ),
                        )
                      }
                      className="!py-1.5 !text-xs font-mono"
                    >
                      {fmtMeta?.formations.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="col-span-1 flex justify-end">
                    {splitSpecs.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSplitSpecs((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 transition-colors"
                        title="Remove group"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() =>
                setSplitSpecs((prev) => [
                  ...prev,
                  {
                    name: `Group ${getGroupLetter(prev.length)}`,
                    teamFormat: "7s",
                    formationType: "2-3-1",
                  },
                ])
              }
              className="text-xs font-semibold text-volt-600 dark:text-volt-400 hover:underline flex items-center gap-1"
            >
              <Plus size={14} /> Add Group
            </button>
            {(() => {
              const totalStarters = splitSpecs.reduce(
                (acc, s) =>
                  acc + (FORMATIONS_BY_FORMAT[s.teamFormat]?.playerCount || 0),
                0,
              );
              const remaining = Math.max(0, players.length - totalStarters);
              return (
                <span className="text-xs font-mono text-slate-500">
                  {totalStarters} starters · {remaining} substitutes distributed
                </span>
              );
            })()}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-white/10">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsSplitModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" size="sm" onClick={handleConfirmSplit}>
              Apply Split &amp; Arrange Canvas
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── Unsaved Changes Leave Confirmation Modal ── */}
      <Modal
        isOpen={blocker.state === "blocked"}
        onClose={() => {
          if (!isSavingBoard) blocker.reset?.();
        }}
        title="Unsaved Board Changes"
        size="md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 shrink-0">
              <AlertTriangle size={20} />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                You have unsaved changes on the tactical board.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Save your changes before leaving, or discard them to exit without saving.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-white/10">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => blocker.reset?.()}
              disabled={isSavingBoard}
            >
              Stay on Page
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={handleDiscardAndExit}
              disabled={isSavingBoard}
            >
              Discard &amp; Exit
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleSaveAndExit}
              loading={isSavingBoard}
              icon={<Save size={13} />}
            >
              Save &amp; Exit
            </Button>
          </div>
        </div>
      </Modal>

      {ConfirmDialog}
    </div>
  );
};
